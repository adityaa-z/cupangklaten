export const EXPENSE_CATEGORIES = [
  'Kulak Ikan',
  'Tenaga Kerja',
  'Pakan',
  'Plastik/Perlengkapan',
  'Bayar Cicilan',
  'Web/Infra',
];

export const DEFAULT_FINANCE_CONFIG = {
  weeks_per_month: 4,
  water_electric_monthly: 0,
  web_vps_monthly: 80000,
  pakan_weekly: 20000,
  tenaga_weekly: 50000,
  cadangan_tenaga_4bln_target: 100000, // 2 orang, 100.000 per 4 bulan = 25.000/bulan
  plastik_perlengkapan_monthly: 50000,
  target_aman_monthly: 1800000,
  rak_putih_qty: 39,
  rak_putih_modal: 247000,
  rak_3m_qty: 40,
  rak_3m_modal: 700000,
  potensi_omzet_non_kontes: 3280000,
};

export function formatRp(n) {
  const num = Math.round(Number(n) || 0);
  const sign = num < 0 ? '-' : '';
  return `${sign}Rp ${Math.abs(num).toLocaleString('id-ID')}`;
}

export function roundUp10k(n) {
  const num = Math.max(0, Number(n) || 0);
  if (num === 0) return 0;
  return Math.ceil(num / 10000) * 10000;
}

export function normalizeConfig(raw = {}) {
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  return {
    weeks_per_month: Math.max(1, Math.round(num(raw.weeks_per_month, DEFAULT_FINANCE_CONFIG.weeks_per_month))),
    water_electric_monthly: num(raw.water_electric_monthly, DEFAULT_FINANCE_CONFIG.water_electric_monthly),
    web_vps_monthly: num(raw.web_vps_monthly, DEFAULT_FINANCE_CONFIG.web_vps_monthly),
    pakan_weekly: num(raw.pakan_weekly, DEFAULT_FINANCE_CONFIG.pakan_weekly),
    tenaga_weekly: num(raw.tenaga_weekly, DEFAULT_FINANCE_CONFIG.tenaga_weekly),
    cadangan_tenaga_4bln_target: num(raw.cadangan_tenaga_4bln_target, DEFAULT_FINANCE_CONFIG.cadangan_tenaga_4bln_target),
    plastik_perlengkapan_monthly: num(raw.plastik_perlengkapan_monthly, DEFAULT_FINANCE_CONFIG.plastik_perlengkapan_monthly),
    target_aman_monthly: num(raw.target_aman_monthly, DEFAULT_FINANCE_CONFIG.target_aman_monthly),
    rak_putih_qty: Math.max(0, Math.round(num(raw.rak_putih_qty, DEFAULT_FINANCE_CONFIG.rak_putih_qty))),
    rak_putih_modal: num(raw.rak_putih_modal, DEFAULT_FINANCE_CONFIG.rak_putih_modal),
    rak_3m_qty: Math.max(0, Math.round(num(raw.rak_3m_qty, DEFAULT_FINANCE_CONFIG.rak_3m_qty))),
    rak_3m_modal: num(raw.rak_3m_modal, DEFAULT_FINANCE_CONFIG.rak_3m_modal),
    potensi_omzet_non_kontes: Math.max(1, num(raw.potensi_omzet_non_kontes, DEFAULT_FINANCE_CONFIG.potensi_omzet_non_kontes)),
  };
}

/**
 * Hitung seluruh metrik beban wajib, rasio HPP, BEP, target aman, target ideal, dan konversi ekor.
 * Hanya kewajiban bertipe CICILAN_UTANG dengan status ACTIVE yang masuk ke beban wajib & BEP.
 * MODAL_SENDIRI tidak pernah menambah beban wajib atau BEP.
 */
