import { villageMaster } from "@/data/villages";
import { healthCentreSchedule2026Source, googleMapsSearchUrl, formatScheduleTime } from "@/data/health-centre-schedules-2026";
import { normalizeLocationName } from "@/lib/location-utils";
import { similarHealthCentreNames } from "@/lib/health-centre-utils";
import sourceWorkbook2026 from "@/data/reference/Manavata health centres 2026.source.json";

export interface HealthCentreScheduleView {
  id: string;
  serialNumber: number | null;
  weekNumber: number;
  weekdayNumber: number;
  weekday: string;
  startMinuteOfDay: number;
  endMinuteOfDay: number;
  startTime: string;
  endTime: string;
  originalTimeText: string;
  originalStartTime: string | null;
  originalEndTime: string | null;
  originalWeekText: string | null;
  originalDayText: string | null;
  originalCentreName: string;
  originalMandal: string | null;
  sourceWorkbook: string | null;
  sourceSheet: string | null;
  isActive: boolean;
  timezone: string;
  googleMapsUrl: string;
}

export interface TeluguScheduleSourceView {
  excelRowNumber: number;
  serialNumber: string | null;
  name: string;
  mandal: string;
  frequency: string;
  time: string;
  rawValues: string[];
}

export interface HealthCentreView {
  id: string;
  name: string;
  nameTelugu: string | null;
  villageName: string;
  villageTelugu: string | null;
  mandal: string | null;
  district: string | null;
  state: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  googleMapsUrl: string;
  locationVerificationStatus: "verified" | "provisional" | "needs_verification";
  verificationStatus: "source_supplied" | "needs_review" | "verified";
  sourceWorkbook: string | null;
  sourceSheet: string | null;
  sourceDescription: string | null;
  notes: string | null;
  isActive: boolean;
  linkedVillageId: string | null;
  schedules: HealthCentreScheduleView[];
  masterLinkStatus: "exact_match" | "possible_match" | "unmatched";
  masterVillageName: string | null;
}

export function sourceMasterMatch(name: string): { status: HealthCentreView["masterLinkStatus"]; name: string | null } {
  const key = normalizeLocationName(name);
  const exact = villageMaster.find((village) => [village.name, ...village.aliases].some((candidate) => candidate.toLocaleLowerCase() === name.toLocaleLowerCase()));
  if (exact) return { status: "exact_match", name: exact.name };
  const possible = villageMaster.find((village) => [village.name, ...village.aliases].some((candidate) => normalizeLocationName(candidate) === key));
  return possible ? { status: "possible_match", name: possible.name } : { status: "unmatched", name: null };
}

const teluguSourceSheet = sourceWorkbook2026.sheets.find((sheet) => sheet.name === "Telugu");
export const teluguScheduleSource2026: TeluguScheduleSourceView[] = (teluguSourceSheet?.rows ?? []).slice(5).flatMap((row, index) => row[1]?.trim() ? [{
  excelRowNumber: index + 6,
  serialNumber: row[0]?.trim() || null,
  name: row[1],
  mandal: row[2] ?? "",
  frequency: row[3] ?? "",
  time: row[4] ?? "",
  rawValues: row,
}] : []);

const groups = new Map<string, typeof healthCentreSchedule2026Source>();
for (const schedule of healthCentreSchedule2026Source) {
  const current = groups.get(schedule.sourceName) ?? [];
  current.push(schedule);
  groups.set(schedule.sourceName, current);
}

const sourceNames = [...groups.keys()];
const similarSourceNames = new Map<string, string[]>();
for (let index = 0; index < sourceNames.length; index += 1) {
  for (let otherIndex = index + 1; otherIndex < sourceNames.length; otherIndex += 1) {
    if (!similarHealthCentreNames(sourceNames[index], sourceNames[otherIndex])) continue;
    similarSourceNames.set(sourceNames[index], [...(similarSourceNames.get(sourceNames[index]) ?? []), sourceNames[otherIndex]]);
    similarSourceNames.set(sourceNames[otherIndex], [...(similarSourceNames.get(sourceNames[otherIndex]) ?? []), sourceNames[index]]);
  }
}

