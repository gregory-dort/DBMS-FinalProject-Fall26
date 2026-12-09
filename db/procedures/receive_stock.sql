-- receive_stock(p_user_id, p_product_id, p_supplier_id, p_lot_number, p_quantity,
--               p_unit_cost, p_expiration_date, p_warehouse_location)
--   Roles: CLERK, MANAGER, ADMIN
--   Creates a batch + a RECEIVE transaction. Returns the new batch_id (SELECT at the end).
--   If the product/supplier pair is not in product_suppliers yet, it is added as 'Active'.
--
-- Every procedure follows this pattern:
--   DROP PROCEDURE IF EXISTS ...;
--   DELIMITER $$
--   CREATE PROCEDURE ...
--   BEGIN
--     DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
--     -- 1. check user is active and has an allowed role, else SIGNAL '45000' 'Forbidden: ...'
--     START TRANSACTION;
--     -- 2. validate + lock rows (SELECT ... FOR UPDATE)
--     -- 3. write changes + INSERT INTO stock_transactions
--     COMMIT;
--   END$$
--   DELIMITER ;
--
-- Error messages must start with a code the API maps to HTTP status:
--   'Forbidden: ...'  → 403    'Not found: ...' → 404
--   'Conflict: ...'   → 409    anything else from SIGNAL → 400

USE grocery_inventory;

DROP PROCEDURE IF EXISTS receive_stock;

DELIMITER $$

CREATE PROCEDURE receive_stock(
    IN p_user_id            INT,
    IN p_product_id         INT,
    IN p_supplier_id        INT,
    IN p_lot_number         VARCHAR(100),
    IN p_quantity           INT,
    IN p_unit_cost          DECIMAL(10,2),
    IN p_expiration_date    DATE,
    IN p_warehouse_location VARCHAR(100)
)
BEGIN
    DECLARE v_role       VARCHAR(20);
    DECLARE v_active     BOOLEAN;
    DECLARE v_product_ok BOOLEAN;
    DECLARE v_batch_id   INT;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    -- 1. Role check
    SET v_role   = (SELECT role      FROM users WHERE user_id = p_user_id);
    SET v_active = (SELECT is_active FROM users WHERE user_id = p_user_id);
    IF v_role IS NULL OR NOT v_active THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Forbidden: unknown or inactive user';
    END IF;
    IF v_role NOT IN ('CLERK', 'MANAGER', 'ADMIN') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Forbidden: role cannot receive stock';
    END IF;

    -- Input checks (400)
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Quantity must be greater than zero';
    END IF;
    IF p_unit_cost IS NULL OR p_unit_cost < 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unit cost cannot be negative';
    END IF;
    IF p_lot_number IS NULL OR TRIM(p_lot_number) = '' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Lot number is required';
    END IF;
    IF p_expiration_date IS NULL OR p_expiration_date < CURDATE() THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Expiration date must be today or later';
    END IF;

    START TRANSACTION;

    -- 2. Validate + lock
    SET v_product_ok = (SELECT is_active FROM products WHERE product_id = p_product_id FOR UPDATE);
    IF v_product_ok IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not found: product';
    END IF;
    IF NOT v_product_ok THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Conflict: product is inactive';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = p_supplier_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not found: supplier';
    END IF;
    IF EXISTS (SELECT 1 FROM inventory_batches WHERE lot_number = TRIM(p_lot_number)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Conflict: lot number already exists';
    END IF;

    -- 3. Write
    INSERT INTO inventory_batches
        (product_id, supplier_id, lot_number, quantity_received, quantity_on_hand,
         unit_cost, received_date, expiration_date, warehouse_location)
    VALUES
        (p_product_id, p_supplier_id, TRIM(p_lot_number), p_quantity, p_quantity,
         p_unit_cost, CURDATE(), p_expiration_date, NULLIF(TRIM(p_warehouse_location), ''));

    SET v_batch_id = LAST_INSERT_ID();

    INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change, note)
    VALUES (v_batch_id, p_user_id, 'RECEIVE', p_quantity, CONCAT('Received lot ', TRIM(p_lot_number)));

    INSERT IGNORE INTO product_suppliers (product_id, supplier_id, status, reorder_quantity)
    VALUES (p_product_id, p_supplier_id, 'Active', p_quantity);

    COMMIT;

    SELECT v_batch_id AS batchId;
END$$

DELIMITER ;
