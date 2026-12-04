import { findLocationNameConflict, locationSlug, normalizeLocationName } from "@/lib/location-utils";
import { createXlsxWorkbook } from "@/lib/spreadsheet";
import type { AttendanceAuditEntry, AttendanceRecord, Camp, CampReport, DailyReport, Doctor, Patient, PatientImportHistory, PatientImportRowResult, PatientVisit, VillageLocation } from "@/types/domain";
import { getDemoDashboard, result, type DemoDatabase } from "@/services/demo/demo-data";
import { readDemoDatabase, withDemoMetadata, writeDemoDatabase } from "@/services/demo/demo-store";

const asJson = (init: RequestInit) => {
  if (typeof init.body === "string") { try { return JSON.parse(init.body) as Record<string, unknown>; } catch { return {}; } }
  return {};
};
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobileDigits = (value?: string | null) => (value ?? "").replace(/\D/g, "");
const duplicatePatient = (patients: Patient[], incoming: Partial<Patient>) => patients.find((patient) =>
  Boolean(incoming.id && patient.id.toLocaleLowerCase() === incoming.id.toLocaleLowerCase()) ||
  Boolean(incoming.fileNumber && patient.fileNumber?.toLocaleLowerCase() === incoming.fileNumber.toLocaleLowerCase()) ||
  Boolean(incoming.caseSheet && patient.caseSheet?.toLocaleLowerCase() === incoming.caseSheet.toLocaleLowerCase()) ||
  Boolean(mobileDigits(incoming.mobile) && mobileDigits(patient.mobile) === mobileDigits(incoming.mobile)) ||
  Boolean(incoming.name && incoming.age !== undefined && incoming.village && patient.name.trim().toLocaleLowerCase() === incoming.name.trim().toLocaleLowerCase() && patient.age === incoming.age && normalizeLocationName(patient.village ?? "") === normalizeLocationName(incoming.village)),
);
const hoursBetween = (checkInAt: string | null, checkOutAt: string | null) => {
  if (!checkInAt || !checkOutAt) return null;
  const hours = (new Date(checkOutAt).getTime() - new Date(checkInAt).getTime()) / 3_600_000;
  return Number.isFinite(hours) && hours >= 0 ? Math.round(hours * 100) / 100 : null;
};
const timestamp = () => new Date().toISOString();

function attachAudit(database: DemoDatabase, record: AttendanceRecord, action: string, reason: string, previousCheckInAt: string | null, previousCheckOutAt: string | null): void {
  const audit: AttendanceAuditEntry = withDemoMetadata({
    id: nextId("demo-attendance-audit"), attendanceId: record.id, actorName: "Demo Administrator (Synthetic)", action, reason, changedAt: timestamp(),
    previousCheckInAt, previousCheckOutAt, newCheckInAt: record.checkInAt, newCheckOutAt: record.checkOutAt,
  });
  database.attendanceHistory.unshift(audit);
}

