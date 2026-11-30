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

// ---- الحماية من تخمين الباسورد ----
// بنعد المحاولات الفاشلة في الداتابيس (مش في الذاكرة)، لأن الاستضافة
// serverless وممكن كل طلب يروح لنسخة مختلفة من السيرفر.
const WINDOW_MINUTES = 15; // المدة اللي بنعد فيها المحاولات
const MAX_FAILS_PER_USER = 5; // محاولات فاشلة لنفس اليوزر من نفس الجهاز/الشبكة
const MAX_FAILS_PER_IP = 20; // محاولات فاشلة من نفس الشبكة لأي يوزر
const TOO_MANY = `محاولات دخول غلط كتير. استنى ${WINDOW_MINUTES} دقيقة وحاول تاني`;

// عنوان الشبكة: الاستضافة بتحطه في x-forwarded-for (أول عنوان)
function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");

  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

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

  // المفتاحين: (الشبكة + اليوزر) و(الشبكة لوحدها)
  // اليوزر بحروف صغيرة عشان Ahmed و ahmed يتعدوا نفس المحاولات
  const ip = getClientIp(request);
  const userKey = `user:${ip}:${username.toLowerCase()}`;
  const ipKey = `ip:${ip}`;

  try {
    const since = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000);

    // بنفحص الحد قبل bcrypt (اللي بياخد وقت)
    const [userFails, ipFails] = await Promise.all([
      prisma.loginAttempt.count({
        where: { key: userKey, createdAt: { gte: since } },
      }),
      prisma.loginAttempt.count({
        where: { key: ipKey, createdAt: { gte: since } },
      }),
    ]);

    if (userFails >= MAX_FAILS_PER_USER || ipFails >= MAX_FAILS_PER_IP) {
      return Response.json(
        { error: TOO_MANY },
        {
          status: 429,
          headers: { "Retry-After": String(WINDOW_MINUTES * 60) },
        }
      );
    }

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
      // نسجّل المحاولة الفاشلة، وننضّف اللي أقدم من يوم
      await prisma.loginAttempt.createMany({
        data: [{ key: userKey }, { key: ipKey }],
      });

      await prisma.loginAttempt.deleteMany({
        where: {
          createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      });

      return Response.json({ error: INVALID }, { status: 401 });
    }

    // دخول ناجح: نصفّر عدّاد اليوزر ده
    await prisma.loginAttempt.deleteMany({ where: { key: userKey } });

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
