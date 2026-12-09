-- sell_product(p_user_id, p_product_id, p_quantity)
--   Roles: CLERK, MANAGER, ADMIN
--   Takes stock FEFO (first-expired, first-out) across batches, skipping expired ones.
--   Candidate batches are locked with SELECT ... FOR UPDATE; one SALE transaction per batch touched.
--   SIGNAL 'Conflict: Insufficient stock: requested X, available Y' if not enough.
--   Returns one row: quantitySold, batchesUsed.
--   Pattern + error codes: see receive_stock.sql.

USE grocery_inventory;

DROP PROCEDURE IF EXISTS sell_product;

DELIMITER $$

CREATE PROCEDURE sell_product(
    IN p_user_id    INT,
    IN p_product_id INT,
    IN p_quantity   INT
)
BEGIN
    DECLARE v_role       VARCHAR(20);
    DECLARE v_active     BOOLEAN;
    DECLARE v_product_ok BOOLEAN;
    DECLARE v_available  INT;
    DECLARE v_remaining  INT;
    DECLARE v_batch_id   INT;
    DECLARE v_on_hand    INT;
    DECLARE v_take       INT;
    DECLARE v_batches    INT DEFAULT 0;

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
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Forbidden: role cannot sell';
    END IF;

    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Quantity must be greater than zero';
    END IF;

    START TRANSACTION;

    -- 2. Validate + lock every sellable batch of this product
    SET v_product_ok = (SELECT is_active FROM products WHERE product_id = p_product_id);
    IF v_product_ok IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not found: product';
    END IF;
    IF NOT v_product_ok THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Conflict: product is inactive';
    END IF;

    SET v_available = (
        SELECT COALESCE(SUM(quantity_on_hand), 0)
        FROM (
            SELECT quantity_on_hand
            FROM inventory_batches
            WHERE product_id = p_product_id
              AND quantity_on_hand > 0
              AND expiration_date >= CURDATE()
            FOR UPDATE
        ) AS locked
    );

    IF v_available < p_quantity THEN
        SET @sell_msg = CONCAT('Conflict: Insufficient stock: requested ', p_quantity,
                               ', available ', v_available);
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = @sell_msg;
    END IF;

    -- 3. Take from the soonest-expiring batch first until the request is filled
    SET v_remaining = p_quantity;
    WHILE v_remaining > 0 DO
        SELECT batch_id, quantity_on_hand
          INTO v_batch_id, v_on_hand
        FROM inventory_batches
        WHERE product_id = p_product_id
          AND quantity_on_hand > 0
          AND expiration_date >= CURDATE()
        ORDER BY expiration_date, batch_id
        LIMIT 1
        FOR UPDATE;

        SET v_take = LEAST(v_on_hand, v_remaining);

        UPDATE inventory_batches
        SET quantity_on_hand = quantity_on_hand - v_take
        WHERE batch_id = v_batch_id;

        INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change, note)
        VALUES (v_batch_id, p_user_id, 'SALE', -v_take, NULL);

        SET v_remaining = v_remaining - v_take;
        SET v_batches = v_batches + 1;
    END WHILE;

    COMMIT;

    SELECT p_quantity AS quantitySold, v_batches AS batchesUsed;
END$$

DELIMITER ;
