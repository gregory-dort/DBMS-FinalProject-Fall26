-- Tests for the stored procedures. CHANGES DATA: run `npm run db:reset` afterwards.
-- Run after `npm run db:reset`:  mysql -u root -p grocery_inventory < db/tests/test_procedures.sql
-- (or open in MySQL Workbench). Every check prints a row with result PASS or FAIL.
--
-- Seed users: 1 admin, 2 manager1, 4 clerk1, 6 clerk3 (inactive), 999 does not exist.

USE grocery_inventory;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS test_expect_error;
DROP PROCEDURE IF EXISTS test_check;

DELIMITER $$

-- Runs p_sql and passes if it fails with a message starting with p_prefix.
CREATE PROCEDURE test_expect_error(IN p_label VARCHAR(200), IN p_sql TEXT, IN p_prefix VARCHAR(50))
BEGIN
    DECLARE CONTINUE HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @test_msg = MESSAGE_TEXT;
        SET @test_failed = 1;
    END;
    SET @test_failed = 0;
    SET @test_msg = NULL;
    SET @test_sql = p_sql;
    PREPARE stmt FROM @test_sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
    SELECT p_label AS test,
           IF(@test_failed = 1 AND @test_msg LIKE CONCAT(p_prefix, '%'), 'PASS', 'FAIL') AS result,
           @test_msg AS message;
END$$

CREATE PROCEDURE test_check(IN p_label VARCHAR(200), IN p_ok BOOLEAN)
BEGIN
    SELECT p_label AS test, IF(p_ok, 'PASS', 'FAIL') AS result;
END$$

DELIMITER ;

-- Pick a product that has sellable stock in at least two batches, to see FEFO in action.
SET @product = (
    SELECT product_id FROM inventory_batches
    WHERE quantity_on_hand > 0 AND expiration_date >= CURDATE()
    GROUP BY product_id HAVING COUNT(*) >= 2
    ORDER BY product_id LIMIT 1
);
SET @supplier = (SELECT supplier_id FROM product_suppliers WHERE product_id = @product LIMIT 1);

-- ---------------------------------------------------------------------------
-- receive_stock
-- ---------------------------------------------------------------------------
SET @tx_before = (SELECT COUNT(*) FROM stock_transactions);
CALL receive_stock(4, @product, @supplier, 'TEST-LOT-1', 40, 1.25, CURDATE() + INTERVAL 30 DAY, 'Aisle 1');
SET @new_batch = (SELECT batch_id FROM inventory_batches WHERE lot_number = 'TEST-LOT-1');
CALL test_check('receive: clerk creates batch with 40 on hand',
    (SELECT quantity_on_hand FROM inventory_batches WHERE batch_id = @new_batch) = 40);
CALL test_check('receive: writes one RECEIVE transaction',
    (SELECT COUNT(*) FROM stock_transactions WHERE batch_id = @new_batch AND type = 'RECEIVE' AND quantity_change = 40) = 1);

CALL test_expect_error('receive: inactive user is forbidden',
    'CALL receive_stock(6, 1, 1, ''TEST-LOT-2'', 5, 1, CURDATE() + INTERVAL 5 DAY, NULL)', 'Forbidden');
CALL test_expect_error('receive: unknown product is not found',
    'CALL receive_stock(4, 999999, 1, ''TEST-LOT-2'', 5, 1, CURDATE() + INTERVAL 5 DAY, NULL)', 'Not found');
CALL test_expect_error('receive: duplicate lot is a conflict',
    'CALL receive_stock(4, 1, 1, ''TEST-LOT-1'', 5, 1, CURDATE() + INTERVAL 5 DAY, NULL)', 'Conflict');
CALL test_expect_error('receive: zero quantity is rejected',
    'CALL receive_stock(4, 1, 1, ''TEST-LOT-2'', 0, 1, CURDATE() + INTERVAL 5 DAY, NULL)', 'Quantity');
CALL test_expect_error('receive: past expiration is rejected',
    'CALL receive_stock(4, 1, 1, ''TEST-LOT-2'', 5, 1, CURDATE() - INTERVAL 1 DAY, NULL)', 'Expiration');

-- ---------------------------------------------------------------------------
-- sell_product (FEFO)
-- ---------------------------------------------------------------------------
SET @sellable = (SELECT SUM(quantity_on_hand) FROM inventory_batches
                 WHERE product_id = @product AND quantity_on_hand > 0 AND expiration_date >= CURDATE());
SET @first_batch = (SELECT batch_id FROM inventory_batches
                    WHERE product_id = @product AND quantity_on_hand > 0 AND expiration_date >= CURDATE()
                    ORDER BY expiration_date, batch_id LIMIT 1);
SET @first_qty = (SELECT quantity_on_hand FROM inventory_batches WHERE batch_id = @first_batch);

