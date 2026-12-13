'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { RACK_KEYS, RACKS_META, getRackSlots } from '@/lib/rackConfig';
import '@/app/homepage.css';

const HERO_RACK_ORDER = ['RAK_3_METER', 'RAK_PUTIH', 'RAK_PERTADEX'];

export default function StudioHero() {
  const [configs, setConfigs] = useState({});
  const [products, setProducts] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadRacks() {
      try {
        const res = await fetch('/api/racks/', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setConfigs(data.configs || {});
          setProducts(data.products || []);
        }
      } catch (err) {
        console.error('Hero virtual rack fetch error:', err);
      }
    }
    loadRacks();
    return () => { active = false; };
  }, []);

  // Auto-slide smoothly across the 3 real racks
  useEffect(() => {
    if (isHovered) return;
    const timer = setInterval(() => {
      setCurrentIdx((prev) => (prev + 1) % HERO_RACK_ORDER.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [isHovered]);

  const readyCounts = useMemo(() => {
    const counts = {};
    for (const rk of RACK_KEYS) {
      counts[rk] = products.filter(
        (p) => p.rack_name === rk && p.slot_code && p.is_available && p.stock > 0
      ).length;
    }
    return counts;
  }, [products]);

  const activeRackKey = HERO_RACK_ORDER[currentIdx] || 'RAK_3_METER';
  const activeMeta = RACKS_META[activeRackKey];
  const activeReady = readyCounts[activeRackKey] || 0;
  const activeTotal = getRackSlots(activeRackKey).length;

  const goPrev = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentIdx((prev) => (prev === 0 ? HERO_RACK_ORDER.length - 1 : prev - 1));
  };
  const goNext = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentIdx((prev) => (prev + 1) % HERO_RACK_ORDER.length);
  };

  return (
    <section aria-label="Profil Galeri cans.betta cupangklaten" className="ed-hero">
      {/* Subtle Architectural Betta Fin & Water Ripple Motion */}
      <div className="ed-hero-ambient" aria-hidden="true">
        <svg className="ed-aquatic-ripple-svg" viewBox="0 0 420 420" fill="none">
          <circle cx="140" cy="140" r="78" stroke="currentColor" strokeWidth="0.9" />
          <circle cx="140" cy="140" r="126" stroke="currentColor" strokeWidth="0.7" strokeDasharray="4 8" />
          <circle cx="140" cy="140" r="180" stroke="currentColor" strokeWidth="0.6" />
        </svg>

        <svg className="ed-aquatic-svg" viewBox="0 0 640 420" fill="none">
          <path
            d="M110 230 C185 182, 278 168, 362 192 C416 105, 518 68, 596 104 C558 158, 558 214, 608 260 C532 322, 434 338, 368 272 C292 294, 198 282, 110 230 Z"
            stroke="currentColor"
            strokeWidth="1.15"
          />
          <path d="M204 226 C296 205, 424 176, 568 122" stroke="currentColor" strokeWidth="0.8" />
          <path d="M214 234 C312 226, 436 226, 586 244" stroke="currentColor" strokeWidth="0.8" />
          <path d="M224 244 C316 254, 426 274, 534 294" stroke="currentColor" strokeWidth="0.7" strokeDasharray="3 6" />
          <path d="M32 332 Q180 296, 330 332 T628 332" stroke="currentColor" strokeWidth="0.75" />
          <path d="M68 360 Q216 328, 364 360 T640 360" stroke="currentColor" strokeWidth="0.6" strokeDasharray="5 8" />
        </svg>
      </div>

      <div className="ed-hero-inner">
        <div className="ed-hero-grid">
          {/* Virtual Rak Interactive Hero Frame */}
          <div className="ed-hero-frame-wrap">
            <div
              className="ed-hero-frame"
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
            >
              <Link
                href={`/rak?rack=${activeRackKey}`}
                aria-label={`Buka Virtual Rak ${activeMeta.name}`}
                style={{ position: 'absolute', inset: 0, zIndex: 1 }}
              >
                {HERO_RACK_ORDER.map((rk, idx) => {
                  const meta = RACKS_META[rk];
                  const imgUrl = configs[rk]?.image_url || meta.defaultImage;
                  return (
                    <img
                      key={rk}
                      src={imgUrl}
                      alt={`Virtual Rak ${meta.name} cans.betta x cupangklaten`}
                      className={`ed-hero-photo ed-hero-slide ${idx === currentIdx ? 'is-active' : ''}`}
                    />
                  );
                })}
              </Link>

              <div className="ed-hero-photo-scrim" style={{ pointerEvents: 'none', zIndex: 2 }} />

              {/* Top-left Live Virtual Rack Badge */}
              <div
                style={{
                  position: 'absolute',
                  top: '12px',
                  left: '12px',
                  zIndex: 4,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  flexWrap: 'wrap',
                  pointerEvents: 'none',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: 'rgba(10, 10, 10, 0.84)',
                    border: '1px solid rgba(251, 191, 36, 0.45)',
                    color: '#fde68a',
                    fontSize: '10px',
                    fontFamily: 'var(--font-mono), monospace',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                  }}
                >
                  <i className="fas fa-th-large" style={{ fontSize: '9px' }} />
                  <span>VIRTUAL RAK LIVE</span>
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '4px 9px',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.88)',
                    color: '#052e16',
                    fontSize: '10px',
                    fontFamily: 'var(--font-mono), monospace',
                    fontWeight: 800,
                  }}
                >
                  {activeReady} Ready / {activeTotal} Slot
                </span>
              </div>

              <button
                type="button"
                className="ed-hero-nav prev"
                style={{ zIndex: 5 }}
                onClick={goPrev}
                aria-label="Rak sebelumnya"
              >
                <i className="fas fa-chevron-left" />
              </button>
              <button
                type="button"
                className="ed-hero-nav next"
                style={{ zIndex: 5 }}
                onClick={goNext}
                aria-label="Rak berikutnya"
              >
                <i className="fas fa-chevron-right" />
              </button>

              <div className="ed-hero-caption" style={{ zIndex: 5, flexWrap: 'wrap', gap: '8px' }}>
                <span className="ed-hero-caption-left">
                  <i className="fas fa-th" style={{ fontSize: '10px', color: '#fbbf24' }} />
                  <span>
                    {activeMeta.name} · {activeMeta.priceRange}
                  </span>
                </span>

                <Link
                  href={`/rak?rack=${activeRackKey}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 11px',
                    borderRadius: '999px',
                    background: '#f4f4f5',
                    color: '#0a0a0a',
                    fontSize: '11px',
                    fontWeight: 700,
                    textDecoration: 'none',
                    letterSpacing: '0.02em',
                  }}
                >
                  <span>Cek Soliter</span>
                  <i className="fas fa-arrow-right" style={{ fontSize: '9.5px' }} />
                </Link>
              </div>
            </div>

            {/* Quick 3-Rack Switcher Bar directly below Hero Frame */}
            <div style={{ display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap' }}>
              {HERO_RACK_ORDER.map((rk, idx) => {
                const meta = RACKS_META[rk];
                const isActive = idx === currentIdx;
                return (
                  <button
                    key={rk}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    style={{
                      flex: '1 1 95px',
                      padding: '7px 10px',
                      borderRadius: '8px',
                      border: `1px solid ${isActive ? 'rgba(251, 191, 36, 0.7)' : 'var(--ed-rule)'}`,
                      background: isActive ? 'rgba(251, 191, 36, 0.14)' : 'var(--ed-surface)',
                      color: isActive ? '#fbbf24' : 'var(--ed-ink-2)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <span>{meta.shortName}</span>
                    <span style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', opacity: 0.85 }}>
                      ({readyCounts[rk] || 0})
                    </span>
                  </button>
                );
              })}
              <Link
                href="/rak"
                style={{
                  flex: '1 1 120px',
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--ed-ink)',
                  background: 'var(--ed-ink)',
                  color: 'var(--ed-bg)',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <i className="fas fa-th-large" style={{ fontSize: '10px' }} />
                <span>Buka Semua Rak</span>
              </Link>
            </div>
          </div>

          {/* Editorial Brand Copy */}
          <div className="ed-hero-copy">
            <div className="ed-eyebrow">
              <span className="ed-eyebrow-pulse" aria-hidden="true" />
              <span>EST. DESEMBER 2022</span>
              <span className="ed-eyebrow-sep" aria-hidden="true" />
              <span>KLATEN, JAWA TENGAH</span>
            </div>

            <h1 className="ed-hero-title">
              cans.betta x Cupang Klaten — Koleksi Ikan <em>Kelas Kompetisi</em>
            </h1>

            <p className="ed-hero-desc">
              Berdiri sejak <strong>Desember 2022</strong>, <strong>cans.betta x cupangklaten</strong> menghadirkan ikan cupang hias pilihan
              <strong> Kelas Kompetisi</strong> dengan form proporsional, warna seimbang, sirip rapi, dan mental yang bagus. Setiap ikan dirawat
              secara khusus di soliter kaca berukuran besar dengan setting air berkualitas.
            </p>

            {/* Hairline Editorial Ledger */}
            <div className="ed-ledger">
              <div className="ed-ledger-cell">
                <span className="ed-ledger-label">Berdiri Sejak</span>
                <strong className="ed-ledger-val">12-12-2022</strong>
              </div>
              <div className="ed-ledger-cell">
                <span className="ed-ledger-label">Kualitas</span>
                <strong className="ed-ledger-val">Kelas Kompetisi</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
