"""Read-only employee API for simulated training data, not production payroll."""
from io import BytesIO
from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from database import mode, connect, rows
from commission_service import snapshot, history

app = FastAPI(title="Employee Commission Portal", description="Fictional training data only. No production authentication.", version="1.0")
# Local training web preview only. Production requires restricted origins and auth.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])


def safe_snapshot(employee_id, period):
    try:
        return snapshot(employee_id, period)
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except LookupError as exc:
        raise HTTPException(404, str(exc))


@app.get("/health")
def health():
    with connect() as conn:
        rows(conn, "SELECT 1")
    return {"status": "running", "database": mode(), "training": True}


@app.get("/employees/{employee_id}/summary")
def summary(employee_id: int, period: str = "2026-12"):
    return safe_snapshot(employee_id, period)


@app.get("/employees/{employee_id}/commissions")
def commissions(employee_id: int, period: str = "2026-12"):
    return [j for j in safe_snapshot(employee_id, period)["jobs"] if j["status"] in {"eligible","processed"}]


@app.get("/employees/{employee_id}/pending")
def pending(employee_id: int, period: str = "2026-12"):
    return [j for j in safe_snapshot(employee_id, period)["jobs"] if j["status"] in {"pending","missing_rule"}]


@app.get("/employees/{employee_id}/history")
def employee_history(employee_id: int):
    try:
        return history(employee_id)
    except LookupError as exc:
        raise HTTPException(404, str(exc))


@app.get("/employees/{employee_id}/statement")
def statement(employee_id: int, period: str = "2026-12"):
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    data = safe_snapshot(employee_id, period)
    money = lambda c: "—" if c is None else f"${c/100:,.2f}"
    buffer = BytesIO()
    styles = getSampleStyleSheet()
    story = [
        Paragraph("Employee Commission Statement", styles["Title"]),
        Paragraph(f"{data['employee']['full_name']} | {period}", styles["Heading2"]),
        Paragraph("TRAINING PREVIEW — not an official paystub or payment authorization.", styles["Normal"]),
        Spacer(1, 14)
    ]
    entries = [["Eligible total",money(data["eligible_cents"])],["Deferred (included above)",money(data["deferred_cents"])],["Pending estimate",money(data["pending_cents"])],["Recorded as processed",money(data["processed_cents"])]]
    totals = Table(entries, colWidths=[300,130])
    totals.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,-1),colors.HexColor("#eaf1f8")),("BOTTOMPADDING",(0,0),(-1,-1),10),("TOPPADDING",(0,0),(-1,-1),10)]))
    story.extend([totals,Spacer(1,18)])
    table_data = [["Job","Business unit","Status","Rate","Commission"]]
    for job in data["jobs"]:
        status = job["status"] + (" (deferred)" if job["is_deferred"] else "")
        rate = "—" if job["rate_bps"] is None else f"{job['rate_bps']/100:g}%"
        table_data.append([job["job_code"],job["business_unit"],status,rate,money(job["commission_cents"])])
    table = Table(table_data, repeatRows=1, colWidths=[52,88,125,52,82])
    table.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),colors.HexColor("#193b62")),("TEXTCOLOR",(0,0),(-1,0),colors.white),("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,colors.HexColor("#f0f4f8")]),("BOTTOMPADDING",(0,0),(-1,-1),8),("TOPPADDING",(0,0),(-1,-1),8)]))
    story += [table,Spacer(1,20),Paragraph("Commission basis: subtotal less material costs (training assumption). Pending amounts are estimates and excluded from eligible totals.",styles["Normal"])]
    SimpleDocTemplate(buffer).build(story)
    buffer.seek(0)
    return StreamingResponse(buffer, media_type="application/pdf", headers={"Content-Disposition":f'attachment; filename="commission-{employee_id}-{period}.pdf"'})


@app.get("/preview", include_in_schema=False)
def preview():
    from pathlib import Path
    from fastapi.responses import FileResponse
    return FileResponse(Path(__file__).parent / "static" / "preview.html", media_type="text/html")
