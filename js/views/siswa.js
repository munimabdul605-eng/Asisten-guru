/**
 * View Modul 5: Data Siswa & Kartu QR (07 Data Siswa & Kartu QR)
 * Pencarian induk, pratinjau langsung Kartu QR SVG, Unduh PNG 680x420, Cetak Kartu, Impor CSV.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  let searchQuery = '';
  let statusFilter = 'Aktif'; // 'Aktif' | 'Semua'
  let previewSiswaId = '';

  function drawQrCardOnCanvas(canvas, siswa, settings) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#181A1F';
    ctx.fillRect(0, 0, W, 94);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(String(settings.nama_sekolah || 'SEKOLAH DASAR').slice(0, 38), 26, 26);
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('KARTU PRESENSI QR SISWA | KELAS ' + String(settings.nama_kelas || '').toUpperCase(), 26, 58);

    ctx.strokeStyle = '#DCE7F7';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    const qrBoxX = 28;
    const qrBoxY = 126;
    const qrSize = 236;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(qrBoxX, qrBoxY, qrSize, qrSize);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(qrBoxX, qrBoxY, qrSize, qrSize);

    // Render QR dengan teknik latar transparan colorLight rgba(0,0,0,0)
    if (typeof root.qrcode === 'function') {
      const qr = root.qrcode(0, 'M');
      qr.addData(siswa.qr_token || siswa.id_siswa);
      qr.make();
      const count = qr.getModuleCount();
      const pad = 16;
      const cell = (qrSize - pad * 2) / count;
      ctx.fillStyle = '#111317';
      ctx.imageSmoothingEnabled = false;
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(Math.floor(qrBoxX + pad + c * cell), Math.floor(qrBoxY + pad + r * cell), Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
      ctx.imageSmoothingEnabled = true;
    }

    const tx = 290;
    ctx.fillStyle = '#64748B';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('NAMA LENGKAP SISWA', tx, 134);

    ctx.fillStyle = '#111317';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(String(siswa.nama_lengkap || '').slice(0, 26), tx, 154);

    ctx.fillStyle = '#64748B';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('NIS / KELAS', tx, 212);

    ctx.fillStyle = '#111317';
    ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((siswa.nis || '-') + '  |  Kelas ' + (settings.nama_kelas || '-'), tx, 232);

    ctx.fillStyle = '#64748B';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('TOKEN QR PRESENSI', tx, 274);

    ctx.fillStyle = '#1E40AF';
    ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(siswa.qr_token || siswa.id_siswa || '-', tx, 294);

    ctx.fillStyle = '#64748B';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('WALI / ORANG TUA', tx, 332);

    ctx.fillStyle = '#111317';
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((siswa.nama_ortu || '-') + ' (' + (siswa.no_wa_ortu || '-') + ')', tx, 352);
  }

  function downloadQrPng(siswa, settings) {
    const canvas = document.createElement('canvas');
    canvas.width = 680;
    canvas.height = 420;
    drawQrCardOnCanvas(canvas, siswa, settings);
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kartu-qr-' + (siswa.nis || siswa.id_siswa) + '.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    UI.showToast('Kartu QR PNG ' + siswa.nama_lengkap + ' diunduh.', 'success');
  }

  function printSingleQrCard(siswa, settings) {
    const canvas = document.createElement('canvas');
    canvas.width = 680;
    canvas.height = 420;
    drawQrCardOnCanvas(canvas, siswa, settings);
    UI.openPrintWindow({
      title: 'Kartu QR Presensi Siswa',
      subtitle: siswa.nama_lengkap + ' (NIS ' + (siswa.nis || '-') + ')',
      settings: settings,
      bodyHtml: '<div style="text-align:center;margin:24px 0;"><img src="' + canvas.toDataURL('image/png') + '" style="max-width:460px;width:100%;border-radius:12px;" alt="Kartu QR"></div>'
    });
  }

  function openSiswaFormModal(existingSiswa, settings) {
    const isEdit = Boolean(existingSiswa);
    const s = existingSiswa || { id_siswa: '', nis: '', nama_lengkap: '', jenis_kelamin: 'L', nama_ortu: '', no_wa_ortu: '', qr_token: '', status: 'Aktif' };
    const bodyHtml =
      '<form id="form-siswa" class="form-grid cols-2">' +
      '<div class="field"><label class="field-label" for="inp-s-nis">NIS</label><input type="text" id="inp-s-nis" class="input" value="' + U.esc(s.nis) + '" required></div>' +
      '<div class="field"><label class="field-label" for="inp-s-jk">Jenis Kelamin</label><select id="inp-s-jk" class="input"><option value="L"' + (s.jenis_kelamin === 'L' ? ' selected' : '') + '>Laki-laki (L)</option><option value="P"' + (s.jenis_kelamin === 'P' ? ' selected' : '') + '>Perempuan (P)</option></select></div>' +
      '<div class="field" style="grid-column:1 / -1;"><label class="field-label" for="inp-s-nama">Nama Lengkap Siswa</label><input type="text" id="inp-s-nama" class="input" value="' + U.esc(s.nama_lengkap) + '" required></div>' +
      '<div class="field"><label class="field-label" for="inp-s-ortu">Orang Tua / Wali</label><input type="text" id="inp-s-ortu" class="input" value="' + U.esc(s.nama_ortu) + '"></div>' +
      '<div class="field"><label class="field-label" for="inp-s-wa">No. WhatsApp Ortu</label><input type="tel" id="inp-s-wa" class="input" value="' + U.esc(s.no_wa_ortu) + '"></div>' +
      '<div class="field"><label class="field-label" for="inp-s-st">Status</label><select id="inp-s-st" class="input"><option value="Aktif"' + (s.status === 'Aktif' ? ' selected' : '') + '>Aktif</option><option value="Nonaktif"' + (s.status === 'Nonaktif' ? ' selected' : '') + '>Nonaktif</option></select></div>' +
      '<div class="field"><label class="field-label" for="inp-s-tok">Token QR</label><input type="text" id="inp-s-tok" class="input" value="' + U.esc(s.qr_token) + '" placeholder="Otomatis jika kosong"></div>' +
      '</form>';

    UI.openModal({
      title: isEdit ? ('Edit Siswa: ' + s.nama_lengkap) : 'Tambah Siswa Baru',
      subtitle: 'Kelas ' + settings.nama_kelas + ' | Biodata & nomor WhatsApp wali murid.',
      size: 'lg',
      bodyHtml: bodyHtml,
      footerHtml:
        (isEdit ? '<button type="button" id="btn-del-siswa" class="btn btn-danger">Hapus</button>' : '') +
        '<button type="button" class="btn btn-soft" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-save-siswa" class="btn btn-primary">Simpan</button>',
      onMount: function (dialog, close) {
        const delBtn = dialog.querySelector('#btn-del-siswa');
        if (delBtn) {
          delBtn.addEventListener('click', async function () {
            close(true);
            const ok = await UI.confirmDialog({
              title: 'Hapus Data Siswa?',
              subtitle: s.nama_lengkap + ' (NIS ' + (s.nis || '-') + ')',
              message: 'Data induk, leger nilai, dan checklist berkas untuk siswa ini akan ikut dihapus.',
              confirmLabel: 'Ya, Hapus Siswa',
              danger: true
            });
            if (!ok) return;
            await AWK.API.request('deleteSiswa', { id_siswa: s.id_siswa });
            UI.showToast('Siswa dihapus.', 'success');
          });
        }
        dialog.querySelector('#btn-save-siswa').addEventListener('click', async function () {
          const nama = dialog.querySelector('#inp-s-nama').value.trim();
          if (!nama) { UI.showToast('Nama siswa wajib diisi.', 'warn'); return; }
          await AWK.API.request('saveSiswa', {
            id_siswa: s.id_siswa,
            nis: dialog.querySelector('#inp-s-nis').value.trim(),
            nama_lengkap: nama,
            jenis_kelamin: dialog.querySelector('#inp-s-jk').value,
            nama_ortu: dialog.querySelector('#inp-s-ortu').value.trim(),
            no_wa_ortu: dialog.querySelector('#inp-s-wa').value.trim(),
            status: dialog.querySelector('#inp-s-st').value,
            qr_token: dialog.querySelector('#inp-s-tok').value.trim()
          });
      UI.showToast(isEdit ? 'Data siswa diperbarui.' : 'Siswa baru ditambahkan.', 'success');
          close();
        });
      }
    });
  }

  function openImportSiswaModal(settings) {
    const bodyHtml =
      '<div class="stack-md">' +
      '<p class="field-hint">Tempel daftar siswa dari Excel/CSV dengan urutan kolom: <strong>NIS, Nama Lengkap, L/P, Nama Ortu, No. WA Ortu</strong> (satu siswa per baris).</p>' +
      '<textarea id="ta-import-siswa" class="textarea" rows="5" placeholder="5111, Lutfi Hakim Pratama, L, Bapak Hakim, 081234567890&#10;5112, Nadira Putri Aulia, P, Ibu Aulia, 081298765432"></textarea>' +
      '</div>';

    UI.openModal({
      title: 'Impor Massal Data Siswa (CSV / Excel)',
      subtitle: 'Kelas ' + settings.nama_kelas + ' \u2022 Otomatis membuat Token QR & baris Leger Nilai',
      bodyHtml: bodyHtml,
      footerHtml:
        '<button type="button" class="btn btn-soft" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-run-siswa-import" class="btn btn-primary">Proses &amp; Tambah Siswa</button>',
      onMount: function (dialog, close) {
        dialog.querySelector('#btn-run-siswa-import').addEventListener('click', async function () {
          const raw = dialog.querySelector('#ta-import-siswa').value.trim();
          if (!raw) {
            UI.showToast('Tempel data siswa terlebih dahulu.', 'warn');
            return;
          }
          const lines = raw.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
          let count = 0;
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (i === 0 && /nama|nis|kelamin|ortu/i.test(line)) continue;
            const delim = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
            const cols = line.split(delim).map(function (c) { return c.trim().replace(/^"|"$/g, ''); });
            if (cols.length < 2) continue;
            const nis = cols[0];
            const nama = cols[1];
            if (!nama) continue;
            const jk = String(cols[2] || 'L').toUpperCase().startsWith('P') ? 'P' : 'L';
            const ortu = cols[3] || '';
            const wa = cols[4] || '';
            await AWK.API.request('saveSiswa', {
              nis: nis,
              nama_lengkap: nama,
              jenis_kelamin: jk,
              nama_ortu: ortu,
              no_wa_ortu: wa,
              status: 'Aktif'
            });
            count++;
          }
          if (count === 0) {
            UI.showToast('Format baris tidak dikenali. Gunakan format: NIS, Nama Lengkap, L/P, Ortu, WA', 'warn');
            return;
          }
          UI.showToast(count + ' siswa berhasil diimpor ke Kelas ' + settings.nama_kelas + '.', 'success');
          close();
        });
      }
    });
  }

  function render(container, data, settings) {
    const allSiswa = data.siswa || [];
    const activeSiswa = allSiswa.filter(function (s) { return s.status !== 'Nonaktif'; });
    const countL = activeSiswa.filter(function (s) { return s.jenis_kelamin !== 'P'; }).length;
    const countP = activeSiswa.length - countL;
    const waOk = activeSiswa.filter(function (s) { return Boolean(U.normalizeWa(s.no_wa_ortu)); }).length;
    const waMissing = activeSiswa.length - waOk;

    const q = searchQuery.trim().toLowerCase();
    const listPool = statusFilter === 'Aktif' ? activeSiswa : allSiswa;
    const visibleSiswa = q
      ? listPool.filter(function (s) {
          return String(s.nama_lengkap).toLowerCase().includes(q) || String(s.nis || '').toLowerCase().includes(q) || String(s.no_wa_ortu || '').toLowerCase().includes(q);
        })
      : listPool;

    const previewStu = allSiswa.find(function (s) { return s.id_siswa === previewSiswaId; }) || activeSiswa[0] || allSiswa[0];

    const rowsHtml = visibleSiswa.map(function (s, idx) {
      return (
        '<tr class="is-hoverable">' +
        '<td data-label="Nama &amp; NISN"><div class="ed-row-main"><span class="dark-sq">' + String(idx + 1).padStart(2, '0') + '</span>' +
        '<div><p class="ed-row-title">' + U.esc(s.nama_lengkap) + '</p><p class="ed-row-meta">NIS ' + U.esc(s.nis || '-') + '</p></div></div></td>' +
        '<td data-label="Orang Tua / WA"><div><p style="font-weight:600;">' + U.esc(s.nama_ortu || '-') + '</p><p class="ed-row-meta">' + U.esc(s.no_wa_ortu || '-') + '</p></div></td>' +
        '<td data-label="Status QR"><span style="color:var(--mint-fg);font-weight:700;font-size:0.75rem;">QR Siap</span></td>' +
        '<td data-label="Aksi"><div class="cell-actions">' +
        '<button type="button" class="btn btn-sm btn-sky" data-prev-qr="' + U.esc(s.id_siswa) + '" style="color:var(--sky-cta-fg);">Kartu QR</button>' +
        '<button type="button" class="btn btn-sm btn-soft" data-edit-stu="' + U.esc(s.id_siswa) + '">Edit</button>' +
        '</div></td>' +
        '</tr>'
      );
    }).join('');

    container.innerHTML =
      '<section aria-label="Data Siswa dan Kartu QR">' +
      '<div class="ed-top-grid">' +
      '<div class="ed-col-left">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Ringkasan Induk Siswa</h2></div>' +
      '<div class="sky-hero" style="gap:10px;">' +
      '<div class="sky-hero-head">' +
      '<div><p class="hero-big-num tabular-nums">' + activeSiswa.length + ' Siswa Aktif</p>' +
      '<p class="hero-sub">Kelas ' + U.esc(settings.nama_kelas) + ' &bull; ' + countL + ' Laki-laki &bull; ' + countP + ' Perempuan</p></div>' +
      '<button type="button" id="btn-siswa-add" class="hero-dark-pill">+ Tambah Siswa</button>' +
      '</div>' +
      '<input type="search" id="inp-siswa-search" class="input" value="' + U.esc(searchQuery) + '" placeholder="Cari nama siswa, NIS, atau nomor WA orang tua...">' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '<button type="button" id="btn-siswa-export-csv" class="btn btn-sm">Ekspor CSV / Excel</button>' +
      '<button type="button" id="btn-siswa-print-all" class="btn btn-sm btn-sky" style="color:var(--sky-cta-fg);">Cetak Semua Kartu QR</button>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-col-right">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Kelengkapan Data</h2></div>' +
      '<div class="pastel-trio">' +
      '<div class="pastel-card mint"><div><p class="pastel-val tabular-nums">' + activeSiswa.length + ' / ' + activeSiswa.length + '</p><p class="pastel-sub">Kartu QR Siap</p></div>' +
      '<div class="pastel-foot"><span class="white-sq" style="font-size:0.7rem;font-weight:800;">QR</span><span class="pastel-tag">100%</span></div></div>' +
      '<div class="pastel-card lavender"><div><p class="pastel-val tabular-nums">' + waOk + ' Kontak</p><p class="pastel-sub">Nomor WA Ortu</p></div>' +
      '<div class="pastel-foot"><span class="white-sq" style="font-size:0.7rem;font-weight:800;">WA</span><span class="pastel-tag">' + (waMissing > 0 ? (waMissing + ' Belum') : 'Lengkap') + '</span></div></div>' +
      '<div class="pastel-card cream"><div><p class="pastel-val tabular-nums">' + activeSiswa.length + ' Induk</p><p class="pastel-sub">Berkas &amp; Token</p></div>' +
      '<div class="pastel-foot"><span class="white-sq" style="font-size:0.7rem;font-weight:800;">ID</span><span class="pastel-tag">Siap</span></div></div>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-bottom-grid">' +
      '<div>' +
      '<div class="ed-table-toolbar">' +
      '<h2 class="ed-sec-title">Daftar Induk Kelas ' + U.esc(settings.nama_kelas) + '</h2>' +
      '<div class="ed-toolbar-actions">' +
      '<button type="button" id="btn-siswa-import-csv" class="btn btn-sm btn-sky">Impor CSV Siswa</button>' +
      '<button type="button" class="btn btn-sm ' + (statusFilter === 'Aktif' ? 'btn-primary' : '') + '" data-st-filt="Aktif">Aktif (' + activeSiswa.length + ')</button>' +
      '<button type="button" class="btn btn-sm ' + (statusFilter === 'Semua' ? 'btn-primary' : '') + '" data-st-filt="Semua">Semua (' + allSiswa.length + ')</button>' +
      '</div>' +
      '</div>' +
      '<div class="ed-table-scroll"><table class="ed-table ed-table-responsive">' +
      '<thead><tr><th>Nama &amp; NIS</th><th>Orang Tua / WA</th><th>Status QR</th><th>Aksi</th></tr></thead>' +
      '<tbody>' + (rowsHtml || '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:18px;">Tidak ada data siswa.</td></tr>') + '</tbody>' +
      '</table></div>' +
      '</div>' +

      '<div class="dark-action-card">' +
      '<h3>Pratinjau Kartu QR Siswa</h3>' +
      (previewStu
        ? '<div class="qr-preview-sheet">' +
          '<div class="qr-preview-top">' +
          '<div style="min-width:0;">' +
          '<p class="qr-preview-school">' + U.esc(settings.nama_sekolah) + '</p>' +
          '<p class="qr-preview-name">' + U.esc(previewStu.nama_lengkap) + '</p>' +
          '<p class="qr-preview-meta">NIS: ' + U.esc(previewStu.nis || '-') + '</p>' +
          '<p class="qr-preview-meta">Wali: ' + U.esc(previewStu.nama_ortu || '-') + '</p>' +
          '<span class="qr-preview-id">' + U.esc(previewStu.qr_token) + '</span>' +
          '</div>' +
          '<div class="qr-svg-wrap">' + UI.buildQrSvg(previewStu.qr_token, 3) + '</div>' +
          '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" id="btn-qr-dl-png" class="btn btn-sky" style="flex:1 1 120px;">Unduh PNG</button>' +
          '<button type="button" id="btn-qr-print-one" class="btn" style="flex:1 1 120px;background:var(--dark-card-sub);border-color:var(--dark-card-border);color:#FFFFFF;">Cetak Kartu</button>' +
          '</div>'
        : '<p>Pilih siswa untuk melihat Kartu QR.</p>') +
      '</div>' +
      '</div>' +
      '</section>';

    UI.refreshIcons(container);

    container.querySelector('#inp-siswa-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      render(container, data, settings);
      const el = container.querySelector('#inp-siswa-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });

    container.querySelector('#btn-siswa-add').addEventListener('click', function () {
      openSiswaFormModal(null, settings);
    });

    container.querySelector('#btn-siswa-import-csv').addEventListener('click', function () {
      openImportSiswaModal(settings);
    });

    container.querySelectorAll('[data-st-filt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        statusFilter = btn.getAttribute('data-st-filt');
        render(container, data, settings);
      });
    });

    container.querySelectorAll('[data-prev-qr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        previewSiswaId = btn.getAttribute('data-prev-qr');
        render(container, data, settings);
      });
    });

    container.querySelectorAll('[data-edit-stu]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-edit-stu');
        const found = allSiswa.find(function (s) { return s.id_siswa === sid; });
        if (found) openSiswaFormModal(found, settings);
      });
    });

    if (previewStu) {
      container.querySelector('#btn-qr-dl-png').addEventListener('click', function () {
        downloadQrPng(previewStu, settings);
      });
      container.querySelector('#btn-qr-print-one').addEventListener('click', function () {
        printSingleQrCard(previewStu, settings);
      });
    }

    container.querySelector('#btn-siswa-export-csv').addEventListener('click', function () {
      const headers = ['NIS', 'Nama Lengkap', 'L/P', 'Orang Tua', 'WhatsApp', 'Token QR', 'Status'];
      const rows = allSiswa.map(function (s) {
        return [s.nis || '-', s.nama_lengkap, s.jenis_kelamin, s.nama_ortu || '-', s.no_wa_ortu || '-', s.qr_token, s.status];
      });
      UI.exportCSV('induk-siswa-' + settings.nama_kelas + '.csv', headers, rows);
    });

    container.querySelector('#btn-siswa-print-all').addEventListener('click', function () {
      const cardsHtml = activeSiswa.map(function (s) {
        const c = document.createElement('canvas');
        c.width = 680;
        c.height = 420;
        drawQrCardOnCanvas(c, s, settings);
        return '<div style="display:inline-block;width:47%;margin:6px;vertical-align:top;"><img src="' + c.toDataURL('image/png') + '" style="width:100%;border-radius:8px;border:1px solid #CBD5E1;"></div>';
      }).join('');
      UI.openPrintWindow({
        title: 'Cetak Semua Kartu QR Siswa (' + activeSiswa.length + ' Siswa)',
        subtitle: 'Kelas ' + settings.nama_kelas,
        settings: settings,
        bodyHtml: cardsHtml
      });
    });
  }

  AWK.Views = AWK.Views || {};
  AWK.Views.siswa = {
    title: 'Data Siswa & Kartu QR',
    render: render,
    unmount: function () {}
  };
})(window);
