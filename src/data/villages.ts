import type { VillageLocation } from "@/types/domain";

type LocationSeed = Partial<Omit<VillageLocation, "id" | "name" | "healthCentreId" | "createdAt" | "updatedAt" | "coordinateAudit">>;

const base = {
  country: "India",
  latitude: null,
  longitude: null,
  googleMapsUrl: null,
  verificationStatus: "needs_verification",
  healthCentreId: null,
  source: "User-supplied location sheet; coordinates not provided",
} satisfies Partial<VillageLocation>;

// Keep display names exactly as supplied. Alternate spellings are searchable aliases.
const locationDetails: Record<string, LocationSeed> = {
  Lolla: { ...base, mandal: "Rayavaram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533235" },
  Gangavaram: { ...base, aliases: ["K. Gangavaram"], mandal: "K. Gangavaram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533355" },
  Chelluru: { ...base, mandal: "Rayavaram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533261" },
  Pasalapudi: { ...base, mandal: "Rayavaram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533261" },
  Konkuduru: { ...base, mandal: "Biccavolu", district: "East Godavari", state: "Andhra Pradesh", pinCode: "533343" },
  Sandredu: { ...base, aliases: ["Gandredu"], mandal: "Pedapudi", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533344" },
  Biccavolu: { ...base, mandal: "Biccavolu", district: "East Godavari", state: "Andhra Pradesh", pinCode: "533343" },
  Pedapalla: { ...base, mandal: "Alamuru", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533232" },
  Alamuru: { ...base, mandal: "Alamuru", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533233" },
  Vetlapalem: { ...base, mandal: "Samalkota", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533434" },
  Tatipudi: { ...base, mandal: "Gantyada", district: "Vizianagaram", state: "Andhra Pradesh", pinCode: "535160" },
  Narasraopet: { ...base, aliases: ["Narasaraopet"], mandal: "Narasaraopet", district: "Palnadu", state: "Andhra Pradesh", pinCode: "522601" },
  Buddhavaram: { ...base, mandal: "Gannavaram", district: "Krishna", state: "Andhra Pradesh", pinCode: "521101", latitude: 16.5278104, longitude: 80.8087103, googleMapsUrl: "https://maps.app.goo.gl/VB81z91jBtr9qxqA7", verificationStatus: "provisional", source: "Previously supplied Google Maps pin; village-centre coordinates not verified" },
  Dontamuru: { ...base, mandal: "Pithapuram", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533449" },
  Srungarayanipalem: { ...base, mandal: "Kirlampudi", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533431" },
  Rachapalli: { ...base, mandal: null, district: null, state: "Andhra Pradesh", pinCode: "516213", source: "User-supplied location sheet; Ramapuram/Kalasapadu area is ambiguous" },
  Hyderabad: { ...base, mandal: null, district: "Hyderabad", state: "Telangana", pinCode: "500001" },
  "UFH Kothakota": { ...base, aliases: ["Kothakota"], mandal: "Ravikamatham", district: "Anakapalli", state: "Andhra Pradesh", pinCode: "531114" },
  Mirasapalli: { ...base, aliases: ["Rasimpalli"], mandal: "Setturu (area reference)", district: "Ananthapuramu", state: "Andhra Pradesh", pinCode: "515154", latitude: 16.2797186, longitude: 77.9426665, googleMapsUrl: "https://maps.app.goo.gl/pENXAvhDDwqSv2LaA", verificationStatus: "provisional", source: "Previously supplied Google Maps pin; village-centre coordinates not verified" },
  Bengaluru: { ...base, aliases: ["Bangalore"], mandal: null, district: "Bengaluru Urban", state: "Karnataka", pinCode: "560001" },
  Pedabrahmadevam: { ...base, mandal: "Samalkota", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533434" },
  Perumallapuram: { ...base, mandal: "Thondangi", district: "Kakinada", state: "Andhra Pradesh", latitude: 17.1793077, longitude: 82.430564, googleMapsUrl: "https://maps.app.goo.gl/NJv1wTEf2XoqR4kK8", verificationStatus: "provisional", source: "Previously supplied Google Maps pin; village-centre coordinates not verified" },
  Eluru: { ...base, mandal: "Eluru", district: "Eluru", state: "Andhra Pradesh", pinCode: "534001" },
  Pangidigudem: { ...base, mandal: "Dwaraka Tirumala", district: "Eluru", state: "Andhra Pradesh", pinCode: "534426" },
  "RB Patnam": { ...base, aliases: ["Rayabhupalapatnam"], mandal: "Peddapuram", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533437" },
  Chillangi: { ...base, mandal: "Kirlampudi", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533431" },
  "G Medapadu": { ...base, aliases: ["Gollala Medapadu"], mandal: "Samalkota", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533434" },
  Vendra: { ...base, mandal: "Palacoderu", district: "West Godavari", state: "Andhra Pradesh", pinCode: "534210" },
  Machavaram: { ...base, mandal: "Rayavaram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533261" },
  Buddavaram: { ...base, mandal: "Gannavaram", district: "Krishna", state: "Andhra Pradesh", pinCode: "521101" },
  Kakarapalli: { ...base, mandal: "Kotananduru", district: "Kakinada", state: "Andhra Pradesh", pinCode: "533407" },
  Chinatadepalli: { ...base, mandal: "Tadepalligudem", district: "West Godavari", state: "Andhra Pradesh", pinCode: "534101" },
  Antirvedi: { ...base, aliases: ["Antarvedi"], mandal: "Sakhinetipalli", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533252" },
  Angara: { ...base, mandal: "Kapileswarapuram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533307" },
  Machara: { ...base, mandal: "Kapileswarapuram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533308" },
  Balabhadrapuram: { ...base, mandal: "Biccavolu", district: "East Godavari", state: "Andhra Pradesh", pinCode: "533343" },
  Dharmaraopeta: { ...base, mandal: null, district: null, state: "Andhra Pradesh", pinCode: "534312", source: "User-supplied location sheet; Kovvur/Chagallu area and district require confirmation" },
  Vendandapuram: { ...base, aliases: ["Vedandapuram", "Vedanthapuram"], mandal: "Nidadavole", district: "East Godavari", state: "Andhra Pradesh", pinCode: "534301", latitude: 17.1588911, longitude: 81.3522574, googleMapsUrl: "https://maps.app.goo.gl/F5xcTZPuvDUVqrXh7", verificationStatus: "provisional", source: "Previously supplied Google Maps pin; village-centre coordinates not verified" },
  Nidasanametta: { ...base, aliases: ["Nidasanmetta"], mandal: "Kapileswarapuram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533308" },
  Valluru: { ...base, mandal: "Kapileswarapuram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533308", latitude: 16.8267883, longitude: 81.9444645, googleMapsUrl: "https://maps.app.goo.gl/NJDNhbRHrb59DuJM8", verificationStatus: "provisional", source: "Previously supplied Google Maps pin; village-centre coordinates not verified" },
  Eethakota: { ...base, mandal: "Ravulapalem", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533238" },
  Elamanchili: { ...base, aliases: ["Yelamanchili"], mandal: "Elamanchili", district: "Anakapalli", state: "Andhra Pradesh", pinCode: "531055" },
  Ubalanka: { ...base, mandal: "Ravulapalem", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533237" },
  Narasapurapeta: { ...base, aliases: ["Narasapurapupeta"], mandal: "Ramachandrapuram", district: "Dr. B.R. Ambedkar Konaseema", state: "Andhra Pradesh", pinCode: "533256" },
  "S-Kota": { ...base, aliases: ["Srungavarapukota"], mandal: "Srungavarapukota", district: "Vizianagaram", state: "Andhra Pradesh", pinCode: "535145" },
};

export const requestedVillageNames = Object.keys(locationDetails);
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const normalizeLocationName = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, "");

const requested = Object.entries(locationDetails).map(([name, details]): VillageLocation => ({
  id: slug(name),
  name,
  aliases: details.aliases ?? [],
  district: details.district ?? null,
  mandal: details.mandal ?? null,
  state: details.state ?? "Andhra Pradesh",
  country: details.country ?? "India",
  pinCode: details.pinCode ?? null,
  // Supplied names and administrative references are a controlled master list.
  // No coordinates have been independently verified for this deployment.
  latitude: details.latitude ?? null,
  longitude: details.longitude ?? null,
  googleMapsUrl: details.googleMapsUrl ?? null,
  verificationStatus: details.verificationStatus ?? "needs_verification",
  source: details.source ?? "Manavata supplied village master; coordinates not assigned",
  healthCentreId: null,
}));

export const villageMaster: VillageLocation[] = requested;
