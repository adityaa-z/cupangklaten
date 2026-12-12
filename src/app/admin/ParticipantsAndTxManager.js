'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';

const formatRp = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

function getWibToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function getMonthStart() {
  return `${getWibToday().slice(0, 7)}-01`;
}

/* ─── Modal Tambah / Edit Peserta ─────────────────────────────────────────── */
function ParticipantFormModal({ open, initial, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: '',
    instagram: '',
    tiktok: '',
    whatsapp: '',
    city: '',
    shipping_cost_per_kg: '',
    verification_status: 'verified',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initial) {
      setForm({
        name: initial.name || '',
        instagram: initial.instagram || '',
        tiktok: initial.tiktok || '',
        whatsapp: initial.whatsapp || '',
        city: initial.city || '',
        shipping_cost_per_kg: initial.shipping_cost_per_kg ? String(initial.shipping_cost_per_kg) : '',
        verification_status: initial.verification_status || 'pending',
      });
    } else {
      setForm({
        name: '',
        instagram: '',
        tiktok: '',
        whatsapp: '',
        city: '',
        shipping_cost_per_kg: '',
        verification_status: 'verified',
      });
    }
  }, [open, initial]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = initial?.id ? { ...form, id: initial.id } : form;
      const res = await fetch('/api/admin/participants/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal menyimpan data peserta.');
        return;
      }
      onSaved(data.participant || payload);
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">{initial?.id ? 'Edit Peserta' : 'Daftar Peserta Baru'}</h3>
          <button type="button" className="btn-close" onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body">
          {error && (
            <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--adm-danger-bg)', color: 'var(--adm-danger)', fontSize: '12.5px', marginBottom: '12px' }}>
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label>Nama / Username Peserta *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: aditya_klaten"
                  required
                />
              </div>
              <div className="form-group">
                <label>Nomor WhatsApp *</label>
                <input
                  type="tel"
                  value={form.whatsapp}
                  onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                  placeholder="08xxxxxxxxxx"
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Username Instagram (IG)</label>
                <input
                  type="text"
                  value={form.instagram}
                  onChange={(e) => setForm({ ...form, instagram: e.target.value })}
                  placeholder="Contoh: @adit.tengil"
                />
              </div>
              <div className="form-group">
                <label>Username TikTok (TT)</label>
                <input
                  type="text"
                  value={form.tiktok}
                  onChange={(e) => setForm({ ...form, tiktok: e.target.value })}
                  placeholder="Contoh: @adit.tengil"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Alamat / Kota Domisili *</label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Contoh: Klaten"
                  required
                />
              </div>
              <div className="form-group">
                <label>Estimasi Ongkir / kg (Rp · Khusus Admin)</label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={form.shipping_cost_per_kg}
                  onChange={(e) => setForm({ ...form, shipping_cost_per_kg: e.target.value })}
                  placeholder="Contoh: 18000"
                />
              </div>
            </div>

            <div className="form-group">
              <label>Status Verifikasi</label>
              <select
                value={form.verification_status}
                onChange={(e) => setForm({ ...form, verification_status: e.target.value })}
              >
                <option value="verified">Terverifikasi</option>
                <option value="pending">Menunggu Verifikasi</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan Data Peserta'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ─── Modal Kelola Saldo Deposit (Tambah / Kurangi + Riwayat) ────────────── */
function DepositManagerModal({ participant, onClose, onSaved }) {
  const [type, setType] = useState('topup'); // 'topup' | 'deduct' | 'refund' | 'forfeit'
  const [amount, setAmount] = useState('10000');
  const [notes, setNotes] = useState('');
  const [autoVerify, setAutoVerify] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const [loadingHist, setLoadingHist] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!participant?.id) return;
    setLoadingHist(true);
    try {
      const res = await fetch(`/api/admin/participants/deposit?participant_id=${participant.id}`);
      if (res.ok) setHistory(await res.json());
    } catch (_) {}
    finally { setLoadingHist(false); }
  }, [participant]);

  useEffect(() => {
    if (!participant) return;
    setType('topup');
    setAmount('10000');
    setNotes('');
    setAutoVerify(true);
    setError('');
    loadHistory();
  }, [participant, loadHistory]);

  if (!participant) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/admin/participants/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participant_id: participant.id,
          type,
          amount: Number(amount),
          notes,
          auto_verify: autoVerify,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal memperbarui deposit.');
        return;
      }
      onSaved(
        type === 'topup'
          ? `Deposit +${formatRp(amount)} ditambahkan untuk ${participant.name}!`
          : `Deposit -${formatRp(amount)} dikurangi dari ${participant.name}.`
      );
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">Kelola Deposit · {participant.name}</h3>
          <button type="button" className="btn-close" onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body">
          <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--adm-bg-elevated)', border: '1px solid var(--adm-rule-strong)', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono), monospace', color: 'var(--adm-ink-muted)', textTransform: 'uppercase' }}>
                Saldo Deposit Saat Ini
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 700, fontFamily: 'var(--font-mono), monospace', color: 'var(--adm-ok)' }}>
                {formatRp(participant.deposit_balance || 0)}
              </div>
            </div>
            <span className={`status-badge ${(participant.deposit_balance || 0) >= 10000 ? 'status-tersedia' : 'status-terjual'}`}>
              {(participant.deposit_balance || 0) >= 10000 ? 'Deposit Aktif' : 'Di Bawah 10rb'}
            </span>
          </div>

          {error && (
            <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--adm-danger-bg)', color: 'var(--adm-danger)', fontSize: '12.5px', marginBottom: '12px' }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label>Jenis Perubahan *</label>
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="topup">+ Tambah Deposit (TF Masuk)</option>
                  <option value="deduct">- Potong Deposit (Dipakai Belanja)</option>
                  <option value="refund">- Refund (Kembalikan ke Peserta)</option>
                  <option value="forfeit">- Hangus (Bid &amp; Run)</option>
                </select>
              </div>
              <div className="form-group">
                <label>Nominal (Rp) *</label>
                <input
                  type="number"
                  min="1000"
                  step="1000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Catatan (Opsional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={type === 'topup' ? 'Contoh: TF QRIS 10rb via WA' : 'Contoh: Potong tagihan Plakat / Refund'}
              />
            </div>

            {type === 'topup' && (
              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  id="autoVerifyDeposit"
                  type="checkbox"
                  checked={autoVerify}
                  onChange={(e) => setAutoVerify(e.target.checked)}
                  style={{ width: 'auto' }}
                />
                <label htmlFor="autoVerifyDeposit" style={{ margin: 0, textTransform: 'none', letterSpacing: 0, fontSize: '12.5px', cursor: 'pointer' }}>
                  Otomatis ubah status peserta menjadi Terverifikasi (jika saldo ≥ Rp 10.000)
                </label>
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan...' : type === 'topup' ? '+ Tambah Saldo Deposit' : '- Kurangi Saldo Deposit'}
            </button>
          </form>

          {/* Riwayat Mutasi Deposit */}
          <div style={{ marginTop: '18px', borderTop: '1px solid var(--adm-rule)', paddingTop: '12px' }}>
            <div style={{ fontSize: '10.5px', fontFamily: 'var(--font-mono), monospace', color: 'var(--adm-ink-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>
              Riwayat Mutasi Deposit ({history.length})
            </div>
            {loadingHist ? (
              <div style={{ fontSize: '12px', color: 'var(--adm-ink-muted)' }}>Memuat riwayat...</div>
            ) : history.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--adm-ink-muted)' }}>Belum ada mutasi deposit.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                {history.map((h) => {
                  const isTopup = h.type === 'topup';
                  return (
                    <div
                      key={h.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '7px 10px',
                        borderRadius: '8px',
                        background: 'var(--adm-bg-elevated)',
                        fontSize: '12px',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{h.notes}</div>
                        <div style={{ fontSize: '10.5px', color: 'var(--adm-ink-muted)' }}>
                          {new Date(h.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono), monospace' }}>
                        <div style={{ fontWeight: 700, color: isTopup ? 'var(--adm-ok)' : 'var(--adm-danger)' }}>
                          {isTopup ? '+' : '-'}{formatRp(h.amount)}
                        </div>
                        <div style={{ fontSize: '10px', color: 'var(--adm-ink-muted)' }}>
                          Sisa: {formatRp(h.balance_after)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Modal Tagihan WA Otomatis (Khusus Admin · Live Lelang & Reguler) ───── */
function WaInvoiceModal({ target, onClose, onShippingSaved }) {
  // target: { id, name, whatsapp, whatsapp_normalized, city, shipping_cost_per_kg, deposit_balance, items?: [{ fish_code, qty, amount, notes }] }
  const [items, setItems] = useState([]);
  const [ongkirPerKg, setOngkirPerKg] = useState('0');
  const [autoPackWeight, setAutoPackWeight] = useState(true);
  const [weightKg, setWeightKg] = useState('1');
  const [packingCost, setPackingCost] = useState('5000');
  const [saveShipping, setSaveShipping] = useState(true);
  const [deductDeposit, setDeductDeposit] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savingShip, setSavingShip] = useState(false);

  useEffect(() => {
    if (!target) return;
    const initItems =
      Array.isArray(target.items) && target.items.length > 0
        ? target.items.map((it, idx) => ({
            id: idx + 1,
            fish_code: it.fish_code || it.notes || `Ikan #${idx + 1}`,
            qty: Number(it.qty || 1),
            amount: Number(it.amount || 0),
          }))
        : [{ id: 1, fish_code: '', qty: 1, amount: 0 }];
    const initFish = initItems.reduce((s, it) => s + (Number(it.qty) || 0), 0);
    const initKg = Math.max(1, Math.ceil(initFish / 4));
    setItems(initItems);
    setOngkirPerKg(String(Number(target.shipping_cost_per_kg || 0)));
    setAutoPackWeight(true);
    setWeightKg(String(initKg));
    setPackingCost(String(initKg * 5000));
    setSaveShipping(true);
    setDeductDeposit(false);
    setCopied(false);
  }, [target]);

  if (!target) return null;

  const totalFish = items.reduce((s, it) => s + (Number(it.qty) || 0), 0);
  const autoKg = Math.max(1, Math.ceil(totalFish / 4));
  const autoPacking = autoKg * 5000;
  const subtotalFish = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
  const kg = autoPackWeight ? autoKg : Math.max(0, Number(weightKg) || 0);
  // Ongkir TIDAK dikali otomatis: untuk 1 kg pakai tarif 1 kg tersimpan, untuk >1 kg admin isi manual sesuai aplikasi jasa kirim
  const totalOngkir = Math.max(0, Math.round(Number(ongkirPerKg) || 0));
  const packing = autoPackWeight ? autoPacking : Math.max(0, Number(packingCost) || 0);
  const availableDeposit = Number(target.deposit_balance || 0);
  const grossTotal = subtotalFish + totalOngkir + packing;
  const depositUsed = deductDeposit ? Math.min(availableDeposit, grossTotal) : 0;
  const grandTotal = Math.max(0, grossTotal - depositUsed);

  const itemLines = items
    .map((it, idx) => {
      const label = (it.fish_code || '').trim() || `Ikan #${idx + 1}`;
      return `${idx + 1}. Kode *${label}* (${Number(it.qty) || 1} ekor) : ${formatRp(it.amount)}`;
    })
    .join('\n');

  const waMessage = [
    `Halo kak *${target.name}* 👋`,
    `Berikut rincian totalan pesanan / lelang di *cans.betta x cupangklaten*:`,
    '',
    `*Rincian Ikan (${totalFish} ekor):*`,
    itemLines,
    '',
    `• Total Ikan : *${totalFish} ekor*`,
    `• Subtotal Ikan : *${formatRp(subtotalFish)}*`,
    `• Ongkir (${kg} kg) : *${formatRp(totalOngkir)}*`,
    `• Biaya Packing (${kg} kg) : *${formatRp(packing)}*`,
    ...(depositUsed > 0 ? [`• Potong Saldo Deposit : *-${formatRp(depositUsed)}*`] : []),
    '━━━━━━━━━━━━━━━━━━',
    `*TOTAL TAGIHAN : ${formatRp(grandTotal)}*`,
    '━━━━━━━━━━━━━━━━━━',
    '',
    `Alamat tujuan: ${target.city || '-'}`,
    `Mohon konfirmasi & kirim bukti transfer agar ikan segera kami siapkan untuk pengiriman. Terima kasih banyak kak! 🙏🐟`,
  ].join('\n');

  const waDigits = String(target.whatsapp_normalized || target.whatsapp || '').replace(/\D/g, '');
  const waHref = `https://wa.me/${waDigits.startsWith('0') ? '62' + waDigits.slice(1) : waDigits}?text=${encodeURIComponent(waMessage)}`;

  const persistShippingIfChanged = async () => {
    // Hanya simpan ke tarif 1 kg member jika berat saat ini 1 kg (agar ongkir 2kg/3kg tidak menimpa tarif 1kg)
    if (!saveShipping || !target.id || kg !== 1) return;
    if (totalOngkir === Number(target.shipping_cost_per_kg || 0)) return;
    setSavingShip(true);
    try {
      await fetch('/api/admin/participants/', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: target.id, action: 'update_shipping', shipping_cost_per_kg: totalOngkir }),
      });
      if (onShippingSaved) onShippingSaved(totalOngkir);
    } catch (_) {}
    finally { setSavingShip(false); }
  };

  const handleCopy = async () => {
    await persistShippingIfChanged();
    try {
      await navigator.clipboard.writeText(waMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {}
  };

  const handleSendWa = async () => {
    await persistShippingIfChanged();
    window.open(waHref, '_blank', 'noopener,noreferrer');
  };

  const updateItem = (idx, field, val) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)));
  };

  const addItem = () => {
    setItems((prev) => [...prev, { id: Date.now(), fish_code: '', qty: 1, amount: 0 }]);
  };

  const removeItem = (idx) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">
            <i className="fab fa-whatsapp" style={{ color: '#22c55e', marginRight: '8px' }} />
            Tagihan WA · {target.name}
          </h3>
          <button type="button" className="btn-close" onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body" style={{ maxHeight: '80vh', overflowY: 'auto' }}>
          <div style={{ fontSize: '12px', color: 'var(--adm-ink-muted)', marginBottom: '12px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <span><i className="fas fa-map-marker-alt" style={{ marginRight: '4px' }} />{target.city || '-'}</span>
            <span>·</span>
            <span><i className="fab fa-whatsapp" style={{ marginRight: '4px', color: 'var(--adm-ok)' }} />{target.whatsapp}</span>
            {availableDeposit > 0 && (
              <>
                <span>·</span>
                <span style={{ color: 'var(--adm-ok)', fontWeight: 600 }}>Deposit: {formatRp(availableDeposit)}</span>
              </>
            )}
          </div>

          {/* Daftar Ikan */}
          <div style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ margin: 0, fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--adm-ink-2)' }}>
                Daftar Ikan (Kode · Qty · Harga)
              </label>
              <button
                type="button"
                className="btn btn-outline"
                style={{ width: 'auto', padding: '4px 10px', fontSize: '11px' }}
                onClick={addItem}
              >
                + Tambah Baris Ikan
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {items.map((it, idx) => (
                <div key={it.id} style={{ display: 'grid', gridTemplateColumns: '1.4fr 0.6fr 1fr auto', gap: '6px', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={it.fish_code}
                    onChange={(e) => updateItem(idx, 'fish_code', e.target.value)}
                    placeholder="Kode Ikan (cth: PK-01)"
                    style={{ padding: '7px 9px', borderRadius: '7px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-surface)', color: 'var(--adm-ink)', fontSize: '12.5px' }}
                  />
                  <input
                    type="number"
                    min="1"
                    value={it.qty}
                    onChange={(e) => updateItem(idx, 'qty', e.target.value)}
                    placeholder="Qty"
                    style={{ padding: '7px 9px', borderRadius: '7px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-surface)', color: 'var(--adm-ink)', fontSize: '12.5px' }}
                  />
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={it.amount}
                    onChange={(e) => updateItem(idx, 'amount', e.target.value)}
                    placeholder="Harga (Rp)"
                    style={{ padding: '7px 9px', borderRadius: '7px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-surface)', color: 'var(--adm-ink)', fontSize: '12.5px' }}
                  />
                  <button
                    type="button"
                    className="btn-icon delete"
                    onClick={() => removeItem(idx)}
                    disabled={items.length <= 1}
                    title="Hapus baris"
                    style={{ opacity: items.length <= 1 ? 0.35 : 1 }}
                  >
                    <i className="fas fa-times" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Ongkir, Berat, Packing */}
          <div className="form-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div className="form-group">
              <label>{kg > 1 ? `Total Ongkir ${kg} kg (Rp)` : 'Ongkir 1 kg (Rp)'}</label>
              <input
                type="number"
                min="0"
                step="1000"
                value={ongkirPerKg}
                onChange={(e) => setOngkirPerKg(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Berat (kg)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={autoPackWeight ? String(autoKg) : weightKg}
                onChange={(e) => {
                  if (autoPackWeight) {
                    setAutoPackWeight(false);
                    setPackingCost(String(autoPacking));
                  }
                  setWeightKg(e.target.value);
                }}
              />
            </div>
            <div className="form-group">
              <label>Biaya Packing (Rp)</label>
              <input
                type="number"
                min="0"
                step="1000"
                value={autoPackWeight ? String(autoPacking) : packingCost}
                onChange={(e) => {
                  if (autoPackWeight) {
                    setAutoPackWeight(false);
                    setWeightKg(String(autoKg));
                  }
                  setPackingCost(e.target.value);
                }}
              />
            </div>
          </div>

          {kg > 1 && (
            <div style={{ padding: '8px 10px', borderRadius: '8px', background: 'rgba(251, 191, 36, 0.12)', border: '1px solid rgba(251, 191, 36, 0.35)', color: 'var(--adm-warn)', fontSize: '11.5px', marginBottom: '10px' }}>
              <i className="fas fa-info-circle" style={{ marginRight: '6px' }} />
              Berat <strong>{kg} kg</strong> (&gt; 1 kg): ongkir tidak dikali otomatis. Silakan cek tarif {kg} kg di aplikasi jasa kirim lalu masukkan totalnya di kolom <strong>Total Ongkir {kg} kg</strong> (tarif 1 kg tersimpan member tetap aman).
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '12px', fontSize: '12px' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', margin: 0 }}>
              <input
                type="checkbox"
                checked={autoPackWeight}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoPackWeight(next);
                  if (next) {
                    setWeightKg(String(autoKg));
                    setPackingCost(String(autoPacking));
                  }
                }}
                style={{ width: 'auto' }}
              />
              <span>Auto Berat &amp; Packing (1–4 ekor = 1kg/5rb, 5–8 = 2kg/10rb, 9–12 = 3kg/15rb)</span>
            </label>
            {kg === 1 && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', margin: 0 }}>
                <input
                  type="checkbox"
                  checked={saveShipping}
                  onChange={(e) => setSaveShipping(e.target.checked)}
                  style={{ width: 'auto' }}
                />
                <span>Simpan tarif ongkir 1 kg ini ke data {target.name}</span>
              </label>
            )}
            {availableDeposit > 0 && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', margin: 0 }}>
                <input
                  type="checkbox"
                  checked={deductDeposit}
                  onChange={(e) => setDeductDeposit(e.target.checked)}
                  style={{ width: 'auto' }}
                />
                <span>Potong Saldo Deposit ({formatRp(availableDeposit)})</span>
              </label>
            )}
          </div>

          {/* Ringkasan Total */}
          <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--adm-bg-elevated)', border: '1px solid var(--adm-rule-strong)', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ fontSize: '12px', color: 'var(--adm-ink-2)' }}>
              Total: <strong>{totalFish} ekor</strong> · Ikan {formatRp(subtotalFish)} + Ongkir {formatRp(totalOngkir)} + Packing {formatRp(packing)}
              {depositUsed > 0 ? ` - Deposit ${formatRp(depositUsed)}` : ''}
            </div>
            <div style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '1.2rem', fontWeight: 800, color: 'var(--adm-ok)' }}>
              {formatRp(grandTotal)}
            </div>
          </div>

          {/* Live Preview Pesan WA */}
          <div style={{ marginBottom: '14px' }}>
            <label style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--adm-ink-muted)', display: 'block', marginBottom: '5px' }}>
              Preview Pesan WhatsApp
            </label>
            <pre
              style={{
                margin: 0,
                padding: '10px 12px',
                borderRadius: '8px',
                background: 'var(--adm-surface)',
                border: '1px solid var(--adm-rule)',
                color: 'var(--adm-ink-2)',
                fontSize: '11.5px',
                lineHeight: 1.55,
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit',
                maxHeight: '190px',
                overflowY: 'auto',
              }}
            >
              {waMessage}
            </pre>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ flex: '1 1 140px' }}
              onClick={handleCopy}
              disabled={savingShip}
            >
              <i className={copied ? 'fas fa-check' : 'fas fa-copy'} />
              <span>{copied ? 'Tersalin!' : 'Salin Teks'}</span>
            </button>
            <button
              type="button"
              className="btn"
              style={{ flex: '2 1 200px', background: '#16a34a', color: '#ffffff', border: 'none' }}
              onClick={handleSendWa}
              disabled={savingShip}
            >
              <i className="fab fa-whatsapp" style={{ fontSize: '15px' }} />
              <span>{savingShip ? 'Menyimpan...' : 'Kirim Tagihan ke WA Member'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Modal Catat Transaksi Harian (Searchable Autocomplete + Quick Add) ──── */
export function QuickTransactionModal({
  open,
  participants,
  preselectedParticipant,
  onClose,
  onSaved,
  onParticipantCreated,
}) {
  const [searchText, setSearchText] = useState('');
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [txType, setTxType] = useState('Lelang');
  const [fishCode, setFishCode] = useState('');
  const [qty, setQty] = useState(1);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [txDate, setTxDate] = useState(() => getWibToday());
  const [segmen, setSegmen] = useState('showroom');
  const [useDeposit, setUseDeposit] = useState(false);
  const [depositDeduct, setDepositDeduct] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Inline quick register participant modal
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setTxType('Lelang');
    setFishCode('');
    setQty(1);
    setAmount('');
    setNotes('');
    setTxDate(getWibToday());
    setSegmen('showroom');
    setUseDeposit(false);
    setDepositDeduct('');
    setDropdownOpen(false);
    if (preselectedParticipant) {
      setSelectedParticipant(preselectedParticipant);
      setSearchText(`${preselectedParticipant.name} (${preselectedParticipant.whatsapp})`);
    } else {
      setSelectedParticipant(null);
      setSearchText('');
    }
  }, [open, preselectedParticipant]);

  const filteredParticipants = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return participants.slice(0, 12);
    return participants
      .filter((p) => {
        return (
          (p.name || '').toLowerCase().includes(q) ||
          (p.social_username || '').toLowerCase().includes(q) ||
          (p.whatsapp || '').toLowerCase().includes(q) ||
          (p.city || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [participants, searchText]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedParticipant?.id) {
      setError('Silakan pilih peserta dari daftar pencarian atau klik "+ Daftar Peserta Baru".');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setError('Total nominal pembelian wajib lebih dari 0.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/admin/transactions/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participant_id: selectedParticipant.id,
          transaction_type: txType,
          fish_code: fishCode,
          qty: Number(qty) || 1,
          amount: Number(amount),
          notes,
          transaction_date: txDate,
          segmen,
          use_deposit_amount: useDeposit ? Number(depositDeduct || 0) : 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal mencatat transaksi.');
        return;
      }
      onSaved();
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-container" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h3 className="modal-title">Catat Transaksi Harian</h3>
            <button type="button" className="btn-close" onClick={onClose}>&times;</button>
          </div>
          <div className="modal-body">
            {error && (
              <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--adm-danger-bg)', color: 'var(--adm-danger)', fontSize: '12.5px', marginBottom: '12px' }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              {/* Searchable Autocomplete Peserta + Quick Add */}
              <div className="form-group" style={{ position: 'relative' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ margin: 0 }}>Pilih Peserta / Pembeli *</label>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '4px 10px', fontSize: '11px' }}
                    onClick={() => setShowQuickAdd(true)}
                  >
                    <i className="fas fa-user-plus" /> + Daftar Peserta Baru
                  </button>
                </div>

                <input
                  type="text"
                  value={searchText}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setSelectedParticipant(null);
                    setDropdownOpen(true);
                  }}
                  placeholder="Ketik nama, username, atau nomor WA peserta..."
                  autoComplete="off"
                />

                {selectedParticipant && (
                  <div style={{ marginTop: '6px', padding: '7px 10px', borderRadius: '7px', background: 'var(--adm-ok-bg)', color: 'var(--adm-ok)', fontSize: '12px', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>
                      <i className="fas fa-check-circle" style={{ marginRight: '6px' }} />
                      {selectedParticipant.name} · {selectedParticipant.whatsapp} ({selectedParticipant.city})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedParticipant(null);
                        setSearchText('');
                        setDropdownOpen(true);
                      }}
                      style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '12px' }}
                    >
                      Ganti
                    </button>
                  </div>
                )}

                {dropdownOpen && !selectedParticipant && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 40,
                      marginTop: '4px',
                      maxHeight: '210px',
                      overflowY: 'auto',
                      background: 'var(--adm-surface)',
                      border: '1px solid var(--adm-rule-strong)',
                      borderRadius: '10px',
                      boxShadow: 'var(--adm-shadow)',
                    }}
                  >
                    {filteredParticipants.length === 0 ? (
                      <div style={{ padding: '12px', fontSize: '12.5px', color: 'var(--adm-ink-muted)', textAlign: 'center' }}>
                        Peserta tidak ditemukan. Klik <strong>&ldquo;+ Daftar Peserta Baru&rdquo;</strong> di kanan atas.
                      </div>
                    ) : (
                      filteredParticipants.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedParticipant(p);
                            setSearchText(`${p.name} (${p.whatsapp})`);
                            setDropdownOpen(false);
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '10px 12px',
                            background: 'transparent',
                            border: 'none',
                            borderBottom: '1px solid var(--adm-rule)',
                            color: 'var(--adm-ink)',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '13px' }}>{p.name}</div>
                            <div style={{ fontSize: '11px', color: 'var(--adm-ink-muted)' }}>
                              {p.whatsapp} {p.social_username ? `· ${p.social_username}` : ''} · {p.city}
                            </div>
                          </div>
                          <span className="status-badge status-tersedia" style={{ fontSize: '9.5px' }}>
                            {p.interest_category}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Jenis Transaksi *</label>
                  <select value={txType} onChange={(e) => setTxType(e.target.value)}>
                    <option value="Lelang">Lelang</option>
                    <option value="Pembelian Reguler">Pembelian Reguler</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Tanggal Transaksi *</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row" style={{ gridTemplateColumns: '1fr 0.7fr 1fr' }}>
                <div className="form-group">
                  <label>Kode Ikan / Lot (Live)</label>
                  <input
                    type="text"
                    placeholder="Contoh: PK-01 / Lot 5"
                    value={fishCode}
                    onChange={(e) => setFishCode(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Jumlah (Ekor) *</label>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Harga Ikan (Rp) *</label>
                  <input
                    type="number"
                    min="1000"
                    step="500"
                    placeholder="Contoh: 150000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Catatan Singkat (Jenis Ikan / Kode Rak)</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Plakat Koi Rak B2"
                  />
                </div>
                <div className="form-group">
                  <label>Masuk ke Keuangan Segmen</label>
                  <select value={segmen} onChange={(e) => setSegmen(e.target.value)}>
                    <option value="showroom">Showroom (Otomatis Pemasukan)</option>
                    <option value="grosir">Grosir (Otomatis Pemasukan)</option>
                  </select>
                </div>
              </div>

              {selectedParticipant && Number(selectedParticipant.deposit_balance || 0) > 0 && (
                <div style={{ padding: '10px 12px', borderRadius: '9px', background: 'var(--adm-bg-elevated)', border: '1px solid var(--adm-rule-strong)', marginBottom: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: useDeposit ? '8px' : 0 }}>
                    <input
                      type="checkbox"
                      checked={useDeposit}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setUseDeposit(checked);
                        if (checked) {
                          const maxUse = Math.min(
                            Number(selectedParticipant.deposit_balance || 0),
                            Number(amount || selectedParticipant.deposit_balance || 0)
                          );
                          setDepositDeduct(String(maxUse));
                        }
                      }}
                      style={{ width: 'auto' }}
                    />
                    <span style={{ fontSize: '12.5px', fontWeight: 600 }}>
                      Potong dari Saldo Deposit (Tersedia: <strong style={{ color: 'var(--adm-ok)' }}>{formatRp(selectedParticipant.deposit_balance)}</strong>)
                    </span>
                  </label>
                  {useDeposit && (
                    <input
                      type="number"
                      min="1000"
                      max={selectedParticipant.deposit_balance}
                      value={depositDeduct}
                      onChange={(e) => setDepositDeduct(e.target.value)}
                      placeholder="Nominal deposit yang dipotong"
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-surface)', color: 'var(--adm-ink)', fontSize: '13px' }}
                    />
                  )}
                </div>
              )}

              <div style={{ fontSize: '11.5px', color: 'var(--adm-ink-muted)', marginBottom: '14px' }}>
                <i className="fas fa-link" style={{ marginRight: '5px' }} />
                Transaksi ini otomatis menambah total belanja peserta, peringkat Top Spender, dan tercatat sebagai pemasukan di modul Keuangan.
              </div>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                <i className="fas fa-save" />
                <span>{saving ? 'Menyimpan Transaksi...' : 'Simpan Transaksi'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Inline Quick Register Modal */}
      <ParticipantFormModal
        open={showQuickAdd}
        initial={null}
        onClose={() => setShowQuickAdd(false)}
        onSaved={(newParticipant) => {
          setShowQuickAdd(false);
          onParticipantCreated();
          if (newParticipant?.id) {
            setSelectedParticipant(newParticipant);
            setSearchText(`${newParticipant.name} (${newParticipant.whatsapp})`);
            setDropdownOpen(false);
          }
        }}
      />
    </>
  );
}