export const sourceHealthCentres2026: HealthCentreView[] = [...groups.entries()].map(([sourceName, sourceSchedules]) => {
  const mandals = [...new Set(sourceSchedules.map((schedule) => schedule.sourceMandal))];
  const masterMatch = sourceMasterMatch(sourceName);
  const similarNames = similarSourceNames.get(sourceName) ?? [];
  const reviewNotes = [mandals.length > 1 ? `Mandal values differ by schedule: ${mandals.join("; ")}` : "", similarNames.length ? `Similar source spelling requires human review: ${similarNames.join("; ")}` : ""].filter(Boolean);
  return {
    id: `source-2026-${normalizeLocationName(sourceName)}`,
    name: sourceName,
    nameTelugu: null,
    villageName: sourceName,
    villageTelugu: null,
    mandal: mandals.length === 1 ? mandals[0] : null,
    district: null,
    state: null,
    country: "India",
    latitude: null,
    longitude: null,
    googleMapsUrl: googleMapsSearchUrl(sourceName, mandals.length === 1 ? mandals[0] : ""),
    locationVerificationStatus: "needs_verification",
    verificationStatus: reviewNotes.length ? "needs_review" : "source_supplied",
    sourceWorkbook: "Manavata health centres 2026.xlsx",
    sourceSheet: "English",
    sourceDescription: "English schedule row from the supplied 2026 workbook. Telugu worksheet entries are preserved separately and await reconciliation.",
    notes: reviewNotes.length ? reviewNotes.join(". ") : null,
    isActive: true,
    linkedVillageId: null,
    masterLinkStatus: masterMatch.status,
    masterVillageName: masterMatch.name,
    schedules: sourceSchedules.map((entry) => ({
      id: entry.id,
      serialNumber: entry.serialNumber,
      weekNumber: entry.weekNumber,
      weekdayNumber: entry.weekdayNumber,
      weekday: entry.weekday,
      startMinuteOfDay: entry.startMinutes,
      endMinuteOfDay: entry.endMinutes,
      startTime: formatScheduleTime(entry.startMinutes),
      endTime: formatScheduleTime(entry.endMinutes),
      originalTimeText: entry.sourceTime,
      originalStartTime: entry.sourceStartTime,
      originalEndTime: entry.sourceEndTime,
      originalWeekText: entry.sourceWeek,
      originalDayText: entry.weekday,
      originalCentreName: entry.sourceName,
      originalMandal: entry.sourceMandal,
      sourceWorkbook: entry.sourceWorkbook,
      sourceSheet: entry.sourceSheet,
      isActive: true,
      timezone: "Asia/Kolkata",
      googleMapsUrl: googleMapsSearchUrl(entry.sourceName, entry.sourceMandal),
    })),
  };
});

export function mapHealthCentreRecord(record: any): HealthCentreView {
  const sourceName = record.villageName || record.name;
  const masterMatch = record.primaryVillage ? { status: "exact_match" as const, name: record.primaryVillage.name } : sourceMasterMatch(sourceName);
  return {
    id: record.id,
    name: record.name,
    nameTelugu: record.nameTelugu ?? null,
    villageName: sourceName,
    villageTelugu: record.villageTelugu ?? null,
    mandal: record.mandal ?? null,
    district: record.district ?? null,
    state: record.state ?? null,
    country: record.country ?? "India",
    latitude: record.latitude ?? null,
    longitude: record.longitude ?? null,
    googleMapsUrl: record.googleMapsUrl || googleMapsSearchUrl(sourceName, record.mandal ?? ""),
    locationVerificationStatus: record.locationVerificationStatus,
    verificationStatus: record.verificationStatus,
    sourceWorkbook: record.sourceWorkbook ?? null,
    sourceSheet: record.sourceSheet ?? null,
    sourceDescription: record.sourceDescription ?? null,
    notes: record.notes ?? null,
    isActive: record.isActive,
    linkedVillageId: record.villageId ?? null,
    schedules: record.schedules.map((schedule: any) => ({
      id: schedule.id,
      serialNumber: schedule.serialNumber ?? null,
      weekNumber: schedule.weekNumber,
      weekdayNumber: schedule.weekdayNumber,
      weekday: schedule.weekday,
      startMinuteOfDay: schedule.startMinuteOfDay,
      endMinuteOfDay: schedule.endMinuteOfDay,
      startTime: formatScheduleTime(schedule.startMinuteOfDay),
      endTime: formatScheduleTime(schedule.endMinuteOfDay),
      originalTimeText: schedule.originalTimeText,
      originalStartTime: schedule.originalStartTime ?? null,
      originalEndTime: schedule.originalEndTime ?? null,
      originalWeekText: schedule.originalWeekText ?? null,
      originalDayText: schedule.originalDayText ?? null,
      originalCentreName: schedule.originalCentreName,
      originalMandal: schedule.originalMandal ?? null,
      sourceWorkbook: schedule.sourceWorkbook ?? null,
      sourceSheet: schedule.sourceSheet ?? null,
      isActive: schedule.isActive,
      timezone: schedule.timezone,
      googleMapsUrl: googleMapsSearchUrl(schedule.originalCentreName, schedule.originalMandal ?? record.mandal ?? ""),
    })),
    masterLinkStatus: masterMatch.status,
    masterVillageName: masterMatch.name,
  };
}

export function hasVerifiedCoordinates(centre: Pick<HealthCentreView, "latitude" | "longitude" | "locationVerificationStatus">): boolean {
  return centre.locationVerificationStatus === "verified" && typeof centre.latitude === "number" && Number.isFinite(centre.latitude) && centre.latitude >= -90 && centre.latitude <= 90 && typeof centre.longitude === "number" && Number.isFinite(centre.longitude) && centre.longitude >= -180 && centre.longitude <= 180;
}
