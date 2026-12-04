import type { Doctor, HealthCentre, Patient, VillageLocation } from "@/types/domain";

export type PatientImportField = "id" | "name" | "fatherOrSpouseName" | "gender" | "age" | "village" | "townCity" | "mobile" | "email" | "healthProblems" | "bp" | "asthma" | "arthritis" | "cancer" | "diabetes" | "backPain" | "spondylosis" | "thyroid" | "pcod" | "jointPains" | "anxiety" | "depression" | "autoimmuneProblems" | "gastritis" | "acidity" | "constipation" | "insomnia" | "kidneyStones" | "kidneyFailure" | "liverProblems" | "otherHealthProblems" | "previousSurgeries" | "profession" | "previousMedicalHistory" | "smoking" | "alcohol" | "tobacco" | "panGutkha" | "otherDrugs" | "teaCoffeeHabits" | "dietHabits" | "fileNumber" | "caseSheet" | "healthCentreId" | "doctorId" | "treatmentStartDate" | "lastTreatmentDate" | "prescription";

export const patientImportFields: Array<{ field: PatientImportField; label: string; required?: boolean; type?: "date" | "number" }> = [
  { field: "id", label: "Patient ID" }, { field: "name", label: "Patient Name", required: true }, { field: "fatherOrSpouseName", label: "Father/Spouse Name" },
  { field: "gender", label: "Gender" }, { field: "age", label: "Age", type: "number" }, { field: "village", label: "Village" }, { field: "townCity", label: "Town/City" }, { field: "mobile", label: "Mobile Number" }, { field: "email", label: "Email" },
  { field: "healthProblems", label: "Health Problems" }, { field: "bp", label: "BP" }, { field: "asthma", label: "Asthma" }, { field: "arthritis", label: "Arthritis" }, { field: "cancer", label: "Cancer" }, { field: "diabetes", label: "Diabetes" }, { field: "backPain", label: "Back Pain" }, { field: "spondylosis", label: "Spondylosis" }, { field: "thyroid", label: "Thyroid" }, { field: "pcod", label: "PCOD" }, { field: "jointPains", label: "Joint Pains" }, { field: "anxiety", label: "Anxiety" }, { field: "depression", label: "Depression" }, { field: "autoimmuneProblems", label: "Autoimmune Problems" }, { field: "gastritis", label: "Gastritis" }, { field: "acidity", label: "Acidity" }, { field: "constipation", label: "Constipation" }, { field: "insomnia", label: "Insomnia" }, { field: "kidneyStones", label: "Kidney Stones" }, { field: "kidneyFailure", label: "Kidney Failure" }, { field: "liverProblems", label: "Liver Problems" }, { field: "otherHealthProblems", label: "Other Health Problems" },
  { field: "previousSurgeries", label: "Previous Surgeries" }, { field: "profession", label: "Profession" }, { field: "previousMedicalHistory", label: "Medical History" }, { field: "smoking", label: "Smoking" }, { field: "alcohol", label: "Alcohol" }, { field: "tobacco", label: "Tobacco" }, { field: "panGutkha", label: "Pan/Gutkha" }, { field: "otherDrugs", label: "Other Drugs" }, { field: "teaCoffeeHabits", label: "Tea/Coffee Habits" }, { field: "dietHabits", label: "Diet Habits" },
  { field: "fileNumber", label: "File Number" }, { field: "caseSheet", label: "Case Sheet Number" }, { field: "healthCentreId", label: "Centre" }, { field: "doctorId", label: "Doctor" }, { field: "treatmentStartDate", label: "Treatment Start Date", type: "date" }, { field: "lastTreatmentDate", label: "Last Treatment Date", type: "date" }, { field: "prescription", label: "Prescription" },
];

export type PatientImportMapping = Partial<Record<PatientImportField, number | null>>;
export interface PatientImportRow {
  rowNumber: number;
  rawValues: Record<PatientImportField, string>;
  patient: Partial<Patient>;
  errors: string[];
  warnings: string[];
  possibleDuplicates: Patient[];
  duplicatePatientId?: string;
  strongDuplicate?: boolean;
  inFileDuplicateRow?: number;
  action: "import" | "skip" | "update" | "new";
  templateExample?: boolean;
}

