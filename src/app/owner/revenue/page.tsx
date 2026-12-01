"use client";

import { useEffect, useMemo, useState } from "react";

type DaySummary = {
  date: string;
  trips: number;
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  passengers: number;
  revenue: number;
};

type Totals = {
  revenue: number;
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  passengers: number;
  trips: number;
};

type Trip = {
  id: string;
  supervisorName: string;
  bus: string;
  time: string;
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  totalPassengers: number;
  totalRevenue: number;
  notes: string;
  createdAt: string;
};

const emptyTotals: Totals = {
  revenue: 0,
  oneWay: 0,
  roundTrip: 0,
  subscribers: 0,
  passengers: 0,
  trips: 0,
};

function sumDays(days: DaySummary[]): Totals {
  const totals = days.reduce<Totals>(
    (acc, day) => ({
      revenue: acc.revenue + day.revenue,
      oneWay: acc.oneWay + day.oneWay,
      roundTrip: acc.roundTrip + day.roundTrip,
      subscribers: acc.subscribers + day.subscribers,
      passengers: acc.passengers + day.passengers,
      trips: acc.trips + day.trips,
    }),
    emptyTotals
  );

  return { ...totals, revenue: Math.round(totals.revenue * 100) / 100 };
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
  if (!dateKey) {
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

function formatDateTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("ar-EG", {
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  });
}

// بيكلم الـ API. لو النت فصل أو السيرفر رد بخطأ (مثلاً Neon كان نايم)
// بيحاول مرة تانية.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function request(url: string, init?: RequestInit, retries = 1): Promise<any> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return request(url, init, retries - 1);
    }

    throw new Error("مفيش اتصال بالإنترنت، حاول تاني");
  }

  if (response.status === 401) {
    window.location.href = "/";
    throw new Error("لازم تسجّل دخول");
  }

  if (response.status >= 500 && retries > 0) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return request(url, init, retries - 1);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "حصلت مشكلة، حاول تاني");
  }

  return data;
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

      <h2 className="mt-4 text-2xl font-bold text-slate-800">{value}</h2>

      <p className="mt-2 text-xs text-slate-400">{subtitle}</p>
    </div>
  );
}

function DetailValue({
  label,
  value,
}: {
  label: string;
  value: string | number | null | undefined;
}) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return (
    <div className="rounded-xl bg-white p-3">
      <p className="mb-1 text-xs text-slate-500">{label}</p>

      <p className="whitespace-pre-wrap break-words text-sm font-semibold text-slate-800">
        {String(value)}
      </p>
    </div>
  );
}

