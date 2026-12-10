'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import '@/app/homepage.css';
import '@/app/daftar-peserta/daftar-peserta.css';

const formatRp = (n) => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');

function getVerificationBadge(memberProfile) {
    if (!memberProfile) {
        return { text: 'Belum Daftar Anggota Member', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)', border: 'rgba(251, 191, 36, 0.35)', icon: 'fa-exclamation-circle' };
    }
    if (memberProfile.verification_status === 'verified') {
        return { text: 'Member Terverifikasi Admin', color: 'var(--ed-ok, #34d399)', bg: 'rgba(52, 211, 153, 0.14)', border: 'rgba(52, 211, 153, 0.35)', icon: 'fa-check-circle' };
    }
    if (memberProfile.verification_status === 'rejected') {
        return { text: 'Verifikasi Ditolak · Hubungi Admin', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.35)', icon: 'fa-times-circle' };
    }
    return { text: 'Menunggu Verifikasi Admin', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)', border: 'rgba(251, 191, 36, 0.35)', icon: 'fa-clock' };
}

export default function ProfilPage() {
    const { status } = useSession();
    const router = useRouter();

    const [userData, setUserData] = useState(null);
    const [memberProfile, setMemberProfile] = useState(null);
    const [depositHistory, setDepositHistory] = useState([]);
    const [transactions, setTransactions] = useState([]);
    const [spendingSummary, setSpendingSummary] = useState({ total_tx: 0, total_fish: 0, total_spent: 0 });
    const [loading, setLoading] = useState(true);
    const [showAllDeposits, setShowAllDeposits] = useState(false);

    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState({ name: '', phone: '', address: '', instagram: '', tiktok: '' });
    const [isSaving, setIsSaving] = useState(false);
    const [saveFeedback, setSaveFeedback] = useState(null);

    const fetchProfilData = useCallback(async () => {
        try {
            const res = await fetch('/api/profil/');
            if (res.ok) {
                const data = await res.json();
                setUserData(data.user);
                setMemberProfile(data.memberProfile || null);
                setDepositHistory(data.depositHistory || []);
                setTransactions(data.transactions || []);
                setSpendingSummary(data.spendingSummary || { total_tx: 0, total_fish: 0, total_spent: 0 });
                setEditForm({
                    name: data.memberProfile?.name || data.user?.name || '',
                    phone: data.memberProfile?.whatsapp || data.user?.phone || '',
                    address: data.memberProfile?.city || data.user?.address || '',
                    instagram: data.memberProfile?.instagram || '',
                    tiktok: data.memberProfile?.tiktok || '',
                });
            }
        } catch (err) {
            console.error('Failed to fetch profile', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        } else if (status === 'authenticated') {
            fetchProfilData();
        }
    }, [status, router, fetchProfilData]);

    const handleSaveProfil = async (e) => {
        e.preventDefault();
        setIsSaving(true);
        setSaveFeedback(null);
        try {
            const res = await fetch('/api/profil/edit/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(editForm),
            });
            const data = await res.json();
            if (res.ok) {
                setIsEditing(false);
                setSaveFeedback({ type: 'ok', text: 'Profil berhasil diperbarui dan disinkronkan.' });
                fetchProfilData();
            } else {
                setSaveFeedback({ type: 'err', text: data.error || 'Gagal memperbarui profil.' });
            }
        } catch {
            setSaveFeedback({ type: 'err', text: 'Terjadi kesalahan jaringan.' });
        } finally {
            setIsSaving(false);
        }
    };

    if (status === 'loading' || loading) {
        return (
            <div className="dp-page">
                <Navbar />
                <main className="dp-main" style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ textAlign: 'center', color: 'var(--ed-ink-muted)', fontSize: '13.5px' }}>
                        <i className="fas fa-spinner fa-spin" style={{ marginRight: '8px' }} />
                        Memuat profil akun Anda...
                    </div>
                </main>
                <Footer />
            </div>
        );
    }

    if (!userData) return null;

    const badge = getVerificationBadge(memberProfile);
    const displayName = memberProfile?.name || userData.name || 'Member';
    const visibleDeposits = showAllDeposits ? depositHistory : depositHistory.slice(0, 5);

    return (
        <div className="dp-page">
            <Navbar />

            <main className="dp-main">
                <section className="dp-hero">
                    <div className="dp-kicker">
                        <i className="fas fa-user-circle" />
                        <span>CANS.BETTA X CUPANGKLATEN · AKUN SAYA</span>
                    </div>
                    <h1 className="dp-title">Profil &amp; Keanggotaan</h1>
                    <p className="dp-subtitle">
                        Kelola data pribadi, pantau saldo deposit, dan lihat riwayat belanja ikan cupang Anda di satu tempat.
                    </p>
                </section>

                {saveFeedback && !isEditing && (
                    <div
                        className={`dp-status-box ${saveFeedback.type === 'ok' ? 'found' : 'not-found'}`}
                        style={{ marginTop: 0, marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}
                    >
                        <span style={{ fontSize: '13px', color: 'var(--ed-ink)' }}>
                            <i className={`fas ${saveFeedback.type === 'ok' ? 'fa-check-circle' : 'fa-exclamation-circle'}`} style={{ marginRight: '8px', color: saveFeedback.type === 'ok' ? 'var(--ed-ok, #34d399)' : '#ef4444' }} />
                            {saveFeedback.text}
                        </span>
                        <button
                            type="button"
                            onClick={() => setSaveFeedback(null)}
                            style={{ background: 'none', border: 'none', color: 'var(--ed-ink-muted)', cursor: 'pointer', fontSize: '14px' }}
                            aria-label="Tutup notifikasi"
                        >
                            ×
                        </button>
                    </div>
                )}

                {/* ─── KARTU 1: PROFIL AKUN & DATA MEMBER ─────────────────────── */}
                <section className="dp-card" aria-label="Informasi Akun">
                    <div className="dp-card-head" style={{ alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                            <div
                                style={{
                                    width: '56px',
                                    height: '56px',
                                    borderRadius: '50%',
                                    background: 'var(--ed-ink)',
                                    color: 'var(--ed-bg)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontFamily: 'var(--font-serif), Georgia, serif',
                                    fontSize: '1.5rem',
                                    fontWeight: 700,
                                    flexShrink: 0,
                                }}
                            >
                                {displayName.charAt(0).toUpperCase()}
                            </div>
                            <div style={{ minWidth: 0 }}>
                                <h2 className="dp-card-title" style={{ marginBottom: '6px' }}>
                                    <span>{displayName}</span>
                                </h2>
                                <span
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        padding: '4px 10px',
                                        borderRadius: '999px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        letterSpacing: '0.04em',
                                        color: badge.color,
                                        background: badge.bg,
                                        border: `1px solid ${badge.border}`,
                                    }}
                                >
                                    <i className={`fas ${badge.icon}`} />
                                    <span>{badge.text}</span>
                                </span>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                className="dp-btn dp-btn-outline"
                                style={{ padding: '8px 14px', fontSize: '12px' }}
                                onClick={() => {
                                    setSaveFeedback(null);
                                    setIsEditing(true);
                                }}
                            >
                                <i className="fas fa-pen" />
                                <span>Edit Profil</span>
                            </button>
                            <button
                                type="button"
                                className="dp-btn dp-btn-outline"
                                style={{ padding: '8px 14px', fontSize: '12px', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                                onClick={() => signOut({ callbackUrl: '/' })}
                            >
                                <i className="fas fa-sign-out-alt" />
                                <span>Keluar</span>
                            </button>
                        </div>
                    </div>

                    <div className="dp-match-item" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
                        <div className="dp-match-field">
                            <span>Email Akun</span>
                            <strong style={{ wordBreak: 'break-all' }}>{userData.email}</strong>
                        </div>
                        <div className="dp-match-field">
                            <span>WhatsApp (Privat)</span>
                            <strong>{memberProfile?.whatsapp || userData.phone || 'Belum diisi'}</strong>
                        </div>
                        <div className="dp-match-field">
                            <span>Domisili / Alamat</span>
                            <strong>{memberProfile?.city || userData.address || 'Belum diisi'}</strong>
                        </div>
                        <div className="dp-match-field">
                            <span>Instagram</span>
                            <strong>{memberProfile?.instagram || '-'}</strong>
                        </div>
                        <div className="dp-match-field">
                            <span>TikTok</span>
                            <strong>{memberProfile?.tiktok || '-'}</strong>
                        </div>
                        <div className="dp-match-field">
                            <span>Bergabung Sejak</span>
                            <strong>
                                {new Date(memberProfile?.created_at || userData.created_at).toLocaleDateString('id-ID', {
                                    day: 'numeric',
                                    month: 'long',
                                    year: 'numeric',
                                })}
                            </strong>
                        </div>
                    </div>
                </section>

                {/* ─── KARTU 2: SALDO DEPOSIT & MUTASI ────────────────────────── */}
                <section className="dp-card" aria-label="Saldo Deposit Member">
                    <div className="dp-card-head">
                        <div>
                            <h2 className="dp-card-title">
                                <i className="fas fa-wallet" style={{ fontSize: '1rem', color: 'var(--ed-ok, #34d399)' }} />
                                <span>Saldo Deposit Member</span>
                            </h2>
                            <p className="dp-card-desc">
                                Saldo bersifat pribadi (hanya Anda &amp; Admin yang dapat melihat nominalnya) dan otomatis bisa memotong total belanja.
                            </p>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <Link
                                href={memberProfile ? '/daftar-peserta#qris' : '/daftar-peserta'}
                                className="dp-btn dp-btn-primary"
                                style={{ padding: '8px 14px', fontSize: '12px' }}
                            >
                                <i className={memberProfile ? 'fas fa-qrcode' : 'fas fa-user-plus'} />
                                <span>{memberProfile ? 'Top-Up via QRIS' : 'Daftar Anggota Member'}</span>
                            </Link>
                            <Link
                                href="/top-spender"
                                className="dp-btn dp-btn-outline"
                                style={{ padding: '8px 14px', fontSize: '12px' }}
                            >
                                <i className="fas fa-crown" style={{ color: '#fbbf24' }} />
                                <span>Top Spender</span>
                            </Link>
                        </div>
                    </div>

                    {memberProfile ? (
                        <>
                            <div className="dp-match-item" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
                                <div className="dp-match-field">
                                    <span>Saldo Deposit Aktif</span>
                                    <strong
                                        style={{
                                            fontFamily: 'var(--font-mono), monospace',
                                            fontSize: '1.25rem',
                                            color: memberProfile.deposit_balance >= 10000 ? 'var(--ed-ok, #34d399)' : '#fbbf24',
                                        }}
                                    >
                                        {formatRp(memberProfile.deposit_balance)}
                                    </strong>
                                </div>
                                <div className="dp-match-field">
                                    <span>Status Siap Lelang</span>
                                    <strong style={{ color: memberProfile.deposit_balance >= 10000 ? 'var(--ed-ok, #34d399)' : '#fbbf24' }}>
                                        {memberProfile.deposit_balance >= 10000 ? 'Aktif (Siap Ikut Lelang)' : 'Minimal Deposit Rp 10.000'}
                                    </strong>
                                </div>
                                <div className="dp-match-field">
                                    <span>Username Member</span>
                                    <strong>{memberProfile.name}</strong>
                                </div>
                            </div>

                            {depositHistory.length > 0 && (
                                <div style={{ marginTop: '16px', borderTop: '1px solid var(--ed-rule)', paddingTop: '14px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                        <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--ed-ink-muted)' }}>
                                            Riwayat Mutasi Deposit ({depositHistory.length})
                                        </span>
                                        {depositHistory.length > 5 && (
                                            <button
                                                type="button"
                                                className="dp-btn dp-btn-outline"
                                                style={{ padding: '4px 10px', fontSize: '11px' }}
                                                onClick={() => setShowAllDeposits((s) => !s)}
                                            >
                                                {showAllDeposits ? 'Tampilkan Ringkas' : `Lihat Semua (${depositHistory.length})`}
                                            </button>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                        {visibleDeposits.map((h) => {
                                            const isTopup = h.type === 'topup';
                                            return (
                                                <div
                                                    key={h.id}
                                                    style={{
                                                        display: 'flex',
                                                        justifyContent: 'space-between',
                                                        alignItems: 'center',
                                                        gap: '10px',
                                                        padding: '10px 12px',
                                                        borderRadius: '9px',
                                                        background: 'var(--ed-bg-elevated)',
                                                        border: '1px solid var(--ed-rule)',
                                                        fontSize: '12.5px',
                                                    }}
                                                >
                                                    <div>
                                                        <div style={{ fontWeight: 600, color: 'var(--ed-ink)' }}>
                                                            {h.notes || (isTopup ? 'Tambah Deposit' : 'Potong Deposit')}
                                                        </div>
                                                        <div style={{ fontSize: '11px', color: 'var(--ed-ink-muted)', marginTop: '2px' }}>
                                                            {new Date(h.created_at).toLocaleString('id-ID', {
                                                                day: '2-digit',
                                                                month: 'short',
                                                                year: 'numeric',
                                                                hour: '2-digit',
                                                                minute: '2-digit',
                                                            })}
                                                        </div>
                                                    </div>
                                                    <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono), monospace', flexShrink: 0 }}>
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
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="dp-status-box not-found" style={{ marginTop: 0 }}>
                            <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--ed-ink-2)' }}>
                                Akun Google Anda belum terhubung dengan data <strong>Anggota Member</strong>. Daftar sekali di halaman Anggota Member agar saldo deposit &amp; riwayat transaksi Anda tampil otomatis di sini.
                            </p>
                            <Link href="/daftar-peserta" className="dp-btn dp-btn-primary" style={{ padding: '8px 14px', fontSize: '12px' }}>
                                <i className="fas fa-arrow-right" />
                                <span>Daftar Anggota Member</span>
                            </Link>
                        </div>
                    )}
                </section>

                {/* ─── KARTU 3: RINGKASAN & RIWAYAT TRANSAKSI BELANJA ─────────── */}
                <section className="dp-card" aria-label="Riwayat Belanja Saya">
                    <div className="dp-card-head">
                        <div>
                            <h2 className="dp-card-title">
                                <i className="fas fa-shopping-bag" style={{ fontSize: '1rem' }} />
                                <span>Riwayat Belanja &amp; Lelang Saya</span>
                            </h2>
                            <p className="dp-card-desc">
                                Catatan transaksi pembelian ikan cupang yang tercatat pada akun member Anda.
                            </p>
                        </div>
                        <Link href="/" className="dp-btn dp-btn-outline" style={{ padding: '8px 14px', fontSize: '12px' }}>
                            <i className="fas fa-fish" />
                            <span>Lihat Etalase</span>
                        </Link>
                    </div>

                    {memberProfile && (
                        <div
                            className="dp-match-item"
                            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', marginBottom: '16px' }}
                        >
                            <div className="dp-match-field">
                                <span>Total Transaksi</span>
                                <strong style={{ fontFamily: 'var(--font-mono), monospace' }}>{spendingSummary.total_tx}x</strong>
                            </div>
                            <div className="dp-match-field">
                                <span>Total Ikan Diadopsi</span>
                                <strong style={{ fontFamily: 'var(--font-mono), monospace' }}>{spendingSummary.total_fish} ekor</strong>
                            </div>
                            <div className="dp-match-field">
                                <span>Total Belanja</span>
                                <strong style={{ fontFamily: 'var(--font-mono), monospace', color: 'var(--ed-ok, #34d399)' }}>
                                    {formatRp(spendingSummary.total_spent)}
                                </strong>
                            </div>
                        </div>
                    )}

                    {transactions.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--ed-ink-muted)', fontSize: '13px' }}>
                            <i className="fas fa-box-open" style={{ fontSize: '2rem', marginBottom: '10px', opacity: 0.45, display: 'block' }} />
                            <p style={{ margin: '0 0 14px' }}>Belum ada riwayat transaksi yang tercatat.</p>
                            <Link href="/" className="dp-btn dp-btn-primary" style={{ padding: '9px 16px', fontSize: '12.5px' }}>
                                Jelajahi Koleksi Ikan
                            </Link>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {transactions.map((tx) => (
                                <div
                                    key={tx.id}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: '10px',
                                        padding: '12px 14px',
                                        borderRadius: '10px',
                                        background: 'var(--ed-bg-elevated)',
                                        border: '1px solid var(--ed-rule)',
                                    }}
                                >
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <span
                                                style={{
                                                    fontSize: '10.5px',
                                                    fontWeight: 700,
                                                    padding: '2px 8px',
                                                    borderRadius: '999px',
                                                    background: tx.transaction_type === 'Lelang' ? 'rgba(251, 191, 36, 0.14)' : 'rgba(56, 189, 248, 0.14)',
                                                    color: tx.transaction_type === 'Lelang' ? '#fbbf24' : '#38bdf8',
                                                    border: `1px solid ${tx.transaction_type === 'Lelang' ? 'rgba(251, 191, 36, 0.35)' : 'rgba(56, 189, 248, 0.35)'}`,
                                                }}
                                            >
                                                {tx.transaction_type}
                                            </span>
                                            <strong style={{ fontSize: '13px', color: 'var(--ed-ink)' }}>
                                                {tx.qty} ekor
                                            </strong>
                                            <span style={{ fontSize: '11.5px', color: 'var(--ed-ink-muted)' }}>
                                                · {new Date(tx.transaction_date || tx.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                                            </span>
                                        </div>
                                        {tx.notes && (
                                            <div style={{ fontSize: '12px', color: 'var(--ed-ink-2)', marginTop: '4px' }}>
                                                {tx.notes}
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ fontFamily: 'var(--font-mono), monospace', fontWeight: 700, fontSize: '13.5px', color: 'var(--ed-ok, #34d399)' }}>
                                        {formatRp(tx.amount)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </main>

            {/* ─── MODAL EDIT PROFIL (DARK & LIGHT MODE) ─────────────────────── */}
            {isEditing && (
                <div className="ed-modal-backdrop" onClick={() => setIsEditing(false)}>
                    <div
                        className="dp-card"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: '500px', width: '94%', margin: 0, maxHeight: '90vh', overflowY: 'auto' }}
                    >
                        <div className="dp-card-head" style={{ marginBottom: '14px' }}>
                            <h3 className="dp-card-title" style={{ margin: 0 }}>
                                <i className="fas fa-user-edit" style={{ fontSize: '1rem' }} />
                                <span>Edit Profil Akun</span>
                            </h3>
                            <button
                                type="button"
                                onClick={() => setIsEditing(false)}
                                style={{ background: 'none', border: 'none', color: 'var(--ed-ink-muted)', fontSize: '20px', cursor: 'pointer', lineHeight: 1 }}
                                aria-label="Tutup modal"
                            >
                                ×
                            </button>
                        </div>

                        {saveFeedback?.type === 'err' && (
                            <div className="dp-status-box not-found" style={{ marginTop: 0, marginBottom: '14px', padding: '10px 12px' }}>
                                <span style={{ fontSize: '12.5px', color: '#ef4444' }}>{saveFeedback.text}</span>
                            </div>
                        )}

                        <form onSubmit={handleSaveProfil} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div>
                                <label className="dp-label" htmlFor="edit-name">Nama / Username Member *</label>
                                <input
                                    id="edit-name"
                                    type="text"
                                    className="dp-input"
                                    value={editForm.name}
                                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                    required
                                />
                            </div>
                            <div>
                                <label className="dp-label" htmlFor="edit-phone">Nomor WhatsApp *</label>
                                <input
                                    id="edit-phone"
                                    type="tel"
                                    className="dp-input"
                                    value={editForm.phone}
                                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                                    placeholder="Contoh: 085700846152"
                                    required
                                />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                <div>
                                    <label className="dp-label" htmlFor="edit-ig">Instagram</label>
                                    <input
                                        id="edit-ig"
                                        type="text"
                                        className="dp-input"
                                        value={editForm.instagram}
                                        onChange={(e) => setEditForm({ ...editForm, instagram: e.target.value })}
                                        placeholder="@username"
                                    />
                                </div>
                                <div>
                                    <label className="dp-label" htmlFor="edit-tt">TikTok</label>
                                    <input
                                        id="edit-tt"
                                        type="text"
                                        className="dp-input"
                                        value={editForm.tiktok}
                                        onChange={(e) => setEditForm({ ...editForm, tiktok: e.target.value })}
                                        placeholder="@username"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="dp-label" htmlFor="edit-address">Alamat / Kota Domisili *</label>
                                <textarea
                                    id="edit-address"
                                    className="dp-input"
                                    rows={3}
                                    value={editForm.address}
                                    onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                                    placeholder="Contoh: Klaten, Jawa Tengah"
                                    required
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '6px' }}>
                                <button
                                    type="button"
                                    className="dp-btn dp-btn-outline"
                                    onClick={() => setIsEditing(false)}
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    className="dp-btn dp-btn-primary"
                                    disabled={isSaving}
                                >
                                    {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <Footer />
        </div>
    );
}
