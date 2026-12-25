# Employee Commission Portal

**Full-stack commission management prototype**  
Developed by Dora Hoxha

A proof of concept for employee commission calculation, deferred commission eligibility, historical reporting, and employee self-service access. The system combines a relational database, REST API, mobile application, browser dashboard, and PDF statement generation.

The prototype uses synthetic data only and is intended to demonstrate the core business workflow and technical architecture before production integration.

## Overview

| **Component**   | **Implementation**                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| Database        | PostgreSQL schema, sample data, and shared SQL calculation                                                     |
| Backend         | Python, FastAPI, Psycopg (PostgreSQL)                                                                     |
| Mobile          | React Native / Expo app source, with dashboard, jobs, details, history, refresh and PDF statement         |
| Browser preview | Responsive dashboard backed by the same REST API                                    |
| Reports         | Downloadable PDF statements generated with ReportLab from API calculations                                                    |
| Local demo mode | SQLite adapter — runs without installing a database server                                                |
| Testing         | Eight automated tests covering rules, payment eligibility, audit history, employee filtering, PDF and API |

## 1. Getting Started — Windows

Prerequisites: Python 3.10+, VS Code, and internet access to install packages. Open the cloned project root in VS Code. Open Terminal → New Terminal (PowerShell).

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Keep this terminal open. Visit:

