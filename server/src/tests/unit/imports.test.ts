import { describe, expect, it } from 'vitest';
import { validateAiExtractionOutput } from '../../services/imports/aiExtractor';
import { parseCsvBuffer } from '../../services/imports/csvParser';
import { computeTransactionFingerprint } from '../../services/imports/dedupe';
import {
  detectCsvColumnMapping,
  normalizeCsvRow,
  parseStatementDate,
} from '../../services/imports/normalize';
import { redactSensitiveStatementText } from '../../services/imports/redaction';

describe('CSV column detection', () => {
  it('detects Date,Description,Debit,Credit format', () => {
    const mapping = detectCsvColumnMapping(['Date', 'Description', 'Debit', 'Credit']);
    expect(mapping).toMatchObject({
      dateColumn: 'Date',
      descriptionColumn: 'Description',
      debitColumn: 'Debit',
      creditColumn: 'Credit',
      amountColumn: null,
    });
  });

  it('detects Date,Description,Amount,Type format', () => {
    const mapping = detectCsvColumnMapping(['Date', 'Description', 'Amount', 'Type']);
    expect(mapping).toMatchObject({
      dateColumn: 'Date',
      descriptionColumn: 'Description',
      amountColumn: 'Amount',
      typeColumn: 'Type',
      debitColumn: null,
      creditColumn: null,
    });
  });

  it('detects Transaction Date,Details,Withdrawal,Deposit format', () => {
    const mapping = detectCsvColumnMapping([
      'Transaction Date',
      'Details',
      'Withdrawal',
      'Deposit',
      'Ref No',
    ]);
    expect(mapping).toMatchObject({
      dateColumn: 'Transaction Date',
      descriptionColumn: 'Details',
      debitColumn: 'Withdrawal',
      creditColumn: 'Deposit',
      referenceColumn: 'Ref No',
    });
  });

  it('returns null for unrecognized column headers', () => {
    expect(detectCsvColumnMapping(['ColA', 'ColB', 'ColC'])).toBeNull();
  });
});

