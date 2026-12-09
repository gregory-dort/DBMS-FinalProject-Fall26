// OWNER: Greg. Read-only list of inventory_batches for the Inventory page.
// Stock changes never happen here: they go through the stored procedures (services/inventory.service.ts).
import type { RowDataPacket } from "mysql2";
import { pool } from "../db/pool.ts";
import type { BatchFilters, BatchListEntry, Page } from "../types/api.ts";

/** One page of batches, soonest expiration first. */
export async function listBatches({
  search,
  supplierId,
  status = "in-stock",
  days = 7,
  page = 1,
  pageSize = 25,
}: BatchFilters = {}): Promise<Page<BatchListEntry>> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    where.push("(p.name LIKE ? OR b.lot_number LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }
  if (supplierId !== undefined) {
    where.push("b.supplier_id = ?");
    params.push(supplierId);
  }
  if (status === "in-stock") {
    where.push("b.quantity_on_hand > 0");
  } else if (status === "expiring") {
    where.push("b.quantity_on_hand > 0 AND b.expiration_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)");
    params.push(days);
  } else if (status === "expired") {
    where.push("b.quantity_on_hand > 0 AND b.expiration_date < CURDATE()");
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const fromSql = `
    FROM inventory_batches b
    JOIN products  p ON p.product_id  = b.product_id
    JOIN suppliers s ON s.supplier_id = b.supplier_id
    ${whereSql}`;

  const [countRows] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total ${fromSql}`, params);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       b.batch_id           AS batchId,
       b.product_id         AS productId,
       b.supplier_id        AS supplierId,
       b.lot_number         AS lotNumber,
       b.quantity_received  AS quantityReceived,
       b.quantity_on_hand   AS quantityOnHand,
       b.unit_cost          AS unitCost,
       b.received_date      AS receivedDate,
       b.expiration_date    AS expirationDate,
       b.warehouse_location AS warehouseLocation,
       p.name               AS productName,
       s.name               AS supplierName,
       DATEDIFF(b.expiration_date, CURDATE()) AS daysUntilExpiration
     ${fromSql}
     ORDER BY b.expiration_date, b.batch_id
     LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return { items: rows as BatchListEntry[], total: Number(countRows[0].total), page, pageSize };
}
