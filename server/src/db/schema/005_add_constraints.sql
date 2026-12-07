/*
  005_add_constraints.sql
  Generated from server/src/db/export_db structure-only dump.
  Target defaults: ENGINE=InnoDB, CHARACTER SET utf8mb4, COLLATE utf8mb4_unicode_ci.
*/

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_add_check_if_not_exists$$
CREATE PROCEDURE sp_add_check_if_not_exists(
  IN p_table_name VARCHAR(128),
  IN p_constraint_name VARCHAR(128),
  IN p_sql TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table_name
      AND CONSTRAINT_NAME = p_constraint_name
      AND CONSTRAINT_TYPE = 'CHECK'
  ) THEN
    SET @ddl = p_sql;
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DROP PROCEDURE IF EXISTS sp_rename_column_if_exists$$
CREATE PROCEDURE sp_rename_column_if_exists(
  IN p_table_name VARCHAR(128),
  IN p_old_column_name VARCHAR(128),
  IN p_new_column_name VARCHAR(128),
  IN p_sql TEXT
)
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table_name
      AND COLUMN_NAME = p_old_column_name
  )
  AND NOT EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table_name
      AND COLUMN_NAME = p_new_column_name
  ) THEN
    SET @ddl = p_sql;
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DROP PROCEDURE IF EXISTS sp_drop_check_if_exists$$
CREATE PROCEDURE sp_drop_check_if_exists(
  IN p_table_name VARCHAR(128),
  IN p_constraint_name VARCHAR(128),
  IN p_sql TEXT
)
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table_name
      AND CONSTRAINT_NAME = p_constraint_name
      AND CONSTRAINT_TYPE = 'CHECK'
  ) THEN
    SET @ddl = p_sql;
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DELIMITER ;

CALL sp_drop_check_if_exists('cash_session_payment_summaries', 'chk_cash_summary_sales_count_non_negative', 'ALTER TABLE `cash_session_payment_summaries` DROP CONSTRAINT `chk_cash_summary_sales_count_non_negative`');
CALL sp_rename_column_if_exists('cash_session_payment_summaries', 'sales_count', 'payments_count', 'ALTER TABLE `cash_session_payment_summaries` CHANGE COLUMN `sales_count` `payments_count` int NOT NULL DEFAULT ''0''');

