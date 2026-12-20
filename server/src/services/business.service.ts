import { Types } from 'mongoose';
import { Invoice, type InvoiceAttributes } from '../models/Invoice';
import { Transaction } from '../models/Transaction';
import { AppError } from '../utils/AppError';
import { todayKarachi } from '../utils/dates';
import { getOwnedWorkspace } from './workspace.service';

async function businessWorkspace(userId: string, workspaceId: string) {
  const workspace = await getOwnedWorkspace(userId, workspaceId);
  if (workspace.type !== 'business') throw AppError.badRequest('Select a business workspace.');
  return workspace;
}

function invoiceView(invoice: InvoiceAttributes & { _id: unknown }) {
  const remainingMinor = invoice.totalMinor - invoice.paidMinor;
  const status = remainingMinor === 0 ? 'paid' : invoice.dueDate < todayKarachi() ? 'overdue'
    : invoice.paidMinor > 0 ? 'partial' : 'open';
  return { id: String(invoice._id), direction: invoice.direction, counterparty: invoice.counterparty,
    number: invoice.number, issuedDate: invoice.issuedDate, dueDate: invoice.dueDate, category: invoice.category,
    totalMinor: invoice.totalMinor, paidMinor: invoice.paidMinor, remainingMinor, status, payments: invoice.payments };
}

export interface NewInvoice {
  direction: 'receivable' | 'payable';
  counterparty: string;
  number: string;
  issuedDate: string;
  dueDate: string;
  category: string;
  totalMinor: number;
}

export async function listInvoices(userId: string, workspaceId: string) {
  await businessWorkspace(userId, workspaceId);
  const invoices = await Invoice.find({ workspaceId }).sort({ dueDate: 1, _id: 1 }).lean();
  const items = invoices.map(invoiceView);
  return { invoices: items,
    receivableMinor: items.filter(i => i.direction === 'receivable').reduce((sum, i) => sum + i.remainingMinor, 0),
    payableMinor: items.filter(i => i.direction === 'payable').reduce((sum, i) => sum + i.remainingMinor, 0) };
}

export async function createInvoice(userId: string, workspaceId: string, input: NewInvoice) {
  await businessWorkspace(userId, workspaceId);
  if (input.dueDate < input.issuedDate) throw AppError.badRequest('Due date must be on or after the issue date.');
  const invoice = await Invoice.create({ workspaceId, ...input });
  return invoiceView(invoice);
}

/** Record a payment and its corresponding cash-flow transaction. */
export async function recordInvoicePayment(userId: string, workspaceId: string, invoiceId: string,
  input: { amountMinor: number; date: string }) {
  await businessWorkspace(userId, workspaceId);
  const transactionId = new Types.ObjectId();
  const paymentId = String(transactionId);
  const invoice = await Invoice.findOneAndUpdate({
    _id: invoiceId, workspaceId,
    $expr: { $lte: [{ $add: ['$paidMinor', input.amountMinor] }, '$totalMinor'] },
  }, { $inc: { paidMinor: input.amountMinor },
    $push: { payments: { id: paymentId, ...input } } }, { new: true });
  if (!invoice) throw AppError.conflict('Invoice not found or payment exceeds the outstanding amount.');
  try {
    await Transaction.create({ _id: transactionId, userId, workspaceId, invoiceId,
      type: invoice.direction === 'receivable' ? 'income' : 'expense',
      amountMinor: input.amountMinor, date: input.date, category: invoice.category,
      description: (invoice.direction === 'receivable' ? 'Customer payment: ' : 'Supplier payment: ') +
        invoice.counterparty + ' · ' + invoice.number, source: 'manual' });
  } catch (error) {
    await Invoice.updateOne({ _id: invoiceId, workspaceId, 'payments.id': paymentId }, {
      $inc: { paidMinor: -input.amountMinor }, $pull: { payments: { id: paymentId } },
    });
    throw error;
  }
  return invoiceView(invoice);
}

/** Reverse a recorded invoice payment and remove its linked cash-flow entry. */
export async function reverseInvoicePayment(userId: string, workspaceId: string, invoiceId: string, paymentId: string) {
  await businessWorkspace(userId, workspaceId);
  const existing = await Invoice.findOne({ _id: invoiceId, workspaceId });
  const payment = existing?.payments.find(p => p.id === paymentId);
  if (!existing || !payment) throw AppError.notFound('Payment not found.');
  const invoice = await Invoice.findOneAndUpdate({ _id: invoiceId, workspaceId, 'payments.id': paymentId }, {
    $inc: { paidMinor: -payment.amountMinor }, $pull: { payments: { id: paymentId } },
  }, { new: true });
  if (!invoice) throw AppError.conflict('Payment was already reversed.');
  try {
    await Transaction.deleteOne({ _id: paymentId, invoiceId, workspaceId });
  } catch (error) {
    await Invoice.updateOne({ _id: invoiceId, workspaceId }, {
      $inc: { paidMinor: payment.amountMinor }, $push: { payments: {
        id: payment.id, amountMinor: payment.amountMinor, date: payment.date,
      } },
    });
    throw error;
  }
  return invoiceView(invoice);
}
