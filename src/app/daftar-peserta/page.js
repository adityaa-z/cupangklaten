'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useSession, signIn } from 'next-auth/react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { useSiteSettings } from '@/lib/useSiteSettings';
import '@/app/homepage.css';
import './daftar-peserta.css';

const formatRp = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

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
  const { data: session, status: authStatus } = useSession();
  const { settings: siteSettings, loaded: settingsLoaded } = useSiteSettings();

  // Data member pribadi (khusus jika user login Google/Email)
  const [myMember, setMyMember] = useState(null);
  const [myDepositHistory, setMyDepositHistory] = useState([]);
  const [loadingMe, setLoadingMe] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Modal zoom QRIS
  const [zoomQris, setZoomQris] = useState(false);

  // Mode tab pendaftaran untuk user login yang belum terdaftar: 'register' | 'claim'
  const [authFormTab, setAuthFormTab] = useState('register');
  const [claimForm, setClaimForm] = useState({ whatsapp: '', claim_code: '' });
  const [claiming, setClaiming] = useState(false);
  const [claimState, setClaimState] = useState(null);

  // Cek Status Pendaftaran Publik
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);

  // Form Pendaftaran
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
  const qrisRef = useRef(null);

  const fetchMyMember = useCallback(async () => {
    if (authStatus !== 'authenticated') return;
    setLoadingMe(true);
    try {
      const res = await fetch('/api/participants/me');
      if (res.ok) {
        const data = await res.json();
        setMyMember(data.participant || null);
        setMyDepositHistory(data.deposit_history || []);
        if (!data.participant && data.user?.name) {
          setForm((prev) => ({ ...prev, name: prev.name || data.user.name }));
        }
      }
    } catch (err) {
      console.error('Fetch my member error:', err);
    } finally {
      setLoadingMe(false);
    }
  }, [authStatus]);

  useEffect(() => {
    fetchMyMember();
  }, [fetchMyMember]);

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
          needsClaimCode: !!data.needsClaimCode,
        });
        if (data.needsClaimCode) {
          setClaimForm((prev) => ({ ...prev, whatsapp: form.whatsapp }));
        }
        return;
      }
      if (!res.ok) {
        setSubmitState({ type: 'error', message: data.error || 'Gagal mendaftar.' });
        return;
      }
      setSubmitState({
        type: 'success',
        message: 'Pendaftaran berhasil! Silakan lakukan deposit minimal Rp 10.000 via QRIS di bawah lalu kirim bukti TF ke WhatsApp Admin untuk verifikasi.',
        participant: data.participant,
      });
      setForm({ name: '', whatsapp: '', instagram: '', tiktok: '', city: '' });
      if (authStatus === 'authenticated') {
        fetchMyMember();
      }
    } catch {
      setSubmitState({ type: 'error', message: 'Terjadi gangguan jaringan. Coba lagi.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAccount = async (e) => {
    e.preventDefault();
    setClaiming(true);
    setClaimState(null);
    try {
      const res = await fetch('/api/participants/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(claimForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setClaimState({ type: 'error', message: data.error || 'Gagal menghubungkan akun.' });
        return;
      }
      setClaimState({ type: 'success', message: data.message });
      setClaimForm({ whatsapp: '', claim_code: '' });
      fetchMyMember();
    } catch {
      setClaimState({ type: 'error', message: 'Terjadi gangguan jaringan. Coba lagi.' });
    } finally {
      setClaiming(false);
    }
  };

  const activeUsernameForWa =
    myMember?.name || submitState?.participant?.name || form.name || '[Username Saya]';
  const waDepositUrl = `https://wa.me/6285700846152?text=${encodeURIComponent(
    `Halo Admin cans.betta x cupangklaten, saya ingin mengirim bukti transfer Deposit Anggota Member (min. Rp 10.000).\n\nUsername: ${activeUsernameForWa}\nNominal Deposit: Rp `
  )}`;

  if (settingsLoaded && !siteSettings.show_member_page) {
    return (
      <div className="dp-page">
        <Navbar />
        <main className="dp-main" style={{ maxWidth: '640px', minHeight: '65vh', display: 'flex', alignItems: 'center' }}>
          <section className="dp-card" style={{ width: '100%', textAlign: 'center', padding: '36px 24px' }}>
            <i className="fas fa-eye-slash" style={{ fontSize: '2rem', color: 'var(--ed-ink-muted)', marginBottom: '12px' }} />
            <h1 className="dp-title" style={{ fontSize: '1.5rem', marginBottom: '8px' }}>
              Halaman Anggota Member Sedang Disembunyikan
            </h1>
            <p className="dp-subtitle" style={{ marginBottom: '20px' }}>
              Halaman pendaftaran Anggota Member &amp; Deposit sedang dinonaktifkan sementara oleh Admin. Silakan kembali ke beranda untuk melihat koleksi ikan cupang kami.
            </p>
            <Link href="/" className="dp-btn dp-btn-primary">
              <i className="fas fa-arrow-left" />
              <span>Kembali ke Beranda</span>
            </Link>
          </section>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="dp-page">
      <Navbar />

      <main className="dp-main">
        <section className="dp-hero">
          <div className="dp-kicker">
            <i className="fas fa-id-card" />
            <span>CANS.BETTA X CUPANGKLATEN · ANGGOTA MEMBER</span>
          </div>
          <h1 className="dp-title">Anggota Member &amp; Deposit</h1>
          <p className="dp-subtitle">
            Ikuti 4 langkah mudah di bawah ini untuk mendaftar sekali saja, ikut lelang lebih cepat, dan memantau saldo deposit Anda secara pribadi.
          </p>
        </section>

        {/* ─── PANDUAN URUTAN 4 LANGKAH MUDAH ─────────────────────────── */}
        {(() => {
          const step1Done = authStatus === 'authenticated';
          const step2Done = !!myMember;
          const step3Done = Number(myMember?.deposit_balance || 0) >= 10000;
          const step4Done = myMember?.verification_status === 'verified';
          const steps = [
            { num: 1, title: 'Login Google', desc: 'Masuk dengan akun Google agar data & saldo Anda aman.', done: step1Done },
            { num: 2, title: 'Isi Form / Kode Klaim', desc: 'Isi Username, WA, & Alamat (atau masukkan Kode Klaim dari Admin).', done: step2Done },
            { num: 3, title: 'Deposit QRIS Rp 10rb', desc: 'Scan QRIS di bawah (min. Rp 10.000) sebagai tanda keseriusan.', done: step3Done },
            { num: 4, title: 'Kirim Bukti ke WA', desc: 'Kirim screenshot bukti TF ke WA Admin agar langsung aktif!', done: step4Done },
          ];
          return (
            <section className="dp-card" aria-label="Urutan Cara Mendaftar">
              <div style={{ marginBottom: '12px' }}>
                <h2 className="dp-card-title" style={{ marginBottom: '2px' }}>
                  <i className="fas fa-list-ol" style={{ fontSize: '0.95rem', color: 'var(--ed-ok, #34d399)' }} />
                  <span>Cara Daftar &amp; Deposit (4 Langkah Mudah)</span>
                </h2>
                <p className="dp-card-desc">Ikuti urutan dari langkah 1 sampai 4 di bawah ini.</p>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                {steps.map((s) => (
                  <div
                    key={s.num}
                    style={{
                      padding: '12px',
                      borderRadius: '10px',
                      background: s.done ? 'rgba(52, 211, 153, 0.08)' : 'var(--ed-bg-elevated)',
                      border: `1px solid ${s.done ? 'rgba(52, 211, 153, 0.35)' : 'var(--ed-rule)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '11.5px',
                          fontWeight: 800,
                          fontFamily: 'var(--font-mono), monospace',
                          background: s.done ? 'var(--ed-ok, #34d399)' : 'var(--ed-ink)',
                          color: s.done ? '#0b1015' : 'var(--ed-bg)',
                          flexShrink: 0,
                        }}
                      >
                        {s.done ? <i className="fas fa-check" style={{ fontSize: '10px' }} /> : s.num}
                      </span>
                      <strong style={{ fontSize: '13px', color: 'var(--ed-ink)' }}>{s.title}</strong>
                    </div>
                    <p style={{ margin: 0, fontSize: '11.5px', lineHeight: 1.5, color: 'var(--ed-ink-muted)' }}>
                      {s.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* ─── KARTU MEMBER PRIBADI (TERHUBUNG KE LOGIN GOOGLE) ─────────── */}
        <section className="dp-card" aria-label="Status & Saldo Member Pribadi">
          {authStatus === 'authenticated' ? (
            loadingMe ? (
              <div style={{ textAlign: 'center', padding: '16px', color: 'var(--ed-ink-muted)', fontSize: '13px' }}>
                <i className="fas fa-spinner fa-spin" style={{ marginRight: '8px' }} />
                Memuat data keanggotaan akun Google Anda...
              </div>
            ) : myMember ? (
              <>
                <div className="dp-card-head">
                  <div>
                    <span className="dp-status-badge ok" style={{ marginBottom: '8px' }}>
                      <i className="fas fa-check-circle" />
                      <span>Akun Anda Sudah Terdaftar</span>
                    </span>
                    <h2 className="dp-card-title">
                      <i className="fas fa-wallet" style={{ fontSize: '1rem', color: 'var(--ed-ok, #34d399)' }} />
                      <span>Halo, {myMember.name}</span>
                    </h2>
                    <p className="dp-card-desc">
                      Kartu Member &amp; Saldo Pribadi Anda (hanya Anda &amp; Admin yang bisa melihat nominal saldo ini). Tidak perlu mendaftar ulang.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <Link
                      href="/profil"
                      className="dp-btn dp-btn-outline"
                      style={{ padding: '8px 14px', fontSize: '12px' }}
                    >
                      <i className="fas fa-user" />
                      <span>Profil Saya</span>
                    </Link>
                    <button
                      type="button"
                      className="dp-btn dp-btn-primary"
                      style={{ padding: '8px 14px', fontSize: '12px' }}
                      onClick={() => qrisRef.current?.scrollIntoView({ behavior: 'smooth' })}
                    >
                      <i className="fas fa-qrcode" />
                      <span>Top-Up Deposit</span>
                    </button>
                  </div>
                </div>

                {(() => {
                  const v = renderVerificationLabel(myMember.verification_status);
                  return (
                    <div className="dp-match-item" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
                      <div className="dp-match-field">
                        <span>Username Member</span>
                        <strong>{myMember.name}</strong>
                      </div>
                      <div className="dp-match-field">
                        <span>Status Verifikasi</span>
                        <strong style={{ color: v.color, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <i className={`fas ${v.icon}`} />
                          <span>{v.text}</span>
                        </strong>
                      </div>
                      <div className="dp-match-field">
                        <span>Saldo Deposit Saya</span>
                        <strong style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '1.05rem', color: myMember.deposit_balance >= 10000 ? 'var(--ed-ok, #34d399)' : '#fbbf24' }}>
                          {formatRp(myMember.deposit_balance)}
                        </strong>
                      </div>
                    </div>
                  );
                })()}

                <div style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', color: 'var(--ed-ink-muted)' }}>
                    {myMember.deposit_balance >= 10000
                      ? 'Saldo deposit aktif — siap ikut lelang dan bisa dipakai memotong total belanja.'
                      : 'Minimal deposit Rp 10.000 untuk mengaktifkan status siap lelang.'}
                  </span>
                  {myDepositHistory.length > 0 && (
                    <button
                      type="button"
                      className="dp-btn dp-btn-outline"
                      style={{ padding: '6px 12px', fontSize: '11.5px' }}
                      onClick={() => setShowHistory((s) => !s)}
                    >
                      <i className="fas fa-history" />
                      <span>{showHistory ? 'Tutup Riwayat' : `Riwayat Mutasi (${myDepositHistory.length})`}</span>
                    </button>
                  )}
                </div>

                {showHistory && myDepositHistory.length > 0 && (
                  <div style={{ marginTop: '12px', borderTop: '1px solid var(--ed-rule)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {myDepositHistory.map((h) => {
                      const isTopup = h.type === 'topup';
                      return (
                        <div
                          key={h.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            background: 'var(--ed-bg-elevated)',
                            border: '1px solid var(--ed-rule)',
                            fontSize: '12px',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--ed-ink)' }}>{h.notes || (isTopup ? 'Tambah Deposit' : 'Potong Deposit')}</div>
                            <div style={{ fontSize: '10.5px', color: 'var(--ed-ink-muted)' }}>
                              {new Date(h.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono), monospace' }}>
                            <div style={{ fontWeight: 700, color: isTopup ? 'var(--ed-ok, #34d399)' : '#ef4444' }}>
                              {isTopup ? '+' : '-'}{formatRp(h.amount)}
                            </div>
                            <div style={{ fontSize: '10.5px', color: 'var(--ed-ink-muted)' }}>
                              Saldo: {formatRp(h.balance_after)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--ed-ink)' }}>
                    <i className="fas fa-hand-sparkles" style={{ marginRight: '7px', color: '#fbbf24' }} />
                    Hai kawan, Anda belum mendaftar Anggota Member!
                  </div>
                  <p style={{ margin: '5px 0 0', fontSize: '12.5px', color: 'var(--ed-ink-2)', lineHeight: 1.55 }}>
                    Isi form pendaftaran di bawah ini agar status &amp; saldo deposit tampil otomatis. Jika sebelumnya sudah didaftarkan oleh Admin, pilih tab <strong>Hubungkan via Kode Klaim</strong> menggunakan kode rahasia dari WA Admin.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="dp-btn dp-btn-primary"
                    style={{ padding: '8px 14px', fontSize: '12px' }}
                    onClick={() => {
                      setAuthFormTab('register');
                      formRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    Daftar Baru ↓
                  </button>
                  <button
                    type="button"
                    className="dp-btn dp-btn-outline"
                    style={{ padding: '8px 14px', fontSize: '12px' }}
                    onClick={() => {
                      setAuthFormTab('claim');
                      formRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    <i className="fas fa-key" />
                    <span>Punya Kode Klaim Admin</span>
                  </button>
                </div>
              </div>
            )
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--ed-ink)' }}>
                  Ingin lihat nominal Saldo Deposit &amp; riwayat mutasi Anda?
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--ed-ink-2)' }}>
                  Login dengan akun Google (tergabung otomatis dengan akun Member) agar hanya Anda yang bisa melihat saldo pribadi Anda.
                </p>
              </div>
              <button
                type="button"
                className="dp-btn dp-btn-primary"
                onClick={() => signIn('google', { callbackUrl: '/daftar-peserta' })}
              >
                <i className="fab fa-google" />
                <span>Login Google</span>
              </button>
            </div>
          )}
        </section>

        {/* ─── BAGIAN 1: CEK STATUS PENDAFTARAN PUBLIK ──────────────────── */}
        <section className="dp-card" aria-label="Cek Status Pendaftaran">
          <div className="dp-card-head">
            <div>
              <h2 className="dp-card-title">
                <i className="fas fa-search" style={{ fontSize: '1rem' }} />
                <span>Cek Status Member</span>
              </h2>
              <p className="dp-card-desc">
                Masukkan Nama / Username member atau Nomor WhatsApp Anda.
              </p>
            </div>
            {siteSettings.show_top_spender_page && (
              <Link href="/top-spender" className="dp-btn dp-btn-outline" style={{ padding: '8px 13px', fontSize: '12px' }}>
                <i className="fas fa-crown" style={{ color: '#fbbf24' }} />
                <span>Lihat Top Spender</span>
              </Link>
            )}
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
                          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}
                        >
                          <div className="dp-match-field">
                            <span>Username</span>
                            <strong>{m.name}</strong>
                          </div>
                          <div className="dp-match-field">
                            <span>Status Verifikasi</span>
                            <strong style={{ color: v.color, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              <i className={`fas ${v.icon}`} />
                              <span>{v.text}</span>
                            </strong>
                          </div>
                          <div className="dp-match-field">
                            <span>Status Deposit</span>
                            <strong style={{ color: m.has_deposit ? 'var(--ed-ok, #34d399)' : '#fbbf24' }}>
                              {m.has_deposit ? 'Deposit Aktif' : 'Belum Deposit'}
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
            <span>Publik hanya melihat Username &amp; Status. Nominal saldo hanya terlihat oleh pemilik akun yang login Google &amp; Admin.</span>
          </p>
        </section>

        {/* ─── BAGIAN 2: FORM PENDAFTARAN MEMBER / KLAIM KODE (WAJIB LOGIN GOOGLE) ── */}
        {!myMember && authStatus !== 'authenticated' ? (
          <section ref={formRef} className="dp-card" aria-label="Login untuk Mendaftar Member">
            <div className="dp-card-head">
              <div>
                <h2 className="dp-card-title">
                  <i className="fas fa-shield-alt" style={{ fontSize: '1rem', color: 'var(--ed-ok, #34d399)' }} />
                  <span>Langkah 1: Login Google untuk Mendaftar / Klaim Akun</span>
                </h2>
                <p className="dp-card-desc">
                  Demi keamanan saldo deposit dan mencegah data ganda atau pembajakan akun, pendaftaran Anggota Member wajib menggunakan akun Google Anda.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="dp-btn dp-btn-primary"
              style={{ width: '100%', padding: '13px 18px' }}
              onClick={() => signIn('google', { callbackUrl: '/daftar-peserta' })}
            >
              <i className="fab fa-google" />
              <span>Login dengan Google untuk Daftar / Klaim Akun</span>
            </button>
          </section>
        ) : !myMember ? (
          <section ref={formRef} className="dp-card" aria-label="Form Pendaftaran atau Klaim Member">
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '18px' }}>
              <button
                type="button"
                className={`dp-btn ${authFormTab === 'register' ? 'dp-btn-primary' : 'dp-btn-outline'}`}
                style={{ flex: '1 1 180px', padding: '10px 14px', fontSize: '12.5px' }}
                onClick={() => setAuthFormTab('register')}
              >
                <i className="fas fa-user-plus" />
                <span>Daftar Member Baru</span>
              </button>
              <button
                type="button"
                className={`dp-btn ${authFormTab === 'claim' ? 'dp-btn-primary' : 'dp-btn-outline'}`}
                style={{ flex: '1 1 180px', padding: '10px 14px', fontSize: '12.5px' }}
                onClick={() => setAuthFormTab('claim')}
              >
                <i className="fas fa-key" />
                <span>Hubungkan via Kode Klaim Admin</span>
              </button>
            </div>

            {authFormTab === 'claim' ? (
              <>
                <div className="dp-card-head" style={{ marginBottom: '14px' }}>
                  <div>
                    <h2 className="dp-card-title">
                      <i className="fas fa-key" style={{ fontSize: '1rem', color: '#fbbf24' }} />
                      <span>Hubungkan Akun yang Didaftarkan Admin</span>
                    </h2>
                    <p className="dp-card-desc">
                      Masukkan Nomor WhatsApp dan <strong>Kode Klaim rahasia</strong> (contoh: <code>CK-7K4M9P</code>) yang dikirim Admin ke WhatsApp Anda. Kode hanya berlaku 1 kali.
                    </p>
                  </div>
                </div>

                {claimState && (
                  <div
                    className={`dp-status-box ${claimState.type === 'success' ? 'found' : 'not-found'}`}
                    style={{ marginTop: 0, marginBottom: '16px' }}
                  >
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--ed-ink-2)' }}>{claimState.message}</p>
                  </div>
                )}

                <form onSubmit={handleClaimAccount} className="dp-form-grid">
                  <div>
                    <label className="dp-label" htmlFor="claim-wa">Nomor WhatsApp Terdaftar *</label>
                    <input
                      id="claim-wa"
                      type="tel"
                      className="dp-input"
                      placeholder="Contoh: 085700846152"
                      value={claimForm.whatsapp}
                      onChange={(e) => setClaimForm({ ...claimForm, whatsapp: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="dp-label" htmlFor="claim-code">Kode Klaim Rahasia dari WA Admin *</label>
                    <input
                      id="claim-code"
                      type="text"
                      className="dp-input"
                      style={{ fontFamily: 'var(--font-mono), monospace', textTransform: 'uppercase', letterSpacing: '0.08em' }}
                      placeholder="Contoh: CK-7K4M9P"
                      value={claimForm.claim_code}
                      onChange={(e) => setClaimForm({ ...claimForm, claim_code: e.target.value.toUpperCase() })}
                      required
                    />
                  </div>
                  <div className="dp-field-full" style={{ marginTop: '4px' }}>
                    <button
                      type="submit"
                      className="dp-btn dp-btn-primary"
                      style={{ width: '100%', padding: '13px 18px' }}
                      disabled={claiming}
                    >
                      <i className={claiming ? 'fas fa-spinner fa-spin' : 'fas fa-link'} />
                      <span>{claiming ? 'Memverifikasi Kode...' : 'Hubungkan ke Akun Google Saya'}</span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <>
                <div className="dp-card-head">
                  <div>
                    <h2 className="dp-card-title">
                      <i className="fas fa-user-plus" style={{ fontSize: '1rem' }} />
                      <span>Langkah 2: Isi Form Pendaftaran Member</span>
                    </h2>
                    <p className="dp-card-desc">
                      Buat username member beserta kontak IG, TikTok, dan WhatsApp (privat hanya untuk Admin). Langsung terkunci aman ke akun Google Anda.
                    </p>
                  </div>
                </div>

                {submitState && (
                  <div
                    className={`dp-status-box ${submitState.type === 'success' ? 'found' : 'not-found'}`}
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
                    <p style={{ margin: '0 0 8px', fontSize: '13px', color: 'var(--ed-ink-2)' }}>{submitState.message}</p>
                    {submitState.needsClaimCode && (
                      <button
                        type="button"
                        className="dp-btn dp-btn-primary"
                        style={{ padding: '7px 12px', fontSize: '12px' }}
                        onClick={() => setAuthFormTab('claim')}
                      >
                        <i className="fas fa-key" />
                        <span>Masukkan Kode Klaim dari Admin →</span>
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={handleRegister} className="dp-form-grid">
              <div>
                <label className="dp-label" htmlFor="dp-name">Nama / Username Member *</label>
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
                  placeholder="Contoh: 085700846152"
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
                  placeholder="Contoh: @adit.tengil"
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
                  placeholder="Contoh: @adit.tengil"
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
              </>
            )}
          </section>
        ) : null}

        {/* ─── BAGIAN 3: DEPOSIT MINIMAL RP 10.000 VIA QRIS + KIRIM WA ──── */}
        <section id="qris" ref={qrisRef} className="dp-card" aria-label="Deposit QRIS Anggota Member">
          <div className="dp-card-head">
            <div>
              <h2 className="dp-card-title">
                <i className="fas fa-qrcode" style={{ fontSize: '1rem' }} />
                <span>Langkah 3 &amp; 4: Deposit via QRIS (Min. Rp 10.000) &amp; Kirim Bukti WA</span>
              </h2>
              <p className="dp-card-desc">
                Sebagai tanda keseriusan ikut lelang. Saldo deposit utuh milik Anda &amp; otomatis bisa memotong total belanja saat menang lelang.
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', alignItems: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <button
                type="button"
                onClick={() => setZoomQris(true)}
                style={{
                  padding: '8px',
                  borderRadius: '12px',
                  border: '1px solid var(--ed-rule-strong)',
                  background: '#ffffff',
                  cursor: 'pointer',
                  display: 'inline-block',
                }}
                title="Klik untuk memperbesar QRIS"
              >
                <img
                  src="/qris.jpeg"
                  alt="QRIS Deposit cans.betta x cupangklaten"
                  style={{ width: '200px', maxWidth: '100%', height: 'auto', display: 'block', borderRadius: '6px' }}
                />
              </button>
              <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--ed-ink-muted)' }}>
                Ketuk gambar QRIS untuk memperbesar
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '13px', lineHeight: 1.65, color: 'var(--ed-ink-2)' }}>
                <strong style={{ color: 'var(--ed-ink)', display: 'block', marginBottom: '4px' }}>
                  Langkah Aktivasi Deposit:
                </strong>
                1. Scan <strong>QRIS</strong> di samping dan transfer minimal <strong>Rp 10.000</strong>.<br />
                2. Screenshot bukti transfer.<br />
                3. Klik tombol di bawah untuk kirim bukti TF ke <strong>WhatsApp Admin</strong>.<br />
                4. Admin akan langsung memverifikasi &amp; menambahkan saldo deposit ke akun Anda.
              </div>

              <a
                href={waDepositUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="dp-btn"
                style={{ background: '#16a34a', color: '#ffffff', width: '100%', padding: '12px 16px' }}
              >
                <i className="fab fa-whatsapp" style={{ fontSize: '16px' }} />
                <span>Kirim Bukti TF ke WhatsApp Admin</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Lightbox Perbesar QRIS */}
      {zoomQris && (
        <div className="ed-modal-backdrop" onClick={() => setZoomQris(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#ffffff', padding: '14px', borderRadius: '14px', maxWidth: '380px', width: '92%', position: 'relative', textAlign: 'center' }}
          >
            <img src="/qris.jpeg" alt="QRIS cans.betta x cupangklaten" style={{ width: '100%', height: 'auto', borderRadius: '8px', display: 'block' }} />
            <button
              type="button"
              onClick={() => setZoomQris(false)}
              className="dp-btn dp-btn-primary"
              style={{ marginTop: '10px', width: '100%', background: '#131519', color: '#ffffff' }}
            >
              Tutup QRIS
            </button>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
