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

// الواجهة بتتعامل مع التصنيفات بحروف صغيرة، والداتابيس بحروف كبيرة
const categoryToDb = {
  company: "COMPANY",
  bus: "BUS",
  driver: "DRIVER",
  other: "OTHER",
} as const;

const categoryFromDb = {
  COMPANY: "company",
  BUS: "bus",
  DRIVER: "driver",
  OTHER: "other",
} as const;

const createSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1, "اكتب اسم المصروف").max(100),
  category: z.enum(["company", "bus", "driver", "other"]),
  amount: z.number().positive("المبلغ لازم يكون أكبر من صفر").max(10_000_000),
  expenseDate: dateKey,
  notes: z.string().trim().max(500).default(""),
});

const expenseSelect = {
  id: true,
  title: true,
  category: true,
  amount: true,
  expenseDate: true,
  notes: true,
  createdAt: true,
} as const;

type ExpenseRow = {
  id: string;
  title: string;
  category: keyof typeof categoryFromDb;
  amount: { toString(): string };
  expenseDate: Date;
  notes: string;
  createdAt: Date;
};

function serialize(expense: ExpenseRow) {
  return {
    id: expense.id,
    title: expense.title,
    category: categoryFromDb[expense.category],
    amount: Number(expense.amount),
    date: expense.expenseDate.toISOString().slice(0, 10),
    notes: expense.notes,
    createdAt: expense.createdAt.toISOString(),
  };
}

// POST: تسجيل مصروف للشركة (للمدير بس)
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
      { error: parsed.error.issues[0]?.message ?? "راجع بيانات المصروف" },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // لو نفس المصروف اتبعت قبل كده (إعادة إرسال)، نرجّعه من غير ما نكرره
  const existing = await prisma.managerExpense.findUnique({
    where: { id: data.id },
    select: expenseSelect,
  });

  if (existing) {
    return Response.json({ expense: serialize(existing), duplicate: true });
  }

  try {
    const expense = await prisma.managerExpense.create({
      data: {
        id: data.id,
        createdById: auth.user.id,
        title: data.title,
        category: categoryToDb[data.category],
        amount: Math.round(data.amount * 100) / 100,
        expenseDate: startOf(data.expenseDate),
        notes: data.notes,
      },
      select: expenseSelect,
    });

    return Response.json({ expense: serialize(expense) }, { status: 201 });
  } catch (error) {
    // طلبين بنفس الـ id وصلوا في نفس اللحظة
    if ((error as { code?: string }).code === "P2002") {
      const again = await prisma.managerExpense.findUnique({
        where: { id: data.id },
        select: expenseSelect,
      });

      if (again) {
        return Response.json({ expense: serialize(again), duplicate: true });
      }
    }

    console.error("create manager expense failed:", error);
    return Response.json({ error: "حصلت مشكلة، حاول تاني" }, { status: 500 });
  }
}

const querySchema = z.object({
  date: dateKey.optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
});

// GET: مصروفات الشركة (للمدير بس). الفلاتر: ?date= أو ?from=&to=
export async function GET(request: Request) {
  const auth = await requireRole("MANAGER");
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);

  const parsed = querySchema.safeParse({
    date: searchParams.get("date") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json({ error: "راجع الفلاتر" }, { status: 400 });
  }

  const { date, from, to } = parsed.data;

  const where = date
    ? { expenseDate: startOf(date) }
    : from || to
      ? {
          expenseDate: {
            ...(from && { gte: startOf(from) }),
            ...(to && { lte: startOf(to) }),
          },
        }
      : undefined;

  const expenses = await prisma.managerExpense.findMany({
    where,
    select: expenseSelect,
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  return Response.json({ expenses: expenses.map(serialize) });
}
