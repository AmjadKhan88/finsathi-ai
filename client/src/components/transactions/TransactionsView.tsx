"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FilterX,
  Info,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { AppShell } from "@/components/layout/AppShell";
import { Button, buttonClasses } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { TransactionFormModal } from "@/components/transactions/TransactionFormModal";
import { TransactionRow, transactionLabel } from "@/components/transactions/TransactionRow";
import { useSession } from "@/context/session-context";
import { getApiErrorMessage } from "@/lib/api";
import { formatPkr } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  deleteTransactionRequest,
  listTransactionCategoriesRequest,
  listTransactionsRequest,
} from "@/services/transactions.service";
import type {
  Transaction,
  TransactionCategoryUsage,
  TransactionListParams,
  TransactionListResult,
  TransactionType,
  Workspace,
} from "@/types";

const PAGE_SIZE = 10;

type TypeFilter = "all" | TransactionType;

type EditorState = { mode: "create" } | { mode: "edit"; transaction: Transaction };

interface Feedback {
  tone: "success" | "error";
  text: string;
}

interface SettledList {
  key: string;
  data?: TransactionListResult;
  error?: string;
}

const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
];

const controlClasses =
  "block h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

/** Authenticated ledger backed by `/api/transactions`. */
export function TransactionsView() {
  return (
    <AppShell>
      <RequireAuth>
        <TransactionsWorkspace />
      </RequireAuth>
    </AppShell>
  );
}

function TransactionsWorkspace() {
  const { activeWorkspace } = useSession();

  if (!activeWorkspace) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-semibold text-slate-900">No workspace available</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account does not have a workspace yet. Refresh the page or create a business workspace
          from the top bar to get started.
        </p>
      </Card>
    );
  }

  // Remounting per workspace resets filters, pagination and dialogs cleanly.
  return <TransactionsContent key={activeWorkspace.id} workspace={activeWorkspace} />;
}

