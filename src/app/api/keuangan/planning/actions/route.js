import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';
import { verifyAdminSession } from '@/lib/participantsDb';
import { ensureFinancePlanningTables } from '@/lib/financePlanningDb';

export const dynamic = 'force-dynamic';

// POST /api/keuangan/planning/actions -> Transaksi ACID MySQL untuk "Bayar Cicilan" & "Top-up / Tambah Pokok"
export async function POST(request) {
  let conn;
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureFinancePlanningTables();

    const body = await request.json();
    const action = body.action; // 'pay' | 'topup'
    const obligationId = Number(body.obligation_id);

    if (!obligationId || !['pay', 'topup'].includes(action)) {
      return NextResponse.json({ error: 'Parameter aksi atau ID kewajiban tidak valid.' }, { status: 400 });
    }

    const now = new Date();
    const todayWIB = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    const segmen = body.segmen === 'grosir' ? 'grosir' : 'showroom';

    const pool = getPool();
    conn = await pool.getConnection();
    await conn.beginTransaction();

    // Lock row kewajiban untuk konsistensi transaksi ACID
    const [oblRows] = await conn.execute(
      'SELECT * FROM finance_obligations WHERE id = ? FOR UPDATE',
      [obligationId]
    );
    if (oblRows.length === 0) {
      await conn.rollback();
      conn.release();
      return NextResponse.json({ error: 'Data kewajiban cicilan tidak ditemukan.' }, { status: 404 });
    }
    const obl = oblRows[0];

    if (action === 'pay') {
      const amount = Math.round(Number(body.amount) || 0);
      const paymentDate = String(body.payment_date || todayWIB).slice(0, 10);
      const notes = String(body.notes || '').trim();

      if (amount <= 0) {
        await conn.rollback();
        conn.release();
        return NextResponse.json({ error: 'Nominal pembayaran harus lebih dari Rp 0.' }, { status: 400 });
      }
      if (obl.type !== 'CICILAN_UTANG') {
        await conn.rollback();
        conn.release();
        return NextResponse.json({ error: 'Pembayaran cicilan hanya berlaku untuk tipe CICILAN_UTANG.' }, { status: 400 });
      }

      const nextPaid = Number(obl.paid_amount || 0) + amount;
      const totalAmount = Number(obl.total_amount || 0);
      const nextStatus = nextPaid >= totalAmount ? 'PAID' : 'ACTIVE';

      // 1. Otomatis buat record pengeluaran kategori "Bayar Cicilan" agar saldo kas tetap sinkron
      const tglDateTime = paymentDate === todayWIB ? now : new Date(`${paymentDate}T12:00:00+07:00`);
      const [finRes] = await conn.execute(
        `INSERT INTO finance_keuangan (tanggal, pengeluaran, harga, pendapatan_kotor, keterangan, kategori, segmen)
         VALUES (?, ?, ?, 0, ?, 'Bayar Cicilan', ?)`,
        [
          tglDateTime,
          `Bayar Cicilan: ${obl.name}`,
          amount,
          notes || `Pembayaran angsuran ${obl.name}`,
          segmen,
        ]
      );
      const financeId = finRes.insertId;

      // 2. Simpan riwayat pembayaran
      await conn.execute(
        `INSERT INTO finance_obligation_payments (obligation_id, amount, payment_date, notes, finance_id)
         VALUES (?, ?, ?, ?, ?)`,
        [obligationId, amount, paymentDate, notes || null, financeId]
      );

      // 3. Perbarui paid_amount & status (PAID jika lunas)
      await conn.execute(
        'UPDATE finance_obligations SET paid_amount = ?, status = ? WHERE id = ?',
        [nextPaid, nextStatus, obligationId]
      );

      await conn.commit();
      conn.release();

      return NextResponse.json({
        success: true,
        paid_amount: nextPaid,
        status: nextStatus,
        finance_id: financeId,
      });
    }

    if (action === 'topup') {
      if (obl.type !== 'CICILAN_UTANG') {
        await conn.rollback();
        conn.release();
        return NextResponse.json(
          { error: 'Top-up / Tambah Pokok hanya khusus untuk kewajiban bertipe CICILAN_UTANG.' },
          { status: 400 }
        );
      }

      const addedAmount = Math.round(Number(body.added_amount) || 0);
      const tenorMonths = body.tenor_months ? Math.max(1, parseInt(body.tenor_months, 10) || 0) : null;
      const hasManualMonthly =
        body.manual_monthly_installment !== '' &&
        body.manual_monthly_installment !== null &&
        body.manual_monthly_installment !== undefined;
      const recordAsCashIn = !!body.record_as_cash_in;
      const topupDate = String(body.topup_date || todayWIB).slice(0, 10);
      const notes = String(body.notes || '').trim();

      if (addedAmount <= 0) {
        await conn.rollback();
        conn.release();
        return NextResponse.json({ error: 'Nominal top-up / tambah pokok harus lebih dari Rp 0.' }, { status: 400 });
      }

      const prevMonthly = Number(obl.monthly_installment || 0);
      let newMonthly = prevMonthly;
      if (hasManualMonthly) {
        const manualVal = Math.round(Number(body.manual_monthly_installment));
        if (!Number.isFinite(manualVal) || manualVal < 0) {
          await conn.rollback();
          conn.release();
          return NextResponse.json({ error: 'Nominal cicilan bulanan manual tidak valid.' }, { status: 400 });
        }
        newMonthly = manualVal;
      } else if (tenorMonths && tenorMonths > 0) {
        newMonthly = prevMonthly + Math.round(addedAmount / tenorMonths);
      }

      const newTotalAmount = Number(obl.total_amount || 0) + addedAmount;
      const nextStatus = Number(obl.paid_amount || 0) >= newTotalAmount ? 'PAID' : 'ACTIVE';

      let financeId = null;
      if (recordAsCashIn) {
        const tglDateTime = topupDate === todayWIB ? now : new Date(`${topupDate}T12:00:00+07:00`);
        const [finRes] = await conn.execute(
          `INSERT INTO finance_keuangan (tanggal, pengeluaran, harga, pendapatan_kotor, keterangan, kategori, segmen)
           VALUES (?, NULL, 0, ?, ?, 'Dana Utang', ?)`,
          [
            tglDateTime,
            addedAmount,
            `[TOPUP_MODAL] Top-up Pokok ${obl.name}${notes ? ` - ${notes}` : ''}`,
            segmen,
          ]
        );
        financeId = finRes.insertId;
      }

      // 1. Update pokok & cicilan bulanan
      await conn.execute(
        `UPDATE finance_obligations
         SET total_amount = ?, monthly_installment = ?, tenor_months = COALESCE(?, tenor_months), status = ?
         WHERE id = ?`,
        [newTotalAmount, newMonthly, tenorMonths, nextStatus, obligationId]
      );

      // 2. Simpan riwayat top-up pokok
      await conn.execute(
        `INSERT INTO finance_obligation_topups
         (obligation_id, added_amount, tenor_months, prev_monthly_installment, new_monthly_installment, record_as_cash_in, topup_date, notes, finance_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          obligationId,
          addedAmount,
          tenorMonths,
          prevMonthly,
          newMonthly,
          recordAsCashIn ? 1 : 0,
          topupDate,
          notes || null,
          financeId,
        ]
      );

      await conn.commit();
      conn.release();

      return NextResponse.json({
        success: true,
        total_amount: newTotalAmount,
        monthly_installment: newMonthly,
        status: nextStatus,
        finance_id: financeId,
      });
    }

    await conn.rollback();
    conn.release();
    return NextResponse.json({ error: 'Aksi tidak didukung.' }, { status: 400 });
  } catch (err) {
    if (conn) {
      try { await conn.rollback(); } catch (_) {}
      conn.release();
    }
    console.error('Finance Planning Action Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
