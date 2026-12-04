import type { VillageLocation } from "@/types/domain";

export const normalizeLocationName = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
export const locationSlug = (value: string) => value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function findLocationNameConflict(name: string, aliases: string[], existing: VillageLocation[], excludeId?: string): VillageLocation | undefined {
  const incomingNames = [name, ...aliases].map(normalizeLocationName).filter(Boolean);
  return existing.find((location) => location.id !== excludeId && [location.name, ...location.aliases].some((existingName) => incomingNames.includes(normalizeLocationName(existingName))));
}

export function hasValidCoordinates(location: Pick<VillageLocation, "latitude" | "longitude">): boolean {
  return typeof location.latitude === "number" && Number.isFinite(location.latitude) && location.latitude >= -90 && location.latitude <= 90 &&
    typeof location.longitude === "number" && Number.isFinite(location.longitude) && location.longitude >= -180 && location.longitude <= 180;
}

export function coordinateValidationError(latitude: number | null, longitude: number | null): string | null {
  if (latitude === null && longitude === null) return null;
  if (latitude === null || longitude === null) return "Enter both latitude and longitude, or leave both empty.";
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return "Latitude must be between -90 and 90.";
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return "Longitude must be between -180 and 180.";
  return null;
}

export function locationGoogleMapsUrl(location: VillageLocation): string {
  if (location.googleMapsUrl) return location.googleMapsUrl;
  const query = [location.name, location.mandal, location.district, location.state, location.country].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function locationDirectionsUrl(location: VillageLocation): string | null {
  if (!hasValidCoordinates(location)) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${location.latitude},${location.longitude}`;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (character === '"' && quoted && input[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      row.push(cell); cell = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += character;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

const csvColumns: (keyof VillageLocation)[] = ["id", "name", "aliases", "district", "mandal", "state", "country", "pinCode", "latitude", "longitude", "googleMapsUrl", "verificationStatus", "source", "healthCentreId"];
export function locationsToCsv(locations: VillageLocation[]): string {
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [csvColumns.join(","), ...locations.map((location) => csvColumns.map((column) => escape(column === "aliases" ? location.aliases.join("; ") : location[column])).join(","))].join("\r\n");
}

export function csvHeaderMap(headers: string[]): Map<string, number> {
  const aliases: Record<string, string> = {
    village: "name", villageName: "name", villageLocation: "name", villageCity: "name", location: "name", locationName: "name", lat: "latitude", lng: "longitude", lon: "longitude",
    googleMaps: "googleMapsUrl", googleMapsLink: "googleMapsUrl", googleMapsURL: "googleMapsUrl", mapsUrl: "googleMapsUrl", status: "verificationStatus", alternateName: "aliases", alternateNames: "aliases", alias: "aliases", pincode: "pinCode", pin: "pinCode",
  };
  return new Map(headers.map((header, index) => {
    const key = header.trim().replace(/[^a-zA-Z0-9]/g, "");
    const normalized = key.length ? key[0].toLowerCase() + key.slice(1) : key;
    return [aliases[normalized] ?? normalized, index];
  }));
}

export function csvCell(row: string[], headers: Map<string, number>, ...names: string[]): string {
  const index = names.map((name) => headers.get(name)).find((value) => value !== undefined);
  return index === undefined ? "" : (row[index] ?? "").trim();
}
