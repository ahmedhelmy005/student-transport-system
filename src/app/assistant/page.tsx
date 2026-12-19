"use client";

import { useEffect, useRef, useState } from "react";

const timeOptions = [
  "06:00 صباحًا",
  "07:00 صباحًا",
  "08:00 صباحًا",
  "09:00 صباحًا",
  "10:00 صباحًا",
  "11:00 صباحًا",
  "12:00 ظهرًا",
];

type Trip = {
  id: string;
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

type Expense = {
  id: string;
  title: string;
  amount: number;
  notes: string;
  createdAt: string;
};

type Submission = {
  id: string;
  date: string;
  submittedAt: string;
  modifiedAfterSubmit: boolean;
};

// رحلة عودة راجعة من GET /api/return-trips
type ReturnTrip = {
  id: string;
  bus: string;
  paidPassengers: number;
  returnPrice: number;
  totalRevenue: number;
  createdAt: string;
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

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// بيكلم الـ API. لو النت فصل أو السيرفر رد بخطأ (مثلاً Neon كان نايم)
// بيحاول مرة تانية. وده آمن لأن الرحلات والمصروفات ليها id بيمنع التكرار.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function request(url: string, init?: RequestInit, retries = 1): Promise<any> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch {
    if (retries > 0) {
      await wait(1500);
      return request(url, init, retries - 1);
    }

    throw new Error("مفيش اتصال بالإنترنت، حاول تاني");
  }

  if (response.status === 401) {
    window.location.href = "/";
    throw new Error("لازم تسجّل دخول");
  }

  if (response.status >= 500 && retries > 0) {
    await wait(1500);
    return request(url, init, retries - 1);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "حصلت مشكلة، حاول تاني");
  }

  return data;
}

