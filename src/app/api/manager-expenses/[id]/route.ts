import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

// DELETE: حذف مصروف شركة (للمدير بس)
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole("MANAGER");
  if (auth.error) return auth.error;

  const { id } = await params;

  const result = await prisma.managerExpense.deleteMany({ where: { id } });

  if (result.count === 0) {
    return Response.json({ error: "المصروف غير موجود" }, { status: 404 });
  }

  return Response.json({ ok: true });
}
