/**
 * International compact number formatting (K / M / B).
 * - 1,000 -> 1K
 * - 10,000 -> 10K
 * - 100,000 -> 100K
 * - 1,000,000 -> 1M
 * - 10,000,000 -> 10M
 * - 100,000,000 -> 100M
 * - 1,000,000,000 -> 1B
 * Never uses Cr, CR, Crore, or Lakh abbreviations.
 */
export function formatCompactNumber(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  if (abs < 1_000) {
    return `${sign}${Math.round(abs).toLocaleString('en-US')}`;
  }

  const formatScaled = (divisor: number, suffix: string): string => {
    const rounded = Math.round((abs / divisor) * 10) / 10;
    const text = Number.isInteger(rounded)
      ? String(rounded)
      : rounded.toFixed(1).replace(/\.0$/, '');
    return `${sign}${text}${suffix}`;
  };

  if (abs >= 1_000_000_000) {
    return formatScaled(1_000_000_000, 'B');
  }
  if (abs >= 1_000_000) {
    const roundedM = Math.round((abs / 1_000_000) * 10) / 10;
    if (roundedM >= 1_000) {
      return `${sign}1B`;
    }
    return formatScaled(1_000_000, 'M');
  }
  const roundedK = Math.round((abs / 1_000) * 10) / 10;
  if (roundedK >= 1_000) {
    return `${sign}1M`;
  }
  return formatScaled(1_000, 'K');
}
