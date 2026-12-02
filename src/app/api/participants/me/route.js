import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { ensureParticipantTables, normalizeWhatsapp } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

// GET /api/participants/me -> Khusus user yang login (Google / Email) untuk melihat status & saldo depositnya sendiri
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ authenticated: false, participant: null }, { status: 401 });
    }

    await ensureParticipantTables();
    const userId = session.user.id ? Number(session.user.id) : null;
    const userEmail = session.user.email || '';

    let rows = await query(
      `SELECT id, user_id, user_email, name, instagram, tiktok, whatsapp, city, verification_status, deposit_balance, created_at
       FROM participants
       WHERE (user_id IS NOT NULL AND user_id = ?) OR (user_email IS NOT NULL AND LOWER(user_email) = LOWER(?))
       ORDER BY id DESC
       LIMIT 1`,
      [userId || -1, userEmail]
    );

    // Auto-link jika user sudah punya nomor WA di tabel users yang cocok dengan member yang belum terhubung akun Google
    if (rows.length === 0 && userId) {
      try {
        const uRows = await query('SELECT phone FROM users WHERE id = ? LIMIT 1', [userId]);
        const normPhone = normalizeWhatsapp(uRows[0]?.phone || '');
        if (normPhone.length >= 9) {
          const waMatch = await query(
            `SELECT id, user_id, user_email, name, instagram, tiktok, whatsapp, city, verification_status, deposit_balance, created_at
             FROM participants
             WHERE whatsapp_normalized = ? AND (user_email IS NULL OR user_email = '')
             ORDER BY id DESC LIMIT 1`,
            [normPhone]
          );
          if (waMatch.length > 0) {
            await execute(
              'UPDATE participants SET user_id = ?, user_email = ? WHERE id = ?',
              [userId, userEmail || null, waMatch[0].id]
            );
            rows = waMatch;
          }
        }
      } catch (_) {}
    }

    if (rows.length === 0) {
      return NextResponse.json({
        authenticated: true,
        user: { name: session.user.name || '', email: userEmail },
        participant: null,
        deposit_history: [],
      });
    }

    const p = rows[0];
    const historyRows = await query(
      `SELECT id, type, amount, balance_after, notes, created_at
       FROM participant_deposits
       WHERE participant_id = ?
       ORDER BY id DESC
       LIMIT 20`,
      [p.id]
    );

    return NextResponse.json({
      authenticated: true,
      user: { name: session.user.name || '', email: userEmail },
      participant: {
        ...p,
        instagram: p.instagram || '',
        tiktok: p.tiktok || '',
        verification_status: p.verification_status || 'pending',
        deposit_balance: Number(p.deposit_balance || 0),
      },
      deposit_history: historyRows.map((h) => ({
        ...h,
        amount: Number(h.amount || 0),
        balance_after: Number(h.balance_after || 0),
      })),
    });
  } catch (err) {
    console.error('Participant ME GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
