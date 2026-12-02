'use client';

import React from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import TopSpenderBoard from '@/components/TopSpenderBoard';
import '@/app/homepage.css';
import '@/app/daftar-peserta/daftar-peserta.css';

export default function TopSpenderPage() {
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
          <div style={{ marginTop: '14px' }}>
            <Link href="/daftar-peserta" className="dp-btn dp-btn-outline" style={{ padding: '8px 14px', fontSize: '12.5px' }}>
              <i className="fas fa-id-card" />
              <span>Daftar / Cek Status Peserta</span>
            </Link>
          </div>
        </section>

        <TopSpenderBoard />
      </main>

      <Footer />
    </div>
  );
}
