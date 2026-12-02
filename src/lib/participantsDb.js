import crypto from 'crypto';
import { query, execute } from '@/lib/db';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';

const CLAIM_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 31 karakter aman (tanpa 0/O/1/I/L)

export function generateClaimCode() {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CLAIM_ALPHABET[bytes[i] % CLAIM_ALPHABET.length];
  }
  return `CK-${code}`;
}

let tablesEnsured = false;

export async function verifyAdminSession() {
  try {
    const session = await getServerSession(authOptions);
    return !!(session && session.user && session.user.email === 'zidanp13794@gmail.com');
  } catch {
    return false;
  }
}

export function normalizeWhatsapp(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

export async function ensureParticipantTables() {
  if (tablesEnsured) return;

  await execute(`
    CREATE TABLE IF NOT EXISTS participants (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT DEFAULT NULL,
      user_email VARCHAR(190) DEFAULT NULL,
      name VARCHAR(150) NOT NULL,
      social_username VARCHAR(120) DEFAULT NULL,
      instagram VARCHAR(120) DEFAULT NULL,
      tiktok VARCHAR(120) DEFAULT NULL,
      whatsapp VARCHAR(40) NOT NULL,
      whatsapp_normalized VARCHAR(40) NOT NULL,
      city VARCHAR(150) NOT NULL,
      interest_category VARCHAR(60) DEFAULT 'Keduanya',
      verification_status ENUM('pending', 'verified', 'rejected') DEFAULT 'pending',
      deposit_balance DECIMAL(15,0) NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_participants_wa (whatsapp_normalized),
      INDEX idx_participants_name (name),
      INDEX idx_participants_email (user_email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS participant_deposits (
      id INT AUTO_INCREMENT PRIMARY KEY,
      participant_id INT NOT NULL,
      type ENUM('topup', 'deduct', 'refund', 'forfeit') DEFAULT 'topup',
      amount DECIMAL(15,0) NOT NULL DEFAULT 0,
      balance_after DECIMAL(15,0) NOT NULL DEFAULT 0,
      notes TEXT DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_pdep_participant (participant_id)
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

  // Auto-migrate kolom tambahan secara aman jika tabel participants sudah ada sebelumnya
  const addColIfMissing = async (colName, colDef) => {
    try {
      const cols = await query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'participants' AND COLUMN_NAME = ?`,
        [colName]
      );
      if (cols.length === 0) {
        await execute(`ALTER TABLE participants ADD COLUMN ${colName} ${colDef}`);
      }
    } catch (_) {}
  };

  await addColIfMissing('user_id', 'INT DEFAULT NULL');
  await addColIfMissing('user_email', 'VARCHAR(190) DEFAULT NULL');
  await addColIfMissing('verification_status', "ENUM('pending', 'verified', 'rejected') DEFAULT 'pending'");
  await addColIfMissing('instagram', 'VARCHAR(120) DEFAULT NULL');
  await addColIfMissing('tiktok', 'VARCHAR(120) DEFAULT NULL');
  await addColIfMissing('deposit_balance', 'DECIMAL(15,0) NOT NULL DEFAULT 0');
  await addColIfMissing('claim_code', 'VARCHAR(20) DEFAULT NULL');
  await addColIfMissing('shipping_cost_per_kg', 'DECIMAL(15,0) NOT NULL DEFAULT 0');

  // Auto-migrate kolom tambahan pada participant_transactions
  try {
    const txCols = await query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'participant_transactions' AND COLUMN_NAME = 'fish_code'`
    );
    if (txCols.length === 0) {
      await execute('ALTER TABLE participant_transactions ADD COLUMN fish_code VARCHAR(120) DEFAULT NULL');
    }
  } catch (_) {}

  tablesEnsured = true;
}
