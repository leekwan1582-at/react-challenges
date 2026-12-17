import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { wgs84ToGcj02, gcj02ToBd09 } from '../src/utils/coordTransform.js';

dotenv.config();

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'travel_planner',
    charset: 'utf8mb4'
  });

  try {
    const [rows] = await conn.query(
      `SELECT id, name, lat, lng, gcj02_lat, gcj02_lng, bd09_lat, bd09_lng
       FROM locations
       WHERE lat IS NOT NULL
         AND lng IS NOT NULL
         AND (gcj02_lat IS NULL OR gcj02_lng IS NULL OR bd09_lat IS NULL OR bd09_lng IS NULL)`
    );

    if (rows.length === 0) {
      console.log('No locations need patching.');
      return;
    }

    await conn.beginTransaction();
    let updatedCount = 0;

    for (const row of rows) {
      const wgsLat = Number(row.lat);
      const wgsLng = Number(row.lng);
      if (isNaN(wgsLat) || isNaN(wgsLng)) continue;

      const gcj = wgs84ToGcj02(wgsLat, wgsLng);
      const bd = gcj02ToBd09(gcj.lat, gcj.lng);

      await conn.query(
        `UPDATE locations
         SET gcj02_lat = COALESCE(gcj02_lat, ?),
             gcj02_lng = COALESCE(gcj02_lng, ?),
             bd09_lat = COALESCE(bd09_lat, ?),
             bd09_lng = COALESCE(bd09_lng, ?)
         WHERE id = ?`,
        [
          Number(gcj.lat.toFixed(6)),
          Number(gcj.lng.toFixed(6)),
          Number(bd.lat.toFixed(6)),
          Number(bd.lng.toFixed(6)),
          row.id
        ]
      );
      updatedCount += 1;
    }

    await conn.commit();
    console.log(`Patched ${updatedCount} location(s) with GCJ-02 and BD-09 coordinates.`);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Patch failed:', err.message);
  process.exit(1);
});
