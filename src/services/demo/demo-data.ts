import { approvedDoctorNames, campServiceOptions } from "@/data/masters";
import { villageMaster } from "@/data/villages";
import type { ApiResult, AttendanceAuditEntry, AttendanceRecord, Camp, CampReport, DailyReport, Doctor, HealthCentre, Patient, PatientImportHistory, PatientVisit, VillageLocation, Volunteer } from "@/types/domain";

const demo = <T extends object>(record: T) => {
  const annotate = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(annotate);
    if (!value || typeof value !== "object") return value;
    return { ...Object.fromEntries(Object.entries(value).map(([key, item]) => [key, annotate(item)])), dataSource: "demo" as const, isDemo: true as const };
  };
  return annotate(record) as T & { dataSource: "demo"; isDemo: true };
};
const doctorId = (name: string) => `demo-doctor-${name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
const place = (name: string) => villageMaster.find((item) => item.name === name)!;
const photo = "/demo-camp-placeholder.svg";

export interface DemoDatabase {
  camps: Camp[];
  reports: DailyReport[];
  patients: Patient[];
  visits: PatientVisit[];
  doctors: Doctor[];
  volunteers: Volunteer[];
  attendance: AttendanceRecord[];
  attendanceHistory: AttendanceAuditEntry[];
  villages: VillageLocation[];
  centres: HealthCentre[];
  campReports: CampReport[];
  patientImportHistory: PatientImportHistory[];
}

const centreRows: HealthCentre[] = [
  { id: "demo-centre-konaseema", name: "Demo Health Centre · Konaseema", city: "Amalapuram (synthetic demo region)", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", country: "India", villages: 6, camps: 3, patients: 45, doctors: 4, volunteers: 3, lastActivity: "2026-11-16", initials: "DK" },
  { id: "demo-centre-east-godavari", name: "Demo Health Centre · East Godavari", city: "Rajamahendravaram (synthetic demo region)", district: "East Godavari", state: "Andhra Pradesh", country: "India", villages: 5, camps: 3, patients: 51, doctors: 5, volunteers: 3, lastActivity: "2026-10-22", initials: "DE" },
  { id: "demo-centre-west-godavari", name: "Demo Health Centre · West Godavari", city: "Eluru (synthetic demo region)", district: "Eluru", state: "Andhra Pradesh", country: "India", villages: 3, camps: 2, patients: 28, doctors: 3, volunteers: 2, lastActivity: "2026-09-18", initials: "DW" },
  { id: "demo-centre-hyderabad", name: "Demo Health Centre · Hyderabad", city: "Hyderabad", district: "Hyderabad", state: "Telangana", country: "India", villages: 2, camps: 2, patients: 37, doctors: 4, volunteers: 2, lastActivity: "2026-11-18", initials: "DH" },
].map(demo);

const campSeedDetails: Array<Pick<Camp, "id" | "name" | "locationId" | "village" | "centreId" | "date" | "status" | "services" | "doctors" | "totalPatients" | "oldCases" | "newCases">> = [
  { id: "demo-camp-lolla-mar", name: "DEMO · Community Health Camp", locationId: place("Lolla").id, village: "Lolla", centreId: "demo-centre-konaseema", date: "2026-03-15", status: "Completed", services: ["Homeopathy", "BP Checkup", "Health Checkups"], doctors: [approvedDoctorNames[0], approvedDoctorNames[3]], totalPatients: 28, oldCases: 21, newCases: 7 },
  { id: "demo-camp-biccavolu-apr", name: "DEMO · Family Wellness Camp", locationId: place("Biccavolu").id, village: "Biccavolu", centreId: "demo-centre-east-godavari", date: "2026-04-12", status: "Completed", services: ["Ayurveda", "Yoga Therapy", "Counselling"], doctors: [approvedDoctorNames[1]], totalPatients: 33, oldCases: 24, newCases: 9 },
  { id: "demo-camp-perumallapuram-may", name: "DEMO · Community Wellness Camp", locationId: place("Perumallapuram").id, village: "Perumallapuram", centreId: "demo-centre-east-godavari", date: "2026-05-17", status: "Completed", services: ["Homeopathy", "Diabetes Checkup", "ECG"], doctors: [approvedDoctorNames[2], approvedDoctorNames[4]], totalPatients: 26, oldCases: 19, newCases: 7 },
  { id: "demo-camp-eluru-jun", name: "DEMO · Healthy Living Day", locationId: place("Eluru").id, village: "Eluru", centreId: "demo-centre-west-godavari", date: "2026-06-21", status: "Completed", services: ["Yoga Therapy", "Healthy Living Workshop"], doctors: [approvedDoctorNames[3]], totalPatients: 18, oldCases: 11, newCases: 7 },
  { id: "demo-camp-sandredu-jul", name: "DEMO · Community Health Camp", locationId: place("Sandredu").id, village: "Sandredu", centreId: "demo-centre-east-godavari", date: "2026-07-19", status: "Completed", services: ["Homeopathy", "BP Checkup", "Diabetes Checkup"], doctors: [approvedDoctorNames[5], approvedDoctorNames[6]], totalPatients: 41, oldCases: 32, newCases: 9 },
  { id: "demo-camp-hyderabad-aug", name: "DEMO · Urban Health Camp", locationId: place("Hyderabad").id, village: "Hyderabad", centreId: "demo-centre-hyderabad", date: "2026-08-23", status: "Completed", services: ["Health Checkups", "ECG", "Counselling"], doctors: [approvedDoctorNames[7]], totalPatients: 37, oldCases: 29, newCases: 8 },
  { id: "demo-camp-konkuduru-sep", name: "DEMO · Family Health Camp", locationId: place("Konkuduru").id, village: "Konkuduru", centreId: "demo-centre-east-godavari", date: "2026-09-20", status: "Completed", services: ["Ayurveda", "Marma Therapy", "Health Checkups"], doctors: [approvedDoctorNames[8], approvedDoctorNames[9]], totalPatients: 30, oldCases: 22, newCases: 8 },
  { id: "demo-camp-valluru-oct", name: "DEMO · Healthy Community Camp", locationId: place("Valluru").id, village: "Valluru", centreId: "demo-centre-konaseema", date: "2026-10-18", status: "Completed", services: ["Homeopathy", "Yoga Session", "BP Checkup"], doctors: [approvedDoctorNames[10]], totalPatients: 35, oldCases: 26, newCases: 9 },
  { id: "demo-camp-gangavaram-nov", name: "DEMO · Community Health Camp", locationId: place("Gangavaram").id, village: "Gangavaram", centreId: "demo-centre-konaseema", date: "2026-11-16", status: "Completed", services: ["Homeopathy", "Diabetes Checkup", "Counselling"], doctors: [approvedDoctorNames[0], approvedDoctorNames[5]], totalPatients: 42, oldCases: 31, newCases: 11 },
  { id: "demo-camp-ufh-dec", name: "DEMO · Preventive Health Camp", locationId: place("UFH Kothakota").id, village: "UFH Kothakota", centreId: "demo-centre-hyderabad", date: "2026-12-12", status: "Upcoming", services: ["Health Checkups", "Yoga Therapy"], doctors: [approvedDoctorNames[2]], totalPatients: 0, oldCases: 0, newCases: 0 },
  { id: "demo-camp-angara-dec", name: "DEMO · Healthy Living Programme", locationId: place("Angara").id, village: "Angara", centreId: "demo-centre-konaseema", date: "2026-12-20", status: "Planned", services: ["Healthy Living Workshop", "Yoga Session"], doctors: [approvedDoctorNames[4]], totalPatients: 0, oldCases: 0, newCases: 0 },
];

const knownCampVillages = new Set(campSeedDetails.map((seed) => seed.village));
const extraCampSeeds = villageMaster.filter((location) => !knownCampVillages.has(location.name)).map((location, index) => {
  const district = location.district ?? "";
  const centreId = /Konaseema/i.test(district) ? "demo-centre-konaseema" : /East Godavari|Kakinada/i.test(district) ? "demo-centre-east-godavari" : /Eluru|West Godavari/i.test(district) ? "demo-centre-west-godavari" : /Hyderabad/i.test(district) || location.state === "Telangana" ? "demo-centre-hyderabad" : ["demo-centre-konaseema", "demo-centre-east-godavari", "demo-centre-west-godavari", "demo-centre-hyderabad"][index % 4];
  const date = new Date(Date.UTC(2025, index % 18, 3 + (index * 3) % 25)).toISOString().slice(0, 10);
  const totalPatients = 16 + (index * 7) % 31;
  const newCases = 4 + index % 8;
  return { id: `demo-camp-${location.id}`, name: "DEMO · Community Health Camp", locationId: location.id, village: location.name, centreId, date, status: "Completed" as const, services: [campServiceOptions[index % campServiceOptions.length], campServiceOptions[(index + 4) % campServiceOptions.length]], doctors: [approvedDoctorNames[index % approvedDoctorNames.length], ...(index % 3 === 0 ? [approvedDoctorNames[(index + 5) % approvedDoctorNames.length]] : [])], totalPatients, oldCases: totalPatients - newCases, newCases };
});

const campSeeds: Camp[] = [...campSeedDetails, ...extraCampSeeds].map((seed, index) => {
  const location = place(seed.village);
  return demo<Camp>({
    ...seed,
    category: seed.services.includes("Yoga Session") || seed.services.includes("Yoga Therapy") ? "Yoga Camp" : "Medical Camp",
    district: location.district ?? "Demo district pending verification",
    mandal: location.mandal,
    state: location.state,
    country: location.country,
    latitude: null,
    longitude: null,
    venue: `Demo community venue ${index + 1} (synthetic)`,
    startTime: "09:00",
    endTime: "14:30",
    volunteers: 2 + index % 3,
    target: 50,
    participants: seed.totalPatients ?? 0,
    returningCases: seed.oldCases ?? 0,
    firstCaseSheetNumber: seed.totalPatients ? `DEMO-CS-${String(index * 40 + 1).padStart(3, "0")}` : null,
    lastCaseSheetNumber: seed.totalPatients ? `DEMO-CS-${String(index * 40 + (seed.totalPatients ?? 0)).padStart(3, "0")}` : null,
    assistantStaff: [{ name: `Demo Assistant ${String(index + 1).padStart(2, "0")} (Synthetic)`, role: "Assistant", checkIn: "09:00", checkOut: index === 4 ? "14:00" : "14:30" }],
    volunteerAttendees: [{ name: `Demo Volunteer ${String(index + 1).padStart(2, "0")} (Synthetic)`, role: "Volunteer", checkIn: "09:15", checkOut: "14:15" }],
    remarks: "DEMO scenario only. No actual camp activity is represented.",
    photoUrls: [photo],
    reportEvidenceUrls: [photo],
    description: "Synthetic scenario for testing camp entry, summaries and reports.",
  });
});

const patientSeeds: Array<Pick<Patient, "id" | "name" | "gender" | "age" | "patientType" | "village" | "mobile" | "email" | "fileNumber" | "caseSheet" | "healthProblems" | "healthCentreId" | "doctorId" | "treatmentStartDate" | "lastTreatmentDate" | "prescription" | "followUpDate">> = Array.from({ length: 18 }, (_, index) => {
  const camp = campSeeds[index % 9];
  const doctorName = camp.doctors[index % camp.doctors.length];
  return {
    id: `demo-patient-${String(index + 1).padStart(3, "0")}`,
    name: `Demo Patient ${String(index + 1).padStart(3, "0")} (Synthetic)`,
    gender: ["Female", "Male", "Other"][index % 3],
    age: 20 + (index * 7) % 61,
    patientType: index < 11 ? "new" as const : "returning" as const,
    village: camp.village,
    mobile: `900000${String(index + 1).padStart(4, "0")}`,
    email: `demo.patient.${index + 1}@example.invalid`,
    fileNumber: `DEMO-F-${String(index + 1).padStart(4, "0")}`,
    caseSheet: `DEMO-CS-${String(index + 1).padStart(4, "0")}`,
    healthProblems: [["BP (synthetic)", "Joint pains (synthetic)", "Acidity (synthetic)"][index % 3]],
    healthCentreId: camp.centreId,
    doctorId: doctorId(doctorName),
    treatmentStartDate: camp.date,
    lastTreatmentDate: camp.date,
    prescription: "Synthetic placeholder; not medical advice or a real prescription.",
    followUpDate: "2026-12-15",
  };
}).map((patient, index) => demo<Patient>({
  ...patient,
  fatherOrSpouseName: `Demo Relative ${String(index + 1).padStart(2, "0")} (Synthetic)`,
  townCity: "Demo town",
  previousMedicalHistory: "Synthetic history example only.",
  currentHealthCondition: "Synthetic demonstration entry.",
  profession: ["Teacher (synthetic)", "Farmer (synthetic)", "Shop assistant (synthetic)"][index % 3],
  dietHabits: "Vegetarian (synthetic example)",
  bp: index % 2 ? "Normal (synthetic)" : "Review needed (synthetic)",
  diabetes: index % 4 === 0 ? "Yes (synthetic)" : "No (synthetic)",
  createdAt: "2026-10-01T09:00:00.000Z",
}));

const reportRows: DailyReport[] = campSeeds.filter((camp) => camp.status === "Completed").map((camp, index) => demo<DailyReport>({
  id: `demo-report-${camp.id.replace("demo-camp-", "")}`,
  campId: camp.id,
  campName: camp.name,
  venue: `Demo community venue ${index + 1} (synthetic)`,
  centreId: camp.centreId,
  locationId: camp.locationId,
  village: camp.village,
  date: camp.date,
  services: camp.services,
  newCases: camp.newCases ?? 0,
  returningCases: camp.oldCases ?? 0,
  lastCaseSheet: `DEMO-CS-${String((index + 1) * 40).padStart(3, "0")}`,
  doctors: camp.doctors,
  staff: `Demo Assistant ${String(index + 1).padStart(2, "0")} (Synthetic)`,
  volunteers: [`Demo Volunteer ${String(index + 1).padStart(2, "0")} (Synthetic)`],
  startTime: "09:00",
  endTime: "14:30",
  status: "Submitted",
  photos: [photo],
}));

const volunteerRows: Volunteer[] = Array.from({ length: 8 }, (_, index) => demo<Volunteer>({
  id: `demo-volunteer-${String(index + 1).padStart(2, "0")}`,
  name: `Demo Volunteer ${String(index + 1).padStart(2, "0")} (Synthetic)`,
  initials: `D${String(index + 1).padStart(2, "0")}`,
  role: index % 2 ? "Community volunteer (synthetic)" : "Programme support (synthetic)",
  centreId: centreRows[index % centreRows.length].id,
  camps: 1 + index % 4,
  hours: 4.5 + index % 4,
  status: index === 7 ? "On leave" : "Active",
}));

const attendanceRows: AttendanceRecord[] = campSeeds.filter((camp) => camp.status === "Completed").flatMap((camp, index) => {
  const day = `${camp.date}T`;
  const doctor = camp.doctors[0];
  const assistantName = `Demo Assistant ${String(index + 1).padStart(2, "0")} (Synthetic)`;
  const volunteerName = `Demo Volunteer ${String(index + 1).padStart(2, "0")} (Synthetic)`;
  return [
    demo<AttendanceRecord>({ id: `demo-attendance-${index + 1}-doctor`, campId: camp.id, personId: doctorId(doctor), personName: doctor, role: "Doctor", checkInAt: new Date(`${day}09:00:00+05:30`).toISOString(), checkOutAt: new Date(`${day}14:30:00+05:30`).toISOString(), totalHours: 5.5, method: "manual", status: "present" }),
    demo<AttendanceRecord>({ id: `demo-attendance-${index + 1}-assistant`, campId: camp.id, personName: assistantName, role: "Assistant", checkInAt: new Date(`${day}09:05:00+05:30`).toISOString(), checkOutAt: index === 4 ? null : new Date(`${day}14:00:00+05:30`).toISOString(), totalHours: index === 4 ? null : 4.92, method: "qr", status: index === 4 ? "checked_in" : "present" }),
    demo<AttendanceRecord>({ id: `demo-attendance-${index + 1}-volunteer`, campId: camp.id, personId: `demo-volunteer-${String(index + 1).padStart(2, "0")}`, personName: volunteerName, role: "Volunteer", checkInAt: new Date(`${day}09:15:00+05:30`).toISOString(), checkOutAt: new Date(`${day}14:15:00+05:30`).toISOString(), totalHours: 5, method: "qr", status: "present" }),
  ];
}).map((row) => row);

const visits: PatientVisit[] = patientSeeds.map((patient, index) => {
  const camp = campSeeds[index % 9];
  return demo<PatientVisit>({ id: `demo-visit-${String(index + 1).padStart(3, "0")}`, patientId: patient.id, campId: camp.id, date: camp.date, doctorId: patient.doctorId, healthCentreId: patient.healthCentreId, caseSheetNumber: patient.caseSheet, diagnosis: ["Synthetic demo condition"], prescription: "Synthetic example only.", followUpDate: "2026-12-15", createdAt: `${camp.date}T11:00:00+05:30` });
});

const doctorRows: Doctor[] = approvedDoctorNames.map((name, index) => demo<Doctor>({ id: doctorId(name), name, phone: null, email: null, qualification: null, specialisation: null, profilePhotoUrl: null, healthCentreIds: centreRows.filter((_, centreIndex) => (index + centreIndex) % 3 !== 0).map((centre) => centre.id), active: true, createdAt: "2026-01-01T00:00:00.000Z" }));

const attendanceHistory: AttendanceAuditEntry[] = [demo<AttendanceAuditEntry>({ id: "demo-attendance-audit-1", attendanceId: "demo-attendance-5-assistant", actorName: "Demo Administrator (Synthetic)", action: "Manual entry", reason: "Synthetic example of an audited time correction.", changedAt: "2026-07-20T10:00:00.000Z", previousCheckInAt: null, previousCheckOutAt: null, newCheckInAt: "2026-07-19T03:35:00.000Z", newCheckOutAt: "2026-07-19T08:00:00.000Z" })];

export function createSeedDemoDatabase(): DemoDatabase {
  const villages = villageMaster.map((location, index) => demo<VillageLocation>({
    ...location,
    healthCentreId: campSeeds.find((camp) => camp.locationId === location.id)?.centreId ?? null,
    source: location.source ?? "Manavata supplied village reference; no additional coordinates assigned",
  }));
  const centres = centreRows.map((centre) => {
    const linkedCamps = campSeeds.filter((camp) => camp.centreId === centre.id && camp.status !== "Cancelled");
    const linkedVolunteers = volunteerRows.filter((volunteer) => volunteer.centreId === centre.id);
    return demo<HealthCentre>({ ...centre, villages: new Set(villages.filter((item) => item.healthCentreId === centre.id).map((item) => item.id)).size, camps: linkedCamps.length, patients: linkedCamps.reduce((sum, camp) => sum + (camp.totalPatients ?? camp.participants), 0), doctors: new Set(linkedCamps.flatMap((camp) => camp.doctors)).size, volunteers: linkedVolunteers.length });
  });
  return {
    camps: structuredClone(campSeeds), reports: structuredClone(reportRows), patients: structuredClone(patientSeeds), visits: structuredClone(visits),
    doctors: structuredClone(doctorRows), volunteers: structuredClone(volunteerRows), attendance: structuredClone(attendanceRows),
    attendanceHistory: structuredClone(attendanceHistory), villages, centres, campReports: [
      demo<CampReport>({ id: "demo-analytics-monthly-2026", type: "monthly", generatedAt: "2026-11-20T10:00:00.000Z", title: "DEMO · Monthly camp summary · 2026" }),
      demo<CampReport>({ id: "demo-analytics-village-2026", type: "village", generatedAt: "2026-11-20T10:05:00.000Z", title: "DEMO · Village coverage report · 2026" }),
      demo<CampReport>({ id: "demo-analytics-patient-2026", type: "patient_statistics", generatedAt: "2026-11-20T10:10:00.000Z", title: "DEMO · Patient statistics · 2026" }),
    ], patientImportHistory: [],
  };
}

export function createEmptyDemoDatabase(): DemoDatabase {
  return { camps: [], reports: [], patients: [], visits: [], doctors: structuredClone(doctorRows), volunteers: [], attendance: [], attendanceHistory: [], villages: villageMaster.map((item) => demo(item)), centres: [], campReports: [], patientImportHistory: [] };
}

export function result<T>(data: T[]): ApiResult<T[]> { return { data, total: data.length }; }

export function getDemoDashboard(database: DemoDatabase) {
  const completed = database.camps.filter((camp) => camp.status === "Completed" || camp.status === "Ongoing");
  const month = new Date().toISOString().slice(0, 7);
  const patients = database.patients.length;
  const newPatients = database.patients.filter((patient) => patient.patientType === "new").length;
  const returningPatients = database.patients.filter((patient) => patient.patientType === "returning").length;
  const volunteerHours = database.attendance.filter((row) => row.role === "Volunteer").reduce((sum, row) => sum + (row.totalHours ?? 0), 0);
  return { camps: completed.length, patients, newPatients, returningPatients, activeDoctors: database.doctors.filter((doctor) => doctor.active).length, volunteersAttended: new Set(database.attendance.filter((row) => row.role === "Volunteer").map((row) => row.personId ?? row.personName)).size, volunteerHours, campsThisMonth: database.camps.filter((camp) => camp.date.startsWith(month) && camp.status !== "Cancelled").length };
}
