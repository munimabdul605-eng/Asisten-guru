/**
 * Konfigurasi aplikasi, profil Edisi Mandiri (Guru Mapel, Guru Kelas SD/MI, Wali Kelas SMP/SMA),
 * utilitas format WIB, kalkulasi nilai, dan seed data per edisi.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});

  AWK.DEFAULT_GAS_URL =
    'https://script.google.com/macros/s/AKfycbxtqZ1I69UGYRV3J9Y2QxZYexeEq-FCOVzSF2HOCsqKAmO1bjUjtcoi8rsOyScS7Q9F/exec';

  AWK.STORAGE_KEYS = {
    GAS_URL: 'awk_gas_url',
    CACHE: 'awk_cache_v1',
    THEME: 'awk_theme',
    DEMO_DB: 'awk_demo_db_v1',
    JENJANG: 'awk_jenjang_mode',
    ROLE_PROFILE: 'awk_role_profile_v1',
    DUAL_SUBMODE: 'awk_dual_submode_v1',
    CUSTOM_KELAS: 'awk_custom_kelas_v1',
    DB_SD: 'awk_db_sd_v2',
    DB_SMP: 'awk_db_smp_v2',
    DB_MAPEL_PREFIX: 'awk_db_mapel_v1_',
    MAPEL_KELAS: 'awk_mapel_active_kelas_v1'
  };

  AWK.ROLE_PROFILES = {
    sd: {
      id: 'sd',
      code: 'SD',
      tone: 'sky',
      title: 'Guru Kelas SD',
      shortSub: '1 kelas \u2022 Semua menu',
      desc: '1 rombel tetap, mengajar multi-mapel dan komunikasi intensif dengan orang tua.',
      menuCount: 6,
      menusSummary: 'Beranda, Presensi & WA, Leger Multi-Mapel, Jurnal Kelas, Kas & Drive, Data Siswa QR'
    },
    mapel: {
      id: 'mapel',
      code: 'MP',
      tone: 'lavender',
      title: 'Guru Mapel',
      shortSub: 'Multi-kelas \u2022 Tanpa Kas',
      desc: 'Mengajar 1 mapel di banyak rombel tanpa menu kas & berkas.',
      menuCount: 5,
      menusSummary: 'Beranda, Absensi & Rekap, Nilai Mapel, Catatan Perkembangan, Data Siswa QR'
    },
    smp: {
      id: 'smp',
      code: 'WL',
      tone: 'mint',
      title: 'Wali Kelas SMP/SMA',
      shortSub: 'Leger 8+ mapel & BK',
      desc: 'Fokus 1 kelas binaan: deteksi alpha, pantau tunggakan remidi, pembinaan BK, & kas.',
      menuCount: 6,
      menusSummary: 'Beranda, Presensi & WA, Leger Lintas Mapel, Jurnal BK, Kas & Berkas, Data Siswa QR'
    },
    dual: {
      id: 'dual',
      code: 'WL+',
      tone: 'cream',
      title: 'Wali + Guru Mapel',
      shortSub: 'Switcher Binaan \u2194 Ajar',
      desc: 'Merangkap wali kelas sekaligus mengajar mapel lain dalam satu akun.',
      menuCount: 6,
      menusSummary: 'Switcher Kelas Binaan (6 menu penuh) \u2194 Mengajar (5 menu tanpa Kas)'
    }
  };

  AWK.JENJANG_CONFIG = {
    mapel: {
      id: 'mapel',
      shortLabel: 'Guru Mapel',
      roleTitle: 'Guru Mapel',
      appTitle: 'Asisten Guru Mapel',
      heroTitle: 'Asisten Guru Mata Pelajaran',
      heroDesc:
        'Kelola absensi harian lintas kelas ajar, input nilai Tugas-UTS-UAS, sorot remidi KKM, catatan perkembangan, dan ekspor laporan siap e-Rapor.',
      allowedViews: ['beranda', 'absensi', 'nilai', 'jurnal', 'siswa', 'pengaturan'],
      daftarKelas: ['10A', '10B', '10C'],
      defaultSettings: {
        jenjang: 'mapel',
        nama_sekolah: 'SMAN 1 Nusantara',
        nama_wali_kelas: 'Ibu Nadia Pratiwi, S.Pd.',
        nama_mapel: 'Matematika',
        nama_kelas: '10A',
        semester: 'Genap',
        tahun_ajaran: '2026/2027',
        kkm: 75,
        bobot_formatif: 40,
        bobot_sts: 30,
        bobot_sas: 30,
        bobot_tugas: 40,
        bobot_uts: 30,
        bobot_uas: 30,
        bobot_kehadiran: 0,
        nominal_kas_default: 0
      },
      mapelList: [
        { kode: 'MAPEL', nama: 'Matematika', singkat: 'MTK' }
      ],
      jurnalKategori: [
        'Keaktifan Kelas',
        'Progres Tugas / Praktik',
        'Perlu Pendampingan Remidi',
        'Prestasi Mapel'
      ],
      checklistKategori: [],
      navLabels: {
        beranda: 'Beranda Guru Mapel',
        absensi: 'Absensi & Rekap S/I/A',
        nilai: 'Nilai Mapel & Remidi',
        jurnal: 'Catatan Perkembangan',
        siswa: 'Data Siswa & Kartu QR',
        pengaturan: 'Pengaturan Mapel & Kelas'
      }
    },
    sd: {
      id: 'sd',
      shortLabel: 'SD / MI',
      roleTitle: 'Guru Kelas',
      appTitle: 'Asisten Guru Kelas',
      heroTitle: 'Asisten Guru Kelas SD/MI',
      heroDesc:
        'Kelola absensi QR, penilaian formatif-STS-SAS multi-mapel, buku penghubung orang tua, serta tabungan dan berkas siswa dalam satu buku kerja.',
      allowedViews: ['beranda', 'absensi', 'nilai', 'jurnal', 'kas', 'siswa', 'pengaturan'],
      defaultSettings: {
        jenjang: 'sd',
        nama_sekolah: 'SDN Harapan Bangsa',
        nama_wali_kelas: 'Ibu Siti Rahmawati, S.Pd.SD.',
        nama_kelas: '5A',
        semester: 'Genap',
        tahun_ajaran: '2026/2027',
        kkm: 70,
        bobot_formatif: 40,
        bobot_sts: 30,
        bobot_sas: 30,
        bobot_tugas: 40,
        bobot_uts: 30,
        bobot_uas: 30,
        bobot_kehadiran: 0,
        nominal_kas_default: 5000
      },
      mapelList: [
        { kode: 'PP', nama: 'Pendidikan Pancasila', singkat: 'Pancasila' },
        { kode: 'BIN', nama: 'Bahasa Indonesia', singkat: 'B. Indo' },
        { kode: 'MTK', nama: 'Matematika', singkat: 'MTK' },
        { kode: 'IPAS', nama: 'IPAS', singkat: 'IPAS' },
        { kode: 'SB', nama: 'Seni Budaya', singkat: 'Seni Budaya' },
        { kode: 'BIG', nama: 'Bahasa Inggris', singkat: 'B. Inggris' }
      ],
      jurnalKategori: [
        'Kemajuan Belajar',
        'Kebiasaan Baik',
        'Perlu Pendampingan',
        'Info Kesehatan'
      ],
      checklistKategori: [
        'Seragam & Perlengkapan',
        'Surat Izin Orang Tua',
        'Tabungan / Administrasi',
        'Tugas & Proyek Kelas'
      ],
      navLabels: {
        beranda: 'Beranda Guru Kelas',
        absensi: 'Absensi, QR & Rekap',
        nilai: 'Nilai Mapel & Leger',
        jurnal: 'Buku Penghubung Ortu',
        kas: 'Tabungan, Kas & Berkas',
        siswa: 'Data Siswa & Kartu QR',
        pengaturan: 'Pengaturan Kelas'
      }
    },
    smp: {
      id: 'smp',
      shortLabel: 'SMP / SMA',
      roleTitle: 'Wali Kelas',
      appTitle: 'Asisten Wali Kelas',
      heroTitle: 'Asisten Wali Kelas SMP/SMA',
      heroDesc:
        'Rekap leger lintas guru mapel, sorot remidi otomatis, jurnal pembinaan dan BK, kas kelas, serta laporan wali murid dalam satu alur terstruktur.',
      allowedViews: ['beranda', 'absensi', 'nilai', 'jurnal', 'kas', 'siswa', 'pengaturan'],
      defaultSettings: {
        jenjang: 'smp',
        nama_sekolah: 'SMPN 1 Nusantara',
        nama_wali_kelas: 'Bapak Hendra Kusuma, S.Pd.',
        nama_kelas: '8B',
        semester: 'Genap',
        tahun_ajaran: '2026/2027',
        kkm: 75,
        bobot_tugas: 30,
        bobot_uts: 25,
        bobot_uas: 35,
        bobot_kehadiran: 10,
        nominal_kas_default: 15000
      },
      mapelList: [
        { kode: 'PAI', nama: 'PAI', singkat: 'PAI' },
        { kode: 'PPKN', nama: 'PPKn', singkat: 'PPKn' },
        { kode: 'BIN', nama: 'B. Indo', singkat: 'B. Indo' },
        { kode: 'MTK', nama: 'Matematika', singkat: 'MTK' },
        { kode: 'IPA', nama: 'IPA', singkat: 'IPA' },
        { kode: 'IPS', nama: 'IPS', singkat: 'IPS' },
        { kode: 'BIG', nama: 'B. Inggris', singkat: 'B. Ing' },
        { kode: 'INF', nama: 'Informatika', singkat: 'Inf' }
      ],
      jurnalKategori: [
        'Prestasi Akademik/Non-Akademik',
        'Pelanggaran Tata Tertib',
        'Keterlambatan',
        'Konseling / Koordinasi BK'
      ],
      checklistKategori: [
        'Berkas Administrasi',
        'Tugas Lintas Mapel',
        'Surat Izin / Kegiatan'
      ],
      navLabels: {
        beranda: 'Beranda Wali Kelas',
        absensi: 'Absensi, QR & Rekap',
        nilai: 'Leger Lintas Mapel & Raport',
        jurnal: 'Jurnal Pembinaan & BK',
        kas: 'Kas & Checklist Berkas',
        siswa: 'Data Siswa & Kartu QR',
        pengaturan: 'Pengaturan Kelas'
      }
    }
  };

  AWK.DEFAULT_SETTINGS = Object.assign({}, AWK.JENJANG_CONFIG.smp.defaultSettings);

  function sanitizeText(value) {
    return String(value ?? '')
      .replace(/\s*\u2014\s*/g, ', ')
      .replace(/\u2014/g, ', ');
  }

  function esc(value) {
    return sanitizeText(value).replace(/[&<>"']/g, function (c) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c];
    });
  }

  function parseNum(val, fallback) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : (fallback ?? 0);
    if (val === null || val === undefined || val === '') return fallback ?? 0;
    const cleaned = String(val).trim().replace('%', '').replace(',', '.');
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : (fallback ?? 0);
  }

  function clampScore(val) {
    const n = parseNum(val, 0);
    return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
  }

  function normalizeEdition(val) {
    const v = String(val || '').trim().toLowerCase();
    if (v === 'sd') return 'sd';
    if (v === 'mapel') return 'mapel';
    return 'smp';
  }

  function getJenjangConfig(jenjang) {
    return AWK.JENJANG_CONFIG[normalizeEdition(jenjang)];
  }

  function getEffectiveMapelList(jenjang, settings) {
    const mode = normalizeEdition(jenjang);
    const cfg = AWK.JENJANG_CONFIG[mode];
    const s = settings || cfg.defaultSettings || {};
    if (mode === 'mapel') {
      const mName = sanitizeText(String(s.nama_mapel || 'Matematika').trim()) || 'Matematika';
      const words = mName.split(/\s+/).filter(Boolean);
      const mShort =
        mName.length <= 6
          ? mName.toUpperCase()
          : words.length >= 2
            ? words.map(function (w) { return w[0]; }).join('').toUpperCase().slice(0, 6)
            : mName.slice(0, 6).toUpperCase();
      return [{ kode: 'MAPEL', nama: mName, singkat: mShort }];
    }
    const base = (cfg.mapelList || []).map(function (m) {
      return { kode: m.kode, nama: m.nama, singkat: m.singkat, isExtra: false };
    });
    const extras = Array.isArray(s.extra_mapel) ? s.extra_mapel : [];
    extras.forEach(function (rawName) {
      const cleanName = sanitizeText(String(rawName || '').trim());
      if (!cleanName) return;
      const upper = cleanName.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const kode = 'EX_' + (upper.slice(0, 6) || 'MPL');
      const exists = base.some(function (m) {
        return m.kode === kode || m.nama.toLowerCase() === cleanName.toLowerCase();
      });
      if (!exists) {
        const words = cleanName.split(/\s+/).filter(Boolean);
        const singkat =
          cleanName.length <= 7
            ? cleanName
            : words.length >= 2
              ? words.map(function (w) { return w[0]; }).join('').toUpperCase().slice(0, 6)
              : cleanName.slice(0, 6);
        base.push({ kode: kode, nama: cleanName, singkat: singkat, isExtra: true });
      }
    });
    return base;
  }

  function todayISO() {
    const now = new Date();
    try {
      const formatted = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(now);
      if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
    } catch (e) {
      // Fallback UTC+7
    }
    const wib = new Date(now.getTime() + 7 * 3600 * 1000);
    return (
      wib.getUTCFullYear() +
      '-' +
      String(wib.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(wib.getUTCDate()).padStart(2, '0')
    );
  }

  function nowTimeHMS() {
    const now = new Date();
    try {
      const formatted = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).format(now);
      if (/^\d{2}:\d{2}:\d{2}$/.test(formatted)) return formatted;
    } catch (e) {
      // Fallback UTC+7
    }
    const wib = new Date(now.getTime() + 7 * 3600 * 1000);
    return (
      String(wib.getUTCHours()).padStart(2, '0') +
      ':' +
      String(wib.getUTCMinutes()).padStart(2, '0') +
      ':' +
      String(wib.getUTCSeconds()).padStart(2, '0')
    );
  }

  function parseDateWIB(dateStr) {
    if (!dateStr) return new Date();
    const s = String(dateStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      return new Date(s + 'T12:00:00+07:00');
    }
    return new Date(s);
  }

  function formatDateId(dateStr) {
    if (!dateStr) return '-';
    const d = parseDateWIB(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta'
    });
  }

  function formatDateShort(dateStr) {
    if (!dateStr) return '-';
    const d = parseDateWIB(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta'
    });
  }

  function formatMonthLabel(yyyyMm) {
    if (!yyyyMm || !/^\d{4}-\d{2}$/.test(yyyyMm)) return yyyyMm || '-';
    const d = new Date(yyyyMm + '-15T12:00:00+07:00');
    return d.toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta'
    });
  }

  function formatRupiah(nominal) {
    const num = Math.round(parseNum(nominal, 0));
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    return sign + 'Rp ' + abs.toLocaleString('id-ID');
  }

  function normalizeWa(raw) {
    let digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) {
      digits = '62' + digits.slice(1);
    } else if (digits.startsWith('8')) {
      digits = '62' + digits;
    }
    return digits;
  }

  function buildWaUrl(phone, text) {
    const wa = normalizeWa(phone);
    const encoded = encodeURIComponent(sanitizeText(text || ''));
    if (!wa) return 'https://wa.me/?text=' + encoded;
    return 'https://wa.me/' + wa + '?text=' + encoded;
  }

  function cleanParentSalutation(namaOrtu) {
    const raw = String(namaOrtu || '').trim();
    if (!raw || raw === '-') return 'Orang Tua / Wali';
    const lower = raw.toLowerCase();
    const honorifics = ['bapak', 'ibu', 'pak', 'bu', 'ayah', 'bunda', 'abi', 'ummi', 'umi', 'mama', 'papa'];
    const hasHonorific = honorifics.some(function (h) {
      return lower === h || lower.indexOf(h + ' ') === 0;
    });
    if (hasHonorific) {
      return raw;
    }
    return 'Bapak/Ibu ' + raw;
  }

  const UAS_SCHEMES = [
    {
      id: '25-10',
      label: '25 PG & 10 Essay (Standar 70%/30%)',
      maxPg: 25,
      maxEssay: 10,
      bobotPg: 70,
      bobotEssay: 30
    },
    {
      id: '30-5',
      label: '30 PG & 5 Essay',
      maxPg: 30,
      maxEssay: 5,
      bobotPg: 70,
      bobotEssay: 30
    },
    {
      id: '35-5',
      label: '35 PG & 5 Essay',
      maxPg: 35,
      maxEssay: 5,
      bobotPg: 70,
      bobotEssay: 30
    },
    {
      id: '40-5',
      label: '40 PG & 5 Essay',
      maxPg: 40,
      maxEssay: 5,
      bobotPg: 70,
      bobotEssay: 30
    },
    {
      id: 'custom',
      label: 'Skema Kustom (Atur Jumlah & Bobot PG/Essay)',
      maxPg: 25,
      maxEssay: 10,
      bobotPg: 70,
      bobotEssay: 30
    }
  ];

  function computeUasScore(pgBenar, essayBenar, setengahBenar, scheme, kkm) {
    const s = scheme || UAS_SCHEMES[0];
    const maxPg = Math.max(1, parseNum(s.maxPg, 25));
    const maxEssay = Math.max(1, parseNum(s.maxEssay, 10));
    const bobotPg = Math.max(0, parseNum(s.bobotPg, 70));
    const bobotEssay = Math.max(0, parseNum(s.bobotEssay, 30));

    const pgVal = Math.min(maxPg, Math.max(0, parseNum(pgBenar, 0)));
    const essayVal = Math.max(0, parseNum(essayBenar, 0));
    const halfVal = Math.max(0, parseNum(setengahBenar, 0));

    const essayTotal = Math.min(maxEssay, essayVal + halfVal * 0.5);

    const scorePg = maxPg > 0 ? (pgVal / maxPg) * bobotPg : 0;
    const scoreEssay = maxEssay > 0 ? (essayTotal / maxEssay) * bobotEssay : 0;
    const nilaiAkhir = Math.round((scorePg + scoreEssay) * 10) / 10;
    const pred = calcPredikat(nilaiAkhir, kkm || 75);

    return {
      pgVal: pgVal,
      essayVal: essayVal,
      halfVal: halfVal,
      scorePg: Math.round(scorePg * 10) / 10,
      scoreEssay: Math.round(scoreEssay * 10) / 10,
      nilaiAkhir: nilaiAkhir,
      predikat: pred,
      isTuntas: nilaiAkhir >= (kkm || 75)
    };
  }

  function getInitials(name) {
    const parts = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'SW';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function getClassMonogram(namaKelas) {
    const raw = String(namaKelas || 'WK').trim().toUpperCase();
    const mapped = raw
      .replace(/^VIII\b/, '8')
      .replace(/^VII\b/, '7')
      .replace(/^XII\b/, '12')
      .replace(/^XI\b/, '11')
      .replace(/^IX\b/, '9')
      .replace(/^X\b/, '10')
      .replace(/^VI\b/, '6');
    const clean = mapped.replace(/[^A-Z0-9]/g, '');
    if (!clean) return 'WK';
    return clean.slice(0, 3);
  }

  function generateId(prefix) {
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return prefix + '-' + Date.now().toString(36).toUpperCase() + '-' + rand;
  }

  function calcNilaiAkhir(row, settings) {
    const s = settings || AWK.DEFAULT_SETTINGS;
    const bt = parseNum(s.bobot_tugas, 30);
    const buts = parseNum(s.bobot_uts, 25);
    const buas = parseNum(s.bobot_uas, 35);
    const bh = parseNum(s.bobot_kehadiran, 10);
    const total = bt + buts + buas + bh || 100;
    const raw =
      (parseNum(row.n_tugas, 0) * bt +
        parseNum(row.n_uts, 0) * buts +
        parseNum(row.n_uas, 0) * buas +
        parseNum(row.n_kehadiran, 100) * bh) /
      total;
    return Math.round(raw * 10) / 10;
  }

  function calcNilaiMapelSd(comp, settings, kehadiranPct) {
    const s = settings || AWK.JENJANG_CONFIG.sd.defaultSettings;
    const c = comp || {};
    const bf = parseNum(s.bobot_formatif !== undefined ? s.bobot_formatif : s.bobot_tugas, 40);
    const bsts = parseNum(s.bobot_sts !== undefined ? s.bobot_sts : s.bobot_uts, 30);
    const bsas = parseNum(s.bobot_sas !== undefined ? s.bobot_sas : s.bobot_uas, 30);
    const bh = Math.max(0, parseNum(s.bobot_kehadiran, 0));
    const hdr = parseNum(c.kehadiran !== undefined ? c.kehadiran : kehadiranPct, 100);
    const total = bf + bsts + bsas + bh || 100;
    const raw =
      (parseNum(c.formatif, 0) * bf +
        parseNum(c.sts, 0) * bsts +
        parseNum(c.sas, 0) * bsas +
        hdr * bh) /
      total;
    return Math.round(raw * 10) / 10;
  }

  function calcNilaiMapelSingle(row, settings) {
    const s = settings || AWK.JENJANG_CONFIG.mapel.defaultSettings;
    const r = row || {};
    const bf = parseNum(s.bobot_formatif !== undefined ? s.bobot_formatif : s.bobot_tugas, 40);
    const bsts = parseNum(s.bobot_sts !== undefined ? s.bobot_sts : s.bobot_uts, 30);
    const bsas = parseNum(s.bobot_sas !== undefined ? s.bobot_sas : s.bobot_uas, 30);
    const bh = Math.max(0, parseNum(s.bobot_kehadiran, 0));
    const hdr = parseNum(r.n_kehadiran, 100);
    const total = bf + bsts + bsas + bh || 100;
    const raw =
      (parseNum(r.n_tugas, 0) * bf +
        parseNum(r.n_uts, 0) * bsts +
        parseNum(r.n_uas, 0) * bsas +
        hdr * bh) /
      total;
    return Math.round(raw * 10) / 10;
  }

  function calcPredikat(nilaiAkhir, kkm) {
    const k = parseNum(kkm, 75);
    if (nilaiAkhir >= 90) return 'A';
    if (nilaiAkhir >= 80) return 'B';
    if (nilaiAkhir >= k) return 'C';
    return 'D';
  }

  function calcMapelSummary(nilaiRow, jenjang, kkm, settings) {
    const cfg = getJenjangConfig(jenjang);
    const effSettings = settings || (AWK.Store && AWK.Store.getSettings ? AWK.Store.getSettings() : cfg.defaultSettings);
    const k = parseNum(kkm, effSettings.kkm !== undefined ? effSettings.kkm : cfg.defaultSettings.kkm);
    const scores = (nilaiRow && nilaiRow.mapel_scores) || {};
    const details = (nilaiRow && nilaiRow.mapel_detail) || {};
    const mapelList = getEffectiveMapelList(jenjang, effSettings);
    const entries = mapelList.map(function (m) {
      let val = null;
      if (details[m.kode] && details[m.kode].akhir !== undefined && details[m.kode].akhir !== null && details[m.kode].akhir !== '') {
        val = parseNum(details[m.kode].akhir, 0);
      } else if (scores[m.kode] !== undefined && scores[m.kode] !== null && scores[m.kode] !== '') {
        val = parseNum(scores[m.kode], 0);
      }
      return { kode: m.kode, nama: m.nama, singkat: m.singkat, rawVal: val };
    });

    const filled = entries.filter(function (item) { return item.rawVal !== null; });
    const sum = filled.reduce(function (acc, item) { return acc + item.rawVal; }, 0);
    const rataRata = filled.length > 0
      ? Math.round((sum / filled.length) * 10) / 10
      : (nilaiRow && nilaiRow.n_akhir !== undefined && !isNaN(Number(nilaiRow.n_akhir)) ? parseNum(nilaiRow.n_akhir, 0) : 0);

    const finalEntries = entries.map(function (item) {
      const v = item.rawVal !== null ? item.rawVal : 0;
      return {
        kode: item.kode,
        nama: item.nama,
        singkat: item.singkat,
        nilai: v,
        hasScore: item.rawVal !== null
      };
    });

    const remidiList = finalEntries.filter(function (item) { return item.hasScore && item.nilai < k; });
    const highestList = finalEntries.slice().filter(function (i) { return i.hasScore; }).sort(function (a, b) { return b.nilai - a.nilai; }).slice(0, 2);
    return {
      rataRata: rataRata,
      predikat: calcPredikat(rataRata, k),
      remidiList: remidiList,
      highestList: highestList,
      entries: finalEntries
    };
  }

  function computeClassRankings(nilaiList, activeSiswa, jenjang, kkm, settings) {
    const map = {};
    (nilaiList || []).forEach(function (n) { map[n.id_siswa] = n; });
    const isMapel = normalizeEdition(jenjang) === 'mapel';
    const effSettings = settings || (AWK.Store && AWK.Store.getSettings ? AWK.Store.getSettings() : getJenjangConfig(jenjang).defaultSettings);
    const scored = (activeSiswa || [])
      .map(function (s) {
        const row = map[s.id_siswa] || {};
        const rataRata = isMapel
          ? calcNilaiMapelSingle(row, effSettings)
          : calcMapelSummary(row, jenjang, kkm, effSettings).rataRata;
        return { id_siswa: s.id_siswa, rataRata: rataRata, nama: s.nama_lengkap };
      })
      .sort(function (a, b) {
        if (b.rataRata !== a.rataRata) return b.rataRata - a.rataRata;
        return String(a.nama).localeCompare(String(b.nama));
      });
    const ranks = {};
    let prevScore = null;
    let prevRank = 1;
    for (let i = 0; i < scored.length; i++) {
      if (prevScore !== null && scored[i].rataRata === prevScore) {
        ranks[scored[i].id_siswa] = prevRank;
      } else {
        ranks[scored[i].id_siswa] = i + 1;
        prevRank = i + 1;
        prevScore = scored[i].rataRata;
      }
    }
    return ranks;
  }

  function calcAttendanceSummary(siswaId, presensiList, opts) {
    const o = opts || {};
    const targetSesi = o.sesi || 'Harian';
    const rows = (presensiList || []).filter(function (p) {
      if (p.id_siswa !== siswaId) return false;
      const pSesi = p.sesi || 'Harian';
      if (o.sesi !== 'ALL' && pSesi !== targetSesi) return false;
      const tgl = String(p.tanggal || '');
      if (o.month && !tgl.startsWith(o.month)) return false;
      if (o.fromDate && tgl < o.fromDate) return false;
      if (o.toDate && tgl > o.toDate) return false;
      return true;
    });
    let H = 0;
    let S = 0;
    let I = 0;
    let A = 0;
    for (let i = 0; i < rows.length; i++) {
      const st = rows[i].status;
      if (st === 'Hadir') H++;
      else if (st === 'Sakit') S++;
      else if (st === 'Izin') I++;
      else if (st === 'Alpa') A++;
    }
    const total = H + S + I + A;
    const persen = total > 0 ? Math.round((H / total) * 1000) / 10 : 100;
    return { H: H, S: S, I: I, A: A, total: total, persen: persen };
  }

  function calcKasSummary(kasList) {
    let masuk = 0;
    let keluar = 0;
    let belumCount = 0;
    let belumNominal = 0;
    (kasList || []).forEach(function (k) {
      const nom = parseNum(k.nominal, 0);
      if (k.jenis === 'Keluar') {
        keluar += nom;
      } else {
        if (k.status === 'Lunas') {
          masuk += nom;
        } else {
          belumCount++;
          belumNominal += nom;
        }
      }
    });
    return {
      masuk: masuk,
      keluar: keluar,
      saldo: masuk - keluar,
      belumCount: belumCount,
      belumNominal: belumNominal
    };
  }

  function calcTabunganSummary(tabunganList) {
    let totalSetor = 0;
    let totalTarik = 0;
    const perSiswa = {};
    (tabunganList || []).forEach(function (t) {
      const nom = Math.max(0, Math.round(parseNum(t.nominal, 0)));
      if (t.jenis === 'Tarik') {
        totalTarik += nom;
        if (t.id_siswa) perSiswa[t.id_siswa] = (perSiswa[t.id_siswa] || 0) - nom;
      } else {
        totalSetor += nom;
        if (t.id_siswa) perSiswa[t.id_siswa] = (perSiswa[t.id_siswa] || 0) + nom;
      }
    });
    return {
      totalSetor: totalSetor,
      totalTarik: totalTarik,
      totalSaldo: totalSetor - totalTarik,
      perSiswa: perSiswa
    };
  }

  function getActiveSiswa(data) {
    return ((data && data.siswa) || []).filter(function (s) {
      return s.status !== 'Nonaktif';
    });
  }

  function getRecentSchoolDates(count) {
    const today = todayISO();
    const base = parseDateWIB(today);
    const list = [];
    let cursor = new Date(base.getTime());
    while (list.length < count) {
      cursor = new Date(cursor.getTime() - 24 * 3600 * 1000);
      const day = cursor.getUTCDay();
      if (day !== 0 && day !== 6) {
        const y = cursor.getUTCFullYear();
        const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
        const d = String(cursor.getUTCDate()).padStart(2, '0');
        list.unshift(y + '-' + m + '-' + d);
      }
    }
    return list;
  }

  function createSdSeedData(today, dates) {
    const cfg = AWK.JENJANG_CONFIG.sd;
    const pengaturan = Object.assign({}, cfg.defaultSettings);

    const siswa = [
      { id_siswa: 'SD-001', nis: '5101', nama_lengkap: 'Adinda Kirana Putri', jenis_kelamin: 'P', nama_ortu: 'Ibu Rina Kusuma', no_wa_ortu: '6281234565101', qr_token: 'QR-5A-5101', status: 'Aktif' },
      { id_siswa: 'SD-002', nis: '5102', nama_lengkap: 'Bima Sakti Nugroho', jenis_kelamin: 'L', nama_ortu: 'Bapak Arif Nugroho', no_wa_ortu: '6281234565102', qr_token: 'QR-5A-5102', status: 'Aktif' },
      { id_siswa: 'SD-003', nis: '5103', nama_lengkap: 'Chika Aulia Rahma', jenis_kelamin: 'P', nama_ortu: 'Ibu Dian Permata', no_wa_ortu: '6281234565103', qr_token: 'QR-5A-5103', status: 'Aktif' },
      { id_siswa: 'SD-004', nis: '5104', nama_lengkap: 'Daffa Pratama Putra', jenis_kelamin: 'L', nama_ortu: 'Bapak Teguh Santoso', no_wa_ortu: '6281234565104', qr_token: 'QR-5A-5104', status: 'Aktif' },
      { id_siswa: 'SD-005', nis: '5105', nama_lengkap: 'Elisa Maharani Dewi', jenis_kelamin: 'P', nama_ortu: 'Ibu Sari Wulandari', no_wa_ortu: '6281234565105', qr_token: 'QR-5A-5105', status: 'Aktif' },
      { id_siswa: 'SD-006', nis: '5106', nama_lengkap: 'Farhan Rizky Maulana', jenis_kelamin: 'L', nama_ortu: 'Bapak Agus Salim', no_wa_ortu: '6281234565106', qr_token: 'QR-5A-5106', status: 'Aktif' },
      { id_siswa: 'SD-007', nis: '5107', nama_lengkap: 'Gita Cahaya Lestari', jenis_kelamin: 'P', nama_ortu: 'Ibu Maya Puspita', no_wa_ortu: '6281234565107', qr_token: 'QR-5A-5107', status: 'Aktif' },
      { id_siswa: 'SD-008', nis: '5108', nama_lengkap: 'Hafiz Alfarizi Hakim', jenis_kelamin: 'L', nama_ortu: 'Bapak Yusuf Hakim', no_wa_ortu: '6281234565108', qr_token: 'QR-5A-5108', status: 'Aktif' },
      { id_siswa: 'SD-009', nis: '5109', nama_lengkap: 'Intan Nurhaliza', jenis_kelamin: 'P', nama_ortu: 'Ibu Yuni Kartika', no_wa_ortu: '6281234565109', qr_token: 'QR-5A-5109', status: 'Aktif' },
      { id_siswa: 'SD-010', nis: '5110', nama_lengkap: 'Kenzou Aditya Ramadhan', jenis_kelamin: 'L', nama_ortu: 'Bapak Budi Setiawan', no_wa_ortu: '6281234565110', qr_token: 'QR-5A-5110', status: 'Aktif' }
    ];

    const presensi = [];
    let pSeq = 1;
    dates.forEach(function (tgl, dIdx) {
      siswa.forEach(function (s, sIdx) {
        let status = 'Hadir';
        let catatan = '';
        if (s.id_siswa === 'SD-004' && (dIdx === 3 || dIdx === 7)) {
          status = 'Sakit';
          catatan = 'Batuk dan demam ringan, orang tua sudah mengabari';
        } else if (s.id_siswa === 'SD-008' && dIdx === 5) {
          status = 'Izin';
          catatan = 'Acara keluarga di luar kota';
        } else if (s.id_siswa === 'SD-009' && dIdx === 8) {
          status = 'Izin';
          catatan = 'Lomba menyanyi tingkat gugus';
        }
        presensi.push({
          id_presensi: 'PRS-SD-' + String(pSeq++).padStart(4, '0'),
          tanggal: tgl,
          waktu: status === 'Hadir' ? '06:' + String(48 + sIdx).padStart(2, '0') + ':00' : '07:10:00',
          id_siswa: s.id_siswa,
          nama_siswa: s.nama_lengkap,
          status: status,
          metode: status === 'Hadir' ? 'QR' : 'Manual',
          catatan: catatan
        });
      });
    });

    // Hari ini SD: 8 Hadir, 1 Sakit (SD-004), 1 belum absen (SD-010)
    const todayInit = [
      { id: 'SD-001', status: 'Hadir', metode: 'QR', waktu: '06:46:10', catatan: '' },
      { id: 'SD-002', status: 'Hadir', metode: 'QR', waktu: '06:48:25', catatan: '' },
      { id: 'SD-003', status: 'Hadir', metode: 'QR', waktu: '06:50:12', catatan: '' },
      { id: 'SD-004', status: 'Sakit', metode: 'Manual', waktu: '07:05:00', catatan: 'Flu ringan, surat izin WA diterima' },
      { id: 'SD-005', status: 'Hadir', metode: 'QR', waktu: '06:52:41', catatan: '' },
      { id: 'SD-006', status: 'Hadir', metode: 'QR', waktu: '06:53:19', catatan: '' },
      { id: 'SD-007', status: 'Hadir', metode: 'QR', waktu: '06:55:02', catatan: '' },
      { id: 'SD-008', status: 'Hadir', metode: 'Manual', waktu: '06:57:30', catatan: '' },
      { id: 'SD-009', status: 'Hadir', metode: 'QR', waktu: '06:58:14', catatan: '' }
    ];
    todayInit.forEach(function (item) {
      const sObj = siswa.find(function (s) { return s.id_siswa === item.id; });
      if (!sObj) return;
      presensi.push({
        id_presensi: 'PRS-SD-' + String(pSeq++).padStart(4, '0'),
        tanggal: today,
        waktu: item.waktu,
        id_siswa: sObj.id_siswa,
        nama_siswa: sObj.nama_lengkap,
        status: item.status,
        metode: item.metode,
        catatan: item.catatan
      });
    });

    // 6 mapel SD dengan formatif, STS, SAS
    const sdRawScores = [
      { PP: [90, 88, 92], BIN: [92, 90, 91], MTK: [88, 86, 90], IPAS: [91, 89, 93], SB: [94, 92, 95], BIG: [87, 85, 89], cat: 'Ananda Adinda sangat antusias dalam membaca pemahaman dan menjaga kerapian tugas kelas.' },
      { PP: [84, 82, 85], BIN: [80, 78, 82], MTK: [86, 84, 88], IPAS: [85, 83, 84], SB: [82, 80, 84], BIG: [79, 76, 80], cat: '' },
      { PP: [88, 85, 87], BIN: [90, 88, 91], MTK: [82, 80, 84], IPAS: [86, 85, 88], SB: [90, 89, 92], BIG: [85, 83, 86], cat: '' },
      { PP: [76, 74, 75], BIN: [74, 72, 73], MTK: [64, 66, 65], IPAS: [68, 66, 67], SB: [78, 76, 80], BIG: [72, 70, 71], cat: 'Ananda Daffa tekun dalam kegiatan seni budaya, namun masih perlu latihan soal cerita Matematika (65) dan IPAS (67) bersama orang tua.' },
      { PP: [92, 91, 93], BIN: [94, 92, 95], MTK: [90, 89, 92], IPAS: [92, 90, 91], SB: [91, 90, 93], BIG: [89, 88, 91], cat: '' },
      { PP: [82, 80, 84], BIN: [79, 77, 81], MTK: [84, 82, 85], IPAS: [81, 80, 83], SB: [80, 78, 82], BIG: [77, 75, 79], cat: '' },
      { PP: [86, 84, 88], BIN: [88, 86, 89], MTK: [80, 78, 82], IPAS: [85, 84, 86], SB: [92, 90, 94], BIG: [84, 82, 85], cat: '' },
      { PP: [75, 73, 74], BIN: [72, 70, 71], MTK: [68, 65, 67], IPAS: [74, 72, 75], SB: [77, 75, 78], BIG: [71, 69, 72], cat: '' },
      { PP: [89, 87, 90], BIN: [91, 89, 92], MTK: [85, 84, 86], IPAS: [88, 86, 89], SB: [95, 94, 96], BIG: [86, 85, 88], cat: '' },
      { PP: [81, 79, 83], BIN: [83, 81, 84], MTK: [78, 76, 80], IPAS: [80, 79, 82], SB: [84, 82, 85], BIG: [76, 74, 78], cat: '' }
    ];

    const nilai = siswa.map(function (sObj, idx) {
      const src = sdRawScores[idx];
      const mapel_detail = {};
      const mapel_scores = {};
      let sumF = 0;
      let sumSts = 0;
      let sumSas = 0;

      cfg.mapelList.forEach(function (m) {
        const arr = src[m.kode] || [80, 80, 80];
        const comp = {
          formatif: arr[0],
          sts: arr[1],
          sas: arr[2],
          akhir: 0
        };
        comp.akhir = calcNilaiMapelSd(comp, pengaturan);
        mapel_detail[m.kode] = comp;
        mapel_scores[m.kode] = comp.akhir;
        sumF += comp.formatif;
        sumSts += comp.sts;
        sumSas += comp.sas;
      });

      const countM = cfg.mapelList.length;
      const att = calcAttendanceSummary(sObj.id_siswa, presensi, {});
      const row = {
        id_nilai: 'NIL-SD-' + String(idx + 1).padStart(3, '0'),
        id_siswa: sObj.id_siswa,
        nama_siswa: sObj.nama_lengkap,
        periode: pengaturan.semester + ' ' + pengaturan.tahun_ajaran,
        n_tugas: Math.round((sumF / countM) * 10) / 10,
        n_uts: Math.round((sumSts / countM) * 10) / 10,
        n_uas: Math.round((sumSas / countM) * 10) / 10,
        n_kehadiran: att.persen,
        mapel_detail: mapel_detail,
        mapel_scores: mapel_scores,
        catatan_raport: src.cat
      };
      const summary = calcMapelSummary(row, 'sd', pengaturan.kkm);
      row.n_akhir = summary.rataRata;
      row.predikat = summary.predikat;
      return row;
    });

    const dM1 = dates[dates.length - 1] || today;
    const dM2 = dates[dates.length - 2] || today;
    const dM3 = dates[dates.length - 3] || today;
    const dM4 = dates[dates.length - 4] || today;
    const dM6 = dates[dates.length - 6] || today;

    const jurnal = [
      { id_jurnal: 'JRN-SD-001', tanggal: dM1, id_siswa: 'SD-001', nama_siswa: 'Adinda Kirana Putri', kategori: 'Kemajuan Belajar', judul: 'Lancar membaca nyaring & mengulas cerita', catatan: 'Adinda mampu menceritakan kembali isi bacaan IPAS dengan percaya diri di depan kelas.', tindak_lanjut: 'Berikan bahan bacaan pengayaan dan beri apresiasi orang tua.', status_tindak_lanjut: 'Selesai' },
      { id_jurnal: 'JRN-SD-002', tanggal: dM2, id_siswa: 'SD-005', nama_siswa: 'Elisa Maharani Dewi', kategori: 'Kebiasaan Baik', judul: 'Membantu merapikan pojok baca & bekal teman', catatan: 'Selalu menata kembali buku cerita setelah istirahat dan mengingatkan teman membuang sampah.', tindak_lanjut: 'Pilih sebagai duta kerapian kelas minggu ini.', status_tindak_lanjut: 'Selesai' },
      { id_jurnal: 'JRN-SD-003', tanggal: dM3, id_siswa: 'SD-004', nama_siswa: 'Daffa Pratama Putra', kategori: 'Perlu Pendampingan', judul: 'Perlu bimbingan operasi pecahan Matematika', catatan: 'Daffa masih tertukar saat menyamakan penyebut pecahan di latihan kelas.', tindak_lanjut: 'Kirim lembar latihan bertahap ke WA orang tua untuk didampingi di rumah.', status_tindak_lanjut: 'Diproses' },
      { id_jurnal: 'JRN-SD-004', tanggal: dM4, id_siswa: 'SD-004', nama_siswa: 'Daffa Pratama Putra', kategori: 'Info Kesehatan', judul: 'Riwayat alergi makanan laut & izin UKS', catatan: 'Orang tua menitipkan catatan alergi udang saat kegiatan makan bersama maupun outing.', tindak_lanjut: 'Catat di daftar menu aman dan konfirmasi sebelum outing class.', status_tindak_lanjut: 'Selesai' },
      { id_jurnal: 'JRN-SD-005', tanggal: dM6, id_siswa: 'SD-008', nama_siswa: 'Hafiz Alfarizi Hakim', kategori: 'Perlu Pendampingan', judul: 'Meningkatkan fokus saat jam menulis tegak bersambung', catatan: 'Hafiz cepat lelah saat menyalin paragraf panjang sehingga perlu jeda sebentar.', tindak_lanjut: 'Koordinasi dengan orang tua terkait porsi latihan menulis 10 menit per hari.', status_tindak_lanjut: 'Diproses' },
      { id_jurnal: 'JRN-SD-006', tanggal: today, id_siswa: 'SD-007', nama_siswa: 'Gita Cahaya Lestari', kategori: 'Kebiasaan Baik', judul: 'Memimpin doa pagi dengan tertib dan ramah', catatan: 'Datang paling awal dan menyiapkan papan tulis sebelum pelajaran pertama dimulai.', tindak_lanjut: 'Kabar baik disampaikan ke orang tua melalui WhatsApp.', status_tindak_lanjut: 'Selesai' }
    ];

    const tabunganSeeds = [
      { id_siswa: 'SD-001', setoran: 85000, tarikan: 0, ket: 'Tabungan rutin Senin & Kamis' },
      { id_siswa: 'SD-002', setoran: 65000, tarikan: 10000, ket: 'Setoran mingguan + beli buku gambar' },
      { id_siswa: 'SD-003', setoran: 55000, tarikan: 0, ket: 'Tabungan rutin minggu ke-2' },
      { id_siswa: 'SD-004', setoran: 35000, tarikan: 0, ket: 'Setoran awal bulan' },
      { id_siswa: 'SD-005', setoran: 75000, tarikan: 0, ket: 'Tabungan rutin kelas 5A' },
      { id_siswa: 'SD-006', setoran: 45000, tarikan: 15000, ket: 'Tarik untuk iuran karya wisata' },
      { id_siswa: 'SD-007', setoran: 60000, tarikan: 0, ket: 'Tabungan rutin kelas 5A' },
      { id_siswa: 'SD-008', setoran: 25000, tarikan: 0, ket: 'Setoran minggu ini' },
      { id_siswa: 'SD-009', setoran: 70000, tarikan: 0, ket: 'Tabungan rutin minggu ke-2' },
      { id_siswa: 'SD-010', setoran: 50000, tarikan: 0, ket: 'Tabungan persiapan outing class' }
    ];
    const tabungan = [];
    let tabIdx = 1;
    tabunganSeeds.forEach(function (ts, i) {
      const sObj = siswa[i];
      tabungan.push({
        id_tabungan: 'TAB-' + String(tabIdx++).padStart(3, '0'),
        tanggal: dM3,
        id_siswa: sObj.id_siswa,
        nama_siswa: sObj.nama_lengkap,
        jenis: 'Setor',
        nominal: ts.setoran,
        keterangan: ts.ket
      });
      if (ts.tarikan > 0) {
        tabungan.push({
          id_tabungan: 'TAB-' + String(tabIdx++).padStart(3, '0'),
          tanggal: dM1,
          id_siswa: sObj.id_siswa,
          nama_siswa: sObj.nama_lengkap,
          jenis: 'Tarik',
          nominal: ts.tarikan,
          keterangan: 'Penarikan keperluan kegiatan kelas'
        });
      }
    });

    const kas = siswa.map(function (s, idx) {
      const lunas = idx !== 2 && idx !== 5 && idx !== 8;
      return {
        id_kas: 'KAS-SD-' + String(idx + 1).padStart(3, '0'),
        tanggal: dates[1] || today,
        jenis: 'Masuk',
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        keterangan: 'Kas Mingguan Kelas 5A',
        nominal: pengaturan.nominal_kas_default,
        status: lunas ? 'Lunas' : 'Belum'
      };
    });
    kas.push(
      { id_kas: 'KAS-SD-011', tanggal: dM4, jenis: 'Keluar', id_siswa: '', nama_siswa: '', keterangan: 'Kertas origami & lem untuk prakarya Seni Budaya', nominal: 14000, status: 'Lunas' },
      { id_kas: 'KAS-SD-012', tanggal: dM2, jenis: 'Keluar', id_siswa: '', nama_siswa: '', keterangan: 'Isi ulang tisu kotak dan sabun cuci tangan kelas', nominal: 11000, status: 'Lunas' }
    );

    const checklist_item = [
      { id_item: 'CHK-SD-001', judul: 'Surat Izin Orang Tua (Outing Class Kebun Raya)', kategori: 'Surat Izin Orang Tua', tenggat: today, keterangan: 'Ditandatangani orang tua lengkap dengan nomor darurat', tanggal_dibuat: dM6, status: 'Aktif' },
      { id_item: 'CHK-SD-002', judul: 'Kelengkapan Seragam Batik & Olahraga', kategori: 'Seragam & Perlengkapan', tenggat: dM1, keterangan: 'Pengecekan atribut nama, topi, dan kaos olahraga hari Jumat', tanggal_dibuat: dM4, status: 'Aktif' },
      { id_item: 'CHK-SD-003', judul: 'Fotokopi KIA & Kartu Keluarga (Dapodik)', kategori: 'Tabungan / Administrasi', tenggat: dM2, keterangan: 'Dimasukkan ke map plastik bening per siswa', tanggal_dibuat: dM6, status: 'Aktif' }
    ];

    const checklist_status = [];
    let csSeq = 1;
    siswa.forEach(function (s, idx) {
      const okIzin = idx !== 3 && idx !== 7 && idx !== 9;
      const okSeragam = idx !== 1 && idx !== 5 && idx !== 8;
      const okKk = idx !== 3 && idx !== 6;
      checklist_status.push({
        id_status: 'CKS-SD-' + String(csSeq++).padStart(4, '0'),
        id_item: 'CHK-SD-001',
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        sudah_kumpul: okIzin,
        tanggal_kumpul: okIzin ? dM2 : '',
        catatan: ''
      });
      checklist_status.push({
        id_status: 'CKS-SD-' + String(csSeq++).padStart(4, '0'),
        id_item: 'CHK-SD-002',
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        sudah_kumpul: okSeragam,
        tanggal_kumpul: okSeragam ? dM1 : '',
        catatan: ''
      });
      checklist_status.push({
        id_status: 'CKS-SD-' + String(csSeq++).padStart(4, '0'),
        id_item: 'CHK-SD-003',
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        sudah_kumpul: okKk,
        tanggal_kumpul: okKk ? dM3 : '',
        catatan: ''
      });
    });

    return {
      pengaturan: pengaturan,
      siswa: siswa,
      presensi: presensi,
      nilai: nilai,
      jurnal: jurnal,
      tabungan: tabungan,
      kas: kas,
      checklist_item: checklist_item,
      checklist_status: checklist_status,
      serverTime: today + ' ' + nowTimeHMS()
    };
  }

  function createSmpSeedData(today, dates) {
    const cfg = AWK.JENJANG_CONFIG.smp;
    const pengaturan = Object.assign({}, cfg.defaultSettings);

    const siswa = [
      { id_siswa: 'SMP-001', nis: '8201', nama_lengkap: 'Ahmad Fauzi Ramadhan', jenis_kelamin: 'L', nama_ortu: 'Bapak Hendra Wijaya', no_wa_ortu: '6281234568201', qr_token: 'QR-8B-8201', status: 'Aktif' },
      { id_siswa: 'SMP-002', nis: '8202', nama_lengkap: 'Aisyah Putri Maharani', jenis_kelamin: 'P', nama_ortu: 'Ibu Siti Aminah', no_wa_ortu: '6281234568202', qr_token: 'QR-8B-8202', status: 'Aktif' },
      { id_siswa: 'SMP-003', nis: '8203', nama_lengkap: 'Bagas Pratama Putra', jenis_kelamin: 'L', nama_ortu: 'Bapak Agus Santoso', no_wa_ortu: '6281234568203', qr_token: 'QR-8B-8203', status: 'Aktif' },
      { id_siswa: 'SMP-004', nis: '8204', nama_lengkap: 'Citra Lestari Dewi', jenis_kelamin: 'P', nama_ortu: 'Ibu Dewi Kartika', no_wa_ortu: '6281234568204', qr_token: 'QR-8B-8204', status: 'Aktif' },
      { id_siswa: 'SMP-005', nis: '8205', nama_lengkap: 'Dimas Saputra Nugroho', jenis_kelamin: 'L', nama_ortu: 'Bapak Rudi Hartono', no_wa_ortu: '6281234568205', qr_token: 'QR-8B-8205', status: 'Aktif' },
      { id_siswa: 'SMP-006', nis: '8206', nama_lengkap: 'Fathiya Zahra Nabila', jenis_kelamin: 'P', nama_ortu: 'Ibu Nurul Hidayah', no_wa_ortu: '6281234568206', qr_token: 'QR-8B-8206', status: 'Aktif' },
      { id_siswa: 'SMP-007', nis: '8207', nama_lengkap: 'Gilang Surya Mahendra', jenis_kelamin: 'L', nama_ortu: 'Bapak Bambang Susilo', no_wa_ortu: '6281234568207', qr_token: 'QR-8B-8207', status: 'Aktif' },
      { id_siswa: 'SMP-008', nis: '8208', nama_lengkap: 'Hana Permata Sari', jenis_kelamin: 'P', nama_ortu: 'Ibu Ratna Kusuma', no_wa_ortu: '6281234568208', qr_token: 'QR-8B-8208', status: 'Aktif' },
      { id_siswa: 'SMP-009', nis: '8209', nama_lengkap: 'Ilham Maulana Hakim', jenis_kelamin: 'L', nama_ortu: 'Bapak Yusuf Hakim', no_wa_ortu: '6281234568209', qr_token: 'QR-8B-8209', status: 'Aktif' },
      { id_siswa: 'SMP-010', nis: '8210', nama_lengkap: 'Nadia Khairunnisa', jenis_kelamin: 'P', nama_ortu: 'Ibu Wulan Dari', no_wa_ortu: '6281234568210', qr_token: 'QR-8B-8210', status: 'Aktif' }
    ];

    const presensi = [];
    let pSeq = 1;
    dates.forEach(function (tgl, dIdx) {
      siswa.forEach(function (s, sIdx) {
        let status = 'Hadir';
        let catatan = '';
        if (s.id_siswa === 'SMP-005' && (dIdx === 2 || dIdx === 6)) {
          status = 'Alpa';
          catatan = 'Belum ada konfirmasi dari orang tua';
        } else if (s.id_siswa === 'SMP-009' && dIdx === 4) {
          status = 'Sakit';
          catatan = 'Demam ringan, surat dokter diterima';
        } else if (s.id_siswa === 'SMP-003' && dIdx === 7) {
          status = 'Izin';
          catatan = 'Acara keluarga di luar kota';
        } else if (s.id_siswa === 'SMP-007' && dIdx === 8) {
          status = 'Izin';
          catatan = 'Lomba pramuka tingkat kecamatan';
        }
        presensi.push({
          id_presensi: 'PRS-SMP-' + String(pSeq++).padStart(4, '0'),
          tanggal: tgl,
          waktu: status === 'Hadir' ? '07:' + String(10 + sIdx).padStart(2, '0') + ':00' : '07:35:00',
          id_siswa: s.id_siswa,
          nama_siswa: s.nama_lengkap,
          status: status,
          metode: status === 'Hadir' ? 'QR' : 'Manual',
          catatan: catatan
        });
      });
    });

    // Hari ini SMP: 7 Hadir, 1 Sakit, 1 Izin, 1 belum absen (SMP-010)
    const todayInit = [
      { id: 'SMP-001', status: 'Hadir', metode: 'QR', waktu: '07:08:12', catatan: '' },
      { id: 'SMP-002', status: 'Hadir', metode: 'QR', waktu: '07:09:44', catatan: '' },
      { id: 'SMP-003', status: 'Hadir', metode: 'QR', waktu: '07:11:05', catatan: '' },
      { id: 'SMP-004', status: 'Hadir', metode: 'QR', waktu: '07:12:30', catatan: '' },
      { id: 'SMP-005', status: 'Sakit', metode: 'Manual', waktu: '07:25:00', catatan: 'Flu dan demam sejak kemarin malam' },
      { id: 'SMP-006', status: 'Hadir', metode: 'QR', waktu: '07:14:18', catatan: '' },
      { id: 'SMP-007', status: 'Hadir', metode: 'QR', waktu: '07:15:52', catatan: '' },
      { id: 'SMP-008', status: 'Hadir', metode: 'Manual', waktu: '07:19:10', catatan: '' },
      { id: 'SMP-009', status: 'Izin', metode: 'Manual', waktu: '07:28:00', catatan: 'Kontrol kesehatan rutin' }
    ];
    todayInit.forEach(function (item) {
      const sObj = siswa.find(function (s) { return s.id_siswa === item.id; });
      if (!sObj) return;
      presensi.push({
        id_presensi: 'PRS-SMP-' + String(pSeq++).padStart(4, '0'),
        tanggal: today,
        waktu: item.waktu,
        id_siswa: sObj.id_siswa,
        nama_siswa: sObj.nama_lengkap,
        status: item.status,
        metode: item.metode,
        catatan: item.catatan
      });
    });

    // Matriks 8 mapel SMP:
    // SMP-005 tepat 2 mapel remidi (<75): MTK 68, IPA 70
    // SMP-007 tepat 1 mapel remidi (<75): BIG 71
    // SMP-009 tepat 3 mapel remidi (<75): MTK 66, IPA 69, INF 72
    const smpSeeds = [
      { scores: { PAI: 89, PPKN: 86, BIN: 88, MTK: 85, IPA: 87, IPS: 84, BIG: 86, INF: 90 }, cat: 'Ananda Ahmad meraih rata-rata nilai 86.9 (peringkat 3 dari 10 siswa) dengan kehadiran 100%. Kekuatan utama terlihat pada Informatika (90) dan PAI (89), dan seluruh mata pelajaran telah tuntas KKM 75.' },
      { scores: { PAI: 94, PPKN: 92, BIN: 95, MTK: 93, IPA: 96, IPS: 91, BIG: 94, INF: 93 }, cat: 'Ananda Aisyah meraih rata-rata nilai 93.5 (peringkat 1 dari 10 siswa) dengan kehadiran 100%. Prestasi menonjol pada IPA (96) dan B. Indo (95) serta menjadi teladan kedisiplinan di kelas 8B.' },
      { scores: { PAI: 82, PPKN: 79, BIN: 80, MTK: 76, IPA: 78, IPS: 81, BIG: 77, INF: 83 }, cat: '' },
      { scores: { PAI: 87, PPKN: 85, BIN: 88, MTK: 81, IPA: 84, IPS: 86, BIG: 83, INF: 85 }, cat: '' },
      { scores: { PAI: 80, PPKN: 78, BIN: 79, MTK: 68, IPA: 70, IPS: 77, BIG: 76, INF: 82 }, cat: 'Ananda Dimas memiliki potensi baik pada Informatika (82) dan PAI (80) dengan kehadiran 72.7%, namun perlu remidi terarah pada 2 mata pelajaran di bawah KKM 75, yaitu Matematika (68) dan IPA (70).' },
      { scores: { PAI: 91, PPKN: 90, BIN: 93, MTK: 88, IPA: 91, IPS: 89, BIG: 92, INF: 90 }, cat: '' },
      { scores: { PAI: 83, PPKN: 80, BIN: 81, MTK: 77, IPA: 79, IPS: 82, BIG: 71, INF: 84 }, cat: '' },
      { scores: { PAI: 88, PPKN: 86, BIN: 89, MTK: 84, IPA: 87, IPS: 85, BIG: 88, INF: 86 }, cat: '' },
      { scores: { PAI: 78, PPKN: 76, BIN: 77, MTK: 66, IPA: 69, IPS: 75, BIG: 76, INF: 72 }, cat: '' },
      { scores: { PAI: 90, PPKN: 88, BIN: 89, MTK: 87, IPA: 90, IPS: 88, BIG: 91, INF: 92 }, cat: '' }
    ];

    const nilai = siswa.map(function (sObj, idx) {
      const seed = smpSeeds[idx];
      const att = calcAttendanceSummary(sObj.id_siswa, presensi, {});
      const row = {
        id_nilai: 'NIL-SMP-' + String(idx + 1).padStart(3, '0'),
        id_siswa: sObj.id_siswa,
        nama_siswa: sObj.nama_lengkap,
        periode: pengaturan.semester + ' ' + pengaturan.tahun_ajaran,
        mapel_scores: Object.assign({}, seed.scores),
        n_kehadiran: att.persen,
        catatan_raport: seed.cat
      };
      const summary = calcMapelSummary(row, 'smp', pengaturan.kkm);
      row.n_tugas = summary.rataRata;
      row.n_uts = summary.rataRata;
      row.n_uas = summary.rataRata;
      row.n_akhir = summary.rataRata;
      row.predikat = summary.predikat;
      return row;
    });

    const dM1 = dates[dates.length - 1] || today;
    const dM2 = dates[dates.length - 2] || today;
    const dM4 = dates[dates.length - 4] || today;
    const dM5 = dates[dates.length - 5] || today;
    const dM7 = dates[dates.length - 7] || today;

    const jurnal = [
      { id_jurnal: 'JRN-SMP-001', tanggal: dM1, id_siswa: 'SMP-002', nama_siswa: 'Aisyah Putri Maharani', kategori: 'Prestasi Akademik/Non-Akademik', judul: 'Juara 1 Olimpiade IPA Tingkat Kota', catatan: 'Meraih medali emas seleksi OSN tingkat SMP dan mewakili sekolah ke tingkat provinsi.', tindak_lanjut: 'Berikan apresiasi di apel pagi kelas serta sampaikan ke orang tua.', status_tindak_lanjut: 'Selesai' },
      { id_jurnal: 'JRN-SMP-002', tanggal: dM2, id_siswa: 'SMP-005', nama_siswa: 'Dimas Saputra Nugroho', kategori: 'Keterlambatan', judul: 'Terlambat hadir jam pertama 20 menit', catatan: 'Tiba pukul 07.20 WIB saat ulangan harian Matematika berlangsung.', tindak_lanjut: 'Pembinaan disiplin kedatangan dan pemberitahuan WA ke orang tua.', status_tindak_lanjut: 'Diproses' },
      { id_jurnal: 'JRN-SMP-003', tanggal: dM4, id_siswa: 'SMP-007', nama_siswa: 'Gilang Surya Mahendra', kategori: 'Pelanggaran Tata Tertib', judul: 'Tidak membawa atribut dasi saat upacara Senin', catatan: 'Sudah dua kali lupa melengkapi atribut seragam upacara.', tindak_lanjut: 'Catat poin tata tertib dan kirim pengingat ke wali murid.', status_tindak_lanjut: 'Selesai' },
      { id_jurnal: 'JRN-SMP-004', tanggal: dM5, id_siswa: 'SMP-009', nama_siswa: 'Ilham Maulana Hakim', kategori: 'Konseling / Koordinasi BK', judul: 'Koordinasi BK terkait 3 mapel belum tuntas KKM', catatan: 'Guru BK menyarankan pendampingan jadwal belajar sore serta penyesuaian kelompok tutor sebaya.', tindak_lanjut: 'Jadwalkan pertemuan orang tua bersama Guru BK hari Kamis pukul 10.00 WIB.', status_tindak_lanjut: 'Menunggu' },
      { id_jurnal: 'JRN-SMP-005', tanggal: dM7, id_siswa: 'SMP-006', nama_siswa: 'Fathiya Zahra Nabila', kategori: 'Prestasi Akademik/Non-Akademik', judul: 'Terpilih menjadi Ketua OSIS Seksi Literasi', catatan: 'Menyusun program pojok baca digital kelas 8B bersama pengurus kelas.', tindak_lanjut: 'Sampaikan apresiasi kepada orang tua melalui WhatsApp.', status_tindak_lanjut: 'Selesai' },
      { id_jurnal: 'JRN-SMP-006', tanggal: today, id_siswa: 'SMP-005', nama_siswa: 'Dimas Saputra Nugroho', kategori: 'Konseling / Koordinasi BK', judul: 'Pemantauan jadwal remidi Matematika & IPA', catatan: 'Dimas telah menerima jadwal klinik belajar dari guru mapel IPA namun belum mendaftar sesi Matematika.', tindak_lanjut: 'Hubungi Bapak Rudi Hartono via WA untuk memastikan kehadiran sesi remidi.', status_tindak_lanjut: 'Menunggu' }
    ];

    const kas = siswa.map(function (s, idx) {
      const lunas = idx !== 2 && idx !== 4 && idx !== 8;
      return {
        id_kas: 'KAS-SMP-' + String(idx + 1).padStart(3, '0'),
        tanggal: dates[1] || today,
        jenis: 'Masuk',
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        keterangan: 'Iuran Kas Kelas Bulanan 8B',
        nominal: pengaturan.nominal_kas_default,
        status: lunas ? 'Lunas' : 'Belum'
      };
    });
    kas.push(
      { id_kas: 'KAS-SMP-011', tanggal: dM5, jenis: 'Keluar', id_siswa: '', nama_siswa: '', keterangan: 'Pembelian spidol papan tulis & penghapus kelas 8B', nominal: 24000, status: 'Lunas' },
      { id_kas: 'KAS-SMP-012', tanggal: dM2, jenis: 'Keluar', id_siswa: '', nama_siswa: '', keterangan: 'Fotokopi lembar jadwal remidi lintas mapel', nominal: 18000, status: 'Lunas' }
    );

    const checklist_item = [
      { id_item: 'CHK-SMP-001', judul: 'Fotokopi Kartu Keluarga (Verifikasi Dapodik)', kategori: 'Berkas Administrasi', tenggat: today, keterangan: 'Untuk verifikasi data Dapodik & ANBK semester ini', tanggal_dibuat: dM7, status: 'Aktif' },
      { id_item: 'CHK-SMP-002', judul: 'Tugas Proyek Lintas Mapel IPA & Informatika', kategori: 'Tugas Lintas Mapel', tenggat: dM1, keterangan: 'Laporan pengamatan ekosistem dan tabel pengolah data', tanggal_dibuat: dM5, status: 'Aktif' }
    ];

    const checklist_status = [];
    let csSeq = 1;
    siswa.forEach(function (s, idx) {
      const kumpulKK = idx !== 4 && idx !== 8 && idx !== 9;
      const kumpulProyek = idx !== 2 && idx !== 4 && idx !== 6 && idx !== 8;
      checklist_status.push({
        id_status: 'CKS-SMP-' + String(csSeq++).padStart(4, '0'),
        id_item: 'CHK-SMP-001',
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        sudah_kumpul: kumpulKK,
        tanggal_kumpul: kumpulKK ? dM4 : '',
        catatan: ''
      });
      checklist_status.push({
        id_status: 'CKS-SMP-' + String(csSeq++).padStart(4, '0'),
        id_item: 'CHK-SMP-002',
        id_siswa: s.id_siswa,
        nama_siswa: s.nama_lengkap,
        sudah_kumpul: kumpulProyek,
        tanggal_kumpul: kumpulProyek ? dM2 : '',
        catatan: ''
      });
    });

    return {
      pengaturan: pengaturan,
      siswa: siswa,
      presensi: presensi,
      nilai: nilai,
      jurnal: jurnal,
      tabungan: [],
      kas: kas,
      checklist_item: checklist_item,
      checklist_status: checklist_status,
      serverTime: today + ' ' + nowTimeHMS()
    };
  }

  function createMapelSeedData(today, dates, kelasName) {
    const cfg = AWK.JENJANG_CONFIG.mapel;
    const cleanInputKelas = sanitizeText(String(kelasName || '10A').trim().toUpperCase()) || '10A';
    const kelas = cleanInputKelas;
    const pengaturan = Object.assign({}, cfg.defaultSettings, {
      nama_kelas: kelas
    });

    const rosters = {
      '10A': [
        { nama: 'Alvaro Bagus Pratama', jk: 'L', ortu: 'Bapak Heru Pratama', wa: '6281234510101', sc: [90, 88, 92], cat: 'Ananda Alvaro meraih nilai akhir Matematika 90 (Predikat A) dengan kehadiran penuh. Konsisten menyelesaikan soal pemecahan masalah dan aktif berdiskusi di kelas 10A.' },
        { nama: 'Bella Safira Kusuma', jk: 'P', ortu: 'Ibu Rini Kusuma', wa: '6281234510102', sc: [86, 84, 88], cat: '' },
        { nama: 'Candra Wijaya Putra', jk: 'L', ortu: 'Bapak Anton Wijaya', wa: '6281234510103', sc: [82, 80, 84], cat: '' },
        { nama: 'Deva Maulana Rizky', jk: 'L', ortu: 'Bapak Slamet Riyadi', wa: '6281234510104', sc: [68, 65, 67], cat: 'Ananda Deva meraih nilai akhir Matematika 66.8 (di bawah KKM 75). Perlu pendampingan remidi pada materi persamaan linear melalui latihan soal bertahap.' },
        { nama: 'Eka Putri Ramadhani', jk: 'P', ortu: 'Ibu Lilis Suryani', wa: '6281234510105', sc: [94, 92, 95], cat: 'Ananda Eka sangat menonjol pada mata pelajaran Matematika (nilai akhir 93.7) dengan keaktifan bertanya yang sangat baik di kelas.' },
        { nama: 'Faris Naufal Hakim', jk: 'L', ortu: 'Bapak Hasan Hakim', wa: '6281234510106', sc: [80, 78, 82], cat: '' },
        { nama: 'Gina Melati Permata', jk: 'P', ortu: 'Ibu Yanti Permata', wa: '6281234510107', sc: [85, 83, 86], cat: '' },
        { nama: 'Hendra Saputra Wijaya', jk: 'L', ortu: 'Bapak Dedi Saputra', wa: '6281234510108', sc: [72, 69, 71], cat: '' },
        { nama: 'Indah Puspita Sari', jk: 'P', ortu: 'Ibu Nina Puspita', wa: '6281234510109', sc: [74, 72, 73], cat: '' },
        { nama: 'Joko Susilo Wibowo', jk: 'L', ortu: 'Bapak Bambang Wibowo', wa: '6281234510110', sc: [88, 86, 89], cat: '' }
      ],
      '10B': [
        { nama: 'Keisha Azzahra Putri', jk: 'P', ortu: 'Ibu Wulan Azzahra', wa: '6281234510201', sc: [92, 90, 94], cat: 'Ananda Keisha konsisten menguasai materi Matematika dengan nilai akhir 92.0 (Predikat A) dan aktif membantu kelompok diskusi kelas 10B.' },
        { nama: 'Luthfi Ramadhan Akbar', jk: 'L', ortu: 'Bapak Taufik Akbar', wa: '6281234510202', sc: [84, 82, 85], cat: '' },
        { nama: 'Mawar Kartika Dewi', jk: 'P', ortu: 'Ibu Sri Kartika', wa: '6281234510203', sc: [79, 77, 81], cat: '' },
        { nama: 'Nanda Putra Mahendra', jk: 'L', ortu: 'Bapak Eko Mahendra', wa: '6281234510204', sc: [88, 85, 89], cat: '' },
        { nama: 'Ocha Maharani Lestari', jk: 'P', ortu: 'Ibu Dewi Lestari', wa: '6281234510205', sc: [66, 64, 65], cat: 'Ananda Ocha mendapat nilai akhir Matematika 65.1 (di bawah KKM 75) sehingga dijadwalkan mengikuti kelas remidi dan penguatan tugas harian.' },
        { nama: 'Panji Kurniawan Hidayat', jk: 'L', ortu: 'Bapak Rahmat Hidayat', wa: '6281234510206', sc: [83, 81, 84], cat: '' },
        { nama: 'Qory Salsabila Amin', jk: 'P', ortu: 'Ibu Nurul Amin', wa: '6281234510207', sc: [91, 89, 92], cat: '' },
        { nama: 'Raka Aditya Nugraha', jk: 'L', ortu: 'Bapak Wahyu Nugraha', wa: '6281234510208', sc: [81, 79, 82], cat: '' },
        { nama: 'Salma Khairunnisa', jk: 'P', ortu: 'Ibu Fitria Khairun', wa: '6281234510209', sc: [72, 70, 72], cat: '' },
        { nama: 'Taufik Hidayatullah', jk: 'L', ortu: 'Bapak Arifin Hidayat', wa: '6281234510210', sc: [86, 84, 87], cat: '' }
      ],
      '10C': [
        { nama: 'Umar Firdaus Santoso', jk: 'L', ortu: 'Bapak Joko Santoso', wa: '6281234510301', sc: [87, 85, 89], cat: '' },
        { nama: 'Vina Anggraini Putri', jk: 'P', ortu: 'Ibu Endang Anggraini', wa: '6281234510302', sc: [93, 91, 94], cat: 'Ananda Vina memperoleh nilai akhir Matematika 92.7 dengan ketelitian tinggi pada evaluasi UTS maupun UAS di kelas 10C.' },
        { nama: 'Wahyu Prasetyo Utomo', jk: 'L', ortu: 'Bapak Sigit Utomo', wa: '6281234510303', sc: [69, 66, 68], cat: '' },
        { nama: 'Xena Larasati Wibawa', jk: 'P', ortu: 'Ibu Mega Larasati', wa: '6281234510304', sc: [84, 82, 86], cat: '' },
        { nama: 'Yusuf Maulana Setiawan', jk: 'L', ortu: 'Bapak Hadi Setiawan', wa: '6281234510305', sc: [73, 71, 72], cat: '' },
        { nama: 'Zahra Amelia Kartika', jk: 'P', ortu: 'Ibu Ratih Amelia', wa: '6281234510306', sc: [90, 88, 91], cat: '' },
        { nama: 'Bagus Prakoso Aji', jk: 'L', ortu: 'Bapak Hendri Aji', wa: '6281234510307', sc: [78, 76, 80], cat: '' },
        { nama: 'Citra Ayu Maharani', jk: 'P', ortu: 'Ibu Lestari Ayu', wa: '6281234510308', sc: [82, 80, 83], cat: '' },
        { nama: 'Dani Febriansyah', jk: 'L', ortu: 'Bapak Agus Febri', wa: '6281234510309', sc: [65, 67, 66], cat: 'Ananda Dani masih di bawah KKM 75 (nilai akhir 65.9) pada materi trigonometri dasar. Disarankan menyelesaikan modul perbaikan sebelum pekan remidi.' },
        { nama: 'Erna Wulandari', jk: 'P', ortu: 'Ibu Susi Wulandari', wa: '6281234510310', sc: [85, 84, 87], cat: '' }
      ]
    };

    const rosterTemplate = rosters[kelas] || rosters['10A'];
    let hashSum = 0;
    for (let c = 0; c < kelas.length; c++) {
      hashSum += kelas.charCodeAt(c) * (c + 1);
    }
    const classNumOffset = kelas === '10A' ? 100 : kelas === '10B' ? 200 : kelas === '10C' ? 300 : (400 + (hashSum % 50) * 10);
    const siswa = rosterTemplate.map(function (item, idx) {
      const nis = String(10001 + classNumOffset + idx);
      return {
        id_siswa: 'MAP-' + kelas + '-' + String(idx + 1).padStart(3, '0'),
        nis: nis,
        nama_lengkap: item.nama,
        jenis_kelamin: item.jk,
        nama_ortu: item.ortu,
        no_wa_ortu: item.wa,
        qr_token: 'QR-' + kelas + '-' + nis,
        status: 'Aktif'
      };
    });

    const presensi = [];
    let pSeq = 1;
    dates.forEach(function (tgl, dIdx) {
      siswa.forEach(function (s, sIdx) {
        let status = 'Hadir';
        let catatan = '';
        if (sIdx === 3 && (dIdx === 2 || dIdx === 6)) {
          status = 'Sakit';
          catatan = 'Tidak mengikuti jam mapel karena demam';
        } else if (sIdx === 7 && dIdx === 4) {
          status = kelas === '10B' ? 'Alpa' : 'Izin';
          catatan = kelas === '10B' ? 'Belum ada keterangan saat jam pelajaran' : 'Kegiatan lomba OSN tingkat kota';
        } else if (sIdx === 8 && dIdx === 8) {
          status = 'Alpa';
          catatan = 'Belum ada konfirmasi ketidakhadiran';
        }
        presensi.push({
          id_presensi: 'PRS-MAP-' + kelas + '-' + String(pSeq++).padStart(4, '0'),
          tanggal: tgl,
          waktu: status === 'Hadir' ? '07:' + String(15 + sIdx).padStart(2, '0') + ':00' : '07:45:00',
          id_siswa: s.id_siswa,
          nama_siswa: s.nama_lengkap,
          status: status,
          metode: status === 'Hadir' ? 'QR' : 'Manual',
          catatan: catatan
        });
      });
    });

    // Hari ini: mayoritas Hadir, 1-2 S/I/A, dan siswa ke-10 Belum Absen agar antrean harian tampak hidup
    const todayPatternByKelas = {
      '10A': [
        { idx: 0, status: 'Hadir', metode: 'QR', waktu: '07:12:08', cat: '' },
        { idx: 1, status: 'Hadir', metode: 'QR', waktu: '07:13:20', cat: '' },
        { idx: 2, status: 'Hadir', metode: 'QR', waktu: '07:14:44', cat: '' },
        { idx: 3, status: 'Sakit', metode: 'Manual', waktu: '07:30:00', cat: 'Izin sakit disampaikan ke piket' },
        { idx: 4, status: 'Hadir', metode: 'QR', waktu: '07:16:05', cat: '' },
        { idx: 5, status: 'Hadir', metode: 'QR', waktu: '07:17:19', cat: '' },
        { idx: 6, status: 'Hadir', metode: 'Manual', waktu: '07:18:40', cat: '' },
        { idx: 7, status: 'Hadir', metode: 'QR', waktu: '07:19:55', cat: '' },
        { idx: 8, status: 'Hadir', metode: 'Manual', waktu: '07:21:11', cat: '' }
      ],
      '10B': [
        { idx: 0, status: 'Hadir', metode: 'QR', waktu: '09:02:14', cat: '' },
        { idx: 1, status: 'Hadir', metode: 'QR', waktu: '09:03:45', cat: '' },
        { idx: 2, status: 'Hadir', metode: 'QR', waktu: '09:05:10', cat: '' },
        { idx: 3, status: 'Hadir', metode: 'QR', waktu: '09:06:22', cat: '' },
        { idx: 4, status: 'Izin', metode: 'Manual', waktu: '09:15:00', cat: 'Dispensasi kegiatan paskibra sekolah' },
        { idx: 5, status: 'Hadir', metode: 'QR', waktu: '09:07:38', cat: '' },
        { idx: 6, status: 'Hadir', metode: 'QR', waktu: '09:08:50', cat: '' },
        { idx: 7, status: 'Hadir', metode: 'Manual', waktu: '09:10:04', cat: '' },
        { idx: 8, status: 'Alpa', metode: 'Manual', waktu: '09:20:00', cat: 'Tidak berada di kelas pada jam ke-3' }
      ],
      '10C': [
        { idx: 0, status: 'Hadir', metode: 'QR', waktu: '10:32:12', cat: '' },
        { idx: 1, status: 'Hadir', metode: 'QR', waktu: '10:33:41', cat: '' },
        { idx: 2, status: 'Sakit', metode: 'Manual', waktu: '10:45:00', cat: 'Istirahat di UKS sekolah' },
        { idx: 3, status: 'Hadir', metode: 'QR', waktu: '10:35:08', cat: '' },
        { idx: 4, status: 'Hadir', metode: 'QR', waktu: '10:36:19', cat: '' },
        { idx: 5, status: 'Hadir', metode: 'QR', waktu: '10:37:52', cat: '' },
        { idx: 6, status: 'Hadir', metode: 'Manual', waktu: '10:39:15', cat: '' },
        { idx: 7, status: 'Hadir', metode: 'QR', waktu: '10:40:27', cat: '' },
        { idx: 8, status: 'Hadir', metode: 'Manual', waktu: '10:42:03', cat: '' }
      ]
    };

    (todayPatternByKelas[kelas] || todayPatternByKelas['10A']).forEach(function (entry) {
      const sObj = siswa[entry.idx];
      if (!sObj) return;
      presensi.push({
        id_presensi: 'PRS-MAP-' + kelas + '-' + String(pSeq++).padStart(4, '0'),
        tanggal: today,
        waktu: entry.waktu,
        id_siswa: sObj.id_siswa,
        nama_siswa: sObj.nama_lengkap,
        status: entry.status,
        metode: entry.metode,
        catatan: entry.cat
      });
    });

    const nilai = siswa.map(function (sObj, idx) {
      const seed = rosterTemplate[idx];
      const sc = seed.sc;
      const att = calcAttendanceSummary(sObj.id_siswa, presensi, {});
      const row = {
        id_nilai: 'NIL-MAP-' + kelas + '-' + String(idx + 1).padStart(3, '0'),
        id_siswa: sObj.id_siswa,
        nama_siswa: sObj.nama_lengkap,
        periode: pengaturan.semester + ' ' + pengaturan.tahun_ajaran,
        n_tugas: sc[0],
        n_uts: sc[1],
        n_uas: sc[2],
        n_kehadiran: att.persen,
        mapel_scores: {},
        catatan_raport: seed.cat
      };
      row.n_akhir = calcNilaiMapelSingle(row, pengaturan);
      row.mapel_scores = { MAPEL: row.n_akhir };
      row.predikat = calcPredikat(row.n_akhir, pengaturan.kkm);
      return row;
    });

    const dM1 = dates[dates.length - 1] || today;
    const dM2 = dates[dates.length - 2] || today;
    const dM3 = dates[dates.length - 3] || today;
    const dM5 = dates[dates.length - 5] || today;

    const jurnal = [
      {
        id_jurnal: 'JRN-MAP-' + kelas + '-001',
        tanggal: dM1,
        id_siswa: siswa[0].id_siswa,
        nama_siswa: siswa[0].nama_lengkap,
        kategori: 'Keaktifan Kelas',
        judul: 'Aktif mempresentasikan langkah penyelesaian soal di papan tulis',
        catatan: 'Mampu menjelaskan konsep fungsi kuadrat dengan runtut kepada teman sekelompok.',
        tindak_lanjut: 'Berikan soal pengayaan tingkat HOTS pada pertemuan berikutnya.',
        status_tindak_lanjut: 'Selesai'
      },
      {
        id_jurnal: 'JRN-MAP-' + kelas + '-002',
        tanggal: dM2,
        id_siswa: siswa[4].id_siswa,
        nama_siswa: siswa[4].nama_lengkap,
        kategori: 'Prestasi Mapel',
        judul: 'Skor tertinggi kuis harian bab sistem persamaan di kelas ' + kelas,
        catatan: 'Menyelesaikan seluruh butir soal uraian dengan langkah pembuktian lengkap.',
        tindak_lanjut: 'Rekomendasikan sebagai tutor sebaya saat jam klinik belajar.',
        status_tindak_lanjut: 'Selesai'
      },
      {
        id_jurnal: 'JRN-MAP-' + kelas + '-003',
        tanggal: dM3,
        id_siswa: siswa[3].id_siswa,
        nama_siswa: siswa[3].nama_lengkap,
        kategori: 'Perlu Pendampingan Remidi',
        judul: 'Perlu bimbingan soal latihan sebelum jadwal remidi',
        catatan: 'Masih keliru menentukan variabel pada soal cerita dan perlu mengulang 2 tugas harian.',
        tindak_lanjut: 'Selesaikan lembar latihan remidi dan kumpulkan sebelum ulangan perbaikan.',
        status_tindak_lanjut: 'Menunggu'
      },
      {
        id_jurnal: 'JRN-MAP-' + kelas + '-004',
        tanggal: dM5,
        id_siswa: siswa[8].id_siswa,
        nama_siswa: siswa[8].nama_lengkap,
        kategori: 'Progres Tugas / Praktik',
        judul: 'Mengumpulkan perbaikan LKPD bab perbandingan',
        catatan: 'Tugas tertulis sudah diperbaiki sebagian dan perlu dicek ulang pada jam praktik berikutnya.',
        tindak_lanjut: 'Konfirmasi ketuntasan nilai tugas setelah pemeriksaan lembar kerja.',
        status_tindak_lanjut: 'Diproses'
      }
    ];

    return {
      pengaturan: pengaturan,
      siswa: siswa,
      presensi: presensi,
      nilai: nilai,
      jurnal: jurnal,
      tabungan: [],
      kas: [],
      checklist_item: [],
      checklist_status: [],
      serverTime: today + ' ' + nowTimeHMS()
    };
  }

  function createJenjangSeedData(jenjang, kelasName) {
    const mode = normalizeEdition(jenjang);
    const today = todayISO();
    const dates = getRecentSchoolDates(10);
    if (mode === 'sd') return createSdSeedData(today, dates);
    if (mode === 'mapel') return createMapelSeedData(today, dates, kelasName || '10A');
    return createSmpSeedData(today, dates);
  }

  function createDemoSeedData(jenjang, kelasName) {
    return createJenjangSeedData(jenjang || 'smp', kelasName);
  }

  AWK.Utils = {
    sanitizeText: sanitizeText,
    esc: esc,
    parseNum: parseNum,
    clampScore: clampScore,
    normalizeEdition: normalizeEdition,
    getJenjangConfig: getJenjangConfig,
    getEffectiveMapelList: getEffectiveMapelList,
    todayISO: todayISO,
    nowTimeHMS: nowTimeHMS,
    parseDateWIB: parseDateWIB,
    formatDateId: formatDateId,
    formatDateShort: formatDateShort,
    formatMonthLabel: formatMonthLabel,
    formatRupiah: formatRupiah,
    normalizeWa: normalizeWa,
    buildWaUrl: buildWaUrl,
    cleanParentSalutation: cleanParentSalutation,
    UAS_SCHEMES: UAS_SCHEMES,
    computeUasScore: computeUasScore,
    getInitials: getInitials,
    getClassMonogram: getClassMonogram,
    generateId: generateId,
    calcNilaiAkhir: calcNilaiAkhir,
    calcNilaiMapelSd: calcNilaiMapelSd,
    calcNilaiMapelSingle: calcNilaiMapelSingle,
    calcPredikat: calcPredikat,
    calcMapelSummary: calcMapelSummary,
    computeClassRankings: computeClassRankings,
    calcAttendanceSummary: calcAttendanceSummary,
    calcKasSummary: calcKasSummary,
    calcTabunganSummary: calcTabunganSummary,
    getActiveSiswa: getActiveSiswa
  };
  AWK.createJenjangSeedData = createJenjangSeedData;
  AWK.createDemoSeedData = createDemoSeedData;
})(window);
