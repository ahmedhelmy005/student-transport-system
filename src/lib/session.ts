import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export type Role = "MANAGER" | "SUPERVISOR";

export type SessionPayload = {
  userId: string;
  role: Role;
  name: string;
};

export const SESSION_COOKIE = "session";
const DURATION_DAYS = 7;

// المفتاح السري اللي بيوقّع الجلسة (من ملف .env)
function getKey() {
  const secret = process.env.SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET مش موجود في .env أو أقصر من 32 حرف");
  }

  return new TextEncoder().encode(secret);
}

// بيعمل "تذكرة" موقّعة فيها بيانات المستخدم
export async function encrypt(payload: SessionPayload) {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURATION_DAYS}d`)
    .sign(getKey());
}

// بيتأكد إن التذكرة سليمة ومنتهتش، ويرجّع البيانات أو null
export async function decrypt(
  token?: string
): Promise<SessionPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getKey(), {
      algorithms: ["HS256"],
    });

    const { userId, role, name } = payload as Record<string, unknown>;

    if (
      typeof userId !== "string" ||
      typeof name !== "string" ||
      (role !== "MANAGER" && role !== "SUPERVISOR")
    ) {
      return null;
    }

    return { userId, role, name };
  } catch {
    return null;
  }
}

// بيحفظ الجلسة في cookie
// httpOnly: الـ JavaScript في المتصفح مش بيقدر يقراها (حماية من سرقتها)
export async function createSession(payload: SessionPayload) {
  const token = await encrypt(payload);
  const store = await cookies();

  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURATION_DAYS * 24 * 60 * 60,
  });
}

// بيرجّع الجلسة الحالية (أو null لو مفيش تسجيل دخول)
export async function getSession() {
  const store = await cookies();
  return decrypt(store.get(SESSION_COOKIE)?.value);
}

// تسجيل الخروج
export async function deleteSession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
