-- Simulates the final installment for J003. Safe to re-run.
INSERT INTO commission_demo.payments (payment_id, invoice_id, paid_on, amount_cents)
VALUES (7, 3, '2026-12-15', 60000)
ON CONFLICT (payment_id) DO NOTHING;

SELECT * FROM commission_demo.payments WHERE invoice_id=3 ORDER BY paid_on;
