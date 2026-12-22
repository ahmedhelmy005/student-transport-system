
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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

  /*{
    name: "الأسعار",
    href: "/owner/settings",
    icon: "⚙️",
  },*/

];

export default function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-slate-50 text-slate-800"
    >
      <div className="flex min-h-screen">
        {/* القائمة الجانبية */}
        <aside className="hidden w-64 shrink-0 bg-slate-900 p-6 text-white md:block">
          <h1 className="mb-10 text-2xl font-bold">
            إدارة النقل
          </h1>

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
                  className={`block rounded-xl px-4 py-3 transition ${
                    isActive
                      ? "bg-blue-600 font-semibold text-white"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <span className="ml-2">{item.icon}</span>
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* محتوى الصفحة */}
        <main className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
