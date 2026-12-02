import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { ensureParticipantTables, normalizeWhatsapp } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

// Rate limiter anti brute-force in-memory (maks 5 percobaan gagal per 15 menit per akun)
const failedAttempts = new Map();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(key) {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return { allowed: true };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const minsLeft = Math.ceil((entry.resetAt - now) / 60000);
    return { allowed: false, minsLeft };
  }
  return { allowed: true };
}

function recordFailure(key) {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// POST /api/participants/claim -> Hubungkan akun Google ke member buatan Admin menggunakan No. WA + Kode Klaim rahasia
export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.email) {
      return NextResponse.json(
        { error: 'Silakan login dengan akun Google terlebih dahulu.' },
        { status: 401 }
      );
    }

    const userId = session.user.id ? Number(session.user.id) : null;
    const userEmail = session.user.email;
    const rlKey = `claim:${userEmail.toLowerCase()}`;

    const rl = checkRateLimit(rlKey);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan salah. Coba lagi dalam ${rl.minsLeft} menit.` },
        { status: 429 }
      );
    }

    await ensureParticipantTables();

    // Pastikan akun Google ini belum terhubung ke member lain
    const alreadyLinked = await query(
      `SELECT id, name FROM participants
       WHERE (user_id IS NOT NULL AND user_id = ?) OR (user_email IS NOT NULL AND LOWER(user_email) = LOWER(?))
       LIMIT 1`,
      [userId || -1, userEmail]
    );
    if (alreadyLinked.length > 0) {
      return NextResponse.json(
        { error: `Akun Google Anda sudah terhubung ke member "${alreadyLinked[0].name}".` },
        { status: 409 }
      );
    }

    const body = await request.json();
    const rawWa = String(body.whatsapp || '').trim();
    const rawCode = String(body.claim_code || '').trim().toUpperCase();

    const normWa = normalizeWhatsapp(rawWa);
    if (normWa.length < 9 || rawCode.length < 6) {
      return NextResponse.json(
        { error: 'Masukkan Nomor WhatsApp dan Kode Klaim yang valid dari Admin.' },
        { status: 400 }
      );
    }

    const rows = await query(
      `SELECT id, name, user_email, claim_code, verification_status, deposit_balance
       FROM participants
       WHERE whatsapp_normalized = ?
       LIMIT 1`,
      [normWa]
    );

    if (rows.length === 0) {
      recordFailure(rlKey);
      return NextResponse.json(
        { error: 'Nomor WhatsApp atau Kode Klaim tidak cocok. Periksa kembali pesan dari Admin.' },
        { status: 400 }
      );
    }

    const target = rows[0];
    if (target.user_email) {
      recordFailure(rlKey);
      return NextResponse.json(
        { error: 'Akun member ini sudah terhubung ke akun Google pemiliknya. Hubungi Admin jika butuh bantuan.' },
        { status: 409 }
      );
    }

    const storedCode = String(target.claim_code || '').trim().toUpperCase();
    if (!storedCode || !safeEqual(rawCode, storedCode)) {
      recordFailure(rlKey);
      return NextResponse.json(
        { error: 'Nomor WhatsApp atau Kode Klaim tidak cocok. Periksa kembali pesan dari Admin.' },
        { status: 400 }
      );
    }

    // Berhasil cocok 2 faktor (WA + Kode Klaim): kunci permanen ke akun Google & hanguskan kode sekali pakai
    await execute(
      'UPDATE participants SET user_id = ?, user_email = ?, claim_code = NULL WHERE id = ? AND user_email IS NULL',
      [userId, userEmail, target.id]
    );
    failedAttempts.delete(rlKey);

    return NextResponse.json({
      success: true,
      message: `Berhasil! Akun member "${target.name}" sekarang terhubung aman ke akun Google Anda.`,
      participant: {
        id: target.id,
        name: target.name,
        verification_status: target.verification_status || 'pending',
        has_deposit: Number(target.deposit_balance || 0) >= 10000,
      },
    });
  } catch (err) {
    console.error('Participant Claim Error:', err);
    return NextResponse.json({ error: 'Terjadi kesalahan saat menghubungkan akun.' }, { status: 500 });
  }
}
