"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export const DEMO_MODE_STORAGE_KEY = "manavata-demo-mode";
export const DEMO_DATABASE_STORAGE_KEY = "manavata-demo-database-v1";
let memoryMode = false;

export function getStoredDemoModeEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try { return window.localStorage.getItem(DEMO_MODE_STORAGE_KEY) === "true" || memoryMode; }
  catch { return memoryMode; }
}

function saveMode(enabled: boolean): void {
  memoryMode = enabled;
  try { window.localStorage.setItem(DEMO_MODE_STORAGE_KEY, enabled ? "true" : "false"); }
  catch { /* Demo mode remains available in memory for this tab. */ }
}

interface DemoModeValue { enabled: boolean; ready: boolean; setEnabled: (enabled: boolean) => void; }
const DemoModeContext = createContext<DemoModeValue>({ enabled: false, ready: false, setEnabled: () => undefined });

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = window.localStorage.getItem(DEMO_MODE_STORAGE_KEY); } catch { /* Use the environment default if storage is unavailable. */ }
    const hasApi = Boolean(process.env.NEXT_PUBLIC_MANAVATA_API_URL?.trim() || process.env.NEXT_PUBLIC_MANAVATA_API_ENABLED === "true");
    const initial = saved === null ? !hasApi : saved === "true";
    saveMode(initial);
    setEnabledState(initial);
    setReady(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== DEMO_MODE_STORAGE_KEY || event.newValue === null) return;
      const next = event.newValue === "true";
      memoryMode = next;
      setEnabledState(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const setEnabled = (next: boolean) => { saveMode(next); setEnabledState(next); };
  const value = useMemo(() => ({ enabled, ready, setEnabled }), [enabled, ready]);
  return <DemoModeContext.Provider value={value}>{children}</DemoModeContext.Provider>;
}

export function useDemoMode(): DemoModeValue { return useContext(DemoModeContext); }
