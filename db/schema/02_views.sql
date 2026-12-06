-- OWNER: Mohamed Anas Pathan (schema)
-- Purpose: Creates the database views used by the application to display product stock, expiring batches, and inventory dashboard summaries.
USE grocery_inventory;

-- 1. Product Stock View
CREATE OR REPLACE VIEW v_product_stock AS
SELECT
    p.product_id,
    p.name AS product_name,
    p.category_id,
    c.name AS category_name,
    p.unit_price,
    p.is_active,
    COALESCE(SUM(b.quantity_on_hand), 0) AS total_on_hand,
    p.min_stock_level,

    CASE
        WHEN COALESCE(SUM(b.quantity_on_hand), 0) <= p.min_stock_level
        THEN TRUE
        ELSE FALSE
    END AS is_low_stock,

    MIN(
        CASE
            WHEN b.quantity_on_hand > 0
            THEN b.expiration_date
            ELSE NULL
        END
    ) AS next_expiration_date

FROM products p

LEFT JOIN categories c
    ON p.category_id = c.category_id

LEFT JOIN inventory_batches b
    ON p.product_id = b.product_id

GROUP BY
    p.product_id,
    p.name,
    p.category_id,
    c.name,
    p.unit_price,
    p.is_active,
    p.min_stock_level;

-- 2. Expiring Batches View
CREATE OR REPLACE VIEW v_expiring_batches AS
SELECT
    batch_id,
    product_id,
    lot_number,
    quantity_on_hand,
    expiration_date,
    DATEDIFF(expiration_date, CURDATE()) AS days_until_expiration
FROM inventory_batches
WHERE quantity_on_hand > 0;

-- 3. Dashboard Summary View
CREATE OR REPLACE VIEW v_dashboard_summary AS
SELECT
    (SELECT COUNT(*) FROM products) AS product_count,

    (SELECT COUNT(*)
     FROM v_product_stock
     WHERE is_low_stock = TRUE) AS low_stock_count,

    (SELECT COUNT(*)
     FROM inventory_batches
     WHERE quantity_on_hand > 0
       AND expiration_date BETWEEN CURDATE()
       AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)) AS expiring_in_7_days,

    (SELECT COUNT(*)
     FROM inventory_batches
     WHERE quantity_on_hand > 0
       AND expiration_date < CURDATE()) AS expired_with_stock,

    (SELECT COALESCE(SUM(quantity_on_hand * unit_cost), 0)
     FROM inventory_batches) AS inventory_value;
    
