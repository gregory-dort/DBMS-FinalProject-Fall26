// OWNER: Greg. Reads from v_dashboard_summary, v_expiring_batches, v_product_stock, import_issues.
import type { RowDataPacket } from "mysql2";
import { pool } from "../db/pool.ts";
import { PRODUCT_STOCK_COLUMNS, toProductStock } from "./products.repo.ts";
import type { DashboardSummary, ExpiringBatch, ImportIssue, ProductStock } from "../types/api.ts";

export async function getDashboardSummary(): Promise<DashboardSummary> {
    const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT
            product_count AS productCount,
            low_stock_count AS lowStockCount,
            expiring_in_7_days AS expiringIn7Days,
            expired_with_stock AS expiredWithStock,
            inventory_value AS inventoryValue
         FROM v_dashboard_summary`,
    );
    return rows[0] as DashboardSummary;
}

// parameterized query utilized here to prevent SQL injection attacks. Since 'days' parameter needs to be utilized to filter expiring batches
export async function listExpiringBatches(days: number): Promise<ExpiringBatch[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT
            e.batch_id AS batchId,
            e.product_id AS productId,
            p.name AS productName,
            e.lot_number AS lotNumber,
            e.quantity_on_hand AS quantityOnHand,
            e.expiration_date AS expirationDate,
            e.days_until_expiration AS daysUntilExpiration
         FROM v_expiring_batches e
         JOIN products p ON p.product_id = e.product_id
         WHERE e.days_until_expiration <= ?
         ORDER BY e.days_until_expiration, e.batch_id`,
         [days],
    );
    return rows as ExpiringBatch[];
}

// Column list and 0/1 → boolean conversion are shared with products.repo.ts
export async function listLowStock(): Promise<ProductStock[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT ${PRODUCT_STOCK_COLUMNS}
         FROM v_product_stock
         WHERE is_low_stock = TRUE AND is_active = TRUE
         ORDER BY total_on_hand, product_name`,
    );
    return rows.map(toProductStock);
}

// Data-quality problems flagged in the CSV during import (see db/import/03_flag_issues.sql)
export async function listImportIssues({ type }: { type?: string } = {}): Promise<ImportIssue[]> {
    let sql = `
        SELECT i.issue_id AS issueId, i.batch_id AS batchId, i.issue_type AS issueType, i.detail,
               b.product_id AS productId, p.name AS productName, b.lot_number AS lotNumber
        FROM import_issues i
        LEFT JOIN inventory_batches b ON b.batch_id = i.batch_id
        LEFT JOIN products p ON p.product_id = b.product_id`;
    const params: unknown[] = [];

    if (type) {
        sql += ` WHERE i.issue_type = ?`;
        params.push(type);
    }

    sql += ` ORDER BY i.issue_id`;
    const [rows] = await pool.query<RowDataPacket[]>(sql, params);
    return rows as ImportIssue[];
}