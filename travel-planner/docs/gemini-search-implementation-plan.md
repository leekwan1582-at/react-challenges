# Implementation Plan: Dual Map Search (OSM Nominatim & Gemini + Google Search Grounding)

## 1. Objective
Enhance the map search bar in `travel-planner` so users can choose between:
1. **OSM Nominatim (`fetchNominatim`)** — existing OpenStreetMap geocoding with Chinese suffix fallback.
2. **Gemini + Google Search Grounding (`fetchGeminiSearch`)** — AI-powered search using Gemini with Google Search grounding, plus an optional **GCJ-02 → WGS-84** coordinate converter for China POIs.

---

## 2. Configuration & Environment

- Add `VITE_GEMINI_API_KEY` to `.env.local` (and document in `.env.example`, ensuring `.env.local` is gitignored).
- If `VITE_GEMINI_API_KEY` is missing when the user selects Gemini search, display a clear inline error message in the search dropdown.

---

## 3. Coordinate Transformer Utility (`src/utils/coordTransform.js`)

Create a lightweight, pure utility module:
- `gcj02ToWgs84(lat, lng)`:
  - Checks if `(lat, lng)` is outside China (`outOfChina(lat, lng)`); if outside, returns `{ lat, lng }` unchanged.
  - Otherwise applies the standard iterative/offset `GCJ-02 → WGS-84` conversion and returns `{ lat, lng }`.

---

## 4. Map Search Provider & UI (`src/Map.jsx`)

### 4.1 State
- `searchProvider`: `'nominatim'` (default) or `'gemini'`.
- `convertGcj02`: `boolean` (default `false`), only shown/active when `searchProvider === 'gemini'`.

### 4.2 `fetchGeminiSearch(queryText)`
- Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`
- Request body:
  - `tools: [{ google_search: {} }]`
  - Prompt instructing Gemini to find up to 5 matching places for `queryText`, returning **only** a JSON array of objects with `{ name, display_name, lat, lon }` using **WGS-84** coordinates.
- Parse JSON safely (stripping markdown code fences if present), validate numeric `lat` (`-90..90`) and `lon` (`-180..180`), and normalize each item to `{ place_id, name, display_name, lat, lon }`.
- If `convertGcj02` is enabled, run `gcj02ToWgs84(lat, lon)` on each result before returning.

### 4.3 Unified `handleSearch` & `handleSelectResult`
- `handleSearch` dispatches to `fetchNominatim` or `fetchGeminiSearch` based on `searchProvider`.
- `handleSelectResult` remains unchanged: flies to `[lat, lng]`, sets `selectedCoords`, and auto-fills `LocationList`.

### 4.4 UI Controls
- Add a compact `<select>` next to the search input in `Map.jsx` to switch between:
  - `OSM (Nominatim)`
  - `Gemini + Google Search`
- When `Gemini + Google Search` is selected, show a small checkbox: `GCJ-02 → WGS-84 (China)`.

---

## 5. Testing & Verification

- **`src/test/coordTransform.test.js`**:
  - Verify coordinates outside China (e.g., Singapore) remain unchanged.
  - Verify coordinates inside China (e.g., Dali / Beijing) shift by expected GCJ-02 → WGS-84 offset.
- **`src/test/Map.test.jsx`**:
  - Verify provider dropdown switches between Nominatim and Gemini.
  - Mock `window.fetch` for Gemini `generateContent` response and verify results render and `onSearchResultSelect` is called.
  - Verify missing `VITE_GEMINI_API_KEY` shows a friendly error.
- Run `npm test`, `npm run lint`, and `npm run build`.
