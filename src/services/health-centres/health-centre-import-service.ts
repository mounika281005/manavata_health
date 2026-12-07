import { similarHealthCentreNames } from "@/lib/health-centre-utils";
import type { WeekdayName } from "@/data/health-centre-schedules-2026";

export type HealthCentreImportField = "serial" | "week" | "day" | "name" | "mandal" | "start" | "end" | "time";
export interface SheetColumnMapping { sheetName: string; headerRow: number; fields: Partial<Record<HealthCentreImportField, number>> }
export interface WorkbookSheetRows { name: string; rows: string[][] }
export interface ParsedScheduleSourceRow {
  sheetName: string;
  rowNumber: number;
  serialText: string | null;
  weekText: string | null;
  dayText: string | null;
  name: string;
  mandal: string | null;
  startTimeText: string | null;
  endTimeText: string | null;
  fullTimeText: string | null;
  rawValues: string[];
  parsedWeekNumber: number | null;
  parsedWeekday: WeekdayName | null;
  startMinuteOfDay: number | null;
  endMinuteOfDay: number | null;
  validationErrors: string[];
  possibleDuplicateName: boolean;
  differenceFields: string[];
  pairedWithRow: number | null;
}

const weekdays: WeekdayName[] = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const normalizeHeader = (value: string) => value.trim().toLocaleLowerCase().replace(/[\s\p{P}\p{S}_]+/gu, "");
const headerWords: Record<HealthCentreImportField, string[]> = {
  serial: ["sno", "slno", "serial", "serialnumber", "क्रमांक", "క్రమసంఖ్య"],
  week: ["week", "weekofmonth", "campweek", "వారము", "వారం"],
  day: ["day", "weekday", "campday", "రోజు", "వారంరోజు"],
  name: ["village", "villagename", "healthcentre", "centrename", "location", "కేంద్రం", "గ్రామం"],
  mandal: ["mandal", "మండలం"],
  start: ["start", "starttime", "from", "ప్రారంభసమయం"],
  end: ["end", "endtime", "to", "ముగింపుసమయం"],
  time: ["time", "campingtime", "timing", "సమయం"],
};

export function guessImportField(header: string): HealthCentreImportField | null {
  const normalized = normalizeHeader(header);
  const exactMatch = (Object.keys(headerWords) as HealthCentreImportField[]).find((field) => headerWords[field].includes(normalized));
  if (exactMatch) return exactMatch;
  if (normalized.includes("serial") || normalized === "sno" || normalized === "slno" || header.includes("క్రమసంఖ్య")) return "serial";
  if (normalized.includes("week") || header.includes("వారం")) return "week";
  if (normalized.includes("weekday") || normalized.includes("campday") || normalized === "day" || header.includes("రోజు")) return "day";
  if (normalized.includes("healthcentre") || normalized.includes("centrename") || normalized.includes("village") || normalized.includes("location") || header.includes("గ్రామం") || header.includes("కేంద్రం")) return "name";
  if (normalized.includes("mandal") || header.includes("మండలం")) return "mandal";
  if (normalized.includes("start") || header.includes("ప్రారంభ")) return "start";
  if (normalized.includes("end") || header.includes("ముగింపు")) return "end";
  if (normalized.includes("time") || normalized.includes("timing") || header.includes("సమయం")) return "time";
  return null;
}

function cell(row: string[], index: number | undefined): string {
  return index === undefined ? "" : String(row[index] ?? "").trim();
}

