/**
 * View: Pengaturan Kelas & Peran Adaptif (08 Pengaturan Kelas Web & Mobile)
 * Menyimpan 4 Pemilih Status Mengajar, Multi-Rombel, 5-Kolom KKTP & Bobot Nilai,
 * Koneksi Google Sheets / Apps Script, Mode Terang/Gelap, & Cadangan JSON.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  function render(container, data, settings) {
    const jenjang = AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'sd';
    const roleProfile = AWK.Store && AWK.Store.getRoleProfile ? AWK.Store.getRoleProfile() : jenjang;
    const cfg = U.getJenjangConfig(jenjang);
    const activeRoleObj = (AWK.ROLE_PROFILES && AWK.ROLE_PROFILES[roleProfile]) || AWK.ROLE_PROFILES.sd;
    const isLockedEdition = Boolean(root.AWK_EDITION);
    const isDarkTheme = document.documentElement.classList.contains('dark');
    const gasUrl = AWK.Store.getGasUrl ? AWK.Store.getGasUrl() : '';

    const kkmVal = U.parseNum(settings.kkm, cfg.defaultSettings.kkm);
    const bfVal = U.parseNum(settings.bobot_formatif ?? settings.bobot_tugas, 40);
    const bstsVal = U.parseNum(settings.bobot_sts ?? settings.bobot_uts, 30);
    const bsasVal = U.parseNum(settings.bobot_sas ?? settings.bobot_uas, 30);
    const bhadirVal = U.parseNum(settings.bobot_kehadiran, 0);
    const totalBobot = bfVal + bstsVal + bsasVal + bhadirVal;

    const roles = [
      AWK.ROLE_PROFILES.sd,
      AWK.ROLE_PROFILES.mapel,
      AWK.ROLE_PROFILES.smp,
      AWK.ROLE_PROFILES.dual
    ];

    const roleCardsHtml = roles
      .map(function (r) {
        const isAct = r.id === roleProfile;
        return (
          '<button type="button" class="role-card-btn ' + (isAct ? 'is-active' : '') + '" data-set-role="' + r.id + '"' +
          (isLockedEdition ? ' disabled title="Terkunci pada edisi khusus"' : '') + '>' +
          '<span class="role-card-title">' + U.esc(r.title) + '</span>' +
          '<span class="role-card-sub">' + U.esc(r.shortSub) + '</span>' +
          '</button>'
        );
      })
      .join('');

    const mapelChips = (jenjang === 'mapel'
      ? [{ nama: settings.nama_mapel || 'Matematika', isExtra: false }]
      : cfg.mapelList
    ).map(function (m) {
      return '<span class="mapel-chip">' + U.esc(m.nama) + '</span>';
    }).concat((settings.extra_mapel || []).map(function (em) {
      return (
        '<span class="mapel-chip" style="gap:6px;">' +
        '<span>' + U.esc(em) + '</span>' +
        '<button type="button" data-del-extra-mapel="' + U.esc(em) + '" aria-label="Hapus mapel ' + U.esc(em) + '" style="border:0;background:transparent;color:var(--text-muted);font-weight:800;padding:0 2px;">&times;</button>' +
        '</span>'
      );
    })).join('');

    const kelasListStr = (roleProfile === 'mapel' || roleProfile === 'dual')
      ? ((AWK.Store.getMapelKelasList ? AWK.Store.getMapelKelasList() : ['10A', '10B', '10C']).join(', '))
      : (settings.nama_kelas || '5A');
    const showMapelInput = jenjang === 'mapel' || roleProfile === 'dual';
    const kasDefaultVal = U.parseNum(settings.nominal_kas_default, cfg.defaultSettings.nominal_kas_default || 15000);

    container.innerHTML =
      '<section aria-label="Pengaturan Kelas dan Peran">' +
      '<div class="settings-2x2">' +
      // Left Column (Identitas & 4-Role Selector + KKTP/Bobot Card)
      '<div class="stack-md">' +
      '<form id="form-set-identitas" class="settings-card-soft stack-md">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
      '<h2 class="settings-card-title">Identitas Sekolah &amp; Guru</h2>' +
      '<span class="badge badge-hadir">' + activeRoleObj.menuCount + ' Menu Aktif</span>' +
      '</div>' +

      '<div class="form-grid cols-2">' +
      '<div class="field"><label class="field-label" for="set-sekolah">Nama Sekolah</label>' +
      '<input type="text" id="set-sekolah" class="input" value="' + U.esc(settings.nama_sekolah) + '" required></div>' +
      '<div class="field"><label class="field-label" for="set-wali">Nama Guru / Wali</label>' +
      '<input type="text" id="set-wali" class="input" value="' + U.esc(settings.nama_wali_kelas) + '" required></div>' +
      '<div class="field"><label class="field-label" for="set-kelas">Kelas Aktif / Daftar Rombel</label>' +
      '<div style="display:flex;gap:8px;"><input type="text" id="set-kelas" class="input" value="' + U.esc(settings.nama_kelas) + '" required>' +
      '<button type="button" id="btn-set-add-rombel" class="btn btn-sm btn-soft">+ Tambah</button></div>' +
      '<span class="field-hint">Rombel terdaftar: ' + U.esc(kelasListStr) + '</span></div>' +
      '<div class="field"><label class="field-label" for="set-ta">Semester &amp; Tahun Ajaran</label>' +
      '<div style="display:grid;grid-template-columns:110px 1fr;gap:8px;">' +
      '<select id="set-sem" class="input"><option value="Ganjil"' + (settings.semester === 'Ganjil' ? ' selected' : '') + '>Ganjil</option><option value="Genap"' + (settings.semester !== 'Ganjil' ? ' selected' : '') + '>Genap</option></select>' +
      '<input type="text" id="set-ta" class="input" value="' + U.esc(settings.tahun_ajaran) + '" required>' +
      '</div></div>' +
      (showMapelInput
        ? '<div class="field"><label class="field-label" for="set-mapel">Mata Pelajaran Diampu</label>' +
          '<input type="text" id="set-mapel" class="input" value="' + U.esc(settings.nama_mapel || 'Matematika') + '" placeholder="Misal: Matematika / Bahasa Inggris"></div>'
        : '') +
      (jenjang !== 'mapel'
        ? '<div class="field"><label class="field-label" for="set-kas-nom">Nominal Iuran Kas Default (Rp)</label>' +
          '<input type="number" min="0" step="500" id="set-kas-nom" class="input tabular-nums" value="' + kasDefaultVal + '"></div>'
        : '') +
      '</div>' +

      '<div>' +
      '<p class="field-label" style="margin-bottom:8px;">Status Mengajar (Menu Menyesuaikan Otomatis)</p>' +
      '<div class="role-4-grid">' + roleCardsHtml + '</div>' +
      '</div>' +
      '</form>' +

      '<div class="settings-card-sky stack-md">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
      '<h2 class="settings-card-title">KKTP &amp; Bobot Nilai e-Rapor</h2>' +
      '<span id="badge-bobot-tot" class="badge ' + (totalBobot === 100 ? 'badge-hadir' : 'badge-amber') + '">Total: ' + totalBobot + '%</span>' +
      '</div>' +

      '<div class="bobot-5-grid">' +
      '<div class="field"><label class="field-label" for="set-kkm">KKTP</label><input type="number" min="0" max="100" id="set-kkm" class="input tabular-nums" value="' + kkmVal + '"></div>' +
      '<div class="field"><label class="field-label" for="set-bf">Formatif (%)</label><input type="number" min="0" max="100" id="set-bf" class="input tabular-nums" value="' + bfVal + '"></div>' +
      '<div class="field"><label class="field-label" for="set-bsts">STS / UTS (%)</label><input type="number" min="0" max="100" id="set-bsts" class="input tabular-nums" value="' + bstsVal + '"></div>' +
      '<div class="field"><label class="field-label" for="set-bsas">SAS / UAS (%)</label><input type="number" min="0" max="100" id="set-bsas" class="input tabular-nums" value="' + bsasVal + '"></div>' +
      '<div class="field"><label class="field-label" for="set-bhadir">Kehadiran (%)</label><input type="number" min="0" max="100" id="set-bhadir" class="input tabular-nums" value="' + bhadirVal + '"></div>' +
      '</div>' +

      '<div>' +
      '<p class="field-label" style="margin-bottom:8px;">Mata Pelajaran Aktif (Menyesuaikan Jenjang &amp; Peran)</p>' +
      '<div class="mapel-chips-wrap">' + mapelChips +
      '<button type="button" id="btn-set-add-mapel" class="btn btn-sm btn-sky">+ Mapel</button>' +
      '</div>' +
      '</div>' +

      '<div style="display:flex;gap:10px;flex-wrap:wrap;">' +
      '<button type="button" id="btn-set-save-all" class="btn btn-primary" style="min-height:36px;padding:0 18px;">Simpan Pengaturan</button>' +
      '<button type="button" id="btn-set-bobot-4020" class="btn btn-sky" style="min-height:36px;padding:0 14px;">Reset 40/40/20</button>' +
      '<button type="button" id="btn-set-reset" class="btn btn-soft" style="min-height:36px;padding:0 16px;">Reset Default</button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      // Right Column (Google Sheets Dark Card + Tampilan & Cadangan JSON)
      '<div class="stack-md">' +
      '<div class="settings-card-dark stack-md">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
      '<h2 class="settings-card-title">Koneksi Google Sheets &amp; Drive</h2>' +
      '<span class="badge ' + (gasUrl ? 'badge-hadir' : 'badge-amber') + '">' + (gasUrl ? 'Terhubung' : 'Mode Lokal') + '</span>' +
      '</div>' +

      '<div style="background:var(--dark-card-sub);border-radius:12px;padding:10px 12px;">' +
      '<label for="inp-gas-url" style="display:block;font-size:0.68rem;font-weight:700;color:var(--dark-card-muted);margin-bottom:4px;">URL Web App Apps Script</label>' +
      '<input type="url" id="inp-gas-url" class="input" value="' + U.esc(gasUrl) + '" placeholder="https://script.google.com/macros/s/.../exec" style="background:transparent;border:0;color:#FFFFFF;padding:2px 0;min-height:24px;font-size:0.75rem;">' +
      '</div>' +

      '<div style="font-size:0.75rem;color:var(--dark-card-muted);display:flex;flex-direction:column;gap:4px;">' +
      '<p>Sinkronisasi: Google Sheets (Database) + Live Sync 5 Detik</p>' +
      '<p>3 Folder Drive: Arsip_Resmi &bull; Upload_Nilai_AI &bull; Ekspor_Laporan_PDF</p>' +
      '</div>' +

      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '<button type="button" id="btn-gas-test" class="btn btn-sky" style="flex:1 1 120px;">Tes Koneksi</button>' +
      '<button type="button" id="btn-gas-save-url" class="btn" style="flex:1 1 120px;background:var(--dark-card-sub);border-color:var(--dark-card-border);color:#FFFFFF;">Simpan URL</button>' +
      '</div>' +
      '<button type="button" id="btn-open-drive-modal" class="btn btn-sm btn-sky" style="width:100%;margin-top:2px;"><i data-lucide="archive"></i> Buka Arsip Dokumen Drive</button>' +
      '</div>' +

      '<div class="settings-card-soft stack-sm">' +
      '<h2 class="settings-card-title" style="margin-bottom:4px;">Tampilan &amp; Cadangan</h2>' +

      '<div class="setting-row-box">' +
      '<div><p class="ed-row-title">Mode Tampilan</p><p class="field-hint">Sesuaikan kenyamanan mata</p></div>' +
      '<div class="mode-seg seg-dark-active">' +
      '<button type="button" class="seg-btn ' + (!isDarkTheme ? 'is-active' : '') + '" data-theme-pick="light">Terang</button>' +
      '<button type="button" class="seg-btn ' + (isDarkTheme ? 'is-active' : '') + '" data-theme-pick="dark">Gelap</button>' +
      '</div>' +
      '</div>' +

      '<div class="setting-row-box">' +
      '<div><p class="ed-row-title">Cadangan Lokal (JSON)</p><p class="field-hint">Simpan arsip seluruh kelas</p></div>' +
      '<button type="button" id="btn-json-download" class="btn btn-sm btn-sky" style="color:var(--sky-cta-fg);">Unduh</button>' +
      '</div>' +

      '<div class="setting-row-box">' +
      '<div><p class="ed-row-title">Pulihkan Data</p><p class="field-hint">Muat ulang dari berkas JSON</p></div>' +
      '<label class="btn btn-sm btn-soft" style="margin:0;"><span>Impor</span><input type="file" id="inp-json-restore" accept="application/json" hidden></label>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</section>';

    UI.refreshIcons(container);

    // Role 4 cards handler
    container.querySelectorAll('[data-set-role]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (isLockedEdition) return;
        const r = btn.getAttribute('data-set-role');
        AWK.Store.setRoleProfile(r);
        UI.showToast('Peran aktif diubah ke ' + AWK.ROLE_PROFILES[r].title + '.', 'success');
      });
    });

    // Live bobot sum indicator
    ['#set-bf', '#set-bsts', '#set-bsas', '#set-bhadir'].forEach(function (sel) {
      container.querySelector(sel).addEventListener('input', function () {
        const sum =
          U.parseNum(container.querySelector('#set-bf').value, 0) +
          U.parseNum(container.querySelector('#set-bsts').value, 0) +
          U.parseNum(container.querySelector('#set-bsas').value, 0) +
          U.parseNum(container.querySelector('#set-bhadir').value, 0);
        const bEl = container.querySelector('#badge-bobot-tot');
        if (bEl) {
          bEl.textContent = 'Total: ' + sum + '%';
          bEl.className = 'badge ' + (sum === 100 ? 'badge-hadir' : 'badge-amber');
        }
      });
    });

    container.querySelector('#btn-set-add-rombel').addEventListener('click', function () {
      UI.openRombelPickerModal();
    });

    container.querySelector('#btn-set-add-mapel').addEventListener('click', function () {
      UI.openModal({
        title: 'Tambah Mata Pelajaran',
        subtitle: 'Tambahkan label mata pelajaran khusus sekolah Anda.',
        bodyHtml: '<div class="field"><label class="field-label" for="inp-new-mapel">Nama Mata Pelajaran</label><input type="text" id="inp-new-mapel" class="input" placeholder="Misal: Muatan Lokal / PJOK"></div>',
        footerHtml: '<button type="button" class="btn btn-soft" data-modal-close>Batal</button><button type="button" id="btn-save-new-mapel" class="btn btn-primary">Tambahkan</button>',
        onMount: function (dialog, close) {
          dialog.querySelector('#btn-save-new-mapel').addEventListener('click', async function () {
            const val = dialog.querySelector('#inp-new-mapel').value.trim();
            if (!val) return;
            const list = (settings.extra_mapel || []).concat([val]);
            await AWK.API.request('saveSettings', Object.assign({}, settings, { extra_mapel: list }));
            UI.showToast('Mapel ' + val + ' ditambahkan.', 'success');
            close();
          });
        }
      });
    });

    container.querySelectorAll('[data-del-extra-mapel]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const targetName = btn.getAttribute('data-del-extra-mapel');
        const nextList = (settings.extra_mapel || []).filter(function (m) { return m !== targetName; });
        await AWK.API.request('saveSettings', Object.assign({}, settings, { extra_mapel: nextList }));
        UI.showToast('Mapel tambahan ' + targetName + ' dihapus.', 'success');
      });
    });

    container.querySelector('#btn-set-save-all').addEventListener('click', async function () {
      const bf = U.parseNum(container.querySelector('#set-bf').value, 40);
      const bsts = U.parseNum(container.querySelector('#set-bsts').value, 30);
      const bsas = U.parseNum(container.querySelector('#set-bsas').value, 30);
      const bhadir = U.parseNum(container.querySelector('#set-bhadir').value, 0);
      const mapelInp = container.querySelector('#set-mapel');
      const kasInp = container.querySelector('#set-kas-nom');
      const nextPayload = Object.assign({}, settings, {
        nama_sekolah: container.querySelector('#set-sekolah').value.trim(),
        nama_wali_kelas: container.querySelector('#set-wali').value.trim(),
        nama_kelas: container.querySelector('#set-kelas').value.trim(),
        semester: container.querySelector('#set-sem').value,
        tahun_ajaran: container.querySelector('#set-ta').value.trim(),
        kkm: U.clampScore(container.querySelector('#set-kkm').value),
        bobot_formatif: bf,
        bobot_sts: bsts,
        bobot_sas: bsas,
        bobot_tugas: bf,
        bobot_uts: bsts,
        bobot_uas: bsas,
        bobot_kehadiran: bhadir
      });
      if (mapelInp && mapelInp.value.trim()) {
        nextPayload.nama_mapel = mapelInp.value.trim();
      }
      if (kasInp) {
        nextPayload.nominal_kas_default = Math.max(0, U.parseNum(kasInp.value, settings.nominal_kas_default));
      }
      await AWK.API.request('saveSettings', nextPayload);
      UI.showToast('Pengaturan kelas & bobot nilai disimpan.', 'success');
    });

    container.querySelector('#btn-set-reset').addEventListener('click', async function () {
      const ok = await UI.confirmDialog({
        title: 'Reset Data ke Bawaan?',
        subtitle: 'Kelas ' + settings.nama_kelas,
        message: 'Seluruh perubahan data pada kelas aktif ini akan dikembalikan ke data contoh awal.',
        confirmLabel: 'Ya, Reset Data',
        danger: true
      });
      if (!ok) return;
      await AWK.API.request('seedDemoData', {});
      UI.showToast('Pengaturan & data contoh dikembalikan ke bawaan.', 'success');
    });

    container.querySelector('#btn-gas-save-url').addEventListener('click', function () {
      const url = container.querySelector('#inp-gas-url').value.trim();
      AWK.Store.setGasUrl(url);
      UI.showToast(url ? 'URL Google Apps Script disimpan.' : 'Berjalan dalam mode penyimpanan lokal.', 'success');
    });

    container.querySelector('#btn-gas-test').addEventListener('click', async function () {
      const url = container.querySelector('#inp-gas-url').value.trim();
      AWK.Store.setGasUrl(url);
      const res = await AWK.Store.revalidate(true);
      if (res && res.online) {
        UI.showToast('Koneksi Google Apps Script aktif.', 'success');
      } else {
        UI.showToast('Server tidak merespons; data tetap aman secara lokal.', 'info');
      }
    });

    const btn4020 = container.querySelector('#btn-set-bobot-4020');
    if (btn4020) {
      btn4020.addEventListener('click', function () {
        container.querySelector('#set-bf').value = '40';
        container.querySelector('#set-bsts').value = '0';
        container.querySelector('#set-bsas').value = '40';
        container.querySelector('#set-bhadir').value = '20';
        const bEl = container.querySelector('#badge-bobot-tot');
        if (bEl) {
          bEl.textContent = 'Total: 100%';
          bEl.className = 'badge badge-hadir';
        }
        UI.showToast('Bobot diatur ke 40% Formatif + 40% SAS + 20% Kehadiran.', 'info');
      });
    }

    const btnDriveModal = container.querySelector('#btn-open-drive-modal');
    if (btnDriveModal) {
      btnDriveModal.addEventListener('click', function () {
        if (AWK.API && typeof AWK.API.openDriveArchiveModal === 'function') {
          AWK.API.openDriveArchiveModal();
        }
      });
    }

    container.querySelectorAll('[data-theme-pick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const mode = btn.getAttribute('data-theme-pick');
        if (AWK.App && typeof AWK.App.applyTheme === 'function') {
          AWK.App.applyTheme(mode);
        }
        render(container, data, settings);
      });
    });

    container.querySelector('#btn-json-download').addEventListener('click', function () {
      const backup = AWK.Store.exportBackupJson();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cadangan-kelas-' + (settings.nama_kelas || 'data') + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      UI.showToast('Berkas cadangan JSON diunduh.', 'success');
    });

    container.querySelector('#inp-json-restore').addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          AWK.Store.importBackupJson(parsed);
          UI.showToast('Data berhasil dipulihkan dari berkas JSON.', 'success');
        } catch (err) {
          UI.showToast(err.message || 'Berkas JSON tidak valid.', 'error');
        }
      };
      reader.readAsText(file);
    });
  }

  AWK.Views = AWK.Views || {};
  AWK.Views.pengaturan = {
    title: 'Pengaturan Kelas',
    render: render,
    unmount: function () {}
  };
})(window);
