USE travel_planner;

-- Extend locations with execution fields
ALTER TABLE locations
  ADD COLUMN IF NOT EXISTS start_time TIME NULL AFTER visit_date,
  ADD COLUMN IF NOT EXISTS end_time TIME NULL AFTER start_time,
  ADD COLUMN IF NOT EXISTS priority ENUM('P1', 'P2', 'P3', 'P4') NOT NULL DEFAULT 'P2' AFTER sort_order,
  ADD COLUMN IF NOT EXISTS booking_status ENUM('confirmed', 'pending', 'not_booked', 'optional', 'cancelled') NOT NULL DEFAULT 'not_booked' AFTER priority;

-- Central booking & reservation register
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
