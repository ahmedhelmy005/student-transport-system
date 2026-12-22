
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const navigation = [
  {
    name: "لوحة التحكم",
    href: "/owner",
    icon: "🏠",
  },
  {
    name: "المساعدين",
    href: "/owner/assistants",
    icon: "👥",
  },
  {
    name: "الإيرادات",
    href: "/owner/revenue",
    icon: "💰",
  },
  {
    name: "المصروفات",
    href: "/owner/expenses",
    icon: "🧾",
  },
];

export default function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-50 text-slate-800"
    >
      <div className="flex min-h-screen">

        {/* خلفية القائمة على الموبايل */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/50 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* القائمة الجانبية */}
        <aside
          className={`
            fixed inset-y-0 right-0 z-50
            w-64 shrink-0 bg-slate-900 p-6 text-white
            transform transition-transform duration-300
            md:sticky md:top-0 md:h-screen md:translate-x-0
            ${
              sidebarOpen
                ? "translate-x-0"
                : "translate-x-full"
            }
          `}
        >
          <div className="mb-10 flex items-center justify-between">
            <h1 className="text-2xl font-bold">
              إدارة النقل
            </h1>

            {/* زر إغلاق القائمة على الموبايل */}
            <button
              onClick={() => setSidebarOpen(false)}
              className="text-2xl text-white md:hidden"
              aria-label="إغلاق القائمة"
            >
              ×
            </button>
          </div>

          <nav className="space-y-3">
            {navigation.map((item) => {
              const isActive =
                item.href === "/owner"
                  ? pathname === "/owner"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`block rounded-xl px-4 py-3 transition ${
                    isActive
                      ? "bg-blue-600 font-semibold text-white"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <span className="ml-2">
                    {item.icon}
                  </span>
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* محتوى الصفحة */}
        <main className="min-w-0 flex-1">

          {/* الشريط العلوي للموبايل */}
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">

            <button
              onClick={() => setSidebarOpen(true)}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-white"
              aria-label="فتح القائمة"
            >
              <span className="text-xl">☰</span>
              <span className="text-sm">القائمة</span>
            </button>

            <h2 className="font-bold text-slate-800">
              إدارة النقل
            </h2>

          </header>

          {children}
        </main>
      </div>
    </div>
  );
}
