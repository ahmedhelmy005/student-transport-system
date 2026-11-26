"use client";



import { useEffect, useMemo, useState } from "react";



const trips = [

  {

    id: "TR-001",

    bus: "BUS-01",

    time: "07:00 صباحاً",

    assistant: "أحمد محمد",

    oneWay: 20,

    roundTrip: 15,

    subscribers: 10,

    status: "جارية",

  },

  {

    id: "TR-002",

    bus: "BUS-02",

    time: "07:00 صباحاً",

    assistant: "محمد علي",

    oneWay: 18,

    roundTrip: 12,

    subscribers: 8,

    status: "جارية",

  },

  {

    id: "TR-003",

    bus: "BUS-03",

    time: "08:30 صباحاً",

    assistant: "محمود حسن",

    oneWay: 25,

    roundTrip: 10,

    subscribers: 12,

    status: "مكتملة",

  },

  {

    id: "TR-004",

    bus: "BUS-04",

    time: "10:00 صباحاً",

    assistant: "إبراهيم أحمد",

    oneWay: 15,

    roundTrip: 20,

    subscribers: 5,

    status: "قادمة",

  },

];



const ONE_WAY_PRICE = 20;

const ROUND_TRIP_PRICE = 35;



type TripReport = {

  id: number | string;

  trip?: string;

  bus?: string;

  time?: string;

  assistantName?: string;

  oneWay?: number;

  roundTrip?: number;

  subscribers?: number;

  totalPassengers?: number;

  totalRevenue?: number;

  notes?: string;

  date?: string;

  createdAt?: string;

};



type DatedTripReport = TripReport & {

  dateKey: string;

  reportIndex: number;

};



function toEnglishDigits(value: string) {

  return value

    .replace(/[٠-٩]/g, (digit) =>

      String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))

    )

    .replace(/[۰-۹]/g, (digit) =>

      String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))

    );

}



// استخراج التاريخ من التقرير

function getReportDateKey(report: TripReport): string {

  const rawDate = toEnglishDigits(

    String(report.date || report.createdAt || "")

  )

    .replace(/[\u200e\u200f]/g, "")

    .trim();



  if (!rawDate) return "غير محدد";



  // صيغة YYYY-MM-DD

  const isoMatch = rawDate.match(

    /^(\d{4})-(\d{1,2})-(\d{1,2})/

  );



  if (isoMatch) {

    const [, year, month, day] = isoMatch;



    return `${year}-${month.padStart(2, "0")}-${day.padStart(

      2,

      "0"

    )}`;

  }



  // صيغة DD/MM/YYYY

  const localMatch = rawDate.match(

    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/

  );



  if (localMatch) {

    const [, day, month, year] = localMatch;



    return `${year}-${month.padStart(2, "0")}-${day.padStart(

      2,

      "0"

    )}`;

  }



  const parsed = new Date(rawDate);



  if (!Number.isNaN(parsed.getTime())) {

    return [

      parsed.getFullYear(),

      String(parsed.getMonth() + 1).padStart(2, "0"),

      String(parsed.getDate()).padStart(2, "0"),

    ].join("-");

  }



  return "غير محدد";

}



// تاريخ اليوم

