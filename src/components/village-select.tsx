"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, MapPin, Search } from "lucide-react";
import { useVillageStore } from "@/hooks/use-villages";
import type { VillageLocation } from "@/types/domain";
import { hasValidCoordinates, normalizeLocationName } from "@/lib/location-utils";

const findLocation = (locations: VillageLocation[], value: string) => locations.find((location) => [location.name, ...location.aliases].some((name) => normalizeLocationName(name) === normalizeLocationName(value)));

export function VillageSelect({ value, onChange, placeholder = "Search and select a village", required = false, invalid = false }: { value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; invalid?: boolean }) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const { villages } = useVillageStore();
  const selected = findLocation(villages, value);
  useEffect(() => setQuery(selected?.name ?? value), [selected?.id, value]);
  const matches = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return villages.filter((location) => !normalized || `${location.name} ${location.aliases.join(" ")} ${location.mandal ?? ""} ${location.district ?? ""} ${location.state}`.toLowerCase().includes(normalized)).slice(0, 10);
  }, [query, villages]);
  return <div className="village-select-wrap">
    <div className={`village-select-control ${invalid ? "invalid" : ""}`}><Search size={13} color="#89958d" /><input value={query} onChange={(event) => { setQuery(event.target.value); onChange(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 120)} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); if (event.key === "ArrowDown") setOpen(true); }} placeholder={placeholder} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-invalid={invalid} required={required} /><ChevronDown size={13} color="#95a199" /></div>
    {open && <div className="village-options" role="listbox">{matches.length ? matches.map((location) => <button type="button" key={location.id} className="village-option" role="option" aria-selected={location.id === selected?.id} onMouseDown={(event) => event.preventDefault()} onClick={() => { setQuery(location.name); onChange(location.name); setOpen(false); }}><span className="village-option-name">{location.name}{location.id === selected?.id && <Check size={12} color="#198754" />}</span><span className="village-option-meta"><MapPin size={10} />{[location.mandal, location.district, location.state].filter(Boolean).join(" · ") || "Administrative details pending"} · {location.healthCentreId ? "Assigned to a health centre" : "Health centre unassigned"}{hasValidCoordinates(location) ? ` · ${location.latitude!.toFixed(4)}, ${location.longitude!.toFixed(4)}` : ""}</span></button>) : <div className="village-option-empty">No approved village matches this search.</div>}</div>}
    {selected && <span className="village-selected-meta">{[selected.mandal, selected.district, selected.state].filter(Boolean).join(" · ") || "Administrative details pending"} · {selected.verificationStatus.replaceAll("_", " ")}</span>}
  </div>;
}
