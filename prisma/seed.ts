import { scrypt as scryptCallback, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { villageMaster, normalizeLocationName } from "../src/data/villages";

const scrypt = promisify(scryptCallback);
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL must be set before seeding.");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const permissionKeys = [
  "dashboard:read", "camps:read", "camps:create", "camps:edit", "camps:delete", "camps:approve",
  // Keep the permission keys consumed by the current frontend adapter too.
  "camps:write", "camps:override-counts", "villages:write", "doctors:write", "attendance:write",
  "patients:read", "patients:create", "patients:edit", "patients:write", "patients:export", "patients:manage",
  "case-sheets:read", "case-sheets:write", "reports:read", "reports:create", "reports:approve",
  "attendance:read", "attendance:create", "attendance:correct", "masters:read", "masters:manage",
  "analytics:read", "files:manage", "users:manage", "settings:manage", "audit:read", "patient:self:read",
  "patient:self:edit",
];

async function main() {
  const roleDefinitions = [
    { code: "ADMIN", label: "Admin", description: "Organization-wide administration" },
    { code: "VOLUNTEER", label: "Volunteer", description: "Assigned camp and attendance workflows" },
    { code: "PATIENT", label: "Patient", description: "Own patient portal access" },
  ];
  const roles = new Map<string, string>();
  for (const definition of roleDefinitions) {
    const role = await prisma.role.upsert({ where: { code: definition.code }, create: definition, update: { label: definition.label, description: definition.description } });
    roles.set(definition.code, role.id);
  }
  const permissions = new Map<string, string>();
  for (const key of permissionKeys) {
    const permission = await prisma.permission.upsert({ where: { key }, create: { key }, update: {} });
    permissions.set(key, permission.id);
  }
  const byRole: Record<string, string[]> = {
    ADMIN: permissionKeys,
    VOLUNTEER: ["dashboard:read", "camps:read", "reports:create", "attendance:read", "attendance:create", "masters:read"],
    PATIENT: ["patient:self:read", "patient:self:edit"],
  };
  for (const [code, keys] of Object.entries(byRole)) {
    for (const key of keys) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: roles.get(code)!, permissionId: permissions.get(key)! } },
        create: { roleId: roles.get(code)!, permissionId: permissions.get(key)! },
        update: {},
      });
    }
  }

  for (const village of villageMaster) {
    const normalizedName = normalizeLocationName(village.name);
    const saved = await prisma.village.upsert({
      // Stable source IDs make reruns safe even if an administrator later
      // changes the canonical display name in the database.
      where: { id: village.id },
      create: {
        id: village.id,
        name: village.name,
        normalizedName,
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
      },
      // Preserve administrator edits and verified coordinates on later seed runs.
      update: {},
    });
    await prisma.villageNameKey.upsert({
      where: { normalizedValue: normalizedName },
      create: { villageId: saved.id, displayValue: village.name, normalizedValue: normalizedName, kind: "canonical" },
      update: {},
    });
    for (const alias of village.aliases) {
      const normalizedAlias = normalizeLocationName(alias);
      await prisma.villageNameKey.upsert({
        where: { normalizedValue: normalizedAlias },
        create: { villageId: saved.id, displayValue: alias, normalizedValue: normalizedAlias, kind: "alias" },
        update: {},
      });
      await prisma.villageAlias.upsert({
        where: { normalizedAlias },
        create: { villageId: saved.id, alias, normalizedAlias },
        update: {},
      });
    }
  }

  const adminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLocaleLowerCase();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    if (adminPassword.length < 14) throw new Error("INITIAL_ADMIN_PASSWORD must have at least 14 characters.");
    const salt = randomBytes(16).toString("hex");
    const key = await scrypt(adminPassword, salt, 64) as Buffer;
    const passwordHash = `scrypt$${salt}$${key.toString("hex")}`;
    const admin = await prisma.user.upsert({
      where: { normalizedEmail: adminEmail },
      create: {
        email: adminEmail,
        normalizedEmail: adminEmail,
        name: process.env.INITIAL_ADMIN_NAME?.trim() || "System Administrator",
        passwordHash,
        roles: { create: { roleId: roles.get("ADMIN")! } },
      },
      // Do not reset an existing account password during a routine seed.
      update: {},
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: admin.id, roleId: roles.get("ADMIN")! } },
      create: { userId: admin.id, roleId: roles.get("ADMIN")! },
      update: {},
    });
    console.info(`Ensured initial administrator account: ${adminEmail}`);
  }
  console.info(`Seeded role and permission masters and ${villageMaster.length} village locations.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
