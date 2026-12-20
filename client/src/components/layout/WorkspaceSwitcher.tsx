"use client";

import { useState, type FormEvent } from "react";
import { Building2, ChevronDown, LoaderCircle, Plus } from "lucide-react";
import { Modal } from "@/components/shared/Modal";
import { Button } from "@/components/shared/Button";
import { useSession } from "@/context/session-context";
import { getApiErrorMessage } from "@/lib/api";

const inputClasses =
  "block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 aria-[invalid=true]:border-rose-400";

/**
 * Compact workspace picker shown in the top bar once signed in.
 *
 * Switching changes the active workspace for the dashboard and ledger. The
 * adjacent button creates an additional business workspace for the same user.
 */
export function WorkspaceSwitcher() {
  const { status, workspaces, activeWorkspace, setActiveWorkspaceId, createWorkspace } =
    useSession();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  if (status !== "authenticated" || !activeWorkspace) return null;

  const openCreate = (): void => {
    setName("");
    setFieldError(null);
    setFormError(null);
    setCreateOpen(true);
  };

  const closeCreate = (): void => {
    if (creating) return;
    setCreateOpen(false);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setFieldError("Workspace name must be at least 2 characters.");
      return;
    }
    if (trimmed.length > 80) {
      setFieldError("Workspace name must be at most 80 characters.");
      return;
    }

    setFieldError(null);
    setFormError(null);
    setCreating(true);
    try {
      await createWorkspace(trimmed);
      setCreateOpen(false);
    } catch (error) {
      setFormError(getApiErrorMessage(error));
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-1.5">
        <div className="relative">
          <label htmlFor="active-workspace" className="sr-only">
            Active workspace
          </label>
          <Building2
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <select
            id="active-workspace"
            value={activeWorkspace.id}
            onChange={(event) => setActiveWorkspaceId(event.target.value)}
            title={`Active workspace: ${activeWorkspace.name}`}
            className="h-10 w-28 appearance-none truncate rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs font-semibold text-navy-900 outline-none transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:w-44"
          >
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
                {workspace.type === "business" ? " (Business)" : ""}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          aria-label="Create business workspace"
          title="Create business workspace"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition-colors hover:bg-slate-50 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <Modal
        open={createOpen}
        onClose={closeCreate}
        title="Create a business workspace"
        description="Workspaces keep separate sets of transactions, so shop or company finances never mix with your personal ledger."
        busy={creating}
      >
        <form onSubmit={handleCreate} noValidate className="space-y-4">
          <div>
            <label htmlFor="new-workspace-name" className="block text-sm font-medium text-slate-800">
              Workspace name
            </label>
            <input
              id="new-workspace-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              autoComplete="off"
              placeholder="e.g. My Shop"
              data-autofocus
              aria-invalid={fieldError ? "true" : "false"}
              aria-describedby={fieldError ? "new-workspace-name-error" : undefined}
              className={`${inputClasses} mt-1.5`}
            />
            {fieldError ? (
              <p id="new-workspace-name-error" className="mt-1.5 text-xs font-medium text-rose-600">
                {fieldError}
              </p>
            ) : null}
          </div>

          {formError ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              {formError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={closeCreate} disabled={creating}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              {creating ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Creating…
                </>
              ) : (
                "Create workspace"
              )}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
