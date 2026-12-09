import type { BadgeVariant } from "@/components/ui/badge";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const integer = new Intl.NumberFormat("en-US");

export const formatMoney = (n: number) => money.format(n);
const wholeMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const formatWholeMoney = (n: number) => wholeMoney.format(n);
export const formatInt = (n: number) => integer.format(n);

/** "2026-12-09" → "Dec 9, 2026". Parsed as a local date so it never shifts a day. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** "2026-12-09 14:03:11" → "Dec 9, 2026, 2:03 PM" */
export function formatDateTime(value: string): string {
  const d = new Date(value.replace(" ", "T"));
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Today as "YYYY-MM-DD" in local time. */
export function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days from today until a "YYYY-MM-DD" date (negative = in the past). */
export function daysUntil(value: string): number {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  const target = new Date(y!, m! - 1, d!).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}

/** Badge text + color for a batch's expiration. */
export function expiryStatus(days: number): { label: string; variant: BadgeVariant } {
  if (days < 0) return { label: `Expired ${-days}d ago`, variant: "danger" };
  if (days === 0) return { label: "Expires today", variant: "danger" };
  if (days <= 7) return { label: `${days}d left`, variant: "warning" };
  if (days <= 30) return { label: `${days}d left`, variant: "info" };
  return { label: `${days}d left`, variant: "secondary" };
}

export function supplierStatusVariant(status: "Active" | "Backordered" | "Discontinued"): BadgeVariant {
  return status === "Active" ? "success" : status === "Backordered" ? "warning" : "secondary";
}