function getTodayKey() {

  const today = new Date();



  return [

    today.getFullYear(),

    String(today.getMonth() + 1).padStart(2, "0"),

    String(today.getDate()).padStart(2, "0"),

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



export default function OwnerDashboard() {

  const [selectedTrip, setSelectedTrip] = useState<string | null>(

    null

  );



  const [savedReports, setSavedReports] = useState<TripReport[]>([]);



  // الافتراضي: عرض جميع الأيام

  const [reportPeriod, setReportPeriod] = useState<"today" | "all">(

    "all"

  );



  const [searchTerm, setSearchTerm] = useState("");



  // الأيام المفتوحة

  const [expandedDays, setExpandedDays] = useState<string[]>([]);



  useEffect(() => {

    const loadData = () => {

      try {

        const reportsData = localStorage.getItem("tripReports");



        if (reportsData) {

          const parsed = JSON.parse(reportsData);



          setSavedReports(Array.isArray(parsed) ? parsed : []);

        } else {

          setSavedReports([]);

        }

      } catch (error) {

        console.error("Error loading reports:", error);

        setSavedReports([]);

      }

    };



    loadData();



    window.addEventListener("storage", loadData);



    return () => {

      window.removeEventListener("storage", loadData);

    };

  }, []);



  const selected = trips.find(

    (trip) => trip.id === selectedTrip

  );



  const todayKey = getTodayKey();



  // إضافة التاريخ الموحد لكل تقرير

  const reportsWithDates = useMemo<DatedTripReport[]>(

    () =>

      savedReports.map((report, index) => ({

        ...report,

        dateKey: getReportDateKey(report),

        reportIndex: index,

      })),

    [savedReports]

  );



  // عدد تقارير المساعدين اليوم

  const todayReportsCount = reportsWithDates.filter(

    (report) => report.dateKey === todayKey

  ).length;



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

          String(report.trip || "")

            .toLowerCase()

            .includes(search) ||

          String(report.bus || "")

            .toLowerCase()

            .includes(search) ||

          String(report.assistantName || "")

            .toLowerCase()

            .includes(search)

        );

      })

      .slice()

      .reverse();

  }, [

    reportsWithDates,

    reportPeriod,

    todayKey,

    searchTerm,

  ]);



  // تجميع التقارير حسب اليوم ثم حسب الساعة

  const dailyReports = useMemo(() => {

    const grouped = new Map<string, DatedTripReport[]>();



    filteredReports.forEach((report) => {

      const dateKey = report.dateKey;



      const existing = grouped.get(dateKey) || [];



      existing.push(report);



      grouped.set(dateKey, existing);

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



        return {

          dateKey,

          reports,

          timeGroups: groupedTimes,

          trips: reports.length,

          revenue,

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

  }, [filteredReports]);



  // إجماليات التقارير المعروضة

  const reportsRevenue = filteredReports.reduce(

    (sum, report) =>

      sum + Number(report.totalRevenue || 0),

    0

  );



  const reportsPassengers = filteredReports.reduce(

    (sum, report) => sum + getPassengerCount(report),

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



          {/* Local storage notice */}

          <div className="mb-7 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">

            <span className="text-xl">⚠️</span>



            <div>

              <p className="text-sm font-bold text-amber-900">

                تنبيه بخصوص حفظ البيانات

              </p>



              <p className="mt-1 text-xs text-amber-700">

                البيانات محفوظة محلياً على هذا المتصفح في المرحلة الحالية.

              </p>

            </div>

          </div>



          {/* Today's Trips Count */}

          <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-1">

              <div className="flex items-start justify-between">

                <div>

                  <p className="text-sm font-semibold text-slate-500">

                    عدد رحلات اليوم

                  </p>



                  <h2 className="mt-4 text-2xl font-black text-indigo-600">

                    {todayReportsCount}

                  </h2>

                </div>



                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-2xl">

                  🚌

                </div>

              </div>



              <p className="mt-4 text-xs text-slate-400">

                عدد التقارير التي أرسلها المساعدون اليوم

              </p>

            </div>

          </div>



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

                    كل الأيام

                  </button>

                </div>

              </div>



              {/* Reports Summary */}

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">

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



                <div className="rounded-2xl bg-violet-50 p-4">

                  <p className="text-xs font-semibold text-violet-700">

                    إجمالي الركاب بالتقارير

                  </p>



                  <p className="mt-2 text-2xl font-black text-violet-800">

                    {reportsPassengers.toLocaleString("ar-EG")}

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

                  placeholder="ابحث باسم المساعد أو الأتوبيس أو الرحلة..."

                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-4 pr-11 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"

                />

              </div>

            </div>



            {/* Reports List */}

            <div className="p-5 md:p-7">

              {dailyReports.length === 0 ? (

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

                                {day.passengers.toLocaleString("ar-EG")} طالب

                                {" · "}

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



                              <div className="rounded-xl bg-blue-50 p-3">

                                <p className="text-xs text-blue-600">

                                  إجمالي الركاب

                                </p>



                                <p className="mt-2 text-xl font-black text-blue-800">

                                  {day.passengers}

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

                                                  {report.trip ||

                                                    "رحلة بدون اسم"}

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

                                                  {report.assistantName ||

                                                    "غير محدد"}

                                                </span>

                                              </p>

                                            </div>

                                          </div>



                                          {/* Report Numbers */}

                                          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">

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



                                            <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">

                                              <p className="text-xs text-blue-600">

                                                إجمالي الركاب

                                              </p>



                                              <p className="mt-2 text-xl font-black text-blue-800">

                                                {getPassengerCount(report)}

                                              </p>



                                              <p className="mt-1 text-[11px] text-blue-500">

                                                طالب

                                              </p>

                                            </div>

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

                                                  {report.assistantName ||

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

                                                  {report.date ||

                                                    formatDayTitle(

                                                      day.dateKey

                                                    )}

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



                                              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">

                                                <p className="text-xs text-slate-400">

                                                  رقم التقرير

                                                </p>



                                                <p className="mt-2 font-bold">

                                                  {report.id}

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



                              <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">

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



                                <p>

                                  الركاب:{" "}

                                  <strong>{day.passengers}</strong>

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



          {/* Sample Trips */}

          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 md:p-7">

              <div>

                <h2 className="text-xl font-black text-slate-900">

                  الرحلات التجريبية

                </h2>



                <p className="mt-1 text-sm text-slate-500">

                  أمثلة توضيحية لشكل الرحلات في النظام

                </p>

              </div>



              <span className="rounded-xl bg-blue-50 px-4 py-2 text-sm font-bold text-blue-700">

                {trips.length} رحلات

              </span>

            </div>



            <div className="overflow-x-auto">

              <table className="w-full min-w-[800px] text-right">

                <thead>

                  <tr className="bg-slate-50 text-xs text-slate-500">

                    <th className="p-4">الأتوبيس</th>

                    <th className="p-4">الموعد</th>

                    <th className="p-4">المساعد</th>

                    <th className="p-4">ذهاب فقط</th>

                    <th className="p-4">ذهاب وعودة</th>

                    <th className="p-4">اشتراكات</th>

                    <th className="p-4">التحصيل المتوقع</th>

                    <th className="p-4">الحالة</th>

                    <th className="p-4">التفاصيل</th>

                  </tr>

                </thead>



                <tbody>

                  {trips.map((trip) => {

                    const revenue =

                      trip.oneWay * ONE_WAY_PRICE +

                      trip.roundTrip * ROUND_TRIP_PRICE;



                    return (

                      <tr

                        key={trip.id}

                        className="border-b border-slate-100 transition hover:bg-blue-50/40"

                      >

                        <td className="p-4 font-black">

                          {trip.bus}

                        </td>



                        <td className="p-4 text-sm">

                          {trip.time}

                        </td>



                        <td className="p-4 text-sm">

                          {trip.assistant}

                        </td>



                        <td className="p-4">

                          {trip.oneWay}

                        </td>



                        <td className="p-4">

                          {trip.roundTrip}

                        </td>



                        <td className="p-4">

                          {trip.subscribers}

                        </td>



                        <td className="p-4 font-black text-emerald-700">

                          {formatMoney(revenue)}

                        </td>



                        <td className="p-4">

                          <span

                            className={`rounded-full px-3 py-1 text-xs font-bold ${

                              trip.status === "جارية"

                                ? "bg-emerald-50 text-emerald-700"

                                : trip.status === "قادمة"

                                  ? "bg-amber-50 text-amber-700"

                                  : "bg-slate-100 text-slate-600"

                            }`}

                          >

                            {trip.status}

                          </span>

                        </td>



                        <td className="p-4">

                          <button

                            type="button"

                            onClick={() =>

                              setSelectedTrip(trip.id)

                            }

                            className="text-sm font-bold text-blue-600 hover:text-blue-800"

                          >

                            عرض التفاصيل

                          </button>

                        </td>

                      </tr>

                    );

                  })}

                </tbody>

              </table>

            </div>

          </section>



          {/* Selected Trip Details */}

          {selected && (

            <section className="mt-6 rounded-3xl border border-blue-100 bg-white p-6 shadow-sm">

              <div className="mb-5 flex items-center justify-between">

                <div>

                  <p className="mb-1 text-xs font-bold text-blue-600">

                    تفاصيل الرحلة

                  </p>



                  <h2 className="text-xl font-black">

                    {selected.bus}

                  </h2>

                </div>



                <button

                  type="button"

                  onClick={() => setSelectedTrip(null)}

                  className="rounded-xl bg-red-50 px-4 py-2 text-sm font-bold text-red-600 hover:bg-red-100"

                >

                  إغلاق ✕

                </button>

              </div>



              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">

                <div className="rounded-2xl bg-slate-50 p-4">

                  <p className="text-xs text-slate-500">

                    المساعد

                  </p>



                  <p className="mt-2 font-bold">

                    {selected.assistant}

                  </p>

                </div>



                <div className="rounded-2xl bg-slate-50 p-4">

                  <p className="text-xs text-slate-500">

                    إجمالي الركاب

                  </p>



                  <p className="mt-2 font-bold">

                    {selected.oneWay +

                      selected.roundTrip +

                      selected.subscribers}

                  </p>

                </div>



                <div className="rounded-2xl bg-slate-50 p-4">

                  <p className="text-xs text-slate-500">

                    موعد الرحلة

                  </p>



                  <p className="mt-2 font-bold">

                    {selected.time}

                  </p>

                </div>



                <div className="rounded-2xl bg-emerald-50 p-4">

                  <p className="text-xs text-emerald-700">

                    التحصيل المتوقع

                  </p>



                  <p className="mt-2 font-black text-emerald-800">

                    {formatMoney(

                      selected.oneWay * ONE_WAY_PRICE +

                        selected.roundTrip * ROUND_TRIP_PRICE

                    )}

                  </p>

                </div>

              </div>

            </section>

          )}



          <footer className="mt-10 pb-4 text-center text-xs text-slate-400">

            نظام إدارة شركة نقل طلاب الجامعات ©

          </footer>

        </section>

      </div>

    </main>

  );

}