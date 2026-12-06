-- OPERATOR READ-ONLY PREFLIGHT/POSTFLIGHT. Not executed by Codex.
-- Explicitly select and verify the target DB first. No DDL/repair/backfill here.
SELECT DATABASE() AS selected_database,VERSION() AS version,NOW() AS session_now,
 UTC_TIMESTAMP() AS utc_now,@@session.time_zone AS session_timezone,
 TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),NOW()) AS offset_seconds;
SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT
FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
 AND (TABLE_NAME IN ('product_bundles','product_bundle_items','product_promotions','commercial_sale_requests','sale_commercial_lines')
 OR (TABLE_NAME='sale_details' AND COLUMN_NAME='unit_cost_snapshot')) ORDER BY TABLE_NAME,ORDINAL_POSITION;
SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columns_in_order
FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('product_bundles','product_bundle_items','product_promotions','commercial_sale_requests','sale_commercial_lines') GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE;
SELECT TABLE_NAME,CONSTRAINT_NAME,CONSTRAINT_TYPE FROM information_schema.TABLE_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME IN ('product_bundles','product_bundle_items','product_promotions','commercial_sale_requests','sale_commercial_lines');
SELECT code,is_active FROM permissions WHERE code IN ('bundles.view','bundles.manage','product_promotions.view','product_promotions.manage','commercial.costs.view');
SELECT p.code,r.role FROM role_permissions r JOIN permissions p ON p.idPermission=r.idPermission WHERE p.code LIKE 'bundles.%' OR p.code LIKE 'product_promotions.%' OR p.code='commercial.costs.view';
SELECT SPECIFIC_NAME,ORDINAL_POSITION,PARAMETER_NAME,DATA_TYPE FROM information_schema.PARAMETERS
 WHERE SPECIFIC_SCHEMA=DATABASE() AND SPECIFIC_NAME IN ('sp_create_sale','sp_create_sale_detail_and_discount_stock') ORDER BY SPECIFIC_NAME,ORDINAL_POSITION;
SHOW CREATE PROCEDURE sp_create_sale;
SHOW CREATE PROCEDURE sp_create_sale_detail_and_discount_stock;
-- Record counts before and after migration: no historical amounts/costs are backfilled.
SELECT COUNT(*) AS sales_count,COALESCE(SUM(total),0) AS sales_total FROM sales;
SELECT COUNT(*) AS details_count,COALESCE(SUM(subtotal),0) AS details_total FROM sale_details;
-- Postflight only (columns/tables must exist): old rows keep unknown cost NULL.
SELECT COUNT(*) AS unknown_cost_count FROM sale_details WHERE unit_cost_snapshot IS NULL;
SELECT COUNT(*) AS invalid_bundle_items FROM product_bundle_items bi
 LEFT JOIN products p ON p.idBusiness=bi.idBusiness AND p.idProduct=bi.idProduct
 WHERE p.idProduct IS NULL OR bi.quantity<=0;
SELECT COUNT(*) AS overlapping_enabled_promotions FROM product_promotions a JOIN product_promotions b
 ON b.idBusiness=a.idBusiness AND b.idProduct=a.idProduct AND b.tier=a.tier AND b.idPromotion>a.idPromotion
 WHERE a.enabled=1 AND b.enabled=1 AND (a.ends_at IS NULL OR b.starts_at IS NULL OR a.ends_at>b.starts_at)
 AND (b.ends_at IS NULL OR a.starts_at IS NULL OR b.ends_at>a.starts_at);
SELECT COUNT(*) AS incomplete_commercial_requests FROM commercial_sale_requests WHERE idSale IS NULL;
