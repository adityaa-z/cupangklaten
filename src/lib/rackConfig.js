export const RACK_KEYS = ['RAK_PUTIH', 'RAK_3_METER', 'RAK_PERTADEX'];

export const RACKS_META = {
  RAK_PUTIH: {
    key: 'RAK_PUTIH',
    name: 'Rak Putih',
    shortName: 'Rak Putih',
    prefix: 'P',
    totalSlots: 39,
    defaultRows: 3,
    defaultCols: 13,
    defaultImage: '/rak/rak-putih.jpg',
    priceRange: 'Rp10.000 – Rp25.000',
    tierSummary: 'Baris 1: 10k · Baris 2–3: 25k',
    accountBadge: '@cupangklaten',
    description: 'Rak display harian 39 soliter (3 Baris × 13 Kolom) untuk koleksi ekonomis hingga harian siap rawat.',
    defaultConfig: {
      grid_rows: 3,
      grid_cols: 13,
      pad_top: 34.5,
      pad_bottom: 18.5,
      pad_left: 9.8,
      pad_right: 8.6,
      gap_x: 3,
      gap_y: 16,
    },
    hotspot: { left: 4, top: 20, width: 29, height: 64 },
  },
  RAK_3_METER: {
    key: 'RAK_3_METER',
    name: 'Rak 3 Meter',
    shortName: 'Rak 3 Meter',
    prefix: 'M',
    totalSlots: 40,
    defaultRows: 4,
    defaultCols: 10,
    defaultImage: '/rak/rak-3-meter.jpg',
    priceRange: 'Rp50.000 – Rp75.000',
    tierSummary: 'Baris 1–2: 50k · Baris 3–4: 75k',
    accountBadge: '@cupangklaten',
    description: 'Rak utama 3 meter berkapasitas 40 soliter (4 Baris × 10 Kolom) untuk pilihan Grade Menengah & Siap Grooming.',
    defaultConfig: {
      grid_rows: 4,
      grid_cols: 10,
      pad_top: 36.0,
      pad_bottom: 13.5,
      pad_left: 5.0,
      pad_right: 5.0,
      gap_x: 4,
      gap_y: 14,
    },
    hotspot: { left: 35, top: 14, width: 38, height: 72 },
  },
  RAK_PERTADEX: {
    key: 'RAK_PERTADEX',
    name: 'Rak Hitam Pertadex',
    shortName: 'Rak Pertadex',
    prefix: 'K',
    totalSlots: 12,
    defaultRows: 4,
    defaultCols: 3,
    defaultImage: '/rak/rak-pertadex.jpg',
    priceRange: '> Rp75.000 (Kelas Kontes)',
    tierSummary: 'Grade Atas & Kelas Kontes',
    accountBadge: '@cans.betta',
    description: 'Rak eksklusif 12 soliter besar untuk koleksi Kelas Kontes, Indukan Pilihan, dan Grade Kolektor.',
    defaultConfig: {
      grid_rows: 4,
      grid_cols: 3,
      pad_top: 24.5,
      pad_bottom: 12.0,
      pad_left: 12.0,
      pad_right: 12.0,
      gap_x: 8,
      gap_y: 18,
    },
    hotspot: { left: 75, top: 18, width: 21, height: 68 },
  },
};

export function getSlotTierInfo(rackKey, slotIndex) {
  if (rackKey === 'RAK_PUTIH') {
    if (slotIndex <= 13) return { price: 10000, label: '10k' };
    return { price: 25000, label: '25k' };
  }
  if (rackKey === 'RAK_3_METER') {
    if (slotIndex <= 20) return { price: 50000, label: '50k' };
    return { price: 75000, label: '75k' };
  }
  return { price: null, label: 'Kontes' };
}

export function getRackSlots(rackKey, rowsOverride, colsOverride) {
  const meta = RACKS_META[rackKey];
  if (!meta) return [];
  const rows = Number(rowsOverride) || meta.defaultRows;
  const cols = Number(colsOverride) || meta.defaultCols;
  const total = meta.totalSlots;
  const slots = [];
  for (let i = 1; i <= total; i++) {
    const code = `${meta.prefix}-${String(i).padStart(2, '0')}`;
    const row = Math.ceil(i / cols);
    const col = ((i - 1) % cols) + 1;
    const tier = getSlotTierInfo(rackKey, i);
    slots.push({
      code,
      index: i,
      row,
      col,
      totalRows: rows,
      totalCols: cols,
      tierPrice: tier.price,
      tierLabel: tier.label,
    });
  }
  return slots;
}

export function getAccountBadge(price, rackName) {
  const numPrice = Number(price) || 0;
  if (rackName === 'RAK_PERTADEX' || numPrice > 75000) {
    return {
      handle: '@cans.betta',
      url: 'https://www.instagram.com/cans.betta',
      isPremium: true,
    };
  }
  return {
    handle: '@cupangklaten',
    url: 'https://www.instagram.com/cupangklaten',
    isPremium: false,
  };
}

export function formatShortPrice(price) {
  const n = Number(price) || 0;
  if (n <= 0) return '-';
  if (n >= 1000000) {
    const jt = n / 1000000;
    return `${Number.isInteger(jt) ? jt : jt.toFixed(1)}jt`;
  }
  if (n >= 1000) {
    return `${Math.round(n / 1000)}k`;
  }
  return `Rp${n}`;
}

export function formatRp(n) {
  return 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
}

export function getRackDisplayName(rackKey) {
  return RACKS_META[rackKey]?.name || rackKey || '';
}
