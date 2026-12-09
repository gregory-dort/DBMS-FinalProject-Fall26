// OWNER: Greg. Thin wrappers around the stored procedures (all stock changes go through them).
// The procedures check roles, lock rows and log transactions; errors they SIGNAL are mapped
// to HTTP status codes by middleware/errors.ts.
import { callProcedure } from "../db/pool.ts";
import type {
  AdjustInput,
  AdjustResult,
  DisposeResult,
  ReceiveResult,
  ReceiveStockInput,
  SellInput,
  SellResult,
  User,
} from "../types/api.ts";

export async function receiveStock(user: User, input: ReceiveStockInput): Promise<ReceiveResult> {
  const [row] = await callProcedure<ReceiveResult>("receive_stock", [
    user.userId,
    input.productId,
    input.supplierId,
    input.lotNumber,
    input.quantity,
    input.unitCost,
    input.expirationDate,
    input.warehouseLocation ?? null,
  ]);
  return row!;
}

export async function sellProduct(user: User, input: SellInput): Promise<SellResult> {
  const [row] = await callProcedure<SellResult>("sell_product", [user.userId, input.productId, input.quantity]);
  return row!;
}

export async function adjustStock(user: User, input: AdjustInput): Promise<AdjustResult> {
  const [row] = await callProcedure<AdjustResult>("adjust_stock", [
    user.userId,
    input.batchId,
    input.quantityChange,
    input.note,
  ]);
  return row!;
}

export async function disposeExpired(user: User): Promise<DisposeResult> {
  const [row] = await callProcedure<DisposeResult>("dispose_expired", [user.userId]);
  return { batchesDisposed: Number(row?.batchesDisposed ?? 0), unitsDisposed: Number(row?.unitsDisposed ?? 0) };
}
