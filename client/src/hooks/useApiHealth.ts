"use client";

import { useCallback, useEffect, useState } from "react";
import { getApiErrorMessage } from "@/lib/api";
import { fetchHealth } from "@/services/health.service";
import type { HealthData } from "@/types/api";

export type ApiHealthStatus = "checking" | "online" | "offline";

export interface ApiHealthState {
  status: ApiHealthStatus;
  health: HealthData | null;
  error: string | null;
  refresh: () => void;
}

type HealthResult = { ok: true; data: HealthData } | { ok: false; error: string };

async function requestHealth(): Promise<HealthResult> {
  try {
    return { ok: true, data: await fetchHealth() };
  } catch (caught) {
    return { ok: false, error: getApiErrorMessage(caught) };
  }
}

/**
 * Checks `GET /api/health` once on mount and exposes a manual refresh.
 * Used by the shell's API status pill and the Settings diagnostics card.
 */
export function useApiHealth(): ApiHealthState {
  const [status, setStatus] = useState<ApiHealthStatus>("checking");
  const [health, setHealth] = useState<HealthData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applyResult = useCallback((result: HealthResult): void => {
    if (result.ok) {
      setHealth(result.data);
      setError(null);
      setStatus("online");
    } else {
      setHealth(null);
      setError(result.error);
      setStatus("offline");
    }
  }, []);

  useEffect(() => {
    let active = true;
    // State is only updated after the request settles, never synchronously here.
    void requestHealth().then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [applyResult]);

  const refresh = useCallback((): void => {
    setStatus("checking");
    setError(null);
    void requestHealth().then(applyResult);
  }, [applyResult]);

  return { status, health, error, refresh };
}
