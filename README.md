# Employee Commission Portal
**Full-stack interview proof of concept — Dora Hoxha**

A training project that models commission processing, deferred commissions, audit records and employee self-service reporting. It uses invented customer and employee data, not any client's payroll records.

## What is included

| Component | Implementation |
|---|---|
| Database | PostgreSQL schema + fixtures + shared SQL calculation |
| Backend | Python, FastAPI, Psycopg (PostgreSQL) |
| Mobile | React Native / Expo app source, with dashboard, jobs, details, history, refresh and PDF statement |
| Browser preview | Responsive dashboard serving the same live API, as an interview backup |
| Reports | Downloadable PDF statement based on actual API results |
| Training mode | SQLite adapter — runs without installing a database server |
| Testing | Eight automated tests covering rules, payment eligibility, audit history, employee filtering, PDF and API |

## 1. Quick launch on Windows (fastest route)

Prerequisites: Python 3.10+, VS Code, and internet access to install packages. Open the extracted **commission-portal** folder in VS Code. Open Terminal → New Terminal (PowerShell).

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Keep this terminal open. Visit:

- http://127.0.0.1:8000/preview — working dashboard in a browser (no phone required).
- http://127.0.0.1:8000/docs — API explorer.
- http://127.0.0.1:8000/health — confirms the database mode.
- http://127.0.0.1:8000/employees/1/statement?period=2026-12 — sample PDF.

The first request creates a local disposable SQLite database with sample rows. **This is an initial test mode, not PostgreSQL.** Switch to PostgreSQL below for the interview.

## 2. Use your real PostgreSQL installation (recommended interview demo)

Your existing `commission_training_db` remains intact. The setup creates an isolated **commission_demo** schema within it and seeds fictional rows. It does not drop or replace your current public tables. Your database user needs permission to create the schema.

1. Open pgAdmin 4, select `commission_training_db`, and open Query Tool.
2. Use the Open File button to load `database/setup_postgres.sql`. Execute the whole script.
3. In the object browser, refresh Schemas and expand `commission_demo → Tables`.
4. Verify it using the following SQL:

```sql
SELECT * FROM commission_demo.employees;
SELECT * FROM commission_demo.invoices ORDER BY invoice_id;
SELECT * FROM commission_demo.payments ORDER BY payment_id;
SELECT * FROM commission_demo.commission_rules;
```

5. Edit `backend/.env` in VS Code. Use your existing local database credentials:

```dotenv
DB_MODE=postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=commission_training_db
DB_USER=postgres
DB_PASSWORD=YOUR_LOCAL_PASSWORD
```

Never commit .env or share your password. Stop the development server with Ctrl+C and restart it with the same command from section 1. Once `/health` shows `"database":"postgres"`, the app reads from PostgreSQL. The shared `database/commission_query.sql` is executed via the Python connection adapter. You can also open and execute `database/demo_december_query.sql` directly in pgAdmin to see the calculation result. The schema is explicitly selected by the connection.

If PostgreSQL connection fails: ensure its Windows service is running, check the port and password, and ensure you executed the setup script in the correct database. Do not delete your existing database.

## 3. Start the React Native application

Prerequisites: Node.js LTS, npm and Expo Go on a compatible phone. The archive includes the complete React Native application source; Expo scaffolding is created locally so its SDK can match your environment.

From the **commission-portal** root in a second terminal:

```powershell
npx create-expo-app@latest mobile-app --template blank
Copy-Item .\mobile\App.js .\mobile-app\App.js -Force
Copy-Item .\mobile\.env.example .\mobile-app\.env
```

Use `ipconfig` to find your PC's Wi-Fi IPv4 address. Open `mobile-app/.env` and replace the example URL with yours:

```dotenv
EXPO_PUBLIC_API_URL=http://YOUR_PC_WIFI_IP:8000
```

A physical phone cannot use the PC's localhost address. For an Android emulator on Windows, `http://10.0.2.2:8000` is commonly used.

Stop the backend, then start it from the backend directory with:

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Use the same trusted Wi-Fi on phone and PC. If Windows Firewall prompts, allow access only on a private development network; never expose this unauthenticated demo on the public internet. In your phone browser, verify that `http://YOUR_PC_WIFI_IP:8000/health` is reachable first.

In the second terminal:
```powershell
cd mobile-app
npx expo start
```

Open the QR code with Expo Go as directed by Expo. If the SDK is incompatible with your Expo Go version, use the compatible blank Expo template or an emulator/development build. The web preview remains an interview backup.

## 4. Your business scenarios

Period: **December 1 inclusive – January 1 exclusive**.

| Job | Completed | Payment history | Basis | Rate | Expected |
|---|---|---|---:|---:|---:|
| J001 | Dec 2 | $2,000 Dec 4 | $1,500 | 7% | $105 eligible |
| J002 | Nov 20 | $400 Nov 25 + $600 Dec 5 | $700 | 20% | $140 deferred and eligible |
| J003 | Dec 6 | $900 Dec 9, $600 outstanding | $1,000 | 20% | $200 pending |
| J004 | Nov 10 | $500 Nov 12 | $400 | 20% | $80 previous recorded |
| J005 | Dec 7 | $3,000 Dec 10 | $2,000 | 7% | $140 for employee 2 only |

