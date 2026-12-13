import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureRackTables, getAllRackConfigs } from '@/lib/rackDb';

export const dynamic = 'force-dynamic';

// GET /api/racks -> Data publik konfigurasi rak & semua ikan yang ditempatkan di rak
export async function GET() {
  try {
    await ensureRackTables();
    const configs = await getAllRackConfigs();

    const rows = await query(
      `SELECT id, code, category, variant, gender, age, size, stock, price, price_max,
              img, img2, img3, img4, is_video, is_available, is_archived, rack_name, slot_code
       FROM products
       WHERE rack_name IS NOT NULL AND rack_name != 'NONE' AND rack_name != ''
         AND slot_code IS NOT NULL AND slot_code != ''
         AND (is_archived IS NULL OR is_archived = 0)
       ORDER BY id DESC`
    );

    const products = rows.map((r) => ({
      ...r,
      price: Number(r.price || 0),
      price_max: r.price_max ? Number(r.price_max) : null,
      stock: Number(r.stock || 0),
      is_video: !!r.is_video,
      is_available: !!r.is_available,
    }));

    return NextResponse.json(
      { configs, products },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('Public Racks GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
