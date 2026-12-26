import { NextResponse } from 'next/server';
import { query, execute, getPool } from '@/lib/db';
import { verifyAdminSession } from '@/lib/participantsDb';
import { ensureFinancePlanningTables } from '@/lib/financePlanningDb';
import { normalizeConfig } from '@/lib/financePlanningCalc';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureFinancePlanningTables();

    const [cfgRows, obligations, payments, topups, keuanganAll] = await Promise.all([
      query('SELECT * FROM finance_planning_config WHERE id = 1 LIMIT 1'),
      query('SELECT * FROM finance_obligations ORDER BY FIELD(type, "CICILAN_UTANG", "MODAL_SENDIRI"), FIELD(status, "ACTIVE", "PAID"), id DESC'),
      query(
        `SELECT p.*, o.name AS obligation_name
         FROM finance_obligation_payments p
         JOIN finance_obligations o ON o.id = p.obligation_id
         ORDER BY p.payment_date DESC, p.id DESC
         LIMIT 60`
      ),
      query(
        `SELECT t.*, o.name AS obligation_name
         FROM finance_obligation_topups t
         JOIN finance_obligations o ON o.id = t.obligation_id
         ORDER BY t.topup_date DESC, t.id DESC
         LIMIT 60`
      ),
      query('SELECT * FROM finance_keuangan ORDER BY tanggal DESC, id DESC LIMIT 1000'),
    ]);

    const config = normalizeConfig(cfgRows[0] || {});

    return NextResponse.json({
      config,
      obligations: obligations.map((o) => ({
        ...o,
        total_amount: Number(o.total_amount || 0),
        paid_amount: Number(o.paid_amount || 0),
        monthly_installment: Number(o.monthly_installment || 0),
        tenor_months: o.tenor_months ? Number(o.tenor_months) : null,
      })),
      payments: payments.map((p) => ({
        ...p,
        amount: Number(p.amount || 0),
      })),
      topups: topups.map((t) => ({
        ...t,
        added_amount: Number(t.added_amount || 0),
        prev_monthly_installment: Number(t.prev_monthly_installment || 0),
        new_monthly_installment: Number(t.new_monthly_installment || 0),
        record_as_cash_in: !!t.record_as_cash_in,
      })),
      keuanganAll,
    });
  } catch (err) {
    console.error('Finance Planning GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// PUT /api/keuangan/planning -> Update konfigurasi beban wajib & acuan stok non-kontes
export async function PUT(request) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureFinancePlanningTables();

    const body = await request.json();
    const c = normalizeConfig(body || {});

    await execute(
      `UPDATE finance_planning_config
       SET weeks_per_month = ?, water_electric_monthly = ?, web_vps_monthly = ?,
           pakan_weekly = ?, tenaga_weekly = ?, cadangan_tenaga_4bln_target = ?,
           plastik_perlengkapan_monthly = ?, target_aman_monthly = ?,
           rak_putih_qty = ?, rak_putih_modal = ?, rak_3m_qty = ?, rak_3m_modal = ?,
           potensi_omzet_non_kontes = ?
       WHERE id = 1`,
      [
        c.weeks_per_month,
        c.water_electric_monthly,
        c.web_vps_monthly,
        c.pakan_weekly,
        c.tenaga_weekly,
        c.cadangan_tenaga_4bln_target,
        c.plastik_perlengkapan_monthly,
        c.target_aman_monthly,
        c.rak_putih_qty,
        c.rak_putih_modal,
        c.rak_3m_qty,
        c.rak_3m_modal,
        c.potensi_omzet_non_kontes,
      ]
    );

    return NextResponse.json({ success: true, config: c });
  } catch (err) {
    console.error('Finance Planning PUT Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/keuangan/planning -> Tambah kewajiban CICILAN_UTANG baru atau catat MODAL_SENDIRI (MODAL_MASUK)
export async function POST(request) {
  let conn;
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureFinancePlanningTables();

    const body = await request.json();
    const name = String(body.name || '').trim();
    const type = body.type === 'MODAL_SENDIRI' ? 'MODAL_SENDIRI' : 'CICILAN_UTANG';
    const total_amount = Math.round(Number(body.total_amount) || 0);
    const paid_amount = Math.max(0, Math.round(Number(body.paid_amount) || 0));
    const tenor_months = body.tenor_months ? Math.max(1, parseInt(body.tenor_months, 10) || 1) : null;
    const rawMonthly = Math.round(Number(body.monthly_installment) || 0);
    const monthly_installment =
      type === 'MODAL_SENDIRI'
        ? 0
        : rawMonthly > 0
          ? rawMonthly
          : tenor_months
            ? Math.round(total_amount / tenor_months)
            : 0;
    const due_date = String(body.due_date || '').trim() || null;
    const notes = String(body.notes || '').trim() || null;
    const record_as_cash_in = !!body.record_as_cash_in;
    const segmen = body.segmen === 'grosir' ? 'grosir' : 'showroom';
    const tanggal = String(body.tanggal || '').trim();

    if (!name || total_amount <= 0) {
      return NextResponse.json({ error: 'Nama dan nominal (> 0) wajib diisi.' }, { status: 400 });
    }
    if (type === 'CICILAN_UTANG' && monthly_installment <= 0) {
      return NextResponse.json(
        { error: 'Cicilan bulanan atau tenor bulan wajib diisi (> 0) untuk tipe CICILAN_UTANG.' },
        { status: 400 }
      );
    }

    const status = type === 'MODAL_SENDIRI' || paid_amount >= total_amount ? 'PAID' : 'ACTIVE';

    const pool = getPool();
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [ins] = await conn.execute(
      `INSERT INTO finance_obligations
       (name, type, total_amount, paid_amount, monthly_installment, tenor_months, due_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        type,
        total_amount,
        type === 'MODAL_SENDIRI' ? total_amount : paid_amount,
        monthly_installment,
        tenor_months,
        due_date,
        status,
        notes,
      ]
    );

    if (record_as_cash_in) {
      const now = new Date();
      const todayWIB = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      const tgl = !tanggal || tanggal === todayWIB ? now : new Date(`${tanggal}T12:00:00+07:00`);
      const tag = type === 'MODAL_SENDIRI' ? '[MODAL_MASUK]' : '[TOPUP_MODAL]';
      const desc = `${tag} ${name}${notes ? ` - ${notes}` : ''}`;
      await conn.execute(
        `INSERT INTO finance_keuangan (tanggal, pengeluaran, harga, pendapatan_kotor, keterangan, kategori, segmen)
         VALUES (?, NULL, 0, ?, ?, ?, ?)`,
        [tgl, total_amount, desc, type === 'MODAL_SENDIRI' ? 'Modal Sendiri' : 'Dana Utang', segmen]
      );
    }

    await conn.commit();
    conn.release();

    return NextResponse.json({ success: true, id: ins.insertId });
  } catch (err) {
    if (conn) {
      try { await conn.rollback(); } catch (_) {}
      conn.release();
    }
    console.error('Finance Planning POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureFinancePlanningTables();

    const body = await request.json();
    const id = Number(body.id);
    if (!id) return NextResponse.json({ error: 'ID tidak valid.' }, { status: 400 });

    const name = String(body.name || '').trim();
    const total_amount = Math.round(Number(body.total_amount) || 0);
    const paid_amount = Math.max(0, Math.round(Number(body.paid_amount) || 0));
    const monthly_installment = Math.max(0, Math.round(Number(body.monthly_installment) || 0));
    const tenor_months = body.tenor_months ? Math.max(1, parseInt(body.tenor_months, 10) || 1) : null;
    const due_date = String(body.due_date || '').trim() || null;
    const notes = String(body.notes || '').trim() || null;

    if (!name || total_amount <= 0) {
      return NextResponse.json({ error: 'Nama dan total pokok (> 0) wajib diisi.' }, { status: 400 });
    }

    const status = paid_amount >= total_amount ? 'PAID' : 'ACTIVE';
    await execute(
      `UPDATE finance_obligations
       SET name = ?, total_amount = ?, paid_amount = ?, monthly_installment = ?, tenor_months = ?, due_date = ?, status = ?, notes = ?
       WHERE id = ?`,
      [name, total_amount, paid_amount, monthly_installment, tenor_months, due_date, status, notes, id]
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Finance Planning PATCH Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureFinancePlanningTables();
    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get('id'));
    if (!id) return NextResponse.json({ error: 'ID tidak valid.' }, { status: 400 });

    await execute('DELETE FROM finance_obligation_payments WHERE obligation_id = ?', [id]);
    await execute('DELETE FROM finance_obligation_topups WHERE obligation_id = ?', [id]);
    await execute('DELETE FROM finance_obligations WHERE id = ?', [id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Finance Planning DELETE Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
