// OWNER: Greg. The audit log.
import type { Page, TransactionFilters, TransactionLogEntry } from "../types";
import { http } from "./http";

/** GET /api/transactions: newest first. Axios leaves undefined filters out of the query string. */
export const getTransactions = (filters: TransactionFilters = {}) =>
  http.get<Page<TransactionLogEntry>>("/transactions", { params: filters }).then((r) => r.data);
