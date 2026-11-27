/**
 * State terpusat adaptif 4 status peran (Guru Kelas SD, Guru Mapel, Wali Kelas SMP/SMA,
 * Wali Kelas + Guru Mapel) dan penyimpanan persisten via localStorage.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const KEYS = AWK.STORAGE_KEYS;

  const listeners = new Set();

  function normalizeRoleProfile(val) {
    const v = String(val || '').trim().toLowerCase();
    if (v === 'sd' || v === 'mapel' || v === 'smp' || v === 'dual') return v;
    return 'sd';
  }

  function resolveInitialRoleProfile() {
    const locked = String(root.AWK_EDITION || '').trim().toLowerCase();
    if (locked === 'mapel' || locked === 'sd' || locked === 'smp') {
      return locked;
    }
    try {
      const params = new URLSearchParams(root.location.search || '');
      const paramEd = String(params.get('edisi') || params.get('mode') || params.get('peran') || '').trim().toLowerCase();
      if (paramEd === 'mapel' || paramEd === 'sd' || paramEd === 'smp' || paramEd === 'dual') {
        return paramEd;
      }
      const saved = localStorage.getItem(KEYS.ROLE_PROFILE);
      if (saved === 'sd' || saved === 'mapel' || saved === 'smp' || saved === 'dual') {
        return saved;
      }
    } catch (e) {
      // Abaikan
    }
    return 'sd';
  }

  function readSavedDualSubMode() {
    try {
      const v = localStorage.getItem(KEYS.DUAL_SUBMODE);
      if (v === 'mengajar') return 'mengajar';
    } catch (e) {
      // Abaikan
    }
    return 'binaan';
  }

  function getMapelKelasList() {
    const base = (AWK.JENJANG_CONFIG.mapel.daftarKelas || ['10A', '10B', '10C']).slice();
    try {
      const raw = localStorage.getItem(KEYS.CUSTOM_KELAS);
      if (raw) {
        const extra = JSON.parse(raw);
        if (Array.isArray(extra)) {
          extra.forEach(function (k) {
            const clean = String(k || '').trim();
            if (clean && !base.includes(clean)) base.push(clean);
          });
        }
      }
    } catch (e) {
      // Abaikan
    }
    return base;
  }

  function readSavedMapelKelas() {
    const list = getMapelKelasList();
    try {
      const saved = localStorage.getItem(KEYS.MAPEL_KELAS);
      if (saved && list.includes(saved)) return saved;
    } catch (e) {
      // Abaikan
    }
    return list[0] || '10A';
  }

  function deriveEffectiveJenjang(roleProfile, dualSubMode) {
    if (roleProfile === 'dual') {
      return dualSubMode === 'mengajar' ? 'mapel' : 'smp';
    }
    return roleProfile === 'sd' || roleProfile === 'mapel' || roleProfile === 'smp' ? roleProfile : 'sd';
  }

  const initialRole = resolveInitialRoleProfile();
  const initialSubMode = readSavedDualSubMode();
  const initialJenjang = deriveEffectiveJenjang(initialRole, initialSubMode);

  const state = {
    roleProfile: initialRole, // 'sd' | 'mapel' | 'smp' | 'dual'
    dualSubMode: initialSubMode, // 'binaan' | 'mengajar'
    jenjang: initialJenjang, // efektif 'sd' | 'mapel' | 'smp'
    activeKelas: initialJenjang === 'mapel' ? readSavedMapelKelas() : '',
    data: null,
    mode: 'demo',
    syncStatus: 'idle',
    syncError: '',
    loading: false,
    activeView: 'beranda',
    lastUpdated: ''
  };

  const DEMO_SENTINEL = '__DEMO__';

  function dbKeyFor(jenjang, kelasName) {
    const mode = AWK.Utils.normalizeEdition(jenjang);
    if (mode === 'mapel') {
      return KEYS.DB_MAPEL_PREFIX + (kelasName || state.activeKelas || '10A');
    }
    if (mode === 'sd') return KEYS.DB_SD;
    return KEYS.DB_SMP;
  }

  function cacheKeyFor() {
    return (
      KEYS.CACHE +
      '_' +
      state.jenjang +
      (state.jenjang === 'mapel' ? '_' + (state.activeKelas || '10A') : '')
    );
  }

  function validateJenjangData(jenjang, parsed) {
    const mode = AWK.Utils.normalizeEdition(jenjang);
    if (!parsed || !Array.isArray(parsed.siswa) || parsed.siswa.length === 0) return false;
    if (!Array.isArray(parsed.nilai) || parsed.nilai.length === 0) return false;
    if (mode === 'sd') {
      return Boolean(parsed.nilai[0].mapel_detail && Array.isArray(parsed.tabungan) && parsed.nilai[0].mapel_scores);
    }
    if (mode === 'mapel') {
      return Boolean(
        typeof parsed.nilai[0].n_tugas === 'number' &&
          parsed.pengaturan &&
          parsed.pengaturan.nama_mapel
      );
    }
    return Boolean(parsed.nilai[0].mapel_scores);
  }

  function loadJenjangDb(jenjang, kelasName) {
    const target = AWK.Utils.normalizeEdition(jenjang);
    const activeK = target === 'mapel' ? (kelasName || state.activeKelas || '10A') : '';
    try {
      const raw = localStorage.getItem(dbKeyFor(target, activeK));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (validateJenjangData(target, parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      // Fallback buat baru
    }
    const fresh = AWK.createJenjangSeedData(target, activeK);
    saveJenjangDb(target, fresh, activeK);
    return fresh;
  }

  function saveJenjangDb(jenjang, data, kelasName) {
    const target = AWK.Utils.normalizeEdition(jenjang);
    const activeK = target === 'mapel' ? (kelasName || state.activeKelas || '10A') : '';
    try {
      localStorage.setItem(dbKeyFor(target, activeK), JSON.stringify(data));
    } catch (e) {
      // Abaikan
    }
  }

  function resetJenjangDb(jenjang, kelasName) {
    const target = AWK.Utils.normalizeEdition(jenjang);
    const activeK = target === 'mapel' ? (kelasName || state.activeKelas || '10A') : '';
    const fresh = AWK.createJenjangSeedData(target, activeK);
    saveJenjangDb(target, fresh, activeK);
    if (state.jenjang === target && (target !== 'mapel' || state.activeKelas === activeK)) {
      state.data = fresh;
      state.lastUpdated = new Date().toISOString();
      saveCache(fresh);
      notify();
    }
    return fresh;
  }

  function getGasUrl() {
    try {
      const saved = localStorage.getItem(KEYS.GAS_URL);
      if (saved === DEMO_SENTINEL) return '';
      const clean = String(saved || '').trim();
      return clean || String(AWK.DEFAULT_GAS_URL || '').trim();
    } catch (e) {
      return String(AWK.DEFAULT_GAS_URL || '').trim();
    }
  }

  function setGasUrl(url) {
    try {
      const clean = String(url || '').trim();
      if (clean) {
        localStorage.setItem(KEYS.GAS_URL, clean);
      } else {
        localStorage.setItem(KEYS.GAS_URL, DEMO_SENTINEL);
      }
      state.mode = clean ? 'live' : 'demo';
      notify();
    } catch (e) {
      // Abaikan
    }
  }

  function saveCache(data) {
    try {
      localStorage.setItem(
        cacheKeyFor(),
        JSON.stringify({ data: data, savedAt: new Date().toISOString() })
      );
    } catch (e) {
      // Abaikan
    }
  }

  function clearCache() {
    try {
      localStorage.removeItem(cacheKeyFor());
    } catch (e) {
      // Abaikan
    }
  }

  function loadDemoDb() {
    return loadJenjangDb(state.jenjang, state.activeKelas);
  }

  function saveDemoDb(data) {
    saveJenjangDb(state.jenjang, data, state.activeKelas);
  }

  function resetDemoDb() {
    return resetJenjangDb(state.jenjang, state.activeKelas);
  }

  function subscribe(fn) {
    listeners.add(fn);
    return function () {
      listeners.delete(fn);
    };
  }

  function notify() {
    listeners.forEach(function (fn) {
      try {
        fn(state);
      } catch (err) {
        console.error('Store listener error:', err);
      }
    });
  }

  function setData(data, options) {
    const opts = options || {};
    state.data = data;
    state.loading = false;
    state.syncError = '';
    state.lastUpdated = new Date().toISOString();
    if (opts.syncStatus) state.syncStatus = opts.syncStatus;
    saveCache(data);
    saveJenjangDb(state.jenjang, data, state.activeKelas);
    notify();
  }

  function mutate(updaterFn) {
    if (!state.data) return;
    const cloned = JSON.parse(JSON.stringify(state.data));
    updaterFn(cloned);
    setData(cloned);
  }

  function reloadActiveDataset() {
    state.jenjang = deriveEffectiveJenjang(state.roleProfile, state.dualSubMode);
    state.activeKelas = state.jenjang === 'mapel' ? readSavedMapelKelas() : '';
    const db = loadJenjangDb(state.jenjang, state.activeKelas);
    state.data = db;
    state.loading = false;
    state.syncError = '';
    state.lastUpdated = new Date().toISOString();
    const allowed = getAllowedViews();
    if (!allowed.includes(state.activeView)) {
      state.activeView = 'beranda';
      if (root.location.hash !== '#beranda') {
        try {
          root.location.hash = '#beranda';
        } catch (e) {}
      }
    }
    saveCache(db);
    notify();
    return db;
  }

  function setRoleProfile(nextRole) {
    if (root.AWK_EDITION) return state.data;
    const role = normalizeRoleProfile(nextRole);
    state.roleProfile = role;
    try {
      localStorage.setItem(KEYS.ROLE_PROFILE, role);
    } catch (e) {
      // Abaikan
    }
    return reloadActiveDataset();
  }

  function setDualSubMode(subMode) {
    if (root.AWK_EDITION) return state.data;
    const sub = subMode === 'mengajar' ? 'mengajar' : 'binaan';
    state.dualSubMode = sub;
    if (state.roleProfile !== 'dual') {
      state.roleProfile = 'dual';
      try { localStorage.setItem(KEYS.ROLE_PROFILE, 'dual'); } catch (e) {}
    }
    try {
      localStorage.setItem(KEYS.DUAL_SUBMODE, sub);
    } catch (e) {
      // Abaikan
    }
    return reloadActiveDataset();
  }

  function setJenjang(nextJenjang) {
    if (root.AWK_EDITION) return state.data;
    const target = AWK.Utils.normalizeEdition(nextJenjang);
    state.roleProfile = target;
    try {
      localStorage.setItem(KEYS.ROLE_PROFILE, target);
    } catch (e) {}
    return reloadActiveDataset();
  }

  function setActiveKelas(kelasName) {
    if (state.jenjang !== 'mapel') return state.data;
    const list = getMapelKelasList();
    const target = list.includes(kelasName) ? kelasName : list[0];
    if (state.activeKelas === target && state.data) return state.data;
    state.activeKelas = target;
    try {
      localStorage.setItem(KEYS.MAPEL_KELAS, target);
    } catch (e) {
      // Abaikan
    }
    const db = loadJenjangDb('mapel', target);
    state.data = db;
    state.loading = false;
    state.syncError = '';
    state.lastUpdated = new Date().toISOString();
    saveCache(db);
    notify();
    return db;
  }

  function addCustomKelas(kelasName) {
    const clean = AWK.Utils.sanitizeText(String(kelasName || '').trim().toUpperCase()).slice(0, 12);
    if (!clean) return getMapelKelasList();
    const prevSettings = state.data && state.data.pengaturan ? Object.assign({}, state.data.pengaturan) : null;
    const current = getMapelKelasList();
    if (!current.includes(clean)) {
      const defaults = AWK.JENJANG_CONFIG.mapel.daftarKelas || ['10A', '10B', '10C'];
      const extra = current.concat([clean]).filter(function (k) {
        return !defaults.includes(k);
      });
      try {
        localStorage.setItem(KEYS.CUSTOM_KELAS, JSON.stringify(extra));
      } catch (e) {}
    }
    const db = loadJenjangDb('mapel', clean);
    if (db && db.pengaturan) {
      if (prevSettings && state.jenjang === 'mapel') {
        db.pengaturan.nama_sekolah = prevSettings.nama_sekolah || db.pengaturan.nama_sekolah;
        db.pengaturan.nama_wali_kelas = prevSettings.nama_wali_kelas || db.pengaturan.nama_wali_kelas;
        db.pengaturan.nama_mapel = prevSettings.nama_mapel || db.pengaturan.nama_mapel;
        db.pengaturan.semester = prevSettings.semester || db.pengaturan.semester;
        db.pengaturan.tahun_ajaran = prevSettings.tahun_ajaran || db.pengaturan.tahun_ajaran;
        db.pengaturan.kkm = prevSettings.kkm !== undefined ? prevSettings.kkm : db.pengaturan.kkm;
      }
      db.pengaturan.nama_kelas = clean;
      saveJenjangDb('mapel', db, clean);
    }
    if (state.jenjang === 'mapel') {
      setActiveKelas(clean);
    } else {
      notify();
    }
    return getMapelKelasList();
  }

  function getBinaanKelasName() {
    if (state.jenjang === 'smp' && state.data && state.data.pengaturan && state.data.pengaturan.nama_kelas) {
      return state.data.pengaturan.nama_kelas;
    }
    try {
      const raw = localStorage.getItem(KEYS.DB_SMP);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.pengaturan && parsed.pengaturan.nama_kelas) {
          return parsed.pengaturan.nama_kelas;
        }
      }
    } catch (e) {}
    return '8B';
  }

  function setSyncState(status, errMsg) {
    state.syncStatus = status || 'demo';
    state.syncError = errMsg || '';
    if (status === 'synced') {
      state.mode = 'live';
      state.lastUpdated = new Date().toISOString();
    }
    notify();
  }

  function getMapelKelasSummaries() {
    const list = getMapelKelasList();
    const cfg = AWK.Utils.getJenjangConfig('mapel');
    const today = AWK.Utils.todayISO();
    return list.map(function (kelas) {
      const db = (state.jenjang === 'mapel' && state.activeKelas === kelas && state.data)
        ? state.data
        : loadJenjangDb('mapel', kelas);
      const settings = (db && db.pengaturan) || cfg.defaultSettings;
      const kkm = AWK.Utils.parseNum(settings.kkm, 75);
      const activeSiswa = AWK.Utils.getActiveSiswa(db);
      const todayRecs = (db.presensi || []).filter(function (p) { return p.tanggal === today; });
      const recMap = {};
      todayRecs.forEach(function (r) { recMap[r.id_siswa] = r; });
      let hadirHariIni = 0;
      let belumAbsen = 0;
      activeSiswa.forEach(function (s) {
        const r = recMap[s.id_siswa];
        if (!r) belumAbsen++;
        else if (r.status === 'Hadir') hadirHariIni++;
      });
      const nilaiMap = {};
      (db.nilai || []).forEach(function (n) { nilaiMap[n.id_siswa] = n; });
      let remidiCount = 0;
      let sumAkhir = 0;
      activeSiswa.forEach(function (s) {
        const nRow = nilaiMap[s.id_siswa] || {};
        const val = AWK.Utils.calcNilaiMapelSingle(nRow, settings);
        sumAkhir += val;
        if (val < kkm) remidiCount++;
      });
      const rataRata = activeSiswa.length > 0 ? Math.round((sumAkhir / activeSiswa.length) * 10) / 10 : 0;
      return {
        kelas: kelas,
        isActive: state.jenjang === 'mapel' && kelas === state.activeKelas,
        namaMapel: settings.nama_mapel || 'Matematika',
        totalSiswa: activeSiswa.length,
        hadirHariIni: hadirHariIni,
        belumAbsen: belumAbsen,
        remidiCount: remidiCount,
        rataRata: rataRata
      };
    });
  }

  function getAllowedViews() {
    const cfg = AWK.Utils.getJenjangConfig(state.jenjang);
    const base = Array.isArray(cfg.allowedViews)
      ? cfg.allowedViews.slice()
      : ['beranda', 'absensi', 'nilai', 'jurnal', 'kas', 'siswa', 'pengaturan'];
    if (!root.AWK_EDITION && !base.includes('setup')) {
      base.push('setup');
    }
    return base;
  }

  function exportBackupJson() {
    return {
      app: 'Asisten Digital Guru',
      version: 2,
      exportedAt: new Date().toISOString(),
      roleProfile: state.roleProfile,
      dualSubMode: state.dualSubMode,
      activeKelas: state.activeKelas,
      jenjang: state.jenjang,
      data: state.data
    };
  }

  function importBackupJson(parsed) {
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Format berkas JSON tidak valid.');
    }
    const payload = parsed.data && Array.isArray(parsed.data.siswa) ? parsed.data : parsed;
    if (!Array.isArray(payload.siswa) || !Array.isArray(payload.nilai)) {
      throw new Error('Berkas JSON tidak berisi struktur data siswa dan nilai yang sah.');
    }
    setData(payload);
    return payload;
  }

  async function init() {
    const gasUrl = getGasUrl();
    const hasCustomGasUrl = (function () {
      try {
        const saved = localStorage.getItem(KEYS.GAS_URL);
        return Boolean(saved && saved !== DEMO_SENTINEL && saved.trim());
      } catch (e) {
        return false;
      }
    })();
    state.mode = gasUrl ? 'live' : 'demo';

    state.data = loadJenjangDb(state.jenjang, state.activeKelas);
    state.loading = false;
    state.syncStatus = hasCustomGasUrl ? 'syncing' : 'demo';
    state.syncError = '';
    state.lastUpdated = new Date().toISOString();
    notify();

    if (hasCustomGasUrl) {
      await revalidate(false);
    }
  }

  async function revalidate(pushSnapshot) {
    const gasUrl = getGasUrl();
    if (!gasUrl) {
      state.mode = 'demo';
      state.syncStatus = 'demo';
      state.syncError = '';
      notify();
      return { online: false, data: state.data };
    }

    state.syncStatus = 'syncing';
    state.syncError = '';
    notify();

    try {
      if (pushSnapshot && AWK.API && typeof AWK.API.syncSnapshotToGas === 'function') {
        await AWK.API.syncSnapshotToGas(gasUrl, state.data, state.jenjang, state.activeKelas);
      } else {
        await AWK.API.pingUrl(gasUrl);
      }
      state.mode = 'live';
      state.syncStatus = 'synced';
      state.syncError = '';
      state.lastUpdated = new Date().toISOString();
      notify();
      return { online: true, data: state.data };
    } catch (err) {
      state.mode = 'demo';
      state.syncStatus = 'demo';
      state.syncError = (err && err.message) || '';
      notify();
      return { online: false, data: state.data };
    }
  }

  AWK.Store = {
    getState: function () { return state; },
    getRoleProfile: function () { return state.roleProfile; },
    setRoleProfile: setRoleProfile,
    getDualSubMode: function () { return state.dualSubMode; },
    setDualSubMode: setDualSubMode,
    getJenjang: function () { return state.jenjang; },
    getActiveKelas: function () { return state.activeKelas; },
    setActiveKelas: setActiveKelas,
    getMapelKelasList: getMapelKelasList,
    addCustomKelas: addCustomKelas,
    getBinaanKelasName: getBinaanKelasName,
    setSyncState: setSyncState,
    getMapelKelasSummaries: getMapelKelasSummaries,
    getAllowedViews: getAllowedViews,
    getJenjangConfig: function () {
      return AWK.Utils.getJenjangConfig(state.jenjang);
    },
    setJenjang: setJenjang,
    getData: function () { return state.data; },
    getSettings: function () {
      const cfg = AWK.Utils.getJenjangConfig(state.jenjang);
      return (state.data && state.data.pengaturan) || cfg.defaultSettings;
    },
    getGasUrl: getGasUrl,
    setGasUrl: setGasUrl,
    clearCache: clearCache,
    loadJenjangDb: loadJenjangDb,
    saveJenjangDb: saveJenjangDb,
    resetJenjangDb: resetJenjangDb,
    loadDemoDb: loadDemoDb,
    saveDemoDb: saveDemoDb,
    resetDemoDb: resetDemoDb,
    exportBackupJson: exportBackupJson,
    importBackupJson: importBackupJson,
    setData: setData,
    mutate: mutate,
    setActiveView: function (viewName) {
      state.activeView = viewName;
      notify();
    },
    init: init,
    revalidate: revalidate,
    subscribe: subscribe
  };
})(window);
