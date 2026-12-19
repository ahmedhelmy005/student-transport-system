import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ لازم يكون بصيغة YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)), {
    message: "تاريخ غير صالح",
  });

const startOf = (key: string) => new Date(`${key}T00:00:00.000Z`);
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const round2 = (value: number) => Math.round(value * 100) / 100;

type SubmissionRow = {
  id: string;
  supervisorId: string;
  supervisor: { name: string };
  date: Date;
  submittedAt: Date;
};

const submissionSelect = {
  id: true,
  supervisorId: true,
  supervisor: { select: { name: true } },
  date: true,
  submittedAt: true,
} as const;

// الكشف نفسه مجرد علامة (مين + أنهي يوم + وقت الإرسال).
// الإجماليات بتتحسب هنا لحظة العرض من رحلات ومصروفات اليوم،
// فمفيش رقم ثابت ممكن يتفرق عن الباقي.
async function withTotals(rows: SubmissionRow[]) {
  if (rows.length === 0) return [];

  const supervisorIds = [...new Set(rows.map((row) => row.supervisorId))];
  const times = rows.map((row) => row.date.getTime());
  const range = {
    gte: new Date(Math.min(...times)),
    lte: new Date(Math.max(...times)),
  };

  const [trips, expenses, returnTrips] = await Promise.all([
    prisma.trip.findMany({
      where: { supervisorId: { in: supervisorIds }, tripDate: range },
      select: {
        supervisorId: true,
        tripDate: true,
        totalPassengers: true,
        totalRevenue: true,
        createdAt: true,
      },
    }),
    prisma.supervisorExpense.findMany({
      where: { supervisorId: { in: supervisorIds }, expenseDate: range },
      select: {
        supervisorId: true,
        expenseDate: true,
        amount: true,
        createdAt: true,
      },
    }),
    // رحلات العودة (إيرادها بيدخل في إيراد اليوم)
    prisma.returnTrip.findMany({
      where: { supervisorId: { in: supervisorIds }, tripDate: range },
      select: {
        supervisorId: true,
        tripDate: true,
        paidPassengers: true,
        totalRevenue: true,
        createdAt: true,
      },
    }),
  ]);

  return rows.map((row) => {
    const key = `${row.supervisorId}|${dayKey(row.date)}`;

    const dayTrips = trips.filter(
      (t) => `${t.supervisorId}|${dayKey(t.tripDate)}` === key
    );
    const dayExpenses = expenses.filter(
      (e) => `${e.supervisorId}|${dayKey(e.expenseDate)}` === key
    );

    const dayReturns = returnTrips.filter(
      (r) => `${r.supervisorId}|${dayKey(r.tripDate)}` === key
    );
    const returnRevenue = round2(
      dayReturns.reduce((sum, r) => sum + Number(r.totalRevenue), 0)
    );
    const returnPassengers = dayReturns.reduce(
      (sum, r) => sum + r.paidPassengers,
      0
    );
    // إيراد اليوم = الرحلات العادية + رحلات العودة
    const totalRevenue = round2(
      dayTrips.reduce((sum, t) => sum + Number(t.totalRevenue), 0) +
        returnRevenue
    );
    const totalExpenses = round2(
      dayExpenses.reduce((sum, e) => sum + Number(e.amount), 0)
    );

    // في رحلة أو مصروف اتسجّل بعد وقت الإرسال؟
    const modifiedAfterSubmit =
      dayTrips.some((t) => t.createdAt > row.submittedAt) ||
      dayExpenses.some((e) => e.createdAt > row.submittedAt) ||
      dayReturns.some((r) => r.createdAt > row.submittedAt);

    return {
      id: row.id,
      supervisorId: row.supervisorId,
      supervisorName: row.supervisor.name,
      date: dayKey(row.date),
      submittedAt: row.submittedAt.toISOString(),
      tripsCount: dayTrips.length,
      totalPassengers: dayTrips.reduce((sum, t) => sum + t.totalPassengers, 0),
      returnTripsCount: dayReturns.length,
      returnPassengers,
      returnRevenue,
      totalRevenue,
      totalExpenses,
      net: round2(totalRevenue - totalExpenses),
      modifiedAfterSubmit,
    };
  });
}

const createSchema = z.object({ date: dateKey });

// POST: إرسال كشف نهاية اليوم (للمشرف بس)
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
    return Response.json({ error: "راجع التاريخ" }, { status: 400 });
  }

  const userId = auth.user.id;
  const { date } = parsed.data;
  const day = startOf(date);

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  if (date > tomorrow) {
    return Response.json({ error: "التاريخ في المستقبل" }, { status: 400 });
  }

  async function findExisting() {
    return prisma.dailySubmission.findUnique({
      where: { supervisorId_date: { supervisorId: userId, date: day } },
      select: submissionSelect,
    });
  }

  // اتبعت قبل كده: نرجّعه من غير ما نكرره
  const existing = await findExisting();

  if (existing) {
    const [submission] = await withTotals([existing]);
    return Response.json({ submission, duplicate: true });
  }

  // لازم يكون في رحلة أو رحلة عودة أو مصروف في اليوم ده
  const [tripCount, expenseCount, returnCount] = await Promise.all([
    prisma.trip.count({ where: { supervisorId: userId, tripDate: day } }),
    prisma.supervisorExpense.count({
      where: { supervisorId: userId, expenseDate: day },
    }),
    prisma.returnTrip.count({ where: { supervisorId: userId, tripDate: day } }),
  ]);
  if (tripCount === 0 && expenseCount === 0 && returnCount === 0) {
    return Response.json(
      { error: "لا توجد رحلات أو مصروفات لإرسالها" },
      { status: 400 }
    );
  }

  try {
    const created = await prisma.dailySubmission.create({
      data: { supervisorId: userId, date: day },
      select: submissionSelect,
    });

    const [submission] = await withTotals([created]);
    return Response.json({ submission }, { status: 201 });
  } catch (error) {
    // طلبين وصلوا في نفس اللحظة
    if ((error as { code?: string }).code === "P2002") {
      const again = await findExisting();

      if (again) {
        const [submission] = await withTotals([again]);
        return Response.json({ submission, duplicate: true });
      }
    }

    console.error("create submission failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}

const querySchema = z.object({
  date: dateKey.optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
  supervisorId: z.string().uuid().optional(),
});

// GET: الكشوف (المشرف: كشوفه هو بس. المدير: الكل مع فلاتر)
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

  const rows = await prisma.dailySubmission.findMany({
    where: {
      supervisorId: isManager ? supervisorId : auth.user.id,
      ...(date
        ? { date: startOf(date) }
        : {
            ...((from || to) && {
              date: {
                ...(from && { gte: startOf(from) }),
                ...(to && { lte: startOf(to) }),
              },
            }),
          }),
    },
    select: submissionSelect,
    orderBy: { date: "desc" },
    take: 200,
  });

  return Response.json({ submissions: await withTotals(rows) });
}
