"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type UserRole = "manager" | "supervisor";

export default function LoginPage() {
  const router = useRouter();

  const [role, setRole] = useState<UserRole | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleLogin = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!role) {
      setError("اختار نوع الحساب الأول");
      return;
    }

    // بيانات تجريبية مؤقتة
    const managerUsername = "manager";
    const managerPassword = "123456";

    const supervisorUsername = "super";
    const supervisorPassword = "123456";

    if (
      role === "manager" &&
      username === managerUsername &&
      password === managerPassword
    ) {
      router.push("/owner");
      return;
    }

    if (
      role === "supervisor" &&
      username === supervisorUsername &&
      password === supervisorPassword
    ) {
      router.push("/assistant");
      return;
    }

    setError("اسم المستخدم أو كلمة المرور غير صحيحة");
  };

  return (
    <main
      dir="rtl"
      className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-4"
    >
      <div className="w-full max-w-md">
        {/* Logo and title */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-600 text-4xl shadow-xl shadow-blue-900/40">
            🚌
          </div>

          <h1 className="text-3xl font-bold text-white">
            إدارة النقل
          </h1>

          <p className="mt-3 text-sm text-slate-300">
            نظام إدارة رحلات ونقل الطلاب
          </p>
        </div>

        {/* Login card */}
        <div className="rounded-3xl border border-white/10 bg-white p-6 shadow-2xl sm:p-8">
          <div className="mb-6 text-center">
            <h2 className="text-2xl font-bold text-slate-800">
              تسجيل الدخول
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              اختار نوع الحساب عشان تكمل
            </p>
          </div>

          {/* Role selection */}
          <div className="mb-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setRole("manager");
                setError("");
              }}
              className={`rounded-2xl border-2 p-4 text-center transition ${
                role === "manager"
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-600 hover:border-blue-300"
              }`}
            >
              <div className="mb-2 text-3xl">👨‍💼</div>

              <div className="font-bold">المدير</div>

              <div className="mt-1 text-xs opacity-70">
                لوحة الإدارة
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRole("supervisor");
                setError("");
              }}
              className={`rounded-2xl border-2 p-4 text-center transition ${
                role === "supervisor"
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-600 hover:border-blue-300"
              }`}
            >
              <div className="mb-2 text-3xl">👥</div>

              <div className="font-bold">المشرف</div>

              <div className="mt-1 text-xs opacity-70">
                تسجيل الرحلات
              </div>
            </button>
          </div>

          {/* Login form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="username"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                اسم المستخدم
              </label>

              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="اكتب اسم المستخدم"
                autoComplete="username"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                required
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                كلمة المرور
              </label>

              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="اكتب كلمة المرور"
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                required
              />
            </div>

            {/* Error message */}
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 py-4 font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98]"
            >
              تسجيل الدخول
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center">
            <p className="text-xs text-slate-400">
              نظام إدارة نقل طلاب الجامعات
            </p>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} إدارة النقل
        </p>
      </div>
    </main>
  );
}