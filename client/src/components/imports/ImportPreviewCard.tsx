"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CircleAlert,
  Columns3,
  LoaderCircle,
  Pencil,
  Save,
  X,
} from "lucide-react";
import { Badge } from "@/components/shared/Badge";
import { Button } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { getApiErrorMessage } from "@/lib/api";
import { formatCalendarDate, formatPkr } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  cancelImportRequest,
  confirmImportRequest,
  updateImportRowRequest,
} from "@/services/imports.service";
import type { ImportDetail, ImportRow, TransactionType } from "@/types";
import { CsvMappingCard } from "./CsvMappingCard";

type RowFilter = "all" | "ready" | "duplicates" | "invalid";

interface ImportPreviewCardProps {
  importDetail: ImportDetail;
  onUpdated: (updated: ImportDetail) => void;
  onConfirmed: (completed: ImportDetail) => void;
  onCancelled: (cancelled: ImportDetail) => void;
}

function methodLabel(method: ImportDetail["extractionMethod"]): string {
  switch (method) {
    case "csv_auto":
      return "CSV · Auto-detected";
    case "csv_mapped":
      return "CSV · Mapped";
    case "pdf_deterministic":
      return "PDF · Text parser";
    case "pdf_gemini_text":
      return "PDF · Gemini AI";
    case "pdf_gemini_vision":
      return "PDF · Gemini Vision OCR";
    default:
      return "Staged import";
  }
}

function rowStatusBadge(row: ImportRow) {
  switch (row.status) {
    case "ready":
      return <Badge tone="emerald">Valid</Badge>;
    case "duplicate":
      return <Badge tone="amber">Duplicate</Badge>;
    case "possible_duplicate":
      return <Badge tone="amber">Possible duplicate</Badge>;
    case "invalid":
      return <Badge tone="rose">Invalid</Badge>;
    case "imported":
      return <Badge tone="emerald">Imported</Badge>;
    case "skipped":
      return <Badge tone="slate">Skipped</Badge>;
  }
}

/**
 * Import Preview & Confirmation panel:
 * shows file name, totals (extracted, valid, invalid, possible duplicates),
 * inline row editing, duplicate selection controls, and explicit confirmation.
 */
