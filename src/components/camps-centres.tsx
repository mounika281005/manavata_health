"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, ClipboardCheck, Copy, Download, Edit, FilePlus2, ImagePlus, MapPin, Printer, Search, Trash2, UploadCloud, Users } from "lucide-react";
import { LocationMap } from "@/components/location-map";
import { PageHeader, Panel, SearchFilter, DataTable, StatusPill } from "@/components/ui";
import { BackendConnectionNotice, ResourceState } from "@/components/api-state";
import { VillageSelect } from "@/components/village-select";
import { useApiResource } from "@/hooks/use-api-resource";
import { useVillageStore } from "@/hooks/use-villages";
import { approvedDoctorNames, campServiceOptions } from "@/data/masters";
import { healthApi } from "@/services/api/health-service";
import { hasValidCoordinates, normalizeLocationName } from "@/lib/location-utils";
import type { AttendanceRecord, Camp, Doctor, HealthCentre, Patient } from "@/types/domain";

const campList = () => healthApi.camps().then((result) => result.data);
const fmtDate = (value: string) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export function CampsPage({ dailyOnly = false }: { dailyOnly?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [villageFilter, setVillageFilter] = useState("All villages");
  const [countryFilter, setCountryFilter] = useState("All countries");
  const [stateFilter, setStateFilter] = useState("All states");
  const [districtFilter, setDistrictFilter] = useState("All districts");
  const [centreFilter, setCentreFilter] = useState("All health centres");
  const isNew = pathname.endsWith("/new");
  const resource = useApiResource<Camp[]>(campList);
  const centres = useApiResource<HealthCentre[]>(() => healthApi.centres().then((result) => result.data));
  if (isNew) return <CampEntryPage />;
  const sourceRows = resource.data ?? [];
  const villages = [...new Set(sourceRows.map((camp) => camp.village))].sort();
  const countries = [...new Set(sourceRows.map((camp) => camp.country).filter(Boolean))].sort();
  const states = [...new Set(sourceRows.map((camp) => camp.state).filter(Boolean))].sort();
  const districts = [...new Set(sourceRows.map((camp) => camp.district).filter(Boolean))].sort();
  const centreIds = [...new Set(sourceRows.map((camp) => camp.centreId).filter(Boolean))].sort();
  const centreNames = new Map((centres.data ?? []).map((centre) => [centre.id, centre.name]));
  const rows = sourceRows.filter((camp) => (!dailyOnly || camp.category === "Medical Camp") && (statusFilter === "All statuses" || camp.status === statusFilter) && (villageFilter === "All villages" || camp.village === villageFilter) && (countryFilter === "All countries" || camp.country === countryFilter) && (stateFilter === "All states" || camp.state === stateFilter) && (districtFilter === "All districts" || camp.district === districtFilter) && (centreFilter === "All health centres" || camp.centreId === centreFilter) && `${camp.name} ${camp.village} ${camp.id}`.toLowerCase().includes(search.toLowerCase()));
  const emptyText = dailyOnly ? "No medical camps recorded yet." : "No camps recorded yet.";

  return <div className="content">
    <PageHeader eyebrow={dailyOnly ? "Daily operations" : "Camp operations"} title={dailyOnly ? "Daily Medical Camps" : "All Camps"} description="Camp records are loaded from the Manavata API. This page does not create browser-only records." actions={<Link className="button button-primary" href="/camps/new"><FilePlus2 size={14} /> Camp entry form</Link>} />
    <BackendConnectionNotice />
    <div className="filters-row"><SearchFilter value={search} onChange={setSearch} placeholder="Search saved camps" /><select className="filter-select" value={countryFilter} onChange={(event) => setCountryFilter(event.target.value)}><option>All countries</option>{countries.map((value) => <option key={value}>{value}</option>)}</select><select className="filter-select" value={stateFilter} onChange={(event) => setStateFilter(event.target.value)}><option>All states</option>{states.map((value) => <option key={value}>{value}</option>)}</select><select className="filter-select" value={districtFilter} onChange={(event) => setDistrictFilter(event.target.value)}><option>All districts</option>{districts.map((value) => <option key={value}>{value}</option>)}</select><select className="filter-select" value={centreFilter} onChange={(event) => setCentreFilter(event.target.value)}><option>All health centres</option>{centreIds.map((value) => <option key={value} value={value}>{centreNames.get(value) ?? value}</option>)}</select><select className="filter-select" value={villageFilter} onChange={(event) => setVillageFilter(event.target.value)}><option>All villages</option>{villages.map((value) => <option key={value}>{value}</option>)}</select><select className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All statuses</option>{["Planned", "Upcoming", "Ongoing", "Completed", "Cancelled"].map((status) => <option key={status}>{status}</option>)}</select><button className="button button-secondary" onClick={resource.reload}>Refresh</button></div>
    <Panel title={dailyOnly ? "Medical camp register" : "Camp register"} subtitle={`${rows.length} records returned by the API`} padded={false}>
      <ResourceState status={resource.status} error={resource.error} empty={emptyText}>
        <DataTable columns={[{ key: "date", label: "Date", sortValue: (camp: Camp) => camp.date, render: (camp: Camp) => fmtDate(camp.date) }, { key: "name", label: "Camp", render: (camp: Camp) => <Link className="row-link" href={`/camps/${camp.id}`}>{camp.name}</Link> }, { key: "village", label: "Village / venue", render: (camp: Camp) => <>{camp.village}<span className="table-secondary">{camp.venue || "Venue not recorded"}</span></> }, { key: "doctors", label: "Doctors", render: (camp: Camp) => camp.doctors.join(", ") || "Not recorded" }, { key: "patients", label: "Patients", render: (camp: Camp) => camp.totalPatients ?? camp.participants ?? 0 }, { key: "status", label: "Status", render: (camp: Camp) => <StatusPill status={camp.status} /> }]} rows={rows} rowKey={(camp) => camp.id} empty={emptyText} />
      </ResourceState>
    </Panel>
  </div>;
}

export function DailyMedicalCampsPage() { return <CampsPage dailyOnly />; }

export function CampEntryPage() {
  const router = useRouter();
  const { villages } = useVillageStore();
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const doctorRecords = useApiResource<Doctor[]>(() => healthApi.doctors().then((result) => result.data));
  const canCreate = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("camps:write");
  const canManageVillages = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("villages:write");
  const canOverrideCampCounts = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("camps:override-counts");
  const [title, setTitle] = useState("");
  const [village, setVillage] = useState("");
  const [venue, setVenue] = useState("");
  const [date, setDate] = useState("");
  const [services, setServices] = useState<string[]>([]);
  const [otherService, setOtherService] = useState("");
  const [totalPatients, setTotalPatients] = useState("");
  const [oldCases, setOldCases] = useState("");
  const [newCases, setNewCases] = useState("");
  const [firstCaseSheetNumber, setFirstCaseSheetNumber] = useState("");
  const [lastCaseSheetNumber, setLastCaseSheetNumber] = useState("");
  const [selectedDoctors, setSelectedDoctors] = useState<string[]>([]);
  const [assistantStaff, setAssistantStaff] = useState("");
  const [volunteers, setVolunteers] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [description, setDescription] = useState("");
  const [remarks, setRemarks] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [reportEvidenceFiles, setReportEvidenceFiles] = useState<File[]>([]);
  const [reportEvidencePreviews, setReportEvidencePreviews] = useState<string[]>([]);
  const [overrideReason, setOverrideReason] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);
  const selectedLocation = villages.find((item) => [item.name, ...item.aliases].some((alias) => normalizeLocationName(alias) === normalizeLocationName(village)));
  const doctorOptions = [...new Set([...approvedDoctorNames, ...(doctorRecords.data ?? []).map((doctor) => doctor.name)])];
  const mismatch = totalPatients !== "" && oldCases !== "" && newCases !== "" && Number(totalPatients) !== Number(oldCases) + Number(newCases);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  useEffect(() => {
    const urls = reportEvidenceFiles.map((file) => URL.createObjectURL(file));
    setReportEvidencePreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [reportEvidenceFiles]);

  const toggle = (value: string, values: string[], setValues: (values: string[]) => void) => setValues(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (!canCreate) { setFormError("The server has not confirmed permission to create camps. No submission was made."); return; }
    if (!selectedLocation) { setFormError("Choose a village from the approved village master."); return; }
    if (endTime <= startTime) { setFormError("Camp end time must be later than its start time."); return; }
    if (mismatch && !canOverrideCampCounts) { setFormError("Only an administrator with camp-count override permission can submit a mismatch."); return; }
    if (mismatch && !overrideReason.trim()) { setFormError("Total patients must equal old cases plus new cases. An administrator override requires a recorded explanation."); return; }
    if (!services.length) { setFormError("Select at least one service provided at the camp."); return; }
    if (!selectedDoctors.length) { setFormError("Select at least one attending doctor."); return; }
    const serviceList = [...services.filter((item) => item !== "Other services"), ...(services.includes("Other services") && otherService.trim() ? [otherService.trim()] : [])];
    const doctorList = selectedDoctors;
    if (services.includes("Other services") && !otherService.trim()) { setFormError("Enter the additional service name."); return; }
    setSaving(true);
    try {
      const form = new FormData();
      form.append("camp", JSON.stringify({ title: title.trim(), name: title.trim(), category: "Medical Camp", locationId: selectedLocation.id, centreId: selectedLocation.healthCentreId, village: selectedLocation.name, district: selectedLocation.district, mandal: selectedLocation.mandal, state: selectedLocation.state, country: selectedLocation.country, latitude: hasValidCoordinates(selectedLocation) ? selectedLocation.latitude : null, longitude: hasValidCoordinates(selectedLocation) ? selectedLocation.longitude : null, venue: venue.trim(), date, services: serviceList, totalPatients: Number(totalPatients), participants: Number(totalPatients), oldCases: Number(oldCases), returningCases: Number(oldCases), newCases: Number(newCases), firstCaseSheetNumber: firstCaseSheetNumber.trim() || null, lastCaseSheetNumber: lastCaseSheetNumber.trim(), doctors: doctorList, assistantStaff: assistantStaff.split(/[,\n]/).map((item) => item.trim()).filter(Boolean).map((name) => ({ name, role: "Assistant" })), volunteerAttendees: volunteers.split(/[,\n]/).map((item) => item.trim()).filter(Boolean).map((name) => ({ name, role: "Volunteer" })), startTime, endTime, description: description.trim(), remarks: remarks.trim() || null, caseCountOverrideReason: mismatch ? overrideReason.trim() : null, status: "Completed" }));
      files.forEach((file) => form.append("photos", file, file.name));
      reportEvidenceFiles.forEach((file) => form.append("reportEvidence", file, file.name));
      const saved = await healthApi.submitDailyCamp(form);
      router.push(`/daily-reports/${saved.report.id}`);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "The camp could not be saved. No local record was created.");
    } finally { setSaving(false); }
  };

  return <div className="content">
    <button className="back-link" onClick={() => router.push("/daily-camps")}><ArrowLeft size={13} /> Daily Medical Camps</button>
    <PageHeader eyebrow="Camp operations" title="Camp entry form" description="Record one completed camp. Submission requires a connected API; photographs are sent as multipart files." />
    <BackendConnectionNotice />
    {!canCreate && <div className="notice-banner api-disconnected" role="status">Camp submission is disabled until the authenticated API confirms camps:write permission.</div>}
    <form className="panel location-editor" onSubmit={submit}>
      <div className="panel-pad"><div className="form-grid">
        <label className="form-field full"><span className="form-label">Camp title *</span><input className="form-control" required value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <div className="form-field"><span className="form-label">Village *</span><VillageSelect value={village} onChange={setVillage} required placeholder="Search the approved 45 village names" />{canManageVillages && <Link className="small-muted" href="/locations" target="_blank" style={{ display: "inline-flex", marginTop: 7 }}><MapPin size={12} /> Add or update a location</Link>}</div>
        <label className="form-field"><span className="form-label">Exact camp venue *</span><input className="form-control" required value={venue} onChange={(event) => setVenue(event.target.value)} /></label>
        <label className="form-field"><span className="form-label">Camp date *</span><input className="form-control" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label className="form-field"><span className="form-label">Camp start time *</span><input className="form-control" type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
        <label className="form-field"><span className="form-label">Camp end time *</span><input className="form-control" type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} /></label>
        {selectedLocation && <div className="form-field full"><div className="notice-banner">{selectedLocation.district ?? "District not supplied"} · {selectedLocation.mandal ?? "Mandal not supplied"} · {selectedLocation.state}{hasValidCoordinates(selectedLocation) ? ` · ${selectedLocation.latitude}, ${selectedLocation.longitude}` : " · Coordinates not verified"}</div></div>}
        {selectedLocation && <div className="form-field full"><span className="form-label">Village map preview</span><LocationMap locations={[selectedLocation]} height={190} /></div>}
        {selectedLocation?.verificationStatus === "needs_verification" && <div className="form-field full notice-banner api-disconnected" role="status">Warning: this location still needs verification. The camp can proceed, but no map coordinates will be treated as verified.</div>}
        {selectedLocation?.verificationStatus === "provisional" && <div className="form-field full notice-banner" role="status">This location has a provisional map pin. Confirm its position before relying on it for navigation.</div>}
        <div className="form-field full"><span className="form-label">Services provided *</span><div className="checkbox-list">{[...campServiceOptions, "Other services"].map((item) => <label key={item} className="check-item"><input type="checkbox" checked={services.includes(item)} onChange={() => toggle(item, services, setServices)} />{item}</label>)}</div>{services.includes("Other services") && <input className="form-control" style={{ marginTop: 8 }} value={otherService} onChange={(event) => setOtherService(event.target.value)} placeholder="Other service" />}</div>
        <label className="form-field"><span className="form-label">Total patients *</span><input className="form-control" type="number" min="0" required value={totalPatients} onChange={(event) => setTotalPatients(event.target.value)} /></label>
        <label className="form-field"><span className="form-label">Old cases *</span><input className="form-control" type="number" min="0" required value={oldCases} onChange={(event) => setOldCases(event.target.value)} /></label>
        <label className="form-field"><span className="form-label">New cases *</span><input className="form-control" type="number" min="0" required value={newCases} onChange={(event) => setNewCases(event.target.value)} /></label>
        <label className="form-field"><span className="form-label">First case sheet number</span><input className="form-control" value={firstCaseSheetNumber} onChange={(event) => setFirstCaseSheetNumber(event.target.value)} /></label>
        <label className="form-field"><span className="form-label">Last case sheet number *</span><input className="form-control" required value={lastCaseSheetNumber} onChange={(event) => setLastCaseSheetNumber(event.target.value)} /></label>
        {mismatch && <div className="form-field full location-verification-warning notice-banner" role="alert">Patient total does not match old cases + new cases ({Number(oldCases) + Number(newCases)}). Admin override needs an explanation and server-side authorization.<label className="form-field"><span className="form-label">Override explanation *</span><textarea className="form-control" required value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} /></label></div>}
        <div className="form-field full"><span className="form-label">Doctor(s) attended *</span><div className="checkbox-list">{doctorOptions.map((name) => <label key={name} className="check-item"><input type="checkbox" checked={selectedDoctors.includes(name)} onChange={() => toggle(name, selectedDoctors, setSelectedDoctors)} />{name}</label>)}</div><Link className="small-muted" href="/doctors/new" style={{ display: "inline-flex", marginTop: 7 }}>Add a doctor to the Doctor Master</Link></div>
        <label className="form-field"><span className="form-label">Assistant and other staff</span><textarea className="form-control" value={assistantStaff} onChange={(event) => setAssistantStaff(event.target.value)} placeholder="Enter actual staff names" /></label>
        <label className="form-field"><span className="form-label">Volunteers attended</span><textarea className="form-control" value={volunteers} onChange={(event) => setVolunteers(event.target.value)} placeholder="Enter actual volunteer names" /></label>
        <label className="form-field full"><span className="form-label">Camp description</span><textarea className="form-control" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <label className="form-field full"><span className="form-label">Remarks</span><textarea className="form-control" value={remarks} onChange={(event) => setRemarks(event.target.value)} /></label>
        <label className="form-field full"><span className="form-label">Camp photographs · JPG, JPEG, PNG, WEBP</span><input className="form-control" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple onChange={(event) => { const selected = Array.from(event.target.files ?? []); const invalid = selected.find((file) => !/\.(jpe?g|png|webp)$/i.test(file.name) || (file.type && !["image/jpeg", "image/png", "image/webp"].includes(file.type))); if (invalid) { setFiles([]); setFormError(`${invalid.name} is not a supported camp image. Use JPG, JPEG, PNG or WEBP.`); } else { setFormError(""); setFiles(selected); } }} /><span className="small-muted">Previews stay in this browser until a connected API accepts the upload.</span></label>
        {previews.length > 0 && <div className="form-field full"><div className="file-previews">{previews.map((url, index) => <div className="file-preview" key={`${url}-${index}`}><img src={url} alt={`Camp photo preview ${index + 1}`} /><span>{files[index]?.name}</span><button type="button" className="button button-quiet" onClick={() => setFiles((previous) => previous.filter((_, current) => current !== index))}>Remove</button></div>)}</div></div>}
        <label className="form-field full"><span className="form-label">Handwritten or WhatsApp report image · optional supporting evidence</span><input className="form-control" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple onChange={(event) => { const selected = Array.from(event.target.files ?? []); const invalid = selected.find((file) => !/\.(jpe?g|png|webp)$/i.test(file.name) || (file.type && !["image/jpeg", "image/png", "image/webp"].includes(file.type))); if (invalid) { setReportEvidenceFiles([]); setFormError(`${invalid.name} is not a supported report image.`); } else { setFormError(""); setReportEvidenceFiles(selected); } }} /><span className="small-muted">The original image is uploaded as evidence. No text is extracted or accepted as confirmed data.</span></label>
        {reportEvidencePreviews.length > 0 && <div className="form-field full"><div className="file-previews">{reportEvidencePreviews.map((url, index) => <div className="file-preview" key={`${url}-${index}`}><img src={url} alt={`Report evidence preview ${index + 1}`} /><span>{reportEvidenceFiles[index]?.name}</span><button type="button" className="button button-quiet" onClick={() => setReportEvidenceFiles((previous) => previous.filter((_, current) => current !== index))}>Remove</button></div>)}</div></div>}
        {formError && <div className="form-field full location-form-error" role="alert">{formError}</div>}
      </div></div>
      <div className="modal-footer"><button type="button" className="button button-secondary" onClick={() => router.push("/daily-camps")}>Cancel</button><button className="button button-primary" type="submit" disabled={saving || !canCreate}><UploadCloud size={14} />{saving ? "Submitting…" : "Submit camp to server"}</button></div>
    </form>
  </div>;
}

