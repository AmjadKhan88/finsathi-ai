# FinSathi AI

FinSathi AI is a PKR-based personal and small-business finance application. It records transactions, imports statements for review, calculates reports and budgets, and offers a Gemini-powered financial assistant in English and Urdu.

There is no bank connection or money movement. Recorded balances are not verified bank balances. Use fictional data for demonstrations.

## Project structure

```text
client/                 Next.js application and responsive interface
server/                 Express API, financial services and tests
server/scripts/         Fictional demo seed and its orchestration test
demo-data/              Fictional statement for the demonstration
DEPLOYMENT.md           Manual Vercel, Render and Atlas deployment guide
PROJECT_PLAN.md         Implementation status and historical plan
```

## Local setup

Install Node.js 22 or newer and have a MongoDB instance available. From the repository root, install each application independently.

```powershell
Set-Location server
npm ci
Copy-Item .env.example .env
```

Populate the required values in `server/.env` using the template and your own service credentials. Start the API with `npm run dev`. In a second terminal, from the repository root, run the following.

```powershell
Set-Location client
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000. The default API address is http://localhost:5000/api and its health endpoint is http://localhost:5000/api/health. See [DEPLOYMENT.md](./DEPLOYMENT.md) for hosted setup and environment variables.

## Features

- Account registration, sign-in and personal/business workspace selection.
- Transaction entry, editing, filtering and deletion.
- CSV and text-PDF import with mapping, editable preview, duplicate flags and explicit confirmation. Optional Gemini extraction supports some scanned PDFs.
- Monthly budgets, cash-flow reports, category breakdowns, CSV exports, business invoices and payment tracking.
- Gemini function calling over read-only financial tools with conversation history and English/Urdu responses.
- Responsive navigation, dashboard cards, charts, import center and chat.

## API overview

All paths below are relative to `/api`.

| Area | Endpoints |
| --- | --- |
| Health | `GET /health` |
| Accounts | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Workspaces | `GET, POST /workspaces`, `GET, PUT /workspaces/:id` |
| Transactions | `GET, POST /transactions`, `GET, PUT, DELETE /transactions/:id`, `GET /transactions/categories` |
| Calculations | `GET /finance/summary`, `/monthly-income`, `/monthly-expenses`, `/balance`, `/category-breakdown`, `/monthly-comparison`, `/savings-rate`, `/cash-flow` under `/finance` |
| Imports | `POST /imports/csv`, `POST /imports/pdf`, `GET /imports`, `GET /imports/:id`, `POST /imports/:id/mapping`, `PATCH /imports/:id/rows/:rowId`, `POST /imports/:id/confirm` or `/cancel` |
| Reports and budgets | `GET /analytics/report`, `GET /analytics/report.csv`, `POST /analytics/insights`, `GET, POST /analytics/budgets`, `PATCH /analytics/budgets/:id` |
| Business | `GET, POST /analytics/invoices`, `POST /analytics/invoices/:id/payments`, `POST /analytics/invoices/:id/payments/:paymentId/reverse` |
| Assistant | `POST /ai/chat`, `GET /ai/conversations`, `GET /ai/conversations/:id` |

## Verification

Run `npm run typecheck`, `npm run lint` and `npm run build` in each application directory. In `client`, run `npm run test:responsive` after building to check emitted breakpoint rules. This checks CSS contracts and does not replace a device review.

The server uses Vitest. Database-backed integration suites require a reachable test MongoDB instance. See `server/src/tests/` for individual suites. The live Gemini test is opt-in and can incur usage charges. The demo seed orchestration test runs with `node --test scripts/seed-demo.test.mjs` from `server`.

For the recorded Phase 9 results and remaining checks, see [PROJECT_PLAN.md](./PROJECT_PLAN.md).

## Demo

Follow the seed and walkthrough instructions in [DEPLOYMENT.md](./DEPLOYMENT.md). The seed creates a new account in the configured environment. It was verified against a temporary local database, which was removed afterward. No persistent demo account was created.
