import { query, execute } from '@/lib/db';
import { RACK_KEYS, RACKS_META } from '@/lib/rackConfig';

let rackTablesEnsured = false;

export async function ensureRackTables() {
  if (rackTablesEnsured) return;

  // 1. Tambah kolom rack_name & slot_code ke tabel products existing (Single Source of Truth)
  const addProductCol = async (colName, colDef) => {
    try {
      const cols = await query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = ?`,
        [colName]
      );
      if (cols.length === 0) {
        await execute(`ALTER TABLE products ADD COLUMN ${colName} ${colDef}`);
      }
    } catch (err) {
      if (err?.errno !== 1060 && err?.code !== 'ER_DUP_FIELDNAME') {
        console.warn(`ensureRackTables products.${colName}:`, err.message);
      }
    }
  };

  await addProductCol('rack_name', "VARCHAR(30) DEFAULT 'NONE'");
  await addProductCol('slot_code', 'VARCHAR(20) DEFAULT NULL');

  // 2. Buat tabel rack_configs untuk menyimpan foto background rak & parameter kalibrasi grid
  await execute(`
    CREATE TABLE IF NOT EXISTS rack_configs (
      rack_key VARCHAR(30) PRIMARY KEY,
      image_url VARCHAR(500) NOT NULL,
      grid_rows INT NOT NULL DEFAULT 3,
      grid_cols INT NOT NULL DEFAULT 13,
      pad_top DECIMAL(5,2) NOT NULL DEFAULT 10.00,
      pad_bottom DECIMAL(5,2) NOT NULL DEFAULT 10.00,
      pad_left DECIMAL(5,2) NOT NULL DEFAULT 5.00,
      pad_right DECIMAL(5,2) NOT NULL DEFAULT 5.00,
      gap_x INT NOT NULL DEFAULT 4,
      gap_y INT NOT NULL DEFAULT 12,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 3. Seed default config untuk 3 rak utama + panorama overview (INSERT IGNORE agar tidak menimpa kalibrasi admin)
  await execute(
    `INSERT IGNORE INTO rack_configs (rack_key, image_url, grid_rows, grid_cols, pad_top, pad_bottom, pad_left, pad_right, gap_x, gap_y)
     VALUES ('OVERVIEW', '/rak/rak-3-meter.jpg', 1, 3, 0, 0, 0, 0, 0, 0)`
  );

  for (const key of RACK_KEYS) {
    const meta = RACKS_META[key];
    const c = meta.defaultConfig;
    await execute(
      `INSERT IGNORE INTO rack_configs (rack_key, image_url, grid_rows, grid_cols, pad_top, pad_bottom, pad_left, pad_right, gap_x, gap_y)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [key, meta.defaultImage, c.grid_rows, c.grid_cols, c.pad_top, c.pad_bottom, c.pad_left, c.pad_right, c.gap_x, c.gap_y]
    );
  }

  rackTablesEnsured = true;
}

export async function getAllRackConfigs() {
  await ensureRackTables();
  const rows = await query('SELECT * FROM rack_configs');
  const map = {};
  for (const r of rows) {
    map[r.rack_key] = {
      rack_key: r.rack_key,
      image_url: r.image_url,
      grid_rows: Number(r.grid_rows || 3),
      grid_cols: Number(r.grid_cols || 10),
      pad_top: Number(r.pad_top || 0),
      pad_bottom: Number(r.pad_bottom || 0),
      pad_left: Number(r.pad_left || 0),
      pad_right: Number(r.pad_right || 0),
      gap_x: Number(r.gap_x || 4),
      gap_y: Number(r.gap_y || 12),
    };
  }
  return map;
}
