import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { ensureParticipantTables, normalizeWhatsapp } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const userId = session.user.id;

        const users = await query(
            'SELECT id, name, email, phone, address, status, role, created_at FROM users WHERE id = ?',
            [userId]
        );
        if (users.length === 0) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        const user = users[0];

        let memberProfile = null;
        let depositHistory = [];
        let transactions = [];
        let spendingSummary = { total_tx: 0, total_fish: 0, total_spent: 0 };

        try {
            await ensureParticipantTables();
            let pRows = await query(
                `SELECT id, name, instagram, tiktok, whatsapp, city, verification_status, deposit_balance, created_at
                 FROM participants
                 WHERE (user_id IS NOT NULL AND user_id = ?) OR (user_email IS NOT NULL AND LOWER(user_email) = LOWER(?))
                 ORDER BY id DESC LIMIT 1`,
                [Number(userId) || -1, user.email || '']
            );

            // Auto-link jika user sudah punya nomor WA di profil akun yang cocok dengan member yang belum terhubung akun Google
            if (pRows.length === 0 && user.phone) {
                const normPhone = normalizeWhatsapp(user.phone);
                if (normPhone.length >= 9) {
                    const waMatch = await query(
                        `SELECT id, name, instagram, tiktok, whatsapp, city, verification_status, deposit_balance, created_at
                         FROM participants
                         WHERE whatsapp_normalized = ? AND (user_email IS NULL OR user_email = '')
                         ORDER BY id DESC LIMIT 1`,
                        [normPhone]
                    );
                    if (waMatch.length > 0) {
                        await execute(
                            'UPDATE participants SET user_id = ?, user_email = ? WHERE id = ?',
                            [Number(userId) || null, user.email || null, waMatch[0].id]
                        );
                        pRows = waMatch;
                    }
                }
            }

            if (pRows.length > 0) {
                const p = pRows[0];
                memberProfile = {
                    ...p,
                    deposit_balance: Number(p.deposit_balance || 0),
                };

                const depRows = await query(
                    `SELECT id, type, amount, balance_after, notes, created_at
                     FROM participant_deposits
                     WHERE participant_id = ?
                     ORDER BY created_at DESC, id DESC
                     LIMIT 20`,
                    [p.id]
                );
                depositHistory = depRows.map((d) => ({
                    ...d,
                    amount: Number(d.amount || 0),
                    balance_after: Number(d.balance_after || 0),
                }));

                const txRows = await query(
                    `SELECT id, transaction_type, qty, amount, notes, transaction_date, created_at
                     FROM participant_transactions
                     WHERE participant_id = ?
                     ORDER BY transaction_date DESC, id DESC
                     LIMIT 30`,
                    [p.id]
                );
                transactions = txRows.map((t) => ({
                    ...t,
                    qty: Number(t.qty || 1),
                    amount: Number(t.amount || 0),
                }));

                const sumRows = await query(
                    `SELECT COUNT(*) as total_tx, COALESCE(SUM(qty), 0) as total_fish, COALESCE(SUM(amount), 0) as total_spent
                     FROM participant_transactions
                     WHERE participant_id = ?`,
                    [p.id]
                );
                if (sumRows.length > 0) {
                    spendingSummary = {
                        total_tx: Number(sumRows[0].total_tx || 0),
                        total_fish: Number(sumRows[0].total_fish || 0),
                        total_spent: Number(sumRows[0].total_spent || 0),
                    };
                }
            }
        } catch (err) {
            console.error('Profile member lookup error:', err);
        }

        return NextResponse.json({
            user,
            memberProfile,
            depositHistory,
            transactions,
            spendingSummary,
        });
    } catch (error) {
        console.error('Profil GET Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
