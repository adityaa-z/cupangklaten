import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { ensureParticipantTables, normalizeWhatsapp } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

// GET /api/participants?q=... -> Cek status pendaftaran publik
// PRIVASI KETAT: Hanya mengembalikan Nama/Username, Status Verifikasi & boolean has_deposit (TIDAK pernah mengirim nominal saldo, WA, IG, TikTok, atau Alamat)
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
          `SELECT id, name, verification_status, deposit_balance
           FROM participants
           WHERE whatsapp_normalized = ?
           ORDER BY created_at DESC
           LIMIT 5`,
          [normWa]
        )
      : await query(
          `SELECT id, name, verification_status, deposit_balance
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
      has_deposit: Number(r.deposit_balance || 0) >= 10000,
    }));

    return NextResponse.json({ found: matches.length > 0, matches });
  } catch (err) {
    console.error('Public Participants GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/participants -> Daftar anggota member (otomatis terhubung ke akun Google jika sedang login)
export async function POST(request) {
  try {
    await ensureParticipantTables();
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id ? Number(session.user.id) : null;
    const userEmail = session?.user?.email || null;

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

    // 1. Cegah 1 akun Google mendaftar dua kali
    if (userId || userEmail) {
      const existingByAccount = await query(
        `SELECT id, name, verification_status, deposit_balance
         FROM participants
         WHERE (user_id IS NOT NULL AND user_id = ?) OR (user_email IS NOT NULL AND LOWER(user_email) = LOWER(?))
         LIMIT 1`,
        [userId || -1, userEmail || '']
      );
      if (existingByAccount.length > 0) {
        const ex = existingByAccount[0];
        return NextResponse.json(
          {
            error: `Akun Google Anda sudah terdaftar sebagai Anggota Member (${ex.name}). Tidak perlu mendaftar ulang.`,
            alreadyRegistered: true,
            participant: {
              id: ex.id,
              name: ex.name,
              verification_status: ex.verification_status || 'pending',
              has_deposit: Number(ex.deposit_balance || 0) >= 10000,
            },
          },
          { status: 409 }
        );
      }
    }

    // 2. Cek duplikat berdasarkan nomor WA ter-normalisasi
    const existing = await query(
      'SELECT id, user_id, user_email, name, verification_status, deposit_balance FROM participants WHERE whatsapp_normalized = ? LIMIT 1',
      [whatsapp_normalized]
    );

    if (existing.length > 0) {
      const ex = existing[0];
      // Jika nomor WA sudah terdaftar tapi belum terhubung ke akun Google, dan user saat ini login Google, hubungkan otomatis!
      if (userId && userEmail && !ex.user_email) {
        await execute(
          'UPDATE participants SET user_id = ?, user_email = ? WHERE id = ?',
          [userId, userEmail, ex.id]
        );
        return NextResponse.json({
          success: true,
          linkedExisting: true,
          participant: {
            id: ex.id,
            name: ex.name,
            verification_status: ex.verification_status || 'pending',
            has_deposit: Number(ex.deposit_balance || 0) >= 10000,
          },
        });
      }

      return NextResponse.json(
        {
          error: 'Nomor WhatsApp ini sudah terdaftar sebelumnya. Anda tidak perlu mendaftar ulang.',
          alreadyRegistered: true,
          participant: {
            id: ex.id,
            name: ex.name,
            verification_status: ex.verification_status || 'pending',
            has_deposit: Number(ex.deposit_balance || 0) >= 10000,
          },
        },
        { status: 409 }
      );
    }

    // 3. Cek duplikat berdasarkan Username (case-insensitive) agar tidak ada data ganda
    const existingName = await query(
      'SELECT id, name FROM participants WHERE LOWER(name) = LOWER(?) LIMIT 1',
      [name]
    );
    if (existingName.length > 0) {
      return NextResponse.json(
        {
          error: `Username "${name}" sudah terdaftar. Jika ini akun Anda, silakan cek status di kolom pencarian di atas; jika bukan, gunakan username lain.`,
          duplicateUsername: true,
        },
        { status: 409 }
      );
    }

    const socialSummary = [instagram ? `IG: ${instagram}` : '', tiktok ? `TT: ${tiktok}` : '']
      .filter(Boolean)
      .join(' · ');

    const result = await execute(
      `INSERT INTO participants (user_id, user_email, name, social_username, instagram, tiktok, whatsapp, whatsapp_normalized, city, verification_status, deposit_balance)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0)`,
      [userId, userEmail, name, socialSummary || null, instagram || null, tiktok || null, whatsapp, whatsapp_normalized, city]
    );

    return NextResponse.json({
      success: true,
      participant: {
        id: result.insertId,
        name,
        verification_status: 'pending',
        has_deposit: false,
      },
    });
  } catch (err) {
    console.error('Public Participants POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
