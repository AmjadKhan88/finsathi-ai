"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  SessionContext,
  type SessionContextValue,
  type SessionStatus,
} from "@/context/session-context";
import {
  getAccessToken,
  onSessionExpired,
  refreshAccessToken,
  setAccessToken,
} from "@/lib/api";
import {
  createWorkspaceRequest,
  fetchMe,
  listWorkspacesRequest,
  loginRequest,
  logoutRequest,
  registerRequest,
  type LoginInput,
  type RegisterInput,
} from "@/services/auth.service";
import type { AuthSessionPayload, User, Workspace } from "@/types";

const ACTIVE_WORKSPACE_STORAGE_KEY = "finsathi.activeWorkspaceId";

function readStoredWorkspaceId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeWorkspaceId(workspaceId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (workspaceId) window.localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, workspaceId);
    else window.localStorage.removeItem(ACTIVE_WORKSPACE_STORAGE_KEY);
  } catch {
    // Storage may be unavailable (private mode / blocked); selection still works in memory.
  }
}

/** Prefers the remembered workspace, then the Personal workspace, then the first one. */
function pickWorkspace(workspaces: Workspace[], preferredId: string | null): Workspace | null {
  return (
    workspaces.find((workspace) => workspace.id === preferredId) ??
    workspaces.find((workspace) => workspace.type === "personal") ??
    workspaces[0] ??
    null
  );
}

/**
 * Owns the client session:
 *  - The access token lives in memory only (see `lib/api.ts`); the HttpOnly
 *    refresh cookie re-establishes it on page reload via `POST /api/auth/refresh`.
 *  - Workspaces are loaded once per session; the selected workspace id is
 *    remembered in localStorage (only an id — no financial data is stored there).
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(null);

  const applyWorkspaces = useCallback((items: Workspace[], preferredId: string | null) => {
    const chosen = pickWorkspace(items, preferredId);
    setWorkspaces(items);
    setActiveWorkspaceIdState(chosen?.id ?? null);
    storeWorkspaceId(chosen?.id ?? null);
  }, []);

  const endLocalSession = useCallback(() => {
    setAccessToken(null);
    storeWorkspaceId(null);
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceIdState(null);
    setStatus("anonymous");
  }, []);

  // Restore the session on first load and react to expired/revoked sessions.
  useEffect(() => {
    let cancelled = false;

    const unsubscribe = onSessionExpired(() => {
      if (!cancelled) endLocalSession();
    });

    async function bootstrap(): Promise<void> {
      try {
        // Reuse a token obtained by a concurrent caller (e.g. React StrictMode
        // remount) so the single-use refresh token is never presented twice.
        let token = getAccessToken();
        if (!token) token = await refreshAccessToken();
        if (!token) {
          if (!cancelled) setStatus("anonymous");
          return;
        }

        const [profile, workspaceList] = await Promise.all([fetchMe(), listWorkspacesRequest()]);
        if (cancelled) return;

        setUser(profile);
        applyWorkspaces(workspaceList, readStoredWorkspaceId());
        setStatus("authenticated");
      } catch {
        if (cancelled) return;
        setAccessToken(null);
        storeWorkspaceId(null);
        setUser(null);
        setWorkspaces([]);
        setActiveWorkspaceIdState(null);
        setStatus("anonymous");
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [applyWorkspaces, endLocalSession]);

  const establishSession = useCallback(
    async (payload: AuthSessionPayload): Promise<void> => {
      setAccessToken(payload.accessToken);

      const workspaceList = await listWorkspacesRequest();
      const remembered = readStoredWorkspaceId();
      // A freshly logged-in account lands on its default workspace unless the
      // remembered workspace still belongs to this user.
      const preferred =
        workspaceList.find((workspace) => workspace.id === remembered)?.id ??
        payload.defaultWorkspaceId ??
        remembered;

      setUser(payload.user);
      applyWorkspaces(workspaceList, preferred);
      setStatus("authenticated");
    },
    [applyWorkspaces],
  );

  const login = useCallback(
    async (input: LoginInput): Promise<void> => {
      const payload = await loginRequest(input);
      await establishSession(payload);
    },
    [establishSession],
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<void> => {
      const payload = await registerRequest(input);
      await establishSession(payload);
    },
    [establishSession],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutRequest();
    } catch {
      // Network/API failure must not trap the user in a signed-in shell; the
      // local session is cleared either way.
    } finally {
      endLocalSession();
    }
  }, [endLocalSession]);

  const createWorkspace = useCallback(
    async (name: string): Promise<Workspace> => {
      const workspace = await createWorkspaceRequest({ name, type: "business" });
      let updated: Workspace[];
      try {
        updated = await listWorkspacesRequest();
      } catch {
        updated = [...workspaces, workspace];
      }
      setWorkspaces(updated);
      setActiveWorkspaceIdState(workspace.id);
      storeWorkspaceId(workspace.id);
      return workspace;
    },
    [workspaces],
  );

  const setActiveWorkspaceId = useCallback(
    (workspaceId: string): void => {
      if (!workspaces.some((workspace) => workspace.id === workspaceId)) return;
      setActiveWorkspaceIdState(workspaceId);
      storeWorkspaceId(workspaceId);
    },
    [workspaces],
  );

  const activeWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId],
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      status,
      user,
      workspaces,
      activeWorkspace,
      setActiveWorkspaceId,
      login,
      register,
      logout,
      createWorkspace,
    }),
    [
      status,
      user,
      workspaces,
      activeWorkspace,
      setActiveWorkspaceId,
      login,
      register,
      logout,
      createWorkspace,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
