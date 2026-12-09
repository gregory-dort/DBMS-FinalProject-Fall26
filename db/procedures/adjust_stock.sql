-- adjust_stock(p_user_id, p_batch_id, p_quantity_change, p_note)
--   Roles: MANAGER, ADMIN
--   Cycle-count corrections / damage. p_note is required. Result must stay >= 0
--   and <= quantity_received. Writes an ADJUSTMENT transaction.
--   Returns one row: batchId, quantityOnHand (after the change).
--   Pattern + error codes: see receive_stock.sql.

USE grocery_inventory;

DROP PROCEDURE IF EXISTS adjust_stock;

DELIMITER $$

CREATE PROCEDURE adjust_stock(
    IN p_user_id         INT,
    IN p_batch_id        INT,
    IN p_quantity_change INT,
    IN p_note            VARCHAR(255)
)
BEGIN
    DECLARE v_role     VARCHAR(20);
    DECLARE v_active   BOOLEAN;
    DECLARE v_on_hand  INT;
    DECLARE v_received INT;
    DECLARE v_new      INT;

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
    IF v_role NOT IN ('MANAGER', 'ADMIN') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Forbidden: only managers and admins can adjust stock';
    END IF;

    IF p_quantity_change IS NULL OR p_quantity_change = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Quantity change cannot be zero';
    END IF;
    IF p_note IS NULL OR TRIM(p_note) = '' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A reason (note) is required for adjustments';
    END IF;

    START TRANSACTION;

    -- 2. Lock the batch
    SELECT quantity_on_hand, quantity_received
      INTO v_on_hand, v_received
    FROM inventory_batches
    WHERE batch_id = p_batch_id
    FOR UPDATE;

    IF v_on_hand IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not found: batch';
    END IF;

    SET v_new = v_on_hand + p_quantity_change;
    IF v_new < 0 OR v_new > v_received THEN
        SET @adj_msg = CONCAT('Conflict: on hand would become ', v_new,
                              ' (allowed 0 to ', v_received, ')');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = @adj_msg;
    END IF;

    -- 3. Write
    UPDATE inventory_batches
    SET quantity_on_hand = v_new
    WHERE batch_id = p_batch_id;

    INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change, note)
    VALUES (p_batch_id, p_user_id, 'ADJUSTMENT', p_quantity_change, TRIM(p_note));

    COMMIT;

    SELECT p_batch_id AS batchId, v_new AS quantityOnHand;
END$$

DELIMITER ;
