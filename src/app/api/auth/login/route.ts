import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/session";

// شكل البيانات المسموح بيها في طلب الدخول
const loginSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
  role: z.enum(["MANAGER", "SUPERVISOR"]),
});

// رسالة واحدة لكل أنواع الفشل، عشان محدّش يعرف إن اليوزر موجود ولا لأ
const INVALID = "اسم المستخدم أو كلمة المرور غير صحيحة";

// هاش وهمي: بنقارن بيه لما اليوزر مش موجود،
// فوقت الرد يفضل متقارب ومحدّش يستنتج إن اليوزر مش موجود
let dummyHash: string | null = null;

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "من فضلك راجع البيانات" }, { status: 400 });
  }

  const { username, password, role } = parsed.data;

  try {
   const user = await prisma.user.findFirst({
  where: { username: { equals: username, mode: "insensitive" } },
});

    if (!dummyHash) {
      dummyHash = await bcrypt.hash("dummy-password", 12);
    }

    const passwordOk = await bcrypt.compare(
      password,
      user?.passwordHash ?? dummyHash
    );

    if (!user || !passwordOk || !user.isActive || user.role !== role) {
      return Response.json({ error: INVALID }, { status: 401 });
    }

    await createSession({
      userId: user.id,
      role: user.role,
      name: user.name,
    });

    return Response.json({ ok: true, role: user.role });
  } catch (error) {
    console.error("login failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}
