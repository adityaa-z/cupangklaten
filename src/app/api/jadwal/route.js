import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { verifyAdminSession } from '@/lib/participantsDb';

export const dynamic = 'force-dynamic';

let scheduleTableEnsured = false;

async function ensureScheduleTable() {
  if (scheduleTableEnsured) return;
  await execute(`
    CREATE TABLE IF NOT EXISTS admin_schedule_checks (
      check_date DATE NOT NULL,
      task_key VARCHAR(60) NOT NULL,
      is_done TINYINT(1) NOT NULL DEFAULT 1,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (check_date, task_key),
      INDEX idx_sched_date (check_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  scheduleTableEnsured = true;
}

// GET /api/jadwal?month=YYYY-MM -> Ambil semua ceklis pada bulan tersebut
export async function GET(request) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureScheduleTable();

    const { searchParams } = new URL(request.url);
    const month = (searchParams.get('month') || '').trim();
    const validMonth = /^\d{4}-\d{2}$/.test(month)
      ? month
      : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }).slice(0, 7);

    const rows = await query(
      `SELECT DATE_FORMAT(check_date, '%Y-%m-%d') AS check_date, task_key, is_done
       FROM admin_schedule_checks
       WHERE check_date >= ? AND check_date <= LAST_DAY(?)`,
      [`${validMonth}-01`, `${validMonth}-01`]
    );

    const checks = {};
    for (const r of rows) {
      if (r.is_done) {
        checks[`${r.check_date}:${r.task_key}`] = true;
      }
    }

    return NextResponse.json(
      { month: validMonth, checks },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('Jadwal GET Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST /api/jadwal -> Toggle ceklis tugas pada tanggal tertentu
export async function POST(request) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await ensureScheduleTable();

    const body = await request.json();
    const check_date = String(body.check_date || '').slice(0, 10);
    const task_key = String(body.task_key || '').trim();
    const is_done = body.is_done ? 1 : 0;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(check_date) || !task_key) {
      return NextResponse.json({ error: 'Tanggal atau task_key tidak valid.' }, { status: 400 });
    }

    await execute(
      `INSERT INTO admin_schedule_checks (check_date, task_key, is_done)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE is_done = VALUES(is_done)`,
      [check_date, task_key, is_done]
    );

    return NextResponse.json({ success: true, check_date, task_key, is_done: !!is_done });
  } catch (err) {
    console.error('Jadwal POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
