import { query, execute } from '@/lib/db';

let tablesEnsured = false;

export function normalizeWhatsapp(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

export function maskWhatsapp(raw) {
  const clean = String(raw || '').replace(/\D/g, '');
  if (clean.length <= 6) return clean;
  return `${clean.slice(0, 4)}****${clean.slice(-3)}`;
}

export async function ensureParticipantTables() {
  if (tablesEnsured) return;

  await execute(`
    CREATE TABLE IF NOT EXISTS participants (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      social_username VARCHAR(120) DEFAULT NULL,
      whatsapp VARCHAR(40) NOT NULL,
      whatsapp_normalized VARCHAR(40) NOT NULL,
      city VARCHAR(150) NOT NULL,
      interest_category ENUM('Lelang', 'Pembelian Reguler', 'Keduanya') DEFAULT 'Keduanya',
      verification_status ENUM('pending', 'verified', 'rejected') DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_participants_wa (whatsapp_normalized),
      INDEX idx_participants_name (name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS finance_keuangan (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tanggal DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      pengeluaran VARCHAR(255) DEFAULT NULL,
      harga DECIMAL(15,0) DEFAULT 0,
      pendapatan_kotor DECIMAL(15,0) DEFAULT 0,
      keterangan TEXT DEFAULT NULL,
      segmen ENUM('showroom','grosir') DEFAULT 'showroom',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS participant_transactions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      participant_id INT NOT NULL,
      transaction_type ENUM('Lelang', 'Pembelian Reguler') DEFAULT 'Lelang',
      qty INT NOT NULL DEFAULT 1,
      amount DECIMAL(15,0) NOT NULL DEFAULT 0,
      notes TEXT DEFAULT NULL,
      transaction_date DATE NOT NULL,
      finance_id INT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_ptx_participant (participant_id),
      INDEX idx_ptx_date (transaction_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Auto-migrate kolom verification_status jika tabel participants sudah ada sebelumnya
  try {
    const cols = await query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'participants' AND COLUMN_NAME = 'verification_status'`
    );
    if (cols.length === 0) {
      await execute(
        `ALTER TABLE participants ADD COLUMN verification_status ENUM('pending', 'verified', 'rejected') DEFAULT 'pending' AFTER interest_category`
      );
    }
  } catch (_) {}

  tablesEnsured = true;
}
