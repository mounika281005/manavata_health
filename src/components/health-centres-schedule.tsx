"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, Download, ExternalLink, FileUp, MapPin, Plus, Search, ShieldCheck } from "lucide-react";
import { LocationMap } from "@/components/location-map";
import { BackendConnectionNotice } from "@/components/api-state";
import { PageHeader, Panel, StatusPill } from "@/components/ui";
import { useApiResource } from "@/hooks/use-api-resource";
import { useDemoMode } from "@/services/demo/demo-mode";
import { healthApi } from "@/services/api/health-service";
import { sourceHealthCentres2026, teluguScheduleSource2026, type HealthCentreView, type HealthCentreScheduleView } from "@/services/health-centres/health-centre-schedule-service";
import { guessImportField, parseMappedWorkbookRows, type HealthCentreImportField, type SheetColumnMapping } from "@/services/health-centres/health-centre-import-service";
import { readSpreadsheetWorkbook, createXlsxWorkbook, downloadBlob } from "@/lib/spreadsheet";
import type { VillageLocation } from "@/types/domain";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weeks = [1, 2, 3, 4];
const asLocation = (centre: HealthCentreView): VillageLocation => ({
  id: centre.id, name: centre.villageName, aliases: [], mandal: centre.mandal, healthCentreId: null,
  district: centre.district, state: centre.state ?? "", country: centre.country, pinCode: null,
  latitude: centre.latitude, longitude: centre.longitude, googleMapsUrl: centre.googleMapsUrl,
  verificationStatus: centre.locationVerificationStatus, source: centre.sourceDescription,
});
const formatCount = (value: number) => new Intl.NumberFormat("en-IN").format(value);

function SourceBadge({ status }: { status: string }) {
  const label = status === "verified" ? "Approved" : status === "source_supplied" ? "Source supplied · review pending" : "Needs review";
  return <span className={`hc-review-badge hc-review-${status}`}><ShieldCheck size={12} />{label}</span>;
}

function useCentreData() {
  const demoMode = useDemoMode();
  const live = useApiResource<HealthCentreView[]>(() => demoMode.enabled
    ? Promise.resolve(sourceHealthCentres2026)
    : healthApi.publicHealthCentres().then((result) => result.data), undefined, "health-centres-public");
  return { ...live, centres: live.status === "ready" ? live.data ?? [] : live.status === "disconnected" ? sourceHealthCentres2026 : [] };
}

