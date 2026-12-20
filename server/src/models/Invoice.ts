import { Schema, type Types } from 'mongoose';
import { defineModel } from './defineModel';

export interface InvoicePayment {
  id: string;
  amountMinor: number;
  date: string;
}
export interface InvoiceAttributes {
  workspaceId: Types.ObjectId;
  direction: 'receivable' | 'payable';
  counterparty: string;
  number: string;
  issuedDate: string;
  dueDate: string;
  category: string;
  totalMinor: number;
  paidMinor: number;
  payments: InvoicePayment[];
  createdAt: Date;
}

const paymentSchema = new Schema<InvoicePayment>({
  id: { type: String, required: true },
  amountMinor: { type: Number, required: true, min: 1 },
  date: { type: String, required: true },
}, { _id: false });

const invoiceSchema = new Schema<InvoiceAttributes>({
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
  direction: { type: String, enum: ['receivable', 'payable'], required: true },
  counterparty: { type: String, required: true, trim: true, maxlength: 120 },
  number: { type: String, required: true, trim: true, maxlength: 60 },
  issuedDate: { type: String, required: true },
  dueDate: { type: String, required: true },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  totalMinor: { type: Number, required: true, min: 1 },
  paidMinor: { type: Number, required: true, min: 0, default: 0 },
  payments: { type: [paymentSchema], default: [] },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });
invoiceSchema.index({ workspaceId: 1, dueDate: 1 });
export const Invoice = defineModel<InvoiceAttributes>('Invoice', invoiceSchema);
