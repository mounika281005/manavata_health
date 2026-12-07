export type WeekdayName = "Sunday" | "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday";

export interface HealthCentreScheduleSource {
  id: string;
  serialNumber: number;
  sourceWeek: string;
  weekNumber: 1 | 2 | 3 | 4;
  weekday: WeekdayName;
  weekdayNumber: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  sourceName: string;
  sourceMandal: string;
  sourceTime: string;
  sourceStartTime: string;
  sourceEndTime: string;
  startMinutes: number;
  endMinutes: number;
  sourceSheet: "English";
  sourceWorkbook: string;
}

const sourceRows = [
  [1, "1st Sunday", "Lolla", "Rayavaram", "9.00am to 2.00pm"],
  [2, "1st Sunday", "Bhathapuram, S-kota", "Srungavarapukota", "9.00am to 2.00pm"],
  [3, "1st Sunday", "Nidasanametta", "Kapileswarapuram", "8.30am to 12.00pm"],
  [4, "1st Sunday", "G.Medapadu", "Samarlakota", "9.00am to 3.00pm"],
  [5, "1st Monday", "G Mamidada", "Pedapudi", "9.00am to 4.00pm"],
  [6, "1st Monday", "Vetlapalem", "Samalkota", "5.00pm to 9.00pm"],
  [7, "1st Monday", "Pedapalla", "Alamuru", "8.30am to 1.00pm"],
  [8, "1st Tuesday", "Eluru", "Eluru", "9.30am to 6.15pm"],
  [9, "1st Tuesday", "Narasaraopeta", "Narasaraopeta", "9.00am to 12.00pm"],
  [10, "1st Tuesday", "Ubalanka", "Ravulapalem", "9.30 am to 1.30pm"],
  [11, "1st Wednesday", "Biikkavolu", "Biikkavolu", "9.00am to 3.00pm"],
  [12, "1st Wednesday", "Draksharamam", "Ramachandrapuram", "8.30am to 1.00 pm"],
  [13, "1st Thursday", "Gangavaram", "Gangavaram", "9.00am to 2.00pm"],
  [14, "1st Friday", "Ankampalem", "Atreyapuram", "9.00am to 1.00pm"],
  [15, "1st Friday", "Tathipudi", "Atreyapuram", "2.00pm to 4.00pm"],
  [16, "1st Friday", "Kottaperumallapuram", "Todangi,Kakinada", "9.00am to 3.00pm"],
  [17, "1st Saturday", "Sandredu", "Sandredu", "9.00am to 2.00pm"],
  [18, "1st Saturday", "Pedhabrahamadevam", "Samarlakota", "9.00am to 4.00pm"],
  [19, "2nd Sunday", "Lolla", "Rayavaram", "9.00am to 2.00pm"],
  [20, "2nd Sunday", "Bhathapuram, S-kota", "Srungavarapukota", "9.00am to 2.00pm"],
  [21, "2nd Monday", "Vetlapalem", "Samalkota", "6.00pm to 9.00pm"],
  [22, "2nd Monday", "Kunkuduru", "Bikkavolu", "9.00am to 1.00 pm"],
  [23, "2nd Monday", "Balabadrapuram", "Bikkavolu", "9.00am to 3.00pm"],
  [24, "2nd Monday", "Rachapalli", "Pathipadu", "9.00am to 3.00pm"],
  [25, "2nd Tuesday", "Thajampudi", "Devarapalli", "10.00am to 3.00pm"],
  [26, "2nd Tuesday", "Kurmapuram", "Rayavaram", "8.30am to 11.30 am"],
  [27, "2nd Tuesday", "Vedhurupaka", "Rayavaram", "9.00am to 1.40 pm"],
  [28, "2nd Wednesday", "Biikkavolu", "Biikkavolu", "8.00am to 2.00 pm"],
  [29, "2nd Thursday", "Gangavaram", "Gangavaram", "9.00am to 2.00 pm"],
  [30, "2nd Friday", "Alamuru", "Alamuru", "9.00am to 12.30 pm"],
  [31, "2nd Saturday", "Sandredu", "Sandredu", "9.00am to 2.00pm"],
  [32, "3rd Sunday", "Lolla", "Rayavaram", "9.00am to 4.00 pm"],
  [33, "3rd Sunday", "Bhathapuram, S-kota", "Srungavarapukota", "9.00am to 2.00 pm"],
  [34, "3rd  Monday", "G Mamidada", "Pedapudi", "9.00am to 4.00pm"],
  [35, "3rd  Monday", "Vetlapalem", "Samalkota", "5.00pm to 9.00pm"],
  [36, "3rd Tuesday", "Rajapangidigudem", "Dwarakatirumala", "9.00am to 6.00 pm"],
  [37, "3rd Tuesday", "Marripudi", "Rangampet", "9.00am to 3.00pm"],
  [38, "3rd Tuesday", "Machavaram", "Rayavaram", "9.00am to 1.00 pm"],
  [39, "3rd Wednesday", "Biikkavolu", "Biikkavolu", "9.00am to 4.00 pm"],
  [40, "3rd Wednesday", "Draksharamam", "Ramachandrapuram", "8.30am to 1.00 pm"],
  [41, "3rd Wednesday", "Korimilli", "Kapileswarapuram", "8.00am to 5.00pm"],
  [42, "3rd Wednesday", "Boddavaram", "Kotananduru", "9.30am to 3.00 pm"],
  [43, "3rd Wednesday", "Kakarapalli", "Kotananduru", "4.00pm to 7.30pm"],
  [44, "3rd Thursday", "Gangavaram", "Gangavaram", "9.00am to 2.00 pm"],
  [45, "3rd Friday", "Kottaperumallapuram", "Todangi,Kakinada", "9.00am to 3.00pm"],
  [46, "3rd Friday", "Machara", "Kapileswarapuram", "9.00am to 5.30 pm"],
  [47, "3rd Saturday", "Angara", "Kapileswarapuram", "9.00am to 5.00pm"],
  [48, "3rd Saturday", "Sandredu", "Sandredu", "9.00am to 1.00 pm"],
  [49, "4th Sunday", "Lolla", "Rayavaram", "9.00am to 4.00 pm"],
  [50, "4th Sunday", "Bhathapuram, S-kota", "Srungavarapukota", "9.00am to 2.30pm"],
  [51, "4th Sunday", "Chinatadepalli", "Tadepalligudem", "9.00am to 4.30 pm"],
  [52, "4th Sunday", "RB patnam", "Peddapuram", "9.00am to 3.00 pm"],
  [53, "4th Monday", "Vetlapalem", "Samarlakota", "5.00pm to 9.00pm"],
  [54, "4th Monday", "Rachapalli", "Pathipadu", "9.00am to 1.00pm"],
  [55, "4th Monday", "Kunkuduru", "Biccavolu", "9.00am to 1.00pm"],
  [56, "4th Tuesday", "Vedhanthapuram", "Koyyalagudem", "9.00am to 1.00 pm"],
  [57, "4th Tuesday", "Dharmaraopeta", "Koyyalagudem", "2.00pm to 4.30pm"],
  [58, "4th Wednesday", "Boddavaram", "Kotananduru", "9.30am to 3.00 pm"],
  [59, "4th Wednesday", "Kakarapalli", "Kotananduru", "4.00pm to 7.30pm"],
  [60, "4th Wednesday", "Biikkavolu", "Biikkavolu", "9.00am to 4.00 pm"],
  [61, "4th Thursday", "Gangavaram", "Gangavaram", "9.00am to 2.00 pm"],
  [62, "4th Thursday", "Palteru", "Payakaraopeta", "9.00am to 2.00 pm"],
  [63, "4th Friday", "Narayanpet", "Narayanpet", "9.00am to 3.00 pm"],
  [64, "4th Friday", "Pasalapudi", "Rayavaram", "8.40am to 12.30pm"],
  [65, "4th Friday", "Gollapalem", "Kakinada", "9.00am to 3.00pm"],
  [66, "4th Saturday", "Sandredu", "Sandredu", "9.00am to 2.00 pm"],
  [67, "4th Saturday", "Ylamanchili", "Chinchinada", "9.00am to 2.00pm"],
  [68, "4th Saturday", "Antharvedipalem", "Sakenettipalem", "3.00pm to 6.00pm"],
] as const;

