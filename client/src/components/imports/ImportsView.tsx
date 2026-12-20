"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CloudUpload,
  Eye,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/shared/Badge";
import { Button, buttonClasses } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { PageHeader } from "@/components/shared/PageHeader";
import { useSession } from "@/context/session-context";
import { getApiErrorMessage } from "@/lib/api";
import { formatKarachiDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  getImportRequest,
  listImportsRequest,
  uploadCsvImportRequest,
  uploadPdfImportRequest,
} from "@/services/imports.service";
import type {
  ImportDetail,
  ImportFileType,
  ImportListResult,
  ImportStatus,
  Workspace,
} from "@/types";
import { ImportPreviewCard } from "./ImportPreviewCard";

const CSV_MAX_BYTES = 5 * 1024 * 1024;
const PDF_MAX_BYTES = 10 * 1024 * 1024;
const HISTORY_PAGE_SIZE = 8;

interface Feedback {
  tone: "success" | "error";
  text: string;
}

function statusBadge(status: ImportStatus) {
  switch (status) {
    case "completed":
      return <Badge tone="emerald">Imported</Badge>;
    case "needs_review":
      return <Badge tone="amber">Needs review</Badge>;
    case "awaiting_mapping":
      return <Badge tone="sky">Map columns</Badge>;
    case "cancelled":
      return <Badge tone="slate">Cancelled</Badge>;
    case "failed":
      return <Badge tone="rose">Failed</Badge>;
    default:
      return <Badge tone="slate">{status}</Badge>;
  }
}

/** Authenticated Import Center supporting CSV and PDF bank/wallet statements. */
export function ImportsView() {
  return (
    <AppShell>
      <RequireAuth>
        <ImportsWorkspace />
      </RequireAuth>
    </AppShell>
  );
}

function ImportsWorkspace() {
  const { activeWorkspace } = useSession();

  if (!activeWorkspace) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-semibold text-slate-900">No workspace available</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account does not have a workspace yet. Refresh the page or create a workspace from
          the top bar to start importing statements.
        </p>
      </Card>
    );
  }

  return <ImportsContent key={activeWorkspace.id} workspace={activeWorkspace} />;
}

interface SettledHistory {
  key: string;
  data?: ImportListResult;
  error?: string;
}