export default function RevenuePage() {
  const [days, setDays] = useState<DaySummary[]>([]);
  const [todayKey, setTodayKey] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [tripsByDate, setTripsByDate] = useState<Record<string, Trip[]>>({});
  const [loadingDate, setLoadingDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailsError, setDetailsError] = useState("");

  async function loadSummary() {
    setError("");
    setLoading(true);

    try {
      const data = await request("/api/revenue");

      setTodayKey(getTodayKey());
      setDays(data.days ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، حاول تاني");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSummary();
  }, []);

  async function toggleDay(date: string) {
    setDetailsError("");

    if (expandedDate === date) {
      setExpandedDate(null);
      return;
    }

    setExpandedDate(date);

    // لو رحلات اليوم اتجابت قبل كده منجيبهاش تاني
    if (tripsByDate[date]) return;

    setLoadingDate(date);

    try {
      const data = await request(`/api/trips?date=${date}`);
      const trips: Trip[] = data.trips ?? [];

      // الأقدم الأول عشان "الرحلة 1" تبقى أول رحلة في اليوم
      trips.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      setTripsByDate((current) => ({ ...current, [date]: trips }));
    } catch (err) {
      setDetailsError(
        err instanceof Error ? err.message : "حصلت مشكلة، حاول تاني"
      );
    } finally {
      setLoadingDate(null);
    }
  }

  const currentMonth = todayKey.slice(0, 7);

  const allTotals = useMemo(() => sumDays(days), [days]);

  const todayTotals = useMemo(
    () => sumDays(days.filter((day) => day.date === todayKey)),
    [days, todayKey]
  );

  const monthTotals = useMemo(
    () => sumDays(days.filter((day) => day.date.startsWith(currentMonth))),
    [days, currentMonth]
  );

  const availableMonths = useMemo(
    () =>
      Array.from(new Set(days.map((day) => day.date.slice(0, 7)))).sort(
        (a, b) => b.localeCompare(a)
      ),
    [days]
  );

  {/* عملنا تعديل هنا ضيفت الكود اللي تحت بتاع فهرس عرض الشهور ********************************************* */}
  const monthlyTotals = useMemo(
  () => sumDays(
    selectedMonth === "all"
      ? days
      : days.filter((day) => day.date.startsWith(selectedMonth))
  ),
  [days, selectedMonth]
  );
  const dailyReports = useMemo(
    () =>
      selectedMonth === "all"
        ? days
        : days.filter((day) => day.date.startsWith(selectedMonth)),
    [days, selectedMonth]
  );

  const filteredTotals = useMemo(() => sumDays(dailyReports), [dailyReports]);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-800">
      <div className="flex min-h-screen">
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
          ) : error ? (
            <div className="rounded-2xl bg-white p-10 text-center">
              <p className="font-semibold text-red-600">{error}</p>

              <button
                type="button"
                onClick={loadSummary}
                className="mt-4 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : (
            <>
              {/* ملخص الإيرادات */}
              <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <StatCard
                  title="إيرادات اليوم"
                  value={formatMoney(todayTotals.revenue)}
                  subtitle={`عدد الرحلات: ${todayTotals.trips}`}
                  icon="💵"
                />

                <StatCard
                  title="إيرادات الشهر الحالي"
                  value={formatMoney(monthTotals.revenue)}
                  subtitle={`عدد الرحلات: ${monthTotals.trips}`}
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
                  {/*  عملنا تعديل هنا مسحت اجمالي الطلاب ****************************************d*/ }

                  <StatCard
                    title="ذهاب فقط"
                    value={monthlyTotals.oneWay.toLocaleString("ar-EG")}
                    subtitle="إجمالي طلاب الذهاب فقط"
                    icon="➡️"
                  />

                  <StatCard
                    title="ذهاب وعودة"
                    value={monthlyTotals.roundTrip.toLocaleString("ar-EG")}
                    subtitle="إجمالي طلاب الذهاب والعودة"
                    icon="🔄"
                  />

                  <StatCard
                    title="الاشتراكات"
                    value={monthlyTotals.subscribers.toLocaleString("ar-EG")}
                    subtitle="إجمالي المشتركين"
                    icon="🪪"
                  />
                    {/* عملنا تعديل هنا ضيفت الكود اللي تحت بتاع الرحلات وعملنا الفهرس يكون للجزئين ********************************************* */}
                  <StatCard
                     title="عدد الرحلات"
                      value={monthlyTotals.trips.toLocaleString("ar-EG")}
                      subtitle="إجمالي عدد الرحلات"
                      icon="🚌"
                  />
                </div>
              </section>

              {/* تقارير الأيام */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5">
                  <div>
                    <h2 className="text-xl font-bold">تقارير كل الأيام</h2>

                    <p className="mt-1 text-sm text-slate-500">
                      اختار اليوم لعرض مواعيد الرحلات وكل تفاصيلها
                    </p>
                  </div>

                  <select
                    value={selectedMonth}
                    onChange={(event) => setSelectedMonth(event.target.value)}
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
                <div className="grid gap-3 border-b border-slate-100 bg-blue-50/50 p-5 sm:grid-cols-2">
                  <div>
                    <p className="text-sm text-slate-500">
                      إجمالي التحصيل للفترة
                    </p>

                    <p className="mt-1 text-xl font-bold text-blue-700">
                      {formatMoney(filteredTotals.revenue)}
                    </p>
                  </div>

                  {/* عملنا تعديل هنا مسحت اجمالي الطلاب للفترة ********************************************* */}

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
                      const trips = tripsByDate[day.date];

                      return (
                        <div key={day.date} className="p-4 md:p-5">
                          {/* ملخص اليوم */}
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <h3 className="text-lg font-bold">
                                {formatDate(day.date)}
                              </h3>

                              <p className="mt-1 text-sm text-slate-500">
                                {day.trips.toLocaleString("ar-EG")} رحلة
                                
                                {/* حذفنا اجمالي الطلاب هنا ********************************************* */}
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
                              onClick={() => toggleDay(day.date)}
                              disabled={loadingDate === day.date}
                              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                            >
                              {loadingDate === day.date
                                ? "جاري التحميل..."
                                : isExpanded
                                  ? "إخفاء التفاصيل"
                                  : "عرض التفاصيل"}
                            </button>
                          </div>

                          {/* تفاصيل رحلات اليوم */}
                          {isExpanded && (
                            <div className="mt-5 space-y-4">
                              {detailsError && !trips ? (
                                <p className="rounded-xl bg-red-50 p-4 text-sm text-red-600">
                                  {detailsError}
                                </p>
                              ) : !trips ? (
                                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                                  جاري تحميل رحلات اليوم...
                                </p>
                              ) : trips.length === 0 ? (
                                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                                  مفيش رحلات مسجلة في اليوم ده.
                                </p>
                              ) : (
                                trips.map((trip, tripNumber) => (
                                  <article
                                    key={trip.id}
                                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                                  >
                                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                                      <h4 className="font-bold">
                                        الرحلة {tripNumber + 1}
                                        {trip.time ? ` — ${trip.time}` : ""}
                                      </h4>

                                      <p className="font-bold text-green-700">
                                        {formatMoney(trip.totalRevenue)}
                                      </p>
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                      <DetailValue
                                        label="ميعاد الرحلة"
                                        value={trip.time}
                                      />

                                      <DetailValue
                                        label="الأتوبيس"
                                        value={trip.bus}
                                      />

                                      <DetailValue
                                        label="المشرف"
                                        value={trip.supervisorName}
                                      />

                                      <DetailValue
                                        label="عدد الطلاب الإجمالي"
                                        value={trip.totalPassengers}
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
                                        value={formatMoney(trip.totalRevenue)}
                                      />

                                      <DetailValue
                                        label="وقت التسجيل"
                                        value={formatDateTime(trip.createdAt)}
                                      />

                                      <DetailValue
                                        label="ملاحظات"
                                        value={trip.notes}
                                      />
                                    </div>
                                  </article>
                                ))
                              )}

                              {/* ملخص اليوم */}
                              <div className="rounded-xl bg-blue-50 p-4 text-sm">
                                <span className="font-semibold">
                                  ملخص اليوم:{" "}
                                </span>
                                  {/* حذفنا اجمالي الطلاب هنا ********************************************* */}
                                {`ذهاب فقط: ${day.oneWay} · ذهاب وعودة: ${day.roundTrip} · اشتراكات: ${day.subscribers} · التحصيل: ${formatMoney(day.revenue)}`}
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
