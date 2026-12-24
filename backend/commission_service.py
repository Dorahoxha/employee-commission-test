"""Application services for the simulated employee commission workflow."""
from datetime import date, datetime, timezone
from database import connect, execute, rows, SQL_DIR

CALCULATION = (SQL_DIR / "commission_query.sql").read_text()


def period_dates(period):
    if len(period) != 7 or period[4] != "-":
        raise ValueError("Use a month in YYYY-MM format")
    start = date.fromisoformat(period + "-01")
    end = date(start.year + (start.month == 12), start.month % 12 + 1, 1)
    return start, end


def find_employee(conn, employee_id):
    result = rows(conn, "SELECT * FROM employees WHERE employee_id=:employee_id", {"employee_id": employee_id})
    if not result:
        raise LookupError("Employee not found")
    return result[0]


def candidates(conn, employee_id, period):
    start, end = period_dates(period)
    return rows(conn, CALCULATION, {"employee_id": employee_id, "start_date": start, "end_date": end})


def iso(value):
    return value.isoformat() if isinstance(value, date) else value


def serialize_job(row):
    processed = row["status"] == "processed"
    amount = row["recorded_cents"] if processed else row["estimated_cents"]
    basis = row["recorded_basis_cents"] if processed else row["basis_cents"]
    rate = row["recorded_rate_bps"] if processed else row["rate_bps"]
    return {
        "invoice_id": row["invoice_id"], "job_code": row["job_code"],
        "description": row["description"], "business_unit": row["business_unit"],
        "completed_on": iso(row["completed_on"]), "fully_paid_on": iso(row["fully_paid_on"]),
        "eligibility_on": iso(row["eligibility_on"]), "status": row["status"],
        "is_deferred": bool(row["is_deferred"]), "subtotal_cents": int(row["subtotal_cents"]),
        "material_cost_cents": int(row["material_cost_cents"]),
        "total_due_cents": int(row["total_due_cents"]), "paid_cents": int(row["paid_cents"]),
        "outstanding_cents": max(0, int(row["total_due_cents"] - row["paid_cents"])),
        "commission_basis_cents": int(basis), "rate_bps": None if rate is None else int(rate),
        "commission_cents": None if amount is None else int(amount),
    }


def snapshot(employee_id, period):
    start, end = period_dates(period)
    with connect() as conn:
        employee = find_employee(conn, employee_id)
        jobs = [serialize_job(x) for x in candidates(conn, employee_id, period)]
        previous_start = date(start.year - (start.month == 1), (start.month - 2) % 12 + 1, 1)
        previous = rows(conn, "SELECT COALESCE(SUM(commission_cents),0) AS total FROM commission_records WHERE employee_id=:employee_id AND period_start=:previous_start", {"employee_id":employee_id, "previous_start":previous_start})[0]["total"]
    eligible = [j for j in jobs if j["status"] in {"eligible", "processed"}]
    pending = [j for j in jobs if j["status"] == "pending"]
    total = lambda entries: sum(j["commission_cents"] or 0 for j in entries)
    return {
        "employee": employee, "period": period, "period_start": start.isoformat(), "period_end_exclusive": end.isoformat(),
        "eligible_cents": total(eligible),
        "current_job_cents": total([j for j in eligible if not j["is_deferred"]]),
        "deferred_cents": total([j for j in eligible if j["is_deferred"]]),
        "pending_cents": total(pending), "processed_cents": total([j for j in eligible if j["status"] == "processed"]),
        "previous_period_processed_cents": int(previous), "jobs": [j for j in jobs if j["status"] != "previous"],
        "missing_rule_count": sum(j["status"] == "missing_rule" for j in jobs),
    }


def history(employee_id):
    with connect() as conn:
        find_employee(conn, employee_id)
        result = rows(conn, """
            SELECT cr.*, i.job_code, i.description, b.name AS business_unit
            FROM commission_records cr
            JOIN invoices i ON i.invoice_id=cr.invoice_id
            JOIN business_units b ON b.business_unit_id=i.business_unit_id
            WHERE cr.employee_id=:employee_id
            ORDER BY cr.period_start DESC, cr.invoice_id
        """, {"employee_id": employee_id})
    return [{k: iso(v) for k, v in item.items()} for item in result]


def process_period(employee_id, period):
    """Training admin operation: save eligible snapshots; repeated calls are safe."""
    start, end = period_dates(period)
    with connect() as conn:
        find_employee(conn, employee_id)
        execute(conn, "INSERT INTO commission_periods VALUES (:start_date,:end_date) ON CONFLICT DO NOTHING", {"start_date":start, "end_date":end})
        count = 0
        for row in candidates(conn, employee_id, period):
            if row["status"] != "eligible":
                continue
            data = {
                "employee_id":employee_id, "invoice_id":row["invoice_id"],
                "period_start":start, "rule_id":row["rule_id"], "basis_cents":row["basis_cents"],
                "rate_bps":row["rate_bps"], "commission_cents":row["estimated_cents"],
                "eligibility_on":date.fromisoformat(str(row["eligibility_on"])),
                "recorded_at":datetime.now(timezone.utc).isoformat(),
            }
            cursor = execute(conn, """
                INSERT INTO commission_records
                (employee_id,invoice_id,period_start,rule_id,basis_cents,applied_rate_bps,commission_cents,eligibility_on,recorded_at)
                VALUES (:employee_id,:invoice_id,:period_start,:rule_id,:basis_cents,:rate_bps,:commission_cents,:eligibility_on,:recorded_at)
                ON CONFLICT (employee_id, invoice_id) DO NOTHING
            """, data)
            count += cursor.rowcount
        return count


def settle_training_invoice():
    with connect() as conn:
        cursor = execute(conn, "INSERT INTO payments VALUES (7,3,:paid_on,60000) ON CONFLICT (payment_id) DO NOTHING", {"paid_on":date(2026,12,15)})
        return cursor.rowcount == 1