async function fileDataUrl(file: FormDataEntryValue): Promise<string | null> {
  if (!(file instanceof File) || !file.size) return null;
  if (file.size > 1_500_000) throw new Error("Each local demo image must be 1.5 MB or smaller to fit browser demo storage.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return `data:${file.type || "application/octet-stream"};base64,${btoa(binary)}`;
}

function formCamp(form: FormData): Camp & { removePhotoUrls?: string[]; removeReportEvidenceUrls?: string[] } {
  const raw = form.get("camp");
  if (typeof raw !== "string") throw new Error("The demo camp form has no camp details.");
  return JSON.parse(raw) as Camp;
}

function reportFor(camp: Camp, index: number): DailyReport {
  return withDemoMetadata({
    id: `demo-report-${camp.id}`, campId: camp.id, campName: camp.name, venue: camp.venue, centreId: camp.centreId,
    locationId: camp.locationId, village: camp.village, date: camp.date, services: camp.services,
    newCases: camp.newCases ?? 0, returningCases: camp.oldCases ?? camp.returningCases ?? 0,
    lastCaseSheet: camp.lastCaseSheetNumber ?? `DEMO-CS-${String(index + 1).padStart(3, "0")}`,
    doctors: camp.doctors, staff: camp.assistantStaff?.map((person) => person.name).join(", ") ?? "Demo staff (Synthetic)",
    volunteers: camp.volunteerAttendees?.map((person) => person.name) ?? [], startTime: camp.startTime, endTime: camp.endTime,
    status: "Submitted" as const, photos: camp.photoUrls?.length ? camp.photoUrls : ["/demo-camp-placeholder.svg"],
  });
}

function parsePath(path: string): { pathname: string; params: URLSearchParams } {
  const url = new URL(path, "http://manavata-demo.local");
  return { pathname: url.pathname, params: url.searchParams };
}

function permissionResponse() {
  return { userId: "demo-admin", role: "Admin" as const, permissions: ["camps:read", "camps:write", "camps:delete", "camps:override-counts", "patients:read", "patients:write", "patients:export", "doctors:write", "villages:write", "attendance:read", "attendance:write", "attendance:correct", "attendance:history", "reports:read", "reports:write"] };
}

function makeReport(database: DemoDatabase, filters: Record<string, unknown>): CampReport {
  const campId = typeof filters.campId === "string" ? filters.campId : undefined;
  const camp = campId ? database.camps.find((item) => item.id === campId) : undefined;
  const type = typeof filters.type === "string" ? filters.type : "daily_camp";
  const report = withDemoMetadata({ id: nextId("demo-report-export"), type, generatedAt: timestamp(), title: camp ? `${camp.name} · Demo export` : `Demo ${type.replaceAll("_", " ")} export`, campId: camp?.id });
  database.campReports.unshift(report);
  return report;
}

export async function handleDemoRequest<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const { pathname, params } = parsePath(path);
  const method = (init.method ?? "GET").toUpperCase();
  const database = readDemoDatabase();
  const json = asJson(init);

  if (pathname === "/api/session" && method === "GET") return permissionResponse() as T;
  if (pathname === "/api/dashboard/summary" && method === "GET") return getDemoDashboard(database) as T;

  if (pathname === "/api/camps" && method === "GET") return result(database.camps) as T;
  if (pathname === "/api/camps" && method === "POST") {
    const form = init.body instanceof FormData ? init.body : null;
    const camp = form ? formCamp(form) : json as unknown as Camp;
    const photos = form ? await Promise.all(form.getAll("photos").map(fileDataUrl)) : [];
    const evidence = form ? await Promise.all(form.getAll("reportEvidence").map(fileDataUrl)) : [];
    const saved = withDemoMetadata<Camp>({ ...camp, id: camp.id || nextId("demo-camp"), photoUrls: photos.filter((item): item is string => Boolean(item)), reportEvidenceUrls: evidence.filter((item): item is string => Boolean(item)) });
    database.camps.unshift(saved);
    writeDemoDatabase(database);
    return saved as T;
  }
  const campPath = pathname.match(/^\/api\/camps\/([^/]+)$/);
  if (campPath) {
    const id = decodeURIComponent(campPath[1]);
    const index = database.camps.findIndex((camp) => camp.id === id);
    if (method === "GET") { if (index < 0) throw new Error("Demo camp record not found."); return database.camps[index] as T; }
    if (method === "DELETE") { if (index < 0) throw new Error("Demo camp record not found."); database.camps.splice(index, 1); database.reports = database.reports.filter((report) => report.campId !== id); writeDemoDatabase(database); return undefined as T; }
    if (method === "PUT" || method === "PATCH") {
      if (index < 0) throw new Error("Demo camp record not found.");
      if (init.body instanceof FormData) {
        const form = init.body; const update = formCamp(form);
        const removed = new Set([...(Array.isArray(update.removePhotoUrls) ? update.removePhotoUrls : []), ...(Array.isArray(update.removeReportEvidenceUrls) ? update.removeReportEvidenceUrls : [])]);
        const photos = await Promise.all(form.getAll("photos").map(fileDataUrl));
        const evidence = await Promise.all(form.getAll("reportEvidence").map(fileDataUrl));
        const old = database.camps[index];
        const next = withDemoMetadata<Camp>({ ...old, ...update, id, photoUrls: [...(old.photoUrls ?? []).filter((url) => !removed.has(url)), ...photos.filter((item): item is string => Boolean(item))], reportEvidenceUrls: [...(old.reportEvidenceUrls ?? []).filter((url) => !removed.has(url)), ...evidence.filter((item): item is string => Boolean(item))] });
        database.camps[index] = next;
        const reportIndex = database.reports.findIndex((report) => report.campId === id);
        if (reportIndex >= 0) database.reports[reportIndex] = reportFor(next, reportIndex);
        writeDemoDatabase(database); return next as T;
      }
      const next = withDemoMetadata<Camp>({ ...database.camps[index], ...json, id }); database.camps[index] = next; writeDemoDatabase(database); return next as T;
    }
  }
  const campPatientsPath = pathname.match(/^\/api\/camps\/([^/]+)\/patients$/);
  if (campPatientsPath && method === "GET") {
    const campId = decodeURIComponent(campPatientsPath[1]);
    const patientIds = new Set(database.visits.filter((visit) => visit.campId === campId).map((visit) => visit.patientId));
    return result(database.patients.filter((patient) => patientIds.has(patient.id))) as T;
  }

  if (pathname === "/api/health-centres" && method === "GET") return result(database.centres) as T;
  const centrePath = pathname.match(/^\/api\/health-centres\/([^/]+)$/);
  if (centrePath && method === "GET") { const centre = database.centres.find((item) => item.id === decodeURIComponent(centrePath[1])); if (!centre) throw new Error("Demo health centre not found."); return centre as T; }

  if (pathname === "/api/patients" && method === "GET") {
    const search = (params.get("search") ?? "").trim().toLocaleLowerCase();
    const patients = search ? database.patients.filter((patient) => [patient.id, patient.name, patient.mobile, patient.email, patient.fileNumber, patient.caseSheet, patient.village].some((value) => value?.toLocaleLowerCase().includes(search))) : database.patients;
    return result(patients) as T;
  }
  if (pathname === "/api/patients" && method === "POST") {
    const record = json as unknown as Omit<Patient, "id">;
    if (!record.name?.trim()) throw new Error("Patient name is required.");
    if (duplicatePatient(database.patients, record)) throw new Error("A matching demo patient already exists. Search the patient register before creating another profile.");
    const patient = withDemoMetadata<Patient>({ ...record, id: nextId("demo-patient"), createdAt: timestamp() });
    database.patients.unshift(patient); writeDemoDatabase(database); return patient as T;
  }
  if (pathname === "/api/patients/import" && method === "POST") return importPatients(database, json) as T;
  if (pathname === "/api/patients/import-history" && method === "GET") return result(database.patientImportHistory) as T;
  const visitsPath = pathname.match(/^\/api\/patients\/([^/]+)\/visits$/);
  if (visitsPath) {
    const patientId = decodeURIComponent(visitsPath[1]);
    if (!database.patients.some((patient) => patient.id === patientId)) throw new Error("Demo patient record not found.");
    if (method === "GET") return result(database.visits.filter((visit) => visit.patientId === patientId)) as T;
    if (method === "POST") {
      const visit = withDemoMetadata<PatientVisit>({ ...(json as Omit<PatientVisit, "id" | "patientId">), id: nextId("demo-visit"), patientId, createdAt: timestamp() });
      database.visits.unshift(visit); writeDemoDatabase(database); return visit as T;
    }
  }
  const patientPath = pathname.match(/^\/api\/patients\/([^/]+)$/);
  if (patientPath) {
    const id = decodeURIComponent(patientPath[1]); const index = database.patients.findIndex((patient) => patient.id === id);
    if (index < 0) throw new Error("Demo patient record not found.");
    if (method === "GET") return database.patients[index] as T;
    if (method === "PATCH") { database.patients[index] = withDemoMetadata<Patient>({ ...database.patients[index], ...json, id }); writeDemoDatabase(database); return database.patients[index] as T; }
  }

  if (pathname === "/api/doctors" && method === "GET") return result(database.doctors) as T;
  if (pathname === "/api/doctors" && method === "POST") {
    const incoming = json as unknown as Omit<Doctor, "id">;
    if (!incoming.name?.trim()) throw new Error("Doctor name is required.");
    if (database.doctors.some((doctor) => normalizeLocationName(doctor.name) === normalizeLocationName(incoming.name))) throw new Error("A doctor with this name already exists in Demo Mode.");
    const doctor = withDemoMetadata<Doctor>({ ...incoming, id: nextId("demo-doctor"), createdAt: timestamp() }); database.doctors.unshift(doctor); writeDemoDatabase(database); return doctor as T;
  }
  const doctorPhotoPath = pathname.match(/^\/api\/doctors\/([^/]+)\/photo$/);
  if (doctorPhotoPath && method === "PUT" && init.body instanceof FormData) {
    const id = decodeURIComponent(doctorPhotoPath[1]); const doctor = database.doctors.find((item) => item.id === id); if (!doctor) throw new Error("Demo doctor not found.");
    const image = await fileDataUrl(init.body.get("photo") ?? ""); if (!image) throw new Error("Choose a profile image first.");
    const updated = withDemoMetadata<Doctor>({ ...doctor, profilePhotoUrl: image }); database.doctors = database.doctors.map((item) => item.id === id ? updated : item); writeDemoDatabase(database); return updated as T;
  }
  const doctorPath = pathname.match(/^\/api\/doctors\/([^/]+)$/);
  if (doctorPath) {
    const id = decodeURIComponent(doctorPath[1]); const index = database.doctors.findIndex((doctor) => doctor.id === id);
    if (index < 0) throw new Error("Demo doctor not found.");
    if (method === "GET") return database.doctors[index] as T;
    if (method === "PATCH") { database.doctors[index] = withDemoMetadata<Doctor>({ ...database.doctors[index], ...json, id }); writeDemoDatabase(database); return database.doctors[index] as T; }
  }

  if (pathname === "/api/volunteers" && method === "GET") return result(database.volunteers) as T;
  if (pathname === "/api/villages" && method === "GET") return result(database.villages) as T;
  if (pathname === "/api/villages" && method === "POST") {
    const incoming = json as unknown as Omit<VillageLocation, "id">;
    const conflict = findLocationNameConflict(incoming.name, incoming.aliases ?? [], database.villages);
    if (conflict) throw new Error(`This location name or alias is already used by ${conflict.name}.`);
    const location = withDemoMetadata<VillageLocation>({ ...incoming, id: locationSlug(incoming.name), createdAt: timestamp() }); database.villages.push(location); writeDemoDatabase(database); return location as T;
  }
  const villagePath = pathname.match(/^\/api\/villages\/([^/]+)$/);
  if (villagePath && method === "PATCH") {
    const id = decodeURIComponent(villagePath[1]); const index = database.villages.findIndex((item) => item.id === id); if (index < 0) throw new Error("Demo location not found.");
    const incoming = json as Partial<VillageLocation>; const conflict = findLocationNameConflict(incoming.name ?? database.villages[index].name, incoming.aliases ?? database.villages[index].aliases, database.villages, id);
    if (conflict) throw new Error(`This location name or alias is already used by ${conflict.name}.`);
    const old = database.villages[index];
    const changedCoordinates = incoming.latitude !== undefined && incoming.longitude !== undefined && (old.latitude !== incoming.latitude || old.longitude !== incoming.longitude);
    const coordinateAudit = changedCoordinates ? [...(old.coordinateAudit ?? []), withDemoMetadata({ changedAt: timestamp(), actor: "Demo Administrator (Synthetic)", previousLatitude: old.latitude, previousLongitude: old.longitude, newLatitude: incoming.latitude ?? null, newLongitude: incoming.longitude ?? null, note: incoming.coordinateChangeNote })] : old.coordinateAudit;
    const location = withDemoMetadata<VillageLocation>({ ...old, ...incoming, id, coordinateAudit, updatedAt: timestamp() }); database.villages[index] = location; writeDemoDatabase(database); return location as T;
  }

  if (pathname === "/api/attendance" && method === "GET") {
    const campId = params.get("campId"); return result(database.attendance.filter((row) => !campId || row.campId === campId)) as T;
  }
  if (pathname === "/api/attendance/check-in" && method === "POST") return createCheckIn(database, json) as T;
  if (pathname === "/api/attendance/qr-check-in" && method === "POST") return createCheckIn(database, { ...json, personName: `Demo QR attendee ${String(json.token ?? "scan").slice(0, 18)} (Synthetic)`, role: "Volunteer", method: "qr" }) as T;
  if (pathname === "/api/attendance/qr-check-out" && method === "POST") {
    const token = String(json.token ?? ""); const row = database.attendance.find((item) => item.campId === json.campId && !item.checkOutAt && (item.id === token || item.personId === token));
    if (!row) throw new Error("No open demo attendance record matches this QR token."); return checkOut(database, row) as T;
  }
  if (pathname === "/api/attendance/manual-entry" && method === "POST") {
    const incoming = json as unknown as Pick<AttendanceRecord, "campId" | "personName" | "role" | "checkInAt" | "checkOutAt"> & { reason: string };
    if (!incoming.reason?.trim()) throw new Error("An audit reason is required for manual attendance.");
    if (incoming.checkOutAt && incoming.checkInAt && new Date(incoming.checkOutAt) < new Date(incoming.checkInAt)) throw new Error("Check-out cannot be earlier than check-in.");
    if (database.attendance.some((row) => row.campId === incoming.campId && row.personName.trim().toLocaleLowerCase() === incoming.personName.trim().toLocaleLowerCase() && row.checkInAt)) throw new Error("This person already has a demo check-in for this camp.");
    const attendance = withDemoMetadata<AttendanceRecord>({ id: nextId("demo-attendance"), campId: incoming.campId, personName: incoming.personName, role: incoming.role, checkInAt: incoming.checkInAt, checkOutAt: incoming.checkOutAt, totalHours: hoursBetween(incoming.checkInAt, incoming.checkOutAt), method: "manual", status: incoming.checkOutAt ? "present" : "checked_in" });
    database.attendance.unshift(attendance); attachAudit(database, attendance, "Manual entry", incoming.reason, null, null); writeDemoDatabase(database); return attendance as T;
  }
  const attendanceHistoryPath = pathname.match(/^\/api\/attendance\/([^/]+)\/history$/);
  if (attendanceHistoryPath && method === "GET") { const id = decodeURIComponent(attendanceHistoryPath[1]); return result(database.attendanceHistory.filter((entry) => entry.attendanceId === id)) as T; }
  const checkOutPath = pathname.match(/^\/api\/attendance\/([^/]+)\/check-out$/);
  if (checkOutPath && method === "POST") { const row = database.attendance.find((item) => item.id === decodeURIComponent(checkOutPath[1])); if (!row) throw new Error("Demo attendance record not found."); return checkOut(database, row) as T; }
  const attendancePath = pathname.match(/^\/api\/attendance\/([^/]+)$/);
  if (attendancePath && method === "PATCH") {
    const id = decodeURIComponent(attendancePath[1]); const row = database.attendance.find((item) => item.id === id); if (!row) throw new Error("Demo attendance record not found.");
    const incoming = json as Partial<AttendanceRecord> & { reason?: string };
    const checkInAt = incoming.checkInAt ?? null; const checkOutAt = incoming.checkOutAt ?? null;
    if (checkOutAt && (!checkInAt || new Date(checkOutAt) < new Date(checkInAt))) throw new Error("Check-out cannot be earlier than check-in.");
    if (!incoming.reason?.trim()) throw new Error("An audit reason is required for corrections.");
    const previousIn = row.checkInAt; const previousOut = row.checkOutAt;
    const updated = withDemoMetadata<AttendanceRecord>({ ...row, checkInAt, checkOutAt, totalHours: hoursBetween(checkInAt, checkOutAt), status: checkOutAt ? "present" : checkInAt ? "checked_in" : "absent" });
    database.attendance = database.attendance.map((item) => item.id === id ? updated : item); attachAudit(database, updated, "Correction", incoming.reason, previousIn, previousOut); writeDemoDatabase(database); return updated as T;
  }

  if (pathname === "/api/daily-reports" && method === "GET") return result(database.reports) as T;
  if (pathname === "/api/daily-reports" && method === "POST" && init.body instanceof FormData) {
    const camp = formCamp(init.body); const photos = await Promise.all(init.body.getAll("photos").map(fileDataUrl)); const evidence = await Promise.all(init.body.getAll("reportEvidence").map(fileDataUrl));
    const id = camp.id || nextId("demo-camp");
    const savedCamp = withDemoMetadata<Camp>({ ...camp, id, photoUrls: photos.filter((item): item is string => Boolean(item)), reportEvidenceUrls: evidence.filter((item): item is string => Boolean(item)), status: camp.status ?? "Completed" });
    database.camps.unshift(savedCamp);
    const report = reportFor(savedCamp, database.reports.length); database.reports.unshift(report); writeDemoDatabase(database);
    return { camp: savedCamp, report } as T;
  }
  const reportPath = pathname.match(/^\/api\/daily-reports\/([^/]+)$/);
  if (reportPath && method === "GET") { const report = database.reports.find((item) => item.id === decodeURIComponent(reportPath[1])); if (!report) throw new Error("Demo daily report not found."); return report as T; }

  if (pathname === "/api/reports" && method === "GET") return result(database.campReports) as T;
  if (pathname === "/api/reports/generate" && method === "POST") { const report = makeReport(database, json); writeDemoDatabase(database); return report as T; }
  const reportFilePath = pathname.match(/^\/api\/reports\/([^/]+)\/download$/);
  if (reportFilePath && method === "GET") { const report = database.campReports.find((item) => item.id === decodeURIComponent(reportFilePath[1])); if (!report) throw new Error("Demo export record not found."); return { dataSource: "demo", reportId: report.id, format: params.get("format") ?? "pdf" } as T; }

  throw new Error(`Demo Mode does not implement ${method} ${pathname}.`);
}

