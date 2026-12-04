import type { ReactNode } from "react";
import { AlertCircle, Database, LoaderCircle } from "lucide-react";
import { isBackendConfigured } from "@/services/api/health-service";
import type { ResourceStatus } from "@/hooks/use-api-resource";
import { useDemoMode } from "@/services/demo/demo-mode";

export function BackendConnectionNotice() {
  const demoMode = useDemoMode();
  if (demoMode.enabled) return null;
  return <div className={`notice-banner ${isBackendConfigured() ? "" : "api-disconnected"}`} role="status">
    <Database size={14} />
    {isBackendConfigured()
      ? "API endpoint configured. Operations require a server response; authentication and role enforcement are server-side."
      : "Backend not connected. This workspace has no database, authentication, or image storage; changes are not saved."}
  </div>;
}

export function DemoModeBanner() {
  const { enabled } = useDemoMode();
  if (!enabled) return null;
  return <div className="demo-mode-banner" role="status"><strong>DEMO MODE</strong><span>Sample data for testing only. Not actual Manavata records.</span></div>;
}

export function ResourceState({ status, error, empty, children }: { status: ResourceStatus; error?: string | null; empty: string; children?: ReactNode }) {
  const demoMode = useDemoMode();
  if (status === "loading") return <div className="empty-state" role="status"><LoaderCircle size={20} className="spin" /><strong>Loading records…</strong></div>;
  if (status === "disconnected") return <div className="empty-state" role="status"><Database size={21} /><strong>Backend not connected</strong><p>No live records were loaded. Enable Demo Mode in Settings to use the local sample dataset.</p></div>;
  if (status === "error") return <div className="empty-state" role="alert"><AlertCircle size={21} /><strong>Unable to load records</strong><p>{error || "The API request failed. Please try again later."}</p></div>;
  if (status === "empty") return <div className="empty-state"><Database size={21} /><strong>{empty}</strong><p>{demoMode.enabled ? "No records in this local demo dataset. Restore Demo Data in Settings to reload the sample set." : "Records will appear here after they are saved to the connected system."}</p></div>;
  return children ?? null;
}
