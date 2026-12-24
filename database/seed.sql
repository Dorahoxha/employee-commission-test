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
