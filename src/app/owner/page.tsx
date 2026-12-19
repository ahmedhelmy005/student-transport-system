"use client";
import { useEffect, useMemo, useState } from "react";
// شكل الرحلة اللي راجعة من GET /api/trips
type TripReport = {
  id: string;
  bus: string;
  time: string;
  supervisorName: string;
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  totalPassengers: number;
  totalRevenue: number;
  notes: string;
  tripDate: string;
  createdAt: string;
};
type DatedTripReport = TripReport & {
  dateKey: string;
  reportIndex: number;
};
// رحلة عودة راجعة من GET /api/return-trips
type ReturnTripReport = {
  id: string;
  supervisorName: string;
  bus: string;
  paidPassengers: number;
  totalRevenue: number;
  tripDate: string;
};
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
// عدد الأيام اللي بتتعرض في اللوحة (الأرقام الكلية في صفحة الإيرادات)
const DAYS_BACK = 30;
// الـ API بيرجّع 500 رحلة بالكتير
const API_LIMIT = 500;
function toDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
// عرض اليوم والتاريخ
function formatDayTitle(dateKey: string) {
  if (!dateKey || dateKey === "غير محدد") {
    return "تاريخ غير محدد";
  }
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const dayName = date.toLocaleDateString("ar-EG", {
    weekday: "long",
  });
  const formattedDate = date.toLocaleDateString("ar-EG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${dayName} — ${formattedDate}`;
}
// حساب إجمالي الركاب
function getPassengerCount(report: TripReport) {
  return Number(
    report.totalPassengers ??
      Number(report.oneWay || 0) +
        Number(report.roundTrip || 0) +
        Number(report.subscribers || 0)
  );
}
// تنسيق الأموال
function formatMoney(value: number) {
  return `${Number(value || 0).toLocaleString("en-US")} ج.م`;
}
// وقت إرسال التقرير
function formatCreatedTime(value?: string) {
  if (!value) return "غير متوفر";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
// ملخص يوم من GET /api/revenue (كل الأيام، مش آخر 30 يوم بس)
type DaySummary = {
  date: string;
  trips: number;
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  passengers: number;
  returnTrips: number;
  returnPassengers: number; // طلاب العودة فقط
  returnRevenue: number;
  revenue: number; // إجمالي التحصيل (العادية + العودة)
};
type StatsTotals = {
  oneWay: number;
  roundTrip: number;
  subscribers: number;
  trips: number;
  returnPassengers: number;
};
function sumDays(days: DaySummary[]): StatsTotals {
  return days.reduce<StatsTotals>(
    (acc, day) => ({
      oneWay: acc.oneWay + day.oneWay,
      roundTrip: acc.roundTrip + day.roundTrip,
      subscribers: acc.subscribers + day.subscribers,
      trips: acc.trips + day.trips,
      returnPassengers: acc.returnPassengers + day.returnPassengers,
    }),
    { oneWay: 0, roundTrip: 0, subscribers: 0, trips: 0, returnPassengers: 0 }
  );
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
export default function OwnerDashboard() {
  const [savedReports, setSavedReports] = useState<TripReport[]>([]);
  const [todayKey, setTodayKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // إجماليات الكروت اللي فوق (من /api/revenue) والشهر المختار ليها
  const [days, setDays] = useState<DaySummary[]>([]);
  const [savedReturns, setSavedReturns] = useState<ReturnTripReport[]>([]);
  const [statsMonth, setStatsMonth] = useState("all");
  // الافتراضي: عرض جميع الأيام
  const [reportPeriod, setReportPeriod] = useState<"today" | "all">(
    "all"
  );
  const [searchTerm, setSearchTerm] = useState("");
  // الأيام المفتوحة
  const [expandedDays, setExpandedDays] = useState<string[]>([]);
  async function loadReports() {
    setError("");
    setLoading(true);
    try {
      const now = new Date();
      const from = new Date(now);
      from.setDate(from.getDate() - (DAYS_BACK - 1));
      const [tripsData, revenueData, returnData] = await Promise.all([
        request(`/api/trips?from=${toDateKey(from)}`),
        request("/api/revenue"),
        request(`/api/return-trips?from=${toDateKey(from)}`),
      ]);
      setTodayKey(toDateKey(now));
      setSavedReports(tripsData.trips ?? []);
      setDays(revenueData.days ?? []);
      setSavedReturns(returnData.returnTrips ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، حاول تاني");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadReports();
  }, []);
  // إضافة التاريخ الموحد لكل تقرير
  const reportsWithDates = useMemo<DatedTripReport[]>(
    () =>
      savedReports.map((report, index) => ({
        ...report,
        dateKey: report.tripDate,
        reportIndex: index,
      })),
    [savedReports]
  );
  // الشهور المتاحة، وإجماليات الكروت اللي فوق للشهر المختار
  const availableMonths = useMemo(
    () =>
      Array.from(new Set(days.map((day) => day.date.slice(0, 7)))).sort(
        (a, b) => b.localeCompare(a)
      ),
    [days]
  );
  const statsTotals = useMemo(
    () =>
      sumDays(
        statsMonth === "all"
          ? days
          : days.filter((day) => day.date.startsWith(statsMonth))
      ),
    [days, statsMonth]
  );
  const statsPeriodLabel =
    statsMonth === "all" ? "من بداية التسجيل" : `شهر ${statsMonth}`;
  // فلترة التقارير حسب اليوم والبحث
  const filteredReports = useMemo(() => {
    return reportsWithDates
      .filter((report) =>
        reportPeriod === "today"
          ? report.dateKey === todayKey
          : true
      )
      .filter((report) => {
        const search = searchTerm.trim().toLowerCase();
        if (!search) return true;
        return (
          String(report.bus || "")
            .toLowerCase()
            .includes(search) ||
          String(report.supervisorName || "")
            .toLowerCase()
            .includes(search)
        );
      })
      ;
  }, [
    reportsWithDates,
    reportPeriod,
    todayKey,
    searchTerm,
  ]);
  // رحلات العودة بنفس فلتر الفترة والبحث
  const filteredReturns = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    return savedReturns.filter((item) => {
      if (reportPeriod === "today" && item.tripDate !== todayKey) return false;
      if (!search) return true;
      return (
        String(item.bus || "").toLowerCase().includes(search) ||
        String(item.supervisorName || "").toLowerCase().includes(search)
      );
    });
  }, [savedReturns, reportPeriod, todayKey, searchTerm]);
  // تجميع التقارير حسب اليوم ثم حسب الساعة
  const dailyReports = useMemo(() => {
    const grouped = new Map<string, DatedTripReport[]>();
    filteredReports.forEach((report) => {
      const dateKey = report.dateKey;
      const existing = grouped.get(dateKey) || [];
      existing.push(report);
      grouped.set(dateKey, existing);
    });
    // يوم فيه رحلات عودة بس لازم يظهر برضه
    filteredReturns.forEach((item) => {
      if (!grouped.has(item.tripDate)) grouped.set(item.tripDate, []);
    });
    return Array.from(grouped.entries())
      .map(([dateKey, reports]) => {
        // تجميع رحلات اليوم حسب الساعة
        const timeGroups = new Map<string, DatedTripReport[]>();
        reports.forEach((report) => {
          const timeLabel = report.time?.trim() || "موعد غير محدد";
          const existing = timeGroups.get(timeLabel) || [];
          existing.push(report);
          timeGroups.set(timeLabel, existing);
        });
        const groupedTimes = Array.from(timeGroups.entries())
          .map(([time, timeReports]) => ({
            time,
            reports: timeReports,
          }))
          .sort((a, b) =>
            a.time.localeCompare(b.time, "ar-EG", {
              numeric: true,
            })
          );
        const revenue = reports.reduce(
          (sum, report) =>
            sum + Number(report.totalRevenue || 0),
          0
        );
        const passengers = reports.reduce(
          (sum, report) => sum + getPassengerCount(report),
          0
        );
        const oneWay = reports.reduce(
          (sum, report) => sum + Number(report.oneWay || 0),
          0
        );
        const roundTrip = reports.reduce(
          (sum, report) => sum + Number(report.roundTrip || 0),
          0
        );
        const subscribers = reports.reduce(
          (sum, report) => sum + Number(report.subscribers || 0),
          0
        );
        // رحلات العودة في اليوم ده (أرقام بس)
        const dayReturns = filteredReturns.filter(
          (item) => item.tripDate === dateKey
        );
        const returnPassengers = dayReturns.reduce(
          (sum, item) => sum + Number(item.paidPassengers || 0),
          0
        );
        const returnRevenue = dayReturns.reduce(
          (sum, item) => sum + Number(item.totalRevenue || 0),
          0
        );
        return {
          dateKey,
          reports,
          timeGroups: groupedTimes,
          trips: reports.length,
          // إجمالي التحصيل = العادية + العودة
          revenue: revenue + returnRevenue,
          returnPassengers,
          returnRevenue,
          passengers,
          oneWay,
          roundTrip,
          subscribers,
        };
      })
      .sort((a, b) => {
        if (a.dateKey === "غير محدد") return 1;
        if (b.dateKey === "غير محدد") return -1;
        return b.dateKey.localeCompare(a.dateKey);
      });
  }, [filteredReports, filteredReturns]);
  // إجماليات التقارير المعروضة
  const reportsRevenue =
    filteredReports.reduce(
      (sum, report) => sum + Number(report.totalRevenue || 0),
      0
    ) +
    filteredReturns.reduce(
      (sum, item) => sum + Number(item.totalRevenue || 0),
      0
    );
 
  // فتح وإغلاق يوم معين
  const toggleDay = (dateKey: string) => {
    setExpandedDays((current) =>
      current.includes(dateKey)
        ? current.filter((date) => date !== dateKey)
        : [...current, dateKey]
    );
  };
  return (
    <main
      dir="rtl"
      className="min-h-screen bg-[#f4f6fb] text-slate-800"
    >
      <div className="flex min-h-screen">
        {/* Main Content */}
        <section className="min-w-0 flex-1 p-4 md:p-7 lg:p-9">
          {/* Header */}
          <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="mb-2 text-sm font-bold text-blue-600">
                مرحباً بك في لوحة الإدارة 👋
              </p>
              <h1 className="text-2xl font-black text-slate-900 md:text-3xl">
                لوحة تحكم المدير
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                تابع الرحلات والمساعدين والتحصيلات من مكان واحد
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={loadReports}
                disabled={loading}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
              >
                {loading ? "جاري التحديث..." : "تحديث 🔄"}
              </button>
              <div className="hidden text-left sm:block">
                <p className="text-sm font-bold">صاحب الشركة</p>
                <p className="mt-1 text-xs text-slate-400">
                  مدير النظام
                </p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-2xl shadow-sm">
                👤
              </div>
            </div>
          </header>
          {/* Error / limit notice */}
          {error && (
            <div className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-bold text-red-700">{error}</p>
              <button
                type="button"
                onClick={loadReports}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700"
              >
                إعادة المحاولة
              </button>
            </div>
          )}
          {!error && savedReports.length >= API_LIMIT && (
            <div className="mb-7 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900">
              المعروض آخر {API_LIMIT} رحلة بس. شوف صفحة الإيرادات للأرقام الكاملة.
            </div>
          )}
          {/* إجمالي أعداد الطلاب والرحلات */}
          <section className="mb-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">
                إجمالي أعداد الطلاب والرحلات
              </h2>
              <select
                value={statsMonth}
                onChange={(event) => setStatsMonth(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="all">كل الشهور</option>
                {availableMonths.map((month) => (
                  <option key={month} value={month}>
                    {month}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard
                title="ذهاب فقط"
                value={statsTotals.oneWay.toLocaleString("ar-EG")}
                subtitle={`إجمالي طلاب الذهاب فقط · ${statsPeriodLabel}`}
                icon="➡️"
              />
              <StatCard
                title="ذهاب وعودة"
                value={statsTotals.roundTrip.toLocaleString("ar-EG")}
                subtitle={`إجمالي طلاب الذهاب والعودة · ${statsPeriodLabel}`}
                icon="🔄"
              />
              <StatCard
                title="الاشتراكات"
                value={statsTotals.subscribers.toLocaleString("ar-EG")}
                subtitle={`إجمالي المشتركين · ${statsPeriodLabel}`}
                icon="🪪"
              />
              <StatCard
                title="عدد الرحلات"
                value={statsTotals.trips.toLocaleString("ar-EG")}
                subtitle={`إجمالي عدد الرحلات · ${statsPeriodLabel}`}
                icon="🚌"
              />
              <StatCard
                title="عودة فقط"
                value={statsTotals.returnPassengers.toLocaleString("ar-EG")}
                subtitle={`إجمالي طلاب العودة فقط · ${statsPeriodLabel}`}
                icon="↩️"
              />
            </div>
          </section>
          {/* Reports Section */}
          <section className="mb-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 p-5 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-xl">
                    📋
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900">
                      تقارير المساعدين
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      التقارير المرسلة من المساعدين مرتبة حسب اليوم
                    </p>
                  </div>
                </div>
                {/* Today / All Days */}
                <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setReportPeriod("today");
                      setExpandedDays([]);
                    }}
                    className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
                      reportPeriod === "today"
                        ? "bg-white text-blue-700 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    اليوم
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportPeriod("all");
                      setExpandedDays([]);
                    }}
                    className={`rounded-lg px-4 py-2 text-sm font-bold transition ${
                      reportPeriod === "all"
                        ? "bg-white text-blue-700 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    آخر 30 يوم
                  </button>
                </div>
              </div>
              {/* Reports Summary */}
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-blue-50 p-4">
                  <p className="text-xs font-semibold text-blue-700">
                    عدد التقارير المعروضة
                  </p>
                  <p className="mt-2 text-2xl font-black text-blue-800">
                    {filteredReports.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-emerald-50 p-4">
                  <p className="text-xs font-semibold text-emerald-700">
                    إجمالي التحصيل بالتقارير
                  </p>
                  <p className="mt-2 text-xl font-black text-emerald-800">
                    {formatMoney(reportsRevenue)}
                  </p>
                </div>
                
              </div>
              {/* Search */}
              <div className="relative mt-5">
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
                  🔎
                </span>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ابحث باسم المساعد أو الأتوبيس..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-4 pr-11 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>
            {/* Reports List */}
            <div className="p-5 md:p-7">
              {loading ? (
                <div className="py-16 text-center text-slate-500">
                  جاري تحميل التقارير...
                </div>
              ) : dailyReports.length === 0 ? (
                <div className="py-16 text-center">
                  <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-100 text-4xl">
                    📭
                  </div>
                  <h3 className="text-lg font-black text-slate-700">
                    لا توجد تقارير حالياً
                  </h3>
                  <p className="mt-2 text-sm text-slate-400">
                    عندما يقوم المساعد بتسجيل رحلة وإرسالها ستظهر هنا
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Group Reports By Day */}
                  {dailyReports.map((day) => {
                    const isDayExpanded = expandedDays.includes(
                      day.dateKey
                    );
                    return (
                      <section
                        key={day.dateKey}
                        className="overflow-hidden rounded-2xl border border-slate-200"
                      >
                        {/* Day Heading */}
                        <div className="flex flex-wrap items-center justify-between gap-4 bg-blue-50/70 p-4 md:p-5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-2xl shadow-sm">
                              📅
                            </div>
                            <div>
                              <h3 className="text-base font-black text-blue-950 md:text-lg">
                                {formatDayTitle(day.dateKey)}
                              </h3>
                              <p className="mt-1 text-xs text-blue-600">
                                {day.trips.toLocaleString("ar-EG")} رحلة
                                {" · "}
                                {/* حذفنا كام طالب **************************  */}
                                {day.timeGroups.length.toLocaleString("ar-EG")} موعد
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            <div className="text-left">
                              <p className="text-xs text-slate-500">
                                إجمالي التحصيل
                              </p>
                              <p className="text-lg font-black text-emerald-700">
                                {formatMoney(day.revenue)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleDay(day.dateKey)}
                              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700"
                            >
                              {isDayExpanded
                                ? "إخفاء التفاصيل ▲"
                                : "عرض التفاصيل ▼"}
                            </button>
                          </div>
                        </div>
                        {/* Day Details */}
                        {isDayExpanded && (
                          <div className="space-y-5 p-4 md:p-5">
                            {/* Daily Summary */}
                            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                              <div className="rounded-xl bg-slate-50 p-3">
                                <p className="text-xs text-slate-500">
                                  عدد الرحلات
                                </p>
                                <p className="mt-2 text-xl font-black">
                                  {day.trips}
                                </p>
                              </div>
                              <div className="rounded-xl bg-slate-50 p-3">
                                <p className="text-xs text-slate-500">
                                  ذهاب فقط
                                </p>
                                <p className="mt-2 text-xl font-black">
                                  {day.oneWay}
                                </p>
                              </div>
                              <div className="rounded-xl bg-slate-50 p-3">
                                <p className="text-xs text-slate-500">
                                  ذهاب وعودة
                                </p>
                                <p className="mt-2 text-xl font-black">
                                  {day.roundTrip}
                                </p>
                              </div>
                              <div className="rounded-xl bg-slate-50 p-3">
                                <p className="text-xs text-slate-500">
                                  الاشتراكات
                                </p>
                                <p className="mt-2 text-xl font-black">
                                  {day.subscribers}
                                </p>
                              </div>
                              <div className="rounded-xl bg-slate-50 p-3">
                                <p className="text-xs text-slate-500">
                                  عودة فقط
                                </p>
                                <p className="mt-2 text-xl font-black">
                                  {day.returnPassengers}
                                </p>
                              </div>
                            </div>
                            {/* Group Reports By Time */}
                            {day.timeGroups.map((group) => (
                              <section
                                key={`${day.dateKey}-${group.time}`}
                                className="space-y-3"
                              >
                                {/* Time Heading */}
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-xl">
                                      🕒
                                    </div>
                                    <div>
                                      <h4 className="font-black text-blue-900">
                                        {group.time}
                                      </h4>
                                      <p className="mt-1 text-xs text-blue-600">
                                        {group.reports.length.toLocaleString(
                                          "ar-EG"
                                        )}{" "}
                                        تقرير رحلة
                                      </p>
                                    </div>
                                  </div>
                                  <div className="text-sm font-bold text-blue-800">
                                    {formatMoney(
                                      group.reports.reduce(
                                        (sum, report) =>
                                          sum +
                                          Number(
                                            report.totalRevenue || 0
                                          ),
                                        0
                                      )
                                    )}
                                  </div>
                                </div>
                                {/* Reports Under This Time */}
                                <div className="space-y-3 border-r-2 border-blue-100 pr-2">
                                  {group.reports.map(
                                    (report, index) => (
                                      <article
                                        key={`${report.id}-${report.reportIndex}-${index}`}
                                        className="overflow-hidden rounded-2xl border border-slate-200 transition hover:border-blue-200 hover:shadow-md"
                                      >
                                        <div className="p-4 md:p-5">
                                          {/* Report Header */}
                                          <div className="flex flex-wrap items-start justify-between gap-4">
                                            <div className="flex items-start gap-3">
                                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-2xl">
                                                🚌
                                              </div>
                                              <div>
                                                <h3 className="text-lg font-black text-slate-900">
                                                  {report.bus ? `أتوبيس ${report.bus}` : "رحلة"}
                                                </h3>
                                                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                                                  <span>
                                                    🚌 {report.bus ||
                                                      "غير محدد"}
                                                  </span>
                                                  <span>
                                                    🕒 {report.time ||
                                                      "غير محدد"}
                                                  </span>
                                                </div>
                                              </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-2">
                                              <span className="rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                                                ✓ تم استلام التقرير
                                              </span>
                                              <p className="text-xs text-slate-400">
                                                المساعد:{" "}
                                                <span className="font-bold text-slate-700">
                                                  {report.supervisorName ||
                                                    "غير محدد"}
                                                </span>
                                              </p>
                                            </div>
                                          </div>
                                          {/* Report Numbers */}
                                          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                            <div className="rounded-xl bg-slate-50 p-3">
                                              <p className="text-xs text-slate-500">
                                                ذهاب فقط
                                              </p>
                                              <p className="mt-2 text-xl font-black text-slate-800">
                                                {report.oneWay || 0}
                                              </p>
                                              <p className="mt-1 text-[11px] text-slate-400">
                                                طالب
                                              </p>
                                            </div>
                                            <div className="rounded-xl bg-slate-50 p-3">
                                              <p className="text-xs text-slate-500">
                                                ذهاب وعودة
                                              </p>
                                              <p className="mt-2 text-xl font-black text-slate-800">
                                                {report.roundTrip || 0}
                                              </p>
                                              <p className="mt-1 text-[11px] text-slate-400">
                                                طالب
                                              </p>
                                            </div>
                                            <div className="rounded-xl bg-slate-50 p-3">
                                              <p className="text-xs text-slate-500">
                                                الاشتراكات
                                              </p>
                                              <p className="mt-2 text-xl font-black text-slate-800">
                                                {report.subscribers || 0}
                                              </p>
                                              <p className="mt-1 text-[11px] text-slate-400">
                                                مشترك
                                              </p>
                                            </div>
                                            {/*     عملنا تعديل هنا مسحت اجمالي الركاب g*/}
                                          </div>
                                          {/* Revenue */}
                                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-gradient-to-l from-emerald-50 to-green-50 p-4">
                                            <div className="flex items-center gap-3">
                                              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-xl">
                                                💰
                                              </div>
                                              <div>
                                                <p className="text-xs text-emerald-700">
                                                  إجمالي التحصيل
                                                </p>
                                                <p className="mt-1 text-xl font-black text-emerald-800">
                                                  {formatMoney(
                                                    Number(
                                                      report.totalRevenue ||
                                                        0
                                                    )
                                                  )}
                                                </p>
                                              </div>
                                            </div>
                                          </div>
                                          {/* Full Report Details */}
                                          <div className="mt-4">
                                            <h4 className="mb-3 font-black text-slate-800">
                                              تفاصيل التقرير
                                            </h4>
                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                                                <p className="text-xs text-slate-400">
                                                  اسم المساعد
                                                </p>
                                                <p className="mt-2 font-bold">
                                                  {report.supervisorName ||
                                                    "غير محدد"}
                                                </p>
                                              </div>
                                              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                                                <p className="text-xs text-slate-400">
                                                  رقم الأتوبيس
                                                </p>
                                                <p className="mt-2 font-bold">
                                                  {report.bus ||
                                                    "غير محدد"}
                                                </p>
                                              </div>
                                              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                                                <p className="text-xs text-slate-400">
                                                  موعد الرحلة
                                                </p>
                                                <p className="mt-2 font-bold">
                                                  {report.time ||
                                                    "غير محدد"}
                                                </p>
                                              </div>
                                              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                                                <p className="text-xs text-slate-400">
                                                  تاريخ الرحلة
                                                </p>
                                                <p className="mt-2 font-bold">
                                                  {formatDayTitle(day.dateKey)}
                                                </p>
                                              </div>
                                              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                                                <p className="text-xs text-slate-400">
                                                  وقت إرسال التقرير
                                                </p>
                                                <p className="mt-2 font-bold">
                                                  {formatCreatedTime(
                                                    report.createdAt
                                                  )}
                                                </p>
                                              </div>
                                            </div>
                                            {/* Assistant Notes */}
                                            {report.notes ? (
                                              <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50 p-4">
                                                <p className="mb-2 text-xs font-bold text-amber-700">
                                                  📝 ملاحظات المساعد
                                                </p>
                                                <p className="text-sm text-amber-900">
                                                  {report.notes}
                                                </p>
                                              </div>
                                            ) : (
                                              <p className="mt-3 text-xs text-slate-400">
                                                لا توجد ملاحظات مضافة لهذا التقرير.
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                      </article>
                                    )
                                  )}
                                </div>
                              </section>
                            ))}
                            {/* Daily Total */}
                            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                              <p className="text-sm font-black text-blue-900">
                                إجمالي اليوم
                              </p>
                              <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                                <p>
                                  ذهاب فقط:{" "}
                                  <strong>{day.oneWay}</strong>
                                </p>
                                <p>
                                  ذهاب وعودة:{" "}
                                  <strong>{day.roundTrip}</strong>
                                </p>
                                <p>
                                  اشتراكات:{" "}
                                  <strong>{day.subscribers}</strong>
                                </p>
                              </div>
                              <div className="mt-3">
                                <p className="text-sm">
                                  عودة فقط:{" "}
                                  <strong>{day.returnPassengers}</strong>
                                </p>
                                <p className="mt-1 text-xs font-light text-slate-500">
                                  جابت {formatMoney(day.returnRevenue)}
                                </p>
                              </div>
                              <div className="mt-3 border-t border-blue-200 pt-3">
                                <p className="font-black text-green-700">
                                  إجمالي التحصيل:{" "}
                                  {formatMoney(day.revenue)}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
          <footer className="mt-10 pb-4 text-center text-xs text-slate-400">
            نظام إدارة شركة نقل طلاب الجامعات ©
          </footer>
        </section>
      </div>
    </main>
  );
}
