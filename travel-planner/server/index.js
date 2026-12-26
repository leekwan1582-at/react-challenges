import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { ApifyClient } from 'apify-client';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'travel_planner',
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10
});

function formatDateLocal(val) {
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'string' && val) {
    return val.slice(0, 10);
  }
  return null;
}

function formatTimeShort(val) {
  if (typeof val === 'string' && val) {
    return val.slice(0, 5);
  }
  return '';
}

// Format DATE column to local YYYY-MM-DD string (avoid UTC timezone shift)
function formatLocationRow(row) {
  return {
    ...row,
    description: row.description || '',
    visit_date: formatDateLocal(row.visit_date),
    start_time: formatTimeShort(row.start_time),
    end_time: formatTimeShort(row.end_time),
    priority: row.priority || 'P2',
    booking_status: row.booking_status || 'not_booked',
    lat: row.lat !== null && row.lat !== undefined ? String(row.lat) : '',
    lng: row.lng !== null && row.lng !== undefined ? String(row.lng) : '',
    gcj02_lat: row.gcj02_lat !== null && row.gcj02_lat !== undefined ? String(row.gcj02_lat) : '',
    gcj02_lng: row.gcj02_lng !== null && row.gcj02_lng !== undefined ? String(row.gcj02_lng) : '',
    bd09_lat: row.bd09_lat !== null && row.bd09_lat !== undefined ? String(row.bd09_lat) : '',
    bd09_lng: row.bd09_lng !== null && row.bd09_lng !== undefined ? String(row.bd09_lng) : '',
    region_id: row.region_id ?? '',
    region_name: row.region_name || '',
    category_id: row.category_id ?? '',
    category_name: row.category_name || ''
  };
}

function formatBookingRow(row) {
  return {
    ...row,
    location_id: row.location_id ?? '',
    location_name: row.location_name || '',
    booking_type: row.booking_type || 'other',
    provider: row.provider || '',
    reference_no: row.reference_no || '',
    booking_date: formatDateLocal(row.booking_date),
    end_date: formatDateLocal(row.end_date),
    sort_order: row.sort_order ?? 0,
    cost_cny: row.cost_cny !== null && row.cost_cny !== undefined ? String(row.cost_cny) : '',
    status: row.status || 'pending',
    notes: row.notes || ''
  };
}

const VALID_PRIORITIES = new Set(['P1', 'P2', 'P3', 'P4']);
const VALID_BOOKING_STATUSES = new Set(['confirmed', 'pending', 'not_booked', 'optional', 'cancelled']);

const LOCATION_SELECT = `
  SELECT l.*, r.name AS region_name, c.name AS category_name
  FROM locations l
  LEFT JOIN regions r ON l.region_id = r.id
  LEFT JOIN categories c ON l.category_id = c.id
`;

const BOOKING_SELECT = `
  SELECT b.*, l.name AS location_name
  FROM bookings b
  LEFT JOIN locations l ON b.location_id = l.id
`;

