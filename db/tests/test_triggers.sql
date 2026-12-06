-- OWNER: Tyler Poulin
-- Tests for db/schema/03_triggers.sql.
-- Run in MySQL Workbench after npm run db:reset.
-- Test records are rolled back when the tests finish or fail.

USE grocery_inventory;

DROP PROCEDURE IF EXISTS test_tyler_triggers;
DROP PROCEDURE IF EXISTS test_tyler_trigger_rejection;

DELIMITER $$

-- Run a statement and check that it produces the expected trigger error.
CREATE PROCEDURE test_tyler_trigger_rejection(
    IN p_test VARCHAR(100),
    IN p_sql TEXT,
    IN p_expected VARCHAR(128)
)
BEGIN
    DECLARE actual_message TEXT DEFAULT NULL;
    DECLARE failure_message VARCHAR(128);

    SET @trigger_test_sql = p_sql;
    PREPARE trigger_test_stmt FROM @trigger_test_sql;

    BEGIN
        DECLARE CONTINUE HANDLER FOR SQLSTATE '45000'
        BEGIN
            GET DIAGNOSTICS CONDITION 1 actual_message = MESSAGE_TEXT;
        END;

        EXECUTE trigger_test_stmt;
    END;

    DEALLOCATE PREPARE trigger_test_stmt;

    IF NOT (actual_message <=> p_expected) THEN
        SET failure_message = LEFT(CONCAT('Failed: ', p_test,
            ' | Got: ', COALESCE(actual_message, 'no error')), 128);
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = failure_message;
    END IF;

    INSERT INTO trigger_test_results (test_name, result)
    VALUES (p_test, 'PASS');
END$$