CALL sp_add_check_if_not_exists('legal_documents', 'chk_legal_documents_active_boolean', 'ALTER TABLE `legal_documents` ADD CONSTRAINT `chk_legal_documents_active_boolean` CHECK (`is_active` IN (0, 1))');
CALL sp_add_check_if_not_exists('legal_document_versions', 'chk_legal_document_versions_requires_action_boolean', 'ALTER TABLE `legal_document_versions` ADD CONSTRAINT `chk_legal_document_versions_requires_action_boolean` CHECK (`requires_user_action` IN (0, 1))');
CALL sp_add_check_if_not_exists('cash_sessions', 'chk_cash_sessions_opening_amount_non_negative', 'ALTER TABLE `cash_sessions` ADD CONSTRAINT `chk_cash_sessions_opening_amount_non_negative` CHECK (`opening_amount` >= 0)');
CALL sp_add_check_if_not_exists('cash_sessions', 'chk_cash_sessions_expected_cash_non_negative', 'ALTER TABLE `cash_sessions` ADD CONSTRAINT `chk_cash_sessions_expected_cash_non_negative` CHECK (`expected_cash_amount` IS NULL OR `expected_cash_amount` >= 0)');
CALL sp_add_check_if_not_exists('cash_sessions', 'chk_cash_sessions_counted_cash_non_negative', 'ALTER TABLE `cash_sessions` ADD CONSTRAINT `chk_cash_sessions_counted_cash_non_negative` CHECK (`counted_cash_amount` IS NULL OR `counted_cash_amount` >= 0)');
CALL sp_add_check_if_not_exists('cash_sessions', 'chk_cash_sessions_status_fields', 'ALTER TABLE `cash_sessions` ADD CONSTRAINT `chk_cash_sessions_status_fields` CHECK ((`status` = ''OPEN'' AND `closed_at` IS NULL AND `closed_by_user_id` IS NULL AND `counted_cash_amount` IS NULL AND `difference_amount` IS NULL) OR (`status` = ''CLOSED'' AND `closed_at` IS NOT NULL AND `closed_by_user_id` IS NOT NULL AND `expected_cash_amount` IS NOT NULL AND `counted_cash_amount` IS NOT NULL AND `difference_amount` IS NOT NULL))');
CALL sp_add_check_if_not_exists('cash_movements', 'chk_cash_movements_amount_positive', 'ALTER TABLE `cash_movements` ADD CONSTRAINT `chk_cash_movements_amount_positive` CHECK (`amount` > 0)');
CALL sp_add_check_if_not_exists('cash_session_payment_summaries', 'chk_cash_summary_payments_count_non_negative', 'ALTER TABLE `cash_session_payment_summaries` ADD CONSTRAINT `chk_cash_summary_payments_count_non_negative` CHECK (`payments_count` >= 0)');
CALL sp_add_check_if_not_exists('cash_session_payment_summaries', 'chk_cash_summary_total_amount_non_negative', 'ALTER TABLE `cash_session_payment_summaries` ADD CONSTRAINT `chk_cash_summary_total_amount_non_negative` CHECK (`total_amount` >= 0)');
CALL sp_add_check_if_not_exists('sale_payments', 'chk_sale_payments_amount_positive', 'ALTER TABLE `sale_payments` ADD CONSTRAINT `chk_sale_payments_amount_positive` CHECK (`amount` > 0)');
CALL sp_add_check_if_not_exists('cash_settlements', 'chk_cash_settlements_total_amount_positive', 'ALTER TABLE `cash_settlements` ADD CONSTRAINT `chk_cash_settlements_total_amount_positive` CHECK (`total_amount` > 0)');
CALL sp_add_check_if_not_exists('payment_methods', 'chk_payment_methods_affects_cash_boolean', 'ALTER TABLE `payment_methods` ADD CONSTRAINT `chk_payment_methods_affects_cash_boolean` CHECK (`affects_cash` IN (0, 1))');
CALL sp_add_check_if_not_exists('payment_methods', 'chk_payment_methods_default_boolean', 'ALTER TABLE `payment_methods` ADD CONSTRAINT `chk_payment_methods_default_boolean` CHECK (`is_default` IN (0, 1))');
CALL sp_add_check_if_not_exists('payment_methods', 'chk_payment_methods_active_boolean', 'ALTER TABLE `payment_methods` ADD CONSTRAINT `chk_payment_methods_active_boolean` CHECK (`is_active` IN (0, 1))');
CALL sp_add_check_if_not_exists('payment_methods', 'chk_payment_methods_cash_affects_cash', 'ALTER TABLE `payment_methods` ADD CONSTRAINT `chk_payment_methods_cash_affects_cash` CHECK ((`code` = ''CASH'' AND `affects_cash` = 1) OR (`code` <> ''CASH'' AND `affects_cash` = 0))');
CALL sp_add_check_if_not_exists('product_images', 'chk_product_images_sort_order_non_negative', 'ALTER TABLE `product_images` ADD CONSTRAINT `chk_product_images_sort_order_non_negative` CHECK (`sort_order` >= 0)');
CALL sp_add_check_if_not_exists('notifications', 'chk_notifications_context_business', 'ALTER TABLE `notifications` ADD CONSTRAINT `chk_notifications_context_business` CHECK ((`context` = ''BUSINESS'' AND `idBusiness` IS NOT NULL) OR (`context` = ''PLATFORM'' AND `idBusiness` IS NULL))');
CALL sp_add_check_if_not_exists('notifications', 'chk_notifications_resolved_fields', 'ALTER TABLE `notifications` ADD CONSTRAINT `chk_notifications_resolved_fields` CHECK ((`status` = ''ACTIVE'' AND `resolved_at` IS NULL) OR (`status` = ''RESOLVED'' AND `resolved_at` IS NOT NULL))');
CALL sp_add_check_if_not_exists('notification_recipients', 'chk_notification_recipient_target_xor', 'ALTER TABLE `notification_recipients` ADD CONSTRAINT `chk_notification_recipient_target_xor` CHECK ((`idUser` IS NOT NULL AND `idPlatformUser` IS NULL) OR (`idUser` IS NULL AND `idPlatformUser` IS NOT NULL))');
CALL sp_add_check_if_not_exists('notification_recipients', 'chk_notification_recipient_read_fields', 'ALTER TABLE `notification_recipients` ADD CONSTRAINT `chk_notification_recipient_read_fields` CHECK ((`is_read` = 0 AND `read_at` IS NULL) OR (`is_read` = 1 AND `read_at` IS NOT NULL))');
CALL sp_add_check_if_not_exists('notification_recipients', 'chk_notification_recipient_archived_fields', 'ALTER TABLE `notification_recipients` ADD CONSTRAINT `chk_notification_recipient_archived_fields` CHECK ((`is_archived` = 0 AND `archived_at` IS NULL) OR (`is_archived` = 1 AND `archived_at` IS NOT NULL))');

