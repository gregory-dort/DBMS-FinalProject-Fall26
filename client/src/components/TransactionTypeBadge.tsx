import type { TransactionType } from "@/types";
import { Badge, type BadgeVariant } from "./ui/badge";

const VARIANT: Record<TransactionType, BadgeVariant> = {
  RECEIVE: "success",
  SALE: "info",
  ADJUSTMENT: "warning",
  DISPOSAL: "danger",
};

export function TransactionTypeBadge({ type }: { type: TransactionType }) {
  return <Badge variant={VARIANT[type]}>{type}</Badge>;
}
