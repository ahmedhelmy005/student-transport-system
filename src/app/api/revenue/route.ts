import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

const round2 = (value: number) => Math.round(value * 100) / 100;

type Day = {
  date: string;
  trips: number; // عدد الرحلات العادية بس
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  passengers: number;
  returnTrips: number; // عدد رحلات العودة
  returnPassengers: number; // طلاب العودة فقط
  returnRevenue: number; // إيراد العودة
  revenue: number; // إجمالي التحصيل (العادية + العودة)
};

// GET: ملخص الإيرادات يوم بيوم (للمدير بس).
// التجميع بيحصل في الداتابيس، فالأرقام صح حتى لو الرحلات كترت
// (من غير ما نسحب كل الرحلات للمتصفح).
// تفاصيل رحلات يوم معين بتتجاب من GET /api/trips?date=YYYY-MM-DD
export async function GET() {
  const auth = await requireRole("MANAGER");
  if (auth.error) return auth.error;

  const [rows, returnRows] = await Promise.all([
    prisma.trip.groupBy({
      by: ["tripDate"],
      _sum: {
        totalRevenue: true,
        oneWay: true,
        roundTrip: true,
        subscribers: true,
        totalPassengers: true,
      },
      _count: { _all: true },
    }),
    prisma.returnTrip.groupBy({
      by: ["tripDate"],
      _sum: { paidPassengers: true, totalRevenue: true },
      _count: { _all: true },
    }),
  ]);

  const byDate = new Map<string, Day>();

  const emptyDay = (date: string): Day => ({
    date,
    trips: 0,
    oneWay: 0,
    roundTrip: 0,
    subscribers: 0,
    passengers: 0,
    returnTrips: 0,
    returnPassengers: 0,
    returnRevenue: 0,
    revenue: 0,
  });

  for (const row of rows) {
    const date = row.tripDate.toISOString().slice(0, 10);
    const day = byDate.get(date) ?? emptyDay(date);

    day.trips = row._count._all;
    day.oneWay = row._sum.oneWay ?? 0;
    day.roundTrip = row._sum.roundTrip ?? 0;
    day.subscribers = row._sum.subscribers ?? 0;
    day.passengers = row._sum.totalPassengers ?? 0;
    day.revenue += Number(row._sum.totalRevenue ?? 0);

    byDate.set(date, day);
  }

  // يوم فيه رحلات عودة بس لازم يظهر برضه
  for (const row of returnRows) {
    const date = row.tripDate.toISOString().slice(0, 10);
    const day = byDate.get(date) ?? emptyDay(date);
    const revenue = Number(row._sum.totalRevenue ?? 0);

    day.returnTrips = row._count._all;
    day.returnPassengers = row._sum.paidPassengers ?? 0;
    day.returnRevenue = revenue;
    day.revenue += revenue;

    byDate.set(date, day);
  }

  const days = Array.from(byDate.values())
    .map((day) => ({
      ...day,
      returnRevenue: round2(day.returnRevenue),
      revenue: round2(day.revenue),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return Response.json({ days });
}
