"use client";

import { useState, type FormEvent } from "react";
import { CircleAlert, Columns3, LoaderCircle } from "lucide-react";
import { Badge } from "@/components/shared/Badge";
import { Button } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { getApiErrorMessage } from "@/lib/api";
import { applyImportMappingRequest } from "@/services/imports.service";
import type { ImportColumnMapping, ImportDateFormat, ImportDetail } from "@/types";

interface CsvMappingCardProps {
  importDetail: ImportDetail;
  onMapped: (updated: ImportDetail) => void;
  onCancel?: () => void;
}

const selectClasses =
  "mt-1.5 block h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

/**
 * Manual CSV column mapping step for custom bank/wallet CSV exports.
 * Supports either a single Amount column (+ optional Type) or separate Debit & Credit columns.
 */
export function CsvMappingCard({ importDetail, onMapped, onCancel }: CsvMappingCardProps) {
  const headers = importDetail.headers;
  const initial = importDetail.columnMapping;

  const [amountMode, setAmountMode] = useState<"debit_credit" | "single">(
    initial?.debitColumn && initial?.creditColumn ? "debit_credit" : "single",
  );
  const [dateColumn, setDateColumn] = useState(initial?.dateColumn ?? headers[0] ?? "");
  const [descriptionColumn, setDescriptionColumn] = useState(
    initial?.descriptionColumn ?? headers[1] ?? headers[0] ?? "",
  );
  const [amountColumn, setAmountColumn] = useState(initial?.amountColumn ?? headers[2] ?? "");
  const [debitColumn, setDebitColumn] = useState(initial?.debitColumn ?? "");
  const [creditColumn, setCreditColumn] = useState(initial?.creditColumn ?? "");
  const [typeColumn, setTypeColumn] = useState(initial?.typeColumn ?? "");
  const [categoryColumn, setCategoryColumn] = useState(initial?.categoryColumn ?? "");
  const [referenceColumn, setReferenceColumn] = useState(initial?.referenceColumn ?? "");
  const [dateFormat, setDateFormat] = useState<ImportDateFormat>(initial?.dateFormat ?? "auto");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError(null);

    if (!dateColumn || !descriptionColumn) {
      setError("Select both a Date column and a Description column.");
      return;
    }

    if (amountMode === "single" && !amountColumn) {
      setError("Select an Amount column or switch to Debit / Credit columns.");
      return;
    }

    if (amountMode === "debit_credit" && (!debitColumn || !creditColumn)) {
      setError("Select both a Debit (withdrawal) and a Credit (deposit) column.");
      return;
    }

    const mapping: ImportColumnMapping = {
      dateColumn,
      descriptionColumn,
      amountColumn: amountMode === "single" ? amountColumn : null,
      debitColumn: amountMode === "debit_credit" ? debitColumn : null,
      creditColumn: amountMode === "debit_credit" ? creditColumn : null,
      typeColumn: typeColumn || null,
      categoryColumn: categoryColumn || null,
      referenceColumn: referenceColumn || null,
      dateFormat,
    };

    setSubmitting(true);
    try {
      const updated = await applyImportMappingRequest(importDetail.id, mapping);
      onMapped(updated);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Map CSV columns"
        description={`Match the columns in "${importDetail.fileName}" so FinSathi can validate dates, amounts, and duplicates.`}
        action={
          <Badge tone="sky">
            <Columns3 className="h-3 w-3" aria-hidden="true" />
            {headers.length} columns
          </Badge>
        }
      />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 px-5 pb-6 pt-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Amount layout:
          </span>
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setAmountMode("single")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                amountMode === "single"
                  ? "bg-white text-emerald-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Single Amount column
            </button>
            <button
              type="button"
              onClick={() => setAmountMode("debit_credit")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                amountMode === "debit_credit"
                  ? "bg-white text-emerald-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Separate Debit &amp; Credit
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="map-date" className="block text-xs font-semibold text-slate-700">
              Date column *
            </label>
            <select
              id="map-date"
              value={dateColumn}
              onChange={(e) => setDateColumn(e.target.value)}
              className={selectClasses}
            >
              <option value="">Select column…</option>
              {headers.map((header) => (
                <option key={header} value={header}>
                  {header}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="map-description" className="block text-xs font-semibold text-slate-700">
              Description / Details column *
            </label>
            <select
              id="map-description"
              value={descriptionColumn}
              onChange={(e) => setDescriptionColumn(e.target.value)}
              className={selectClasses}
            >
              <option value="">Select column…</option>
              {headers.map((header) => (
                <option key={header} value={header}>
                  {header}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="map-date-format" className="block text-xs font-semibold text-slate-700">
              Date format
            </label>
            <select
              id="map-date-format"
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value as ImportDateFormat)}
              className={selectClasses}
            >
              <option value="auto">Auto-detect (DD/MM/YYYY &amp; ISO)</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-01)</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY (01/12/2026)</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY (12/01/2026)</option>
            </select>
          </div>

          {amountMode === "single" ? (
            <>
              <div>
                <label htmlFor="map-amount" className="block text-xs font-semibold text-slate-700">
                  Amount column *
                </label>
                <select
                  id="map-amount"
                  value={amountColumn}
                  onChange={(e) => setAmountColumn(e.target.value)}
                  className={selectClasses}
                >
                  <option value="">Select column…</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-type" className="block text-xs font-semibold text-slate-700">
                  Type column (optional)
                </label>
                <select
                  id="map-type"
                  value={typeColumn}
                  onChange={(e) => setTypeColumn(e.target.value)}
                  className={selectClasses}
                >
                  <option value="">None (infer from +/- sign)</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="map-debit" className="block text-xs font-semibold text-slate-700">
                  Debit / Withdrawal column *
                </label>
                <select
                  id="map-debit"
                  value={debitColumn}
                  onChange={(e) => setDebitColumn(e.target.value)}
                  className={selectClasses}
                >
                  <option value="">Select column…</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="map-credit" className="block text-xs font-semibold text-slate-700">
                  Credit / Deposit column *
                </label>
                <select
                  id="map-credit"
                  value={creditColumn}
                  onChange={(e) => setCreditColumn(e.target.value)}
                  className={selectClasses}
                >
                  <option value="">Select column…</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label htmlFor="map-category" className="block text-xs font-semibold text-slate-700">
              Category column (optional)
            </label>
            <select
              id="map-category"
              value={categoryColumn}
              onChange={(e) => setCategoryColumn(e.target.value)}
              className={selectClasses}
            >
              <option value="">Auto-suggest from description</option>
              {headers.map((header) => (
                <option key={header} value={header}>
                  {header}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="map-reference" className="block text-xs font-semibold text-slate-700">
              Bank reference column (optional)
            </label>
            <select
              id="map-reference"
              value={referenceColumn}
              onChange={(e) => setReferenceColumn(e.target.value)}
              className={selectClasses}
            >
              <option value="">None</option>
              {headers.map((header) => (
                <option key={header} value={header}>
                  {header}
                </option>
              ))}
            </select>
          </div>
        </div>

        {importDetail.sampleRows.length > 0 ? (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Sample rows from file
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    {headers.map((header) => (
                      <th key={header} className="whitespace-nowrap px-3 py-2 font-semibold">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {importDetail.sampleRows.slice(0, 3).map((sample, idx) => (
                    <tr key={idx} className="border-b border-slate-100 last:border-0">
                      {headers.map((header) => (
                        <td
                          key={header}
                          className="max-w-[200px] truncate px-3 py-2 text-slate-700"
                        >
                          {sample[header] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          >
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          {onCancel ? (
            <Button variant="secondary" onClick={onCancel} disabled={submitting}>
              Cancel
            </Button>
          ) : null}
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                Applying mapping…
              </>
            ) : (
              "Apply mapping & preview rows"
            )}
          </Button>
        </div>
      </form>
    </Card>
  );
}
