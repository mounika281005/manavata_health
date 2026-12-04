import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, verifyPassword, verifySameOrigin } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256) });
const dummyPasswordHash = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

export async function POST(request: Request) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ message: "Enter a valid email address and password." }, { status: 400 });

  const prisma = getPrisma();
  const email = parsed.data.email.toLocaleLowerCase();
  const since = new Date(Date.now() - 15 * 60 * 1000);
  const recentFailures = await prisma.loginAttempt.count({ where: { normalizedEmail: email, succeeded: false, attemptedAt: { gte: since } } });
  if (recentFailures >= 8) return NextResponse.json({ message: "Too many sign-in attempts. Try again in 15 minutes." }, { status: 429 });

  const user = await prisma.user.findUnique({ where: { normalizedEmail: email } });
  const locked = user?.lockedUntil && user.lockedUntil > new Date();
  const passwordValid = await verifyPassword(parsed.data.password, user?.passwordHash ?? dummyPasswordHash);
  const passwordMatches = Boolean(user && !locked && user.isActive && passwordValid);
  await prisma.loginAttempt.create({
    data: {
      normalizedEmail: email,
      succeeded: Boolean(passwordMatches),
      ipAddress: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
      userAgent: request.headers.get("user-agent")?.slice(0, 512) ?? null,
    },
  });
  if (!user || !passwordMatches) {
    if (user) {
      const failedLoginCount = user.failedLoginCount + 1;
      const shouldLock = failedLoginCount >= 8;
      await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: shouldLock ? 0 : failedLoginCount, lockedUntil: shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : user.lockedUntil } });
    }
    return NextResponse.json({ message: "Email or password is incorrect." }, { status: 401 });
  }

  await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await createSession(user);
  return NextResponse.json({ message: "Signed in." });
}
