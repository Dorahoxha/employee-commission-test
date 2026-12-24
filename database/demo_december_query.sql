-- Standalone pgAdmin demo: execute after setup_postgres.sql.
SET search_path TO commission_demo;
-- Shared calculation used by the API, SQLite demo and PostgreSQL.
-- Period uses start INCLUSIVE, end EXCLUSIVE. No future payments counted.
-- For the simulator, the rate is selected on job completion date.
WITH payment_running AS (
    SELECT p.invoice_id, p.paid_on, p.payment_id,
           SUM(p.amount_cents) OVER (
               PARTITION BY p.invoice_id ORDER BY p.paid_on, p.payment_id
               ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
           ) AS running_cents
    FROM payments p
    WHERE p.paid_on < DATE '2027-01-01'
),
payment_summary AS (
    SELECT i.invoice_id,
           COALESCE(MAX(pr.running_cents),0) AS paid_cents,
           MIN(CASE WHEN pr.running_cents >= i.total_due_cents THEN pr.paid_on END) AS fully_paid_on
    FROM invoices i
    LEFT JOIN payment_running pr ON pr.invoice_id=i.invoice_id
    GROUP BY i.invoice_id, i.total_due_cents
),
base AS (
    SELECT i.*, b.name AS business_unit, ps.paid_cents, ps.fully_paid_on,
           r.rule_id, r.rate_bps,
           CASE WHEN i.subtotal_cents > i.material_cost_cents
                THEN i.subtotal_cents-i.material_cost_cents ELSE 0 END AS basis_cents,
           CASE WHEN ps.fully_paid_on IS NULL THEN NULL
                WHEN ps.fully_paid_on > i.completed_on THEN ps.fully_paid_on
                ELSE i.completed_on END AS eligibility_on
    FROM invoices i
    JOIN business_units b ON b.business_unit_id=i.business_unit_id
    JOIN payment_summary ps ON ps.invoice_id=i.invoice_id
    LEFT JOIN commission_rules r ON r.rule_id=(
        SELECT rr.rule_id FROM commission_rules rr
        WHERE rr.business_unit_id=i.business_unit_id
          AND rr.effective_from <= i.completed_on
          AND (rr.effective_to IS NULL OR rr.effective_to > i.completed_on)
        ORDER BY rr.effective_from DESC, rr.rule_id DESC LIMIT 1
    )
    WHERE i.employee_id=1 AND i.completed_on < DATE '2027-01-01'
),
computed AS (
    SELECT base.*,
           CASE WHEN rate_bps IS NULL THEN NULL
                ELSE CAST((basis_cents*rate_bps + 5000)/10000 AS BIGINT) END AS estimated_cents
    FROM base
)
SELECT c.*, cr.period_start AS recorded_period,
       cr.commission_cents AS recorded_cents,
       cr.applied_rate_bps AS recorded_rate_bps,
       cr.basis_cents AS recorded_basis_cents,
       CASE WHEN cr.period_start = DATE '2026-12-01' THEN 'processed'
            WHEN cr.period_start < DATE '2026-12-01' THEN 'previous'
            WHEN c.rate_bps IS NULL THEN 'missing_rule'
            WHEN c.eligibility_on IS NULL THEN 'pending'
            WHEN c.eligibility_on < DATE '2026-12-01' THEN 'previous'
            ELSE 'eligible' END AS status,
       CASE WHEN c.completed_on < DATE '2026-12-01'
                 AND c.eligibility_on >= DATE '2026-12-01' THEN 1 ELSE 0 END AS is_deferred
FROM computed c
LEFT JOIN commission_records cr ON cr.invoice_id=c.invoice_id
    AND cr.employee_id=c.employee_id AND cr.period_start < DATE '2027-01-01'
ORDER BY c.completed_on DESC, c.invoice_id DESC;
