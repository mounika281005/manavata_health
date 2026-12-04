import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import type { User } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";

const scrypt = promisify(scryptCallback);
export const SESSION_COOKIE = "manavata_session";

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, salt, expectedHex] = encoded.split("$");
  if (algorithm !== "scrypt" || !salt || !/^[a-f0-9]{128}$/i.test(expectedHex ?? "")) return false;
  const actual = await scrypt(password, salt, 64) as Buffer;
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function sessionDurationSeconds(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS ?? 12);
  return Math.min(24 * 60 * 60, Math.max(60 * 60, (Number.isFinite(hours) ? hours : 12) * 60 * 60));
}

export async function createSession(user: Pick<User, "id">): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const lifetime = sessionDurationSeconds();
  const now = new Date();
  const requestHeaders = await headers();
  await getPrisma().userSession.create({
    data: {
      userId: user.id,
      tokenHash: hashOpaqueToken(token),
      expiresAt: new Date(now.getTime() + lifetime * 1000),
      ipAddress: requestHeaders.get("x-real-ip")?.slice(0, 64) ?? null,
      userAgent: requestHeaders.get("user-agent")?.slice(0, 512) ?? null,
    },
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: lifetime,
  });
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await getPrisma().userSession.deleteMany({ where: { tokenHash: hashOpaqueToken(token) } });
  }
  cookieStore.delete(SESSION_COOKIE);
}

export type AuthenticatedSession = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  permissions: string[];
};

export async function getAuthenticatedSession(): Promise<AuthenticatedSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const prisma = getPrisma();
  const session = await prisma.userSession.findUnique({
    where: { tokenHash: hashOpaqueToken(token) },
    include: {
      user: {
        include: {
          roles: {
            include: {
              role: {
                include: { permissions: { include: { permission: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!session) return null;
  if (session.expiresAt <= new Date() || !session.user.isActive) {
    await prisma.userSession.deleteMany({ where: { id: session.id } });
    return null;
  }
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
    await prisma.userSession.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    roles: session.user.roles.map(({ role }) => role.label),
    permissions: [...new Set(session.user.roles.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.key)))],
  };
}

export async function hasPermission(permission: string): Promise<boolean> {
  const session = await getAuthenticatedSession();
  return Boolean(session?.permissions.includes(permission));
}

export async function verifySameOrigin(request: Request): Promise<boolean> {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    return Boolean(host && originUrl.host.toLowerCase() === host.toLowerCase());
  } catch {
    return false;
  }
}
