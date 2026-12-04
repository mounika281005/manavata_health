import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeLocationName } from "@/data/villages";
import { getAuthenticatedSession, verifySameOrigin } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const statusSchema = z.enum(["verified", "provisional", "needs_verification"]);
const nullableNumber = z.number().finite().nullable();
const villageShape = {
  name: z.string().trim().min(1).max(150),
  aliases: z.array(z.string().trim().min(1).max(150)).max(30),
  district: z.string().trim().max(150).nullable(),
  mandal: z.string().trim().max(150).nullable(),
  state: z.string().trim().min(1).max(150),
  country: z.string().trim().min(1).max(150),
  pinCode: z.string().trim().max(20).nullable(),
  latitude: nullableNumber,
  longitude: nullableNumber,
  googleMapsUrl: z.string().url().max(2048).nullable(),
  verificationStatus: statusSchema,
  source: z.string().trim().max(1000).nullable(),
  healthCentreId: z.string().trim().min(1).nullable(),
};
const createSchema = z.object({ ...villageShape, coordinatesChecked: z.boolean().optional() });

function toResponse(village: any) {
  return {
    id: village.id,
    name: village.name,
    aliases: village.aliases.map((item: { alias: string }) => item.alias),
    district: village.district,
    mandal: village.mandal,
    state: village.state,
    country: village.country,
    pinCode: village.pinCode,
    latitude: village.latitude,
    longitude: village.longitude,
    googleMapsUrl: village.googleMapsUrl,
    verificationStatus: village.verificationStatus,
    source: village.source,
    healthCentreId: village.healthCentreId,
    createdAt: village.createdAt.toISOString(),
    updatedAt: village.updatedAt.toISOString(),
    coordinateAudit: village.coordinateChanges.map((item: any) => ({
      id: item.id,
      changedAt: item.createdAt.toISOString(),
      actor: item.changedById ?? "Administrator",
      previousLatitude: item.previousLat,
      previousLongitude: item.previousLng,
      newLatitude: item.newLat,
      newLongitude: item.newLng,
      note: item.reason,
    })),
  };
}

const includeDetails = { aliases: { orderBy: { alias: "asc" as const } }, coordinateChanges: { orderBy: { createdAt: "desc" as const }, take: 20 } };

export async function GET(request: Request) {
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:read")) return NextResponse.json({ message: "You do not have permission to view location masters." }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const search = params.get("search")?.trim();
  const district = params.get("district")?.trim();
  const mandal = params.get("mandal")?.trim();
  const state = params.get("state")?.trim();
  const verificationStatus = params.get("verificationStatus");
  const where = {
    isActive: true,
    ...(district ? { district: { equals: district, mode: "insensitive" as const } } : {}),
    ...(mandal ? { mandal: { equals: mandal, mode: "insensitive" as const } } : {}),
    ...(state ? { state: { equals: state, mode: "insensitive" as const } } : {}),
    ...(statusSchema.safeParse(verificationStatus).success ? { verificationStatus: verificationStatus as "verified" | "provisional" | "needs_verification" } : {}),
    ...(search ? { OR: [
      { name: { contains: search, mode: "insensitive" as const } },
      { aliases: { some: { alias: { contains: search, mode: "insensitive" as const } } } },
      { district: { contains: search, mode: "insensitive" as const } },
      { mandal: { contains: search, mode: "insensitive" as const } },
    ] } : {}),
  };
  const prisma = getPrisma();
  const [records, total] = await Promise.all([
    prisma.village.findMany({ where, include: includeDetails, orderBy: { name: "asc" } }),
    prisma.village.count({ where }),
  ]);
  return NextResponse.json({ data: records.map(toResponse), total });
}

export async function POST(request: Request) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:manage")) return NextResponse.json({ message: "You do not have permission to manage location masters." }, { status: 403 });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid village details.", issues: parsed.error.flatten() }, { status: 400 });
  const data = parsed.data;
  if ((data.latitude === null) !== (data.longitude === null)) return NextResponse.json({ message: "Latitude and longitude must both be provided or both be empty." }, { status: 400 });
  if (data.latitude !== null && (data.latitude < -90 || data.latitude > 90)) return NextResponse.json({ message: "Latitude must be between -90 and 90." }, { status: 400 });
  if (data.longitude !== null && (data.longitude < -180 || data.longitude > 180)) return NextResponse.json({ message: "Longitude must be between -180 and 180." }, { status: 400 });
  if (data.verificationStatus !== "needs_verification" && data.latitude === null) return NextResponse.json({ message: "Provisional or verified locations require a valid coordinate pair." }, { status: 400 });
  if (data.verificationStatus === "verified" && (!data.coordinatesChecked || data.latitude === null || !data.source)) return NextResponse.json({ message: "Verified locations require coordinates, an explicit coordinate check and a recorded source." }, { status: 400 });
  const names = [data.name, ...data.aliases];
  const normalized = names.map(normalizeLocationName);
  if (new Set(normalized).size !== normalized.length) return NextResponse.json({ message: "Village name and aliases must be unique." }, { status: 409 });

  const prisma = getPrisma();
  const clash = await prisma.villageNameKey.findFirst({ where: { normalizedValue: { in: normalized } }, include: { village: true } });
  if (clash) return NextResponse.json({ message: `The name “${clash.displayValue}” is already used by ${clash.village.name}.` }, { status: 409 });
  if (data.healthCentreId && !await prisma.healthCentre.findUnique({ where: { id: data.healthCentreId }, select: { id: true } })) return NextResponse.json({ message: "Selected health centre does not exist." }, { status: 400 });

  try {
    const village = await prisma.$transaction(async (tx) => {
      const created = await tx.village.create({ data: {
        name: data.name,
        normalizedName: normalizeLocationName(data.name),
        district: data.district,
        mandal: data.mandal,
        state: data.state,
        country: data.country,
        pinCode: data.pinCode,
        latitude: data.latitude,
        longitude: data.longitude,
        googleMapsUrl: data.googleMapsUrl,
        verificationStatus: data.verificationStatus,
        source: data.source,
        healthCentreId: data.healthCentreId,
      } });
      await tx.villageNameKey.createMany({ data: names.map((displayValue, index) => ({
        villageId: created.id,
        displayValue,
        normalizedValue: normalized[index],
        kind: index === 0 ? "canonical" : "alias",
      })) });
      if (data.aliases.length) await tx.villageAlias.createMany({ data: data.aliases.map((alias) => ({ villageId: created.id, alias, normalizedAlias: normalizeLocationName(alias) })) });
      await tx.auditLog.create({ data: { actorId: session.id, action: "village.created", entityType: "village", entityId: created.id, after: { name: created.name, verificationStatus: created.verificationStatus } } });
      return tx.village.findUniqueOrThrow({ where: { id: created.id }, include: includeDetails });
    }, { isolationLevel: "Serializable" });
    return NextResponse.json(toResponse(village), { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ message: "A location name or alias is already in use." }, { status: 409 });
    throw error;
  }
}
