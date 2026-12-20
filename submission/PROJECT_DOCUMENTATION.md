# FinSathi AI

## Project overview

FinSathi AI is a PKR-based financial workspace for Pakistani individuals, freelancers and small businesses. It brings recorded income, expenses, budgets, statement imports and business activity into one interface. An AI assistant explains recorded financial information in English or Urdu.

## Problem

People and small businesses often track income and expenses across spreadsheets and bank statements. Manual entry makes it difficult to understand spending, compare months and keep personal and business records separate.

## Solution

FinSathi AI organizes records into personal and business workspaces. Users can enter transactions or upload CSV and PDF statements, review extracted rows and confirm what to save. Dashboards and reports summarize recorded activity. The assistant calls backend financial tools and explains their results in everyday language.

## Main features

- Personal and business workspaces with transaction entry and filtering.
- CSV and PDF import previews, editable rows and possible duplicate flags.
- Monthly category budgets, progress and spending reports.
- Income, expenses, recorded net balance and savings-rate dashboard cards.
- Business invoices, customer and supplier payments, and cash-flow analytics.
- Gemini-powered financial chat with conversation history and visible tool results.
- CSV report downloads and responsive layouts.

## Technology stack

| Component | Technology |
| --- | --- |
| Interface | Next.js, React, TypeScript, Tailwind CSS |
| API | Node.js, Express, TypeScript |
| Data | MongoDB, Mongoose |
| Imports | Papa Parse, unpdf |
| AI | Google Gemini API and function calling |
| Charts and tests | Recharts, Vitest, Supertest |
| Hosting plan | Vercel, Render, MongoDB Atlas |

## Architecture

The Next.js interface sends requests to the Express API. The API reads and writes recorded data in MongoDB. For financial questions, the agent uses backend tools to calculate results and sends relevant results to Gemini for an explanation. The architecture diagram is provided as architecture.svg.

## Example workflow

1. Sign in and choose the Personal workspace.
2. Upload the fictional sample statement in Import Center.
3. Review the extracted transactions and confirm the selected rows.
4. Open Overview to see recorded totals for the relevant month.
5. Ask the AI Financial Agent to analyze spending.
6. Switch to the Business workspace and show cash flow and invoices.

## Scope and limitations

FinSathi AI uses entered or imported records. It does not connect to banks or move money. Recorded balance is net recorded cash flow and may differ from a bank balance. AI responses require a configured Gemini service and should be checked against the displayed results. Scanned statements may require AI extraction and may not parse successfully. Business finance is an MVP and does not provide full double-entry accounting.

## Verification and readiness

Frontend and backend builds, TypeScript and lint checks passed. Selected financial and import unit checks passed. A local temporary MongoDB and API accepted the fictional demo seed and returned a connected health check. Selected database-backed functional tests passed, while one PDF temporary-file cleanup assertion failed on two runs. Live Gemini function calling and visual device testing remain unverified. Resolve outstanding checks before presenting the affected workflow publicly.

## Team

Project lead and solo developer — Amjad Ullah.

The screenshot requires teams of 4–6 including the leader. Confirm eligibility with the organizer or join a team before submitting.