CREATE PROCEDURE test_tyler_triggers()
BEGIN
    DECLARE test_suffix VARCHAR(36);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS trigger_test_results;
        RESIGNAL;
    END;

    DROP TEMPORARY TABLE IF EXISTS trigger_test_results;
    CREATE TEMPORARY TABLE trigger_test_results (
        test_id INT AUTO_INCREMENT PRIMARY KEY,
        test_name VARCHAR(100) NOT NULL,
        result VARCHAR(10) NOT NULL
    );

    START TRANSACTION;

    -- Set up independent test records, even if the import has no data.
    SET test_suffix = UUID();

    INSERT INTO categories (name)
    VALUES (CONCAT('Trigger test category ', test_suffix));
    SET @test_category_id = LAST_INSERT_ID();

    INSERT INTO suppliers (name)
    VALUES (CONCAT('Trigger test supplier ', test_suffix));
    SET @test_supplier_id = LAST_INSERT_ID();

    INSERT INTO users (username, full_name, role, is_active)
    VALUES (CONCAT('test_', test_suffix), 'Trigger Test User', 'ADMIN', TRUE);
    SET @test_user_id = LAST_INSERT_ID();

    INSERT INTO products (name, category_id, unit_price, min_stock_level)
    VALUES (CONCAT('Trigger test product ', test_suffix), @test_category_id, 4.99, 10);
    SET @test_product_id = LAST_INSERT_ID();

    INSERT INTO product_suppliers (product_id, supplier_id)
    VALUES (@test_product_id, @test_supplier_id);

    INSERT INTO inventory_batches
        (product_id, supplier_id, lot_number, quantity_received,
         quantity_on_hand, unit_cost, received_date, expiration_date)
    VALUES (@test_product_id, @test_supplier_id, CONCAT('TEST-', test_suffix),
            100, 100, 2.50, '2026-12-06', '2026-12-20');
    SET @test_batch_id = LAST_INSERT_ID();

    INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change)
    VALUES (@test_batch_id, @test_user_id, 'RECEIVE', 100);
     SET @test_transaction_id = LAST_INSERT_ID();

    INSERT INTO trigger_test_results (test_name, result) VALUES
        ('Valid product insert', 'PASS'),
        ('Valid inventory batch insert', 'PASS'),
        ('Valid RECEIVE transaction insert', 'PASS');

    -- Valid updates and transactions, including both adjustment directions.
    UPDATE products SET unit_price = 5.49, min_stock_level = 15
    WHERE product_id = @test_product_id;

    UPDATE inventory_batches
    SET quantity_on_hand = 90, expiration_date = '2026-12-21'
    WHERE batch_id = @test_batch_id;

    INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change)
    VALUES (@test_batch_id, @test_user_id, 'SALE', -10);

    UPDATE inventory_batches SET quantity_on_hand = 92
    WHERE batch_id = @test_batch_id;
    INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change)
    VALUES (@test_batch_id, @test_user_id, 'ADJUSTMENT', 2);

    UPDATE inventory_batches SET quantity_on_hand = 90
    WHERE batch_id = @test_batch_id;
    INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change)
    VALUES (@test_batch_id, @test_user_id, 'ADJUSTMENT', -2);

    UPDATE inventory_batches SET quantity_on_hand = 0
    WHERE batch_id = @test_batch_id;
    INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change)
    VALUES (@test_batch_id, @test_user_id, 'DISPOSAL', -90);

    UPDATE stock_transactions SET note = 'Valid update'
    WHERE transaction_id = @test_transaction_id;

    INSERT INTO trigger_test_results (test_name, result) VALUES
        ('Valid product update', 'PASS'),
        ('Valid inventory batch update', 'PASS'),
        ('Valid SALE transaction', 'PASS'),
        ('Valid positive ADJUSTMENT', 'PASS'),
        ('Valid negative ADJUSTMENT', 'PASS'),
        ('Valid DISPOSAL transaction', 'PASS'),
        ('Valid stock transaction update', 'PASS');

    -- Invalid inventory batch inserts.
    SET @batch_insert = 'INSERT INTO inventory_batches (product_id, supplier_id, lot_number, quantity_received, quantity_on_hand, unit_cost, received_date, expiration_date) VALUES (@test_product_id, @test_supplier_id, UUID(), ';

    CALL test_tyler_trigger_rejection('Reject expiration before received date on insert',
        CONCAT(@batch_insert, '100, 100, 2.50, ''2026-12-06'', ''2026-12-01'')'),
        'Expiration date cannot be before received date');
    CALL test_tyler_trigger_rejection('Reject zero received quantity on insert',
        CONCAT(@batch_insert, '0, 0, 2.50, ''2026-12-06'', ''2026-12-20'')'),
        'Received quantity must be greater than zero');
    CALL test_tyler_trigger_rejection('Reject negative received quantity on insert',
        CONCAT(@batch_insert, '-1, 0, 2.50, ''2026-12-06'', ''2026-12-20'')'),
        'Received quantity must be greater than zero');
    CALL test_tyler_trigger_rejection('Reject negative on-hand quantity on insert',
        CONCAT(@batch_insert, '100, -1, 2.50, ''2026-12-06'', ''2026-12-20'')'),
        'Invalid quantity on hand');
    CALL test_tyler_trigger_rejection('Reject on-hand greater than received on insert',
        CONCAT(@batch_insert, '100, 101, 2.50, ''2026-12-06'', ''2026-12-20'')'),
        'Invalid quantity on hand');
    CALL test_tyler_trigger_rejection('Reject negative unit cost on insert',
        CONCAT(@batch_insert, '100, 100, -1, ''2026-12-06'', ''2026-12-20'')'),
        'Unit cost cannot be negative');

    -- Invalid inventory batch updates.
    CALL test_tyler_trigger_rejection('Reject expiration before received date on update',
        'UPDATE inventory_batches SET expiration_date = ''2026-12-01'' WHERE batch_id = @test_batch_id',
        'Expiration date cannot be before received date');
    CALL test_tyler_trigger_rejection('Reject received date after expiration on update',
        'UPDATE inventory_batches SET received_date = ''2026-12-22'' WHERE batch_id = @test_batch_id',
        'Expiration date cannot be before received date');
    CALL test_tyler_trigger_rejection('Reject zero received quantity on update',
        'UPDATE inventory_batches SET quantity_received = 0 WHERE batch_id = @test_batch_id',
        'Received quantity must be greater than zero');
    CALL test_tyler_trigger_rejection('Reject negative received quantity on update',
        'UPDATE inventory_batches SET quantity_received = -1 WHERE batch_id = @test_batch_id',
        'Received quantity must be greater than zero');
    CALL test_tyler_trigger_rejection('Reject negative on-hand quantity on update',
        'UPDATE inventory_batches SET quantity_on_hand = -1 WHERE batch_id = @test_batch_id',
        'Invalid quantity on hand');
    CALL test_tyler_trigger_rejection('Reject on-hand greater than received on update',
        'UPDATE inventory_batches SET quantity_on_hand = 101 WHERE batch_id = @test_batch_id',
        'Invalid quantity on hand');
    CALL test_tyler_trigger_rejection('Reject negative unit cost on update',
        'UPDATE inventory_batches SET unit_cost = -1 WHERE batch_id = @test_batch_id',
        'Unit cost cannot be negative');

    -- Invalid product inserts and updates.
    CALL test_tyler_trigger_rejection('Reject negative product price on insert',
        'INSERT INTO products (name, category_id, unit_price, min_stock_level) VALUES (UUID(), @test_category_id, -1, 10)',
        'Product price cannot be negative');
    CALL test_tyler_trigger_rejection('Reject negative minimum stock on insert',
        'INSERT INTO products (name, category_id, unit_price, min_stock_level) VALUES (UUID(), @test_category_id, 4.99, -1)',
        'Minimum stock level cannot be negative');
    CALL test_tyler_trigger_rejection('Reject negative product price on update',
        'UPDATE products SET unit_price = -1 WHERE product_id = @test_product_id',
        'Product price cannot be negative');
    CALL test_tyler_trigger_rejection('Reject negative minimum stock on update',
        'UPDATE products SET min_stock_level = -1 WHERE product_id = @test_product_id',
        'Minimum stock level cannot be negative');
        
    -- Invalid stock transaction inserts and updates.
    SET @transaction_insert = 'INSERT INTO stock_transactions (batch_id, user_id, type, quantity_change) VALUES (@test_batch_id, @test_user_id, ';

    CALL test_tyler_trigger_rejection('Reject zero transaction quantity on insert',
        CONCAT(@transaction_insert, '''ADJUSTMENT'', 0)'),
        'Transaction quantity cannot be zero');
    CALL test_tyler_trigger_rejection('Reject negative RECEIVE on insert',
        CONCAT(@transaction_insert, '''RECEIVE'', -1)'),
        'Receiving stock requires a positive quantity');
    CALL test_tyler_trigger_rejection('Reject positive SALE on insert',
        CONCAT(@transaction_insert, '''SALE'', 1)'),
        'Sales and disposals require a negative quantity');
    CALL test_tyler_trigger_rejection('Reject positive DISPOSAL on insert',
        CONCAT(@transaction_insert, '''DISPOSAL'', 1)'),
        'Sales and disposals require a negative quantity');
    CALL test_tyler_trigger_rejection('Reject zero transaction quantity on update',
        'UPDATE stock_transactions SET quantity_change = 0 WHERE transaction_id = @test_transaction_id',
        'Transaction quantity cannot be zero');
    CALL test_tyler_trigger_rejection('Reject negative RECEIVE on update',
        'UPDATE stock_transactions SET quantity_change = -1 WHERE transaction_id = @test_transaction_id',
        'Receiving stock requires a positive quantity');
    CALL test_tyler_trigger_rejection('Reject positive SALE on update',
        'UPDATE stock_transactions SET type = ''SALE'' WHERE transaction_id = @test_transaction_id',
        'Sales and disposals require a negative quantity');
    CALL test_tyler_trigger_rejection('Reject positive DISPOSAL on update',
        'UPDATE stock_transactions SET type = ''DISPOSAL'' WHERE transaction_id = @test_transaction_id',
        'Sales and disposals require a negative quantity');

    -- Verify failed statements did not modify our original valid records.
    IF NOT EXISTS (
        SELECT 1 FROM inventory_batches
        WHERE batch_id = @test_batch_id AND quantity_received = 100
          AND quantity_on_hand = 0 AND unit_cost = 2.50
          AND received_date = '2026-12-06' AND expiration_date = '2026-12-21'
    ) OR NOT EXISTS (
        SELECT 1 FROM products WHERE product_id = @test_product_id
          AND unit_price = 5.49 AND min_stock_level = 15
    ) OR NOT EXISTS (
        SELECT 1 FROM stock_transactions WHERE transaction_id = @test_transaction_id
          AND type = 'RECEIVE' AND quantity_change = 100
    ) OR (SELECT COUNT(*) FROM stock_transactions WHERE batch_id = @test_batch_id) <> 5
      OR (SELECT COUNT(*) FROM inventory_batches WHERE product_id = @test_product_id) <> 1
      OR (SELECT COUNT(*) FROM products WHERE category_id = @test_category_id) <> 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Failed: rejected statements changed test data';
    END IF;

    INSERT INTO trigger_test_results (test_name, result)
    VALUES ('Rejected statements did not change valid data', 'PASS');

    SELECT test_id, test_name, result FROM trigger_test_results ORDER BY test_id;
    SELECT COUNT(*) AS tests_passed FROM trigger_test_results;

    ROLLBACK;
    DROP TEMPORARY TABLE trigger_test_results;
END$$

DELIMITER ;

CALL test_tyler_triggers();

DROP PROCEDURE IF EXISTS test_tyler_triggers;
DROP PROCEDURE IF EXISTS test_tyler_trigger_rejection;
