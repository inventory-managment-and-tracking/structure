'use strict';

const pool = require('../config/db');

async function migrate() {
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_name = 'products' AND column_name = 'image_url'`
    );

    if (rows.length > 0) {
      console.log('Migration already applied — products.image_url column exists.');
      return;
    }

    await client.query(`ALTER TABLE products ADD COLUMN image_url TEXT`);
    console.log('Migration complete — added products.image_url');
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
