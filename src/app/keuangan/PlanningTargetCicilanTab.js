'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  DEFAULT_FINANCE_CONFIG,
  EXPENSE_CATEGORIES,
  formatRp,
  computePlanningMetrics,
  simulateTopupImpact,
  simulateNewLoanImpact,
  computeDailyJarSplit,
  computeWeeklyClosing,
  computeMonthlyRecap,
} from '@/lib/financePlanningCalc';

const getTodayWib = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
const getDaysAgoWib = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
};
const getCurrentMonthWib = () => getTodayWib().slice(0, 7);

function ProgressBar({ label, sublabel, currentText, targetText, pct, color = '#10b981' }) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
        <div>
          <strong style={{ fontSize: '0.88rem', color: 'var(--text-dark)' }}>{label}</strong>
          {sublabel && <span style={{ fontSize: '0.75rem', color: '#94a3b8', marginLeft: '6px' }}>{sublabel}</span>}
        </div>
        <span style={{ fontSize: '0.8rem', fontWeight: 700, color }}>
          {currentText} / {targetText} ({clamped}%)
        </span>
      </div>
      <div style={{ width: '100%', height: '10px', borderRadius: '999px', background: 'rgba(148,163,184,0.18)', overflow: 'hidden' }}>
        <div
          style={{
            width: `${clamped}%`,
            height: '100%',
            borderRadius: '999px',
            background: color,
            transition: 'width 0.35s ease',
          }}
        />
      </div>
    </div>
  );
}

