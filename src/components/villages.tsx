"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, MapPin, Plus, Upload } from "lucide-react";
import { LocationEditor } from "@/components/location-editor";
import { LocationMap } from "@/components/location-map";
import { BackendConnectionNotice, ResourceState } from "@/components/api-state";
import { DataTable, PageHeader, Panel, SearchFilter } from "@/components/ui";
import { useApiResource } from "@/hooks/use-api-resource";
import { useVillageStore } from "@/hooks/use-villages";
import { healthApi } from "@/services/api/health-service";
import { coordinateValidationError, csvCell, csvHeaderMap, findLocationNameConflict, hasValidCoordinates, locationGoogleMapsUrl, locationSlug, locationsToCsv, normalizeLocationName, parseCsv } from "@/lib/location-utils";
import type { Camp, LocationVerificationStatus, VillageLocation } from "@/types/domain";

const statusText: Record<LocationVerificationStatus, string> = { verified: "Verified", provisional: "Provisional", needs_verification: "Needs verification" };
const sameVillage = (camp: Camp, village: VillageLocation) => camp.locationId === village.id || [village.name, ...village.aliases].some((name) => normalizeLocationName(name) === normalizeLocationName(camp.village));

export function VillagesPage() {
  const router = useRouter();
  const { villages, status, error, reload } = useVillageStore();
  const permissions = useApiResource(() => healthApi.permissions(), () => false);
  const [search, setSearch] = useState("");
  const [district, setDistrict] = useState("All districts");
  const [mandal, setMandal] = useState("All mandals");
  const [stateFilter, setStateFilter] = useState("All states");
  const [country, setCountry] = useState("All countries");
  const [healthCentre, setHealthCentre] = useState("All health centres");
  const [verification, setVerification] = useState("All statuses");
  const [editor, setEditor] = useState<VillageLocation | null | undefined>(undefined);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const [confirmVerifiedCsv, setConfirmVerifiedCsv] = useState(false);
  const canManage = permissions.status === "ready" && permissions.data?.role === "Admin" && permissions.data.permissions.includes("villages:write");
  const centres = useApiResource(() => healthApi.centres().then((result) => result.data));
  const districts = [...new Set(villages.map((location) => location.district).filter((value): value is string => Boolean(value)))].sort();
  const mandals = [...new Set(villages.map((location) => location.mandal).filter((value): value is string => Boolean(value)))].sort();
  const states = [...new Set(villages.map((location) => location.state))].sort();
  const countries = [...new Set(villages.map((location) => location.country))].sort();
  const filtered = useMemo(() => villages.filter((location) => (district === "All districts" || location.district === district) && (mandal === "All mandals" || location.mandal === mandal) && (stateFilter === "All states" || location.state === stateFilter) && (country === "All countries" || location.country === country) && (healthCentre === "All health centres" || (healthCentre === "Unassigned" ? !location.healthCentreId : location.healthCentreId === healthCentre)) && (verification === "All statuses" || location.verificationStatus === verification) && `${location.name} ${location.aliases.join(" ")} ${location.district ?? ""} ${location.mandal ?? ""} ${location.state}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)), [villages, district, mandal, stateFilter, country, healthCentre, verification, search]);
  const save = async (location: VillageLocation) => {
    const conflict = findLocationNameConflict(location.name, location.aliases, villages, location.id);
    if (conflict) return false;
    try {
      const { id, ...record } = location;
      if (editor?.id) await healthApi.updateVillage(id, record);
      else await healthApi.createVillage(record);
      reload();
      return true;
    } catch { return false; }
  };
  const exportCsv = () => {
    const blob = new Blob([locationsToCsv(villages)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "manavata-village-locations.csv"; anchor.click(); URL.revokeObjectURL(url);
  };
  const importCsv = async (file?: File) => {
    setImportError(""); setImportMessage("");
    if (!file) return;
    if (!canManage) { setImportError("The server has not confirmed administrator permission. No locations were imported."); return; }
    setImportBusy(true);
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) throw new Error("The CSV must contain a header and at least one location row.");
      const headers = csvHeaderMap(rows[0]);
      if (!["name", "state", "country"].every((key) => headers.has(key))) throw new Error("Required CSV columns are name, state and country. Export a CSV template from this page to see all fields.");
      const staged: VillageLocation[] = [];
      const issues: string[] = [];
      for (const [index, row] of rows.slice(1).entries()) {
        const line = index + 2;
        const name = csvCell(row, headers, "name");
        const state = csvCell(row, headers, "state");
        const country = csvCell(row, headers, "country");
        const aliases = csvCell(row, headers, "aliases").split(/[;|]/).map((value) => value.trim()).filter(Boolean);
        const incomingKeys = [name, ...aliases].map(normalizeLocationName).filter(Boolean);
        if (new Set(incomingKeys).size !== incomingKeys.length) { issues.push(`Row ${line}: the village name and aliases must be unique after normalization.`); continue; }
        const latitudeText = csvCell(row, headers, "latitude");
        const longitudeText = csvCell(row, headers, "longitude");
        const latitude = latitudeText === "" ? null : Number(latitudeText);
        const longitude = longitudeText === "" ? null : Number(longitudeText);
        const requestedStatus = csvCell(row, headers, "verificationStatus", "status") || "needs_verification";
        const statusValue = requestedStatus.toLowerCase().replaceAll(" ", "_") as LocationVerificationStatus;
        if (!name || !state || !country) { issues.push(`Row ${line}: name, state and country are required.`); continue; }
        if (!["verified", "provisional", "needs_verification"].includes(statusValue)) { issues.push(`Row ${line}: invalid verification status.`); continue; }
        const coordinateError = coordinateValidationError(latitude, longitude);
        if (coordinateError) { issues.push(`Row ${line}: ${coordinateError}`); continue; }
        if (statusValue !== "needs_verification" && !hasValidCoordinates({ latitude, longitude })) { issues.push(`Row ${line}: provisional and verified locations require valid coordinates.`); continue; }
        if (statusValue === "verified" && !confirmVerifiedCsv) { issues.push(`Row ${line}: verify these coordinates manually, then check the confirmation before import.`); continue; }
        const record: VillageLocation = { id: locationSlug(name), name, aliases, district: csvCell(row, headers, "district") || null, mandal: csvCell(row, headers, "mandal") || null, state, country, pinCode: csvCell(row, headers, "pinCode") || null, latitude, longitude, googleMapsUrl: csvCell(row, headers, "googleMapsUrl") || null, verificationStatus: statusValue, source: csvCell(row, headers, "source") || "Imported by authorized administrator", healthCentreId: csvCell(row, headers, "healthCentreId") || null };
        const conflict = findLocationNameConflict(record.name, record.aliases, [...villages, ...staged]);
        if (conflict) { issues.push(`Row ${line}: name or alias already exists as ${conflict.name}.`); continue; }
        staged.push(record);
      }
      if (issues.length) throw new Error(`CSV import stopped before saving. ${issues.slice(0, 5).join(" ")}${issues.length > 5 ? ` Plus ${issues.length - 5} more row errors.` : ""}`);
      let savedCount = 0;
      const saveErrors: string[] = [];
      for (const record of staged) {
        const { id, ...payload } = record;
        try { await healthApi.createVillage(payload); savedCount += 1; }
        catch (cause) { saveErrors.push(`${record.name}: ${cause instanceof Error ? cause.message : "server did not confirm save"}`); }
      }
      if (savedCount) reload();
      if (saveErrors.length) throw new Error(`${savedCount} location(s) saved by the API; ${saveErrors.length} failed: ${saveErrors.slice(0, 3).join("; ")}`);
      setImportMessage(`${savedCount} location(s) imported and confirmed by the API.`);
    } catch (cause) { setImportError(cause instanceof Error ? cause.message : "CSV could not be imported."); }
    finally { setImportBusy(false); }
  };
  const apiAvailable = status === "connected" || status === "empty";
  const mapMarkerCount = filtered.filter(hasValidCoordinates).length;
  const emptyList = apiAvailable ? "No village records returned by the API." : "The approved 45-name reference list is displayed until the API is connected.";
  const columns = [
    { key: "name", label: "Village / location", sortValue: (item: VillageLocation) => item.name, render: (item: VillageLocation) => <button className="row-link" onClick={() => router.push(`/locations/${item.id}`)}>{item.name}{item.aliases.length ? <span className="table-secondary">Aliases: {item.aliases.join(", ")}</span> : null}</button> },
    { key: "district", label: "District", render: (item: VillageLocation) => item.district ?? "Not supplied" },
    { key: "mandal", label: "Mandal", render: (item: VillageLocation) => item.mandal ?? "Not supplied" },
    { key: "latitude", label: "Latitude", render: (item: VillageLocation) => item.latitude ?? "—" },
    { key: "longitude", label: "Longitude", render: (item: VillageLocation) => item.longitude ?? "—" },
    { key: "verificationStatus", label: "Status", render: (item: VillageLocation) => statusText[item.verificationStatus] },
    { key: "action", label: "Action", render: (item: VillageLocation) => <span className="location-actions"><button className="button button-secondary" onClick={() => router.push(`/locations/${item.id}`)}>Details</button>{canManage && <button className="button button-secondary" onClick={() => setEditor(item)}>Edit</button>}<a className="button button-quiet" href={locationGoogleMapsUrl(item)} target="_blank" rel="noreferrer" aria-label={`Open ${item.name} in Maps`}><ExternalLink size={12} /> Maps</a></span> },
  ];
  return <div className="content"><PageHeader eyebrow="Approved location master" title="Village & Location Master" description="The 45 supplied Manavata locations are kept as a read-only reference until the API is connected. Operational edits require an authenticated administrator and API." actions={<><button className="button button-secondary" onClick={reload}>Refresh</button><button className="button button-secondary" onClick={exportCsv}><Download size={13} /> Export CSV</button><label className="button button-secondary" title={!canManage ? "Administrator API permission is not available" : "Import locations to the API"}><Upload size={13} /> Import CSV<input type="file" accept=".csv,text/csv" disabled={!canManage || importBusy} style={{ display: "none" }} onChange={(event) => { void importCsv(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label><button className="button button-primary" disabled={!canManage} onClick={() => setEditor(null)} title={!canManage ? "Administrator API permission is not available" : undefined}><Plus size={13} /> Add location</button></>} /><BackendConnectionNotice />
    {status === "error" && <div className="notice-banner api-disconnected" role="alert">Village API could not be loaded: {error}</div>}
    {permissions.status === "error" && <div className="notice-banner api-disconnected" role="status">Administrator permissions are unavailable; village changes remain disabled.</div>}
    {!canManage && <div className="notice-banner api-disconnected">Read-only reference list. Add/edit controls are enabled only for a server-authorized administrator.</div>}
    <label className="check-item"><input type="checkbox" checked={confirmVerifiedCsv} onChange={(event) => setConfirmVerifiedCsv(event.target.checked)} />I have personally checked any CSV coordinates marked Verified.</label>
    {importBusy && <div className="notice-banner" role="status">Validating CSV and sending locations to the API…</div>}{importError && <div className="notice-banner api-disconnected" role="alert">{importError}</div>}{importMessage && <div className="notice-banner" role="status">{importMessage}</div>}
    <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}><div className="location-stat-card"><span>Locations in API</span><strong>{apiAvailable ? villages.length : "—"}</strong></div><div className="location-stat-card"><span>Verified</span><strong>{apiAvailable ? villages.filter((location) => location.verificationStatus === "verified" && hasValidCoordinates(location)).length : "—"}</strong></div><div className="location-stat-card"><span>Provisional</span><strong>{apiAvailable ? villages.filter((location) => location.verificationStatus === "provisional" && hasValidCoordinates(location)).length : "—"}</strong></div><div className="location-stat-card"><span>Needs verification</span><strong>{apiAvailable ? villages.filter((location) => location.verificationStatus === "needs_verification" || !hasValidCoordinates(location)).length : "—"}</strong></div></div>
    <div className="filters-row"><SearchFilter value={search} onChange={setSearch} placeholder="Search village name or alias" /><select className="filter-select" value={country} onChange={(event) => setCountry(event.target.value)}><option>All countries</option>{countries.map((item) => <option key={item}>{item}</option>)}</select><select className="filter-select" value={stateFilter} onChange={(event) => setStateFilter(event.target.value)}><option>All states</option>{states.map((item) => <option key={item}>{item}</option>)}</select><select className="filter-select" value={district} onChange={(event) => setDistrict(event.target.value)}><option>All districts</option>{districts.map((item) => <option key={item}>{item}</option>)}</select><select className="filter-select" value={mandal} onChange={(event) => setMandal(event.target.value)}><option>All mandals</option>{mandals.map((item) => <option key={item}>{item}</option>)}</select><select className="filter-select" value={healthCentre} onChange={(event) => setHealthCentre(event.target.value)}><option>All health centres</option><option value="Unassigned">Unassigned</option>{(centres.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select className="filter-select" value={verification} onChange={(event) => setVerification(event.target.value)}><option>All statuses</option><option value="verified">Verified</option><option value="provisional">Provisional</option><option value="needs_verification">Needs verification</option></select></div>
    <div className="grid-2 equal"><Panel title="Geographic coverage" subtitle="Verified and provisional locations with valid coordinates are shown"><LocationMap locations={filtered} height={330} /></Panel><Panel title="Coordinate state"><div className="empty-state"><MapPin size={20} /><strong>{mapMarkerCount} mapped locations</strong><p>Green markers are verified; amber markers are provisional. Locations without valid coordinates are not shown.</p></div></Panel></div>
    <Panel title="Village master" subtitle={apiAvailable ? `${filtered.length} API records match the filters` : `${filtered.length} names in the supplied reference list`} padded={false}>{status === "loading" ? <div className="empty-state" role="status"><strong>Loading village records…</strong></div> : <DataTable columns={columns} rows={filtered} rowKey={(item) => item.id} onRowClick={(item) => router.push(`/locations/${item.id}`)} empty={emptyList} pageSize={10} />}</Panel>
    {editor !== undefined && <LocationEditor initial={editor} locations={villages} onClose={() => setEditor(undefined)} onSave={save} />}
  </div>;
}

export function VillageProfilePage({ id }: { id: string }) {
  const router = useRouter();
  const { villages } = useVillageStore();
  const location = villages.find((item) => item.id === id) ?? villages.find((item) => locationSlug(item.name) === id);
  const [search, setSearch] = useState("");
  const camps = useApiResource<Camp[]>(() => healthApi.camps().then((result) => result.data.filter((camp) => location && sameVillage(camp, location))), undefined, location?.id);
  if (!location) return <div className="content"><button className="back-link" onClick={() => router.push("/locations")}><ArrowLeft size={13} /> Village master</button><div className="empty-state"><strong>Village name is not in the approved master</strong></div></div>;
  const matching = camps.data ?? [];
  const patients = matching.reduce((sum, camp) => sum + (camp.totalPatients ?? camp.participants ?? 0), 0);
  const newCases = matching.reduce((sum, camp) => sum + (camp.newCases ?? 0), 0);
  const oldCases = matching.reduce((sum, camp) => sum + (camp.oldCases ?? camp.returningCases ?? 0), 0);
  const services = [...new Set(matching.flatMap((camp) => camp.services))];
  const history = matching.filter((camp) => `${camp.name} ${camp.village}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="content"><button className="back-link" onClick={() => router.push("/locations")}><ArrowLeft size={13} /> Village Master</button><PageHeader eyebrow={location.district ?? "District not supplied"} title={location.name} description={`${location.mandal ?? "Mandal not supplied"} · ${location.state} · ${statusText[location.verificationStatus]}`} /><BackendConnectionNotice />
    <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>{[["Historical camps", matching.length], ["Patients", patients], ["New cases", newCases], ["Old cases", oldCases]].map(([label, value]) => <div className="kpi-card" key={label}><span className="kpi-label">{label}</span><div className="kpi-value">{camps.status === "disconnected" || camps.status === "loading" ? "—" : value}</div></div>)}</div>
    <div className="grid-2 equal"><Panel title="Location details"><div className="activity-list">{[["Display name", location.name], ["Aliases", location.aliases.join(", ") || "None"], ["District", location.district ?? "Not supplied"], ["Mandal", location.mandal ?? "Not supplied"], ["State", location.state], ["Country", location.country], ["Latitude", location.latitude ?? "Not supplied"], ["Longitude", location.longitude ?? "Not supplied"], ["Verification", statusText[location.verificationStatus]]].map(([label, value]) => <div className="activity-item" key={label}><span>{label}</span><strong style={{ marginLeft: "auto" }}>{value}</strong></div>)}</div></Panel><Panel title="Services from saved camp records"><div className="checkbox-list">{services.length ? services.map((service) => <span className="check-item" key={service}>{service}</span>) : <p>No services recorded yet.</p>}</div></Panel></div>
    <Panel title="Historical camps" subtitle="Records are matched from the saved location ID or approved name" padded={false}><SearchFilter value={search} onChange={setSearch} placeholder="Search historical camps" /><ResourceState status={camps.status} error={camps.error} empty="No medical camps recorded yet.">{camps.data && <DataTable columns={[{ key: "date", label: "Date" }, { key: "name", label: "Camp", render: (camp: Camp) => <Link className="row-link" href={`/camps/${camp.id}`}>{camp.name}</Link> }, { key: "venue", label: "Venue" }, { key: "totalPatients", label: "Patients", render: (camp: Camp) => camp.totalPatients ?? camp.participants }, { key: "newCases", label: "New" }, { key: "oldCases", label: "Old", render: (camp: Camp) => camp.oldCases ?? camp.returningCases }, { key: "services", label: "Services", render: (camp: Camp) => camp.services.join(", ") }]} rows={history} rowKey={(camp) => camp.id} empty="No medical camps recorded yet." />}</ResourceState></Panel>
  </div>;
}

export function villageStats(location: VillageLocation, campRows: Camp[] = []) {
  const historicalCamps = campRows.filter((camp) => sameVillage(camp, location));
  return { historicalCamps, totalCamps: historicalCamps.length, patients: historicalCamps.reduce((sum, camp) => sum + (camp.totalPatients ?? camp.participants ?? 0), 0), newCases: historicalCamps.reduce((sum, camp) => sum + (camp.newCases ?? 0), 0), oldCases: historicalCamps.reduce((sum, camp) => sum + (camp.oldCases ?? camp.returningCases ?? 0), 0) };
}
