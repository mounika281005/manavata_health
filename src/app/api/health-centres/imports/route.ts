import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedSession, verifySameOrigin } from "@/lib/auth";
import { normalizeLocationName } from "@/lib/location-utils";
import { similarHealthCentreNames } from "@/lib/health-centre-utils";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";

const rowSchema = z.object({
  sheetName: z.string().min(1).max(100), rowNumber: z.number().int().positive(), serialText: z.string().max(80).nullable(),
  weekText: z.string().max(100).nullable(), dayText: z.string().max(80).nullable(), name: z.string().min(1).max(180),
  mandal: z.string().max(180).nullable(), startTimeText: z.string().max(80).nullable(), endTimeText: z.string().max(80).nullable(),
  fullTimeText: z.string().max(180).nullable(), rawValues: z.array(z.string().max(2000)).max(100), parsedWeekNumber: z.number().int().min(1).max(4).nullable(),
  parsedWeekday: z.enum(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]).nullable(),
  startMinuteOfDay: z.number().int().min(0).max(1439).nullable(), endMinuteOfDay: z.number().int().min(0).max(1439).nullable(),
  validationErrors: z.array(z.string().max(250)).max(20), possibleDuplicateName: z.boolean(), differenceFields: z.array(z.string().max(80)).max(20), pairedWithRow: z.number().int().positive().nullable(),
});
const bodySchema = z.object({ filename: z.string().min(1).max(255), sha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(), rows: z.array(rowSchema).min(1).max(3000) });

export async function GET() {
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:manage")) return NextResponse.json({ message: "You do not have permission to view import history." }, { status: 403 });
  const records = await getPrisma().healthCentreWorkbookImport.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return NextResponse.json({ data: records.map((item) => ({ id: item.id, filename: item.filename, status: item.status, englishRowCount: item.englishRowCount, teluguRowCount: item.teluguRowCount, differenceCount: item.differenceCount, duplicateReviewCount: item.duplicateReviewCount, createdAt: item.createdAt.toISOString(), completedAt: item.completedAt?.toISOString() ?? null })), total: records.length });
}

