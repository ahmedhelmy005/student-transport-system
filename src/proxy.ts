import { NextResponse, type NextRequest } from "next/server";
import { decrypt, SESSION_COOKIE } from "@/lib/session";

// بيشتغل قبل ما أي صفحة محمية تتفتح
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const session = await decrypt(request.cookies.get(SESSION_COOKIE)?.value);

  // مفيش تسجيل دخول: رجّعه لصفحة الدخول
  if (!session) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  // صفحات المدير: للمدير بس
  if (pathname.startsWith("/owner") && session.role !== "MANAGER") {
    return NextResponse.redirect(new URL("/assistant", request.url));
  }

  // صفحة المشرف: للمشرف بس
  if (pathname.startsWith("/assistant") && session.role !== "SUPERVISOR") {
    return NextResponse.redirect(new URL("/owner", request.url));
  }

  return NextResponse.next();
}

// الصفحات اللي الـ proxy بيحميها
export const config = {
  matcher: ["/owner/:path*", "/assistant/:path*"],
};