-- Sell one more than the first batch holds: it must empty that batch and take 1 from the next.
SET @tx_before = (SELECT COUNT(*) FROM stock_transactions);
CALL sell_product(4, @product, @first_qty + 1);
CALL test_check('sell: soonest-expiring batch emptied first (FEFO)',
    (SELECT quantity_on_hand FROM inventory_batches WHERE batch_id = @first_batch) = 0);
CALL test_check('sell: one SALE row per batch touched (2)',
    (SELECT COUNT(*) FROM stock_transactions) - @tx_before = 2);
CALL test_check('sell: expired batches are never sold from',
    NOT EXISTS (SELECT 1 FROM stock_transactions t JOIN inventory_batches b ON b.batch_id = t.batch_id
                WHERE t.type = 'SALE' AND t.user_id = 4 AND b.expiration_date < CURDATE()));

-- Insufficient stock: nothing may change (rollback).
SET @on_hand_before = (SELECT SUM(quantity_on_hand) FROM inventory_batches WHERE product_id = @product);
SET @tx_before = (SELECT COUNT(*) FROM stock_transactions);
SET @sql = CONCAT('CALL sell_product(4, ', @product, ', 1000000)');
CALL test_expect_error('sell: too much is a conflict', @sql, 'Conflict: Insufficient stock');
CALL test_check('sell: failed sale changed nothing (rollback)',
    (SELECT SUM(quantity_on_hand) FROM inventory_batches WHERE product_id = @product) = @on_hand_before
    AND (SELECT COUNT(*) FROM stock_transactions) = @tx_before);

CALL test_expect_error('sell: inactive user is forbidden', 'CALL sell_product(6, 1, 1)', 'Forbidden');
CALL test_expect_error('sell: unknown user is forbidden', 'CALL sell_product(999, 1, 1)', 'Forbidden');
CALL test_expect_error('sell: unknown product is not found', 'CALL sell_product(4, 999999, 1)', 'Not found');

-- ---------------------------------------------------------------------------
-- adjust_stock
-- ---------------------------------------------------------------------------
CALL adjust_stock(2, @new_batch, -5, 'Damaged in transit');
CALL test_check('adjust: manager removes 5 (40 -> 35)',
    (SELECT quantity_on_hand FROM inventory_batches WHERE batch_id = @new_batch) = 35);
CALL test_check('adjust: writes an ADJUSTMENT row with the note',
    EXISTS (SELECT 1 FROM stock_transactions WHERE batch_id = @new_batch AND type = 'ADJUSTMENT'
            AND quantity_change = -5 AND note = 'Damaged in transit'));

SET @sql = CONCAT('CALL adjust_stock(4, ', @new_batch, ', -1, ''x'')');
CALL test_expect_error('adjust: clerk is forbidden', @sql, 'Forbidden');
SET @sql = CONCAT('CALL adjust_stock(2, ', @new_batch, ', -1, '''')');
CALL test_expect_error('adjust: note is required', @sql, 'A reason');
SET @sql = CONCAT('CALL adjust_stock(2, ', @new_batch, ', -100, ''count'')');
CALL test_expect_error('adjust: below zero is a conflict', @sql, 'Conflict');
SET @sql = CONCAT('CALL adjust_stock(2, ', @new_batch, ', 10, ''count'')');
CALL test_expect_error('adjust: above quantity received is a conflict', @sql, 'Conflict');
CALL test_expect_error('adjust: unknown batch is not found', 'CALL adjust_stock(2, 999999, 1, ''x'')', 'Not found');

-- ---------------------------------------------------------------------------
-- dispose_expired
-- ---------------------------------------------------------------------------
CALL test_expect_error('dispose: clerk is forbidden', 'CALL dispose_expired(4)', 'Forbidden');

SET @expired_batches = (SELECT COUNT(*) FROM inventory_batches WHERE expiration_date < CURDATE() AND quantity_on_hand > 0);
SET @tx_before = (SELECT COUNT(*) FROM stock_transactions);
CALL dispose_expired(2);
CALL test_check('dispose: no expired batch has stock left',
    NOT EXISTS (SELECT 1 FROM inventory_batches WHERE expiration_date < CURDATE() AND quantity_on_hand > 0));
CALL test_check('dispose: one DISPOSAL row per expired batch',
    (SELECT COUNT(*) FROM stock_transactions) - @tx_before = @expired_batches);
CALL dispose_expired(2);
CALL test_check('dispose: running it again does nothing',
    (SELECT COUNT(*) FROM stock_transactions) - @tx_before = @expired_batches);

-- ---------------------------------------------------------------------------
-- Integrity: every batch's on hand = SUM(quantity_change) of its transactions
-- ---------------------------------------------------------------------------
CALL test_check('integrity: on hand matches the audit log for every batch',
    NOT EXISTS (
        SELECT 1 FROM inventory_batches b
        WHERE b.quantity_on_hand <> (SELECT COALESCE(SUM(t.quantity_change), 0)
                                     FROM stock_transactions t WHERE t.batch_id = b.batch_id)));

DROP PROCEDURE test_expect_error;
DROP PROCEDURE test_check;
