'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import {
  RACK_KEYS,
  RACKS_META,
  getRackSlots,
  getAccountBadge,
  formatShortPrice,
  formatRp,
} from '@/lib/rackConfig';
import './rak.css';

function RackShowcaseContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [configs, setConfigs] = useState({});
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [activeRack, setActiveRack] = useState('OVERVIEW'); // 'OVERVIEW' | 'RAK_PUTIH' | 'RAK_3_METER' | 'RAK_PERTADEX'
  const [showGrid, setShowGrid] = useState(true);
  const [highlightedSlot, setHighlightedSlot] = useState('');
  const [selectedSlotData, setSelectedSlotData] = useState(null); // { slot, product, rackKey }
  const [mediaIdx, setMediaIdx] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/racks/', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (active) {
            setConfigs(data.configs || {});
            setProducts(data.products || []);
          }
        }
      } catch (err) {
        console.error('Failed to load racks:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  // Map products by `${rack_name}:${slot_code}`
  const productBySlot = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      if (p.rack_name && p.slot_code) {
        map.set(`${p.rack_name}:${String(p.slot_code).toUpperCase()}`, p);
      }
    }
    return map;
  }, [products]);

  // Statistik per rak
  const rackStats = useMemo(() => {
    const stats = {};
    for (const rk of RACK_KEYS) {
      const slots = getRackSlots(rk);
      let ready = 0;
      let sold = 0;
      for (const s of slots) {
        const p = productBySlot.get(`${rk}:${s.code}`);
        if (p) {
          if (p.is_available && p.stock > 0) ready++;
          else sold++;
        }
      }
      stats[rk] = { ready, sold, total: slots.length, empty: slots.length - ready - sold };
    }
    return stats;
  }, [productBySlot]);

  // Deep-link support: /rak?rack=RAK_3_METER&slot=M-12
  useEffect(() => {
    if (loading) return;
    const rackParam = searchParams.get('rack');
    const slotParam = (searchParams.get('slot') || '').toUpperCase();
    if (rackParam && RACK_KEYS.includes(rackParam)) {
      setActiveRack(rackParam);
      if (slotParam) {
        setHighlightedSlot(slotParam);
        const cfg = configs[rackParam] || RACKS_META[rackParam].defaultConfig;
        const slotObj = getRackSlots(rackParam, cfg.grid_rows, cfg.grid_cols).find((s) => s.code === slotParam);
        const prod = productBySlot.get(`${rackParam}:${slotParam}`);
        if (slotObj && prod && prod.is_available && prod.stock > 0) {
          setSelectedSlotData({ rackKey: rackParam, slot: slotObj, product: prod });
          setMediaIdx(0);
        }
      }
    }
  }, [loading, searchParams, configs, productBySlot]);

  const handleSelectRack = (rackKey) => {
    setActiveRack(rackKey);
    setHighlightedSlot('');
    if (rackKey === 'OVERVIEW') {
      router.replace('/rak', { scroll: false });
    } else {
      router.replace(`/rak?rack=${rackKey}`, { scroll: false });
    }
  };

  // Active rack config & slots
  const activeMeta = activeRack !== 'OVERVIEW' ? RACKS_META[activeRack] : null;
  const activeCfg = activeMeta
    ? {
        image_url: configs[activeRack]?.image_url || activeMeta.defaultImage,
        grid_rows: configs[activeRack]?.grid_rows || activeMeta.defaultConfig.grid_rows,
        grid_cols: configs[activeRack]?.grid_cols || activeMeta.defaultConfig.grid_cols,
        pad_top: configs[activeRack]?.pad_top ?? activeMeta.defaultConfig.pad_top,
        pad_bottom: configs[activeRack]?.pad_bottom ?? activeMeta.defaultConfig.pad_bottom,
        pad_left: configs[activeRack]?.pad_left ?? activeMeta.defaultConfig.pad_left,
        pad_right: configs[activeRack]?.pad_right ?? activeMeta.defaultConfig.pad_right,
        gap_x: configs[activeRack]?.gap_x ?? activeMeta.defaultConfig.gap_x,
        gap_y: configs[activeRack]?.gap_y ?? activeMeta.defaultConfig.gap_y,
      }
    : null;

  const activeSlots = useMemo(() => {
    if (!activeMeta || !activeCfg) return [];
    return getRackSlots(activeRack, activeCfg.grid_rows, activeCfg.grid_cols);
  }, [activeMeta, activeCfg, activeRack]);

  // Daftar slot READY di rak aktif untuk tombol Sebelumnya / Berikutnya di modal
  const readySlotsInRack = useMemo(() => {
    if (!activeMeta) return [];
    return activeSlots
      .map((slot) => ({
        slot,
        product: productBySlot.get(`${activeRack}:${slot.code}`),
      }))
      .filter((entry) => entry.product && entry.product.is_available && entry.product.stock > 0);
  }, [activeMeta, activeSlots, productBySlot, activeRack]);

  const navigateModalSlot = (dir) => {
    if (!selectedSlotData || readySlotsInRack.length <= 1) return;
    const idx = readySlotsInRack.findIndex((e) => e.slot.code === selectedSlotData.slot.code);
    if (idx === -1) return;
    const nextIdx = (idx + dir + readySlotsInRack.length) % readySlotsInRack.length;
    const next = readySlotsInRack[nextIdx];
    setSelectedSlotData({ rackKey: activeRack, slot: next.slot, product: next.product });
    setHighlightedSlot(next.slot.code);
    setMediaIdx(0);
  };

  const modalMediaList = useMemo(() => {
    if (!selectedSlotData?.product) return [];
    const p = selectedSlotData.product;
    return [p.img, p.img2, p.img3, p.img4].filter(Boolean);
  }, [selectedSlotData]);

  const overviewImage = configs.OVERVIEW?.image_url || '/rak/rak-3-meter.jpg';

  return (
    <div className="rk-page">
      <Navbar />

      <main className="rk-main">
        <section className="rk-hero">
          <div className="rk-kicker">
            <i className="fas fa-th-large" />
            <span>INTERACTIVE RACK SHOWCASE · CANS.BETTA X CUPANGKLATEN</span>
          </div>
          <h1 className="rk-title">Virtual Rak Galeri Live</h1>
          <p className="rk-subtitle">
            Lihat langsung foto asli rak display di galeri kami. Pilih rak, ketuk kotak soliter berstatus <strong style={{ color: '#6ee7b7' }}>READY</strong> untuk melihat foto &amp; detail ikan, lalu booking cepat via WhatsApp.
          </p>
        </section>

        {/* Tab Navigasi Cepat (Mobile Friendly) */}
        <div className="rk-tabs" role="tablist" aria-label="Pilih Rak Display">
          <button
            type="button"
            className={`rk-tab ${activeRack === 'OVERVIEW' ? 'active' : ''}`}
            onClick={() => handleSelectRack('OVERVIEW')}
          >
            <i className="fas fa-layer-group" />
            <span>Semua Rak</span>
          </button>
          {RACK_KEYS.map((rk) => (
            <button
              key={rk}
              type="button"
              className={`rk-tab ${activeRack === rk ? 'active' : ''}`}
              onClick={() => handleSelectRack(rk)}
            >
              <span>{RACKS_META[rk].shortName}</span>
              <span className="rk-tab-count">
                {rackStats[rk]?.ready || 0}/{RACKS_META[rk].totalSlots}
              </span>
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '64px 16px', color: '#a1a1aa', fontSize: '13.5px' }}>
            <i className="fas fa-spinner fa-spin" style={{ marginRight: '8px' }} />
            Memuat tampilan Virtual Rak &amp; stok terkini...
          </div>
        ) : activeRack === 'OVERVIEW' ? (
          /* ─── LANGKAH 1: OVERVIEW GALERI & 3 HOTSPOT RAK ──────────────── */
          <>
            <div className="rk-panorama-wrap">
              <img
                src={overviewImage}
                alt="Panorama Galeri Rak cans.betta x cupangklaten"
                className="rk-panorama-img"
              />
              {RACK_KEYS.map((rk) => {
                const meta = RACKS_META[rk];
                const st = rackStats[rk] || { ready: 0, total: meta.totalSlots };
                return (
                  <button
                    key={rk}
                    type="button"
                    className="rk-hotspot"
                    style={{
                      left: `${meta.hotspot.left}%`,
                      top: `${meta.hotspot.top}%`,
                      width: `${meta.hotspot.width}%`,
                      height: `${meta.hotspot.height}%`,
                    }}
                    onClick={() => handleSelectRack(rk)}
                  >
                    <span className="rk-hotspot-title">{meta.name}</span>
                    <span className="rk-hotspot-sub">{meta.priceRange}</span>
                    <span className="rk-hotspot-pill">
                      {st.ready} Ready / {st.total} Slot
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rk-overview-grid">
              {RACK_KEYS.map((rk) => {
                const meta = RACKS_META[rk];
                const st = rackStats[rk] || { ready: 0, sold: 0, total: meta.totalSlots };
                const imgUrl = configs[rk]?.image_url || meta.defaultImage;
                const isPremium = rk === 'RAK_PERTADEX';
                return (
                  <button
                    key={rk}
                    type="button"
                    className="rk-overview-card"
                    onClick={() => handleSelectRack(rk)}
                  >
                    <div className="rk-overview-card-media">
                      <img src={imgUrl} alt={meta.name} loading="lazy" />
                      <span
                        style={{
                          position: 'absolute',
                          top: '10px',
                          left: '10px',
                          padding: '3px 9px',
                          borderRadius: '999px',
                          background: 'rgba(10, 10, 10, 0.82)',
                          border: `1px solid ${isPremium ? 'rgba(251, 191, 36, 0.55)' : 'rgba(52, 211, 153, 0.5)'}`,
                          color: isPremium ? '#fde68a' : '#6ee7b7',
                          fontSize: '10.5px',
                          fontFamily: 'var(--font-mono), monospace',
                          fontWeight: 700,
                        }}
                      >
                        {meta.accountBadge}
                      </span>
                      <span
                        style={{
                          position: 'absolute',
                          bottom: '10px',
                          right: '10px',
                          padding: '3px 9px',
                          borderRadius: '999px',
                          background: 'rgba(16, 185, 129, 0.9)',
                          color: '#052e16',
                          fontSize: '10.5px',
                          fontFamily: 'var(--font-mono), monospace',
                          fontWeight: 800,
                        }}
                      >
                        {st.ready} Ready · {st.total} Slot
                      </span>
                    </div>
                    <div className="rk-overview-card-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: '1.25rem' }}>
                          {meta.name}
                        </strong>
                        <span style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '11.5px', color: '#fbbf24', fontWeight: 700 }}>
                          {meta.priceRange}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#a1a1aa', lineHeight: 1.5 }}>
                        {meta.description}
                      </div>
                      <div style={{ marginTop: '4px', fontSize: '11.5px', fontFamily: 'var(--font-mono), monospace', color: '#e4e4e7', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span>{meta.tierSummary}</span>
                        <span style={{ color: '#fbbf24' }}>Buka Rak →</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          /* ─── LANGKAH 2: DETAIL RAK & GRID SOLITER INTERAKTIF ─────────── */
          <>
            <div className="rk-detail-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button type="button" className="rk-btn" onClick={() => handleSelectRack('OVERVIEW')}>
                  <i className="fas fa-arrow-left" />
                  <span>Semua Rak</span>
                </button>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '15px', color: '#ffffff' }}>
                    {activeMeta.name}{' '}
                    <span style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '11.5px', color: '#fbbf24', marginLeft: '6px' }}>
                      {activeMeta.priceRange}
                    </span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#a1a1aa' }}>
                    {activeMeta.tierSummary} · {rackStats[activeRack]?.ready || 0} Ready · {rackStats[activeRack]?.sold || 0} Terjual · {rackStats[activeRack]?.empty || 0} Kosong
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div className="rk-legend">
                  <span className="rk-legend-item">
                    <span className="rk-dot" style={{ background: '#34d399' }} /> Ready
                  </span>
                  <span className="rk-legend-item">
                    <span className="rk-dot" style={{ background: '#fbbf24' }} /> Kontes (&gt;75k)
                  </span>
                  <span className="rk-legend-item">
                    <span className="rk-dot" style={{ background: '#ef4444' }} /> Terjual
                  </span>
                  <span className="rk-legend-item">
                    <span className="rk-dot" style={{ background: '#52525b' }} /> Kosong
                  </span>
                </div>
                <button
                  type="button"
                  className={`rk-btn ${showGrid ? '' : 'rk-btn-primary'}`}
                  onClick={() => setShowGrid((g) => !g)}
                >
                  <i className={`fas ${showGrid ? 'fa-eye-slash' : 'fa-border-all'}`} />
                  <span>{showGrid ? 'Sembunyikan Grid' : 'Tampilkan Grid'}</span>
                </button>
              </div>
            </div>

            {activeRack !== 'RAK_PERTADEX' && (
              <div className="rk-mobile-hint">
                <i className="fas fa-arrows-alt-h" />
                <span>Geser kiri / kanan pada foto rak di bawah untuk memilih kotak soliter dengan mudah.</span>
              </div>
            )}

            <div className="rk-canvas-scroll">
              <div
                className={`rk-canvas-stage ${activeRack === 'RAK_PERTADEX' ? 'tall-rack' : 'wide-mobile'}`}
              >
                <img
                  src={activeCfg.image_url}
                  alt={activeMeta.name}
                  className="rk-canvas-img"
                />

                <div
                  className={`rk-grid-overlay ${showGrid ? '' : 'hidden-grid'}`}
                  style={{
                    gridTemplateColumns: `repeat(${activeCfg.grid_cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${activeCfg.grid_rows}, minmax(0, 1fr))`,
                    paddingTop: `${activeCfg.pad_top}%`,
                    paddingBottom: `${activeCfg.pad_bottom}%`,
                    paddingLeft: `${activeCfg.pad_left}%`,
                    paddingRight: `${activeCfg.pad_right}%`,
                    columnGap: `${activeCfg.gap_x}px`,
                    rowGap: `${activeCfg.gap_y}px`,
                  }}
                >
                  {activeSlots.map((slot) => {
                    const product = productBySlot.get(`${activeRack}:${slot.code}`);
                    const isReady = !!(product && product.is_available && product.stock > 0);
                    const isSold = !!(product && (!product.is_available || product.stock <= 0));
                    const isPremium = product
                      ? getAccountBadge(product.price, activeRack).isPremium
                      : activeRack === 'RAK_PERTADEX';
                    const isHighlighted = highlightedSlot === slot.code;

                    const stateClass = isReady
                      ? `ready ${isPremium ? 'premium' : ''}`
                      : isSold
                        ? 'sold'
                        : 'empty';

                    return (
                      <button
                        key={slot.code}
                        type="button"
                        className={`rk-slot ${stateClass} ${isHighlighted ? 'highlighted' : ''}`}
                        onClick={() => {
                          if (!isReady) return;
                          setSelectedSlotData({ rackKey: activeRack, slot, product });
                          setHighlightedSlot(slot.code);
                          setMediaIdx(0);
                        }}
                        title={
                          isReady
                            ? `${slot.code} · ${product.variant || product.code} (${formatRp(product.price)})`
                            : isSold
                              ? `${slot.code} · Terjual`
                              : `${slot.code} · Kosong`
                        }
                      >
                        <span className="rk-slot-code">{slot.code}</span>
                        {isReady ? (
                          <span className="rk-slot-price">{formatShortPrice(product.price)}</span>
                        ) : isSold ? (
                          <span className="rk-slot-status-tag">TERJUAL</span>
                        ) : (
                          <span className="rk-slot-status-tag">KOSONG</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* ─── LANGKAH 3: MODAL / BOTTOM DRAWER DETAIL IKAN ────────────────── */}
      {selectedSlotData && selectedSlotData.product && (() => {
        const { rackKey, slot, product } = selectedSlotData;
        const meta = RACKS_META[rackKey];
        const fishName = product.variant || product.code || 'Ikan Cupang';
        const badge = getAccountBadge(product.price, rackKey);
        const waText = `Halo admin, saya tertarik dengan ikan di ${meta.name} kode slot ${slot.code} (${fishName} - ${formatRp(product.price)}). Apakah masih ready?`;
        const waUrl = `https://wa.me/6285700846152?text=${encodeURIComponent(waText)}`;
        const currentMedia = modalMediaList[mediaIdx] || '/logo-cansbetta.jpg';

        return (
          <div className="rk-modal-backdrop" onClick={() => setSelectedSlotData(null)}>
            <div className="rk-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="rk-modal-media">
                {product.is_video && mediaIdx === 0 ? (
                  <video src={currentMedia} controls autoPlay loop muted playsInline />
                ) : (
                  <img src={currentMedia} alt={fishName} />
                )}

                <button
                  type="button"
                  onClick={() => setSelectedSlotData(null)}
                  aria-label="Tutup"
                  style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: 'rgba(10,10,10,0.82)',
                    color: '#ffffff',
                    cursor: 'pointer',
                    fontSize: '14px',
                  }}
                >
                  <i className="fas fa-times" />
                </button>

                {modalMediaList.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setMediaIdx((i) => (i === 0 ? modalMediaList.length - 1 : i - 1))}
                      style={{
                        position: 'absolute',
                        left: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        border: '1px solid rgba(255,255,255,0.2)',
                        background: 'rgba(10,10,10,0.75)',
                        color: '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <i className="fas fa-chevron-left" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaIdx((i) => (i + 1) % modalMediaList.length)}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        border: '1px solid rgba(255,255,255,0.2)',
                        background: 'rgba(10,10,10,0.75)',
                        color: '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <i className="fas fa-chevron-right" />
                    </button>
                  </>
                )}
              </div>

              <div className="rk-modal-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                  <span style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '11px', color: '#fbbf24', fontWeight: 700 }}>
                    {meta.name} • Baris {slot.row} • Slot {slot.code}
                  </span>
                  <a
                    href={badge.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '3px 9px',
                      borderRadius: '999px',
                      background: badge.isPremium ? 'rgba(251, 191, 36, 0.16)' : 'rgba(52, 211, 153, 0.14)',
                      border: `1px solid ${badge.isPremium ? 'rgba(251, 191, 36, 0.45)' : 'rgba(52, 211, 153, 0.4)'}`,
                      color: badge.isPremium ? '#fde68a' : '#6ee7b7',
                      fontSize: '11px',
                      fontFamily: 'var(--font-mono), monospace',
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    <i className="fab fa-instagram" />
                    <span>{badge.handle}</span>
                  </a>
                </div>

                <h3 style={{ margin: '0 0 6px', fontFamily: 'var(--font-serif), Georgia, serif', fontSize: '1.5rem', color: '#ffffff' }}>
                  {fishName}
                </h3>

                <div style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '1.35rem', fontWeight: 800, color: '#34d399' }}>
                  {formatRp(product.price)}
                </div>

                <div className="rk-spec-grid">
                  <div className="rk-spec-cell">
                    <span>Kode Ikan</span>
                    <strong>{product.code || '-'}</strong>
                  </div>
                  <div className="rk-spec-cell">
                    <span>Ukuran</span>
                    <strong>{product.size || '-'}</strong>
                  </div>
                  <div className="rk-spec-cell">
                    <span>Umur</span>
                    <strong>{product.age || '-'}</strong>
                  </div>
                  <div className="rk-spec-cell">
                    <span>Kelamin</span>
                    <strong>{product.gender || '-'}</strong>
                  </div>
                </div>

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rk-btn rk-btn-wa"
                  style={{ width: '100%', padding: '12px 16px', fontSize: '13.5px', marginBottom: '10px' }}
                >
                  <i className="fab fa-whatsapp" style={{ fontSize: '17px' }} />
                  <span>Tanya / Booking via WhatsApp</span>
                </a>

                <div style={{ display: 'flex', gap: '8px', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="rk-btn"
                    style={{ flex: 1, fontSize: '12px' }}
                    disabled={readySlotsInRack.length <= 1}
                    onClick={() => navigateModalSlot(-1)}
                  >
                    <i className="fas fa-chevron-left" />
                    <span>Slot Sebelumnya</span>
                  </button>
                  <button
                    type="button"
                    className="rk-btn"
                    style={{ flex: 1, fontSize: '12px' }}
                    disabled={readySlotsInRack.length <= 1}
                    onClick={() => navigateModalSlot(1)}
                  >
                    <span>Slot Berikutnya</span>
                    <i className="fas fa-chevron-right" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <Footer />
    </div>
  );
}

export default function RakPage() {
  return (
    <Suspense
      fallback={
        <div className="rk-page" style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ color: '#a1a1aa', fontSize: '13.5px' }}>Memuat Virtual Rak...</div>
        </div>
      }
    >
      <RackShowcaseContent />
    </Suspense>
  );
}