// بيولّد UUID. لو المتصفح مش بيدعم randomUUID (مثلاً صفحة http على الشبكة)
// بنولّده بطريقة بديلة.
function newId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function postJson(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export default function AssistantPage() {
  // اسم المشرف بييجي من الجلسة (حسابه اللي دخل بيه)
  const [assistantName, setAssistantName] = useState("");
  const [prices, setPrices] = useState({ oneWay: 0, roundTrip: 0, returnPrice: 0 });
  const [pricesLoaded, setPricesLoaded] = useState(false);

  // التنقل بين الرحلات العادية ورحلات العودة
  const [activeView, setActiveView] = useState<"regular" | "return">("regular");

  // رحلات العودة (محفوظة في الداتابيس زي الرحلات العادية)
  const [returnBus, setReturnBus] = useState("");
  const [returnPaidPassengers, setReturnPaidPassengers] = useState("0");
  const [showReturnPreview, setShowReturnPreview] = useState(false);
  const [todayReturnTrips, setTodayReturnTrips] = useState<ReturnTrip[]>([]);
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

  // بيانات اليوم من الداتابيس
  const [todayTrips, setTodayTrips] = useState<Trip[]>([]);
  const [todayExpenses, setTodayExpenses] = useState<Expense[]>([]);
  const [todaySubmission, setTodaySubmission] = useState<Submission | null>(
    null
  );

  const [today, setToday] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  // الـ id بيتولد مرة واحدة لكل محاولة حفظ. لو الحفظ فشل والمشرف داس تاني
  // بنفس البيانات، بنبعت نفس الـ id، فالرحلة متتسجلش مرتين.
  const pendingTrip = useRef<{ id: string; signature: string } | null>(null);
  const pendingReturnTrip = useRef<{ id: string; signature: string } | null>(
    null
  );
  const pendingExpense = useRef<{ id: string; signature: string } | null>(
    null
  );

  // بيجيب رحلات ومصروفات وكشف اليوم من الداتابيس
  async function refreshToday(day: string) {
    const [tripsData, expensesData, submissionsData, returnData] =
      await Promise.all([
        request(`/api/trips?date=${day}`),
        request(`/api/expenses?date=${day}`),
        request(`/api/submissions?date=${day}`),
        request(`/api/return-trips?date=${day}`),
      ]);
    setTodayTrips(tripsData.trips);
    setTodayReturnTrips(returnData.returnTrips);
    setTodayExpenses(expensesData.expenses);
    setTodaySubmission(submissionsData.submissions[0] ?? null);
  }

  useEffect(() => {
    const day = getLocalDateKey();
    setToday(day);

    Promise.all([
      request("/api/auth/me"),
      request("/api/settings"),
      refreshToday(day),
    ])
      .then(([me, settings]) => {
        setAssistantName(me.user.name);
        setPrices({
          oneWay: settings.oneWayPrice,
          roundTrip: settings.roundTripPrice,
          returnPrice: settings.returnPrice,
        });
        setPricesLoaded(true);
      })
      .catch((error: Error) => setLoadError(error.message));
  }, []);

  // مراجعة بيانات رحلة العودة قبل الحفظ (زي الرحلات العادية)
  function handleReturnPreview() {
    if (!ready) {
      alert("استنى لحظة، البيانات لسه بتتحمّل");
      return;
    }
    if (!returnBus.trim()) {
      alert("من فضلك اكتب رقم أو اسم الأتوبيس");
      return;
    }
    const count = Number(returnPaidPassengers);
    if (
      returnPaidPassengers.trim() === "" ||
      !Number.isInteger(count) ||
      count <= 0
    ) {
      alert("من فضلك اكتب عدد الطلاب الذين دفعوا أجرة العودة بشكل صحيح");
      return;
    }
    setShowReturnPreview(true);
  }
  async function saveReturnTrip() {
    if (saving) return;
    const signature = [returnBus.trim(), returnPaidPassengers].join("|");
    // بيانات جديدة = id جديد. نفس البيانات (إعادة محاولة) = نفس الـ id
    if (
      !pendingReturnTrip.current ||
      pendingReturnTrip.current.signature !== signature
    ) {
      pendingReturnTrip.current = { id: newId(), signature };
    }
    setSaving(true);
    try {
      await request(
        "/api/return-trips",
        postJson({
          id: pendingReturnTrip.current.id,
          bus: returnBus.trim(),
          paidPassengers: Number(returnPaidPassengers),
          tripDate: getLocalDateKey(),
          createdAt: new Date().toISOString(),
        })
      );
      pendingReturnTrip.current = null;
      await refreshToday(getLocalDateKey());
      alert("تم حفظ رحلة العودة بنجاح");
      resetReturnForm();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "حصلت مشكلة أثناء حفظ رحلة العودة"
      );
    } finally {
      setSaving(false);
    }
  }
  function resetReturnForm() {
    setReturnBus("");
    setReturnPaidPassengers("0");
    setShowReturnPreview(false);
  }
  async function deleteReturnTrip(id: string) {
    if (saving) return;
    if (!window.confirm("متأكد إنك عايز تحذف رحلة العودة دي؟")) return;
    setSaving(true);
    try {
      await request(`/api/return-trips/${id}`, { method: "DELETE" }, 0);
      await refreshToday(getLocalDateKey());
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "حصلت مشكلة أثناء الحذف"
      );
    } finally {
      setSaving(false);
    }
  }
  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/";
    }
  }

  const ready = Boolean(assistantName) && pricesLoaded;

  const totalPassengers =
    (Number(oneWay) || 0) +
    (Number(roundTrip) || 0) +
    (Number(subscribers) || 0);

  // التحصيل المتوقع للمعاينة بس. الرقم الفعلي بيتحسب في السيرفر وقت الحفظ.
  const totalRevenue =
    (Number(oneWay) || 0) * prices.oneWay +
    (Number(roundTrip) || 0) * prices.roundTrip;

  const todayRevenue = todayTrips.reduce(
    (sum, trip) => sum + trip.totalRevenue,
    0
  );

  const todayReturnRevenue = todayReturnTrips.reduce(
    (sum, trip) => sum + trip.totalRevenue,
    0
  );

  const todayReturnPassengers = todayReturnTrips.reduce(
    (sum, trip) => sum + trip.paidPassengers,
    0
  );

  const todayPassengers = todayTrips.reduce(
    (sum, trip) => sum + trip.totalPassengers,
    0
  );

  const totalExpenses = todayExpenses.reduce(
    (sum, expense) => sum + expense.amount,
    0
  );

  // إيراد اليوم = الرحلات العادية + رحلات العودة
  const dayRevenue = todayRevenue + todayReturnRevenue;
  const net = dayRevenue - totalExpenses;

  function handlePreview() {
    if (!ready) {
      alert("استنى لحظة، البيانات لسه بتتحمّل");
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

    setShowPreview(true);
  }

  async function saveReport() {
    if (saving) return;

    const signature = [bus.trim(), time, oneWay, roundTrip, subscribers, notes]
      .join("|");

    // بيانات جديدة = id جديد. نفس البيانات (إعادة محاولة) = نفس الـ id
    if (!pendingTrip.current || pendingTrip.current.signature !== signature) {
      pendingTrip.current = { id: newId(), signature };
    }

    setSaving(true);

    try {
      await request(
        "/api/trips",
        postJson({
          id: pendingTrip.current.id,
          bus: bus.trim(),
          time,
          oneWay: Number(oneWay),
          roundTrip: Number(roundTrip),
          subscribers: Number(subscribers),
          notes: notes.trim(),
          tripDate: getLocalDateKey(),
          createdAt: new Date().toISOString(),
        })
      );

      pendingTrip.current = null;
      await refreshToday(getLocalDateKey());

      alert("تم حفظ الرحلة بنجاح");
      resetForm();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "حصلت مشكلة أثناء حفظ الرحلة"
      );
    } finally {
      setSaving(false);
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
  async function addExpense() {
    if (saving) return;

    if (!ready) {
      alert("استنى لحظة، البيانات لسه بتتحمّل");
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

    const signature = [expenseTitle.trim(), amount, expenseNotes.trim()].join(
      "|"
    );

    if (
      !pendingExpense.current ||
      pendingExpense.current.signature !== signature
    ) {
      pendingExpense.current = { id: newId(), signature };
    }

    setSaving(true);

    try {
      await request(
        "/api/expenses",
        postJson({
          id: pendingExpense.current.id,
          title: expenseTitle.trim(),
          amount,
          notes: expenseNotes.trim(),
          expenseDate: getLocalDateKey(),
          createdAt: new Date().toISOString(),
        })
      );

      pendingExpense.current = null;
      await refreshToday(getLocalDateKey());

      setExpenseTitle("");
      setExpenseAmount("");
      setExpenseNotes("");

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

  // حذف مصروف
  async function deleteExpense(expenseId: string) {
    if (saving) return;

    if (!window.confirm("متأكد إنك عايز تحذف المصروف ده؟")) return;

    setSaving(true);

    try {
      await request(`/api/expenses/${expenseId}`, { method: "DELETE" }, 0);
      await refreshToday(getLocalDateKey());
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "حصلت مشكلة أثناء الحذف"
      );
    } finally {
      setSaving(false);
    }
  }

  // تأكيد وإرسال كشف نهاية اليوم
  async function submitDailyReport() {
    if (saving) return;

    if (!ready) {
      alert("استنى لحظة، البيانات لسه بتتحمّل");
      return;
    }

    if (todaySubmission) {
      alert("تم إرسال كشف اليوم بالفعل");
      return;
    }

    if (
      todayTrips.length === 0 &&
      todayExpenses.length === 0 &&
      todayReturnTrips.length === 0
    ) {
      alert("لا توجد رحلات أو مصروفات لإرسالها اليوم");
      return;
    }

    const confirmed = window.confirm(
      `تأكيد إرسال كشف نهاية اليوم؟\n\n` +
        `الإيرادات: ${dayRevenue} جنيه\n` +
        `المصروفات: ${totalExpenses} جنيه\n` +
        `الصافي: ${net} جنيه`
    );

    if (!confirmed) return;

    setSaving(true);

    try {
      await request("/api/submissions", postJson({ date: getLocalDateKey() }));
      await refreshToday(getLocalDateKey());

      alert("تم تأكيد وإرسال كشف نهاية اليوم بنجاح");
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "حصلت مشكلة أثناء إرسال كشف اليوم"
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
      <div className="mx-auto max-w-5xl">
        {loadError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
            {loadError}
          </div>
        )}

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

        {/* بيانات المشرف (من الجلسة) */}
        <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white p-5 shadow-sm md:p-7">
          <div>
            <p className="text-sm text-slate-500">مسجّل دخول باسم</p>
            <p className="text-xl font-black">
              {assistantName || "جاري التحميل..."}
            </p>
          </div>

          <button
            onClick={logout}
            className="rounded-xl bg-slate-100 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200"
          >
            تسجيل الخروج
          </button>
        </section>

        {/* التنقل بين الرحلات العادية ورحلات العودة */}
        <section className="mb-6 rounded-2xl bg-white p-2 shadow-sm">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveView("regular")}
              className={`rounded-xl p-4 font-bold transition ${
                activeView === "regular"
                  ? "bg-blue-600 text-white shadow"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              الرحلات العادية
            </button>
            <button
              type="button"
              onClick={() => setActiveView("return")}
              className={`rounded-xl p-4 font-bold transition ${
                activeView === "return"
                  ? "bg-blue-600 text-white shadow"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              رحلات العودة
            </button>
          </div>
        </section>

        {activeView === "return" && (
          <section className="mb-6 space-y-6 rounded-3xl bg-white p-5 shadow-sm md:p-8">
            <div>
              <h2 className="text-xl font-black">تسجيل رحلات العودة</h2>
              <p className="mt-2 text-sm text-slate-500">
                سجل عدد الطلاب الذين دفعوا أجرة العودة فقط. سعر الطالب {prices.returnPrice} جنيه.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-2 block font-bold">رقم أو اسم الأتوبيس</label>
                <input
                  type="text"
                  value={returnBus}
                  onChange={(e) => {
                    setReturnBus(e.target.value);
                    setShowReturnPreview(false);
                  }}
                  placeholder="مثلاً: أتوبيس 1"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-2 block font-bold">
                  عدد الطلاب الذين دفعوا أجرة العودة
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={returnPaidPassengers}
                  onChange={(e) => {
                    setReturnPaidPassengers(e.target.value);
                    setShowReturnPreview(false);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-lg font-bold outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-blue-50 p-5">
                <p className="text-sm text-slate-500">سعر الطالب</p>
                <p className="mt-2 text-2xl font-black text-blue-700">{prices.returnPrice} جنيه</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-5">
                <p className="text-sm text-slate-500">عدد الطلاب</p>
                <p className="mt-2 text-2xl font-black">
                  {Number(returnPaidPassengers) > 0 ? Number(returnPaidPassengers) : 0}
                </p>
              </div>
              <div className="rounded-2xl bg-green-50 p-5">
                <p className="text-sm text-slate-500">التحصيل المتوقع</p>
                <p className="mt-2 text-2xl font-black text-green-700">
                  {(Number(returnPaidPassengers) > 0 ? Number(returnPaidPassengers) : 0) * prices.returnPrice} جنيه
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReturnPreview}
              disabled={!ready}
              className="w-full rounded-xl bg-blue-600 p-4 font-bold text-white transition hover:bg-blue-700 disabled:opacity-60"
            >
              مراجعة بيانات رحلة العودة
            </button>
            {showReturnPreview && (
              <div className="rounded-2xl border border-green-200 bg-green-50 p-5">
                <h3 className="mb-4 text-lg font-black text-green-800">
                  مراجعة البيانات قبل التسجيل
                </h3>
                <p className="mb-2">المشرف: {assistantName}</p>
                <p className="mb-2">الأتوبيس: {returnBus}</p>
                <p className="mb-2">عدد الطلاب (عودة فقط): {Number(returnPaidPassengers)}</p>
                <p className="mb-2">سعر الطالب: {prices.returnPrice} جنيه</p>
                <p className="mb-2 font-bold">
                  التحصيل المتوقع: {Number(returnPaidPassengers) * prices.returnPrice} جنيه
                </p>
                <button
                  onClick={saveReturnTrip}
                  disabled={saving}
                  className="mt-4 w-full rounded-xl bg-green-700 p-4 font-bold text-white transition hover:bg-green-800 disabled:opacity-60"
                >
                  حفظ رحلة العودة
                </button>
              </div>
            )}
            <div className="rounded-2xl bg-slate-900 p-5 text-white">
              <h3 className="mb-4 text-lg font-black">ملخص رحلات العودة اليوم</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-slate-300">عدد رحلات العودة</p>
                  <p className="mt-1 text-2xl font-black">{todayReturnTrips.length}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-300">عدد الطلاب</p>
                  <p className="mt-1 text-2xl font-black">{todayReturnPassengers}</p>
                </div>
                <div className="col-span-2 border-t border-slate-700 pt-4">
                  <p className="text-sm text-slate-300">إجمالي إيرادات العودة</p>
                  <p className="mt-1 text-3xl font-black text-green-400">
                    {todayReturnRevenue} جنيه
                  </p>
                </div>
              </div>
            </div>
            <div>
              <h3 className="mb-4 font-black">رحلات العودة المسجلة</h3>
              {todayReturnTrips.length === 0 ? (
                <div className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">
                  لم يتم تسجيل رحلات عودة اليوم
                </div>
              ) : (
                <div className="space-y-3">
                  {todayReturnTrips.map((trip) => (
                    <div
                      key={trip.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                    >
                      <div>
                        <p className="font-bold">{trip.bus}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          عدد الطلاب: {trip.paidPassengers} × {trip.returnPrice} جنيه
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {new Date(trip.createdAt).toLocaleTimeString("ar-EG", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className="font-black text-green-700">{trip.totalRevenue} جنيه</p>
                        <button
                          type="button"
                          onClick={() => deleteReturnTrip(trip.id)}
                          disabled={saving}
                          className="rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-600 hover:bg-red-100 disabled:opacity-60"
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
        {activeView === "regular" && (
          <>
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
                سعر التذكرة: {prices.oneWay} جنيه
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
                سعر التذكرة: {prices.roundTrip} جنيه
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
            disabled={!ready}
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
                disabled={saving}
                className="mt-4 w-full rounded-xl bg-green-700 p-4 font-bold text-white transition hover:bg-green-800"
              >
                حفظ الرحلة
              </button>
            </div>
          )}
        </section>

          </>
        )}
        {/* مصروفات اليوم وكشف نهاية اليوم: ظاهرين في التبويبين */}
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
                {dayRevenue} جنيه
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
          {assistantName && (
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
                disabled={saving}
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

                      {assistantName && (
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
                <span className="text-slate-300">عودة فقط (طالب)</span>
                <strong>{todayReturnPassengers}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-300">الإيرادات</span>
                <strong>{dayRevenue} جنيه</strong>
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
                {todaySubmission.modifiedAfterSubmit &&
                  " وفيه بيانات اتسجّلت بعد الإرسال، وهتظهر للمدير."}
              </div>
            ) : (
              <button
                onClick={submitDailyReport}
                disabled={!ready || saving}
                className="mt-5 w-full rounded-xl bg-green-600 p-4 font-bold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-500"
              >
                تأكيد وإرسال كشف نهاية اليوم للمدير
              </button>
            )}
          </div>
        </section>

        <p className="mt-6 text-center text-xs text-slate-400">
          نظام إدارة نقل الطلاب © 2027
        </p>
      </div>
    </main>
  );
}
