'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import {
  DEFAULT_FINANCE_CONFIG,
  computePlanningMetrics,
  formatRp,
} from '@/lib/financePlanningCalc';
import '@/app/homepage.css';
import './jadwal.css';

const getTodayWib = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const WEEKDAY_HEADERS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function getDaysInMonth(yearMonth) {
  const [y, m] = yearMonth.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function getFirstWeekday(yearMonth) {
  const [y, m] = yearMonth.split('-').map(Number);
  return new Date(y, m - 1, 1).getDay(); // 0 = Minggu
}

function buildDailyTasks({ dateStr, dayOfWeek, dayNum, daysInMonth, dailyWajib, dailyBepOmzet, minFishDaily }) {
  const isSunday = dayOfWeek === 0;
  const isMonday = dayOfWeek === 1;
  const isSaturday = dayOfWeek === 6;
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isKurasDay = isSunday || isMonday;
  const isLiveDay = dayOfWeek === 3 || dayOfWeek === 0; // Rabu & Minggu

  const tasks = [
    {
      key: 'pakan_pagi',
      time: isSaturday ? '05:30–06:00' : '08:00–11:00',
      title: isSaturday ? 'Beri Pakan Ikan (Sebelum Kuliah Pagi / Titip)' : 'Beri Pakan Ikan Pagi',
      desc: 'Cek kesehatan & mental ikan di Rak Putih, Rak 3 Meter, dan Rak Pertadex.',
      tag: 'Rutin Harian',
      tagColor: '#38bdf8',
    },
    {
      key: 'buka_toko',
      time: '10:00–20:00',
      title: 'Buka Toko & Layani Chat WA / Pengunjung',
      desc: isSaturday
        ? 'Hari Sabtu kuliah full (06:00–22:00) — pantau chat WA di jam istirahat & arahkan pembeli ke /rak.'
        : 'Buka galeri 10:00–20:00, balas chat WA dengan cepat & arahkan pembeli cek stok di /rak.',
      tag: 'Operasional',
      tagColor: '#10b981',
    },
  ];

  if (isKurasDay) {
    tasks.push({
      key: 'kuras_air',
      time: isSunday ? '09:00–12:00' : '12:00–15:00',
      title: `Jadwal Kuras & Ganti Air Soliter (${isSunday ? 'Minggu' : 'Senin'})`,
      desc: 'Ganti air bersih, tambahkan daun ketapang & garam ikan secukupnya agar sirip & warna tetap prima.',
      tag: 'Kuras Air',
      tagColor: '#06b6d4',
    });
  }

  tasks.push({
    key: 'post_ikan',
    time: isSaturday ? 'Terjadwal / 22:00' : '13:00–16:30',
    title: isSaturday ? 'Wajib Post 3 Ikan (Pakai Draft Video Malam Sebelumnya)' : 'Wajib Post Minimal 3 Ikan (TikTok / IG Reels / Story)',
    desc: 'Upload 3 konten ikan tajam dari Rak Putih / Rak 3 Meter, sertakan link cupangklaten.my.id/rak di bio/caption.',
    tag: 'Konten 3 Ikan',
    tagColor: '#f59e0b',
    link: '/rak',
    linkLabel: 'Buka /rak',
  });

  tasks.push({
    key: 'target_jual',
    time: 'Target Hari Ini',
    title: `Target Laku Min. ${minFishDaily} Ekor · Omzet Min. ${formatRp(dailyBepOmzet)}`,
    desc: `Porsi beban wajib hari ini ${formatRp(dailyWajib)} + dana kulak ~28,9% (dibagi ${daysInMonth} hari). Jika hari ini sepi, kejar di jadwal Live Lelang.`,
    tag: 'Target Omzet',
    tagColor: '#fbbf24',
  });

  if (isLiveDay) {
    tasks.push({
      key: 'live_lelang',
      time: isSunday ? '19:30–21:30' : '15:30–17:30',
      title: isSunday ? 'Live Lelang Utama Minggu Malam (Target 6–8 Ekor)' : 'Live Lelang Sesi Sore Sebelum Kuliah (Target 5–6 Ekor)',
      desc: 'Buka pemanasan dengan Rak Putih (10k–25k), lalu naik ke Rak 3m (50k–75k). Selesai live kirim Tagihan WA dari Admin.',
      tag: 'Live Lelang',
      tagColor: '#ec4899',
      link: '/admin',
      linkLabel: 'Admin Transaksi',
    });
  }

  tasks.push({
    key: 'video_update_stok',
    time: isWeekday || isSaturday ? '22:00–22:45 (Setelah Kuliah)' : '16:00–18:00',
    title: 'Rekam Video Stok Baru & Update Virtual Rak',
    desc: 'Tandai ikan yang terjual (SOLD) di Admin → Virtual Rak, dan siapkan 3 video stok untuk bahan posting besok.',
    tag: 'Stok & Video',
    tagColor: '#a855f7',
    link: '/admin?tab=Virtual%20Rak',
    linkLabel: 'Virtual Rak',
  });

  tasks.push({
    key: 'catat_keuangan',
    time: isWeekday || isSaturday ? '22:45–23:10 (Setelah Kuliah)' : '21:30–22:00',
    title: 'Catat Pemasukan, Pengeluaran & Isi Toples Harian',
    desc: 'Input semua transaksi hari ini di /keuangan lalu masukkan uang kertas ke toples sesuai target mingguan.',
    tag: 'Keuangan',
    tagColor: '#10b981',
    link: '/keuangan',
    linkLabel: 'Buka /keuangan',
  });

  // Tugas khusus tanggal penting
  if (dayNum === 5) {
    tasks.push({
      key: 'bayar_spinjam_5',
      time: 'WAJIB TGL 5',
      title: 'Jatuh Tempo Bayar Cicilan SPinjam Lama (Rp 598.229)',
      desc: 'Ambil uang dari Toples Cicilan → bayar SPinjam → klik "Bayar Cicilan" di /keuangan agar kas & progres lunas tercatat.',
      tag: 'Jatuh Tempo',
      tagColor: '#ef4444',
      link: '/keuangan',
      linkLabel: 'Bayar di Keuangan',
    });
  }
  if (dayNum === 15) {
    tasks.push({
      key: 'kulak_cek_15',
      time: 'EVALUASI TGL 15',
      title: 'Cek Pos Kulak (Kulak Gelombang 1) & Pastikan Toples Tgl 27 Penuh',
      desc: 'Jika 15–20 slot/rak kosong, kulak ulang pakai Pos Dana Kulak (28,9%) saja. Pastikan uang Rp 249.000 untuk Tgl 27 sudah siap.',
      tag: 'Kulak & Cek',
      tagColor: '#D4AF37',
      link: '/keuangan',
      linkLabel: 'Cek Toples',
    });
  }
  if (dayNum === 27) {
    tasks.push({
      key: 'bayar_spinjam_27',
      time: 'WAJIB TGL 27',
      title: 'Jatuh Tempo Bayar Cicilan SPinjam Baru (Rp 249.000)',
      desc: 'Ambil uang dari Toples Cicilan → bayar SPinjam baru → klik "Bayar Cicilan" di /keuangan.',
      tag: 'Jatuh Tempo',
      tagColor: '#ef4444',
      link: '/keuangan',
      linkLabel: 'Bayar di Keuangan',
    });
  }
  if (isSunday) {
    tasks.push({
      key: 'tutup_kas_mingguan',
      time: 'MINGGU MALAM',
      title: 'Tutup Kas Mingguan & Cek 6 Toples Mingguan',
      desc: 'Cek total omzet 7 hari terakhir di /keuangan → Perencanaan, Target & Cicilan, lalu reset tracker toples untuk minggu baru.',
      tag: 'Tutup Kas',
      tagColor: '#38bdf8',
      link: '/keuangan',
      linkLabel: 'Tutup Kas',
    });
  }
  if (dayNum === daysInMonth) {
    tasks.push({
      key: 'rekap_bulanan',
      time: 'AKHIR BULAN',
      title: 'Rekap Bulanan & Cek Saldo Cadangan 4-Bulanan Tenaga',
      desc: 'Evaluasi pemenuhan beban wajib bulan ini, total ikan terjual, dan sisa laba bersih di tab Rekap Bulanan.',
      tag: 'Rekap Bulan',
      tagColor: '#10b981',
      link: '/keuangan',
      linkLabel: 'Rekap Bulanan',
    });
  }

  return tasks;
}

export default function JadwalPage() {
  const { data: session, status: authStatus } = useSession();
  const router = useRouter();

  const todayWib = useMemo(() => getTodayWib(), []);
  const [selectedMonth, setSelectedMonth] = useState(() => todayWib.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(() => todayWib);

  const [loading, setLoading] = useState(true);
  const [checks, setChecks] = useState({});
  const [customEvents, setCustomEvents] = useState([]);
  const [savingKey, setSavingKey] = useState('');
  const [config, setConfig] = useState(DEFAULT_FINANCE_CONFIG);
  const [obligations, setObligations] = useState([]);
  const [keuanganAll, setKeuanganAll] = useState([]);

  // Form tambah agenda/pertemuan khusus
  const [addOpen, setAddOpen] = useState(false);
  const [eventForm, setEventForm] = useState({ event_date: todayWib, event_time: '08:00', title: '', notes: '' });
  const [addingEvent, setAddingEvent] = useState(false);

  useEffect(() => {
    if (authStatus === 'unauthenticated') {
      router.push('/login');
      return;
    }
    if (session && session.user?.email !== 'zidanp13794@gmail.com') {
      router.push('/');
    }
  }, [session, authStatus, router]);

  const loadAll = useCallback(async () => {
    if (!session || session.user?.email !== 'zidanp13794@gmail.com') return;
    setLoading(true);
    try {
      const [schedRes, planRes] = await Promise.all([
        fetch(`/api/jadwal/?month=${encodeURIComponent(selectedMonth)}`, { cache: 'no-store' }),
        fetch('/api/keuangan/planning/', { cache: 'no-store' }),
      ]);
      if (schedRes.ok) {
        const sData = await schedRes.json();
        setChecks(sData.checks || {});
        setCustomEvents(sData.events || []);
      }
      if (planRes.ok) {
        const pData = await planRes.json();
        setConfig(pData.config || DEFAULT_FINANCE_CONFIG);
        setObligations(pData.obligations || []);
        setKeuanganAll(pData.keuanganAll || []);
      }
    } catch (err) {
      console.error('Jadwal load error:', err);
    } finally {
      setLoading(false);
    }
  }, [session, selectedMonth]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Saat bulan diganti, pastikan selectedDate ada di bulan tersebut
  useEffect(() => {
    if (!selectedDate.startsWith(selectedMonth)) {
      setSelectedDate(todayWib.startsWith(selectedMonth) ? todayWib : `${selectedMonth}-01`);
    }
  }, [selectedMonth, selectedDate, todayWib]);

  const metrics = useMemo(() => computePlanningMetrics(config, obligations), [config, obligations]);
  const daysInMonth = useMemo(() => getDaysInMonth(selectedMonth), [selectedMonth]);
  const firstWeekday = useMemo(() => getFirstWeekday(selectedMonth), [selectedMonth]);

  // Hitungan target harian dibagi jumlah hari bulan ini (misal 30 hari)
  const dailyWajib = Math.round(metrics.breakdown.totalBebanWajib / daysInMonth);
  const dailyBepOmzet = Math.round(metrics.targets.bep.monthly / daysInMonth);
  const minFishDaily = Math.max(1, Math.ceil(dailyBepOmzet / (metrics.stockBenchmark.avgPricePerFish || 41519)));

  // Map omzet aktual harian dari finance_keuangan
  const dailyActualOmzetMap = useMemo(() => {
    const map = {};
    for (const r of keuanganAll) {
      const inc = Number(r.pendapatan_kotor || 0);
      if (inc <= 0) continue;
      const text = `${r.keterangan || ''} ${r.kategori || ''}`.toLowerCase();
      if (text.includes('[modal_masuk]') || text.includes('[topup_modal]')) continue;
      const d = new Date(r.tanggal).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      map[d] = (map[d] || 0) + inc;
    }
    return map;
  }, [keuanganAll]);

  // Generate semua hari di bulan terpilih
  const calendarDays = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const list = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      const dow = new Date(y, m - 1, d).getDay();
      const tasks = buildDailyTasks({
        dateStr,
        dayOfWeek: dow,
        dayNum: d,
        daysInMonth,
        dailyWajib,
        dailyBepOmzet,
        minFishDaily,
      });
      const dayEvents = customEvents.filter((ev) => ev.event_date === dateStr);
      const doneRoutine = tasks.filter((t) => !!checks[`${dateStr}:${t.key}`]).length;
      const doneEvents = dayEvents.filter((ev) => ev.is_done).length;
      list.push({
        dayNum: d,
        dateStr,
        dayOfWeek: dow,
        dayName: DAY_NAMES_ID[dow],
        tasks,
        events: dayEvents,
        doneCount: doneRoutine + doneEvents,
        totalCount: tasks.length + dayEvents.length,
        actualOmzet: dailyActualOmzetMap[dateStr] || 0,
      });
    }
    return list;
  }, [selectedMonth, daysInMonth, dailyWajib, dailyBepOmzet, minFishDaily, checks, customEvents, dailyActualOmzetMap]);

  const activeDay = useMemo(
    () => calendarDays.find((d) => d.dateStr === selectedDate) || calendarDays[0],
    [calendarDays, selectedDate]
  );

  const monthStats = useMemo(() => {
    let totalTasks = 0;
    let totalDone = 0;
    let completedDays = 0;
    for (const d of calendarDays) {
      totalTasks += d.totalCount;
      totalDone += d.doneCount;
      if (d.totalCount > 0 && d.doneCount === d.totalCount) completedDays++;
    }
    const pct = totalTasks > 0 ? Math.round((totalDone / totalTasks) * 100) : 0;
    return { totalTasks, totalDone, completedDays, pct };
  }, [calendarDays]);

  const handleToggleTask = async (dateStr, taskKey) => {
    const mapKey = `${dateStr}:${taskKey}`;
    const nextDone = !checks[mapKey];

    // Optimistic update
    setChecks((prev) => ({ ...prev, [mapKey]: nextDone }));
    setSavingKey(mapKey);
    try {
      const res = await fetch('/api/jadwal/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ check_date: dateStr, task_key: taskKey, is_done: nextDone }),
      });
      if (!res.ok) {
        // Revert on error
        setChecks((prev) => ({ ...prev, [mapKey]: !nextDone }));
      }
    } catch {
      setChecks((prev) => ({ ...prev, [mapKey]: !nextDone }));
    } finally {
      setSavingKey('');
    }
  };

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!eventForm.title.trim() || !eventForm.event_date) return;
    setAddingEvent(true);
    try {
      const res = await fetch('/api/jadwal/', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(eventForm),
      });
      const data = await res.json();
      if (res.ok && data.event) {
        if (data.event.event_date.startsWith(selectedMonth)) {
          setCustomEvents((prev) =>
            [...prev, data.event].sort((a, b) =>
              `${a.event_date} ${a.event_time}`.localeCompare(`${b.event_date} ${b.event_time}`)
            )
          );
        } else {
          setSelectedMonth(data.event.event_date.slice(0, 7));
        }
        setSelectedDate(data.event.event_date);
        setEventForm({ event_date: data.event.event_date, event_time: '08:00', title: '', notes: '' });
        setAddOpen(false);
      }
    } finally {
      setAddingEvent(false);
    }
  };

  const handleToggleEvent = async (ev) => {
    const nextDone = !ev.is_done;
    setCustomEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, is_done: nextDone } : x)));
    try {
      const res = await fetch('/api/jadwal/', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ev.id, is_done: nextDone }),
      });
      if (!res.ok) {
        setCustomEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, is_done: !nextDone } : x)));
      }
    } catch {
      setCustomEvents((prev) => prev.map((x) => (x.id === ev.id ? { ...x, is_done: !nextDone } : x)));
    }
  };

  const handleDeleteEvent = async (evId) => {
    if (!confirm('Hapus jadwal tambahan ini?')) return;
    setCustomEvents((prev) => prev.filter((x) => x.id !== evId));
    await fetch(`/api/jadwal/?id=${evId}`, { method: 'DELETE' });
  };

  if (authStatus === 'loading' || loading) {
    return (
      <div className="jd-page">
        <Navbar />
        <main className="jd-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '65vh' }}>
          <div style={{ color: 'var(--ed-ink-muted)' }}>
            <i className="fas fa-spinner fa-spin" style={{ marginRight: '8px' }} />
            Memuat Jadwal &amp; Checklist Bulanan...
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const activeDayIsWeekendSat = activeDay?.dayOfWeek === 6;
  const activeDayIsWeekday = activeDay && activeDay.dayOfWeek >= 1 && activeDay.dayOfWeek <= 5;
  const kuliahBadgeText = activeDayIsWeekendSat
    ? 'Kuliah Full: 06:00 – 22:00'
    : activeDayIsWeekday
      ? 'Kuliah Sore: 18:00 – 22:00'
      : 'Hari Minggu · Bebas Kuliah';

  return (
    <div className="jd-page">
      <Navbar />

      <main className="jd-main">
        <div className="jd-header">
          <div>
            <div className="jd-kicker">
              <i className="fas fa-calendar-check" />
              <span>JADWAL OPERASIONAL &amp; TARGET HARIAN · CANS.BETTA X CUPANGKLATEN</span>
            </div>
            <h1 className="jd-title">Jadwal &amp; Ceklis Bulanan</h1>
            <p className="jd-sub">
              Tersinkron otomatis dengan target beban wajib di Keuangan, jam buka toko (10:00–20:00), jam pakan (08:00–11:00), jadwal kuras (Minggu/Senin), &amp; jadwal kuliah kamu.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: '9px',
                border: '1px solid var(--ed-rule-strong, rgba(255,255,255,0.2))',
                background: 'var(--ed-surface, #131317)',
                color: 'var(--ed-ink, #fff)',
                fontSize: '13px',
                fontWeight: 700,
              }}
            />
            <Link href="/keuangan" className="dp-btn dp-btn-outline" style={{ padding: '8px 13px', fontSize: '12px', textDecoration: 'none', borderRadius: '9px', border: '1px solid var(--ed-rule-strong)', color: 'var(--ed-ink)' }}>
              <i className="fas fa-wallet" style={{ marginRight: '6px', color: '#fbbf24' }} />Keuangan
            </Link>
            <Link href="/admin?tab=Virtual%20Rak" className="dp-btn dp-btn-outline" style={{ padding: '8px 13px', fontSize: '12px', textDecoration: 'none', borderRadius: '9px', border: '1px solid var(--ed-rule-strong)', color: 'var(--ed-ink)' }}>
              <i className="fas fa-th-large" style={{ marginRight: '6px', color: '#38bdf8' }} />Virtual Rak
            </Link>
          </div>
        </div>

        {/* ─── KARTU TARGET HARIAN OTOMATIS (DIBAGI 30/31 HARI) ────────────── */}
        <section className="jd-stats-grid">
          <div className="jd-stat-card">
            <div className="jd-stat-label">Beban Wajib / Hari (÷ {daysInMonth} hr)</div>
            <div className="jd-stat-val" style={{ color: '#ef4444' }}>{formatRp(dailyWajib)}</div>
            <div className="jd-stat-sub">Total wajib: {formatRp(metrics.breakdown.totalBebanWajib)}/bln</div>
          </div>
          <div className="jd-stat-card">
            <div className="jd-stat-label">Min. Omzet Harian (BEP + Kulak)</div>
            <div className="jd-stat-val" style={{ color: '#f59e0b' }}>{formatRp(dailyBepOmzet)}</div>
            <div className="jd-stat-sub">Min. laku: <strong>{minFishDaily} ekor/hari</strong> · Post: <strong>3 ikan/hr</strong></div>
          </div>
          <div className="jd-stat-card">
            <div className="jd-stat-label">Progres Ceklis Bulan Ini</div>
            <div className="jd-stat-val" style={{ color: '#10b981' }}>{monthStats.pct}%</div>
            <div className="jd-stat-sub">{monthStats.totalDone} / {monthStats.totalTasks} tugas · {monthStats.completedDays} hari tuntas 100%</div>
          </div>
          <div className="jd-stat-card">
            <div className="jd-stat-label">Jam Operasional &amp; Kuliah</div>
            <div className="jd-stat-val" style={{ fontSize: '0.98rem', color: '#38bdf8', marginTop: '6px' }}>Toko 10:00–20:00</div>
            <div className="jd-stat-sub">Pakan 08–11 · Kuliah Sen–Jum 18–22, Sab 06–22</div>
          </div>
        </section>

        {/* ─── KALENDER 30/31 HARI INTERAKTIF ──────────────────────────────── */}
        <section className="jd-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            <strong style={{ fontSize: '14.5px' }}>
              <i className="fas fa-calendar-alt" style={{ marginRight: '7px', color: '#fbbf24' }} />
              Pilih Tanggal ({selectedMonth})
            </strong>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--ed-ink-muted)' }}>
              <span><span className="jd-day-dot" style={{ display: 'inline-block', background: '#06b6d4', marginRight: '4px' }} />Kuras (Min/Sen)</span>
              <span><span className="jd-day-dot" style={{ display: 'inline-block', background: '#ef4444', marginRight: '4px' }} />SPinjam (Tgl 5 &amp; 27)</span>
              <span><span className="jd-day-dot" style={{ display: 'inline-block', background: '#ec4899', marginRight: '4px' }} />Live Lelang</span>
              <span><span className="jd-day-dot" style={{ display: 'inline-block', background: '#a855f7', marginRight: '4px' }} />Agenda Khusus</span>
              <span><span className="jd-day-dot" style={{ display: 'inline-block', background: '#10b981', marginRight: '4px' }} />Selesai 100%</span>
            </div>
          </div>

          <div className="jd-cal-grid">
            {WEEKDAY_HEADERS.map((w) => (
              <div key={w} className="jd-cal-weekday">{w}</div>
            ))}
            {[...Array(firstWeekday)].map((_, idx) => (
              <div key={`pad-${idx}`} />
            ))}
            {calendarDays.map((d) => {
              const isSelected = d.dateStr === activeDay?.dateStr;
              const isToday = d.dateStr === todayWib;
              const isDoneAll = d.totalCount > 0 && d.doneCount === d.totalCount;
              const isKuras = d.dayOfWeek === 0 || d.dayOfWeek === 1;
              const isDue = d.dayNum === 5 || d.dayNum === 27;
              const isLive = d.dayOfWeek === 0 || d.dayOfWeek === 3;

              return (
                <button
                  key={d.dateStr}
                  type="button"
                  className={`jd-day-btn ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${isDoneAll ? 'done-all' : ''}`}
                  onClick={() => setSelectedDate(d.dateStr)}
                >
                  <span className="jd-day-num">{d.dayNum}</span>
                  <span className="jd-day-ratio" style={{ color: isDoneAll ? '#10b981' : undefined }}>
                    {d.doneCount}/{d.totalCount}
                  </span>
                  <div className="jd-day-dots">
                    {isKuras && <span className="jd-day-dot" style={{ background: '#06b6d4' }} title="Kuras Air" />}
                    {isDue && <span className="jd-day-dot" style={{ background: '#ef4444' }} title="Jatuh Tempo SPinjam" />}
                    {isLive && <span className="jd-day-dot" style={{ background: '#ec4899' }} title="Live Lelang" />}
                    {d.events.length > 0 && <span className="jd-day-dot" style={{ background: '#a855f7' }} title={`${d.events.length} Agenda Khusus`} />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ─── CHECKLIST HARIAN DETAIL UNTUK TANGGAL TERPILIH ──────────────── */}
        {activeDay && (
          <section className="jd-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
              <div>
                <h2 style={{ margin: '0 0 4px', fontSize: '1.25rem', fontWeight: 800 }}>
                  {activeDay.dayName}, {activeDay.dayNum}{' '}
                  {new Date(`${activeDay.dateStr}T12:00:00+07:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                </h2>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span
                    className="jd-badge"
                    style={{
                      background: activeDayIsWeekendSat ? 'rgba(239,68,68,0.16)' : activeDayIsWeekday ? 'rgba(245,158,11,0.16)' : 'rgba(16,185,129,0.16)',
                      color: activeDayIsWeekendSat ? '#f87171' : activeDayIsWeekday ? '#fbbf24' : '#34d399',
                    }}
                  >
                    <i className="fas fa-graduation-cap" /> {kuliahBadgeText}
                  </span>
                  <span
                    className="jd-badge"
                    style={{
                      background: activeDay.actualOmzet >= dailyBepOmzet ? 'rgba(16,185,129,0.16)' : 'rgba(56,189,248,0.14)',
                      color: activeDay.actualOmzet >= dailyBepOmzet ? '#34d399' : '#38bdf8',
                    }}
                  >
                    <i className="fas fa-coins" /> Omzet Tercatat: {formatRp(activeDay.actualOmzet)} / {formatRp(dailyBepOmzet)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    setEventForm((prev) => ({ ...prev, event_date: activeDay.dateStr }));
                    setAddOpen((v) => !v);
                  }}
                  style={{
                    padding: '7px 13px',
                    borderRadius: '9px',
                    border: 'none',
                    background: '#a855f7',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <i className={`fas ${addOpen ? 'fa-times' : 'fa-plus'}`} />
                  <span>{addOpen ? 'Tutup Form' : 'Tambah Jadwal / Agenda'}</span>
                </button>
                <div style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '13px', fontWeight: 700, color: activeDay.doneCount === activeDay.totalCount ? '#10b981' : '#fbbf24' }}>
                  {activeDay.doneCount} / {activeDay.totalCount} Selesai
                </div>
              </div>
            </div>

            {/* Form Tambah Jadwal / Pertemuan Khusus */}
            {addOpen && (
              <form
                onSubmit={handleAddEvent}
                style={{
                  padding: '14px',
                  borderRadius: '11px',
                  background: 'rgba(168, 85, 247, 0.09)',
                  border: '1px solid rgba(168, 85, 247, 0.35)',
                  marginBottom: '14px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                  gap: '10px',
                  alignItems: 'end',
                }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--ed-ink-muted)', marginBottom: '4px' }}>Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={eventForm.event_date}
                    onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--ed-rule-strong)', background: 'var(--ed-bg-elevated)', color: 'var(--ed-ink)', fontSize: '12.5px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--ed-ink-muted)', marginBottom: '4px' }}>Jam *</label>
                  <input
                    type="time"
                    required
                    value={eventForm.event_time}
                    onChange={(e) => setEventForm({ ...eventForm, event_time: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--ed-rule-strong)', background: 'var(--ed-bg-elevated)', color: 'var(--ed-ink)', fontSize: '12.5px' }}
                  />
                </div>
                <div style={{ gridColumn: 'span 2' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--ed-ink-muted)', marginBottom: '4px' }}>Nama Jadwal / Pertemuan *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Beli cacing sutra / COD pembeli / Ketemu supplier"
                    value={eventForm.title}
                    onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--ed-rule-strong)', background: 'var(--ed-bg-elevated)', color: 'var(--ed-ink)', fontSize: '12.5px' }}
                  />
                </div>
                <div style={{ gridColumn: 'span 2' }}>
                  <label style={{ display: 'block', fontSize: '11px', color: 'var(--ed-ink-muted)', marginBottom: '4px' }}>Catatan (Opsional)</label>
                  <input
                    type="text"
                    placeholder="Lokasi, kontak, atau nominal..."
                    value={eventForm.notes}
                    onChange={(e) => setEventForm({ ...eventForm, notes: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--ed-rule-strong)', background: 'var(--ed-bg-elevated)', color: 'var(--ed-ink)', fontSize: '12.5px' }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingEvent}
                  style={{
                    padding: '9px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#a855f7',
                    color: '#ffffff',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {addingEvent ? 'Menyimpan...' : 'Simpan Agenda'}
                </button>
              </form>
            )}

            {/* Daftar Agenda Khusus di Tanggal Ini */}
            {activeDay.events && activeDay.events.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono), monospace', fontWeight: 700, color: '#c084fc', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                  Agenda / Pertemuan Khusus ({activeDay.events.length})
                </div>
                <div className="jd-task-list">
                  {activeDay.events.map((ev) => (
                    <div
                      key={ev.id}
                      className={`jd-task-item ${ev.is_done ? 'done' : ''}`}
                      style={{ borderLeft: '3px solid #a855f7' }}
                    >
                      <input
                        type="checkbox"
                        checked={ev.is_done}
                        onChange={() => handleToggleEvent(ev)}
                        style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: '#10b981', flexShrink: 0, cursor: 'pointer' }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }} onClick={() => handleToggleEvent(ev)}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap', marginBottom: '3px' }}>
                          <span className="jd-task-time" style={{ background: 'rgba(168, 85, 247, 0.2)', color: '#d8b4fe' }}>
                            {ev.event_time} WIB
                          </span>
                          <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', background: 'rgba(168, 85, 247, 0.16)', color: '#c084fc' }}>
                            Agenda Khusus
                          </span>
                        </div>
                        <div style={{ fontSize: '13.5px', fontWeight: 700, textDecoration: ev.is_done ? 'line-through' : 'none', opacity: ev.is_done ? 0.65 : 1 }}>
                          {ev.title}
                        </div>
                        {ev.notes && (
                          <div style={{ fontSize: '12px', color: 'var(--ed-ink-muted)', marginTop: '2px' }}>{ev.notes}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(ev.id)}
                        style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', borderRadius: '7px', padding: '5px 8px', cursor: 'pointer', fontSize: '11px' }}
                        title="Hapus agenda"
                      >
                        <i className="fas fa-trash" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="jd-task-list">
              {activeDay.tasks.map((task) => {
                const mapKey = `${activeDay.dateStr}:${task.key}`;
                const isDone = !!checks[mapKey];
                const isSaving = savingKey === mapKey;
                return (
                  <label key={task.key} className={`jd-task-item ${isDone ? 'done' : ''}`}>
                    <input
                      type="checkbox"
                      checked={isDone}
                      disabled={isSaving}
                      onChange={() => handleToggleTask(activeDay.dateStr, task.key)}
                      style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: '#10b981', flexShrink: 0, cursor: 'pointer' }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '7px', marginBottom: '4px' }}>
                        <span className="jd-task-time">{task.time}</span>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: `${task.tagColor}22`,
                            color: task.tagColor,
                          }}
                        >
                          {task.tag}
                        </span>
                        {task.link && (
                          <Link
                            href={task.link}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              marginLeft: 'auto',
                              fontSize: '11px',
                              fontWeight: 700,
                              color: '#38bdf8',
                              textDecoration: 'none',
                            }}
                          >
                            {task.linkLabel} →
                          </Link>
                        )}
                      </div>
                      <div style={{ fontSize: '13.5px', fontWeight: 700, textDecoration: isDone ? 'line-through' : 'none', opacity: isDone ? 0.65 : 1 }}>
                        {task.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--ed-ink-muted)', marginTop: '2px', lineHeight: 1.5 }}>
                        {task.desc}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
