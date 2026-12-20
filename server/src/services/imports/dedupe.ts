import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import type { ImportRowItem } from '../../models/Import';
import { Transaction, type TransactionType } from '../../models/Transaction';

/**
 * Normalizes a description for duplicate matching: lowercase, strip punctuation,
 * collapse whitespace, and trim.
 */
export function normalizeDescriptionForFingerprint(description: string): string {
  return description
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeReferenceForComparison(reference: string | null | undefined): string | null {
  if (!reference) return null;
  const cleaned = reference.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Deterministic SHA-256 fingerprint for a transaction within a workspace:
 * `workspaceId | type | date | amountMinor | normalizedDescription`.
 */
export function computeTransactionFingerprint(params: {
  workspaceId: string;
  type: TransactionType;
  date: string;
  amountMinor: number;
  description: string;
}): string {
  const normalizedDesc = normalizeDescriptionForFingerprint(params.description);
  const payload = `${params.workspaceId}|${params.type}|${params.date}|${params.amountMinor}|${normalizedDesc}`;
  return createHash('sha256').update(payload).digest('hex');
}

interface ExistingCandidate {
  id: string;
  date: string;
  type: TransactionType;
  amountMinor: number;
  description: string;
  reference: string | null;
  fingerprint: string;
}

function isWithinOnePercent(a: number, b: number): boolean {
  const diff = Math.abs(a - b);
  return diff * 100 <= Math.max(a, b);
}

/**
 * Detects exact and possible duplicates for a list of staged `ImportRowItem`s
 * against existing workspace transactions and earlier rows in the same batch.
 *
 * Rows flagged as `duplicate` or `possible_duplicate` are NOT discarded: they
 * stay in the preview with `selected: false` and a human-readable reason so the
 * user can explicitly keep legitimate repeated payments.
 */
export async function annotateImportDuplicates(
  workspaceId: string,
  rows: ImportRowItem[],
): Promise<ImportRowItem[]> {
  const validRows = rows.filter(
    (row) => row.status !== 'invalid' && row.date && row.type && row.amountMinor !== null,
  );

  if (validRows.length === 0) {
    return rows;
  }

  const dates = [...new Set(validRows.map((row) => row.date))];
  const references = [
    ...new Set(validRows.map((row) => row.reference).filter((ref): ref is string => Boolean(ref))),
  ];

  const workspaceObjectId = new Types.ObjectId(workspaceId);
  const queryFilters: Record<string, unknown>[] = [{ date: { $in: dates } }];
  if (references.length > 0) {
    queryFilters.push({ reference: { $in: references } });
  }

  const existingDocs = await Transaction.find({
    workspaceId: workspaceObjectId,
    $or: queryFilters,
  })
    .select('_id date type amountMinor description reference fingerprint')
    .lean();

  const existing: ExistingCandidate[] = existingDocs.map((doc) => ({
    id: String(doc._id),
    date: doc.date,
    type: doc.type,
    amountMinor: doc.amountMinor,
    description: doc.description,
    reference: doc.reference ?? null,
    fingerprint:
      doc.fingerprint ||
      computeTransactionFingerprint({
        workspaceId,
        type: doc.type,
        date: doc.date,
        amountMinor: doc.amountMinor,
        description: doc.description,
      }),
  }));

  const seenFingerprints = new Map<string, { kind: 'db' | 'row'; id: string; label: string }>();
  const seenReferences = new Map<
    string,
    { kind: 'db' | 'row'; id: string; amountMinor: number; type: TransactionType; date: string }
  >();
  const seenByDateType = new Map<
    string,
    Array<{
      kind: 'db' | 'row';
      id: string;
      amountMinor: number;
      normDesc: string;
      description: string;
    }>
  >();

  for (const item of existing) {
    if (!seenFingerprints.has(item.fingerprint)) {
      seenFingerprints.set(item.fingerprint, {
        kind: 'db',
        id: item.id,
        label: item.description || item.date,
      });
    }
    const normRef = normalizeReferenceForComparison(item.reference);
    if (normRef && !seenReferences.has(normRef)) {
      seenReferences.set(normRef, {
        kind: 'db',
        id: item.id,
        amountMinor: item.amountMinor,
        type: item.type,
        date: item.date,
      });
    }
    const bucketKey = `${item.date}|${item.type}`;
    const bucket = seenByDateType.get(bucketKey) ?? [];
    bucket.push({
      kind: 'db',
      id: item.id,
      amountMinor: item.amountMinor,
      normDesc: normalizeDescriptionForFingerprint(item.description),
      description: item.description,
    });
    seenByDateType.set(bucketKey, bucket);
  }

  return rows.map((row) => {
    if (row.status === 'invalid' || !row.date || !row.type || row.amountMinor === null) {
      return { ...row, fingerprint: null };
    }

    const fingerprint = computeTransactionFingerprint({
      workspaceId,
      type: row.type,
      date: row.date,
      amountMinor: row.amountMinor,
      description: row.description,
    });
    const normRef = normalizeReferenceForComparison(row.reference);
    const normDesc = normalizeDescriptionForFingerprint(row.description);
    const bucketKey = `${row.date}|${row.type}`;

    let status: ImportRowItem['status'] = 'ready';
    let selected = true;
    let duplicateOfTransactionId: string | null = null;
    let duplicateOfRowId: string | null = null;
    let duplicateReason: string | null = null;

    const exactFpMatch = seenFingerprints.get(fingerprint);
    const refMatch = normRef ? seenReferences.get(normRef) : undefined;

    if (exactFpMatch) {
      status = 'duplicate';
      selected = false;
      if (exactFpMatch.kind === 'db') {
        duplicateOfTransactionId = exactFpMatch.id;
        duplicateReason = `Exact match with existing transaction (${exactFpMatch.label}).`;
      } else {
        duplicateOfRowId = exactFpMatch.id;
        duplicateReason = 'Exact match with an earlier row in this file.';
      }
    } else if (
      refMatch &&
      refMatch.amountMinor === row.amountMinor &&
      refMatch.type === row.type &&
      refMatch.date === row.date
    ) {
      status = 'duplicate';
      selected = false;
      if (refMatch.kind === 'db') {
        duplicateOfTransactionId = refMatch.id;
        duplicateReason = `Matches bank reference "${row.reference}" on existing transaction.`;
      } else {
        duplicateOfRowId = refMatch.id;
        duplicateReason = `Matches bank reference "${row.reference}" in an earlier row.`;
      }
    } else if (refMatch) {
      status = 'possible_duplicate';
      selected = false;
      if (refMatch.kind === 'db') {
        duplicateOfTransactionId = refMatch.id;
        duplicateReason = `Shares bank reference "${row.reference}" with an existing transaction.`;
      } else {
        duplicateOfRowId = refMatch.id;
        duplicateReason = `Shares bank reference "${row.reference}" with an earlier row.`;
      }
    } else {
      const candidates = seenByDateType.get(bucketKey) ?? [];
      const sameAmount = candidates.find((c) => c.amountMinor === row.amountMinor);
      const nearAmountSameDesc = candidates.find(
        (c) =>
          normDesc.length > 0 &&
          c.normDesc === normDesc &&
          isWithinOnePercent(c.amountMinor, row.amountMinor!),
      );
      const match = sameAmount ?? nearAmountSameDesc;

      if (match) {
        status = 'possible_duplicate';
        selected = false;
        if (match.kind === 'db') {
          duplicateOfTransactionId = match.id;
          duplicateReason = sameAmount
            ? `Same date, type, and amount as existing transaction "${match.description || 'Untitled'}".`
            : `Similar description and amount on ${row.date} as existing transaction.`;
        } else {
          duplicateOfRowId = match.id;
          duplicateReason = sameAmount
            ? 'Same date, type, and amount as an earlier row in this file.'
            : 'Similar description and amount on the same date in this file.';
        }
      }
    }

    // Register this row so subsequent rows in the same batch detect intra-file duplicates.
    if (!seenFingerprints.has(fingerprint)) {
      seenFingerprints.set(fingerprint, {
        kind: 'row',
        id: row.rowId,
        label: row.description || row.date,
      });
    }
    if (normRef && !seenReferences.has(normRef)) {
      seenReferences.set(normRef, {
        kind: 'row',
        id: row.rowId,
        amountMinor: row.amountMinor,
        type: row.type,
        date: row.date,
      });
    }
    const bucket = seenByDateType.get(bucketKey) ?? [];
    bucket.push({
      kind: 'row',
      id: row.rowId,
      amountMinor: row.amountMinor,
      normDesc,
      description: row.description,
    });
    seenByDateType.set(bucketKey, bucket);

    return {
      ...row,
      status,
      selected,
      duplicateOfTransactionId,
      duplicateOfRowId,
      duplicateReason,
      fingerprint,
    };
  });
}