export function HealthCentresSchedulePage() {
  const { status, error, centres } = useCentreData();
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const adminCentres = useApiResource<HealthCentreView[]>(() => healthApi.centres().then((result) => result.data as unknown as HealthCentreView[]), () => false, "health-centres-admin");
  const canManage = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("masters:manage");
  const [search, setSearch] = useState("");
  const [mandal, setMandal] = useState("all");
  const [day, setDay] = useState("all");
  const [week, setWeek] = useState("all");
  const [showMap, setShowMap] = useState(false);
  const [selectedMapId, setSelectedMapId] = useState<string>();
  const [editing, setEditing] = useState<HealthCentreView | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);

  const mandals = useMemo(() => [...new Set(centres.flatMap((centre) => [centre.mandal, ...centre.schedules.map((entry) => entry.originalMandal)].filter((value): value is string => Boolean(value))))].sort((a, b) => a.localeCompare(b)), [centres]);
  const filtered = useMemo(() => centres.map((centre) => ({ ...centre, schedules: centre.schedules.filter((entry) => (day === "all" || entry.weekday === day) && (week === "all" || entry.weekNumber === Number(week)) && (mandal === "all" || entry.originalMandal === mandal || centre.mandal === mandal)) })).filter((centre) => {
    const query = search.trim().toLocaleLowerCase();
    return centre.schedules.length > 0 && (!query || `${centre.name} ${centre.nameTelugu ?? ""} ${centre.villageName} ${centre.mandal ?? ""} ${centre.schedules.map((entry) => entry.originalMandal ?? "").join(" ")}`.toLocaleLowerCase().includes(query));
  }).sort((a, b) => a.name.localeCompare(b.name)), [centres, day, mandal, search, week]);
  const scheduledLocations = centres.length;
  const scheduleCount = centres.reduce((sum, centre) => sum + centre.schedules.length, 0);
  const approvedCount = centres.filter((centre) => centre.isActive && centre.verificationStatus === "verified").length;
  const mapLocations = filtered.map(asLocation).filter((item) => typeof item.latitude === "number" && typeof item.longitude === "number");

  const exportSchedule = () => {
    const rows: unknown[][] = [["Centre", "Centre name (Telugu)", "Village", "Mandal", "Week", "Day", "Start time", "End time", "Original source time", "Status", "Source sheet"]];
    for (const centre of filtered) for (const entry of centre.schedules) rows.push([centre.name, centre.nameTelugu ?? "", centre.villageName, entry.originalMandal ?? centre.mandal ?? "", `${entry.weekNumber}${entry.weekNumber === 1 ? "st" : entry.weekNumber === 2 ? "nd" : entry.weekNumber === 3 ? "rd" : "th"}`, entry.weekday, entry.startTime, entry.endTime, entry.originalTimeText, centre.verificationStatus, entry.sourceSheet ?? ""]);
    downloadBlob(createXlsxWorkbook([{ name: "Health centre schedules", rows }]), "manavata-health-centre-schedules.xlsx");
  };

  return <main className="content hc-page">
    <PageHeader eyebrow="Community health services" title="MANAVATA HEALTH CENTRES" description="మానవతా ఆరోగ్య కేంద్రాలు · Find a centre and review its monthly camp schedule." actions={<div className="hc-actions"><button type="button" className="button button-secondary" onClick={exportSchedule}><Download size={14} /> Export schedule</button>{canManage && <><button type="button" className="button button-secondary" onClick={() => setImporting(true)}><FileUp size={14} /> Import workbook</button><button type="button" className="button button-primary" onClick={() => { setEditing(null); setCreating(true); }}><Plus size={14} /> Add centre</button></>}</div>} />
    {status === "error" && <div className="notice-banner api-disconnected" role="alert">Live health-centre records could not be loaded: {error}</div>}
    {status === "disconnected" && <div className="notice-banner" role="status">Showing all 68 English worksheet schedules grouped by 43 exact source names. The original Telugu worksheet has 46 source rows; those records remain unpaired for human review. No coordinates or village-master links are inferred.</div>}
    {status === "loading" && <div className="empty-state" role="status">Loading health-centre schedules…</div>}
    {status === "disconnected" && <BackendConnectionNotice />}
    <div className="hc-stats">
      <div><span>Approved active centres</span><strong>{formatCount(approvedCount)}</strong><small>Verified records only</small></div>
      <div><span>Scheduled locations</span><strong>{formatCount(scheduledLocations)}</strong><small>Distinct source names</small></div>
      <div><span>English camp schedules</span><strong>{formatCount(scheduleCount)}</strong><small>Repeated monthly visits retained</small></div>
      <div><span>Telugu source rows</span><strong>46</strong><small>Awaiting row-by-row reconciliation</small></div>
      <div><span>Mapped locations</span><strong>{formatCount(mapLocations.length)}</strong><small>Coordinates available in current results</small></div>
    </div>
    <section className="hc-controls" aria-label="Filter health centre schedules">
      <label className="hc-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search centre, village or mandal" aria-label="Search centre, village or mandal" /></label>
      <select aria-label="Filter by mandal" value={mandal} onChange={(event) => setMandal(event.target.value)}><option value="all">All mandals</option>{mandals.map((item) => <option key={item}>{item}</option>)}</select>
      <select aria-label="Filter by weekday" value={day} onChange={(event) => setDay(event.target.value)}><option value="all">All days</option>{weekdays.map((item) => <option key={item}>{item}</option>)}</select>
      <select aria-label="Filter by week" value={week} onChange={(event) => setWeek(event.target.value)}><option value="all">All weeks</option>{weeks.map((item) => <option value={item} key={item}>{item}{item === 1 ? "st" : item === 2 ? "nd" : item === 3 ? "rd" : "th"} week</option>)}</select>
      <button type="button" className={`button ${showMap ? "button-primary" : "button-secondary"}`} onClick={() => setShowMap((value) => !value)}><MapPin size={14} />{showMap ? "Hide map" : "Map view"}</button>
    </section>
    {showMap && <Panel title="Geographic coverage" subtitle="Only records with valid coordinates appear. The supplied schedule text contains no confirmed GPS coordinates."><LocationMap locations={mapLocations} height={360} selectedId={selectedMapId} onMarkerSelect={(item) => setSelectedMapId(item.id)} />{!mapLocations.length && <p className="small-muted hc-map-caption">No schedule locations have verified or provisional coordinates yet. Add checked coordinates through centre management to place a marker.</p>}</Panel>}
    <Panel title="Monthly camp schedule" subtitle="Grouped by weekday and week of the month. Source times remain visible for reference."><div className="hc-weekday-grid">{weekdays.map((weekdayName) => {
      const entries = filtered.flatMap((centre) => centre.schedules.filter((entry) => entry.weekday === weekdayName).map((entry) => ({ centre, entry })));
      if (!entries.length) return null;
      return <section key={weekdayName}><h3>{weekdayName}</h3>{weeks.map((weekNumber) => {
        const group = entries.filter(({ entry }) => entry.weekNumber === weekNumber);
        if (!group.length) return null;
        return <div className="hc-weekday-group" key={weekNumber}><strong>{weekNumber}{weekNumber === 1 ? "st" : weekNumber === 2 ? "nd" : weekNumber === 3 ? "rd" : "th"} week</strong>{group.map(({ centre, entry }) => <div className="hc-weekday-entry" key={entry.id}><Link href={`/health-centres/${encodeURIComponent(centre.id)}`}>{entry.originalCentreName}</Link><span>{entry.originalMandal}</span><b>{entry.startTime} – {entry.endTime}</b><small title={entry.originalTimeText}>Source: {entry.originalTimeText}</small></div>)}</div>;
      })}</section>;
    })}</div></Panel>
    {creating && canManage && <CentreEditor initial={null} onCancel={() => setCreating(false)} onSaved={() => { setCreating(false); window.location.reload(); }} />}
    {editing && canManage && <CentreEditor initial={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); window.location.reload(); }} />}
    {importing && canManage && <WorkbookImport onClose={() => setImporting(false)} onImported={() => window.location.reload()} />}
    {filtered.length === 0 && status !== "loading" ? <div className="empty-state">No schedule matches the selected filters.</div> : <div className="hc-centre-grid">
      {filtered.map((centre) => <CentreCard key={centre.id} centre={centre} selected={selectedMapId === centre.id} onMap={() => setSelectedMapId(centre.id)} canManage={canManage} onEdit={() => { setCreating(false); setEditing(centre); }} />)}
    </div>}
    <TeluguSourceReview />
    {canManage && <><AdminCentreManager centres={adminCentres.data ?? []} onEdit={(centre) => { setCreating(false); setEditing(centre); }} onChanged={() => window.location.reload()} /><ImportHistory /></>}
  </main>;
}