function CampReportActions({ camp, canViewAttendance }: { camp: Camp; canViewAttendance: boolean }) {
  const attendance = useApiResource<AttendanceRecord[]>(() => canViewAttendance ? healthApi.attendance(camp.id).then((result) => result.data) : Promise.resolve([]), undefined, `${camp.id}:${canViewAttendance}`);
  const [message, setMessage] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const durationMinutes = (time: string) => { const [hours, minutes] = time.split(":").map(Number); return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : NaN; };
  const start = durationMinutes(camp.startTime); const end = durationMinutes(camp.endTime);
  const campDuration = Number.isFinite(start) && Number.isFinite(end) && end > start ? `${Math.floor((end - start) / 60)}h ${(end - start) % 60}m` : "Not recorded";
  const copySummary = async () => {
    const lines = ["MANAVATA · HEALTH & MEDICAL CAMP REPORT", camp.name, `Date: ${fmtDate(camp.date)}`, `Village: ${camp.village}`, `Venue: ${camp.venue || "Not recorded"}`, `Total patients: ${camp.totalPatients ?? camp.participants ?? 0}`, `Old cases: ${camp.oldCases ?? camp.returningCases ?? 0}`, `New cases: ${camp.newCases ?? 0}`, `Case sheets: ${camp.firstCaseSheetNumber || "Not recorded"} – ${camp.lastCaseSheetNumber || "Not recorded"}`, `Doctors: ${camp.doctors.join(", ") || "Not recorded"}`, `Assistant and staff: ${camp.assistantStaff?.map((person) => person.name).join(", ") || "Not recorded"}`, `Volunteers: ${camp.volunteerAttendees?.map((person) => person.name).join(", ") || "Not recorded"}`, `Services: ${camp.services.join(", ") || "Not recorded"}`, `Camp timing: ${camp.startTime} – ${camp.endTime}`, `Total camp duration: ${campDuration}`, ...(camp.photoUrls?.length ? [`Camp photo: ${camp.photoUrls[0]}`] : [])];
    if (canViewAttendance && (attendance.status === "ready" || attendance.status === "empty")) lines.push(`Attendance: ${attendance.data?.length ? attendance.data.map((row) => `${row.personName} (${row.role}), ${row.checkInAt ? new Date(row.checkInAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "no check-in"}–${row.checkOutAt ? new Date(row.checkOutAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "no check-out"}${typeof row.totalHours === "number" ? ` · ${row.totalHours} hours` : ""}`).join("; ") : "No attendance records saved"}`);
    if (camp.remarks) lines.push(`Remarks: ${camp.remarks}`);
    try { await navigator.clipboard.writeText(lines.join("\n")); setMessage("Saved camp summary copied for WhatsApp."); }
    catch { setMessage("Clipboard access is unavailable in this browser."); }
  };
  const downloadPdf = async () => {
    setPdfBusy(true); setMessage("");
    try {
      const report = await healthApi.generateCampReport({ type: "daily_camp", campId: camp.id });
      const file = await healthApi.downloadReport(report.id, "pdf");
      const url = URL.createObjectURL(file); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${camp.id}-camp-report.pdf`; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000); setMessage("PDF report downloaded from the server.");
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "PDF report could not be downloaded."); }
    finally { setPdfBusy(false); }
  };
  return <div className="filters-row" style={{ justifyContent: "flex-end" }}><button className="button button-secondary" onClick={() => void copySummary()}><Copy size={13} /> Share WhatsApp summary</button><button className="button button-secondary" onClick={() => window.print()}><Printer size={13} /> Print report</button><button className="button button-secondary" disabled={pdfBusy} onClick={() => void downloadPdf()}><Download size={13} />{pdfBusy ? "Preparing PDF…" : "Download PDF"}</button>{message && <span className="small-muted" role="status">{message}</span>}</div>;
}

function CampEditForm({ camp, onCancel, onSaved }: { camp: Camp; onCancel: () => void; onSaved: () => void }) {
  const router = useRouter();
  const { villages } = useVillageStore();
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const doctorRecords = useApiResource<Doctor[]>(() => healthApi.doctors().then((result) => result.data));
  const canEdit = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("camps:write");
  const [name, setName] = useState(camp.name);
  const [village, setVillage] = useState(camp.village);
  const [venue, setVenue] = useState(camp.venue ?? "");
  const [date, setDate] = useState(camp.date);
  const [startTime, setStartTime] = useState(camp.startTime);
  const [endTime, setEndTime] = useState(camp.endTime);
  const [services, setServices] = useState(camp.services);
  const [totalPatients, setTotalPatients] = useState(String(camp.totalPatients ?? camp.participants ?? 0));
  const [oldCases, setOldCases] = useState(String(camp.oldCases ?? camp.returningCases ?? 0));
  const [newCases, setNewCases] = useState(String(camp.newCases ?? 0));
  const [firstCaseSheet, setFirstCaseSheet] = useState(camp.firstCaseSheetNumber ?? "");
  const [lastCaseSheet, setLastCaseSheet] = useState(camp.lastCaseSheetNumber ?? "");
  const [doctors, setDoctors] = useState(camp.doctors);
  const [assistantNames, setAssistantNames] = useState(camp.assistantStaff?.map((person) => person.name).join(", ") ?? "");
  const [volunteerNames, setVolunteerNames] = useState(camp.volunteerAttendees?.map((person) => person.name).join(", ") ?? "");
  const [description, setDescription] = useState(camp.description);
  const [remarks, setRemarks] = useState(camp.remarks ?? "");
  const [overrideReason, setOverrideReason] = useState(camp.caseCountOverrideReason ?? "");
  const [removedPhotos, setRemovedPhotos] = useState<string[]>([]);
  const [removedReportEvidence, setRemovedReportEvidence] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [reportEvidenceFiles, setReportEvidenceFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [reportEvidencePreviews, setReportEvidencePreviews] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selectedLocation = villages.find((location) => location.id === camp.locationId) ?? villages.find((location) => normalizeLocationName(location.name) === normalizeLocationName(village));
  const mismatch = Number(totalPatients) !== Number(oldCases) + Number(newCases);
  useEffect(() => { const urls = files.map((file) => URL.createObjectURL(file)); setPreviews(urls); return () => urls.forEach((url) => URL.revokeObjectURL(url)); }, [files]);
  useEffect(() => { const urls = reportEvidenceFiles.map((file) => URL.createObjectURL(file)); setReportEvidencePreviews(urls); return () => urls.forEach((url) => URL.revokeObjectURL(url)); }, [reportEvidenceFiles]);
  const toggle = (value: string, values: string[], setValues: (next: string[]) => void) => setValues(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    if (!canEdit) { setError("The server has not confirmed administrator permission to edit camps. No update was submitted."); return; }
    if (!selectedLocation) { setError("Choose a village from the approved location master."); return; }
    if (endTime <= startTime) { setError("Camp end time must be later than its start time."); return; }
    if (mismatch && (!permissions.data?.permissions.includes("camps:override-counts") || !overrideReason.trim())) { setError("Patient totals must match, or an authorized administrator must provide an override explanation."); return; }
    setSaving(true);
    try {
      const form = new FormData();
      const splitNames = (value: string, role: "Assistant" | "Volunteer") => value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean).map((personName) => ({ name: personName, role }));
      form.append("camp", JSON.stringify({ ...camp, name: name.trim(), category: camp.category, locationId: selectedLocation.id, village: selectedLocation.name, district: selectedLocation.district, mandal: selectedLocation.mandal, state: selectedLocation.state, country: selectedLocation.country, latitude: hasValidCoordinates(selectedLocation) ? selectedLocation.latitude : null, longitude: hasValidCoordinates(selectedLocation) ? selectedLocation.longitude : null, venue: venue.trim(), date, services, totalPatients: Number(totalPatients), participants: Number(totalPatients), oldCases: Number(oldCases), returningCases: Number(oldCases), newCases: Number(newCases), firstCaseSheetNumber: firstCaseSheet.trim() || null, lastCaseSheetNumber: lastCaseSheet.trim() || null, doctors, assistantStaff: splitNames(assistantNames, "Assistant"), volunteerAttendees: splitNames(volunteerNames, "Volunteer"), description: description.trim(), remarks: remarks.trim() || null, caseCountOverrideReason: mismatch ? overrideReason.trim() : null, removePhotoUrls: removedPhotos, removeReportEvidenceUrls: removedReportEvidence }));
      files.forEach((file) => form.append("photos", file, file.name));
      reportEvidenceFiles.forEach((file) => form.append("reportEvidence", file, file.name));
      await healthApi.updateCamp(camp.id, form);
      onSaved();
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The server did not confirm the camp update."); }
    finally { setSaving(false); }
  };
  const doctorOptions = [...new Set([...approvedDoctorNames, ...(doctorRecords.data ?? []).map((doctor) => doctor.name)])];
  const unlistedDoctorNames = doctors.filter((doctor) => !doctorOptions.includes(doctor));
  const serviceOptions = [...new Set([...campServiceOptions, ...camp.services])];
  return <div className="content"><PageHeader eyebrow="Camp operations" title={`Edit camp · ${camp.name}`} description="Changes and new photographs are submitted to the authenticated API; removing stored photos requires backend confirmation." /><BackendConnectionNotice />{!canEdit && <div className="notice-banner api-disconnected">Camp editing is disabled until the API confirms Admin and camps:write.</div>}<form className="panel location-editor" onSubmit={submit}><div className="panel-pad"><div className="form-grid">
    <label className="form-field"><span className="form-label">Camp title *</span><input className="form-control" required value={name} onChange={(event) => setName(event.target.value)} /></label><label className="form-field"><span className="form-label">Village *</span><VillageSelect value={village} onChange={setVillage} required /></label><label className="form-field"><span className="form-label">Venue</span><input className="form-control" value={venue} onChange={(event) => setVenue(event.target.value)} /></label><label className="form-field"><span className="form-label">Date *</span><input className="form-control" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label><label className="form-field"><span className="form-label">Start time *</span><input className="form-control" type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label><label className="form-field"><span className="form-label">End time *</span><input className="form-control" type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} /></label>
    {selectedLocation && <div className="form-field full"><LocationMap locations={[selectedLocation]} height={190} /></div>}
    <div className="form-field full"><span className="form-label">Services</span><div className="checkbox-list">{serviceOptions.map((item) => <label className="check-item" key={item}><input type="checkbox" checked={services.includes(item)} onChange={() => toggle(item, services, setServices)} />{item}</label>)}</div></div>
    <label className="form-field"><span className="form-label">Total patients</span><input className="form-control" type="number" min="0" value={totalPatients} onChange={(event) => setTotalPatients(event.target.value)} /></label><label className="form-field"><span className="form-label">Old cases</span><input className="form-control" type="number" min="0" value={oldCases} onChange={(event) => setOldCases(event.target.value)} /></label><label className="form-field"><span className="form-label">New cases</span><input className="form-control" type="number" min="0" value={newCases} onChange={(event) => setNewCases(event.target.value)} /></label><label className="form-field"><span className="form-label">First case sheet</span><input className="form-control" value={firstCaseSheet} onChange={(event) => setFirstCaseSheet(event.target.value)} /></label><label className="form-field"><span className="form-label">Last case sheet</span><input className="form-control" value={lastCaseSheet} onChange={(event) => setLastCaseSheet(event.target.value)} /></label>
    {mismatch && <label className="form-field full"><span className="form-label">Patient count override reason *</span><textarea className="form-control" value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} /></label>}
    <div className="form-field full"><span className="form-label">Doctors attended</span><div className="checkbox-list">{doctorOptions.map((doctor) => <label className="check-item" key={doctor}><input type="checkbox" checked={doctors.includes(doctor)} onChange={() => toggle(doctor, doctors, setDoctors)} />{doctor}</label>)}</div>{unlistedDoctorNames.length > 0 && <div className="notice-banner" style={{ marginTop: 8 }}>Existing assignment(s) outside the current Doctor Master are retained: {unlistedDoctorNames.join(", ")}. Add approved profiles in Doctor Master before using them for new camps.</div>}<Link className="small-muted" href="/doctors/new" style={{ display: "inline-flex", marginTop: 7 }}>Add a doctor to the Doctor Master</Link></div>
    <label className="form-field"><span className="form-label">Assistant and staff</span><textarea className="form-control" value={assistantNames} onChange={(event) => setAssistantNames(event.target.value)} /></label><label className="form-field"><span className="form-label">Volunteers</span><textarea className="form-control" value={volunteerNames} onChange={(event) => setVolunteerNames(event.target.value)} /></label><label className="form-field full"><span className="form-label">Description</span><textarea className="form-control" value={description} onChange={(event) => setDescription(event.target.value)} /></label><label className="form-field full"><span className="form-label">Remarks</span><textarea className="form-control" value={remarks} onChange={(event) => setRemarks(event.target.value)} /></label>
    <div className="form-field full"><span className="form-label">Saved photos</span>{camp.photoUrls?.length ? <div className="file-previews">{camp.photoUrls.map((url) => <label className="file-preview" key={url}><img src={url} alt={`${camp.name} saved camp`} /><span><input type="checkbox" checked={removedPhotos.includes(url)} onChange={() => toggle(url, removedPhotos, setRemovedPhotos)} /> Remove this photo</span></label>)}</div> : <span className="small-muted">No stored camp photos.</span>}</div>
    <label className="form-field full"><span className="form-label">Add replacement or additional photos</span><input className="form-control" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple onChange={(event) => { const selected = Array.from(event.target.files ?? []); const invalid = selected.find((file) => !/\.(jpe?g|png|webp)$/i.test(file.name) || (file.type && !["image/jpeg", "image/png", "image/webp"].includes(file.type))); if (invalid) { setError(`${invalid.name} is not a supported camp image.`); setFiles([]); } else { setError(""); setFiles(selected); } }} /></label>
    {previews.length > 0 && <div className="form-field full"><div className="file-previews">{previews.map((url, index) => <div className="file-preview" key={url}><img src={url} alt={`Replacement camp photo ${index + 1}`} /><span>{files[index]?.name}</span></div>)}</div></div>}{error && <div className="form-field full location-form-error" role="alert">{error}</div>}
    <div className="form-field full"><span className="form-label">Saved handwritten / WhatsApp report evidence</span>{camp.reportEvidenceUrls?.length ? <div className="file-previews">{camp.reportEvidenceUrls.map((url) => <label className="file-preview" key={url}><img src={url} alt={`${camp.name} report evidence`} /><span><input type="checkbox" checked={removedReportEvidence.includes(url)} onChange={() => toggle(url, removedReportEvidence, setRemovedReportEvidence)} /> Remove evidence</span></label>)}</div> : <span className="small-muted">No report evidence image attached.</span>}</div>
    <label className="form-field full"><span className="form-label">Add report evidence images</span><input className="form-control" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple onChange={(event) => { const selected = Array.from(event.target.files ?? []); const invalid = selected.find((file) => !/\.(jpe?g|png|webp)$/i.test(file.name) || (file.type && !["image/jpeg", "image/png", "image/webp"].includes(file.type))); if (invalid) { setError(`${invalid.name} is not a supported report image.`); setReportEvidenceFiles([]); } else { setError(""); setReportEvidenceFiles(selected); } }} /></label>
    {reportEvidencePreviews.length > 0 && <div className="form-field full"><div className="file-previews">{reportEvidencePreviews.map((url, index) => <div className="file-preview" key={url}><img src={url} alt={`Report evidence preview ${index + 1}`} /><span>{reportEvidenceFiles[index]?.name}</span></div>)}</div></div>}
  </div></div><div className="modal-footer"><button type="button" className="button button-secondary" onClick={onCancel}>Cancel</button><button className="button button-primary" disabled={saving || !canEdit}>{saving ? "Submitting…" : "Save camp changes to API"}</button></div></form></div>;
}

export function CampDetail({ id }: { id: string }) {
  const router = useRouter();
  const record = useApiResource<Camp>(() => healthApi.camp(id), () => false);
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const canEdit = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("camps:write");
  const canDelete = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("camps:delete");
  const canViewPatients = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("patients:read"));
  const canViewAttendance = permissions.status === "ready" && Boolean(permissions.data?.permissions.includes("attendance:read") || permissions.data?.permissions.includes("attendance:write"));
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deleteCamp = async () => { if (!canDelete) { setDeleteError("The server has not confirmed camp deletion permission."); return; } setDeleting(true); setDeleteError(""); try { await healthApi.deleteCamp(id); router.push("/camps"); } catch (cause) { setDeleteError(cause instanceof Error ? cause.message : "The server did not confirm camp deletion."); } finally { setDeleting(false); } };
  if (record.status !== "ready") return <div className="content"><button className="back-link" onClick={() => router.push("/camps")}><ArrowLeft size={13} /> All Camps</button><BackendConnectionNotice /><ResourceState status={record.status} error={record.error} empty="Camp record not found." /></div>;
  const camp = record.data!;
  if (editing) return <CampEditForm camp={camp} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); record.reload(); }} />;
  return <div className="content"><button className="back-link" onClick={() => router.push("/camps")}><ArrowLeft size={13} /> All Camps</button><PageHeader eyebrow={`${camp.id} · ${camp.category}`} title={camp.name} description={`${camp.village} · ${camp.venue || "Venue not recorded"} · ${fmtDate(camp.date)}`} /><BackendConnectionNotice />{(canEdit || canDelete || canViewAttendance || canViewPatients) && <div className="filters-row">{canViewAttendance && <Link className="button button-secondary" href={`/attendance?campId=${encodeURIComponent(camp.id)}`}><ClipboardCheck size={13} /> View attendance</Link>}{canViewPatients && <a className="button button-secondary" href="#camp-patients"><Users size={13} /> View patient records</a>}{canEdit && <button className="button button-secondary" onClick={() => setEditing(true)}><Edit size={13} /> Edit camp</button>}{canDelete && <button className="button button-danger" onClick={() => setConfirmDelete(true)}><Trash2 size={13} /> Delete camp</button>}</div>}{deleteError && <div className="notice-banner api-disconnected" role="alert">{deleteError}</div>}<CampReportActions camp={camp} canViewAttendance={canViewAttendance} /><div className="grid-2 equal"><Panel title="Camp details"><dl className="detail-list">{[["Total patients", camp.totalPatients ?? camp.participants], ["Old cases", camp.oldCases ?? camp.returningCases ?? 0], ["New cases", camp.newCases ?? 0], ["Case sheets", `${camp.firstCaseSheetNumber || "—"} – ${camp.lastCaseSheetNumber || "—"}`], ["Doctors", camp.doctors.join(", ") || "Not recorded"], ["Services", camp.services.join(", ") || "Not recorded"], ["Camp timing", `${camp.startTime} – ${camp.endTime}`], ["Assistant and staff", camp.assistantStaff?.map((person) => person.name).join(", ") || "Not recorded"], ["Volunteers", camp.volunteerAttendees?.map((person) => person.name).join(", ") || "Not recorded"], ["Remarks", camp.remarks || "—"]].map(([label, value]) => <div className="activity-item" key={label}><dt>{label}</dt><dd style={{ margin: "0 0 0 auto", textAlign: "right" }}>{value}</dd></div>)}</dl></Panel><Panel title="Camp photographs" subtitle="Original files are served from persistent backend storage">{camp.photoUrls?.length ? <div className="file-previews">{camp.photoUrls.map((url) => <a className="file-preview" href={url} download target="_blank" rel="noreferrer" key={url}><img src={url} alt={`${camp.name} camp`} /><span>Download photograph</span></a>)}</div> : <div className="empty-state"><ImagePlus size={20} /><strong>No camp photographs attached</strong></div>}</Panel></div><Panel title="Handwritten / WhatsApp report evidence" subtitle="Original supporting images are retained by backend storage">{camp.reportEvidenceUrls?.length ? <div className="file-previews">{camp.reportEvidenceUrls.map((url) => <a className="file-preview" href={url} download target="_blank" rel="noreferrer" key={url}><img src={url} alt={`${camp.name} report evidence`} /><span>Download original evidence</span></a>)}</div> : <div className="empty-state"><ImagePlus size={20} /><strong>No supporting report image attached</strong></div>}</Panel>{canViewPatients && <CampPatientRecords campId={camp.id} />}{confirmDelete && <div className="modal-backdrop" role="presentation"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="delete-camp-title"><div className="modal-header"><div><h2 className="modal-title" id="delete-camp-title">Delete this camp?</h2><p className="modal-copy">{camp.name} · {camp.village} · {fmtDate(camp.date)}. The API will recheck your permission before deleting.</p></div></div>{deleteError && <div className="location-form-error" role="alert">{deleteError}</div>}<div className="modal-footer"><button className="button button-secondary" type="button" disabled={deleting} onClick={() => setConfirmDelete(false)}>Cancel</button><button className="button button-danger" type="button" disabled={deleting} onClick={() => void deleteCamp()}>{deleting ? "Deleting…" : "Confirm delete"}</button></div></section></div>}</div>;
}

function CampPatientRecords({ campId }: { campId: string }) {
  const patients = useApiResource<Patient[]>(() => healthApi.campPatients(campId).then((result) => result.data), undefined, campId);
  return <div id="camp-patients"><Panel title="Patient records from this camp" subtitle="Only records linked to this camp by the protected API are shown" padded={false}><ResourceState status={patients.status} error={patients.error} empty="No patient visits are linked to this camp.">{patients.data && <DataTable columns={[{ key: "name", label: "Patient", render: (patient: Patient) => <Link className="row-link" href={`/patients/${patient.id}`}>{patient.name}</Link> }, { key: "fileNumber", label: "File number" }, { key: "caseSheet", label: "Case sheet" }, { key: "village", label: "Village" }, { key: "mobile", label: "Mobile" }]} rows={patients.data} rowKey={(patient) => patient.id} empty="No patient visits are linked to this camp." />}</ResourceState></Panel></div>;
}

export function CalendarPage() { return <CampsPage />; }

export function HealthCentresPage() {
  const resource = useApiResource<HealthCentre[]>(() => healthApi.centres().then((result) => result.data));
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const canManage = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("masters:manage");
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [district, setDistrict] = useState("");
  const [mandal, setMandal] = useState("");
  const [state, setState] = useState("Andhra Pradesh");
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      await healthApi.createHealthCentre({ name, code: code || null, address: address || null, district: district || null, mandal: mandal || null, state, country: "India" });
      setName(""); setCode(""); setAddress(""); setDistrict(""); setMandal(""); setState("Andhra Pradesh"); setCreating(false);
      resource.reload();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "The health centre was not saved.");
    } finally {
      setSaving(false);
    }
  };
  return <div className="content"><PageHeader eyebrow="Centre directory" title="Health Centres" description="Health centres are managed separately from villages; villages can be associated with a centre." actions={canManage ? <button className="button button-primary" onClick={() => setCreating((open) => !open)}>{creating ? "Cancel" : "Add health centre"}</button> : undefined} /><BackendConnectionNotice />{creating && canManage && <form className="panel panel-pad" onSubmit={submit}><h2 className="panel-title">Add health centre</h2><p className="small-muted">Create the centre record first, then associate villages from Village Master.</p><div className="form-grid"><label className="form-field"><span className="form-label">Centre name *</span><input className="form-control" required value={name} onChange={(event) => setName(event.target.value)} /></label><label className="form-field"><span className="form-label">Centre code</span><input className="form-control" value={code} onChange={(event) => setCode(event.target.value)} /></label><label className="form-field"><span className="form-label">Address</span><input className="form-control" value={address} onChange={(event) => setAddress(event.target.value)} /></label><label className="form-field"><span className="form-label">District</span><input className="form-control" value={district} onChange={(event) => setDistrict(event.target.value)} /></label><label className="form-field"><span className="form-label">Mandal</span><input className="form-control" value={mandal} onChange={(event) => setMandal(event.target.value)} /></label><label className="form-field"><span className="form-label">State</span><input className="form-control" value={state} onChange={(event) => setState(event.target.value)} /></label></div>{formError && <div className="notice-banner api-disconnected" role="alert">{formError}</div>}<div className="modal-footer"><button className="button button-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save health centre"}</button></div></form>}<Panel title="Health centre master"><ResourceState status={resource.status} error={resource.error} empty="No health centres recorded yet.">{resource.data && <DataTable columns={[{ key: "name", label: "Health centre", render: (item: HealthCentre) => <Link className="row-link" href={`/health-centres/${item.id}`}>{item.name}</Link> }, { key: "city", label: "City" }, { key: "district", label: "District" }, { key: "state", label: "State" }, { key: "villages", label: "Villages" }, { key: "camps", label: "Camps" }]} rows={resource.data} rowKey={(item) => item.id} empty="No health centres recorded yet." />}</ResourceState></Panel></div>;
}

export function CentreDetail({ id }: { id: string }) {
  const resource = useApiResource<HealthCentre>(() => healthApi.centre(id), () => false);
  return <div className="content"><BackendConnectionNotice /><ResourceState status={resource.status} error={resource.error} empty="Health centre record not found.">{resource.data && <><PageHeader title={resource.data.name} description={[resource.data.city, resource.data.district, resource.data.state].filter(Boolean).join(" · ")} /><Panel title="Centre information"><p>No activity is displayed until actual camp records are returned by the API.</p></Panel></>}</ResourceState></div>;
}

export function LocationsPage() { return <HealthCentresPage />; }

export function GalleryPage() {
  const camps = useApiResource<Camp[]>(campList);
  const gallery = useMemo(() => (camps.data ?? []).flatMap((camp) => (camp.photoUrls ?? []).map((url) => ({ camp, url }))), [camps.data]);
  return <div className="content"><PageHeader eyebrow="Camp photographs" title="Camp Gallery" description="Photographs are shown only when returned from persistent backend storage." /><BackendConnectionNotice /><Panel title="Saved camp photographs"><ResourceState status={camps.status} error={camps.error} empty="No camp photographs available yet."><div className="profile-grid">{gallery.map(({ camp, url }) => <a className="panel panel-pad" key={`${camp.id}-${url}`} href={url} target="_blank" rel="noreferrer"><img src={url} alt={camp.name} style={{ width: "100%", height: 220, objectFit: "cover", borderRadius: 8 }} /><h2 className="panel-title">{camp.name}</h2><p className="small-muted">{fmtDate(camp.date)} · {camp.village}</p></a>)}</div></ResourceState></Panel></div>;
}
