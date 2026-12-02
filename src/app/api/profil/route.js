import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { ensureParticipantTables } from '@/lib/participantsDb';

export async function GET(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const userId = session.user.id;

        // Ambil data user lengkap
        const users = await query('SELECT id, name, email, phone, address, status, role, created_at FROM users WHERE id = ?', [userId]);
        if (users.length === 0) return NextResponse.json({ error: 'User not found' }, { status: 404 });

        const user = users[0];

        // Ambil riwayat lelang yang Dimenangkan (Ended & bid tertinggi milik user)
        const wonAuctions = await query(`
            SELECT a.*, b.amount as win_bid 
            FROM auctions a 
            JOIN (
                SELECT auction_id, MAX(amount) as max_amount 
                FROM bids 
                GROUP BY auction_id
            ) max_bids ON a.id = max_bids.auction_id
            JOIN bids b ON b.auction_id = max_bids.auction_id AND b.amount = max_bids.max_amount
            WHERE a.status = 'ended' AND b.user_id = ?
            ORDER BY a.end_time DESC
        `, [userId]);

        // Ambil data Anggota Member & Saldo Deposit yang terhubung ke akun Google ini
        let memberProfile = null;
        try {
            await ensureParticipantTables();
            const pRows = await query(
                `SELECT id, name, verification_status, deposit_balance
                 FROM participants
                 WHERE (user_id IS NOT NULL AND user_id = ?) OR (user_email IS NOT NULL AND LOWER(user_email) = LOWER(?))
                 ORDER BY id DESC LIMIT 1`,
                [Number(userId) || -1, user.email || '']
            );
            if (pRows.length > 0) {
                memberProfile = {
                    ...pRows[0],
                    deposit_balance: Number(pRows[0].deposit_balance || 0),
                };
            }
        } catch (_) {}

        return NextResponse.json({ user, wonAuctions, memberProfile });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
