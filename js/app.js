/**
 * Router Single Active View, Obsidian Sidebar Rail + Floating Mobile Bottom Nav,
 * Header Adaptif 4 Peran (Konteks Rombel & Switcher Mode Gabungan), Mode Terang/Gelap.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  const VALID_VIEWS = ['beranda', 'absensi', 'nilai', 'jurnal', 'kas', 'siswa', 'pengaturan', 'setup'];
  let currentMountedView = null;
  let pendingRerender = false;
  let hasInitialViewRendered = false;

  const HEADER_TITLES = {
    setup: 'Pilih Status Mengajar Anda',
    beranda: 'Ringkasan Kelas',
    absensi: 'Presensi & WA',
    nilai: 'Leger Nilai & e-Rapor',
    jurnal: 'Jurnal Kelas',
    kas: 'Kas, Berkas & Drive',
    siswa: 'Data Siswa & Kartu QR',
    pengaturan: 'Pengaturan Kelas'
  };

  function getAllowedViews() {
    if (AWK.Store && typeof AWK.Store.getAllowedViews === 'function') {
      return AWK.Store.getAllowedViews();
    }
    return VALID_VIEWS;
  }

  function parseHashView() {
    const raw = String(root.location.hash || '#beranda').replace(/^#/, '').trim().toLowerCase();
    const allowed = getAllowedViews();
    return allowed.includes(raw) ? raw : 'beranda';
  }

  function applyTheme(theme) {
    const mode = theme === 'dark' ? 'dark' : 'light';
    const isDark = mode === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.classList.toggle('light', !isDark);
    try {
      localStorage.setItem(AWK.STORAGE_KEYS.THEME, mode);
    } catch (e) {
      // Abaikan
    }
    // Notify any active view that inspects html class (e.g. Pengaturan toggle)
    if (currentMountedView && typeof currentMountedView.onThemeChange === 'function') {
      currentMountedView.onThemeChange(mode);
    }
  }

  function renderHeaderContext(state, settings) {
    const mount = document.getElementById('header-context-mount');
    const mobSub = document.getElementById('mobile-header-sub');
    const roleProfile = AWK.Store.getRoleProfile ? AWK.Store.getRoleProfile() : state.jenjang;
    const dualSub = AWK.Store.getDualSubMode ? AWK.Store.getDualSubMode() : 'binaan';
    const binaanKls = AWK.Store.getBinaanKelasName ? AWK.Store.getBinaanKelasName() : '8B';
    const syncTextMap = {
      demo: 'Tersimpan Lokal',
      syncing: 'Menyinkronkan',
      synced: 'Tersinkron Cloud',
      error: 'Luring (Lokal)',
      idle: 'Tersimpan Lokal'
    };
    const syncLbl = syncTextMap[state.syncStatus] || 'Tersimpan Lokal';

    if (mobSub) {
      const mCtx = roleProfile === 'dual'
        ? (dualSub === 'mengajar' ? ('Mengajar ' + (settings.nama_kelas || '10A')) : ('Kelas Binaan ' + binaanKls))
        : state.jenjang === 'mapel'
          ? ((settings.nama_mapel || 'MTK') + ' \u2022 ' + (settings.nama_kelas || '10A'))
          : ('Kelas ' + (settings.nama_kelas || '5A'));
      mobSub.textContent = mCtx + ' \u25BE \u2022 ' + syncLbl;
    }

    if (!mount) return;
    const ensureMobStrip = function () {
      let strip = document.getElementById('mobile-ctx-strip');
      if (!strip) {
        const main = document.getElementById('main-content');
        if (main && main.parentNode) {
          strip = document.createElement('div');
          strip.id = 'mobile-ctx-strip';
          strip.className = 'mobile-context-strip';
          main.parentNode.insertBefore(strip, main);
        }
      }
      return strip;
    };
    const mobStrip = ensureMobStrip();
    if (state.activeView === 'setup') {
      mount.innerHTML = '';
      if (mobStrip) { mobStrip.innerHTML = ''; mobStrip.hidden = true; }
      return;
    }

    if (roleProfile === 'dual') {
      const activeAjarK = AWK.Store.getActiveKelas ? AWK.Store.getActiveKelas() : '10A';
      const dualHtml =
        '<div class="dual-switcher-pill" role="group" aria-label="Beralih mode Kelas Binaan atau Mengajar">' +
        '<button type="button" class="dual-seg-btn ' + (dualSub === 'binaan' ? 'is-active' : '') + '" data-dual-sub="binaan">' +
        'Kelas Binaan \u2022 ' + U.esc(binaanKls) + '</button>' +
        '<button type="button" class="dual-seg-btn ' + (dualSub === 'mengajar' ? 'is-active' : '') + '" data-dual-sub="mengajar">' +
        'Mengajar \u2022 ' + U.esc(activeAjarK || '10A') + ' \u25BE</button>' +
        '</div>';
      mount.innerHTML = dualHtml;
      if (mobStrip) {
        mobStrip.hidden = false;
        mobStrip.innerHTML = dualHtml;
      }

      [mount, mobStrip].filter(Boolean).forEach(function (box) {
        box.querySelectorAll('[data-dual-sub]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const target = btn.getAttribute('data-dual-sub');
            if (target === 'mengajar' && dualSub === 'mengajar') {
              UI.openRombelPickerModal();
              return;
            }
            AWK.Store.setDualSubMode(target);
            UI.showToast(target === 'mengajar' ? 'Beralih ke Mode Mengajar (Kas disembunyikan).' : 'Kembali ke Kelas Binaan Wali Kelas.', 'info');
          });
        });
      });
      return;
    }

    if (mobStrip) {
      if (state.jenjang === 'mapel') {
        mobStrip.hidden = false;
        mobStrip.innerHTML = UI.renderMapelKelasBar(settings);
        UI.bindMapelKelasBar(mobStrip);
      } else {
        mobStrip.innerHTML = '';
        mobStrip.hidden = true;
      }
    }

    const label = state.jenjang === 'mapel'
      ? (U.esc(settings.nama_mapel || 'Matematika') + ' \u2022 ' + U.esc(settings.nama_kelas || '10A') + ' \u25BE')
      : ('Kelas ' + U.esc(settings.nama_kelas || '5A') + ' \u25BE');

    mount.innerHTML =
      '<button type="button" class="ctx-pill" id="btn-header-ctx-picker" title="Ubah atau pindah rombel">' +
      '<span>' + label + '</span>' +
      '</button>';

    mount.querySelector('#btn-header-ctx-picker').addEventListener('click', function () {
      UI.openRombelPickerModal();
    });
  }

  function getTeacherShortName(fullName, jenjang) {
    const raw = String(fullName || '').trim();
    if (!raw) return jenjang === 'smp' ? 'Pak Wali' : 'Ibu Guru';
    const first = raw.split(/\s+/).slice(0, 2).join(' ').replace(/[.,]$/, '');
    return first.slice(0, 14);
  }

  function updateChrome(state) {
    const jenjang = state.jenjang || AWK.Store.getJenjang();
    const cfg = U.getJenjangConfig(jenjang);
    const settings = AWK.Store.getSettings();
    const allowedViews = getAllowedViews();
    const viewKey = state.activeView || 'beranda';

    const pageTitleEl = document.getElementById('header-page-title');
    if (pageTitleEl) {
      let title = HEADER_TITLES[viewKey] || cfg.appTitle;
      if (viewKey === 'beranda' && jenjang === 'mapel') title = 'Ringkasan Mapel';
      if (viewKey === 'nilai' && jenjang === 'mapel') title = 'Nilai Mapel & Remidi';
      if (viewKey === 'jurnal' && jenjang === 'smp') title = 'Jurnal Pembinaan & BK';
      if (viewKey === 'jurnal' && jenjang === 'sd') title = 'Buku Penghubung & Jurnal';
      pageTitleEl.textContent = title;
    }

    renderHeaderContext(state, settings);

    const syncBtn = document.getElementById('btn-sync-status');
    const syncText = document.getElementById('sync-status-text');
    if (syncBtn && syncText) {
      syncBtn.setAttribute('data-status', state.syncStatus);
      const map = {
        demo: 'Tersimpan Lokal',
        syncing: 'Menyinkronkan',
        synced: 'Tersinkron Cloud',
        error: 'Luring (Lokal)',
        idle: 'Tersimpan Lokal'
      };
      syncText.textContent = map[state.syncStatus] || 'Tersimpan Lokal';
    }

    const gearBtn = document.getElementById('btn-settings-quick');
    if (gearBtn) {
      gearBtn.classList.toggle('is-active', viewKey === 'pengaturan');
    }

    const initEl = document.getElementById('header-user-initials');
    const nameEl = document.getElementById('header-user-name');
    const roleCode = jenjang === 'sd' ? 'GK' : jenjang === 'mapel' ? 'GM' : 'WK';
    if (initEl) initEl.textContent = roleCode;
    if (nameEl) nameEl.textContent = getTeacherShortName(settings.nama_wali_kelas, jenjang);

    // Hide/show Kas across Desktop Rail and Mobile Bottom Nav
    const kasAllowed = allowedViews.includes('kas');
    document.querySelectorAll('[data-nav-item="kas"]').forEach(function (el) {
      el.hidden = !kasAllowed;
    });

    document.querySelectorAll('#rail-nav-list .rail-btn, .rail-bottom .rail-btn, #mobile-bottom-nav .mob-nav-item').forEach(function (link) {
      const target = link.getAttribute('data-view');
      const isActive = target === viewKey;
      link.classList.toggle('is-active', isActive);
      if (isActive) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    // Hide setup link if locked edition
    const setupRail = document.querySelector('.rail-bottom [data-view="setup"]');
    if (setupRail && root.AWK_EDITION) {
      setupRail.setAttribute('href', '#pengaturan');
      setupRail.setAttribute('data-view', 'pengaturan');
      setupRail.setAttribute('title', 'Pengaturan Kelas');
    }
  }

  function renderActiveView(force, animateEnter) {
    const state = AWK.Store.getState();
    const main = document.getElementById('main-content');
    if (!main) return;

    const modalRoot = document.getElementById('modal-root');
    if (!force && modalRoot && modalRoot.children.length > 0) {
      pendingRerender = true;
      return;
    }

    if (state.loading && !state.data) {
      main.innerHTML = UI.renderStateBox({
        type: 'loading',
        title: 'Memuat data kelas',
        description: 'Menyiapkan daftar siswa, presensi terbaru, nilai, dan catatan perkembangan.'
      });
      return;
    }

    if (!state.data) return;

    const allowedViews = getAllowedViews();
    const viewKey = allowedViews.includes(state.activeView) ? state.activeView : 'beranda';
    const viewMod = (AWK.Views && AWK.Views[viewKey]) || AWK.Views.beranda;
    const cfg = U.getJenjangConfig(state.jenjang || AWK.Store.getJenjang());

    const isSameView = currentMountedView === viewMod;
    if (currentMountedView && !isSameView && typeof currentMountedView.unmount === 'function') {
      currentMountedView.unmount();
    }
    currentMountedView = viewMod;

    const activeLabel = HEADER_TITLES[viewKey] || (cfg.navLabels && cfg.navLabels[viewKey]) || viewMod.title;
    document.title = activeLabel + ' | ' + cfg.appTitle;

    if (!force && isSameView && typeof viewMod.onDataUpdate === 'function') {
      viewMod.onDataUpdate(main, state.data, AWK.Store.getSettings());
    } else {
      viewMod.render(main, state.data, AWK.Store.getSettings());
    }

    UI.refreshIcons(main);

    if (animateEnter && AWK.Motion) {
      AWK.Motion.animateViewEnter(main);
    }
    hasInitialViewRendered = true;
  }

  function navigateTo(viewKey) {
    const allowed = getAllowedViews();
    const target = allowed.includes(viewKey) ? viewKey : 'beranda';
    UI.closeCustomSelect(true);
    UI.closeModal(true);
    if (root.location.hash !== '#' + target) {
      root.location.hash = '#' + target;
      return;
    }
    AWK.Store.setActiveView(target);
    renderActiveView(true, true);
    root.scrollTo({ top: 0, behavior: 'auto' });
  }

  function bootstrap() {
    if (AWK.Motion) {
      AWK.Motion.initReducedPref();
    }
    applyTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    UI.refreshIcons(document);

    const gearBtn = document.getElementById('btn-settings-quick');
    if (gearBtn) {
      gearBtn.addEventListener('click', function () {
        UI.openQuickRoleModal();
      });
    }

    const mobSub = document.getElementById('mobile-header-sub');
    if (mobSub) {
      mobSub.addEventListener('click', function () {
        UI.openRombelPickerModal();
      });
    }

    const userPill = document.getElementById('btn-user-profile');
    if (userPill) {
      userPill.addEventListener('click', function () {
        navigateTo('pengaturan');
      });
    }

    const syncBtn = document.getElementById('btn-sync-status');
    if (syncBtn) {
      syncBtn.addEventListener('click', async function () {
        const res = await AWK.Store.revalidate(true);
        if (res && res.online) {
          UI.showToast('Koneksi server Google Sheets aktif. Data siap disinkronkan.', 'success');
        } else {
          UI.showToast('Data tersimpan rapi dalam penyimpanan lokal perangkat.', 'info');
        }
      });
    }

    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && typeof MutationObserver === 'function') {
      new MutationObserver(function () {
        if (modalRoot.children.length === 0 && pendingRerender) {
          pendingRerender = false;
          renderActiveView(true);
        }
      }).observe(modalRoot, { childList: true });
    }

    root.addEventListener('hashchange', function () {
      const target = parseHashView();
      AWK.Store.setActiveView(target);
      renderActiveView(true, true);
      root.scrollTo({ top: 0, behavior: 'auto' });
    });

    let prevRoleProfile = '';
    let prevActiveKelas = '';

    AWK.Store.subscribe(function (state) {
      updateChrome(state);
      const roleChanged = state.roleProfile !== prevRoleProfile || state.activeKelas !== prevActiveKelas;
      prevRoleProfile = state.roleProfile;
      prevActiveKelas = state.activeKelas;
      renderActiveView(roleChanged, !hasInitialViewRendered);
    });

    const initialView = parseHashView();
    AWK.Store.setActiveView(initialView);
    AWK.Store.init();

    if (AWK.API && typeof AWK.API.startLiveSyncPolling === 'function') {
      AWK.API.startLiveSyncPolling(async function () {
        await AWK.Store.revalidate(true);
        renderActiveView(true);
      }, 5000);
    }
  }

  AWK.App = {
    applyTheme: applyTheme,
    navigateTo: navigateTo
  };

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
