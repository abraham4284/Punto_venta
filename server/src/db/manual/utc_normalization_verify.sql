-- READ-ONLY. Operator authorization and verified DB target required before execution.
-- phpMyAdmin is not a substitute for src/db/tools/diagnose-utc.ts on the application pool.
SELECT DATABASE() AS target_database, VERSION() AS database_version,
  NOW() AS session_now, UTC_TIMESTAMP() AS utc_now,
  @@session.time_zone AS session_timezone, @@global.time_zone AS global_timezone,
  @@system_time_zone AS system_timezone,
  TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS offset_seconds;
SELECT SPECIFIC_NAME, ORDINAL_POSITION, PARAMETER_NAME, DATA_TYPE
FROM information_schema.PARAMETERS WHERE SPECIFIC_SCHEMA = DATABASE()
AND SPECIFIC_NAME IN ('sp_create_sale','sp_create_sale_detail_and_discount_stock','sp_create_purchase','sp_get_sales','sp_get_purchases_by_business','sp_get_dashboard_metrics','sp_get_dashboard_charts_and_lists','sp_order_list','sp_cash_session_list','sp_cash_settlements_list')
AND PARAMETER_MODE = 'IN' ORDER BY SPECIFIC_NAME, ORDINAL_POSITION;
SHOW CREATE PROCEDURE sp_get_sales;
SHOW CREATE PROCEDURE sp_get_purchases_by_business;
SHOW CREATE PROCEDURE sp_create_sale;
SHOW CREATE PROCEDURE sp_create_sale_detail_and_discount_stock;
SHOW CREATE PROCEDURE sp_create_purchase;
SHOW CREATE PROCEDURE sp_get_dashboard_metrics;
SHOW CREATE PROCEDURE sp_get_dashboard_charts_and_lists;
SHOW CREATE PROCEDURE sp_order_list;
SHOW CREATE PROCEDURE sp_cash_session_list;
SHOW CREATE PROCEDURE sp_cash_settlements_list;
-- No UPDATE of history, schema migration, SET GLOBAL, DDL or data repair here.
