/** Shared client-side contracts mirrored from the FinSathi AI backend. */

export type TransactionType = "income" | "expense";
export type TransactionSource = "manual" | "csv" | "pdf";
export type WorkspaceType = "personal" | "business";
export type WorkspaceCurrency = "PKR";

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  type: WorkspaceType;
  currency: WorkspaceCurrency;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionPayload {
  user: User;
  accessToken: string;
  defaultWorkspaceId: string | null;
}

export interface Transaction {
  id: string;
  workspaceId: string;
  type: TransactionType;
  /** Integer paisa — the backend's source of truth. */
  amountMinor: number;
  /** Exact decimal PKR string, e.g. "1250.50". */
  amount: string;
  category: string;
  description: string;
  /** Calendar date in `YYYY-MM-DD` format. */
  date: string;
  source: TransactionSource;
  importId: string | null;
  reference?: string | null;
  createdAt: string;
}

export interface CreateTransactionInput {
  workspaceId?: string;
  type: TransactionType;
  /** Decimal PKR string such as "1250.50"; parsed to integer paisa by the backend. */
  amount: string;
  category: string;
  description?: string;
  date: string;
}

export interface UpdateTransactionInput {
  type?: TransactionType;
  amount?: string;
  category?: string;
  description?: string;
  date?: string;
}

export interface TransactionListParams {
  workspaceId?: string;
  type?: TransactionType;
  category?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface TransactionListResult {
  items: Transaction[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TransactionCategoryUsage {
  category: string;
  incomeCount: number;
  expenseCount: number;
  totalCount: number;
}

export interface DateRange {
  from: string | null;
  to: string | null;
}

export interface FinanceQuery {
  workspaceId?: string;
  from?: string;
  to?: string;
}

export interface FinancialSummary {
  workspaceId: string;
  range: DateRange;
  incomeMinor: number;
  expensesMinor: number;
  balanceMinor: number;
  /** (Income − Expenses) / Income × 100 rounded to 1 decimal; null when income is zero. */
  savingsRatePct: number | null;
  incomeCount: number;
  expenseCount: number;
  transactionCount: number;
}

export interface MonthlyAmount {
  month: string;
  amountMinor: number;
  transactionCount: number;
}

export interface MonthlyComparisonPoint {
  month: string;
  incomeMinor: number;
  expensesMinor: number;
  balanceMinor: number;
  savingsRatePct: number | null;
  incomeCount: number;
  expenseCount: number;
}

export interface CategoryBreakdownItem {
  category: string;
  amountMinor: number;
  transactionCount: number;
  sharePct: number;
}

export interface CategoryBreakdown {
  workspaceId: string;
  range: DateRange;
  type: TransactionType;
  totalMinor: number;
  categories: CategoryBreakdownItem[];
}

export type ImportFileType = "csv" | "pdf";

export type ImportStatus =
  | "pending"
  | "awaiting_mapping"
  | "processing"
  | "needs_review"
  | "confirming"
  | "completed"
  | "cancelled"
  | "failed";

export type ImportRowStatus =
  | "ready"
  | "invalid"
  | "duplicate"
  | "possible_duplicate"
  | "imported"
  | "skipped";

export type ImportDateFormat = "auto" | "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY";

export type ImportExtractionMethod =
  | "csv_auto"
  | "csv_mapped"
  | "pdf_deterministic"
  | "pdf_gemini_text"
  | "pdf_gemini_vision";

export interface ImportColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string | null;
  debitColumn?: string | null;
  creditColumn?: string | null;
  typeColumn?: string | null;
  categoryColumn?: string | null;
  referenceColumn?: string | null;
  dateFormat: ImportDateFormat;
}

export interface ImportRow {
  rowId: string;
  rowNumber: number;
  date: string;
  type: TransactionType | null;
  amountMinor: number | null;
  amount: string | null;
  category: string;
  description: string;
  reference: string | null;
  status: ImportRowStatus;
  selected: boolean;
  duplicateOfTransactionId: string | null;
  duplicateOfRowId: string | null;
  duplicateReason: string | null;
  errors: string[];
}

export interface ImportSummary {
  id: string;
  workspaceId: string;
  fileName: string;
  fileType: ImportFileType;
  status: ImportStatus;
  extractionMethod: ImportExtractionMethod | null;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  importedRows: number;
  skippedRows: number;
  errorMessage: string | null;
  confirmedAt: string | null;
  createdAt: string;
}

export interface ImportDetail extends ImportSummary {
  headers: string[];
  sampleRows: Record<string, string>[];
  columnMapping: ImportColumnMapping | null;
  rows: ImportRow[];
}

export interface ImportListResult {
  items: ImportSummary[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UpdateImportRowInput {
  date?: string;
  type?: TransactionType;
  amount?: string;
  category?: string;
  description?: string;
  reference?: string | null;
  selected?: boolean;
}
