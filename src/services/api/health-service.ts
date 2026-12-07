import type { ApiResult, AttendanceAuditEntry, AttendanceRecord, Camp, CampReport, DailyReport, DataSource, Doctor, HealthCentre, Patient, PatientImportHistory, PatientVisit, SavedDailyCampEntry, Village, Volunteer } from "@/types/domain";
import { getStoredDemoModeEnabled } from "@/services/demo/demo-mode";
import { handleDemoFile, handleDemoRequest } from "@/services/demo/demo-service";
import type { HealthCentreView } from "@/services/health-centres/health-centre-schedule-service";
import type { ParsedScheduleSourceRow } from "@/services/health-centres/health-centre-import-service";

const baseUrl = () => process.env.NEXT_PUBLIC_MANAVATA_API_URL?.trim().replace(/\/$/, "") ?? "";

function tagRecords(value: unknown, dataSource: DataSource): unknown {
  if (Array.isArray(value)) return value.map((item) => tagRecords(item, dataSource));
  if (!value || typeof value !== "object") return value;
  const record = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, tagRecords(item, dataSource)]));
  return { ...record, dataSource, isDemo: dataSource === "demo" };
}

export class BackendNotConnectedError extends Error {
  constructor() {
    super("The Manavata backend is not connected. No data was saved.");
    this.name = "BackendNotConnectedError";
  }
}

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export const isBackendConfigured = () => Boolean(baseUrl() || process.env.NEXT_PUBLIC_MANAVATA_API_ENABLED === "true");

export async function requestApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (getStoredDemoModeEnabled()) return handleDemoRequest<T>(path, init);
  const origin = baseUrl();
  if (!origin && !isBackendConfigured()) throw new BackendNotConnectedError();
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const response = await fetch(`${origin}${path.startsWith("/") ? path : `/${path}`}`, {
    ...init,
    credentials: "include",
    headers: { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...init.headers },
  });
  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    const message = typeof payload === "object" && payload && "message" in payload ? String(payload.message) : `Request failed (${response.status}).`;
    throw new ApiRequestError(message, response.status);
  }
  return tagRecords(payload, "live") as T;
}

export async function requestFile(path: string): Promise<Blob> {
  if (getStoredDemoModeEnabled()) return handleDemoFile(path);
  const origin = baseUrl();
  if (!origin && !isBackendConfigured()) throw new BackendNotConnectedError();
  const response = await fetch(`${origin}${path.startsWith("/") ? path : `/${path}`}`, { credentials: "include" });
  if (!response.ok) throw new ApiRequestError(`File download failed (${response.status}).`, response.status);
  return response.blob();
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });
const query = (values: Record<string, string | undefined>) => {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => { if (value) params.set(key, value); });
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
};

