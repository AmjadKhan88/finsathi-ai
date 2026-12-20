import { Router } from 'express';
import Papa from 'papaparse';
import { z } from 'zod';
import { requireAuth } from '../middleware/requireAuth';
import { requireDatabase } from '../middleware/requireDatabase';
import { validate } from '../middleware/validate';
import { createBudget, getBudgetProgress, updateBudget } from '../services/finance/budget.service';
import { getMonthlyReport } from '../services/finance/report.service';
import { generateInsightCommentary } from '../services/ai/insights.service';
import { createInvoice, listInvoices, recordInvoicePayment, reverseInvoicePayment } from '../services/business.service';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { isIsoDate, isMonthKey } from '../utils/dates';
import { parseAmountToMinor } from '../utils/money';

const id = z.string().regex(/^[a-f\d]{24}$/i);
const month = z.string().refine(isMonthKey, 'Use a valid YYYY-MM month.');
const date = z.string().refine(isIsoDate, 'Use a valid YYYY-MM-DD date.');
const category = z.string().trim().min(1).max(60);
const amount = z.union([z.string(), z.number()]).transform((value, ctx) => {
  const parsed = parseAmountToMinor(String(value));
  if (!parsed.ok) {
    ctx.addIssue({ code: 'custom', message: parsed.error });
    return z.NEVER;
  }
  return parsed.value;
});
const periodQuery = z.object({ workspaceId: id, month }).strict();
const workspaceQuery = z.object({ workspaceId: id }).strict();
const params = z.object({ id });

export const analyticsRouter = Router();
analyticsRouter.use(requireDatabase, requireAuth);
function userId(req: { auth?: { userId: string } }) {
  if (!req.auth?.userId) throw AppError.unauthorized();
  return req.auth.userId;
}

analyticsRouter.get('/report', validate({ query: periodQuery }), asyncHandler(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof periodQuery>;
  sendSuccess(res, await getMonthlyReport(userId(req), q.workspaceId, q.month));
}));
analyticsRouter.post('/insights', validate({ body: periodQuery }), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof periodQuery>;
  sendSuccess(res, await generateInsightCommentary(userId(req), b.workspaceId, b.month));
}));
analyticsRouter.get('/report.csv', validate({ query: periodQuery }), asyncHandler(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof periodQuery>;
  const report = await getMonthlyReport(userId(req), q.workspaceId, q.month);
  const rows = [
    ['Section', 'Period', 'Category', 'Income PKR', 'Expenses PKR', 'Net PKR'],
    ...report.comparison.map(m => ['Monthly cash flow', m.month, '', m.incomeMinor / 100, m.expensesMinor / 100, m.balanceMinor / 100]),
    ...report.breakdown.categories.map(c => ['Expense category', q.month, c.category, '', c.amountMinor / 100, '']),
    ...report.revenueBreakdown.categories.map(c => ['Income category', q.month, c.category, c.amountMinor / 100, '', '']),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="financial-report-' + q.month + '.csv"');
  res.send(Papa.unparse(rows));
}));

analyticsRouter.get('/budgets', validate({ query: periodQuery }), asyncHandler(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof periodQuery>;
  sendSuccess(res, { budgets: await getBudgetProgress(userId(req), q.workspaceId, q.month) });
}));
const budgetBody = z.object({ workspaceId: id, category, month, amount }).strict();
analyticsRouter.post('/budgets', validate({ body: budgetBody }), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof budgetBody>;
  sendSuccess(res, { budgets: await createBudget(userId(req), b.workspaceId,
    { category: b.category, month: b.month, limitMinor: b.amount }) }, 201);
}));
const updateBudgetBody = z.object({ workspaceId: id, amount }).strict();
analyticsRouter.patch('/budgets/:id', validate({ params, body: updateBudgetBody }), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof updateBudgetBody>;
  sendSuccess(res, { budgets: await updateBudget(userId(req), b.workspaceId, String(req.params.id), b.amount) });
}));

const invoiceBody = z.object({
  workspaceId: id, direction: z.enum(['receivable', 'payable']), counterparty: z.string().trim().min(1).max(120),
  number: z.string().trim().min(1).max(60), issuedDate: date, dueDate: date, category, amount,
}).strict();
analyticsRouter.get('/invoices', validate({ query: workspaceQuery }), asyncHandler(async (req, res) => {
  const q = req.query as unknown as z.infer<typeof workspaceQuery>;
  sendSuccess(res, await listInvoices(userId(req), q.workspaceId));
}));
analyticsRouter.post('/invoices', validate({ body: invoiceBody }), asyncHandler(async (req, res) => {
  const { workspaceId, amount, ...input } = req.body as z.infer<typeof invoiceBody>;
  sendSuccess(res, { invoice: await createInvoice(userId(req), workspaceId, { ...input, totalMinor: amount }) }, 201);
}));
const paymentBody = z.object({ workspaceId: id, amount, date }).strict();
analyticsRouter.post('/invoices/:id/payments', validate({ params, body: paymentBody }), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof paymentBody>;
  sendSuccess(res, { invoice: await recordInvoicePayment(userId(req), b.workspaceId, String(req.params.id),
    { amountMinor: b.amount, date: b.date }) });
}));
analyticsRouter.post('/invoices/:id/payments/:paymentId/reverse',
  validate({ params: z.object({ id, paymentId: id }), body: workspaceQuery }),
  asyncHandler(async (req, res) => {
    const b = req.body as z.infer<typeof workspaceQuery>;
    sendSuccess(res, { invoice: await reverseInvoicePayment(userId(req), b.workspaceId,
      String(req.params.id), String(req.params.paymentId)) });
  }));
