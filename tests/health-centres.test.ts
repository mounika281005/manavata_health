import assert from "node:assert/strict";
import test from "node:test";
import { healthCentreSchedule2026Source, formatScheduleTime } from "../src/data/health-centre-schedules-2026";
import { hasVerifiedCoordinates, sourceHealthCentres2026, sourceMasterMatch } from "../src/services/health-centres/health-centre-schedule-service";
import { parseMappedWorkbookRows, type SheetColumnMapping } from "../src/services/health-centres/health-centre-import-service";
import { similarHealthCentreNames } from "../src/lib/health-centre-utils";
import sourceWorkbook2026 from "../src/data/reference/Manavata health centres 2026.source.json";

test("the supplied Excel file is retained with all English and Telugu source cells", () => {
  assert.deepEqual(sourceWorkbook2026.sheets.map((sheet) => sheet.name).sort(), ["English", "Telugu"]);
  const englishRows = sourceWorkbook2026.sheets.find((sheet) => sheet.name === "English")!.rows.slice(1);
  assert.equal(englishRows.length, 68);
  assert.deepEqual(englishRows.map((row) => [Number(row[0]), row[1], row[2], row[3], row[4]]), healthCentreSchedule2026Source.map((entry) => [entry.serialNumber, entry.sourceWeek, entry.sourceName, entry.sourceMandal, entry.sourceTime]));
  const teluguRows = sourceWorkbook2026.sheets.find((sheet) => sheet.name === "Telugu")!.rows.slice(5);
  assert.equal(teluguRows.length, 46);
  assert.ok(teluguRows.every((row) => row[1]?.trim()));
  assert.equal(teluguRows.filter((row) => row[0] === "43").length, 2);
  assert.equal(teluguRows.filter((row) => !row[0]?.trim()).length, 2);
  assert.equal(teluguRows[0][1], "లొల్ల");
});

test("all 68 supplied schedule rows retain serial, source name, mandal and source times", () => {
  assert.equal(healthCentreSchedule2026Source.length, 68);
  assert.deepEqual(healthCentreSchedule2026Source.map((entry) => entry.serialNumber), Array.from({ length: 68 }, (_, index) => index + 1));
  assert.ok(healthCentreSchedule2026Source.every((entry) => entry.sourceName && entry.sourceMandal && entry.sourceTime && entry.sourceStartTime && entry.sourceEndTime));
  assert.equal(new Set(healthCentreSchedule2026Source.map((entry) => entry.sourceName)).size, 43);
});

test("repeat visits are separate schedule entries grouped under the exact centre spelling", () => {
  for (const [name, serials] of [["Lolla", [1, 19, 32, 49]], ["Gangavaram", [13, 29, 44, 61]], ["Sandredu", [17, 31, 48, 66]]] as const) {
    assert.deepEqual(healthCentreSchedule2026Source.filter((entry) => entry.sourceName === name).map((entry) => entry.serialNumber), serials);
  }
  assert.ok(healthCentreSchedule2026Source.some((entry) => entry.sourceName === "Biikkavolu"));
  assert.equal(healthCentreSchedule2026Source.filter((entry) => entry.sourceName === "Biikkavolu").length, 4);
  assert.equal(healthCentreSchedule2026Source.some((entry) => entry.sourceName === "Bikkavolu"), false);
});

test("schedules format consistently in 12-hour time and retain their exact source text", () => {
  const entry = healthCentreSchedule2026Source.find((schedule) => schedule.serialNumber === 8)!;
  assert.equal(entry.startMinutes, 570);
  assert.equal(entry.endMinutes, 1095);
  assert.equal(formatScheduleTime(entry.startMinutes), "9:30 AM");
  assert.equal(formatScheduleTime(entry.endMinutes), "6:15 PM");
  assert.equal(entry.sourceTime, "9.30am to 6.15pm");
});

test("source locations do not invent Telugu, coordinates or village-master relationships", () => {
  assert.equal(sourceHealthCentres2026.length, 43);
  assert.ok(sourceHealthCentres2026.every((centre) => centre.nameTelugu === null && centre.latitude === null && centre.longitude === null && centre.linkedVillageId === null));
  assert.equal(sourceHealthCentres2026.filter(hasVerifiedCoordinates).length, 0);
  assert.equal(sourceMasterMatch("Bhathapuram, S-kota").status, "unmatched");
});

test("similar centre names are flagged for review without rewriting their source display names", () => {
  assert.equal(similarHealthCentreNames("Biikkavolu", "Bikkavolu"), true);
  assert.equal(similarHealthCentreNames("Buddhavaram", "Buddavaram"), true);
  assert.equal(similarHealthCentreNames("Gangavaram", "Lolla"), false);
  assert.equal(sourceHealthCentres2026.find((centre) => centre.name === "Biikkavolu")?.name, "Biikkavolu");
  assert.equal(sourceHealthCentres2026.some((centre) => centre.name === "Bikkavolu"), false);
});

test("workbook import compares English and Telugu sheet rows and retains each raw source row", () => {
  const sheets = [
    { name: "English", rows: [["Serial", "Week", "Day", "Village", "Mandal", "Start Time", "End Time"], ["1", "1st week", "Sunday", "Lolla", "Rayavaram", "9.00am", "2.00pm"]] },
    { name: "Telugu", rows: [["Serial", "Week", "Day", "Village", "Mandal", "Start Time", "End Time"], ["1", "1st week", "Sunday", "లొల్ల", "రాయవరం", "9.00am", "2.00pm"]] },
  ];
  const mappings: SheetColumnMapping[] = sheets.map((sheet) => ({ sheetName: sheet.name, headerRow: 0, fields: { serial: 0, week: 1, day: 2, name: 3, mandal: 4, start: 5, end: 6 } }));
  const rows = parseMappedWorkbookRows(sheets, mappings);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].differenceFields, ["name", "mandal"]);
  assert.deepEqual(rows[1].differenceFields, ["name", "mandal"]);
  assert.equal(rows[0].rawValues[3], "Lolla");
  assert.equal(rows[1].rawValues[3], "లొల్ల");
  assert.equal(rows[0].pairedWithRow, rows[1].rowNumber);
});
