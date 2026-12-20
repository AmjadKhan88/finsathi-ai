import { describe, expect, it } from 'vitest';
import { parseCsvBuffer } from '../../services/imports/csvParser';
import { detectCsvColumnMapping, normalizeCsvRow } from '../../services/imports/normalize';
import { extractPdfContent, parsePdfStatementDeterministic } from '../../services/imports/pdfParser';

function statementPdf(): Buffer {
  const stream = [
    'BT /F1 10 Tf 40 740 Td (Date Description Amount) Tj ET',
    'BT /F1 10 Tf 40 724 Td (2026-12-01 Grocery purchase 2500.00) Tj ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
  });
  const xref = Buffer.byteLength(pdf);
  pdf += 'xref\n0 6\n0000000000 65535 f \n';
  offsets.slice(1).forEach((offset) => {
    pdf += String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  pdf += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(pdf);
}

describe('statement import formats', () => {
  it('extracts a text-based PDF statement', async () => {
    const extracted = await extractPdfContent(statementPdf());
    expect(extracted.totalPages).toBe(1);
    expect(parsePdfStatementDeterministic(extracted.pagesText)).toMatchObject([
      { date: '2026-12-01', description: 'Grocery purchase', amountMinor: 250000, type: 'expense' },
    ]);
  });

  it('reports an unreadable PDF', async () => {
    await expect(extractPdfContent(Buffer.from('%PDF-1.4\nbroken'))).rejects.toThrow();
  });

  it('maps reordered columns and quoted amounts', () => {
    const csv = parseCsvBuffer(Buffer.from(
      'Deposit,Details,Transaction Date,Withdrawal\n"2,500.00",Salary,2026-12-01,\n,Groceries,2026-12-02,125',
    ));
    const mapping = detectCsvColumnMapping(csv.headers)!;
    expect(csv.rows.map((row, index) => normalizeCsvRow(row, index + 1, mapping)))
      .toMatchObject([
        { date: '2026-12-01', type: 'income', amountMinor: 250000, status: 'ready' },
        { date: '2026-12-02', type: 'expense', amountMinor: 12500, status: 'ready' },
      ]);
  });

  it.each([
    'Date,Description,Amount\n2026-12-01,Food',
    'Date,Description,Amount\n2026-12-01,Food,100,extra',
    'Date,Description,Amount\n2026-12-01,"Food,100',
    'Date,Description,Amount,Amount\n2026-12-01,Food,100,200',
  ])('rejects structurally malformed CSV', (input) => {
    expect(() => parseCsvBuffer(Buffer.from(input))).toThrow();
  });

  it('does not mistake a value date for an amount', () => {
    expect(detectCsvColumnMapping(['Date', 'Description', 'Value Date'])).toBeNull();
    expect(detectCsvColumnMapping(['Date', 'Description', 'Amount (PKR)']))
      .toMatchObject({ amountColumn: 'Amount (PKR)' });
  });

  it('reads integer amounts in separated PDF columns', () => {
    expect(parsePdfStatementDeterministic([
      'Date  Description  Amount',
      '2026-12-01  Grocery purchase  2500',
      '2026-12-02  Salary deposit  +15000',
    ])).toMatchObject([
      { date: '2026-12-01', description: 'Grocery purchase', amountMinor: 250000, type: 'expense' },
      { date: '2026-12-02', description: 'Salary deposit', amountMinor: 1500000, type: 'income' },
    ]);
  });

  it('does not interpret a dated invoice total as a bank transaction', () => {
    expect(parsePdfStatementDeterministic([
      'Invoice',
      '2026-12-01  Consulting services  2500.00',
    ])).toEqual([]);
  });
});