function createCheckIn(database: DemoDatabase, body: Record<string, unknown>): AttendanceRecord {
  const campId = String(body.campId ?? ""); const personName = String(body.personName ?? "").trim();
  if (!database.camps.some((camp) => camp.id === campId)) throw new Error("Choose a camp from the demo camp list.");
  if (!personName) throw new Error("Person name is required.");
  if (database.attendance.some((row) => row.campId === campId && row.personName.trim().toLocaleLowerCase() === personName.toLocaleLowerCase() && row.checkInAt)) throw new Error("This person already has a demo check-in for this camp.");
  const now = timestamp();
  const row = withDemoMetadata<AttendanceRecord>({ id: nextId("demo-attendance"), campId, personName, role: (body.role as AttendanceRecord["role"]) ?? "Volunteer", checkInAt: now, checkOutAt: null, totalHours: null, method: body.method === "qr" ? "qr" : "manual", status: "checked_in" });
  database.attendance.unshift(row); writeDemoDatabase(database); return row;
}

function checkOut(database: DemoDatabase, row: AttendanceRecord): AttendanceRecord {
  if (!row.checkInAt) throw new Error("This demo attendance record has no check-in.");
  if (row.checkOutAt) throw new Error("This demo attendance record is already checked out.");
  const checkOutAt = timestamp();
  if (new Date(checkOutAt) < new Date(row.checkInAt)) throw new Error("Check-out cannot be earlier than check-in.");
  const updated = withDemoMetadata<AttendanceRecord>({ ...row, checkOutAt, totalHours: hoursBetween(row.checkInAt, checkOutAt), status: "present" });
  database.attendance = database.attendance.map((item) => item.id === row.id ? updated : item); writeDemoDatabase(database); return updated;
}

