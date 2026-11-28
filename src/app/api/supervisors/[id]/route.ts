import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

const publicFields = {
  id: true,
  name: true,
  username: true,
  isActive: true,
  createdAt: true,
} as const;

// أي حقل اختياري، بس لازم واحد على الأقل
const updateSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    isActive: z.boolean().optional(),
    password: z.string().min(8).max(200).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "مفيش حاجة تتعدّل",
  });

// PATCH: تعديل الاسم، أو إيقاف/تفعيل الحساب، أو تغيير الباسورد (للمدير بس)
// مفيش حذف: بنوقف الحساب عشان رحلاته ومصروفاته تفضل محفوظة
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole("MANAGER");
  if (auth.error) return auth.error;

  const { id } = await params;

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "راجع البيانات" },
      { status: 400 }
    );
  }

  // بنعدّل المشرفين بس، مش المدير
  const target = await prisma.user.findFirst({
    where: { id, role: "SUPERVISOR" },
    select: { id: true },
  });

  if (!target) {
    return Response.json({ error: "المشرف غير موجود" }, { status: 404 });
  }

  const { name, isActive, password } = parsed.data;

  try {
    const supervisor = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(name !== undefined && { name }),
        ...(isActive !== undefined && { isActive }),
        ...(password !== undefined && {
          passwordHash: await bcrypt.hash(password, 12),
        }),
      },
      select: publicFields,
    });

    return Response.json({ supervisor });
  } catch (error) {
    console.error("update supervisor failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}
