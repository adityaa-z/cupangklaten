import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { isValidSession } from '@/lib/auth';
import { ensureRackTables } from '@/lib/rackDb';

export const dynamic = 'force-dynamic';

let priceMaxEnsured = false;
async function ensurePriceMaxColumn() {
    if (priceMaxEnsured) return;
    try {
        await execute('ALTER TABLE products ADD COLUMN price_max INT DEFAULT NULL AFTER price');
    } catch (err) {
        // Ignore if column already exists (ER_DUP_FIELDNAME / errno 1060)
        if (err?.errno !== 1060 && err?.code !== 'ER_DUP_FIELDNAME') {
            console.warn('ensurePriceMaxColumn notice:', err.message);
        }
    }
    priceMaxEnsured = true;
}

export async function GET(request) {
    try {
        if (!isValidSession(request)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const rows = await query('SELECT * FROM products ORDER BY created_at DESC');

        // Convert MySQL tinyint to JS booleans
        const products = rows.map(row => ({
            ...row,
            is_video: !!row.is_video,
            is_available: !!row.is_available,
            is_pinned: !!row.is_pinned,
            is_archived: !!row.is_archived,
        }));

        return NextResponse.json(products);
    } catch (err) {
        console.error('API Products GET Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        if (!isValidSession(request)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        await ensurePriceMaxColumn();
        await ensureRackTables();

        const body = await request.json();
        const { id, ...inputData } = body;

        const allowedFields = [
            'code', 'category', 'variant', 'gender', 'age', 'size',
            'stock', 'price', 'price_max', 'shopee', 'img', 'img2', 'img3', 'img4', 'is_video',
            'is_available', 'is_pinned', 'is_archived', 'archived_at', 'sold_at',
            'rack_name', 'slot_code'
        ];

        const data = {};
        allowedFields.forEach(field => {
            if (inputData[field] !== undefined) data[field] = inputData[field];
        });

        // Normalize price_max: store NULL if empty, 0, or <= price
        if (data.price_max !== undefined) {
            const parsedMax = parseInt(data.price_max, 10);
            const parsedMin = parseInt(data.price, 10) || 0;
            data.price_max = !isNaN(parsedMax) && parsedMax > parsedMin ? parsedMax : null;
        }

        // Normalize rack_name & slot_code
        if (data.rack_name !== undefined || data.slot_code !== undefined) {
            const rName = String(data.rack_name || 'NONE').trim();
            const sCode = String(data.slot_code || '').trim().toUpperCase();
            if (!rName || rName === 'NONE' || !sCode) {
                data.rack_name = 'NONE';
                data.slot_code = null;
            } else {
                data.rack_name = rName;
                data.slot_code = sCode;
                // Pastikan slot tidak bentrok dengan produk lain
                const conflict = id
                    ? await query('SELECT id, code FROM products WHERE rack_name = ? AND slot_code = ? AND id != ? LIMIT 1', [rName, sCode, id])
                    : await query('SELECT id, code FROM products WHERE rack_name = ? AND slot_code = ? LIMIT 1', [rName, sCode]);
                if (conflict.length > 0) {
                    return NextResponse.json(
                        { error: `Slot ${sCode} di ${rName} sudah ditempati oleh ikan ${conflict[0].code || '#' + conflict[0].id}. Pilih slot lain.` },
                        { status: 409 }
                    );
                }
            }
        }

        // Convert booleans to 0/1 for MySQL
        ['is_video', 'is_available', 'is_pinned', 'is_archived'].forEach(field => {
            if (data[field] !== undefined) {
                data[field] = data[field] ? 1 : 0;
            }
        });

        if (id) {
            // UPDATE
            const fields = Object.keys(data);
            if (fields.length === 0) {
                return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
            }
            const setClause = fields.map(f => `\`${f}\` = ?`).join(', ');
            const values = fields.map(f => data[f]);
            values.push(id);
            await execute(`UPDATE products SET ${setClause} WHERE id = ?`, values);
        } else {
            // INSERT
            const fields = Object.keys(data);
            const placeholders = fields.map(() => '?').join(', ');
            const columns = fields.map(f => `\`${f}\``).join(', ');
            const values = fields.map(f => data[f]);
            await execute(`INSERT INTO products (${columns}) VALUES (${placeholders})`, values);
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('API Products POST Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        if (!isValidSession(request)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');

        if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

        await execute('DELETE FROM products WHERE id = ?', [id]);
        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('API Products DELETE Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
