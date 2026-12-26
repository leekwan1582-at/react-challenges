CREATE DATABASE IF NOT EXISTS travel_planner
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE travel_planner;

CREATE TABLE IF NOT EXISTS trips (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS locations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  address TEXT,
  lat DECIMAL(9, 6) NULL,
  lng DECIMAL(9, 6) NULL,
  gcj02_lat DECIMAL(9, 6) NULL,
  gcj02_lng DECIMAL(9, 6) NULL,
  bd09_lat DECIMAL(9, 6) NULL,
  bd09_lng DECIMAL(9, 6) NULL,
  visit_date DATE NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  sort_order INT NOT NULL DEFAULT 0,
  priority ENUM('P1', 'P2', 'P3', 'P4') NOT NULL DEFAULT 'P2',
  booking_status ENUM('confirmed', 'pending', 'not_booked', 'optional', 'cancelled') NOT NULL DEFAULT 'not_booked',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_locations_trip_order (trip_id, visit_date, sort_order, id),
  CONSTRAINT fk_locations_trip
    FOREIGN KEY (trip_id) REFERENCES trips(id)
    ON DELETE CASCADE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL,
  title VARCHAR(255) NOT NULL,
  booking_type VARCHAR(100) NOT NULL DEFAULT 'other',
  provider VARCHAR(255) NULL,
  reference_no VARCHAR(255) NULL,
  booking_date DATE NULL,
  end_date DATE NULL,
  sort_order INT NOT NULL DEFAULT 0,
  cost_cny DECIMAL(10, 2) NULL,
  status ENUM('confirmed', 'pending', 'not_booked', 'optional', 'cancelled') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_bookings_trip (trip_id, booking_date, status),
  INDEX idx_bookings_trip_order (trip_id, booking_date, sort_order, id),
  CONSTRAINT fk_bookings_trip
    FOREIGN KEY (trip_id) REFERENCES trips(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_bookings_location
    FOREIGN KEY (location_id) REFERENCES locations(id)
    ON DELETE SET NULL
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
