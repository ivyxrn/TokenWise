export interface FormatUsdOptions {
  /** Text displayed when the value is null, undefined, or non-finite. Defaults to `"Unavailable"`. */
  fallback?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export interface FormatPercentOptions {
  /** Text displayed when the value is null, undefined, or non-finite. Defaults to `"Unavailable"`. */
  fallback?: string;
  fractionDigits?: number;
}

/**
 * Formats a USD monetary value or returns a fallback label (`"Unavailable"` by default)
 * when the price is `null`, `undefined`, or non-finite. Never converts `null` to `$0.00`.
 */
export function formatUsdOrNull(
  value: number | null | undefined,
  options: FormatUsdOptions = {}
): string {
  const fallback = options.fallback ?? "Unavailable";
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }

  const normalized = value === 0 ? 0 : value;
  const abs = Math.abs(normalized);

  const defaultMaxDecimals =
    abs > 0 && abs < 0.0001 ? 6 : abs > 0 && abs < 0.01 ? 4 : 2;
  const minimumFractionDigits = options.minimumFractionDigits ?? 2;
  const maximumFractionDigits = Math.max(
    minimumFractionDigits,
    options.maximumFractionDigits ?? defaultMaxDecimals
  );

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(normalized);
}

/**
 * Formats a percentage value (0-100 scale) or returns `"Unavailable"` when `null`.
 */
export function formatPercentOrNull(
  value: number | null | undefined,
  options: FormatPercentOptions = {}
): string {
  const fallback = options.fallback ?? "Unavailable";
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }

  const normalized = value === 0 ? 0 : value;
  const fractionDigits = options.fractionDigits ?? 1;

  return `${normalized.toFixed(fractionDigits)}%`;
}
