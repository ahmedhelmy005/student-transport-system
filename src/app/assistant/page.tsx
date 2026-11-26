
"use client";

import { useEffect, useMemo, useState } from "react";

const ONE_WAY_PRICE = 45;
const ROUND_TRIP_PRICE = 80;

const timeOptions = [
  "06:00 صباحًا",
  "07:00 صباحًا",
  "08:00 صباحًا",
  "09:00 صباحًا",
  "10:00 صباحًا",
  "11:00 صباحًا",
  "12:00 ظهرًا",
];

type AssistantExpense = {
  id: number;
  assistantName: string;
  title: string;
  amount: number;
  notes: string;
  date: string;
  createdAt: string;
  submitted: boolean;
};

type DailySubmission = {
  id: string;
  assistantName: string;
  date: string;
  tripsCount: number;
  totalPassengers: number;
  totalRevenue: number;
  totalExpenses: number;
  net: number;
  expenses: AssistantExpense[];
  submittedAt: string;
};

function getLocalDateKey() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getArabicDate(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00`);

  return date.toLocaleDateString("ar-EG", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function getItemDate(item: any) {
  if (item.createdAt) {
    const date = new Date(item.createdAt);

    if (!Number.isNaN(date.getTime())) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");

      return `${year}-${month}-${day}`;
    }
  }

  return "";
}

export default function AssistantPage() {
  const [assistantName, setAssistantName] = useState("");
  const [assistants, setAssistants] = useState<string[]>([]);

  const [bus, setBus] = useState("");
  const [time, setTime] = useState("");
  const [oneWay, setOneWay] = useState("0");
  const [roundTrip, setRoundTrip] = useState("0");
  const [subscribers, setSubscribers] = useState("0");
  const [notes, setNotes] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  // المصروفات
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseNotes, setExpenseNotes] = useState("");
  const [expenses, setExpenses] = useState<AssistantExpense[]>([]);

  // التقارير
  const [tripReports, setTripReports] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<DailySubmission[]>([]);

  const [today, setToday] = useState("");

  useEffect(() => {
    setToday(getLocalDateKey());

    const loadData = () => {
      try {
        const savedAssistants = JSON.parse(
          localStorage.getItem("assistants") || "[]"
        );

        setAssistants(
          Array.isArray(savedAssistants) ? savedAssistants : []
        );

        const savedName = localStorage.getItem("assistantName");

        if (
          savedName &&
          Array.isArray(savedAssistants) &&
          savedAssistants.includes(savedName)
        ) {
          setAssistantName(savedName);
        }

        setTripReports(
          JSON.parse(localStorage.getItem("tripReports") || "[]")
        );

        setExpenses(
          JSON.parse(localStorage.getItem("assistantExpenses") || "[]")
        );

        setSubmissions(
          JSON.parse(
            localStorage.getItem("assistantDailySubmissions") || "[]"
          )
        );
      } catch {
        setAssistants([]);
        setTripReports([]);
        setExpenses([]);
        setSubmissions([]);
      }
    };

    loadData();

    window.addEventListener("storage", loadData);

    return () => {
      window.removeEventListener("storage", loadData);
    };
  }, []);

  const totalPassengers =
    (Number(oneWay) || 0) +
    (Number(roundTrip) || 0) +
    (Number(subscribers) || 0);

  const totalRevenue = useMemo(() => {
    return (
      (Number(oneWay) || 0) * ONE_WAY_PRICE +
      (Number(roundTrip) || 0) * ROUND_TRIP_PRICE
    );
  }, [oneWay, roundTrip]);

  // رحلات المشرف المسجلة اليوم
  const todayTrips = useMemo(() => {
    return tripReports.filter(
      (report) =>
        report.assistantName === assistantName &&
        getItemDate(report) === today
    );
  }, [tripReports, assistantName, today]);

  const todayRevenue = todayTrips.reduce(
    (sum, report) => sum + (Number(report.totalRevenue) || 0),
    0
  );

  const todayPassengers = todayTrips.reduce(
    (sum, report) => sum + (Number(report.totalPassengers) || 0),
    0
  );

  // مصروفات المشرف المسجلة اليوم
  const todayExpenses = useMemo(() => {
    return expenses.filter(
      (expense) =>
        expense.assistantName === assistantName &&
        expense.date === today
    );
  }, [expenses, assistantName, today]);

  const totalExpenses = todayExpenses.reduce(
    (sum, expense) => sum + expense.amount,
    0
  );

  const net = todayRevenue - totalExpenses;

  const todaySubmission = submissions.find(
    (submission) =>
      submission.assistantName === assistantName &&
      submission.date === today
  );

  function handlePreview() {
    if (!assistantName) {
      alert("من فضلك اختار اسمك من القائمة");
      return;
    }

    if (!bus.trim()) {
      alert("من فضلك اكتب رقم أو اسم الأتوبيس");
      return;
    }

    if (!time) {
      alert("من فضلك حدد ميعاد الأتوبيس");
      return;
    }

    const numbers = [oneWay, roundTrip, subscribers];

    if (
      numbers.some(
        (value) =>
          value.trim() === "" ||
          !Number.isInteger(Number(value)) ||
          Number(value) < 0
      )
    ) {
      alert("من فضلك راجع أعداد الركاب");
      return;
    }

    localStorage.setItem("assistantName", assistantName);
    setShowPreview(true);
  }

  function saveReport() {
    try {
      const reports = JSON.parse(
        localStorage.getItem("tripReports") || "[]"
      );

      reports.push({
        id: Date.now(),
        assistantName,
        trip: `رحلة ${bus}`,
        bus: bus.trim(),
        time,
        oneWay: Number(oneWay),
        roundTrip: Number(roundTrip),
        subscribers: Number(subscribers),
        totalPassengers,
        totalRevenue,
        notes,
        date: new Date().toLocaleDateString("ar-EG"),
        createdAt: new Date().toISOString(),
      });

      localStorage.setItem("tripReports", JSON.stringify(reports));
      setTripReports(reports);

      alert("تم حفظ الرحلة بنجاح");

      resetForm();
    } catch {
      alert("حصلت مشكلة أثناء حفظ الرحلة");
    }
  }

  function resetForm() {
    setBus("");
    setTime("");
    setOneWay("0");
    setRoundTrip("0");
    setSubscribers("0");
    setNotes("");
    setShowPreview(false);
  }

  // إضافة مصروف جديد
  function addExpense() {
    if (!assistantName) {
      alert("من فضلك اختار اسمك الأول");
      return;
    }

    if (!expenseTitle.trim()) {
      alert("من فضلك اكتب اسم المصروف");
      return;
    }

    const amount = Number(expenseAmount);

    if (!expenseAmount.trim() || !Number.isFinite(amount) || amount <= 0) {
      alert("من فضلك اكتب مبلغ صحيح");
      return;
    }

    if (todaySubmission) {
      alert("تم إرسال كشف اليوم للمدير بالفعل");
      return;
    }

    try {
      const savedExpenses = JSON.parse(
        localStorage.getItem("assistantExpenses") || "[]"
      );

      const newExpense: AssistantExpense = {
        id: Date.now(),
        assistantName,
        title: expenseTitle.trim(),
        amount,
        notes: expenseNotes.trim(),
        date: today,
        createdAt: new Date().toISOString(),
        submitted: false,
      };

      const updatedExpenses = [...savedExpenses, newExpense];

      localStorage.setItem(
        "assistantExpenses",
        JSON.stringify(updatedExpenses)
      );

      setExpenses(updatedExpenses);

      setExpenseTitle("");
      setExpenseAmount("");
      setExpenseNotes("");

      alert("تم تسجيل المصروف بنجاح");
    } catch {
      alert("حصلت مشكلة أثناء حفظ المصروف");
    }
  }

  // حذف مصروف قبل إرسال كشف اليوم
  function deleteExpense(expenseId: number) {
    if (todaySubmission) {
      alert("لا يمكن تعديل المصروفات بعد إرسال كشف اليوم");
      return;
    }

    const updatedExpenses = expenses.filter(
      (expense) => expense.id !== expenseId
    );

    localStorage.setItem(
      "assistantExpenses",
      JSON.stringify(updatedExpenses)
    );

    setExpenses(updatedExpenses);
  }

  // تأكيد وإرسال كشف نهاية اليوم
  function submitDailyReport() {
    if (!assistantName) {
      alert("من فضلك اختار اسم المشرف");
      return;
    }

    if (todaySubmission) {
      alert("تم إرسال كشف اليوم بالفعل");
      return;
    }

    if (
      todayTrips.length === 0 &&
      todayExpenses.length === 0
    ) {
      alert("لا توجد رحلات أو مصروفات لإرسالها اليوم");
      return;
    }

    const confirmed = window.confirm(
      `تأكيد إرسال كشف نهاية اليوم؟\n\n` +
        `الإيرادات: ${todayRevenue} جنيه\n` +
        `المصروفات: ${totalExpenses} جنيه\n` +
        `الصافي: ${net} جنيه`
    );

    if (!confirmed) return;

    try {
      const savedSubmissions = JSON.parse(
        localStorage.getItem("assistantDailySubmissions") || "[]"
      );

      const submissionId = `${assistantName}_${today}`;

      const newSubmission: DailySubmission = {
        id: submissionId,
        assistantName,
        date: today,
        tripsCount: todayTrips.length,
        totalPassengers: todayPassengers,
        totalRevenue: todayRevenue,
        totalExpenses,
        net,
        expenses: todayExpenses,
        submittedAt: new Date().toISOString(),
      };

      const updatedSubmissions = [
        ...savedSubmissions.filter(
          (item: DailySubmission) => item.id !== submissionId
        ),
        newSubmission,
      ];

      // حفظ كشف نهاية اليوم للمدير
      localStorage.setItem(
        "assistantDailySubmissions",
        JSON.stringify(updatedSubmissions)
      );

      // تحديد المصروفات بأنها أُرسلت
      const updatedExpenses = expenses.map((expense) =>
        expense.assistantName === assistantName &&
        expense.date === today
          ? { ...expense, submitted: true }
          : expense
      );

      localStorage.setItem(
        "assistantExpenses",
        JSON.stringify(updatedExpenses)
      );

      setExpenses(updatedExpenses);
      setSubmissions(updatedSubmissions);

      alert("تم تأكيد وإرسال كشف نهاية اليوم بنجاح");
    } catch {
      alert("حصلت مشكلة أثناء إرسال كشف اليوم");
    }
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-100 p-4 text-slate-800 md:p-8"
    >
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-medium text-blue-600">
              نظام إدارة نقل الطلاب
            </p>

            <h1 className="text-3xl font-black">لوحة المشرف</h1>

            <p className="mt-2 text-sm text-slate-500">
              تسجيل الرحلات والتحصيل والمصروفات
            </p>
          </div>

          <div className="rounded-2xl bg-white px-5 py-3 shadow-sm">
            <p className="text-xs text-slate-500">المشرف المسؤول</p>
            <p className="font-bold">
              {assistantName || "لم يتم تحديد الاسم"}
            </p>
          </div>
        </header>

        {/* اختيار اسم المشرف */}
        <section className="mb-6 rounded-3xl bg-white p-5 shadow-sm md:p-7">
          <h2 className="mb-4 text-xl font-black">بيانات المشرف</h2>

          <label className="mb-2 block font-bold">اختار اسمك</label>

          {assistants.length > 0 ? (
            <select
              value={assistantName}
              onChange={(e) => {
                setAssistantName(e.target.value);
                localStorage.setItem("assistantName", e.target.value);
                setShowPreview(false);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 outline-none focus:border-blue-500"
            >
              <option value="">-- اختار اسمك من القائمة --</option>

              {assistants.map((assistant) => (
                <option key={assistant} value={assistant}>
                  {assistant}
                </option>
              ))}
            </select>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              لا توجد أسماء مساعدين حتى الآن. اطلب من صاحب الشركة إضافة اسمك
              أولًا من صفحة إدارة المساعدين.
            </div>
          )}
        </section>

        {/* بيانات الأتوبيس */}
        <section className="mb-6 rounded-3xl bg-white p-5 shadow-sm md:p-7">
          <h2 className="mb-2 text-xl font-black">إضافة رحلة جديدة</h2>

          <p className="mb-6 text-sm text-slate-500">
            حدد الأتوبيس وميعاد التحرك
          </p>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block font-bold">
                رقم أو اسم الأتوبيس
              </label>

              <input
                type="text"
                value={bus}
                onChange={(e) => {
                  setBus(e.target.value);
                  setShowPreview(false);
                }}
                placeholder="مثلاً: أتوبيس 1"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-2 block font-bold">ميعاد التحرك</label>

              <select
                value={time}
                onChange={(e) => {
                  setTime(e.target.value);
                  setShowPreview(false);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 outline-none focus:border-blue-500"
              >
                <option value="">-- اختار ساعة التحرك --</option>

                {timeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* إحصائيات الرحلة الحالية */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">إجمالي الركاب</p>
            <p className="mt-2 text-3xl font-black text-blue-600">
              {totalPassengers}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">التحصيل المتوقع</p>
            <p className="mt-2 text-3xl font-black text-green-600">
              {totalRevenue} جنيه
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">الأتوبيس الحالي</p>
            <p className="mt-2 text-xl font-black">
              {bus || "لم يتم الاختيار"}
            </p>
          </div>
        </section>

        {/* تسجيل الركاب */}
        <section className="mb-6 rounded-3xl bg-white p-5 shadow-sm md:p-8">
          <h2 className="mb-6 text-xl font-black">تسجيل بيانات الركاب</h2>

          <div className="mb-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div>
              <label className="mb-2 block font-bold">ذهاب فقط</label>

              <p className="mb-2 text-xs text-slate-500">
                سعر التذكرة: {ONE_WAY_PRICE} جنيه
              </p>

              <input
                type="number"
                min="0"
                step="1"
                value={oneWay}
                onChange={(e) => {
                  setOneWay(e.target.value);
                  setShowPreview(false);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-lg font-bold outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-2 block font-bold">ذهاب وعودة</label>

              <p className="mb-2 text-xs text-slate-500">
                سعر التذكرة: {ROUND_TRIP_PRICE} جنيه
              </p>

              <input
                type="number"
                min="0"
                step="1"
                value={roundTrip}
                onChange={(e) => {
                  setRoundTrip(e.target.value);
                  setShowPreview(false);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-lg font-bold outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-2 block font-bold">المشتركين</label>

              <p className="mb-2 text-xs text-slate-500">
                يتم عدّهم دون تحصيل اشتراك جديد
              </p>

              <input
                type="number"
                min="0"
                step="1"
                value={subscribers}
                onChange={(e) => {
                  setSubscribers(e.target.value);
                  setShowPreview(false);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-lg font-bold outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="mb-6">
            <label className="mb-2 block font-bold">ملاحظات الرحلة</label>

            <textarea
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setShowPreview(false);
              }}
              rows={3}
              placeholder="اكتب أي ملاحظات تخص الرحلة..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 outline-none focus:border-blue-500"
            />
          </div>

          <div className="mb-6 rounded-2xl bg-slate-900 p-5 text-white">
            <div className="flex justify-between py-2">
              <span className="text-slate-300">عدد الركاب</span>
              <strong>{totalPassengers}</strong>
            </div>

            <div className="flex justify-between border-t border-slate-700 py-3">
              <span className="text-slate-300">التحصيل المتوقع</span>
              <strong className="text-xl text-green-400">
                {totalRevenue} جنيه
              </strong>
            </div>
          </div>

          <button
            onClick={handlePreview}
            disabled={assistants.length === 0}
            className="w-full rounded-xl bg-blue-600 p-4 font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            مراجعة بيانات الرحلة
          </button>

          {showPreview && (
            <div className="mt-6 rounded-2xl border border-green-200 bg-green-50 p-5">
              <h3 className="mb-4 text-lg font-black text-green-800">
                مراجعة البيانات قبل التسجيل
              </h3>

              <p className="mb-2">المشرف: {assistantName}</p>
              <p className="mb-2">الأتوبيس: {bus}</p>
              <p className="mb-2">الميعاد: {time}</p>
              <p className="mb-2">ذهاب فقط: {oneWay}</p>
              <p className="mb-2">ذهاب وعودة: {roundTrip}</p>
              <p className="mb-2">المشتركين: {subscribers}</p>
              <p className="mb-2">إجمالي الركاب: {totalPassengers}</p>

              <p className="mb-2 font-bold">
                التحصيل المتوقع: {totalRevenue} جنيه
              </p>

              {notes && <p className="mb-2">الملاحظات: {notes}</p>}

              <button
                onClick={saveReport}
                className="mt-4 w-full rounded-xl bg-green-700 p-4 font-bold text-white transition hover:bg-green-800"
              >
                حفظ الرحلة
              </button>
            </div>
          )}
        </section>

        {/* قسم مصروفات المشرف */}
        <section className="mb-6 rounded-3xl bg-white p-5 shadow-sm md:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-black">مصروفات اليوم</h2>
              <p className="mt-2 text-sm text-slate-500">
                {today ? getArabicDate(today) : ""}
              </p>
            </div>

            {todaySubmission && (
              <span className="rounded-full bg-green-100 px-4 py-2 text-sm font-bold text-green-700">
                تم الإرسال للمدير
              </span>
            )}
          </div>

          {/* ملخص الحساب */}
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-green-50 p-5">
              <p className="text-sm text-slate-500">إيرادات اليوم</p>
              <p className="mt-2 text-2xl font-black text-green-700">
                {todayRevenue} جنيه
              </p>
            </div>

            <div className="rounded-2xl bg-red-50 p-5">
              <p className="text-sm text-slate-500">مصروفات اليوم</p>
              <p className="mt-2 text-2xl font-black text-red-600">
                {totalExpenses} جنيه
              </p>
            </div>

            <div className="rounded-2xl bg-blue-50 p-5">
              <p className="text-sm text-slate-500">صافي حسابك</p>
              <p
                className={`mt-2 text-2xl font-black ${
                  net >= 0 ? "text-blue-700" : "text-red-600"
                }`}
              >
                {net} جنيه
              </p>
            </div>
          </div>

          {/* إضافة مصروف */}
          {!todaySubmission && (
            <div className="mb-6 rounded-2xl border border-slate-200 p-5">
              <h3 className="mb-4 font-black">إضافة مصروف جديد</h3>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold">
                    اسم المصروف
                  </label>

                  <input
                    type="text"
                    value={expenseTitle}
                    onChange={(e) => setExpenseTitle(e.target.value)}
                    placeholder="مثلاً: شراء مياه"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold">
                    المبلغ بالجنيه
                  </label>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    placeholder="مثلاً: 100"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="mt-4">
                <label className="mb-2 block text-sm font-bold">
                  ملاحظات (اختياري)
                </label>

                <textarea
                  value={expenseNotes}
                  onChange={(e) => setExpenseNotes(e.target.value)}
                  rows={2}
                  placeholder="تفاصيل إضافية عن المصروف..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 outline-none focus:border-blue-500"
                />
              </div>

              <button
                onClick={addExpense}
                className="mt-4 w-full rounded-xl bg-blue-600 p-3 font-bold text-white transition hover:bg-blue-700"
              >
                إضافة المصروف
              </button>
            </div>
          )}

          {/* قائمة المصروفات */}
          <div>
            <h3 className="mb-4 font-black">مصروفاتك المسجلة</h3>

            {todayExpenses.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">
                لا توجد مصروفات مسجلة اليوم
              </div>
            ) : (
              <div className="space-y-3">
                {todayExpenses.map((expense) => (
                  <div
                    key={expense.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{expense.title}</p>

                      {expense.notes && (
                        <p className="mt-1 text-sm text-slate-500">
                          {expense.notes}
                        </p>
                      )}

                      <p className="mt-1 text-xs text-slate-400">
                        {new Date(expense.createdAt).toLocaleTimeString(
                          "ar-EG",
                          {
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <p className="font-black text-red-600">
                        {expense.amount} جنيه
                      </p>

                      {!todaySubmission && (
                        <button
                          onClick={() => deleteExpense(expense.id)}
                          className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-600 hover:bg-red-100"
                        >
                          حذف
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* تأكيد وإرسال كشف اليوم */}
          <div className="mt-6 rounded-2xl bg-slate-900 p-5 text-white">
            <h3 className="mb-4 text-lg font-black">
              كشف حساب نهاية اليوم
            </h3>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-300">عدد الرحلات</span>
                <strong>{todayTrips.length}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-300">إجمالي الركاب</span>
                <strong>{todayPassengers}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-300">الإيرادات</span>
                <strong>{todayRevenue} جنيه</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-300">المصروفات</span>
                <strong>{totalExpenses} جنيه</strong>
              </div>

              <div className="flex justify-between border-t border-slate-700 pt-3 text-lg">
                <span>صافي الحساب</span>
                <strong className={net >= 0 ? "text-green-400" : "text-red-400"}>
                  {net} جنيه
                </strong>
              </div>
            </div>

            {todaySubmission ? (
              <div className="mt-5 rounded-xl bg-green-900/40 p-4 text-center text-sm font-bold text-green-300">
                تم إرسال كشف اليوم للمدير بالفعل.
              </div>
            ) : (
              <button
                onClick={submitDailyReport}
                disabled={!assistantName}
                className="mt-5 w-full rounded-xl bg-green-600 p-4 font-bold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-500"
              >
                تأكيد وإرسال كشف نهاية اليوم للمدير
              </button>
            )}
          </div>
        </section>

        <p className="mt-6 text-center text-xs text-slate-400">
          نظام إدارة نقل الطلاب © 2026
        </p>
      </div>
    </main>
  );
}