export function computePlanningMetrics(rawConfig, obligations = []) {
  const cfg = normalizeConfig(rawConfig);
  const weeks = cfg.weeks_per_month;

  const activeDebts = (obligations || []).filter(
    (o) => o.type === 'CICILAN_UTANG' && o.status === 'ACTIVE'
  );
  const ownModals = (obligations || []).filter((o) => o.type === 'MODAL_SENDIRI');

  const activeCicilanMonthly = activeDebts.reduce(
    (sum, o) => sum + Math.max(0, Number(o.monthly_installment || 0)),
    0
  );
  const totalDebtPrincipal = (obligations || [])
    .filter((o) => o.type === 'CICILAN_UTANG')
    .reduce((sum, o) => sum + Math.max(0, Number(o.total_amount || 0)), 0);
  const totalDebtPaid = (obligations || [])
    .filter((o) => o.type === 'CICILAN_UTANG')
    .reduce((sum, o) => sum + Math.max(0, Number(o.paid_amount || 0)), 0);
  const totalDebtRemaining = Math.max(0, totalDebtPrincipal - totalDebtPaid);

  const totalOwnCapital = ownModals.reduce(
    (sum, o) => sum + Math.max(0, Number(o.total_amount || 0)),
    0
  );

  const pakanMonthly = cfg.pakan_weekly * weeks;
  const tenagaMonthly = cfg.tenaga_weekly * weeks;
  const cadanganTenagaMonthly = Math.round(cfg.cadangan_tenaga_4bln_target / 4);

  const totalBebanWajib =
    activeCicilanMonthly +
    cfg.web_vps_monthly +
    pakanMonthly +
    tenagaMonthly +
    cadanganTenagaMonthly +
    cfg.plastik_perlengkapan_monthly +
    cfg.water_electric_monthly;

  // Acuan stok non-kontes (Rak Putih + Rak 3 Meter)
  const totalStokNonKontes = cfg.rak_putih_qty + cfg.rak_3m_qty;
  const totalModalNonKontes = cfg.rak_putih_modal + cfg.rak_3m_modal;
  const potensiOmzet = cfg.potensi_omzet_non_kontes;

  const rawHppRatio = potensiOmzet > 0 ? totalModalNonKontes / potensiOmzet : 0.289;
  const hppRatio = Math.min(0.95, Math.max(0, rawHppRatio)); // guard division by zero
  const grossMarginRatio = 1 - hppRatio;
  const avgPricePerFish = totalStokNonKontes > 0 ? potensiOmzet / totalStokNonKontes : 41519;

  // Rumus BEP: beban wajib / (1 - rasio HPP)
  const bepMonthly = grossMarginRatio > 0 ? Math.round(totalBebanWajib / grossMarginRatio) : 0;
  const bepWeekly = Math.round(bepMonthly / weeks);

  const safeMonthly = Math.round(cfg.target_aman_monthly);
  const safeWeekly = Math.round(safeMonthly / weeks);

  const idealMonthly = Math.round(potensiOmzet);
  const idealWeekly = Math.round(idealMonthly / weeks);

  const toFishTarget = (weeklyOmzet) => {
    const perWeek = avgPricePerFish > 0 ? Math.ceil(weeklyOmzet / avgPricePerFish) : 0;
    const perDay = Number((perWeek / 7).toFixed(1));
    return { perWeek, perDay };
  };

  return {
    config: cfg,
    breakdown: {
      activeCicilanMonthly,
      webVpsMonthly: cfg.web_vps_monthly,
      pakanMonthly,
      tenagaMonthly,
      cadanganTenagaMonthly,
      plastikMonthly: cfg.plastik_perlengkapan_monthly,
      waterElectricMonthly: cfg.water_electric_monthly,
      totalBebanWajib,
    },
    stockBenchmark: {
      totalStokNonKontes,
      totalModalNonKontes,
      potensiOmzet,
      hppRatio,
      hppPercent: Number((hppRatio * 100).toFixed(1)),
      avgPricePerFish: Math.round(avgPricePerFish),
    },
    targets: {
      bep: {
        monthly: bepMonthly,
        weekly: bepWeekly,
        ...toFishTarget(bepWeekly),
      },
      safe: {
        monthly: safeMonthly,
        weekly: safeWeekly,
        ...toFishTarget(safeWeekly),
      },
      ideal: {
        monthly: idealMonthly,
        weekly: idealWeekly,
        ...toFishTarget(idealWeekly),
      },
    },
    debtSummary: {
      activeCount: activeDebts.length,
      totalDebtPrincipal,
      totalDebtPaid,
      totalDebtRemaining,
      paidPercent:
        totalDebtPrincipal > 0
          ? Math.min(100, Math.round((totalDebtPaid / totalDebtPrincipal) * 100))
          : 100,
    },
    ownCapitalSummary: {
      count: ownModals.length,
      totalOwnCapital,
    },
  };
}

/**
 * Simulasi dampak Top-up / Tambah Pokok pada kewajiban CICILAN_UTANG terhadap beban wajib & BEP.
 */
