import { prisma } from "@/lib/prisma";
import { getSession, type Role } from "@/lib/session";

type AuthResult =
  | { user: { id: string; name: string; role: Role }; error?: undefined }
  | { error: Response; user?: undefined };

// بيتحقق إن المستخدم مسجّل دخول، وحسابه لسه شغال، ودوره من الأدوار المسموحة.
// ممكن تبعتله دور واحد: requireRole("MANAGER")
// أو أكتر من دور: requireRole(["MANAGER", "SUPERVISOR"])
// بنرجع للداتابيس في كل طلب (مش بنعتمد على الـ cookie بس)،
// فلو المدير أوقف مشرف، طلباته بتتوقف فوراً.
export async function requireRole(
  roles: Role | Role[]
): Promise<AuthResult> {
  const allowed = Array.isArray(roles) ? roles : [roles];
  const session = await getSession();

  if (!session) {
    return {
      error: Response.json({ error: "لازم تسجّل دخول" }, { status: 401 }),
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, name: true, role: true, isActive: true },
  });

  if (!user || !user.isActive) {
    return {
      error: Response.json({ error: "الحساب غير متاح" }, { status: 401 }),
    };
  }

  if (!allowed.includes(user.role)) {
    return {
      error: Response.json({ error: "غير مصرّح لك" }, { status: 403 }),
    };
  }

  return { user: { id: user.id, name: user.name, role: user.role } };
}
