-- OPTIONAL OPERATOR SCRIPT, NOT PART OF 007 OR THE BASELINE. Do not run automatically.
-- Requires migration 009. Backup and confirm host/DATABASE() first. Use PATCH /businesses/me
-- with business.update instead, if available. Generic AMOUNT example; no tenant is selected automatically.
-- Replace NULL with the VERIFIED tenant slug (matching PUBLIC_CATALOG_BUSINESS_SLUG).
SET @wholesale_business_slug = NULL;
START TRANSACTION;
UPDATE businesses
SET wholesale_enabled = 1, wholesale_qualification_type = 'AMOUNT', wholesale_minimum_amount = 50000.00, updated_at = NOW()
WHERE slug = @wholesale_business_slug AND is_active = 1 AND status = 'ACTIVE';
SELECT ROW_COUNT() AS affected_businesses; -- Must be exactly 1; otherwise ROLLBACK and investigate.
-- Review SELECT before choosing COMMIT; never enable all businesses.
SELECT slug, wholesale_enabled, wholesale_qualification_type, wholesale_minimum_amount, wholesale_minimum_quantity FROM businesses WHERE slug = @wholesale_business_slug;
ROLLBACK; -- Operator replaces with COMMIT only after verifying the target and result.
