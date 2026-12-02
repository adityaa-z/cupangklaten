'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import '@/app/homepage.css';
import './daftar-peserta.css';

function renderVerificationLabel(status) {
  if (status === 'verified') {
    return { text: 'Terverifikasi Admin', color: 'var(--ed-ok, #34d399)', icon: 'fa-check-circle' };
  }
  if (status === 'rejected') {
    return { text: 'Ditolak (Hubungi Admin)', color: '#ef4444', icon: 'fa-times-circle' };
  }
  return { text: 'Menunggu Verifikasi Admin', color: '#fbbf24', icon: 'fa-clock' };
}

export default function DaftarPesertaPage() {
  // Cek Status Pendaftaran
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);

  // Form Pendaftaran (tanpa Kategori Minat; IG & TikTok terpisah)
  const [form, setForm] = useState({
    name: '',
    whatsapp: '',
    instagram: '',
    tiktok: '',
    city: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState(null);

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
    const isPhone = /^[\d+\-\s]{8,}$/.test(q);
    setForm((prev) => ({
      ...prev,
      whatsapp: isPhone ? q : prev.whatsapp,
      name: !isPhone ? q : prev.name,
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
        message: 'Pendaftaran berhasil dikirim! Menunggu verifikasi Admin.',
        participant: data.participant,
      });
      setForm({
        name: '',
        whatsapp: '',
        instagram: '',
        tiktok: '',
        city: '',
      });
    } catch {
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
            <span>CANS.BETTA X CUPANGKLATEN · ANGGOTA MEMBER</span>
          </div>
          <h1 className="dp-title">Anggota Member &amp; Cek Status</h1>
          <p className="dp-subtitle">
            Cukup daftar sekali agar transaksi lebih cepat. Cek terlebih dahulu apakah username atau nomor
            WhatsApp kamu sudah terdaftar sebagai anggota member.
          </p>
        </section>

        {/* ─── BAGIAN 1: CEK STATUS PENDAFTARAN (PRIVAT: HANYA USERNAME & STATUS) ── */}
        <section className="dp-card" aria-label="Cek Status Pendaftaran">
          <div className="dp-card-head">
            <div>
              <h2 className="dp-card-title">
                <i className="fas fa-search" style={{ fontSize: '1rem' }} />
                <span>Cek Status Pendaftaran</span>
              </h2>
              <p className="dp-card-desc">
                Masukkan Nama / Username peserta atau Nomor WhatsApp Anda.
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
              placeholder="Ketik Nama / Username atau No. WA..."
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
                    <span>Sudah Terdaftar</span>
                  </span>
                  <div className="dp-match-list">
                    {searchResult.matches.map((m) => {
                      const v = renderVerificationLabel(m.verification_status);
                      return (
                        <div
                          key={m.id}
                          className="dp-match-item"
                          style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}
                        >
                          <div className="dp-match-field">
                            <span>Nama / Username</span>
                            <strong>{m.name}</strong>
                          </div>
                          <div className="dp-match-field">
                            <span>Status</span>
                            <strong style={{ color: v.color, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <i className={`fas ${v.icon}`} />
                              <span>{v.text}</span>
                            </strong>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <span className="dp-status-badge warn">
                    <i className="fas fa-exclamation-circle" />
                    <span>Belum Terdaftar</span>
                  </span>
                  <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'var(--ed-ink-2)' }}>
                    Data untuk <strong style={{ color: 'var(--ed-ink)' }}>&ldquo;{searchResult.query}&rdquo;</strong> belum ditemukan.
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

          <p style={{ margin: '12px 0 0', fontSize: '11.5px', color: 'var(--ed-ink-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <i className="fas fa-lock" />
            <span>Demi privasi, halaman publik hanya menampilkan Username &amp; Status. Data WA, IG, TikTok, dan domisili hanya bisa dilihat oleh Admin.</span>
          </p>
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
                Buat username peserta Anda beserta kontak IG, TikTok, dan WhatsApp (privat untuk Admin).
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
              {submitState.participant && (() => {
                const v = renderVerificationLabel(submitState.participant.verification_status);
                return (
                  <div className="dp-match-item" style={{ marginTop: '10px', gridTemplateColumns: 'repeat(2, 1fr)' }}>
                    <div className="dp-match-field">
                      <span>Nama / Username</span>
                      <strong>{submitState.participant.name}</strong>
                    </div>
                    <div className="dp-match-field">
                      <span>Status</span>
                      <strong style={{ color: v.color }}>{v.text}</strong>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          <form onSubmit={handleRegister} className="dp-form-grid">
            <div>
              <label className="dp-label" htmlFor="dp-name">Nama / Username Peserta *</label>
              <input
                id="dp-name"
                type="text"
                className="dp-input"
                placeholder="Contoh: aditya_klaten"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>

            <div>
              <label className="dp-label" htmlFor="dp-wa">Nomor WhatsApp * (Privat)</label>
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
              <label className="dp-label" htmlFor="dp-ig">Username Instagram (Opsional · Privat)</label>
              <input
                id="dp-ig"
                type="text"
                className="dp-input"
                placeholder="Contoh: @adityaa.cb"
                value={form.instagram}
                onChange={(e) => setForm({ ...form, instagram: e.target.value })}
              />
            </div>

            <div>
              <label className="dp-label" htmlFor="dp-tt">Username TikTok (Opsional · Privat)</label>
              <input
                id="dp-tt"
                type="text"
                className="dp-input"
                placeholder="Contoh: @adityaa.cb"
                value={form.tiktok}
                onChange={(e) => setForm({ ...form, tiktok: e.target.value })}
              />
            </div>

            <div className="dp-field-full">
              <label className="dp-label" htmlFor="dp-city">Alamat / Kota Domisili * (Privat)</label>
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

            <div className="dp-field-full" style={{ marginTop: '4px' }}>
              <button
                type="submit"
                className="dp-btn dp-btn-primary"
                style={{ width: '100%', padding: '13px 18px' }}
                disabled={submitting}
              >
                <i className={submitting ? 'fas fa-spinner fa-spin' : 'fas fa-check'} />
                <span>{submitting ? 'Menyimpan Pendaftaran...' : 'Daftar Anggota Member'}</span>
              </button>
            </div>
          </form>
        </section>
      </main>

      <Footer />
    </div>
  );
}
