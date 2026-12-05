'use client';

import React from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import TopSpenderBoard from '@/components/TopSpenderBoard';
import { useSiteSettings } from '@/lib/useSiteSettings';
import '@/app/homepage.css';
import '@/app/daftar-peserta/daftar-peserta.css';

export default function TopSpenderPage() {
  const { settings, loaded } = useSiteSettings();

  if (loaded && !settings.show_top_spender_page) {
    return (
      <div className="dp-page">
        <Navbar />
        <main className="dp-main" style={{ maxWidth: '640px', minHeight: '65vh', display: 'flex', alignItems: 'center' }}>
          <section className="dp-card" style={{ width: '100%', textAlign: 'center', padding: '36px 24px' }}>
            <i className="fas fa-eye-slash" style={{ fontSize: '2rem', color: 'var(--ed-ink-muted)', marginBottom: '12px' }} />
            <h1 className="dp-title" style={{ fontSize: '1.5rem', marginBottom: '8px' }}>
              Halaman Top Spender Sedang Disembunyikan
            </h1>
            <p className="dp-subtitle" style={{ marginBottom: '20px' }}>
              Halaman leaderboard Top Spender sedang dinonaktifkan sementara oleh Admin. Silakan cek kembali nanti atau lihat etalase koleksi ikan kami.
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

      <main className="dp-main" style={{ maxWidth: '1040px' }}>
        <section className="dp-hero">
          <div className="dp-kicker">
            <i className="fas fa-crown" style={{ color: '#fbbf24' }} />
            <span>LEADERBOARD · CANS.BETTA X CUPANGKLATEN</span>
          </div>
          <h1 className="dp-title">Top Spender Kolektor</h1>
          <p className="dp-subtitle">
            Peringkat pembeli dengan akumulasi belanja tertinggi berdasarkan periode yang dipilih.
          </p>
          {settings.show_member_page && (
            <div style={{ marginTop: '14px' }}>
              <Link href="/daftar-peserta" className="dp-btn dp-btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px' }}>
                <i className="fas fa-id-card" />
                <span>Daftar / Cek Status Member</span>
              </Link>
            </div>
          )}
        </section>

        <TopSpenderBoard />
      </main>

      <Footer />
    </div>
  );
}