const normalizeHeader = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
const headerAliases: Record<string, PatientImportField> = {
  patientid: "id", patientnumber: "id", patientname: "name", name: "name", fathername: "fatherOrSpouseName", spousename: "fatherOrSpouseName", fatherspousename: "fatherOrSpouseName", fatherorspousename: "fatherOrSpouseName", fatherorhousename: "fatherOrSpouseName", age: "age", village: "village", villagecity: "village", town: "townCity", city: "townCity", towncity: "townCity", mobile: "mobile", mobilenumber: "mobile", phone: "mobile", phonenumber: "mobile", email: "email", gender: "gender", file: "fileNumber", filenumber: "fileNumber", casesheet: "caseSheet", casesheetnumber: "caseSheet", centre: "healthCentreId", center: "healthCentreId", healthcentre: "healthCentreId", healthcenter: "healthCentreId", doctor: "doctorId", doctorname: "doctorId", medicalhistory: "previousMedicalHistory", previousmedicalhistory: "previousMedicalHistory", previoussurgeries: "previousSurgeries", healthproblems: "healthProblems", healthproblem: "healthProblems", bp: "bp", asthma: "asthma", arthritis: "arthritis", cancer: "cancer", diabetes: "diabetes", backpain: "backPain", spondylosis: "spondylosis", thyroid: "thyroid", pcod: "pcod", jointpains: "jointPains", anxiety: "anxiety", depression: "depression", autoimmuneproblems: "autoimmuneProblems", gastritis: "gastritis", acidity: "acidity", constipation: "constipation", insomnia: "insomnia", kidneystones: "kidneyStones", kidneyfailure: "kidneyFailure", liverproblems: "liverProblems", otherhealthproblems: "otherHealthProblems", profession: "profession", smoking: "smoking", alcohol: "alcohol", tobacco: "tobacco", pangutkha: "panGutkha", otherdrugs: "otherDrugs", teacoffeehabits: "teaCoffeeHabits", diethabits: "dietHabits", treatmentstartdate: "treatmentStartDate", lasttreatmentdate: "lastTreatmentDate", prescription: "prescription",
};

export function autoMapPatientColumns(headers: string[]): PatientImportMapping {
  const mapping: PatientImportMapping = {};
  headers.forEach((header, index) => {
    const field = headerAliases[normalizeHeader(header)];
    if (field && mapping[field] === undefined) mapping[field] = index;
  });
  return mapping;
}

export function mappedValues(row: string[], mapping: PatientImportMapping): Record<PatientImportField, string> {
  const values = {} as Record<PatientImportField, string>;
  patientImportFields.forEach(({ field }) => { const index = mapping[field]; values[field] = index === undefined || index === null ? "" : (row[index] ?? "").trim(); });
  return values;
}

function parseDate(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial < 1 || serial > 100_000) return null;
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(serial * 86_400_000));
    return date.toISOString().slice(0, 10);
  }
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) {
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]) ? date.toISOString().slice(0, 10) : null;
  }
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (match) {
    const year = Number(match[3]) < 100 ? 2000 + Number(match[3]) : Number(match[3]);
    const day = Number(match[1]); const month = Number(match[2]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
  }
  return null;
}

function canonicalVillage(value: string, villages: VillageLocation[]): VillageLocation | undefined {
  const normalized = normalizeHeader(value);
  return villages.find((village) => [village.name, ...village.aliases].some((name) => normalizeHeader(name) === normalized));
}

type MatchIndex = { byId: Map<string, Patient>; byFile: Map<string, Patient>; byCase: Map<string, Patient>; byMobile: Map<string, Patient[]>; byPerson: Map<string, Patient[]> };

