import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { ensureParticipantTables } from '@/lib/participantsDb';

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

    const rows = await query(
      `SELECT id, user_id, user_email, name, instagram, tiktok, whatsapp, city, verification_status, deposit_balance, created_at
       FROM participants
       WHERE (user_id IS NOT NULL AND user_id = ?) OR (user_email IS NOT NULL AND LOWER(user_email) = LOWER(?))
       ORDER BY id DESC
       LIMIT 1`,
      [userId || -1, userEmail]
    );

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
