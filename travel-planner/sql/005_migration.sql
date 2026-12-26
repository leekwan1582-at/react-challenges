USE travel_planner;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0 AFTER booking_date;

CREATE INDEX IF NOT EXISTS idx_bookings_trip_order
  ON bookings (trip_id, booking_date, sort_order, id);
