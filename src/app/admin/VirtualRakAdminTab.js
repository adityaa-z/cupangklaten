'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  RACK_KEYS,
  RACKS_META,
  getRackSlots,
  getAccountBadge,
  formatShortPrice,
  formatRp,
} from '@/lib/rackConfig';
import '../rak/rak.css';

const compressImageToWebp = (file) => {
  return new Promise((resolve) => {
    if (!file || !file.type?.startsWith('image/')) return resolve(file);
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX = 1440;
        let { width, height } = img;
        if (width > height) {
          if (width > MAX) {
            height *= MAX / width;
            width = MAX;
          }
        } else if (height > MAX) {
          width *= MAX / height;
          height = MAX;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            resolve(
              new File([blob], file.name.replace(/\.[^/.]+$/, '') + '.webp', {
                type: 'image/webp',
                lastModified: Date.now(),
              })
            );
          },
          'image/webp',
          0.84
        );
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
  });
};

export default function VirtualRakAdminTab({
  products = [],
  onRefresh,
  onToast,
  onOpenAddProductForSlot,
  onOpenEditProduct,
}) {
  const [configs, setConfigs] = useState({});
  const [loadingCfg, setLoadingCfg] = useState(true);
  const [selectedRack, setSelectedRack] = useState('RAK_PUTIH');
  const [draft, setDraft] = useState(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);

  // Mini modal pilihan slot (Tambah Ikan pakai modal Produk, Edit Ikan, atau Pilih dari Stok)
  const [slotModal, setSlotModal] = useState(null); // { slot, product }
  const [searchFish, setSearchFish] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadConfigs = useCallback(async () => {
    setLoadingCfg(true);
    try {
      const res = await fetch('/api/admin/racks/', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setConfigs(data.configs || {});
      }
    } catch (err) {
      console.error('VirtualRakAdminTab load error:', err);
    } finally {
      setLoadingCfg(false);
    }
  }, []);

  useEffect(() => {
    loadConfigs();
  }, [loadConfigs]);

  useEffect(() => {
    const meta = RACKS_META[selectedRack];
    if (!meta) return;
    const saved = configs[selectedRack];
    setDraft({
      rack_key: selectedRack,
      image_url: saved?.image_url || meta.defaultImage,
      grid_rows: saved?.grid_rows ?? meta.defaultConfig.grid_rows,
      grid_cols: saved?.grid_cols ?? meta.defaultConfig.grid_cols,
      pad_top: saved?.pad_top ?? meta.defaultConfig.pad_top,
      pad_bottom: saved?.pad_bottom ?? meta.defaultConfig.pad_bottom,
      pad_left: saved?.pad_left ?? meta.defaultConfig.pad_left,
      pad_right: saved?.pad_right ?? meta.defaultConfig.pad_right,
      gap_x: saved?.gap_x ?? meta.defaultConfig.gap_x,
      gap_y: saved?.gap_y ?? meta.defaultConfig.gap_y,
    });
  }, [selectedRack, configs]);

  const productBySlot = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      if (!p.is_archived && p.rack_name && p.rack_name !== 'NONE' && p.slot_code) {
        map.set(`${p.rack_name}:${String(p.slot_code).toUpperCase()}`, p);
      }
    }
    return map;
  }, [products]);

  const activeSlots = useMemo(() => {
    if (!draft) return [];
    return getRackSlots(selectedRack, draft.grid_rows, draft.grid_cols);
  }, [selectedRack, draft]);

  const filteredProducts = useMemo(() => {
    const q = searchFish.trim().toLowerCase();
    return products.filter((p) => {
      if (p.is_archived) return false;
      if (!q) return true;
      return (
        (p.code || '').toLowerCase().includes(q) ||
        (p.variant || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        String(p.price || '').includes(q)
      );
    });
  }, [products, searchFish]);

  const handleUploadBg = async (e) => {
    let file = e.target.files?.[0];
    if (!file || !draft) return;
    setUploadingBg(true);
    try {
      if (file.type.startsWith('image/')) {
        file = await compressImageToWebp(file);
      }
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/upload/', { method: 'POST', body: fd });
      const data = await res.json();
      if (res.ok && data.url) {
        setDraft((prev) => ({ ...prev, image_url: data.url }));
        onToast('Foto background rak diupload! Klik "Simpan Kalibrasi Rak".');
      } else {
        onToast(data.error || 'Gagal mengupload foto rak.');
      }
    } catch {
      onToast('Gagal mengupload foto rak.');
    } finally {
      setUploadingBg(false);
      e.target.value = '';
    }
  };

  const handleSaveConfig = async () => {
    if (!draft) return;
    setSavingConfig(true);
    try {
      const res = await fetch('/api/admin/racks/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (res.ok) {
        onToast('Kalibrasi & foto rak berhasil disimpan!');
        await loadConfigs();
      } else {
        onToast('Gagal menyimpan kalibrasi rak.');
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const handleQuickAssign = async (productId) => {
    if (!slotModal) return;
    setAssigning(true);
    try {
      const res = await fetch('/api/admin/racks/', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign',
          product_id: productId,
          rack_name: selectedRack,
          slot_code: slotModal.slot.code,
        }),
      });
      if (res.ok) {
        onToast(`Ikan berhasil dipasang di slot ${slotModal.slot.code}!`);
        setSlotModal(null);
        onRefresh();
      }
    } finally {
      setAssigning(false);
    }
  };

  const handleUnassign = async () => {
    if (!slotModal) return;
    setAssigning(true);
    try {
      const res = await fetch('/api/admin/racks/', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unassign',
          rack_name: selectedRack,
          slot_code: slotModal.slot.code,
        }),
      });
      if (res.ok) {
        onToast(`Slot ${slotModal.slot.code} dikosongkan.`);
        setSlotModal(null);
        onRefresh();
      }
    } finally {
      setAssigning(false);
    }
  };

  const handleToggleSold = async (product) => {
    setAssigning(true);
    try {
      const nextAvail = !(product.is_available && product.stock > 0);
      const res = await fetch('/api/admin/racks/', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle_sold',
          product_id: product.id,
          is_available: nextAvail,
        }),
      });
      if (res.ok) {
        onToast(nextAvail ? 'Status ikan diubah menjadi READY.' : 'Status ikan ditandai TERJUAL.');
        setSlotModal(null);
        onRefresh();
      }
    } finally {
      setAssigning(false);
    }
  };

  if (loadingCfg || !draft) {
    return (
      <div style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--adm-ink-muted)' }}>
        <i className="fas fa-spinner fa-spin" style={{ marginRight: '8px' }} />
        Memuat konfigurasi Virtual Rak...
      </div>
    );
  }

  return (
    <div className="tab-view">
      <div className="dashboard-controls" style={{ marginBottom: '14px' }}>
        <div className="rk-tabs" style={{ marginBottom: 0 }}>
          {RACK_KEYS.map((rk) => (
            <button
              key={rk}
              type="button"
              className={`rk-tab ${selectedRack === rk ? 'active' : ''}`}
              onClick={() => setSelectedRack(rk)}
            >
              <i className="fas fa-th" />
              <span>{RACKS_META[rk].name}</span>
            </button>
          ))}
        </div>
        <Link href={`/rak?rack=${selectedRack}`} target="_blank" className="btn btn-outline" style={{ width: 'auto' }}>
          <i className="fas fa-external-link-alt" /> Lihat Halaman /rak
        </Link>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', alignItems: 'start' }}>
        {/* PANEL KIRI: UPLOAD BACKGROUND & KALIBRASI */}
        <section
          style={{
            background: 'var(--adm-surface)',
            border: '1px solid var(--adm-rule-strong)',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div>
            <h3 style={{ margin: '0 0 4px', fontSize: '14.5px', fontWeight: 700 }}>
              1. Foto Background {RACKS_META[selectedRack].name}
            </h3>
            <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--adm-ink-muted)' }}>
              Upload foto asli rak atau ubah URL gambar.
            </p>
          </div>

          <input type="file" accept="image/*" disabled={uploadingBg} onChange={handleUploadBg} style={{ fontSize: '12px' }} />
          <input
            type="text"
            value={draft.image_url}
            onChange={(e) => setDraft({ ...draft, image_url: e.target.value })}
            placeholder="/rak/rak-putih.jpg"
            style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-bg-elevated)', color: 'var(--adm-ink)', fontSize: '12px' }}
          />

          <hr style={{ border: 0, borderTop: '1px solid var(--adm-rule)', margin: '2px 0' }} />

          <div>
            <h3 style={{ margin: '0 0 4px', fontSize: '14.5px', fontWeight: 700 }}>
              2. Kalibrasi Grid Visual
            </h3>
            <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--adm-ink-muted)' }}>
              Geser slider agar kotak menempel presisi pada soliter.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <label style={{ fontSize: '11.5px' }}>
              Baris
              <input
                type="number"
                min="1"
                max="12"
                value={draft.grid_rows}
                onChange={(e) => setDraft({ ...draft, grid_rows: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                style={{ width: '100%', marginTop: '4px', padding: '6px 8px', borderRadius: '7px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-bg-elevated)', color: 'var(--adm-ink)' }}
              />
            </label>
            <label style={{ fontSize: '11.5px' }}>
              Kolom
              <input
                type="number"
                min="1"
                max="20"
                value={draft.grid_cols}
                onChange={(e) => setDraft({ ...draft, grid_cols: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                style={{ width: '100%', marginTop: '4px', padding: '6px 8px', borderRadius: '7px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-bg-elevated)', color: 'var(--adm-ink)' }}
              />
            </label>
          </div>

          {[
            { key: 'pad_top', label: 'Padding Atas (%)', min: 0, max: 60, step: 0.5 },
            { key: 'pad_bottom', label: 'Padding Bawah (%)', min: 0, max: 60, step: 0.5 },
            { key: 'pad_left', label: 'Padding Kiri (%)', min: 0, max: 40, step: 0.5 },
            { key: 'pad_right', label: 'Padding Kanan (%)', min: 0, max: 40, step: 0.5 },
            { key: 'gap_x', label: 'Gap Kolom (px)', min: 0, max: 30, step: 1 },
            { key: 'gap_y', label: 'Gap Baris (px)', min: 0, max: 48, step: 1 },
          ].map((sl) => (
            <div key={sl.key}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', marginBottom: '2px' }}>
                <span>{sl.label}</span>
                <strong style={{ fontFamily: 'var(--font-mono), monospace', color: '#fbbf24' }}>{draft[sl.key]}</strong>
              </div>
              <input
                type="range"
                min={sl.min}
                max={sl.max}
                step={sl.step}
                value={draft[sl.key]}
                onChange={(e) => setDraft({ ...draft, [sl.key]: Number(e.target.value) })}
                style={{ width: '100%', accentColor: '#fbbf24' }}
              />
            </div>
          ))}

          <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
            <button type="button" className="btn btn-primary" style={{ flex: 2 }} onClick={handleSaveConfig} disabled={savingConfig || uploadingBg}>
              {savingConfig ? 'Menyimpan...' : 'Simpan Kalibrasi Rak'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: 'auto' }}
              onClick={() => {
                const meta = RACKS_META[selectedRack];
                setDraft((prev) => ({ ...prev, image_url: meta.defaultImage, ...meta.defaultConfig }));
              }}
            >
              Reset
            </button>
          </div>
        </section>

        {/* PANEL KANAN: LIVE PREVIEW & KLIK SLOT */}
        <section style={{ gridColumn: 'span 2' }}>
          <div style={{ marginBottom: '10px' }}>
            <strong style={{ fontSize: '14px' }}>
              3. Klik Kotak Slot di {RACKS_META[selectedRack].name} untuk Tambah / Edit Ikan
            </strong>
            <div style={{ fontSize: '11.5px', color: 'var(--adm-ink-muted)' }}>
              Klik kotak slot kosong atau terisi → langsung memanggil form <strong>Tambah Ikan / Edit Produk</strong> yang sama dengan menu Produk!
            </div>
          </div>

          <div className="rk-canvas-scroll">
            <div className={`rk-canvas-stage ${selectedRack === 'RAK_PERTADEX' ? 'tall-rack' : 'wide-mobile'}`}>
              <img src={draft.image_url} alt={RACKS_META[selectedRack].name} className="rk-canvas-img" />
              <div
                className="rk-grid-overlay"
                style={{
                  gridTemplateColumns: `repeat(${draft.grid_cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${draft.grid_rows}, minmax(0, 1fr))`,
                  paddingTop: `${draft.pad_top}%`,
                  paddingBottom: `${draft.pad_bottom}%`,
                  paddingLeft: `${draft.pad_left}%`,
                  paddingRight: `${draft.pad_right}%`,
                  columnGap: `${draft.gap_x}px`,
                  rowGap: `${draft.gap_y}px`,
                }}
              >
                {activeSlots.map((slot) => {
                  const product = productBySlot.get(`${selectedRack}:${slot.code}`);
                  const isReady = !!(product && product.is_available && product.stock > 0);
                  const isSold = !!(product && (!product.is_available || product.stock <= 0));
                  const isPremium = product
                    ? getAccountBadge(product.price, selectedRack).isPremium
                    : selectedRack === 'RAK_PERTADEX';

                  const stateClass = isReady
                    ? `ready ${isPremium ? 'premium' : ''}`
                    : isSold
                      ? 'sold'
                      : 'empty';

                  return (
                    <button
                      key={slot.code}
                      type="button"
                      className={`rk-slot ${stateClass} admin-clickable`}
                      onClick={() => {
                        setSearchFish('');
                        setSlotModal({ slot, product: product || null });
                      }}
                      title={`Kelola slot ${slot.code}`}
                    >
                      <span className="rk-slot-code">{slot.code}</span>
                      {isReady ? (
                        <span className="rk-slot-price">{formatShortPrice(product.price)}</span>
                      ) : isSold ? (
                        <span className="rk-slot-status-tag">TERJUAL</span>
                      ) : (
                        <span className="rk-slot-status-tag">+ ISI</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* MODAL PILIHAN AKSI SLOT -> LANGSUNG PANGGIL CARD "+ TAMBAH IKAN" ASLI */}
      {slotModal && (
        <div className="modal-overlay" onClick={() => setSlotModal(null)}>
          <div className="modal-container" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {RACKS_META[selectedRack].name} · Slot {slotModal.slot.code}
              </h3>
              <button type="button" className="btn-close" onClick={() => setSlotModal(null)}>&times;</button>
            </div>
            <div className="modal-body">
              {slotModal.product ? (
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--adm-bg-elevated)', border: '1px solid var(--adm-rule-strong)', marginBottom: '14px' }}>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '10px' }}>
                    <img
                      src={slotModal.product.img || '/logo-cansbetta.jpg'}
                      alt=""
                      style={{ width: '56px', height: '56px', borderRadius: '8px', objectFit: 'cover', background: '#09090b' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '14px' }}>
                        {slotModal.product.variant || slotModal.product.code}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--adm-ink-muted)' }}>
                        {slotModal.product.code} · {slotModal.product.category} ·{' '}
                        <strong style={{ color: 'var(--adm-ok)' }}>{formatRp(slotModal.product.price)}</strong>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
                      onClick={() => {
                        const p = slotModal.product;
                        setSlotModal(null);
                        onOpenEditProduct(p);
                      }}
                    >
                      <i className="fas fa-edit" /> Edit Produk &amp; Foto
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
                      disabled={assigning}
                      onClick={() => handleToggleSold(slotModal.product)}
                    >
                      {slotModal.product.is_available && slotModal.product.stock > 0 ? 'Tandai TERJUAL' : 'Jadikan READY'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ width: 'auto', padding: '8px 12px', fontSize: '12px', color: '#ef4444', borderColor: 'rgba(239,68,68,0.4)' }}
                      disabled={assigning}
                      onClick={handleUnassign}
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '12px', fontSize: '13.5px', marginBottom: '14px' }}
                  onClick={() => {
                    const slot = slotModal.slot;
                    setSlotModal(null);
                    onOpenAddProductForSlot(selectedRack, slot);
                  }}
                >
                  <i className="fas fa-plus" /> + Tambah Ikan Baru di Slot {slotModal.slot.code}
                </button>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
                  Atau Pilih dari Stok Produk Existing ({products.filter((p) => !p.is_archived).length}):
                </label>
                <input
                  type="text"
                  value={searchFish}
                  onChange={(e) => setSearchFish(e.target.value)}
                  placeholder="Cari kode ikan, jenis, atau harga..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--adm-rule-strong)', background: 'var(--adm-bg-elevated)', color: 'var(--adm-ink)', fontSize: '12.5px', marginBottom: '8px' }}
                />
                <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {filteredProducts.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '14px', fontSize: '12px', color: 'var(--adm-ink-muted)' }}>
                      Belum ada stok yang cocok.
                    </div>
                  ) : (
                    filteredProducts.slice(0, 30).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        disabled={assigning}
                        onClick={() => handleQuickAssign(p.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          background: 'var(--adm-bg-elevated)',
                          border: '1px solid var(--adm-rule)',
                          color: 'var(--adm-ink)',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        <img src={p.img || '/logo-cansbetta.jpg'} alt="" style={{ width: '38px', height: '38px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '12.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {p.variant || p.code}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--adm-ink-muted)' }}>
                            {p.code} · {formatRp(p.price)}
                          </div>
                        </div>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--adm-ok)' }}>Pasang →</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
