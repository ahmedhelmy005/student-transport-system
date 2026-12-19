"use client";

import { useEffect, useState } from "react";

type Prices = {
  oneWayPrice: number;
  roundTripPrice: number;
  returnPrice: number;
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

// بيقبل الأرقام العربي والفاصلة العربية (٤٥٫٥) ويرجّع رقم، أو null لو مش صالح
function parsePrice(value: string): number | null {
  const normalized = value
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[٫,]/g, ".")
    .trim();

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;

  const number = Number(normalized);

  return number > 0 && number <= 100000 ? number : null;
}

function formatMoney(value: number) {
  return `${value.toLocaleString("ar-EG")} جنيه`;
}

export default function PricesPage() {
  const [saved, setSaved] = useState<Prices | null>(null);
  const [oneWay, setOneWay] = useState("");
  const [roundTrip, setRoundTrip] = useState("");
  const [returnPrice, setReturnPrice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadPrices() {
    setError("");
    setLoading(true);

    try {
      const data: Prices = await request("/api/settings");

      setSaved(data);
      setOneWay(String(data.oneWayPrice));
      setRoundTrip(String(data.roundTripPrice));
      setReturnPrice(String(data.returnPrice));
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، حاول تاني");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPrices();
  }, []);

  const oneWayValue = parsePrice(oneWay);
  const roundTripValue = parsePrice(roundTrip);
  const returnValue = parsePrice(returnPrice);
  const isValid =
    oneWayValue !== null && roundTripValue !== null && returnValue !== null;

  const hasChanges =
    saved !== null &&
    isValid &&
    (oneWayValue !== saved.oneWayPrice ||
      roundTripValue !== saved.roundTripPrice ||
      returnValue !== saved.returnPrice);

  async function handleSave() {
    if (!isValid || !hasChanges || saving) return;

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const data: Prices = await request("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oneWayPrice: oneWayValue,
          roundTripPrice: roundTripValue,
          returnPrice: returnValue,
        }),
      });

      setSaved(data);
      setOneWay(String(data.oneWayPrice));
      setRoundTrip(String(data.roundTripPrice));
      setReturnPrice(String(data.returnPrice));
      setSuccess("تم حفظ الأسعار. هتسري على الرحلات الجديدة بس.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، حاول تاني");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-lg font-bold outline-none transition focus:border-blue-500";

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-800">
      <div className="p-4 md:p-8">
        <header className="mb-8">
          <h1 className="text-2xl font-bold md:text-3xl">أسعار التذاكر</h1>

          <p className="mt-2 text-sm text-slate-500">
            الأسعار اللي المشرفين بيسجّلوا بيها الرحلات، والإيراد بيتحسب منها
          </p>
        </header>

        {loading ? (
          <div className="rounded-2xl bg-white p-10 text-center text-slate-500">
            جاري تحميل الأسعار...
          </div>
        ) : !saved ? (
          <div className="rounded-2xl bg-white p-10 text-center">
            <p className="font-semibold text-red-600">{error}</p>

            <button
              type="button"
              onClick={loadPrices}
              className="mt-4 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : (
          <section className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
            <div className="mb-6 rounded-xl bg-blue-50 p-4 text-sm text-blue-900">
              التعديل بيسري على الرحلات الجديدة بس. كل رحلة بتحفظ سعرها وقت
              التسجيل، فالأيام القديمة وإيراداتها مش هتتغيّر.
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="oneWayPrice"
                  className="mb-2 block text-sm font-semibold text-slate-600"
                >
                  تذكرة ذهاب
                </label>

                <input
                  id="oneWayPrice"
                  type="text"
                  inputMode="decimal"
                  value={oneWay}
                  onChange={(event) => {
                    setOneWay(event.target.value);
                    setSuccess("");
                  }}
                  className={inputClass}
                />

                <p className="mt-2 text-xs text-slate-400">
                  الحالي: {formatMoney(saved.oneWayPrice)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="roundTripPrice"
                  className="mb-2 block text-sm font-semibold text-slate-600"
                >
                  تذكرة ذهاب وعودة
                </label>

                <input
                  id="roundTripPrice"
                  type="text"
                  inputMode="decimal"
                  value={roundTrip}
                  onChange={(event) => {
                    setRoundTrip(event.target.value);
                    setSuccess("");
                  }}
                  className={inputClass}
                />

                <p className="mt-2 text-xs text-slate-400">
                  الحالي: {formatMoney(saved.roundTripPrice)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="returnPrice"
                  className="mb-2 block text-sm font-semibold text-slate-600"
                >
                  تذكرة عودة فقط
                </label>

                <input
                  id="returnPrice"
                  type="text"
                  inputMode="decimal"
                  value={returnPrice}
                  onChange={(event) => {
                    setReturnPrice(event.target.value);
                    setSuccess("");
                  }}
                  className={inputClass}
                />

                <p className="mt-2 text-xs text-slate-400">
                  الحالي: {formatMoney(saved.returnPrice)}
                </p>
              </div>
            </div>

            {!isValid && (
              <p className="mt-4 text-sm text-red-600">
                اكتب سعر صحيح أكبر من صفر (لحد خانتين عشريتين).
              </p>
            )}

            {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

            {success && (
              <p className="mt-4 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-700">
                {success}
              </p>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={!hasChanges || saving}
              className="mt-6 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "جاري الحفظ..." : "حفظ الأسعار"}
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
