// OWNER: Greg. The audit log: stock_transactions joined to inventory_batches / products / users.
// Read-only: rows are only ever written by the stored procedures and the import.
import type { RowDataPacket } from "mysql2";
import { pool } from "../db/pool.ts";
import type { Page, TransactionFilters, TransactionLogEntry } from "../types/api.ts";

/** One page of transactions, newest first. */
export async function listTransactions({
  productId,
  type,
  page = 1,
  pageSize = 25,
}: TransactionFilters = {}): Promise<Page<TransactionLogEntry>> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (productId !== undefined) {
    where.push("b.product_id = ?");
    params.push(productId);
  }
  if (type !== undefined) {
    where.push("t.type = ?");
    params.push(type);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const fromSql = `
    FROM stock_transactions t
    JOIN inventory_batches b ON b.batch_id = t.batch_id
    JOIN products p          ON p.product_id = b.product_id
    JOIN users u             ON u.user_id = t.user_id
    ${whereSql}`;

  const [countRows] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total ${fromSql}`, params);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       t.transaction_id  AS transactionId,
       t.batch_id        AS batchId,
       t.user_id         AS userId,
       t.type,
       t.quantity_change AS quantityChange,
       t.created_at      AS createdAt,
       t.note,
       b.product_id      AS productId,
       p.name            AS productName,
       b.lot_number      AS lotNumber,
       u.username,
       u.full_name       AS userFullName
     ${fromSql}
     ORDER BY t.created_at DESC, t.transaction_id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return { items: rows as TransactionLogEntry[], total: Number(countRows[0].total), page, pageSize };
}
