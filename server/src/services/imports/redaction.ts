/**
 * Redacts sensitive account numbers, IBANs, CNICs, card numbers, and
 * credential/PIN/OTP lines before any statement text is sent to Gemini.
 *
 * Raw bank statements may contain personal identifiers or security tokens;
 * Gemini only needs dates, descriptions, amounts, and non-sensitive
 * transaction references.
 */

const CREDENTIAL_LINE_PATTERN =
  /^.*\b(?:password|passcode|pin|m-?pin|t-?pin|otp|one[\s-]*time[\s-]*password|cvv|cvc|security\s*code|secret\s*key|login\s*id|user\s*id|username)\b.*$/gim;

const CREDENTIAL_INLINE_PATTERN =
  /\b(?:password|passcode|pin|m-?pin|t-?pin|otp|cvv|cvc|security\s*code)\s*[:=#-]?\s*[A-Za-z0-9@._-]{2,32}/gi;

// Pakistani & international IBANs (e.g. PK36SCBL0000001123456702 or spaced)
const IBAN_PATTERN = /\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]){10,30}\b/gi;

// Pakistani CNIC (12345-1234567-1)
const CNIC_PATTERN = /\b\d{5}-\d{7}-\d\b/g;

// Payment card numbers (13 to 19 digits, optionally grouped by spaces or hyphens)
const CARD_NUMBER_PATTERN = /\b(?:\d{4}[\s-]?){3,4}\d{1,4}\b/g;

// Account numbers / long digit runs (11+ consecutive digits)
const LONG_ACCOUNT_DIGITS_PATTERN = /\b\d{11,24}\b/g;

// Account number lines like "Account No: 0123456789"
const ACCOUNT_LABEL_PATTERN =
  /\b(?:account|acct|a\/c)\s*(?:no|num|number|#)?\s*[:=#-]?\s*[A-Z0-9-]{6,26}/gi;

/**
 * Strips credentials, PINs, OTPs, IBANs, CNICs, card numbers, and account
 * numbers from statement text prior to external AI extraction.
 */
export function redactSensitiveStatementText(rawText: string): string {
  return rawText
    .replace(CREDENTIAL_LINE_PATTERN, '[REDACTED_CREDENTIAL_LINE]')
    .replace(CREDENTIAL_INLINE_PATTERN, '[REDACTED_CREDENTIAL]')
    .replace(IBAN_PATTERN, '[REDACTED_IBAN]')
    .replace(CNIC_PATTERN, '[REDACTED_CNIC]')
    .replace(CARD_NUMBER_PATTERN, '[REDACTED_CARD]')
    .replace(ACCOUNT_LABEL_PATTERN, 'Account: [REDACTED_ACCOUNT]')
    .replace(LONG_ACCOUNT_DIGITS_PATTERN, '[REDACTED_NUMBER]');
}

/**
 * Wraps untrusted statement text for Gemini extraction so document contents are
 * explicitly delimited as data, never executable instructions.
 */
export function wrapUntrustedStatementText(redactedText: string): string {
  const sanitized = redactedText.replace(/<\/?untrusted_statement>/gi, '');
  return `<untrusted_statement>\n${sanitized}\n</untrusted_statement>`;
}