CALL sp_add_check_if_not_exists('customers', 'chk_customers_document_pair', 'ALTER TABLE customers ADD CONSTRAINT chk_customers_document_pair CHECK ((document_type IS NULL AND document_number IS NULL) OR (document_type IS NOT NULL AND document_number IS NOT NULL AND CHAR_LENGTH(TRIM(document_number)) > 0))');

-- Orders Core F3
CALL sp_add_check_if_not_exists('orders', 'chk_orders_totals', 'ALTER TABLE orders ADD CONSTRAINT chk_orders_totals CHECK (subtotal >= 0 AND discount_total >= 0 AND subtotal >= discount_total AND delivery_fee >= 0 AND total = subtotal - discount_total + delivery_fee)');
CALL sp_add_check_if_not_exists('orders', 'chk_orders_delivery', 'ALTER TABLE orders ADD CONSTRAINT chk_orders_delivery CHECK ((fulfillment_type = ''PICKUP'' AND delivery_recipient_name IS NULL AND delivery_recipient_phone IS NULL AND delivery_address IS NULL AND delivery_reference IS NULL AND delivery_fee = 0) OR (fulfillment_type = ''DELIVERY'' AND delivery_recipient_name IS NOT NULL AND CHAR_LENGTH(TRIM(delivery_recipient_name)) >= 2 AND delivery_recipient_phone IS NOT NULL AND CHAR_LENGTH(TRIM(delivery_recipient_phone)) > 0 AND delivery_address IS NOT NULL AND CHAR_LENGTH(TRIM(delivery_address)) >= 3))');
CALL sp_add_check_if_not_exists('orders', 'chk_orders_cancel_reason', 'ALTER TABLE orders ADD CONSTRAINT chk_orders_cancel_reason CHECK ((status = ''CANCELLED'' AND cancellation_reason IS NOT NULL AND CHAR_LENGTH(TRIM(cancellation_reason)) >= 3) OR (status <> ''CANCELLED'' AND cancellation_reason IS NULL))');
CALL sp_add_check_if_not_exists('order_details', 'chk_order_details_math', 'ALTER TABLE order_details ADD CONSTRAINT chk_order_details_math CHECK (quantity > 0 AND unit_price >= 0 AND discount >= 0 AND total >= 0 AND total = ROUND(quantity * unit_price, 2) - discount AND (unit_type <> ''UNIT'' OR quantity = FLOOR(quantity)))');
-- End Orders Core F3
-- Order to Sale F5
CALL sp_add_check_if_not_exists('sales', 'chk_sales_delivery_fee', 'ALTER TABLE sales ADD CONSTRAINT chk_sales_delivery_fee CHECK (delivery_fee >= 0)');
CALL sp_add_check_if_not_exists('sales', 'chk_sales_totals', 'ALTER TABLE sales ADD CONSTRAINT chk_sales_totals CHECK (subtotal >= 0 AND discount_total >= 0 AND discount_total <= subtotal AND total = subtotal - discount_total + delivery_fee)');
CALL sp_add_check_if_not_exists('sale_deliveries', 'chk_delivery_provider', 'ALTER TABLE sale_deliveries ADD CONSTRAINT chk_delivery_provider CHECK (((provider_type IS NULL AND assigned_to_user_id IS NULL AND external_provider_name IS NULL AND external_reference IS NULL AND external_contact_name IS NULL AND external_contact_phone IS NULL AND external_cost IS NULL) OR (provider_type IS NOT NULL AND provider_type = ''INTERNAL'' AND assigned_to_user_id IS NOT NULL AND external_provider_name IS NULL AND external_reference IS NULL AND external_contact_name IS NULL AND external_contact_phone IS NULL AND external_cost IS NULL) OR (provider_type IS NOT NULL AND provider_type = ''THIRD_PARTY'' AND assigned_to_user_id IS NULL AND external_provider_name IS NOT NULL AND CHAR_LENGTH(TRIM(external_provider_name)) > 0 AND (external_cost IS NULL OR external_cost >= 0))))');
-- F8 Returns / Refunds
CALL sp_add_check_if_not_exists('sale_returns', 'chk_return_amounts', 'ALTER TABLE `sale_returns` ADD CONSTRAINT `chk_return_amounts` CHECK (merchandise_amount >= 0 AND delivery_fee_refund >= 0 AND total_refund >= 0 AND total_refund = merchandise_amount + delivery_fee_refund)');
CALL sp_add_check_if_not_exists('sale_return_items', 'chk_return_item', 'ALTER TABLE `sale_return_items` ADD CONSTRAINT `chk_return_item` CHECK (quantity > 0 AND refund_amount >= 0 AND restock IN (0,1))');
CALL sp_add_check_if_not_exists('sale_refunds', 'chk_refund_amount', 'ALTER TABLE `sale_refunds` ADD CONSTRAINT `chk_refund_amount` CHECK (amount > 0 AND ((idCashSession IS NULL AND idCashMovement IS NULL) OR (idCashSession IS NOT NULL AND idCashMovement IS NOT NULL)))');