function importPatients(database: DemoDatabase, payload: Record<string, unknown>): PatientImportHistory {
  const rows = Array.isArray(payload.rows) ? payload.rows as Array<{ rowNumber: number; patient: Partial<Patient>; duplicatePatientId?: string; action?: string; validationErrors?: string[] }> : [];
  const strategy = String(payload.strategy ?? "skip");
  const confirmPossibleDuplicates = payload.confirmPossibleDuplicates === true;
  const confirmUpdates = payload.confirmUpdates === true;
  if (rows.some((row) => row.action === "update") && !confirmUpdates) throw new Error("Existing patient updates require explicit administrator confirmation.");
  const filename = typeof payload.filename === "string" ? payload.filename : "patient-import";
  const importedBy = typeof payload.importedBy === "string" ? payload.importedBy : "Demo Administrator (Synthetic)";
  const results: PatientImportRowResult[] = [];
  let updatedRecords = 0; let successfulRecords = 0; let skippedRecords = 0; let failedRecords = 0;
  for (const row of rows) {
    let patientData = { ...(row.patient ?? {}) };
    if (row.validationErrors?.length) { results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "failed" as const, message: row.validationErrors.join(" ") })); failedRecords += 1; continue; }
    const action = row.action ?? strategy;
    if (action === "skip") { results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "skipped" as const, message: "Skipped by administrator during import review." })); skippedRecords += 1; continue; }
    if (!patientData.name?.trim()) { results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "failed" as const, message: "Patient name is required." })); failedRecords += 1; continue; }
    const invalidMobile = patientData.mobile ? mobileDigits(patientData.mobile).length < 7 || mobileDigits(patientData.mobile).length > 15 : false;
    const invalidEmail = patientData.email ? !emailPattern.test(patientData.email) : false;
    const invalidAge = patientData.age !== null && patientData.age !== undefined && (!Number.isInteger(patientData.age) || patientData.age < 0 || patientData.age > 120);
    const invalidGender = patientData.gender ? !["male", "female", "other"].includes(patientData.gender.toLocaleLowerCase()) : false;
    const badDate = (value?: string | null) => Boolean(value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(new Date(`${value}T00:00:00Z`).getTime())));
    const invalidDates = badDate(patientData.treatmentStartDate) || badDate(patientData.lastTreatmentDate);
    if (invalidMobile || invalidEmail || invalidAge || invalidGender || invalidDates) {
      const messages = [invalidMobile && "Mobile number is invalid.", invalidEmail && "Email address is invalid.", invalidAge && "Age must be a whole number from 0 to 120.", invalidGender && "Gender must be Male, Female, or Other.", invalidDates && "Treatment date is invalid."].filter(Boolean).join(" ");
      results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "failed" as const, message: messages })); failedRecords += 1; continue;
    }
    if (patientData.village) {
      const normalizedVillage = normalizeLocationName(patientData.village);
      const village = database.villages.find((item) => [item.name, ...item.aliases].some((name) => normalizeLocationName(name) === normalizedVillage));
      if (!village) { results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "failed" as const, message: `Village ${patientData.village} is not in the approved village master.` })); failedRecords += 1; continue; }
      patientData = { ...patientData, village: village.name, villageId: village.id };
    }
    const duplicate = row.duplicatePatientId ? database.patients.find((patient) => patient.id === row.duplicatePatientId) : duplicatePatient(database.patients, patientData);
    if (duplicate) {
      const mobile = (patientData.mobile ?? "").replace(/\D/g, "");
      const duplicateByStrongId = [patientData.id, patientData.fileNumber, patientData.caseSheet].some((value) => value && [duplicate.id, duplicate.fileNumber, duplicate.caseSheet].some((known) => known?.toLocaleLowerCase() === value.toLocaleLowerCase())) || Boolean(mobile && mobile === (duplicate.mobile ?? "").replace(/\D/g, ""));
      if (action === "update" && duplicate.id === row.duplicatePatientId) {
        const provided = Object.fromEntries(Object.entries(patientData).filter(([key, value]) => !["id", "fileNumber", "caseSheet", "createdAt", "dataSource", "isDemo"].includes(key) && value !== null && value !== undefined && value !== "" && (!Array.isArray(value) || value.length > 0))) as Partial<Patient>;
        const updated = withDemoMetadata<Patient>({ ...duplicate, ...provided, id: duplicate.id, fileNumber: duplicate.fileNumber ?? patientData.fileNumber ?? null, caseSheet: duplicate.caseSheet ?? patientData.caseSheet ?? null, createdAt: duplicate.createdAt });
        database.patients = database.patients.map((item) => item.id === duplicate.id ? updated : item); results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "updated" as const, message: `Existing patient ${duplicate.id} updated; identifiers preserved.`, patientId: duplicate.id })); updatedRecords += 1; successfulRecords += 1; continue;
      }
      if (action === "new" && confirmPossibleDuplicates && !duplicateByStrongId) {
        const patient = withDemoMetadata<Patient>({ ...patientData, id: patientData.id?.trim() || nextId("demo-patient"), createdAt: timestamp() } as Patient);
        database.patients.unshift(patient); results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "imported" as const, message: `Imported as a new patient after explicit duplicate confirmation; ${duplicate.id} remains unchanged.`, patientId: patient.id })); successfulRecords += 1; continue;
      }
      results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "skipped" as const, message: duplicateByStrongId ? `Possible duplicate ${duplicate.id}; patient/file/case-sheet identifiers are preserved.` : `Possible duplicate ${duplicate.id} skipped.` })); skippedRecords += 1; continue;
    }
    if (action === "update") { results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "failed" as const, message: "The selected existing patient could not be found; no new patient was created." })); failedRecords += 1; continue; }
    const patient = withDemoMetadata<Patient>({ ...patientData, id: patientData.id?.trim() || nextId("demo-patient"), createdAt: timestamp() } as Patient);
    database.patients.unshift(patient); results.push(withDemoMetadata({ rowNumber: row.rowNumber, status: "imported" as const, message: "Imported to this browser's demo dataset.", patientId: patient.id })); successfulRecords += 1;
  }
  const history = withDemoMetadata({ id: nextId("demo-import"), uploadedAt: timestamp(), filename, importedBy, totalRecords: rows.length, successfulRecords, failedRecords, skippedRecords, updatedRecords, results }) as PatientImportHistory;
  database.patientImportHistory.unshift(history); writeDemoDatabase(database); return history;
}

