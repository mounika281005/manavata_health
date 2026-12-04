"use client";

import { useCallback, useEffect, useState } from "react";
import { villageMaster } from "@/data/villages";
import { isBackendConfigured } from "@/services/api/health-service";
import { apiVillageService } from "@/services/api/village-service";
import type { VillageLocation } from "@/types/domain";
import { useDemoMode } from "@/services/demo/demo-mode";

export type VillageMasterState = "loading" | "connected" | "empty" | "disconnected" | "error";

/** The supplied names remain a read-only reference list until an API is configured. */
export function useVillageStore(): { villages: VillageLocation[]; status: VillageMasterState; error: string | null; reload: () => void } {
  const demoMode = useDemoMode();
  const [villages, setVillages] = useState<VillageLocation[]>(villageMaster);
  const [status, setStatus] = useState<VillageMasterState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => {
    if (!demoMode.ready) return () => undefined;
    if (!demoMode.enabled && !isBackendConfigured()) {
      setVillages(villageMaster);
      setStatus("disconnected");
      return;
    }
    let active = true;
    apiVillageService.getVillages().then((result) => {
      if (!active) return;
      setVillages(result.data);
      setStatus(result.data.length ? "connected" : "empty");
    }).catch((cause: unknown) => {
      if (!active) return;
      setStatus("error");
      setError(cause instanceof Error ? cause.message : "Unable to load village records.");
    });
    return () => { active = false; };
  }, [version, demoMode.enabled, demoMode.ready]);

  return { villages, status, error, reload };
}
