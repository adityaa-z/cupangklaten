'use client';

import React from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import StudioHero from '@/components/StudioHero';
import AchievementStrip from '@/components/AchievementStrip';
import ProductStrip from '@/components/ProductStrip';
import Footer from '@/components/Footer';
import { useSiteSettings } from '@/lib/useSiteSettings';
import '@/app/homepage.css';

export const dynamic = 'force-dynamic';

export default function Home() {
  const { settings } = useSiteSettings();
  const showStrip = settings.show_member_page || settings.show_top_spender_page;

  return (
    <div className="ed-home-page">
      <Navbar />

      {/* 1. Profil Galeri cans.betta x cupangklaten */}
      <StudioHero />

      {/* 2. Prestasi Kontes & Piala (Otomatis sembunyi jika belum ada data) */}
      <AchievementStrip />

      {/* Strip Pendaftaran Anggota Member & Top Spender (Dapat disembunyikan dari Admin Panel) */}
      {showStrip && (
        <section aria-label="Pendaftaran Anggota Member" className="ed-member-bar-section">
          <div className="ed-member-bar-inner">
            <div className="ed-member-bar-copy">
              <span className="ed-strip-kicker">
                <i className="fas fa-id-card" style={{ fontSize: '9.5px' }} />
                <span>ANGGOTA MEMBER · CANS.BETTA X CUPANGKLATEN</span>
              </span>
              <p className="ed-member-bar-text">
                {settings.show_member_page
                  ? 'Daftar sekali untuk cek status keanggotaan & pencatatan transaksi lebih cepat.'
                  : 'Pantau peringkat kolektor dengan akumulasi belanja tertinggi di cans.betta x cupangklaten.'}
              </p>
            </div>
            <div className="ed-member-bar-actions">
              {settings.show_member_page && (
                <Link href="/daftar-peserta" className="ed-member-cta-primary">
                  <span>Daftar / Cek Status Member</span>
                  <i className="fas fa-arrow-right" />
                </Link>
              )}
              {settings.show_top_spender_page && (
                <Link href="/top-spender" className="ed-member-cta-ghost">
                  <i className="fas fa-crown" />
                  <span>Top Spender</span>
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 3. Etalase Stok per Kelas: Grade A, Grade B, Grade C, Kolektor */}
      <ProductStrip />

      {/* 4. Kontak, Lokasi, Sosial Media & Navigasi */}
      <Footer />
    </div>
  );
}
