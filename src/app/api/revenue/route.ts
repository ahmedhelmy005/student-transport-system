import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

const round2 = (value: number) => Math.round(value * 100) / 100;

// GET: ملخص الإيرادات يوم بيوم (للمدير بس).
// التجميع بيحصل في الداتابيس، فالأرقام صح حتى لو الرحلات كترت
// (من غير ما نسحب كل الرحلات للمتصفح).
// تفاصيل رحلات يوم معين بتتجاب من GET /api/trips?date=YYYY-MM-DD
export async function GET() {
  const auth = await requireRole("MANAGER");
  if (auth.error) return auth.error;

  const rows = await prisma.trip.groupBy({
    by: ["tripDate"],
    _sum: {
      totalRevenue: true,
      oneWay: true,
      roundTrip: true,
      subscribers: true,
      totalPassengers: true,
    },
    _count: { _all: true },
    orderBy: { tripDate: "desc" },
  });

  const days = rows.map((row) => ({
    date: row.tripDate.toISOString().slice(0, 10),
    trips: row._count._all,
    oneWay: row._sum.oneWay ?? 0,
    roundTrip: row._sum.roundTrip ?? 0,
    subscribers: row._sum.subscribers ?? 0,
    passengers: row._sum.totalPassengers ?? 0,
    revenue: round2(Number(row._sum.totalRevenue ?? 0)),
  }));

  return Response.json({ days });
}
