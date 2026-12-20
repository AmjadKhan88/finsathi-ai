# FinSathi AI
## Product Requirements Document

Product lead — Amjad Ullah  
Version 1.0 | Hackathon MVP | 20 December 2026

### Product summary
FinSathi AI is a PKR-based financial workspace for Pakistani individuals, freelancers and small businesses. It combines transaction records, statement imports, budgets, reports and a conversational financial assistant.

### Problem statement
Financial records are often spread across statements and spreadsheets. Manual entry and inconsistent categories make it difficult to understand spending, compare months and separate personal activity from business activity.

### Product vision
Help people turn recorded financial activity into a clear, actionable view of their income, expenses and cash flow.

### Goals
- Reduce manual entry through reviewed CSV and PDF imports.
- Make monthly spending and budget progress understandable at a glance.
- Let users ask questions about recorded finances in English or Urdu.
- Support separate personal and business workflows in one application.

### Primary users
- Individuals who want to review spending and monthly budgets.
- Freelancers who manage client income alongside personal expenses.
- Small-business owners who track invoices, payments and cash flow.

<!-- pagebreak -->
# Scope and user journeys
## MVP experience

### In scope
- Account registration, sign-in and workspace selection.
- Manual transaction entry, editing, filtering and deletion.
- CSV and PDF statement review with editable rows and duplicate indicators.
- Monthly budgets, financial summaries, category breakdowns and CSV reports.
- Business invoices, customer and supplier payments, and cash-flow views.
- Gemini-assisted financial explanations and conversation history.

### Out of scope
- Direct bank connections, transfers or payments.
- Verified bank balances, investment execution and guaranteed returns.
- Full double-entry accounting and automated tax filing.

### Journey A — Personal spending
The user signs in, selects Personal, uploads a statement and reviews extracted rows. After confirmation, Overview reflects the saved records for the selected month. The user checks a category budget and asks the assistant about spending.

### Journey B — Business finance
The user selects Business, reviews income and expenses, creates an invoice and records a payment. The business dashboard and reports reflect the recorded activity.

### Journey C — Financial questions
The user asks a question in English or Urdu. The assistant requests relevant financial tool results when data is needed, then explains the results. If records or AI service access are unavailable, the interface communicates the limitation.

<!-- pagebreak -->
# Functional requirements
## Priority P0 — Core financial workflow

### FR-01 | Accounts and workspaces
Users can register, sign in and select a personal or business workspace. Acceptance: switching workspaces updates the displayed records and reports for the selected workspace.

### FR-02 | Transactions
Users can create, view, edit, filter and delete income and expense records in PKR. Acceptance: a saved change appears in the selected workspace and is reflected in subsequent summaries.

### FR-03 | Statement imports
Users can upload supported CSV or PDF statements, review extracted rows, edit values and confirm selected records. Acceptance: preview appears before records are saved; invalid rows and possible duplicates are visible for review.

### FR-04 | Dashboard
Overview displays recorded income, expenses, net balance and savings rate for the selected month. Acceptance: totals agree with the underlying recorded transactions. When income is zero, savings rate is shown as unavailable.

### FR-05 | Budgets and reports
Users can set monthly category limits, view spending progress and download a CSV report. Acceptance: category spending and remaining budget match the selected month and workspace.

<!-- pagebreak -->
# Functional requirements
## Priority P0 — Assistant and business

### FR-06 | Financial assistant
Users can ask about recorded spending, budgets, affordability and savings. Acceptance: data-dependent answers use backend financial tool results, identify missing records and distinguish recorded balance from verified bank funds.

### FR-07 | Conversation history
Users can start a conversation, revisit history and view available tool activity. Acceptance: the interface shows tool activity only when the backend reports a tool call.

### FR-08 | Business finance
Users can track invoices and customer or supplier payments in a business workspace. Acceptance: recorded payments update invoice progress and appear in the relevant cash-flow records.

### FR-09 | Responsive experience
The interface provides navigation, readable tables and clear loading, empty and error states across screen sizes. Acceptance: key workflows remain usable on desktop, tablet and mobile layouts.

## Priority P1 — Enhanced extraction
Optional AI-assisted PDF extraction can help with statements that deterministic parsing cannot interpret. Acceptance: extracted rows remain reviewable before confirmation, and unsupported files receive a meaningful message.

<!-- pagebreak -->
# Quality and delivery
## Product rules

### Financial accuracy
Store and calculate monetary values in integer paisa. Net balance equals recorded income minus recorded expenses. Savings rate is net balance divided by income when income is positive. Display the selected reporting period with totals.

### Data and language
Personal and business views must remain distinct. The assistant should explain figures in English or Urdu and avoid inventing financial records. Users must confirm imported rows before they appear in the ledger.

### Reliability and usability
Show useful messages for invalid files, missing data and unavailable services. Keep the primary actions discoverable and forms readable on smaller screens. Record and display the origin of imported transactions where available.

### Proposed success measures
These are proposed evaluation measures for a future pilot. No production measurement is claimed.
- Import completion rate — confirmed imports divided by started imports.
- Time to first insight — elapsed time from first sign-in to viewing a populated dashboard.
- Answer grounding — share of sampled data-dependent answers supported by displayed tool results.
- Task completion — users able to import a statement, inspect a budget and switch workspaces during a moderated demo.

### Delivery status and dependencies
The MVP includes the application, API and demo materials. MongoDB is required for persistent records and Gemini configuration is required for live AI. Builds and selected functional tests passed locally. Live Gemini and device inspection remain unverified. A PDF cleanup assertion failed in local integration testing and remains open.

### Ownership
Amjad Ullah — Solo developer and project lead.