function CentreCard({ centre, selected, onMap, canManage, onEdit }: { centre: HealthCentreView; selected: boolean; onMap: () => void; canManage: boolean; onEdit: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const schedules = centre.schedules;
  return <article className={`hc-centre-card ${selected ? "hc-centre-selected" : ""}`}>
    <div className="hc-card-head"><div><span className="eyebrow">{centre.mandal ?? schedules[0]?.originalMandal ?? "Mandal pending"}</span><h2><Link href={`/health-centres/${encodeURIComponent(centre.id)}`}>{centre.name}</Link></h2>{centre.nameTelugu && <p lang="te">{centre.nameTelugu}</p>}</div><SourceBadge status={centre.verificationStatus} /></div>
    <div className="hc-card-location"><MapPin size={13} />{[centre.villageName, centre.mandal].filter(Boolean).join(" · ")}<span className="hc-location-state">{centre.locationVerificationStatus.replaceAll("_", " ")}</span></div>
    {centre.notes && <div className="hc-review-note">{centre.notes}</div>}
    <div className="hc-schedule-list">{schedules.slice(0, expanded ? undefined : 3).map((entry) => <ScheduleLine entry={entry} key={entry.id} />)}</div>
    {schedules.length > 3 && <button type="button" className="hc-text-button" onClick={() => setExpanded((value) => !value)}>{expanded ? "Show fewer schedules" : `Show all ${schedules.length} monthly schedules`}</button>}
    <footer className="hc-card-actions"><a className="button button-secondary" href={centre.googleMapsUrl} target="_blank" rel="noreferrer"><ExternalLink size={13} />Google Maps search</a><button type="button" className="button button-secondary" onClick={onMap} disabled={centre.latitude === null || centre.longitude === null}><MapPin size={13} />View on map</button>{canManage && <button type="button" className="button button-secondary" onClick={onEdit}>Manage</button>}</footer>
  </article>;
}

function ScheduleLine({ entry }: { entry: HealthCentreScheduleView }) {
  return <div className="hc-schedule-row"><span className="hc-week-tag">{entry.weekNumber}{entry.weekNumber === 1 ? "st" : entry.weekNumber === 2 ? "nd" : entry.weekNumber === 3 ? "rd" : "th"}</span><strong>{entry.weekday}</strong><span>{entry.startTime} – {entry.endTime}</span><small title={`Source: ${entry.originalTimeText}`}>{entry.originalTimeText}</small></div>;
}

export function HealthCentreScheduleDetail({ id }: { id: string }) {
  const { status, error, centres } = useCentreData();
  const centre = centres.find((item) => item.id === id);
  if (status === "loading") return <main className="content"><div className="empty-state">Loading health-centre details…</div></main>;
  if (status === "error") return <main className="content"><div className="notice-banner api-disconnected">Could not load the centre: {error}</div></main>;
  if (!centre) return <main className="content"><Link className="back-link" href="/health-centres"><ArrowLeft size={13} /> All health centres</Link><div className="empty-state">Health centre record not found.</div></main>;
  const location = asLocation(centre);
  return <main className="content hc-page"><Link className="back-link" href="/health-centres"><ArrowLeft size={13} /> All health centres</Link><PageHeader eyebrow="Health centre profile" title={centre.name} description={centre.nameTelugu ?? "Telugu centre name has not been supplied."} /><BackendConnectionNotice /><section className="hc-profile-grid"><Panel title="Location details"><dl className="hc-detail-list">{[["Village", centre.villageName], ["Mandal", centre.mandal], ["District", centre.district], ["State", centre.state], ["Country", centre.country], ["Verification", centre.verificationStatus.replaceAll("_", " ")], ["Location status", centre.locationVerificationStatus.replaceAll("_", " ")], ["Coordinates", centre.latitude !== null && centre.longitude !== null ? `${centre.latitude}, ${centre.longitude}` : "Not supplied"]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl><a className="button button-secondary" href={centre.googleMapsUrl} target="_blank" rel="noreferrer"><ExternalLink size={13} />Google Maps</a></Panel><Panel title="Location map" subtitle="Only valid coordinates are shown"><LocationMap locations={[location]} height={275} /></Panel></section><Panel title="Camp schedule" subtitle={`${centre.schedules.length} schedule entries · original source text is retained`}><div className="hc-detail-schedules">{weekdays.map((weekday, dayIndex) => { const entries = centre.schedules.filter((item) => item.weekday === weekday); if (!entries.length) return null; return <section key={weekday}><h3><CalendarDays size={15} />{weekday}</h3><div className="hc-day-weeks">{weeks.map((weekNumber) => { const weekEntries = entries.filter((item) => item.weekNumber === weekNumber); return weekEntries.length ? <div key={weekNumber}><strong>{weekNumber}{weekNumber === 1 ? "st" : weekNumber === 2 ? "nd" : weekNumber === 3 ? "rd" : "th"} week</strong>{weekEntries.map((entry) => <ScheduleLine key={entry.id} entry={entry} />)}</div> : null; })}</div></section>; })}</div></Panel></main>;
}

function CentreEditor({ initial, onCancel, onSaved }: { initial: HealthCentreView | null; onCancel: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState(initial?.name ?? "");
  const [telugu, setTelugu] = useState(initial?.nameTelugu ?? "");
  const [village, setVillage] = useState(initial?.villageName ?? "");
  const [mandal, setMandal] = useState(initial?.mandal ?? "");
  const [district, setDistrict] = useState(initial?.district ?? "");
  const [stateName, setStateName] = useState(initial?.state ?? "");
  const [latitude, setLatitude] = useState(initial?.latitude?.toString() ?? "");
  const [longitude, setLongitude] = useState(initial?.longitude?.toString() ?? "");
  const [mapsUrl, setMapsUrl] = useState(initial?.googleMapsUrl ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [verification, setVerification] = useState<"needs_verification" | "provisional" | "verified">(initial?.locationVerificationStatus ?? "needs_verification");
  const [source, setSource] = useState(initial?.sourceDescription ?? "");
  const [coordinateChangeNote, setCoordinateChangeNote] = useState("");
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("14:00");
  const [week, setWeek] = useState(1);
  const [weekday, setWeekday] = useState("Sunday");
  const [scheduleMandal, setScheduleMandal] = useState("");
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);

  const saveCentre = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    const lat = latitude.trim() === "" ? null : Number(latitude); const lng = longitude.trim() === "" ? null : Number(longitude);
    if ((lat === null) !== (lng === null)) { setBusy(false); setError("Enter both coordinates or leave both empty."); return; }
    if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng! < -180 || lng! > 180)) { setBusy(false); setError("Latitude must be −90 to 90 and longitude −180 to 180."); return; }
    try {
      if (initial) await healthApi.updateHealthCentre(initial.id, { name, nameTelugu: telugu || null, villageName: village || null, mandal: mandal || null, district: district || null, state: stateName || null, latitude: lat, longitude: lng, googleMapsUrl: mapsUrl || null, notes: notes || null, sourceDescription: source || null, locationVerificationStatus: verification, coordinatesChecked: verification === "verified", coordinateChangeNote, isActive });
      else await healthApi.createHealthCentre({ name, nameTelugu: telugu || null, villageName: village || name, mandal: mandal || null, district: district || null, state: stateName || null, country: "India", latitude: lat, longitude: lng, googleMapsUrl: mapsUrl || null, notes: notes || null, sourceDescription: source || null, locationVerificationStatus: verification, coordinatesChecked: verification === "verified", isActive });
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save centre details."); }
    finally { setBusy(false); }
  };
  const addSchedule = async () => {
    if (!initial || !startTime || !endTime) return;
    setBusy(true); setError("");
    const toMinute = (value: string) => { const [hour, minute] = value.split(":").map(Number); return hour * 60 + minute; };
    const weekdayNumber = weekdays.indexOf(weekday);
    try {
      const details = { weekNumber: week, weekdayNumber, weekday, startMinuteOfDay: toMinute(startTime), endMinuteOfDay: toMinute(endTime), originalCentreName: initial.name, originalMandal: scheduleMandal || initial.mandal || null, originalWeekText: `${week}${week === 1 ? "st" : week === 2 ? "nd" : week === 3 ? "rd" : "th"} week`, originalDayText: weekday, originalStartTime: startTime, originalEndTime: endTime, originalTimeText: `${startTime} to ${endTime}`, sourceSheet: "Admin entry", verificationStatus: "verified" };
      if (editingScheduleId) await healthApi.updateCentreSchedule(initial.id, editingScheduleId, details);
      else await healthApi.createCentreSchedule(initial.id, details);
      onSaved();
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save schedule."); } finally { setBusy(false); }
  };
  return <div className="hc-editor-backdrop"><form className="hc-editor" onSubmit={saveCentre}><div className="hc-editor-head"><div><span className="eyebrow">Administrator</span><h2>{initial ? "Manage health centre" : "Add health centre"}</h2></div><button type="button" className="button button-secondary" onClick={onCancel}>Close</button></div><div className="hc-editor-fields">
    <label>Centre name *<input className="form-control" required maxLength={180} value={name} onChange={(event) => setName(event.target.value)} /></label><label>Centre name (Telugu)<input className="form-control" value={telugu} onChange={(event) => setTelugu(event.target.value)} /></label><label>Village<input className="form-control" value={village} onChange={(event) => setVillage(event.target.value)} /></label><label>Mandal<input className="form-control" value={mandal} onChange={(event) => setMandal(event.target.value)} /></label><label>District<input className="form-control" value={district} onChange={(event) => setDistrict(event.target.value)} /></label><label>State<input className="form-control" value={stateName} onChange={(event) => setStateName(event.target.value)} /></label><label>Latitude<input className="form-control" type="number" min="-90" max="90" step="any" value={latitude} onChange={(event) => setLatitude(event.target.value)} /></label><label>Longitude<input className="form-control" type="number" min="-180" max="180" step="any" value={longitude} onChange={(event) => setLongitude(event.target.value)} /></label><label>Location status<select className="form-control" value={verification} onChange={(event) => setVerification(event.target.value as typeof verification)}><option value="needs_verification">Needs verification</option><option value="provisional">Provisional</option><option value="verified">Verified</option></select></label><label>Google Maps URL<input className="form-control" type="url" value={mapsUrl} onChange={(event) => setMapsUrl(event.target.value)} /></label><label className="hc-field-wide">Coordinate/source evidence<input className="form-control" value={source} onChange={(event) => setSource(event.target.value)} placeholder="Source or verification reference" /></label>{initial && <label className="hc-field-wide">Coordinate change reason<input className="form-control" value={coordinateChangeNote} onChange={(event) => setCoordinateChangeNote(event.target.value)} placeholder="Required when coordinates change" /></label>}<label className="hc-field-wide">Notes<textarea className="form-control" value={notes} onChange={(event) => setNotes(event.target.value)} /></label><label className="hc-field-wide hc-active-toggle"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} /> Active centre (uncheck to deactivate)</label>
  </div>{error && <div className="location-form-error" role="alert">{error}</div>}<div className="hc-editor-actions"><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save centre"}</button></div></form>{initial && <section className="hc-editor hc-schedule-editor">
    <h2>Camp schedules</h2>
    <div className="hc-existing-schedules">{initial.schedules.map((schedule) => <div key={schedule.id}><span>{schedule.weekNumber}{schedule.weekNumber === 1 ? "st" : schedule.weekNumber === 2 ? "nd" : schedule.weekNumber === 3 ? "rd" : "th"} {schedule.weekday} · {schedule.startTime}–{schedule.endTime}</span><button type="button" className="hc-text-button" onClick={() => { setEditingScheduleId(schedule.id); setWeek(schedule.weekNumber); setWeekday(schedule.weekday); setStartTime(`${String(Math.floor(schedule.startMinuteOfDay / 60)).padStart(2, "0")}:${String(schedule.startMinuteOfDay % 60).padStart(2, "0")}`); setEndTime(`${String(Math.floor(schedule.endMinuteOfDay / 60)).padStart(2, "0")}:${String(schedule.endMinuteOfDay % 60).padStart(2, "0")}`); setScheduleMandal(schedule.originalMandal ?? ""); }}>Edit</button><button type="button" className="hc-text-button" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { await healthApi.updateCentreSchedule(initial.id, schedule.id, { isActive: !schedule.isActive }); onSaved(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Schedule status was not changed."); } finally { setBusy(false); } }}>{schedule.isActive ? "Deactivate" : "Reactivate"}</button><StatusPill status={schedule.isActive ? "Active" : "Inactive"} /></div>)}</div>
    <h3>{editingScheduleId ? "Update schedule" : "Add schedule"}</h3><div className="hc-editor-fields"><label>Week<select className="form-control" value={week} onChange={(event) => setWeek(Number(event.target.value))}>{weeks.map((value) => <option key={value} value={value}>{value}{value === 1 ? "st" : value === 2 ? "nd" : value === 3 ? "rd" : "th"} week</option>)}</select></label><label>Day<select className="form-control" value={weekday} onChange={(event) => setWeekday(event.target.value)}>{weekdays.map((value) => <option key={value}>{value}</option>)}</select></label><label>Start<input className="form-control" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label><label>End<input className="form-control" type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} /></label><label>Mandal as shown in source<input className="form-control" value={scheduleMandal} onChange={(event) => setScheduleMandal(event.target.value)} /></label></div><button type="button" className="button button-secondary" disabled={busy} onClick={() => void addSchedule()}><Plus size={13} /> {editingScheduleId ? "Update schedule" : "Save schedule"}</button>
  </section>}</div>;
}

function AdminCentreManager({ centres, onEdit, onChanged }: { centres: HealthCentreView[]; onEdit: (centre: HealthCentreView) => void; onChanged: () => void }) {
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const toggle = async (centre: HealthCentreView) => {
    setBusyId(centre.id); setError("");
    try { await healthApi.updateHealthCentre(centre.id, { isActive: !centre.isActive }); onChanged(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Centre status was not changed."); }
    finally { setBusyId(""); }
  };
  return <Panel title="Centre administration" subtitle="Includes inactive records and their review state"><div className="hc-history-list">{centres.map((centre) => <div key={centre.id}><strong>{centre.name}</strong><span>{centre.mandal ?? "Mandal pending"}</span><StatusPill status={centre.verificationStatus.replaceAll("_", " ")} /><StatusPill status={centre.isActive ? "Active" : "Inactive"} /><button type="button" className="button button-secondary" onClick={() => onEdit(centre)}>Edit</button><button type="button" className="button button-secondary" disabled={busyId === centre.id} onClick={() => void toggle(centre)}>{centre.isActive ? "Deactivate" : "Activate"}</button></div>)}</div>{error && <div className="location-form-error" role="alert">{error}</div>}</Panel>;
}

function WorkbookImport({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const [filename, setFilename] = useState("");
  const [rows, setRows] = useState<ReturnType<typeof parseMappedWorkbookRows>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Array<{ id: string; filename: string; rowCount: number; differenceCount: number; possibleDuplicateCount: number }>>([]);
  const parseFile = async (file?: File) => {
    if (!file) return;
    setError(""); setRows([]); setFilename(file.name);
    try {
      const sheets = await readSpreadsheetWorkbook(file);
      const mappings: SheetColumnMapping[] = [];
      for (const sheet of sheets) {
        const headerRow = sheet.rows.findIndex((row) => row.some((cell) => guessImportField(cell) !== null));
        if (headerRow < 0) continue;
        const fields: Partial<Record<HealthCentreImportField, number>> = {};
        sheet.rows[headerRow].forEach((header, index) => { const field = guessImportField(header); if (field) fields[field] = index; });
        mappings.push({ sheetName: sheet.name, headerRow, fields });
      }
      if (!mappings.length) throw new Error("No schedule headers were recognized. Map this file to the schedule field names first.");
      const unmappedSheets = sheets.filter((sheet) => !mappings.some((mapping) => mapping.sheetName === sheet.name));
      if (unmappedSheets.length) throw new Error(`No recognizable columns were found in: ${unmappedSheets.map((sheet) => sheet.name).join(", ")}. This workbook was not saved, so no worksheet data was skipped.`);
      const parsed = parseMappedWorkbookRows(sheets, mappings);
      if (!parsed.length) throw new Error("No schedule rows were found in the selected workbook.");
      setRows(parsed);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not read workbook."); }
  };
  const saveImport = async () => {
    setBusy(true); setError("");
    try { const result = await healthApi.createHealthCentreImport({ filename, rows }); setHistory((current) => [{ id: result.id, filename: result.filename, rowCount: result.rowCount, differenceCount: result.differenceCount, possibleDuplicateCount: result.possibleDuplicateCount }, ...current]); onImported(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Import was not saved."); }
    finally { setBusy(false); }
  };
  const englishCount = rows.filter((row) => row.sheetName.toLocaleLowerCase().includes("english")).length;
  const teluguCount = rows.filter((row) => row.sheetName.toLocaleLowerCase().includes("telugu")).length;
  const differenceCount = rows.filter((row) => row.differenceFields.length > 0).length;
  const duplicateCount = rows.filter((row) => row.possibleDuplicateName).length;
  return <div className="hc-import-backdrop"><section className="hc-import" role="dialog" aria-modal="true" aria-labelledby="hc-import-title"><div className="hc-editor-head"><div><span className="eyebrow">Admin import</span><h2 id="hc-import-title">Review schedule workbook</h2></div><button type="button" className="button button-secondary" onClick={onClose}>Close</button></div><p className="small-muted">All detected sheets and original row values are retained. English/Telugu rows are compared only where serial values overlap; a comparison never links or merges records. Similar names and differences require human review. Unparsed rows remain source material and are not used as schedules.</p><label className="hc-upload">Choose .xlsx or .csv<input type="file" accept=".xlsx,.csv" onChange={(event) => void parseFile(event.target.files?.[0])} /></label>{filename && <p className="small-muted">{filename}</p>}{error && <div className="location-form-error" role="alert">{error}</div>}{rows.length > 0 && <><div className="hc-import-summary"><strong>{rows.length} source rows</strong><span>{englishCount} English</span><span>{teluguCount} Telugu</span><span>{differenceCount} differences</span><span>{duplicateCount} possible duplicate names</span><span>{rows.filter((row) => row.validationErrors.length).length} rows need manual schedule parsing</span></div><div className="hc-import-table"><table><thead><tr><th>Sheet / row</th><th>Location</th><th>Mandal</th><th>Week / day</th><th>Source time</th><th>Review</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.sheetName}-${row.rowNumber}-${index}`}><td>{row.sheetName} · {row.rowNumber}</td><td>{row.name || "—"}</td><td>{row.mandal || "—"}</td><td>{row.weekText} {row.dayText}</td><td>{row.fullTimeText}</td><td>{[...row.validationErrors, ...row.differenceFields.map((field) => `Different ${field}`), row.possibleDuplicateName ? "Similar source name" : ""].filter(Boolean).join("; ") || "Ready"}</td></tr>)}</tbody></table></div><button type="button" className="button button-primary" disabled={busy} onClick={() => void saveImport()}>{busy ? "Saving import…" : rows.some((row) => row.validationErrors.length > 0) ? "Save source rows for review" : "Save reviewed import"}</button></>}{history.length > 0 && <p className="small-muted">Saved this session: {history.map((item) => item.filename).join(", ")}</p>}<ImportHistory /></section></div>;
}

function ImportHistory() {
  const history = useApiResource(() => healthApi.healthCentreImportHistory().then((result) => result.data), undefined, "hc-import-history");
  if (history.status !== "ready" || !history.data?.length) return null;
  return <Panel title="Workbook import history" subtitle="Upload history and source difference counts"><div className="hc-history-list">{history.data.map((item) => <div key={item.id}><strong>{item.filename}</strong><span>{item.englishRowCount} English · {item.teluguRowCount} Telugu</span><span>{item.differenceCount} differences · {item.duplicateReviewCount} possible duplicates</span><StatusPill status={item.status} /><small>{new Date(item.createdAt).toLocaleString()}</small></div>)}</div></Panel>;
}

function TeluguSourceReview() {
  return <details className="panel hc-telugu-source"><summary><span><strong>Telugu worksheet source</strong><small>{teluguScheduleSource2026.length} original entries · not automatically paired to English centres</small></span><span className="hc-review-badge">Needs human review</span></summary><div className="hc-telugu-table"><table><thead><tr><th>Excel row</th><th>Serial</th><th>గ్రామం</th><th>మండలం</th><th>వైద్యం జరిగే రోజు</th><th>సమయం</th></tr></thead><tbody>{teluguScheduleSource2026.map((entry) => <tr key={entry.excelRowNumber}><td>{entry.excelRowNumber}</td><td>{entry.serialNumber ?? "—"}</td><td lang="te">{entry.name}</td><td lang="te">{entry.mandal}</td><td lang="te">{entry.frequency}</td><td lang="te">{entry.time}</td></tr>)}</tbody></table></div><p className="small-muted hc-telugu-note">These are the workbook’s original Telugu values. They are shown separately because several entries do not align with English spellings, serials, frequencies or timings. Review them before attaching Telugu names or replacing a schedule.</p></details>;
}
