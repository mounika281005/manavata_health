"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Download, FilePlus2, Search, Upload, UserPlus } from "lucide-react";
import { BackendConnectionNotice, ResourceState } from "@/components/api-state";
import { QrCodeCapture } from "@/components/qr-code-capture";
import { DataTable, PageHeader, Panel, SearchFilter, StatusPill } from "@/components/ui";
import { approvedDoctorNames } from "@/data/masters";
import { VillageSelect } from "@/components/village-select";
import { useApiResource } from "@/hooks/use-api-resource";
import { healthApi } from "@/services/api/health-service";
import type { AttendanceAuditEntry, AttendanceRecord, Camp, Doctor, HealthCentre, Patient, PatientVisit, Volunteer } from "@/types/domain";
import { useVillageStore } from "@/hooks/use-villages";
import { patientImportFields, patientToImportRow, rowsToCsv } from "@/services/patient-import/patient-import-service";
import { createXlsxWorkbook, downloadBlob } from "@/lib/spreadsheet";

const patientRecords = (search: string) => healthApi.patients(search).then((result) => result.data);
const doctorRecords = () => healthApi.doctors().then((result) => result.data);
const asLocalDateTimeInput = (value: string | null) => value ? new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "";

export function PatientsPage() {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState("");
  if (pathname.endsWith("/new")) return <PatientRegistration />;
  const id = pathname.split("/")[2];
  if (id && id !== "new") return <PatientDetail id={id} />;
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const canRead = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("patients:read"));
  const canWrite = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("patients:write"));
  const canManage = permissions.status === "ready" && permissions.data?.role === "Admin" && canWrite;
  const canExport = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("patients:export");
  const resource = useApiResource<Patient[]>(() => canRead ? patientRecords(search) : Promise.resolve([]), undefined, `${search}:${canRead}`);
  const centres = useApiResource<HealthCentre[]>(() => canRead ? healthApi.centres().then((result) => result.data) : Promise.resolve([]), undefined, canRead);
  const locationStore = useVillageStore();
  const [villageFilter, setVillageFilter] = useState(""); const [centreFilter, setCentreFilter] = useState(""); const [fromDate, setFromDate] = useState(""); const [toDate, setToDate] = useState(""); const [exportError, setExportError] = useState("");
  const visiblePatients = (resource.data ?? []).filter((patient) => (!villageFilter || patient.village === villageFilter) && (!centreFilter || patient.healthCentreId === centreFilter) && (!fromDate || (patient.createdAt ?? patient.treatmentStartDate ?? "") >= fromDate) && (!toDate || (patient.createdAt ?? patient.treatmentStartDate ?? "").slice(0, 10) <= toDate));
  const exportPatients = (format: "csv" | "xlsx") => {
    if (!canExport) { setExportError("Full medical exports require an administrator with patients:export permission."); return; }
    setExportError("");
    const rows: unknown[][] = [patientImportFields.map(({ label }) => label), ...visiblePatients.map(patientToImportRow)];
    const filename = `manavata-patients-${new Date().toISOString().slice(0, 10)}`;
    if (format === "csv") downloadBlob(new Blob([rowsToCsv(rows)], { type: "text/csv;charset=utf-8" }), `${filename}.csv`);
    else downloadBlob(createXlsxWorkbook([{ name: "Patients", rows }]), `${filename}.xlsx`);
  };
  return <div className="content"><PageHeader eyebrow="Patient management" title="Patients" description="Patient records are shown only after the connected data source confirms read access." actions={<>{canManage && <Link className="button button-primary" href="/patients/import"><Upload size={13} /> Import patients</Link>}{canExport && <><button className="button button-secondary" onClick={() => exportPatients("csv")}><Download size={13} /> Export CSV</button><button className="button button-secondary" onClick={() => exportPatients("xlsx")}><Download size={13} /> Export Excel</button></>}{canWrite && <Link className="button button-primary" href="/patients/new"><UserPlus size={14} /> Register patient</Link>}</>} /><BackendConnectionNotice />{!canRead && <div className="notice-banner api-disconnected" role="status">Patient names and medical information require patients:read access. Import and full exports are restricted to administrators.</div>}<div className="filters-row"><SearchFilter value={search} onChange={setSearch} placeholder="Search patient ID, file, case sheet, name or mobile" /><button className="button button-secondary" onClick={resource.reload} disabled={!canRead}>Search</button><select className="filter-select" value={villageFilter} onChange={(event) => setVillageFilter(event.target.value)}><option value="">All villages</option>{locationStore.villages.map((location) => <option key={location.id} value={location.name}>{location.name}</option>)}</select><select className="filter-select" value={centreFilter} onChange={(event) => setCentreFilter(event.target.value)}><option value="">All centres</option>{(centres.data ?? []).map((centre) => <option key={centre.id} value={centre.id}>{centre.name}</option>)}</select><label className="filter-chip">From <input className="form-control" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label><label className="filter-chip">To <input className="form-control" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label></div>{exportError && <div className="notice-banner api-disconnected" role="alert">{exportError}</div>}<Panel title="Patient register" subtitle={`${visiblePatients.length} protected records match the current filters`} padded={false}><ResourceState status={resource.status} error={resource.error} empty="No patient records available.">{canRead && <DataTable columns={[{ key: "name", label: "Patient", render: (patient: Patient) => <Link className="row-link" href={`/patients/${patient.id}`}>{patient.name}</Link> }, { key: "id", label: "Patient ID" }, { key: "fileNumber", label: "File number" }, { key: "caseSheet", label: "Case sheet" }, { key: "village", label: "Village" }, { key: "mobile", label: "Mobile" }, { key: "createdAt", label: "Registered", render: (patient: Patient) => patient.createdAt ? new Date(patient.createdAt).toLocaleDateString() : "—" }]} rows={visiblePatients} rowKey={(patient) => patient.id} empty="No patient records match the current filters." />}</ResourceState></Panel></div>;
}

