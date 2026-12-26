import { query, execute } from '@/lib/db';
import { DEFAULT_FINANCE_CONFIG } from '@/lib/financePlanningCalc';

let planningTablesEnsured = false;

export async function ensureFinancePlanningTables() {
  if (planningTablesEnsured) return;

  // Pastikan finance_keuangan ada & punya kolom kategori
  await execute(`
    CREATE TABLE IF NOT EXISTS finance_keuangan (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tanggal DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      pengeluaran VARCHAR(255) DEFAULT NULL,
      harga DECIMAL(15,0) DEFAULT 0,
      pendapatan_kotor DECIMAL(15,0) DEFAULT 0,
      keterangan TEXT DEFAULT NULL,
      kategori VARCHAR(80) DEFAULT NULL,
      segmen ENUM('showroom','grosir') DEFAULT 'showroom',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  try {
    const colRows = await query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'finance_keuangan' AND COLUMN_NAME = 'kategori'`
    );
    if (colRows.length === 0) {
      await execute('ALTER TABLE finance_keuangan ADD COLUMN kategori VARCHAR(80) DEFAULT NULL AFTER keterangan');
    }
  } catch (_) {}

  // 1. Konfigurasi perencanaan (1 baris default, bisa diedit di UI)
  await execute(`
    CREATE TABLE IF NOT EXISTS finance_planning_config (
      id INT PRIMARY KEY DEFAULT 1,
      weeks_per_month INT NOT NULL DEFAULT 4,
      water_electric_monthly DECIMAL(15,0) NOT NULL DEFAULT 0,
      web_vps_monthly DECIMAL(15,0) NOT NULL DEFAULT 80000,
      pakan_weekly DECIMAL(15,0) NOT NULL DEFAULT 20000,
      tenaga_weekly DECIMAL(15,0) NOT NULL DEFAULT 50000,
      cadangan_tenaga_4bln_target DECIMAL(15,0) NOT NULL DEFAULT 100000,
      plastik_perlengkapan_monthly DECIMAL(15,0) NOT NULL DEFAULT 50000,
      target_aman_monthly DECIMAL(15,0) NOT NULL DEFAULT 1800000,
      rak_putih_qty INT NOT NULL DEFAULT 39,
      rak_putih_modal DECIMAL(15,0) NOT NULL DEFAULT 247000,
      rak_3m_qty INT NOT NULL DEFAULT 40,
      rak_3m_modal DECIMAL(15,0) NOT NULL DEFAULT 700000,
      potensi_omzet_non_kontes DECIMAL(15,0) NOT NULL DEFAULT 3280000,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const c = DEFAULT_FINANCE_CONFIG;
  await execute(
    `INSERT IGNORE INTO finance_planning_config
     (id, weeks_per_month, water_electric_monthly, web_vps_monthly, pakan_weekly, tenaga_weekly,
      cadangan_tenaga_4bln_target, plastik_perlengkapan_monthly, target_aman_monthly,
      rak_putih_qty, rak_putih_modal, rak_3m_qty, rak_3m_modal, potensi_omzet_non_kontes)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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

  // 2. Tabel Kewajiban Cicilan & Modal Sendiri (dipisah tegas lewat ENUM type)
  await execute(`
    CREATE TABLE IF NOT EXISTS finance_obligations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      type ENUM('CICILAN_UTANG', 'MODAL_SENDIRI') NOT NULL DEFAULT 'CICILAN_UTANG',
      total_amount DECIMAL(15,0) NOT NULL DEFAULT 0,
      paid_amount DECIMAL(15,0) NOT NULL DEFAULT 0,
      monthly_installment DECIMAL(15,0) NOT NULL DEFAULT 0,
      tenor_months INT DEFAULT NULL,
      due_date VARCHAR(40) DEFAULT NULL,
      status ENUM('ACTIVE', 'PAID') NOT NULL DEFAULT 'ACTIVE',
      notes TEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_fin_obl_type (type),
      INDEX idx_fin_obl_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 3. Riwayat Pembayaran Cicilan
  await execute(`
    CREATE TABLE IF NOT EXISTS finance_obligation_payments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      obligation_id INT NOT NULL,
      amount DECIMAL(15,0) NOT NULL DEFAULT 0,
      payment_date DATE NOT NULL,
      notes TEXT DEFAULT NULL,
      finance_id INT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_fin_pay_obl (obligation_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 4. Riwayat Top-up / Perubahan Pokok Cicilan
  await execute(`
    CREATE TABLE IF NOT EXISTS finance_obligation_topups (
      id INT AUTO_INCREMENT PRIMARY KEY,
      obligation_id INT NOT NULL,
      added_amount DECIMAL(15,0) NOT NULL DEFAULT 0,
      tenor_months INT DEFAULT NULL,
      prev_monthly_installment DECIMAL(15,0) NOT NULL DEFAULT 0,
      new_monthly_installment DECIMAL(15,0) NOT NULL DEFAULT 0,
      record_as_cash_in TINYINT(1) NOT NULL DEFAULT 0,
      topup_date DATE NOT NULL,
      notes TEXT DEFAULT NULL,
      finance_id INT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_fin_topup_obl (obligation_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Seed default Cicilan SPinjam (Rp 598.229/bulan x 12 bulan = Rp 7.178.748) jika tabel masih kosong
  const existingObl = await query('SELECT COUNT(*) as cnt FROM finance_obligations');
  if (Number(existingObl[0]?.cnt || 0) === 0) {
    await execute(
      `INSERT INTO finance_obligations
       (name, type, total_amount, paid_amount, monthly_installment, tenor_months, due_date, status, notes)
       VALUES ('Cicilan SPinjam', 'CICILAN_UTANG', 7178748, 0, 598229, 12, 'Tiap Tanggal 5', 'ACTIVE', 'Cicilan SPinjam Rp 598.229/bulan selama 12 bulan')`
    );
  } else {
    // Sinkronisasi otomatis jika seed default sebelumnya masih 6 bulan & belum ada pembayaran
    await execute(
      `UPDATE finance_obligations
       SET total_amount = 7178748, tenor_months = 12, notes = 'Cicilan SPinjam Rp 598.229/bulan selama 12 bulan'
       WHERE name = 'Cicilan SPinjam' AND total_amount = 3589374 AND paid_amount = 0 AND tenor_months = 6`
    );
  }

  planningTablesEnsured = true;
}
