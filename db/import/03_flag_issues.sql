-- Data cleaning step 1: convert types in staging and record problems. Rows are KEPT as-is.
--
-- Rules (documented for the report):
--   Dates    The CSV's received AND expiration dates both fall in Feb 2024 – Feb 2025, so a single
--            fixed offset would leave every batch expired. Instead the received dates are mapped
--            (in order) onto the 60 days ending one week ago, and every expiration date keeps its
--            original distance from its received date (shelf life). Dirty rows whose expiration
--            is before their received date stay that way, and so they show up as expired.
--   Price    '$4.60' -> 4.60
--   Product  category        = the product's most common non-blank category
--            unit_price      = the median price across the product's rows (robust to outliers)
--            min_stock_level = the highest Reorder_Level among the product's rows
--   Flags    EXPIRES_BEFORE_RECEIVED  expiration_date < date_received
--            MISSING_CATEGORY         blank category
--            CATEGORY_MISMATCH        category differs from the product's most common category
--            PRICE_OUTLIER            price > 3x or < 1/3 of the product's median price
--   Dropped  percentage, inventory_turnover_rate, last_order_date, supplier_id (random per row).

USE grocery_inventory;

-- 1. Typed columns
ALTER TABLE staging_inventory
    ADD COLUMN received_raw   DATE,
    ADD COLUMN expiration_raw DATE,
    ADD COLUMN received_on    DATE,
    ADD COLUMN expires_on     DATE,
    ADD COLUMN price          DECIMAL(10,2),
    ADD COLUMN stock          INT,
    ADD COLUMN sales          INT,
    ADD COLUMN reorder_lvl    INT,
    ADD COLUMN reorder_qty    INT;

UPDATE staging_inventory
SET product_name   = TRIM(product_name),
    catagory       = TRIM(catagory),
    supplier_name  = TRIM(supplier_name),
    received_raw   = STR_TO_DATE(date_received, '%c/%e/%Y'),
    expiration_raw = STR_TO_DATE(expiration_date, '%c/%e/%Y'),
    price          = CAST(REPLACE(TRIM(unit_price), '$', '') AS DECIMAL(10,2)),
    stock          = CAST(stock_quantity AS SIGNED),
    sales          = CAST(sales_volume AS SIGNED),
    reorder_lvl    = CAST(reorder_level AS SIGNED),
    reorder_qty    = CAST(reorder_quantity AS SIGNED);

-- 2. Date shift (see the rule above)
SET @max_received = (SELECT MAX(received_raw) FROM staging_inventory);
SET @span_days    = (SELECT GREATEST(DATEDIFF(MAX(received_raw), MIN(received_raw)), 1) FROM staging_inventory);

UPDATE staging_inventory
SET received_on = DATE_SUB(CURDATE(),
        INTERVAL 7 + ROUND(DATEDIFF(@max_received, received_raw) * 60 / @span_days) DAY);

UPDATE staging_inventory
SET expires_on = DATE_ADD(received_on, INTERVAL DATEDIFF(expiration_raw, received_raw) DAY);

-- 3. One row per product: category, median price, min stock level
DROP TABLE IF EXISTS staging_products;

CREATE TABLE staging_products (
    product_name    VARCHAR(100) PRIMARY KEY,
    category        VARCHAR(50),
    median_price    DECIMAL(10,2),
    min_stock_level INT
);

INSERT INTO staging_products (product_name, category)
SELECT product_name, catagory
FROM (
    SELECT product_name,
           catagory,
           ROW_NUMBER() OVER (PARTITION BY product_name ORDER BY COUNT(*) DESC, catagory) AS rn
    FROM staging_inventory
    WHERE catagory <> ''
    GROUP BY product_name, catagory
) ranked
WHERE rn = 1;

UPDATE staging_products sp
JOIN (
    SELECT product_name, ROUND(AVG(price), 2) AS median_price
    FROM (
        SELECT product_name,
               price,
               ROW_NUMBER() OVER (PARTITION BY product_name ORDER BY price) AS rn,
               COUNT(*)     OVER (PARTITION BY product_name)               AS cnt
        FROM staging_inventory
    ) ordered
    WHERE rn IN (FLOOR((cnt + 1) / 2), CEIL((cnt + 1) / 2))
    GROUP BY product_name
) m ON m.product_name = sp.product_name
JOIN (
    SELECT product_name, MAX(reorder_lvl) AS max_reorder_level
    FROM staging_inventory
    GROUP BY product_name
) r ON r.product_name = sp.product_name
SET sp.median_price    = m.median_price,
    sp.min_stock_level = r.max_reorder_level;

-- 4. Flags (linked to batch_id in 04_normalize.sql, once batches exist)
DROP TABLE IF EXISTS staging_issues;

CREATE TABLE staging_issues (
    row_num    INT NOT NULL,
    issue_type VARCHAR(100) NOT NULL,
    detail     TEXT NOT NULL
);

INSERT INTO staging_issues (row_num, issue_type, detail)
SELECT row_num,
       'EXPIRES_BEFORE_RECEIVED',
       CONCAT(product_name, ' lot ', product_id, ': received ', date_received,
              ' but expires ', expiration_date, ' (in the original CSV)')
FROM staging_inventory
WHERE expiration_raw < received_raw;

INSERT INTO staging_issues (row_num, issue_type, detail)
SELECT s.row_num,
       'MISSING_CATEGORY',
       CONCAT(s.product_name, ' lot ', s.product_id, ': blank category; product filed under ', sp.category)
FROM staging_inventory s
JOIN staging_products sp ON sp.product_name = s.product_name
WHERE s.catagory = '';

INSERT INTO staging_issues (row_num, issue_type, detail)
SELECT s.row_num,
       'CATEGORY_MISMATCH',
       CONCAT(s.product_name, ' lot ', s.product_id, ': listed under "', s.catagory,
              '" but the product is usually "', sp.category, '"')
FROM staging_inventory s
JOIN staging_products sp ON sp.product_name = s.product_name
WHERE s.catagory <> '' AND s.catagory <> sp.category;

INSERT INTO staging_issues (row_num, issue_type, detail)
SELECT s.row_num,
       'PRICE_OUTLIER',
       CONCAT(s.product_name, ' lot ', s.product_id, ': price $', s.price,
              ' vs median $', sp.median_price)
FROM staging_inventory s
JOIN staging_products sp ON sp.product_name = s.product_name
WHERE s.price > sp.median_price * 3 OR s.price < sp.median_price / 3;