export function CaseSheetsPage() {
  const [search, setSearch] = useState("");
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const canRead = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("patients:read"));
  const resource = useApiResource<Patient[]>(() => canRead ? patientRecords(search) : Promise.resolve([]), undefined, `${search}:${canRead}`);
  return <div className="content"><PageHeader eyebrow="Protected patient records" title="Case Sheets" description="Case-sheet records are available only to users with patient read access." /><BackendConnectionNotice />{!canRead && <div className="notice-banner api-disconnected" role="status">Patient case sheets require patients:read permission.</div>}<div className="filters-row"><SearchFilter value={search} onChange={setSearch} placeholder="Search patient ID, file, case sheet, name or mobile" /><button className="button button-secondary" onClick={resource.reload} disabled={!canRead}>Search</button></div><Panel title="Case-sheet register" padded={false}><ResourceState status={resource.status} error={resource.error} empty="No case sheets available.">{canRead && resource.data && <DataTable columns={[{ key: "name", label: "Patient", render: (patient: Patient) => <Link className="row-link" href={`/patients/${patient.id}`}>{patient.name}</Link> }, { key: "fileNumber", label: "File number" }, { key: "caseSheet", label: "Case sheet number" }, { key: "healthCentreId", label: "Health centre" }, { key: "doctorId", label: "Doctor" }, { key: "lastTreatmentDate", label: "Last treatment" }]} rows={resource.data.filter((patient) => patient.caseSheet || patient.fileNumber)} rowKey={(patient) => patient.id} empty="No case sheets available." />}</ResourceState></Panel></div>;
}

function PatientRegistration() {
  const router = useRouter();
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const doctors = useApiResource<Doctor[]>(() => healthApi.doctors().then((result) => result.data));
  const centres = useApiResource<HealthCentre[]>(() => healthApi.centres().then((result) => result.data));
  const canRegister = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("patients:write"));
  const canSearchPatients = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("patients:read"));
  const [values, setValues] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState("");
  const [existingQuery, setExistingQuery] = useState("");
  const [lookup, setLookup] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const existing = useApiResource<Patient[]>(() => canSearchPatients && lookup.trim() ? patientRecords(lookup) : Promise.resolve([]), undefined, `${lookup}:${canSearchPatients}`);
  const field = (key: string) => ({ value: values[key] ?? "", onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setValues((previous) => ({ ...previous, [key]: event.target.value })) });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    if (!canRegister) { setError("The server has not confirmed permission to register patients. No submission was made."); return; }
    if (canSearchPatients) {
      if (!lookup.trim() || existing.status === "loading") { setError("Search the patient register before creating a profile."); return; }
      const query = lookup.trim().toLocaleLowerCase();
      const candidates = [values.name, values.mobile, values.fileNumber, values.caseSheet].map((value) => (value ?? "").trim().toLocaleLowerCase()).filter(Boolean);
      if (!candidates.includes(query)) { setError("The search must use this patient's name, mobile, file number or case-sheet number."); return; }
      if (existing.status !== "ready" && existing.status !== "empty") { setError("The patient register could not be checked. Registration was not submitted."); return; }
      if (existing.data?.length) { setError("A matching patient was found. Open that record and add a visit instead."); return; }
    }
    if (values.age && (!Number.isInteger(Number(values.age)) || Number(values.age) < 0 || Number(values.age) > 120)) { setError("Enter a valid age between 0 and 120."); return; }
    setSaving(true);
    try {
      const record = await healthApi.createPatient({
        name: values.name.trim(), fatherOrSpouseName: values.fatherOrSpouseName || null, gender: values.gender || null,
        age: values.age === "" ? null : Number(values.age), village: values.village || null, mobile: values.mobile || null, email: values.email || null,
        healthProblems: problems.split(",").map((item) => item.trim()).filter(Boolean), previousMedicalHistory: values.previousMedicalHistory || null,
        previousSurgeries: values.previousSurgeries || null, currentHealthCondition: values.currentHealthCondition || null, appetite: values.appetite || null,
        sleep: values.sleep || null, digestion: values.digestion || null, motion: values.motion || null, urine: values.urine || null,
        regularMedicines: values.regularMedicines || null, allergies: values.allergies || null, habits: values.habits || null, diet: values.diet || null,
        fileNumber: values.fileNumber || null, caseSheet: values.caseSheet || null, healthCentreId: values.healthCentreId || null,
        doctorId: values.doctorId || null, treatmentStartDate: values.treatmentStartDate || null, lastTreatmentDate: values.lastTreatmentDate || null,
        prescription: values.prescription || null, remarks: values.remarks || null,
      });
      router.push(canSearchPatients ? `/patients/${record.id}` : "/patients");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Patient was not saved. No local record was created."); }
    finally { setSaving(false); }
  };
  return <div className="content"><PageHeader eyebrow="Protected patient record" title="Register patient" description="Existing records require patients:read access; the API enforces duplicate checks for every registration." /><BackendConnectionNotice />{!canRegister && <div className="notice-banner api-disconnected">Patient registration is disabled until the authenticated API confirms patients:write permission.</div>}{canSearchPatients ? <Panel title="Find an existing patient" subtitle="Search by patient ID, name, mobile, file number or case-sheet number before creating a profile"><div className="filters-row"><SearchFilter value={existingQuery} onChange={setExistingQuery} placeholder="Search patient records" /><button className="button button-secondary" type="button" onClick={() => setLookup(existingQuery.trim())} disabled={!existingQuery.trim()}>Search</button></div>{lookup && <ResourceState status={existing.status} error={existing.error} empty="No matching patient found by the API.">{existing.data && <DataTable columns={[{ key: "name", label: "Patient", render: (patient: Patient) => <Link className="row-link" href={`/patients/${patient.id}`}>{patient.name}</Link> }, { key: "mobile", label: "Mobile" }, { key: "fileNumber", label: "File number" }, { key: "caseSheet", label: "Case sheet" }]} rows={existing.data} rowKey={(patient) => patient.id} empty="No matching patient found by the API." />}</ResourceState>}</Panel> : <div className="notice-banner">Existing patient lookup is restricted to patients:read users. The authenticated API must enforce duplicate checks when a profile is created.</div>}<form className="panel" onSubmit={submit}><div className="panel-pad"><div className="form-grid">
    <label className="form-field"><span className="form-label">Patient name *</span><input className="form-control" required {...field("name")} /></label><label className="form-field"><span className="form-label">Father / spouse name</span><input className="form-control" {...field("fatherOrSpouseName")} /></label>
    <label className="form-field"><span className="form-label">Gender</span><select className="form-control" {...field("gender")}><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></label><label className="form-field"><span className="form-label">Age</span><input className="form-control" type="number" min="0" max="120" {...field("age")} /></label>
    <div className="form-field"><span className="form-label">Village / town / city</span><VillageSelect value={values.village ?? ""} onChange={(value) => setValues((previous) => ({ ...previous, village: value }))} placeholder="Search approved locations" /></div><label className="form-field"><span className="form-label">Mobile number</span><input className="form-control" type="tel" {...field("mobile")} /></label><label className="form-field"><span className="form-label">Email</span><input className="form-control" type="email" {...field("email")} /></label>
    <label className="form-field full"><span className="form-label">Health problems</span><textarea className="form-control" value={problems} onChange={(event) => setProblems(event.target.value)} placeholder="Separate problems with commas" /></label>
    {["previousMedicalHistory", "previousSurgeries", "currentHealthCondition", "regularMedicines", "allergies", "habits", "diet", "prescription", "remarks"].map((key) => <label className="form-field" key={key}><span className="form-label">{key.replaceAll(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}</span><textarea className="form-control" {...field(key)} /></label>)}
    {(["appetite", "sleep", "digestion", "motion", "urine"] as const).map((key) => <label className="form-field" key={key}><span className="form-label">{key[0].toUpperCase() + key.slice(1)}</span><input className="form-control" {...field(key)} /></label>)}
    <label className="form-field"><span className="form-label">File number</span><input className="form-control" {...field("fileNumber")} /></label><label className="form-field"><span className="form-label">Case-sheet number</span><input className="form-control" {...field("caseSheet")} /></label>
    <label className="form-field"><span className="form-label">Health centre</span><select className="form-control" {...field("healthCentreId")}><option value="">Select health centre</option>{(centres.data ?? []).map((centre) => <option key={centre.id} value={centre.id}>{centre.name}</option>)}</select></label><label className="form-field"><span className="form-label">Doctor</span><select className="form-control" {...field("doctorId")}><option value="">Select saved doctor</option>{(doctors.data ?? []).map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}</select></label>
    <label className="form-field"><span className="form-label">Treatment start date</span><input className="form-control" type="date" {...field("treatmentStartDate")} /></label><label className="form-field"><span className="form-label">Last treatment date</span><input className="form-control" type="date" {...field("lastTreatmentDate")} /></label>
    {error && <div className="form-field full location-form-error" role="alert">{error}</div>}
  </div></div><div className="modal-footer"><button className="button button-secondary" type="button" onClick={() => router.push("/patients")}>Cancel</button><button className="button button-primary" disabled={saving || !canRegister}>{saving ? "Submitting…" : "Submit to protected API"}</button></div></form></div>;
}

