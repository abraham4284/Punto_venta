DROP PROCEDURE IF EXISTS sp_storefront_get_catalog;
DELIMITER $$

CREATE PROCEDURE sp_storefront_get_catalog(
  IN p_business_slug VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
  SELECT
    b.name,
    b.slug,
    b.logo_url,
    b.business_type,
    b.wholesale_enabled,
    b.wholesale_minimum_amount,
    b.wholesale_qualification_type,
    b.wholesale_minimum_quantity
  FROM businesses b
  WHERE b.slug = p_business_slug
    AND b.is_active = 1
    AND b.status = 'ACTIVE'
  LIMIT 1;
END$$

DELIMITER ;


DROP PROCEDURE IF EXISTS sp_storefront_get_categories;
DELIMITER $$

CREATE PROCEDURE sp_storefront_get_categories(
  IN p_business_slug VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
  SELECT
    pc.idProductCategory,
    pc.name,
    pc.slug
  FROM businesses b
  INNER JOIN product_categories pc
    ON pc.idBusiness = b.idBusiness
  WHERE b.slug = p_business_slug
    AND b.is_active = 1
    AND b.status = 'ACTIVE'
    AND pc.is_active = 1
  ORDER BY pc.name ASC, pc.idProductCategory ASC;
END$$

DELIMITER ;


DROP PROCEDURE IF EXISTS sp_storefront_get_products;
DELIMITER $$

CREATE PROCEDURE sp_storefront_get_products(
  IN p_business_slug VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  IN p_limit INT,
  IN p_offset INT,
  IN p_search VARCHAR(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  IN p_category_slug VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
  DECLARE v_search VARCHAR(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  DECLARE v_pattern VARCHAR(450) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  DECLARE v_tokens LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  SET v_search = TRIM(REGEXP_REPLACE(COALESCE(p_search, ''), '[[:space:]]+', ' '));
  SET v_pattern = REPLACE(REPLACE(REPLACE(v_search, '!', '!!'), '%', '!%'), '_', '!_');
  SET v_tokens = IF(v_search = '', '[]', CONCAT('[', REPLACE(JSON_QUOTE(v_search), ' ', '","'), ']'));
  IF JSON_LENGTH(v_tokens) > 8 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PUBLIC_SEARCH_TOKEN_LIMIT';
  END IF;
  SELECT
    p.idProduct,
    p.name,
    p.slug,
    p.description,
    p.unit_type,
    p.price_sale,
    p.price_wholesale,
    p.image_url,
    p.sale_mode,
    p.availability_note,
    (
      SELECT pi.image_url
      FROM product_images pi
      WHERE pi.idBusiness = b.idBusiness
        AND pi.idProduct = p.idProduct
        AND (
          p.image_url IS NULL
          OR pi.image_url <> p.image_url
        )
      ORDER BY pi.sort_order ASC, pi.idProductImage ASC
      LIMIT 1
    ) AS secondary_image_url,
    pc.idProductCategory,
    pc.slug AS product_category_slug,
    pc.name AS product_category_name,
    COALESCE(active_stock.stock_available, 0) AS stock_available
  FROM businesses b
  INNER JOIN products p
    ON p.idBusiness = b.idBusiness
  INNER JOIN product_categories pc
    ON pc.idBusiness = b.idBusiness
    AND pc.idProductCategory = p.idProductCategory
  LEFT JOIN (
    SELECT
      s.idBusiness,
      s.idProduct,
      COALESCE(SUM(
        CASE
          WHEN s.quantity > 0 THEN s.quantity
          ELSE 0
        END
      ), 0) AS stock_available
    FROM stock s
    INNER JOIN deposits d
      ON d.idBusiness = s.idBusiness
      AND d.idDeposit = s.idDeposit
      AND d.is_active = 1
    GROUP BY s.idBusiness, s.idProduct
  ) active_stock
    ON active_stock.idBusiness = b.idBusiness
    AND active_stock.idProduct = p.idProduct
  WHERE b.slug = p_business_slug
    AND b.is_active = 1
    AND b.status = 'ACTIVE'
    AND p.is_active = 1
    AND pc.is_active = 1
    AND (
      v_search = '' OR NOT EXISTS (
        SELECT 1 FROM JSON_TABLE(v_tokens, '$[*]' COLUMNS(term VARCHAR(150) PATH '$')) t
        WHERE NOT (COALESCE(p.name, '') LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!' OR COALESCE(p.description, '') LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!' OR COALESCE(pc.name, '') LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!' OR COALESCE(pc.slug, '') LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!')
      )
    )
    AND (
      p_category_slug IS NULL
      OR p_category_slug = ''
      OR pc.slug = p_category_slug
    )
  ORDER BY
    CASE
      WHEN v_search = '' THEN 100
      WHEN JSON_LENGTH(v_tokens) > 1 THEN CASE
        WHEN p.name = v_search THEN 1
        WHEN p.name LIKE CONCAT(v_pattern, '%') ESCAPE '!' THEN 2
        WHEN p.name LIKE CONCAT('%', v_pattern, '%') ESCAPE '!' THEN 3
        WHEN NOT EXISTS (SELECT 1 FROM JSON_TABLE(v_tokens, '$[*]' COLUMNS(term VARCHAR(150) PATH '$')) t WHERE NOT (p.name LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!')) THEN 4
        WHEN pc.name = v_search THEN 5
        ELSE 6 END
      WHEN p.name = v_search THEN 1
      WHEN pc.name = v_search THEN 2
      WHEN p.name LIKE CONCAT(v_pattern, '%') ESCAPE '!' THEN 3
      WHEN pc.name LIKE CONCAT(v_pattern, '%') ESCAPE '!' THEN 4
      WHEN p.name LIKE CONCAT('%', v_pattern, '%') ESCAPE '!' THEN 5
      WHEN pc.name LIKE CONCAT('%', v_pattern, '%') ESCAPE '!' THEN 6
      WHEN p.description LIKE CONCAT('%', v_pattern, '%') ESCAPE '!' THEN 7
      WHEN pc.slug LIKE CONCAT('%', v_pattern, '%') ESCAPE '!' THEN 8
      ELSE 100
    END,
    p.name ASC,
    p.idProduct ASC
  LIMIT p_limit OFFSET p_offset;

  SELECT COUNT(DISTINCT p.idProduct) AS totalRecords
  FROM businesses b
  INNER JOIN products p
    ON p.idBusiness = b.idBusiness
  INNER JOIN product_categories pc
    ON pc.idBusiness = b.idBusiness
    AND pc.idProductCategory = p.idProductCategory
  WHERE b.slug = p_business_slug
    AND b.is_active = 1
    AND b.status = 'ACTIVE'
    AND p.is_active = 1
    AND pc.is_active = 1
    AND (
      v_search = '' OR NOT EXISTS (
        SELECT 1 FROM JSON_TABLE(v_tokens, '$[*]' COLUMNS(term VARCHAR(150) PATH '$')) t
        WHERE NOT (COALESCE(p.name, '') LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!' OR COALESCE(p.description, '') LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!' OR COALESCE(pc.name, '') LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!' OR COALESCE(pc.slug, '') LIKE CONCAT('%', REPLACE(REPLACE(REPLACE(CONVERT(t.term USING utf8mb4) COLLATE utf8mb4_unicode_ci, '!', '!!'), '%', '!%'), '_', '!_'), '%') ESCAPE '!')
      )
    )
    AND (
      p_category_slug IS NULL
      OR p_category_slug = ''
      OR pc.slug = p_category_slug
    );
END$$

DELIMITER ;


DROP PROCEDURE IF EXISTS sp_storefront_get_product_by_id;
DROP PROCEDURE IF EXISTS sp_storefront_get_product_by_slug;
DELIMITER $$

CREATE PROCEDURE sp_storefront_get_product_by_slug(
  IN p_business_slug VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  IN p_product_slug VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
  SELECT
    p.idProduct,
    p.name,
    p.slug,
    p.description,
    p.rich_content,
    p.unit_type,
    p.price_sale,
    p.price_wholesale,
    p.image_url,
    p.sale_mode,
    p.availability_note,
    pc.idProductCategory,
    pc.slug AS product_category_slug,
    pc.name AS product_category_name,
    COALESCE(active_stock.stock_available, 0) AS stock_available
  FROM businesses b
  INNER JOIN products p
    ON p.idBusiness = b.idBusiness
  INNER JOIN product_categories pc
    ON pc.idBusiness = b.idBusiness
    AND pc.idProductCategory = p.idProductCategory
  LEFT JOIN (
    SELECT
      s.idBusiness,
      s.idProduct,
      COALESCE(SUM(
        CASE
          WHEN s.quantity > 0 THEN s.quantity
          ELSE 0
        END
      ), 0) AS stock_available
    FROM stock s
    INNER JOIN deposits d
      ON d.idBusiness = s.idBusiness
      AND d.idDeposit = s.idDeposit
      AND d.is_active = 1
    GROUP BY s.idBusiness, s.idProduct
  ) active_stock
    ON active_stock.idBusiness = b.idBusiness
    AND active_stock.idProduct = p.idProduct
  WHERE b.slug = p_business_slug
    AND b.is_active = 1
    AND b.status = 'ACTIVE'
    AND p.slug = p_product_slug
    AND p.is_active = 1
    AND pc.is_active = 1
  LIMIT 1;

  SELECT
    pi.image_url,
    pi.alt_text,
    pi.sort_order
  FROM businesses b
  INNER JOIN products p
    ON p.idBusiness = b.idBusiness
  INNER JOIN product_categories pc
    ON pc.idBusiness = b.idBusiness
    AND pc.idProductCategory = p.idProductCategory
  INNER JOIN product_images pi
    ON pi.idBusiness = b.idBusiness
    AND pi.idProduct = p.idProduct
  WHERE b.slug = p_business_slug
    AND b.is_active = 1
    AND b.status = 'ACTIVE'
    AND p.slug = p_product_slug
    AND p.is_active = 1
    AND pc.is_active = 1
  ORDER BY pi.sort_order ASC, pi.idProductImage ASC;
END$$

DELIMITER ;
