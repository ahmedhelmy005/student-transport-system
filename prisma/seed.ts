import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../generated/prisma/client";

// الاتصال بالداتابيس عن طريق الـ driver adapter (مطلوب في Prisma 7)
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  // بيانات المدير بتيجي من ملف .env، مش مكتوبة في الكود
  const username = process.env.SEED_MANAGER_USERNAME;
  const password = process.env.SEED_MANAGER_PASSWORD;
  const name = process.env.SEED_MANAGER_NAME ?? "المدير";

  if (!username || !password) {
    throw new Error(
      "ضيف SEED_MANAGER_USERNAME و SEED_MANAGER_PASSWORD في ملف .env الأول"
    );
  }

  if (password.length < 8) {
    throw new Error("الباسورد لازم يكون 8 حروف أو أكتر");
  }

  // الباسورد بيتشفّر قبل ما يتخزن، ومبيتخزنش كنص عادي أبداً
  const passwordHash = await bcrypt.hash(password, 12);

  // upsert: لو المدير موجود قبل كده مش هيتكرر ومش هيتغير
  const manager = await prisma.user.upsert({
    where: { username },
    update: {},
    create: {
      name,
      username,
      passwordHash,
      role: "MANAGER",
    },
  });

  // أسعار التذاكر الافتراضية (صف واحد id = 1)
  const settings = await prisma.setting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      oneWayPrice: 45,
      roundTripPrice: 80,
    },
  });

  console.log("تم إنشاء المدير:", manager.username);
  console.log(
    "الأسعار: ذهاب",
    settings.oneWayPrice.toString(),
    "/ ذهاب وعودة",
    settings.roundTripPrice.toString()
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
