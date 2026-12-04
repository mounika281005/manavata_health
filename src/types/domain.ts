export type CampCategory = "Medical Camp" | "Yoga Camp" | "Healthy Living" | "Health Awareness" | "Holistic Wellness";
export type CampStatus = "Planned" | "Upcoming" | "Ongoing" | "Completed" | "Cancelled";
export type DataSource = "demo" | "live";
export interface RecordMetadata { dataSource: DataSource; isDemo: boolean; }
export type DemoRecord<T> = T & RecordMetadata;

export interface HealthCentre extends Partial<RecordMetadata> {
  id: string;
  name: string;
  city: string;
  district: string;
  state: string;
  country: string;
  villages: number;
  camps: number;
  patients: number;
  doctors: number;
  volunteers: number;
  lastActivity: string;
  initials: string;
}

export type LocationVerificationStatus = "verified" | "provisional" | "needs_verification";

export interface CoordinateAuditEntry extends Partial<RecordMetadata> {
  changedAt: string;
  actor: string;
  previousLatitude: number | null;
  previousLongitude: number | null;
  newLatitude: number | null;
  newLongitude: number | null;
  note?: string;
}

export interface VillageLocation extends Partial<RecordMetadata> {
  id: string;
  name: string;
  aliases: string[];
  mandal: string | null;
  healthCentreId: string | null;
  district: string | null;
  state: string;
  country: string;
  pinCode: string | null;
  latitude: number | null;
  longitude: number | null;
  googleMapsUrl: string | null;
  verificationStatus: LocationVerificationStatus;
  source: string | null;
  createdAt?: string;
  updatedAt?: string;
  coordinateAudit?: CoordinateAuditEntry[];
  coordinateChangeNote?: string;
    coordinatesChecked?: boolean;
}

// The existing village master is now the single location master.
export type Village = VillageLocation;

export interface Camp extends Partial<RecordMetadata> {
  id: string;
  name: string;
  category: CampCategory;
  centreId: string;
  locationId?: string | null;
  village: string;
  district: string;
  mandal?: string | null;
  state: string;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  venue?: string;
  date: string;
  startTime: string;
  endTime: string;
  services: string[];
  doctors: string[];
  volunteers: number;
  target: number;
  participants: number;
  newCases?: number;
  returningCases?: number;
  totalPatients?: number;
  oldCases?: number;
  firstCaseSheetNumber?: string | null;
  lastCaseSheetNumber?: string | null;
  assistantStaff?: CampAttendee[];
  volunteerAttendees?: CampAttendee[];
  remarks?: string | null;
  photoUrls?: string[];
  reportEvidenceUrls?: string[];
  caseCountOverrideReason?: string | null;
  description: string;
  status: CampStatus;
}

export interface CampAttendee extends Partial<RecordMetadata> {
  personId?: string | null;
  name: string;
  role: "Doctor" | "Assistant" | "Staff" | "Volunteer";
  checkIn?: string | null;
  checkOut?: string | null;
}

export interface Patient extends Partial<RecordMetadata> {
  id: string;
  name: string;
  fatherOrSpouseName?: string | null;
  gender?: string | null;
  age?: number | null;
  patientType?: "new" | "returning";
  village?: string | null;
  villageId?: string | null;
  townCity?: string | null;
  mobile?: string | null;
  email?: string | null;
  healthProblems?: string[];
  bp?: string | null;
  asthma?: string | null;
  arthritis?: string | null;
  cancer?: string | null;
  diabetes?: string | null;
  backPain?: string | null;
  spondylosis?: string | null;
  thyroid?: string | null;
  pcod?: string | null;
  jointPains?: string | null;
  anxiety?: string | null;
  depression?: string | null;
  autoimmuneProblems?: string | null;
  gastritis?: string | null;
  acidity?: string | null;
  constipation?: string | null;
  insomnia?: string | null;
  kidneyStones?: string | null;
  kidneyFailure?: string | null;
  liverProblems?: string | null;
  otherHealthProblems?: string | null;
  previousMedicalHistory?: string | null;
  previousSurgeries?: string | null;
  currentHealthCondition?: string | null;
  appetite?: string | null;
  sleep?: string | null;
  digestion?: string | null;
  motion?: string | null;
  urine?: string | null;
  regularMedicines?: string | null;
  allergies?: string | null;
  habits?: string | null;
  diet?: string | null;
  profession?: string | null;
  smoking?: string | null;
  alcohol?: string | null;
  tobacco?: string | null;
  panGutkha?: string | null;
  otherDrugs?: string | null;
  teaCoffeeHabits?: string | null;
  dietHabits?: string | null;
  fileNumber?: string | null;
  caseSheet?: string | null;
  healthCentreId?: string | null;
  doctorId?: string | null;
  treatmentStartDate?: string | null;
  lastTreatmentDate?: string | null;
  prescription?: string | null;
  followUpDate?: string | null;
  remarks?: string | null;
  createdAt?: string;
}