export async function handleDemoFile(path: string): Promise<Blob> {
  const { pathname, params } = parsePath(path);
  const match = pathname.match(/^\/api\/reports\/([^/]+)\/download$/);
  if (!match) throw new Error(`Demo file download is not available for ${pathname}.`);
  const database = readDemoDatabase();
  const report = database.campReports.find((item) => item.id === decodeURIComponent(match[1]));
  if (!report) throw new Error("Demo report export not found.");
  const format = params.get("format");
  const camp = report.campId ? database.camps.find((item) => item.id === report.campId) : undefined;
  if (format === "xlsx") {
    const rows: unknown[][] = [["DEMO REPORT · SAMPLE DATA ONLY"], ["Report", report.title], ["Generated", report.generatedAt], [], ["Camp", "Village", "Date", "Patients", "New cases", "Old cases", "Services"]];
    const camps = camp ? [camp] : database.camps;
    camps.forEach((item) => rows.push([item.name, item.village, item.date, item.totalPatients ?? item.participants, item.newCases ?? 0, item.oldCases ?? item.returningCases ?? 0, item.services.join("; ")]));
    return createXlsxWorkbook([{ name: "DEMO Report", rows }]);
  }
  const lines = ["DEMO MODE - Sample data for testing only. Not actual Manavata records.", report.title, `Generated: ${report.generatedAt}`, ...(camp ? [`Village: ${camp.village}`, `Date: ${camp.date}`, `Patients: ${camp.totalPatients ?? camp.participants}`, `New cases: ${camp.newCases ?? 0}`, `Returning cases: ${camp.oldCases ?? camp.returningCases ?? 0}`, `Services: ${camp.services.join(", ")}`] : [])];
  return createPdf(lines);
}

function createPdf(lines: string[]): Blob {
  const escape = (line: string) => line.normalize("NFKD").replace(/[^\x20-\x7e]/g, "?").replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
  const content = `BT /F1 11 Tf 50 790 Td 15 TL ${lines.map((line, index) => `${index ? "T* " : ""}(${escape(line)}) Tj`).join(" ")} ET`;
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
  let output = "%PDF-1.4\n"; const offsets = [0];
  objects.forEach((object, index) => { offsets.push(output.length); output += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xrefOffset = output.length; output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { output += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([output], { type: "application/pdf" });
}
