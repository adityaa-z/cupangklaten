'use client';

import React, { useState, useEffect, useCallback } from 'react';
import '@/app/homepage.css';
import '@/app/daftar-peserta/daftar-peserta.css';

const formatRp = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

function getWibToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function shiftDays(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function getMonthStart() {
  const today = getWibToday();
  return `${today.slice(0, 7)}-01`;
}

export default function TopSpenderBoard({ compact = false, refreshTrigger = 0 }) {
  const [preset, setPreset] = useState('month'); // 'today' | 'week' | 'month' | 'all' | 'custom'
  const [startDate, setStartDate] = useState(() => getMonthStart());
  const [endDate, setEndDate] = useState(() => getWibToday());
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);

  const applyPreset = (key) => {
    const today = getWibToday();
    setPreset(key);
    if (key === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (key === 'week') {
      setStartDate(shiftDays(6));
      setEndDate(today);
    } else if (key === 'month') {
      setStartDate(getMonthStart());
      setEndDate(today);
    } else if (key === 'all') {
      setStartDate('');
      setEndDate('');
    }
  };

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const res = await fetch(`/api/top-spender?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setLeaderboard(data.leaderboard || []);
      }
    } catch (err) {
      console.error('TopSpender fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard, refreshTrigger]);

  const top3 = leaderboard.slice(0, 3);
  const grandTotalSpent = leaderboard.reduce((s, r) => s + r.total_spent, 0);
  const grandTotalFish = leaderboard.reduce((s, r) => s + r.total_fish, 0);

  return (
    <div className="ts-wrap">
      {/* Filter Tanggal & Tombol Cepat */}
      <div className="ts-filter-bar">
        <div className="ts-presets" role="group" aria-label="Filter Periode Cepat">
          {[
            { id: 'today', label: 'Hari Ini' },
            { id: 'week', label: 'Minggu Ini' },
            { id: 'month', label: 'Bulan Ini' },
            { id: 'all', label: 'Semua Waktu' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              className={`ts-preset-btn ${preset === p.id ? 'active' : ''}`}
              onClick={() => applyPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="ts-date-inputs">
          <label className="ts-date-field">
            <span>DARI</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
            />
          </label>
          <label className="ts-date-field">
            <span>SAMPAI</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
            />
          </label>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '44px 16px', color: 'var(--ed-ink-muted)' }}>
          <i className="fas fa-spinner fa-spin" style={{ fontSize: '20px', marginBottom: '8px', display: 'block' }} />
          Menghitung peringkat Top Spender...
        </div>
      ) : leaderboard.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '44px 20px',
            borderRadius: '12px',
            background: 'var(--ed-surface, #12151b)',
            border: '1px solid var(--ed-rule, rgba(243,241,236,0.1))',
            color: 'var(--ed-ink-muted)',
          }}
        >
          <i className="fas fa-crown" style={{ fontSize: '28px', marginBottom: '10px', display: 'block', opacity: 0.4 }} />
          <div style={{ fontWeight: 700, color: 'var(--ed-ink)', marginBottom: '4px' }}>
            Belum ada transaksi pada rentang tanggal ini
          </div>
          <div style={{ fontSize: '12.5px' }}>
            Pilih rentang tanggal lain atau catat transaksi harian peserta di Admin Panel.
          </div>
        </div>
      ) : (
        <>
          {/* Podium Top 3 */}
          {!compact && top3.length > 0 && (
            <div className="ts-podium-grid">
              {top3.map((row) => (
                <div key={row.participant_id} className={`ts-podium-card rank-${row.rank}`}>
                  <span className={`ts-crown-pill rank-${row.rank}`}>
                    <i className={row.rank === 1 ? 'fas fa-crown' : 'fas fa-medal'} />
                    <span>TOP {row.rank}</span>
                  </span>
                  <div className="ts-podium-name">{row.name}</div>
                  <div className="ts-podium-total">{formatRp(row.total_spent)}</div>
                  <div className="ts-podium-meta">
                    {row.total_fish} ekor · {row.total_tx} transaksi
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tabel Peringkat Lengkap (Desktop Table + Mobile Clean List) */}
          <div className="ts-table-card">
            <table className="ts-table">
              <thead>
                <tr>
                  <th style={{ width: '92px' }}>Peringkat</th>
                  <th>Nama Pembeli</th>
                  <th className="ts-col-desktop ts-num">Total Ikan</th>
                  <th className="ts-col-desktop ts-num">Transaksi</th>
                  <th className="ts-num">Total Belanja</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => (
                  <tr key={row.participant_id}>
                    <td>
                      <span className={`ts-rank-badge ${row.rank <= 3 ? `r${row.rank}` : ''}`}>
                        {row.rank === 1 && <i className="fas fa-crown" style={{ fontSize: '10px' }} />}
                        {row.rank === 2 && <i className="fas fa-medal" style={{ fontSize: '10px' }} />}
                        {row.rank === 3 && <i className="fas fa-award" style={{ fontSize: '10px' }} />}
                        <span>#{row.rank}</span>
                      </span>
                    </td>
                    <td>
                      <div className="ts-buyer-name">{row.name}</div>
                      <div className="ts-mobile-sub">
                        {row.total_fish} ekor · {row.total_tx}x transaksi
                      </div>
                    </td>
                    <td className="ts-col-desktop ts-num ts-mono">{row.total_fish} ekor</td>
                    <td className="ts-col-desktop ts-num ts-mono">{row.total_tx}x</td>
                    <td className="ts-num ts-mono ts-amount">{formatRp(row.total_spent)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2} className="ts-foot-label">
                    TOTAL PERIODE ({leaderboard.length} PEMBELI · {grandTotalFish} EKOR)
                  </td>
                  <td className="ts-col-desktop ts-num ts-mono" style={{ fontWeight: 700 }}>
                    {grandTotalFish} ekor
                  </td>
                  <td className="ts-col-desktop"></td>
                  <td className="ts-num ts-mono ts-amount" style={{ fontWeight: 800 }}>
                    {formatRp(grandTotalSpent)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
