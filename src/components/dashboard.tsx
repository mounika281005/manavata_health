"use client";

import Link from "next/link";
import { Activity, BriefcaseMedical, HeartPulse, Stethoscope, Users, UsersRound } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LocationMap } from "@/components/location-map";
import { PageHeader, Panel } from "@/components/ui";
import { ResourceState } from "@/components/api-state";
import { useApiResource } from "@/hooks/use-api-resource";
import { useVillageStore } from "@/hooks/use-villages";
import { useDemoMode } from "@/services/demo/demo-mode";
import { healthApi } from "@/services/api/health-service";
import { hasValidCoordinates, normalizeLocationName } from "@/lib/location-utils";
import type { AttendanceRecord, Camp, DailyReport, Doctor, Volunteer } from "@/types/domain";

type Summary = Awaited<ReturnType<typeof healthApi.dashboard>>;
const emptySummary: Summary = { camps: 0, patients: 0, newPatients: 0, returningPatients: 0, activeDoctors: 0, volunteersAttended: 0, volunteerHours: 0, campsThisMonth: 0 };
const metrics = [
  { label: "Total medical camps", icon: BriefcaseMedical, value: (data: Summary) => data.camps },
  { label: "Total patients", icon: HeartPulse, value: (data: Summary) => data.patients },
  { label: "New patients", icon: Users, value: (data: Summary) => data.newPatients },
  { label: "Returning patients", icon: Users, value: (data: Summary) => data.returningPatients },
  { label: "Total doctors", icon: Stethoscope, value: (data: Summary, doctors?: Doctor[]) => doctors?.length },
  { label: "Total volunteers", icon: UsersRound, value: (_data: Summary, _doctors?: Doctor[], volunteers?: Volunteer[]) => volunteers?.length },
  { label: "Villages covered", icon: Activity, value: (_data: Summary, _doctors?: Doctor[], _volunteers?: Volunteer[], covered?: number) => covered },
  { label: "Staff attendance hours", icon: Activity, value: (_data: Summary, _doctors?: Doctor[], _volunteers?: Volunteer[], _covered?: number, hours?: number) => hours },
] as const;

const countLabel = (status: string, value: number | undefined) => status === "loading" ? "…" : status === "ready" || status === "empty" ? (value ?? 0).toLocaleString("en-IN") : "—";
const coveredKey = (camp: Camp, locations: ReturnType<typeof useVillageStore>["villages"]) => {
  if (camp.locationId) return camp.locationId;
  const location = locations.find((item) => [item.name, ...item.aliases].some((name) => normalizeLocationName(name) === normalizeLocationName(camp.village)));
  return location?.id ?? normalizeLocationName(camp.village);
};
const campHours = (row: AttendanceRecord) => {
  if (typeof row.totalHours === "number" && Number.isFinite(row.totalHours) && row.totalHours >= 0) return row.totalHours;
  if (!row.checkInAt || !row.checkOutAt) return 0;
  const elapsed = (new Date(row.checkOutAt).getTime() - new Date(row.checkInAt).getTime()) / 3_600_000;
  return Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0;
};
const serviceColors = ["#198754", "#3186bd", "#e8953b", "#8e67c5", "#d85b8d", "#53a6a0"];

