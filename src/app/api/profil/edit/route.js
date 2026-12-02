import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { ensureParticipantTables, normalizeWhatsapp } from '@/lib/participantsDb';

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const userId = session.user.id;
        const userEmail = session.user.email || '';
        const body = await request.json();

        const name = String(body.name || '').trim();
        const phone = String(body.phone || '').trim();
        const address = String(body.address || '').trim();
        const instagram = String(body.instagram || '').trim();
        const tiktok = String(body.tiktok || '').trim();

        if (!name) {
            return NextResponse.json({ error: 'Nama / Username tidak boleh kosong.' }, { status: 400 });
        }

        // Cek & sinkronkan ke tabel participants jika akun sudah terdaftar sebagai Anggota Member
        await ensureParticipantTables();
        const pRows = await query(
            `SELECT id, whatsapp, whatsapp_normalized, city
             FROM participants
             WHERE (user_id IS NOT NULL AND user_id = ?) OR (user_email IS NOT NULL AND LOWER(user_email) = LOWER(?))
             ORDER BY id DESC LIMIT 1`,
            [Number(userId) || -1, userEmail]
        );

        if (pRows.length > 0) {
            const p = pRows[0];

            // Pastikan username tidak bentrok dengan member lain
            const dupName = await query(
                'SELECT id FROM participants WHERE LOWER(name) = LOWER(?) AND id != ? LIMIT 1',
                [name, p.id]
            );
            if (dupName.length > 0) {
                return NextResponse.json(
                    { error: 'Username member ini sudah digunakan akun lain. Pilih username berbeda.' },
                    { status: 409 }
                );
            }

            const newWa = phone || p.whatsapp;
            const newWaNorm = normalizeWhatsapp(newWa);
            if (phone && newWaNorm.length >= 9) {
                const dupWa = await query(
                    'SELECT id FROM participants WHERE whatsapp_normalized = ? AND id != ? LIMIT 1',
                    [newWaNorm, p.id]
                );
                if (dupWa.length > 0) {
                    return NextResponse.json(
                        { error: 'Nomor WhatsApp ini sudah terdaftar di akun member lain.' },
                        { status: 409 }
                    );
                }
            }

            const socialSummary = [instagram ? `IG: ${instagram}` : '', tiktok ? `TT: ${tiktok}` : '']
                .filter(Boolean)
                .join(' · ');

            await execute(
                `UPDATE participants
                 SET name = ?, whatsapp = ?, whatsapp_normalized = ?, city = ?, instagram = ?, tiktok = ?, social_username = ?
                 WHERE id = ?`,
                [
                    name,
                    newWa,
                    newWaNorm.length >= 9 ? newWaNorm : p.whatsapp_normalized,
                    address || p.city,
                    instagram || null,
                    tiktok || null,
                    socialSummary || null,
                    p.id,
                ]
            );
        }

        await execute(
            'UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?',
            [name, phone || null, address || null, userId]
        );

        return NextResponse.json({ success: true, message: 'Profil berhasil diperbarui' });
    } catch (error) {
        console.error('Profil Edit Error:', error);
        return NextResponse.json({ error: 'Gagal memperbarui profil' }, { status: 500 });
    }
}
