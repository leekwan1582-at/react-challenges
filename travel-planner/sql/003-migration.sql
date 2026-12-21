USE travel_planner;
ALTER TABLE locations
  ADD COLUMN region varchar(255)  NULL AFTER description;
  