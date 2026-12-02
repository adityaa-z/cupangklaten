import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { ensureParticipantTables } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

// GET /api/top-spender?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
export async function GET(request) {
  try {
    await ensureParticipantTables();
    const { searchParams } = new URL(request.url);
    const startDate = (searchParams.get('startDate') || '').trim();
    const endDate = (searchParams.get('endDate') || '').trim();

    let sql = `
      SELECT p.id AS participant_id,
             p.name,
             p.social_username,
             p.city,
             SUM(t.qty) AS total_fish,
             COUNT(t.id) AS total_tx,
             SUM(t.amount) AS total_spent
      FROM participant_transactions t
      JOIN participants p ON p.id = t.participant_id
      WHERE 1=1
    `;
    const params = [];

    if (startDate) {
      sql += ' AND t.transaction_date >= ?';
      params.push(startDate);
    }
    if (endDate) {
      sql += ' AND t.transaction_date <= ?';
      params.push(endDate);
    }

    sql += `
      GROUP BY p.id, p.name, p.social_username, p.city
      HAVING total_spent > 0
      ORDER BY total_spent DESC, total_fish DESC, total_tx DESC
      LIMIT 50
    `;

    const rows = await query(sql, params);
    const leaderboard = rows.map((r, idx) => ({
      rank: idx + 1,
      participant_id: r.participant_id,
      name: r.name,
      social_username: r.social_username || '',
      city: r.city || '',
      total_fish: Number(r.total_fish || 0),
      total_tx: Number(r.total_tx || 0),
      total_spent: Number(r.total_spent || 0),
    }));

    return NextResponse.json({
      startDate: startDate || null,
      endDate: endDate || null,
      leaderboard,
    });
  } catch (err) {
    console.error('Top Spender GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
