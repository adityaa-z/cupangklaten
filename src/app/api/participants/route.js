import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { ensureParticipantTables, normalizeWhatsapp, maskWhatsapp } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

// GET /api/participants?q=... -> Cek status pendaftaran publik (Nama / Username / WA)
export async function GET(request) {
  try {
    await ensureParticipantTables();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();

    if (!q || q.length < 2) {
      return NextResponse.json({ found: false, matches: [] });
    }

    const like = `%${q}%`;
    const normWa = normalizeWhatsapp(q);
    const waLike = normWa.length >= 4 ? `%${normWa}%` : like;

    const rows = await query(
      `SELECT id, name, social_username, whatsapp, city, interest_category, verification_status, created_at
       FROM participants
       WHERE LOWER(name) LIKE LOWER(?)
          OR LOWER(COALESCE(social_username, '')) LIKE LOWER(?)
          OR whatsapp LIKE ?
          OR whatsapp_normalized LIKE ?
       ORDER BY created_at DESC
       LIMIT 10`,
      [like, like, like, waLike]
    );

    const matches = rows.map((r) => ({
      id: r.id,
      name: r.name,
      social_username: r.social_username || '',
      whatsapp_masked: maskWhatsapp(r.whatsapp),
      city: r.city,
      interest_category: r.interest_category,
      verification_status: r.verification_status || 'pending',
      created_at: r.created_at,
    }));

    return NextResponse.json({ found: matches.length > 0, matches });
  } catch (err) {
    console.error('Public Participants GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/participants -> Daftar peserta baru (Lelang / Pembelian Reguler / Keduanya)
export async function POST(request) {
  try {
    await ensureParticipantTables();
    const body = await request.json();

    const name = String(body.name || '').trim();
    const social_username = String(body.social_username || '').trim();
    const whatsapp = String(body.whatsapp || '').trim();
    const city = String(body.city || '').trim();
    const allowedInterest = ['Lelang', 'Pembelian Reguler', 'Keduanya'];
    const interest_category = allowedInterest.includes(body.interest_category)
      ? body.interest_category
      : 'Keduanya';

    if (!name || !whatsapp || !city) {
      return NextResponse.json(
        { error: 'Nama, Nomor WhatsApp, dan Alamat/Kota Domisili wajib diisi.' },
        { status: 400 }
      );
    }

    const whatsapp_normalized = normalizeWhatsapp(whatsapp);
    if (whatsapp_normalized.length < 9) {
      return NextResponse.json(
        { error: 'Format Nomor WhatsApp tidak valid.' },
        { status: 400 }
      );
    }

    // Cek duplikat berdasarkan nomor WA ter-normalisasi
    const existing = await query(
      'SELECT id, name, social_username, city, interest_category, verification_status FROM participants WHERE whatsapp_normalized = ? LIMIT 1',
      [whatsapp_normalized]
    );

    if (existing.length > 0) {
      return NextResponse.json(
        {
          error: 'Nomor WhatsApp ini sudah terdaftar sebelumnya.',
          alreadyRegistered: true,
          participant: existing[0],
        },
        { status: 409 }
      );
    }

    const result = await execute(
      `INSERT INTO participants (name, social_username, whatsapp, whatsapp_normalized, city, interest_category, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [name, social_username || null, whatsapp, whatsapp_normalized, city, interest_category]
    );

    return NextResponse.json({
      success: true,
      participant: {
        id: result.insertId,
        name,
        social_username,
        whatsapp_masked: maskWhatsapp(whatsapp),
        city,
        interest_category,
        verification_status: 'pending',
      },
    });
  } catch (err) {
    console.error('Public Participants POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