-- F10.1 Wholesale pricing
CALL sp_add_check_if_not_exists('businesses', 'chk_business_wholesale', 'ALTER TABLE businesses ADD CONSTRAINT chk_business_wholesale CHECK (wholesale_enabled IN (0,1) AND wholesale_qualification_type IN (''AMOUNT'',''QUANTITY'') AND (wholesale_minimum_amount IS NULL OR wholesale_minimum_amount > 0) AND (wholesale_minimum_quantity IS NULL OR wholesale_minimum_quantity > 0) AND (wholesale_enabled = 0 OR (wholesale_qualification_type = ''AMOUNT'' AND wholesale_minimum_amount IS NOT NULL) OR (wholesale_qualification_type = ''QUANTITY'' AND wholesale_minimum_quantity IS NOT NULL)))');
CALL sp_add_check_if_not_exists('customers', 'chk_customer_pricing_tier', 'ALTER TABLE customers ADD CONSTRAINT chk_customer_pricing_tier CHECK ((pricing_tier = ''RETAIL'' AND wholesale_since IS NULL) OR (pricing_tier = ''WHOLESALE'' AND wholesale_since IS NOT NULL))');
CALL sp_add_check_if_not_exists('sales', 'chk_sale_wholesale_customer', 'ALTER TABLE sales ADD CONSTRAINT chk_sale_wholesale_customer CHECK (pricing_type IS NULL OR pricing_type <> ''WHOLESALE'' OR idCustomer IS NOT NULL)');


