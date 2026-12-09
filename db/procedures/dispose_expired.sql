-- dispose_expired(p_user_id)
--   Roles: MANAGER, ADMIN
--   For every batch with expiration_date < CURDATE() and stock > 0: set on-hand to 0
--   and write a DISPOSAL transaction (negative).
--   Returns one row: batchesDisposed, unitsDisposed.
--   Pattern + error codes: see receive_stock.sql.

USE grocery_inventory;

DROP PROCEDURE IF EXISTS dispose_expired;

DELIMITER $$

CREATE PROCEDURE dispose_expired(
    IN p_user_id INT
)
BEGIN
    DECLARE v_role    VARCHAR(20);
    DECLARE v_active  BOOLEAN;
    DECLARE v_batches INT;
    DECLARE v_units   INT;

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
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Forbidden: only managers and admins can dispose stock';
    END IF;

    START TRANSACTION;

    -- 2. Lock every expired batch that still has stock, and count them
    SELECT COUNT(*), COALESCE(SUM(quantity_on_hand), 0)
      INTO v_batches, v_units
    FROM (
        SELECT quantity_on_hand
        FROM inventory_batches
        WHERE expiration_date < CURDATE()
          AND quantity_on_hand > 0
        FOR UPDATE
    ) AS locked;

    -- 3. Log first (needs the old quantities), then zero the batches
    INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change, note)
    SELECT batch_id, p_user_id, 'DISPOSAL', -quantity_on_hand,
           CONCAT('Expired on ', DATE_FORMAT(expiration_date, '%Y-%m-%d'))
    FROM inventory_batches
    WHERE expiration_date < CURDATE()
      AND quantity_on_hand > 0;

    UPDATE inventory_batches
    SET quantity_on_hand = 0
    WHERE expiration_date < CURDATE()
      AND quantity_on_hand > 0;

    COMMIT;

    SELECT v_batches AS batchesDisposed, v_units AS unitsDisposed;
END$$

DELIMITER ;
