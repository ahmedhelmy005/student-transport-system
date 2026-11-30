"use client";
import { useEffect, useMemo, useState } from "react";
type ManagerExpense = {
  id: string;
  title: string;
  category: "company" | "bus" | "driver" | "other";
  amount: number;
  date: string;
  notes: string;
  createdAt: string;
};
// كشف مشرف في يوم معين (الإجماليات بتتحسب في السيرفر)
type DailySubmission = {
  id: string;
  supervisorId: string;
  supervisorName: string;
  date: string;
  submittedAt: string;
  tripsCount: number;
  totalPassengers: number;
  totalRevenue: number;
  totalExpenses: number;
  net: number;
  modifiedAfterSubmit: boolean;
};
type SupervisorExpense = {
  id: string;
  supervisorId: string;
  supervisorName: string;
  title: string;
  amount: number;
  notes: string;
};
type Trip = {
  totalRevenue: number;
};
const categories = [
  { value: "company", label: "مصروفات الشركة" },
  { value: "bus", label: "إيجار الأتوبيسات" },
  { value: "driver", label: "أجور السائقين" },
  { value: "other", label: "مصروفات أخرى" },
] as const;
function toDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}
function getTodayKey() {
  return toDateKey(new Date());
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
// بيولّد UUID (مع بديل لو المتصفح مش بيدعم randomUUID)
function newId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export default function OwnerExpensesPage() {
  const [dailySubmissions, setDailySubmissions] = useState<DailySubmission[]>(
    []
  );
  const [supervisorExpenses, setSupervisorExpenses] = useState<
    SupervisorExpense[]
  >([]);
  const [dailyTrips, setDailyTrips] = useState<Trip[]>([]);
  const [dailyManagerExpenses, setDailyManagerExpenses] = useState<
    ManagerExpense[]
  >([]);
  // التاريخ بيتحدد بعد تحميل الصفحة (new Date() وقت الـ build بيرفضه Next.js 16)
  const [todayKey, setTodayKey] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [title, setTitle] = useState("");
  const [category, setCategory] =
    useState<ManagerExpense["category"]>("company");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  // أول ما الصفحة تفتح: نحدد تاريخ النهارده
  useEffect(() => {
    const today = getTodayKey();
    /* eslint-disable react-hooks/set-state-in-effect */
    setTodayKey(today);
    setSelectedDate(today);
    setExpenseDate(today);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  // بنحمّل بيانات اليوم المحدد من الداتابيس
  useEffect(() => {
    if (!selectedDate) return;
    let cancelled = false;
    Promise.all([
      request(`/api/submissions?date=${selectedDate}`),
      request(`/api/expenses?date=${selectedDate}`),
      request(`/api/trips?date=${selectedDate}`),
      request(`/api/manager-expenses?date=${selectedDate}`),
    ])
      .then(([submissionsData, expensesData, tripsData, managerData]) => {
        if (cancelled) return;
        setDailySubmissions(submissionsData.submissions);
        setSupervisorExpenses(expensesData.expenses);
        setDailyTrips(tripsData.trips);
        setDailyManagerExpenses(managerData.expenses);
        setLoadError("");
      })
      .catch((error: Error) => {
        if (!cancelled) setLoadError(error.message);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate, reloadKey]);
  // التواريخ المتاحة للاختيار: آخر 60 يوم
  const availableDates = useMemo(() => {
    const dates: string[] = [];
    if (todayKey) {
      const now = new Date(`${todayKey}T12:00:00`);
      for (let i = 0; i < 60; i += 1) {
        const date = new Date(now);
        date.setDate(now.getDate() - i);
        dates.push(toDateKey(date));
      }
    }
    if (selectedDate && !dates.includes(selectedDate)) dates.push(selectedDate);
    return dates.sort((a, b) => b.localeCompare(a));
  }, [todayKey, selectedDate]);
  // إيرادات اليوم من الرحلات المسجلة
  const dailyRevenue = dailyTrips.reduce(
    (sum, trip) => sum + (Number(trip.totalRevenue) || 0),
    0
  );
  // مصروفات المشرفين اللي بعتوا كشف اليوم بس (زي النظام القديم)
  const submittedSupervisorIds = new Set(
    dailySubmissions.map((item) => item.supervisorId)
  );
  const assistantExpenses = supervisorExpenses
    .filter((expense) => submittedSupervisorIds.has(expense.supervisorId))
    .map((expense) => ({
      id: expense.id,
      assistantName: expense.supervisorName,
      title: expense.title,
      amount: expense.amount,
      notes: expense.notes,
    }));
  const assistantExpensesTotal = dailySubmissions.reduce(
    (sum, item) => sum + (Number(item.totalExpenses) || 0),
    0
  );
  const hasLateChanges = dailySubmissions.some(
    (item) => item.modifiedAfterSubmit
  );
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
  async function saveManagerExpense() {
    if (saving) return;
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
    setSaving(true);
    try {
      await request("/api/manager-expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: newId(),
          title: cleanTitle,
          category,
          amount: parsedAmount,
          expenseDate,
          notes: notes.trim(),
        }),
      });
      setSelectedDate(expenseDate);
      setReloadKey((key) => key + 1);
      setTitle("");
      setAmount("");
      setNotes("");
      alert("تم تسجيل المصروف بنجاح");
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "حصلت مشكلة أثناء حفظ المصروف"
      );
    } finally {
      setSaving(false);
    }
  }
  async function deleteManagerExpense(id: string) {
    if (saving) return;
    if (!confirm("هل أنت متأكد من حذف المصروف؟")) return;
    setSaving(true);
    try {
      await request(`/api/manager-expenses/${id}`, { method: "DELETE" }, 0);
      setReloadKey((key) => key + 1);
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "حصلت مشكلة أثناء الحذف"
      );
    } finally {
      setSaving(false);
    }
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
        {loadError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
            {loadError}
          </div>
        )}
        {hasLateChanges && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
            في رحلات أو مصروفات اتسجّلت بعد إرسال بعض الكشوف في اليوم ده. الأرقام
            المعروضة محدّثة وفيها كل حاجة.
          </div>
        )}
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
            التاريخ المحدد: {selectedDate ? formatDate(selectedDate) : ""}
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
            disabled={saving}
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
          نظام إدارة نقل الطلاب © 2027
        </p>
      </div>
    </main>
  );
}
