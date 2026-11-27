/**
 * View Modul 3: Jurnal Kelas & Buku Penghubung / BK (05 Jurnal Kelas)
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  const STATUS_LIST = ['Menunggu', 'Diproses', 'Selesai'];
  const CHIPS = ['Prestasi', 'Sikap', 'Pembinaan', 'KBM', 'BK / Konseling'];

  let formKat = 'Prestasi';
  let formSiswaId = '';
  let searchQuery = '';

  function buildJurnalWaMessage(entry, siswa, settings, jenjang) {
    const ortu = (siswa && siswa.nama_ortu) || 'Orang Tua/Wali';
    const namaSiswa = (siswa && siswa.nama_lengkap) || entry.nama_siswa;
    const tgl = U.formatDateId(entry.tanggal);
    const roleStr = jenjang === 'mapel'
      ? ('Guru Mapel ' + (settings.nama_mapel || 'Matematika'))
      : U.getJenjangConfig(jenjang).roleTitle;
    return (
      'Assalamualaikum/Selamat pagi Bapak/Ibu ' + ortu + '. Saya ' + settings.nama_wali_kelas +
      ' (' + roleStr + ' Kelas ' + settings.nama_kelas + ', ' + settings.nama_sekolah + ') menyampaikan catatan [' +
      entry.kategori + '] mengenai ananda ' + namaSiswa + ' pada ' + tgl + ': ' + entry.judul + '. ' +
      (entry.catatan ? entry.catatan + ' ' : '') +
      (entry.tindak_lanjut ? 'Tindak lanjut: ' + entry.tindak_lanjut + '. ' : '') +
      'Terima kasih.'
    );
  }

  function printSuratPanggilan(entry, siswa, settings) {
    const namaSiswa = (siswa && siswa.nama_lengkap) || entry.nama_siswa;
    const namaOrtu = (siswa && siswa.nama_ortu) || 'Orang Tua / Wali Murid';
    UI.openPrintWindow({
      title: 'Surat Pemberitahuan & Undangan Koordinasi Orang Tua',
      subtitle: 'Pembinaan Siswa Kelas ' + settings.nama_kelas,
      settings: settings,
      bodyHtml:
        '<p>Kepada Yth. Bapak/Ibu <strong>' + U.esc(namaOrtu) + '</strong>, Wali dari <strong>' + U.esc(namaSiswa) + '</strong></p>' +
        '<p>Sehubungan dengan catatan [' + U.esc(entry.kategori) + '] pada ' + U.esc(U.formatDateId(entry.tanggal)) +
        ' terkait "' + U.esc(entry.judul) + '", kami mengundang Bapak/Ibu untuk berkoordinasi dengan pihak sekolah.</p>' +
        '<table><tbody><tr><th>Catatan</th><td>' + U.esc(entry.catatan || entry.judul) + '</td></tr>' +
        '<tr><th>Tindak Lanjut</th><td>' + U.esc(entry.tindak_lanjut || 'Koordinasi Wali Kelas, BK, & Orang Tua') + '</td></tr></tbody></table>'
    });
  }

  function openJurnalDetailModal(entry, siswa, settings, jenjang) {
    const waHref = U.buildWaUrl(siswa && siswa.no_wa_ortu, buildJurnalWaMessage(entry, siswa, settings, jenjang));
    const bodyHtml =
      '<div class="stack-md">' +
      '<div class="detail-kv-grid">' +
      '<div class="detail-kv-box"><span class="detail-kv-label">Siswa</span><p class="detail-kv-val">' + U.esc(entry.nama_siswa) + '</p></div>' +
      '<div class="detail-kv-box"><span class="detail-kv-label">Kategori</span><p class="detail-kv-val">' + U.esc(entry.kategori) + '</p></div>' +
      '</div>' +
      '<div class="field"><label class="field-label" for="jd-judul">Ringkasan Catatan</label>' +
      '<input type="text" id="jd-judul" class="input" value="' + U.esc(entry.judul) + '"></div>' +
      '<div class="field"><label class="field-label" for="jd-catatan">Detail / Kronologi Catatan</label>' +
      '<textarea id="jd-catatan" class="textarea" rows="3" placeholder="Rincian pengamatan guru atau hasil koordinasi...">' + U.esc(entry.catatan || entry.judul || '') + '</textarea></div>' +
      '<div class="field"><label class="field-label" for="jd-tindak">Rencana Tindak Lanjut</label>' +
      '<input type="text" id="jd-tindak" class="input" value="' + U.esc(entry.tindak_lanjut || '') + '" placeholder="Misal: Hubungi orang tua / konseling BK"></div>' +
      '<div class="field"><label class="field-label" for="jd-st">Status Tindak Lanjut</label>' +
      '<select id="jd-st" class="input">' +
      STATUS_LIST.map(function (st) {
        return '<option value="' + st + '"' + ((entry.status_tindak_lanjut || 'Menunggu') === st ? ' selected' : '') + '>' + st + '</option>';
      }).join('') +
      '</select></div>' +
      '</div>';

    UI.openModal({
      title: 'Detail Catatan Jurnal',
      subtitle: U.formatDateId(entry.tanggal) + ' \u2022 Kelas ' + settings.nama_kelas,
      bodyHtml: bodyHtml,
      footerHtml:
        '<button type="button" id="btn-jd-del" class="btn btn-danger">Hapus</button>' +
        '<button type="button" id="btn-jd-print" class="btn btn-soft">Cetak Surat</button>' +
        '<a href="' + U.esc(waHref) + '" target="_blank" rel="noopener noreferrer" class="btn btn-wa">WA Ortu</a>' +
        '<button type="button" id="btn-jd-save" class="btn btn-primary">Simpan</button>',
      onMount: function (dialog, close) {
        dialog.querySelector('#btn-jd-print').addEventListener('click', function () {
          printSuratPanggilan(entry, siswa, settings);
        });
        dialog.querySelector('#btn-jd-del').addEventListener('click', async function () {
          close(true);
          const ok = await UI.confirmDialog({
            title: 'Hapus Catatan Jurnal?',
            subtitle: entry.nama_siswa + ' \u2022 ' + entry.kategori,
            message: 'Catatan "' + entry.judul + '" akan dihapus permanen dari jurnal kelas.',
            confirmLabel: 'Ya, Hapus',
            danger: true
          });
          if (!ok) return;
          await AWK.API.request('deleteJurnal', { id_jurnal: entry.id_jurnal });
          UI.showToast('Catatan jurnal dihapus.', 'success');
        });
        dialog.querySelector('#btn-jd-save').addEventListener('click', async function () {
          await AWK.API.request('saveJurnal', {
            id_jurnal: entry.id_jurnal,
            tanggal: entry.tanggal,
            id_siswa: entry.id_siswa,
            nama_siswa: entry.nama_siswa,
            kategori: entry.kategori,
            judul: dialog.querySelector('#jd-judul').value.trim() || entry.judul,
            catatan: dialog.querySelector('#jd-catatan').value.trim(),
            tindak_lanjut: dialog.querySelector('#jd-tindak').value.trim(),
            status_tindak_lanjut: dialog.querySelector('#jd-st').value
          });
          UI.showToast('Catatan jurnal diperbarui.', 'success');
          close();
        });
      }
    });
  }

  function render(container, data, settings) {
    const jenjang = AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'sd';
    const cfg = U.getJenjangConfig(jenjang);
    const activeChips = Array.isArray(cfg.jurnalKategori) && cfg.jurnalKategori.length > 0 ? cfg.jurnalKategori : CHIPS;
    if (!formKat || !activeChips.includes(formKat)) {
      formKat = activeChips[0];
    }
    const activeSiswa = U.getActiveSiswa(data);
    if (!formSiswaId && activeSiswa[0]) formSiswaId = activeSiswa[0].id_siswa;
    const jurnalList = (data.jurnal || []).slice().sort(function (a, b) {
      return String(b.tanggal).localeCompare(String(a.tanggal));
    });

    const prestCount = jurnalList.filter(function (j) { return /prestasi|kemajuan/i.test(j.kategori); }).length;
    const sikapCount = jurnalList.filter(function (j) { return /sikap|kebiasaan|keaktifan|progres|kesehatan|kbm/i.test(j.kategori); }).length;
    const bkCount = jurnalList.filter(function (j) { return /pembinaan|bk|konseling|pendampingan|terlambat|pelanggaran|remidi/i.test(j.kategori); }).length;

    const q = searchQuery.trim().toLowerCase();
    const visibleJurnal = q
      ? jurnalList.filter(function (j) {
          return String(j.nama_siswa).toLowerCase().includes(q) || String(j.judul).toLowerCase().includes(q) || String(j.kategori).toLowerCase().includes(q);
        })
      : jurnalList;

    const rowsHtml = visibleJurnal
      .map(function (j) {
        const stu = activeSiswa.find(function (s) { return s.id_siswa === j.id_siswa; });
        const initials = /prestasi|kemajuan/i.test(j.kategori) ? 'PR' : /sikap|kebiasaan|keaktifan/i.test(j.kategori) ? 'SK' : /bk|konseling/i.test(j.kategori) ? 'BK' : 'PB';
        const st = j.status_tindak_lanjut || 'Menunggu';
        const badgeCls = st === 'Selesai' ? 'badge-hadir' : st === 'Diproses' ? 'badge-brand' : 'badge-amber';
        const waHref = U.buildWaUrl(stu && stu.no_wa_ortu, buildJurnalWaMessage(j, stu, settings, jenjang));
        const tglShort = j.tanggal === U.todayISO() ? 'Hari ini' : U.formatDateShort(j.tanggal);

        return (
          '<tr class="is-hoverable">' +
          '<td data-label="Siswa"><div class="ed-row-main"><span class="dark-sq">' + initials + '</span>' +
          '<div><p class="ed-row-title">' + U.esc(j.nama_siswa) + '</p><p class="ed-row-meta">' + U.esc(j.kategori.toUpperCase()) + '</p></div></div></td>' +
          '<td data-label="Catatan" style="font-weight:600;max-width:210px;">' + U.esc(j.judul) + '</td>' +
          '<td data-label="Tindak Lanjut"><button type="button" class="badge ' + badgeCls + '" data-cycle-jurnal="' + U.esc(j.id_jurnal) + '" style="border:0;" title="Klik untuk ganti status">' + U.esc(st) + '</button></td>' +
          '<td data-label="Waktu" style="color:var(--text-subtle);font-size:0.75rem;">' + U.esc(tglShort) + '</td>' +
          '<td data-label="Aksi"><div class="cell-actions">' +
          '<a href="' + U.esc(waHref) + '" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-wa">WA</a>' +
          '<button type="button" class="btn btn-sm btn-soft" data-detail-jurnal="' + U.esc(j.id_jurnal) + '">Detail</button>' +
          '</div></td>' +
          '</tr>'
        );
      })
      .join('');

    const card1Sub = jenjang === 'sd' ? 'Kemajuan Belajar' : jenjang === 'mapel' ? 'Prestasi Mapel' : 'Prestasi Siswa';
    const card2Sub = jenjang === 'sd' ? 'Kebiasaan &amp; Kesehatan' : jenjang === 'mapel' ? 'Keaktifan &amp; Tugas' : 'Catatan Sikap';
    const card3Sub = jenjang === 'sd' ? 'Perlu Pendampingan' : jenjang === 'mapel' ? 'Pendampingan Remidi' : 'Pembinaan / BK';
    const pendingFollowUps = jurnalList.filter(function (j) { return j.status_tindak_lanjut !== 'Selesai'; });

    container.innerHTML =
      '<section aria-label="Jurnal Kelas dan Buku Penghubung">' +
      '<div class="ed-top-grid">' +
      '<div class="ed-col-left">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Catat Jurnal</h2></div>' +
      '<form id="form-quick-jurnal" class="sky-hero" style="gap:10px;">' +
      '<div class="jurnal-chips-row">' +
      activeChips.map(function (c) {
        return '<button type="button" class="jurnal-chip ' + (formKat === c ? 'is-active' : '') + '" data-jurnal-chip="' + U.esc(c) + '">' + U.esc(c) + '</button>';
      }).join('') +
      '</div>' +
      '<div id="jurnal-siswa-mount"></div>' +
      '<input type="text" id="inp-jurnal-note" class="input" placeholder="Tulis 1 kalimat catatan sesuai kategori di atas..." required>' +
      '<div style="display:flex;justify-content:flex-start;">' +
      '<button type="submit" id="btn-jurnal-save" class="btn btn-primary" style="min-height:32px;padding:0 18px;">Simpan Jurnal</button>' +
      '</div>' +
      '</form>' +
      '</div>' +

      '<div class="ed-col-right">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Ringkasan Catatan</h2></div>' +
      '<div class="pastel-trio">' +
      '<div class="pastel-card mint"><div><p class="pastel-val tabular-nums">' + prestCount + ' Entri</p><p class="pastel-sub">' + card1Sub + '</p></div>' +
      '<div class="pastel-foot"><span class="white-sq"><i data-lucide="star"></i></span><span class="pastel-tag">Apresiasi</span></div></div>' +
      '<div class="pastel-card lavender"><div><p class="pastel-val tabular-nums">' + sikapCount + ' Entri</p><p class="pastel-sub">' + card2Sub + '</p></div>' +
      '<div class="pastel-foot"><span class="white-sq"><i data-lucide="heart"></i></span><span class="pastel-tag">Positif</span></div></div>' +
      '<div class="pastel-card cream"><div><p class="pastel-val tabular-nums">' + bkCount + ' Entri</p><p class="pastel-sub">' + card3Sub + '</p></div>' +
      '<div class="pastel-foot"><span class="white-sq"><i data-lucide="flag"></i></span><span class="pastel-tag">' + pendingFollowUps.length + ' Aktif</span></div></div>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-bottom-grid">' +
      '<div>' +
      '<div class="ed-table-toolbar">' +
      '<h2 class="ed-sec-title">Riwayat Jurnal Terbaru</h2>' +
      '<div class="ed-toolbar-actions">' +
      '<input type="search" id="inp-jurnal-search" class="ed-search-input" value="' + U.esc(searchQuery) + '" placeholder="Cari catatan siswa...">' +
      '<button type="button" id="btn-jurnal-pdf" class="btn btn-sm">Cetak PDF</button>' +
      '<button type="button" id="btn-jurnal-csv" class="btn btn-sm">Unduh CSV</button>' +
      '</div>' +
      '</div>' +
      '<div class="ed-table-scroll">' +
      '<table class="ed-table ed-table-responsive">' +
      '<thead><tr><th>Siswa</th><th>Catatan</th><th>Tindak Lanjut</th><th>Waktu</th><th>Aksi</th></tr></thead>' +
      '<tbody>' + (rowsHtml || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">Belum ada catatan yang cocok.</td></tr>') + '</tbody>' +
      '</table></div>' +
      '</div>' +

      '<div class="dark-action-card">' +
      '<div class="stack-sm">' +
      '<h3>Koordinasi BK &amp; Wali Murid</h3>' +
      '<p>' + (pendingFollowUps.length > 0
        ? (pendingFollowUps.length + ' catatan pembinaan/pendampingan berstatus aktif (' + U.esc(pendingFollowUps[0].nama_siswa) + ': ' + U.esc(pendingFollowUps[0].judul) + ').')
        : 'Seluruh tindak lanjut jurnal kelas sudah berstatus Selesai. Siap disalin untuk laporan berkala.') + '</p>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
      '<button type="button" id="btn-jurnal-copy-rekap" class="btn btn-sky">Salin Ringkasan BK/WA</button>' +
      (pendingFollowUps[0]
        ? '<button type="button" id="btn-jurnal-print-surat" class="btn" style="background:var(--dark-card-sub);border-color:var(--dark-card-border);color:#FFFFFF;">Surat Koordinasi</button>'
        : '') +
      '</div>' +
      '</div>' +
      '</div>' +
      '</section>';

    UI.refreshIcons(container);

    UI.mountCustomSelect(container.querySelector('#jurnal-siswa-mount'), {
      id: 'jurnal-siswa-sel',
      label: 'Pilih Siswa',
      value: formSiswaId,
      searchable: true,
      options: activeSiswa.map(function (s) {
        return { value: s.id_siswa, label: s.nama_lengkap + ' \u2022 Kelas ' + settings.nama_kelas };
      }),
      onChange: function (v) { formSiswaId = v; }
    });

    container.querySelectorAll('[data-jurnal-chip]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        formKat = btn.getAttribute('data-jurnal-chip');
        render(container, data, settings);
      });
    });

    container.querySelector('#form-quick-jurnal').addEventListener('submit', async function (e) {
      e.preventDefault();
      const note = container.querySelector('#inp-jurnal-note').value.trim();
      const stu = activeSiswa.find(function (s) { return s.id_siswa === formSiswaId; }) || activeSiswa[0];
      if (!note || !stu) return;
      await AWK.API.request('saveJurnal', {
        tanggal: U.todayISO(),
        id_siswa: stu.id_siswa,
        nama_siswa: stu.nama_lengkap,
        kategori: formKat,
        judul: note,
        catatan: note,
        tindak_lanjut: /prestasi|kemajuan|kebiasaan|keaktifan/i.test(formKat) ? 'Apresiasi & kabarkan ke orang tua' : 'Pendampingan & koordinasi wali murid',
        status_tindak_lanjut: /prestasi|kemajuan|kebiasaan|keaktifan/i.test(formKat) ? 'Selesai' : 'Diproses'
      });
      UI.showToast('Catatan jurnal untuk ' + stu.nama_lengkap + ' disimpan.', 'success');
    });

    container.querySelector('#inp-jurnal-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      render(container, data, settings);
      const el = container.querySelector('#inp-jurnal-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });

    container.querySelectorAll('[data-cycle-jurnal]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const id = btn.getAttribute('data-cycle-jurnal');
        const entry = jurnalList.find(function (j) { return j.id_jurnal === id; });
        if (!entry) return;
        const nextSt = STATUS_LIST[(STATUS_LIST.indexOf(entry.status_tindak_lanjut || 'Menunggu') + 1) % STATUS_LIST.length];
        await AWK.API.request('updateJurnalStatus', { id_jurnal: id, status_tindak_lanjut: nextSt });
        UI.showToast('Status diubah ke ' + nextSt + '.', 'success');
      });
    });

    container.querySelectorAll('[data-detail-jurnal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-detail-jurnal');
        const entry = jurnalList.find(function (j) { return j.id_jurnal === id; });
        const stu = entry ? activeSiswa.find(function (s) { return s.id_siswa === entry.id_siswa; }) : null;
        if (entry) openJurnalDetailModal(entry, stu, settings, jenjang);
      });
    });

    function printRekapJurnal() {
      const rows = jurnalList.map(function (j, idx) {
        return '<tr><td>' + (idx + 1) + '</td><td>' + U.esc(j.tanggal) + '</td><td>' + U.esc(j.nama_siswa) + '</td><td>' + U.esc(j.kategori) + '</td><td>' + U.esc(j.judul) + '</td><td>' + U.esc(j.status_tindak_lanjut || 'Menunggu') + '</td></tr>';
      }).join('');
      UI.openPrintWindow({
        title: 'Laporan Jurnal Kelas, Pembinaan & BK',
        subtitle: 'Kelas ' + settings.nama_kelas,
        settings: settings,
        bodyHtml: '<table><thead><tr><th>No</th><th>Tanggal</th><th>Siswa</th><th>Kategori</th><th>Catatan</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table>'
      });
    }

    container.querySelector('#btn-jurnal-pdf').addEventListener('click', printRekapJurnal);
    container.querySelector('#btn-jurnal-csv').addEventListener('click', function () {
      const headers = ['Tanggal', 'Nama Siswa', 'Kategori', 'Judul Catatan', 'Detail', 'Tindak Lanjut', 'Status'];
      const rows = jurnalList.map(function (j) {
        return [j.tanggal, j.nama_siswa, j.kategori, j.judul, j.catatan || '', j.tindak_lanjut || '', j.status_tindak_lanjut || 'Menunggu'];
      });
      UI.exportCSV('jurnal-kelas-' + settings.nama_kelas + '.csv', headers, rows);
    });
    container.querySelector('#btn-jurnal-copy-rekap').addEventListener('click', function () {
      const targetList = pendingFollowUps.length > 0 ? pendingFollowUps : jurnalList.slice(0, 5);
      const lines = targetList.map(function (j, idx) {
        return (idx + 1) + '. ' + j.nama_siswa + ' [' + j.kategori + ']: ' + j.judul + ' (Status: ' + (j.status_tindak_lanjut || 'Menunggu') + ')';
      });
      const text = 'Rekap Jurnal & Tindak Lanjut Kelas ' + settings.nama_kelas + ':\n' + (lines.join('\n') || 'Belum ada catatan.');
      UI.copyToClipboard(text, 'Ringkasan jurnal kelas disalin ke papan klip.');
    });
    const suratBtn = container.querySelector('#btn-jurnal-print-surat');
    if (suratBtn && pendingFollowUps[0]) {
      suratBtn.addEventListener('click', function () {
        const entry = pendingFollowUps[0];
        const stu = activeSiswa.find(function (s) { return s.id_siswa === entry.id_siswa; });
        printSuratPanggilan(entry, stu, settings);
      });
    }
  }

  AWK.Views = AWK.Views || {};
  AWK.Views.jurnal = {
    title: 'Jurnal Kelas',
    render: render,
    unmount: function () {}
  };
})(window);
