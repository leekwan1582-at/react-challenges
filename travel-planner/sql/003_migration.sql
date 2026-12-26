USE travel_planner;

CREATE TABLE IF NOT EXISTS regions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO regions (name) VALUES
  ('大理白族自治州'),
  ('丽江市'),
  ('昆明市'),
  ('其他');

INSERT IGNORE INTO categories (name) VALUES
  ('景点'),
  ('交通'),
  ('住宿'),
  ('餐饮'),
  ('其他');

ALTER TABLE locations
  ADD COLUMN IF NOT EXISTS region_id BIGINT UNSIGNED NULL AFTER address,
  ADD COLUMN IF NOT EXISTS category_id BIGINT UNSIGNED NULL AFTER region_id,
  ADD CONSTRAINT fk_locations_region
    FOREIGN KEY (region_id) REFERENCES regions(id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_locations_category
    FOREIGN KEY (category_id) REFERENCES categories(id)
    ON DELETE SET NULL;
