import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const DEFAULT_LOCATIONS = [
  { name: 'Marina Bay Sands', address: '10 Bayfront Ave, Singapore 018956', lat: '1.2838', lng: '103.8591', visit_date: null },
  { name: 'Gardens by the Bay', address: '18 Marina Gardens Dr, Singapore 018953', lat: '1.2816', lng: '103.8636', visit_date: null },
  { name: 'Singapore Zoo', address: '80 Mandai Lake Rd, Singapore 729826', lat: '1.4043', lng: '103.7930', visit_date: null },
  { name: 'Sentosa Island', address: 'Sentosa Island, Singapore 099981', lat: '1.2494', lng: '103.8303', visit_date: null },
  { name: 'Chinatown', address: 'Chinatown, Singapore', lat: '1.2838', lng: '103.8434', visit_date: null }
];

function parseArgs(argv) {
  let fileArg = null;
  let tripTitle = "Imported Trip";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--trip" || arg === "-t") {
      tripTitle = argv[++i] || tripTitle;
    } else if (!arg.startsWith("-")) {
      fileArg = arg;
    }
  }
  return { fileArg, tripTitle };
}

async function main() {
  const { fileArg, tripTitle } = parseArgs(process.argv.slice(2));

  let locations = DEFAULT_LOCATIONS;
  if (fileArg) {
    const resolved = path.resolve(process.cwd(), fileArg);
    const raw = fs.readFileSync(resolved, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('JSON file must contain an array of location objects');
    }
    locations = parsed;
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'travel_planner',
    charset: 'utf8mb4'
  });

  try {
    await conn.beginTransaction();

    const [tripResult] = await conn.query(
      'INSERT INTO trips (title, description) VALUES (?, ?)',
      [tripTitle, `Seeded ${locations.length} destinations`]
    );
    const tripId = tripResult.insertId;

    for (let i = 0; i < locations.length; i++) {
      const loc = locations[i];
      const latVal = loc.lat !== '' && loc.lat !== null && loc.lat !== undefined ? Number(loc.lat) : null;
      const lngVal = loc.lng !== '' && loc.lng !== null && loc.lng !== undefined ? Number(loc.lng) : null;
      const dateVal = loc.visit_date && String(loc.visit_date).trim() ? String(loc.visit_date).trim() : null;

      await conn.query(
        'INSERT INTO locations (trip_id, name, address, lat, lng, visit_date, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          tripId,
          (loc.name || 'Untitled').trim(),
          (loc.address || loc.description || '').trim(),
          isNaN(latVal) ? null : latVal,
          isNaN(lngVal) ? null : lngVal,
          dateVal,
          i + 1
        ]
      );
    }

    await conn.commit();
    console.log(`Seeded trip "${tripTitle}" (id=${tripId}) with ${locations.length} locations.`);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
