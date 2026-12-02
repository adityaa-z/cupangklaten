import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { ensureParticipantTables, normalizeWhatsapp } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

// GET /api/participants?q=... -> Cek status pendaftaran publik
// PRIVASI KETAT: Hanya mengembalikan Nama/Username & Status Verifikasi (TIDAK pernah mengirim WA, IG, TikTok, atau Alamat)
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
    const isPhoneQuery = /^[\d+\-\s]{8,}$/.test(q) && normWa.length >= 9;

    const rows = isPhoneQuery
      ? await query(
          `SELECT id, name, verification_status
           FROM participants
           WHERE whatsapp_normalized = ?
           ORDER BY created_at DESC
           LIMIT 5`,
          [normWa]
        )
      : await query(
          `SELECT id, name, verification_status
           FROM participants
           WHERE LOWER(name) LIKE LOWER(?)
           ORDER BY created_at DESC
           LIMIT 8`,
          [like]
        );

    const matches = rows.map((r) => ({
      id: r.id,
      name: r.name,
      verification_status: r.verification_status || 'pending',
    }));

    return NextResponse.json({ found: matches.length > 0, matches });
  } catch (err) {
    console.error('Public Participants GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/participants -> Daftar peserta baru (data WA, IG, TikTok, Domisili disimpan privat)
export async function POST(request) {
  try {
    await ensureParticipantTables();
    const body = await request.json();

    const name = String(body.name || '').trim();
    const instagram = String(body.instagram || '').trim();
    const tiktok = String(body.tiktok || '').trim();
    const whatsapp = String(body.whatsapp || '').trim();
    const city = String(body.city || '').trim();

    if (!name || !whatsapp || !city) {
      return NextResponse.json(
        { error: 'Nama/Username, Nomor WhatsApp, dan Alamat/Kota Domisili wajib diisi.' },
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
      'SELECT id, name, verification_status FROM participants WHERE whatsapp_normalized = ? LIMIT 1',
      [whatsapp_normalized]
    );

    if (existing.length > 0) {
      return NextResponse.json(
        {
          error: 'Nomor WhatsApp ini sudah terdaftar sebelumnya.',
          alreadyRegistered: true,
          participant: {
            name: existing[0].name,
            verification_status: existing[0].verification_status || 'pending',
          },
        },
        { status: 409 }
      );
    }

    const socialSummary = [instagram ? `IG: ${instagram}` : '', tiktok ? `TT: ${tiktok}` : '']
      .filter(Boolean)
      .join(' · ');

    const result = await execute(
      `INSERT INTO participants (name, social_username, instagram, tiktok, whatsapp, whatsapp_normalized, city, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [name, socialSummary || null, instagram || null, tiktok || null, whatsapp, whatsapp_normalized, city]
    );

    // Hanya kembalikan Nama/Username & Status Verifikasi
    return NextResponse.json({
      success: true,
      participant: {
        id: result.insertId,
        name,
        verification_status: 'pending',
      },
    });
  } catch (err) {
    console.error('Public Participants POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
