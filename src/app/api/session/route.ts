import { NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  const role = session.roles.includes("Admin") ? "Admin" : session.roles.includes("Volunteer") ? "Volunteer" : session.roles.includes("Patient") ? "Patient" : "unknown";
  return NextResponse.json({ userId: session.id, name: session.name, email: session.email, role, permissions: session.permissions });
}
