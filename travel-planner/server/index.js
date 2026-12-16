import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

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

// Format DATE column to YYYY-MM-DD string
function formatLocationRow(row) {
  let visitDate = null;
  if (row.visit_date instanceof Date) {
    visitDate = row.visit_date.toISOString().slice(0, 10);
  } else if (typeof row.visit_date === 'string' && row.visit_date) {
    visitDate = row.visit_date.slice(0, 10);
  }
  return {
    ...row,
    visit_date: visitDate,
    lat: row.lat !== null && row.lat !== undefined ? String(row.lat) : '',
    lng: row.lng !== null && row.lng !== undefined ? String(row.lng) : ''
  };
}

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
      'SELECT * FROM locations WHERE trip_id = ? ORDER BY visit_date IS NULL, visit_date ASC, sort_order ASC, id ASC',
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
    const { name, address = '', lat = null, lng = null, visit_date = null, sort_order } = req.body;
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

    const latVal = lat !== '' && lat !== null ? Number(lat) : null;
    const lngVal = lng !== '' && lng !== null ? Number(lng) : null;
    const dateVal = visit_date && visit_date.trim() ? visit_date.trim() : null;

    const [result] = await pool.query(
      'INSERT INTO locations (trip_id, name, address, lat, lng, visit_date, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [tripId, name.trim(), address.trim(), latVal, lngVal, dateVal, orderVal]
    );
    const [rows] = await pool.query('SELECT * FROM locations WHERE id = ?', [result.insertId]);
    res.status(201).json(formatLocationRow(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/locations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, address = '', lat = null, lng = null, visit_date = null, sort_order } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Location name is required' });
    }

    const latVal = lat !== '' && lat !== null ? Number(lat) : null;
    const lngVal = lng !== '' && lng !== null ? Number(lng) : null;
    const dateVal = visit_date && visit_date.trim() ? visit_date.trim() : null;

    if (sort_order !== undefined && sort_order !== null) {
      await pool.query(
        'UPDATE locations SET name = ?, address = ?, lat = ?, lng = ?, visit_date = ?, sort_order = ? WHERE id = ?',
        [name.trim(), address.trim(), latVal, lngVal, dateVal, sort_order, id]
      );
    } else {
      await pool.query(
        'UPDATE locations SET name = ?, address = ?, lat = ?, lng = ?, visit_date = ? WHERE id = ?',
        [name.trim(), address.trim(), latVal, lngVal, dateVal, id]
      );
    }

    const [rows] = await pool.query('SELECT * FROM locations WHERE id = ?', [id]);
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
      'SELECT * FROM locations WHERE trip_id = ? ORDER BY visit_date IS NULL, visit_date ASC, sort_order ASC, id ASC',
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

app.listen(PORT, () => {
  console.log(`Travel Planner API listening on http://localhost:${PORT}`);
});
