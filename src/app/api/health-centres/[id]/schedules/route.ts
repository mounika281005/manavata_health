import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedSession, verifySameOrigin } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";
const createSchema = z.object({
  serialNumber: z.number().int().positive().nullable().optional(),
  weekNumber: z.number().int().min(1).max(4),
  weekdayNumber: z.number().int().min(0).max(6),
  weekday: z.enum(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]),
  startMinuteOfDay: z.number().int().min(0).max(1439),
  endMinuteOfDay: z.number().int().min(0).max(1439),
  originalCentreName: z.string().trim().min(1).max(180),
  originalMandal: z.string().trim().max(150).nullable().optional(),
  originalWeekText: z.string().trim().max(60).nullable().optional(),
  originalDayText: z.string().trim().max(60).nullable().optional(),
  originalTimeText: z.string().trim().min(1).max(100),
  originalStartTime: z.string().trim().max(40).nullable().optional(),
  originalEndTime: z.string().trim().max(40).nullable().optional(),
  sourceWorkbook: z.string().trim().max(255).nullable().optional(),
  sourceSheet: z.string().trim().max(100).nullable().optional(),
  sourceRowNumber: z.number().int().positive().nullable().optional(),
  isActive: z.boolean().optional(),
  verificationStatus: z.enum(["source_supplied", "needs_review", "verified"]).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await verifySameOrigin(request)) return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
  const session = await getAuthenticatedSession();
  if (!session) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  if (!session.permissions.includes("masters:manage")) return NextResponse.json({ message: "You do not have permission to manage health-centre schedules." }, { status: 403 });
  const { id } = await params;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid schedule details.", issues: parsed.error.flatten() }, { status: 400 });
  const data = parsed.data;
  if (data.endMinuteOfDay <= data.startMinuteOfDay) return NextResponse.json({ message: "End time must be later than start time." }, { status: 400 });
  if (["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][data.weekdayNumber] !== data.weekday) return NextResponse.json({ message: "Weekday name and weekday number must agree." }, { status: 400 });
  const prisma = getPrisma();
  const centre = await prisma.healthCentre.findUnique({ where: { id }, select: { id: true } });
  if (!centre) return NextResponse.json({ message: "Health centre not found." }, { status: 404 });
  const duplicate = await prisma.healthCentreSchedule.findFirst({ where: { healthCentreId: id, weekNumber: data.weekNumber, weekdayNumber: data.weekdayNumber, startMinuteOfDay: data.startMinuteOfDay, endMinuteOfDay: data.endMinuteOfDay } });
  if (duplicate) return NextResponse.json({ message: "This location already has a schedule with the same week, day and times. Review the existing entry." }, { status: 409 });
  try {
    const schedule = await prisma.$transaction(async (tx) => {
      const created = await tx.healthCentreSchedule.create({ data: {
        healthCentreId: id,
        scheduleKey: `admin:${data.weekNumber}:${data.weekdayNumber}:${data.startMinuteOfDay}:${data.endMinuteOfDay}`,
        serialNumber: data.serialNumber ?? null,
        weekNumber: data.weekNumber,
        weekdayNumber: data.weekdayNumber,
        weekday: data.weekday,
        startMinuteOfDay: data.startMinuteOfDay,
        endMinuteOfDay: data.endMinuteOfDay,
        timezone: "Asia/Kolkata",
        originalCentreName: data.originalCentreName,
        originalMandal: data.originalMandal ?? null,
        originalWeekText: data.originalWeekText ?? null,
        originalDayText: data.originalDayText ?? data.weekday,
        originalTimeText: data.originalTimeText,
        originalStartTime: data.originalStartTime ?? null,
        originalEndTime: data.originalEndTime ?? null,
        sourceWorkbook: data.sourceWorkbook ?? null,
        sourceSheet: data.sourceSheet ?? null,
        sourceRowNumber: data.sourceRowNumber ?? null,
        verificationStatus: data.verificationStatus ?? "verified",
        notes: data.notes ?? null,
        isActive: data.isActive ?? true,
      } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "health-centre-schedule.created", entityType: "health-centre-schedule", entityId: created.id, after: { healthCentreId: id, weekNumber: created.weekNumber, weekday: created.weekday, startMinuteOfDay: created.startMinuteOfDay, endMinuteOfDay: created.endMinuteOfDay } } });
      return created;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json(schedule, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return NextResponse.json({ message: "A duplicate schedule key already exists." }, { status: 409 });
    throw error;
  }
}
