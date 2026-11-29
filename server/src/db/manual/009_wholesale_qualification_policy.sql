-- OPERATOR ONLY: backup, verify host/DATABASE()/environment and coordinate deployment.
-- Requires wholesale pricing (007). No customer tiers, dates, prices or historical sales are changed.
-- Existing businesses inherit AMOUNT; their enabled flag and minimum amount are preserved.
-- DDL commits implicitly. Retomable by object existence; inspect mismatched definitions separately.
-- Then reimport procedures/businesses.sql (sp_update_business: 8 -> 10 inputs)
-- and procedures/storefront_catalog.sql; deploy compatible backend/frontend before resuming writes.
DELIMITER $$
DROP PROCEDURE IF EXISTS sp_migrate_wholesale_qualification_policy$$
CREATE PROCEDURE sp_migrate_wholesale_qualification_policy()
BEGIN
  IF DATABASE() IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Select and verify the intended database first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'businesses' AND COLUMN_NAME = 'wholesale_minimum_amount') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Wholesale pricing 007 must be installed first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'businesses' AND COLUMN_NAME = 'wholesale_qualification_type') THEN
    ALTER TABLE businesses ADD COLUMN wholesale_qualification_type ENUM('AMOUNT','QUANTITY') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AMOUNT';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'businesses' AND COLUMN_NAME = 'wholesale_minimum_quantity') THEN
    ALTER TABLE businesses ADD COLUMN wholesale_minimum_quantity INT NULL;
  END IF;
  -- Replace the old amount-only constraint. MySQL and MariaDB use different DROP syntax.
  IF EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'businesses' AND CONSTRAINT_NAME = 'chk_business_wholesale') THEN
    IF VERSION() LIKE '%MariaDB%' THEN
      SET @wholesale_policy_ddl = 'ALTER TABLE businesses DROP CONSTRAINT chk_business_wholesale';
    ELSE
      SET @wholesale_policy_ddl = 'ALTER TABLE businesses DROP CHECK chk_business_wholesale';
    END IF;
    PREPARE wholesale_policy_statement FROM @wholesale_policy_ddl;
    EXECUTE wholesale_policy_statement;
    DEALLOCATE PREPARE wholesale_policy_statement;
  END IF;
  ALTER TABLE businesses ADD CONSTRAINT chk_business_wholesale CHECK (
    wholesale_enabled IN (0,1)
    AND wholesale_qualification_type IN ('AMOUNT','QUANTITY')
    AND (wholesale_minimum_amount IS NULL OR wholesale_minimum_amount > 0)
    AND (wholesale_minimum_quantity IS NULL OR wholesale_minimum_quantity > 0)
    AND (wholesale_enabled = 0
      OR (wholesale_qualification_type = 'AMOUNT' AND wholesale_minimum_amount IS NOT NULL)
      OR (wholesale_qualification_type = 'QUANTITY' AND wholesale_minimum_quantity IS NOT NULL))
  );
END$$
CALL sp_migrate_wholesale_qualification_policy()$$
DROP PROCEDURE sp_migrate_wholesale_qualification_policy$$
DELIMITER ;
