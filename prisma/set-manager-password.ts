// بيغيّر باسورد المدير في الداتابيس.
// بتشغّله من جهازك: npx tsx prisma/set-manager-password.ts
// الباسورد بتكتبه في الـ Terminal من غير ما يظهر، ومش بيتخزن في أي ملف.
import "dotenv/config";
import readline from "node:readline";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

// بيسأل سؤال ويخفي اللي بتكتبه
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const hidden = rl as unknown as {
      _writeToOutput: (text: string) => void;
      output: NodeJS.WriteStream;
    };

    let muted = false;
    hidden._writeToOutput = (text: string) => {
      if (!muted) hidden.output.write(text);
    };

    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });

    muted = true;
  });
}

async function main() {
  const connectionString =
    process.env.DATABASE_URL_POOLED ?? process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("No database URL found in .env");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    const managers = await prisma.user.findMany({
      where: { role: "MANAGER" },
      select: { id: true, name: true, username: true },
    });

    if (managers.length !== 1) {
      throw new Error(`Expected exactly 1 manager, found ${managers.length}`);
    }

    const manager = managers[0];
    console.log(`Manager: ${manager.name} (username: ${manager.username})`);

    const first = await askHidden("New password (min 12 characters): ");

    if (first.length < 12) {
      throw new Error("Password must be at least 12 characters");
    }

    const second = await askHidden("Type it again to confirm: ");

    if (first !== second) {
      throw new Error("The two passwords do not match. Nothing was changed.");
    }

    await prisma.user.update({
      where: { id: manager.id },
      data: { passwordHash: await bcrypt.hash(first, 12) },
    });

    console.log("Done. The manager password was changed.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});