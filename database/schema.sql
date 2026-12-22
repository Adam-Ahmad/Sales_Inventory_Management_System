-- ==========================================
-- 1. MULTI-USER & ROLE MANAGEMENT
-- ==========================================
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'manager', 'cashier')),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- ==========================================
-- 2. CUSTOMERS & SUPPLIERS
-- ==========================================
CREATE TABLE suppliers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    contact_person VARCHAR(120),
    phone VARCHAR(30),
    email VARCHAR(150),
    address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE customers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    email VARCHAR(150),
    address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- ==========================================
-- 3. INVENTORY & PRODUCTS
-- ==========================================
CREATE TABLE categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL
);
CREATE TABLE products (
    id SERIAL PRIMARY KEY,
    sku VARCHAR(60) UNIQUE NOT NULL,
    name VARCHAR(180) NOT NULL,
    category_id INT REFERENCES categories(id) ON DELETE
    SET NULL,
        supplier_id INT REFERENCES suppliers(id) ON DELETE
    SET NULL,
        cost_price NUMERIC(12, 2) NOT NULL CHECK (cost_price >= 0),
        selling_price NUMERIC(12, 2) NOT NULL CHECK (selling_price >= 0),
        stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
        reorder_level INT NOT NULL DEFAULT 5,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- ==========================================
-- 4. PURCHASES (STOCK REPLENISHMENT)
-- ==========================================
CREATE TABLE purchases (
    id SERIAL PRIMARY KEY,
    reference_no VARCHAR(50) UNIQUE NOT NULL,
    supplier_id INT REFERENCES suppliers(id) ON DELETE RESTRICT,
    user_id INT REFERENCES users(id) ON DELETE RESTRICT,
    total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'received' CHECK (status IN ('pending', 'received', 'cancelled')),
    purchase_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notes TEXT
);
CREATE TABLE purchase_items (
    id SERIAL PRIMARY KEY,
    purchase_id INT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_cost NUMERIC(12, 2) NOT NULL CHECK (unit_cost >= 0),
    line_total NUMERIC(12, 2) GENERATED ALWAYS AS (quantity * unit_cost) STORED
);
-- ==========================================
-- 5. SALES & INVOICES
-- ==========================================
CREATE TABLE invoices (
    id SERIAL PRIMARY KEY,
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    customer_id INT REFERENCES customers(id) ON DELETE
    SET NULL,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        subtotal NUMERIC(12, 2) NOT NULL,
        discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
        total_amount NUMERIC(12, 2) NOT NULL,
        amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
        payment_method VARCHAR(30) NOT NULL CHECK (
            payment_method IN ('cash', 'card', 'mobile_money', 'bank_transfer')
        ),
        status VARCHAR(20) NOT NULL CHECK (status IN ('paid', 'partial', 'unpaid', 'void')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE invoice_items (
    id SERIAL PRIMARY KEY,
    invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL,
    cost_price NUMERIC(12, 2) NOT NULL,
    -- Snapshot at sale time for accurate historical profit
    line_total NUMERIC(12, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED
);
-- ==========================================
-- 6. STOCK AUDIT LOG & EXPENSES
-- ==========================================
CREATE TABLE stock_movements (
    id SERIAL PRIMARY KEY,
    product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE
    SET NULL,
        movement_type VARCHAR(20) NOT NULL CHECK (
            movement_type IN ('sale', 'purchase', 'adjustment', 'return')
        ),
        quantity_change INT NOT NULL,
        -- Positive for stock-in, negative for stock-out
        reference_id INT,
        -- invoice_id or purchase_id
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE expenses (
    id SERIAL PRIMARY KEY,
    category VARCHAR(80) NOT NULL,
    -- e.g., Rent, Utilities, Salaries, Transport
    description TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    user_id INT REFERENCES users(id) ON DELETE
    SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- ==========================================
-- 7. INDEXES & REPORTING VIEWS
-- ==========================================
CREATE INDEX idx_invoices_created_at ON invoices(created_at);
CREATE INDEX idx_expenses_date ON expenses(expense_date);
CREATE INDEX idx_stock_movements_product ON stock_movements(product_id);
CREATE VIEW v_low_stock_products AS
SELECT p.id,
    p.sku,
    p.name,
    p.stock_quantity,
    p.reorder_level,
    s.name AS supplier_name,
    s.phone AS supplier_phone
FROM products p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
WHERE p.is_active = TRUE
    AND p.stock_quantity <= p.reorder_level;