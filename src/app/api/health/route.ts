import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.user.count();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}