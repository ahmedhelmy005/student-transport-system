import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

// DELETE: حذف رحلة عودة (المشرف بيحذف رحلاته هو بس)
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole("SUPERVISOR");
  if (auth.error) return auth.error;

  const { id } = await params;

  // deleteMany عشان نشترط إن الرحلة بتاعة المشرف ده بالذات
  const result = await prisma.returnTrip.deleteMany({
    where: { id, supervisorId: auth.user.id },
  });

  if (result.count === 0) {
    return Response.json({ error: "رحلة العودة غير موجودة" }, { status: 404 });
  }

  return Response.json({ ok: true });
}
