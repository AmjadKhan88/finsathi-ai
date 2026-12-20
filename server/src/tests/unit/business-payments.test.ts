import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  workspace: vi.fn(), createInvoice: vi.fn(), updateInvoice: vi.fn(), findInvoice: vi.fn(),
  rollback: vi.fn(), createTransaction: vi.fn(), deleteTransaction: vi.fn(),
}));
vi.mock('../../services/workspace.service', () => ({ getOwnedWorkspace: mocks.workspace }));
vi.mock('../../models/Invoice', () => ({ Invoice: {
  create: mocks.createInvoice, findOneAndUpdate: mocks.updateInvoice,
  findOne: mocks.findInvoice, updateOne: mocks.rollback,
} }));
vi.mock('../../models/Transaction', () => ({ Transaction: {
  create: mocks.createTransaction, deleteOne: mocks.deleteTransaction,
} }));
import { recordInvoicePayment, reverseInvoicePayment } from '../../services/business.service';

const invoice = {
  _id: '657f1f77bcf86cd799439011', direction: 'receivable' as const, counterparty: 'Client',
  number: 'INV-1', issuedDate: '2026-12-01', dueDate: '2026-12-31', category: 'Sales',
  totalMinor: 100000, paidMinor: 25000,
  payments: [{ id: '657f1f77bcf86cd799439012', amountMinor: 25000, date: '2026-12-05' }],
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.workspace.mockResolvedValue({ type: 'business' });
  mocks.updateInvoice.mockResolvedValue(invoice);
});

describe('invoice payment tracking', () => {
  it('records a partial customer payment as income', async () => {
    const result = await recordInvoicePayment('user', 'workspace', invoice._id, { amountMinor: 25000, date: '2026-12-05' });
    expect(result.remainingMinor).toBe(75000);
    expect(mocks.createTransaction).toHaveBeenCalledWith(expect.objectContaining({
      type: 'income', amountMinor: 25000, category: 'Sales', invoiceId: invoice._id,
    }));
  });
  it('restores the invoice when recording its cash-flow entry fails', async () => {
    mocks.createTransaction.mockRejectedValue(new Error('write failed'));
    await expect(recordInvoicePayment('user', 'workspace', invoice._id, { amountMinor: 25000, date: '2026-12-05' }))
      .rejects.toThrow('write failed');
    expect(mocks.rollback).toHaveBeenCalledWith(expect.any(Object), expect.objectContaining({
      $inc: { paidMinor: -25000 },
    }));
  });
  it('reverses the linked payment entry', async () => {
    mocks.findInvoice.mockResolvedValue(invoice);
    await reverseInvoicePayment('user', 'workspace', invoice._id, invoice.payments[0]!.id);
    expect(mocks.deleteTransaction).toHaveBeenCalledWith({
      _id: invoice.payments[0]!.id, invoiceId: invoice._id, workspaceId: 'workspace',
    });
  });
});