export function simulateTopupImpact({
  obligation,
  addedAmount,
  tenorMonths,
  manualMonthlyInstallment,
  currentMetrics,
}) {
  const add = Math.max(0, Number(addedAmount) || 0);
  const currentMonthly = Math.max(0, Number(obligation?.monthly_installment || 0));
  const currentTotal = Math.max(0, Number(obligation?.total_amount || 0));
  const tenor = Math.max(0, parseInt(tenorMonths, 10) || 0);

  let nextMonthly = currentMonthly;
  if (manualMonthlyInstallment !== '' && manualMonthlyInstallment !== null && manualMonthlyInstallment !== undefined) {
    const manual = Number(manualMonthlyInstallment);
    if (Number.isFinite(manual) && manual >= 0) {
      nextMonthly = Math.round(manual);
    }
  } else if (tenor > 0 && add > 0) {
    nextMonthly = currentMonthly + Math.round(add / tenor);
  }

  const deltaMonthly = nextMonthly - currentMonthly;
  const nextTotalAmount = currentTotal + add;
  const nextBebanWajib = Math.max(0, (currentMetrics?.breakdown?.totalBebanWajib || 0) + deltaMonthly);
  const hppRatio = currentMetrics?.stockBenchmark?.hppRatio ?? 0.289;
  const weeks = currentMetrics?.config?.weeks_per_month || 4;
  const nextBepMonthly = 1 - hppRatio > 0 ? Math.round(nextBebanWajib / (1 - hppRatio)) : 0;
  const nextBepWeekly = Math.round(nextBepMonthly / weeks);

  return {
    nextTotalAmount,
    prevMonthly: currentMonthly,
    nextMonthly,
    deltaMonthly,
    nextBebanWajib,
    nextBepMonthly,
    nextBepWeekly,
  };
}

/**
 * Simulasi dampak mengambil pinjaman baru (misal terima Rp 1.990.000, cicilan Rp 249.000 x 12 bulan).
 */
export function simulateNewLoanImpact({
  receivedAmount = 0,
  monthlyInstallment = 0,
  tenorMonths = 12,
  currentMetrics,
}) {
  const received = Math.max(0, Number(receivedAmount) || 0);
  const monthly = Math.max(0, Number(monthlyInstallment) || 0);
  const tenor = Math.max(1, parseInt(tenorMonths, 10) || 1);

  const totalPayback = monthly * tenor;
  const totalInterest = Math.max(0, totalPayback - received);
  const interestPct = received > 0 ? Number(((totalInterest / received) * 100).toFixed(1)) : 0;

  const prevBebanWajib = currentMetrics?.breakdown?.totalBebanWajib || 0;
  const prevCicilan = currentMetrics?.breakdown?.activeCicilanMonthly || 0;
  const hppRatio = currentMetrics?.stockBenchmark?.hppRatio ?? 0.289;
  const avgPrice = currentMetrics?.stockBenchmark?.avgPricePerFish || 41519;
  const potensiOmzet = currentMetrics?.stockBenchmark?.potensiOmzet || 3280000;
  const weeks = currentMetrics?.config?.weeks_per_month || 4;

  const nextCicilan = prevCicilan + monthly;
  const nextBebanWajib = prevBebanWajib + monthly;
  const grossMargin = Math.max(0.05, 1 - hppRatio);

  const nextBepMonthly = Math.round(nextBebanWajib / grossMargin);
  const nextBepWeekly = Math.round(nextBepMonthly / weeks);
  const nextBepFishWeekly = Math.ceil(nextBepWeekly / avgPrice);

  // Target aman baru: BEP + ~20% buffer (dibulatkan ke 50rb terdekat)
  const nextSafeMonthly = Math.ceil((nextBepMonthly * 1.2) / 50000) * 50000;
  const nextSafeWeekly = Math.round(nextSafeMonthly / weeks);
  const nextSafeFishWeekly = Math.ceil(nextSafeWeekly / avgPrice);

  const maxGrossProfit = Math.round(potensiOmzet * grossMargin);
  const surplusAtIdeal = maxGrossProfit - nextBebanWajib;
  const bepShareOfCapacityPct = potensiOmzet > 0 ? Math.round((nextBepMonthly / potensiOmzet) * 100) : 100;

  let statusLevel = 'safe';
  let statusText = 'Masih Aman — BEP di bawah 65% kapasitas stok non-kontes.';
  if (bepShareOfCapacityPct > 85) {
    statusLevel = 'danger';
    statusText = 'Berisiko Tinggi — BEP sudah di atas 85% kapasitas stok non-kontes.';
  } else if (bepShareOfCapacityPct > 65) {
    statusLevel = 'warn';
    statusText = 'Cukup Ketat — Perlu omzet stabil di atas target mingguan agar aman.';
  }

  return {
    received,
    monthly,
    tenor,
    totalPayback,
    totalInterest,
    interestPct,
    prevCicilan,
    nextCicilan,
    prevBebanWajib,
    nextBebanWajib,
    nextBepMonthly,
    nextBepWeekly,
    nextBepFishWeekly,
    nextSafeMonthly,
    nextSafeWeekly,
    nextSafeFishWeekly,
    surplusAtIdeal,
    bepShareOfCapacityPct,
    statusLevel,
    statusText,
  };
}

