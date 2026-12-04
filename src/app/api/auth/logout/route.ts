import { NextResponse } from "next/server";
import { clearSession, verifySameOrigin } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  await clearSession();
  return NextResponse.json({ message: "Signed out." });
}
