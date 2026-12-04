import { NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { mapHealthCentre } from "@/lib/health-centres";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:read")) return NextResponse.json({ message: "You do not have permission to view health centres." }, { status: 403 });
  const { id } = await params;
  const centre = await getPrisma().healthCentre.findUnique({ where: { id }, include: {
    villages: { select: { id: true } },
    camps: { select: { startsAt: true, patientVisits: { select: { id: true } }, assignments: { select: { doctorId: true, volunteerId: true } } } },
  } });
  if (!centre || !centre.isActive) return NextResponse.json({ message: "Health centre not found." }, { status: 404 });
  return NextResponse.json(mapHealthCentre(centre));
}
