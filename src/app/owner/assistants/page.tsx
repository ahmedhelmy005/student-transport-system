"use client";

import { useEffect, useState } from "react";

type Supervisor = {
  id: string;
  name: string;
  username: string;
  isActive: boolean;
  createdAt: string;
};

// بيكلم الـ API ويرجّع البيانات، أو يرمي خطأ برسالة مفهومة
async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, init);

  // الجلسة خلصت: رجّعه لصفحة الدخول
  if (response.status === 401) {
    window.location.href = "/";
    throw new Error("لازم تسجّل دخول");
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "حصلت مشكلة، حاول تاني");
  }

  return data;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export default function AssistantsPage() {
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // نموذج الإضافة
  const [newName, setNewName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  // تعديل الاسم
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editedName, setEditedName] = useState("");

  // تغيير الباسورد
  const [passwordId, setPasswordId] = useState<string | null>(null);
  const [passwordValue, setPasswordValue] = useState("");

  useEffect(() => {
    request("/api/supervisors")
      .then((data) => setSupervisors(data.supervisors))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // بينفّذ أي عملية ويدير حالة "جاري التنفيذ" والأخطاء
  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);

    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "حصلت مشكلة، حاول تاني");
    } finally {
      setBusy(false);
    }
  }

  function replaceSupervisor(updated: Supervisor) {
    setSupervisors((list) =>
      list.map((item) => (item.id === updated.id ? updated : item))
    );
  }

  function addSupervisor() {
    if (!newName.trim() || !newUsername.trim() || !newPassword) {
      setError("اكتب الاسم واسم المستخدم والباسورد");
      return;
    }

    run(async () => {
      const data = await request(
        "/api/supervisors",
        jsonInit("POST", {
          name: newName,
          username: newUsername,
          password: newPassword,
        })
      );

      setSupervisors((list) => [...list, data.supervisor]);
      setNewName("");
      setNewUsername("");
      setNewPassword("");
      setShowNewPassword(false);
    });
  }

  function saveName(id: string) {
    if (!editedName.trim()) {
      setError("اكتب الاسم الجديد");
      return;
    }

    run(async () => {
      const data = await request(
        `/api/supervisors/${id}`,
        jsonInit("PATCH", { name: editedName })
      );

      replaceSupervisor(data.supervisor);
      setEditingId(null);
      setEditedName("");
    });
  }

  function savePassword(id: string) {
    if (passwordValue.length < 8) {
      setError("الباسورد لازم يكون 8 حروف أو أكتر");
      return;
    }

    run(async () => {
      await request(
        `/api/supervisors/${id}`,
        jsonInit("PATCH", { password: passwordValue })
      );

      setPasswordId(null);
      setPasswordValue("");
    });
  }

  function toggleActive(supervisor: Supervisor) {
    const next = !supervisor.isActive;

    if (
      !next &&
      !confirm(
        `إيقاف حساب ${supervisor.name}؟ مش هيقدر يدخل، وبياناته هتفضل محفوظة.`
      )
    ) {
      return;
    }

    run(async () => {
      const data = await request(
        `/api/supervisors/${supervisor.id}`,
        jsonInit("PATCH", { isActive: next })
      );

      replaceSupervisor(data.supervisor);
    });
  }

  const inputClass =
    "border border-slate-300 rounded-xl p-3 outline-none focus:border-blue-500";

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 text-slate-800">
      <div className="flex min-h-screen">
        {/* Main */}
        <section className="flex-1 min-w-0 p-5 md:p-8">
          <header className="flex flex-wrap justify-between items-center gap-4 mb-8">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">
                إدارة المشرفين
              </h1>
              <p className="text-slate-500 mt-2">
                إضافة المشرفين وتعديل بياناتهم وإيقاف حساباتهم
              </p>
            </div>

            <a
              href="/owner"
              className="bg-white rounded-xl p-3 shadow-sm text-sm hover:bg-slate-50"
            >
              العودة للوحة التحكم
            </a>
          </header>

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
              {error}
            </div>
          )}

          {/* Add supervisor */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6">
            <h2 className="text-xl font-bold mb-2">إضافة مشرف جديد</h2>
            <p className="text-sm text-slate-500 mb-5">
              كل مشرف له حساب خاص يدخل بيه ويسجّل الرحلات والمصروفات
            </p>

            <div className="grid gap-3 md:grid-cols-3">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="الاسم (مثلاً: أحمد)"
                className={inputClass}
              />

              <input
                type="text"
                dir="ltr"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="اسم المستخدم (إنجليزي)"
                autoCapitalize="none"
                autoCorrect="off"
                className={inputClass}
              />

              <div className="relative">
                <input
                  type={showNewPassword ? "text" : "password"}
                  dir="ltr"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addSupervisor();
                  }}
                  placeholder="أدخل الباسورد"
                  autoComplete="new-password"
                  className={`${inputClass} w-full min-w-0 pr-5`}
                />
                 <p className="mt-1 text-xs text-slate-500">
                   الباسورد لازم يكون 8 أحرف على الأقل
                  </p>

                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-700"
                >
                  {showNewPassword ? "إخفاء" : "إظهار"}
                </button>
              </div>
            </div>

            <button
              onClick={addSupervisor}
              disabled={busy}
              className="mt-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-6 py-3 font-bold disabled:cursor-not-allowed disabled:opacity-60"
            >
              + إضافة مشرف
            </button>
          </div>

          {/* Supervisors list */}
          <div className="mt-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-bold">قائمة المشرفين</h2>
              <span className="bg-blue-50 text-blue-700 px-4 py-2 rounded-lg text-sm">
                {supervisors.length} مشرف
              </span>
            </div>

            {loading ? (
              <div className="text-center text-slate-400 py-10">
                جاري التحميل...
              </div>
            ) : supervisors.length === 0 ? (
              <div className="text-center text-slate-400 py-10">
                <p className="text-4xl mb-3">👨‍💼</p>
                <p className="font-bold">لا يوجد مشرفين حتى الآن</p>
                <p className="text-sm mt-2">
                  أضف أول مشرف من النموذج الموجود بالأعلى
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {supervisors.map((supervisor) => (
                  <div
                    key={supervisor.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4"
                  >
                    {editingId === supervisor.id ? (
                      <>
                        <input
                          type="text"
                          value={editedName}
                          onChange={(e) => setEditedName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveName(supervisor.id);
                          }}
                          className={`${inputClass} flex-1`}
                          autoFocus
                        />

                        <div className="flex gap-2">
                          <button
                            onClick={() => saveName(supervisor.id)}
                            disabled={busy}
                            className="bg-green-600 hover:bg-green-700 text-white rounded-lg px-4 py-2 text-sm disabled:opacity-60"
                          >
                            حفظ
                          </button>

                          <button
                            onClick={() => {
                              setEditingId(null);
                              setEditedName("");
                            }}
                            className="bg-slate-200 hover:bg-slate-300 rounded-lg px-4 py-2 text-sm"
                          >
                            إلغاء
                          </button>
                        </div>
                      </>
                    ) : passwordId === supervisor.id ? (
                      <>
                        <input
                          type="password"
                          dir="ltr"
                          value={passwordValue}
                          onChange={(e) => setPasswordValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") savePassword(supervisor.id);
                          }}
                          placeholder="الباسورد الجديد (8 حروف على الأقل)"
                          autoComplete="new-password"
                          className={`${inputClass} flex-1`}
                          autoFocus
                        />

                        <div className="flex gap-2">
                          <button
                            onClick={() => savePassword(supervisor.id)}
                            disabled={busy}
                            className="bg-green-600 hover:bg-green-700 text-white rounded-lg px-4 py-2 text-sm disabled:opacity-60"
                          >
                            حفظ
                          </button>

                          <button
                            onClick={() => {
                              setPasswordId(null);
                              setPasswordValue("");
                            }}
                            className="bg-slate-200 hover:bg-slate-300 rounded-lg px-4 py-2 text-sm"
                          >
                            إلغاء
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">
                              👤 {supervisor.name}
                            </span>

                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${
                                supervisor.isActive
                                  ? "bg-green-50 text-green-700"
                                  : "bg-red-50 text-red-600"
                              }`}
                            >
                              {supervisor.isActive ? "نشط" : "موقوف"}
                            </span>
                          </div>

                          <p
                            dir="ltr"
                            className="mt-1 text-start text-sm text-slate-500"
                          >
                            @{supervisor.username}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => {
                              setEditingId(supervisor.id);
                              setEditedName(supervisor.name);
                              setPasswordId(null);
                            }}
                            className="text-blue-600 hover:bg-blue-50 rounded-lg px-3 py-2 text-sm"
                          >
                            تعديل الاسم
                          </button>

                          <button
                            onClick={() => {
                              setPasswordId(supervisor.id);
                              setPasswordValue("");
                              setEditingId(null);
                            }}
                            className="text-blue-600 hover:bg-blue-50 rounded-lg px-3 py-2 text-sm"
                          >
                            تغيير الباسورد
                          </button>

                          <button
                            onClick={() => toggleActive(supervisor)}
                            disabled={busy}
                            className={`rounded-lg px-3 py-2 text-sm disabled:opacity-60 ${
                              supervisor.isActive
                                ? "text-red-600 hover:bg-red-50"
                                : "text-green-700 hover:bg-green-50"
                            }`}
                          >
                            {supervisor.isActive ? "إيقاف" : "تفعيل"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