John's initial December dashboard:
- Eligible $245, including $140 deferred. Do not add deferred again.
- Pending estimate $200, not included in eligible total.
- Previous month recorded $80.

### Live demonstration — final customer payment

If using PostgreSQL, open and execute `database/settle_demo_invoice.sql` in pgAdmin. Then refresh the browser or mobile application.

If using SQLite quick mode, run this command in a separate terminal from backend:

```powershell
.\.venv\Scripts\python.exe manage.py settle-demo
```

Expected: eligible $445, pending $0. The script is idempotent for the sample final installment.

### Record a commission cycle (administrator demonstration)

In a separate terminal, from backend:

```powershell
.\.venv\Scripts\python.exe manage.py process 2026-12
```

This saves one immutable original snapshot per employee/invoice, including applied rate and amount. It does not issue money to an employee. Run it twice; the second run must create zero new snapshots. The history screen shows the recorded rows.

### Generate a statement

Click Generate Statement in the browser or mobile app. The Python endpoint generates a PDF from current calculations and labels it as a training preview. Employee access is read-only; they cannot approve commissions or record payments via the app.

## 5. How the calculation works

1. Identify completed jobs for the employee before the end of the selected cycle.
2. Use a running payment total per invoice ordered by payment date and ID. The first date that cumulative payments meet the full invoice balance is the fully paid date.
3. Eligibility date = later of job completion and full payment. If a payment is incomplete, eligibility stays pending.
4. Retrieve the effective rate for the business unit on the job completion date.
5. Basis = max(invoice subtotal − material cost, 0).
6. Commission = basis × rate. Money is represented as integer cents and the rate uses basis points; 700 = 7%, 2000 = 20%. Amount is rounded to the nearest cent, half up.
7. A completed older job that becomes eligible in the selected cycle is deferred. Pending estimates are not paid. Previous cycles are excluded from the current eligible total.
8. Processing saves the rule ID, basis, applied rate, amount, eligibility date and recording time to a uniquely constrained record. An employee's application retrieves information through the API; it never directly connects to PostgreSQL.

## 6. Architecture

```text
Fictional operational data (jobs, invoices, payments)
                      |
            PostgreSQL commission_demo
             shared commission_query.sql
                      |
             Python / FastAPI + Psycopg
               /          |          \
       React Native   Browser      PDF statement
```

| API | Purpose |
|---|---|
| GET /health | Connection mode |
| GET /employees/1/summary?period=2026-12 | Dashboard and job detail data |
| GET /employees/1/commissions?period=2026-12 | Eligible/recorded current jobs |
| GET /employees/1/pending?period=2026-12 | Pending jobs |
| GET /employees/1/history | Historical snapshot records |
| GET /employees/1/statement?period=2026-12 | PDF statement |
| GET /preview | Browser fallback |

## 7. Run automated tests

From the project root:

```powershell
.\backend\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Tests use separate temporary SQLite databases and do not modify your PostgreSQL data. They validate the shared calculation and API, including the PDF signature. See examples/TEST_RESULTS.txt. PostgreSQL server execution and Expo rendering still need to be verified on your own computer.

## 8. Assumptions and boundaries

Simon and Howard have not confirmed every business rule. The training decisions are:
- Full invoice payment is required; invoices have positive payment installments only.
- New Doors 7%, Other 20%, rate selected at job completion.
- Basis is subtotal minus materials only, clamped at zero; invoice balance uses its separately stored total due.
- One employee per invoice and one original recorded commission per employee/invoice.
- Monthly demo cycles, not their confirmed pay schedule. The cycle end is the reporting cutoff, not the current clock.
- No refunds, chargebacks, corrections, taxes, labor cost, shared commissions, pay-group overtime, real payroll integration, role permissions or period closure workflow.
- Historical snapshots preserve applied rate and amount, not every possible source-data revision. A real ledger would need versioned adjustments, explicit approval, audit events, idempotent processing, and secure operations.
- The app uses employee 1 for demonstration. API employee IDs are NOT authenticated; never use real payroll data with it. Production requires identity, employee-scoped authorization, TLS, restricted origins, secure secret storage, audit and privacy controls.
- ServiceTitan integration is not part of this prototype. Confirm authorized source exports or staging tables and the actual DB schema before integrating.

## 9. What to show at the interview

1. Architecture and assumed rules (45 seconds).
2. Show your `commission_demo` tables, business units and customer installment rows in pgAdmin (60 seconds).
3. Show the January-exclusive December rule and explain why job J002 is deferred (60 seconds).
4. Open `/docs` and execute the summary endpoint (45 seconds).
5. Open mobile or browser dashboard and view J002 breakdown (60 seconds).
6. Insert the remaining payment, refresh, show $245 → $445 and pending $200 → $0 (60 seconds).
7. Generate a PDF and explain that only authorized payroll processing can approve compensation.

Recommended language: “I developed a training proof of concept using synthetic data to understand the business workflow. It calculates commission eligibility from payment histories, distinguishes deferred commission, records processing snapshots and presents the results through a Python API and a self-service application. The actual compensation rules and data integrations need confirmation before production.”
