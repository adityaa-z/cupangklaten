import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { ensureParticipantTables, verifyAdminSession } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

// GET /api/admin/participants/deposit?participant_id=... -> Riwayat mutasi deposit peserta
export async function GET(request) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const { searchParams } = new URL(request.url);
    const participant_id = Number(searchParams.get('participant_id'));
    if (!participant_id) {
      return NextResponse.json({ error: 'participant_id wajib diisi.' }, { status: 400 });
    }

    const rows = await query(
      `SELECT id, participant_id, type, amount, balance_after, notes, created_at
       FROM participant_deposits
       WHERE participant_id = ?
       ORDER BY id DESC
       LIMIT 30`,
      [participant_id]
    );

    return NextResponse.json(
      rows.map((r) => ({
        ...r,
        amount: Number(r.amount || 0),
        balance_after: Number(r.balance_after || 0),
      }))
    );
  } catch (err) {
    console.error('Admin Deposit GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/admin/participants/deposit -> Tambah (+topup) atau Kurangi (-deduct / -refund / -forfeit) Saldo Deposit
export async function POST(request) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const body = await request.json();
    const participant_id = Number(body.participant_id);
    const allowedTypes = ['topup', 'deduct', 'refund', 'forfeit'];
    const type = allowedTypes.includes(body.type) ? body.type : 'topup';
    const amount = Math.round(Number(body.amount) || 0);
    const notes = String(body.notes || '').trim();
    const autoVerify = body.auto_verify !== false;

    if (!participant_id || amount <= 0) {
      return NextResponse.json(
        { error: 'Peserta dan nominal deposit (> 0) wajib diisi.' },
        { status: 400 }
      );
    }

    const pRows = await query(
      'SELECT id, name, deposit_balance, verification_status FROM participants WHERE id = ? LIMIT 1',
      [participant_id]
    );
    if (pRows.length === 0) {
      return NextResponse.json({ error: 'Peserta tidak ditemukan.' }, { status: 404 });
    }

    const currentBalance = Number(pRows[0].deposit_balance || 0);
    let nextBalance = currentBalance;

    if (type === 'topup') {
      nextBalance = currentBalance + amount;
    } else {
      if (amount > currentBalance) {
        return NextResponse.json(
          { error: `Saldo deposit tidak mencukupi (Saldo saat ini: Rp ${currentBalance.toLocaleString('id-ID')}).` },
          { status: 400 }
        );
      }
      nextBalance = currentBalance - amount;
    }

    // Update saldo deposit (dan otomatis verifikasi bila topup >= 10rb & autoVerify aktif)
    if (type === 'topup' && autoVerify && nextBalance >= 10000) {
      await execute(
        "UPDATE participants SET deposit_balance = ?, verification_status = 'verified' WHERE id = ?",
        [nextBalance, participant_id]
      );
    } else {
      await execute(
        'UPDATE participants SET deposit_balance = ? WHERE id = ?',
        [nextBalance, participant_id]
      );
    }

    const defaultNote =
      type === 'topup'
        ? 'Tambah deposit (konfirmasi TF)'
        : type === 'refund'
          ? 'Pengembalian (refund) deposit'
          : type === 'forfeit'
            ? 'Deposit hangus (bid & run)'
            : 'Potong / pakai deposit';

    await execute(
      `INSERT INTO participant_deposits (participant_id, type, amount, balance_after, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [participant_id, type, amount, nextBalance, notes || defaultNote]
    );

    return NextResponse.json({
      success: true,
      participant_id,
      deposit_balance: nextBalance,
    });
  } catch (err) {
    console.error('Admin Deposit POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
