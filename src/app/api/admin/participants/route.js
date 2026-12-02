import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { ensureParticipantTables, normalizeWhatsapp, verifyAdminSession, generateClaimCode } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!(await verifyAdminSession())) {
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
           OR LOWER(COALESCE(p.instagram, '')) LIKE LOWER(?)
           OR LOWER(COALESCE(p.tiktok, '')) LIKE LOWER(?)
           OR LOWER(COALESCE(p.social_username, '')) LIKE LOWER(?)
           OR p.whatsapp LIKE ?
           OR p.whatsapp_normalized LIKE ?
           OR LOWER(p.city) LIKE LOWER(?)
      `;
      params.push(like, like, like, like, like, waLike, like);
    }

    sql += ' GROUP BY p.id ORDER BY p.created_at DESC';

    const rows = await query(sql, params);
    const participants = rows.map((r) => ({
      ...r,
      instagram: r.instagram || '',
      tiktok: r.tiktok || '',
      verification_status: r.verification_status || 'pending',
      deposit_balance: Number(r.deposit_balance || 0),
      shipping_cost_per_kg: Number(r.shipping_cost_per_kg || 0),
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
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const body = await request.json();
    const id = body.id ? Number(body.id) : null;
    const name = String(body.name || '').trim();
    const instagram = String(body.instagram || '').trim();
    const tiktok = String(body.tiktok || '').trim();
    const whatsapp = String(body.whatsapp || '').trim();
    const city = String(body.city || '').trim();
    const shipping_cost_per_kg = Math.max(0, Math.round(Number(body.shipping_cost_per_kg) || 0));
    const allowedStatus = ['pending', 'verified', 'rejected'];
    const verification_status = allowedStatus.includes(body.verification_status)
      ? body.verification_status
      : 'verified';

    if (!name || !whatsapp || !city) {
      return NextResponse.json(
        { error: 'Nama/Username, Nomor WhatsApp, dan Kota Domisili wajib diisi.' },
        { status: 400 }
      );
    }

    const whatsapp_normalized = normalizeWhatsapp(whatsapp);
    if (whatsapp_normalized.length < 9) {
      return NextResponse.json({ error: 'Nomor WhatsApp tidak valid.' }, { status: 400 });
    }

    const socialSummary = [instagram ? `IG: ${instagram}` : '', tiktok ? `TT: ${tiktok}` : '']
      .filter(Boolean)
      .join(' · ');

    if (id) {
      await execute(
        `UPDATE participants
         SET name = ?, social_username = ?, instagram = ?, tiktok = ?, whatsapp = ?, whatsapp_normalized = ?, city = ?, shipping_cost_per_kg = ?, verification_status = ?
         WHERE id = ?`,
        [name, socialSummary || null, instagram || null, tiktok || null, whatsapp, whatsapp_normalized, city, shipping_cost_per_kg, verification_status, id]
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

    const claim_code = generateClaimCode();
    const result = await execute(
      `INSERT INTO participants (name, social_username, instagram, tiktok, whatsapp, whatsapp_normalized, city, shipping_cost_per_kg, verification_status, claim_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, socialSummary || null, instagram || null, tiktok || null, whatsapp, whatsapp_normalized, city, shipping_cost_per_kg, verification_status, claim_code]
    );

    return NextResponse.json({
      success: true,
      participant: {
        id: result.insertId,
        name,
        instagram,
        tiktok,
        whatsapp,
        whatsapp_normalized,
        city,
        shipping_cost_per_kg,
        verification_status,
        claim_code,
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
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const body = await request.json();
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json({ error: 'ID tidak valid.' }, { status: 400 });
    }

    if (body.action === 'regenerate_claim_code') {
      const claim_code = generateClaimCode();
      await execute(
        'UPDATE participants SET claim_code = ? WHERE id = ? AND user_email IS NULL',
        [claim_code, id]
      );
      return NextResponse.json({ success: true, id, claim_code });
    }

    if (body.action === 'unlink_google') {
      const claim_code = generateClaimCode();
      await execute(
        'UPDATE participants SET user_id = NULL, user_email = NULL, claim_code = ? WHERE id = ?',
        [claim_code, id]
      );
      return NextResponse.json({ success: true, id, claim_code });
    }

    if (body.action === 'update_shipping') {
      const shipping_cost_per_kg = Math.max(0, Math.round(Number(body.shipping_cost_per_kg) || 0));
      await execute(
        'UPDATE participants SET shipping_cost_per_kg = ? WHERE id = ?',
        [shipping_cost_per_kg, id]
      );
      return NextResponse.json({ success: true, id, shipping_cost_per_kg });
    }

    const allowedStatus = ['pending', 'verified', 'rejected'];
    const verification_status = body.verification_status;

    if (!allowedStatus.includes(verification_status)) {
      return NextResponse.json({ error: 'Status verifikasi tidak valid.' }, { status: 400 });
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
    if (!(await verifyAdminSession())) {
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
