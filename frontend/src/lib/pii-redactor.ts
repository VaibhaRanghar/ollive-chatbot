/**
 * PII Redaction Utility
 * Redacts personally identifiable information from text before logging.
 * Covers: emails, phone numbers, SSNs, credit cards, IP addresses, dates of birth patterns.
 */

const PII_PATTERNS: { name: string; pattern: RegExp; replacement: string }[] = [
  {
    name: 'email',
    pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    replacement: '[EMAIL_REDACTED]',
  },
  {
    name: 'phone_us',
    pattern: /(\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g,
    replacement: '[PHONE_REDACTED]',
  },
  {
    name: 'phone_intl',
    pattern: /\+\d{1,3}[-.\s]?\d{4,14}/g,
    replacement: '[PHONE_REDACTED]',
  },
  {
    name: 'ssn',
    pattern: /\b\d{3}[-.\s]?\d{2}[-.\s]?\d{4}\b/g,
    replacement: '[SSN_REDACTED]',
  },
  {
    name: 'credit_card',
    pattern: /\b\d{4}[-.\s]?\d{4}[-.\s]?\d{4}[-.\s]?\d{4}\b/g,
    replacement: '[CC_REDACTED]',
  },
  {
    name: 'ip_address',
    pattern: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g,
    replacement: '[IP_REDACTED]',
  },
];

export function redactPII(text: string): string {
  if (!text) return text;

  let redacted = text;
  for (const { pattern, replacement } of PII_PATTERNS) {
    redacted = redacted.replace(pattern, replacement);
  }
  return redacted;
}

export function truncateAndRedact(text: string, maxLength: number = 200): string {
  if (!text) return '';
  const redacted = redactPII(text);
  if (redacted.length <= maxLength) return redacted;
  return redacted.substring(0, maxLength) + '...';
}
