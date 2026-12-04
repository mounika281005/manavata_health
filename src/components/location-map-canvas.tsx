"use client";

import { useEffect, useMemo } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { latLngBounds, type LatLngTuple } from "leaflet";
import type { VillageLocation } from "@/types/domain";
import { hasValidCoordinates, locationDirectionsUrl, locationGoogleMapsUrl } from "@/lib/location-utils";

function FitMarkers({ positions }: { positions: LatLngTuple[] }) {
  const map = useMap();
  const key = positions.map(([latitude, longitude]) => `${latitude},${longitude}`).join(";");
  useEffect(() => {
    if (positions.length === 1) map.setView(positions[0], 12, { animate: false });
    else if (positions.length > 1) map.fitBounds(latLngBounds(positions), { padding: [30, 30], maxZoom: 13, animate: false });
  }, [key, map, positions]);
  return null;
}

const markerColor = (status: VillageLocation["verificationStatus"]) => status === "verified" ? "#198754" : status === "provisional" ? "#d39a35" : "#718078";

export default function LocationMapCanvas({ locations, selectedId, onMarkerSelect }: { locations: VillageLocation[]; selectedId?: string; onMarkerSelect?: (location: VillageLocation) => void }) {
  const validLocations = useMemo(() => locations.filter(hasValidCoordinates), [locations]);
  const positions = useMemo(() => validLocations.map((location) => [location.latitude!, location.longitude!] as LatLngTuple), [validLocations]);
  const bounds = positions.length > 1 ? latLngBounds(positions) : undefined;
  const center: LatLngTuple = positions[0] ?? [16.8, 81.9];

  return <MapContainer className="location-leaflet-map" center={center} zoom={positions.length ? 11 : 5} bounds={bounds} scrollWheelZoom>
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
    <FitMarkers positions={positions} />
    {validLocations.map((location) => {
      const color = markerColor(location.verificationStatus);
      const mapsUrl = locationGoogleMapsUrl(location);
      const directionsUrl = locationDirectionsUrl(location);
      return <CircleMarker key={location.id} center={[location.latitude!, location.longitude!]} radius={location.id === selectedId ? 10 : 8} pathOptions={{ color, fillColor: color, fillOpacity: 0.9, weight: 2 }} eventHandlers={{ click: () => onMarkerSelect?.(location) }}>
        <Popup>
          <div className="location-map-popup">
            <strong>{location.name}</strong>
            <span>{location.district ?? "District pending"} · {location.mandal ?? "Mandal pending"}</span>
            <span>{location.latitude?.toFixed(7)}, {location.longitude?.toFixed(7)}</span>
            <span className={`location-status location-status-${location.verificationStatus}`}>{location.verificationStatus.replaceAll("_", " ")}</span>
            <a href={mapsUrl} target="_blank" rel="noreferrer">Open Google Maps</a>
            {directionsUrl && <a href={directionsUrl} target="_blank" rel="noreferrer">Open directions</a>}
          </div>
        </Popup>
      </CircleMarker>;
    })}
  </MapContainer>;
}
