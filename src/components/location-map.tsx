"use client";

import dynamic from "next/dynamic";
import type { VillageLocation } from "@/types/domain";

const LeafletLocationMap = dynamic(() => import("@/components/location-map-canvas"), {
  ssr: false,
  loading: () => <div className="location-map-loading" role="status">Loading interactive map…</div>,
});

export function LocationMap({ locations, height = 360, selectedId, onMarkerSelect }: { locations: VillageLocation[]; height?: number; selectedId?: string; onMarkerSelect?: (location: VillageLocation) => void }) {
  const validCount = locations.filter((location) => typeof location.latitude === "number" && Number.isFinite(location.latitude) && location.latitude >= -90 && location.latitude <= 90 && typeof location.longitude === "number" && Number.isFinite(location.longitude) && location.longitude >= -180 && location.longitude <= 180).length;
  return <div className="location-map-shell" style={{ height }}>
    <LeafletLocationMap locations={locations} selectedId={selectedId} onMarkerSelect={onMarkerSelect} />
    {!validCount && <div className="location-map-empty">No locations with valid coordinates match the current filters.</div>}
  </div>;
}
