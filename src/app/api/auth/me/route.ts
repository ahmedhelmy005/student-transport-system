import { requireRole } from "@/lib/auth";

// بيرجّع بيانات المستخدم المسجّل دخوله (الصفحة بتستخدمه تعرف الاسم والدور)
export async function GET() {
  const auth = await requireRole(["MANAGER", "SUPERVISOR"]);
  if (auth.error) return auth.error;

  return Response.json({ user: auth.user });
}
