-- Portable tables: PostgreSQL uses an isolated commission_demo schema.
-- All money stored as integer cents; rates stored as basis points (700=7%).
CREATE TABLE IF NOT EXISTS employees (
    employee_id INTEGER PRIMARY KEY,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS customers (
    customer_id INTEGER PRIMARY KEY,
    full_name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS business_units (
    business_unit_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS invoices (
    invoice_id INTEGER PRIMARY KEY,
    job_code TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    employee_id INTEGER NOT NULL REFERENCES employees(employee_id),
    customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
    business_unit_id INTEGER NOT NULL REFERENCES business_units(business_unit_id),
    completed_on DATE NOT NULL,
    subtotal_cents BIGINT NOT NULL CHECK (subtotal_cents >= 0),
    material_cost_cents BIGINT NOT NULL CHECK (material_cost_cents >= 0),
    total_due_cents BIGINT NOT NULL CHECK (total_due_cents > 0)
);
CREATE TABLE IF NOT EXISTS payments (
    payment_id INTEGER PRIMARY KEY,
    invoice_id INTEGER NOT NULL REFERENCES invoices(invoice_id),
    paid_on DATE NOT NULL,
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0)
);
CREATE TABLE IF NOT EXISTS commission_rules (
    rule_id INTEGER PRIMARY KEY,
    business_unit_id INTEGER NOT NULL REFERENCES business_units(business_unit_id),
    rate_bps INTEGER NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
    effective_from DATE NOT NULL,
    effective_to DATE,
    UNIQUE (business_unit_id, effective_from),
    CHECK (effective_to IS NULL OR effective_to > effective_from)
);
CREATE TABLE IF NOT EXISTS commission_periods (
    period_start DATE PRIMARY KEY,
    period_end DATE NOT NULL,
    CHECK (period_end > period_start)
);
CREATE TABLE IF NOT EXISTS commission_records (
    employee_id INTEGER NOT NULL REFERENCES employees(employee_id),
    invoice_id INTEGER NOT NULL REFERENCES invoices(invoice_id),
    period_start DATE NOT NULL REFERENCES commission_periods(period_start),
    rule_id INTEGER NOT NULL REFERENCES commission_rules(rule_id),
    basis_cents BIGINT NOT NULL,
    applied_rate_bps INTEGER NOT NULL,
    commission_cents BIGINT NOT NULL,
    eligibility_on DATE NOT NULL,
    recorded_at TEXT NOT NULL,
    PRIMARY KEY (employee_id, invoice_id)
);
CREATE INDEX IF NOT EXISTS idx_payments_invoice_date ON payments(invoice_id, paid_on, payment_id);
CREATE INDEX IF NOT EXISTS idx_invoices_employee ON invoices(employee_id, completed_on);
