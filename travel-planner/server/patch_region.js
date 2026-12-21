import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Load .env if present, otherwise fall back to `env`
const dotEnvPath = path.join(ROOT_DIR, '.env');
const plainEnvPath = path.join(ROOT_DIR, 'env');
if (fs.existsSync(dotEnvPath)) {
  dotenv.config({ path: dotEnvPath });
} else if (fs.existsSync(plainEnvPath)) {
  dotenv.config({ path: plainEnvPath });
} else {
  dotenv.config();
}

const ALLOWED_REGIONS = ['大理', '丽江', '昆明'];

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const FORCE = args.has('--force');

/**
 * Ask Gemini to classify a location into one of: 大理, 丽江, 昆明.
 * Returns null if Gemini cannot match one of the allowed regions.
 */
async function classifyRegion(name, address, apiKey, model) {
  const prompt = [
    'Classify the following travel location in Yunnan, China into EXACTLY ONE of these three regions: 大理, 丽江, 昆明.',
    `Location name: ${name || ''}`,
    `Address: ${address || ''}`,
    'Rules:',
    '- Reply with ONLY one of: 大理, 丽江, 昆明 (no punctuation, no explanation).',
    '- If the location clearly does not belong to 大理, 丽江, or 昆明, reply with: UNKNOWN'
  ].join('\n');

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0 }
      })
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const rawText = (data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();

  // Match exact allowed region in response
  for (const region of ALLOWED_REGIONS) {
    if (rawText === region || rawText.includes(region)) {
      return region;
    }
  }
  return null;
}

async function main() {
  const apiKey = process.env.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing VITE_GEMINI_API_KEY (or GEMINI_API_KEY) in environment.');
  }

  const model = process.env.VITE_GEMINI_MODEL || 'gemini-3.1-flash-lite';

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'travel_planner',
    charset: 'utf8mb4'
  });

  try {
    const whereClause = FORCE ? '' : "WHERE region IS NULL OR TRIM(region) = ''";
    const [rows] = await conn.query(
      `SELECT id, name, address, region
       FROM locations
       ${whereClause}
       ORDER BY id ASC`
    );

    if (rows.length === 0) {
      console.log('No locations need region patching.');
      return;
    }

    console.log(
      `Found ${rows.length} location(s) to classify using model "${model}"${DRY_RUN ? ' [DRY RUN]' : ''}...`
    );

    let updatedCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const region = await classifyRegion(row.name, row.address, apiKey, model);

      if (!region) {
        skippedCount += 1;
        console.log(`[${i + 1}/${rows.length}] id=${row.id} "${row.name}" -> skipped (not matched to 大理/丽江/昆明)`);
        continue;
      }

      if (!DRY_RUN) {
        await conn.query('UPDATE locations SET region = ? WHERE id = ?', [region, row.id]);
      }
      updatedCount += 1;
      console.log(`[${i + 1}/${rows.length}] id=${row.id} "${row.name}" -> ${region}`);
    }

    console.log(
      `\nDone. ${DRY_RUN ? 'Would update' : 'Updated'} ${updatedCount} location(s), skipped ${skippedCount}.`
    );
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Patch region failed:', err.message);
  process.exit(1);
});
