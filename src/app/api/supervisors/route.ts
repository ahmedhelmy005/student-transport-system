import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

// الحقول اللي بنرجّعها، والباسورد (حتى المشفّر) عمره ما بيترجّع
const publicFields = {
  id: true,
  name: true,
  username: true,
  isActive: true,
  createdAt: true,
} as const;

const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,50}$/, "اسم المستخدم حروف إنجليزي صغيرة وأرقام فقط"),
  password: z.string().min(8).max(200),
});

// GET: قايمة المشرفين (للمدير بس)
export async function GET() {
  const auth = await requireRole("MANAGER");
  if (auth.error) return auth.error;

  const supervisors = await prisma.user.findMany({
    where: { role: "SUPERVISOR" },
    select: publicFields,
    orderBy: { createdAt: "asc" },
  });

  return Response.json({ supervisors });
}

// POST: إضافة مشرف جديد (للمدير بس)
export async function POST(request: Request) {
  const auth = await requireRole("MANAGER");
  if (auth.error) return auth.error;

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "راجع البيانات" },
      { status: 400 }
    );
  }

  const { name, username, password } = parsed.data;

  try {
    const supervisor = await prisma.user.create({
      data: {
        name,
        username,
        passwordHash: await bcrypt.hash(password, 12),
        role: "SUPERVISOR",
      },
      select: publicFields,
    });

    return Response.json({ supervisor }, { status: 201 });
  } catch (error) {
    // P2002 = اسم المستخدم متكرر
    if ((error as { code?: string }).code === "P2002") {
      return Response.json(
        { error: "اسم المستخدم ده موجود بالفعل" },
        { status: 409 }
      );
    }

    console.error("create supervisor failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}
