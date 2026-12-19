USE travel_planner;
ALTER TABLE locations
  ADD COLUMN description TEXT NULL AFTER lng;
  