export default function PlanningTargetCicilanTab({ onFinanceMutated, onToast }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [config, setConfig] = useState(DEFAULT_FINANCE_CONFIG);
  const [obligations, setObligations] = useState([]);
  const [payments, setPayments] = useState([]);
  const [topups, setTopups] = useState([]);
  const [keuanganAll, setKeuanganAll] = useState([]);

  // Hybrid filter states
  const [weekStart, setWeekStart] = useState(() => getDaysAgoWib(6));
  const [weekEnd, setWeekEnd] = useState(() => getTodayWib());
  const [recapMonth, setRecapMonth] = useState(() => getCurrentMonthWib());

  // Editable Config Panel
  const [editConfigOpen, setEditConfigOpen] = useState(false);
  const [configDraft, setConfigDraft] = useState(DEFAULT_FINANCE_CONFIG);
  const [savingConfig, setSavingConfig] = useState(false);

  // Modals
  const [payModal, setPayModal] = useState(null); // obligation
  const [payForm, setPayForm] = useState({ amount: '', payment_date: getTodayWib(), notes: '', segmen: 'showroom' });

  const [topupModal, setTopupModal] = useState(null); // obligation (CICILAN_UTANG only)
  const [topupForm, setTopupForm] = useState({
    added_amount: '',
    tenor_months: '6',
    manual_monthly_installment: '',
    record_as_cash_in: true,
    topup_date: getTodayWib(),
    notes: '',
    segmen: 'showroom',
  });

  const [newOblModal, setNewOblModal] = useState(null); // 'CICILAN_UTANG' | 'MODAL_SENDIRI' | null
  const [editingObl, setEditingObl] = useState(null);
  const [newOblForm, setNewOblForm] = useState({
    name: '',
    total_amount: '',
    paid_amount: '0',
    monthly_installment: '',
    tenor_months: '12',
    due_date: '',
    notes: '',
    record_as_cash_in: true,
    tanggal: getTodayWib(),
    segmen: 'showroom',
  });

  const [submitting, setSubmitting] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Simulasi Tambah Pinjaman Baru (tertutup otomatis bila sudah punya >= 2 cicilan aktif agar tidak dobel hitung)
  const [simOpen, setSimOpen] = useState(false);
  const [loanSim, setLoanSim] = useState({
    receivedAmount: '',
    monthlyInstallment: '',
    tenorMonths: '12',
  });
  const [guideFundAmount, setGuideFundAmount] = useState('1990000');

  // Pembagi Toples / Amplop Pemasukan Harian + Saldo Fisik Toples (disimpan di localStorage agar sinkron dengan toples asli)
  const [dailyJarInput, setDailyJarInput] = useState('100000');
  const [jarBalances, setJarBalances] = useState({});
  const [jarPulseKey, setJarPulseKey] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('ck_toples_balances_v1');
      if (saved) setJarBalances(JSON.parse(saved));
    } catch (_) {}
  }, []);

  const updateJarBalances = (updater, pulse = null) => {
    setJarBalances((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try { localStorage.setItem('ck_toples_balances_v1', JSON.stringify(next)); } catch (_) {}
      return next;
    });
    if (pulse) {
      setJarPulseKey(pulse);
      setTimeout(() => setJarPulseKey(null), 900);
    }
  };

  const handlePourDailyIntoJars = () => {
    if (!dailyJarSplit?.income) return;
    updateJarBalances((prev) => {
      const next = { ...prev };
      if (monthly.bebanWajibPct >= 100) {
        next.kulak = (Number(next.kulak) || 0) + dailyJarSplit.kulakAmount;
        next.laba = (Number(next.laba) || 0) + dailyJarSplit.netForObligations;
      } else {
        for (const j of dailyJarSplit.jars) {
          next[j.key] = (Number(next[j.key]) || 0) + j.amount;
        }
      }
      return next;
    }, 'ALL');
    onToast(`Berhasil menuang ${formatRp(dailyJarSplit.income)} ke toples virtual!`);
  };

  // Checklist eksekusi 30 hari (disimpan di localStorage agar tidak hilang saat refresh)
  const [execChecks, setExecChecks] = useState({});
  useEffect(() => {
    try {
      const saved = localStorage.getItem('ck_finance_exec_checks_v1');
      if (saved) setExecChecks(JSON.parse(saved));
    } catch (_) {}
  }, []);

  const toggleExecCheck = (key) => {
    setExecChecks((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try { localStorage.setItem('ck_finance_exec_checks_v1', JSON.stringify(next)); } catch (_) {}
      return next;
    });
  };

  const loadPlanning = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/keuangan/planning/', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat data perencanaan.');
      setConfig(data.config || DEFAULT_FINANCE_CONFIG);
      setConfigDraft(data.config || DEFAULT_FINANCE_CONFIG);
      setObligations(data.obligations || []);
      setPayments(data.payments || []);
      setTopups(data.topups || []);
      setKeuanganAll(data.keuanganAll || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlanning();
  }, [loadPlanning]);

  const metrics = useMemo(() => computePlanningMetrics(config, obligations), [config, obligations]);
  const weekly = useMemo(
    () => computeWeeklyClosing(keuanganAll, weekStart, weekEnd, metrics),
    [keuanganAll, weekStart, weekEnd, metrics]
  );
  const monthly = useMemo(
    () => computeMonthlyRecap(keuanganAll, recapMonth, metrics),
    [keuanganAll, recapMonth, metrics]
  );

  const topupPreview = useMemo(() => {
    if (!topupModal) return null;
    return simulateTopupImpact({
      obligation: topupModal,
      addedAmount: topupForm.added_amount,
      tenorMonths: topupForm.tenor_months,
      manualMonthlyInstallment: topupForm.manual_monthly_installment,
      currentMetrics: metrics,
    });
  }, [topupModal, topupForm, metrics]);

  const loanSimResult = useMemo(
    () =>
      simulateNewLoanImpact({
        receivedAmount: loanSim.receivedAmount,
        monthlyInstallment: loanSim.monthlyInstallment,
        tenorMonths: loanSim.tenorMonths,
        currentMetrics: metrics,
      }),
    [loanSim, metrics]
  );

  const todayOmzet = useMemo(() => {
    const today = getTodayWib();
    return computeWeeklyClosing(keuanganAll, today, today, metrics).omzet;
  }, [keuanganAll, metrics]);

  const dailyJarSplit = useMemo(
    () => computeDailyJarSplit(dailyJarInput, metrics),
    [dailyJarInput, metrics]
  );

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await fetch('/api/keuangan/planning/', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(configDraft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan konfigurasi.');
      setConfig(data.config);
      setEditConfigOpen(false);
      onToast('Konfigurasi perencanaan & target berhasil diperbarui!');
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!payModal) return;
    const amt = Number(payForm.amount);
    if (!amt || amt <= 0) return onToast('Nominal pembayaran harus lebih dari Rp 0.', 'error');
    setSubmitting(true);
    try {
      const res = await fetch('/api/keuangan/planning/actions/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'pay',
          obligation_id: payModal.id,
          amount: amt,
          payment_date: payForm.payment_date,
          notes: payForm.notes,
          segmen: payForm.segmen,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mencatat pembayaran cicilan.');
      onToast(
        data.status === 'PAID'
          ? `Cicilan "${payModal.name}" LUNAS! Pengeluaran kategori Bayar Cicilan tercatat otomatis.`
          : `Pembayaran ${formatRp(amt)} tersimpan & tercatat di pengeluaran kas.`
      );
      setPayModal(null);
      await loadPlanning();
      if (onFinanceMutated) onFinanceMutated();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTopupSubmit = async (e) => {
    e.preventDefault();
    if (!topupModal) return;
    const add = Number(topupForm.added_amount);
    if (!add || add <= 0) return onToast('Nominal top-up pokok harus lebih dari Rp 0.', 'error');
    setSubmitting(true);
    try {
      const res = await fetch('/api/keuangan/planning/actions/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'topup',
          obligation_id: topupModal.id,
          added_amount: add,
          tenor_months: topupForm.tenor_months ? Number(topupForm.tenor_months) : null,
          manual_monthly_installment: topupForm.manual_monthly_installment,
          record_as_cash_in: topupForm.record_as_cash_in,
          topup_date: topupForm.topup_date,
          notes: topupForm.notes,
          segmen: topupForm.segmen,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal melakukan top-up pokok.');
      onToast(`Top-up +${formatRp(add)} berhasil! Beban wajib & BEP otomatis dihitung ulang.`);
      setTopupModal(null);
      await loadPlanning();
      if (onFinanceMutated) onFinanceMutated();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateObligation = async (e) => {
    e.preventDefault();
    const total = Number(newOblForm.total_amount);
    if (!newOblForm.name.trim() || !total || total <= 0) {
      return onToast('Nama dan nominal (> 0) wajib diisi.', 'error');
    }
    setSubmitting(true);
    try {
      const isEdit = !!editingObl;
      const res = await fetch('/api/keuangan/planning/', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { id: editingObl.id } : {}),
          ...newOblForm,
          type: newOblModal,
          total_amount: total,
          paid_amount: Number(newOblForm.paid_amount || 0),
          monthly_installment: newOblModal === 'MODAL_SENDIRI' ? 0 : Number(newOblForm.monthly_installment || 0),
          tenor_months: newOblModal === 'MODAL_SENDIRI' ? null : Number(newOblForm.tenor_months || 0) || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan data.');
      onToast(
        isEdit
          ? `Data "${newOblForm.name}" berhasil diperbarui.`
          : newOblModal === 'MODAL_SENDIRI'
            ? `Modal Sendiri "${newOblForm.name}" tercatat (tidak menambah BEP utang).`
            : `Cicilan utang "${newOblForm.name}" ditambahkan ke beban wajib & BEP.`
      );
      setNewOblModal(null);
      setEditingObl(null);
      await loadPlanning();
      if (onFinanceMutated) onFinanceMutated();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteObligation = async (obl) => {
    if (!confirm(`Hapus catatan "${obl.name}" beserta riwayat pembayarannya?`)) return;
    try {
      const res = await fetch(`/api/keuangan/planning/?id=${obl.id}`, { method: 'DELETE' });
      if (res.ok) {
        onToast(`"${obl.name}" dihapus.`);
        await loadPlanning();
      }
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <div className="form-panel" style={{ textAlign: 'center', padding: '3rem 1rem', color: '#94a3b8' }}>
        <i className="fas fa-spinner fa-spin" style={{ marginRight: '8px' }} />
        Memuat modul Perencanaan, Target &amp; Cicilan...
      </div>
    );
  }

  if (error) {
    return (
      <div className="form-panel" style={{ borderColor: '#ef4444', color: '#ef4444' }}>
        <strong>Gagal memuat data:</strong> {error}{' '}
        <button type="button" onClick={loadPlanning} style={{ marginLeft: '10px', textDecoration: 'underline', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}>
          Coba Lagi
        </button>
      </div>
    );
  }

  const debtItems = obligations.filter((o) => o.type === 'CICILAN_UTANG');
  const ownModalItems = obligations.filter((o) => o.type === 'MODAL_SENDIRI');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* ─── 1. RINGKASAN POSISI HYBRID (MOBILE-FRIENDLY) ─────────────────── */}
      <section className="finance-stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <div className="finance-card">
          <span className="card-label">Total Beban Wajib / Bln</span>
          <h2 className="card-value" style={{ fontSize: '1.45rem', color: '#ef4444' }}>
            {formatRp(metrics.breakdown.totalBebanWajib)}
          </h2>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
            Cicilan aktif: {formatRp(metrics.breakdown.activeCicilanMonthly)} · HPP {metrics.stockBenchmark.hppPercent}%
          </div>
        </div>
        <div className="finance-card">
          <span className="card-label">BEP Omzet (Bln / Mgg)</span>
          <h2 className="card-value" style={{ fontSize: '1.45rem', color: '#f59e0b' }}>
            {formatRp(metrics.targets.bep.monthly)}
          </h2>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
            Mingguan: <strong>{formatRp(metrics.targets.bep.weekly)}</strong> (~{metrics.targets.bep.perWeek} ekor/mgg)
          </div>
        </div>
        <div className="finance-card">
          <span className="card-label">Tutup Kas Mingguan</span>
          <h2 className="card-value" style={{ fontSize: '1.45rem', color: weekly.setoranTabunganWajib >= 0 ? '#10b981' : '#ef4444' }}>
            {formatRp(weekly.omzet)}
          </h2>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
            Setoran wajib: <strong>{formatRp(weekly.setoranTabunganWajib)}</strong> ({weekly.bepProgressPct}% BEP)
          </div>
        </div>
        <div className="finance-card">
          <span className="card-label">Rekap Bulanan ({recapMonth})</span>
          <h2 className="card-value" style={{ fontSize: '1.45rem', color: monthly.sisaUangBersih >= 0 ? '#10b981' : '#ef4444' }}>
            {formatRp(monthly.sisaUangBersih)}
          </h2>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
            Beban wajib terpenuhi: <strong>{monthly.bebanWajibPct}%</strong> · Sisa utang: {formatRp(metrics.debtSummary.totalDebtRemaining)}
          </div>
        </div>
      </section>

      {/* ─── 2. KALKULATOR TARGET OMZET, KONVERSI EKOR & KONFIGURASI ───────── */}
      <section className="form-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <h3 className="panel-title" style={{ marginBottom: '4px', borderBottom: 'none', paddingBottom: 0 }}>
              <i className="fas fa-bullseye" style={{ color: '#D4AF37' }} /> Kalkulator Target Omzet &amp; BEP (Stok Non-Kontes)
            </h3>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#94a3b8' }}>
              Acuan {metrics.stockBenchmark.totalStokNonKontes} ekor (Rak Putih {config.rak_putih_qty} + Rak 3m {config.rak_3m_qty}) · Modal {formatRp(metrics.stockBenchmark.totalModalNonKontes)} · Rasio HPP {metrics.stockBenchmark.hppPercent}% · Rata-rata jual {formatRp(metrics.stockBenchmark.avgPricePerFish)}/ekor
            </p>
          </div>
          <button
            type="button"
            className="btn-home"
            onClick={() => {
              setConfigDraft(config);
              setEditConfigOpen((v) => !v);
            }}
          >
            <i className="fas fa-sliders-h" /> {editConfigOpen ? 'Tutup Konfigurasi' : 'Edit Asumsi & Beban Wajib'}
          </button>
        </div>

        {/* Form Edit Konfigurasi Default */}
        {editConfigOpen && (
          <form
            onSubmit={handleSaveConfig}
            style={{
              padding: '1rem',
              borderRadius: '12px',
              background: 'var(--bg-light)',
              border: '1px solid var(--border-color)',
              marginBottom: '1.25rem',
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.75rem', color: '#D4AF37' }}>
              Konfigurasi Beban Wajib &amp; Acuan Stok (1 Bulan = {configDraft.weeks_per_month} Minggu)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem' }}>
              {[
                { key: 'weeks_per_month', label: 'Minggu per Bulan' },
                { key: 'water_electric_monthly', label: 'Air & Listrik / Bln (Rp)' },
                { key: 'web_vps_monthly', label: 'Web / VPS / Domain / Bln (Rp)' },
                { key: 'pakan_weekly', label: 'Pakan Mingguan (Rp)' },
                { key: 'tenaga_weekly', label: 'Tenaga Mingguan (Rp)' },
                { key: 'cadangan_tenaga_4bln_target', label: 'Cadangan Tenaga 4-Bln (Rp)' },
                { key: 'plastik_perlengkapan_monthly', label: 'Plastik & Perlengkapan / Bln (Rp)' },
                { key: 'target_aman_monthly', label: 'Target Aman + Buffer / Bln (Rp)' },
                { key: 'rak_putih_qty', label: 'Rak Putih (Ekor)' },
                { key: 'rak_putih_modal', label: 'Modal Maks Rak Putih (Rp)' },
                { key: 'rak_3m_qty', label: 'Rak 3 Meter (Ekor)' },
                { key: 'rak_3m_modal', label: 'Modal Maks Rak 3m (Rp)' },
                { key: 'potensi_omzet_non_kontes', label: 'Potensi Omzet Non-Kontes (Rp)' },
              ].map((f) => (
                <div key={f.key} className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: '0.74rem' }}>{f.label}</label>
                  <input
                    className="form-control"
                    type="number"
                    min="0"
                    value={configDraft[f.key]}
                    onChange={(e) => setConfigDraft({ ...configDraft, [f.key]: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </div>
              ))}
            </div>
            <div style={{ marginTop: '0.9rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn-home" onClick={() => setEditConfigOpen(false)}>Batal</button>
              <button type="submit" className="btn-submit" style={{ width: 'auto', padding: '0.55rem 1.2rem' }} disabled={savingConfig}>
                <i className="fas fa-save" /> {savingConfig ? 'Menyimpan...' : 'Simpan Konfigurasi'}
              </button>
            </div>
          </form>
        )}

        {/* 3 Kartu Target */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
          {[
            {
              title: '1. Titik Impas (BEP Wajib)',
              color: '#f59e0b',
              bg: 'rgba(245, 158, 11, 0.08)',
              border: 'rgba(245, 158, 11, 0.35)',
              desc: 'Beban wajib / (1 - rasio HPP)',
              data: metrics.targets.bep,
            },
            {
              title: '2. Target Aman + Buffer',
              color: '#38bdf8',
              bg: 'rgba(56, 189, 248, 0.08)',
              border: 'rgba(56, 189, 248, 0.35)',
              desc: 'Lunas wajib + ruang aman kas',
              data: metrics.targets.safe,
            },
            {
              title: '3. Target Ideal (100% Non-Kontes)',
              color: '#10b981',
              bg: 'rgba(16, 185, 129, 0.08)',
              border: 'rgba(16, 185, 129, 0.35)',
              desc: `Seluruh ${metrics.stockBenchmark.totalStokNonKontes} ekor terjual`,
              data: metrics.targets.ideal,
            },
          ].map((t) => (
            <div key={t.title} style={{ padding: '1rem', borderRadius: '12px', background: t.bg, border: `1px solid ${t.border}` }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: t.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {t.title}
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, margin: '6px 0 2px', color: 'var(--text-dark)' }}>
                {formatRp(t.data.monthly)} <span style={{ fontSize: '0.78rem', fontWeight: 500, color: '#94a3b8' }}>/ bln</span>
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: t.color }}>
                {formatRp(t.data.weekly)} / minggu
              </div>
              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid rgba(148,163,184,0.2)', fontSize: '0.8rem', color: 'var(--text-dark)' }}>
                Est. <strong>~{t.data.perWeek} ekor/mgg</strong> (~{t.data.perDay} ekor/hari)
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>{t.desc}</div>
            </div>
          ))}
        </div>

        {/* Rincian Beban Wajib & Catatan Bonus Terpisah */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
          <div style={{ padding: '0.9rem 1rem', borderRadius: '12px', background: 'var(--bg-light)', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-dark)' }}>
              Rincian Beban Wajib Bulanan (Sebelum Kulak Restock)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', rowGap: '5px', fontSize: '0.8rem', color: '#94a3b8' }}>
              <span>Cicilan Utang Aktif ({metrics.debtSummary.activeCount} item)</span>
              <strong style={{ color: 'var(--text-dark)' }}>{formatRp(metrics.breakdown.activeCicilanMonthly)}</strong>
              <span>Web / VPS / Domain</span>
              <strong style={{ color: 'var(--text-dark)' }}>{formatRp(metrics.breakdown.webVpsMonthly)}</strong>
              <span>Pakan ({formatRp(config.pakan_weekly)} × {config.weeks_per_month} mgg)</span>
              <strong style={{ color: 'var(--text-dark)' }}>{formatRp(metrics.breakdown.pakanMonthly)}</strong>
              <span>Tenaga Kerja ({formatRp(config.tenaga_weekly)} × {config.weeks_per_month} mgg)</span>
              <strong style={{ color: 'var(--text-dark)' }}>{formatRp(metrics.breakdown.tenagaMonthly)}</strong>
              <span>Cadangan Tenaga 4-Bulanan (2 org, {formatRp(config.cadangan_tenaga_4bln_target)}/4 bln)</span>
              <strong style={{ color: 'var(--text-dark)' }}>{formatRp(metrics.breakdown.cadanganTenagaMonthly)}</strong>
              <span>Plastik &amp; Perlengkapan</span>
              <strong style={{ color: 'var(--text-dark)' }}>{formatRp(metrics.breakdown.plastikMonthly)}</strong>
              <span>Air &amp; Listrik</span>
              <strong style={{ color: 'var(--text-dark)' }}>{formatRp(metrics.breakdown.waterElectricMonthly)}</strong>
              <span style={{ paddingTop: '6px', borderTop: '1px solid var(--border-color)', fontWeight: 700, color: 'var(--text-dark)' }}>TOTAL BEBAN WAJIB</span>
              <strong style={{ paddingTop: '6px', borderTop: '1px solid var(--border-color)', color: '#ef4444' }}>{formatRp(metrics.breakdown.totalBebanWajib)}</strong>
            </div>
          </div>

          <div style={{ padding: '0.9rem 1rem', borderRadius: '12px', background: 'rgba(212, 175, 55, 0.08)', border: '1px dashed rgba(212, 175, 55, 0.45)' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.5rem', color: '#D4AF37' }}>
              <i className="fas fa-star" style={{ marginRight: '6px' }} /> Catatan Bonus Terpisah (Tidak Masuk Target Wajib)
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.8rem', lineHeight: 1.65, color: 'var(--text-dark)' }}>
              <li><strong>Rak Hitam Pertadex (12 ekor Kelas Kontes):</strong> Margin tinggi / kolektor — dicatat sebagai bonus laba &amp; percepatan lunas cicilan.</li>
              <li><strong>Area Kandang (Kolaman / Partaian):</strong> Hasil grosir / partaian dipisahkan agar target harian tetap realistis di 79 ekor stok non-kontes.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* ─── 2B. PEMBAGI TOPLES / AMPLOP PEMASUKAN HARIAN ─────────────────── */}
      <section className="form-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.9rem' }}>
          <div>
            <h3 className="panel-title" style={{ marginBottom: '3px', borderBottom: 'none', paddingBottom: 0 }}>
              <i className="fas fa-piggy-bank" style={{ color: '#10b981', marginRight: '6px' }} />
              Pembagi Toples / Amplop Pemasukan Harian
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
              Masukkan uang penjualan yang masuk hari ini → langsung kelihatan berapa rupiah yang masuk ke masing-masing toples (Kulak, SPinjam, Tenaga, Pakan, VPS, Plastik).
            </p>
          </div>
          {todayOmzet > 0 && (
            <button
              type="button"
              className="btn-home"
              onClick={() => setDailyJarInput(String(todayOmzet))}
            >
              <i className="fas fa-bolt" style={{ color: '#10b981' }} /> Pakai Omzet Hari Ini ({formatRp(todayOmzet)})
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', marginBottom: '1rem' }}>
          <div style={{ flex: '1 1 180px', maxWidth: '240px' }}>
            <input
              className="form-control"
              type="number"
              min="0"
              step="5000"
              value={dailyJarInput}
              onChange={(e) => setDailyJarInput(e.target.value)}
              placeholder="Masukkan pemasukan (Rp)"
              style={{ fontWeight: 700, fontSize: '0.95rem' }}
            />
          </div>
          {[50000, 100000, 200000, 500000].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDailyJarInput(String(preset))}
              style={{
                padding: '0.45rem 0.75rem',
                borderRadius: '8px',
                border: `1px solid ${Number(dailyJarInput) === preset ? '#10b981' : 'var(--border-color)'}`,
                background: Number(dailyJarInput) === preset ? 'rgba(16,185,129,0.14)' : 'var(--bg-light)',
                color: Number(dailyJarInput) === preset ? '#10b981' : 'var(--text-dark)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {formatRp(preset)}
            </button>
          ))}
          <button
            type="button"
            className="btn-submit"
            style={{ width: 'auto', padding: '0.48rem 0.9rem', fontSize: '0.78rem', background: 'linear-gradient(135deg,#10b981,#059669)' }}
            onClick={handlePourDailyIntoJars}
          >
            <i className="fas fa-coins" /> Tuang ke Toples
          </button>
          <button
            type="button"
            className="btn-home"
            style={{ padding: '0.45rem 0.75rem', fontSize: '0.76rem' }}
            onClick={() => {
              if (!confirm('Kosongkan semua isi toples virtual untuk mulai bulan baru?')) return;
              updateJarBalances({});
              onToast('Semua toples virtual dikosongkan.');
            }}
          >
            <i className="fas fa-redo" /> Reset Isi
          </button>
        </div>

        {/* Visual Animasi Toples Kaca */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '0.9rem' }}>
          {[
            ...dailyJarSplit.jars,
            {
              key: 'laba',
              name: 'Toples Laba Bersih & Tabungan',
              icon: 'fa-gem',
              color: '#10b981',
              monthlyTarget: Math.max(500000, metrics.targets.safe.monthly - metrics.targets.bep.monthly),
              weeklyRounded: 0,
              monthlyRounded: 0,
              amount: monthly.bebanWajibPct >= 100 ? dailyJarSplit.netForObligations : 0,
              pctOfIncome: monthly.bebanWajibPct >= 100 ? Number((100 - metrics.stockBenchmark.hppPercent).toFixed(1)) : 0,
            },
          ].map((j) => {
            const savedBal = Number(jarBalances[j.key] || 0);
            const targetFill = j.key === 'kulak' ? j.bepMonthlyRounded : j.monthlyRounded || j.monthlyTarget;
            const fillPct = targetFill > 0 ? Math.min(100, Math.round((savedBal / targetFill) * 100)) : 0;
            const isPulsing = jarPulseKey === 'ALL' || jarPulseKey === j.key;

            return (
              <div
                key={j.key}
                className={`ck-jar-card ${isPulsing ? 'is-pulsing' : ''}`}
                style={{
                  padding: '0.9rem 0.85rem',
                  borderRadius: '14px',
                  background: 'var(--bg-light)',
                  border: `1px solid ${fillPct >= 100 ? j.color : 'var(--border-color)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '7px',
                  position: 'relative',
                }}
              >
                <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.69rem' }}>
                  <span style={{ fontWeight: 700, color: j.color }}>
                    <i className={`fas ${j.icon}`} style={{ marginRight: '4px' }} />
                    {j.pctOfIncome > 0 ? `${j.pctOfIncome}%` : 'Bonus'}
                  </span>
                  <span style={{ fontWeight: 700, color: fillPct >= 100 ? '#10b981' : '#94a3b8' }}>
                    {fillPct >= 100 ? 'PENUH ✓' : `${fillPct}%`}
                  </span>
                </div>

                {/* Animasi Toples Kaca */}
                <div className="ck-jar-wrap" aria-hidden="true">
                  <div className="ck-jar-lid" />
                  <div className="ck-jar-neck" />
                  <div className="ck-jar-body" style={{ borderColor: `${j.color}66` }}>
                    <div
                      className="ck-jar-liquid"
                      style={{
                        height: `${Math.max(fillPct, savedBal > 0 ? 12 : 0)}%`,
                        background: `linear-gradient(180deg, ${j.color}cc 0%, ${j.color} 100%)`,
                      }}
                    >
                      <div className="ck-jar-wave" style={{ background: j.color }} />
                    </div>
                    <div className="ck-jar-gloss" />
                    <div className="ck-jar-center-val">
                      {savedBal > 0 ? formatRp(savedBal) : 'Rp 0'}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-dark)', lineHeight: 1.25, minHeight: '2.1em', display: 'flex', alignItems: 'center' }}>
                  {j.name}
                </div>

                {/* Jatah dari input harian saat ini */}
                <div style={{ padding: '4px 8px', borderRadius: '7px', background: `${j.color}18`, border: `1px solid ${j.color}44`, width: '100%' }}>
                  <div style={{ fontSize: '0.66rem', color: '#94a3b8' }}>Jatah dari {formatRp(dailyJarSplit.income)}:</div>
                  <div style={{ fontSize: '0.98rem', fontWeight: 800, color: j.color }}>+{formatRp(j.amount)}</div>
                </div>

                {/* Label Bulat Puluhan Ribu (sama seperti label spidol di toples asli) */}
                <div style={{ width: '100%', paddingTop: '5px', borderTop: '1px dashed rgba(148,163,184,0.25)', fontSize: '0.7rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {j.key === 'kulak' ? (
                    <>
                      <span>Label/mgg: <strong style={{ color: 'var(--text-dark)' }}>{formatRp(j.bepWeeklyRounded)} – {formatRp(j.weeklyRounded)}</strong></span>
                      <span>Total/bln: <strong style={{ color: 'var(--text-dark)' }}>{formatRp(j.bepMonthlyRounded)} – {formatRp(j.monthlyRounded)}</strong></span>
                    </>
                  ) : j.key === 'laba' ? (
                    <>
                      <span>Diisi setelah 6 toples penuh</span>
                      <span>+ Bonus Pertadex &amp; Kandang</span>
                    </>
                  ) : (
                    <>
                      <span>Label/mgg: <strong style={{ color: 'var(--text-dark)' }}>{formatRp(j.weeklyRounded)}</strong></span>
                      <span>Total/bln: <strong style={{ color: 'var(--text-dark)' }}>{formatRp(j.monthlyRounded)}</strong></span>
                    </>
                  )}
                </div>

                {/* Tombol cepat samakan dengan uang di toples asli */}
                <div style={{ display: 'flex', gap: '5px', width: '100%', marginTop: '2px' }}>
                  <button
                    type="button"
                    onClick={() => updateJarBalances((p) => ({ ...p, [j.key]: Math.max(0, (Number(p[j.key]) || 0) - 10000) }), j.key)}
                    style={{ flex: 1, padding: '4px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: '#ef4444', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    title="Kurangi Rp 10.000"
                  >
                    -10rb
                  </button>
                  <button
                    type="button"
                    onClick={() => updateJarBalances((p) => ({ ...p, [j.key]: (Number(p[j.key]) || 0) + 10000 }), j.key)}
                    style={{ flex: 1, padding: '4px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: '#10b981', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    title="Tambah Rp 10.000"
                  >
                    +10rb
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            marginTop: '0.85rem',
            padding: '0.75rem 0.95rem',
            borderRadius: '10px',
            background: 'var(--bg-light)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: '0.6rem 1.2rem',
            fontSize: '0.78rem',
          }}
        >
          <span>
            <strong>Total 5 Toples Wajib (Bulat):</strong>{' '}
            <strong style={{ color: '#ef4444' }}>{formatRp(dailyJarSplit.totalWajibWeeklyRounded)} / minggu</strong>
            {' · '}
            <strong style={{ color: '#ef4444' }}>{formatRp(dailyJarSplit.totalWajibMonthlyRounded)} / bulan</strong>
          </span>
          <span>
            <strong>Total Semua Toples (Wajib + Kulak):</strong>{' '}
            <strong style={{ color: '#f59e0b' }}>{formatRp(dailyJarSplit.totalWajibWeeklyRounded + dailyJarSplit.kulakBepWeeklyRounded)} – {formatRp(dailyJarSplit.totalWajibWeeklyRounded + dailyJarSplit.kulakFullWeeklyRounded)} / minggu</strong>
          </span>
        </div>

        <style>{`
          .ck-jar-card { transition: transform 0.25s ease, box-shadow 0.25s ease; }
          .ck-jar-card:hover { transform: translateY(-2px); }
          .ck-jar-card.is-pulsing { animation: ckJarPop 0.65s ease; }
          @keyframes ckJarPop {
            0% { transform: scale(1); }
            35% { transform: scale(1.035); }
            100% { transform: scale(1); }
          }
          .ck-jar-wrap {
            display: flex;
            flex-direction: column;
            align-items: center;
            margin: 2px 0;
          }
          .ck-jar-lid {
            width: 56px;
            height: 9px;
            border-radius: 4px 4px 2px 2px;
            background: linear-gradient(90deg, #475569, #94a3b8, #475569);
            border: 1px solid rgba(255,255,255,0.2);
          }
          .ck-jar-neck {
            width: 46px;
            height: 6px;
            background: rgba(148,163,184,0.16);
            border-left: 1.5px solid rgba(255,255,255,0.2);
            border-right: 1.5px solid rgba(255,255,255,0.2);
          }
          .ck-jar-body {
            position: relative;
            width: 82px;
            height: 94px;
            border-radius: 14px 14px 18px 18px;
            border: 2px solid rgba(255,255,255,0.22);
            background: rgba(15, 23, 42, 0.35);
            overflow: hidden;
            box-shadow: inset 0 0 14px rgba(0,0,0,0.35);
          }
          .ck-jar-liquid {
            position: absolute;
            bottom: 0;
            left: 0;
            right: 0;
            transition: height 0.7s cubic-bezier(0.22, 1, 0.36, 1);
            opacity: 0.86;
          }
          .ck-jar-wave {
            position: absolute;
            top: -6px;
            left: -25%;
            width: 150%;
            height: 12px;
            border-radius: 45%;
            opacity: 0.7;
            animation: ckJarWave 3.2s ease-in-out infinite alternate;
          }
          @keyframes ckJarWave {
            0% { transform: translateX(-8%) rotate(-2deg); }
            100% { transform: translateX(8%) rotate(2deg); }
          }
          .ck-jar-gloss {
            position: absolute;
            top: 8px;
            left: 7px;
            width: 8px;
            height: 64px;
            border-radius: 999px;
            background: linear-gradient(180deg, rgba(255,255,255,0.35), rgba(255,255,255,0.03));
            pointer-events: none;
          }
          .ck-jar-center-val {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0.7rem;
            font-weight: 800;
            color: #ffffff;
            text-shadow: 0 1px 6px rgba(0,0,0,0.95);
            padding: 0 4px;
            pointer-events: none;
          }
        `}</style>

        <div style={{ marginTop: '0.85rem', padding: '0.7rem 0.9rem', borderRadius: '9px', background: monthly.bebanWajibPct >= 100 ? 'rgba(16,185,129,0.12)' : 'rgba(212,175,55,0.08)', border: `1px solid ${monthly.bebanWajibPct >= 100 ? 'rgba(16,185,129,0.35)' : 'rgba(212,175,55,0.3)'}`, fontSize: '0.78rem', color: 'var(--text-dark)' }}>
          {monthly.bebanWajibPct >= 100 ? (
            <>
              <strong style={{ color: '#10b981' }}>Kabar Baik!</strong> Beban wajib bulan ini ({recapMonth}) sudah <strong>100% terpenuhi</strong>. Dari pemasukan {formatRp(dailyJarSplit.income)}, cukup sisihkan <strong>{formatRp(dailyJarSplit.kulakAmount)}</strong> ke Toples Kulak, dan sisanya <strong>{formatRp(dailyJarSplit.netForObligations)}</strong> sudah jadi <strong>Laba Bersih / Tabungan</strong>!
            </>
          ) : (
            <>
              <strong>Aturan Main:</strong> Selama beban wajib bulan ini baru <strong>{monthly.bebanWajibPct}%</strong>, bagi setiap pemasukan ke 6 toples di atas. Begitu sudah tembus 100% BEP, porsi <strong>{formatRp(dailyJarSplit.netForObligations)}</strong> (71,1%) otomatis jadi <strong>Laba Bersih kamu</strong>!
            </>
          )}
        </div>
      </section>

      {/* ─── 3. PEMBUKUAN HYBRID: TUTUP KAS MINGGUAN & REKAP BULANAN ──────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.25rem' }}>
        {/* Panel Tutup Kas Mingguan */}
        <section className="form-panel" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.9rem' }}>
            <h3 className="panel-title" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
              <i className="fas fa-calendar-week" style={{ color: '#38bdf8' }} /> Tutup Kas Mingguan
            </h3>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input type="date" className="form-control" style={{ padding: '0.35rem 0.5rem', fontSize: '0.78rem', width: 'auto' }} value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>s/d</span>
              <input type="date" className="form-control" style={{ padding: '0.35rem 0.5rem', fontSize: '0.78rem', width: 'auto' }} value={weekEnd} onChange={(e) => setWeekEnd(e.target.value)} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', rowGap: '8px', fontSize: '0.84rem', marginBottom: '1rem' }}>
            <span style={{ color: '#94a3b8' }}>Total Omzet Minggu Ini</span>
            <strong style={{ color: '#10b981' }}>{formatRp(weekly.omzet)}</strong>

            <span style={{ color: '#94a3b8' }}>Estimasi Ekor Terjual (@{formatRp(metrics.stockBenchmark.avgPricePerFish)})</span>
            <strong>~{weekly.estFishSold} ekor</strong>

            <span style={{ color: '#94a3b8' }}>Pengeluaran Pakan (Budget {formatRp(weekly.pakanBudget)})</span>
            <strong style={{ color: '#ef4444' }}>{formatRp(weekly.pakanSpent)}</strong>

            <span style={{ color: '#94a3b8' }}>Pengeluaran Tenaga (Budget {formatRp(weekly.tenagaBudget)})</span>
            <strong style={{ color: '#ef4444' }}>{formatRp(weekly.tenagaSpent)}</strong>

            <span style={{ color: '#94a3b8' }}>Alokasi Dana Kulak (~{metrics.stockBenchmark.hppPercent}% Omzet)</span>
            <strong style={{ color: '#f59e0b' }}>{formatRp(weekly.alokasiKulak)}</strong>

            <span style={{ paddingTop: '8px', borderTop: '1px solid var(--border-color)', fontWeight: 700 }}>
              Setoran ke Tabungan Wajib
            </span>
            <strong style={{ paddingTop: '8px', borderTop: '1px solid var(--border-color)', fontSize: '1rem', color: weekly.setoranTabunganWajib >= 0 ? '#10b981' : '#ef4444' }}>
              {formatRp(weekly.setoranTabunganWajib)}
            </strong>
          </div>

          <ProgressBar
            label="Capaian BEP Mingguan"
            currentText={formatRp(weekly.omzet)}
            targetText={formatRp(metrics.targets.bep.weekly)}
            pct={weekly.bepProgressPct}
            color={weekly.bepProgressPct >= 100 ? '#10b981' : '#f59e0b'}
          />
        </section>

        {/* Panel Rekap Bulanan & 3 Progress Bar Pos Alokasi */}
        <section className="form-panel" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.9rem' }}>
            <h3 className="panel-title" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
              <i className="fas fa-chart-pie" style={{ color: '#10b981' }} /> Rekap Bulanan &amp; Pos Alokasi
            </h3>
            <input
              type="month"
              className="form-control"
              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem', width: 'auto' }}
              value={recapMonth}
              onChange={(e) => setRecapMonth(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', rowGap: '7px', fontSize: '0.83rem', marginBottom: '1rem' }}>
            <span style={{ color: '#94a3b8' }}>Omzet Penjualan Bulan Ini</span>
            <strong style={{ color: '#10b981' }}>{formatRp(monthly.omzet)}</strong>

            <span style={{ color: '#94a3b8' }}>Margin Setelah Alokasi Kulak ({metrics.stockBenchmark.hppPercent}%)</span>
            <strong>{formatRp(monthly.grossProfitAfterKulak)}</strong>

            <span style={{ color: '#94a3b8' }}>Status Pemenuhan Beban Wajib ({formatRp(metrics.breakdown.totalBebanWajib)})</span>
            <strong style={{ color: monthly.surplusAfterBebanWajib >= 0 ? '#10b981' : '#f59e0b' }}>
              {monthly.bebanWajibPct}% ({monthly.surplusAfterBebanWajib >= 0 ? `+${formatRp(monthly.surplusAfterBebanWajib)}` : formatRp(monthly.surplusAfterBebanWajib)})
            </strong>

            <span style={{ color: '#94a3b8' }}>Sisa Uang Bersih Kas Bulan Ini (Omzet - Pengeluaran)</span>
            <strong style={{ color: monthly.sisaUangBersih >= 0 ? '#10b981' : '#ef4444' }}>{formatRp(monthly.sisaUangBersih)}</strong>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-color)' }}>
            <ProgressBar
              label="1. Cicilan Aktif (Terbayar vs Total)"
              sublabel={`Sisa ${formatRp(metrics.debtSummary.totalDebtRemaining)}`}
              currentText={formatRp(metrics.debtSummary.totalDebtPaid)}
              targetText={formatRp(metrics.debtSummary.totalDebtPrincipal)}
              pct={metrics.debtSummary.paidPercent}
              color="#38bdf8"
            />
            <ProgressBar
              label="2. Cadangan 4-Bulanan Tenaga"
              sublabel={`Alokasi ${formatRp(metrics.breakdown.cadanganTenagaMonthly)}/bln`}
              currentText={formatRp(monthly.cadanganBulanIni)}
              targetText={formatRp(monthly.cadanganTarget4Bln)}
              pct={monthly.cadanganPct}
              color="#a855f7"
            />
            <ProgressBar
              label="3. Estimasi Dana Kulak Restock"
              sublabel={`Acuan ${metrics.stockBenchmark.hppPercent}% omzet · Sisa siap kulak ${formatRp(monthly.kulakReserveRemaining)}`}
              currentText={formatRp(monthly.kulakActual)}
              targetText={formatRp(monthly.estDanaKulak)}
              pct={monthly.kulakPct}
              color="#D4AF37"
            />
          </div>
        </section>
      </div>

      {/* ─── 4. PANDUAN PEMBAGIAN DANA CAIR & CHECKLIST EKSEKUSI 30 HARI ─── */}
      {(() => {
        const rec = Math.max(0, Number(guideFundAmount) || 0);
        const modalKulak = Math.min(rec, metrics.stockBenchmark.totalModalNonKontes);
        const danaDaruratCicilan = Math.min(Math.max(0, rec - modalKulak), metrics.breakdown.activeCicilanMonthly);
        const kasOperasionalAwal = Math.max(0, rec - modalKulak - danaDaruratCicilan);

        const checklistItems = [
          {
            id: 'c1',
            title: `Hari 1: Kunci Dana Darurat Cicilan (${formatRp(danaDaruratCicilan)})`,
            desc: 'Pisahkan langsung di rekening/amplop terpisah khusus jaga-jaga bulan sepi. Jangan dicampur kas harian.',
          },
          {
            id: 'c2',
            title: `Hari 1–3: Kulak Isi Penuh Rak Non-Kontes (${formatRp(modalKulak)})`,
            desc: `Rak Putih ${config.rak_putih_qty} ekor (maks ${formatRp(config.rak_putih_modal)}) + Rak 3 Meter ${config.rak_3m_qty} ekor (maks ${formatRp(config.rak_3m_modal)}). Prioritaskan ikan sehat & cepat laku.`,
          },
          {
            id: 'c3',
            title: 'Hari 3–5: Foto/Video & Upload ke Virtual Rak',
            desc: 'Masukkan ikan terbaik lewat Admin → Virtual Rak agar otomatis muncul di etalase utama & halaman /rak.',
          },
          {
            id: 'c4',
            title: `Minggu 1–4: Ritme Jualan Min. ${metrics.targets.bep.perWeek}–${metrics.targets.safe.perWeek} Ekor/Minggu`,
            desc: 'Live lelang 2x seminggu (target 6–7 ekor/live) + 1 video pendek/hari di TikTok/Reels arahkan ke /rak.',
          },
          {
            id: 'c5',
            title: 'Aturan Waktu Kulak Ulang (Jangan Tunggu 0 Ekor!)',
            desc: `Kulak ulang tiap 2 minggu saat 15–20 slot/rak kosong, HANYA memakai Pos Dana Kulak (${metrics.stockBenchmark.hppPercent}% omzet) — dilarang menyentuh pos cicilan!`,
          },
        ];

        return (
          <section className="form-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.9rem' }}>
              <div>
                <h3 className="panel-title" style={{ marginBottom: '3px', borderBottom: 'none', paddingBottom: 0 }}>
                  <i className="fas fa-shield-alt" style={{ color: '#D4AF37' }} /> Panduan Pembagian Dana &amp; Checklist 30 Hari
                </h3>
                <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                  Menggunakan cicilan aktif Anda saat ini (<strong>{formatRp(metrics.breakdown.activeCicilanMonthly)}/bln</strong>) — tidak dobel hitung.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <label style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span>Dana Cair:</span>
                  <input
                    className="form-control"
                    type="number"
                    min="0"
                    value={guideFundAmount}
                    onChange={(e) => setGuideFundAmount(e.target.value)}
                    style={{ width: '130px', padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                  />
                </label>
                <button
                  type="button"
                  className="btn-home"
                  onClick={() => setSimOpen((v) => !v)}
                >
                  <i className="fas fa-calculator" /> {simOpen ? 'Tutup Simulasi Pinjaman Baru' : 'Simulasi Tambah Pinjaman Lain'}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.65rem', marginBottom: '1rem' }}>
              <div style={{ padding: '0.75rem', borderRadius: '10px', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)' }}>
                <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 700 }}>1. Kulak Isi Penuh Rak</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, margin: '2px 0' }}>{formatRp(modalKulak)}</div>
                <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Rak Putih {config.rak_putih_qty} + Rak 3m {config.rak_3m_qty} ekor</div>
              </div>
              <div style={{ padding: '0.75rem', borderRadius: '10px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.35)' }}>
                <div style={{ fontSize: '0.72rem', color: '#f59e0b', fontWeight: 700 }}>2. Dana Darurat Cicilan 1 Bln</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, margin: '2px 0' }}>{formatRp(danaDaruratCicilan)}</div>
                <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Kunci terpisah untuk jaga-jaga bulan sepi</div>
              </div>
              <div style={{ padding: '0.75rem', borderRadius: '10px', background: 'rgba(56,189,248,0.08)', border: '1px solid rgba(56,189,248,0.3)' }}>
                <div style={{ fontSize: '0.72rem', color: '#38bdf8', fontWeight: 700 }}>3. Kas Operasional Awal</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, margin: '2px 0' }}>{formatRp(kasOperasionalAwal)}</div>
                <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Pakan, obat, ketapang &amp; plastik packing</div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)', marginBottom: '0.5rem' }}>
                <i className="fas fa-clipboard-check" style={{ marginRight: '6px', color: '#10b981' }} />
                Checklist Eksekusi 30 Hari &amp; Aturan Kulak (Klik untuk Centang)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {checklistItems.map((item) => {
                  const checked = !!execChecks[item.id];
                  return (
                    <label
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '10px',
                        padding: '0.65rem 0.8rem',
                        borderRadius: '9px',
                        background: checked ? 'rgba(16,185,129,0.08)' : 'var(--bg-light)',
                        border: `1px solid ${checked ? 'rgba(16,185,129,0.35)' : 'var(--border-color)'}`,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleExecCheck(item.id)}
                        style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: '#10b981', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700, textDecoration: checked ? 'line-through' : 'none', opacity: checked ? 0.7 : 1 }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: '2px', lineHeight: 1.45 }}>
                          {item.desc}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Simulasi Tambah Pinjaman Lain (Opsional — hanya muncul jika diklik) */}
            {simOpen && (
              <div style={{ marginTop: '1.1rem', paddingTop: '1rem', borderTop: '1px dashed var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.8rem' }}>
                  <div>
                    <strong style={{ fontSize: '0.88rem', color: '#f59e0b' }}>
                      <i className="fas fa-calculator" style={{ marginRight: '6px' }} />
                      Simulasi Tambah Pinjaman Baru (Di Luar Cicilan Aktif Sekarang)
                    </strong>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                      Masukkan nominal pinjaman tambahan jika suatu saat berencana meminjam lagi.
                    </div>
                  </div>
                  {Number(loanSim.monthlyInstallment) > 0 && (
                    <button
                      type="button"
                      className="btn-submit"
                      style={{ width: 'auto', padding: '0.45rem 0.9rem', fontSize: '0.78rem', background: '#f59e0b', color: '#0f172a' }}
                      onClick={() => {
                        setEditingObl(null);
                        setNewOblForm({
                          name: 'Pinjaman Baru',
                          total_amount: String(loanSimResult.totalPayback || ''),
                          paid_amount: '0',
                          monthly_installment: String(loanSimResult.monthly || ''),
                          tenor_months: String(loanSimResult.tenor || 12),
                          due_date: '',
                          notes: `Dana diterima ${formatRp(loanSimResult.received)}, bunga/biaya ${formatRp(loanSimResult.totalInterest)}`,
                          record_as_cash_in: true,
                          tanggal: getTodayWib(),
                          segmen: 'showroom',
                        });
                        setNewOblModal('CICILAN_UTANG');
                      }}
                    >
                      <i className="fas fa-plus" /> Jadikan Cicilan Aktif
                    </button>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', marginBottom: '0.9rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: '0.75rem' }}>Dana Diterima (Rp)</label>
                    <input
                      className="form-control"
                      type="number"
                      min="0"
                      placeholder="Contoh: 1000000"
                      value={loanSim.receivedAmount}
                      onChange={(e) => setLoanSim({ ...loanSim, receivedAmount: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: '0.75rem' }}>Cicilan / Bulan (Rp)</label>
                    <input
                      className="form-control"
                      type="number"
                      min="0"
                      placeholder="Contoh: 150000"
                      value={loanSim.monthlyInstallment}
                      onChange={(e) => setLoanSim({ ...loanSim, monthlyInstallment: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label style={{ fontSize: '0.75rem' }}>Tenor (Bulan)</label>
                    <input
                      className="form-control"
                      type="number"
                      min="1"
                      value={loanSim.tenorMonths}
                      onChange={(e) => setLoanSim({ ...loanSim, tenorMonths: e.target.value })}
                    />
                  </div>
                </div>

                {Number(loanSim.monthlyInstallment) > 0 && (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.65rem', marginBottom: '0.75rem' }}>
                      <div style={{ padding: '0.75rem', borderRadius: '9px', background: 'var(--bg-light)', border: '1px solid var(--border-color)' }}>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Beban Wajib Jika Tambah</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#ef4444' }}>{formatRp(loanSimResult.nextBebanWajib)}</div>
                      </div>
                      <div style={{ padding: '0.75rem', borderRadius: '9px', background: 'var(--bg-light)', border: '1px solid var(--border-color)' }}>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>BEP Omzet Jika Tambah</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#f59e0b' }}>{formatRp(loanSimResult.nextBepMonthly)}</div>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{formatRp(loanSimResult.nextBepWeekly)}/mgg (~{loanSimResult.nextBepFishWeekly} ekor/mgg)</div>
                      </div>
                      <div style={{ padding: '0.75rem', borderRadius: '9px', background: 'var(--bg-light)', border: '1px solid var(--border-color)' }}>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Total Bayar &amp; Bunga</div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>{formatRp(loanSimResult.totalPayback)}</div>
                        <div style={{ fontSize: '0.7rem', color: '#ef4444' }}>Bunga: {formatRp(loanSimResult.totalInterest)} ({loanSimResult.interestPct}%)</div>
                      </div>
                    </div>
                    <div style={{ padding: '0.65rem 0.85rem', borderRadius: '9px', fontSize: '0.78rem', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)' }}>
                      <strong>Evaluasi ({loanSimResult.bepShareOfCapacityPct}% kapasitas):</strong> {loanSimResult.statusText}
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        );
      })()}

      {/* ─── 5. MANAJEMEN CICILAN UTANG VS MODAL SENDIRI ──────────────────── */}
      <section className="form-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <h3 className="panel-title" style={{ marginBottom: '3px', borderBottom: 'none', paddingBottom: 0 }}>
              <i className="fas fa-hand-holding-usd" style={{ color: '#ef4444' }} /> Manajemen Cicilan Utang &amp; Pemisahan Modal
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
              <strong>CICILAN_UTANG</strong> masuk beban wajib &amp; BEP · <strong>MODAL_SENDIRI</strong> dicatat terpisah tanpa menggelembungkan BEP.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-submit"
              style={{ width: 'auto', padding: '0.5rem 0.9rem', fontSize: '0.8rem', background: 'linear-gradient(135deg,#ef4444,#dc2626)' }}
              onClick={() => {
                setEditingObl(null);
                setNewOblForm({ name: '', total_amount: '', paid_amount: '0', monthly_installment: '', tenor_months: '12', due_date: '', notes: '', record_as_cash_in: false, tanggal: getTodayWib(), segmen: 'showroom' });
                setNewOblModal('CICILAN_UTANG');
              }}
            >
              <i className="fas fa-plus" /> Tambah Cicilan Utang
            </button>
            <button
              type="button"
              className="btn-submit"
              style={{ width: 'auto', padding: '0.5rem 0.9rem', fontSize: '0.8rem', background: 'linear-gradient(135deg,#10b981,#059669)' }}
              onClick={() => {
                setEditingObl(null);
                setNewOblForm({ name: 'Modal Pribadi', total_amount: '', paid_amount: '0', monthly_installment: '0', tenor_months: '', due_date: '', notes: '', record_as_cash_in: true, tanggal: getTodayWib(), segmen: 'showroom' });
                setNewOblModal('MODAL_SENDIRI');
              }}
            >
              <i className="fas fa-piggy-bank" /> Catat Modal Sendiri (MODAL_MASUK)
            </button>
          </div>
        </div>

        {/* Daftar CICILAN_UTANG */}
        <div style={{ marginBottom: '1.25rem' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#ef4444', marginBottom: '0.6rem' }}>
            A. Kewajiban Cicilan Utang ({debtItems.length}) — Masuk Beban Wajib &amp; BEP
          </div>
          {debtItems.length === 0 ? (
            <div style={{ padding: '1rem', borderRadius: '10px', background: 'var(--bg-light)', fontSize: '0.82rem', color: '#94a3b8' }}>
              Belum ada kewajiban cicilan utang aktif.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '0.9rem' }}>
              {debtItems.map((o) => {
                const sisa = Math.max(0, o.total_amount - o.paid_amount);
                const pct = o.total_amount > 0 ? Math.min(100, Math.round((o.paid_amount / o.total_amount) * 100)) : 100;
                const isPaid = o.status === 'PAID';
                return (
                  <div
                    key={o.id}
                    style={{
                      padding: '1rem',
                      borderRadius: '12px',
                      background: 'var(--bg-light)',
                      border: `1px solid ${isPaid ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.35)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--text-dark)' }}>{o.name}</div>
                        <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                          CICILAN_UTANG {o.due_date ? `· Jatuh tempo: ${o.due_date}` : ''} {o.tenor_months ? `· ${o.tenor_months} bln` : ''}
                        </div>
                      </div>
                      <span className={`finance-badge ${isPaid ? 'masuk' : 'keluar'}`}>
                        {isPaid ? 'LUNAS (PAID)' : 'AKTIF'}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '0.78rem' }}>
                      <div>
                        <span style={{ color: '#94a3b8', display: 'block' }}>Cicilan / Bulan</span>
                        <strong style={{ color: '#ef4444' }}>{formatRp(o.monthly_installment)}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#94a3b8', display: 'block' }}>Sisa Tagihan</span>
                        <strong>{formatRp(sisa)}</strong>
                      </div>
                    </div>

                    <ProgressBar
                      label="Progres Pelunasan"
                      currentText={formatRp(o.paid_amount)}
                      targetText={formatRp(o.total_amount)}
                      pct={pct}
                      color={isPaid ? '#10b981' : '#38bdf8'}
                    />

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                      {!isPaid && (
                        <button
                          type="button"
                          className="btn-submit"
                          style={{ flex: 1, padding: '0.45rem 0.65rem', fontSize: '0.78rem', background: '#10b981' }}
                          onClick={() => {
                            setPayForm({ amount: String(o.monthly_installment || ''), payment_date: getTodayWib(), notes: '', segmen: 'showroom' });
                            setPayModal(o);
                          }}
                        >
                          <i className="fas fa-check-circle" /> Bayar Cicilan
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-submit"
                        style={{ flex: 1, padding: '0.45rem 0.65rem', fontSize: '0.78rem', background: '#f59e0b', color: '#0f172a' }}
                        onClick={() => {
                          setTopupForm({
                            added_amount: '',
                            tenor_months: String(o.tenor_months || 6),
                            manual_monthly_installment: '',
                            record_as_cash_in: true,
                            topup_date: getTodayWib(),
                            notes: '',
                            segmen: 'showroom',
                          });
                          setTopupModal(o);
                        }}
                      >
                        <i className="fas fa-plus-circle" /> Top-up Pokok
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingObl(o);
                          setNewOblForm({
                            name: o.name || '',
                            total_amount: String(o.total_amount || ''),
                            paid_amount: String(o.paid_amount || 0),
                            monthly_installment: String(o.monthly_installment || ''),
                            tenor_months: String(o.tenor_months || 12),
                            due_date: o.due_date || '',
                            notes: o.notes || '',
                            record_as_cash_in: false,
                            tanggal: getTodayWib(),
                            segmen: 'showroom',
                          });
                          setNewOblModal('CICILAN_UTANG');
                        }}
                        style={{ background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.35)', color: '#38bdf8', borderRadius: '8px', padding: '0.4rem 0.6rem', cursor: 'pointer', fontSize: '0.78rem' }}
                        title="Edit Cicilan"
                      >
                        <i className="fas fa-edit" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteObligation(o)}
                        style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', borderRadius: '8px', padding: '0.4rem 0.6rem', cursor: 'pointer', fontSize: '0.78rem' }}
                        title="Hapus"
                      >
                        <i className="fas fa-trash" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Daftar MODAL_SENDIRI */}
        <div>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#10b981', marginBottom: '0.5rem' }}>
            B. Suntikan Modal Sendiri / MODAL_MASUK ({ownModalItems.length} · Total {formatRp(metrics.ownCapitalSummary.totalOwnCapital)}) — Tidak Menambah BEP
          </div>
          {ownModalItems.length === 0 ? (
            <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: 'var(--bg-light)', fontSize: '0.8rem', color: '#94a3b8' }}>
              Belum ada catatan suntikan modal sendiri. Gunakan tombol <strong>Catat Modal Sendiri (MODAL_MASUK)</strong> jika memasukkan dana pribadi agar tidak tercampur dengan utang.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
              {ownModalItems.map((m) => (
                <div key={m.id} style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{m.name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 700 }}>{formatRp(m.total_amount)}</div>
                    {m.notes && <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{m.notes}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteObligation(m)}
                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                    title="Hapus"
                  >
                    <i className="fas fa-trash" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Riwayat Pembayaran & Top-up */}
        {(payments.length > 0 || topups.length > 0) && (
          <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
            <button
              type="button"
              className="btn-home"
              onClick={() => setShowHistory((s) => !s)}
            >
              <i className="fas fa-history" /> {showHistory ? 'Sembunyikan Riwayat' : `Lihat Riwayat Bayar (${payments.length}) & Top-up (${topups.length})`}
            </button>
            {showHistory && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginTop: '0.85rem' }}>
                <div>
                  <strong style={{ fontSize: '0.8rem', display: 'block', marginBottom: '6px' }}>Riwayat Pembayaran Cicilan</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {payments.length === 0 ? (
                      <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Belum ada pembayaran.</span>
                    ) : (
                      payments.map((p) => (
                        <div key={p.id} style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg-light)', fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <div>
                            <strong>{p.obligation_name}</strong>
                            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{String(p.payment_date).slice(0, 10)} {p.notes ? `· ${p.notes}` : ''}</div>
                          </div>
                          <strong style={{ color: '#10b981' }}>{formatRp(p.amount)}</strong>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <strong style={{ fontSize: '0.8rem', display: 'block', marginBottom: '6px' }}>Riwayat Top-up / Tambah Pokok</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {topups.length === 0 ? (
                      <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Belum ada top-up pokok.</span>
                    ) : (
                      topups.map((t) => (
                        <div key={t.id} style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg-light)', fontSize: '0.78rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                            <strong>{t.obligation_name}</strong>
                            <strong style={{ color: '#f59e0b' }}>+{formatRp(t.added_amount)}</strong>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            {String(t.topup_date).slice(0, 10)} · Cicilan: {formatRp(t.prev_monthly_installment)} → {formatRp(t.new_monthly_installment)}/bln
                            {t.record_as_cash_in ? ' · Masuk Kas' : ''}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ─── MODAL: BAYAR CICILAN ─────────────────────────────────────────── */}
      {payModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', zIndex: 9998, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={() => setPayModal(null)}>
          <div className="form-panel" style={{ maxWidth: '460px', width: '100%', margin: 0 }} onClick={(e) => e.stopPropagation()}>
            <h3 className="panel-title">
              <i className="fas fa-check-circle" style={{ color: '#10b981' }} /> Bayar Cicilan — {payModal.name}
            </h3>
            <form onSubmit={handlePaySubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Nominal Pembayaran (Rp) *</label>
                <input className="form-control" type="number" min="1" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Tanggal Bayar</label>
                  <input className="form-control" type="date" value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Catat di Kas Segmen</label>
                  <select className="form-control" value={payForm.segmen} onChange={(e) => setPayForm({ ...payForm, segmen: e.target.value })}>
                    <option value="showroom">Showroom</option>
                    <option value="grosir">Grosir</option>
                  </select>
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Catatan (Opsional)</label>
                <input className="form-control" type="text" placeholder="Contoh: Angsuran bulan ke-2" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} />
              </div>
              <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                Otomatis membuat pengeluaran kategori <strong>Bayar Cicilan</strong> agar saldo kas tetap sinkron &amp; mengubah status ke <strong>PAID</strong> jika sudah lunas.
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-home" onClick={() => setPayModal(null)}>Batal</button>
                <button type="submit" className="btn-submit" style={{ width: 'auto', background: '#10b981' }} disabled={submitting}>
                  {submitting ? 'Memproses...' : 'Konfirmasi Bayar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: TOP-UP / TAMBAH POKOK (KHUSUS CICILAN_UTANG) ─────────── */}
      {topupModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', zIndex: 9998, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={() => setTopupModal(null)}>
          <div className="form-panel" style={{ maxWidth: '520px', width: '100%', margin: 0, maxHeight: '92vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="panel-title">
              <i className="fas fa-plus-circle" style={{ color: '#f59e0b' }} /> Top-up / Tambah Pokok — {topupModal.name}
            </h3>
            <form onSubmit={handleTopupSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Nominal Tambahan Pokok / Utang (Rp) *</label>
                <input className="form-control" type="number" min="1" required placeholder="Contoh: 1500000" value={topupForm.added_amount} onChange={(e) => setTopupForm({ ...topupForm, added_amount: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Tenor Tambahan (Bulan)</label>
                  <select className="form-control" value={topupForm.tenor_months} onChange={(e) => setTopupForm({ ...topupForm, tenor_months: e.target.value })}>
                    <option value="3">3 Bulan</option>
                    <option value="6">6 Bulan</option>
                    <option value="9">9 Bulan</option>
                    <option value="12">12 Bulan</option>
                    <option value="">Manual</option>
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Atau Cicilan Bulanan Baru (Manual)</label>
                  <input className="form-control" type="number" min="0" placeholder="Kosong = hitung otomatis" value={topupForm.manual_monthly_installment} onChange={(e) => setTopupForm({ ...topupForm, manual_monthly_installment: e.target.value })} />
                </div>
              </div>

              {/* Simulasi Live Dampak BEP */}
              {topupPreview && Number(topupForm.added_amount) > 0 && (
                <div style={{ padding: '0.8rem', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)', fontSize: '0.78rem' }}>
                  <div style={{ fontWeight: 700, color: '#f59e0b', marginBottom: '4px' }}>Simulasi Dampak Otomatis:</div>
                  <div>Total Pokok Baru: <strong>{formatRp(topupPreview.nextTotalAmount)}</strong></div>
                  <div>Cicilan Bulanan: {formatRp(topupPreview.prevMonthly)} → <strong>{formatRp(topupPreview.nextMonthly)}/bln</strong></div>
                  <div>BEP Baru: <strong>{formatRp(topupPreview.nextBepMonthly)}/bln</strong> ({formatRp(topupPreview.nextBepWeekly)}/mgg)</div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Tanggal Top-up</label>
                  <input className="form-control" type="date" value={topupForm.topup_date} onChange={(e) => setTopupForm({ ...topupForm, topup_date: e.target.value })} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Segmen Kas (jika masuk kas)</label>
                  <select className="form-control" value={topupForm.segmen} onChange={(e) => setTopupForm({ ...topupForm, segmen: e.target.value })}>
                    <option value="showroom">Showroom</option>
                    <option value="grosir">Grosir</option>
                  </select>
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={topupForm.record_as_cash_in} onChange={(e) => setTopupForm({ ...topupForm, record_as_cash_in: e.target.checked })} />
                <span>Catat juga sebagai Kas Masuk (pemasukan modal utang, tidak dihitung sebagai omzet penjualan)</span>
              </label>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Catatan</label>
                <input className="form-control" type="text" placeholder="Contoh: Top-up upgrade rak & kulak" value={topupForm.notes} onChange={(e) => setTopupForm({ ...topupForm, notes: e.target.value })} />
              </div>

              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-home" onClick={() => setTopupModal(null)}>Batal</button>
                <button type="submit" className="btn-submit" style={{ width: 'auto', background: '#f59e0b', color: '#0f172a' }} disabled={submitting}>
                  {submitting ? 'Menyimpan...' : 'Simpan Top-up Pokok'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: TAMBAH CICILAN UTANG / CATAT MODAL SENDIRI ───────────── */}
      {newOblModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', zIndex: 9998, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }} onClick={() => setNewOblModal(null)}>
          <div className="form-panel" style={{ maxWidth: '480px', width: '100%', margin: 0 }} onClick={(e) => e.stopPropagation()}>
            <h3 className="panel-title">
              <i className={`fas ${newOblModal === 'MODAL_SENDIRI' ? 'fa-piggy-bank' : 'fa-file-invoice-dollar'}`} style={{ color: newOblModal === 'MODAL_SENDIRI' ? '#10b981' : '#ef4444' }} />
              {editingObl
                ? ` Edit Cicilan — ${editingObl.name}`
                : newOblModal === 'MODAL_SENDIRI'
                  ? ' Catat Modal Sendiri (MODAL_MASUK)'
                  : ' Tambah Kewajiban Cicilan Utang'}
            </h3>
            <form onSubmit={handleCreateObligation} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>{newOblModal === 'MODAL_SENDIRI' ? 'Sumber / Nama Modal *' : 'Nama Cicilan Utang *'}</label>
                <input className="form-control" type="text" required placeholder={newOblModal === 'MODAL_SENDIRI' ? 'Contoh: Tabungan Pribadi' : 'Contoh: Talangan Upgrade Rak'} value={newOblForm.name} onChange={(e) => setNewOblForm({ ...newOblForm, name: e.target.value })} />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>{newOblModal === 'MODAL_SENDIRI' ? 'Nominal Modal Masuk (Rp) *' : 'Total Pokok Utang (Rp) *'}</label>
                <input className="form-control" type="number" min="1" required value={newOblForm.total_amount} onChange={(e) => setNewOblForm({ ...newOblForm, total_amount: e.target.value })} />
              </div>
              {newOblModal === 'CICILAN_UTANG' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Cicilan per Bulan (Rp)</label>
                    <input className="form-control" type="number" min="0" placeholder="Otomatis jika tenor diisi" value={newOblForm.monthly_installment} onChange={(e) => setNewOblForm({ ...newOblForm, monthly_installment: e.target.value })} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Tenor (Bulan)</label>
                    <input className="form-control" type="number" min="1" value={newOblForm.tenor_months} onChange={(e) => setNewOblForm({ ...newOblForm, tenor_months: e.target.value })} />
                  </div>
                </div>
              )}
              {newOblModal === 'CICILAN_UTANG' && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Tanggal Jatuh Tempo (Opsional)</label>
                  <input className="form-control" type="text" placeholder="Contoh: Tiap Tanggal 10" value={newOblForm.due_date} onChange={(e) => setNewOblForm({ ...newOblForm, due_date: e.target.value })} />
                </div>
              )}
              {editingObl && newOblModal === 'CICILAN_UTANG' && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Sudah Terbayar (Rp)</label>
                  <input className="form-control" type="number" min="0" value={newOblForm.paid_amount} onChange={(e) => setNewOblForm({ ...newOblForm, paid_amount: e.target.value })} />
                </div>
              )}
              {!editingObl && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={newOblForm.record_as_cash_in} onChange={(e) => setNewOblForm({ ...newOblForm, record_as_cash_in: e.target.checked })} />
                  <span>Catat juga sebagai Kas Masuk di buku Keuangan ({newOblForm.segmen})</span>
                </label>
              )}
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Catatan (Opsional)</label>
                <input className="form-control" type="text" value={newOblForm.notes} onChange={(e) => setNewOblForm({ ...newOblForm, notes: e.target.value })} />
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-home" onClick={() => setNewOblModal(null)}>Batal</button>
                <button type="submit" className="btn-submit" style={{ width: 'auto' }} disabled={submitting}>
                  {submitting ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