export function PatientDetail({ id }: { id: string }) {
  const router = useRouter();
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const canRead = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("patients:read"));
  const canEdit = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("patients:write"));
  const resource = useApiResource<Patient | null>(() => canRead ? healthApi.patient(id) : Promise.resolve(null), () => false, `${id}:${canRead}`);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (resource.data) setValues(Object.fromEntries(Object.entries(resource.data).map(([key, value]) => [key, Array.isArray(value) ? value.join(", ") : value == null ? "" : String(value)]))); }, [resource.data]);
  const updateField = (key: string, value: string) => setValues((previous) => ({ ...previous, [key]: value }));
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    if (!canEdit) { setError("The server has not confirmed patients:write permission."); return; }
    if (!values.name?.trim()) { setError("Patient name is required."); return; }
    const age = values.age ? Number(values.age) : null;
    if (age !== null && (!Number.isInteger(age) || age < 0 || age > 120)) { setError("Enter an age between 0 and 120."); return; }
    setSaving(true);
    try { await healthApi.updatePatient(id, { name: values.name.trim(), fatherOrSpouseName: values.fatherOrSpouseName || null, gender: values.gender || null, age, village: values.village || null, mobile: values.mobile || null, email: values.email || null, healthProblems: (values.healthProblems ?? "").split(",").map((item) => item.trim()).filter(Boolean), previousMedicalHistory: values.previousMedicalHistory || null, previousSurgeries: values.previousSurgeries || null, currentHealthCondition: values.currentHealthCondition || null, appetite: values.appetite || null, sleep: values.sleep || null, digestion: values.digestion || null, motion: values.motion || null, urine: values.urine || null, regularMedicines: values.regularMedicines || null, allergies: values.allergies || null, habits: values.habits || null, diet: values.diet || null, fileNumber: values.fileNumber || null, caseSheet: values.caseSheet || null, healthCentreId: values.healthCentreId || null, doctorId: values.doctorId || null, treatmentStartDate: values.treatmentStartDate || null, lastTreatmentDate: values.lastTreatmentDate || null, prescription: values.prescription || null, remarks: values.remarks || null }); setEditing(false); resource.reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Patient details were not updated."); }
    finally { setSaving(false); }
  };
  if (!canRead) return <div className="content"><button className="back-link" onClick={() => router.push("/patients")}><ArrowLeft size={13} /> Patients</button><BackendConnectionNotice /><div className="notice-banner api-disconnected">Patient health information is shown only after the API confirms patients:read access.</div><ResourceState status={permissions.status} error={permissions.error} empty="Permission was not granted." /></div>;
  return <div className="content"><button className="back-link" onClick={() => router.push("/patients")}><ArrowLeft size={13} /> Patients</button><BackendConnectionNotice /><ResourceState status={resource.status} error={resource.error} empty="No patient record found.">{resource.data && <><PageHeader eyebrow="Protected medical record" title={resource.data.name} description={`${resource.data.fileNumber ?? "No file number"} · ${resource.data.caseSheet ?? "No case sheet"}`} actions={canEdit ? <button className="button button-secondary" onClick={() => { setError(""); setEditing((value) => !value); }}> {editing ? "Cancel edit" : "Edit patient"}</button> : undefined} /><Panel title="Patient record" subtitle="Medical information is available only through the authorized API">{!editing ? <div className="activity-list">{Object.entries(resource.data).filter(([key, value]) => key !== "dataSource" && key !== "isDemo" && value !== null && value !== undefined && value !== "").map(([key, value]) => <div className="activity-item" key={key}><span>{key.replaceAll(/([A-Z])/g, " $1")}</span><strong style={{ marginLeft: "auto", textAlign: "right" }}>{Array.isArray(value) ? value.join(", ") : String(value)}</strong></div>)}</div> : <form onSubmit={save}><div className="form-grid">{["name", "fatherOrSpouseName", "gender", "age", "village", "mobile", "email", "healthProblems", "previousMedicalHistory", "previousSurgeries", "currentHealthCondition", "appetite", "sleep", "digestion", "motion", "urine", "regularMedicines", "allergies", "habits", "diet", "fileNumber", "caseSheet", "healthCentreId", "doctorId", "treatmentStartDate", "lastTreatmentDate", "prescription", "remarks"].map((key) => <label className="form-field" key={key}><span className="form-label">{key.replaceAll(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}</span>{key === "gender" ? <select className="form-control" value={values[key] ?? ""} onChange={(event) => updateField(key, event.target.value)}><option value="">Not specified</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select> : <input className="form-control" type={key === "age" ? "number" : key.includes("Date") ? "date" : key === "email" ? "email" : "text"} min={key === "age" ? 0 : undefined} max={key === "age" ? 120 : undefined} value={values[key] ?? ""} onChange={(event) => updateField(key, event.target.value)} />}</label>)}{error && <div className="form-field full location-form-error" role="alert">{error}</div>}</div><div className="modal-footer"><button className="button button-primary" disabled={saving}>{saving ? "Saving…" : "Save patient changes"}</button></div></form>}</Panel><PatientVisits patientId={id} canRead={canRead} canWrite={canEdit} />{error && !editing && <div className="notice-banner api-disconnected" role="alert">{error}</div>}</>}</ResourceState></div>;
}

