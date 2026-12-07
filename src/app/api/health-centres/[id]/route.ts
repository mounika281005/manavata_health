import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/auth";
import { normalizeLocationName } from "@/data/villages";
import { getPrisma } from "@/lib/prisma";
import { mapHealthCentre } from "@/lib/health-centres";
import { mapHealthCentreRecord } from "@/services/health-centres/health-centre-schedule-service";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:read")) return NextResponse.json({ message: "You do not have permission to view health centres." }, { status: 403 });
  const { id } = await params;
  const centre = await getPrisma().healthCentre.findUnique({ where: { id }, include: {
    villages: { select: { id: true } },
    camps: { select: { startsAt: true, patientVisits: { select: { id: true } }, assignments: { select: { doctorId: true, volunteerId: true } } } },
    primaryVillage: { select: { id: true, name: true } },
    schedules: { orderBy: [{ weekNumber: "asc" }, { weekdayNumber: "asc" }, { startMinuteOfDay: "asc" }] },
  } });
  if (!centre || !centre.isActive) return NextResponse.json({ message: "Health centre not found." }, { status: 404 });
  return NextResponse.json({ ...mapHealthCentre(centre), ...mapHealthCentreRecord(centre) });
}

const patchSchema = z.object({
  name: z.string().trim().min(1).max(180).optional(),
  code: z.string().trim().max(40).nullable().optional(),
  nameTelugu: z.string().trim().max(180).nullable().optional(),
  villageName: z.string().trim().max(180).nullable().optional(),
  villageTelugu: z.string().trim().max(180).nullable().optional(),
  villageId: z.string().trim().min(1).nullable().optional(),
  mandal: z.string().trim().max(150).nullable().optional(),
  district: z.string().trim().max(150).nullable().optional(),
  state: z.string().trim().max(150).nullable().optional(),
  country: z.string().trim().min(1).max(150).optional(),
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
  coordinateChangeNote: z.string().trim().min(5).max(500).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:manage")) return NextResponse.json({ message: "You do not have permission to manage health centres." }, { status: 403 });
  const { id } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid health centre details.", issues: parsed.error.flatten() }, { status: 400 });
  const patch = parsed.data;
  const prisma = getPrisma();
  const current = await prisma.healthCentre.findUnique({ where: { id } });
  if (!current) return NextResponse.json({ message: "Health centre not found." }, { status: 404 });
  const name = patch.name ?? current.name;
  const latitude = patch.latitude === undefined ? current.latitude : patch.latitude;
  const longitude = patch.longitude === undefined ? current.longitude : patch.longitude;
  const coordinatesChanged = latitude !== current.latitude || longitude !== current.longitude;
  const status = patch.locationVerificationStatus ?? (coordinatesChanged ? (latitude === null ? "needs_verification" : "provisional") : current.locationVerificationStatus);
  const sourceDescription = patch.sourceDescription === undefined ? current.sourceDescription : patch.sourceDescription;
  if ((latitude === null) !== (longitude === null)) return NextResponse.json({ message: "Latitude and longitude must both be present or both be empty." }, { status: 400 });
  if (status !== "needs_verification" && latitude === null) return NextResponse.json({ message: "Provisional and verified map locations require coordinates." }, { status: 400 });
  if (status === "verified" && (!(current.locationVerificationStatus === "verified" && !coordinatesChanged) && !patch.coordinatesChecked || !sourceDescription)) return NextResponse.json({ message: "Verified coordinates require an explicit check and recorded source." }, { status: 400 });
  if (coordinatesChanged && !patch.coordinateChangeNote) return NextResponse.json({ message: "Add a reason for changing the coordinates." }, { status: 400 });
  if (patch.villageId && !await prisma.village.findUnique({ where: { id: patch.villageId }, select: { id: true } })) return NextResponse.json({ message: "Selected village does not exist." }, { status: 400 });
  const duplicate = await prisma.healthCentre.findFirst({ where: { normalizedName: normalizeLocationName(name), id: { not: id } }, select: { id: true, name: true } });
  if (duplicate) return NextResponse.json({ message: `A similar health-centre name already exists: ${duplicate.name}. Review possible duplicates before saving.` }, { status: 409 });
  const before = { name: current.name, nameTelugu: current.nameTelugu, villageName: current.villageName, mandal: current.mandal, district: current.district, state: current.state, latitude: current.latitude, longitude: current.longitude, isActive: current.isActive };
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.healthCentre.update({ where: { id }, data: {
        ...(patch.name === undefined ? {} : { name, normalizedName: normalizeLocationName(name) }),
        ...(patch.code === undefined ? {} : { code: patch.code }),
        ...(patch.nameTelugu === undefined ? {} : { nameTelugu: patch.nameTelugu }),
        ...(patch.villageName === undefined ? {} : { villageName: patch.villageName }),
        ...(patch.villageTelugu === undefined ? {} : { villageTelugu: patch.villageTelugu }),
        ...(patch.villageId === undefined ? {} : { villageId: patch.villageId }),
        ...(patch.mandal === undefined ? {} : { mandal: patch.mandal }),
        ...(patch.district === undefined ? {} : { district: patch.district }),
        ...(patch.state === undefined ? {} : { state: patch.state }),
        ...(patch.country === undefined ? {} : { country: patch.country }),
        ...(patch.latitude === undefined ? {} : { latitude }),
        ...(patch.longitude === undefined ? {} : { longitude }),
        ...(patch.googleMapsUrl === undefined ? {} : { googleMapsUrl: patch.googleMapsUrl }),
        ...(patch.locationVerificationStatus === undefined && !coordinatesChanged ? {} : { locationVerificationStatus: status }),
        ...(patch.verificationStatus === undefined ? {} : { verificationStatus: patch.verificationStatus }),
        ...(patch.sourceWorkbook === undefined ? {} : { sourceWorkbook: patch.sourceWorkbook }),
        ...(patch.sourceSheet === undefined ? {} : { sourceSheet: patch.sourceSheet }),
        ...(patch.sourceDescription === undefined ? {} : { sourceDescription: patch.sourceDescription }),
        ...(patch.notes === undefined ? {} : { notes: patch.notes }),
        ...(patch.isActive === undefined ? {} : { isActive: patch.isActive }),
      } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "health-centre.updated", entityType: "health-centre", entityId: id, before, after: { name: record.name, nameTelugu: record.nameTelugu, villageName: record.villageName, mandal: record.mandal, district: record.district, state: record.state, latitude: record.latitude, longitude: record.longitude, isActive: record.isActive, coordinateChangeNote: patch.coordinateChangeNote ?? null } } });
      return tx.healthCentre.findUniqueOrThrow({ where: { id }, include: { villages: { select: { id: true } }, primaryVillage: { select: { id: true, name: true } }, camps: { select: { startsAt: true, patientVisits: { select: { id: true } }, assignments: { select: { doctorId: true, volunteerId: true } } } }, schedules: { orderBy: [{ weekNumber: "asc" }, { weekdayNumber: "asc" }, { startMinuteOfDay: "asc" }] } } });
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ ...mapHealthCentre(updated), ...mapHealthCentreRecord(updated) });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ message: "This health centre would duplicate an existing centre name or code." }, { status: 409 });
    throw error;
  }
}