function TransactionsContent({ workspace }: { workspace: Workspace }) {
  const { workspaces, setActiveWorkspaceId } = useSession();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [settled, setSettled] = useState<SettledList | null>(null);
  const [categories, setCategories] = useState<TransactionCategoryUsage[]>([]);
  const [categoriesError, setCategoriesError] = useState(false);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const rangeError =
    fromDate && toDate && fromDate > toDate
      ? "The start date must be on or before the end date."
      : null;

  const hasActiveFilters =
    searchInput.trim() !== "" ||
    typeFilter !== "all" ||
    categoryFilter !== "all" ||
    fromDate !== "" ||
    toDate !== "";

  // Debounce free-text search so every keystroke does not hit the API.
  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Category suggestions for the filter and the add/edit modal.
  useEffect(() => {
    let cancelled = false;

    listTransactionCategoriesRequest(workspace.id)
      .then((items) => {
        if (cancelled) return;
        setCategories(items);
        setCategoriesError(false);
        setCategoryFilter((current) => {
          if (current === "all") return current;
          const stillExists = items.some(
            (item) => item.category.toLowerCase() === current.toLowerCase(),
          );
          return stillExists ? current : "all";
        });
      })
      .catch(() => {
        if (!cancelled) setCategoriesError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [workspace.id, reloadKey]);

  const listParams = useMemo<TransactionListParams | null>(() => {
    if (rangeError) return null;
    return {
      workspaceId: workspace.id,
      ...(typeFilter !== "all" ? { type: typeFilter } : {}),
      ...(categoryFilter !== "all" ? { category: categoryFilter } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(fromDate ? { from: fromDate } : {}),
      ...(toDate ? { to: toDate } : {}),
      page,
      limit: PAGE_SIZE,
    };
  }, [rangeError, workspace.id, typeFilter, categoryFilter, debouncedSearch, fromDate, toDate, page]);

  const requestKey = listParams ? `${reloadKey}:${JSON.stringify(listParams)}` : null;

  // Loading is derived from whether the latest request key has settled, so no
  // state is set synchronously inside the effect.
  useEffect(() => {
    if (!listParams || !requestKey) return;
    let cancelled = false;

    listTransactionsRequest(listParams)
      .then((result) => {
        if (cancelled) return;
        if (result.totalPages > 0 && (listParams.page ?? 1) > result.totalPages) {
          setPage(result.totalPages);
          return;
        }
        setSettled({ key: requestKey, data: result });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setSettled({ key: requestKey, error: getApiErrorMessage(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [listParams, requestKey]);

  const current = requestKey && settled?.key === requestKey ? settled : null;
  const data = current?.data ?? null;
  const listError = current?.error ?? null;
  const isLoading = requestKey !== null && current === null;

  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const startEntry = data && data.total > 0 ? (data.page - 1) * data.limit + 1 : 0;
  const endEntry = data ? Math.min(data.page * data.limit, data.total) : 0;

  const refresh = (): void => setReloadKey((value) => value + 1);

  const clearFilters = (): void => {
    setSearchInput("");
    setDebouncedSearch("");
    setTypeFilter("all");
    setCategoryFilter("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const handleTypeFilter = (value: TypeFilter): void => {
    setTypeFilter(value);
    setPage(1);
  };

  const handleCategoryFilter = (value: string): void => {
    setCategoryFilter(value);
    setPage(1);
  };

  const handleFromDate = (value: string): void => {
    setFromDate(value);
    setPage(1);
  };

  const handleToDate = (value: string): void => {
    setToDate(value);
    setPage(1);
  };

  const closeEditor = (): void => setEditor(null);

  const handleSaved = (action: "created" | "updated", savedWorkspaceId: string): void => {
    setEditor(null);

    if (action === "created" && savedWorkspaceId !== workspace.id) {
      // Show the workspace where the new entry was recorded.
      setActiveWorkspaceId(savedWorkspaceId);
      return;
    }

    setFeedback({
      tone: "success",
      text:
        action === "created"
          ? "Transaction added. Dashboard totals are calculated fresh from the backend on your next visit."
          : "Transaction updated. Backend totals reflect the change immediately.",
    });
    refresh();
  };

  const openDelete = (transaction: Transaction): void => {
    setDeleteError(null);
    setDeleteTarget(transaction);
  };

  const closeDelete = (): void => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteTransactionRequest(deleteTarget.id);
      const wasLastRowOnPage = data !== null && data.items.length === 1 && data.page > 1;
      setDeleteTarget(null);
      setFeedback({
        tone: "success",
        text: "Transaction deleted. It no longer counts toward your dashboard totals.",
      });
      if (wasLastRowOnPage && data) setPage(data.page - 1);
      refresh();
    } catch (error) {
      setDeleteError(getApiErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  const headerDescription = rangeError
    ? "Fix the date range to load entries."
    : isLoading
      ? `Loading recorded entries in ${workspace.name}…`
      : listError
        ? `Could not load entries for ${workspace.name}.`
        : total === 0
          ? hasActiveFilters
            ? `No entries in ${workspace.name} match these filters.`
            : `No entries recorded in ${workspace.name} yet.`
          : `Showing ${startEntry}–${endEntry} of ${total} ${total === 1 ? "entry" : "entries"} in ${workspace.name}.`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Activity"
        title="Transactions"
        description="Record income and expenses in PKR. Every total, balance and chart is calculated by the FinSathi backend from these entries."
        actions={
          <>
            <Link
              href="/imports"
              className={buttonClasses({ variant: "secondary", size: "md" })}
            >
              Import statement
            </Link>
            <Button onClick={() => setEditor({ mode: "create" })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add transaction
            </Button>
          </>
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
            className="-mr-1 -mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-current opacity-60 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="md:col-span-2">
            <label htmlFor="txn-search" className="mb-1.5 block text-xs font-medium text-slate-600">
              Search
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="txn-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                maxLength={100}
                placeholder="Search description or category…"
                className={`${controlClasses} pl-10 pr-10`}
              />
              {searchInput ? (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-600">Type</span>
            <div
              role="group"
              aria-label="Filter by transaction type"
              className="inline-flex h-[42px] w-full rounded-xl bg-slate-100 p-1"
            >
              {TYPE_FILTERS.map((option) => {
                const active = typeFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleTypeFilter(option.value)}
                    className={cn(
                      "flex-1 rounded-lg px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600",
                      active
                        ? "bg-white text-emerald-800 shadow-sm"
                        : "text-slate-500 hover:text-slate-800",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="txn-category-filter"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Category
            </label>
            <select
              id="txn-category-filter"
              value={categoryFilter}
              onChange={(event) => handleCategoryFilter(event.target.value)}
              className={controlClasses}
            >
              <option value="all">All categories</option>
              {categories.map((usage) => (
                <option key={usage.category} value={usage.category}>
                  {usage.category} ({usage.totalCount})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="txn-from" className="mb-1.5 block text-xs font-medium text-slate-600">
              From date
            </label>
            <input
              id="txn-from"
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(event) => handleFromDate(event.target.value)}
              aria-invalid={rangeError ? "true" : "false"}
              aria-describedby={rangeError ? "txn-range-error" : undefined}
              className={`${controlClasses} ${rangeError ? "border-rose-400" : ""}`}
            />
          </div>

          <div>
            <label htmlFor="txn-to" className="mb-1.5 block text-xs font-medium text-slate-600">
              To date
            </label>
            <input
              id="txn-to"
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(event) => handleToDate(event.target.value)}
              aria-invalid={rangeError ? "true" : "false"}
              aria-describedby={rangeError ? "txn-range-error" : undefined}
              className={`${controlClasses} ${rangeError ? "border-rose-400" : ""}`}
            />
          </div>

          <div className="flex items-end justify-between gap-3 md:col-span-2">
            <p className="hidden pb-2.5 text-xs text-slate-500 sm:block">
              {categoriesError
                ? "Category list unavailable right now — you can still add entries with a custom category."
                : "Date range is inclusive. Filters apply to the active workspace only."}
            </p>
            <Button
              variant="secondary"
              onClick={clearFilters}
              disabled={!hasActiveFilters}
              className="ml-auto"
            >
              <FilterX className="h-4 w-4" aria-hidden="true" />
              Clear filters
            </Button>
          </div>
        </div>

        {rangeError ? (
          <p
            id="txn-range-error"
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {rangeError}
          </p>
        ) : null}
      </Card>

      <Card>
        <CardHeader
          title="Recorded transactions"
          description={headerDescription}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={refresh}
              disabled={isLoading || Boolean(rangeError)}
              title="Refresh transactions"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", isLoading && "animate-spin")}
                aria-hidden="true"
              />
              Refresh
            </Button>
          }
        />

        <div className="mt-4 border-t border-slate-100" aria-busy={isLoading}>
          {rangeError ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500 sm:px-6">
              Choose a valid date range to see recorded entries.
            </div>
          ) : isLoading ? (
            <div>
              <span className="sr-only" role="status">
                Loading transactions…
              </span>
              <div className="divide-y divide-slate-100" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="flex animate-pulse items-center gap-4 px-5 py-4 sm:px-6">
                    <div className="h-9 w-9 shrink-0 rounded-xl bg-slate-100" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/3 rounded bg-slate-100" />
                      <div className="h-2.5 w-1/5 rounded bg-slate-100" />
                    </div>
                    <div className="h-3 w-24 rounded bg-slate-100" />
                    <div className="hidden h-3 w-16 rounded bg-slate-100 sm:block" />
                  </div>
                ))}
              </div>
            </div>
          ) : listError ? (
            <div role="alert" className="flex flex-col items-center px-5 py-12 text-center sm:px-6">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <CircleAlert className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                Could not load transactions
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-slate-500">{listError}</p>
              <Button variant="secondary" onClick={refresh} className="mt-4">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          ) : data && data.items.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <caption className="sr-only">
                  Transactions recorded in the {workspace.name} workspace
                </caption>
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold sm:pl-6">
                      Date
                    </th>
                    <th scope="col" className="py-2.5 pr-4 font-semibold">
                      Description
                    </th>
                    <th scope="col" className="py-2.5 pr-4 font-semibold">
                      Category
                    </th>
                    <th scope="col" className="py-2.5 pr-4 font-semibold">
                      Type
                    </th>
                    <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                      Amount
                    </th>
                    <th scope="col" className="py-2.5 pl-1 pr-4 text-right font-semibold sm:pr-6">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((transaction) => (
                    <TransactionRow
                      key={transaction.id}
                      transaction={transaction}
                      onEdit={(item) => setEditor({ mode: "edit", transaction: item })}
                      onDelete={openDelete}
                      disabled={deleting}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center px-5 py-12 text-center sm:px-6">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <ReceiptText className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                {hasActiveFilters ? "No entries match these filters" : "No transactions yet"}
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
                {hasActiveFilters
                  ? "Try a different search, type, category or date range. Your recorded entries are unchanged."
                  : `Add your first income or expense in ${workspace.name} to see real totals and charts on your dashboard.`}
              </p>
              {hasActiveFilters ? (
                <Button variant="secondary" onClick={clearFilters} className="mt-4">
                  <FilterX className="h-4 w-4" aria-hidden="true" />
                  Clear filters
                </Button>
              ) : (
                <Button onClick={() => setEditor({ mode: "create" })} className="mt-4">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add transaction
                </Button>
              )}
            </div>
          )}
        </div>

        {!rangeError && !isLoading && !listError && data && data.total > 0 ? (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5 sm:flex-row sm:px-6">
            <p className="text-xs text-slate-500 tabular-nums">
              Page {data.page} of {totalPages} · {data.total} {data.total === 1 ? "entry" : "entries"}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                disabled={data.page <= 1}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((value) => Math.min(data.totalPages, value + 1))}
                disabled={data.page >= data.totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        Amounts are stored as whole paisa and totals are computed by the FinSathi backend. Figures
        reflect the transactions you record and are not bank-verified statements.
      </p>

      {editor ? (
        <TransactionFormModal
          key={editor.mode === "edit" ? editor.transaction.id : "create"}
          mode={editor.mode}
          transaction={editor.mode === "edit" ? editor.transaction : null}
          workspaces={workspaces}
          activeWorkspaceId={workspace.id}
          categories={categories}
          onClose={closeEditor}
          onSaved={handleSaved}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete transaction?"
        message={
          deleteTarget
            ? `Delete the ${deleteTarget.type} of ${formatPkr(deleteTarget.amountMinor)} (${transactionLabel(deleteTarget)})? It will be removed from your workspace and totals immediately. This cannot be undone.`
            : ""
        }
        confirmLabel="Delete transaction"
        busyLabel="Deleting…"
        busy={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={closeDelete}
      />
    </div>
  );
}
