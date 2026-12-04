"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Download, FileSpreadsheet, FileUp, ShieldCheck } from "lucide-react";
import { BackendConnectionNotice, ResourceState } from "@/components/api-state";
import { DataTable, PageHeader, Panel, StatusPill } from "@/components/ui";
import { useApiResource } from "@/hooks/use-api-resource";
import { healthApi } from "@/services/api/health-service";
import { readSpreadsheet, createXlsxWorkbook, downloadBlob } from "@/lib/spreadsheet";
import { useVillageStore } from "@/hooks/use-villages";
import { useDemoMode } from "@/services/demo/demo-mode";
import type { Doctor, HealthCentre, Patient, PatientImportHistory } from "@/types/domain";
import { autoMapPatientColumns, importStatus, patientImportFields, patientTemplateHeaders, rowsToCsv, validateMappedRows, validatePatientValueRows, type PatientImportField, type PatientImportMapping, type PatientImportRow } from "@/services/patient-import/patient-import-service";

type Step = "upload" | "mapping" | "preview" | "confirm" | "results";
type DuplicateStrategy = "skip" | "update" | "new" | "review";
type MappingPreset = { name: string; columns: Partial<Record<PatientImportField, string>> };
const presetStorageKey = "manavata-patient-import-mapping-presets-v1";

function templateRows() {
  const headers = patientTemplateHeaders();
  const example = Array(headers.length).fill("");
  const put = (label: string, value: string) => { const index = headers.indexOf(label); if (index >= 0) example[index] = value; };
  put("Patient Name", "SYNTHETIC EXAMPLE — NOT A REAL PATIENT"); put("Patient ID", "DEMO-ONLY-001"); put("Gender", "Other"); put("Age", "40"); put("Village", "Lolla"); put("Mobile Number", "9000000000"); put("Email", "synthetic.example@example.invalid"); put("Health Problems", "Synthetic example only"); put("File Number", "DEMO-ONLY-FILE"); put("Case Sheet Number", "DEMO-ONLY-CASE");
  return { headers, example };
}

function downloadTemplate(format: "xlsx" | "csv") {
  const { headers, example } = templateRows();
  if (format === "csv") { downloadBlob(new Blob([rowsToCsv([headers, example])], { type: "text/csv;charset=utf-8" }), "manavata-patient-import-template.csv"); return; }
  const instructions: unknown[][] = [["Topic", "Instructions"], ["Required fields", "Patient Name is required. Keep one patient per row."], ["Dates", "Use YYYY-MM-DD or D/M/YYYY. Excel date cells are supported."], ["Gender", "Accepted: Male, Female, Other (M/F are also accepted)."], ["Village", "Use one of the approved Manavata village names; aliases are matched and display names are preserved."], ["Duplicates", "Patient ID, file number, case sheet, mobile, and name + age + village are checked. Existing data is never overwritten without an explicit admin action."], ["Example row", "The SYNTHETIC EXAMPLE row is ignored and is not a patient record."], ["Privacy", "Do not email or upload patient sheets to third-party spreadsheet parsers."]];
  downloadBlob(createXlsxWorkbook([{ name: "Patient Import", rows: [headers, example] }, { name: "Instructions", rows: instructions }]), "manavata-patient-import-template.xlsx");
}

const sizeLabel = (bytes: number) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
const stepNames: Array<[Step, string]> = [["upload", "Upload"], ["mapping", "Map columns"], ["preview", "Preview"], ["confirm", "Confirm"], ["results", "Results"]];

