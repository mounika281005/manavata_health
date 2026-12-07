import { scrypt as scryptCallback, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { villageMaster, normalizeLocationName } from "../src/data/villages";
import { healthCentreSchedule2026Source, googleMapsSearchUrl } from "../src/data/health-centre-schedules-2026";
import { similarHealthCentreNames } from "../src/lib/health-centre-utils";
import sourceWorkbook2026 from "../src/data/reference/Manavata health centres 2026.source.json";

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

  // These 68 source entries came from the user's complete English schedule
  // table. Keep source spellings/time text, and never alter the village master.
  const centreGroups = new Map<string, { sourceName: string; mandals: Set<string> }>();
  for (const entry of healthCentreSchedule2026Source) {
    const normalizedName = normalizeLocationName(entry.sourceName);
    const group = centreGroups.get(normalizedName) ?? { sourceName: entry.sourceName, mandals: new Set<string>() };
    group.mandals.add(entry.sourceMandal);
    centreGroups.set(normalizedName, group);
  }
  const centreIds = new Map<string, string>();
  const similarNames = new Map<string, string[]>();
  const exactSourceNames = [...centreGroups.values()].map((group) => group.sourceName);
  for (let index = 0; index < exactSourceNames.length; index += 1) for (let otherIndex = index + 1; otherIndex < exactSourceNames.length; otherIndex += 1) {
    if (!similarHealthCentreNames(exactSourceNames[index], exactSourceNames[otherIndex])) continue;
    similarNames.set(exactSourceNames[index], [...(similarNames.get(exactSourceNames[index]) ?? []), exactSourceNames[otherIndex]]);
    similarNames.set(exactSourceNames[otherIndex], [...(similarNames.get(exactSourceNames[otherIndex]) ?? []), exactSourceNames[index]]);
  }
  for (const [normalizedName, group] of centreGroups) {
    const mandals = [...group.mandals];
    const notes = [mandals.length > 1 ? `Source mandal spellings differ across schedule rows: ${mandals.join("; ")}` : "", similarNames.has(group.sourceName) ? `Similar source spelling requires human review: ${similarNames.get(group.sourceName)!.join("; ")}` : ""].filter(Boolean).join(". ");
    const centre = await prisma.healthCentre.upsert({
      where: { normalizedName },
      create: {
        id: `schedule-2026-${normalizedName}`,
        name: group.sourceName,
        normalizedName,
        villageName: group.sourceName,
        mandal: mandals.length === 1 ? mandals[0] : null,
        googleMapsUrl: googleMapsSearchUrl(group.sourceName, mandals.length === 1 ? mandals[0] : ""),
        locationVerificationStatus: "needs_verification",
        verificationStatus: "needs_review",
        sourceSheet: "English",
        sourceWorkbook: "Manavata health centres 2026.xlsx",
        sourceDescription: "Imported from the supplied English worksheet. Telugu source rows remain separate until reviewed against English records.",
        notes: notes || null,
        isActive: true,
      },
      // Routine seeds must never overwrite administrator-approved centre data.
      update: {},
    });
    centreIds.set(normalizedName, centre.id);
  }
  const scheduleIds = new Map<number, string>();
  for (const entry of healthCentreSchedule2026Source) {
    const healthCentreId = centreIds.get(normalizeLocationName(entry.sourceName))!;
    const schedule = await prisma.healthCentreSchedule.upsert({
      where: { healthCentreId_scheduleKey: { healthCentreId, scheduleKey: `2026-english-row-${entry.serialNumber}` } },
      create: {
        healthCentreId,
        scheduleKey: `2026-english-row-${entry.serialNumber}`,
        serialNumber: entry.serialNumber,
        weekNumber: entry.weekNumber,
        weekdayNumber: entry.weekdayNumber,
        weekday: entry.weekday,
        startMinuteOfDay: entry.startMinutes,
        endMinuteOfDay: entry.endMinutes,
        timezone: "Asia/Kolkata",
        originalWeekText: entry.sourceWeek,
        originalDayText: entry.weekday,
        originalCentreName: entry.sourceName,
        originalMandal: entry.sourceMandal,
        originalTimeText: entry.sourceTime,
        originalStartTime: entry.sourceStartTime,
        originalEndTime: entry.sourceEndTime,
        sourceWorkbook: "Manavata health centres 2026.xlsx",
        sourceSheet: "English",
        verificationStatus: "source_supplied",
        isActive: true,
      },
      update: {},
    });
    scheduleIds.set(entry.serialNumber, schedule.id);
  }

  const workbookEnglish = sourceWorkbook2026.sheets.find((sheet) => sheet.name === "English")?.rows ?? [];
  const workbookTelugu = sourceWorkbook2026.sheets.find((sheet) => sheet.name === "Telugu")?.rows ?? [];
  const englishRows = workbookEnglish.slice(1).filter((row) => row.some((value) => value.trim()));
  const teluguRows = workbookTelugu.slice(5).filter((row) => row.some((value) => value.trim()));
  const teluguSerials = teluguRows.map((row) => row[0]?.trim()).filter((value): value is string => Boolean(value));
  const teluguSerialReviewCount = teluguRows.filter((row) => !row[0]?.trim()).length + teluguSerials.length - new Set(teluguSerials).size;
  const workbookImport = await prisma.healthCentreWorkbookImport.upsert({
    where: { id: "source-workbook-health-centres-2026" },
    create: {
      id: "source-workbook-health-centres-2026",
      filename: "Manavata health centres 2026.xlsx",
      status: "imported",
      englishRowCount: englishRows.length,
      teluguRowCount: teluguRows.length,
      differenceCount: teluguRows.length,
      duplicateReviewCount: teluguSerialReviewCount,
      completedAt: new Date(),
    },
    update: {},
  });
  for (const [index, row] of englishRows.entries()) {
    const serialNumber = Number(row[0]);
    const schedule = healthCentreSchedule2026Source.find((entry) => entry.serialNumber === serialNumber);
    const centreId = schedule ? centreIds.get(normalizeLocationName(schedule.sourceName)) ?? null : null;
    await prisma.healthCentreSourceRow.upsert({
      where: { importId_sheetName_rowNumber: { importId: workbookImport.id, sheetName: "English", rowNumber: index + 2 } },
      create: { importId: workbookImport.id, sheetName: "English", rowNumber: index + 2, serialNumberText: row[0] ?? null, weekText: row[1] ?? null, centreName: row[2] ?? null, mandal: row[3] ?? null, fullTimeText: row[4] ?? null, rawValues: row, reviewStatus: "imported", resolvedCentreId: centreId, scheduleId: scheduleIds.get(serialNumber) ?? null },
      update: {},
    });
  }
  for (const [index, row] of teluguRows.entries()) {
    const englishRow = row[0]?.trim() ? englishRows.find((candidate) => candidate[0]?.trim() === row[0].trim()) : undefined;
    const differenceFlags = englishRow ? [
      ...(englishRow[2]?.trim() !== row[1]?.trim() ? ["Name or spelling differs from the English row with this serial."] : []),
      ...(englishRow[3]?.trim() !== row[2]?.trim() ? ["Mandal differs from the English row with this serial."] : []),
      ...(englishRow[1]?.trim() !== row[3]?.trim() ? ["Week, weekday or recurrence differs from the English row with this serial."] : []),
      ...(englishRow[4]?.trim() !== row[4]?.trim() ? ["Time differs from the English row with this serial."] : []),
      "Serial-number comparison is for review only; this row is not linked to an English centre.",
    ] : ["No unique English source row can be compared because this Telugu row has no serial.", "This row is not linked to an English centre."];
    await prisma.healthCentreSourceRow.upsert({
      where: { importId_sheetName_rowNumber: { importId: workbookImport.id, sheetName: "Telugu", rowNumber: index + 6 } },
      create: { importId: workbookImport.id, sheetName: "Telugu", rowNumber: index + 6, serialNumberText: row[0]?.trim() || null, centreName: row[1] ?? null, mandal: row[2] ?? null, dayText: row[3] ?? null, fullTimeText: row[4] ?? null, rawValues: row, differenceFlags, reviewStatus: "needs_human_review" },
      update: {},
    });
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
  console.info(`Seeded ${healthCentreSchedule2026Source.length} 2026 English health-centre schedules across ${centreGroups.size} exact source locations.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