export function Dashboard() {
  const demoMode = useDemoMode();
  const summary = useApiResource<Summary>(() => healthApi.dashboard(), (value) => Object.values(value).every((item) => item === 0));
  const camps = useApiResource<Camp[]>(() => healthApi.camps().then((result) => result.data));
  const reports = useApiResource<DailyReport[]>(() => healthApi.dailyReports().then((result) => result.data));
  const doctors = useApiResource<Doctor[]>(() => healthApi.doctors().then((result) => result.data));
  const volunteers = useApiResource<Volunteer[]>(() => healthApi.volunteers().then((result) => result.data));
  const attendance = useApiResource<AttendanceRecord[]>(() => healthApi.attendance().then((result) => result.data));
  const { villages } = useVillageStore();
  const values = summary.data ?? emptySummary;
  const attendanceRows = attendance.data ?? [];
  const savedCamps = camps.data ?? [];
  const coverageCamps = savedCamps.filter((camp) => camp.status === "Completed" || camp.status === "Ongoing");
  const coveredVillageKeys = new Set(coverageCamps.map((camp) => coveredKey(camp, villages)));
  const staffHours = attendanceRows.reduce((sum, row) => sum + campHours(row), 0);
  const missingCheckouts = attendanceRows.filter((row) => row.checkInAt && !row.checkOutAt).length;
  const participation = new Map<string, number>();
  attendanceRows.filter((row) => row.checkInAt).forEach((row) => {
    const key = `${row.personName} · ${row.role}`;
    participation.set(key, (participation.get(key) ?? 0) + 1);
  });
  const participants = [...participation.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, campsAttended]) => ({ name, campsAttended }));
  const villageCounts = new Map<string, number>();
  coverageCamps.forEach((camp) => villageCounts.set(camp.village, (villageCounts.get(camp.village) ?? 0) + 1));
  const villageDistribution = [...villageCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([village, camps]) => ({ village, camps }));
  const serviceCounts = new Map<string, number>();
  savedCamps.filter((camp) => camp.status !== "Cancelled").forEach((camp) => new Set(camp.services).forEach((service) => serviceCounts.set(service, (serviceCounts.get(service) ?? 0) + 1)));
  const serviceMix = [...serviceCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, camps]) => ({ name, camps }));
  const monthCounts = new Map<string, { month: string; camps: number; sort: string }>();
  savedCamps.filter((camp) => camp.status !== "Cancelled").forEach((camp) => {
    const date = new Date(`${camp.date}T00:00:00`);
    if (Number.isNaN(date.getTime())) return;
    const sort = camp.date.slice(0, 7);
    const item = monthCounts.get(sort) ?? { month: date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), camps: 0, sort };
    item.camps += 1;
    monthCounts.set(sort, item);
  });
  const monthlyCamps = [...monthCounts.values()].sort((a, b) => a.sort.localeCompare(b.sort)).slice(-6);
  const upcoming = savedCamps.filter((camp) => ["Planned", "Upcoming"].includes(camp.status)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  const recentReports = (reports.data ?? []).filter((report) => report.status === "Submitted").sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const overallStatus = [summary.status, camps.status, reports.status, doctors.status, volunteers.status, attendance.status].some((status) => status === "error") ? "error" : "ready";

  return <div className="content">
    <PageHeader eyebrow={demoMode.enabled ? "DEMO · Synthetic scenarios" : "Operations overview"} title="Manavata Health Dashboard" description={demoMode.enabled ? "Every count and chart below uses synthetic demo records for testing, not actual Manavata activity." : "Counts, coverage and participation are calculated from saved records returned by the connected API."} actions={<Link className="button button-primary" href="/camps/new">Enter a camp</Link>} />
    <div className="kpi-grid">{metrics.map(({ label, icon: Icon, value }, index) => {
      const rawValue = value(values, doctors.data ?? undefined, volunteers.data ?? undefined, coveredVillageKeys.size, staffHours);
      const sourceStatus = index < 4 ? summary.status : index === 4 ? doctors.status : index === 5 ? volunteers.status : index === 6 ? camps.status : attendance.status;
      return <div className="kpi-card" key={label}><div className="kpi-top"><span className="kpi-label">{label}</span><span className="kpi-icon"><Icon size={15} /></span></div><div className="kpi-value">{countLabel(sourceStatus, rawValue)}</div></div>;
    })}</div>
    {overallStatus === "error" && <div className="notice-banner api-disconnected" role="alert">Some operational data could not be loaded. Each panel shows its own error; no sample values are substituted.</div>}
    <div className="grid-2 equal">
      <Panel title="Upcoming camps" subtitle={demoMode.enabled ? "DEMO · Synthetic planned or upcoming scenarios" : "Saved planned or upcoming camps returned by the API"} action={<Link className="row-link" href="/camps">All camps</Link>}>
        <ResourceState status={camps.status} error={camps.error} empty="No upcoming camps recorded yet.">
          <div className="activity-list">{upcoming.map((camp) => <div className="activity-item" key={camp.id}><div className="date-block"><strong>{new Date(`${camp.date}T00:00:00`).getDate()}</strong><span>{new Date(`${camp.date}T00:00:00`).toLocaleString("en", { month: "short" })}</span></div><div className="activity-copy"><strong>{camp.name}</strong><span>{camp.village} · {camp.venue || "Venue not recorded"}</span></div><span className="status-pill status-upcoming">{camp.status}</span></div>)}</div>
        </ResourceState>
      </Panel>
      <Panel title="Village coverage" subtitle={demoMode.enabled ? "DEMO · Synthetic coverage from completed sample camps" : "Coverage is counted from completed or ongoing camps saved by the API"}><div className="activity-list"><div className="activity-item"><strong>{countLabel(camps.status, coveredVillageKeys.size)}</strong><span>villages served</span><Link className="row-link" href="/locations" style={{ marginLeft: "auto" }}>Village master</Link></div></div><LocationMap locations={villages} height={250} /><p className="small-muted">{villages.filter(hasValidCoordinates).length} reference locations have valid map pins. Provisional pins remain visibly distinct.</p></Panel>
    </div>
    <div className="grid-2 equal">
      <Panel title="Monthly camp statistics" subtitle={demoMode.enabled ? "DEMO · Camp counts from synthetic sample records" : "Camp counts by month from saved API records"}>
        <ResourceState status={camps.status} error={camps.error} empty="No camp records available for monthly statistics.">
          {monthlyCamps.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={monthlyCamps} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fontSize: 9 }} /><Tooltip /><Bar dataKey="camps" name="Camps" fill="#198754" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div> : <div className="empty-state">No dated camp records are available.</div>}
        </ResourceState>
      </Panel>
      <Panel title="Village-wise camps" subtitle={demoMode.enabled ? "DEMO · Top villages by completed synthetic camp scenarios" : "Top villages by completed and ongoing camp records"}>
        <ResourceState status={camps.status} error={camps.error} empty="Village distribution will appear after camps are saved.">
          <div className="activity-list">{villageDistribution.map((row) => <div className="activity-item" key={row.village}><span>{row.village}</span><strong style={{ marginLeft: "auto" }}>{row.camps}</strong></div>)}{!villageDistribution.length && <p className="small-muted">No completed or ongoing camp coverage yet.</p>}</div>
        </ResourceState>
      </Panel>
    </div>
    <div className="grid-3">
      <Panel title="Patient statistics" subtitle={demoMode.enabled ? "DEMO · Synthetic patient totals for interface testing" : "Totals returned from the saved-record dashboard API"}>
        <ResourceState status={summary.status} error={summary.error} empty="No patient activity has been recorded.">
          <div className="activity-list">{[["All patients served", values.patients], ["New patients", values.newPatients], ["Returning patients", values.returningPatients]].map(([label, count]) => <div className="activity-item" key={label}><span>{label}</span><strong style={{ marginLeft: "auto" }}>{Number(count).toLocaleString("en-IN")}</strong></div>)}</div>
        </ResourceState>
      </Panel>
      <Panel title="Services provided" subtitle={demoMode.enabled ? "DEMO · Sample camp service counts; a camp may include several services" : "Camp counts by selected service; a camp may include several services"}>
        <ResourceState status={camps.status} error={camps.error} empty="Service mix will appear after camp services are saved.">
          {serviceMix.length ? <div className="chart-wrap short"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={serviceMix} dataKey="camps" nameKey="name" cx="50%" cy="45%" innerRadius={43} outerRadius={75} paddingAngle={2}>{serviceMix.map((entry, index) => <Cell key={entry.name} fill={serviceColors[index % serviceColors.length]} />)}</Pie><Tooltip formatter={(value, name) => [`${value} camps`, name]} /><Legend verticalAlign="bottom" height={38} wrapperStyle={{ fontSize: 9 }} /></PieChart></ResponsiveContainer></div> : <div className="empty-state">No saved service data available.</div>}
        </ResourceState>
      </Panel>
      <Panel title="Staff and volunteer participation" subtitle={demoMode.enabled ? "DEMO · Synthetic attendance shifts and hours" : "Attendance shifts and working hours returned by the API"}>
        <ResourceState status={attendance.status} error={attendance.error} empty="No attendance records have been saved.">
          <div className="activity-list"><div className="activity-item"><span>Total recorded hours</span><strong style={{ marginLeft: "auto" }}>{staffHours.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></div>{missingCheckouts > 0 && <div className="notice-banner api-disconnected">{missingCheckouts} attendee(s) still need to check out.</div>}{participants.map((row) => <div className="activity-item" key={row.name}><span>{row.name}</span><strong style={{ marginLeft: "auto" }}>{row.campsAttended} check-ins</strong></div>)}</div>
        </ResourceState>
      </Panel>
    </div>
    <Panel title="Recent daily camp reports" subtitle={demoMode.enabled ? "DEMO · Submitted synthetic camp reports" : "Only submitted reports returned by the API are shown"} action={<Link className="row-link" href="/daily-reports">All reports</Link>}>
      <ResourceState status={reports.status} error={reports.error} empty="Reports will appear here after camp data is submitted.">
        <div className="activity-list">{recentReports.map((report) => <Link className="activity-item" key={report.id} href={`/daily-reports/${report.id}`}><div className="activity-copy"><strong>{report.village} camp</strong><span>{report.date} · {report.services.join(", ")}</span></div><span className="status-pill status-submitted">{report.status}</span></Link>)}{reports.data?.length && !recentReports.length ? <p className="small-muted">No submitted reports in the current API response.</p> : null}</div>
      </ResourceState>
    </Panel>
  </div>;
}