function indexPatients(existing: Patient[]): MatchIndex {
  const index: MatchIndex = { byId: new Map(), byFile: new Map(), byCase: new Map(), byMobile: new Map(), byPerson: new Map() };
  const add = (map: Map<string, Patient[]>, key: string, patient: Patient) => { if (key) map.set(key, [...(map.get(key) ?? []), patient]); };
  existing.forEach((patient) => {
    index.byId.set(patient.id.toLocaleLowerCase(), patient);
    if (patient.fileNumber) index.byFile.set(patient.fileNumber.toLocaleLowerCase(), patient);
    if (patient.caseSheet) index.byCase.set(patient.caseSheet.toLocaleLowerCase(), patient);
    const mobile = (patient.mobile ?? "").replace(/\D/g, "");
    if (mobile.length >= 7) add(index.byMobile, mobile, patient);
    if (patient.name && patient.age !== undefined && patient.village) add(index.byPerson, `${patient.name.trim().toLocaleLowerCase()}|${patient.age}|${normalizeHeader(patient.village)}`, patient);
  });
  return index;
}

function findMatches(patient: Partial<Patient>, index: MatchIndex): Patient[] {
  const mobile = (patient.mobile ?? "").replace(/\D/g, "");
  const matches = new Map<string, Patient>();
  const add = (record?: Patient) => { if (record) matches.set(record.id, record); };
  if (patient.id) add(index.byId.get(patient.id.toLocaleLowerCase()));
  if (patient.fileNumber) add(index.byFile.get(patient.fileNumber.toLocaleLowerCase()));
  if (patient.caseSheet) add(index.byCase.get(patient.caseSheet.toLocaleLowerCase()));
  if (mobile.length >= 7) (index.byMobile.get(mobile) ?? []).forEach(add);
  if (patient.name && patient.age !== undefined && patient.village) (index.byPerson.get(`${patient.name.trim().toLocaleLowerCase()}|${patient.age}|${normalizeHeader(patient.village)}`) ?? []).forEach(add);
  return [...matches.values()];
}