export function PatientImportPage() {
  const mode = useDemoMode();
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const canImport = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("patients:write") && permissions.data.permissions.includes("patients:read");
  const patients = useApiResource<Patient[]>(() => canImport ? healthApi.patients().then((result) => result.data) : Promise.resolve([]), undefined, canImport);
  const centres = useApiResource<HealthCentre[]>(() => canImport ? healthApi.centres().then((result) => result.data) : Promise.resolve([]), undefined, canImport);
  const doctors = useApiResource<Doctor[]>(() => canImport ? healthApi.doctors().then((result) => result.data) : Promise.resolve([]), undefined, canImport);
  const history = useApiResource<PatientImportHistory[]>(() => canImport ? healthApi.patientImportHistory().then((result) => result.data) : Promise.resolve([]), undefined, canImport);
  const locations = useVillageStore();
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [matrix, setMatrix] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<PatientImportMapping>({});
  const [rows, setRows] = useState<PatientImportRow[]>([]);
  const [presets, setPresets] = useState<MappingPreset[]>([]);
  const [presetName, setPresetName] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("");
  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>("skip");
  const [confirmPossibleDuplicates, setConfirmPossibleDuplicates] = useState(false);
  const [confirmUpdates, setConfirmUpdates] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resultRecord, setResultRecord] = useState<PatientImportHistory | null>(null);
  const [dragging, setDragging] = useState(false);
  const [previewPage, setPreviewPage] = useState(1);
  const headers = matrix[0] ?? [];
  const dataRows = matrix.slice(1);
  const previewPageSize = 25;
  const previewPageCount = Math.max(1, Math.ceil(rows.length / previewPageSize));
  const previewRows = rows.slice((previewPage - 1) * previewPageSize, previewPage * previewPageSize);
  const sourcesReady = [patients.status, centres.status, doctors.status].every((status) => status === "ready" || status === "empty") && ["connected", "empty", "disconnected"].includes(locations.status);
  const validCount = rows.filter((row) => !row.errors.length && !row.warnings.length && !row.possibleDuplicates.length && !row.inFileDuplicateRow && !row.templateExample && row.action === "import").length;
  const warningCount = rows.filter((row) => !row.errors.length && row.warnings.length && !row.possibleDuplicates.length && !row.inFileDuplicateRow && !row.templateExample).length;
  const errorCount = rows.filter((row) => row.errors.length > 0).length;
  const duplicateCount = rows.filter((row) => row.possibleDuplicates.length > 0 || row.inFileDuplicateRow).length;
  const updateCount = rows.filter((row) => !row.errors.length && row.action === "update" && row.duplicatePatientId).length;
  const newCount = rows.filter((row) => !row.errors.length && !row.templateExample && (row.action === "import" || row.action === "new")).length;
  const statusTone: Record<string, string> = { Valid: "status-submitted", Warning: "status-upcoming", Error: "status-cancelled", "Possible duplicate": "status-provisional", Skipped: "status-cancelled" };

  useEffect(() => {
    try { setPresets(JSON.parse(window.localStorage.getItem(presetStorageKey) ?? "[]") as MappingPreset[]); } catch { setPresets([]); }
  }, []);

  const runValidation = (nextMapping: PatientImportMapping) => { setRows(validateMappedRows(dataRows, nextMapping, patients.data ?? [], locations.villages, centres.data ?? [], doctors.data ?? [])); setPreviewPage(1); };
  const uploadFile = async (selected: File) => {
    setError(""); setNotice(""); setFile(null); setMatrix([]); setRows([]); setStep("upload"); setPreviewPage(1); setConfirmPossibleDuplicates(false); setConfirmUpdates(false); setDuplicateStrategy("skip");
    if (!canImport) { setError("Only an authorized administrator can import patient data."); return; }
    if (!sourcesReady) { setError("Wait for authorized patient, doctor, centre, and village records to load before parsing the file."); return; }
    if (!/\.(csv|xlsx)$/i.test(selected.name)) { setError("Choose a .csv or .xlsx file."); return; }
    if (selected.size > 10 * 1024 * 1024) { setError("Choose a file smaller than 10 MB."); return; }
    setBusy(true);
    try {
      const parsed = await readSpreadsheet(selected);
      const cleaned = parsed.filter((row) => row.some((cell) => cell.trim()));
      if (cleaned.length < 2) throw new Error("The file needs a header row and at least one patient row.");
      setFile(selected); setMatrix(cleaned);
      const nextMapping = autoMapPatientColumns(cleaned[0]); setMapping(nextMapping); setStep("mapping");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "This file could not be parsed in the browser."); }
    finally { setBusy(false); }
  };
  const updateMapping = (field: PatientImportField, indexText: string) => setMapping((current) => ({ ...current, [field]: indexText === "" ? null : Number(indexText) }));
  const savePreset = () => {
    if (!presetName.trim()) { setError("Enter a name for this mapping preset."); return; }
    const columns = Object.fromEntries(Object.entries(mapping).filter(([, index]) => index !== null && index !== undefined).map(([field, index]) => [field, headers[index as number]])) as MappingPreset["columns"];
    const updated = [...presets.filter((item) => item.name.toLocaleLowerCase() !== presetName.trim().toLocaleLowerCase()), { name: presetName.trim(), columns }];
    setPresets(updated); setSelectedPreset(presetName.trim());
    try { window.localStorage.setItem(presetStorageKey, JSON.stringify(updated)); setNotice("Column mapping preset saved in this browser."); setError(""); }
    catch { setError("The mapping preset could not be saved in browser storage."); }
  };
  const loadPreset = () => {
    const preset = presets.find((item) => item.name === selectedPreset); if (!preset) return;
    const next = Object.fromEntries(Object.entries(preset.columns).map(([field, label]) => [field, headers.indexOf(label ?? "")]).filter(([, index]) => (index as number) >= 0)) as PatientImportMapping;
    setMapping(next); setNotice(`Loaded “${preset.name}”. Review the column matches before continuing.`);
  };
  const editValue = (rowNumber: number, field: PatientImportField, value: string) => {
    setConfirmPossibleDuplicates(false); setConfirmUpdates(false);
    const values = rows.map((row) => ({ rowNumber: row.rowNumber, rawValues: row.rowNumber === rowNumber ? { ...row.rawValues, [field]: value } : row.rawValues }));
    setRows(validatePatientValueRows(values, patients.data ?? [], locations.villages, centres.data ?? [], doctors.data ?? []));
  };
  const selectDuplicate = (rowNumber: number, patientId: string) => { setConfirmPossibleDuplicates(false); setConfirmUpdates(false); setRows((current) => current.map((row) => row.rowNumber === rowNumber ? { ...row, duplicatePatientId: patientId || undefined, action: patientId ? "skip" : "new" } : row)); };
  const setRowAction = (row: PatientImportRow, action: "skip" | "update" | "new" | "import") => {
    if (action === "update" && !row.duplicatePatientId) { setError(`Select an existing patient to update for row ${row.rowNumber}.`); return; }
    if (action === "new" && row.strongDuplicate) { setError(`Row ${row.rowNumber} matches a patient ID, file number, case sheet, or mobile. It cannot be imported as new without changing the conflicting identifier.`); return; }
    setConfirmPossibleDuplicates(false); setConfirmUpdates(false); setRows((current) => current.map((item) => item.rowNumber === row.rowNumber ? { ...item, action } : item)); setError("");
  };
  const applyDuplicateStrategy = () => {
    setConfirmPossibleDuplicates(false); setConfirmUpdates(false);
    if (duplicateStrategy === "review") { setNotice("Possible duplicates remain set to Skip until you review each row."); return; }
    setRows((current) => current.map((row) => !row.errors.length && (row.possibleDuplicates.length || row.inFileDuplicateRow) ? { ...row, action: duplicateStrategy === "update" && row.duplicatePatientId ? "update" : duplicateStrategy === "new" && !row.strongDuplicate ? "new" : "skip" } : row));
  };
  const submitImport = async () => {
    setError(""); setNotice("");
    if (!canImport || !file) { setError("The import session is not authorized or the uploaded file is missing."); return; }
    if (rows.some((row) => !row.errors.length && row.action === "new" && (row.possibleDuplicates.length || row.inFileDuplicateRow)) && !confirmPossibleDuplicates) { setError("Confirm that you reviewed possible duplicates before importing them as new records."); return; }
    if (rows.some((row) => !row.errors.length && row.action === "update") && !confirmUpdates) { setError("Confirm that you reviewed and approve the selected existing-patient updates."); return; }
    setBusy(true);
    try {
      const result = await healthApi.importPatients({
        filename: file.name,
        importedBy: permissions.data?.userId ?? (mode.enabled ? "Demo Administrator (Synthetic)" : "Authenticated administrator"),
        strategy: duplicateStrategy,
        confirmPossibleDuplicates,
        confirmUpdates,
        rows: rows.map((row) => ({ rowNumber: row.rowNumber, patient: row.patient, duplicatePatientId: row.duplicatePatientId, action: row.templateExample ? "skip" : row.errors.length ? "skip" : row.action, validationErrors: row.errors.length ? row.errors : undefined })),
      });
      setResultRecord(result); setStep("results"); history.reload(); patients.reload();
      setNotice(mode.enabled ? "Import results were saved to this browser's demo dataset only." : "The authenticated API returned the import result and audit record.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The patient import was not saved."); }
    finally { setBusy(false); }
  };
  const downloadResults = (failedOnly: boolean) => {
    if (!resultRecord) return;
    const selected = failedOnly ? resultRecord.results.filter((row) => row.status === "failed") : resultRecord.results;
    const csv = failedOnly
      ? rowsToCsv([["Source row", "Status", "Message", ...patientImportFields.map(({ label }) => label)], ...selected.map((result) => [result.rowNumber, result.status, result.message, ...patientImportFields.map(({ field }) => rows.find((row) => row.rowNumber === result.rowNumber)?.rawValues[field] ?? "")])])
      : rowsToCsv([["Source row", "Status", "Message", "Patient ID"], ...selected.map((row) => [row.rowNumber, row.status, row.message, row.patientId ?? ""])]);
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), failedOnly ? `${resultRecord.id}-failed-rows.csv` : `${resultRecord.id}-results.csv`);
  };
  const downloadErrorReport = () => {
    if (!resultRecord) return;
    const failed = resultRecord.results.filter((result) => result.status === "failed");
    const csv = rowsToCsv([["Source row", "Validation errors", "Warnings", ...patientImportFields.map(({ label }) => label)], ...failed.map((result) => {
      const row = rows.find((item) => item.rowNumber === result.rowNumber);
      return [result.rowNumber, result.message, row?.warnings.join(" ") ?? "", ...patientImportFields.map(({ field }) => row?.rawValues[field] ?? "")];
    })]);
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${resultRecord.id}-error-report.csv`);
  };
  const goBack = () => { setError(""); setNotice(""); setStep("upload"); setFile(null); setMatrix([]); setRows([]); setResultRecord(null); setConfirmPossibleDuplicates(false); setConfirmUpdates(false); setDuplicateStrategy("skip"); };

  if (!canImport) return <div className="content"><Link className="back-link" href="/patients"><ArrowLeft size={13} /> Patients</Link><PageHeader eyebrow="Restricted patient data" title="Import Patients" description="Bulk import is available only to administrators with patient write permission." /><BackendConnectionNotice /><ResourceState status={permissions.status} error={permissions.error} empty="Administrator permission is required." /></div>;

  return <div className="content"><Link className="back-link" href="/patients"><ArrowLeft size={13} /> Patients</Link><PageHeader eyebrow="Patient data tools" title="Import Patients" description="Spreadsheet parsing happens in this browser. Confirmed rows go to the local demo dataset or the protected import API." actions={<button className="button button-secondary" onClick={() => downloadTemplate("xlsx")}><Download size={13} /> Excel template</button>} /><BackendConnectionNotice />{mode.enabled && <div className="notice-banner" role="status">Demo import is stored in this browser only. It is not permanent backend data and will never be sent to the live API.</div>}
    <div className="import-stepper">{stepNames.map(([key, label], index) => <div className={`import-step ${step === key ? "active" : stepNames.findIndex(([item]) => item === step) > index ? "complete" : ""}`} key={key}><span>{index + 1}</span>{label}</div>)}</div>
    {error && <div className="notice-banner api-disconnected" role="alert">{error}</div>}{notice && <div className="notice-banner" role="status">{notice}</div>}
    {step === "upload" && <div className="grid-2 equal"><Panel title="Step 1 · Upload patient file" subtitle="CSV and Excel XLSX are parsed locally; files are not sent to third-party services"><div className={`import-dropzone ${dragging ? "dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); void uploadFile(event.dataTransfer.files?.[0]); }}><FileUp size={26} /><strong>Drag and drop a CSV or Excel file</strong><span>or choose a file from this device · maximum 10 MB</span><input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={!sourcesReady || busy} onChange={(event) => { const selected = event.target.files?.[0]; if (selected) void uploadFile(selected); event.currentTarget.value = ""; }} />{busy && <span role="status">Reading the workbook in this browser…</span>}</div><div className="filters-row" style={{ marginTop: 12 }}><button className="button button-secondary" onClick={() => downloadTemplate("csv")}>Download CSV template</button><Link className="button button-secondary" href="/patients">Back to patient register</Link></div>{file && <div className="notice-banner"><FileSpreadsheet size={14} />{file.name} · {sizeLabel(file.size)} · {dataRows.length} detected rows</div>}</Panel><Panel title="Import activity" subtitle="Previous imports for the current data source" padded={false}><ResourceState status={history.status} error={history.error} empty="No patient imports have been recorded.">{history.data && <DataTable columns={[{ key: "uploadedAt", label: "Date", render: (item: PatientImportHistory) => new Date(item.uploadedAt).toLocaleString() }, { key: "filename", label: "File" }, { key: "totalRecords", label: "Rows" }, { key: "successfulRecords", label: "Success" }, { key: "failedRecords", label: "Failed" }]} rows={history.data} rowKey={(item) => item.id} empty="No patient imports have been recorded." />}</ResourceState></Panel></div>}
    {step === "mapping" && <Panel title="Step 2 · Map spreadsheet columns" subtitle={file ? `${file.name} · ${sizeLabel(file.size)} · ${dataRows.length} detected rows. Auto-matches common headers; change any match or skip an optional system field.` : "Auto-matches common headers. Change any match, or leave an optional system field skipped."}><div className="mapping-preset-row"><label className="form-field"><span className="form-label">Saved mapping preset</span><select className="form-control" value={selectedPreset} onChange={(event) => setSelectedPreset(event.target.value)}><option value="">Select preset</option>{presets.map((preset) => <option key={preset.name}>{preset.name}</option>)}</select></label><button className="button button-secondary" onClick={loadPreset} disabled={!selectedPreset}>Load preset</button><label className="form-field"><span className="form-label">Save current mapping as</span><input className="form-control" value={presetName} onChange={(event) => setPresetName(event.target.value)} placeholder="e.g. Clinic export" /></label><button className="button button-secondary" onClick={savePreset}>Save preset locally</button></div><div className="table-wrap"><table><thead><tr><th>System field</th><th>Spreadsheet column</th><th>Required</th></tr></thead><tbody>{patientImportFields.map(({ field, label, required }) => <tr key={field}><td>{label}</td><td><select className="form-control" value={mapping[field] ?? ""} onChange={(event) => updateMapping(field, event.target.value)}><option value="">Skip this field</option>{headers.map((header, index) => <option key={`${index}-${header}`} value={index}>{header || `(Column ${index + 1})`}</option>)}</select></td><td>{required ? "Required" : "Optional"}</td></tr>)}</tbody></table></div><div className="modal-footer"><button className="button button-secondary" onClick={goBack}>Choose another file</button><button className="button button-primary" disabled={mapping.name === null || mapping.name === undefined} onClick={() => { runValidation(mapping); setStep("preview"); }}>Validate and preview {dataRows.length} rows</button></div></Panel>}
    {step === "preview" && <><Panel title="Step 3 · Preview and validate" subtitle="Errors stay visible. Edit mapped cells or skip a row explicitly before confirming."><div className="import-summary-grid">{[["Total rows", rows.length], ["Valid", validCount], ["Warnings", warningCount], ["Errors", errorCount], ["Possible duplicates", duplicateCount], ["New patients", newCount], ["Existing updates", updateCount]].map(([label, count]) => <div className="location-stat-card" key={label}><span>{label}</span><strong>{count}</strong></div>)}</div><div className="filters-row"><label className="form-field"><span className="form-label">Default duplicate handling</span><select className="form-control" value={duplicateStrategy} onChange={(event) => setDuplicateStrategy(event.target.value as DuplicateStrategy)}><option value="skip">Skip duplicates</option><option value="update">Update selected existing record</option><option value="new">Import possible matches as new after confirmation</option><option value="review">Review each match manually</option></select></label><button className="button button-secondary" onClick={applyDuplicateStrategy}>Apply to duplicate rows</button><span className="small-muted">Matching IDs, file numbers and case-sheet numbers cannot be imported as new. Other possible matches require explicit confirmation.</span></div><div className="table-wrap patient-import-table"><table><thead><tr><th>Patient name</th><th>ID</th><th>File no.</th><th>Case sheet</th><th>Village</th><th>Gender</th><th>Age</th><th>Mobile</th><th>Validation</th><th>Review</th></tr></thead><tbody>{previewRows.map((row) => <tr key={row.rowNumber}><td>{row.patient.name || row.rawValues.name || "—"}</td><td>{row.patient.id || "—"}</td><td>{row.patient.fileNumber || "—"}</td><td>{row.patient.caseSheet || "—"}</td><td>{row.patient.village || "—"}</td><td>{row.patient.gender || "—"}</td><td>{row.patient.age ?? "—"}</td><td>{row.patient.mobile || "—"}</td><td><span className={`import-status ${statusTone[importStatus(row)]}`}>{importStatus(row)}</span><div className="small-muted">{[...row.errors, ...row.warnings].slice(0, 2).join(" ")}{row.possibleDuplicates[0] ? ` Match: ${row.possibleDuplicates[0].name} (${row.possibleDuplicates[0].id}).` : ""}{row.inFileDuplicateRow ? ` Similar to uploaded row ${row.inFileDuplicateRow}.` : ""}</div></td><td><button className="button button-quiet" onClick={() => setEditingRow(editingRow === row.rowNumber ? null : row.rowNumber)}>{editingRow === row.rowNumber ? "Close" : "Edit"}</button>{row.possibleDuplicates.length > 0 && <select className="form-control" aria-label={`Existing patient match for row ${row.rowNumber}`} disabled={row.errors.length > 0} value={row.duplicatePatientId ?? ""} onChange={(event) => selectDuplicate(row.rowNumber, event.target.value)}><option value="">Select existing patient</option>{row.possibleDuplicates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.id}</option>)}</select>}{(row.possibleDuplicates.length > 0 || row.inFileDuplicateRow) && <select className="form-control" aria-label={`Duplicate action for row ${row.rowNumber}`} disabled={row.errors.length > 0} value={row.action} onChange={(event) => setRowAction(row, event.target.value as "skip" | "update" | "new")}><option value="skip">Skip this row</option>{row.possibleDuplicates.length > 0 && row.duplicatePatientId && <option value="update">Update selected patient</option>}<option value="new" disabled={row.strongDuplicate}>Import as new</option></select>}</td></tr>)}</tbody></table></div><div className="filters-row import-pagination"><span className="small-muted">Showing {rows.length ? (previewPage - 1) * previewPageSize + 1 : 0}–{Math.min(previewPage * previewPageSize, rows.length)} of {rows.length} rows</span><button className="button button-secondary" disabled={previewPage <= 1} onClick={() => setPreviewPage((page) => Math.max(1, page - 1))}>Previous rows</button><button className="button button-secondary" disabled={previewPage >= previewPageCount} onClick={() => setPreviewPage((page) => Math.min(previewPageCount, page + 1))}>Next rows</button></div>{editingRow !== null && rows.find((row) => row.rowNumber === editingRow) && <div className="import-row-editor"><h3 className="panel-title">Edit uploaded row {editingRow}</h3><div className="form-grid">{patientImportFields.filter(({ field }) => mapping[field] !== undefined && mapping[field] !== null).map(({ field, label, type }) => <label className="form-field" key={field}><span className="form-label">{label}</span><input className="form-control" type={type === "date" ? "text" : type === "number" ? "number" : "text"} value={rows.find((row) => row.rowNumber === editingRow)?.rawValues[field] ?? ""} onChange={(event) => editValue(editingRow, field, event.target.value)} /></label>)}</div></div>}<div className="modal-footer"><button className="button button-secondary" onClick={() => setStep("mapping")}>Back to mapping</button><button className="button button-primary" disabled={!rows.length || !rows.some((row) => !row.errors.length && !row.templateExample && row.action !== "skip")} onClick={() => setStep("confirm")}>Review import confirmation</button></div></Panel></>}
    {step === "confirm" && <Panel title="Step 4 · Confirm patient import" subtitle="No existing patient will be overwritten without the selected update action"><div className="import-summary-grid">{[["Rows in file", rows.length], ["New patient records", newCount], ["Existing records to update", updateCount], ["Rows with warnings", warningCount], ["Rows with errors", errorCount], ["Possible duplicates", duplicateCount]].map(([label, count]) => <div className="location-stat-card" key={label}><span>{label}</span><strong>{count}</strong></div>)}</div><div className="notice-banner"><ShieldCheck size={15} />The source file is parsed in your browser. In Demo Mode the results stay in browser storage; in live mode corrected rows are submitted to the protected, transaction-safe import API.</div>{rows.some((row) => !row.errors.length && row.action === "new" && (row.possibleDuplicates.length || row.inFileDuplicateRow)) && <label className="check-item"><input type="checkbox" checked={confirmPossibleDuplicates} onChange={(event) => setConfirmPossibleDuplicates(event.target.checked)} />I reviewed the possible matches and explicitly approve importing the selected rows as new records.</label>}{rows.some((row) => !row.errors.length && row.action === "update") && <label className="check-item"><input type="checkbox" checked={confirmUpdates} onChange={(event) => setConfirmUpdates(event.target.checked)} />I reviewed the selected existing patients and explicitly approve updating their details. Existing patient IDs, file numbers and case sheet numbers will be preserved.</label>}{errorCount > 0 && <p className="small-muted">{errorCount} invalid row(s) will be listed as failed in the import result; no row is silently discarded.</p>}<div className="modal-footer"><button className="button button-secondary" onClick={() => setStep("preview")}>Review rows</button><button className="button button-primary" disabled={busy} onClick={() => void submitImport()}>{busy ? "Importing…" : "Confirm and import"}</button></div></Panel>}
    {step === "results" && resultRecord && <><Panel title="Step 5 · Import results" subtitle={mode.enabled ? "Stored only in this browser's local demo dataset" : "Import response and audit history returned by the protected API"}><div className="import-summary-grid">{[["Successfully imported", resultRecord.successfulRecords - resultRecord.updatedRecords], ["Successfully updated", resultRecord.updatedRecords], ["Skipped", resultRecord.skippedRecords], ["Failed", resultRecord.failedRecords], ["Duplicate records detected", resultRecord.results.filter((row) => /duplicate/i.test(row.message)).length]].map(([label, count]) => <div className="location-stat-card" key={label}><span>{label}</span><strong>{count}</strong></div>)}</div><DataTable columns={[{ key: "rowNumber", label: "Source row" }, { key: "status", label: "Status", render: (row) => <StatusPill status={row.status} /> }, { key: "message", label: "Result" }, { key: "patientId", label: "Patient ID" }]} rows={resultRecord.results} rowKey={(row) => `${resultRecord.id}-${row.rowNumber}`} empty="No import result rows." /><div className="modal-footer"><button className="button button-secondary" onClick={() => downloadResults(false)}><Download size={13} /> Download results</button><button className="button button-secondary" onClick={() => downloadResults(true)}><Download size={13} /> Download failed rows</button><button className="button button-secondary" onClick={downloadErrorReport}><Download size={13} /> Download error report</button><Link className="button button-secondary" href="/patients">View imported patients</Link><button className="button button-primary" onClick={goBack}>Import another file</button></div></Panel><Panel title="Import history" subtitle="Filename, timestamp, administrator and row counts are kept in the active data source" padded={false}><ResourceState status={history.status} error={history.error} empty="No import history available.">{history.data && <DataTable columns={[{ key: "uploadedAt", label: "Date", render: (item: PatientImportHistory) => new Date(item.uploadedAt).toLocaleString() }, { key: "filename", label: "File" }, { key: "importedBy", label: "Imported by" }, { key: "totalRecords", label: "Rows" }, { key: "successfulRecords", label: "Success" }, { key: "failedRecords", label: "Failed" }]} rows={history.data} rowKey={(item) => item.id} empty="No import history available." />}</ResourceState></Panel></>}
  </div>;
}
