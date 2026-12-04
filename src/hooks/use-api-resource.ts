"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BackendNotConnectedError, isBackendConfigured } from "@/services/api/health-service";
import { useDemoMode } from "@/services/demo/demo-mode";

export type ResourceStatus = "loading" | "ready" | "empty" | "disconnected" | "error";

export function useApiResource<T>(loader: () => Promise<T>, isEmpty: (value: T) => boolean = (value) => Array.isArray(value) && value.length === 0, loaderKey?: unknown) {
  const demoMode = useDemoMode();
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<ResourceStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const loaderRef = useRef(loader);
  const isEmptyRef = useRef(isEmpty);
  loaderRef.current = loader;
  isEmptyRef.current = isEmpty;
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    if (!demoMode.ready) return () => { active = false; };
    if (!demoMode.enabled && !isBackendConfigured()) {
      setData(null);
      setError(null);
      setStatus("disconnected");
      return () => { active = false; };
    }
    setStatus("loading");
    setError(null);
    loaderRef.current().then((value) => {
      if (!active) return;
      setData(value);
      setStatus(isEmptyRef.current(value) ? "empty" : "ready");
    }).catch((cause: unknown) => {
      if (!active) return;
      setData(null);
      setError(cause instanceof Error ? cause.message : "The request could not be completed.");
      setStatus(cause instanceof BackendNotConnectedError ? "disconnected" : "error");
    });
    return () => { active = false; };
  }, [version, loaderKey, demoMode.enabled, demoMode.ready]);

  return { data, status, error, reload };
}
