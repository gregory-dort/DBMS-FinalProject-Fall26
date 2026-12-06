-- OWNER: Mohamed Anas Pathan (schema)
-- Tables, keys and CHECK constraints.

USE grocery_inventory;

-- =========================================
-- 1. Categories Table
-- Stores the different product categories.
-- =========================================
CREATE TABLE categories (
    category_id INT AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,

    CONSTRAINT pk_categories PRIMARY KEY (category_id),
    CONSTRAINT uq_categories_name UNIQUE (name)
);

-- =========================================
-- 2. Suppliers Table
-- Stores information about product suppliers.
-- =========================================
CREATE TABLE suppliers (
    supplier_id INT AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,

    CONSTRAINT pk_suppliers PRIMARY KEY (supplier_id),
    CONSTRAINT uq_suppliers_name UNIQUE (name)
);

-- =========================================
-- 3. Users Table
-- Stores the users who can access the system.
-- Each user has a role that determines their permissions.
-- =========================================
CREATE TABLE users (
    user_id INT AUTO_INCREMENT,
    username VARCHAR(50) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role ENUM('CLERK', 'MANAGER', 'ADMIN') NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    password_hash VARCHAR(255) NULL,

    CONSTRAINT pk_users PRIMARY KEY (user_id),
    CONSTRAINT uq_users_username UNIQUE (username)
);

-- =========================================
-- 4. Products Table
-- Stores product details and connects each
-- product to its category.
-- =========================================
CREATE TABLE products (
    product_id INT AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,
    category_id INT NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    min_stock_level INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT pk_products PRIMARY KEY (product_id),
    CONSTRAINT uq_products_name UNIQUE (name),
    CONSTRAINT fk_products_category
        FOREIGN KEY (category_id)
        REFERENCES categories(category_id)
);

-- =========================================
-- 5. Product Suppliers Table
-- Connects products with their suppliers.
-- A product can have multiple suppliers,
-- and a supplier can provide multiple products.
-- =========================================
CREATE TABLE product_suppliers (
    product_id INT NOT NULL,
    supplier_id INT NOT NULL,
    status ENUM('Active', 'Backordered', 'Discontinued')
        NOT NULL DEFAULT 'Active',
    reorder_quantity INT NOT NULL DEFAULT 1,

    CONSTRAINT pk_product_suppliers
        PRIMARY KEY (product_id, supplier_id),

    CONSTRAINT fk_product_suppliers_product
        FOREIGN KEY (product_id)
        REFERENCES products(product_id),

    CONSTRAINT fk_product_suppliers_supplier
        FOREIGN KEY (supplier_id)
        REFERENCES suppliers(supplier_id)
);

-- =========================================
-- 6. Inventory Batches Table
-- Tracks individual product deliveries,
-- quantities, costs, and expiration dates.
-- =========================================
CREATE TABLE inventory_batches (
    batch_id INT AUTO_INCREMENT,
    product_id INT NOT NULL,
    supplier_id INT NOT NULL,
    lot_number VARCHAR(100) NOT NULL,
    quantity_received INT NOT NULL,
    quantity_on_hand INT NOT NULL,
    unit_cost DECIMAL(10,2) NOT NULL,
    received_date DATE NOT NULL,
    expiration_date DATE NOT NULL,
    warehouse_location VARCHAR(100),

    CONSTRAINT pk_inventory_batches PRIMARY KEY (batch_id),
    CONSTRAINT uq_inventory_batches_lot_number UNIQUE (lot_number),

    CONSTRAINT chk_inventory_batches_quantity
        CHECK (quantity_on_hand >= 0),

    CONSTRAINT fk_inventory_batches_product
        FOREIGN KEY (product_id)
        REFERENCES products(product_id),

    CONSTRAINT fk_inventory_batches_supplier
        FOREIGN KEY (supplier_id)
        REFERENCES suppliers(supplier_id)
);

-- =========================================
-- 7. Stock Transactions Table
-- Records all inventory movements, including
-- receiving, selling, adjustments, and disposal.
-- =========================================
CREATE TABLE stock_transactions (
    transaction_id INT AUTO_INCREMENT,
    batch_id INT NOT NULL,
    user_id INT NOT NULL,
    type ENUM('RECEIVE', 'SALE', 'ADJUSTMENT', 'DISPOSAL') NOT NULL,
    quantity_change INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    note VARCHAR(255),

    CONSTRAINT pk_stock_transactions
        PRIMARY KEY (transaction_id),

    CONSTRAINT chk_stock_transactions_quantity
        CHECK (quantity_change <> 0),

    CONSTRAINT fk_stock_transactions_batch
        FOREIGN KEY (batch_id)
        REFERENCES inventory_batches(batch_id),

    CONSTRAINT fk_stock_transactions_user
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)
);

-- =========================================
-- 8. Import Issues Table
-- Records data quality issues identified
-- during the dataset import process.
-- =========================================
CREATE TABLE import_issues (
    issue_id INT AUTO_INCREMENT,
    batch_id INT NULL,
    issue_type VARCHAR(100) NOT NULL,
    detail TEXT NOT NULL,

    CONSTRAINT pk_import_issues PRIMARY KEY (issue_id),

    CONSTRAINT fk_import_issues_batch
        FOREIGN KEY (batch_id)
        REFERENCES inventory_batches(batch_id)
);