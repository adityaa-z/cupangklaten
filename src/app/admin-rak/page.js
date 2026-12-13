'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import {
  RACK_KEYS,
  RACKS_META,
  getRackSlots,
  getAccountBadge,
  formatShortPrice,
  formatRp,
} from '@/lib/rackConfig';
import '../rak/rak.css';

// Kompresi gambar WebP persis sama seperti di Admin Produk (/admin)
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
        const MAX = 1080;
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
          0.82
        );
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
  });
};

export default function AdminRakPage() {
  const [unauthorized, setUnauthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [configs, setConfigs] = useState({});
  const [products, setProducts] = useState([]);

  const [selectedRack, setSelectedRack] = useState('RAK_PUTIH'); // 'RAK_PUTIH' | 'RAK_3_METER' | 'RAK_PERTADEX' | 'OVERVIEW'
  const [draft, setDraft] = useState(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState('');

  // Quick Assign Modal
  const [slotModal, setSlotModal] = useState(null); // { slot, product }
  const [slotTab, setSlotTab] = useState('create'); // 'create' | 'existing'
  const [searchFish, setSearchFish] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [uploadingFishSlot, setUploadingFishSlot] = useState(null); // 'img' | 'img2' | 'img3' | 'img4' | null
  const [newFish, setNewFish] = useState({
    code: '',
    variant: '',
    category: 'Grade B',
    gender: 'Jantan',
    age: '',
    size: 'M',
    price: '',
    price_max: '',
    stock: 1,
    shopee: 'https://wa.me/6285700846152',
    img: '',
    img2: '',
    img3: '',
    img4: '',
    is_video: false,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/racks/', { cache: 'no-store' });
      if (res.status === 401) {
        setUnauthorized(true);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setConfigs(data.configs || {});
        setProducts(data.products || []);
        setUnauthorized(false);
      }
    } catch (err) {
      console.error('AdminRak load error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sync draft calibration whenever selectedRack or configs change
  useEffect(() => {
    if (selectedRack === 'OVERVIEW') {
      const c = configs.OVERVIEW || {};
      setDraft({
        rack_key: 'OVERVIEW',
        image_url: c.image_url || '/rak/rak-3-meter.jpg',
        grid_rows: 1,
        grid_cols: 3,
        pad_top: 0,
        pad_bottom: 0,
        pad_left: 0,
        pad_right: 0,
        gap_x: 0,
        gap_y: 0,
      });
      return;
    }
    const meta = RACKS_META[selectedRack];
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
      if (p.rack_name && p.rack_name !== 'NONE' && p.slot_code) {
        map.set(`${p.rack_name}:${String(p.slot_code).toUpperCase()}`, p);
      }
    }
    return map;
  }, [products]);

  const activeSlots = useMemo(() => {
    if (selectedRack === 'OVERVIEW' || !draft) return [];
    return getRackSlots(selectedRack, draft.grid_rows, draft.grid_cols);
  }, [selectedRack, draft]);

  const filteredProducts = useMemo(() => {
    const q = searchFish.trim().toLowerCase();
    return products.filter((p) => {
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
    if (file.size > 20 * 1024 * 1024) {
      showToast('Ukuran file maksimal 20 MB!');
      e.target.value = '';
      return;
    }
    setUploading(true);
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
        showToast('Foto rak berhasil diupload! Klik "Simpan Kalibrasi" untuk menerapkan.');
      } else {
        showToast(data.error || 'Gagal mengupload foto.');
      }
    } catch {
      showToast('Gagal mengupload foto.');
    } finally {
      setUploading(false);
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
        showToast('Kalibrasi & foto rak berhasil disimpan!');
        await loadData();
      } else {
        const d = await res.json();
        showToast(d.error || 'Gagal menyimpan kalibrasi.');
      }
    } catch {
      showToast('Gagal menghubungi server.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetDefault = () => {
    if (selectedRack === 'OVERVIEW') return;
    const meta = RACKS_META[selectedRack];
    setDraft((prev) => ({
      ...prev,
      image_url: meta.defaultImage,
      ...meta.defaultConfig,
    }));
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
        showToast(`Ikan berhasil dipasang di slot ${slotModal.slot.code}!`);
        setSlotModal(null);
        setSearchFish('');
        await loadData();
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
        showToast(`Slot ${slotModal.slot.code} dikosongkan.`);
        setSlotModal(null);
        await loadData();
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
        showToast(nextAvail ? 'Status ikan diubah menjadi READY.' : 'Status ikan ditandai TERJUAL.');
        setSlotModal(null);
        await loadData();
      }
    } finally {
      setAssigning(false);
    }
  };

  const openSlotModal = (slot, product) => {
    const defaultCategory =
      selectedRack === 'RAK_PERTADEX'
        ? 'Kolektor'
        : selectedRack === 'RAK_3_METER'
          ? 'Grade B'
          : 'Grade C';

    if (product) {
      // Jika slot sudah terisi, langsung muat data produknya agar bisa langsung di-edit (tambah foto, ubah harga, dll.)
      setNewFish({
        id: product.id,
        code: product.code || slot.code,
        variant: product.variant || '',
        category: product.category || defaultCategory,
        gender: product.gender || 'Jantan',
        age: product.age && product.age !== '-' ? product.age : '',
        size: product.size || 'M',
        price: product.price ? String(product.price) : '',
        price_max: product.price_max ? String(product.price_max) : '',
        stock: Number(product.stock || 1),
        shopee: product.shopee || 'https://wa.me/6285700846152',
        img: product.img || '',
        img2: product.img2 || '',
        img3: product.img3 || '',
        img4: product.img4 || '',
        is_video: !!product.is_video,
      });
    } else {
      setNewFish({
        id: null,
        code: slot.code,
        variant: '',
        category: defaultCategory,
        gender: 'Jantan',
        age: '',
        size: 'M',
        price: slot.tierPrice ? String(slot.tierPrice) : '',
        price_max: '',
        stock: 1,
        shopee: 'https://wa.me/6285700846152',
        img: '',
        img2: '',
        img3: '',
        img4: '',
        is_video: false,
      });
    }
    setSlotTab('create');
    setSearchFish('');
    setSlotModal({ slot, product: product || null });
  };

  const handleUploadNewFishMedia = async (e, fieldName) => {
    let file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      showToast('Ukuran file maksimal 20 MB!');
      e.target.value = '';
      return;
    }
    setUploadingFishSlot(fieldName);
    try {
      const isVid = fieldName === 'img' && file.type.startsWith('video/');
      if (file.type.startsWith('image/')) {
        file = await compressImageToWebp(file);
      }
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/upload/', { method: 'POST', body: fd });
      const data = await res.json();
      if (res.ok && data.url) {
        setNewFish((prev) => ({
          ...prev,
          [fieldName]: data.url,
          ...(fieldName === 'img' ? { is_video: isVid || /\.(mp4|webm|mov)$/i.test(data.url) } : {}),
        }));
        showToast('Media berhasil diupload!');
      } else {
        showToast(data.error || 'Gagal mengupload media ikan.');
      }
    } catch {
      showToast('Gagal mengupload media ikan.');
    } finally {
      setUploadingFishSlot(null);
      e.target.value = '';
    }
  };

  const handleCreateAndAssign = async (e) => {
    e.preventDefault();
    if (!slotModal) return;
    setAssigning(true);
    try {
      const res = await fetch('/api/admin/racks/', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_and_assign',
          rack_name: selectedRack,
          slot_code: slotModal.slot.code,
          ...newFish,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(`Stok baru "${newFish.variant}" ditambahkan & dipasang di slot ${slotModal.slot.code}!`);
        setSlotModal(null);
        await loadData();
      } else {
        showToast(data.error || 'Gagal menambahkan stok ikan.');
      }
    } catch {
      showToast('Gagal menghubungi server.');
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="rk-page">
      <Navbar />

      <main className="rk-main" style={{ maxWidth: '1320px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
          <div>
            <div className="rk-kicker">
              <i className="fas fa-sliders-h" />
              <span>ADMIN PANEL · KALIBRASI &amp; PENEMPATAN SLOT RAK</span>
            </div>
            <h1 className="rk-title" style={{ marginBottom: '2px' }}>Admin Virtual Rak</h1>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link href="/rak" className="rk-btn">
              <i className="fas fa-eye" />
              <span>Lihat Halaman /rak</span>
            </Link>
            <Link href="/admin" className="rk-btn rk-btn-primary">
              <i className="fas fa-arrow-left" />
              <span>Kembali ke Admin CMS</span>
            </Link>
          </div>
        </div>

        {toast && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.16)',
              border: '1px solid rgba(52, 211, 153, 0.45)',
              color: '#6ee7b7',
              fontSize: '13px',
              marginBottom: '14px',
            }}
          >
            <i className="fas fa-check-circle" style={{ marginRight: '7px' }} />
            {toast}
          </div>
        )}

        {unauthorized ? (
          <div style={{ textAlign: 'center', padding: '56px 20px', background: '#121214', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.12)' }}>
            <i className="fas fa-lock" style={{ fontSize: '2rem', color: '#fbbf24', marginBottom: '12px' }} />
            <h2 style={{ margin: '0 0 8px', fontSize: '1.3rem' }}>Akses Khusus Admin</h2>
            <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#a1a1aa' }}>
              Silakan login terlebih dahulu di halaman Admin Panel untuk mengelola kalibrasi rak dan penempatan slot.
            </p>
            <Link href="/admin" className="rk-btn rk-btn-primary">
              Login Admin Panel
            </Link>
          </div>
        ) : loading || !draft ? (
          <div style={{ textAlign: 'center', padding: '56px 16px', color: '#a1a1aa' }}>
            <i className="fas fa-spinner fa-spin" style={{ marginRight: '8px' }} />
            Memuat konfigurasi rak...
          </div>
        ) : (
          <>
            {/* Pilih Rak yang Dikalibrasi */}
            <div className="rk-tabs">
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

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '18px', alignItems: 'start' }}>
              {/* PANEL KIRI: SLIDER KALIBRASI & UPLOAD FOTO */}
              <section
                style={{
                  background: '#121214',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '14px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                }}
              >
                <div>
                  <h2 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>
                    1. Foto Background {selectedRack === 'OVERVIEW' ? 'Panorama Galeri' : RACKS_META[selectedRack].name}
                  </h2>
                  <p style={{ margin: 0, fontSize: '11.5px', color: '#a1a1aa' }}>
                    Upload foto asli tampak depan rak atau tempel URL gambar.
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={handleUploadBg}
                    style={{ fontSize: '12px', color: '#d4d4d8' }}
                  />
                  <input
                    type="text"
                    value={draft.image_url}
                    onChange={(e) => setDraft({ ...draft, image_url: e.target.value })}
                    placeholder="/rak/rak-putih.jpg atau https://..."
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: '#18181b',
                      color: '#f4f4f5',
                      fontSize: '12px',
                    }}
                  />
                </div>

                {selectedRack !== 'OVERVIEW' && (
                  <>
                    <hr style={{ border: 0, borderTop: '1px solid rgba(255,255,255,0.1)', margin: '2px 0' }} />
                    <div>
                      <h2 style={{ margin: '0 0 4px', fontSize: '15px', fontWeight: 700 }}>
                        2. Kalibrasi Grid Visual (Live Preview)
                      </h2>
                      <p style={{ margin: 0, fontSize: '11.5px', color: '#a1a1aa' }}>
                        Geser slider agar kotak grid menempel presisi di atas soliter pada foto asli.
                      </p>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <label style={{ fontSize: '11.5px', color: '#d4d4d8' }}>
                        Baris Grid
                        <input
                          type="number"
                          min="1"
                          max="12"
                          value={draft.grid_rows}
                          onChange={(e) => setDraft({ ...draft, grid_rows: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                          style={{ width: '100%', marginTop: '4px', padding: '6px 8px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff' }}
                        />
                      </label>
                      <label style={{ fontSize: '11.5px', color: '#d4d4d8' }}>
                        Kolom Grid
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={draft.grid_cols}
                          onChange={(e) => setDraft({ ...draft, grid_cols: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                          style={{ width: '100%', marginTop: '4px', padding: '6px 8px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff' }}
                        />
                      </label>
                    </div>

                    {[
                      { key: 'pad_top', label: 'Padding Atas (%)', min: 0, max: 60, step: 0.5 },
                      { key: 'pad_bottom', label: 'Padding Bawah (%)', min: 0, max: 60, step: 0.5 },
                      { key: 'pad_left', label: 'Padding Kiri (%)', min: 0, max: 40, step: 0.5 },
                      { key: 'pad_right', label: 'Padding Kanan (%)', min: 0, max: 40, step: 0.5 },
                      { key: 'gap_x', label: 'Jarak Kolom / Gap X (px)', min: 0, max: 30, step: 1 },
                      { key: 'gap_y', label: 'Jarak Baris / Gap Y (px)', min: 0, max: 48, step: 1 },
                    ].map((sl) => (
                      <div key={sl.key}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', marginBottom: '3px' }}>
                          <span style={{ color: '#d4d4d8' }}>{sl.label}</span>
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
                  </>
                )}

                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                  <button
                    type="button"
                    className="rk-btn rk-btn-primary"
                    style={{ flex: 2 }}
                    onClick={handleSaveConfig}
                    disabled={savingConfig || uploading}
                  >
                    <i className={savingConfig ? 'fas fa-spinner fa-spin' : 'fas fa-save'} />
                    <span>{savingConfig ? 'Menyimpan...' : 'Simpan Kalibrasi Rak'}</span>
                  </button>
                  {selectedRack !== 'OVERVIEW' && (
                    <button type="button" className="rk-btn" onClick={handleResetDefault} title="Kembalikan ke pengaturan bawaan">
                      Reset
                    </button>
                  )}
                </div>
              </section>

              {/* PANEL KANAN: LIVE PREVIEW & QUICK ASSIGN SLOT */}
              <section style={{ gridColumn: 'span 2' }}>
                <div style={{ marginBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong style={{ fontSize: '14px', color: '#ffffff' }}>
                      {selectedRack === 'OVERVIEW'
                        ? 'Preview Foto Panorama Galeri'
                        : `3. Live Preview & Quick Assign — ${RACKS_META[selectedRack].name}`}
                    </strong>
                    {selectedRack !== 'OVERVIEW' && (
                      <div style={{ fontSize: '11.5px', color: '#a1a1aa' }}>
                        Klik kotak slot mana saja di bawah untuk memasang ikan dari stok, mengubah status Terjual, atau mengosongkan slot.
                      </div>
                    )}
                  </div>
                </div>

                {selectedRack === 'OVERVIEW' ? (
                  <div className="rk-panorama-wrap">
                    <img src={draft.image_url} alt="Panorama Galeri" className="rk-panorama-img" />
                  </div>
                ) : (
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
                              onClick={() => openSlotModal(slot, product)}
                              title={`Klik untuk atur slot ${slot.code}`}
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
                )}
              </section>
            </div>
          </>
        )}
      </main>

      {/* MODAL QUICK ASSIGN / LEPAS SLOT */}
      {slotModal && (
        <div className="rk-modal-backdrop" onClick={() => setSlotModal(null)}>
          <div className="rk-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <div className="rk-modal-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '11px', color: '#fbbf24' }}>
                    {RACKS_META[selectedRack].name} · BARIS {slotModal.slot.row}
                  </div>
                  <h3 style={{ margin: '2px 0 0', fontSize: '1.25rem' }}>
                    Kelola Slot {slotModal.slot.code} ({slotModal.slot.tierLabel})
                  </h3>
                </div>
                <button type="button" className="rk-btn" onClick={() => setSlotModal(null)}>
                  <i className="fas fa-times" />
                </button>
              </div>

              {slotModal.product && (
                <div
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    background: '#18181b',
                    border: '1px solid rgba(255,255,255,0.12)',
                    marginBottom: '14px',
                  }}
                >
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '10px' }}>
                    <img
                      src={slotModal.product.img || '/logo-cansbetta.jpg'}
                      alt=""
                      style={{ width: '58px', height: '58px', borderRadius: '8px', objectFit: 'cover', background: '#09090b' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '14px' }}>
                        {slotModal.product.variant || slotModal.product.code}
                      </div>
                      <div style={{ fontSize: '12px', color: '#a1a1aa' }}>
                        {slotModal.product.code} · {slotModal.product.category} ·{' '}
                        <strong style={{ color: '#34d399' }}>{formatRp(slotModal.product.price)}</strong>
                      </div>
                      <div style={{ fontSize: '11px', marginTop: '2px', color: slotModal.product.is_available && slotModal.product.stock > 0 ? '#6ee7b7' : '#f87171' }}>
                        Status: {slotModal.product.is_available && slotModal.product.stock > 0 ? 'READY' : 'TERJUAL'}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="rk-btn"
                      style={{ flex: 1, fontSize: '12px' }}
                      disabled={assigning}
                      onClick={() => handleToggleSold(slotModal.product)}
                    >
                      <i className="fas fa-exchange-alt" />
                      <span>
                        {slotModal.product.is_available && slotModal.product.stock > 0
                          ? 'Tandai TERJUAL'
                          : 'Kembalikan READY'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="rk-btn"
                      style={{ flex: 1, fontSize: '12px', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                      disabled={assigning}
                      onClick={handleUnassign}
                    >
                      <i className="fas fa-unlink" />
                      <span>Kosongkan Slot</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Switcher: Tambah Stok Baru Langsung vs Pilih dari Stok Existing */}
              <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
                <button
                  type="button"
                  className={`rk-btn ${slotTab === 'create' ? 'rk-btn-primary' : ''}`}
                  style={{ flex: 1, fontSize: '12px' }}
                  onClick={() => setSlotTab('create')}
                >
                  <i className="fas fa-plus-circle" />
                  <span>{newFish.id ? 'Edit Produk Slot Ini' : 'Tambah Stok Baru'}</span>
                </button>
                <button
                  type="button"
                  className={`rk-btn ${slotTab === 'existing' ? 'rk-btn-primary' : ''}`}
                  style={{ flex: 1, fontSize: '12px' }}
                  onClick={() => setSlotTab('existing')}
                >
                  <i className="fas fa-database" />
                  <span>Pilih dari Stok ({products.length})</span>
                </button>
              </div>

              {slotTab === 'create' ? (
                <form onSubmit={handleCreateAndAssign} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {/* 4 Slot Upload Foto / Video (Sama seperti menu Produk) */}
                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '6px', fontWeight: 600 }}>
                      Media Ikan (Maks. 4 Foto · Slot 1 bisa Foto / Video)
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                      {[
                        { field: 'img', label: 'Utama (Foto/Video)', accept: 'image/*,video/*' },
                        { field: 'img2', label: 'Foto 2 (Opsional)', accept: 'image/*' },
                        { field: 'img3', label: 'Foto 3 (Opsional)', accept: 'image/*' },
                        { field: 'img4', label: 'Foto 4 (Opsional)', accept: 'image/*' },
                      ].map((m) => {
                        const val = newFish[m.field];
                        const isBusy = uploadingFishSlot === m.field;
                        return (
                          <div
                            key={m.field}
                            style={{
                              padding: '8px',
                              borderRadius: '8px',
                              background: '#18181b',
                              border: '1px solid rgba(255,255,255,0.12)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#a1a1aa' }}>{m.label}</span>
                              {val && (
                                <button
                                  type="button"
                                  onClick={() => setNewFish((prev) => ({ ...prev, [m.field]: '', ...(m.field === 'img' ? { is_video: false } : {}) }))}
                                  style={{ background: 'rgba(239,68,68,0.85)', color: '#fff', border: 'none', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', cursor: 'pointer' }}
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                            {val && (
                              <div style={{ width: '100%', height: '64px', borderRadius: '6px', overflow: 'hidden', background: '#09090b' }}>
                                {m.field === 'img' && newFish.is_video ? (
                                  <video src={val} muted style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                ) : (
                                  <img src={val} alt={m.label} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                )}
                              </div>
                            )}
                            <input
                              type="file"
                              accept={m.accept}
                              disabled={uploadingFishSlot !== null}
                              onChange={(e) => handleUploadNewFishMedia(e, m.field)}
                              style={{ fontSize: '10.5px', color: '#d4d4d8', width: '100%' }}
                            />
                            <input
                              type="text"
                              value={val || ''}
                              onChange={(e) => setNewFish((prev) => ({ ...prev, [m.field]: e.target.value }))}
                              placeholder={isBusy ? 'Mengupload...' : 'Atau paste URL...'}
                              style={{ width: '100%', padding: '5px 7px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.14)', background: '#121214', color: '#fff', fontSize: '11px' }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Kode Ikan *</label>
                      <input
                        type="text"
                        required
                        value={newFish.code}
                        onChange={(e) => setNewFish({ ...newFish, code: e.target.value })}
                        placeholder="Contoh: P-01"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12.5px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Kelas / Kategori</label>
                      <select
                        value={newFish.category}
                        onChange={(e) => setNewFish({ ...newFish, category: e.target.value })}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12.5px' }}
                      >
                        <option value="Grade A">Grade A</option>
                        <option value="Grade B">Grade B</option>
                        <option value="Grade C">Grade C</option>
                        <option value="Kolektor">Kolektor</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.7fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Nama / Jenis &amp; Warna Ikan *</label>
                      <input
                        type="text"
                        required
                        value={newFish.variant}
                        onChange={(e) => setNewFish({ ...newFish, variant: e.target.value })}
                        placeholder="Contoh: Plakat Multicolour, Halfmoon Red"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12.5px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Gender</label>
                      <select
                        value={newFish.gender}
                        onChange={(e) => setNewFish({ ...newFish, gender: e.target.value })}
                        style={{ width: '100%', padding: '8px 8px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12.5px' }}
                      >
                        <option value="Jantan">Jantan</option>
                        <option value="Betina">Betina</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.7fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Usia</label>
                      <select
                        value={newFish.age}
                        onChange={(e) => setNewFish({ ...newFish, age: e.target.value })}
                        style={{ width: '100%', padding: '8px 8px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12px' }}
                      >
                        <option value="">Pilih...</option>
                        <option value="3 Bulan">3 Bulan</option>
                        <option value="3.5 Bulan">3.5 Bulan</option>
                        <option value="4 Bulan">4 Bulan</option>
                        <option value="4.5 Bulan">4.5 Bulan</option>
                        <option value="5 Bulan">5 Bulan</option>
                        <option value="5.5 Bulan">5.5 Bulan</option>
                        <option value="6 Bulan">6 Bulan</option>
                        <option value="6+ Bulan">6+ Bulan</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Size</label>
                      <select
                        value={newFish.size}
                        onChange={(e) => setNewFish({ ...newFish, size: e.target.value })}
                        style={{ width: '100%', padding: '8px 8px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12px' }}
                      >
                        <option value="S">S</option>
                        <option value="S+">S+</option>
                        <option value="M-">M-</option>
                        <option value="M">M</option>
                        <option value="M+">M+</option>
                        <option value="L">L</option>
                        <option value="Giant">Giant</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Stok</label>
                      <input
                        type="number"
                        min="1"
                        value={newFish.stock}
                        onChange={(e) => setNewFish({ ...newFish, stock: parseInt(e.target.value, 10) || 1 })}
                        style={{ width: '100%', padding: '8px 8px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12px' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Harga Mulai Dari (Rp) *</label>
                      <input
                        type="number"
                        required
                        min="1000"
                        step="1000"
                        value={newFish.price}
                        onChange={(e) => setNewFish({ ...newFish, price: e.target.value })}
                        placeholder="50000"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12.5px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#d4d4d8', marginBottom: '4px' }}>Sampai Harga (Rp) (Opsional)</label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={newFish.price_max}
                        onChange={(e) => setNewFish({ ...newFish, price_max: e.target.value })}
                        placeholder="Kosongkan jika 1 harga"
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12.5px' }}
                      />
                    </div>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#a1a1aa', marginTop: '-4px' }}>
                    Preview kisaran harga:{' '}
                    <strong style={{ color: '#34d399' }}>
                      {formatRp(newFish.price || 0)}
                      {Number(newFish.price_max) > Number(newFish.price) ? ` – ${formatRp(newFish.price_max)}` : ''}
                    </strong>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <label style={{ fontSize: '11.5px', color: '#d4d4d8' }}>Link Checkout (Shopee / WA)</label>
                      <button
                        type="button"
                        onClick={() => setNewFish({ ...newFish, shopee: 'https://wa.me/6285700846152' })}
                        style={{ background: '#16a34a', color: '#fff', border: 'none', borderRadius: '5px', padding: '2px 7px', fontSize: '10.5px', cursor: 'pointer', fontWeight: 700 }}
                      >
                        <i className="fab fa-whatsapp" style={{ marginRight: '4px' }} />Pakai WA Admin
                      </button>
                    </div>
                    <input
                      type="url"
                      value={newFish.shopee}
                      onChange={(e) => setNewFish({ ...newFish, shopee: e.target.value })}
                      placeholder="https://wa.me/6285700846152 atau https://shopee.co.id/..."
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.16)', background: '#18181b', color: '#fff', fontSize: '12px' }}
                    />
                  </div>

                  <button
                    type="submit"
                    className="rk-btn rk-btn-primary"
                    style={{ width: '100%', padding: '11px', marginTop: '4px' }}
                    disabled={assigning || uploadingFishSlot !== null}
                  >
                    <i className={assigning ? 'fas fa-spinner fa-spin' : 'fas fa-save'} />
                    <span>
                      {assigning
                        ? 'Menyimpan...'
                        : newFish.id
                          ? `Simpan Perubahan Produk (${slotModal.slot.code})`
                          : `Simpan Stok & Pasang di Slot ${slotModal.slot.code}`}
                    </span>
                  </button>
                </form>
              ) : (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '6px', color: '#d4d4d8' }}>
                    {slotModal.product ? 'Ganti dengan Ikan Lain dari Stok:' : 'Pilih Ikan dari Database Stok:'}
                  </label>
                  <input
                    type="text"
                    value={searchFish}
                    onChange={(e) => setSearchFish(e.target.value)}
                    placeholder="Cari kode ikan, jenis, grade, atau harga..."
                    style={{
                      width: '100%',
                      padding: '9px 11px',
                      borderRadius: '8px',
                      border: '1px solid rgba(255,255,255,0.16)',
                      background: '#18181b',
                      color: '#ffffff',
                      fontSize: '12.5px',
                      marginBottom: '10px',
                    }}
                  />
                  <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {filteredProducts.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '18px', fontSize: '12px', color: '#71717a' }}>
                        Tidak ada stok ikan yang cocok.
                      </div>
                    ) : (
                      filteredProducts.slice(0, 40).map((p) => {
                        const alreadyElsewhere = p.rack_name && p.rack_name !== 'NONE' && p.slot_code;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={assigning}
                            onClick={() => handleQuickAssign(p.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              background: '#18181b',
                              border: '1px solid rgba(255,255,255,0.1)',
                              color: '#f4f4f5',
                              textAlign: 'left',
                              cursor: 'pointer',
                            }}
                          >
                            <img
                              src={p.img || '/logo-cansbetta.jpg'}
                              alt=""
                              style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: '12.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {p.variant || p.code}
                              </div>
                              <div style={{ fontSize: '11px', color: '#a1a1aa' }}>
                                {p.code} · {formatRp(p.price)}
                                {alreadyElsewhere ? ` · Di ${RACKS_META[p.rack_name]?.shortName || p.rack_name} (${p.slot_code})` : ''}
                              </div>
                            </div>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: '#34d399', flexShrink: 0 }}>
                              Pasang →
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
