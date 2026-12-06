// OWNER: Greg. Reads from v_product_stock / products / product_suppliers / inventory_batches.
// Catalog edits (create/update) are plain INSERT/UPDATE: they are not stock changes, so no procedure is needed.
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db/pool.ts";
import type {
  Batch,
  Page,
  ProductDetails,
  ProductFilters,
  ProductInput,
  ProductStock,
  ProductSupplier,
  ProductUpdate,
} from "../types/api.ts";

/** Every v_product_stock column, aliased to the ProductStock field names. Shared with reports.repo.ts. */
export const PRODUCT_STOCK_COLUMNS = `
  product_id           AS productId,
  product_name         AS productName,
  category_id          AS categoryId,
  category_name        AS categoryName,
  unit_price           AS unitPrice,
  is_active            AS isActive,
  total_on_hand        AS totalOnHand,
  min_stock_level      AS minStockLevel,
  is_low_stock         AS isLowStock,
  next_expiration_date AS nextExpirationDate`;

/** MySQL returns booleans as 0/1, so convert them. */
export function toProductStock(row: RowDataPacket): ProductStock {
  return { ...row, isActive: !!row.isActive, isLowStock: !!row.isLowStock } as ProductStock;
}

/** One page of products, filtered. Each condition pushed to `where` has its values pushed to `params` in the same order. */
export async function listProducts({
  search,
  categoryId,
  lowStock,
  page = 1,
  pageSize = 25,
}: ProductFilters = {}): Promise<Page<ProductStock>> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (search) {
    where.push("product_name LIKE ?");
    params.push(`%${search}%`);
  }
  if (categoryId !== undefined) {
    where.push("category_id = ?");
    params.push(categoryId);
  }
  if (lowStock) {
    where.push("is_low_stock = TRUE");
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [countRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM v_product_stock ${whereSql}`,
    params,
  );
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ${PRODUCT_STOCK_COLUMNS}
     FROM v_product_stock
     ${whereSql}
     ORDER BY product_name, product_id
     LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return { items: rows.map(toProductStock), total: Number(countRows[0].total), page, pageSize };
}

/** One product with its batches (soonest expiration first) and suppliers, or null if the id doesn't exist. */
export async function getProduct(productId: number): Promise<ProductDetails | null> {
  const [productRows] = await pool.query<RowDataPacket[]>(
    `SELECT ${PRODUCT_STOCK_COLUMNS} FROM v_product_stock WHERE product_id = ?`,
    [productId],
  );
  if (productRows.length === 0) return null;

  const [batchRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       batch_id           AS batchId,
       product_id         AS productId,
       supplier_id        AS supplierId,
       lot_number         AS lotNumber,
       quantity_received  AS quantityReceived,
       quantity_on_hand   AS quantityOnHand,
       unit_cost          AS unitCost,
       received_date      AS receivedDate,
       expiration_date    AS expirationDate,
       warehouse_location AS warehouseLocation
     FROM inventory_batches
     WHERE product_id = ?
     ORDER BY expiration_date, batch_id`,
    [productId],
  );

  const [supplierRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       ps.product_id       AS productId,
       ps.supplier_id      AS supplierId,
       s.name              AS supplierName,
       ps.status,
       ps.reorder_quantity AS reorderQuantity
     FROM product_suppliers ps
     JOIN suppliers s ON s.supplier_id = ps.supplier_id
     WHERE ps.product_id = ?
     ORDER BY s.name`,
    [productId],
  );

  return {
    ...toProductStock(productRows[0]),
    batches: batchRows as Batch[],
    suppliers: supplierRows as ProductSupplier[],
  };
}

/**
 * Inserts a product and returns its new id.
 * A duplicate name (ER_DUP_ENTRY → 409) or an unknown categoryId (ER_NO_REFERENCED_ROW_2 → 400)
 * is turned into the right HTTP error by middleware/errors.ts.
 */
export async function createProduct(input: ProductInput): Promise<number> {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO products (name, category_id, unit_price, min_stock_level)
     VALUES (?, ?, ?, ?)`,
    [input.name, input.categoryId, input.unitPrice, input.minStockLevel ?? 0],
  );
  return result.insertId;
}

/** Maps each updatable field to its column. Column names come from here, never from the request. */
const UPDATE_COLUMNS: Record<keyof ProductUpdate, string> = {
  name: "name",
  categoryId: "category_id",
  unitPrice: "unit_price",
  minStockLevel: "min_stock_level",
  isActive: "is_active",
};

/** Updates only the fields present in `changes`. Does nothing if `changes` is empty or the id doesn't exist. */
export async function updateProduct(productId: number, changes: ProductUpdate): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [];

  for (const field of Object.keys(UPDATE_COLUMNS) as (keyof ProductUpdate)[]) {
    if (changes[field] !== undefined) {
      sets.push(`${UPDATE_COLUMNS[field]} = ?`);
      params.push(changes[field]);
    }
  }
  if (sets.length === 0) return;

  await pool.query(`UPDATE products SET ${sets.join(", ")} WHERE product_id = ?`, [...params, productId]);
}
