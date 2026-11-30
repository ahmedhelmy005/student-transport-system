import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ لازم يكون بصيغة YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)), {
    message: "تاريخ غير صالح",
  });

const startOf = (key: string) => new Date(`${key}T00:00:00.000Z`);

// الـ id والتاريخ بيتولدوا على موبايل المشرف (للـ offline ومنع التكرار)
const createSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1, "اكتب بند المصروف").max(100),
  amount: z.number().positive("المبلغ لازم يكون أكبر من صفر").max(1_000_000),
  notes: z.string().trim().max(500).default(""),
  expenseDate: dateKey,
  createdAt: z.string().datetime(),
});

const expenseSelect = {
  id: true,
  supervisorId: true,
  supervisor: { select: { name: true } },
  title: true,
  amount: true,
  notes: true,
  expenseDate: true,
  createdAt: true,
  syncedAt: true,
} as const;

type ExpenseRow = {
  id: string;
  supervisorId: string;
  supervisor: { name: string };
  title: string;
  amount: { toString(): string };
  notes: string;
  expenseDate: Date;
  createdAt: Date;
  syncedAt: Date;
};

function serialize(expense: ExpenseRow) {
  return {
    id: expense.id,
    supervisorId: expense.supervisorId,
    supervisorName: expense.supervisor.name,
    title: expense.title,
    amount: Number(expense.amount),
    notes: expense.notes,
    expenseDate: expense.expenseDate.toISOString().slice(0, 10),
    createdAt: expense.createdAt.toISOString(),
    syncedAt: expense.syncedAt.toISOString(),
  };
}

// POST: تسجيل مصروف (للمشرف بس)
export async function POST(request: Request) {
  const auth = await requireRole("SUPERVISOR");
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
      { error: parsed.error.issues[0]?.message ?? "راجع بيانات المصروف" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const userId = auth.user.id;

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  if (data.expenseDate > tomorrow) {
    return Response.json(
      { error: "تاريخ المصروف في المستقبل" },
      { status: 400 }
    );
  }

  // لو نفس المصروف اتبعت قبل كده، نرجّعه من غير ما نكرره
  async function findExisting() {
    const existing = await prisma.supervisorExpense.findUnique({
      where: { id: data.id },
      select: expenseSelect,
    });

    if (!existing) return null;

    if (existing.supervisorId !== userId) {
      return Response.json({ error: "المعرّف مستخدم بالفعل" }, { status: 409 });
    }

    return Response.json({ expense: serialize(existing), duplicate: true });
  }

  const existing = await findExisting();
  if (existing) return existing;

  try {
    const expense = await prisma.supervisorExpense.create({
      data: {
        id: data.id,
        supervisorId: userId,
        title: data.title,
        amount: Math.round(data.amount * 100) / 100,
        notes: data.notes,
        expenseDate: startOf(data.expenseDate),
        createdAt: new Date(
          Math.min(new Date(data.createdAt).getTime(), Date.now())
        ),
      },
      select: expenseSelect,
    });

    return Response.json({ expense: serialize(expense) }, { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      const again = await findExisting();
      if (again) return again;
    }

    console.error("create expense failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}

const querySchema = z.object({
  date: dateKey.optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
  supervisorId: z.string().uuid().optional(),
});

// GET: قايمة المصروفات
// المشرف: مصروفاته هو بس. المدير: الكل (وممكن يفلتر).
export async function GET(request: Request) {
  const auth = await requireRole(["MANAGER", "SUPERVISOR"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);

  const parsed = querySchema.safeParse({
    date: searchParams.get("date") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
    supervisorId: searchParams.get("supervisorId") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json({ error: "راجع الفلاتر" }, { status: 400 });
  }

  const { date, from, to, supervisorId } = parsed.data;
  const isManager = auth.user.role === "MANAGER";

  const expenses = await prisma.supervisorExpense.findMany({
    where: {
      supervisorId: isManager ? supervisorId : auth.user.id,
      ...(date
        ? { expenseDate: startOf(date) }
        : {
            ...((from || to) && {
              expenseDate: {
                ...(from && { gte: startOf(from) }),
                ...(to && { lte: startOf(to) }),
              },
            }),
          }),
    },
    select: expenseSelect,
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  return Response.json({ expenses: expenses.map(serialize) });
}
