-- 011 F2.5. OPERATOR ONLY: verify selected DB, backup, stop definition writes.
-- Requires 010 installed. No backfill, data rewrite, seed, reset or procedure changes.
-- Apply migration BEFORE compatible backend/frontend; legacy public consumers exclude dual mode.
-- Reentrant by object existence; existing divergent definitions require operator review.
SET SESSION time_zone = '+00:00';
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_migrate_bundles_011$$
CREATE PROCEDURE sp_migrate_bundles_011()
BEGIN
 IF DATABASE() IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Select and verify target DB first'; END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND COLUMN_NAME='id_reference_deposit') THEN
  ALTER TABLE product_bundles ADD COLUMN id_reference_deposit INT NULL;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND COLUMN_NAME='retail_price_override') THEN
  ALTER TABLE product_bundles ADD COLUMN retail_price_override DECIMAL(18,2) NULL;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND COLUMN_NAME='wholesale_price_override') THEN
  ALTER TABLE product_bundles ADD COLUMN wholesale_price_override DECIMAL(18,2) NULL;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND INDEX_NAME='ix_bundle_reference_deposit') THEN
  ALTER TABLE product_bundles ADD INDEX ix_bundle_reference_deposit (idBusiness,id_reference_deposit);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME='fk_bundle_reference_deposit') THEN
  ALTER TABLE product_bundles ADD CONSTRAINT fk_bundle_reference_deposit FOREIGN KEY (idBusiness,id_reference_deposit) REFERENCES deposits (idBusiness,idDeposit) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME='chk_bundle_dual_prices') THEN
  IF EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME='chk_bundle_mode') THEN
   SET @bundle_011_drop=IF(VERSION() LIKE '%MariaDB%','ALTER TABLE product_bundles DROP CONSTRAINT chk_bundle_mode','ALTER TABLE product_bundles DROP CHECK chk_bundle_mode');
   PREPARE bundle_011_stmt FROM @bundle_011_drop;
   EXECUTE bundle_011_stmt;
   DEALLOCATE PREPARE bundle_011_stmt;
  END IF;
  ALTER TABLE product_bundles ADD CONSTRAINT chk_bundle_mode CHECK (mode IN ('AUTO_RETAIL','AUTO_WHOLESALE','FIXED_PRICE','CUSTOM_PRICES') AND ((mode='FIXED_PRICE' AND fixed_price IS NOT NULL AND fixed_price>0) OR (mode<>'FIXED_PRICE' AND fixed_price IS NULL)));
  ALTER TABLE product_bundles ADD CONSTRAINT chk_bundle_dual_prices CHECK ((mode='CUSTOM_PRICES' OR (retail_price_override IS NULL AND wholesale_price_override IS NULL)) AND (retail_price_override IS NULL OR (retail_price_override>0 AND retail_price_override<=9000000000000)) AND (wholesale_price_override IS NULL OR (wholesale_price_override>0 AND wholesale_price_override<=9000000000000)));
 END IF;
END$$
CALL sp_migrate_bundles_011()$$
DROP PROCEDURE sp_migrate_bundles_011$$
DELIMITER ;
-- Verify columns, checks and tenant FK; no SQL runtime procedure needs reimport for 011.
-- Do NOT roll back to a backend lacking CUSTOM_PRICES while any such definition remains enabled.