export function validatePatientValues(rowNumber: number, rawValues: Record<PatientImportField, string>, existing: Patient[], villages: VillageLocation[], centres: HealthCentre[], doctors: Doctor[], duplicateKeys: Set<string> = new Set(), matchIndex: MatchIndex = indexPatients(existing)): PatientImportRow {
  const errors: string[] = []; const warnings: string[] = [];
  const trimmed = Object.fromEntries(patientImportFields.map(({ field }) => [field, (rawValues[field] ?? "").trim()])) as Record<PatientImportField, string>;
  if (trimmed.name.toLocaleUpperCase().startsWith("SYNTHETIC EXAMPLE")) return { rowNumber, rawValues: trimmed, patient: {}, errors: [], warnings: ["Template example row; it will not be imported."], possibleDuplicates: [], action: "skip", templateExample: true };
  if (!trimmed.name) errors.push("Patient name is required.");
  if (trimmed.mobile) { const digits = trimmed.mobile.replace(/\D/g, ""); if (digits.length < 7 || digits.length > 15) errors.push("Mobile number must contain 7 to 15 digits."); }
  if (trimmed.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed.email)) errors.push("Email address is invalid.");
  let gender: string | null = trimmed.gender || null;
  if (gender) {
    const normalized = gender.toLocaleLowerCase();
    if (["m", "male"].includes(normalized)) gender = "Male";
    else if (["f", "female"].includes(normalized)) gender = "Female";
    else if (["other", "non-binary", "nonbinary"].includes(normalized)) gender = "Other";
    else errors.push("Gender must be Male, Female, or Other.");
  }
  let age: number | null = null;
  if (trimmed.age) { age = Number(trimmed.age); if (!Number.isInteger(age) || age < 0 || age > 130) errors.push("Age must be a whole number from 0 to 130."); }
  const dates: Partial<Record<"treatmentStartDate" | "lastTreatmentDate", string | null>> = {};
  (["treatmentStartDate", "lastTreatmentDate"] as const).forEach((field) => {
    if (trimmed[field]) { const date = parseDate(trimmed[field]); if (!date) errors.push(`${field === "treatmentStartDate" ? "Treatment start date" : "Last treatment date"} is invalid; use YYYY-MM-DD, D/M/YYYY, or an Excel date.`); else dates[field] = date; }
  });
  const village = trimmed.village ? canonicalVillage(trimmed.village, villages) : undefined;
  if (trimmed.village && !village) errors.push(`Village “${trimmed.village}” is not in the approved village master. Correct it before import.`);
  const centreValue = trimmed.healthCentreId;
  const centre = centreValue ? centres.find((item) => item.id.toLocaleLowerCase() === centreValue.toLocaleLowerCase() || item.name.toLocaleLowerCase() === centreValue.toLocaleLowerCase()) : undefined;
  if (centreValue && !centre) warnings.push(`Centre “${centreValue}” does not match a known health centre.`);
  const doctorValue = trimmed.doctorId;
  const doctor = doctorValue ? doctors.find((item) => item.id.toLocaleLowerCase() === doctorValue.toLocaleLowerCase() || item.name.toLocaleLowerCase() === doctorValue.toLocaleLowerCase()) : undefined;
  if (doctorValue && !doctor) warnings.push(`Doctor “${doctorValue}” does not match a doctor master record.`);
  const patient: Partial<Patient> = {
    id: trimmed.id || undefined, name: trimmed.name, fatherOrSpouseName: trimmed.fatherOrSpouseName || null,
    gender, age, village: village?.name ?? (trimmed.village || null), villageId: village?.id ?? null, townCity: trimmed.townCity || null,
    mobile: trimmed.mobile || null, email: trimmed.email || null,
    healthProblems: trimmed.healthProblems ? trimmed.healthProblems.split(/[;,|]/).map((value) => value.trim()).filter(Boolean) : [],
    bp: trimmed.bp || null, asthma: trimmed.asthma || null, arthritis: trimmed.arthritis || null, cancer: trimmed.cancer || null, diabetes: trimmed.diabetes || null, backPain: trimmed.backPain || null, spondylosis: trimmed.spondylosis || null, thyroid: trimmed.thyroid || null, pcod: trimmed.pcod || null, jointPains: trimmed.jointPains || null, anxiety: trimmed.anxiety || null, depression: trimmed.depression || null, autoimmuneProblems: trimmed.autoimmuneProblems || null, gastritis: trimmed.gastritis || null, acidity: trimmed.acidity || null, constipation: trimmed.constipation || null, insomnia: trimmed.insomnia || null, kidneyStones: trimmed.kidneyStones || null, kidneyFailure: trimmed.kidneyFailure || null, liverProblems: trimmed.liverProblems || null, otherHealthProblems: trimmed.otherHealthProblems || null,
    previousSurgeries: trimmed.previousSurgeries || null, profession: trimmed.profession || null, previousMedicalHistory: trimmed.previousMedicalHistory || null, smoking: trimmed.smoking || null, alcohol: trimmed.alcohol || null, tobacco: trimmed.tobacco || null, panGutkha: trimmed.panGutkha || null, otherDrugs: trimmed.otherDrugs || null, teaCoffeeHabits: trimmed.teaCoffeeHabits || null, dietHabits: trimmed.dietHabits || null,
    fileNumber: trimmed.fileNumber || null, caseSheet: trimmed.caseSheet || null, healthCentreId: centre?.id ?? null, doctorId: doctor?.id ?? null,
    treatmentStartDate: dates.treatmentStartDate ?? null, lastTreatmentDate: dates.lastTreatmentDate ?? null, prescription: trimmed.prescription || null,
  };
  const keyChecks: Array<[keyof Patient, string]> = [["id", patient.id ?? ""], ["fileNumber", patient.fileNumber ?? ""], ["caseSheet", patient.caseSheet ?? ""]];
  keyChecks.forEach(([field, value]) => { if (value) { const key = `${field}:${value.toLocaleLowerCase()}`; if (duplicateKeys.has(key)) errors.push(`Duplicate ${field === "id" ? "patient ID" : field === "fileNumber" ? "file number" : "case sheet number"} within the uploaded file.`); else duplicateKeys.add(key); } });
  const possibleDuplicates = findMatches(patient, matchIndex);
  // A matching mobile or name/age/village is a possible match that an admin
  // may explicitly confirm as a new person. Existing identifiers stay blocked.
  const strongDuplicate = possibleDuplicates.some((record) => keyChecks.some(([field, value]) => value && String(record[field] ?? "").toLocaleLowerCase() === value.toLocaleLowerCase()));
  if (errors.length) return { rowNumber, rawValues: trimmed, patient, errors, warnings, possibleDuplicates, duplicatePatientId: possibleDuplicates[0]?.id, strongDuplicate, action: "skip" };
  return { rowNumber, rawValues: trimmed, patient, errors, warnings, possibleDuplicates, duplicatePatientId: possibleDuplicates[0]?.id, strongDuplicate, action: possibleDuplicates.length ? "skip" : "import", templateExample: false };
}

