import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

// تاريخ بصيغة YYYY-MM-DD وصالح فعلاً
const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ لازم يكون بصيغة YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)), {
    message: "تاريخ غير صالح",
  });

const count = z.number().int().min(0).max(1000);

// الـ id والتاريخ بيتولدوا على موبايل المشرف (عشان الـ offline ومنع التكرار).
// الإيراد وإجمالي الركاب مش بيتبعتوا، السيرفر هو اللي بيحسبهم.
const createSchema = z.object({
  id: z.string().uuid(),
  bus: z.string().trim().min(1).max(50),
  time: z.string().trim().min(1).max(30),
  oneWay: count,
  roundTrip: count,
  subscribers: count,
  notes: z.string().trim().max(500).default(""),
  tripDate: dateKey,
  createdAt: z.string().datetime(),
});

const tripSelect = {
  id: true,
  supervisorId: true,
  supervisor: { select: { name: true } },
  bus: true,
  time: true,
  oneWay: true,
  roundTrip: true,
  subscribers: true,
  totalPassengers: true,
  totalRevenue: true,
  notes: true,
  tripDate: true,
  createdAt: true,
  syncedAt: true,
} as const;

type TripRow = {
  id: string;
  supervisorId: string;
  supervisor: { name: string };
  bus: string;
  time: string;
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  totalPassengers: number;
  totalRevenue: { toString(): string };
  notes: string;
  tripDate: Date;
  createdAt: Date;
  syncedAt: Date;
};

// بنحوّل الـ Decimal لرقم عادي والتواريخ لنص
function serialize(trip: TripRow) {
  return {
    id: trip.id,
    supervisorId: trip.supervisorId,
    supervisorName: trip.supervisor.name,
    bus: trip.bus,
    time: trip.time,
    oneWay: trip.oneWay,
    roundTrip: trip.roundTrip,
    subscribers: trip.subscribers,
    totalPassengers: trip.totalPassengers,
    totalRevenue: Number(trip.totalRevenue),
    notes: trip.notes,
    tripDate: trip.tripDate.toISOString().slice(0, 10),
    createdAt: trip.createdAt.toISOString(),
    syncedAt: trip.syncedAt.toISOString(),
  };
}

const startOf = (key: string) => new Date(`${key}T00:00:00.000Z`);

// POST: تسجيل رحلة (للمشرف بس)
export async function POST(request: Request) {
  const auth = await requireRole("SUPERVISOR");
  if (auth.error) return auth.error;

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "راجع بيانات الرحلة" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const userId = auth.user.id;

  // مفيش رحلة بتاريخ المستقبل (فيه سماح يوم واحد لفرق التوقيت)
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  if (data.tripDate > tomorrow) {
    return Response.json(
      { error: "تاريخ الرحلة في المستقبل" },
      { status: 400 }
    );
  }

  // لو نفس الرحلة اتبعتت قبل كده (إعادة إرسال)، نرجّعها من غير ما نكررها
  async function findExisting() {
    const existing = await prisma.trip.findUnique({
      where: { id: data.id },
      select: tripSelect,
    });

    if (!existing) return null;

    if (existing.supervisorId !== userId) {
      return Response.json({ error: "المعرّف مستخدم بالفعل" }, { status: 409 });
    }

    return Response.json({ trip: serialize(existing), duplicate: true });
  }

  const existing = await findExisting();
  if (existing) return existing;

  try {
    // الأسعار الحالية، والإيراد بيتحسب هنا في السيرفر
    const settings = await prisma.setting.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    const oneWayPrice = Number(settings.oneWayPrice);
    const roundTripPrice = Number(settings.roundTripPrice);

    const totalRevenue =
      Math.round(
        (data.oneWay * oneWayPrice + data.roundTrip * roundTripPrice) * 100
      ) / 100;

    const totalPassengers = data.oneWay + data.roundTrip + data.subscribers;

    // وقت التسجيل مش بيتأخر عن وقت السيرفر
    const createdAt = new Date(
      Math.min(new Date(data.createdAt).getTime(), Date.now())
    );

    const trip = await prisma.trip.create({
      data: {
        id: data.id,
        supervisorId: userId,
        bus: data.bus,
        time: data.time,
        oneWay: data.oneWay,
        roundTrip: data.roundTrip,
        subscribers: data.subscribers,
        oneWayPriceAtTime: oneWayPrice,
        roundTripPriceAtTime: roundTripPrice,
        totalRevenue,
        totalPassengers,
        notes: data.notes,
        tripDate: startOf(data.tripDate),
        createdAt,
      },
      select: tripSelect,
    });

    return Response.json({ trip: serialize(trip) }, { status: 201 });
  } catch (error) {
    // طلبين بنفس الـ id وصلوا في نفس اللحظة
    if ((error as { code?: string }).code === "P2002") {
      const again = await findExisting();
      if (again) return again;
    }

    console.error("create trip failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}

const querySchema = z.object({
  date: dateKey.optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
  supervisorId: z.string().uuid().optional(),
});

// GET: قايمة الرحلات
// المشرف: رحلاته هو بس. المدير: كل الرحلات (وممكن يفلتر).
// الفلاتر: ?date=YYYY-MM-DD أو ?from=...&to=... أو ?supervisorId=...
export async function GET(request: Request) {
  const auth = await requireRole(["MANAGER", "SUPERVISOR"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);

  const parsed = querySchema.safeParse({
    date: searchParams.get("date") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
    supervisorId: searchParams.get("supervisorId") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json({ error: "راجع الفلاتر" }, { status: 400 });
  }

  const { date, from, to, supervisorId } = parsed.data;

  const isManager = auth.user.role === "MANAGER";

  const trips = await prisma.trip.findMany({
    where: {
      // المشرف مبيشوفش غير رحلاته، حتى لو بعت supervisorId لمشرف تاني
      supervisorId: isManager ? supervisorId : auth.user.id,
      ...(date
        ? { tripDate: startOf(date) }
        : {
            ...((from || to) && {
              tripDate: {
                ...(from && { gte: startOf(from) }),
                ...(to && { lte: startOf(to) }),
              },
            }),
          }),
    },
    select: tripSelect,
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  return Response.json({ trips: trips.map(serialize) });
}
