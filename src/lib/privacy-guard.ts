/**
 * Privacy guard utilities for external school system connectors.
 * Ensures no credentials (wstoken, iCal URLs), other students' names,
 * email addresses, or free-text feedback ever reach the database or logs.
 */

const SECRET_KEY_RE = /token|secret|password|url|email|feedback|attendee|organizer|user/i;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const HTML_TAG_RE = /<[^>]*>/g;
const URL_QUERY_RE = /(https?:\/\/[^\s?#]+)\?[^\s#]*/gi;
const TOKEN_PARAM_RE = /((?:ws)?token|auth(?:token)?|api[_-]?key|secret|password)\s*[:=]\s*[^\s&"']+/gi;

const SENSITIVE_LINE_RE =
  /^\s*(attendee|organizer|osallistuja|järjestäjä|opiskelija|student|arvioija|grader|palaute|feedback|teacher|opettaja)\b/i;

/**
 * Redacts tokens, passwords, and URL query strings from any string before logging.
 */
export function redactSecrets(input: string): string {
  return input
    .replace(URL_QUERY_RE, "$1?[REDACTED]")
    .replace(TOKEN_PARAM_RE, "$1=[REDACTED]");
}

/**
 * Strips HTML tags, emails, and lines containing personal identifiers or feedback
 * from external text fields before storing them in `public` tables.
 */
export function sanitizeExternalText(
  input: string | null | undefined,
  maxLength = 240
): string | null {
  if (!input) return null;

  const withoutHtml = input.replace(HTML_TAG_RE, " ");
  const lines = withoutHtml
    .split(/\r?\n/)
    .map((line) => line.replace(EMAIL_RE, "").trim())
    .filter((line) => line.length > 0 && !SENSITIVE_LINE_RE.test(line));

  const collapsed = lines.join(" ").replace(/\s+/g, " ").trim();
  if (!collapsed) return null;

  const redacted = redactSecrets(collapsed);
  return redacted.length > maxLength
    ? `${redacted.slice(0, maxLength - 1)}…`
    : redacted;
}

/**
 * Deep-clones a log summary object, omitting any sensitive keys and redacting
 * string values so `external_sync_runs.summary` never leaks secrets or PII.
 */
export function sanitizeLogSummary(
  summary: Record<string, unknown>
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(summary)) {
    if (SECRET_KEY_RE.test(key)) {
      continue;
    }
    if (typeof value === "string") {
      clean[key] = redactSecrets(value);
    } else if (Array.isArray(value)) {
      clean[key] = value.map((item) =>
        typeof item === "string"
          ? redactSecrets(item)
          : item && typeof item === "object"
          ? sanitizeLogSummary(item as Record<string, unknown>)
          : item
      );
    } else if (value && typeof value === "object") {
      clean[key] = sanitizeLogSummary(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }

  return clean;
}

/**
 * Extracts standard Finnish AMK / Haaga-Helia course codes (e.g. ICB004AS3A-3005, SOF001IT1A).
 */
export function extractSafeCourseCode(
  text: string | null | undefined
): string | null {
  if (!text) return null;
  const match = text.match(/\b([A-Z]{3}\d{3}[A-Z]{2}\d[A-Z](?:-\d{4})?)\b/);
  return match ? match[1] : null;
}

const HETU_RE = /\b\d{6}[+-A-FYXWVU]\d{3}[0-9A-FHJ-NPR-Y]\b/gi;
const PII_LINE_RE =
  /^\s*(opiskelijanumero|student\s*(?:number|id)|henkilötunnus|hetu|syntymäaika|date\s*of\s*birth|kotiosoite|osoite|address|postinumero|opiskelija|student|nimi|name|opettaja|teacher|arvioija|grader|allekirjoitus|signature)\s*[:\-]/i;
const POSTAL_ADDRESS_LINE_RE = /^\s*\d{5}\s+[A-ZÅÄÖ][a-zåäöA-ZÅÄÖ\s-]+$/;

/**
 * Strips Finnish PII (HETU, student numbers, birth dates, home addresses,
 * emails, and student/teacher name lines) from transcript/export text before parsing.
 */
export function stripFinnishPii(input: string): string {
  if (!input) return "";

  return input
    .split(/\r?\n/)
    .map((line) => line.replace(HETU_RE, "").replace(EMAIL_RE, "").trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !PII_LINE_RE.test(line) &&
        !POSTAL_ADDRESS_LINE_RE.test(line)
    )
    .join("\n");
}
