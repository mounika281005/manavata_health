import { DEMO_DATABASE_STORAGE_KEY, getStoredDemoModeEnabled } from "@/services/demo/demo-mode";
import { createEmptyDemoDatabase, createSeedDemoDatabase, type DemoDatabase } from "@/services/demo/demo-data";

function assertDemoMode(): void {
  if (!getStoredDemoModeEnabled()) throw new Error("Demo Mode is disabled. No demo records were changed.");
  if (typeof window === "undefined") throw new Error("Demo records are available only in this browser.");
}

export function readDemoDatabase(): DemoDatabase {
  assertDemoMode();
  try {
    const stored = window.localStorage.getItem(DEMO_DATABASE_STORAGE_KEY);
    if (!stored) return createSeedDemoDatabase();
    const parsed = JSON.parse(stored) as Partial<DemoDatabase>;
    const seed = createSeedDemoDatabase();
    return { ...seed, ...parsed } as DemoDatabase;
  } catch (cause) {
    if (cause instanceof Error && cause.message.includes("Demo Mode")) throw cause;
    throw new Error("Demo storage could not be read. Use Restore Demo Data in Settings to rebuild the sample set.");
  }
}

export function writeDemoDatabase(database: DemoDatabase): void {
  assertDemoMode();
  try { window.localStorage.setItem(DEMO_DATABASE_STORAGE_KEY, JSON.stringify(database)); }
  catch { throw new Error("The browser could not save this demo update. Clear space or reset Demo Data and try again."); }
}

export function resetDemoDatabase(): void { writeDemoDatabase(createEmptyDemoDatabase()); }
export function restoreDemoDatabase(): void { writeDemoDatabase(createSeedDemoDatabase()); }

export function withDemoMetadata<T extends object>(record: T): T & { dataSource: "demo"; isDemo: true } {
  const annotate = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(annotate);
    if (!value || typeof value !== "object") return value;
    return { ...Object.fromEntries(Object.entries(value).map(([key, item]) => [key, annotate(item)])), dataSource: "demo", isDemo: true };
  };
  return annotate(record) as T & { dataSource: "demo"; isDemo: true };
}
