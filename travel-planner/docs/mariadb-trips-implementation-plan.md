# Implementation Plan: Multi-Trip Travel Planner with MariaDB (Master + Detail)

## 1. UI Wireframe

```
+---------------------------------------------------------------------------------------------------+
|  Travel Planner                                                                                   |
|  [ Trip: Yunnan Trip 2026  v ]  [ + New Trip ]  [ Edit Trip ]  [ Delete Trip ]                    |
+---------------------------------------------------------------------------------------------------+
|                                                              |                                    |
|  +--------------------------------------------------------+  |  My Travel Destinations            |
|  | [OSM (Nominatim) v] [ Search map...              ] [Q] |  |  (Yunnan Trip 2026)                |
|  +--------------------------------------------------------+  |                                    |
|                                                              |  +--------------------------------+ |
|                                                              |  | Add New Location               | |
|                                                              |  | Name:    [___________________] | |
|                         MAP VIEW                             |  | Address: [___________________] | |
|                   (Leaflet + Markers for                     |  | Date:    [YYYY-MM-DD]          | |
|                    selected trip only)                       |  | Lat: [_______] Lng: [________] | |
|                                                              |  | [ + Add Location ]             | |
|                                                              |  +--------------------------------+ |
|                                                              |                                    |
|                                       [Fit All Destinations] |  +--------------------------------+ |
|                                                              |  | 1. 昆明长水国际机场 (KMG)       | |
|                                                              |  |    2026-12-20    [↑][↓][Ed][Del]| |
|                                                              |  +--------------------------------+ |
|                                                              |  | 2. 昆明站                      | |
|                                                              |  |    2026-12-20    [↑][↓][Ed][Del]| |
|                                                              |  +--------------------------------+ |
|                                                              |  | 3. 大理站                      | |
|                                                              |  |    2026-12-20    [↑][↓][Ed][Del]| |
|                                                              |  +--------------------------------+ |
|                                                              |  | 4. 酒店定位（远庐·山沁）         | |
|                                                              |  |    2026-12-20    [↑][↓][Ed][Del]| |
|                                                              |  +--------------------------------+ |
+---------------------------------------------------------------------------------------------------+
```

### Key UX Changes
- **Top Trip Bar**:
  - **Trip Selector (`<select>`)**: Switches the active trip; immediately updates both the Map markers and LocationList.
  - **`+ New Trip`**: Opens a Bootstrap modal to create a new trip (`title`, `description`).
  - **`Edit Trip` / `Delete Trip`**: Edits the active trip's title/description or deletes the trip (with confirmation, cascading to its locations).

---

## 2. MariaDB Database Schema

```sql
CREATE DATABASE IF NOT EXISTS travel_planner
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE travel_planner;

-- Master table
CREATE TABLE trips (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Detail (child) table
CREATE TABLE locations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(255) NOT NULL,
  address TEXT,
  lat DECIMAL(9, 6) NULL,
  lng DECIMAL(9, 6) NULL,
  visit_date DATE NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_locations_trip_order (trip_id, visit_date, sort_order, id),
  CONSTRAINT fk_locations_trip
    FOREIGN KEY (trip_id) REFERENCES trips(id)
    ON DELETE CASCADE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

---

## 3. Backend API (Node.js + Express + `mysql2`)

Create a lightweight `server/` folder (or `server.js`) using `express`, `cors`, and `mysql2/promise`:

### Environment Variables (`.env`)
```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=travel_planner
PORT=3001
```

### REST Endpoints
- **Trips (Master)**
  - `GET /api/trips` — List all trips.
  - `POST /api/trips` — Create a new trip (`{ title, description }`).
  - `PUT /api/trips/:id` — Update trip (`{ title, description }`).
  - `DELETE /api/trips/:id` — Delete trip (cascades to `locations`).
- **Locations (Detail)**
  - `GET /api/trips/:tripId/locations` — List locations for a trip (`ORDER BY visit_date ASC, sort_order ASC, id ASC`).
  - `POST /api/trips/:tripId/locations` — Add location (`{ name, address, lat, lng, visit_date, sort_order }`).
  - `PUT /api/locations/:id` — Update location (`{ name, address, lat, lng, visit_date, sort_order }`).
  - `PUT /api/trips/:tripId/locations/reorder` — Persist custom order (`{ orderedIds: number[] }`) in a DB transaction.
  - `DELETE /api/locations/:id` — Delete location.

---

## 4. Frontend Integration (`travel-planner/src/`)

1. **API Client (`src/api/client.js`)**:
   - Thin `fetch` wrappers for all `/api/trips` and `/api/locations` endpoints.
   - Configure Vite proxy in `vite.config.js` (`/api` → `http://localhost:3001`).
2. **State in `App.jsx`**:
   - Replace `localStorage` persistence with API calls.
   - Maintain `trips`, `activeTripId`, and `locations` (for `activeTripId`).
   - Add `TripBar` component (or inline header controls) + Bootstrap modal for creating/editing trips.
3. **`Map.jsx` & `LocationList.jsx`**:
   - `LocationList.jsx` adds a **Visit Date** (`<input type="date">`) field to the form, displays the date on each destination row, and provides **Move Up (`↑`) / Move Down (`↓`)** buttons to reorder stops (e.g., `昆明长水国际机场 (KMG)` → `昆明站` → `大理站` → `酒店定位（远庐·山沁）`).
   - `Map.jsx` continues receiving `locations` for the currently selected trip — no breaking changes needed to marker rendering, `flyTo`, `fitBounds`, or form validation.

---

## 5. Implementation Checklist

- [ ] **Step 1: Database Setup**
  - [ ] Run MariaDB schema script (`trips` and `locations` tables with `utf8mb4`).
- [ ] **Step 2: Backend API**
  - [ ] Install `express`, `cors`, `mysql2`, `dotenv` in `server/`.
  - [ ] Implement DB connection pool and `/api/trips` + `/api/locations` routes.
- [ ] **Step 3: Vite Proxy & Frontend API Client**
  - [ ] Add `/api` proxy to `vite.config.js`.
  - [ ] Create `src/api/client.js`.
- [ ] **Step 4: Trip Management UI in `App.jsx`**
  - [ ] Add Trip selector dropdown, New/Edit/Delete Trip modal, and wire CRUD handlers to the API.
- [ ] **Step 5: Verification**
  - [ ] Test creating a trip, adding Chinese/international locations, switching trips, editing, and deleting.
  - [ ] Run `npm test`, `npm run lint`, and `npm run build`.
