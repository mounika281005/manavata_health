import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeLocationName } from "@/data/villages";
import { getAuthenticatedSession, verifySameOrigin } from "@/lib/auth";
import { mapHealthCentre } from "@/lib/health-centres";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const centreSchema = z.object({
  name: z.string().trim().min(1).max(180),
  code: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  district: z.string().trim().max(150).nullable().optional(),
  mandal: z.string().trim().max(150).nullable().optional(),
  state: z.string().trim().max(150).nullable().optional(),
  country: z.string().trim().min(1).max(150).default("India"),
  phone: z.string().trim().max(40).nullable().optional(),
});
const includeActivity = {
  villages: { select: { id: true } },
  camps: { select: { startsAt: true, patientVisits: { select: { id: true } }, assignments: { select: { doctorId: true, volunteerId: true } } } },
};

export async function GET() {
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:read")) return NextResponse.json({ message: "You do not have permission to view health centres." }, { status: 403 });
  const centres = await getPrisma().healthCentre.findMany({ where: { isActive: true }, include: includeActivity, orderBy: { name: "asc" } });
  const data = centres.map(mapHealthCentre);
  return NextResponse.json({ data, total: data.length });
}

export async function POST(request: Request) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:manage")) return NextResponse.json({ message: "You do not have permission to manage health centres." }, { status: 403 });
  const parsed = centreSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid health centre details.", issues: parsed.error.flatten() }, { status: 400 });
  const details = parsed.data;
  const normalizedName = normalizeLocationName(details.name);
  const prisma = getPrisma();
  const duplicate = await prisma.healthCentre.findUnique({ where: { normalizedName }, select: { id: true, name: true } });
  if (duplicate) return NextResponse.json({ message: `A health centre named ${duplicate.name} already exists.` }, { status: 409 });
  try {
    const centre = await prisma.$transaction(async (tx) => {
      const created = await tx.healthCentre.create({ data: {
        name: details.name,
        normalizedName,
        code: details.code || null,
        address: details.address || null,
        district: details.district || null,
        mandal: details.mandal || null,
        state: details.state || null,
        country: details.country,
        phone: details.phone || null,
      } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "health-centre.created", entityType: "health-centre", entityId: created.id, after: { name: created.name, code: created.code } } });
      return tx.healthCentre.findUniqueOrThrow({ where: { id: created.id }, include: includeActivity });
    }, { isolationLevel: "Serializable" });
    return NextResponse.json(mapHealthCentre(centre), { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ message: "A health centre with that name or code already exists." }, { status: 409 });
    throw error;
  }
}
