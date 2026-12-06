
-- OWNER: Tyler Poulin
-- Triggers for inventory batches, products and stock transactions.
-- Created after the data import to preserve existing historical records.

USE grocery_inventory;

DROP TRIGGER IF EXISTS trg_batches_check_expiration;
DROP TRIGGER IF EXISTS trg_batches_update_expiration;
DROP TRIGGER IF EXISTS trg_products_validate_insert;
DROP TRIGGER IF EXISTS trg_products_validate_update;
DROP TRIGGER IF EXISTS trg_transactions_validate_insert;
DROP TRIGGER IF EXISTS trg_transactions_validate_update;

DELIMITER $$

-- 1. Validate new inventory batches.
CREATE TRIGGER trg_batches_check_expiration
BEFORE INSERT ON inventory_batches
FOR EACH ROW
BEGIN
    IF NEW.expiration_date < NEW.received_date THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Expiration date cannot be before received date';
    END IF;

    IF NEW.quantity_received <= 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Received quantity must be greater than zero';
    END IF;

    IF NEW.quantity_on_hand < 0
        OR NEW.quantity_on_hand > NEW.quantity_received THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Invalid quantity on hand';
    END IF;

    IF NEW.unit_cost < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Unit cost cannot be negative';
    END IF;
END$$


-- 2. Validate updates to existing inventory batches.
-- Only validate dates when they change so imported batches
-- with invalid dates can still have their stock updated.
CREATE TRIGGER trg_batches_update_expiration
BEFORE UPDATE ON inventory_batches
FOR EACH ROW
BEGIN
    IF (NEW.expiration_date <> OLD.expiration_date
        OR NEW.received_date <> OLD.received_date)
        AND NEW.expiration_date < NEW.received_date THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Expiration date cannot be before received date';
    END IF;

    IF NEW.quantity_received <> OLD.quantity_received
        AND NEW.quantity_received <= 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Received quantity must be greater than zero';
    END IF;

    IF (NEW.quantity_on_hand <> OLD.quantity_on_hand
        OR NEW.quantity_received <> OLD.quantity_received)
        AND (NEW.quantity_on_hand < 0
        OR NEW.quantity_on_hand > NEW.quantity_received) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Invalid quantity on hand';
    END IF;

    IF NEW.unit_cost <> OLD.unit_cost
        AND NEW.unit_cost < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Unit cost cannot be negative';
    END IF;
END$$


-- 3. Validate new products.
CREATE TRIGGER trg_products_validate_insert
BEFORE INSERT ON products
FOR EACH ROW
BEGIN
    IF NEW.unit_price < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Product price cannot be negative';
    END IF;

    IF NEW.min_stock_level < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Minimum stock level cannot be negative';
    END IF;
END$$


-- 4. Validate updates to existing products.
CREATE TRIGGER trg_products_validate_update
BEFORE UPDATE ON products
FOR EACH ROW
BEGIN
    IF NEW.unit_price <> OLD.unit_price
        AND NEW.unit_price < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Product price cannot be negative';
    END IF;

    IF NEW.min_stock_level <> OLD.min_stock_level
        AND NEW.min_stock_level < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Minimum stock level cannot be negative';
    END IF;
END$$


-- 5. Validate new stock transactions.
-- Receiving adds stock, sales and disposals remove stock,
-- and adjustments can either add or remove stock.
CREATE TRIGGER trg_transactions_validate_insert
BEFORE INSERT ON stock_transactions
FOR EACH ROW
BEGIN
    IF NEW.quantity_change = 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Transaction quantity cannot be zero';
    END IF;

    IF NEW.type = 'RECEIVE'
        AND NEW.quantity_change < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Receiving stock requires a positive quantity';
    END IF;

    IF NEW.type IN ('SALE', 'DISPOSAL')
        AND NEW.quantity_change > 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Sales and disposals require a negative quantity';
    END IF;
END$$


-- 6. Validate updates to existing stock transactions.
CREATE TRIGGER trg_transactions_validate_update
BEFORE UPDATE ON stock_transactions
FOR EACH ROW
BEGIN
    IF NEW.quantity_change = 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Transaction quantity cannot be zero';
    END IF;

    IF NEW.type = 'RECEIVE'
        AND NEW.quantity_change < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Receiving stock requires a positive quantity';
    END IF;

    IF NEW.type IN ('SALE', 'DISPOSAL')
        AND NEW.quantity_change > 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Sales and disposals require a negative quantity';
    END IF;
END$$

DELIMITER ;
