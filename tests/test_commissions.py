"""Integration tests using a fresh disposable SQLite database for each test."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from datetime import date

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from fastapi.testclient import TestClient
from database import connect, execute
from commission_service import snapshot, process_period, settle_training_invoice, history
from main import app


class CommissionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old = {k:os.environ.get(k) for k in ("DB_MODE","SQLITE_PATH")}
        os.environ["DB_MODE"] = "sqlite"
        os.environ["SQLITE_PATH"] = str(Path(self.temp.name) / "test.sqlite3")

    def tearDown(self):
        for k,v in self.old.items():
            if v is None: os.environ.pop(k,None)
            else: os.environ[k]=v
        self.temp.cleanup()

    def test_december_breakdown(self):
        data=snapshot(1,"2026-12")
        self.assertEqual(data["eligible_cents"],24500)
        self.assertEqual(data["deferred_cents"],14000)
        self.assertEqual(data["pending_cents"],20000)
        self.assertEqual(data["previous_period_processed_cents"],8000)
        jobs={j["job_code"]:j for j in data["jobs"]}
        self.assertEqual(jobs["J001"]["rate_bps"],700)
        self.assertEqual(jobs["J002"]["rate_bps"],2000)
        self.assertEqual(jobs["J002"]["fully_paid_on"],"2026-12-05")
        self.assertEqual(jobs["J003"]["outstanding_cents"],60000)
        self.assertNotIn("J004",jobs)

    def test_payment_unlocks_commission(self):
        self.assertTrue(settle_training_invoice())
        self.assertFalse(settle_training_invoice())
        data=snapshot(1,"2026-12")
        self.assertEqual(data["eligible_cents"],44500)
        self.assertEqual(data["pending_cents"],0)

    def test_november_as_of_excludes_december_payment(self):
        data=snapshot(1,"2026-11")
        self.assertEqual(data["eligible_cents"],8000)
        self.assertEqual(data["pending_cents"],14000)
        self.assertEqual(next(j for j in data["jobs"] if j["job_code"]=="J002")["paid_cents"],40000)

    def test_duplicate_processing_is_prevented(self):
        self.assertEqual(process_period(1,"2026-12"),2)
        self.assertEqual(process_period(1,"2026-12"),0)
        self.assertEqual(len(history(1)),3)
        self.assertEqual(snapshot(1,"2026-12")["processed_cents"],24500)

    def test_historical_rate_preserved(self):
        process_period(1,"2026-12")
        with connect() as conn:
            execute(conn,"UPDATE commission_rules SET rate_bps=1000 WHERE rule_id=2")
        records=history(1)
        self.assertEqual(next(r for r in records if r["job_code"]=="J002")["applied_rate_bps"],2000)
        self.assertEqual(snapshot(1,"2026-12")["eligible_cents"],24500)

    def test_employee_isolation(self):
        self.assertEqual(snapshot(2,"2026-12")["eligible_cents"],14000)
        self.assertTrue(all(j["job_code"]=="J005" for j in snapshot(2,"2026-12")["jobs"]))

    def test_full_payment_before_completion(self):
        with connect() as conn:
            execute(conn,"UPDATE payments SET paid_on=:d WHERE payment_id=1",{"d":date(2026,11,30)})
        job=next(j for j in snapshot(1,"2026-12")["jobs"] if j["job_code"]=="J001")
        self.assertEqual(job["eligibility_on"],"2026-12-02")
        self.assertFalse(job["is_deferred"])

    def test_api_and_pdf(self):
        client=TestClient(app)
        self.assertEqual(client.get("/health").json()["database"],"sqlite")
        self.assertIn("Commission Portal", client.get("/preview").text)
        self.assertEqual(client.get("/employees/1/summary").json()["eligible_cents"],24500)
        self.assertEqual(len(client.get("/employees/1/commissions").json()),2)
        self.assertEqual(len(client.get("/employees/1/pending").json()),1)
        self.assertEqual(client.get("/employees/99/summary").status_code,404)
        self.assertEqual(client.get("/employees/1/summary?period=bad").status_code,400)
        pdf=client.get("/employees/1/statement")
        self.assertEqual(pdf.status_code,200)
        self.assertTrue(pdf.content.startswith(b"%PDF"))
        self.assertEqual(pdf.headers["content-type"],"application/pdf")

if __name__ == "__main__":
    unittest.main()
