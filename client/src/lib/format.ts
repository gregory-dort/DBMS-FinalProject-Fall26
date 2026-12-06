/** Display formatting. The API sends raw values; pages format them only when showing them. */

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const integer = new Intl.NumberFormat("en-US");

/** 1234.5 → "$1,234.50" */
export const formatCurrency = (value: number) => currency.format(value);

/** 12500 → "12,500" */
export const formatNumber = (value: number) => integer.format(value);

/** "2026-11-18" → "Nov 18, 2026". Built from the parts to avoid a time-zone shift. */
export function formatDate(value: string | null): string {
  if (!value) return "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** "2026-11-18 14:03:00" → "Nov 18, 2026, 2:03 PM" */
export function formatDateTime(value: string): string {
  const [date, time = "00:00"] = value.split(" ");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** daysUntilExpiration → "Expired 3 days ago" / "Expires today" / "Expires in 1 day" */
export function expiresText(days: number): string {
  const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  if (days < 0) return `Expired ${plural(-days)} ago`;
  if (days === 0) return "Expires today";
  return `Expires in ${plural(days)}`;
}
