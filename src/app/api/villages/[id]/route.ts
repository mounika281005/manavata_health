import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { normalizeLocationName } from "@/data/villages";
import { getAuthenticatedSession, verifySameOrigin } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const statusSchema = z.enum(["verified", "provisional", "needs_verification"]);
const nullableNumber = z.number().finite().nullable();
const patchSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  aliases: z.array(z.string().trim().min(1).max(150)).max(30).optional(),
  district: z.string().trim().max(150).nullable().optional(),
  mandal: z.string().trim().max(150).nullable().optional(),
  state: z.string().trim().min(1).max(150).optional(),
  country: z.string().trim().min(1).max(150).optional(),
  pinCode: z.string().trim().max(20).nullable().optional(),
  latitude: nullableNumber.optional(),
  longitude: nullableNumber.optional(),
  googleMapsUrl: z.string().url().max(2048).nullable().optional(),
  verificationStatus: statusSchema.optional(),
  source: z.string().trim().max(1000).nullable().optional(),
  healthCentreId: z.string().trim().min(1).nullable().optional(),
  coordinatesChecked: z.boolean().optional(),
  coordinateChangeNote: z.string().trim().min(5).max(500).optional(),
});
const includeDetails = { aliases: { orderBy: { alias: "asc" as const } }, coordinateChanges: { orderBy: { createdAt: "desc" as const }, take: 20 } };

function toResponse(village: any) {
  return {
    id: village.id, name: village.name, aliases: village.aliases.map((item: { alias: string }) => item.alias),
    district: village.district, mandal: village.mandal, state: village.state, country: village.country, pinCode: village.pinCode,
    latitude: village.latitude, longitude: village.longitude, googleMapsUrl: village.googleMapsUrl,
    verificationStatus: village.verificationStatus, source: village.source, healthCentreId: village.healthCentreId,
    createdAt: village.createdAt.toISOString(), updatedAt: village.updatedAt.toISOString(),
    coordinateAudit: village.coordinateChanges.map((item: any) => ({ id: item.id, changedAt: item.createdAt.toISOString(), actor: item.changedById ?? "Administrator",
      previousLatitude: item.previousLat, previousLongitude: item.previousLng, newLatitude: item.newLat, newLongitude: item.newLng, note: item.reason })),
  };
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:manage")) return NextResponse.json({ message: "You do not have permission to manage location masters." }, { status: 403 });
  const { id } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid village details.", issues: parsed.error.flatten() }, { status: 400 });
  const patch = parsed.data;
  const prisma = getPrisma();
  const current = await prisma.village.findUnique({ where: { id }, include: includeDetails });
  if (!current) return NextResponse.json({ message: "Village location not found." }, { status: 404 });

  const name = patch.name ?? current.name;
  const aliases = patch.aliases ?? current.aliases.map(({ alias }) => alias);
  const latitude = patch.latitude === undefined ? current.latitude : patch.latitude;
  const longitude = patch.longitude === undefined ? current.longitude : patch.longitude;
  const normalizedNames = [name, ...aliases].map(normalizeLocationName);
  if ((latitude === null) !== (longitude === null)) return NextResponse.json({ message: "Latitude and longitude must both be provided or both be empty." }, { status: 400 });
  if (latitude !== null && (latitude < -90 || latitude > 90)) return NextResponse.json({ message: "Latitude must be between -90 and 90." }, { status: 400 });
  if (longitude !== null && (longitude < -180 || longitude > 180)) return NextResponse.json({ message: "Longitude must be between -180 and 180." }, { status: 400 });
  if (new Set(normalizedNames).size !== normalizedNames.length) return NextResponse.json({ message: "Village name and aliases must be unique." }, { status: 409 });

  const coordinatesChanged = latitude !== current.latitude || longitude !== current.longitude;
  const status = patch.verificationStatus ?? (coordinatesChanged ? (latitude === null ? "needs_verification" : "provisional") : current.verificationStatus);
  const source = patch.source === undefined ? current.source : patch.source;
  if (status !== "needs_verification" && latitude === null) return NextResponse.json({ message: "Provisional or verified locations require a valid coordinate pair." }, { status: 400 });
  const confirmationRequired = !(current.verificationStatus === "verified" && !coordinatesChanged);
  if (status === "verified" && (latitude === null || (confirmationRequired && !patch.coordinatesChecked) || !source)) return NextResponse.json({ message: "Verified locations require coordinates, an explicit coordinate check and a recorded source." }, { status: 400 });
  if (coordinatesChanged && !patch.coordinateChangeNote) return NextResponse.json({ message: "Add a reason for changing coordinates." }, { status: 400 });
  if (patch.healthCentreId && !await prisma.healthCentre.findUnique({ where: { id: patch.healthCentreId }, select: { id: true } })) return NextResponse.json({ message: "Selected health centre does not exist." }, { status: 400 });
  const clash = await prisma.villageNameKey.findFirst({ where: { normalizedValue: { in: normalizedNames }, villageId: { not: id } }, include: { village: true } });
  if (clash) return NextResponse.json({ message: `The name “${clash.displayValue}” is already used by ${clash.village.name}.` }, { status: 409 });

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.village.update({ where: { id }, data: {
        ...(patch.name === undefined ? {} : { name }),
        normalizedName: normalizeLocationName(name),
        ...(patch.district === undefined ? {} : { district: patch.district }),
        ...(patch.mandal === undefined ? {} : { mandal: patch.mandal }),
        ...(patch.state === undefined ? {} : { state: patch.state }),
        ...(patch.country === undefined ? {} : { country: patch.country }),
        ...(patch.pinCode === undefined ? {} : { pinCode: patch.pinCode }),
        ...(patch.latitude === undefined ? {} : { latitude }),
        ...(patch.longitude === undefined ? {} : { longitude }),
        ...(patch.googleMapsUrl === undefined ? {} : { googleMapsUrl: patch.googleMapsUrl }),
        ...(patch.verificationStatus === undefined && !coordinatesChanged ? {} : { verificationStatus: status }),
        ...(patch.source === undefined ? {} : { source: patch.source }),
        ...(patch.healthCentreId === undefined ? {} : { healthCentreId: patch.healthCentreId }),
      } });
      await tx.villageNameKey.deleteMany({ where: { villageId: id } });
      await tx.villageNameKey.createMany({ data: [name, ...aliases].map((displayValue, index) => ({ villageId: id, displayValue, normalizedValue: normalizedNames[index], kind: index === 0 ? "canonical" : "alias" })) });
      await tx.villageAlias.deleteMany({ where: { villageId: id } });
      if (aliases.length) await tx.villageAlias.createMany({ data: aliases.map((alias) => ({ villageId: id, alias, normalizedAlias: normalizeLocationName(alias) })) });
      if (coordinatesChanged) await tx.villageCoordinateAudit.create({ data: {
        villageId: id,
        changedById: session.id,
        previousLat: current.latitude,
        previousLng: current.longitude,
        newLat: latitude,
        newLng: longitude,
        reason: patch.coordinateChangeNote!,
        source,
      } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "village.updated", entityType: "village", entityId: id, before: { name: current.name, latitude: current.latitude, longitude: current.longitude, verificationStatus: current.verificationStatus }, after: { name: record.name, latitude: record.latitude, longitude: record.longitude, verificationStatus: record.verificationStatus } } });
      return tx.village.findUniqueOrThrow({ where: { id }, include: includeDetails });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json(toResponse(updated));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ message: "A location name or alias is already in use." }, { status: 409 });
    throw error;
  }
}
