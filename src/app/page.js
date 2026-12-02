'use client';

import React from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import StudioHero from '@/components/StudioHero';
import AchievementStrip from '@/components/AchievementStrip';
import ProductStrip from '@/components/ProductStrip';
import Footer from '@/components/Footer';
import '@/app/homepage.css';

export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <div className="ed-home-page">
      <Navbar />

      {/* 1. Profil Galeri cans.betta x cupangklaten */}
      <StudioHero />

      {/* 2. Prestasi Kontes & Piala (Otomatis sembunyi jika belum ada data) */}
      <AchievementStrip />

      {/* Strip Pendaftaran Anggota Member (Di Atas Katalog) */}
      <section aria-label="Pendaftaran Anggota Member" className="ed-member-bar-section">
        <div className="ed-member-bar-inner">
          <div className="ed-member-bar-copy">
            <span className="ed-strip-kicker">
              <i className="fas fa-id-card" style={{ fontSize: '9.5px' }} />
              <span>ANGGOTA MEMBER · CANS.BETTA X CUPANGKLATEN</span>
            </span>
            <p className="ed-member-bar-text">
              Daftar sekali untuk cek status keanggotaan &amp; pencatatan transaksi lebih cepat.
            </p>
          </div>
          <div className="ed-member-bar-actions">
            <Link href="/daftar-peserta" className="ed-member-cta-primary">
              <span>Daftar / Cek Status Member</span>
              <i className="fas fa-arrow-right" />
            </Link>
            <Link href="/top-spender" className="ed-member-cta-ghost">
              <i className="fas fa-crown" />
              <span>Top Spender</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Etalase Stok per Kelas: Grade A, Grade B, Grade C, Kolektor */}
      <ProductStrip />

      {/* 4. Kontak, Lokasi, Sosial Media & Navigasi */}
      <Footer />
    </div>
  );
}