export async function POST(request: Request) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:manage")) return NextResponse.json({ message: "You do not have permission to import schedules." }, { status: 403 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid workbook preview.", issues: parsed.error.flatten() }, { status: 400 });
  const { filename, sha256, rows } = parsed.data;
  const prisma = getPrisma();
  const result = await prisma.$transaction(async (tx) => {
    const importRecord = await tx.healthCentreWorkbookImport.create({ data: {
      filename, sha256: sha256 ?? null, importedById: session.id,
      englishRowCount: rows.filter((row) => row.sheetName.toLocaleLowerCase().includes("english")).length,
      teluguRowCount: rows.filter((row) => row.sheetName.toLocaleLowerCase().includes("telugu")).length,
      differenceCount: rows.filter((row) => row.differenceFields.length > 0 || row.validationErrors.length > 0).length,
      duplicateReviewCount: rows.filter((row) => row.possibleDuplicateName).length,
      status: "imported", completedAt: new Date(),
    } });
    const centres = await tx.healthCentre.findMany({ select: { id: true, name: true, normalizedName: true, mandal: true, notes: true } });
    const importedNames = new Map<string, { id: string; name: string }>();
    const changes: Array<{ sourceRowId: string; sheetName: string; rowNumber: number; result: string }> = [];
    for (const row of rows) {
      const normalized = normalizeLocationName(row.name);
      const rowIsSchedulable = row.validationErrors.length === 0 && Boolean(row.parsedWeekNumber && row.parsedWeekday !== null && row.startMinuteOfDay !== null && row.endMinuteOfDay !== null && row.endMinuteOfDay > row.startMinuteOfDay);
      const exact = rowIsSchedulable ? centres.find((candidate) => candidate.normalizedName === normalized) ?? importedNames.get(normalized) : null;
      const similar = rowIsSchedulable && !exact ? centres.find((candidate) => similarHealthCentreNames(candidate.name, row.name)) : null;
      let centreId: string | null = exact?.id ?? null;
      let reviewStatus = rowIsSchedulable ? "imported" : "needs_human_review";
      if (similar) reviewStatus = "needs_human_review";
      else if (!centreId) {
        const created = await tx.healthCentre.create({ data: {
          name: row.name, normalizedName: normalized, villageName: row.name, mandal: row.mandal, country: "India",
          locationVerificationStatus: "needs_verification", verificationStatus: "needs_review", isActive: true,
          sourceWorkbook: filename, sourceSheet: row.sheetName,
          sourceDescription: "Imported from admin-reviewed workbook; geographic details and English/Telugu matching remain subject to review.",
          googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([row.name, row.mandal ?? "", "India"].filter(Boolean).join(", "))}`,
        } });
        centreId = created.id;
        importedNames.set(normalized, { id: centreId, name: row.name });
        centres.push({ id: created.id, name: created.name, normalizedName: created.normalizedName, mandal: created.mandal, notes: created.notes });
      }
      let scheduleId: string | null = null;
      if (centreId && rowIsSchedulable) {
        const duplicateSchedule = await tx.healthCentreSchedule.findFirst({ where: { healthCentreId: centreId, weekNumber: row.parsedWeekNumber!, weekdayNumber: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].indexOf(row.parsedWeekday!), startMinuteOfDay: row.startMinuteOfDay!, endMinuteOfDay: row.endMinuteOfDay! }, select: { id: true } });
        if (duplicateSchedule) { reviewStatus = "duplicate_schedule_review"; scheduleId = duplicateSchedule.id; }
        else if (reviewStatus === "imported") {
          const weekdayNumber = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].indexOf(row.parsedWeekday!);
          const schedule = await tx.healthCentreSchedule.create({ data: {
            healthCentreId: centreId, scheduleKey: `import:${importRecord.id}:${row.sheetName}:${row.rowNumber}`,
            serialNumber: row.serialText && /^\d+$/.test(row.serialText) ? Number(row.serialText) : null,
            weekNumber: row.parsedWeekNumber!, weekdayNumber, weekday: row.parsedWeekday!,
            startMinuteOfDay: row.startMinuteOfDay!, endMinuteOfDay: row.endMinuteOfDay!, timezone: "Asia/Kolkata",
            originalWeekText: row.weekText, originalDayText: row.dayText, originalCentreName: row.name, originalMandal: row.mandal,
            originalTimeText: row.fullTimeText ?? `${row.startTimeText} to ${row.endTimeText}`, originalStartTime: row.startTimeText, originalEndTime: row.endTimeText,
            sourceWorkbook: filename, sourceSheet: row.sheetName, sourceRowNumber: row.rowNumber,
            verificationStatus: row.differenceFields.length ? "needs_review" : "source_supplied", notes: row.differenceFields.length ? `Paired source difference(s): ${row.differenceFields.join(", ")}` : null,
          } });
          scheduleId = schedule.id;
        }
      }
      const sourceRow = await tx.healthCentreSourceRow.create({ data: {
        importId: importRecord.id, sheetName: row.sheetName, rowNumber: row.rowNumber,
        serialNumberText: row.serialText, weekText: row.weekText, centreName: row.name, mandal: row.mandal,
        dayText: row.dayText, startTimeText: row.startTimeText, endTimeText: row.endTimeText, fullTimeText: row.fullTimeText,
        rawValues: row.rawValues, differenceFlags: [...row.validationErrors, ...row.differenceFields, ...(similar ? [`Similar centre name needs review: ${similar.name}`] : [])],
        reviewStatus, resolvedCentreId: centreId, scheduleId,
      } });
      changes.push({ sourceRowId: sourceRow.id, sheetName: row.sheetName, rowNumber: row.rowNumber, result: reviewStatus });
    }
    await tx.auditLog.create({ data: { actorId: session.id, action: "health-centre-workbook.imported", entityType: "health-centre-import", entityId: importRecord.id, after: { filename, rowCount: rows.length, differenceCount: importRecord.differenceCount, duplicateReviewCount: importRecord.duplicateReviewCount, appliedRows: changes.filter((item) => item.result === "imported").length, reviewRows: changes.filter((item) => item.result !== "imported").length } } });
    return { id: importRecord.id, filename, rowCount: rows.length, differenceCount: importRecord.differenceCount, possibleDuplicateCount: importRecord.duplicateReviewCount, changes };
  }, { isolationLevel: "Serializable" });
  return NextResponse.json(result, { status: 201 });
}
