-- Run in pgAdmin Query Tool connected to commission_training_db.
BEGIN;
CREATE SCHEMA IF NOT EXISTS commission_demo;
SET search_path TO commission_demo;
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
-- Fictional training data. Re-running does not overwrite records.
INSERT INTO employees VALUES (1,'John Smith','Technician'),(2,'Maya Reed','Sales representative') ON CONFLICT DO NOTHING;
INSERT INTO customers VALUES (1,'Sample Customer A'),(2,'Sample Customer B'),(3,'Sample Customer C'),(4,'Sample Customer D'),(5,'Sample Customer E') ON CONFLICT DO NOTHING;
INSERT INTO business_units VALUES (1,'New Doors'),(2,'Other') ON CONFLICT DO NOTHING;
INSERT INTO commission_rules VALUES (1,1,700,'2020-01-01',NULL),(2,2,2000,'2020-01-01',NULL) ON CONFLICT DO NOTHING;
INSERT INTO invoices VALUES
(1,'J001','New door installation',1,1,1,'2026-12-02',200000,50000,200000),
(2,'J002','Garage door repair',1,2,2,'2026-11-20',100000,30000,100000),
(3,'J003','Service maintenance',1,3,2,'2026-12-06',150000,50000,150000),
(4,'J004','Previous service call',1,4,2,'2026-11-10',50000,10000,50000),
(5,'J005','New door sale',2,5,1,'2026-12-07',300000,100000,300000)
ON CONFLICT DO NOTHING;
INSERT INTO payments VALUES
(1,1,'2026-12-04',200000),
(2,2,'2026-11-25',40000),
(3,2,'2026-12-05',60000),
(4,3,'2026-12-09',90000),
(5,4,'2026-11-12',50000),
(6,5,'2026-12-10',300000)
ON CONFLICT DO NOTHING;
INSERT INTO commission_periods VALUES ('2026-11-01','2026-12-01') ON CONFLICT DO NOTHING;
INSERT INTO commission_records VALUES (1,4,'2026-11-01',2,40000,2000,8000,'2026-11-12','2026-11-30T17:00:00Z') ON CONFLICT DO NOTHING;
COMMIT;
