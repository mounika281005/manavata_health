"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BackendConnectionNotice, ResourceState } from "@/components/api-state";
import { DataTable, PageHeader, Panel, StatusPill } from "@/components/ui";
import { useDemoMode } from "@/services/demo/demo-mode";
import { readDemoDatabase } from "@/services/demo/demo-store";
import type { DemoDatabase } from "@/services/demo/demo-data";

export function DemoRecordsPage() {
  const mode = useDemoMode();
  const [database, setDatabase] = useState<DemoDatabase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!mode.ready || !mode.enabled) { setDatabase(null); setError(null); return; }
    try { setDatabase(readDemoDatabase()); setError(null); }
    catch (cause) { setDatabase(null); setError(cause instanceof Error ? cause.message : "Local demo records could not be read."); }
  }, [mode.ready, mode.enabled, version]);
  const rowCounts = database ? [
    ["Camps", database.camps.length, "/camps"], ["Daily reports", database.reports.length, "/daily-reports"],
    ["Patients / case sheets", database.patients.length, "/patients"], ["Doctors", database.doctors.length, "/doctors"],
    ["Staff and volunteers", database.volunteers.length, "/volunteers"], ["Attendance entries", database.attendance.length, "/attendance"],
    ["Locations", database.villages.length, "/locations"], ["Import history", database.patientImportHistory.length, "/patients/import"],
  ] as const : [];
  return <div className="content"><PageHeader eyebrow="Synthetic local records" title="Demo Records" description="This page reads only the separate local demo dataset. It never displays live API records." actions={<button className="button button-secondary" onClick={() => setVersion((current) => current + 1)}>Refresh demo records</button>} /><BackendConnectionNotice />{!mode.enabled ? <div className="notice-banner api-disconnected" role="status">Enable Demo Mode in Settings to view its isolated sample records.</div> : error ? <div className="notice-banner api-disconnected" role="alert">{error}</div> : !database ? <ResourceState status="loading" empty="No demo records." /> : <>
    <div className="demo-record-grid">{rowCounts.map(([label, count, href]) => <Link className="location-stat-card demo-record-count" href={href} key={label}><span>{label}</span><strong>{count}</strong><span className="demo-badge">DEMO</span></Link>)}</div>
    <Panel title="Sample medical camps" subtitle="Fictional testing scenarios; no actual Manavata camp activity"><DataTable columns={[{ key: "name", label: "Camp", render: (camp) => <Link className="row-link" href={`/camps/${camp.id}`}>{camp.name}</Link> }, { key: "date", label: "Date" }, { key: "village", label: "Village" }, { key: "patients", label: "Patients", render: (camp) => camp.totalPatients ?? camp.participants }, { key: "status", label: "Status", render: (camp) => <StatusPill status={camp.status} /> }]} rows={database.camps} rowKey={(camp) => camp.id} empty="No demo camp records. Restore the starter set in Settings." pageSize={8} /></Panel>
    <Panel title="Synthetic patients and case sheets" subtitle="Medical information is fictional and intended only to preview UI fields"><DataTable columns={[{ key: "name", label: "Patient", render: (patient) => <Link className="row-link" href={`/patients/${patient.id}`}>{patient.name}</Link> }, { key: "fileNumber", label: "File number" }, { key: "caseSheet", label: "Case sheet" }, { key: "village", label: "Village" }, { key: "patientType", label: "Type", render: (patient) => patient.patientType ?? "demo import" }]} rows={database.patients} rowKey={(patient) => patient.id} empty="No demo patient records. Restore the starter set in Settings." pageSize={8} /></Panel>
    <Panel title="Patient import history" subtitle="Local demo imports are stored in this browser only"><DataTable columns={[{ key: "uploadedAt", label: "Imported", render: (item) => new Date(item.uploadedAt).toLocaleString() }, { key: "filename", label: "File" }, { key: "importedBy", label: "Imported by" }, { key: "totalRecords", label: "Rows" }, { key: "successfulRecords", label: "Imported" }, { key: "failedRecords", label: "Failed" }]} rows={database.patientImportHistory} rowKey={(item) => item.id} empty="No patient imports yet." /></Panel>
  </>}</div>;
}
