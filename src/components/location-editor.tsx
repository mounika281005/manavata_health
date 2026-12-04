"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/use-api-resource";
import { healthApi } from "@/services/api/health-service";
import { coordinateValidationError, findLocationNameConflict, hasValidCoordinates, locationSlug, normalizeLocationName } from "@/lib/location-utils";
import type { LocationVerificationStatus, VillageLocation } from "@/types/domain";

const statusLabels: Record<LocationVerificationStatus, string> = { verified: "Verified", provisional: "Provisional", needs_verification: "Needs verification" };
const nullableCoordinate = (value: string): number | null => value.trim() === "" ? null : Number(value);

export function LocationEditor({ initial, locations, onClose, onSave }: { initial: VillageLocation | null; locations: VillageLocation[]; onClose: () => void; onSave: (location: VillageLocation) => boolean | Promise<boolean> }) {
  const centres = useApiResource(() => healthApi.centres().then((result) => result.data));
  const [name, setName] = useState(initial?.name ?? "");
  const [aliases, setAliases] = useState(initial?.aliases.join(", ") ?? "");
  const [district, setDistrict] = useState(initial?.district ?? "");
  const [mandal, setMandal] = useState(initial?.mandal ?? "");
  const [state, setState] = useState(initial?.state ?? "Andhra Pradesh");
  const [country, setCountry] = useState(initial?.country ?? "India");
  const [pinCode, setPinCode] = useState(initial?.pinCode ?? "");
  const [latitude, setLatitude] = useState(initial?.latitude === null || initial?.latitude === undefined ? "" : String(initial.latitude));
  const [longitude, setLongitude] = useState(initial?.longitude === null || initial?.longitude === undefined ? "" : String(initial.longitude));
  const [googleMapsUrl, setGoogleMapsUrl] = useState(initial?.googleMapsUrl ?? "");
  const [verificationStatus, setVerificationStatus] = useState<LocationVerificationStatus>(initial?.verificationStatus ?? "needs_verification");
  const [verifiedCoordinatesConfirmed, setVerifiedCoordinatesConfirmed] = useState(false);
  const [source, setSource] = useState(initial?.source ?? "");
  const [healthCentreId, setHealthCentreId] = useState(initial?.healthCentreId ?? "");
  const [auditNote, setAuditNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanedName = name.trim();
    if (!cleanedName || !state.trim() || !country.trim()) { setError("Location name, state and country are required."); return; }
    const aliasNames = aliases.split(",").map((alias) => alias.trim()).filter(Boolean);
    const seenAliases = new Set<string>([normalizeLocationName(cleanedName)]);
    const newAliases = aliasNames.filter((alias) => {
      const normalized = normalizeLocationName(alias);
      if (!normalized || seenAliases.has(normalized)) return false;
      seenAliases.add(normalized);
      return true;
    });
    const duplicate = findLocationNameConflict(cleanedName, newAliases, locations, initial?.id);
    if (duplicate) { setError(`This name or alias is already used by ${duplicate.name}.`); return; }

    const nextLatitude = nullableCoordinate(latitude);
    const nextLongitude = nullableCoordinate(longitude);
    const coordinateError = coordinateValidationError(nextLatitude, nextLongitude);
    if (coordinateError) { setError(coordinateError); return; }
    if (verificationStatus !== "needs_verification" && !hasValidCoordinates({ latitude: nextLatitude, longitude: nextLongitude })) { setError("Only locations with a valid coordinate pair can be provisional or verified."); return; }
    const coordinatesChanged = (initial?.latitude ?? null) !== nextLatitude || (initial?.longitude ?? null) !== nextLongitude;
    const previouslyVerifiedUnchanged = initial?.verificationStatus === "verified" && !coordinatesChanged;
    if (verificationStatus === "verified" && !previouslyVerifiedUnchanged && !verifiedCoordinatesConfirmed) { setError("Confirm that you checked these coordinates before marking the location verified."); return; }
    if (initial && coordinatesChanged && auditNote.trim().length < 5) { setError("Add a reason of at least 5 characters for changing coordinates."); return; }
    if (googleMapsUrl.trim()) {
      try { new URL(googleMapsUrl.trim()); } catch { setError("Enter a valid Google Maps URL."); return; }
    }

    const now = new Date().toISOString();
    const coordinateAudit = [...(initial?.coordinateAudit ?? [])];
    const effectiveStatus = nextLatitude === null && nextLongitude === null ? "needs_verification" : verificationStatus;
    const location: VillageLocation = {
      id: initial?.id ?? locationSlug(cleanedName), name: cleanedName, aliases: newAliases,
      district: district.trim() || null, mandal: mandal.trim() || null, state: state.trim(), country: country.trim(), pinCode: pinCode.trim() || null,
      latitude: nextLatitude, longitude: nextLongitude, googleMapsUrl: googleMapsUrl.trim() || null, verificationStatus: effectiveStatus,
      source: source.trim() || null, healthCentreId: healthCentreId || null,
      createdAt: initial?.createdAt ?? now, updatedAt: now, coordinateAudit, coordinateChangeNote: auditNote.trim() || undefined,
      coordinatesChecked: verificationStatus === "verified" && (previouslyVerifiedUnchanged || verifiedCoordinatesConfirmed),
    };
    setSaving(true);
    try {
      if (await onSave(location)) onClose();
      else setError("The server did not confirm this change. No local record was saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The server did not confirm this change. No local record was saved."); }
    finally { setSaving(false); }
  };

  return <div className="modal-backdrop" onMouseDown={(event) => event.currentTarget === event.target && onClose()}><form className="modal location-editor" onSubmit={submit}>
    <div className="modal-header"><div><h2 className="modal-title">{initial ? "Edit location" : "Add location"}</h2><p className="modal-copy">Changes are sent to the API. The server must authorize this request and append coordinate audit history.</p></div><button type="button" className="icon-button" aria-label="Close editor" onClick={onClose}>×</button></div>
    <div className="modal-body"><div className="form-grid">
      <label className="form-field"><span className="form-label">Village / location name *</span><input className="form-control" required value={name} onChange={(event) => setName(event.target.value)} autoFocus /></label>
      <label className="form-field"><span className="form-label">Alternate names</span><input className="form-control" value={aliases} onChange={(event) => setAliases(event.target.value)} placeholder="Comma-separated aliases" /></label>
      <label className="form-field"><span className="form-label">District</span><input className="form-control" value={district} onChange={(event) => setDistrict(event.target.value)} /></label>
      <label className="form-field"><span className="form-label">Mandal</span><input className="form-control" value={mandal} onChange={(event) => setMandal(event.target.value)} /></label>
      <label className="form-field"><span className="form-label">State *</span><input className="form-control" required value={state} onChange={(event) => setState(event.target.value)} /></label>
      <label className="form-field"><span className="form-label">Country *</span><input className="form-control" required value={country} onChange={(event) => setCountry(event.target.value)} /></label>
      <label className="form-field"><span className="form-label">PIN code</span><input className="form-control" value={pinCode} onChange={(event) => setPinCode(event.target.value)} inputMode="numeric" /></label>
      <label className="form-field"><span className="form-label">Health centre association</span><select className="form-control" value={healthCentreId} onChange={(event) => setHealthCentreId(event.target.value)}><option value="">Unassigned</option>{(centres.data ?? []).map((centre) => <option key={centre.id} value={centre.id}>{centre.name}</option>)}</select></label>
      <label className="form-field"><span className="form-label">Latitude</span><input className="form-control" inputMode="decimal" type="number" step="any" min="-90" max="90" value={latitude} onChange={(event) => setLatitude(event.target.value)} placeholder="Leave empty when unknown" /></label>
      <label className="form-field"><span className="form-label">Longitude</span><input className="form-control" inputMode="decimal" type="number" step="any" min="-180" max="180" value={longitude} onChange={(event) => setLongitude(event.target.value)} placeholder="Leave empty when unknown" /></label>
      <label className="form-field"><span className="form-label">Verification status</span><select className="form-control" value={verificationStatus} onChange={(event) => setVerificationStatus(event.target.value as LocationVerificationStatus)}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="form-field"><span className="form-label">Google Maps link</span><input className="form-control" type="url" value={googleMapsUrl} onChange={(event) => setGoogleMapsUrl(event.target.value)} placeholder="Optional place or pin link" /></label>
      <label className="form-field full"><span className="form-label">Coordinate source / reference</span><input className="form-control" value={source} onChange={(event) => setSource(event.target.value)} placeholder="Map reference or field verification source" /></label>
      {verificationStatus === "verified" && <label className="form-field full check-item"><input type="checkbox" checked={verifiedCoordinatesConfirmed} onChange={(event) => setVerifiedCoordinatesConfirmed(event.target.checked)} />I checked this coordinate pair against the stated place or field reference.</label>}
      {initial && <label className="form-field full"><span className="form-label">Coordinate change note</span><input className="form-control" value={auditNote} onChange={(event) => setAuditNote(event.target.value)} placeholder="Required when changing coordinates" /></label>}
      {error && <div className="form-field full location-form-error" role="alert">{error}</div>}
    </div></div>
    <div className="modal-footer"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit" disabled={saving}>{saving ? "Submitting…" : initial ? "Submit update to API" : "Submit new village to API"}</button></div>
  </form></div>;
}