/* ─── TAB: PESERTA LELANG & PEMBELI ───────────────────────────────────────── */
export function PesertaAdminTab({ participants, onRefresh, onToast, onOpenQuickTx }) {
  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'verified' | 'rejected'
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [depositTarget, setDepositTarget] = useState(null);
  const [invoiceTarget, setInvoiceTarget] = useState(null);

  const pendingCount = useMemo(
    () => participants.filter((p) => (p.verification_status || 'pending') === 'pending').length,
    [participants]
  );

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return participants.filter((p) => {
      const st = p.verification_status || 'pending';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.instagram || '').toLowerCase().includes(q) ||
        (p.tiktok || '').toLowerCase().includes(q) ||
        (p.social_username || '').toLowerCase().includes(q) ||
        (p.whatsapp || '').toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q)
      );
    });
  }, [participants, searchQ, statusFilter]);

  const handleVerifyStatus = async (id, nextStatus) => {
    const res = await fetch('/api/admin/participants/', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, verification_status: nextStatus }),
    });
    if (res.ok) {
      onToast(
        nextStatus === 'verified'
          ? 'Peserta berhasil diverifikasi!'
          : nextStatus === 'rejected'
            ? 'Pendaftaran peserta ditolak.'
            : 'Status diubah ke Menunggu Verifikasi.'
      );
      onRefresh();
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Hapus data peserta ini?')) return;
    const res = await fetch(`/api/admin/participants/?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      onToast('Peserta berhasil dihapus.');
      onRefresh();
    }
  };

  const handleClaimAction = async (p, action) => {
    if (action === 'unlink_google') {
      if (!confirm(`Putuskan tautan akun Google dari "${p.name}" dan buat Kode Klaim baru?`)) return;
    }
    const res = await fetch('/api/admin/participants/', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: p.id, action }),
    });
    if (res.ok) {
      const data = await res.json();
      onToast(
        action === 'unlink_google'
          ? `Tautan Google diputus. Kode Klaim baru: ${data.claim_code}`
          : `Kode Klaim baru dibuat: ${data.claim_code}`
      );
      onRefresh();
    }
  };

  return (
    <div className="tab-view">
      <div className="dashboard-controls">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', flex: 1 }}>
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Cek status / cari Nama, Username, WA, atau Kota..."
            style={{
              minWidth: '240px',
              flex: '1 1 260px',
              maxWidth: '400px',
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid var(--adm-rule-strong)',
              background: 'var(--adm-surface)',
              color: 'var(--adm-ink)',
              fontSize: '13px',
            }}
          />
          {searchQ.trim() && (
            <span
              className={`status-badge ${filtered.length > 0 ? 'status-tersedia' : 'status-terjual'}`}
            >
              {filtered.length > 0 ? `Sudah Terdaftar (${filtered.length})` : 'Belum Terdaftar'}
            </span>
          )}
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: 'auto' }}
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <i className="fas fa-user-plus" /> + Daftar Peserta Baru
        </button>
      </div>

      {/* Filter Status Verifikasi */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px' }}>
        {[
          { id: 'all', label: `Semua (${participants.length})` },
          { id: 'pending', label: `Menunggu Verifikasi (${pendingCount})` },
          { id: 'verified', label: 'Terverifikasi' },
          { id: 'rejected', label: 'Ditolak' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            className={`btn ${statusFilter === f.id ? 'btn-primary' : 'btn-outline'}`}
            style={{ width: 'auto', padding: '6px 12px', fontSize: '12px' }}
            onClick={() => setStatusFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Username</th>
              <th>IG &amp; TikTok</th>
              <th>WhatsApp</th>
              <th>Domisili</th>
              <th>Verifikasi</th>
              <th>Saldo Deposit</th>
              <th>Total Belanja</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--adm-ink-muted)' }}>
                  {searchQ.trim()
                    ? `Username/WA "${searchQ}" belum terdaftar. Klik "+ Daftar Peserta Baru" untuk mendaftarkannya.`
                    : 'Belum ada data peserta pada filter ini.'}
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const st = p.verification_status || 'pending';
                const igHandle = (p.instagram || '').replace(/^@/, '');
                const ttHandle = (p.tiktok || '').replace(/^@/, '');
                return (
                  <tr key={p.id}>
                    <td data-label="Username">
                      <div style={{ fontWeight: 700 }}>{p.name}</div>
                      {p.user_email ? (
                        <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '10.5px', color: 'var(--adm-ok)', fontWeight: 600 }} title={p.user_email}>
                            <i className="fab fa-google" style={{ marginRight: '4px' }} />
                            Terhubung Google
                          </span>
                          <button
                            type="button"
                            onClick={() => handleClaimAction(p, 'unlink_google')}
                            style={{ padding: '1px 6px', fontSize: '10px', borderRadius: '4px', border: '1px solid var(--adm-rule-strong)', background: 'transparent', color: 'var(--adm-ink-muted)', cursor: 'pointer' }}
                            title="Putuskan tautan Google & buat Kode Klaim baru"
                          >
                            Putus
                          </button>
                        </div>
                      ) : p.claim_code ? (
                        <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                          <span style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10.5px', padding: '1px 6px', borderRadius: '4px', background: 'rgba(251, 191, 36, 0.14)', color: 'var(--adm-warn)', fontWeight: 700 }}>
                            {p.claim_code}
                          </span>
                          <a
                            href={`https://wa.me/${p.whatsapp_normalized || p.whatsapp}?text=${encodeURIComponent(
                              `Halo kak ${p.name}, akun Anggota Member cans.betta x cupangklaten Anda sudah didaftarkan Admin.\n\nUntuk menghubungkan akun Google & melihat saldo deposit/transaksi Anda:\n1. Buka https://www.cupangklaten.my.id/daftar-peserta\n2. Login dengan Google\n3. Pilih menu "Hubungkan Akun via Kode Klaim"\n4. Masukkan No. WA Anda & Kode Klaim rahasia ini:\n\nKode Klaim: ${p.claim_code}\n\n(Kode ini rahasia & hanya bisa dipakai 1 kali)`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ padding: '2px 7px', fontSize: '10px', borderRadius: '4px', background: '#16a34a', color: '#ffffff', textDecoration: 'none', fontWeight: 600 }}
                            title="Kirim Kode Klaim ke WA pemilik akun"
                          >
                            <i className="fab fa-whatsapp" style={{ marginRight: '3px' }} />Kirim Kode
                          </a>
                          <button
                            type="button"
                            onClick={() => handleClaimAction(p, 'regenerate_claim_code')}
                            style={{ padding: '1px 5px', fontSize: '10px', borderRadius: '4px', border: '1px solid var(--adm-rule-strong)', background: 'transparent', color: 'var(--adm-ink-muted)', cursor: 'pointer' }}
                            title="Buat ulang Kode Klaim baru"
                          >
                            <i className="fas fa-sync-alt" />
                          </button>
                        </div>
                      ) : (
                        <div style={{ marginTop: '4px' }}>
                          <button
                            type="button"
                            onClick={() => handleClaimAction(p, 'regenerate_claim_code')}
                            style={{ padding: '2px 7px', fontSize: '10px', borderRadius: '4px', border: '1px solid var(--adm-rule-strong)', background: 'transparent', color: 'var(--adm-warn)', cursor: 'pointer', fontWeight: 600 }}
                          >
                            <i className="fas fa-key" style={{ marginRight: '4px' }} />Buat Kode Klaim
                          </button>
                        </div>
                      )}
                    </td>
                    <td data-label="IG & TikTok" style={{ fontSize: '12px' }}>
                      {igHandle || ttHandle ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          {igHandle && (
                            <a
                              href={`https://www.instagram.com/${igHandle}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--adm-ink-2)', textDecoration: 'none' }}
                            >
                              <i className="fab fa-instagram" style={{ marginRight: '5px' }} />@{igHandle}
                            </a>
                          )}
                          {ttHandle && (
                            <a
                              href={`https://www.tiktok.com/@${ttHandle}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--adm-ink-2)', textDecoration: 'none' }}
                            >
                              <i className="fab fa-tiktok" style={{ marginRight: '5px' }} />@{ttHandle}
                            </a>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: 'var(--adm-ink-muted)' }}>{p.social_username || '-'}</span>
                      )}
                    </td>
                    <td data-label="WhatsApp" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '12px' }}>
                      <a
                        href={`https://wa.me/${p.whatsapp_normalized || p.whatsapp}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: 'var(--adm-ok)', textDecoration: 'none' }}
                      >
                        <i className="fab fa-whatsapp" style={{ marginRight: '5px' }} />
                        {p.whatsapp}
                      </a>
                    </td>
                    <td data-label="Domisili">
                      <div>{p.city}</div>
                      <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono), monospace', color: p.shipping_cost_per_kg > 0 ? 'var(--adm-ok)' : 'var(--adm-ink-muted)', marginTop: '2px' }}>
                        {p.shipping_cost_per_kg > 0
                          ? `Ongkir: ${formatRp(p.shipping_cost_per_kg)}/kg`
                          : 'Ongkir belum diisi'}
                      </div>
                    </td>
                    <td data-label="Verifikasi">
                      {st === 'verified' ? (
                        <span className="status-badge status-tersedia">
                          <i className="fas fa-check-circle" style={{ marginRight: '5px' }} />
                          Terverifikasi
                        </span>
                      ) : st === 'rejected' ? (
                        <span className="status-badge status-terjual">
                          <i className="fas fa-times-circle" style={{ marginRight: '5px' }} />
                          Ditolak
                        </span>
                      ) : (
                        <span
                          className="status-badge"
                          style={{ background: 'rgba(251, 191, 36, 0.16)', color: 'var(--adm-warn)' }}
                        >
                          <i className="fas fa-clock" style={{ marginRight: '5px' }} />
                          Menunggu
                        </span>
                      )}
                    </td>
                    <td data-label="Saldo Deposit">
                      <div style={{ fontFamily: 'var(--font-mono), monospace', fontWeight: 700, color: (p.deposit_balance || 0) >= 10000 ? 'var(--adm-ok)' : 'var(--adm-ink-muted)' }}>
                        {formatRp(p.deposit_balance || 0)}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDepositTarget(p)}
                        style={{ marginTop: '3px', padding: '2px 7px', borderRadius: '5px', border: '1px solid var(--adm-rule-strong)', background: 'transparent', color: 'var(--adm-ink-2)', fontSize: '10.5px', fontWeight: 600, cursor: 'pointer' }}
                      >
                        <i className="fas fa-wallet" style={{ marginRight: '4px' }} />Kelola
                      </button>
                    </td>
                    <td data-label="Total Belanja">
                      <div style={{ fontFamily: 'var(--font-mono), monospace', fontWeight: 700 }}>
                        {formatRp(p.total_spent)}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--adm-ink-muted)' }}>
                        {p.total_fish} ekor · {p.total_tx} transaksi
                      </div>
                    </td>
                    <td data-label="Aksi" className="action-btns">
                      {st !== 'verified' && (
                        <button
                          type="button"
                          className="btn-icon"
                          title="Verifikasi Peserta Ini"
                          onClick={() => handleVerifyStatus(p.id, 'verified')}
                          style={{ color: 'var(--adm-ok)', borderColor: 'rgba(52, 211, 153, 0.4)' }}
                        >
                          <i className="fas fa-check" />
                        </button>
                      )}
                      {st !== 'rejected' && (
                        <button
                          type="button"
                          className="btn-icon"
                          title="Tolak Pendaftaran"
                          onClick={() => handleVerifyStatus(p.id, 'rejected')}
                          style={{ color: 'var(--adm-warn)' }}
                        >
                          <i className="fas fa-ban" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-icon"
                        title="Buat & Kirim Tagihan WA"
                        onClick={() => setInvoiceTarget(p)}
                        style={{ color: '#22c55e', borderColor: 'rgba(34, 197, 94, 0.4)' }}
                      >
                        <i className="fab fa-whatsapp" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        title="Catat Transaksi Pembelian"
                        onClick={() => onOpenQuickTx(p)}
                        style={{ color: 'var(--adm-ok)' }}
                      >
                        <i className="fas fa-plus" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        title="Edit Peserta"
                        onClick={() => {
                          setEditing(p);
                          setModalOpen(true);
                        }}
                      >
                        <i className="fas fa-edit" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon delete"
                        title="Hapus Peserta"
                        onClick={() => handleDelete(p.id)}
                      >
                        <i className="fas fa-trash" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ParticipantFormModal
        open={modalOpen}
        initial={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          onToast('Data peserta berhasil disimpan!');
          onRefresh();
        }}
      />

      <DepositManagerModal
        participant={depositTarget}
        onClose={() => setDepositTarget(null)}
        onSaved={(msg) => {
          setDepositTarget(null);
          onToast(msg);
          onRefresh();
        }}
      />

      <WaInvoiceModal
        target={invoiceTarget}
        onClose={() => setInvoiceTarget(null)}
        onShippingSaved={() => {
          onToast('Estimasi ongkir/kg disimpan ke data member!');
          onRefresh();
        }}
      />
    </div>
  );
}

/* ─── TAB: TRANSAKSI HARIAN PESERTA ───────────────────────────────────────── */
export function TransaksiAdminTab({ onOpenQuickTx, refreshTrigger, onAfterDelete, onToast }) {
  const [preset, setPreset] = useState('today');
  const [startDate, setStartDate] = useState(() => getWibToday());
  const [endDate, setEndDate] = useState(() => getWibToday());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [invoiceTarget, setInvoiceTarget] = useState(null);

  const loadTx = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const res = await fetch(`/api/admin/transactions/?${params.toString()}`);
      if (res.ok) setRows(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadTx();
  }, [loadTx, refreshTrigger]);

  const applyPreset = (key) => {
    const today = getWibToday();
    setPreset(key);
    if (key === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (key === 'month') {
      setStartDate(getMonthStart());
      setEndDate(today);
    } else {
      setStartDate('');
      setEndDate('');
    }
  };

  const handleDeleteTx = async (id) => {
    if (!confirm('Hapus transaksi ini? Pemasukan terkait di modul Keuangan juga akan ikut dihapus.')) return;
    const res = await fetch(`/api/admin/transactions/?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      onToast('Transaksi dihapus & Keuangan disinkronkan.');
      loadTx();
      onAfterDelete();
    }
  };

  const totalAmount = rows.reduce((s, r) => s + r.amount, 0);
  const totalFish = rows.reduce((s, r) => s + r.qty, 0);

  // Kelompokkan transaksi per member agar selesai live lelang tinggal 1 klik Kirim Tagihan WA!
  const groupedByMember = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      if (!map.has(r.participant_id)) {
        map.set(r.participant_id, {
          id: r.participant_id,
          name: r.participant_name,
          whatsapp: r.whatsapp,
          whatsapp_normalized: r.whatsapp_normalized,
          city: r.city,
          shipping_cost_per_kg: Number(r.shipping_cost_per_kg || 0),
          deposit_balance: Number(r.deposit_balance || 0),
          total_fish: 0,
          total_amount: 0,
          items: [],
        });
      }
      const g = map.get(r.participant_id);
      g.total_fish += Number(r.qty || 0);
      g.total_amount += Number(r.amount || 0);
      g.items.push({
        fish_code: r.fish_code || r.notes || r.transaction_type,
        qty: Number(r.qty || 1),
        amount: Number(r.amount || 0),
        notes: r.notes || '',
      });
    }
    return Array.from(map.values()).sort((a, b) => b.total_amount - a.total_amount);
  }, [rows]);

  return (
    <div className="tab-view">
      <div className="dashboard-controls">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          {[
            { id: 'today', label: 'Hari Ini' },
            { id: 'month', label: 'Bulan Ini' },
            { id: 'all', label: 'Semua' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn ${preset === p.id ? 'btn-primary' : 'btn-outline'}`}
              style={{ width: 'auto', padding: '7px 12px', fontSize: '12px' }}
              onClick={() => applyPreset(p.id)}
            >
              {p.label}
            </button>
          ))}

          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPreset('custom');
              setStartDate(e.target.value);
            }}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-surface)', color: 'var(--adm-ink)', fontSize: '12px' }}
          />
          <span style={{ color: 'var(--adm-ink-muted)', fontSize: '12px' }}>s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPreset('custom');
              setEndDate(e.target.value);
            }}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-surface)', color: 'var(--adm-ink)', fontSize: '12px' }}
          />
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: 'auto' }}
          onClick={() => onOpenQuickTx(null)}
        >
          <i className="fas fa-plus" /> Catat Transaksi Harian
        </button>
      </div>

      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '14px', fontSize: '12.5px', fontFamily: 'var(--font-mono), monospace', color: 'var(--adm-ink-2)' }}>
        <span>Total Transaksi: <strong style={{ color: 'var(--adm-ink)' }}>{rows.length}</strong></span>
        <span>·</span>
        <span>Total Ikan: <strong style={{ color: 'var(--adm-ink)' }}>{totalFish} ekor</strong></span>
        <span>·</span>
        <span>Total Nominal: <strong style={{ color: 'var(--adm-ok)' }}>{formatRp(totalAmount)}</strong></span>
      </div>

      {/* Rekap Tagihan Live per Member (Khusus Admin) */}
      {groupedByMember.length > 0 && (
        <div
          style={{
            marginBottom: '18px',
            padding: '14px',
            borderRadius: '12px',
            background: 'var(--adm-surface)',
            border: '1px solid var(--adm-rule-strong)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '13.5px', color: 'var(--adm-ink)' }}>
                <i className="fab fa-whatsapp" style={{ color: '#22c55e', marginRight: '7px' }} />
                Rekap Tagihan Live / Periode Ini ({groupedByMember.length} Pembeli)
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--adm-ink-muted)' }}>
                Selesai live lelang? Klik <strong>Tagihan WA</strong> pada tiap pembeli untuk kirim rincian otomatis (kode ikan, harga, ongkir/kg, &amp; packing).
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '10px' }}>
            {groupedByMember.map((g) => (
              <div
                key={g.id}
                style={{
                  padding: '11px 12px',
                  borderRadius: '10px',
                  background: 'var(--adm-bg-elevated)',
                  border: '1px solid var(--adm-rule)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <strong style={{ fontSize: '13px', color: 'var(--adm-ink)' }}>{g.name}</strong>
                    <span style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '12.5px', fontWeight: 700, color: 'var(--adm-ok)' }}>
                      {formatRp(g.total_amount)}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--adm-ink-muted)', marginTop: '2px' }}>
                    {g.total_fish} ekor · {g.city || '-'} · Ongkir: {g.shipping_cost_per_kg > 0 ? `${formatRp(g.shipping_cost_per_kg)}/kg` : 'belum diisi'}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                    {g.items.map((it, idx) => (
                      <span
                        key={idx}
                        style={{
                          fontSize: '10px',
                          fontFamily: 'var(--font-mono), monospace',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: 'var(--adm-surface)',
                          border: '1px solid var(--adm-rule)',
                          color: 'var(--adm-ink-2)',
                        }}
                      >
                        {it.fish_code} ({it.qty})
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn"
                  style={{ width: '100%', padding: '7px 10px', fontSize: '12px', background: '#16a34a', color: '#ffffff', border: 'none' }}
                  onClick={() => setInvoiceTarget(g)}
                >
                  <i className="fab fa-whatsapp" />
                  <span>Kirim Tagihan WA</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Peserta / Pembeli</th>
              <th>Jenis &amp; Kode Ikan</th>
              <th>Qty</th>
              <th>Nominal</th>
              <th>Catatan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--adm-ink-muted)' }}>
                  Memuat riwayat transaksi...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--adm-ink-muted)' }}>
                  Belum ada transaksi harian pada periode ini.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Tanggal" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '12px', whiteSpace: 'nowrap' }}>
                    {new Date(r.transaction_date).toLocaleDateString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>
                  <td data-label="Peserta">
                    <div style={{ fontWeight: 700 }}>{r.participant_name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--adm-ink-muted)' }}>
                      {r.whatsapp} {r.social_username ? `· ${r.social_username}` : ''}
                    </div>
                  </td>
                  <td data-label="Jenis & Kode">
                    <span className="status-badge status-tersedia">{r.transaction_type}</span>
                    {r.fish_code && (
                      <div style={{ marginTop: '4px', fontFamily: 'var(--font-mono), monospace', fontSize: '11.5px', fontWeight: 700, color: 'var(--adm-ink)' }}>
                        Kode: {r.fish_code}
                      </div>
                    )}
                  </td>
                  <td data-label="Qty" style={{ fontFamily: 'var(--font-mono), monospace', fontWeight: 700 }}>
                    {r.qty} ekor
                  </td>
                  <td data-label="Nominal" style={{ fontFamily: 'var(--font-mono), monospace', fontWeight: 700, color: 'var(--adm-ok)' }}>
                    {formatRp(r.amount)}
                  </td>
                  <td data-label="Catatan" style={{ fontSize: '12.5px', color: 'var(--adm-ink-2)' }}>
                    {r.notes || '-'}
                  </td>
                  <td data-label="Aksi" className="action-btns">
                    <button
                      type="button"
                      className="btn-icon delete"
                      title="Hapus Transaksi"
                      onClick={() => handleDeleteTx(r.id)}
                    >
                      <i className="fas fa-trash" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <WaInvoiceModal
        target={invoiceTarget}
        onClose={() => setInvoiceTarget(null)}
        onShippingSaved={() => {
          onToast('Estimasi ongkir/kg disimpan ke data member!');
          loadTx();
          onAfterDelete();
        }}
      />
    </div>
  );
}
