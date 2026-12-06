-- OWNER: Mohamed Anas Pathan (schema)
-- Hand-written demo users for the user picker (the Kaggle data has none).
-- Purpose: Creates demo accounts for administrators, managers, clerks, and data imports.

USE grocery_inventory;

INSERT INTO users
    (username, full_name, role, is_active, password_hash)
VALUES
    ('admin', 'System Administrator', 'ADMIN', TRUE, NULL),

    ('manager1', 'John Manager', 'MANAGER', TRUE, NULL),
    ('manager2', 'Sarah Manager', 'MANAGER', TRUE, NULL),

    ('clerk1', 'Alex Clerk', 'CLERK', TRUE, NULL),
    ('clerk2', 'Emily Clerk', 'CLERK', TRUE, NULL),
    ('clerk3', 'David Clerk', 'CLERK', FALSE, NULL),

    ('system_import', 'System Import', 'ADMIN', TRUE, NULL);
    