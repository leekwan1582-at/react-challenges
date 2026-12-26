import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'admin_user',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'travel_planner',
    charset: 'utf8mb4'
  });

  try {
    const [regions] = await conn.query('SELECT id, name FROM regions');
    const [categories] = await conn.query('SELECT id, name FROM categories');

    const regionMap = new Map(regions.map((r) => [r.name, r.id]));
    const defaultRegionId = regionMap.get('其他') || null;
    const defaultCategoryId = categories.find((c) => c.name === '其他')?.id || null;

    // Check if legacy text `region` column exists
    const [cols] = await conn.query(
      `SELECT COLUMN_NAME, DATA_TYPE
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'locations' AND COLUMN_NAME = 'region'`
    );
    const hasLegacyRegionText = cols.length > 0 && cols[0].DATA_TYPE !== 'bigint' && cols[0].DATA_TYPE !== 'int';

    const selectSql = hasLegacyRegionText
      ? 'SELECT id, name, address, region, region_id, category_id FROM locations'
      : 'SELECT id, name, address, region_id, category_id FROM locations';

    const [rows] = await conn.query(selectSql);
    await conn.beginTransaction();
    let updated = 0;

    for (const row of rows) {
      let nextRegionId = row.region_id;
      if (!nextRegionId) {
        const text = `${row.region || ''} ${row.address || ''} ${row.name || ''}`;
        if (text.includes('大理')) nextRegionId = regionMap.get('大理白族自治州') || defaultRegionId;
        else if (text.includes('丽江')) nextRegionId = regionMap.get('丽江市') || defaultRegionId;
        else if (text.includes('昆明')) nextRegionId = regionMap.get('昆明市') || defaultRegionId;
        else nextRegionId = defaultRegionId;
      }

      let nextCategoryId = row.category_id;
      if (!nextCategoryId) {
        const text = `${row.name || ''} ${row.address || ''}`;
        if (/机场|站|高铁|火车/.test(text)) nextCategoryId = categories.find((c) => c.name === '交通')?.id || defaultCategoryId;
        else if (/酒店|民宿|客栈|美宿|Villa/i.test(text)) nextCategoryId = categories.find((c) => c.name === '住宿')?.id || defaultCategoryId;
        else if (/餐厅|菜|咖啡|茶|店|美食/.test(text)) nextCategoryId = categories.find((c) => c.name === '餐饮')?.id || defaultCategoryId;
        else nextCategoryId = categories.find((c) => c.name === '景点')?.id || defaultCategoryId;
      }

      if (nextRegionId !== row.region_id || nextCategoryId !== row.category_id) {
        await conn.query(
          'UPDATE locations SET region_id = ?, category_id = ? WHERE id = ?',
          [nextRegionId, nextCategoryId, row.id]
        );
        updated += 1;
      }
    }

    await conn.commit();
    console.log(`Patched ${updated} location(s) with region_id and category_id.`);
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