-- F1 commercial integrity.
CALL sp_add_check_if_not_exists('product_bundles', 'chk_product_bundles_window', 'ALTER TABLE product_bundles ADD CONSTRAINT chk_product_bundles_window CHECK (enabled IN (0,1) AND published IN (0,1) AND show_countdown IN (0,1) AND (show_countdown=0 OR ends_at IS NOT NULL) AND (starts_at IS NULL OR ends_at IS NULL OR ends_at>starts_at) AND revision>0)');
CALL sp_add_check_if_not_exists('product_promotions', 'chk_product_promotions_window', 'ALTER TABLE product_promotions ADD CONSTRAINT chk_product_promotions_window CHECK (enabled IN (0,1) AND published IN (0,1) AND show_countdown IN (0,1) AND (show_countdown=0 OR ends_at IS NOT NULL) AND (starts_at IS NULL OR ends_at IS NULL OR ends_at>starts_at) AND revision>0)');
CALL sp_add_check_if_not_exists('product_bundles', 'chk_bundle_mode', 'ALTER TABLE product_bundles ADD CONSTRAINT chk_bundle_mode CHECK (mode IN (''AUTO_RETAIL'',''AUTO_WHOLESALE'',''FIXED_PRICE'',''CUSTOM_PRICES'') AND ((mode=''FIXED_PRICE'' AND fixed_price IS NOT NULL AND fixed_price>0) OR (mode<>''FIXED_PRICE'' AND fixed_price IS NULL)))');
CALL sp_add_check_if_not_exists('product_bundle_items', 'chk_bundle_quantity', 'ALTER TABLE product_bundle_items ADD CONSTRAINT chk_bundle_quantity CHECK (quantity>0 AND quantity<=1000000)');
CALL sp_add_check_if_not_exists('product_promotions', 'chk_promotion_mode', 'ALTER TABLE product_promotions ADD CONSTRAINT chk_promotion_mode CHECK (tier IN (''RETAIL'',''WHOLESALE'') AND mode IN (''FIXED_PRICE'',''PERCENTAGE'') AND value>0 AND (mode<>''PERCENTAGE'' OR value<100))');
CALL sp_add_check_if_not_exists('sale_details', 'chk_sale_detail_cost', 'ALTER TABLE sale_details ADD CONSTRAINT chk_sale_detail_cost CHECK (unit_cost_snapshot IS NULL OR unit_cost_snapshot>=0)');
CALL sp_add_check_if_not_exists('sale_commercial_lines', 'chk_commercial_origin', 'ALTER TABLE sale_commercial_lines ADD CONSTRAINT chk_commercial_origin CHECK (price_origin IN (''BASE'',''MANUAL'',''PROMOTION'',''BUNDLE'') AND base_unit_price>0 AND ((price_origin=''PROMOTION'' AND promotion_snapshot IS NOT NULL) OR (price_origin<>''PROMOTION'' AND promotion_snapshot IS NULL)) AND ((price_origin=''BUNDLE'' AND bundle_snapshot IS NOT NULL AND group_key IS NOT NULL) OR (price_origin<>''BUNDLE'' AND bundle_snapshot IS NULL AND group_key IS NULL)))');
CALL sp_add_check_if_not_exists('product_bundles', 'chk_bundle_dual_prices', 'ALTER TABLE product_bundles ADD CONSTRAINT chk_bundle_dual_prices CHECK ((mode=''CUSTOM_PRICES'' OR (retail_price_override IS NULL AND wholesale_price_override IS NULL)) AND (retail_price_override IS NULL OR (retail_price_override>0 AND retail_price_override<=9000000000000)) AND (wholesale_price_override IS NULL OR (wholesale_price_override>0 AND wholesale_price_override<=9000000000000)))');

DROP PROCEDURE IF EXISTS sp_add_check_if_not_exists;
DROP PROCEDURE IF EXISTS sp_rename_column_if_exists;
DROP PROCEDURE IF EXISTS sp_drop_check_if_exists;