function PatientVisits({ patientId, canRead, canWrite }: { patientId: string; canRead: boolean; canWrite: boolean }) {
  const visits = useApiResource<PatientVisit[]>(() => healthApi.patientVisits(patientId).then((result) => result.data), undefined, patientId);
  const camps = useApiResource<Camp[]>(() => healthApi.camps().then((result) => result.data));
  const doctors = useApiResource<Doctor[]>(() => healthApi.doctors().then((result) => result.data));
  const [campId, setCampId] = useState(""); const [date, setDate] = useState(""); const [doctorId, setDoctorId] = useState(""); const [caseSheetNumber, setCaseSheetNumber] = useState(""); const [diagnosis, setDiagnosis] = useState(""); const [prescription, setPrescription] = useState(""); const [followUpDate, setFollowUpDate] = useState(""); const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  const selectedCamp = camps.data?.find((camp) => camp.id === campId);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); if (!canWrite) { setError("The server has not confirmed patients:write permission."); return; }
    if (!date || !caseSheetNumber.trim()) { setError("Visit date and case-sheet number are required."); return; }
    setSaving(true);
    try { await healthApi.createPatientVisit(patientId, { campId: campId || null, date, doctorId: doctorId || null, healthCentreId: selectedCamp?.centreId ?? null, caseSheetNumber: caseSheetNumber.trim(), diagnosis: diagnosis.split(",").map((item) => item.trim()).filter(Boolean), prescription: prescription.trim() || null, followUpDate: followUpDate || null }); setCaseSheetNumber(""); setDiagnosis(""); setPrescription(""); setFollowUpDate(""); visits.reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Visit was not saved by the API."); }
    finally { setSaving(false); }
  };
  if (!canRead) return null;
  return <Panel title="Visit and case-sheet history" subtitle="Repeat visits stay linked to this patient; no second patient profile is created"><ResourceState status={visits.status} error={visits.error} empty="No visits are linked to this patient yet.">{visits.data && <DataTable columns={[{ key: "date", label: "Date" }, { key: "campId", label: "Camp", render: (visit: PatientVisit) => camps.data?.find((camp) => camp.id === visit.campId)?.name ?? "—" }, { key: "caseSheetNumber", label: "Case sheet" }, { key: "diagnosis", label: "Health problems", render: (visit: PatientVisit) => visit.diagnosis?.join(", ") ?? "—" }, { key: "doctorId", label: "Doctor", render: (visit: PatientVisit) => doctors.data?.find((doctor) => doctor.id === visit.doctorId)?.name ?? "—" }, { key: "followUpDate", label: "Follow-up" }]} rows={visits.data} rowKey={(visit) => visit.id} empty="No visits are linked to this patient yet." />}</ResourceState>{canWrite && <form onSubmit={submit}><div className="panel-pad"><h3 className="panel-title">Add a repeat visit</h3><div className="form-grid"><label className="form-field"><span className="form-label">Visit date *</span><input className="form-control" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label><label className="form-field"><span className="form-label">Camp</span><select className="form-control" value={campId} onChange={(event) => setCampId(event.target.value)}><option value="">No camp link</option>{(camps.data ?? []).map((camp) => <option key={camp.id} value={camp.id}>{camp.name} · {camp.date}</option>)}</select></label><label className="form-field"><span className="form-label">Doctor</span><select className="form-control" value={doctorId} onChange={(event) => setDoctorId(event.target.value)}><option value="">Select doctor</option>{(doctors.data ?? []).map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}</select></label><label className="form-field"><span className="form-label">Case-sheet number *</span><input className="form-control" required value={caseSheetNumber} onChange={(event) => setCaseSheetNumber(event.target.value)} /></label><label className="form-field full"><span className="form-label">Diagnosis / health problems</span><textarea className="form-control" value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} placeholder="Separate problems with commas" /></label><label className="form-field full"><span className="form-label">Prescription</span><textarea className="form-control" value={prescription} onChange={(event) => setPrescription(event.target.value)} /></label><label className="form-field"><span className="form-label">Follow-up date</span><input className="form-control" type="date" value={followUpDate} onChange={(event) => setFollowUpDate(event.target.value)} /></label>{error && <div className="form-field full location-form-error" role="alert">{error}</div>}</div></div><div className="modal-footer"><button className="button button-primary" disabled={saving || !canWrite}>{saving ? "Saving…" : "Save visit to API"}</button></div></form>}</Panel>;
}
export function DoctorsPage() {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname.endsWith("/new")) return <DoctorRegistration />;
  const recordId = pathname.split("/")[2];
  if (recordId) return <DoctorDetail id={recordId} />;
  const resource = useApiResource<Doctor[]>(() => doctorRecords());
  return <div className="content"><PageHeader eyebrow="Approved doctor names" title="Doctor Master" description="The names below are the supplied approved spellings. Phone, qualification, specialty and active status require actual API records." actions={<Link className="button button-primary" href="/doctors/new"><UserPlus size={14} /> Add actual doctor</Link>} /><BackendConnectionNotice /><Panel title="Approved name list" subtitle={`${approvedDoctorNames.length} supplied spellings · not operational doctor profiles`}><div className="checkbox-list">{approvedDoctorNames.map((name) => <span className="check-item" key={name}>{name}</span>)}</div></Panel><Panel title="Saved doctor profiles" padded={false}><ResourceState status={resource.status} error={resource.error} empty="No doctor profiles are connected yet.">{resource.data && <DataTable columns={[{ key: "name", label: "Doctor", render: (doctor: Doctor) => <button className="row-link" onClick={() => router.push(`/doctors/${doctor.id}`)}>{doctor.name}</button> }, { key: "phone", label: "Phone" }, { key: "email", label: "Email" }, { key: "qualification", label: "Qualification" }, { key: "specialisation", label: "Specialization" }, { key: "active", label: "Active", render: (doctor: Doctor) => doctor.active === null || doctor.active === undefined ? "Not provided" : <StatusPill status={doctor.active ? "Active" : "Inactive"} /> }]} rows={resource.data} rowKey={(doctor) => doctor.id} empty="No doctor profiles are connected yet." />}</ResourceState></Panel></div>;
}

