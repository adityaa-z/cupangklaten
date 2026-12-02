'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import '@/app/homepage.css';
import './daftar-peserta.css';

const INTEREST_OPTIONS = [
  { value: 'Lelang', icon: 'fa-gavel', label: 'Lelang' },
  { value: 'Pembelian Reguler', icon: 'fa-fish', label: 'Pembelian Reguler' },
  { value: 'Keduanya', icon: 'fa-layer-group', label: 'Keduanya' },
];

export default function DaftarPesertaPage() {
  // Cek Status Pendaftaran
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null); // { found, matches, query }

  // Form Pendaftaran
  const [form, setForm] = useState({
    name: '',
    social_username: '',
    whatsapp: '',
    city: '',
    interest_category: 'Keduanya',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState(null); // { type: 'success' | 'error' | 'duplicate', message, participant }

  const formRef = useRef(null);

  const handleCheckStatus = async (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/participants?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setSearchResult({
        found: !!data.found,
        matches: data.matches || [],
        query: q,
      });
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  const scrollToFormWithPrefill = () => {
    const q = (searchResult?.query || searchQuery || '').trim();
    const isPhone = /^[\d+\-\s]{7,}$/.test(q);
    setForm((prev) => ({
      ...prev,
      whatsapp: isPhone ? q : prev.whatsapp,
      name: !isPhone && !q.startsWith('@') ? q : prev.name,
      social_username: q.startsWith('@') ? q : prev.social_username,
    }));
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitState(null);
    try {
      const res = await fetch('/api/participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (res.status === 409 && data.alreadyRegistered) {
        setSubmitState({
          type: 'duplicate',
          message: data.error,
          participant: data.participant,
        });
        return;
      }
      if (!res.ok) {
        setSubmitState({ type: 'error', message: data.error || 'Gagal mendaftar.' });
        return;
      }
      setSubmitState({
        type: 'success',
        message: 'Pendaftaran berhasil disimpan! Data kamu kini tercatat di sistem cans.betta x cupangklaten.',
        participant: data.participant,
      });
      setForm({
        name: '',
        social_username: '',
        whatsapp: '',
        city: '',
        interest_category: 'Keduanya',
      });
    } catch (err) {
      setSubmitState({ type: 'error', message: 'Terjadi gangguan jaringan. Coba lagi.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dp-page">
      <Navbar />

      <main className="dp-main">
        <section className="dp-hero">
          <div className="dp-kicker">
            <i className="fas fa-id-card" />
            <span>CANS.BETTA X CUPANGKLATEN · PESERTA LELANG &amp; PEMBELI</span>
          </div>
          <h1 className="dp-title">Pendaftaran Peserta &amp; Cek Status</h1>
          <p className="dp-subtitle">
            Cukup daftar sekali agar transaksi lelang maupun pembelian ikan cupang lebih cepat tanpa perlu
            mengulang data. Cek terlebih dahulu apakah nama atau nomor WhatsApp kamu sudah terdaftar.
          </p>
        </section>

        {/* ─── BAGIAN 1: CEK STATUS PENDAFTARAN ─────────────────────────── */}
        <section className="dp-card" aria-label="Cek Status Pendaftaran">
          <div className="dp-card-head">
            <div>
              <h2 className="dp-card-title">
                <i className="fas fa-search" style={{ fontSize: '1rem' }} />
                <span>Cek Status Pendaftaran</span>
              </h2>
              <p className="dp-card-desc">
                Masukkan Nama Lengkap/Panggilan, Username TikTok/IG, atau Nomor WhatsApp.
              </p>
            </div>
            <Link href="/top-spender" className="dp-btn dp-btn-outline" style={{ padding: '8px 13px', fontSize: '12px' }}>
              <i className="fas fa-crown" style={{ color: '#fbbf24' }} />
              <span>Lihat Top Spender</span>
            </Link>
          </div>

          <form onSubmit={handleCheckStatus} className="dp-search-row">
            <input
              type="text"
              className="dp-input dp-search-input"
              placeholder="Contoh: Aditya, @adityaa.cb, atau 0899..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              required
              minLength={2}
            />
            <button type="submit" className="dp-btn dp-btn-primary" disabled={searching}>
              <i className={searching ? 'fas fa-spinner fa-spin' : 'fas fa-search'} />
              <span>{searching ? 'Mencari...' : 'Cek Status'}</span>
            </button>
          </form>

          {searchResult && (
            <div className={`dp-status-box ${searchResult.found ? 'found' : 'not-found'}`}>
              {searchResult.found ? (
                <>
                  <span className="dp-status-badge ok">
                    <i className="fas fa-check-circle" />
                    <span>Sudah Terdaftar ({searchResult.matches.length} data cocok)</span>
                  </span>
                  <p style={{ margin: '0 0 8px', fontSize: '12.5px', color: 'var(--ed-ink-2)' }}>
                    Data ditemukan di database. Kamu tidak perlu mendaftar ulang.
                  </p>
                  <div className="dp-match-list">
                    {searchResult.matches.map((m) => (
                      <div key={m.id} className="dp-match-item">
                        <div className="dp-match-field">
                          <span>Nama</span>
                          <strong>{m.name}</strong>
                        </div>
                        <div className="dp-match-field">
                          <span>TikTok / IG</span>
                          <strong>{m.social_username || '-'}</strong>
                        </div>
                        <div className="dp-match-field">
                          <span>Domisili</span>
                          <strong>{m.city}</strong>
                        </div>
                        <div className="dp-match-field">
                          <span>Status Verifikasi</span>
                          <strong
                            style={{
                              color:
                                m.verification_status === 'verified'
                                  ? 'var(--ed-ok, #34d399)'
                                  : m.verification_status === 'rejected'
                                    ? '#ef4444'
                                    : '#fbbf24',
                            }}
                          >
                            {m.verification_status === 'verified'
                              ? 'Terverifikasi Admin'
                              : m.verification_status === 'rejected'
                                ? 'Ditolak (Hubungi Admin)'
                                : 'Menunggu Verifikasi'}
                          </strong>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <span className="dp-status-badge warn">
                    <i className="fas fa-exclamation-circle" />
                    <span>Belum Terdaftar</span>
                  </span>
                  <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--ed-ink-2)' }}>
                    Pencarian untuk <strong style={{ color: 'var(--ed-ink)' }}>&ldquo;{searchResult.query}&rdquo;</strong> belum ditemukan di database peserta.
                  </p>
                  <button
                    type="button"
                    className="dp-btn dp-btn-primary"
                    onClick={scrollToFormWithPrefill}
                  >
                    <i className="fas fa-arrow-down" />
                    <span>Isi Form Pendaftaran Sekarang</span>
                  </button>
                </>
              )}
            </div>
          )}
        </section>

        {/* ─── BAGIAN 2: FORM PENDAFTARAN PESERTA ───────────────────────── */}
        <section ref={formRef} className="dp-card" aria-label="Form Pendaftaran Peserta">
          <div className="dp-card-head">
            <div>
              <h2 className="dp-card-title">
                <i className="fas fa-user-plus" style={{ fontSize: '1rem' }} />
                <span>Form Pendaftaran Baru</span>
              </h2>
              <p className="dp-card-desc">
                Lengkapi data di bawah ini untuk bergabung sebagai peserta lelang atau pembeli reguler.
              </p>
            </div>
          </div>

          {submitState && (
            <div
              className={`dp-status-box ${submitState.type === 'success' || submitState.type === 'duplicate' ? 'found' : 'not-found'}`}
              style={{ marginTop: 0, marginBottom: '18px' }}
            >
              <span className={`dp-status-badge ${submitState.type === 'success' ? 'ok' : 'warn'}`}>
                <i className={submitState.type === 'success' ? 'fas fa-check-circle' : 'fas fa-info-circle'} />
                <span>
                  {submitState.type === 'success'
                    ? 'Pendaftaran Berhasil'
                    : submitState.type === 'duplicate'
                      ? 'Nomor WA Sudah Terdaftar'
                      : 'Periksa Data'}
                </span>
              </span>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--ed-ink-2)' }}>{submitState.message}</p>
              {submitState.participant && (
                <div className="dp-match-item" style={{ marginTop: '10px' }}>
                  <div className="dp-match-field">
                    <span>Nama</span>
                    <strong>{submitState.participant.name}</strong>
                  </div>
                  <div className="dp-match-field">
                    <span>TikTok / IG</span>
                    <strong>{submitState.participant.social_username || '-'}</strong>
                  </div>
                  <div className="dp-match-field">
                    <span>Domisili</span>
                    <strong>{submitState.participant.city}</strong>
                  </div>
                  <div className="dp-match-field">
                    <span>Kategori Minat</span>
                    <strong>{submitState.participant.interest_category}</strong>
                  </div>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleRegister} className="dp-form-grid">
            <div>
              <label className="dp-label" htmlFor="dp-name">Nama Lengkap / Panggilan *</label>
              <input
                id="dp-name"
                type="text"
                className="dp-input"
                placeholder="Contoh: Aditya Pratama"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>

            <div>
              <label className="dp-label" htmlFor="dp-social">Username TikTok / Instagram (Opsional)</label>
              <input
                id="dp-social"
                type="text"
                className="dp-input"
                placeholder="Contoh: @adityaa.cb"
                value={form.social_username}
                onChange={(e) => setForm({ ...form, social_username: e.target.value })}
              />
            </div>

            <div>
              <label className="dp-label" htmlFor="dp-wa">Nomor WhatsApp *</label>
              <input
                id="dp-wa"
                type="tel"
                className="dp-input"
                placeholder="Contoh: 08992020444"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                required
              />
            </div>

            <div>
              <label className="dp-label" htmlFor="dp-city">Alamat / Kota Domisili *</label>
              <input
                id="dp-city"
                type="text"
                className="dp-input"
                placeholder="Contoh: Klaten, Jawa Tengah"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                required
              />
            </div>

            <div className="dp-field-full">
              <span className="dp-label">Kategori Minat *</span>
              <div className="dp-interest-grid">
                {INTEREST_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`dp-interest-btn ${form.interest_category === opt.value ? 'active' : ''}`}
                    onClick={() => setForm({ ...form, interest_category: opt.value })}
                  >
                    <i className={`fas ${opt.icon}`} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="dp-field-full" style={{ marginTop: '4px' }}>
              <button
                type="submit"
                className="dp-btn dp-btn-primary"
                style={{ width: '100%', padding: '13px 18px' }}
                disabled={submitting}
              >
                <i className={submitting ? 'fas fa-spinner fa-spin' : 'fas fa-check'} />
                <span>{submitting ? 'Menyimpan Pendaftaran...' : 'Daftar Sebagai Peserta'}</span>
              </button>
            </div>
          </form>
        </section>
      </main>

      <Footer />
    </div>
  );
}
