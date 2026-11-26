"use client";

import { useEffect, useMemo, useState } from "react";

type ReportTotals = {
  revenue: number;
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  passengers: number;
  trips: number;
};

type TripReport = {
  assistantName?: string;
  trip?: string;
  bus?: string;
  time?: string;
  oneWay?: number;
  roundTrip?: number;
  subscribers?: number;
  totalPassengers?: number;
  totalRevenue?: number;
  date?: string;
  createdAt?: string;
  [key: string]: unknown;
};

const STORAGE_KEY = "tripReports";

function toEnglishDigits(value: string) {
  return value.replace(/[٠-٩]/g, (digit) =>
    String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))
  );
}

function getDateKey(report: TripReport): string {
  const rawDate = toEnglishDigits(
    String(report.date || report.createdAt || "")
  )
    .replace(/[\u200e\u200f]/g, "")
    .trim();

  if (!rawDate) return "";

  const isoMatch = rawDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);

  if (isoMatch) {
    const [, year, month, day] = isoMatch;

    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const localMatch = rawDate.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);

  if (localMatch) {
    const [, day, month, year] = localMatch;

    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const parsed = new Date(rawDate);

  if (!Number.isNaN(parsed.getTime())) {
    return [
      parsed.getFullYear(),
      String(parsed.getMonth() + 1).padStart(2, "0"),
      String(parsed.getDate()).padStart(2, "0"),
    ].join("-");
  }

  return "";
}

function getTodayKey() {
  const today = new Date();

  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatMoney(value: number) {
  return `${Number(value || 0).toLocaleString("ar-EG")} جنيه`;
}

function formatDate(dateKey: string) {
  if (!dateKey || dateKey === "غير محدد") {
    return "تاريخ غير محدد";
  }

  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return `${date.toLocaleDateString("ar-EG", {
    weekday: "long",
  })} — ${date.toLocaleDateString("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })}`;
}

function StatCard({
  title,
  value,
  subtitle,
  icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>

        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-xl">
          {icon}
        </span>
      </div>

      <h2 className="mt-4 text-2xl font-bold text-slate-800">
        {value}
      </h2>

      <p className="mt-2 text-xs text-slate-400">{subtitle}</p>
    </div>
  );
}

function DetailValue({
  label,
  value,
}: {
  label: string;
  value: unknown;
}) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const display =
    typeof value === "object"
      ? JSON.stringify(value, null, 2)
      : String(value);

  return (
    <div className="rounded-xl bg-white p-3">
      <p className="mb-1 text-xs text-slate-500">{label}</p>

      <p className="whitespace-pre-wrap break-words text-sm font-semibold text-slate-800">
        {display}
      </p>
    </div>
  );
}

