import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { isValidSession } from '@/lib/auth';
import { verifyAdminSession } from '@/lib/participantsDb';
import { ensureRackTables, getAllRackConfigs } from '@/lib/rackDb';
import { RACK_KEYS } from '@/lib/rackConfig';

export const dynamic = 'force-dynamic';

async function checkAdmin(request) {
  if (isValidSession(request)) return true;
  return await verifyAdminSession();
}

export async function GET(request) {
  try {
    if (!(await checkAdmin(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureRackTables();
    const configs = await getAllRackConfigs();
    const rows = await query(
      `SELECT id, code, category, variant, gender, age, size, stock, price, price_max,
              img, img2, img3, img4, is_video, is_available, is_archived, rack_name, slot_code
       FROM products
       WHERE is_archived IS NULL OR is_archived = 0
       ORDER BY created_at DESC, id DESC`
    );
    const products = rows.map((r) => ({
      ...r,
      price: Number(r.price || 0),
      price_max: r.price_max ? Number(r.price_max) : null,
      stock: Number(r.stock || 0),
      is_video: !!r.is_video,
      is_available: !!r.is_available,
      rack_name: r.rack_name || 'NONE',
      slot_code: r.slot_code || '',
    }));

    return NextResponse.json({ configs, products });
  } catch (err) {
    console.error('Admin Racks GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/admin/racks -> Update foto background & parameter kalibrasi grid rak
export async function POST(request) {
  try {
    if (!(await checkAdmin(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureRackTables();

    const body = await request.json();
    const rack_key = String(body.rack_key || '').trim();
    const allowedKeys = ['OVERVIEW', ...RACK_KEYS];
    if (!allowedKeys.includes(rack_key)) {
      return NextResponse.json({ error: 'Kode rak tidak valid.' }, { status: 400 });
    }

    const image_url = String(body.image_url || '').trim();
    const grid_rows = Math.max(1, Math.min(12, parseInt(body.grid_rows, 10) || 3));
    const grid_cols = Math.max(1, Math.min(20, parseInt(body.grid_cols, 10) || 10));
    const pad_top = Math.max(0, Math.min(80, Number(body.pad_top) || 0));
    const pad_bottom = Math.max(0, Math.min(80, Number(body.pad_bottom) || 0));
    const pad_left = Math.max(0, Math.min(80, Number(body.pad_left) || 0));
    const pad_right = Math.max(0, Math.min(80, Number(body.pad_right) || 0));
    const gap_x = Math.max(0, Math.min(40, parseInt(body.gap_x, 10) || 0));
    const gap_y = Math.max(0, Math.min(60, parseInt(body.gap_y, 10) || 0));

    await execute(
      `INSERT INTO rack_configs (rack_key, image_url, grid_rows, grid_cols, pad_top, pad_bottom, pad_left, pad_right, gap_x, gap_y)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         image_url = VALUES(image_url),
         grid_rows = VALUES(grid_rows),
         grid_cols = VALUES(grid_cols),
         pad_top = VALUES(pad_top),
         pad_bottom = VALUES(pad_bottom),
         pad_left = VALUES(pad_left),
         pad_right = VALUES(pad_right),
         gap_x = VALUES(gap_x),
         gap_y = VALUES(gap_y)`,
      [rack_key, image_url || '/rak/rak-putih.jpg', grid_rows, grid_cols, pad_top, pad_bottom, pad_left, pad_right, gap_x, gap_y]
    );

    const configs = await getAllRackConfigs();
    return NextResponse.json({ success: true, config: configs[rack_key] });
  } catch (err) {
    console.error('Admin Racks POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// PATCH /api/admin/racks -> Quick Assign / Unassign / Mark Sold / Seed Demo Slots
export async function PATCH(request) {
  try {
    if (!(await checkAdmin(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureRackTables();

    const body = await request.json();
    const action = body.action;

    if (action === 'assign') {
      const product_id = Number(body.product_id);
      const rack_name = String(body.rack_name || '').trim();
      const slot_code = String(body.slot_code || '').trim().toUpperCase();

      if (!product_id || !RACK_KEYS.includes(rack_name) || !slot_code) {
        return NextResponse.json({ error: 'Produk, Rak, dan Kode Slot wajib dipilih.' }, { status: 400 });
      }

      // Lepas ikan lama yang sebelumnya menempati slot ini agar tidak bentrok
      await execute(
        "UPDATE products SET rack_name = 'NONE', slot_code = NULL WHERE rack_name = ? AND slot_code = ? AND id != ?",
        [rack_name, slot_code, product_id]
      );

      await execute(
        'UPDATE products SET rack_name = ?, slot_code = ? WHERE id = ?',
        [rack_name, slot_code, product_id]
      );

      return NextResponse.json({ success: true });
    }

    if (action === 'unassign') {
      const rack_name = String(body.rack_name || '').trim();
      const slot_code = String(body.slot_code || '').trim().toUpperCase();
      const product_id = body.product_id ? Number(body.product_id) : null;

      if (product_id) {
        await execute("UPDATE products SET rack_name = 'NONE', slot_code = NULL WHERE id = ?", [product_id]);
      } else if (rack_name && slot_code) {
        await execute(
          "UPDATE products SET rack_name = 'NONE', slot_code = NULL WHERE rack_name = ? AND slot_code = ?",
          [rack_name, slot_code]
        );
      } else {
        return NextResponse.json({ error: 'Parameter unassign tidak lengkap.' }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === 'create_and_assign') {
      const product_id = body.id ? Number(body.id) : null;
      const rack_name = String(body.rack_name || '').trim();
      const slot_code = String(body.slot_code || '').trim().toUpperCase();
      const variant = String(body.variant || '').trim();
      const code = String(body.code || slot_code).trim();
      const category = String(body.category || 'Grade B').trim();
      const gender = String(body.gender || 'Jantan').trim();
      const age = String(body.age || '').trim();
      const size = String(body.size || 'M').trim();
      const stock = Math.max(0, parseInt(body.stock, 10) || 0);
      const price = Math.max(0, parseInt(body.price, 10) || 0);
      const parsedMax = parseInt(body.price_max, 10);
      const price_max = !isNaN(parsedMax) && parsedMax > price ? parsedMax : null;
      const img = String(body.img || '').trim();
      const img2 = String(body.img2 || '').trim();
      const img3 = String(body.img3 || '').trim();
      const img4 = String(body.img4 || '').trim();
      const is_video = body.is_video || /\.(mp4|webm|mov)(\?|$)/i.test(img) ? 1 : 0;
      const shopee = String(body.shopee || 'https://wa.me/6285700846152').trim();

      if (!RACK_KEYS.includes(rack_name) || !slot_code || !variant || price <= 0) {
        return NextResponse.json(
          { error: 'Nama/Jenis Ikan, Harga (> 0), Rak, dan Slot wajib diisi.' },
          { status: 400 }
        );
      }

      if (product_id) {
        // Update produk existing di slot ini (Single Source of Truth)
        await execute(
          `UPDATE products
           SET code = ?, category = ?, variant = ?, gender = ?, age = ?, size = ?,
               stock = ?, price = ?, price_max = ?, shopee = ?,
               img = ?, img2 = ?, img3 = ?, img4 = ?, is_video = ?,
               is_available = ?, rack_name = ?, slot_code = ?
           WHERE id = ?`,
          [
            code, category, variant, gender, age || '-', size,
            stock, price, price_max, shopee,
            img || null, img2 || null, img3 || null, img4 || null, is_video,
            stock > 0 ? 1 : 0, rack_name, slot_code, product_id,
          ]
        );
        return NextResponse.json({ success: true, id: product_id, updated: true });
      }

      // Lepas ikan lama di slot ini jika ada
      await execute(
        "UPDATE products SET rack_name = 'NONE', slot_code = NULL WHERE rack_name = ? AND slot_code = ?",
        [rack_name, slot_code]
      );

      const resInsert = await execute(
        `INSERT INTO products
         (code, category, variant, gender, age, size, stock, price, price_max, shopee, img, img2, img3, img4, is_video, is_available, rack_name, slot_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [code, category, variant, gender, age || '-', size, Math.max(1, stock), price, price_max, shopee, img || null, img2 || null, img3 || null, img4 || null, is_video, rack_name, slot_code]
      );

      return NextResponse.json({ success: true, id: resInsert.insertId });
    }

    if (action === 'toggle_sold') {
      const product_id = Number(body.product_id);
      const is_available = body.is_available ? 1 : 0;
      if (!product_id) {
        return NextResponse.json({ error: 'ID produk tidak valid.' }, { status: 400 });
      }
      await execute(
        'UPDATE products SET is_available = ?, stock = ? WHERE id = ?',
        [is_available, is_available ? 1 : 0, product_id]
      );
      return NextResponse.json({ success: true });
    }

    if (action === 'seed_demo') {
      // Hubungkan beberapa produk existing yang belum punya rak ke slot contoh di 3 rak
      const unassigned = await query(
        `SELECT id, price FROM products
         WHERE (rack_name IS NULL OR rack_name = '' OR rack_name = 'NONE')
           AND (is_archived IS NULL OR is_archived = 0)
         ORDER BY price ASC LIMIT 12`
      );

      const usedRows = await query(
        "SELECT rack_name, slot_code FROM products WHERE rack_name IS NOT NULL AND rack_name != 'NONE' AND slot_code IS NOT NULL"
      );
      const usedSet = new Set(usedRows.map((u) => `${u.rack_name}:${u.slot_code}`));

      const candidateSlots = {
        RAK_PUTIH: ['P-01', 'P-02', 'P-14', 'P-15', 'P-27'],
        RAK_3_METER: ['M-01', 'M-02', 'M-11', 'M-21', 'M-22'],
        RAK_PERTADEX: ['K-01', 'K-02', 'K-05', 'K-08'],
      };

      let assignedCount = 0;
      for (const p of unassigned) {
        const price = Number(p.price || 0);
        const targetRack = price > 75000 ? 'RAK_PERTADEX' : price >= 45000 ? 'RAK_3_METER' : 'RAK_PUTIH';
        const nextSlot = candidateSlots[targetRack].find((s) => !usedSet.has(`${targetRack}:${s}`));
        if (nextSlot) {
          await execute('UPDATE products SET rack_name = ?, slot_code = ? WHERE id = ?', [targetRack, nextSlot, p.id]);
          usedSet.add(`${targetRack}:${nextSlot}`);
          assignedCount++;
        }
      }

      // Jika belum ada produk sama sekali di database, buat 6 sampel produk dummy
      if (assignedCount === 0 && usedRows.length === 0) {
        const demos = [
          { code: 'CK-P01', category: 'Grade C', variant: 'Plakat Fancy Harian', gender: 'Jantan', age: '3.5 Bln', size: 'S+', stock: 1, price: 10000, img: '/pk-001.png', rack_name: 'RAK_PUTIH', slot_code: 'P-01', is_available: 1 },
          { code: 'CK-P15', category: 'Grade C', variant: 'Halfmoon Koi Red', gender: 'Jantan', age: '4 Bln', size: 'M', stock: 1, price: 25000, img: '/hm-012.png', rack_name: 'RAK_PUTIH', slot_code: 'P-15', is_available: 1 },
          { code: 'CK-M04', category: 'Grade B', variant: 'Plakat Nemo Galaxy', gender: 'Jantan', age: '4.5 Bln', size: 'M', stock: 1, price: 50000, img: '/memory-game/plakat-nemo.jpg', rack_name: 'RAK_3_METER', slot_code: 'M-04', is_available: 1 },
          { code: 'CK-M24', category: 'Grade B', variant: 'Crowntail Black Copper', gender: 'Jantan', age: '4.5 Bln', size: 'M+', stock: 1, price: 75000, img: '/memory-game/crowntail.jpg', rack_name: 'RAK_3_METER', slot_code: 'M-24', is_available: 1 },
          { code: 'CB-K02', category: 'Kolektor', variant: 'Black Samurai Grade A', gender: 'Jantan', age: '5 Bln', size: 'M+', stock: 1, price: 185000, img: '/memory-game/black-samurai.jpg', rack_name: 'RAK_PERTADEX', slot_code: 'K-02', is_available: 1 },
          { code: 'CB-K05', category: 'Kolektor', variant: 'Blue Rim Kontes (Contoh Terjual)', gender: 'Jantan', age: '5 Bln', size: 'M', stock: 0, price: 250000, img: '/memory-game/blue-rim.jpg', rack_name: 'RAK_PERTADEX', slot_code: 'K-05', is_available: 0 },
        ];
        for (const d of demos) {
          await execute(
            `INSERT INTO products (code, category, variant, gender, age, size, stock, price, img, is_available, rack_name, slot_code)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [d.code, d.category, d.variant, d.gender, d.age, d.size, d.stock, d.price, d.img, d.is_available, d.rack_name, d.slot_code]
          );
          assignedCount++;
        }
      }

      return NextResponse.json({ success: true, assignedCount });
    }

    return NextResponse.json({ error: 'Aksi tidak dikenali.' }, { status: 400 });
  } catch (err) {
    console.error('Admin Racks PATCH Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
