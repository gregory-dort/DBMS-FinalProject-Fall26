-- Data cleaning step 2: INSERT ... SELECT from staging into the real tables.
-- Runs BEFORE 03_triggers.sql, so the dirty rows flagged in 03_flag_issues.sql are kept as-is.

USE grocery_inventory;

-- categories: every non-blank category in the CSV
INSERT INTO categories (name)
SELECT DISTINCT catagory
FROM staging_inventory
WHERE catagory <> ''
ORDER BY catagory;

-- suppliers: by name (the CSV's Supplier_ID is random per row, so it is ignored)
INSERT INTO suppliers (name)
SELECT DISTINCT supplier_name
FROM staging_inventory
ORDER BY supplier_name;

-- products: one per name, with the rules from 03_flag_issues.sql
INSERT INTO products (name, category_id, unit_price, min_stock_level)
SELECT sp.product_name, c.category_id, sp.median_price, sp.min_stock_level
FROM staging_products sp
JOIN categories c ON c.name = sp.category
ORDER BY sp.product_name;

-- product_suppliers: one per (product, supplier); status and reorder quantity from the most recent row
INSERT INTO product_suppliers (product_id, supplier_id, status, reorder_quantity)
SELECT p.product_id, su.supplier_id, latest.status, latest.reorder_qty
FROM (
    SELECT product_name, supplier_name, status, reorder_qty,
           ROW_NUMBER() OVER (PARTITION BY product_name, supplier_name
                              ORDER BY received_on DESC, row_num DESC) AS rn
    FROM staging_inventory
) latest
JOIN products  p  ON p.name  = latest.product_name
JOIN suppliers su ON su.name = latest.supplier_name
WHERE latest.rn = 1;

-- inventory_batches: one per CSV row. lot_number = the CSV's Product_ID.
-- Received = what is on hand now + what was already sold; unit_cost = the row's price as-is.
INSERT INTO inventory_batches
    (product_id, supplier_id, lot_number, quantity_received, quantity_on_hand,
     unit_cost, received_date, expiration_date, warehouse_location)
SELECT p.product_id, su.supplier_id, s.product_id, s.stock + s.sales, s.stock,
       s.price, s.received_on, s.expires_on, s.warehouse_location
FROM staging_inventory s
JOIN products  p  ON p.name  = s.product_name
JOIN suppliers su ON su.name = s.supplier_name
ORDER BY s.row_num;

-- stock_transactions: a RECEIVE and a SALE per batch, so on hand = SUM(quantity_change)
SET @import_user = (SELECT user_id FROM users WHERE username = 'system_import');

INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change, created_at, note)
SELECT b.batch_id, @import_user, 'RECEIVE', b.quantity_received,
       TIMESTAMP(b.received_date, '08:00:00'), 'Imported from CSV'
FROM inventory_batches b
ORDER BY b.batch_id;

INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change, created_at, note)
SELECT b.batch_id, @import_user, 'SALE', b.quantity_on_hand - b.quantity_received,
       TIMESTAMP(DATE_ADD(b.received_date, INTERVAL 1 DAY), '12:00:00'), 'Imported from CSV (sales volume)'
FROM inventory_batches b
WHERE b.quantity_received > b.quantity_on_hand
ORDER BY b.batch_id;

-- import_issues: the flags, linked to their batch through the lot number
INSERT INTO import_issues (batch_id, issue_type, detail)
SELECT b.batch_id, i.issue_type, i.detail
FROM staging_issues i
JOIN staging_inventory s ON s.row_num = i.row_num
JOIN inventory_batches b ON b.lot_number = s.product_id
ORDER BY i.issue_type, b.batch_id;

-- Staging is no longer needed
DROP TABLE staging_issues;
DROP TABLE staging_products;
DROP TABLE staging_inventory;