const weekdayOrder: WeekdayName[] = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const parseTimeMinutes = (value: string): number => {
  const match = value.trim().match(/^(\d{1,2})[.:](\d{2})\s*(am|pm)$/i);
  if (!match) throw new Error(`Invalid 2026 schedule time in source row: ${value}`);
  let hour = Number(match[1]) % 12;
  const minute = Number(match[2]);
  if (minute > 59) throw new Error(`Invalid 2026 schedule minute in source row: ${value}`);
  if (match[3].toLocaleLowerCase() === "pm") hour += 12;
  return hour * 60 + minute;
};

export const healthCentreSchedule2026Source: HealthCentreScheduleSource[] = sourceRows.map(([serialNumber, sourceWeek, sourceName, sourceMandal, sourceTime]) => {
  const weekMatch = sourceWeek.match(/^(1st|2nd|3rd|4th)\s+(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)$/);
  const timeParts = sourceTime.split(/\s+to\s+/i);
  if (!weekMatch || timeParts.length !== 2) throw new Error(`Invalid 2026 schedule source row ${serialNumber}.`);
  const weekday = weekMatch[2] as WeekdayName;
  return {
    id: `hc-2026-${String(serialNumber).padStart(3, "0")}`,
    serialNumber,
    sourceWeek,
    weekNumber: ({ "1st": 1, "2nd": 2, "3rd": 3, "4th": 4 } as const)[weekMatch[1] as "1st" | "2nd" | "3rd" | "4th"],
    weekday,
    weekdayNumber: weekdayOrder.indexOf(weekday) as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    sourceName,
    sourceMandal,
    sourceTime,
    sourceStartTime: timeParts[0],
    sourceEndTime: timeParts[1],
    startMinutes: parseTimeMinutes(timeParts[0]),
    endMinutes: parseTimeMinutes(timeParts[1]),
    sourceSheet: "English" as const,
    sourceWorkbook: "Manavata health centres 2026.xlsx",
  };
});

export function formatScheduleTime(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelveHour = hour % 12 || 12;
  return `${twelveHour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function googleMapsSearchUrl(name: string, mandal: string): string {
  const query = [name, mandal, "India"].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export const weekLabels = ["1st week", "2nd week", "3rd week", "4th week"] as const;
export const weekdayNames = weekdayOrder;
