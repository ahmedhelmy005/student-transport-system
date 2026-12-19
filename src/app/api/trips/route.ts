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

// الـ id والتاريخ بيتولدوا على موبايل المشرف (عشان منع التكرار).
// السعر والإيراد مش بيتبعتوا، السيرفر هو اللي بيحسبهم.
const createSchema = z.object({
  id: z.string().uuid(),
  bus: z.string().trim().min(1, "اكتب رقم أو اسم الأتوبيس").max(50),
  paidPassengers: z
    .number()
    .int("عدد الطلاب لازم يكون رقم صحيح")
    .min(1, "عدد الطلاب لازم يكون أكبر من صفر")
    .max(1000),
  tripDate: dateKey,
  createdAt: z.string().datetime(),
});

const returnTripSelect = {
  id: true,
  supervisorId: true,
  supervisor: { select: { name: true } },
  bus: true,
  paidPassengers: true,
  returnPriceAtTime: true,
  totalRevenue: true,
  tripDate: true,
  createdAt: true,
  syncedAt: true,
} as const;

type ReturnTripRow = {
  id: string;
  supervisorId: string;
  supervisor: { name: string };
  bus: string;
  paidPassengers: number;
  returnPriceAtTime: { toString(): string };
  totalRevenue: { toString(): string };
  tripDate: Date;
  createdAt: Date;
  syncedAt: Date;
};

// بنحوّل الـ Decimal لرقم عادي والتواريخ لنص
function serialize(trip: ReturnTripRow) {
  return {
    id: trip.id,
    supervisorId: trip.supervisorId,
    supervisorName: trip.supervisor.name,
    bus: trip.bus,
    paidPassengers: trip.paidPassengers,
    returnPrice: Number(trip.returnPriceAtTime),
    totalRevenue: Number(trip.totalRevenue),
    tripDate: trip.tripDate.toISOString().slice(0, 10),
    createdAt: trip.createdAt.toISOString(),
    syncedAt: trip.syncedAt.toISOString(),
  };
}

const startOf = (key: string) => new Date(`${key}T00:00:00.000Z`);

// POST: تسجيل رحلة عودة (للمشرف بس)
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
      { error: parsed.error.issues[0]?.message ?? "راجع بيانات رحلة العودة" },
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
    return Response.json({ error: "تاريخ الرحلة في المستقبل" }, { status: 400 });
  }

  // لو نفس الرحلة اتبعتت قبل كده (إعادة إرسال)، نرجّعها من غير ما نكررها
  async function findExisting() {
    const existing = await prisma.returnTrip.findUnique({
      where: { id: data.id },
      select: returnTripSelect,
    });

    if (!existing) return null;

    if (existing.supervisorId !== userId) {
      return Response.json({ error: "المعرّف مستخدم بالفعل" }, { status: 409 });
    }

    return Response.json({ returnTrip: serialize(existing), duplicate: true });
  }

  const existing = await findExisting();
  if (existing) return existing;

  try {
    // سعر العودة الحالي، والإيراد بيتحسب هنا في السيرفر
    const settings = await prisma.setting.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });

    const returnPrice = Number(settings.returnPrice);
    const totalRevenue =
      Math.round(data.paidPassengers * returnPrice * 100) / 100;

    // وقت التسجيل مش بيتأخر عن وقت السيرفر
    const createdAt = new Date(
      Math.min(new Date(data.createdAt).getTime(), Date.now())
    );

    const returnTrip = await prisma.returnTrip.create({
      data: {
        id: data.id,
        supervisorId: userId,
        bus: data.bus,
        paidPassengers: data.paidPassengers,
        returnPriceAtTime: returnPrice,
        totalRevenue,
        tripDate: startOf(data.tripDate),
        createdAt,
      },
      select: returnTripSelect,
    });

    return Response.json({ returnTrip: serialize(returnTrip) }, { status: 201 });
  } catch (error) {
    // طلبين بنفس الـ id وصلوا في نفس اللحظة
    if ((error as { code?: string }).code === "P2002") {
      const again = await findExisting();
      if (again) return again;
    }

    console.error("create return trip failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}

const querySchema = z.object({
  date: dateKey.optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
  supervisorId: z.string().uuid().optional(),
});

// GET: رحلات العودة
// المشرف: رحلاته هو بس. المدير: الكل (وممكن يفلتر).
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

  const returnTrips = await prisma.returnTrip.findMany({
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
    select: returnTripSelect,
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  return Response.json({ returnTrips: returnTrips.map(serialize) });
}
