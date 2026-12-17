import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

const TOKEN_BYTE_LENGTH = 32; // 256 bits of cryptographic entropy
const VALID_RAW_TOKEN_REGEX = /^[A-Za-z0-9_-]{32,256}$/;
const VALID_SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

/** Generates a cryptographically random UUID v4 for persisted report IDs. */
export function generateReportId(): string {
  return randomUUID();
}

/** Generates an unguessable 256-bit URL-safe guest share token. */
export function generateShareToken(): string {
  return randomBytes(TOKEN_BYTE_LENGTH).toString("base64url");
}

/**
 * Generates an independent 256-bit management token returned once on creation
 * so link revocation/rotation is never authorized by report ID alone.
 */
export function generateManagementToken(): string {
  return randomBytes(TOKEN_BYTE_LENGTH).toString("base64url");
}

/** Computes a lowercase hex SHA-256 digest of a raw report or management token. */
export function hashReportToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

/** Checks that a token string has safe URL-safe bearer syntax and minimum entropy length. */
export function isValidTokenFormat(rawToken: string | null | undefined): rawToken is string {
  if (typeof rawToken !== "string") {
    return false;
  }
  return VALID_RAW_TOKEN_REGEX.test(rawToken);
}

/**
 * Constant-time verification comparing a candidate raw token against a stored SHA-256 hex hash.
 */
export function verifyReportToken(
  rawToken: string | null | undefined,
  expectedHashHex: string | null | undefined
): boolean {
  if (!isValidTokenFormat(rawToken)) {
    return false;
  }
  if (
    typeof expectedHashHex !== "string" ||
    !VALID_SHA256_HEX_REGEX.test(expectedHashHex)
  ) {
    return false;
  }

  const candidateHashHex = hashReportToken(rawToken);
  const candidateBuf = Buffer.from(candidateHashHex, "hex");
  const expectedBuf = Buffer.from(expectedHashHex, "hex");

  if (candidateBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(candidateBuf, expectedBuf);
}

/** Builds a relative private report path carrying the guest share token query parameter. */
export function buildPrivateReportPath(reportId: string, shareToken: string): string {
  return `/report/${encodeURIComponent(reportId)}?token=${encodeURIComponent(shareToken)}`;
}

/** Builds a full share URL when a canonical origin is available, or a relative path otherwise. */
export function buildPrivateReportUrl(
  reportId: string,
  shareToken: string,
  origin?: string | null
): string {
  const path = buildPrivateReportPath(reportId, shareToken);
  if (!origin) {
    return path;
  }
  const normalizedOrigin = origin.replace(/\/+$/, "");
  return `${normalizedOrigin}${path}`;
}
