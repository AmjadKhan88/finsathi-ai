import 'dotenv/config';
import process from 'node:process';
import { log } from 'node:console';

// Creates a new fictional account through the public API. Existing accounts
// are left untouched. Run against a dedicated demonstration environment.
const base = process.env.DEMO_API_URL ?? 'http://localhost:5000/api';
const email = process.env.DEMO_USER_EMAIL ?? 'demo@finsathi.app';
const password = process.env.DEMO_USER_PASSWORD;
if (!password) throw new Error('Set DEMO_USER_PASSWORD before running the demo seed.');

let token;
async function post(path, body) {
  const response = await globalThis.fetch(`${base.replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(`Demo seed stopped at ${path} (HTTP ${response.status}). Existing records were left in place.`);
  }
  return result.data;
}

const session = await post('/auth/register', { name: 'FinSathi Demo', email, password });
token = session.accessToken;
const personal = session.defaultWorkspaceId;
const { workspace: business } = await post('/workspaces', { name: 'Demo Studio', type: 'business' });
const now = new Date();
const monthKey = date => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit',
}).format(date);
// Use UTC noon on the first of each month to keep month keys stable.
const current = monthKey(now);
const [year, month] = current.split('-').map(Number);
if (!year || !month) throw new Error('Could not determine the current month.');
for (let offset = 2; offset >= 0; offset--) {
  const date = new Date(Date.UTC(year, month - 1 - offset, 1, 12));
  const key = monthKey(date);
  for (const [workspaceId, type, amount, category, description, day] of [
    [personal, 'income', '85000', 'Salary', 'Fictional salary', '01'],
    [personal, 'expense', '24000', 'Rent', 'Fictional apartment rent', '03'],
    [personal, 'expense', '8500', 'Groceries', 'Fictional market', '06'],
    [personal, 'expense', '4200', 'Transport', 'Fictional commute', '09'],
    [business.id, 'income', '120000', 'Client services', 'Fictional design project', '02'],
    [business.id, 'expense', '18000', 'Software', 'Fictional subscriptions', '05'],
    [business.id, 'expense', '32000', 'Contractors', 'Fictional contractor payment', '08'],
  ]) {
    await post('/transactions', { workspaceId, type, amount, category, description, date: `${key}-${day}` });
  }
}
await post('/analytics/budgets', { workspaceId: personal, month: current, category: 'Groceries', amount: '12000' });
await post('/analytics/budgets', { workspaceId: business.id, month: current, category: 'Software', amount: '25000' });
log(`Fictional demo created for ${email}. Personal and business workspaces are ready.`);
