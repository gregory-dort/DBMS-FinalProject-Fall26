// OWNER: Greg. Reads from v_dashboard_summary, v_expiring_batches, import_issues.
// TODO: getDashboardSummary(), listExpiringBatches(days), listImportIssues({ type })
import type { RowDataPacket } from "mysql2";
import { pool } from "../db/pool.ts";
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
            batch_id AS batchId,
            product_id AS productId,
            lot_number AS lotNumber,
            quantity_on_hand AS quantityOnHand,
            expiration_date AS expirationDate,
            days_until_expiration AS daysUntilExpiration
         FROM v_expiring_batches
         WHERE days_until_expiration <= ?
         ORDER BY days_until_expiration , batch_id`,
         [days],
    );
    return rows as ExpiringBatch[];
}

export async function listLowStock(): Promise<ProductStock[]> {
    const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT
            product_id AS productId,
            product_name AS productName,
            category_id AS categoryId,
            category_name AS categoryName,
            unit_price AS unitPrice,
            is_active AS isActive,
            total_on_hand AS totalOnHand,
            min_stock_level AS minStockLevel,
            is_low_stock AS isLowStock,
            next_expiration_date AS nextExpirationDate
         FROM v_product_stock
         WHERE is_low_stock = TRUE AND is_active = TRUE
         ORDER BY total_on_hand, product_name`,
    );
    return rows.map((row) => ({
        ...row,
        //converts isActive & isLowStock to boolean values
        isActive: !!row.isActive,
        isLowStock: !!row.isLowStock,
    })) as ProductStock[];
}

// initial clean of csv data quality issues. This changes the data to fit the current date period we are in since data was sourced in 2024-2025.
export async function listImportIssues({ type }: { type?: string } = {}): Promise<ImportIssue[]> {
    let sql = `
        SELECT issue_id AS issueId, batch_id AS batchId, issue_type AS issueType, detail
        FROM import_issues`;
    const params: unknown[] = [];

    if (type) {
        sql += ` WHERE issue_type = ?`;
        params.push(type);
    }

    sql += ` ORDER BY issue_id`;
    const [rows] = await pool.query<RowDataPacket[]>(sql, params);
    return rows as ImportIssue[];
}