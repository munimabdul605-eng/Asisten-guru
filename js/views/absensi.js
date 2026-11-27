/**
 * View Modul 1: Presensi 1-Klik & WA (03 Presensi & WA + Modal-01 Scan Kamera QR)
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  const HTML5_QRCODE_CDN = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';

  let activeMode = 'Harian'; // 'Harian' | 'Mingguan' | 'Bulanan'
  let selectedDate = U.todayISO();
  let selectedSession = 'Harian'; // 'Harian' | 'Jam 1-2' | 'Jam 3-4' | 'Jam 5-6'
  let searchQuery = '';
  let selectedWaSiswaId = '';
  let beepEnabled = true;
  let qrScannerInstance = null;
  let lastScanInfo = null;

  function loadHtml5QrScript() {
    if (root.Html5Qrcode) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      const existing = document.querySelector('script[data-html5-qrcode="1"]');
      if (existing) {
        existing.addEventListener('load', function () { resolve(); });
        existing.addEventListener('error', function () { reject(new Error('Gagal memuat pemindai QR.')); });
        return;
      }
      const s = document.createElement('script');
      s.src = HTML5_QRCODE_CDN;
      s.async = true;
      s.setAttribute('data-html5-qrcode', '1');
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Gagal mengunduh pustaka kamera QR.')); };
      document.body.appendChild(s);
    });
  }

  async function stopQrScanner() {
    if (qrScannerInstance) {
      try { await qrScannerInstance.stop(); } catch (e) {}
      try { qrScannerInstance.clear(); } catch (e2) {}
      qrScannerInstance = null;
    }
  }

  function buildAbsenceWaMessage(siswa, record, settings) {
    const jenjang = AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'sd';
    const cfg = U.getJenjangConfig(jenjang);
    const senderRole = jenjang === 'mapel'
      ? 'guru mapel ' + (settings.nama_mapel || 'Matematika') + ' kelas ' + settings.nama_kelas
      : cfg.roleTitle.toLowerCase() + ' ' + settings.nama_kelas;
    const tglLabel = U.formatDateId((record && record.tanggal) || selectedDate);
    if (!record || record.status === 'Hadir') {
      return (
        'Assalamualaikum/Selamat pagi Bapak/Ibu ' + (siswa.nama_ortu || 'Orang Tua/Wali') +
        ', ananda ' + siswa.nama_lengkap + ' (Kelas ' + settings.nama_kelas + ') telah hadir di sekolah pada ' +
        tglLabel + ' pukul ' + ((record && record.waktu) || '07:15') + ' WIB. (' + settings.nama_wali_kelas + ')'
      );
    }
    const reasonText = record.catatan ? ' (' + record.catatan + ')' : '';
    return (
      'Assalamualaikum Bapak/Ibu wali dari ' + siswa.nama_lengkap + ', ananda pada ' + tglLabel +
      ' tercatat ' + record.status + reasonText + '. Mohon konfirmasinya. Terima kasih. (' + senderRole + ', ' + settings.nama_wali_kelas + ')'
    );
  }

  function openManualModal(targetDate) {
    const dateVal = targetDate || selectedDate || U.todayISO();
    const data = AWK.Store.getData();
    const activeSiswa = U.getActiveSiswa(data);
    if (activeSiswa.length === 0) {
      UI.showToast('Belum ada siswa aktif untuk diabsen.', 'warn');
      return;
    }

    const existingMap = {};
    (data.presensi || [])
      .filter(function (p) { return p.tanggal === dateVal && ((p.sesi || 'Harian') === selectedSession); })
      .forEach(function (p) { existingMap[p.id_siswa] = p; });

    const rowsHtml = activeSiswa
      .map(function (s, idx) {
        const rec = existingMap[s.id_siswa];
        const st = rec ? rec.status : 'Hadir';
        const note = rec ? (rec.catatan || '') : '';
        return (
          '<tr data-manual-row="' + U.esc(s.id_siswa) + '">' +
          '<td class="tabular-nums">' + String(idx + 1).padStart(2, '0') + '</td>' +
          '<td><strong>' + U.esc(s.nama_lengkap) + '</strong></td>' +
          '<td><select class="input" data-manual-status="' + U.esc(s.id_siswa) + '" style="min-height:32px;padding:4px 8px;">' +
          ['Hadir', 'Sakit', 'Izin', 'Alpa'].map(function (opt) {
            return '<option value="' + opt + '"' + (st === opt ? ' selected' : '') + '>' + opt + '</option>';
          }).join('') +
          '</select></td>' +
          '<td><input type="text" class="input" data-manual-note="' + U.esc(s.id_siswa) + '" value="' + U.esc(note) + '" placeholder="Alasan / Ket..." style="min-height:32px;padding:4px 8px;"></td>' +
          '</tr>'
        );
      })
      .join('');

    UI.openModal({
      title: 'Absensi Manual Massal (' + selectedSession + ')',
      subtitle: 'Tanggal ' + U.formatDateShort(dateVal) + ' | Tandai seluruh siswa sekaligus.',
      size: 'lg',
      bodyHtml:
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">' +
        '<span class="field-hint">' + activeSiswa.length + ' siswa aktif</span>' +
        '<button type="button" id="btn-m-all-hadir" class="btn btn-sm btn-soft">Set Semua Hadir</button>' +
        '</div>' +
        '<div class="ed-table-scroll"><table class="ed-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>' +
        rowsHtml + '</tbody></table></div>',
      footerHtml:
        '<button type="button" class="btn" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-save-manual-batch" class="btn btn-primary">Simpan Absensi</button>',
      onMount: function (dialog, close) {
        dialog.querySelector('#btn-m-all-hadir').addEventListener('click', function () {
          dialog.querySelectorAll('[data-manual-status]').forEach(function (sel) { sel.value = 'Hadir'; });
        });
        dialog.querySelector('#btn-save-manual-batch').addEventListener('click', async function () {
          const entries = activeSiswa.map(function (s) {
            return {
              id_siswa: s.id_siswa,
              nama_siswa: s.nama_lengkap,
              status: dialog.querySelector('[data-manual-status="' + s.id_siswa + '"]').value,
              catatan: dialog.querySelector('[data-manual-note="' + s.id_siswa + '"]').value.trim(),
              metode: 'Manual'
            };
          });
          await AWK.API.request('batchPresensi', { tanggal: dateVal, sesi: selectedSession, entries: entries });
          UI.showToast('Absensi ' + entries.length + ' siswa (' + selectedSession + ') disimpan.', 'success');
          close();
        });
      }
    });
  }

  /**
   * Modal-01: Scan Kamera QR (Presensi)
   */
  function openScanQrModal(settings) {
    const data = AWK.Store.getData();
    const activeSiswa = U.getActiveSiswa(data);
    const todayRecs = (data.presensi || []).filter(function (p) {
      return p.tanggal === selectedDate && ((p.sesi || 'Harian') === selectedSession);
    });
    const hadirNow = todayRecs.filter(function (p) { return p.status === 'Hadir'; }).length;
    const sampleStudent = activeSiswa[0] || { id_siswa: 'SD-001', nis: '5101', nama_lengkap: 'Siswa Sampel', qr_token: 'QR-5A-5101' };

    function renderDetectionHtml(info) {
      if (!info) {
        return (
          '<div class="det-card-mint">' +
          '<span class="det-card-check"><i data-lucide="check" aria-hidden="true"></i></span>' +
          '<div style="min-width:0;">' +
          '<p style="font-size:0.84rem;font-weight:800;color:var(--text-primary);">' + U.esc(sampleStudent.nama_lengkap) + '</p>' +
          '<p style="font-size:0.72rem;font-weight:600;color:var(--mint-fg);">Siap dipindai (' + U.esc(sampleStudent.qr_token) + ')</p>' +
          '</div></div>'
        );
      }
      return (
        '<div class="det-card-mint">' +
        '<span class="det-card-check"><i data-lucide="check" aria-hidden="true"></i></span>' +
        '<div style="min-width:0;">' +
        '<p style="font-size:0.84rem;font-weight:800;color:var(--text-primary);">' + U.esc(info.nama) + '</p>' +
        '<p style="font-size:0.72rem;font-weight:600;color:var(--mint-fg);">NIS ' + U.esc(info.nis) + ' &bull; Hadir otomatis ' + U.esc(info.waktu) + ' WIB</p>' +
        '</div></div>'
      );
    }

    const bodyHtml =
      '<div class="stack-md">' +
      '<div class="qr-cam-viewfinder">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:8px;">' +
      '<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;background:#1E2430;font-size:0.72rem;font-weight:600;">' +
      '<span style="width:6px;height:6px;border-radius:50%;background:#22C55E;"></span><span id="qr-cam-state-lbl">Kamera Siap</span></span>' +
      '<span id="qr-cam-counter" style="padding:4px 12px;border-radius:999px;background:#1E2430;font-size:0.72rem;font-weight:700;color:#FFFFFF;">' + hadirNow + ' / ' + activeSiswa.length + ' Hadir</span>' +
      '</div>' +
      '<div id="qr-reader-mount" class="qr-cam-live-wrap"></div>' +
      '<div id="qr-target-placeholder" class="qr-cam-target">' +
      '<div style="width:88px;height:88px;background:#FFFFFF;border-radius:10px;padding:6px;color:#111317;">' + UI.buildQrSvg(sampleStudent.qr_token, 3) + '</div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;">' +
      '<button type="button" id="btn-qr-start-cam" class="btn btn-sm btn-sky">Aktifkan Kamera</button>' +
      '<button type="button" id="btn-qr-sim-scan" class="btn btn-sm" style="background:#1E2430;border-color:#334155;color:#E2E8F0;">Simulasi Scan Cepat</button>' +
      '</div>' +
      '<p style="font-size:0.72rem;color:#94A3B8;margin-top:4px;">Arahkan kartu QR siswa ke dalam bingkai</p>' +
      '</div>' +

      '<div id="qr-detection-slot">' + renderDetectionHtml(lastScanInfo) + '</div>' +

      '<div class="setting-row-box">' +
      '<span style="font-size:0.78rem;font-weight:700;color:var(--text-primary);">Bunyi Beep &amp; Otomatis Lanjut</span>' +
      '<button type="button" id="btn-qr-beep-toggle" class="btn btn-sm ' + (beepEnabled ? 'btn-primary' : 'btn-soft') + '">' + (beepEnabled ? 'Aktif' : 'Senyap') + '</button>' +
      '</div>' +
      '</div>';

    UI.openModal({
      title: 'Scan Kartu QR Siswa',
      subtitle: 'Kelas ' + settings.nama_kelas + ' \u2022 ' + U.formatDateId(selectedDate),
      bodyHtml: bodyHtml,
      footerHtml:
        '<button type="button" id="btn-qr-open-manual" class="btn btn-soft">Absen Manual</button>' +
        '<button type="button" id="btn-qr-finish" class="btn btn-primary">Selesai Scan (' + hadirNow + '/' + activeSiswa.length + ')</button>',
      onClose: function () {
        stopQrScanner();
      },
      onMount: function (dialog, close) {
        const detSlot = dialog.querySelector('#qr-detection-slot');
        const cntPill = dialog.querySelector('#qr-cam-counter');
        const finBtn = dialog.querySelector('#btn-qr-finish');
        const stateLbl = dialog.querySelector('#qr-cam-state-lbl');

        async function processToken(rawToken, methodLabel) {
          try {
            const res = await AWK.API.request('recordPresensi', {
              qr_token: rawToken,
              tanggal: selectedDate,
              sesi: selectedSession,
              metode: methodLabel || 'QR',
              status: 'Hadir'
            });
            if (beepEnabled) UI.playBeep('success');
            const stu = res.data.siswa;
            lastScanInfo = { nama: stu.nama_lengkap, nis: stu.nis || '-', waktu: res.data.record.waktu.slice(0, 5) };
            detSlot.innerHTML = renderDetectionHtml(lastScanInfo);
            UI.refreshIcons(detSlot);
            const curHadir = (AWK.Store.getData().presensi || []).filter(function (p) {
              return p.tanggal === selectedDate && ((p.sesi || 'Harian') === selectedSession) && p.status === 'Hadir';
            }).length;
            cntPill.textContent = curHadir + ' / ' + activeSiswa.length + ' Hadir';
            finBtn.textContent = 'Selesai Scan (' + curHadir + '/' + activeSiswa.length + ')';
            UI.showToast(stu.nama_lengkap + ' tercatat Hadir.', 'success');
          } catch (err) {
            if (beepEnabled) UI.playBeep('error');
            UI.showToast(err.message || 'QR tidak dikenali.', 'error');
          }
        }

        dialog.querySelector('#btn-qr-start-cam').addEventListener('click', async function () {
          try {
            stateLbl.textContent = 'Menghubungkan...';
            await loadHtml5QrScript();
            dialog.querySelector('#qr-target-placeholder').hidden = true;
            qrScannerInstance = new root.Html5Qrcode('qr-reader-mount');
            await qrScannerInstance.start(
              { facingMode: 'environment' },
              { fps: 10, qrbox: 180 },
              function (decoded) { processToken(decoded, 'QR'); },
              function () {}
            );
            stateLbl.textContent = 'Kamera Aktif';
          } catch (err) {
            stateLbl.textContent = 'Kamera Tidak Tersedia';
            dialog.querySelector('#qr-target-placeholder').hidden = false;
            UI.showToast(err.message || 'Kamera tidak dapat diakses; gunakan Simulasi Scan Cepat.', 'warn');
          }
        });

        let simIdx = 0;
        dialog.querySelector('#btn-qr-sim-scan').addEventListener('click', function () {
          const livePresensi = (AWK.Store.getData().presensi || []).filter(function (p) {
            return p.tanggal === selectedDate && ((p.sesi || 'Harian') === selectedSession);
          });
          const nextUnscanned = activeSiswa.find(function (s) {
            const rec = livePresensi.find(function (p) { return p.id_siswa === s.id_siswa; });
            return !rec || rec.status !== 'Hadir';
          });
          const target = nextUnscanned || activeSiswa[simIdx % activeSiswa.length];
          simIdx++;
          if (target) processToken(target.qr_token, 'QR');
        });

        dialog.querySelector('#btn-qr-beep-toggle').addEventListener('click', function (e) {
          beepEnabled = !beepEnabled;
          e.currentTarget.textContent = beepEnabled ? 'Aktif' : 'Senyap';
          e.currentTarget.className = 'btn btn-sm ' + (beepEnabled ? 'btn-primary' : 'btn-soft');
        });

        dialog.querySelector('#btn-qr-open-manual').addEventListener('click', function () {
          stopQrScanner();
          close(true);
          openManualModal(selectedDate);
        });

        finBtn.addEventListener('click', function () {
          stopQrScanner();
          close();
        });
      }
    });
  }

  function openReasonModal(siswa, record) {
    const current = (record && record.catatan) || '';
    UI.openModal({
      title: 'Keterangan ' + ((record && record.status) || 'Absensi') + ': ' + siswa.nama_lengkap,
      subtitle: 'Tambahkan alasan singkat (misal: Demam, Izin acara keluarga).',
      bodyHtml:
        '<div class="field"><label class="field-label" for="inp-abs-reason">Alasan / Keterangan</label>' +
        '<input type="text" id="inp-abs-reason" class="input" value="' + U.esc(current) + '" placeholder="Misal: Demam / Izin ortu">' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-save-abs-reason" class="btn btn-primary">Simpan Keterangan</button>',
      onMount: function (dialog, close) {
        dialog.querySelector('#btn-save-abs-reason').addEventListener('click', async function () {
          const note = dialog.querySelector('#inp-abs-reason').value.trim();
          await AWK.API.request('recordPresensi', {
            id_siswa: siswa.id_siswa,
            tanggal: selectedDate,
            sesi: selectedSession,
            status: (record && record.status) || 'Sakit',
            metode: 'Manual',
            catatan: note
          });
          UI.showToast('Keterangan presensi disimpan.', 'success');
          close();
        });
      }
    });
  }

  function render(container, data, settings) {
    const activeSiswa = U.getActiveSiswa(data);
    const dayRecords = (data.presensi || []).filter(function (p) {
      return p.tanggal === selectedDate && ((p.sesi || 'Harian') === selectedSession);
    });
    const recMap = {};
    dayRecords.forEach(function (r) { recMap[r.id_siswa] = r; });

    let hadirCount = 0;
    const sakitList = [];
    const izinList = [];
    const alpaList = [];
    activeSiswa.forEach(function (s) {
      const r = recMap[s.id_siswa];
      if (!r) return;
      if (r.status === 'Hadir') hadirCount++;
      else if (r.status === 'Sakit') sakitList.push(s.nama_lengkap.split(' ')[0]);
      else if (r.status === 'Izin') izinList.push(s.nama_lengkap.split(' ')[0]);
      else if (r.status === 'Alpa') alpaList.push(s.nama_lengkap.split(' ')[0]);
    });

    // Trend sparkline
    const dates = Array.from(new Set((data.presensi || []).map(function (p) { return p.tanggal; }))).sort().slice(-6);
    const sparkPoints = dates.map(function (tgl) {
      const recs = (data.presensi || []).filter(function (p) {
        return p.tanggal === tgl && ((p.sesi || 'Harian') === 'Harian');
      });
      const h = recs.filter(function (p) { return p.status === 'Hadir'; }).length;
      const tot = Math.max(activeSiswa.length, recs.length, 1);
      const parts = tgl.split('-');
      return { label: parts[2] + '/' + parts[1], val: Math.round((h / tot) * 100) };
    });

    const q = searchQuery.trim().toLowerCase();
    const filteredSiswa = q
      ? activeSiswa.filter(function (s) {
          return String(s.nama_lengkap).toLowerCase().includes(q) || String(s.nis || '').toLowerCase().includes(q);
        })
      : activeSiswa;

    // Pick WA preview student (selected or first non-Hadir or first student)
    const waStudent =
      activeSiswa.find(function (s) { return s.id_siswa === selectedWaSiswaId; }) ||
      activeSiswa.find(function (s) { return recMap[s.id_siswa] && recMap[s.id_siswa].status !== 'Hadir'; }) ||
      activeSiswa[0];
    const waRecord = waStudent ? recMap[waStudent.id_siswa] : null;
    const waPreviewMsg = waStudent ? buildAbsenceWaMessage(waStudent, waRecord, settings) : 'Pilih siswa untuk menyusun pesan WhatsApp orang tua.';
    const waUrl = waStudent ? U.buildWaUrl(waStudent.no_wa_ortu, waPreviewMsg) : '#';

    const ym = selectedDate.slice(0, 7);
    const endD = U.parseDateWIB(selectedDate);
    const startD = new Date(endD.getTime() - 6 * 24 * 3600 * 1000);
    const weekFrom =
      startD.getUTCFullYear() +
      '-' +
      String(startD.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(startD.getUTCDate()).padStart(2, '0');

    const tableSubtitle =
      activeMode === 'Harian'
        ? ('Presensi Kelas ' + U.esc(settings.nama_kelas) + ' \u2022 ' + U.esc(selectedSession))
        : activeMode === 'Mingguan'
          ? ('Rekap 7 Hari (' + U.esc(U.formatDateShort(weekFrom)) + ' - ' + U.esc(U.formatDateShort(selectedDate)) + ')')
          : ('Rekap Bulanan (' + U.esc(U.formatMonthLabel(ym)) + ')');

    const listContentHtml = activeMode === 'Harian'
      ? (function () {
          const rows = filteredSiswa.map(function (s, idx) {
            const rec = recMap[s.id_siswa];
            const st = rec ? rec.status : '-';
            const stShort = st === 'Hadir' ? 'H' : st === 'Sakit' ? 'S' : st === 'Izin' ? 'I' : st === 'Alpa' ? 'A' : '';
            const jamKetText = st === 'Hadir'
              ? ((rec && rec.waktu ? rec.waktu.slice(0, 5) : '07:15') + ' WIB \u2022 ' + ((rec && rec.metode) || 'Manual'))
              : st === '-'
                ? 'Belum tercatat'
                : (st + ': ' + ((rec && rec.catatan) ? rec.catatan : (st === 'Sakit' ? 'Demam' : '+ Isi alasan')));
            return (
              '<tr class="is-hoverable">' +
              '<td data-label="Nama Siswa"><div class="ed-row-main"><span class="dark-sq">' + String(idx + 1).padStart(2, '0') + '</span>' +
              '<div><p class="ed-row-title">' + U.esc(s.nama_lengkap) + '</p><p class="ed-row-meta">WA: ' + U.esc(s.no_wa_ortu || '-') + '</p></div></div></td>' +
              '<td data-label="Status H/S/I/A"><div class="st-group">' +
              ['Hadir', 'Sakit', 'Izin', 'Alpa'].map(function (opt) {
                const code = opt.charAt(0);
                const actCls = stShort === code ? (' is-' + opt.toLowerCase()) : '';
                return '<button type="button" class="st-btn' + actCls + '" data-abs-id="' + U.esc(s.id_siswa) + '" data-abs-st="' + opt + '" aria-pressed="' + (stShort === code ? 'true' : 'false') + '" title="' + opt + '">' + code + '</button>';
              }).join('') +
              '</div></td>' +
              '<td data-label="Jam / Keterangan">' +
              (st !== 'Hadir' && st !== '-'
                ? '<button type="button" class="btn btn-sm btn-soft" data-edit-reason="' + U.esc(s.id_siswa) + '">' + U.esc(jamKetText) + '</button>'
                : '<span class="tabular-nums" style="color:var(--text-muted);font-size:0.75rem;">' + U.esc(jamKetText) + '</span>') +
              '</td>' +
              '<td data-label="Kabar Ortu"><button type="button" class="btn btn-sm ' + (st !== 'Hadir' && st !== '-' ? 'btn-wa' : 'btn-soft') + '" data-pick-wa="' + U.esc(s.id_siswa) + '">WA Ortu</button></td>' +
              '</tr>'
            );
          }).join('');
          return (
            '<div class="ed-table-scroll">' +
            '<table class="ed-table ed-table-responsive">' +
            '<thead><tr><th>Nama Siswa</th><th>Status H/S/I/A</th><th>Jam / Keterangan</th><th>Kabar Ortu</th></tr></thead>' +
            '<tbody>' + (rows || '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:18px;">Tidak ada siswa yang cocok.</td></tr>') + '</tbody>' +
            '</table></div>'
          );
        })()
      : (function () {
          const summaryOpts = activeMode === 'Bulanan'
            ? { month: ym, sesi: selectedSession }
            : { fromDate: weekFrom, toDate: selectedDate, sesi: selectedSession };
          const rows = filteredSiswa.map(function (s, idx) {
            const sum = U.calcAttendanceSummary(s.id_siswa, data.presensi, summaryOpts);
            return (
              '<tr class="is-hoverable">' +
              '<td data-label="Nama Siswa"><div class="ed-row-main"><span class="dark-sq">' + String(idx + 1).padStart(2, '0') + '</span><div><p class="ed-row-title">' + U.esc(s.nama_lengkap) + '</p></div></div></td>' +
              '<td data-label="Hadir" class="tabular-nums"><strong>' + sum.H + '</strong></td>' +
              '<td data-label="Sakit" class="tabular-nums">' + sum.S + '</td>' +
              '<td data-label="Izin" class="tabular-nums">' + sum.I + '</td>' +
              '<td data-label="Alpa" class="tabular-nums" style="' + (sum.A > 0 ? 'color:var(--remidi-fg);font-weight:700;' : '') + '">' + sum.A + '</td>' +
              '<td data-label="% Hadir" class="tabular-nums"><span class="badge ' + (sum.persen >= 90 ? 'badge-hadir' : 'badge-sakit') + '">' + sum.persen + '%</span></td>' +
              '</tr>'
            );
          }).join('');
          return (
            '<div class="ed-table-scroll">' +
            '<table class="ed-table ed-table-responsive">' +
            '<thead><tr><th>Nama Siswa</th><th>Hadir</th><th>Sakit</th><th>Izin</th><th>Alpa</th><th>% Hadir</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table></div>'
          );
        })();

    container.innerHTML =
      '<section aria-label="Presensi Harian dan WhatsApp">' +
      '<div class="ed-top-grid">' +
      '<div class="ed-col-left">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Grafik Kehadiran</h2></div>' +
      '<div class="sky-hero">' +
      '<div class="sky-hero-head">' +
      '<div>' +
      '<p class="hero-big-num tabular-nums">' + hadirCount + ' / ' + activeSiswa.length + ' Hadir</p>' +
      '<p class="hero-sub">' + U.esc(U.formatDateId(selectedDate)) + '</p>' +
      '</div>' +
      '<button type="button" id="btn-abs-hadirkan-semua" class="hero-dark-pill">Hadirkan Semua</button>' +
      '</div>' +
      '<div class="spark-box">' +
      UI.renderSparklineSvg(sparkPoints, {
        minVal: 50,
        maxVal: 100,
        tooltipText: 'Hadir \u2022 ' + hadirCount + '/' + activeSiswa.length,
        ariaLabel: 'Grafik kehadiran harian'
      }) +
      '</div>' +
      '<div class="tf-row">' +
      ['Harian', 'Mingguan', 'Bulanan'].map(function (m) {
        return '<button type="button" class="tf-btn ' + (activeMode === m ? 'is-active' : '') + '" data-abs-mode="' + m + '">' + m.toUpperCase() + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-col-right">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Rekap S / I / A</h2></div>' +
      '<div class="pastel-trio">' +
      '<div class="pastel-card lavender"><div><p class="pastel-val tabular-nums">' + sakitList.length + ' Siswa</p><p class="pastel-sub">Sakit (S)</p></div>' +
      '<div class="pastel-foot"><span class="white-sq">S</span><span class="pastel-tag">' + U.esc(sakitList[0] || 'Aman') + '</span></div></div>' +
      '<div class="pastel-card mint"><div><p class="pastel-val tabular-nums">' + izinList.length + ' Siswa</p><p class="pastel-sub">Izin (I)</p></div>' +
      '<div class="pastel-foot"><span class="white-sq">I</span><span class="pastel-tag">' + U.esc(izinList[0] || 'Aman') + '</span></div></div>' +
      '<div class="pastel-card cream"><div><p class="pastel-val tabular-nums">' + alpaList.length + ' Siswa</p><p class="pastel-sub">Alpha (A)</p></div>' +
      '<div class="pastel-foot"><span class="white-sq">A</span><span class="pastel-tag">' + U.esc(alpaList[0] || 'Aman') + '</span></div></div>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-bottom-grid">' +
      '<div>' +
      '<div class="ed-table-toolbar">' +
      '<h2 class="ed-sec-title">' + tableSubtitle + '</h2>' +
      '<div class="ed-toolbar-actions">' +
      '<input type="date" id="inp-abs-date" class="input-date-sm" value="' + U.esc(selectedDate) + '" aria-label="Pilih tanggal presensi">' +
      '<button type="button" id="btn-abs-session" class="btn btn-sm btn-sky">' + U.esc(selectedSession) + ' &#9662;</button>' +
      '<input type="search" id="inp-abs-search" class="ed-search-input" value="' + U.esc(searchQuery) + '" placeholder="Cari siswa...">' +
      '<button type="button" id="btn-abs-scan-qr" class="btn btn-sm">Scan QR Siswa</button>' +
      '<button type="button" id="btn-abs-pdf" class="btn btn-sm">Ekspor PDF</button>' +
      '</div>' +
      '</div>' +
      listContentHtml +
      '</div>' +

      '<div class="dark-action-card">' +
      '<div class="stack-sm">' +
      '<h3>Kirim Kabar ke WhatsApp Ortu</h3>' +
      '<p>&ldquo;' + U.esc(waPreviewMsg) + '&rdquo;</p>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
      '<a href="' + U.esc(waUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-sky">Kirim WA Sekarang</a>' +
      '<button type="button" id="btn-abs-copy-wa" class="btn" style="background:var(--dark-card-sub);border-color:var(--dark-card-border);color:#FFFFFF;">Salin Pesan</button>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</section>';

    UI.refreshIcons(container);

    container.querySelectorAll('[data-abs-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeMode = btn.getAttribute('data-abs-mode');
        render(container, data, settings);
      });
    });

    container.querySelector('#inp-abs-date').addEventListener('change', function (e) {
      selectedDate = e.target.value || U.todayISO();
      render(container, data, settings);
    });

    const sessions = ['Harian', 'Jam 1-2', 'Jam 3-4', 'Jam 5-6'];
    container.querySelector('#btn-abs-session').addEventListener('click', function () {
      const next = sessions[(sessions.indexOf(selectedSession) + 1) % sessions.length];
      selectedSession = next;
      UI.showToast('Sesi presensi: ' + next, 'info');
      render(container, data, settings);
    });

    container.querySelector('#inp-abs-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      render(container, data, settings);
      const el = container.querySelector('#inp-abs-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });

    container.querySelector('#btn-abs-hadirkan-semua').addEventListener('click', async function () {
      const entries = activeSiswa.map(function (s) {
        return { id_siswa: s.id_siswa, nama_siswa: s.nama_lengkap, status: 'Hadir', metode: 'Manual', catatan: '' };
      });
      await AWK.API.request('batchPresensi', { tanggal: selectedDate, sesi: selectedSession, entries: entries });
      UI.playBeep('success');
      UI.showToast('Seluruh ' + entries.length + ' siswa (' + selectedSession + ') ditandai Hadir.', 'success');
    });

    container.querySelector('#btn-abs-scan-qr').addEventListener('click', function () {
      openScanQrModal(settings);
    });

    container.querySelector('#btn-abs-pdf').addEventListener('click', function () {
      const bodyRows = activeSiswa.map(function (s, idx) {
        const sum = U.calcAttendanceSummary(s.id_siswa, data.presensi, { month: selectedDate.slice(0, 7) });
        const rec = recMap[s.id_siswa];
        return (
          '<tr><td>' + (idx + 1) + '</td><td>' + U.esc(s.nama_lengkap) + '</td><td>' +
          U.esc(rec ? rec.status : '-') + '</td><td>' + sum.H + ' / ' + sum.S + ' / ' + sum.I + ' / ' + sum.A + '</td><td>' + sum.persen + '%</td></tr>'
        );
      }).join('');
      UI.openPrintWindow({
        title: 'Daftar Presensi & Rekap Kehadiran (' + selectedSession + ')',
        subtitle: 'Tanggal ' + U.formatDateId(selectedDate),
        settings: settings,
        bodyHtml: '<table><thead><tr><th>No</th><th>Nama Siswa</th><th>Status</th><th>H / S / I / A</th><th>% Hadir</th></tr></thead><tbody>' + bodyRows + '</tbody></table>'
      });
    });

    container.querySelectorAll('[data-abs-id]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const sid = btn.getAttribute('data-abs-id');
        const nextSt = btn.getAttribute('data-abs-st');
        const oldRec = recMap[sid];
        await AWK.API.request('recordPresensi', {
          id_siswa: sid,
          tanggal: selectedDate,
          sesi: selectedSession,
          status: nextSt,
          metode: 'Manual',
          catatan: nextSt === 'Hadir' ? '' : ((oldRec && oldRec.catatan) || (nextSt === 'Sakit' ? 'Demam' : nextSt === 'Izin' ? 'Izin ortu' : 'Tanpa keterangan'))
        });
        selectedWaSiswaId = sid;
        UI.showToast('Status ' + nextSt + ' diperbarui.', 'success');
      });
    });

    container.querySelectorAll('[data-edit-reason]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-edit-reason');
        const stu = activeSiswa.find(function (s) { return s.id_siswa === sid; });
        if (stu) openReasonModal(stu, recMap[sid]);
      });
    });

    container.querySelectorAll('[data-pick-wa]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedWaSiswaId = btn.getAttribute('data-pick-wa');
        render(container, data, settings);
      });
    });

    container.querySelector('#btn-abs-copy-wa').addEventListener('click', function () {
      UI.copyToClipboard(waPreviewMsg, 'Pesan WA orang tua disalin.');
    });
  }

  AWK.Views = AWK.Views || {};
  AWK.Views.absensi = {
    title: 'Presensi & WA',
    render: render,
    unmount: function () { stopQrScanner(); }
  };
})(window);