export const healthApi = {
  camps: () => requestApi<ApiResult<Camp[]>>("/api/camps"),
  camp: (id: string) => requestApi<Camp>(`/api/camps/${encodeURIComponent(id)}`),
  createCamp: (form: FormData) => requestApi<Camp>("/api/camps", { method: "POST", body: form }),
  updateCamp: (id: string, form: FormData) => requestApi<Camp>(`/api/camps/${encodeURIComponent(id)}`, { method: "PUT", body: form }),
  deleteCamp: (id: string) => requestApi<void>(`/api/camps/${encodeURIComponent(id)}`, { method: "DELETE" }),
  centres: () => requestApi<ApiResult<HealthCentre[]>>("/api/health-centres"),
  publicHealthCentres: () => requestApi<ApiResult<HealthCentreView[]>>("/api/health-centres/public"),
  createHealthCentre: (record: Record<string, unknown>) => requestApi<HealthCentre>("/api/health-centres", json("POST", record)),
  updateHealthCentre: (id: string, record: Record<string, unknown>) => requestApi<HealthCentreView>(`/api/health-centres/${encodeURIComponent(id)}`, json("PATCH", record)),
  centre: (id: string) => requestApi<HealthCentre>(`/api/health-centres/${encodeURIComponent(id)}`),
  createCentreSchedule: (id: string, record: Record<string, unknown>) => requestApi<unknown>(`/api/health-centres/${encodeURIComponent(id)}/schedules`, json("POST", record)),
  updateCentreSchedule: (id: string, scheduleId: string, record: Record<string, unknown>) => requestApi<unknown>(`/api/health-centres/${encodeURIComponent(id)}/schedules/${encodeURIComponent(scheduleId)}`, json("PATCH", record)),
  createHealthCentreImport: (payload: { filename: string; sha256?: string; rows: ParsedScheduleSourceRow[] }) => requestApi<{ id: string; filename: string; rowCount: number; differenceCount: number; possibleDuplicateCount: number }>("/api/health-centres/imports", json("POST", payload)),
  healthCentreImportHistory: () => requestApi<ApiResult<Array<{ id: string; filename: string; status: string; englishRowCount: number; teluguRowCount: number; differenceCount: number; duplicateReviewCount: number; createdAt: string; completedAt: string | null }>>>("/api/health-centres/imports"),
  patchCamp: (id: string, camp: Partial<Camp>) => requestApi<Camp>(`/api/camps/${encodeURIComponent(id)}`, json("PATCH", camp)),
  patients: (search?: string) => requestApi<ApiResult<Patient[]>>(`/api/patients${query({ search })}`),
  patient: (id: string) => requestApi<Patient>(`/api/patients/${encodeURIComponent(id)}`),
  campPatients: (campId: string) => requestApi<ApiResult<Patient[]>>(`/api/camps/${encodeURIComponent(campId)}/patients`),
  createPatient: (record: Omit<Patient, "id" | "createdAt">) => requestApi<Patient>("/api/patients", json("POST", record)),
  updatePatient: (id: string, record: Partial<Omit<Patient, "id" | "createdAt">>) => requestApi<Patient>(`/api/patients/${encodeURIComponent(id)}`, json("PATCH", record)),
  patientVisits: (patientId: string) => requestApi<ApiResult<PatientVisit[]>>(`/api/patients/${encodeURIComponent(patientId)}/visits`),
  createPatientVisit: (patientId: string, visit: Omit<PatientVisit, "id" | "patientId" | "createdAt">) => requestApi<PatientVisit>(`/api/patients/${encodeURIComponent(patientId)}/visits`, json("POST", visit)),
  importPatients: (payload: { filename: string; importedBy: string; strategy: string; confirmPossibleDuplicates: boolean; confirmUpdates: boolean; rows: Array<{ rowNumber: number; patient: Partial<Patient>; duplicatePatientId?: string; action?: string; validationErrors?: string[] }> }) => requestApi<PatientImportHistory>("/api/patients/import", json("POST", payload)),
  patientImportHistory: () => requestApi<ApiResult<PatientImportHistory[]>>("/api/patients/import-history"),
  doctors: () => requestApi<ApiResult<Doctor[]>>("/api/doctors"),
  doctor: (id: string) => requestApi<Doctor>(`/api/doctors/${encodeURIComponent(id)}`),
  createDoctor: (record: Omit<Doctor, "id">) => requestApi<Doctor>("/api/doctors", json("POST", record)),
  updateDoctor: (id: string, record: Partial<Doctor>) => requestApi<Doctor>(`/api/doctors/${encodeURIComponent(id)}`, json("PATCH", record)),
  uploadDoctorPhoto: (id: string, file: File) => { const form = new FormData(); form.append("photo", file, file.name); return requestApi<Doctor>(`/api/doctors/${encodeURIComponent(id)}/photo`, { method: "PUT", body: form }); },
  permissions: () => requestApi<{ userId: string; role: "Admin" | "Volunteer" | "Patient" | "unknown"; permissions: string[] }>("/api/session"),
  createVillage: (record: Omit<Village, "id">) => requestApi<Village>("/api/villages", json("POST", record)),
  updateVillage: (id: string, record: Partial<Village>) => requestApi<Village>(`/api/villages/${encodeURIComponent(id)}`, json("PATCH", record)),
  volunteers: () => requestApi<ApiResult<Volunteer[]>>("/api/volunteers"),
  attendance: (campId?: string) => requestApi<ApiResult<AttendanceRecord[]>>(`/api/attendance${query({ campId })}`),
  checkIn: (record: Pick<AttendanceRecord, "campId" | "personId" | "personName" | "role" | "method">) => requestApi<AttendanceRecord>("/api/attendance/check-in", json("POST", record)),
  qrCheckIn: (campId: string, token: string) => requestApi<AttendanceRecord>("/api/attendance/qr-check-in", json("POST", { campId, token, method: "qr" })),
  checkOut: (attendanceId: string) => requestApi<AttendanceRecord>(`/api/attendance/${encodeURIComponent(attendanceId)}/check-out`, json("POST")),
  createManualAttendance: (record: Pick<AttendanceRecord, "campId" | "personName" | "role" | "checkInAt" | "checkOutAt"> & { reason: string }) => requestApi<AttendanceRecord>("/api/attendance/manual-entry", json("POST", record)),
  attendanceHistory: (attendanceId: string) => requestApi<ApiResult<AttendanceAuditEntry[]>>(`/api/attendance/${encodeURIComponent(attendanceId)}/history`),
  qrCheckOut: (campId: string, token: string) => requestApi<AttendanceRecord>("/api/attendance/qr-check-out", json("POST", { campId, token, method: "qr" })),
  correctAttendance: (attendanceId: string, correction: Partial<AttendanceRecord> & { reason: string }) => requestApi<AttendanceRecord>(`/api/attendance/${encodeURIComponent(attendanceId)}`, json("PATCH", correction)),
  dailyReports: () => requestApi<ApiResult<DailyReport[]>>("/api/daily-reports"),
  dailyReport: (id: string) => requestApi<DailyReport>(`/api/daily-reports/${encodeURIComponent(id)}`),
  // The API must save the camp and its report in one persistent transaction.
  submitDailyCamp: (form: FormData) => requestApi<SavedDailyCampEntry>("/api/daily-reports", { method: "POST", body: form }),
  campReports: (filters: Record<string, string | undefined> = {}) => requestApi<ApiResult<CampReport[]>>(`/api/reports${query(filters)}`),
  generateCampReport: (filters: Record<string, string | undefined>) => requestApi<CampReport>("/api/reports/generate", json("POST", filters)),
  downloadReport: (id: string, format: "pdf" | "xlsx") => requestFile(`/api/reports/${encodeURIComponent(id)}/download?format=${format}`),
  dashboard: () => requestApi<{ camps: number; patients: number; newPatients: number; returningPatients: number; activeDoctors: number; volunteersAttended: number; volunteerHours: number; campsThisMonth: number }>("/api/dashboard/summary"),
};

export const authApi = {
  login: (email: string, password: string) => requestApi<{ message: string }>("/api/auth/login", json("POST", { email, password })),
  logout: () => requestApi<{ message: string }>("/api/auth/logout", json("POST")),
  session: () => requestApi<{ userId: string; name: string; email: string; role: "Admin" | "Volunteer" | "Patient" | "unknown"; permissions: string[] }>("/api/session"),
};

export type ApiCollection<T> = ApiResult<T[]>;