function DoctorDetail({ id }: { id: string }) {
  const router = useRouter();
  const resource = useApiResource<Doctor>(() => healthApi.doctor(id), () => false, id);
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const canManage = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("doctors:write");
  const [phone, setPhone] = useState(""); const [email, setEmail] = useState(""); const [qualification, setQualification] = useState(""); const [specialisation, setSpecialisation] = useState(""); const [active, setActive] = useState("");
  const [photo, setPhoto] = useState<File | null>(null); const [photoPreview, setPhotoPreview] = useState(""); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [saving, setSaving] = useState(false);
  useEffect(() => { if (resource.data) { setPhone(resource.data.phone ?? ""); setEmail(resource.data.email ?? ""); setQualification(resource.data.qualification ?? ""); setSpecialisation(resource.data.specialisation ?? ""); setActive(resource.data.active === true ? "true" : resource.data.active === false ? "false" : ""); } }, [resource.data]);
  useEffect(() => { if (!photo) { setPhotoPreview(""); return; } const url = URL.createObjectURL(photo); setPhotoPreview(url); return () => URL.revokeObjectURL(url); }, [photo]);
  const update = async (event: React.FormEvent) => { event.preventDefault(); setError(""); setNotice(""); if (!canManage) { setError("The server has not confirmed administrator permission to manage doctors."); return; } setSaving(true); try { await healthApi.updateDoctor(id, { phone: phone || null, email: email || null, qualification: qualification || null, specialisation: specialisation || null, active: active === "" ? null : active === "true" }); setNotice("Doctor profile update confirmed by the server."); resource.reload(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Doctor profile was not updated."); } finally { setSaving(false); } };
  const upload = async () => { if (!canManage || !photo) return; setSaving(true); setError(""); setNotice(""); try { await healthApi.uploadDoctorPhoto(id, photo); setPhoto(null); setNotice("Profile photograph saved by the API."); resource.reload(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Profile photograph was not saved."); } finally { setSaving(false); } };
  return <div className="content"><button className="back-link" onClick={() => router.push("/doctors")}><ArrowLeft size={13} /> Doctor Master</button><BackendConnectionNotice /><ResourceState status={resource.status} error={resource.error} empty="Doctor record not found.">{resource.data && <><PageHeader eyebrow="Saved doctor profile" title={resource.data.name} description="Profile changes and photographs are stored by the authorized API." />{!canManage && <div className="notice-banner api-disconnected">Editing is disabled until the authenticated API confirms Admin and doctors:write.</div>}<Panel title="Doctor information">{resource.data.profilePhotoUrl && <img src={photoPreview || resource.data.profilePhotoUrl} alt={`${resource.data.name} profile`} style={{ width: 96, height: 96, objectFit: "cover", borderRadius: "50%", marginBottom: 14 }} />}<form onSubmit={update}><div className="form-grid"><label className="form-field"><span className="form-label">Phone</span><input className="form-control" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label className="form-field"><span className="form-label">Email</span><input className="form-control" type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="form-field"><span className="form-label">Qualification</span><input className="form-control" value={qualification} onChange={(event) => setQualification(event.target.value)} /></label><label className="form-field"><span className="form-label">Specialization</span><input className="form-control" value={specialisation} onChange={(event) => setSpecialisation(event.target.value)} /></label><label className="form-field"><span className="form-label">Active status</span><select className="form-control" value={active} onChange={(event) => setActive(event.target.value)}><option value="">Not provided</option><option value="true">Active</option><option value="false">Inactive</option></select></label><label className="form-field"><span className="form-label">Optional profile photo</span><input className="form-control" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0] ?? null; if (file && (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) { setPhoto(null); setError("Use a JPG, PNG or WEBP photo up to 5 MB."); } else { setError(""); setPhoto(file); } }} /></label>{photoPreview && <img src={photoPreview} alt="Doctor profile photo preview" className="form-field" style={{ width: 100, height: 100, objectFit: "cover", borderRadius: 8 }} />}{error && <div className="form-field full location-form-error" role="alert">{error}</div>}{notice && <div className="form-field full notice-banner" role="status">{notice}</div>}</div><div className="modal-footer"><button type="submit" className="button button-primary" disabled={saving || !canManage}>{saving ? "Submitting…" : "Save doctor profile"}</button><button type="button" className="button button-secondary" disabled={saving || !canManage || !photo} onClick={() => void upload()}>Upload photo</button></div></form></Panel></>}</ResourceState></div>;
}

function DoctorRegistration() {
  const router = useRouter();
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const doctors = useApiResource<Doctor[]>(() => doctorRecords());
  const canManage = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("doctors:write");
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [email, setEmail] = useState(""); const [qualification, setQualification] = useState(""); const [specialisation, setSpecialisation] = useState("");
  const [photo, setPhoto] = useState<File | null>(null); const [preview, setPreview] = useState(""); const [created, setCreated] = useState<Doctor | null>(null); const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  useEffect(() => { if (!photo) { setPreview(""); return; } const url = URL.createObjectURL(photo); setPreview(url); return () => URL.revokeObjectURL(url); }, [photo]);
  const nameKey = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    if (!canManage) { setError("The server has not confirmed administrator permission to manage doctors."); return; }
    if (!name.trim()) { setError("Doctor name is required."); return; }
    if (doctors.status !== "ready" && doctors.status !== "empty") { setError("The doctor register could not be checked for duplicates."); return; }
    if ((doctors.data ?? []).some((doctor) => nameKey(doctor.name) === nameKey(name))) { setError("A doctor with this normalized name already exists in the saved register."); return; }
    setSaving(true);
    try {
      const result = await healthApi.createDoctor({ name: name.trim(), phone: phone || null, email: email || null, qualification: qualification || null, specialisation: specialisation || null, active: null });
      setCreated(result);
      if (photo) {
        try { await healthApi.uploadDoctorPhoto(result.id, photo); }
        catch (cause) { setError(`Doctor profile was saved, but photo upload failed: ${cause instanceof Error ? cause.message : "try again from the profile page"}`); return; }
      }
      router.push(`/doctors/${result.id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Doctor profile was not saved."); }
    finally { setSaving(false); }
  };
  return <div className="content"><PageHeader title="Add doctor" description="The supplied 11 names are suggestions; additional profiles require administrator permission and an API record." /><BackendConnectionNotice />{!canManage && <div className="notice-banner api-disconnected">Doctor creation is disabled until the authenticated API confirms Admin and doctors:write.</div>}<form className="panel" onSubmit={submit}><div className="panel-pad"><div className="form-grid"><label className="form-field"><span className="form-label">Doctor name *</span><input className="form-control" list="approved-doctor-names" required value={name} onChange={(event) => setName(event.target.value)} /><datalist id="approved-doctor-names">{approvedDoctorNames.map((item) => <option key={item} value={item} />)}</datalist></label><label className="form-field"><span className="form-label">Phone</span><input className="form-control" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label className="form-field"><span className="form-label">Email</span><input className="form-control" type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="form-field"><span className="form-label">Qualification</span><input className="form-control" value={qualification} onChange={(event) => setQualification(event.target.value)} /></label><label className="form-field"><span className="form-label">Specialization</span><input className="form-control" value={specialisation} onChange={(event) => setSpecialisation(event.target.value)} /></label><label className="form-field full"><span className="form-label">Optional profile photo · JPG, PNG or WEBP, up to 5 MB</span><input className="form-control" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0] ?? null; if (file && (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))) { setPhoto(null); setError("Use a JPG, PNG or WEBP photo up to 5 MB."); } else { setError(""); setPhoto(file); } }} /></label>{preview && <img src={preview} alt="Doctor profile photo preview" className="form-field" style={{ width: 100, height: 100, objectFit: "cover", borderRadius: 8 }} />}{error && <div className="form-field full location-form-error" role="alert">{error}</div>}{created && <div className="form-field full notice-banner" role="status">Profile {created.name} was saved. {photo ? "Retry the optional photo from the doctor profile." : ""} <Link className="row-link" href={`/doctors/${created.id}`}>Open profile</Link></div>}</div></div><div className="modal-footer"><button type="button" className="button button-secondary" onClick={() => router.push("/doctors")}>Cancel</button><button className="button button-primary" disabled={saving || !canManage || doctors.status === "loading" || Boolean(created)}>{saving ? "Submitting…" : "Submit to API"}</button></div></form></div>;
}
export function VolunteersPage() {
  const resource = useApiResource<Volunteer[]>(() => healthApi.volunteers().then((result) => result.data));
  return <div className="content"><PageHeader eyebrow="Community team" title="Volunteers" description="Volunteer records and contact details come from the connected API." /><BackendConnectionNotice /><Panel title="Volunteer register" padded={false}><ResourceState status={resource.status} error={resource.error} empty="No volunteers added yet.">{resource.data && <DataTable columns={[{ key: "name", label: "Volunteer" }, { key: "role", label: "Role" }, { key: "status", label: "Active status" }, { key: "centreId", label: "Health centre" }]} rows={resource.data} rowKey={(person) => person.id} empty="No volunteers added yet." />}</ResourceState></Panel></div>;
}

export function AttendancePage() {
  const [campId, setCampId] = useState("");
  const [personName, setPersonName] = useState("");
  const [role, setRole] = useState<AttendanceRecord["role"]>("Doctor");
  const [qrCheckInToken, setQrCheckInToken] = useState("");
  const [qrCheckOutToken, setQrCheckOutToken] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [correction, setCorrection] = useState<AttendanceRecord | null>(null);
  const [historyRecord, setHistoryRecord] = useState<AttendanceRecord | null>(null);
  const [correctedCheckIn, setCorrectedCheckIn] = useState("");
  const [correctedCheckOut, setCorrectedCheckOut] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [manualPersonName, setManualPersonName] = useState("");
  const [manualRole, setManualRole] = useState<AttendanceRecord["role"]>("Doctor");
  const [manualCheckIn, setManualCheckIn] = useState("");
  const [manualCheckOut, setManualCheckOut] = useState("");
  const [manualReason, setManualReason] = useState("");
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const canManageAttendance = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("attendance:write"));
  const canReadAttendance = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("attendance:read") || permissions.data?.permissions.includes("attendance:write"));
  const canCorrectAttendance = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("attendance:correct");
  const camps = useApiResource<Camp[]>(() => healthApi.camps().then((result) => result.data));
  const attendance = useApiResource<AttendanceRecord[]>(() => canReadAttendance && campId ? healthApi.attendance(campId).then((result) => result.data) : Promise.resolve([]), undefined, `${campId}:${canReadAttendance}`);

  useEffect(() => {
    if (!camps.data?.length) return;
    const requestedId = new URLSearchParams(window.location.search).get("campId");
    const requestedExists = requestedId && camps.data.some((camp) => camp.id === requestedId);
    if (requestedExists && campId !== requestedId) setCampId(requestedId);
    else if (!camps.data.some((camp) => camp.id === campId)) setCampId(camps.data[0].id);
  }, [camps.data, campId]);

  const selectedCamp = camps.data?.find((camp) => camp.id === campId);
  const attendanceRows = attendance.data ?? [];
  const attendanceReady = attendance.status === "ready" || attendance.status === "empty";
  const refresh = () => attendance.reload();
  const checkIn = async () => {
    if (!canManageAttendance) { setError("The server has not confirmed attendance permission. No check-in was submitted."); return; }
    if (!selectedCamp || !personName.trim()) { setError("Select a camp and enter the attendee name."); return; }
    if (!attendanceReady) { setError("Wait for this camp's attendance records to load before checking in."); return; }
    const normalized = personName.trim().toLocaleLowerCase().replace(/\s+/g, " ");
    const duplicate = attendanceRows.find((row) => row.personName.trim().toLocaleLowerCase().replace(/\s+/g, " ") === normalized && Boolean(row.checkInAt));
    if (duplicate) { setError(`${duplicate.personName} already has an attendance record for this camp. Ask an administrator to correct it if needed.`); return; }
    setSaving(true); setError(""); setNotice("");
    try { await healthApi.checkIn({ campId, personName: personName.trim(), role, method: "manual" }); setNotice("Check-in recorded by the server."); setPersonName(""); refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Check-in was not recorded."); }
    finally { setSaving(false); }
  };
  const qrCheckIn = async () => {
    if (!canManageAttendance) { setError("The server has not confirmed attendance permission. No QR check-in was submitted."); return; }
    if (!campId || !qrCheckInToken.trim()) { setError("Select a camp and scan or enter a server-issued check-in token."); return; }
    setSaving(true); setError(""); setNotice("");
    try { await healthApi.qrCheckIn(campId, qrCheckInToken.trim()); setNotice("QR check-in recorded by the server."); setQrCheckInToken(""); refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "QR check-in was not recorded."); }
    finally { setSaving(false); }
  };
  const qrCheckOut = async () => {
    if (!canManageAttendance) { setError("The server has not confirmed attendance permission. No QR check-out was submitted."); return; }
    if (!campId || !qrCheckOutToken.trim()) { setError("Select a camp and scan or enter a server-issued check-out token."); return; }
    setSaving(true); setError(""); setNotice("");
    try { await healthApi.qrCheckOut(campId, qrCheckOutToken.trim()); setNotice("QR check-out recorded by the server."); setQrCheckOutToken(""); refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "QR check-out was not recorded."); }
    finally { setSaving(false); }
  };
  const checkOut = async (row: AttendanceRecord) => {
    if (!canManageAttendance || !row.checkInAt || row.checkOutAt) { setError("Only an authorized user can check out an attendee with an open check-in."); return; }
    setSaving(true); setError(""); setNotice("");
    try { await healthApi.checkOut(row.id); setNotice("Check-out recorded by the server."); refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Check-out was not recorded."); }
    finally { setSaving(false); }
  };
  const saveManualAttendance = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canCorrectAttendance || !selectedCamp) { setError("The server has not confirmed administrator manual-entry permission."); return; }
    if (!manualPersonName.trim() || !manualCheckIn || !manualReason.trim()) { setError("Enter the attendee, check-in time, and correction reason."); return; }
    const normalizedName = manualPersonName.trim().toLocaleLowerCase().replace(/\s+/g, " ");
    if (canReadAttendance && attendanceRows.some((row) => row.personName.trim().toLocaleLowerCase().replace(/\s+/g, " ") === normalizedName && Boolean(row.checkInAt))) { setError("This person already has a check-in for the selected camp. Use the correction workflow if the saved times need changing."); return; }
    const checkInAt = new Date(manualCheckIn);
    const checkOutAt = manualCheckOut ? new Date(manualCheckOut) : null;
    if (!Number.isFinite(checkInAt.getTime()) || (checkOutAt && (!Number.isFinite(checkOutAt.getTime()) || checkOutAt < checkInAt))) { setError("Check-out cannot be earlier than check-in; enter valid times."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      await healthApi.createManualAttendance({ campId, personName: manualPersonName.trim(), role: manualRole, checkInAt: checkInAt.toISOString(), checkOutAt: checkOutAt?.toISOString() ?? null, reason: manualReason.trim() });
      setNotice("Manual attendance entry was recorded by the API."); setManualPersonName(""); setManualCheckIn(""); setManualCheckOut(""); setManualReason(""); refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Manual attendance was not saved."); }
    finally { setSaving(false); }
  };
  const saveCorrection = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!correction || !canCorrectAttendance) { setError("The server has not confirmed administrator correction permission."); return; }
    const checkInAt = correctedCheckIn ? new Date(correctedCheckIn).toISOString() : null;
    const checkOutAt = correctedCheckOut ? new Date(correctedCheckOut).toISOString() : null;
    if (checkOutAt && (!checkInAt || new Date(checkOutAt) < new Date(checkInAt))) { setError("Check-out cannot be earlier than check-in."); return; }
    if (!correctionReason.trim()) { setError("Enter a reason for this attendance correction."); return; }
    setSaving(true); setError("");
    try { await healthApi.correctAttendance(correction.id, { checkInAt, checkOutAt, reason: correctionReason.trim() }); setNotice("Attendance correction was confirmed by the API. The server must retain the audit history."); setCorrection(null); setCorrectionReason(""); refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Attendance correction was not saved."); }
    finally { setSaving(false); }
  };
  const startCorrection = (row: AttendanceRecord) => { setCorrection(row); setCorrectedCheckIn(asLocalDateTimeInput(row.checkInAt)); setCorrectedCheckOut(asLocalDateTimeInput(row.checkOutAt)); setCorrectionReason(""); setError(""); };
  const missingCheckouts = attendanceRows.filter((row) => row.checkInAt && !row.checkOutAt);

  return <div className="content">
    <PageHeader eyebrow="Staff operations" title="Staff & Volunteer Attendance" description="Manual or QR check-ins, individual shift times and corrections are stored by the authenticated attendance API." />
    <BackendConnectionNotice />
    {!canManageAttendance && <div className="notice-banner api-disconnected">Check-in and check-out are disabled until the authenticated API confirms attendance:write permission.</div>}
    <Panel title="Camp attendance register" subtitle="Camp and attendee records must exist in the API">
      <ResourceState status={camps.status} error={camps.error} empty="No medical camps recorded yet.">
        {camps.data && <div className="filters-row"><label className="form-field"><span className="form-label">Camp</span><select className="form-control" value={campId} onChange={(event) => setCampId(event.target.value)}>{camps.data.map((camp) => <option key={camp.id} value={camp.id}>{camp.name} · {camp.village} · {camp.date}</option>)}</select></label><span className="small-muted">{selectedCamp ? `${selectedCamp.startTime}–${selectedCamp.endTime} camp schedule; attendee times are recorded separately.` : ""}</span></div>}
      </ResourceState>
    </Panel>
    {selectedCamp && <>
      <div className="grid-2 equal">
        <Panel title="Manual check-in"><div className="form-grid"><label className="form-field"><span className="form-label">Person name *</span><input className="form-control" value={personName} onChange={(event) => setPersonName(event.target.value)} /></label><label className="form-field"><span className="form-label">Role</span><select className="form-control" value={role} onChange={(event) => setRole(event.target.value as AttendanceRecord["role"])}>{["Doctor", "Assistant", "Staff", "Volunteer"].map((item) => <option key={item}>{item}</option>)}</select></label><button className="button button-primary" disabled={saving || !canManageAttendance || !personName.trim() || !attendanceReady} onClick={() => void checkIn()}>Check in via API</button></div></Panel>
        <Panel title="QR check-in" subtitle="Scan the attendee's server-issued QR code or enter its token"><QrCodeCapture onValue={setQrCheckInToken} disabled={!canManageAttendance || saving} /><label className="form-field" style={{ marginTop: 9 }}><span className="form-label">QR token</span><input className="form-control" value={qrCheckInToken} onChange={(event) => setQrCheckInToken(event.target.value)} placeholder="Server-issued check-in token" /></label><button className="button button-secondary" style={{ marginTop: 10 }} disabled={saving || !canManageAttendance || !qrCheckInToken.trim()} onClick={() => void qrCheckIn()}>Validate token and check in</button></Panel>
      </div>
      <Panel title="QR check-out" subtitle="Scan a server-issued check-out token. The API must reject unmatched or duplicate check-outs."><QrCodeCapture onValue={setQrCheckOutToken} disabled={!canManageAttendance || saving} /><label className="form-field" style={{ marginTop: 9 }}><span className="form-label">QR token</span><input className="form-control" value={qrCheckOutToken} onChange={(event) => setQrCheckOutToken(event.target.value)} placeholder="Server-issued check-out token" /></label><button className="button button-secondary" style={{ marginTop: 10 }} disabled={saving || !canManageAttendance || !qrCheckOutToken.trim()} onClick={() => void qrCheckOut()}>Validate token and check out</button></Panel>
    </>}
    {selectedCamp && canCorrectAttendance && <form className="panel" onSubmit={saveManualAttendance}><div className="panel-pad"><h2 className="panel-title">Manual attendance entry</h2><p className="panel-subtitle">Administrator entries with historical times require a reason and must be retained in the server audit history.</p><div className="form-grid"><label className="form-field"><span className="form-label">Person name *</span><input className="form-control" required value={manualPersonName} onChange={(event) => setManualPersonName(event.target.value)} /></label><label className="form-field"><span className="form-label">Role *</span><select className="form-control" value={manualRole} onChange={(event) => setManualRole(event.target.value as AttendanceRecord["role"])}>{["Doctor", "Assistant", "Staff", "Volunteer"].map((item) => <option key={item}>{item}</option>)}</select></label><label className="form-field"><span className="form-label">Check-in time *</span><input className="form-control" type="datetime-local" required value={manualCheckIn} onChange={(event) => setManualCheckIn(event.target.value)} /></label><label className="form-field"><span className="form-label">Check-out time</span><input className="form-control" type="datetime-local" value={manualCheckOut} onChange={(event) => setManualCheckOut(event.target.value)} /></label><label className="form-field full"><span className="form-label">Reason *</span><textarea className="form-control" required value={manualReason} onChange={(event) => setManualReason(event.target.value)} /></label></div></div><div className="modal-footer"><button className="button button-primary" disabled={saving || !canCorrectAttendance}>{saving ? "Saving…" : "Save manual attendance"}</button></div></form>}
    {(error || notice) && <div className={`notice-banner ${error ? "api-disconnected" : ""}`} role={error ? "alert" : "status"}>{error || notice}</div>}
    {missingCheckouts.length > 0 && <div className="notice-banner api-disconnected" role="alert">{missingCheckouts.length} attendee(s) have checked in but have no check-out time.</div>}
    {correction && <form className="panel" onSubmit={saveCorrection}><div className="panel-pad"><h2 className="panel-title">Correct attendance · {correction.personName}</h2><p className="panel-subtitle">Corrections require administrator permission and a reason recorded in the API audit log.</p><div className="form-grid"><label className="form-field"><span className="form-label">Check-in</span><input className="form-control" type="datetime-local" value={correctedCheckIn} onChange={(event) => setCorrectedCheckIn(event.target.value)} /></label><label className="form-field"><span className="form-label">Check-out</span><input className="form-control" type="datetime-local" value={correctedCheckOut} onChange={(event) => setCorrectedCheckOut(event.target.value)} /></label><label className="form-field full"><span className="form-label">Correction reason *</span><textarea className="form-control" required value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} /></label></div></div><div className="modal-footer"><button className="button button-secondary" type="button" onClick={() => setCorrection(null)}>Cancel</button><button className="button button-primary" disabled={saving || !canCorrectAttendance}>{saving ? "Submitting…" : "Submit correction to API"}</button></div></form>}
    {selectedCamp && canReadAttendance && <Panel title="Attendance records" subtitle="Hours are calculated from the saved individual check-in/out times" action={<button className="button button-secondary" onClick={refresh}>Refresh</button>} padded={false}><ResourceState status={attendance.status} error={attendance.error} empty="No attendance records for this camp yet.">{attendance.data && <DataTable columns={[{ key: "personName", label: "Person" }, { key: "role", label: "Role" }, { key: "checkInAt", label: "Check-in", render: (row: AttendanceRecord) => row.checkInAt ? new Date(row.checkInAt).toLocaleString() : "Not checked in" }, { key: "checkOutAt", label: "Check-out", render: (row: AttendanceRecord) => row.checkOutAt ? new Date(row.checkOutAt).toLocaleString() : "Missing" }, { key: "totalHours", label: "Hours", render: (row: AttendanceRecord) => row.totalHours ?? "—" }, { key: "status", label: "Status", render: (row: AttendanceRecord) => <StatusPill status={row.status.replaceAll("_", " ")} /> }, { key: "action", label: "Action", render: (row: AttendanceRecord) => <span className="location-actions">{row.checkInAt && !row.checkOutAt && <button className="button button-secondary" disabled={!canManageAttendance || saving} onClick={() => void checkOut(row)}>Check out</button>}{canCorrectAttendance && <><button className="button button-quiet" onClick={() => startCorrection(row)}>Correct</button><button className="button button-quiet" onClick={() => setHistoryRecord(row)}>History</button></>}</span> }]} rows={attendanceRows} rowKey={(row) => row.id} empty="No attendance records for this camp yet." />}</ResourceState></Panel>}
    {historyRecord && canCorrectAttendance && <AttendanceHistoryPanel record={historyRecord} />}
  </div>;
}

function AttendanceHistoryPanel({ record }: { record: AttendanceRecord }) {
  const history = useApiResource<AttendanceAuditEntry[]>(() => healthApi.attendanceHistory(record.id).then((result) => result.data), undefined, record.id);
  const timeRange = (checkIn: string | null, checkOut: string | null) => `${checkIn ? new Date(checkIn).toLocaleString() : "Missing"} → ${checkOut ? new Date(checkOut).toLocaleString() : "Missing"}`;
  return <Panel title={`Attendance history · ${record.personName}`} subtitle="Administrator corrections and manual entries returned by the API" padded={false}><ResourceState status={history.status} error={history.error} empty="No attendance audit entries are available.">{history.data && <DataTable columns={[{ key: "changedAt", label: "Changed", render: (entry: AttendanceAuditEntry) => new Date(entry.changedAt).toLocaleString() }, { key: "actorName", label: "Administrator" }, { key: "action", label: "Action" }, { key: "previous", label: "Previous times", render: (entry: AttendanceAuditEntry) => timeRange(entry.previousCheckInAt, entry.previousCheckOutAt) }, { key: "current", label: "Saved times", render: (entry: AttendanceAuditEntry) => timeRange(entry.newCheckInAt, entry.newCheckOutAt) }, { key: "reason", label: "Reason" }]} rows={history.data} rowKey={(entry) => entry.id} empty="No attendance audit entries are available." />}</ResourceState></Panel>;
}