- [http://127.0.0.1:8000/preview](http://127.0.0.1:8000/preview) — working dashboard in a browser (no phone required).
- [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) — API explorer.
- [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health) — confirms the database mode.
- [http://127.0.0.1:8000/employees/1/statement?period=2026-12](http://127.0.0.1:8000/employees/1/statement?period=2026-12) — sample PDF.

With the default `DB_MODE=sqlite` configuration, the first request initializes a local SQLite database with synthetic data. This mode requires no database server. Section 2 describes the PostgreSQL configuration.

## 2. PostgreSQL Setup and Configuration

Prerequisites: a running PostgreSQL instance, pgAdmin or an equivalent SQL client, and a database user with permission to create the demo schema. Use a dedicated local development database named `commission_training_db`. The setup creates the isolated `commission_demo` schema and inserts fictional rows without replacing existing public tables.

1. In pgAdmin 4, connect to the local PostgreSQL server. Create the dedicated database `commission_training_db` if it does not already exist, then select it and open Query Tool.
2. Use the Open File button to load `database/setup_postgres.sql`. Execute the whole script.
3. In the object browser, refresh Schemas and expand `commission_demo → Tables`.
4. Verify it using the following SQL:

```sql
SELECT * FROM commission_demo.employees;
SELECT * FROM commission_demo.invoices ORDER BY invoice_id;
SELECT * FROM commission_demo.payments ORDER BY payment_id;
SELECT * FROM commission_demo.commission_rules;
```

5. Edit `backend/.env` in VS Code. Configure the local database connection:

```dotenv
DB_MODE=postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=commission_training_db
DB_USER=postgres
DB_PASSWORD=YOUR_LOCAL_PASSWORD
```

Keep `.env` and database credentials out of version control. Stop the development server with Ctrl+C and restart it with the same command from section 1. A successful `/health` response with `"database":"postgres"` verifies basic PostgreSQL connectivity. Open `/employees/1/summary?period=2026-12` to verify access to the demo tables and commission calculation. The shared `database/commission_query.sql` is executed via the Python connection adapter. You can also open and execute `database/demo_december_query.sql` directly in pgAdmin to see the calculation result. The schema is explicitly selected by the connection.

If PostgreSQL connection fails: ensure its Windows service is running, check the port and password, and ensure you executed the setup script in the correct database. Use only the dedicated development database; no production data is required.

## 3. React Native / Expo Setup

Prerequisites: Node.js LTS, npm, and a compatible Expo Go installation for physical-device testing. The repository includes the Expo project in `mobile-app/`.

From the project root, open a second PowerShell terminal:

```powershell
cd mobile-app
npm ci
if (-not (Test-Path .env)) { Copy-Item ..\mobile\.env.example .env }
```

For browser-only development on the same computer, configure `mobile-app/.env`:

```dotenv
EXPO_PUBLIC_API_URL=http://127.0.0.1:8000
```

Run the Expo web development server:

```powershell
npx expo start --web
```

Keep the backend running. Open the local web URL printed by Expo.

### Physical-device testing

For a phone on the same trusted private Wi-Fi network, identify the computer's Wi-Fi IPv4 address using `ipconfig`. Replace the API URL in `mobile-app/.env`:

```dotenv
EXPO_PUBLIC_API_URL=http://YOUR_PC_WIFI_IP:8000
```

Replace `YOUR_PC_WIFI_IP` with the actual IPv4 address. A physical phone cannot reach the computer using its own localhost address. An Android emulator may use `http://10.0.2.2:8000`.

Stop the backend with Ctrl+C and restart it from the backend directory, allowing local network access:

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

If prompted by Windows Firewall, permit access only on a trusted private development network. Verify that the API URL followed by `/health` is reachable from the phone browser. Never expose this unauthenticated prototype to the public internet.

Stop the Expo web process if it is running, then restart Expo from `mobile-app/`:

```powershell
npx expo start --lan --clear
```

Scan the QR code using Expo Go as directed by Expo. Press `w` in the Expo terminal to open the web application as well. Expo Go must be compatible with the project's SDK. The backend browser dashboard at `/preview` remains an alternative to Expo.

## 4. Business Logic and Validation Scenarios

Sample reporting period: **December 1, 2026 (inclusive) – January 1, 2027 (exclusive)**.

| **Job** | **Completed** | **Payment history**          | **Basis** | **Rate** | **Expected**               |
| ------- | ------------- | ---------------------------- | --------- | -------- | -------------------------- |
| J001    | Dec 2         | $2,000 Dec 4                 | $1,500    | 7%       | $105 eligible              |
| J002    | Nov 20        | $400 Nov 25 + $600 Dec 5     | $700      | 20%      | $140 deferred and eligible |
| J003    | Dec 6         | $900 Dec 9, $600 outstanding | $1,000    | 20%      | $200 pending               |
| J004    | Nov 10        | $500 Nov 12                  | $400      | 20%      | $80 previous recorded      |
| J005    | Dec 7         | $3,000 Dec 10                | $2,000    | 7%       | $140 for employee 2 only   |

Expected initial December dashboard for employee 1, using a fresh sample dataset:

- Eligible $245, including $140 deferred. Deferred commissions are a subset of the eligible total.
- Pending estimate $200, not included in eligible total.
- Historical record for November: $80 (visible in history, not part of the December totals).

### Payment Eligibility Scenario

If using PostgreSQL, open and execute `database/settle_demo_invoice.sql` in pgAdmin. Then refresh the browser or mobile application.

If using SQLite quick mode, run this command in a separate terminal from backend:

```powershell
.\.venv\Scripts\python.exe manage.py settle-demo
```

Expected: eligible $445, pending $0. The script is idempotent for the sample final installment.

### Commission Cycle Processing

In a separate terminal, from backend:

```powershell
.\.venv\Scripts\python.exe manage.py process 2026-12
```

This stores one original commission snapshot per employee/invoice, including the applied rate and amount. It does not issue money to an employee. Running the command again should create zero new snapshots for already recorded invoices. The history screen shows the recorded rows.

### Generate a statement

Click Generate Statement in the browser or mobile app. The Python endpoint generates a PDF from current calculations and labels it as a training preview. The employee-facing API provides read-only operations. Authentication and employee-level authorization are not implemented in this prototype.

## 5. Commission Calculation

1. Identify completed jobs for the employee before the end of the selected cycle.
2. Use a running payment total per invoice ordered by payment date and ID. The first date that cumulative payments meet the full invoice balance is the fully paid date.
3. Eligibility date = later of job completion and full payment. If a payment is incomplete, eligibility stays pending.
4. Retrieve the effective rate for the business unit on the job completion date.
5. Basis = max(invoice subtotal − material cost, 0).
6. Commission = basis × rate. Money is represented as integer cents and the rate uses basis points; 700 = 7%, 2000 = 20%. Amount is rounded to the nearest cent, half up.
7. A completed older job that becomes eligible in the selected cycle is deferred. Pending estimates are not paid. Commission eligibility is allocated to the selected cycle; the original prototype does not automatically carry forward eligible but unprocessed commissions from earlier cycles.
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

| **API**                                     | **Purpose**                    |
| ------------------------------------------- | ------------------------------ |
| GET /health                                 | Connection mode                |
| GET /employees/1/summary?period=2026-12     | Dashboard and job detail data  |
| GET /employees/1/commissions?period=2026-12 | Eligible/recorded current jobs |
| GET /employees/1/pending?period=2026-12     | Pending jobs                   |
| GET /employees/1/history                    | Historical snapshot records    |
| GET /employees/1/statement?period=2026-12   | PDF statement                  |
| GET /preview                                | Browser dashboard               |

## 7. Automated Testing

From the project root:

```powershell
.\backend\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Tests use separate temporary SQLite databases and do not modify your PostgreSQL data. They validate the shared calculation and API, including the PDF signature. See examples/TEST_RESULTS.txt. The recorded test results show eight passing automated tests using SQLite. Live PostgreSQL execution, Expo builds, and device rendering were outside the scope of that recorded test run and should be verified separately in the target environment.

## 8. Business Assumptions and Prototype Limitations

The prototype implements the following business assumptions, subject to stakeholder validation:

- Full invoice payment is required; invoices have positive payment installments only.
- New Doors 7%, Other 20%, rate selected at job completion.
- Basis is subtotal minus materials only, clamped at zero; invoice balance uses its separately stored total due.
- One employee per invoice and one original recorded commission per employee/invoice.
- Monthly reporting cycles are assumed; the actual payroll schedule remains to be confirmed. The cycle end is the reporting cutoff, not the current clock.
- No refunds, chargebacks, corrections, taxes, labor cost, shared commissions, pay-group overtime, real payroll integration, role permissions or period closure workflow.
- Historical snapshots preserve applied rate and amount, not every possible source-data revision. A real ledger would need versioned adjustments, explicit approval, audit events, idempotent processing, and secure operations.
- The app uses a sample employee by default. API employee IDs are not authenticated or access-controlled; real payroll data must not be used. Production requires identity, employee-scoped authorization, TLS, restricted origins, secure secret storage, audit and privacy controls.
- ServiceTitan integration is not part of this prototype. Confirm authorized source exports or staging tables and the actual DB schema before integrating.

## 9. Future Development

- Secure employee authentication and role-based access.
- Administrative commission management, including customer and business-unit management.
- Configurable commission rules and payroll periods.
- Integration with authorized business and payroll data.
- Automated commission statement distribution.
- Detailed pay-type reporting and payroll reconciliation.
- Carryover and correction workflows for unprocessed or adjusted commissions.
- Automated PostgreSQL integration tests and cross-platform device validation.

The prototype focuses on demonstrating the core commission calculation workflow. Additional functionality can be introduced based on confirmed business requirements.
