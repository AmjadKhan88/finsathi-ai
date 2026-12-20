import fs from 'node:fs/promises';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { PRIVATE_IMPORT_TEMP_DIR } from '../../middleware/upload';
import { Import, Transaction } from '../../models';
import { setGeminiImportCallerForTests } from '../../services/imports';
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from '../helpers/testDatabase';

const app = createApp();

const userA = { name: 'Ayesha Khan', email: 'ayesha-import@example.com', password: 'FinSathi123' };
const userB = { name: 'Bilal Ahmed', email: 'bilal-import@example.com', password: 'FinSathi123' };

interface RegisteredUser {
  accessToken: string;
  userId: string;
  personalWorkspaceId: string;
}

function authorization(accessToken: string): { Authorization: string } {
  return { Authorization: `Bearer ${accessToken}` };
}

async function registerUser(user: typeof userA): Promise<RegisteredUser> {
  const response = await request(app).post('/api/auth/register').send(user).expect(201);
  return {
    accessToken: response.body.data.accessToken as string,
    userId: response.body.data.user.id as string,
    personalWorkspaceId: response.body.data.defaultWorkspaceId as string,
  };
}

/**
 * Generates a real, minimal PDF 1.4 document with valid xref offsets so `unpdf`
 * extracts every line cleanly without relying on external binary fixture files.
 */
