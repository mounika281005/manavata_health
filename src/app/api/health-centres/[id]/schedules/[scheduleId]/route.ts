import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedSession, verifySameOrigin } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const patchSchema = z.object({
  weekNumber: z.number().int().min(1).max(4).optional(),
  weekdayNumber: z.number().int().min(0).max(6).optional(),
  weekday: z.enum(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]).optional(),
  startMinuteOfDay: z.number().int().min(0).max(1439).optional(),
  endMinuteOfDay: z.number().int().min(0).max(1439).optional(),
  isActive: z.boolean().optional(),
  verificationStatus: z.enum(["source_supplied", "needs_review", "verified"]).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; scheduleId: string }> }) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:manage")) return NextResponse.json({ message: "You do not have permission to manage health-centre schedules." }, { status: 403 });
  const { id, scheduleId } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid schedule details.", issues: parsed.error.flatten() }, { status: 400 });
  const patch = parsed.data;
  const prisma = getPrisma();
  const current = await prisma.healthCentreSchedule.findFirst({ where: { id: scheduleId, healthCentreId: id } });
  if (!current) return NextResponse.json({ message: "Schedule not found." }, { status: 404 });
  const weekNumber = patch.weekNumber ?? current.weekNumber;
  const weekday = patch.weekday ?? current.weekday;
  const weekdayNumber = patch.weekdayNumber ?? (patch.weekday === undefined ? current.weekdayNumber : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].indexOf(weekday));
  const startMinuteOfDay = patch.startMinuteOfDay ?? current.startMinuteOfDay;
  const endMinuteOfDay = patch.endMinuteOfDay ?? current.endMinuteOfDay;
  if (endMinuteOfDay <= startMinuteOfDay) return NextResponse.json({ message: "End time must be later than start time." }, { status: 400 });
  if (weekdayNumber < 0 || ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekdayNumber] !== weekday) return NextResponse.json({ message: "Weekday name and weekday number must agree." }, { status: 400 });
  const duplicate = await prisma.healthCentreSchedule.findFirst({ where: { id: { not: scheduleId }, healthCentreId: id, weekNumber, weekdayNumber, startMinuteOfDay, endMinuteOfDay } });
  if (duplicate) return NextResponse.json({ message: "This location already has a schedule with the same week, day and times." }, { status: 409 });
  const updated = await prisma.$transaction(async (tx) => {
    const record = await tx.healthCentreSchedule.update({ where: { id: scheduleId }, data: {
      ...(patch.weekNumber === undefined ? {} : { weekNumber }),
      ...(patch.weekdayNumber === undefined ? {} : { weekdayNumber }),
      ...(patch.weekday === undefined && patch.weekdayNumber === undefined ? {} : { weekday }),
      ...(patch.startMinuteOfDay === undefined ? {} : { startMinuteOfDay }),
      ...(patch.endMinuteOfDay === undefined ? {} : { endMinuteOfDay }),
      ...(patch.isActive === undefined ? {} : { isActive: patch.isActive }),
      ...(patch.verificationStatus === undefined ? {} : { verificationStatus: patch.verificationStatus }),
      ...(patch.notes === undefined ? {} : { notes: patch.notes }),
      ...(patch.weekNumber === undefined && patch.weekdayNumber === undefined && patch.startMinuteOfDay === undefined && patch.endMinuteOfDay === undefined ? {} : { scheduleKey: `admin:${weekNumber}:${weekdayNumber}:${startMinuteOfDay}:${endMinuteOfDay}` }),
    } });
    await tx.auditLog.create({ data: { actorId: session.id, action: "health-centre-schedule.updated", entityType: "health-centre-schedule", entityId: scheduleId, before: { isActive: current.isActive, weekNumber: current.weekNumber, weekday: current.weekday, startMinuteOfDay: current.startMinuteOfDay, endMinuteOfDay: current.endMinuteOfDay }, after: { isActive: record.isActive, weekNumber: record.weekNumber, weekday: record.weekday, startMinuteOfDay: record.startMinuteOfDay, endMinuteOfDay: record.endMinuteOfDay } } });
    return record;
  }, { isolationLevel: "Serializable" });
  return NextResponse.json(updated);
}