describe('statement date and row normalization', () => {
  it('parses ISO, DD/MM/YYYY, MM/DD/YYYY, and named-month dates', () => {
    expect(parseStatementDate('2026-12-01')).toBe('2026-12-01');
    expect(parseStatementDate('25/12/2026')).toBe('2026-12-25');
    expect(parseStatementDate('12/25/2026', 'MM/DD/YYYY')).toBe('2026-12-25');
    expect(parseStatementDate('01-Dec-2026')).toBe('2026-12-01');
    expect(parseStatementDate('2026-12-05 14:30:00')).toBe('2026-12-05');
    expect(parseStatementDate('2026-02-30')).toBeNull();
    expect(parseStatementDate('not-a-date')).toBeNull();
  });

  it('normalizes debit/credit and signed amount CSV rows using integer paisa', () => {
    const debitCreditMapping = detectCsvColumnMapping(['Date', 'Description', 'Debit', 'Credit'])!;
    const expenseRow = normalizeCsvRow(
      { Date: '01/12/2026', Description: 'Imtiaz Super Market', Debit: '1,250.50', Credit: '' },
      1,
      debitCreditMapping,
    );
    expect(expenseRow).toMatchObject({
      status: 'ready',
      type: 'expense',
      amountMinor: 125_050,
      date: '2026-12-01',
      category: 'Groceries',
      selected: true,
    });

    const incomeRow = normalizeCsvRow(
      { Date: '2026-12-02', Description: 'Monthly Salary', Debit: '0', Credit: '250000' },
      2,
      debitCreditMapping,
    );
    expect(incomeRow).toMatchObject({
      status: 'ready',
      type: 'income',
      amountMinor: 25_000_000,
      date: '2026-12-02',
      category: 'Salary',
      selected: true,
    });

    const invalidRow = normalizeCsvRow(
      { Date: '2026-02-30', Description: '', Debit: 'abc', Credit: '' },
      3,
      debitCreditMapping,
    );
    expect(invalidRow.status).toBe('invalid');
    expect(invalidRow.selected).toBe(false);
    expect(invalidRow.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects empty or binary CSV buffers', () => {
    expect(() => parseCsvBuffer(Buffer.from(''))).toThrow();
    expect(() => parseCsvBuffer(Buffer.from([0x00, 0x01, 0x02]))).toThrow();
  });
});

describe('sensitive statement redaction', () => {
  it('strips IBANs, CNICs, card numbers, account numbers, and PIN/OTP/password lines', () => {
    const raw = [
      'Account No: 012345678901',
      'IBAN: PK36SCBL0000001123456702',
      'CNIC: 42101-1234567-1',
      'Card: 4532 1234 5678 9012',
      'OTP: 482910',
      'ATM PIN: 9911',
      '2026-12-01  Grocery purchase  2500.00',
    ].join('\n');

    const redacted = redactSensitiveStatementText(raw);
    expect(redacted).not.toContain('PK36SCBL0000001123456702');
    expect(redacted).not.toContain('42101-1234567-1');
    expect(redacted).not.toContain('4532 1234 5678 9012');
    expect(redacted).not.toContain('482910');
    expect(redacted).not.toContain('9911');
    expect(redacted).not.toContain('012345678901');
    expect(redacted).toContain('Grocery purchase');
  });
});

describe('AI extraction Zod validation', () => {
  it('accepts valid JSON matching the expected transaction schema', () => {
    const rows = validateAiExtractionOutput(
      JSON.stringify({
        transactions: [
          {
            date: '2026-12-01',
            description: 'Grocery purchase',
            amount: 2500,
            type: 'expense',
            reference: null,
          },
          {
            date: '2026-12-05',
            description: 'Client retainer',
            amount: '45000.50',
            type: 'income',
            reference: 'REF-1001',
          },
        ],
      }),
    );

    expect(rows).toEqual([
      {
        date: '2026-12-01',
        description: 'Grocery purchase',
        amountMinor: 250_000,
        type: 'expense',
        reference: null,
      },
      {
        date: '2026-12-05',
        description: 'Client retainer',
        amountMinor: 4_500_050,
        type: 'income',
        reference: 'REF-1001',
      },
    ]);
  });

  it.each([
    ['malformed JSON', '{bad json'],
    ['empty output', '   '],
    ['missing transactions key', JSON.stringify({ items: [] })],
    [
      'invalid date',
      JSON.stringify({
        transactions: [
          { date: '2026-02-30', description: 'Test', amount: 100, type: 'expense', reference: null },
        ],
      }),
    ],
    [
      'negative amount',
      JSON.stringify({
        transactions: [
          { date: '2026-12-01', description: 'Test', amount: -100, type: 'expense', reference: null },
        ],
      }),
    ],
    [
      'zero amount',
      JSON.stringify({
        transactions: [
          { date: '2026-12-01', description: 'Test', amount: 0, type: 'expense', reference: null },
        ],
      }),
    ],
    [
      'unsupported type',
      JSON.stringify({
        transactions: [
          { date: '2026-12-01', description: 'Test', amount: 100, type: 'transfer', reference: null },
        ],
      }),
    ],
    [
      'unexpected extra field',
      JSON.stringify({
        transactions: [
          {
            date: '2026-12-01',
            description: 'Test',
            amount: 100,
            type: 'expense',
            reference: null,
            workspaceId: 'hack',
          },
        ],
      }),
    ],
  ])('rejects invalid AI output: %s', (_label, payload) => {
    expect(() => validateAiExtractionOutput(payload)).toThrow();
  });
});

describe('duplicate fingerprint computation', () => {
  it('normalizes punctuation and casing consistently', () => {
    const fp1 = computeTransactionFingerprint({
      workspaceId: '657f1f77bcf86cd799439011',
      type: 'expense',
      date: '2026-12-01',
      amountMinor: 250_000,
      description: '  Grocery Purchase!! ',
    });
    const fp2 = computeTransactionFingerprint({
      workspaceId: '657f1f77bcf86cd799439011',
      type: 'expense',
      date: '2026-12-01',
      amountMinor: 250_000,
      description: 'grocery   purchase',
    });
    expect(fp1).toBe(fp2);
  });
});
