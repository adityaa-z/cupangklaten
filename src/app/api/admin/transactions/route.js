import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { isValidSession } from '@/lib/auth';
import { ensureParticipantTables } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!isValidSession(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const { searchParams } = new URL(request.url);
    const startDate = (searchParams.get('startDate') || '').trim();
    const endDate = (searchParams.get('endDate') || '').trim();

    let sql = `
      SELECT t.*, p.name AS participant_name, p.social_username, p.whatsapp, p.city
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

    sql += ' ORDER BY t.transaction_date DESC, t.id DESC LIMIT 300';

    const rows = await query(sql, params);
    const items = rows.map((r) => ({
      ...r,
      qty: Number(r.qty || 0),
      amount: Number(r.amount || 0),
    }));

    return NextResponse.json(items);
  } catch (err) {
    console.error('Admin Transactions GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    if (!isValidSession(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const body = await request.json();
    const participant_id = Number(body.participant_id);
    const transaction_type = body.transaction_type === 'Pembelian Reguler' ? 'Pembelian Reguler' : 'Lelang';
    const qty = Math.max(1, parseInt(body.qty, 10) || 1);
    const amount = Number(body.amount);
    const notes = String(body.notes || '').trim();
    const segmen = body.segmen === 'grosir' ? 'grosir' : 'showroom';

    const now = new Date();
    const todayWIB = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    const transaction_date = (body.transaction_date || todayWIB).slice(0, 10);

    if (!participant_id || !amount || amount <= 0) {
      return NextResponse.json(
        { error: 'Peserta dan Nominal Pembelian (Rp) wajib diisi dengan benar.' },
        { status: 400 }
      );
    }

    const pRows = await query('SELECT id, name FROM participants WHERE id = ? LIMIT 1', [participant_id]);
    if (pRows.length === 0) {
      return NextResponse.json({ error: 'Data peserta tidak ditemukan.' }, { status: 404 });
    }
    const participant = pRows[0];

    // 1. Otomatis catat sebagai pemasukan di tabel finance_keuangan (modul Keuangan)
    const financeDateTime =
      transaction_date === todayWIB ? now : new Date(`${transaction_date}T12:00:00+07:00`);
    const financeDesc = `[${transaction_type}] ${participant.name} (${qty} ekor)${notes ? ` - ${notes}` : ''}`;

    const finResult = await execute(
      `INSERT INTO finance_keuangan (tanggal, pengeluaran, harga, pendapatan_kotor, keterangan, segmen)
       VALUES (?, NULL, 0, ?, ?, ?)`,
      [financeDateTime, amount, financeDesc, segmen]
    );
    const finance_id = finResult.insertId;

    // 2. Simpan ke participant_transactions agar terakumulasi ke belanja peserta & Top Spender
    const txResult = await execute(
      `INSERT INTO participant_transactions
       (participant_id, transaction_type, qty, amount, notes, transaction_date, finance_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [participant_id, transaction_type, qty, amount, notes || null, transaction_date, finance_id]
    );

    return NextResponse.json({
      success: true,
      id: txResult.insertId,
      finance_id,
    });
  } catch (err) {
    console.error('Admin Transactions POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    if (!isValidSession(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureParticipantTables();

    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get('id'));
    if (!id) return NextResponse.json({ error: 'ID is required' }, { status: 400 });

    const existing = await query(
      'SELECT finance_id FROM participant_transactions WHERE id = ? LIMIT 1',
      [id]
    );

    await execute('DELETE FROM participant_transactions WHERE id = ?', [id]);

    // Sinkron hapus pemasukan terkait di finance_keuangan
    if (existing.length > 0 && existing[0].finance_id) {
      await execute('DELETE FROM finance_keuangan WHERE id = ?', [existing[0].finance_id]);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Admin Transactions DELETE Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