function parseTimeMinutes(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2})(?:[.:](\d{2}))\s*(am|pm)$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  if (match[3].toLowerCase() === "pm" && hour !== 12) hour += 12;
  if (match[3].toLowerCase() === "am" && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function parseWeekDay(weekText: string, dayText: string): { week: number | null; day: WeekdayName | null } {
  const combined = `${weekText} ${dayText}`.trim();
  const match = combined.match(/\b(1st|2nd|3rd|4th|first|second|third|fourth)\b[\s\-]*(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)?/i);
  const week = match ? ({ "1st": 1, first: 1, "2nd": 2, second: 2, "3rd": 3, third: 3, "4th": 4, fourth: 4 } as Record<string, number>)[match[1].toLowerCase()] : null;
  const dayMatch = combined.match(/\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\b/i);
  const day = dayMatch ? weekdays.find((weekday) => weekday.toLowerCase() === dayMatch[1].toLowerCase()) ?? null : null;
  return { week, day };
}

function splitTimeRange(value: string): [string, string] | null {
  const parts = value.split(/\s+(?:to|–|-)\s+/i);
  return parts.length === 2 ? [parts[0].trim(), parts[1].trim()] : null;
}

export function parseMappedWorkbookRows(sheets: WorkbookSheetRows[], mappings: SheetColumnMapping[]): ParsedScheduleSourceRow[] {
  const parsed: ParsedScheduleSourceRow[] = [];
  for (const mapping of mappings) {
    const sheet = sheets.find(({ name }) => name === mapping.sheetName);
    if (!sheet) continue;
    for (let index = mapping.headerRow + 1; index < sheet.rows.length; index += 1) {
      const rawValues = sheet.rows[index];
      if (!rawValues?.some((value) => value.trim())) continue;
      const name = cell(rawValues, mapping.fields.name);
      const weekText = cell(rawValues, mapping.fields.week);
      const dayText = cell(rawValues, mapping.fields.day);
      const serialText = cell(rawValues, mapping.fields.serial) || null;
      const mandal = cell(rawValues, mapping.fields.mandal) || null;
      const fullTimeText = cell(rawValues, mapping.fields.time) || null;
      let startTimeText = cell(rawValues, mapping.fields.start) || null;
      let endTimeText = cell(rawValues, mapping.fields.end) || null;
      if ((!startTimeText || !endTimeText) && fullTimeText) {
        const range = splitTimeRange(fullTimeText);
        if (range) [startTimeText, endTimeText] = range;
      }
      const parsedDate = parseWeekDay(weekText, dayText);
      const startMinuteOfDay = startTimeText ? parseTimeMinutes(startTimeText) : null;
      const endMinuteOfDay = endTimeText ? parseTimeMinutes(endTimeText) : null;
      const validationErrors: string[] = [];
      if (!name) validationErrors.push("Location name is missing.");
      if (!mandal) validationErrors.push("Mandal is missing.");
      if (!parsedDate.week || !parsedDate.day) validationErrors.push("Could not read a 1st–4th week and weekday.");
      if (startMinuteOfDay === null || endMinuteOfDay === null) validationErrors.push("Could not read both 12-hour camp times.");
      else if (endMinuteOfDay <= startMinuteOfDay) validationErrors.push("End time must be later than start time.");
      parsed.push({
        sheetName: sheet.name,
        rowNumber: index + 1,
        serialText,
        weekText: weekText || null,
        dayText: dayText || null,
        name,
        mandal,
        startTimeText,
        endTimeText,
        fullTimeText: fullTimeText ?? (startTimeText && endTimeText ? `${startTimeText} to ${endTimeText}` : null),
        rawValues: [...rawValues],
        parsedWeekNumber: parsedDate.week,
        parsedWeekday: parsedDate.day,
        startMinuteOfDay,
        endMinuteOfDay,
        validationErrors,
        possibleDuplicateName: false,
        differenceFields: [],
        pairedWithRow: null,
      });
    }
  }
  const distinctNames = [...new Set(parsed.map((row) => row.name))];
  const similarNames = new Set<string>();
  for (let index = 0; index < distinctNames.length; index += 1) {
    for (let otherIndex = index + 1; otherIndex < distinctNames.length; otherIndex += 1) {
      if (similarHealthCentreNames(distinctNames[index], distinctNames[otherIndex])) {
        similarNames.add(distinctNames[index]);
        similarNames.add(distinctNames[otherIndex]);
      }
    }
  }
  const serialSeen = new Set<string>();
  for (const row of parsed) {
    row.possibleDuplicateName = similarNames.has(row.name);
    const serialKey = row.serialText ? `${row.sheetName}:${row.serialText}` : "";
    if (!row.serialText) row.validationErrors.push("Serial number is blank; review the original source row.");
    else if (serialSeen.has(serialKey)) row.validationErrors.push("Serial number repeats in this sheet; review the original source row.");
    if (serialKey) serialSeen.add(serialKey);
  }
  return compareSourceSheets(parsed);
}

export function compareSourceSheets(rows: ParsedScheduleSourceRow[]): ParsedScheduleSourceRow[] {
  const english = rows.filter((row) => row.sheetName.toLocaleLowerCase().includes("english"));
  const telugu = rows.filter((row) => row.sheetName.toLocaleLowerCase().includes("telugu"));
  for (const englishRow of english) {
    const match = englishRow.serialText
      ? telugu.find((row) => row.serialText === englishRow.serialText)
      : telugu[english.indexOf(englishRow)];
    if (!match) continue;
    const differences: string[] = [];
    if (englishRow.name !== match.name) differences.push("name");
    if (englishRow.mandal !== match.mandal) differences.push("mandal");
    if (englishRow.weekText !== match.weekText || englishRow.parsedWeekNumber !== match.parsedWeekNumber) differences.push("week");
    if (englishRow.dayText !== match.dayText || englishRow.parsedWeekday !== match.parsedWeekday) differences.push("day");
    if (englishRow.startTimeText !== match.startTimeText) differences.push("start time");
    if (englishRow.endTimeText !== match.endTimeText) differences.push("end time");
    englishRow.differenceFields = differences;
    englishRow.pairedWithRow = match.rowNumber;
    match.differenceFields = differences;
    match.pairedWithRow = englishRow.rowNumber;
  }
  return rows;
}
