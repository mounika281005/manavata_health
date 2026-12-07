import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeLocationName } from "@/data/villages";
import { similarHealthCentreNames } from "@/lib/health-centre-utils";
import { getAuthenticatedSession, verifySameOrigin } from "@/lib/auth";
import { mapHealthCentre } from "@/lib/health-centres";
import { mapHealthCentreRecord } from "@/services/health-centres/health-centre-schedule-service";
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
  nameTelugu: z.string().trim().max(180).nullable().optional(),
  villageName: z.string().trim().max(180).nullable().optional(),
  villageTelugu: z.string().trim().max(180).nullable().optional(),
  villageId: z.string().trim().min(1).nullable().optional(),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  googleMapsUrl: z.string().url().max(2048).nullable().optional(),
  locationVerificationStatus: z.enum(["verified", "provisional", "needs_verification"]).optional(),
  verificationStatus: z.enum(["source_supplied", "needs_review", "verified"]).optional(),
  sourceWorkbook: z.string().trim().max(255).nullable().optional(),
  sourceSheet: z.string().trim().max(100).nullable().optional(),
  sourceDescription: z.string().trim().max(1000).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().optional(),
  coordinatesChecked: z.boolean().optional(),
});
const includeActivity = {
  villages: { select: { id: true } },
  camps: { select: { startsAt: true, patientVisits: { select: { id: true } }, assignments: { select: { doctorId: true, volunteerId: true } } } },
  primaryVillage: { select: { id: true, name: true } },
  schedules: { orderBy: [{ weekNumber: "asc" as const }, { weekdayNumber: "asc" as const }, { startMinuteOfDay: "asc" as const }] },
};

export async function GET() {
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:read")) return NextResponse.json({ message: "You do not have permission to view health centres." }, { status: 403 });
  const centres = await getPrisma().healthCentre.findMany({ include: includeActivity, orderBy: { name: "asc" } });
  const data = centres.map((centre) => ({ ...mapHealthCentre(centre), ...mapHealthCentreRecord(centre) }));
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
  const latitude = details.latitude ?? null;
  const longitude = details.longitude ?? null;
  const locationVerificationStatus = details.locationVerificationStatus ?? "needs_verification";
  if ((latitude === null) !== (longitude === null)) return NextResponse.json({ message: "Latitude and longitude must both be present or both be empty." }, { status: 400 });
  if (locationVerificationStatus !== "needs_verification" && latitude === null) return NextResponse.json({ message: "Provisional and verified map locations require coordinates." }, { status: 400 });
  if (locationVerificationStatus === "verified" && (!details.coordinatesChecked || !details.sourceDescription)) return NextResponse.json({ message: "Verified coordinates require an explicit check and recorded source." }, { status: 400 });
  if (details.villageId && !await prisma.village.findUnique({ where: { id: details.villageId }, select: { id: true } })) return NextResponse.json({ message: "Selected village does not exist." }, { status: 400 });
  const duplicate = await prisma.healthCentre.findUnique({ where: { normalizedName }, select: { id: true, name: true } });
  if (duplicate) return NextResponse.json({ message: `A health centre named ${duplicate.name} already exists.` }, { status: 409 });
  const possibleDuplicate = (await prisma.healthCentre.findMany({ select: { name: true } })).find((item) => similarHealthCentreNames(item.name, details.name));
  if (possibleDuplicate) return NextResponse.json({ message: `Review the similar existing centre name “${possibleDuplicate.name}” before adding this record.` }, { status: 409 });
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
        nameTelugu: details.nameTelugu || null,
        villageName: details.villageName || null,
        villageTelugu: details.villageTelugu || null,
        villageId: details.villageId || null,
        latitude,
        longitude,
        googleMapsUrl: details.googleMapsUrl || null,
        locationVerificationStatus,
        verificationStatus: details.verificationStatus ?? "needs_review",
        sourceWorkbook: details.sourceWorkbook || null,
        sourceSheet: details.sourceSheet || null,
        sourceDescription: details.sourceDescription || null,
        notes: details.notes || null,
        isActive: details.isActive ?? true,
      } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "health-centre.created", entityType: "health-centre", entityId: created.id, after: { name: created.name, code: created.code } } });
      return tx.healthCentre.findUniqueOrThrow({ where: { id: created.id }, include: includeActivity });
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ ...mapHealthCentre(centre), ...mapHealthCentreRecord(centre) }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ message: "A health centre with that name or code already exists." }, { status: 409 });
    throw error;
  }
}
