'use strict';

const pool = require('../../config/db');

const SKU_PREFIX = 'CLT';

/**
 * Generates a short, simple SKU in the format: CLT-N
 * where N is the smallest positive integer not currently used by any
 * product (e.g. CLT-1, CLT-2, CLT-3 ...).
 *
 * When a product is removed and its number is freed, the next new
 * product reuses that number (gap-filling) instead of always counting up.
 *
 * @param {object} [db] Optional pg client/pool to run inside an existing
 *                      transaction. Defaults to the shared pool.
 */
async function generateSKU(db = pool) {
  const { rows } = await db.query(
    `SELECT COALESCE(MIN(g.num), 1) AS next
       FROM generate_series(
              1,
              COALESCE(
                (SELECT MAX(CAST(SUBSTRING(sku FROM ${SKU_PREFIX.length + 2}) AS INTEGER))
                   FROM products
                  WHERE sku ~ '^${SKU_PREFIX}-[0-9]+$'),
                0
              ) + 1
            ) AS g(num)
      WHERE NOT EXISTS (
              SELECT 1 FROM products WHERE sku = '${SKU_PREFIX}-' || g.num
            )`
  );

  return `${SKU_PREFIX}-${rows[0].next}`;
}

module.exports = { generateSKU };