export function ImportPreviewCard({
  importDetail,
  onUpdated,
  onConfirmed,
  onCancelled,
}: ImportPreviewCardProps) {
  const [filter, setFilter] = useState<RowFilter>("all");
  const [showMapper, setShowMapper] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editType, setEditType] = useState<TransactionType>("expense");
  const [editCategory, setEditCategory] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editReference, setEditReference] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (importDetail.status === "awaiting_mapping") {
    return (
      <CsvMappingCard
        importDetail={importDetail}
        onMapped={onUpdated}
        onCancel={() => {
          void (async () => {
            setCancelling(true);
            try {
              const cancelled = await cancelImportRequest(importDetail.id);
              onCancelled(cancelled);
            } catch (err) {
              setActionError(getApiErrorMessage(err));
            } finally {
              setCancelling(false);
            }
          })();
        }}
      />
    );
  }

  const isEditable = importDetail.status === "needs_review";
  const selectedRows = importDetail.rows.filter((row) => row.selected && row.status !== "invalid");

  const filteredRows = importDetail.rows.filter((row) => {
    if (filter === "ready") return row.status === "ready";
    if (filter === "duplicates") {
      return row.status === "duplicate" || row.status === "possible_duplicate";
    }
    if (filter === "invalid") return row.status === "invalid";
    return true;
  });

  const startEdit = (row: ImportRow): void => {
    setActionError(null);
    setEditingRowId(row.rowId);
    setEditDate(row.date);
    setEditType(row.type ?? "expense");
    setEditCategory(row.category);
    setEditDescription(row.description);
    setEditReference(row.reference ?? "");
    setEditAmount(row.amount ?? "");
  };

  const cancelEdit = (): void => {
    setEditingRowId(null);
    setActionError(null);
  };

  const saveEdit = async (rowId: string): Promise<void> => {
    setActionError(null);
    setSavingRowId(rowId);
    try {
      const updated = await updateImportRowRequest(importDetail.id, rowId, {
        date: editDate.trim(),
        type: editType,
        category: editCategory.trim(),
        description: editDescription.trim(),
        reference: editReference.trim() ? editReference.trim() : null,
        amount: editAmount.trim(),
      });
      setEditingRowId(null);
      onUpdated(updated);
    } catch (err) {
      setActionError(getApiErrorMessage(err));
    } finally {
      setSavingRowId(null);
    }
  };

  const toggleSelect = async (row: ImportRow): Promise<void> => {
    if (!isEditable || row.status === "invalid") return;
    setActionError(null);
    setSavingRowId(row.rowId);
    try {
      const updated = await updateImportRowRequest(importDetail.id, row.rowId, {
        selected: !row.selected,
      });
      onUpdated(updated);
    } catch (err) {
      setActionError(getApiErrorMessage(err));
    } finally {
      setSavingRowId(null);
    }
  };

  const handleConfirm = async (): Promise<void> => {
    if (!isEditable || selectedRows.length === 0) return;
    setActionError(null);
    setConfirming(true);
    try {
      const completed = await confirmImportRequest(
        importDetail.id,
        selectedRows.map((row) => row.rowId),
      );
      onConfirmed(completed);
    } catch (err) {
      setActionError(getApiErrorMessage(err));
    } finally {
      setConfirming(false);
    }
  };

  const handleCancel = async (): Promise<void> => {
    if (!isEditable) return;
    setActionError(null);
    setCancelling(true);
    try {
      const cancelled = await cancelImportRequest(importDetail.id);
      onCancelled(cancelled);
    } catch (err) {
      setActionError(getApiErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const inputClasses =
    "h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

  return (
    <div className="space-y-4">
      {showMapper && importDetail.fileType === "csv" && isEditable ? (
        <CsvMappingCard
          importDetail={importDetail}
          onMapped={(updated) => {
            setShowMapper(false);
            onUpdated(updated);
          }}
          onCancel={() => setShowMapper(false)}
        />
      ) : null}

      <Card>
        <CardHeader
          title={importDetail.fileName}
          description={
            importDetail.status === "completed"
              ? `Confirmed: ${importDetail.importedRows} imported, ${importDetail.skippedRows} skipped.`
              : importDetail.status === "cancelled"
                ? "Cancelled — no transactions were saved to your ledger."
                : "Review extracted rows, edit any fields or keep flagged duplicates, then confirm to save."
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="slate">{methodLabel(importDetail.extractionMethod)}</Badge>
              {importDetail.fileType === "csv" && isEditable ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowMapper((value) => !value)}
                >
                  <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                  {showMapper ? "Hide mapper" : "Adjust columns"}
                </Button>
              ) : null}
            </div>
          }
        />

        <div className="grid gap-3 px-5 pt-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs font-medium text-slate-500">Total extracted</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {importDetail.totalRows}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5">
            <p className="text-xs font-medium text-emerald-800">Valid records</p>
            <p className="mt-1 text-xl font-bold text-emerald-900 tabular-nums">
              {importDetail.validRows}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 p-3.5">
            <p className="text-xs font-medium text-rose-800">Invalid records</p>
            <p className="mt-1 text-xl font-bold text-rose-900 tabular-nums">
              {importDetail.invalidRows}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5">
            <p className="text-xs font-medium text-amber-800">Possible duplicates</p>
            <p className="mt-1 text-xl font-bold text-amber-900 tabular-nums">
              {importDetail.duplicateRows}
            </p>
          </div>
        </div>

        {importDetail.duplicateRows > 0 && isEditable ? (
          <div className="mx-5 mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 sm:mx-6">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <p>
              Possible duplicates are unchecked by default so they aren&rsquo;t imported by
              accident. If a transaction is a legitimate repeated payment, check its box to include
              it.
            </p>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-slate-100 px-5 py-3 sm:px-6">
          <div className="inline-flex rounded-xl bg-slate-100 p-1" role="group" aria-label="Filter preview rows">
            {(
              [
                { id: "all", label: `All (${importDetail.rows.length})` },
                {
                  id: "ready",
                  label: `Ready (${importDetail.rows.filter((r) => r.status === "ready").length})`,
                },
                { id: "duplicates", label: `Duplicates (${importDetail.duplicateRows})` },
                { id: "invalid", label: `Invalid (${importDetail.invalidRows})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                  filter === tab.id
                    ? "bg-white text-emerald-800 shadow-sm"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {isEditable ? (
            <p className="text-xs font-medium text-slate-600 tabular-nums">
              {selectedRows.length} of {importDetail.validRows} valid{" "}
              {importDetail.validRows === 1 ? "row" : "rows"} selected for import
            </p>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th scope="col" className="py-2.5 pl-5 pr-2 sm:pl-6">
                  Keep
                </th>
                <th scope="col" className="py-2.5 pr-3">
                  #
                </th>
                <th scope="col" className="py-2.5 pr-3">
                  Date
                </th>
                <th scope="col" className="py-2.5 pr-3">
                  Description &amp; Reference
                </th>
                <th scope="col" className="py-2.5 pr-3">
                  Category
                </th>
                <th scope="col" className="py-2.5 pr-3">
                  Type
                </th>
                <th scope="col" className="py-2.5 pr-3 text-right">
                  Amount
                </th>
                <th scope="col" className="py-2.5 pr-3">
                  Status
                </th>
                {isEditable ? (
                  <th scope="col" className="py-2.5 pr-5 text-right sm:pr-6">
                    Edit
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={isEditable ? 9 : 8}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    No rows match this filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const isEditing = editingRowId === row.rowId;
                  const rowBusy = savingRowId === row.rowId;

                  return (
                    <tr
                      key={row.rowId}
                      className={cn(
                        "border-b border-slate-100 text-sm last:border-0",
                        row.status === "invalid" && "bg-rose-50/40",
                        (row.status === "duplicate" || row.status === "possible_duplicate") &&
                          "bg-amber-50/30",
                      )}
                    >
                      <td className="py-3 pl-5 pr-2 align-top sm:pl-6">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          disabled={!isEditable || row.status === "invalid" || rowBusy}
                          onChange={() => void toggleSelect(row)}
                          aria-label={`Select row ${row.rowNumber}`}
                          className="mt-1 h-4 w-4 rounded border-slate-300 accent-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      </td>
                      <td className="py-3 pr-3 align-top text-xs text-slate-400 tabular-nums">
                        {row.rowNumber}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 align-top text-xs text-slate-700">
                        {isEditing ? (
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            aria-label="Edit row date"
                            className={cn(inputClasses, "w-36")}
                          />
                        ) : row.date ? (
                          formatCalendarDate(row.date)
                        ) : (
                          <span className="font-medium text-rose-600">Missing</span>
                        )}
                      </td>
                      <td className="min-w-[220px] py-3 pr-3 align-top">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editDescription}
                              onChange={(e) => setEditDescription(e.target.value)}
                              maxLength={250}
                              placeholder="Description"
                              aria-label="Edit description"
                              className={inputClasses}
                            />
                            <input
                              type="text"
                              value={editReference}
                              onChange={(e) => setEditReference(e.target.value)}
                              maxLength={100}
                              placeholder="Bank reference (optional)"
                              aria-label="Edit bank reference"
                              className={inputClasses}
                            />
                          </div>
                        ) : (
                          <div>
                            <p className="font-medium text-slate-900">
                              {row.description || <span className="text-rose-600">Missing</span>}
                            </p>
                            {row.reference ? (
                              <p className="mt-0.5 text-xs text-slate-500">
                                Ref: <code className="font-mono">{row.reference}</code>
                              </p>
                            ) : null}
                            {row.duplicateReason ? (
                              <p className="mt-1 text-xs font-medium text-amber-700">
                                {row.duplicateReason}
                              </p>
                            ) : null}
                            {row.errors.length > 0 ? (
                              <p className="mt-1 text-xs font-medium text-rose-600">
                                {row.errors.join(" ")}
                              </p>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3 align-top text-xs">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            maxLength={60}
                            aria-label="Edit category"
                            className={cn(inputClasses, "w-32")}
                          />
                        ) : (
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                            {row.category}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 align-top text-xs">
                        {isEditing ? (
                          <select
                            value={editType}
                            onChange={(e) => setEditType(e.target.value as TransactionType)}
                            aria-label="Edit transaction type"
                            className={cn(inputClasses, "w-24")}
                          >
                            <option value="expense">Expense</option>
                            <option value="income">Income</option>
                          </select>
                        ) : row.type ? (
                          <Badge tone={row.type === "income" ? "emerald" : "amber"} dot>
                            {row.type === "income" ? "Income" : "Expense"}
                          </Badge>
                        ) : (
                          <span className="text-rose-600">Unknown</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 text-right align-top font-semibold tabular-nums">
                        {isEditing ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            placeholder="1250.50"
                            aria-label="Edit amount"
                            className={cn(inputClasses, "w-28 text-right tabular-nums")}
                          />
                        ) : row.amountMinor !== null && row.type ? (
                          <span
                            className={
                              row.type === "income" ? "text-emerald-700" : "text-slate-900"
                            }
                          >
                            {formatPkr(
                              row.type === "income" ? row.amountMinor : -row.amountMinor,
                              { showSign: true },
                            )}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-rose-600">Invalid</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 align-top">
                        {rowStatusBadge(row)}
                      </td>
                      {isEditable ? (
                        <td className="whitespace-nowrap py-3 pr-5 text-right align-top sm:pr-6">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void saveEdit(row.rowId)}
                                disabled={rowBusy}
                                aria-label="Save row"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                              >
                                {rowBusy ? (
                                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Save className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                disabled={rowBusy}
                                aria-label="Cancel editing row"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              disabled={rowBusy}
                              aria-label={`Edit row ${row.rowNumber}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-emerald-50 hover:text-emerald-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {actionError ? (
          <p
            role="alert"
            className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 sm:mx-6"
          >
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {actionError}
          </p>
        ) : null}

        {isEditable ? (
          <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
            <Button
              variant="secondary"
              onClick={() => void handleCancel()}
              disabled={confirming || cancelling}
            >
              {cancelling ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Cancelling…
                </>
              ) : (
                "Cancel import"
              )}
            </Button>

            <Button
              onClick={() => void handleConfirm()}
              disabled={confirming || cancelling || selectedRows.length === 0}
            >
              {confirming ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Importing…
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Confirm &amp; import {selectedRows.length}{" "}
                  {selectedRows.length === 1 ? "transaction" : "transactions"}
                </>
              )}
            </Button>
          </div>
        ) : importDetail.status === "completed" ? (
          <div className="flex items-center gap-2 border-t border-slate-100 bg-emerald-50/60 px-5 py-3.5 text-sm font-medium text-emerald-900 sm:px-6">
            <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Import confirmed. {importDetail.importedRows} transactions were added to your workspace
            ledger.
          </div>
        ) : null}
      </Card>
    </div>
  );
}
