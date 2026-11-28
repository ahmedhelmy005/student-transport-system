import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";

// الموقع بيستخدم رابط الـ pooled (اللي فيه -pooler)
const connectionString = process.env.DATABASE_URL_POOLED;

if (!connectionString) {
  throw new Error("DATABASE_URL_POOLED مش موجود في ملف .env");
}

// في وضع التطوير Next.js بيعيد تحميل الملفات كتير،
// فبنحفظ الـ client في globalThis عشان منفتحش اتصالات جديدة كل مرة
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}