function ImportsContent({ workspace }: { workspace: Workspace }) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedType, setSelectedType] = useState<ImportFileType>("csv");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [activeImport, setActiveImport] = useState<ImportDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [historyPage, setHistoryPage] = useState(1);
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const [settledHistory, setSettledHistory] = useState<SettledHistory | null>(null);

  const historyKey = `${historyReloadKey}:${workspace.id}:${historyPage}`;

  useEffect(() => {
    let cancelled = false;

    listImportsRequest({
      workspaceId: workspace.id,
      page: historyPage,
      limit: HISTORY_PAGE_SIZE,
    })
      .then((result) => {
        if (cancelled) return;
        setSettledHistory({ key: historyKey, data: result });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setSettledHistory({ key: historyKey, error: getApiErrorMessage(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [workspace.id, historyPage, historyKey]);

  const currentHistory = settledHistory?.key === historyKey ? settledHistory : null;
  const history = currentHistory?.data ?? null;
  const historyError = currentHistory?.error ?? null;
  const historyLoading = currentHistory === null;

  const refreshHistory = (): void => setHistoryReloadKey((v) => v + 1);

  const validateAndUpload = async (file: File): Promise<void> => {
    setUploadError(null);
    setFeedback(null);

    const lowerName = file.name.toLowerCase();
    let targetType: ImportFileType;
    if (lowerName.endsWith(".csv")) targetType = "csv";
    else if (lowerName.endsWith(".pdf")) targetType = "pdf";
    else {
      setUploadError("Unsupported file type. Upload a .csv or .pdf statement file.");
      return;
    }

    setSelectedType(targetType);

    const maxBytes = targetType === "csv" ? CSV_MAX_BYTES : PDF_MAX_BYTES;
    if (file.size === 0) {
      setUploadError("The selected file is empty.");
      return;
    }
    if (file.size > maxBytes) {
      setUploadError(
        targetType === "csv"
          ? "CSV files must be 5 MB or smaller."
          : "PDF files must be 10 MB or smaller.",
      );
      return;
    }

    setUploading(true);
    try {
      const staged =
        targetType === "csv"
          ? await uploadCsvImportRequest({ file, workspaceId: workspace.id })
          : await uploadPdfImportRequest({ file, workspaceId: workspace.id });

      setActiveImport(staged);
      setFeedback({
        tone: "success",
        text:
          staged.status === "awaiting_mapping"
            ? `Uploaded "${staged.fileName}". Map your CSV columns below to preview rows.`
            : `Staged ${staged.totalRows} ${staged.totalRows === 1 ? "row" : "rows"} from "${staged.fileName}". Review and confirm below before saving.`,
      });
      setHistoryPage(1);
      refreshHistory();
    } catch (error) {
      setUploadError(getApiErrorMessage(error));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    if (uploading) return;
    const file = event.dataTransfer.files?.[0];
    if (file) void validateAndUpload(file);
  };

  const openHistoryItem = async (importId: string): Promise<void> => {
    setUploadError(null);
    setLoadingDetail(true);
    try {
      const detail = await getImportRequest(importId);
      setActiveImport(detail);
    } catch (error) {
      setFeedback({ tone: "error", text: getApiErrorMessage(error) });
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Document import"
        title="Import Center"
        description={`Upload CSV or PDF statements into ${workspace.name}, review every row and duplicate flag, then confirm to save.`}
        actions={
          <Link
            href="/transactions"
            className={buttonClasses({ variant: "secondary", size: "md" })}
          >
            View transactions
          </Link>
        }
      />

      {feedback ? (
        <div
          role={feedback.tone === "success" ? "status" : "alert"}
          className={cn(
            "flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm",
            feedback.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800",
          )}
        >
          <span className="flex items-start gap-2.5">
            {feedback.tone === "success" ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="-mr-1 -mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-current opacity-60 hover:opacity-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Upload statement"
            description="Nothing is added to your ledger until you review and confirm."
            action={
              <div
                role="group"
                aria-label="Statement format"
                className="inline-flex rounded-xl bg-slate-100 p-1"
              >
                <button
                  type="button"
                  onClick={() => setSelectedType("csv")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors",
                    selectedType === "csv"
                      ? "bg-white text-emerald-800 shadow-sm"
                      : "text-slate-600 hover:text-slate-900",
                  )}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedType("pdf")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors",
                    selectedType === "pdf"
                      ? "bg-white text-emerald-800 shadow-sm"
                      : "text-slate-600 hover:text-slate-900",
                  )}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  PDF
                </button>
              </div>
            }
          />

          <div className="px-5 pb-6 pt-5 sm:px-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!uploading) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "rounded-2xl border-2 border-dashed px-6 py-9 text-center transition-colors",
                dragging
                  ? "border-emerald-500 bg-emerald-50/70"
                  : "border-slate-300 bg-slate-50/70",
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={selectedType === "csv" ? ".csv,text/csv" : ".pdf,application/pdf"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void validateAndUpload(file);
                }}
                className="sr-only"
                id="statement-file-input"
              />

              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-600/10">
                {uploading ? (
                  <LoaderCircle className="h-7 w-7 animate-spin" aria-hidden="true" />
                ) : (
                  <CloudUpload className="h-7 w-7" aria-hidden="true" />
                )}
              </span>

              <h2 className="mt-4 text-base font-semibold text-slate-900">
                {uploading
                  ? `Processing your ${selectedType.toUpperCase()} statement…`
                  : `Drag & drop your ${selectedType.toUpperCase()} statement here`}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                {selectedType === "csv"
                  ? "Supports Date/Description/Debit/Credit, Amount/Type, Withdrawal/Deposit, or custom column mapping (max 5 MB, 2,000 rows)."
                  : "Extracts text-based PDF bank statements deterministically with AI normalization fallback when needed (max 10 MB, 30 pages)."}
              </p>

              <div className="mt-5 flex justify-center">
                <Button onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  {uploading ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Parsing &amp; checking duplicates…
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      Choose {selectedType.toUpperCase()} file
                    </>
                  )}
                </Button>
              </div>
            </div>

            {uploadError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{uploadError}</span>
              </div>
            ) : null}
          </div>
        </Card>

        <div className="space-y-4">
          <div className="flex items-start gap-3.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-sm ring-1 ring-inset ring-emerald-600/10">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-emerald-950">
                Private processing &amp; redaction
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-emerald-900/85">
                Uploaded temporary files are deleted immediately after extraction. Account numbers,
                IBANs, CNICs, PINs, and OTPs are redacted before any AI normalization.
              </p>
            </div>
          </div>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">Duplicate protection</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              FinSathi checks workspace ID, date, amount, type, normalized description, and bank
              reference. Flagged duplicates are shown in preview so you can keep legitimate repeated
              payments if needed.
            </p>
          </Card>
        </div>
      </div>

      {loadingDetail ? (
        <Card className="flex items-center justify-center gap-3 py-12 text-sm text-slate-600">
          <LoaderCircle className="h-5 w-5 animate-spin text-emerald-600" aria-hidden="true" />
          Loading import preview…
        </Card>
      ) : activeImport ? (
        <ImportPreviewCard
          key={activeImport.id}
          importDetail={activeImport}
          onUpdated={(updated) => {
            setActiveImport(updated);
            refreshHistory();
          }}
          onConfirmed={(completed) => {
            setActiveImport(completed);
            setFeedback({
              tone: "success",
              text: `Confirmed "${completed.fileName}": ${completed.importedRows} ${
                completed.importedRows === 1 ? "transaction" : "transactions"
              } imported into ${workspace.name}.`,
            });
            refreshHistory();
          }}
          onCancelled={(cancelled) => {
            setActiveImport(cancelled);
            setFeedback({
              tone: "success",
              text: `Cancelled import "${cancelled.fileName}". No transactions were added.`,
            });
            refreshHistory();
          }}
        />
      ) : null}

      <Card>
        <CardHeader
          title="Import history"
          description={`Recent statement uploads in ${workspace.name}`}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={refreshHistory}
              disabled={historyLoading}
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", historyLoading && "animate-spin")}
                aria-hidden="true"
              />
              Refresh
            </Button>
          }
        />

        <div className="mt-3 border-t border-slate-100">
          {historyLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading import history…
            </div>
          ) : historyError ? (
            <p role="alert" className="px-6 py-8 text-center text-sm text-rose-600">
              {historyError}
            </p>
          ) : !history || history.items.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              No statements uploaded in {workspace.name} yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pl-5 pr-3 sm:pl-6">File</th>
                    <th className="py-2.5 pr-3">Type</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3 text-right">Extracted</th>
                    <th className="py-2.5 pr-3 text-right">Imported</th>
                    <th className="py-2.5 pr-3">Uploaded</th>
                    <th className="py-2.5 pr-5 text-right sm:pr-6">Preview</th>
                  </tr>
                </thead>
                <tbody>
                  {history.items.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70"
                    >
                      <td className="py-3 pl-5 pr-3 font-medium text-slate-900 sm:pl-6">
                        {item.fileName}
                      </td>
                      <td className="py-3 pr-3 uppercase text-xs font-semibold text-slate-600">
                        {item.fileType}
                      </td>
                      <td className="py-3 pr-3">{statusBadge(item.status)}</td>
                      <td className="py-3 pr-3 text-right tabular-nums text-slate-700">
                        {item.totalRows}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums text-slate-700">
                        {item.importedRows}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-500 tabular-nums">
                        {formatKarachiDateTime(item.createdAt)}
                      </td>
                      <td className="py-3 pr-5 text-right sm:pr-6">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void openHistoryItem(item.id)}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.status === "needs_review" || item.status === "awaiting_mapping"
                            ? "Resume"
                            : "View"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {history && history.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 sm:px-6">
            <p className="text-xs text-slate-500 tabular-nums">
              Page {history.page} of {history.totalPages}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                disabled={history.page <= 1}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setHistoryPage((p) => Math.min(history.totalPages, p + 1))}
                disabled={history.page >= history.totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
