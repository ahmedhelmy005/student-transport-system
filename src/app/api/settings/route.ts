import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

// الأسعار بتتخزن كـ Decimal، فبنحوّلها لأرقام عادية قبل ما نرجّعها
function toResponse(setting: {
  oneWayPrice: { toString(): string };
  roundTripPrice: { toString(): string };
  returnPrice: { toString(): string };
}) {
  return {
    oneWayPrice: Number(setting.oneWayPrice),
    roundTripPrice: Number(setting.roundTripPrice),
    returnPrice: Number(setting.returnPrice),
  };
}

// GET: الأسعار الحالية (المدير والمشرف الاتنين يقدروا يقروها)
export async function GET() {
  const auth = await requireRole(["MANAGER", "SUPERVISOR"]);
  if (auth.error) return auth.error;

  // لو الصف مش موجود لأي سبب، بيتعمل بالأسعار الافتراضية (45 و80)
  const setting = await prisma.setting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  return Response.json(toResponse(setting));
}

const updateSchema = z
  .object({
    oneWayPrice: z.number().positive().max(100000).optional(),
    roundTripPrice: z.number().positive().max(100000).optional(),
    returnPrice: z.number().positive().max(100000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "مفيش حاجة تتعدّل",
  });

// PATCH: تعديل الأسعار (للمدير بس)
// التعديل بيسري على الرحلات الجديدة بس، لأن كل رحلة بتحفظ سعرها وقت التسجيل
export async function PATCH(request: Request) {
  const auth = await requireRole("MANAGER");
  if (auth.error) return auth.error;

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "راجع الأسعار" },
      { status: 400 }
    );
  }

  const { oneWayPrice, roundTripPrice, returnPrice } = parsed.data;

  // تقريب لأقرب قرش (خانتين عشريتين)
  const round = (value: number) => Math.round(value * 100) / 100;

  try {
    const setting = await prisma.setting.upsert({
      where: { id: 1 },
      update: {
        ...(oneWayPrice !== undefined && { oneWayPrice: round(oneWayPrice) }),
        ...(roundTripPrice !== undefined && {
          roundTripPrice: round(roundTripPrice),
        }),
        ...(returnPrice !== undefined && { returnPrice: round(returnPrice) }),
      },
      create: {
        id: 1,
        ...(oneWayPrice !== undefined && { oneWayPrice: round(oneWayPrice) }),
        ...(roundTripPrice !== undefined && {
          roundTripPrice: round(roundTripPrice),
        }),
        ...(returnPrice !== undefined && { returnPrice: round(returnPrice) }),
      },
    });

    return Response.json(toResponse(setting));
  } catch (error) {
    console.error("update settings failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}
