// OWNER: Greg. Stock changes: each endpoint calls one stored procedure.
import type {
  AdjustInput,
  AdjustResult,
  BatchFilters,
  BatchListEntry,
  DisposeResult,
  Page,
  ReceiveResult,
  ReceiveStockInput,
  SellInput,
  SellResult,
} from "../types";
import { http } from "./http";

export const getBatches = (filters: BatchFilters = {}) =>
  http.get<Page<BatchListEntry>>("/inventory/batches", { params: filters }).then((r) => r.data);

/** Any role. Creates a batch + RECEIVE transaction. */
export const receiveStock = (input: ReceiveStockInput) =>
  http.post<ReceiveResult>("/inventory/receive", input).then((r) => r.data);

/** Any role. Takes stock first-expired-first-out. */
export const sellProduct = (input: SellInput) => http.post<SellResult>("/inventory/sell", input).then((r) => r.data);

/** MANAGER/ADMIN only. */
export const adjustStock = (input: AdjustInput) =>
  http.post<AdjustResult>("/inventory/adjust", input).then((r) => r.data);

/** MANAGER/ADMIN only. Zeroes every expired batch that still has stock. */
export const disposeExpired = () => http.post<DisposeResult>("/inventory/dispose-expired").then((r) => r.data);