export function validatePatientValueRows(values: Array<{ rowNumber: number; rawValues: Record<PatientImportField, string> }>, existing: Patient[], villages: VillageLocation[], centres: HealthCentre[], doctors: Doctor[]): PatientImportRow[] {
  const duplicateKeys = new Set<string>();
  const matchIndex = indexPatients(existing);
  const processed: PatientImportRow[] = [];
  const inFileDuplicateKeys = new Map<string, number>();
  values.forEach(({ rowNumber, rawValues }) => {
    const current = validatePatientValues(rowNumber, rawValues, existing, villages, centres, doctors, duplicateKeys, matchIndex);
    if (!current.templateExample && !current.errors.length) {
      const mobile = (current.patient.mobile ?? "").replace(/\D/g, "");
      const personKey = current.patient.name && current.patient.age !== undefined && current.patient.village ? `${current.patient.name.trim().toLocaleLowerCase()}|${current.patient.age}|${normalizeHeader(current.patient.village)}` : "";
      const prior = (mobile.length >= 7 ? inFileDuplicateKeys.get(`mobile:${mobile}`) : undefined) ?? (personKey ? inFileDuplicateKeys.get(`person:${personKey}`) : undefined);
      if (prior) { current.inFileDuplicateRow = prior; current.warnings.push(`Possible duplicate of uploaded row ${prior}; review or skip one of the rows.`); current.action = "skip"; }
      if (mobile.length >= 7 && !inFileDuplicateKeys.has(`mobile:${mobile}`)) inFileDuplicateKeys.set(`mobile:${mobile}`, rowNumber);
      if (personKey && !inFileDuplicateKeys.has(`person:${personKey}`)) inFileDuplicateKeys.set(`person:${personKey}`, rowNumber);
    }
    processed.push(current);
  });
  return processed;
}

export function validateMappedRows(dataRows: string[][], mapping: PatientImportMapping, existing: Patient[], villages: VillageLocation[], centres: HealthCentre[], doctors: Doctor[]): PatientImportRow[] {
  return validatePatientValueRows(dataRows.map((row, index) => ({ rowNumber: index + 2, rawValues: mappedValues(row, mapping) })), existing, villages, centres, doctors);
}

export function importStatus(row: PatientImportRow): "Valid" | "Warning" | "Error" | "Possible duplicate" | "Skipped" {
  if (row.templateExample) return "Skipped";
  if (row.errors.length) return "Error";
  if (row.possibleDuplicates.length || row.inFileDuplicateRow) return "Possible duplicate";
  if (row.action === "skip") return "Skipped";
  if (row.warnings.length) return "Warning";
  return "Valid";
}

export function patientTemplateHeaders(): string[] { return patientImportFields.map((item) => item.label); }

export function patientToImportRow(patient: Patient): string[] {
  return patientImportFields.map(({ field }) => {
    const value = patient[field];
    return Array.isArray(value) ? value.join("; ") : value === null || value === undefined ? "" : String(value);
  });
}

export function rowsToCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map((value) => {
    const text = String(value ?? "");
    const safe = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  }).join(",")).join("\r\n");
}
