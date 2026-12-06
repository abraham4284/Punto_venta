-- 010 F1 commercial pricing. OPERATOR ONLY, no data backfill/reset.
-- Verify target/backup and 001..009/UTC first. All features default disabled/unpublished.
-- Re-run is object-existence based; mismatched existing definitions require review.
-- Then reimport procedures/sales.sql in full, deploy compatible backend, run read-only preflight.
-- Do NOT run the full seed (it resets old role grants) or baseline on an existing DB.

SET SESSION time_zone = '+00:00';

-- F1 commercial definitions: no separate stock or economic revenue rows.
CREATE TABLE IF NOT EXISTS product_bundles (
  idBundle INT NOT NULL AUTO_INCREMENT,
  idBusiness INT NOT NULL,
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(160) NOT NULL,
  description VARCHAR(2000) NULL,
  image_url VARCHAR(2048) NULL,
  mode VARCHAR(20) NOT NULL,
  fixed_price DECIMAL(18,2) NULL,
  enabled TINYINT NOT NULL DEFAULT 0,
  published TINYINT NOT NULL DEFAULT 0,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  show_countdown TINYINT NOT NULL DEFAULT 0,
  revision INT NOT NULL DEFAULT 1,
  created_by_user_id INT NOT NULL,
  updated_by_user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (idBundle),
  UNIQUE KEY uq_bundle_business_id (idBusiness,idBundle),
  UNIQUE KEY uq_bundle_slug (idBusiness,slug),
  KEY ix_bundle_public (idBusiness,enabled,published,starts_at,ends_at,idBundle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS product_bundle_items (
  idBusiness INT NOT NULL,
  idBundle INT NOT NULL,
  idProduct INT NOT NULL,
  quantity INT NOT NULL,
  PRIMARY KEY (idBusiness,idBundle,idProduct),
  KEY ix_bundle_product (idBusiness,idProduct)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS product_promotions (
  idPromotion INT NOT NULL AUTO_INCREMENT,
  idBusiness INT NOT NULL,
  idProduct INT NOT NULL,
  tier VARCHAR(20) NOT NULL,
  mode VARCHAR(20) NOT NULL,
  value DECIMAL(18,2) NOT NULL,
  enabled TINYINT NOT NULL DEFAULT 0,
  published TINYINT NOT NULL DEFAULT 0,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  show_countdown TINYINT NOT NULL DEFAULT 0,
  revision INT NOT NULL DEFAULT 1,
  created_by_user_id INT NOT NULL,
  updated_by_user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (idPromotion),
  UNIQUE KEY uq_promotion_business_id (idBusiness,idPromotion),
  KEY ix_promotion_product_window (idBusiness,idProduct,tier,enabled,starts_at,ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS commercial_sale_requests (
  idBusiness INT NOT NULL,
  idempotency_key VARCHAR(64) NOT NULL,
  fingerprint CHAR(64) NOT NULL,
  idSale INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (idBusiness,idempotency_key),
  UNIQUE KEY uq_commercial_sale (idBusiness,idSale)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS sale_commercial_lines (
  idBusiness INT NOT NULL,
  idSaleDetail INT NOT NULL,
  price_origin VARCHAR(20) NOT NULL,
  base_unit_price DECIMAL(18,2) NOT NULL,
  promotion_snapshot JSON NULL,
  bundle_snapshot JSON NULL,
  group_key VARCHAR(80) NULL,
  PRIMARY KEY (idBusiness,idSaleDetail)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DELIMITER $$
DROP PROCEDURE IF EXISTS sp_migrate_commercial_010$$
CREATE PROCEDURE sp_migrate_commercial_010()
BEGIN
 IF DATABASE() IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Select and verify target DB first'; END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='sale_details' AND COLUMN_NAME='unit_cost_snapshot') THEN
  ALTER TABLE sale_details ADD COLUMN unit_cost_snapshot DECIMAL(18,2) NULL;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME='fk_bundle_business') THEN
  ALTER TABLE product_bundles ADD CONSTRAINT fk_bundle_business FOREIGN KEY (idBusiness) REFERENCES businesses (idBusiness) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundle_items' AND CONSTRAINT_NAME='fk_bundle_item_bundle') THEN
  ALTER TABLE product_bundle_items ADD CONSTRAINT fk_bundle_item_bundle FOREIGN KEY (idBusiness,idBundle) REFERENCES product_bundles (idBusiness,idBundle) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundle_items' AND CONSTRAINT_NAME='fk_bundle_item_product') THEN
  ALTER TABLE product_bundle_items ADD CONSTRAINT fk_bundle_item_product FOREIGN KEY (idBusiness,idProduct) REFERENCES products (idBusiness,idProduct) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_promotions' AND CONSTRAINT_NAME='fk_promotion_product') THEN
  ALTER TABLE product_promotions ADD CONSTRAINT fk_promotion_product FOREIGN KEY (idBusiness,idProduct) REFERENCES products (idBusiness,idProduct) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='commercial_sale_requests' AND CONSTRAINT_NAME='fk_commercial_request_business') THEN
  ALTER TABLE commercial_sale_requests ADD CONSTRAINT fk_commercial_request_business FOREIGN KEY (idBusiness) REFERENCES businesses (idBusiness) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='commercial_sale_requests' AND CONSTRAINT_NAME='fk_commercial_request_sale') THEN
  ALTER TABLE commercial_sale_requests ADD CONSTRAINT fk_commercial_request_sale FOREIGN KEY (idBusiness,idSale) REFERENCES sales (idBusiness,idSale) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='sale_commercial_lines' AND CONSTRAINT_NAME='fk_commercial_line_detail') THEN
  ALTER TABLE sale_commercial_lines ADD CONSTRAINT fk_commercial_line_detail FOREIGN KEY (idBusiness,idSaleDetail) REFERENCES sale_details (idBusiness,idSaleDetail) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME='fk_bundle_created_by_user_id') THEN
  ALTER TABLE product_bundles ADD CONSTRAINT fk_bundle_created_by_user_id FOREIGN KEY (idBusiness,created_by_user_id) REFERENCES business_users (idBusiness,idUser) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME='fk_bundle_updated_by_user_id') THEN
  ALTER TABLE product_bundles ADD CONSTRAINT fk_bundle_updated_by_user_id FOREIGN KEY (idBusiness,updated_by_user_id) REFERENCES business_users (idBusiness,idUser) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_promotions' AND CONSTRAINT_NAME='fk_promotion_created_by_user_id') THEN
  ALTER TABLE product_promotions ADD CONSTRAINT fk_promotion_created_by_user_id FOREIGN KEY (idBusiness,created_by_user_id) REFERENCES business_users (idBusiness,idUser) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_promotions' AND CONSTRAINT_NAME='fk_promotion_updated_by_user_id') THEN
  ALTER TABLE product_promotions ADD CONSTRAINT fk_promotion_updated_by_user_id FOREIGN KEY (idBusiness,updated_by_user_id) REFERENCES business_users (idBusiness,idUser) ON DELETE RESTRICT ON UPDATE RESTRICT;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME='chk_product_bundles_window') THEN
  ALTER TABLE product_bundles ADD CONSTRAINT chk_product_bundles_window CHECK (enabled IN (0,1) AND published IN (0,1) AND show_countdown IN (0,1) AND (show_countdown=0 OR ends_at IS NOT NULL) AND (starts_at IS NULL OR ends_at IS NULL OR ends_at>starts_at) AND revision>0);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_promotions' AND CONSTRAINT_NAME='chk_product_promotions_window') THEN
  ALTER TABLE product_promotions ADD CONSTRAINT chk_product_promotions_window CHECK (enabled IN (0,1) AND published IN (0,1) AND show_countdown IN (0,1) AND (show_countdown=0 OR ends_at IS NOT NULL) AND (starts_at IS NULL OR ends_at IS NULL OR ends_at>starts_at) AND revision>0);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundles' AND CONSTRAINT_NAME='chk_bundle_mode') THEN
  ALTER TABLE product_bundles ADD CONSTRAINT chk_bundle_mode CHECK (mode IN ('AUTO_RETAIL','AUTO_WHOLESALE','FIXED_PRICE') AND ((mode='FIXED_PRICE' AND fixed_price IS NOT NULL AND fixed_price>0) OR (mode<>'FIXED_PRICE' AND fixed_price IS NULL)));
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_bundle_items' AND CONSTRAINT_NAME='chk_bundle_quantity') THEN
  ALTER TABLE product_bundle_items ADD CONSTRAINT chk_bundle_quantity CHECK (quantity>0 AND quantity<=1000000);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='product_promotions' AND CONSTRAINT_NAME='chk_promotion_mode') THEN
  ALTER TABLE product_promotions ADD CONSTRAINT chk_promotion_mode CHECK (tier IN ('RETAIL','WHOLESALE') AND mode IN ('FIXED_PRICE','PERCENTAGE') AND value>0 AND (mode<>'PERCENTAGE' OR value<100));
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='sale_details' AND CONSTRAINT_NAME='chk_sale_detail_cost') THEN
  ALTER TABLE sale_details ADD CONSTRAINT chk_sale_detail_cost CHECK (unit_cost_snapshot IS NULL OR unit_cost_snapshot>=0);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='sale_commercial_lines' AND CONSTRAINT_NAME='chk_commercial_origin') THEN
  ALTER TABLE sale_commercial_lines ADD CONSTRAINT chk_commercial_origin CHECK (price_origin IN ('BASE','MANUAL','PROMOTION','BUNDLE') AND base_unit_price>0 AND ((price_origin='PROMOTION' AND promotion_snapshot IS NOT NULL) OR (price_origin<>'PROMOTION' AND promotion_snapshot IS NULL)) AND ((price_origin='BUNDLE' AND bundle_snapshot IS NOT NULL AND group_key IS NOT NULL) OR (price_origin<>'BUNDLE' AND bundle_snapshot IS NULL AND group_key IS NULL)));
 END IF;
END$$
CALL sp_migrate_commercial_010()$$
DROP PROCEDURE sp_migrate_commercial_010$$
DELIMITER ;

-- F1 additive grants; never reset custom user overrides.
INSERT IGNORE INTO permissions (code,module,action,name,description,is_active) VALUES
('bundles.view','bundles','view','Ver combos','Consultar definiciones de combos',1),
('bundles.manage','bundles','manage','Gestionar combos','Crear y editar combos',1),
('product_promotions.view','product_promotions','view','Ver promociones','Consultar promociones de producto',1),
('product_promotions.manage','product_promotions','manage','Gestionar promociones','Crear y editar promociones',1),
('commercial.costs.view','commercial','costs_view','Ver costos comerciales','Costos y margenes de definiciones y ventas',1);
INSERT IGNORE INTO role_permissions (role,idPermission)
SELECT 'ADMIN',idPermission FROM permissions WHERE code IN ('bundles.view','bundles.manage','product_promotions.view','product_promotions.manage');
-- Cost access: OWNER implicit; other roles require an explicit user grant.
