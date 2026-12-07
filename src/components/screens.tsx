"use client";

import { usePathname } from "next/navigation";
import { Dashboard } from "@/components/dashboard";
import { CalendarPage, CampDetail, CampEntryPage, CampsPage, CentreDetail, DailyMedicalCampsPage, GalleryPage, HealthCentresPage } from "@/components/camps-centres";
import { AttendancePage, CaseSheetsPage, DoctorsPage, PatientDetail, PatientsPage, VolunteersPage } from "@/components/people";
import { AnalyticsPage, DailyReportDetail, DailyReportsPage, HealthServicesPage, SettingsPage, YogaPage } from "@/components/reports-programmes";
import { VillageProfilePage, VillagesPage } from "@/components/villages";
import { DemoRecordsPage } from "@/components/demo-records";
import { PatientImportPage } from "@/components/patient-import";
import { LoginPage } from "@/components/auth";
import { HealthCentreScheduleDetail, HealthCentresSchedulePage } from "@/components/health-centres-schedule";

export function ScreenRouter() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const section = parts[0] ?? "dashboard";
  const recordId = parts[1];
  if (section === "login") return <LoginPage />;
  if (section === "dashboard") return <Dashboard />;
  if (section === "daily-camps") return <DailyMedicalCampsPage />;
  if (section === "gallery") return <GalleryPage />;
  if (section === "camps") return recordId && recordId !== "new" ? <CampDetail id={recordId} /> : <CampsPage />;
  if (section === "health-centres") return recordId ? <HealthCentreScheduleDetail id={recordId} /> : <HealthCentresSchedulePage />;
  if (section === "patients" && recordId === "import") return <PatientImportPage />;
  if (section === "patients") return recordId && recordId !== "new" ? <PatientDetail id={recordId} /> : <PatientsPage />;
  if (section === "case-sheets") return <CaseSheetsPage />;
  if (section === "doctors") return <DoctorsPage />;
  if (section === "volunteers") return <VolunteersPage />;
  if (section === "attendance") return <AttendancePage />;
  if (section === "daily-reports") return recordId && recordId !== "new" ? <DailyReportDetail id={recordId} /> : <DailyReportsPage />;
  if (section === "calendar") return <CalendarPage />;
  if (section === "analytics") return <AnalyticsPage />;
  if (section === "yoga") return <YogaPage />;
  if (section === "healthy-living") return <YogaPage healthyLiving />;
  if (section === "health-services") return <HealthServicesPage />;
  if (section === "locations" || section === "villages") return recordId ? <VillageProfilePage id={recordId} /> : <VillagesPage />;
  if (section === "settings") return <SettingsPage />;
  if (section === "demo-records") return <DemoRecordsPage />;
  return <Dashboard />;
}
