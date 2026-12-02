import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { isValidSession } from '@/lib/auth';
import { ensureParticipantTables, normalizeWhatsapp } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!isValidSession(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();

    let sql = `
      SELECT p.*,
             COALESCE(SUM(t.amount), 0) AS total_spent,
             COALESCE(SUM(t.qty), 0) AS total_fish,
             COUNT(t.id) AS total_tx
      FROM participants p
      LEFT JOIN participant_transactions t ON t.participant_id = p.id
    `;
    const params = [];

    if (q) {
      const like = `%${q}%`;
      const normWa = normalizeWhatsapp(q);
      const waLike = normWa.length >= 4 ? `%${normWa}%` : like;
      sql += `
        WHERE LOWER(p.name) LIKE LOWER(?)
           OR LOWER(COALESCE(p.social_username, '')) LIKE LOWER(?)
           OR p.whatsapp LIKE ?
           OR p.whatsapp_normalized LIKE ?
           OR LOWER(p.city) LIKE LOWER(?)
      `;
      params.push(like, like, like, waLike, like);
    }

    sql += ' GROUP BY p.id ORDER BY p.created_at DESC';

    const rows = await query(sql, params);
    const participants = rows.map((r) => ({
      ...r,
      verification_status: r.verification_status || 'pending',
      total_spent: Number(r.total_spent || 0),
      total_fish: Number(r.total_fish || 0),
      total_tx: Number(r.total_tx || 0),
    }));

    return NextResponse.json(participants);
  } catch (err) {
    console.error('Admin Participants GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    if (!isValidSession(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const body = await request.json();
    const id = body.id ? Number(body.id) : null;
    const name = String(body.name || '').trim();
    const social_username = String(body.social_username || '').trim();
    const whatsapp = String(body.whatsapp || '').trim();
    const city = String(body.city || '').trim();
    const allowedInterest = ['Lelang', 'Pembelian Reguler', 'Keduanya'];
    const interest_category = allowedInterest.includes(body.interest_category)
      ? body.interest_category
      : 'Keduanya';
    const allowedStatus = ['pending', 'verified', 'rejected'];
    const verification_status = allowedStatus.includes(body.verification_status)
      ? body.verification_status
      : 'verified'; // Jika didaftarkan langsung oleh Admin, default langsung Terverifikasi

    if (!name || !whatsapp || !city) {
      return NextResponse.json(
        { error: 'Nama, Nomor WhatsApp, dan Kota Domisili wajib diisi.' },
        { status: 400 }
      );
    }

    const whatsapp_normalized = normalizeWhatsapp(whatsapp);
    if (whatsapp_normalized.length < 9) {
      return NextResponse.json({ error: 'Nomor WhatsApp tidak valid.' }, { status: 400 });
    }

    if (id) {
      await execute(
        `UPDATE participants
         SET name = ?, social_username = ?, whatsapp = ?, whatsapp_normalized = ?, city = ?, interest_category = ?, verification_status = ?
         WHERE id = ?`,
        [name, social_username || null, whatsapp, whatsapp_normalized, city, interest_category, verification_status, id]
      );
      return NextResponse.json({ success: true, id });
    }

    const existing = await query(
      'SELECT id, name FROM participants WHERE whatsapp_normalized = ? LIMIT 1',
      [whatsapp_normalized]
    );
    if (existing.length > 0) {
      return NextResponse.json(
        { error: `Nomor WA sudah terdaftar atas nama ${existing[0].name}.`, existingId: existing[0].id },
        { status: 409 }
      );
    }

    const result = await execute(
      `INSERT INTO participants (name, social_username, whatsapp, whatsapp_normalized, city, interest_category, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, social_username || null, whatsapp, whatsapp_normalized, city, interest_category, verification_status]
    );

    return NextResponse.json({
      success: true,
      participant: {
        id: result.insertId,
        name,
        social_username,
        whatsapp,
        whatsapp_normalized,
        city,
        interest_category,
        verification_status,
        total_spent: 0,
        total_fish: 0,
        total_tx: 0,
      },
    });
  } catch (err) {
    console.error('Admin Participants POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    if (!isValidSession(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const body = await request.json();
    const id = Number(body.id);
    const allowedStatus = ['pending', 'verified', 'rejected'];
    const verification_status = body.verification_status;

    if (!id || !allowedStatus.includes(verification_status)) {
      return NextResponse.json({ error: 'ID atau status verifikasi tidak valid.' }, { status: 400 });
    }

    await execute(
      'UPDATE participants SET verification_status = ? WHERE id = ?',
      [verification_status, id]
    );
    return NextResponse.json({ success: true, id, verification_status });
  } catch (err) {
    console.error('Admin Participants PATCH Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    if (!isValidSession(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

    await execute('DELETE FROM participants WHERE id = ?', [Number(id)]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Admin Participants DELETE Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