// Master lookup tables
app.get('/api/regions', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name FROM regions ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/categories', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name FROM categories ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Trips (Master)
app.get('/api/trips', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM trips ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/trips', async (req, res) => {
  try {
    const { title, description = '' } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Trip title is required' });
    }
    const [result] = await pool.query(
      'INSERT INTO trips (title, description) VALUES (?, ?)',
      [title.trim(), description.trim()]
    );
    const [rows] = await pool.query('SELECT * FROM trips WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/trips/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description = '' } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Trip title is required' });
    }
    await pool.query('UPDATE trips SET title = ?, description = ? WHERE id = ?', [
      title.trim(),
      description.trim(),
      id
    ]);
    const [rows] = await pool.query('SELECT * FROM trips WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Trip not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/trips/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM trips WHERE id = ?', [id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Locations (Detail)
app.get('/api/trips/:tripId/locations', async (req, res) => {
  try {
    const { tripId } = req.params;
    const [rows] = await pool.query(
      `${LOCATION_SELECT} WHERE l.trip_id = ? ORDER BY l.visit_date IS NULL, l.visit_date ASC, l.sort_order ASC, l.id ASC`,
      [tripId]
    );
    res.json(rows.map(formatLocationRow));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/trips/:tripId/locations', async (req, res) => {
  try {
    const { tripId } = req.params;
    const {
      name,
      address = '',
      description = '',
      region_id = null,
      category_id = null,
      lat = null,
      lng = null,
      gcj02_lat = null,
      gcj02_lng = null,
      bd09_lat = null,
      bd09_lng = null,
      visit_date = null,
      start_time = null,
      end_time = null,
      priority = 'P2',
      booking_status = 'not_booked',
      sort_order
    } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Location name is required' });
    }

    let orderVal = sort_order;
    if (orderVal === undefined || orderVal === null) {
      const [maxRows] = await pool.query(
        'SELECT COALESCE(MAX(sort_order), 0) + 1 AS nextOrder FROM locations WHERE trip_id = ?',
        [tripId]
      );
      orderVal = maxRows[0].nextOrder;
    }

    const toNumOrNull = (v) => (v !== '' && v !== null && v !== undefined && !isNaN(Number(v)) ? Number(v) : null);
    const latVal = toNumOrNull(lat);
    const lngVal = toNumOrNull(lng);
    const gcjLatVal = toNumOrNull(gcj02_lat);
    const gcjLngVal = toNumOrNull(gcj02_lng);
    const bdLatVal = toNumOrNull(bd09_lat);
    const bdLngVal = toNumOrNull(bd09_lng);
    const regionIdVal = toNumOrNull(region_id);
    const categoryIdVal = toNumOrNull(category_id);
    const dateVal = visit_date && String(visit_date).trim() ? String(visit_date).trim() : null;
    const startTimeVal = start_time && String(start_time).trim() ? String(start_time).trim() : null;
    const endTimeVal = end_time && String(end_time).trim() ? String(end_time).trim() : null;
    const priorityVal = VALID_PRIORITIES.has(priority) ? priority : 'P2';
    const bookingStatusVal = VALID_BOOKING_STATUSES.has(booking_status) ? booking_status : 'not_booked';

    const [result] = await pool.query(
      'INSERT INTO locations (trip_id, name, address, description, region_id, category_id, lat, lng, gcj02_lat, gcj02_lng, bd09_lat, bd09_lng, visit_date, start_time, end_time, sort_order, priority, booking_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [tripId, name.trim(), address.trim(), description.trim(), regionIdVal, categoryIdVal, latVal, lngVal, gcjLatVal, gcjLngVal, bdLatVal, bdLngVal, dateVal, startTimeVal, endTimeVal, orderVal, priorityVal, bookingStatusVal]
    );
    const [rows] = await pool.query(`${LOCATION_SELECT} WHERE l.id = ?`, [result.insertId]);
    res.status(201).json(formatLocationRow(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/locations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      address = '',
      description = '',
      region_id = null,
      category_id = null,
      lat = null,
      lng = null,
      gcj02_lat = null,
      gcj02_lng = null,
      bd09_lat = null,
      bd09_lng = null,
      visit_date = null,
      start_time = null,
      end_time = null,
      priority = 'P2',
      booking_status = 'not_booked',
      sort_order
    } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Location name is required' });
    }

    const toNumOrNull = (v) => (v !== '' && v !== null && v !== undefined && !isNaN(Number(v)) ? Number(v) : null);
    const latVal = toNumOrNull(lat);
    const lngVal = toNumOrNull(lng);
    const gcjLatVal = toNumOrNull(gcj02_lat);
    const gcjLngVal = toNumOrNull(gcj02_lng);
    const bdLatVal = toNumOrNull(bd09_lat);
    const bdLngVal = toNumOrNull(bd09_lng);
    const regionIdVal = toNumOrNull(region_id);
    const categoryIdVal = toNumOrNull(category_id);
    const dateVal = visit_date && String(visit_date).trim() ? String(visit_date).trim() : null;
    const startTimeVal = start_time && String(start_time).trim() ? String(start_time).trim() : null;
    const endTimeVal = end_time && String(end_time).trim() ? String(end_time).trim() : null;
    const priorityVal = VALID_PRIORITIES.has(priority) ? priority : 'P2';
    const bookingStatusVal = VALID_BOOKING_STATUSES.has(booking_status) ? booking_status : 'not_booked';

    if (sort_order !== undefined && sort_order !== null) {
      await pool.query(
        'UPDATE locations SET name = ?, address = ?, description = ?, region_id = ?, category_id = ?, lat = ?, lng = ?, gcj02_lat = ?, gcj02_lng = ?, bd09_lat = ?, bd09_lng = ?, visit_date = ?, start_time = ?, end_time = ?, priority = ?, booking_status = ?, sort_order = ? WHERE id = ?',
        [name.trim(), address.trim(), description.trim(), regionIdVal, categoryIdVal, latVal, lngVal, gcjLatVal, gcjLngVal, bdLatVal, bdLngVal, dateVal, startTimeVal, endTimeVal, priorityVal, bookingStatusVal, sort_order, id]
      );
    } else {
      await pool.query(
        'UPDATE locations SET name = ?, address = ?, description = ?, region_id = ?, category_id = ?, lat = ?, lng = ?, gcj02_lat = ?, gcj02_lng = ?, bd09_lat = ?, bd09_lng = ?, visit_date = ?, start_time = ?, end_time = ?, priority = ?, booking_status = ? WHERE id = ?',
        [name.trim(), address.trim(), description.trim(), regionIdVal, categoryIdVal, latVal, lngVal, gcjLatVal, gcjLngVal, bdLatVal, bdLngVal, dateVal, startTimeVal, endTimeVal, priorityVal, bookingStatusVal, id]
      );
    }

    const [rows] = await pool.query(`${LOCATION_SELECT} WHERE l.id = ?`, [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Location not found' });
    res.json(formatLocationRow(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/trips/:tripId/locations/reorder', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { tripId } = req.params;
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'orderedIds array is required' });
    }

    await conn.beginTransaction();
    for (let i = 0; i < orderedIds.length; i++) {
      await conn.query(
        'UPDATE locations SET sort_order = ? WHERE id = ? AND trip_id = ?',
        [i + 1, orderedIds[i], tripId]
      );
    }
    await conn.commit();

    const [rows] = await pool.query(
      `${LOCATION_SELECT} WHERE l.trip_id = ? ORDER BY l.visit_date IS NULL, l.visit_date ASC, l.sort_order ASC, l.id ASC`,
      [tripId]
    );
    res.json(rows.map(formatLocationRow));
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

app.delete('/api/locations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM locations WHERE id = ?', [id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Bookings (Central reservation register)
app.get('/api/trips/:tripId/bookings', async (req, res) => {
  try {
    const { tripId } = req.params;
    const [rows] = await pool.query(
      `${BOOKING_SELECT} WHERE b.trip_id = ? ORDER BY b.booking_date IS NULL, b.booking_date ASC, b.sort_order ASC, b.id ASC`,
      [tripId]
    );
    res.json(rows.map(formatBookingRow));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/trips/:tripId/bookings', async (req, res) => {
  try {
    const { tripId } = req.params;
    const {
      location_id = null,
      title,
      booking_type = 'other',
      provider = '',
      reference_no = '',
      booking_date = null,
      end_date = null,
      cost_cny = null,
      status = 'pending',
      notes = '',
      sort_order
    } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Booking title is required' });
    }

    let orderVal = sort_order;
    if (orderVal === undefined || orderVal === null) {
      const [maxRows] = await pool.query(
        'SELECT COALESCE(MAX(sort_order), 0) + 1 AS nextOrder FROM bookings WHERE trip_id = ?',
        [tripId]
      );
      orderVal = maxRows[0].nextOrder;
    }

    const toNumOrNull = (v) => (v !== '' && v !== null && v !== undefined && !isNaN(Number(v)) ? Number(v) : null);
    const locIdVal = toNumOrNull(location_id);
    const costVal = toNumOrNull(cost_cny);
    const dateVal = booking_date && String(booking_date).trim() ? String(booking_date).trim() : null;
    const endDateVal = end_date && String(end_date).trim() ? String(end_date).trim() : null;
    const statusVal = VALID_BOOKING_STATUSES.has(status) ? status : 'pending';

    const [result] = await pool.query(
      'INSERT INTO bookings (trip_id, location_id, title, booking_type, provider, reference_no, booking_date, end_date, sort_order, cost_cny, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [tripId, locIdVal, title.trim(), (booking_type || 'other').trim(), provider.trim() || null, reference_no.trim() || null, dateVal, endDateVal, orderVal, costVal, statusVal, notes.trim() || null]
    );
    const [rows] = await pool.query(`${BOOKING_SELECT} WHERE b.id = ?`, [result.insertId]);
    res.status(201).json(formatBookingRow(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/bookings/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      location_id = null,
      title,
      booking_type = 'other',
      provider = '',
      reference_no = '',
      booking_date = null,
      end_date = null,
      cost_cny = null,
      status = 'pending',
      notes = '',
      sort_order
    } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Booking title is required' });
    }

    const toNumOrNull = (v) => (v !== '' && v !== null && v !== undefined && !isNaN(Number(v)) ? Number(v) : null);
    const locIdVal = toNumOrNull(location_id);
    const costVal = toNumOrNull(cost_cny);
    const dateVal = booking_date && String(booking_date).trim() ? String(booking_date).trim() : null;
    const endDateVal = end_date && String(end_date).trim() ? String(end_date).trim() : null;
    const statusVal = VALID_BOOKING_STATUSES.has(status) ? status : 'pending';

    if (sort_order !== undefined && sort_order !== null) {
      await pool.query(
        'UPDATE bookings SET location_id = ?, title = ?, booking_type = ?, provider = ?, reference_no = ?, booking_date = ?, end_date = ?, sort_order = ?, cost_cny = ?, status = ?, notes = ? WHERE id = ?',
        [locIdVal, title.trim(), (booking_type || 'other').trim(), provider.trim() || null, reference_no.trim() || null, dateVal, endDateVal, sort_order, costVal, statusVal, notes.trim() || null, id]
      );
    } else {
      await pool.query(
        'UPDATE bookings SET location_id = ?, title = ?, booking_type = ?, provider = ?, reference_no = ?, booking_date = ?, end_date = ?, cost_cny = ?, status = ?, notes = ? WHERE id = ?',
        [locIdVal, title.trim(), (booking_type || 'other').trim(), provider.trim() || null, reference_no.trim() || null, dateVal, endDateVal, costVal, statusVal, notes.trim() || null, id]
      );
    }
    const [rows] = await pool.query(`${BOOKING_SELECT} WHERE b.id = ?`, [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Booking not found' });
    res.json(formatBookingRow(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/trips/:tripId/bookings/reorder', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { tripId } = req.params;
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'orderedIds array is required' });
    }

    await conn.beginTransaction();
    for (let i = 0; i < orderedIds.length; i++) {
      await conn.query(
        'UPDATE bookings SET sort_order = ? WHERE id = ? AND trip_id = ?',
        [i + 1, orderedIds[i], tripId]
      );
    }
    await conn.commit();

    const [rows] = await pool.query(
      `${BOOKING_SELECT} WHERE b.trip_id = ? ORDER BY b.booking_date IS NULL, b.booking_date ASC, b.sort_order ASC, b.id ASC`,
      [tripId]
    );
    res.json(rows.map(formatBookingRow));
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

app.delete('/api/bookings/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM bookings WHERE id = ?', [id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: normalize Apify Amap items
function normalizeApifyItems(items, fallbackQuery) {
  return (items || [])
    .map((place, idx) => {
      let lat = null;
      let lon = null;
      const loc = place.location ?? place.coordinates ?? place.gps;

      if (typeof loc === 'string' && loc.includes(',')) {
        const [lngStr, latStr] = loc.split(',');
        lon = parseFloat(lngStr);
        lat = parseFloat(latStr);
      } else if (loc && typeof loc === 'object') {
        lat = parseFloat(loc.lat ?? loc.latitude);
        lon = parseFloat(loc.lng ?? loc.lon ?? loc.longitude);
      } else {
        lat = parseFloat(place.lat ?? place.latitude);
        lon = parseFloat(place.lon ?? place.lng ?? place.longitude);
      }

      if (isNaN(lat) || isNaN(lon)) return null;
      return {
        place_id: `apify-${idx}-${lat}-${lon}`,
        name: place.name || fallbackQuery,
        display_name: [place.name, place.address].filter(Boolean).join(', '),
        lat,
        lon
      };
    })
    .filter(Boolean);
}

// Smart Search: Gemini structured extraction -> Grounded via Amap (China) or Nominatim (Global)
app.post('/api/search/smart', async (req, res) => {
  try {
    const { query } = req.body || {};
    if (!query || !String(query).trim()) {
      return res.status(400).json({ error: 'Query is required' });
    }

    const rawQuery = String(query).trim();
    const geminiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
    if (!geminiKey) {
      return res.status(400).json({ error: 'Missing VITE_GEMINI_API_KEY or GEMINI_API_KEY in .env' });
    }

    const model = process.env.VITE_GEMINI_MODEL || 'gemini-3.1-flash-lite';
    const extractPrompt = `Extract location search fields from: "${rawQuery}". Return ONLY a valid JSON object (no markdown) with: "raw_mention" (concise place/POI name to search), "city" (city name if known, else ""), "is_china" (boolean, true if located in mainland China), "gcj02_lat" (number or null, GCJ-02 latitude if known), "gcj02_lng" (number or null, GCJ-02 longitude if known), "bd09_lat" (number or null, BD-09 latitude if known), "bd09_lng" (number or null, BD-09 longitude if known).`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: extractPrompt }] }]
        })
      }
    );

    if (!geminiRes.ok) {
      throw new Error(`Gemini extraction failed (${geminiRes.status})`);
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const cleaned = rawText.replace(/```json\s*|```/gi, '').trim();
    let extracted = {
      raw_mention: rawQuery,
      city: '',
      is_china: false,
      gcj02_lat: null,
      gcj02_lng: null,
      bd09_lat: null,
      bd09_lng: null
    };
    try {
      const parsed = JSON.parse(cleaned);
      extracted = {
        raw_mention: (parsed.raw_mention || rawQuery).trim(),
        city: (parsed.city || '').trim(),
        is_china: Boolean(parsed.is_china),
        gcj02_lat: parsed.gcj02_lat ?? null,
        gcj02_lng: parsed.gcj02_lng ?? null,
        bd09_lat: parsed.bd09_lat ?? null,
        bd09_lng: parsed.bd09_lng ?? null
      };
    } catch {
      // Fallback to rawQuery
    }

    // Route to Amap (Apify) for China POIs if APIFY_TOKEN is configured, otherwise Nominatim
    if (extracted.is_china && process.env.APIFY_TOKEN) {
      const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
      const run = await client.actor('zen-studio/amap-places-scraper').call({
        query: [extracted.raw_mention],
        city: extracted.city || '全国',
        maxResults: 5
      });
      const { items } = await client.dataset(run.defaultDatasetId).listItems();
      const normalized = normalizeApifyItems(items, extracted.raw_mention).map((item) => ({
        ...item,
        gcj02_lat: extracted.gcj02_lat ?? item.lat,
        gcj02_lng: extracted.gcj02_lng ?? item.lon,
        bd09_lat: extracted.bd09_lat,
        bd09_lng: extracted.bd09_lng
      }));
      return res.json({
        provider: 'amap',
        needsGcj02: true,
        extracted,
        results: normalized
      });
    }

    const nomQuery = extracted.city
      ? `${extracted.raw_mention} ${extracted.city}`
      : extracted.raw_mention;
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(nomQuery)}&format=json&limit=5&accept-language=zh-CN,en`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TravelPlannerApp/1.0'
        }
      }
    );
    const nomData = nomRes.ok ? await nomRes.json() : [];
    return res.json({
      provider: 'nominatim',
      needsGcj02: false,
      extracted,
      results: Array.isArray(nomData) ? nomData : []
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Apify Amap Places Scraper proxy
app.post('/api/search/apify', async (req, res) => {
  try {
    const token = process.env.APIFY_TOKEN;
    if (!token) {
      return res.status(400).json({ error: 'Missing APIFY_TOKEN in .env' });
    }

    const { query, city } = req.body || {};
    if (!query || !String(query).trim()) {
      return res.status(400).json({ error: 'Query is required' });
    }

    const client = new ApifyClient({ token });
    const input = {
      query: [String(query).trim()],
      maxResults: 5
    };
    if (city && String(city).trim()) {
      input.city = String(city).trim();
    } else {
      // Infer city from query if it contains e.g. "大理市" so Apify doesn't default to 北京市
      const cityMatch = String(query).match(/([\u4e00-\u9fa5]{2,6}市)/);
      input.city = cityMatch ? cityMatch[1] : '全国';
    }

    const run = await client.actor('zen-studio/amap-places-scraper').call(input);
    const { items } = await client.dataset(run.defaultDatasetId).listItems();

    if (items && items.length > 0) {
      console.log('Apify sample item:', JSON.stringify(items[0]));
    }

    const normalized = (items || [])
      .map((place, idx) => {
        let lat = null;
        let lon = null;
        const loc = place.location ?? place.coordinates ?? place.gps;

        if (typeof loc === 'string' && loc.includes(',')) {
          // Amap location string is typically "lng,lat"
          const [lngStr, latStr] = loc.split(',');
          lon = parseFloat(lngStr);
          lat = parseFloat(latStr);
        } else if (loc && typeof loc === 'object') {
          lat = parseFloat(loc.lat ?? loc.latitude);
          lon = parseFloat(loc.lng ?? loc.lon ?? loc.longitude);
        } else {
          lat = parseFloat(place.lat ?? place.latitude);
          lon = parseFloat(place.lon ?? place.lng ?? place.longitude);
        }

        if (isNaN(lat) || isNaN(lon)) return null;
        return {
          place_id: `apify-${idx}-${lat}-${lon}`,
          name: place.name || String(query).trim(),
          display_name: [place.name, place.address].filter(Boolean).join(', '),
          lat,
          lon
        };
      })
      .filter(Boolean);

    res.json(normalized);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Travel Planner API listening on http://localhost:${PORT}`);
});
