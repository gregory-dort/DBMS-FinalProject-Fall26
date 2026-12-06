// OWNER: Greg. Reads from suppliers / product_suppliers / products.
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db/pool.ts";
import type { SupplierDetails, SupplierInput, SupplierProduct, SupplierSummary } from "../types/api.ts";

/** Every supplier with the number of products it supplies (0 included, hence the LEFT JOIN). */
export async function listSuppliers(): Promise<SupplierSummary[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT
       s.supplier_id        AS supplierId,
       s.name,
       COUNT(ps.product_id) AS productCount
     FROM suppliers s
     LEFT JOIN product_suppliers ps ON ps.supplier_id = s.supplier_id
     GROUP BY s.supplier_id, s.name
     ORDER BY s.name`,
  );
  return rows as SupplierSummary[];
}

/** One supplier with the products it supplies, or null if the id doesn't exist. */
export async function getSupplier(supplierId: number): Promise<SupplierDetails | null> {
  const [supplierRows] = await pool.query<RowDataPacket[]>(
    `SELECT supplier_id AS supplierId, name FROM suppliers WHERE supplier_id = ?`,
    [supplierId],
  );
  if (supplierRows.length === 0) return null;

  const [productRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       p.product_id        AS productId,
       p.name              AS productName,
       ps.status,
       ps.reorder_quantity AS reorderQuantity
     FROM product_suppliers ps
     JOIN products p ON p.product_id = ps.product_id
     WHERE ps.supplier_id = ?
     ORDER BY p.name`,
    [supplierId],
  );

  return { ...(supplierRows[0] as SupplierDetails), products: productRows as SupplierProduct[] };
}

/** Inserts a supplier and returns its new id. A duplicate name becomes a 409 (ER_DUP_ENTRY). */
export async function createSupplier(input: SupplierInput): Promise<number> {
  const [result] = await pool.query<ResultSetHeader>(`INSERT INTO suppliers (name) VALUES (?)`, [input.name]);
  return result.insertId;
}

/** Renames a supplier. Does nothing if the id doesn't exist (the route then answers 404). */
export async function updateSupplier(supplierId: number, input: SupplierInput): Promise<void> {
  await pool.query(`UPDATE suppliers SET name = ? WHERE supplier_id = ?`, [input.name, supplierId]);
}