function classifyExpenseCategory(row) {
  const explicit = String(row.kategori || '').trim();
  if (explicit) return explicit;
  const text = `${row.pengeluaran || ''} ${row.keterangan || ''}`.toLowerCase();
  if (/cicil|spinjam|angsur|utang|hutang/.test(text)) return 'Bayar Cicilan';
  if (/kulak|restock|beli ikan|borong/.test(text)) return 'Kulak Ikan';
  if (/tenaga|gaji|upah|karyawan|bongkar|kuras/.test(text)) return 'Tenaga Kerja';
  if (/pakan|pelet|cacing|kutir|jentik|artemia|dm/.test(text)) return 'Pakan';
  if (/plastik|packing|lakban|kardus|styrofoam|soliter|oksigen|perlengkapan/.test(text)) return 'Plastik/Perlengkapan';
  if (/vps|domain|hosting|web|server|wifi|internet/.test(text)) return 'Web/Infra';
  return 'Lainnya';
}

function toWibDateStr(rawTanggal) {
  try {
    return new Date(rawTanggal).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  } catch {
    return '';
  }
}

function isCapitalInjectionRow(row) {
  const text = `${row.keterangan || ''} ${row.kategori || ''}`.toLowerCase();
  return text.includes('[modal_masuk]') || text.includes('[topup_modal]');
}

/**
 * Hitung panel Tutup Kas Mingguan berdasarkan rentang tanggal [startDate, endDate] (YYYY-MM-DD).
 */
export function computeWeeklyClosing(keuanganRows = [], startDate, endDate, metrics) {
  const rows = (keuanganRows || []).filter((r) => {
    const d = toWibDateStr(r.tanggal);
    if (!d) return false;
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  });

  let omzet = 0;
  let totalExpense = 0;
  let pakanSpent = 0;
  let tenagaSpent = 0;
  let kulakSpent = 0;
  let cicilanSpent = 0;
  let otherExpense = 0;

  for (const r of rows) {
    const income = Number(r.pendapatan_kotor || 0);
    const expense = Number(r.harga || 0);
    if (income > 0 && !isCapitalInjectionRow(r)) {
      omzet += income;
    }
    if (expense > 0) {
      totalExpense += expense;
      const cat = classifyExpenseCategory(r);
      if (cat === 'Pakan') pakanSpent += expense;
      else if (cat === 'Tenaga Kerja') tenagaSpent += expense;
      else if (cat === 'Kulak Ikan') kulakSpent += expense;
      else if (cat === 'Bayar Cicilan') cicilanSpent += expense;
      else otherExpense += expense;
    }
  }

  const hppRatio = metrics?.stockBenchmark?.hppRatio ?? 0.289;
  const avgPrice = metrics?.stockBenchmark?.avgPricePerFish || 41519;
  const cfg = metrics?.config || DEFAULT_FINANCE_CONFIG;

  const estFishSold = avgPrice > 0 ? Math.round(omzet / avgPrice) : 0;
  const alokasiKulak = Math.round(omzet * hppRatio);
  const pakanRef = pakanSpent > 0 ? pakanSpent : cfg.pakan_weekly;
  const tenagaRef = tenagaSpent > 0 ? tenagaSpent : cfg.tenaga_weekly;
  const setoranTabunganWajib = omzet - pakanRef - tenagaRef - alokasiKulak;
  const targetWeeklyBep = metrics?.targets?.bep?.weekly || 0;
  const targetWeeklySafe = metrics?.targets?.safe?.weekly || 0;

  return {
    rowCount: rows.length,
    omzet,
    estFishSold,
    totalExpense,
    pakanSpent,
    tenagaSpent,
    kulakSpent,
    cicilanSpent,
    otherExpense,
    pakanBudget: cfg.pakan_weekly,
    tenagaBudget: cfg.tenaga_weekly,
    alokasiKulak,
    setoranTabunganWajib,
    bepProgressPct: targetWeeklyBep > 0 ? Math.min(100, Math.round((omzet / targetWeeklyBep) * 100)) : 0,
    safeProgressPct: targetWeeklySafe > 0 ? Math.min(100, Math.round((omzet / targetWeeklySafe) * 100)) : 0,
  };
}

