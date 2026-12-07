import { NextResponse } from "next/server";
import { mapHealthCentreRecord } from "@/services/health-centres/health-centre-schedule-service";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const records = await getPrisma().healthCentre.findMany({
    where: { isActive: true },
    include: {
      primaryVillage: { select: { id: true, name: true } },
      schedules: { where: { isActive: true }, orderBy: [{ weekNumber: "asc" }, { weekdayNumber: "asc" }, { startMinuteOfDay: "asc" }] },
      camps: { select: { startsAt: true, patientVisits: { select: { id: true } }, assignments: { select: { doctorId: true, volunteerId: true } } } },
      villages: { select: { id: true } },
    },
    orderBy: { name: "asc" },
  });
  const data = records.map(mapHealthCentreRecord);
  return NextResponse.json({ data, total: data.length });
}
