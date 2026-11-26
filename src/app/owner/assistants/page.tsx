
"use client";

import { useEffect, useState } from "react";

export default function AssistantsPage() {
  const [assistants, setAssistants] = useState<string[]>([]);
  const [newAssistant, setNewAssistant] = useState("");
  const [editingAssistant, setEditingAssistant] = useState<string | null>(null);
  const [editedName, setEditedName] = useState("");

  useEffect(() => {
    try {
      const data = localStorage.getItem("assistants");
      setAssistants(data ? JSON.parse(data) : []);
    } catch {
      setAssistants([]);
    }
  }, []);

  const saveAssistants = (updated: string[]) => {
    setAssistants(updated);
    localStorage.setItem("assistants", JSON.stringify(updated));
  };

  const addAssistant = () => {
    const name = newAssistant.trim();

    if (!name) {
      alert("اكتب اسم المساعد الأول");
      return;
    }

    if (assistants.includes(name)) {
      alert("الاسم ده موجود بالفعل");
      return;
    }

    saveAssistants([...assistants, name]);
    setNewAssistant("");
  };

  const startEditing = (name: string) => {
    setEditingAssistant(name);
    setEditedName(name);
  };

  const updateAssistant = () => {
    const name = editedName.trim();

    if (!name) {
      alert("اكتب الاسم الجديد");
      return;
    }

    if (
      name !== editingAssistant &&
      assistants.includes(name)
    ) {
      alert("الاسم ده موجود بالفعل");
      return;
    }

    const updated = assistants.map((assistant) =>
      assistant === editingAssistant ? name : assistant
    );

    saveAssistants(updated);
    setEditingAssistant(null);
    setEditedName("");
  };

  const deleteAssistant = (name: string) => {
    if (!confirm(`هل أنت متأكد من حذف المساعد ${name}؟`)) return;

    const updated = assistants.filter((item) => item !== name);
    saveAssistants(updated);
  };

  return (
    <main dir="rtl" className="min-h-screen bg-slate-100 text-slate-800">
      <div className="flex min-h-screen">
       

        {/* Main */}
        <section className="flex-1 min-w-0 p-5 md:p-8">
          <header className="flex flex-wrap justify-between items-center gap-4 mb-8">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">
                إدارة المساعدين
              </h1>
              <p className="text-slate-500 mt-2">
                إضافة وتعديل وحذف أسماء المساعدين
              </p>
            </div>

            <a
              href="/owner"
              className="bg-white rounded-xl p-3 shadow-sm text-sm hover:bg-slate-50"
            >
              العودة للوحة التحكم
            </a>
          </header>

          {/* Add assistant */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6">
            <h2 className="text-xl font-bold mb-2">إضافة مساعد جديد</h2>
            <p className="text-sm text-slate-500 mb-5">
              أضف أسماء المساعدين الذين سيقومون بتسجيل الرحلات
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={newAssistant}
                onChange={(e) => setNewAssistant(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addAssistant();
                }}
                placeholder="اكتب اسم المساعد"
                className="flex-1 border border-slate-300 rounded-xl p-3 outline-none focus:border-blue-500"
              />

              <button
                onClick={addAssistant}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-6 py-3 font-bold"
              >
                + إضافة مساعد
              </button>
            </div>
          </div>

          {/* Assistants list */}
          <div className="mt-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-bold">قائمة المساعدين</h2>
              <span className="bg-blue-50 text-blue-700 px-4 py-2 rounded-lg text-sm">
                {assistants.length} مساعد
              </span>
            </div>

            {assistants.length === 0 ? (
              <div className="text-center text-slate-400 py-10">
                <p className="text-4xl mb-3">👨‍💼</p>
                <p className="font-bold">لا يوجد مساعدين حتى الآن</p>
                <p className="text-sm mt-2">
                  أضف أول مساعد من النموذج الموجود بالأعلى
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {assistants.map((assistant) => (
                  <div
                    key={assistant}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4"
                  >
                    {editingAssistant === assistant ? (
                      <>
                        <input
                          type="text"
                          value={editedName}
                          onChange={(e) => setEditedName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") updateAssistant();
                          }}
                          className="flex-1 border border-slate-300 rounded-lg p-3 outline-none focus:border-blue-500"
                          autoFocus
                        />

                        <div className="flex gap-2">
                          <button
                            onClick={updateAssistant}
                            className="bg-green-600 hover:bg-green-700 text-white rounded-lg px-4 py-2 text-sm"
                          >
                            حفظ
                          </button>

                          <button
                            onClick={() => {
                              setEditingAssistant(null);
                              setEditedName("");
                            }}
                            className="bg-slate-200 hover:bg-slate-300 rounded-lg px-4 py-2 text-sm"
                          >
                            إلغاء
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold">👤 {assistant}</span>

                        <div className="flex gap-2">
                          <button
                            onClick={() => startEditing(assistant)}
                            className="text-blue-600 hover:bg-blue-50 rounded-lg px-3 py-2 text-sm"
                          >
                            تعديل
                          </button>

                          <button
                            onClick={() => deleteAssistant(assistant)}
                            className="text-red-600 hover:bg-red-50 rounded-lg px-3 py-2 text-sm"
                          >
                            حذف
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