export interface PatientVisit extends Partial<RecordMetadata> {
  id: string;
  patientId: string;
  campId?: string | null;
  date: string;
  doctorId?: string | null;
  healthCentreId?: string | null;
  caseSheetNumber?: string | null;
  diagnosis?: string[];
  prescription?: string | null;
  followUpDate?: string | null;
  createdAt?: string;
}

export interface DailyReport extends Partial<RecordMetadata> {
  id: string;
  campId?: string | null;
  campName?: string | null;
  venue?: string | null;
  centreId: string;
  locationId?: string | null;
  village: string;
  date: string;
  services: string[];
  newCases: number;
  returningCases: number;
  lastCaseSheet: string;
  doctors: string[];
  staff: string;
  volunteers: string[];
  startTime: string;
  endTime: string;
  status: "Submitted" | "Draft" | "Pending";
  photos: string[];
}

export interface SavedDailyCampEntry {
  camp: Camp;
  report: DailyReport;
}

export interface Doctor extends Partial<RecordMetadata> {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  qualification?: string | null;
  specialisation?: string | null;
  profilePhotoUrl?: string | null;
  services?: string[];
  healthCentreIds?: string[];
  active?: boolean | null;
  createdAt?: string;
}

export interface Volunteer extends Partial<RecordMetadata> {
  id: string;
  name: string;
  initials: string;
  role: string;
  centreId: string;
  camps: number;
  hours: number;
  status: "Active" | "On leave";
}

export interface ApiResult<T> {
  data: T;
  total: number;
}

export interface AttendanceRecord extends Partial<RecordMetadata> {
  id: string;
  campId: string;
  personId?: string | null;
  personName: string;
  role: "Doctor" | "Assistant" | "Staff" | "Volunteer";
  checkInAt: string | null;
  checkOutAt: string | null;
  totalHours: number | null;
  method: "manual" | "qr";
  status: "present" | "checked_in" | "absent" | "excused";
}

export interface AttendanceAuditEntry extends Partial<RecordMetadata> {
  id: string;
  attendanceId: string;
  actorName: string;
  action: string;
  reason: string | null;
  changedAt: string;
  previousCheckInAt: string | null;
  previousCheckOutAt: string | null;
  newCheckInAt: string | null;
  newCheckOutAt: string | null;
}

export interface CampReport extends Partial<RecordMetadata> {
  id: string;
  type: string;
  generatedAt: string;
  title: string;
  campId?: string;
  downloadUrl?: string;
}

export interface PatientImportRowResult extends Partial<RecordMetadata> {
  rowNumber: number;
  status: "imported" | "updated" | "skipped" | "failed";
  message: string;
  patientId?: string;
}

export interface PatientImportHistory extends RecordMetadata {
  id: string;
  uploadedAt: string;
  filename: string;
  importedBy: string;
  totalRecords: number;
  successfulRecords: number;
  failedRecords: number;
  skippedRecords: number;
  updatedRecords: number;
  results: PatientImportRowResult[];
}

export interface HealthService {
  getCentres(): Promise<ApiResult<HealthCentre[]>>;
  getCamps(): Promise<ApiResult<Camp[]>>;
  getPatients(): Promise<ApiResult<Patient[]>>;
  getDailyReports(): Promise<ApiResult<DailyReport[]>>;
  getDoctors(): Promise<ApiResult<Doctor[]>>;
  getVolunteers(): Promise<ApiResult<Volunteer[]>>;
  getAttendance(campId?: string): Promise<ApiResult<AttendanceRecord[]>>;
  getCampReports(): Promise<ApiResult<CampReport[]>>;
}

export interface VillageService {
  getVillages(): Promise<ApiResult<Village[]>>;
}
