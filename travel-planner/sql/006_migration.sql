USE travel_planner;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS end_date DATE NULL AFTER booking_date;
