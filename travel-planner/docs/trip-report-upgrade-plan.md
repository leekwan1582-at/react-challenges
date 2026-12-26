# Implementation Plan: Travel Planning & Execution Report Upgrade

## 1. Overview & Design Principles

This plan outlines a practical, staged upgrade of `travel-planner` toward a **Travel Planning & Execution Report** architecture without over-engineering the database or duplicating state.

### Core Principles
- **Single Source of Truth**: Keep MariaDB + the React app as the only place where trip data is created and edited.
- **Read-Only, Offline-Friendly Export**: The downloaded HTML report should be a self-contained, offline-capable, printable execution dashboard — never a second editing surface that drifts out of sync with MariaDB.
- **Minimal Schema Extension**: Preserve existing `trips`, `locations`, `regions`, and `categories` tables and extend incrementally rather than introducing 7 new overlapping entities upfront.

---

## 2. Stage 1 — Sidebar Dashboard HTML Report (Zero DB Changes)

Upgrade `generateHtml()` in [src/utils/tripReport.js](file:///home/leekwan/code/react-challenges/travel-planner/src/utils/tripReport.js) to render a dashboard-style report using only the data already stored in `trips`, `locations`, `regions`, and `categories`.

### Report Sections
| No. | Section | Data Source |
| :--- | :--- | :--- |
| `01` | **Overview** | Trip metadata (`title`, `description`, travel date range derived from `visit_date`) + summary cards (total destinations, total days, distinct regions, category counts) + geographical route progression. |
| `02` | **Master Schedule** | Consolidated table grouped by `visit_date`: date, regions/cities, key activities, accommodation (`住宿`), and transportation (`交通`). |
| `03` | **Daily Itinerary** | Expandable/collapsible `<details>` panel per `visit_date`, ordered by `sort_order`, displaying `#`, `Category`, `Destination` (`name` + `address`), `Description`, `Baidu Map`, and `Baidu Search` links. |
| `04` | **Transportation** | Filtered standalone view of all `交通` category items across the trip with clickable Baidu Map / Baidu Search links. |
| `05` | **Accommodation** | Filtered standalone view of all `住宿` category items across the trip (highlighting dates without an accommodation record). |
| `06` | **Destinations** | Full destination directory grouped and filterable by category (`景点`, `餐饮`, `住宿`, `交通`, `其他`). |

### Interactive Read-Only Features (Pure Inline CSS + Vanilla JS)
- Left sidebar navigation to jump between sections `01–06` (collapses gracefully on narrow/mobile screens).
- Client-side search box and category filter buttons inside the exported HTML.
- Expand / Collapse All toggle for Daily Itinerary `<details>` panels.
- Print-friendly stylesheet (`@media print`) that hides sidebar/controls and expands all daily panels.
- Preserves existing `getReportProtocol()` behavior (`baidumap://` URI scheme when `VITE_REPORT_OPTIONS=baidumap`, `https://` otherwise).

### UI Wireframe — Exported HTML Dashboard Report

```text
+------------------------------------------------------------------------------------------------------+
|  SIDEBAR                 |  YUNNAN TRIP 2026                                          [ Print ]      |
|  ----------------------  |  2026-12-28 to 2027-01-03  |  Route: 昆明 -> 大理 -> 丽江                  |
|                          |                                                                           |
|  01 Overview             |  +----------------+ +----------------+ +--------------+ +---------------+ |
|  02 Master Schedule      |  | Total Dest.    | | Total Days     | | Regions      | | Categories    | |
|  03 Daily Itinerary      |  |      19        | |       7        | |      3       | |       5       | |
|  04 Transportation       |  +----------------+ +----------------+ +--------------+ +---------------+ |
|  05 Accommodation        |                                                                           |
|  06 Destinations         |  [ Search destinations...        ]  [All][景点][餐饮][住宿][交通][其他]    |
|                          |                                            [ Expand All ] [ Collapse All ]|
|  ----------------------  |                                                                           |
|  [ Print Full Report ]   |  v 2026-12-28 (3 stops)                                                   |
|                          |  +---+----------+-----------------------------+-----------+-------------+ |
|                          |  | # | Category | Destination                 | Baidu Map | Baidu Search| |
|                          |  +---+----------+-----------------------------+-----------+-------------+ |
|                          |  | 1 | 交通     | 昆明长水国际机场             | Open Map  | Search      | |
|                          |  |   |          | 中国云南省昆明市官渡区...    |           |             | |
|                          |  +---+----------+-----------------------------+-----------+-------------+ |
|                          |  |   | 云南核心国际航空枢纽 (description row spanning columns 2-5)         | |
|                          |  +---+----------+-----------------------------+-----------+-------------+ |
|                          |  | 2 | 交通     | 机场中心站                   | Open Map  | Search      | |
|                          |  +---+----------+-----------------------------+-----------+-------------+ |
|                          |                                                                           |
|                          |  > 2026-12-29 (4 stops)                                                   |
|                          |  > 2026-12-30 (3 stops)                                                   |
+------------------------------------------------------------------------------------------------------+
```

#### Main Content Snippet — `02 Master Schedule`

```text
02 Master Schedule
+------------+------------------+---------------------------+----------------+------------------+
| Date       | Region / City    | Key Activities            | Accommodation  | Transport        |
+------------+------------------+---------------------------+----------------+------------------+
| 2026-12-28 | 昆明 -> 大理      | 昆明机场, 大理古城         | 远庐·山沁       | 机场 -> 高铁      |
| 2026-12-29 | 大理             | 喜洲古镇, 理想邦           | (Missing!)     | 包车 / 打车       |
| 2026-12-31 | 大理 -> 丽江      | 忠义市场, 丽江古城         | 都泊林·浮光集   | 高铁 / 包车       |
+------------+------------------+---------------------------+----------------+------------------+
```

#### Main Content Snippet — `05 Accommodation`

```text
05 Accommodation  (auto-highlights dates without an accommodation record)
+------------+------------------+---------------------------+----------------+------------------+
| Date       | Region           | Hotel                     | Baidu Map      | Status           |
+------------+------------------+---------------------------+----------------+------------------+
| 2026-12-28 | 大理白族自治州    | 远庐·山沁                 | Open Map       | Assigned         |
| 2026-12-29 | 大理白族自治州    | [!] Missing accommodation | -              | Gap              |
| 2026-12-31 | 丽江市           | 都泊林·浮光集             | Open Map       | Assigned         |
+------------+------------------+---------------------------+----------------+------------------+
```

> `04 Transportation` and `06 Destinations` reuse the same table layout filtered by category.

---

## 3. Stage 2 — Core Execution Schema & UI (Minimal DB Extension)

Introduce timing, priority, and booking tracking with **1 new table + 4 new columns** on `locations`.

### 3.1 Database Migration (`sql/004_migration.sql` + `sql/schema.sql`)

```sql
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
  cost_cny DECIMAL(10, 2) NULL,
  status ENUM('confirmed', 'pending', 'not_booked', 'optional', 'cancelled') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_bookings_trip (trip_id, booking_date, status),
  CONSTRAINT fk_bookings_trip
    FOREIGN KEY (trip_id) REFERENCES trips(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_bookings_location
    FOREIGN KEY (location_id) REFERENCES locations(id)
    ON DELETE SET NULL
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 3.2 Backend API ([server/index.js](file:///home/leekwan/code/react-challenges/travel-planner/server/index.js))
- Extend `formatLocationRow`, `POST /api/trips/:tripId/locations`, and `PUT /api/locations/:id` to read/write `start_time`, `end_time`, `priority`, and `booking_status`.
- Add Booking CRUD endpoints:
  - `GET /api/trips/:tripId/bookings` — List bookings for a trip (ordered by `booking_date IS NULL, booking_date ASC, id ASC`).
  - `POST /api/trips/:tripId/bookings` — Create a booking.
  - `PUT /api/bookings/:id` — Update a booking.
  - `DELETE /api/bookings/:id` — Delete a booking.

### 3.3 Frontend Integration
- **[src/api/client.js](file:///home/leekwan/code/react-challenges/travel-planner/src/api/client.js)**: Add `getBookings`, `createBooking`, `updateBooking`, and `deleteBooking`.
- **[src/LocationList.jsx](file:///home/leekwan/code/react-challenges/travel-planner/src/LocationList.jsx)**:
  - Add `Start Time`, `End Time`, `Priority` (`P1–P4`), and `Booking Status` inputs to the Add / Edit / View Location modal.
  - Show compact time slot, priority, and status badges on destination rows.
- **[src/App.jsx](file:///home/leekwan/code/react-challenges/travel-planner/src/App.jsx)**:
  - Add a **Bookings** button in the top Trip Bar opening a Booking Tracker modal/drawer (table + Add/Edit/Delete booking form linked optionally to a destination in the active trip).
  - Pass `bookings` into `downloadTripReport(activeTrip, locations, format, bookings)`.
- **[src/utils/tripReport.js](file:///home/leekwan/code/react-challenges/travel-planner/src/utils/tripReport.js)**:
  - Surface `start_time` / `end_time`, `priority`, and `booking_status` in Daily Itinerary and Destination views.
  - Add Section `07 Bookings` with colour-coded status badges (`Confirmed`, `Pending`, `Not Booked`, `Optional`, `Cancelled`) and summary counts in Section `01 Overview`.

### UI Wireframes — React App (Stage 2)

#### A. Updated Top Trip Bar (`src/App.jsx`)

```text
+------------------------------------------------------------------------------------------------------+
| Travel Planner   [ Trip: Yunnan Trip 2026 v ] [+ New Trip] [Edit Trip] [Delete Trip] [Bookings (7)] [Report v] |
+------------------------------------------------------------------------------------------------------+
```

#### B. Updated Add / Edit Location Modal (`src/LocationList.jsx`)

```text
+------------------------------------------------------------+
| Edit Location                                          [X] |
+------------------------------------------------------------+
| Name:         [ 昆明长水国际机场                          ] |
| Address:      [ 中国云南省昆明市官渡区长水村               ] |
| Description:  [ 云南核心国际航空枢纽                       ] |
|               [                                          ] |
| Region:       [ 昆明市 v ]        Category: [ 交通 v ]     |
| Visit Date:   [ 2026-12-28 ]                               |
| Start Time:   [ 14:30 ]           End Time: [ 16:00 ]      |
| Priority:     [ P1 - Must v ]     Status:   [ Confirmed v] |
| Latitude:     [ 25.101944 ]       Longitude:[ 102.929167 ] |
| GCJ-02 Lat:   [ 25.098836 ]       GCJ-02 Lng:[ 102.930579] |
| BD-09 Lat:    [ 25.104850 ]       BD-09 Lng: [ 102.937093] |
+------------------------------------------------------------+
|                                 [ Cancel ] [ Update Loc. ] |
+------------------------------------------------------------+
```

#### C. Booking Tracker Modal (`src/App.jsx`)

```text
+------------------------------------------------------------------------------------+
| Booking Tracker — Yunnan Trip 2026                                             [X] |
+------------------------------------------------------------------------------------+
| [ Confirmed: 2 ]  [ Pending: 3 ]  [ Not Booked: 2 ]  [ Optional: 0 ]  [+ Add Book] |
|                                                                                    |
| +-----+-------------------+------------+----------+----------+-----------+-------+ |
| | #   | Item              | Date       | Provider | Ref No.  | Cost CNY  | Status| |
| +-----+-------------------+------------+----------+----------+-----------+-------+ |
| | 1   | KMG -> Dali Train | 2026-12-28 | 12306    | E123456  |    145.00 | [OK]  | |
| | 2   | 远庐·山沁 (Hotel) | 2026-12-28 | Trip.com | TR99881  |    680.00 | [OK]  | |
| | 3   | Jade Dragon Snow  | 2027-01-02 | WeChat   | -        |    300.00 | [TBD] | |
| +-----+-------------------+------------+----------+----------+-----------+-------+ |
|                                                                                    |
| Add / Edit Booking Form                                                            |
| Title: [_________________]  Linked Location: [ None v ]  Date: [ YYYY-MM-DD ]      |
| Type:  [ train v ]  Provider: [_______]  Ref: [_______]  Cost CNY: [_______]       |
| Status:[ pending v ]                                     [ Cancel ] [ Save Book ]  |
+------------------------------------------------------------------------------------+
```

---

## 4. Stage 3 — Optional Enhancements

Add only if needed for active trip management:
- **Budget Summary**: Aggregate `bookings.cost_cny` (plus optional manual expense entries) and show estimated totals in `CNY` and `SGD` (using a configurable exchange rate) in Section `08 Budget`.
- **Preparation Checklist**: Static or DB-backed checklist grouped by Documents, Clothing & Equipment, High-Altitude Preparation, and Digital Preparation (Section `09`).
- **Emergency & Contingency Plan**: Key emergency contacts, nearest hospitals, and weather/cancellation backup rows (Section `10`).

---

## 5. Implementation Checklist & Verification

### Stage 1 — Sidebar Dashboard HTML Report
- [x] Refactor `generateHtml()` in `src/utils/tripReport.js` into a sidebar dashboard with sections `01–06`.
- [x] Add inline search, category filter, Expand/Collapse All controls, and `@media print` styles.
- [x] Keep Baidu Map / Baidu Search links respecting `getReportProtocol()`.
- [x] Run `npm test && npm run lint && npm run build`.

### Stage 2 — Core Execution Schema & UI
- [x] Create `sql/004_migration.sql` and update `sql/schema.sql`.
- [x] Update `docs/database-er-diagram.md` to include the `bookings` table and new `locations` columns.
- [x] Extend `server/index.js` for the 4 new `locations` columns and `/api/bookings` CRUD routes.
- [x] Update `src/api/client.js`, `src/LocationList.jsx`, and `src/App.jsx` with execution fields and Booking Tracker UI.
- [x] Add Section `07 Bookings` and execution badges to `src/utils/tripReport.js`.
- [x] Run `npm test && npm run lint && npm run build`.

### Stage 3 — Optional Enhancements
- [ ] Add Budget summary (`CNY` / `SGD`), Preparation Checklist, and Emergency/Contingency sections.
- [ ] Verify exported HTML opens cleanly offline and prints legibly via browser Print Preview.
