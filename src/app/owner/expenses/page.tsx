
"use client";

import { useEffect, useMemo, useState } from "react";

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

type ManagerExpense = {
  id: number;
  title: string;
  category: "company" | "bus" | "driver" | "other";
  amount: number;
  date: string;
  notes: string;
  createdAt: string;
};

type TripReport = {
  id: number;
  assistantName: string;
  totalRevenue: number;
  createdAt?: string;
};

const MANAGER_EXPENSES_KEY = "managerExpenses";

const categories = [
  { value: "company", label: "مصروفات الشركة" },
  { value: "bus", label: "إيجار الأتوبيسات" },
  { value: "driver", label: "أجور السائقين" },
  { value: "other", label: "مصروفات أخرى" },
] as const;

function getTodayKey() {
  const now = new Date();

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
}

function getDateFromTimestamp(value?: string) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(dateKey: string) {
  if (!dateKey) return "";

  return new Date(`${dateKey}T12:00:00`).toLocaleDateString("ar-EG", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatMoney(value: number) {
  return `${value.toLocaleString("ar-EG")} جنيه`;
}

function getCategoryLabel(category: ManagerExpense["category"]) {
  return categories.find((item) => item.value === category)?.label || category;
}

export default function OwnerExpensesPage() {
  const [submissions, setSubmissions] = useState<DailySubmission[]>([]);
  const [tripReports, setTripReports] = useState<TripReport[]>([]);
  const [managerExpenses, setManagerExpenses] = useState<ManagerExpense[]>([]);

  const [selectedDate, setSelectedDate] = useState(getTodayKey());

  const [title, setTitle] = useState("");
  const [category, setCategory] =
    useState<ManagerExpense["category"]>("company");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(getTodayKey());
  const [notes, setNotes] = useState("");

  useEffect(() => {
    const loadData = () => {
      try {
        const savedSubmissions = JSON.parse(
          localStorage.getItem("assistantDailySubmissions") || "[]"
        );

        const savedReports = JSON.parse(
          localStorage.getItem("tripReports") || "[]"
        );

        const savedManagerExpenses = JSON.parse(
          localStorage.getItem(MANAGER_EXPENSES_KEY) || "[]"
        );

        setSubmissions(
          Array.isArray(savedSubmissions) ? savedSubmissions : []
        );

        setTripReports(Array.isArray(savedReports) ? savedReports : []);

        setManagerExpenses(
          Array.isArray(savedManagerExpenses) ? savedManagerExpenses : []
        );
      } catch {
        setSubmissions([]);
        setTripReports([]);
        setManagerExpenses([]);
      }
    };

    loadData();

    window.addEventListener("storage", loadData);

    return () => {
      window.removeEventListener("storage", loadData);
    };
  }, []);

  // التواريخ المتاحة في التقارير والمصروفات
  const availableDates = useMemo(() => {
    const dates = new Set<string>();

    submissions.forEach((item) => {
      if (item.date) dates.add(item.date);
    });

    tripReports.forEach((item) => {
      const date = getDateFromTimestamp(item.createdAt);
      if (date) dates.add(date);
    });

    managerExpenses.forEach((item) => {
      if (item.date) dates.add(item.date);
    });

    dates.add(getTodayKey());

    return Array.from(dates).sort((a, b) => b.localeCompare(a));
  }, [submissions, tripReports, managerExpenses]);

  // إيرادات اليوم من الرحلات المسجلة
  const dailyRevenue = useMemo(() => {
    return tripReports
      .filter(
        (report) => getDateFromTimestamp(report.createdAt) === selectedDate
      )
      .reduce(
        (sum, report) => sum + (Number(report.totalRevenue) || 0),
        0
      );
  }, [tripReports, selectedDate]);

  // كشوف المساعدين المرسلة في التاريخ المحدد
  const dailySubmissions = useMemo(() => {
    return submissions.filter((item) => item.date === selectedDate);
  }, [submissions, selectedDate]);

  // مصروفات المساعدين من الكشوف المرسلة فقط
  const assistantExpenses = useMemo(() => {
    return dailySubmissions.flatMap((submission) =>
      Array.isArray(submission.expenses)
        ? submission.expenses.map((expense) => ({
            ...expense,
            assistantName: expense.assistantName || submission.assistantName,
          }))
        : []
    );
  }, [dailySubmissions]);

  const assistantExpensesTotal = dailySubmissions.reduce(
    (sum, item) => sum + (Number(item.totalExpenses) || 0),
    0
  );

  // مصروفات المدير في التاريخ المحدد
  const dailyManagerExpenses = useMemo(() => {
    return managerExpenses.filter((item) => item.date === selectedDate);
  }, [managerExpenses, selectedDate]);

  const companyExpensesTotal = dailyManagerExpenses
    .filter((item) => item.category === "company")
    .reduce((sum, item) => sum + item.amount, 0);

  const busExpensesTotal = dailyManagerExpenses
    .filter((item) => item.category === "bus")
    .reduce((sum, item) => sum + item.amount, 0);

  const driverExpensesTotal = dailyManagerExpenses
    .filter((item) => item.category === "driver")
    .reduce((sum, item) => sum + item.amount, 0);

  const otherExpensesTotal = dailyManagerExpenses
    .filter((item) => item.category === "other")
    .reduce((sum, item) => sum + item.amount, 0);

  const allExpensesTotal =
    assistantExpensesTotal +
    companyExpensesTotal +
    busExpensesTotal +
    driverExpensesTotal +
    otherExpensesTotal;

  const netProfit = dailyRevenue - allExpensesTotal;

  function saveManagerExpense() {
    const cleanTitle = title.trim();
    const parsedAmount = Number(amount);

    if (!cleanTitle) {
      alert("اكتب اسم المصروف");
      return;
    }

    if (
      !amount.trim() ||
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0
    ) {
      alert("اكتب مبلغ صحيح");
      return;
    }

    if (!expenseDate) {
      alert("اختار تاريخ المصروف");
      return;
    }

    const newExpense: ManagerExpense = {
      id: Date.now(),
      title: cleanTitle,
      category,
      amount: parsedAmount,
      date: expenseDate,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };

    const updated = [...managerExpenses, newExpense];

    try {
      localStorage.setItem(
        MANAGER_EXPENSES_KEY,
        JSON.stringify(updated)
      );

      setManagerExpenses(updated);
      setSelectedDate(expenseDate);

      setTitle("");
      setAmount("");
      setNotes("");

      alert("تم تسجيل المصروف بنجاح");
    } catch {
      alert("حصلت مشكلة أثناء حفظ المصروف");
    }
  }

  function deleteManagerExpense(id: number) {
    if (!confirm("هل أنت متأكد من حذف المصروف؟")) return;

    const updated = managerExpenses.filter((item) => item.id !== id);

    localStorage.setItem(
      MANAGER_EXPENSES_KEY,
      JSON.stringify(updated)
    );

    setManagerExpenses(updated);
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-100 p-4 text-slate-800 md:p-8"
    >
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-bold text-blue-600">
              نظام إدارة نقل الطلاب
            </p>

            <h1 className="text-3xl font-black">المصروفات والأرباح</h1>

            <p className="mt-2 text-sm text-slate-500">
              متابعة مصروفات المساعدين والشركة وصافي الربح
            </p>
          </div>

          <a
            href="/owner"
            className="rounded-xl bg-white px-5 py-3 text-sm font-bold shadow-sm hover:bg-slate-50"
          >
            العودة للوحة التحكم
          </a>
        </header>

        {/* اختيار التاريخ */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm">
          <label className="mb-2 block font-bold">عرض حساب يوم</label>

          <select
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 outline-none focus:border-blue-500"
          >
            {availableDates.map((date) => (
              <option key={date} value={date}>
                {formatDate(date)}
              </option>
            ))}
          </select>

          <p className="mt-3 text-sm text-slate-500">
            التاريخ المحدد: {formatDate(selectedDate)}
          </p>
        </section>

        {/* ملخص الحساب */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">إجمالي الإيرادات</p>
            <p className="mt-3 text-2xl font-black text-green-700">
              {formatMoney(dailyRevenue)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">إجمالي المصروفات</p>
            <p className="mt-3 text-2xl font-black text-red-600">
              {formatMoney(allExpensesTotal)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">صافي الربح</p>
            <p
              className={`mt-3 text-2xl font-black ${
                netProfit >= 0 ? "text-blue-700" : "text-red-600"
              }`}
            >
              {formatMoney(netProfit)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">كشوف المساعدين المرسلة</p>
            <p className="mt-3 text-2xl font-black text-slate-800">
              {dailySubmissions.length}
            </p>
          </div>
        </section>

        {/* تفاصيل المصروفات حسب النوع */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm md:p-6">
          <h2 className="mb-5 text-xl font-black">ملخص المصروفات</h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-xl bg-red-50 p-4">
              <p className="text-sm text-slate-500">مصروفات المساعدين</p>
              <p className="mt-2 text-xl font-black text-red-700">
                {formatMoney(assistantExpensesTotal)}
              </p>
            </div>

            <div className="rounded-xl bg-orange-50 p-4">
              <p className="text-sm text-slate-500">مصروفات الشركة</p>
              <p className="mt-2 text-xl font-black text-orange-700">
                {formatMoney(companyExpensesTotal)}
              </p>
            </div>

            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-sm text-slate-500">إيجار الأتوبيسات</p>
              <p className="mt-2 text-xl font-black text-amber-700">
                {formatMoney(busExpensesTotal)}
              </p>
            </div>

            <div className="rounded-xl bg-purple-50 p-4">
              <p className="text-sm text-slate-500">أجور السائقين</p>
              <p className="mt-2 text-xl font-black text-purple-700">
                {formatMoney(driverExpensesTotal)}
              </p>
            </div>

            <div className="rounded-xl bg-cyan-50 p-4">
              <p className="text-sm text-slate-500">مصروفات أخرى</p>
              <p className="mt-2 text-xl font-black text-cyan-700">
                {formatMoney(otherExpensesTotal)}
              </p>
            </div>
          </div>
        </section>

        {/* إضافة مصروف للمدير */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm md:p-6">
          <h2 className="mb-2 text-xl font-black">إضافة مصروف للشركة</h2>

          <p className="mb-6 text-sm text-slate-500">
            المصروفات التي تضيفها هنا تُحسب ضمن مصروفات الشركة وصافي الربح
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-bold">
                نوع المصروف
              </label>

              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ManagerExpense["category"])
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 outline-none focus:border-blue-500"
              >
                {categories.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">
                اسم المصروف
              </label>

              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً: صيانة أتوبيس أو كهرباء"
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
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="مثلاً: 500"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">
                تاريخ المصروف
              </label>

              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-2 block text-sm font-bold">
              ملاحظات (اختياري)
            </label>

            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="تفاصيل إضافية عن المصروف..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 outline-none focus:border-blue-500"
            />
          </div>

          <button
            onClick={saveManagerExpense}
            className="mt-5 w-full rounded-xl bg-blue-600 p-4 font-bold text-white hover:bg-blue-700"
          >
            حفظ المصروف
          </button>
        </section>

        {/* مصروفات المساعدين */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm md:p-6">
          <h2 className="mb-5 text-xl font-black">
            مصروفات المساعدين المرسلة
          </h2>

          {assistantExpenses.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
              لا توجد مصروفات مساعدِين مُرسلة في التاريخ المحدد
            </div>
          ) : (
            <div className="space-y-3">
              {assistantExpenses.map((expense) => (
                <div
                  key={`${expense.assistantName}-${expense.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{expense.title}</p>

                    <p className="mt-1 text-sm text-slate-500">
                      المساعد: {expense.assistantName}
                    </p>

                    {expense.notes && (
                      <p className="mt-1 text-sm text-slate-500">
                        {expense.notes}
                      </p>
                    )}
                  </div>

                  <p className="font-black text-red-600">
                    {formatMoney(Number(expense.amount) || 0)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* مصروفات الشركة */}
        <section className="mb-6 rounded-2xl bg-white p-5 shadow-sm md:p-6">
          <h2 className="mb-5 text-xl font-black">
            مصروفات الشركة المسجلة
          </h2>

          {dailyManagerExpenses.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
              لا توجد مصروفات شركة مسجلة في التاريخ المحدد
            </div>
          ) : (
            <div className="space-y-3">
              {dailyManagerExpenses.map((expense) => (
                <div
                  key={expense.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{expense.title}</p>

                    <p className="mt-1 text-sm text-blue-600">
                      {getCategoryLabel(expense.category)}
                    </p>

                    {expense.notes && (
                      <p className="mt-1 text-sm text-slate-500">
                        {expense.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <p className="font-black text-red-600">
                      {formatMoney(expense.amount)}
                    </p>

                    <button
                      onClick={() => deleteManagerExpense(expense.id)}
                      className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-600 hover:bg-red-100"
                    >
                      حذف
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="mt-6 text-center text-xs text-slate-400">
          نظام إدارة نقل الطلاب © 2026
        </p>
      </div>
    </main>
  );
}