/**
 * Hitung panel Rekap Bulanan untuk bulan YYYY-MM tertentu.
 */
export function computeMonthlyRecap(keuanganRows = [], monthPrefix, metrics) {
  const rows = (keuanganRows || []).filter((r) => {
    const d = toWibDateStr(r.tanggal);
    return monthPrefix ? d.startsWith(monthPrefix) : true;
  });

  let omzet = 0;
  let modalMasuk = 0;
  let totalExpense = 0;
  const byCategory = {};
  for (const c of EXPENSE_CATEGORIES) byCategory[c] = 0;
  byCategory.Lainnya = 0;

  for (const r of rows) {
    const income = Number(r.pendapatan_kotor || 0);
    const expense = Number(r.harga || 0);
    if (income > 0) {
      if (isCapitalInjectionRow(r)) modalMasuk += income;
      else omzet += income;
    }
    if (expense > 0) {
      totalExpense += expense;
      const cat = classifyExpenseCategory(r);
      byCategory[cat] = (byCategory[cat] || 0) + expense;
    }
  }

  const hppRatio = metrics?.stockBenchmark?.hppRatio ?? 0.289;
  const totalBebanWajib = metrics?.breakdown?.totalBebanWajib || 0;
  const cadanganTarget4Bln = metrics?.config?.cadangan_tenaga_4bln_target || 100000;
  const cadanganMonthly = metrics?.breakdown?.cadanganTenagaMonthly || 25000;

  const estDanaKulak = Math.round(omzet * hppRatio);
  const grossProfitAfterKulak = omzet - estDanaKulak;
  const bebanWajibPct =
    totalBebanWajib > 0 ? Math.min(100, Math.round((grossProfitAfterKulak / totalBebanWajib) * 100)) : 100;
  const surplusAfterBebanWajib = grossProfitAfterKulak - totalBebanWajib;

  // Saldo cadangan 4-bulanan tenaga yang terakumulasi (berbasis bulan berjalan jika margin cukup, plus pembandingan target 100rb)
  const cadanganBulanIni = grossProfitAfterKulak >= cadanganMonthly ? cadanganMonthly : Math.max(0, grossProfitAfterKulak);
  const cadanganPct = cadanganTarget4Bln > 0 ? Math.min(100, Math.round((cadanganBulanIni / cadanganTarget4Bln) * 100)) : 0;

  const kulakActual = byCategory['Kulak Ikan'] || 0;
  const kulakReserveRemaining = Math.max(0, estDanaKulak - kulakActual);
  const kulakPct = estDanaKulak > 0 ? Math.min(100, Math.round((kulakActual / estDanaKulak) * 100)) : 0;

  const sisaUangBersih = omzet - totalExpense;

  return {
    monthPrefix,
    omzet,
    modalMasuk,
    totalExpense,
    byCategory,
    estDanaKulak,
    kulakActual,
    kulakReserveRemaining,
    kulakPct,
    grossProfitAfterKulak,
    bebanWajibPct,
    surplusAfterBebanWajib,
    cadanganBulanIni,
    cadanganTarget4Bln,
    cadanganPct,
    sisaUangBersih,
  };
}

/**
 * Kalkulator Pembagi Toples / Amplop Pemasukan Harian.
 * Contoh: masuk Rp 100.000 -> otomatis dipecah ke Toples Kulak (~28,9%) + Toples Cicilan, Tenaga, Pakan, VPS, Plastik.
 */