export default function RevenuePage() {
  const [reports, setReports] = useState<TripReport[]>([]);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const savedReports = localStorage.getItem(STORAGE_KEY);

      if (savedReports) {
        const parsed = JSON.parse(savedReports);

        setReports(Array.isArray(parsed) ? parsed : []);
      }
    } catch (error) {
      console.error("Error reading trip reports:", error);
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const todayKey = getTodayKey();
  const currentMonth = todayKey.slice(0, 7);

  const reportsWithDates = useMemo(
    () =>
      reports.map((report, index) => ({
        ...report,
        dateKey: getDateKey(report),
        reportIndex: index,
      })),
    [reports]
  );

  const todayReports = reportsWithDates.filter(
    (report) => report.dateKey === todayKey
  );

  const monthReports = reportsWithDates.filter((report) =>
    report.dateKey.startsWith(currentMonth)
  );

  const allTotals = useMemo(
    () =>
      reports.reduce<ReportTotals>(
        (totals, report) => ({
          revenue:
            totals.revenue + Number(report.totalRevenue || 0),

          oneWay:
            totals.oneWay + Number(report.oneWay || 0),

          roundTrip:
            totals.roundTrip + Number(report.roundTrip || 0),

          subscribers:
            totals.subscribers + Number(report.subscribers || 0),

          passengers:
            totals.passengers +
            Number(
              report.totalPassengers ??
                Number(report.oneWay || 0) +
                  Number(report.roundTrip || 0) +
                  Number(report.subscribers || 0)
            ),

          trips: totals.trips + 1,
        }),
        {
          revenue: 0,
          oneWay: 0,
          roundTrip: 0,
          subscribers: 0,
          passengers: 0,
          trips: 0,
        }
      ),
    [reports]
  );

  const todayRevenue = todayReports.reduce(
    (sum, report) =>
      sum + Number(report.totalRevenue || 0),
    0
  );

  const monthRevenue = monthReports.reduce(
    (sum, report) =>
      sum + Number(report.totalRevenue || 0),
    0
  );

  const availableMonths = useMemo(() => {
    const months = Array.from(
      new Set(
        reportsWithDates
          .map((report) => report.dateKey.slice(0, 7))
          .filter(Boolean)
      )
    );

    return months.sort((a, b) => b.localeCompare(a));
  }, [reportsWithDates]);

  const filteredReports =
    selectedMonth === "all"
      ? reportsWithDates
      : reportsWithDates.filter((report) =>
          report.dateKey.startsWith(selectedMonth)
        );

  const dailyReports = useMemo(() => {
    const grouped: Record<
      string,
      {
        date: string;
        trips: typeof filteredReports;
        oneWay: number;
        roundTrip: number;
        subscribers: number;
        passengers: number;
        revenue: number;
      }
    > = {};

    filteredReports.forEach((report) => {
      const date = report.dateKey || "غير محدد";

      if (!grouped[date]) {
        grouped[date] = {
          date,
          trips: [],
          oneWay: 0,
          roundTrip: 0,
          subscribers: 0,
          passengers: 0,
          revenue: 0,
        };
      }

      grouped[date].trips.push(report);

      grouped[date].oneWay += Number(report.oneWay || 0);

      grouped[date].roundTrip += Number(report.roundTrip || 0);

      grouped[date].subscribers += Number(report.subscribers || 0);

      grouped[date].passengers += Number(
        report.totalPassengers ??
          Number(report.oneWay || 0) +
            Number(report.roundTrip || 0) +
            Number(report.subscribers || 0)
      );

      grouped[date].revenue += Number(report.totalRevenue || 0);
    });

    return Object.values(grouped).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
  }, [filteredReports]);

  const filteredTotals = dailyReports.reduce<ReportTotals>(
    (totals, day) => ({
      trips: totals.trips + day.trips.length,
      oneWay: totals.oneWay + day.oneWay,
      roundTrip: totals.roundTrip + day.roundTrip,
      subscribers: totals.subscribers + day.subscribers,
      passengers: totals.passengers + day.passengers,
      revenue: totals.revenue + day.revenue,
    }),
    {
      trips: 0,
      oneWay: 0,
      roundTrip: 0,
      subscribers: 0,
      passengers: 0,
      revenue: 0,
    }
  );

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-50 text-slate-800"
    >
      <div className="flex min-h-screen">
        {/* القائمة الجانبية */}
       

        {/* المحتوى */}
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold md:text-3xl">
                التقارير المالية
              </h1>

              <p className="mt-2 text-sm text-slate-500">
                عرض التقارير حسب اليوم، مع تفاصيل كل رحلة عند الطلب
              </p>
            </div>

            <a
              href="/owner"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold shadow-sm transition hover:bg-slate-100"
            >
              العودة للرئيسية
            </a>
          </header>

          {loading ? (
            <div className="rounded-2xl bg-white p-10 text-center text-slate-500">
              جاري تحميل التقارير...
            </div>
          ) : (
            <>
              {/* ملخص الإيرادات */}
              <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <StatCard
                  title="إيرادات اليوم"
                  value={formatMoney(todayRevenue)}
                  subtitle={`عدد الرحلات: ${todayReports.length}`}
                  icon="💵"
                />

                <StatCard
                  title="إيرادات الشهر الحالي"
                  value={formatMoney(monthRevenue)}
                  subtitle={`عدد الرحلات: ${monthReports.length}`}
                  icon="📅"
                />

                <StatCard
                  title="إجمالي الإيرادات"
                  value={formatMoney(allTotals.revenue)}
                  subtitle="من بداية تسجيل الرحلات"
                  icon="📈"
                />
              </div>

              {/* إجمالي الطلاب */}
              <section className="mb-8">
                <h2 className="mb-4 text-xl font-bold">
                  إجمالي أعداد الطلاب والرحلات
                </h2>

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    title="إجمالي الطلاب"
                    value={allTotals.passengers.toLocaleString("ar-EG")}
                    subtitle="كل الطلاب المسجلين"
                    icon="🎓"
                  />

                  <StatCard
                    title="ذهاب فقط"
                    value={allTotals.oneWay.toLocaleString("ar-EG")}
                    subtitle="إجمالي طلاب الذهاب فقط"
                    icon="➡️"
                  />

                  <StatCard
                    title="ذهاب وعودة"
                    value={allTotals.roundTrip.toLocaleString("ar-EG")}
                    subtitle="إجمالي طلاب الذهاب والعودة"
                    icon="🔄"
                  />

                  <StatCard
                    title="الاشتراكات"
                    value={allTotals.subscribers.toLocaleString("ar-EG")}
                    subtitle="إجمالي المشتركين"
                    icon="🪪"
                  />
                </div>
              </section>

              {/* تقارير الأيام */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5">
                  <div>
                    <h2 className="text-xl font-bold">
                      تقارير كل الأيام
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      اختار اليوم لعرض مواعيد الرحلات وكل تفاصيلها
                    </p>
                  </div>

                  <select
                    value={selectedMonth}
                    onChange={(event) =>
                      setSelectedMonth(event.target.value)
                    }
                    className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="all">كل الأيام</option>

                    {availableMonths.map((month) => (
                      <option key={month} value={month}>
                        {month}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ملخص الفترة */}
                <div className="grid gap-3 border-b border-slate-100 bg-blue-50/50 p-5 sm:grid-cols-3">
                  <div>
                    <p className="text-sm text-slate-500">
                      إجمالي التحصيل للفترة
                    </p>

                    <p className="mt-1 text-xl font-bold text-blue-700">
                      {formatMoney(filteredTotals.revenue)}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-slate-500">
                      إجمالي الطلاب للفترة
                    </p>

                    <p className="mt-1 text-xl font-bold">
                      {filteredTotals.passengers.toLocaleString("ar-EG")}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm text-slate-500">
                      عدد الرحلات للفترة
                    </p>

                    <p className="mt-1 text-xl font-bold">
                      {filteredTotals.trips.toLocaleString("ar-EG")}
                    </p>
                  </div>
                </div>

                {dailyReports.length === 0 ? (
                  <div className="p-10 text-center">
                    <div className="mb-3 text-4xl">📊</div>

                    <p className="font-semibold text-slate-700">
                      مفيش تقارير مالية مسجلة لسه
                    </p>

                    <p className="mt-2 text-sm text-slate-400">
                      التقارير هتظهر هنا بمجرد تسجيل الرحلات وحفظها
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {dailyReports.map((day) => {
                      const isExpanded = expandedDate === day.date;

                      return (
                        <div
                          key={day.date}
                          className="p-4 md:p-5"
                        >
                          {/* ملخص اليوم */}
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <h3 className="text-lg font-bold">
                                {formatDate(day.date)}
                              </h3>

                              <p className="mt-1 text-sm text-slate-500">
                                {day.trips.length.toLocaleString("ar-EG")} رحلة
                                {" · "}
                                {day.passengers.toLocaleString("ar-EG")} طالب
                              </p>
                            </div>

                            <div className="text-left">
                              <p className="text-xs text-slate-500">
                                إجمالي التحصيل
                              </p>

                              <p className="text-lg font-bold text-green-700">
                                {formatMoney(day.revenue)}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDate(
                                  isExpanded ? null : day.date
                                )
                              }
                              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                            >
                              {isExpanded
                                ? "إخفاء التفاصيل"
                                : "عرض التفاصيل"}
                            </button>
                          </div>

                          {/* تفاصيل رحلات اليوم */}
                          {isExpanded && (
                            <div className="mt-5 space-y-4">
                              {day.trips.length === 0 ? (
                                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                                  مفيش رحلات مسجلة في اليوم ده.
                                </p>
                              ) : (
                                day.trips.map((trip, tripNumber) => (
                                  <article
                                    key={`${day.date}-${trip.reportIndex}`}
                                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                                  >
                                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                                      <h4 className="font-bold">
                                        الرحلة {tripNumber + 1}
                                        {trip.time
                                          ? ` — ${String(trip.time)}`
                                          : ""}
                                      </h4>

                                      <p className="font-bold text-green-700">
                                        {formatMoney(
                                          Number(trip.totalRevenue || 0)
                                        )}
                                      </p>
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                      <DetailValue
                                        label="ميعاد الرحلة"
                                        value={trip.time}
                                      />

                                      <DetailValue
                                        label="اسم الرحلة"
                                        value={trip.trip}
                                      />

                                      <DetailValue
                                        label="الأتوبيس"
                                        value={trip.bus}
                                      />

                                      <DetailValue
                                        label="المساعد"
                                        value={trip.assistantName}
                                      />

                                      <DetailValue
                                        label="عدد الطلاب الإجمالي"
                                        value={
                                          trip.totalPassengers ??
                                          Number(trip.oneWay || 0) +
                                            Number(trip.roundTrip || 0) +
                                            Number(trip.subscribers || 0)
                                        }
                                      />

                                      <DetailValue
                                        label="ذهاب فقط"
                                        value={trip.oneWay}
                                      />

                                      <DetailValue
                                        label="ذهاب وعودة"
                                        value={trip.roundTrip}
                                      />

                                      <DetailValue
                                        label="الاشتراكات"
                                        value={trip.subscribers}
                                      />

                                      <DetailValue
                                        label="إجمالي التحصيل"
                                        value={formatMoney(
                                          Number(trip.totalRevenue || 0)
                                        )}
                                      />

                                      <DetailValue
                                        label="تاريخ التسجيل"
                                        value={trip.createdAt}
                                      />
                                    </div>

                                    {/* باقي البيانات المحفوظة */}
                                    <details className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
                                      <summary className="cursor-pointer text-sm font-semibold text-blue-700">
                                        عرض باقي بيانات الرحلة المحفوظة
                                      </summary>

                                      <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words text-xs text-slate-600">
                                        {JSON.stringify(trip, null, 2)}
                                      </pre>
                                    </details>
                                  </article>
                                ))
                              )}

                              {/* ملخص اليوم */}
                              <div className="rounded-xl bg-blue-50 p-4 text-sm">
                                <span className="font-semibold">
                                  ملخص اليوم:{" "}
                                </span>

                                {`ذهاب فقط: ${day.oneWay} · ذهاب وعودة: ${day.roundTrip} · اشتراكات: ${day.subscribers} · الطلاب: ${day.passengers} · التحصيل: ${formatMoney(day.revenue)}`}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}