function buildMinimalTestPdf(lines: string[]): Buffer {
  const escaped = lines.map((line) =>
    line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'),
  );
  const ops = escaped
    .map((line, index) => `BT /F1 10 Tf 40 ${740 - index * 16} Td (${line}) Tj ET`)
    .join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(ops, 'ascii')} >>\nstream\n${ops}\nendstream\nendobj\n`,
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'ascii'));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, 'ascii');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(body, 'ascii');
}

async function listTempFiles(): Promise<string[]> {
  try {
    return await fs.readdir(PRIVATE_IMPORT_TEMP_DIR);
  } catch {
    return [];
  }
}

beforeAll(async () => {
  await connectTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await clearTestDatabase();
  setGeminiImportCallerForTests(null);
});

afterEach(() => {
  setGeminiImportCallerForTests(null);
});

describe('import endpoints require authentication', () => {
  it('rejects unauthenticated requests with 401', async () => {
    await request(app).get('/api/imports').expect(401);
    await request(app).post('/api/imports/csv').expect(401);
    await request(app).post('/api/imports/pdf').expect(401);
  });
});

describe('CSV statement import', () => {
  it('parses Date,Description,Debit,Credit CSVs, stages for review, and saves only on confirmation', async () => {
    const user = await registerUser(userA);
    const csv = [
      'Date,Description,Debit,Credit',
      '2026-12-01,Monthly Salary,,250000.00',
      '05/12/2026,Imtiaz Grocery Store,4500.50,',
      '2026-12-08,K-Electric Bill,12500,',
    ].join('\n');

    const uploadRes = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from(csv, 'utf8'), {
        filename: '../../statement.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    const staged = uploadRes.body.data.import;
    expect(staged.status).toBe('needs_review');
    expect(staged.fileType).toBe('csv');
    expect(staged.fileName).toBe('statement.csv');
    expect(staged.totalRows).toBe(3);
    expect(staged.validRows).toBe(3);
    expect(staged.invalidRows).toBe(0);
    expect(staged.duplicateRows).toBe(0);
    expect(staged.rows[0]).toMatchObject({
      date: '2026-12-01',
      type: 'income',
      amountMinor: 25_000_000,
      category: 'Salary',
      status: 'ready',
      selected: true,
    });
    expect(staged.rows[1]).toMatchObject({
      date: '2026-12-05',
      type: 'expense',
      amountMinor: 450_050,
      category: 'Groceries',
    });

    // Nothing written to transactions until explicit confirmation.
    expect(await Transaction.countDocuments()).toBe(0);

    // Temp file cleaned up immediately.
    expect(await listTempFiles()).toEqual([]);

    // Confirm only the first 2 rows.
    const rowIds = [staged.rows[0].rowId as string, staged.rows[1].rowId as string];
    const confirmRes = await request(app)
      .post(`/api/imports/${staged.id}/confirm`)
      .set(authorization(user.accessToken))
      .send({ rowIds })
      .expect(200);

    expect(confirmRes.body.data.import).toMatchObject({
      status: 'completed',
      importedRows: 2,
      skippedRows: 1,
    });
    expect(await Transaction.countDocuments()).toBe(2);

    // Re-confirming is idempotent / rejected with 409 without duplicating rows.
    const duplicateConfirm = await request(app)
      .post(`/api/imports/${staged.id}/confirm`)
      .set(authorization(user.accessToken))
      .send({});
    expect(duplicateConfirm.status).toBe(409);
    expect(duplicateConfirm.body.error.code).toBe('IMPORT_ALREADY_CONFIRMED');
    expect(await Transaction.countDocuments()).toBe(2);
  });

  it('supports Date,Description,Amount,Type and Transaction Date,Details,Withdrawal,Deposit formats', async () => {
    const user = await registerUser(userA);

    const amountTypeCsv = [
      'Date,Description,Amount,Type',
      '2026-12-01,Freelance Retainer,75000.00,Credit',
      '2026-12-02,Office Rent,30000.00,Debit',
    ].join('\n');

    const res1 = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from(amountTypeCsv, 'utf8'), {
        filename: 'amount-type.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    expect(res1.body.data.import.rows[0]).toMatchObject({
      type: 'income',
      amountMinor: 7_500_000,
    });
    expect(res1.body.data.import.rows[1]).toMatchObject({
      type: 'expense',
      amountMinor: 3_000_000,
    });

    const withdrawalDepositCsv = [
      'Transaction Date,Details,Withdrawal,Deposit',
      '2026-12-03,Careem Ride,550.25,',
      '2026-12-04,Client Invoice,,12000.00',
    ].join('\n');

    const res2 = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from(withdrawalDepositCsv, 'utf8'), {
        filename: 'bank-export.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    expect(res2.body.data.import.rows[0]).toMatchObject({
      type: 'expense',
      amountMinor: 55_025,
      description: 'Careem Ride',
    });
    expect(res2.body.data.import.rows[1]).toMatchObject({
      type: 'income',
      amountMinor: 1_200_000,
      description: 'Client Invoice',
    });
  });

  it('requires manual column mapping for custom headers and allows editing invalid rows before confirming', async () => {
    const user = await registerUser(userA);
    const customCsv = [
      'Col1,Col2,Col3,Col4',
      '12/10/2026,Vendor Payment,-1500.00,REF-901',
      '2026-02-30,Broken Date Row,-200.00,REF-902',
    ].join('\n');

    const uploadRes = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from(customCsv, 'utf8'), {
        filename: 'custom.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    const staged = uploadRes.body.data.import;
    expect(staged.status).toBe('awaiting_mapping');
    expect(staged.headers).toEqual(['Col1', 'Col2', 'Col3', 'Col4']);
    expect(staged.sampleRows).toHaveLength(2);

    const mappedRes = await request(app)
      .post(`/api/imports/${staged.id}/mapping`)
      .set(authorization(user.accessToken))
      .send({
        dateColumn: 'Col1',
        descriptionColumn: 'Col2',
        amountColumn: 'Col3',
        referenceColumn: 'Col4',
        dateFormat: 'MM/DD/YYYY',
      })
      .expect(200);

    const mapped = mappedRes.body.data.import;
    expect(mapped.status).toBe('needs_review');
    expect(mapped.validRows).toBe(1);
    expect(mapped.invalidRows).toBe(1);
    expect(mapped.rows[0]).toMatchObject({
      date: '2026-12-10',
      type: 'expense',
      amountMinor: 150_000,
      reference: 'REF-901',
      status: 'ready',
    });
    expect(mapped.rows[1].status).toBe('invalid');

    // Fix the invalid row so both can be imported.
    const fixedRes = await request(app)
      .patch(`/api/imports/${staged.id}/rows/${mapped.rows[1].rowId}`)
      .set(authorization(user.accessToken))
      .send({ date: '2026-12-11', amount: '250.00' })
      .expect(200);

    expect(fixedRes.body.data.import.validRows).toBe(2);
    expect(fixedRes.body.data.import.invalidRows).toBe(0);
    expect(fixedRes.body.data.import.rows[1]).toMatchObject({
      status: 'ready',
      selected: true,
      date: '2026-12-11',
      amountMinor: 25_000,
    });
  });

  it('rejects empty CSV, invalid extensions, and binary files while cleaning up temp files', async () => {
    const user = await registerUser(userA);

    const emptyRes = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from('', 'utf8'), {
        filename: 'empty.csv',
        contentType: 'text/csv',
      });
    expect(emptyRes.status).toBe(400);

    const headersOnly = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from('Date,Description,Amount\n', 'utf8'), {
        filename: 'headers-only.csv',
        contentType: 'text/csv',
      });
    expect(headersOnly.status).toBe(422);
    expect(headersOnly.body.error.code).toBe('IMPORT_NO_TRANSACTIONS');

    const badExt = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from('Date,Description,Amount\n', 'utf8'), {
        filename: 'malware.exe',
        contentType: 'text/csv',
      });
    expect(badExt.status).toBe(415);

    const binary = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from([0x00, 0x02, 0xff, 0xfe]), {
        filename: 'fake.csv',
        contentType: 'text/csv',
      });
    expect(binary.status).toBe(400);

    expect(await listTempFiles()).toEqual([]);
  });
});

describe('duplicate detection and repeated payments', () => {
  it('flags exact and possible duplicates without discarding legitimate repeated payments', async () => {
    const user = await registerUser(userA);

    await request(app)
      .post('/api/transactions')
      .set(authorization(user.accessToken))
      .send({
        type: 'expense',
        amount: '1500.00',
        category: 'Groceries',
        description: 'Weekly groceries',
        date: '2026-12-01',
      })
      .expect(201);

    const csv = [
      'Date,Description,Debit,Credit,Reference',
      '2026-12-01,Weekly groceries,1500.00,,REF-1',
      '2026-12-01,Coffee Shop,1500.00,,REF-2',
      '2026-12-02,Internet Bill,3200.00,,REF-3',
      '2026-12-02,Internet Bill,3200.00,,REF-3',
    ].join('\n');

    const uploadRes = await request(app)
      .post('/api/imports/csv')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from(csv, 'utf8'), {
        filename: 'dupes.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    const staged = uploadRes.body.data.import;
    expect(staged.totalRows).toBe(4);
    expect(staged.duplicateRows).toBe(3);

    expect(staged.rows[0].status).toBe('duplicate');
    expect(staged.rows[0].selected).toBe(false);
    expect(staged.rows[0].duplicateOfTransactionId).toBeTruthy();

    expect(staged.rows[1].status).toBe('possible_duplicate');
    expect(staged.rows[1].selected).toBe(false);

    expect(staged.rows[2].status).toBe('ready');
    expect(staged.rows[2].selected).toBe(true);

    expect(staged.rows[3].status).toBe('duplicate');
    expect(staged.rows[3].duplicateOfRowId).toBe(staged.rows[2].rowId);

    // User chooses to keep the legitimate repeated payment (row[1]).
    const keepRes = await request(app)
      .patch(`/api/imports/${staged.id}/rows/${staged.rows[1].rowId}`)
      .set(authorization(user.accessToken))
      .send({ selected: true })
      .expect(200);
    expect(keepRes.body.data.import.rows[1].selected).toBe(true);

    const confirmRes = await request(app)
      .post(`/api/imports/${staged.id}/confirm`)
      .set(authorization(user.accessToken))
      .send({})
      .expect(200);
    expect(confirmRes.body.data.import.importedRows).toBe(2);
    expect(await Transaction.countDocuments()).toBe(3);
  });
});

describe('PDF statement import and AI extraction', () => {
  it('extracts transactions deterministically from a text-based PDF bank statement', async () => {
    const user = await registerUser(userA);
    const pdfBuffer = buildMinimalTestPdf([
      'FinSathi Bank Statement',
      'Date  Description  Debit  Credit',
      '2026-12-01  Salary Deposit REF:SAL001  +150,000.00',
      '2026-12-03  Grocery Store REF:POS882  4,500.50 DR',
    ]);

    const res = await request(app)
      .post('/api/imports/pdf')
      .set(authorization(user.accessToken))
      .attach('file', pdfBuffer, {
        filename: 'statement.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const staged = res.body.data.import;
    expect(staged.fileType).toBe('pdf');
    expect(staged.status).toBe('needs_review');
    expect(staged.extractionMethod).toBe('pdf_deterministic');
    expect(staged.totalRows).toBe(2);
    expect(staged.rows[0]).toMatchObject({
      date: '2026-12-01',
      type: 'income',
      amountMinor: 15_000_000,
      reference: 'SAL001',
    });
    expect(staged.rows[1]).toMatchObject({
      date: '2026-12-03',
      type: 'expense',
      amountMinor: 450_050,
      reference: 'POS882',
    });
    expect(await listTempFiles()).toEqual([]);
  });

  it('uses Gemini fallback with redacted text when deterministic PDF parsing is insufficient', async () => {
    const user = await registerUser(userA);
    let capturedPrompt = '';

    setGeminiImportCallerForTests(async ({ prompt }) => {
      capturedPrompt = prompt;
      return JSON.stringify({
        transactions: [
          {
            date: '2026-12-04',
            description: 'Bakery purchase',
            amount: 1250.5,
            type: 'expense',
            reference: 'TXN-55',
          },
        ],
      });
    });

    const pdfBuffer = buildMinimalTestPdf([
      'Account IBAN PK36SCBL0000001123456702',
      'OTP: 774411',
      'Paid twelve fifty point five zero for bakery on December 4th 2026',
    ]);

    const res = await request(app)
      .post('/api/imports/pdf')
      .set(authorization(user.accessToken))
      .attach('file', pdfBuffer, {
        filename: 'narrative.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    expect(capturedPrompt).not.toContain('PK36SCBL0000001123456702');
    expect(capturedPrompt).not.toContain('774411');
    expect(res.body.data.import).toMatchObject({
      extractionMethod: 'pdf_gemini_text',
      status: 'needs_review',
      totalRows: 1,
    });
    expect(res.body.data.import.rows[0]).toMatchObject({
      date: '2026-12-04',
      description: 'Bakery purchase',
      amountMinor: 125_050,
      type: 'expense',
      reference: 'TXN-55',
    });
  });

  it('rejects corrupt PDFs, empty PDFs, non-statement PDFs, and invalid AI extraction', async () => {
    const user = await registerUser(userA);

    const corrupt = await request(app)
      .post('/api/imports/pdf')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from('%PDF-1.4\nthis is corrupted garbage', 'ascii'), {
        filename: 'corrupt.pdf',
        contentType: 'application/pdf',
      });
    expect(corrupt.status).toBe(400);

    const empty = await request(app)
      .post('/api/imports/pdf')
      .set(authorization(user.accessToken))
      .attach('file', Buffer.from('', 'ascii'), {
        filename: 'empty.pdf',
        contentType: 'application/pdf',
      });
    expect(empty.status).toBe(400);

    // Valid PDF containing non-statement prose & no AI configured -> 422 IMPORT_NO_TRANSACTIONS
    const nonStatement = buildMinimalTestPdf([
      'Meeting notes from Tuesday afternoon project planning session.',
      'Action items include updating the documentation and deploying.',
    ]);
    const noTxn = await request(app)
      .post('/api/imports/pdf')
      .set(authorization(user.accessToken))
      .attach('file', nonStatement, {
        filename: 'notes.pdf',
        contentType: 'application/pdf',
      });
    expect(noTxn.status).toBe(422);
    expect(noTxn.body.error.code).toBe('IMPORT_NO_TRANSACTIONS');

    // Invalid AI extraction output -> rejected with 422 INVALID_AI_EXTRACTION
    setGeminiImportCallerForTests(async () =>
      JSON.stringify({
        transactions: [
          {
            date: '2026-02-30',
            description: 'Bad AI row',
            amount: -900,
            type: 'expense',
            reference: null,
          },
        ],
      }),
    );

    const invalidAiRes = await request(app)
      .post('/api/imports/pdf')
      .set(authorization(user.accessToken))
      .attach('file', nonStatement, {
        filename: 'bad-ai.pdf',
        contentType: 'application/pdf',
      });
    expect(invalidAiRes.status).toBe(422);
    expect(invalidAiRes.body.error.code).toBe('INVALID_AI_EXTRACTION');
    expect(await Transaction.countDocuments()).toBe(0);
    expect(await listTempFiles()).toEqual([]);
  });
});

describe('cross-user import isolation and cancellation', () => {
  it('prevents other users from viewing, editing, mapping, confirming, or cancelling another user’s import', async () => {
    const owner = await registerUser(userA);
    const intruder = await registerUser(userB);

    const csv = ['Date,Description,Amount,Type', '2026-12-01,Test expense,100.00,expense'].join(
      '\n',
    );
    const uploadRes = await request(app)
      .post('/api/imports/csv')
      .set(authorization(owner.accessToken))
      .attach('file', Buffer.from(csv, 'utf8'), {
        filename: 'private.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    const importId = uploadRes.body.data.import.id as string;
    const rowId = uploadRes.body.data.import.rows[0].rowId as string;

    await request(app)
      .get(`/api/imports/${importId}`)
      .set(authorization(intruder.accessToken))
      .expect(404);

    await request(app)
      .patch(`/api/imports/${importId}/rows/${rowId}`)
      .set(authorization(intruder.accessToken))
      .send({ selected: false })
      .expect(404);

    await request(app)
      .post(`/api/imports/${importId}/confirm`)
      .set(authorization(intruder.accessToken))
      .send({})
      .expect(404);

    await request(app)
      .post(`/api/imports/${importId}/cancel`)
      .set(authorization(intruder.accessToken))
      .expect(404);

    // Intruder cannot upload into owner's workspace either.
    await request(app)
      .post('/api/imports/csv')
      .set(authorization(intruder.accessToken))
      .field('workspaceId', owner.personalWorkspaceId)
      .attach('file', Buffer.from(csv, 'utf8'), {
        filename: 'idor.csv',
        contentType: 'text/csv',
      })
      .expect(404);

    // Owner cancels cleanly; 0 transactions saved.
    const cancelRes = await request(app)
      .post(`/api/imports/${importId}/cancel`)
      .set(authorization(owner.accessToken))
      .expect(200);
    expect(cancelRes.body.data.import.status).toBe('cancelled');
    expect(await Transaction.countDocuments()).toBe(0);

    const historyRes = await request(app)
      .get('/api/imports')
      .set(authorization(owner.accessToken))
      .expect(200);
    expect(historyRes.body.data.total).toBe(1);
    expect(await Import.countDocuments()).toBe(1);
  });
});