export function computeDailyJarSplit(rawIncome, metrics) {
  const income = Math.max(0, Math.round(Number(rawIncome) || 0));
  const hppRatio = metrics?.stockBenchmark?.hppRatio ?? 0.289;
  const bd = metrics?.breakdown || {};
  const totalWajib = Math.max(1, Number(bd.totalBebanWajib || 1));

  // 1. Wajib sisihkan dulu porsi Kulak Restock (~28,9%)
  const kulakAmount = Math.round(income * hppRatio);
  const netForObligations = Math.max(0, income - kulakAmount);

  const rawJars = [
    {
      key: 'cicilan',
      name: 'Toples Bayar Cicilan (SPinjam / Utang)',
      icon: 'fa-hand-holding-usd',
      color: '#ef4444',
      monthlyTarget: Number(bd.activeCicilanMonthly || 0),
    },
    {
      key: 'tenaga',
      name: 'Toples Tenaga Kerja + Cadangan 4-Bln',
      icon: 'fa-users',
      color: '#a855f7',
      monthlyTarget: Number(bd.tenagaMonthly || 0) + Number(bd.cadanganTenagaMonthly || 0),
    },
    {
      key: 'pakan',
      name: 'Toples Pakan Ikan',
      icon: 'fa-cookie-bite',
      color: '#38bdf8',
      monthlyTarget: Number(bd.pakanMonthly || 0),
    },
    {
      key: 'vps',
      name: 'Toples Web / VPS / Domain',
      icon: 'fa-server',
      color: '#6366f1',
      monthlyTarget: Number(bd.webVpsMonthly || 0),
    },
    {
      key: 'plastik',
      name: 'Toples Plastik & Perlengkapan',
      icon: 'fa-box-open',
      color: '#14b8a6',
      monthlyTarget: Number(bd.plastikMonthly || 0) + Number(bd.waterElectricMonthly || 0),
    },
  ].filter((j) => j.monthlyTarget > 0);

  const weeks = metrics?.config?.weeks_per_month || 4;
  const bepMonthly = metrics?.targets?.bep?.monthly || 0;
  const kulakBepMonthly = Math.round(bepMonthly * hppRatio);
  const kulakBepWeekly = Math.round(kulakBepMonthly / weeks);

  let allocatedObl = 0;
  const obligationJars = rawJars.map((j, idx) => {
    const share = j.monthlyTarget / totalWajib;
    const amt =
      idx === rawJars.length - 1
        ? Math.max(0, netForObligations - allocatedObl)
        : Math.round(netForObligations * share);
    allocatedObl += amt;
    const weeklyRaw = Math.round(j.monthlyTarget / weeks);
    const weeklyRounded = roundUp10k(weeklyRaw);
    return {
      ...j,
      weeklyTarget: weeklyRaw,
      weeklyRounded,
      monthlyRounded: weeklyRounded * weeks,
      amount: amt,
      pctOfIncome: income > 0 ? Number(((amt / income) * 100).toFixed(1)) : 0,
    };
  });

  const kulakFullMonthly = Number(metrics?.stockBenchmark?.totalModalNonKontes || 947000);
  const kulakFullWeeklyRaw = Math.round(kulakFullMonthly / weeks);
  const kulakFullWeeklyRounded = roundUp10k(kulakFullWeeklyRaw);
  const kulakBepWeeklyRounded = roundUp10k(kulakBepWeekly);
  const jars = [
    {
      key: 'kulak',
      name: 'Toples Kulak Restock Ikan',
      icon: 'fa-fish',
      color: '#D4AF37',
      monthlyTarget: kulakFullMonthly,
      weeklyTarget: kulakFullWeeklyRaw,
      weeklyRounded: kulakFullWeeklyRounded,
      monthlyRounded: kulakFullWeeklyRounded * weeks,
      bepMonthlyTarget: kulakBepMonthly,
      bepWeeklyTarget: kulakBepWeekly,
      bepWeeklyRounded: kulakBepWeeklyRounded,
      bepMonthlyRounded: kulakBepWeeklyRounded * weeks,
      amount: kulakAmount,
      pctOfIncome: income > 0 ? Number(((kulakAmount / income) * 100).toFixed(1)) : Number((hppRatio * 100).toFixed(1)),
    },
    ...obligationJars,
  ];

  const totalWajibWeeklyRounded = obligationJars.reduce((s, j) => s + j.weeklyRounded, 0);

  return {
    income,
    kulakAmount,
    netForObligations,
    totalWajibMonthly: Number(bd.totalBebanWajib || 0),
    totalWajibWeekly: Math.round(Number(bd.totalBebanWajib || 0) / weeks),
    totalWajibWeeklyRounded,
    totalWajibMonthlyRounded: totalWajibWeeklyRounded * weeks,
    kulakBepMonthly,
    kulakBepWeekly,
    kulakBepWeeklyRounded,
    kulakFullMonthly,
    kulakFullWeekly: kulakFullWeeklyRaw,
    kulakFullWeeklyRounded,
    jars,
  };
}
