/**
 * View Modul 1: Presensi Kelas & WA Orang Tua
 * Mendukung Pemindai Kartu QR (html5-qrcode + Web Audio API + Anti-Duplikat Harian),
 * Absensi Manual Massal, Otomatis Bersih Harian, Bersihkan Log Harian,
 * Sapaan WA Ortu Sopan Anti-Duplikasi, dan 3 Rentang Rekap (Harian, Bulanan, Semesteran).
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  const HTML5_QRCODE_CDN = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';

  let selectedDate = U.todayISO();
  let selectedSession = 'Harian';
  let activeMode = 'Harian'; // 'Harian' | 'Bulanan' | 'Semesteran'
  let searchQuery = '';
  let selectedWaSiswaId = '';
  let beepEnabled = true;
  let qrScannerInstance = null;
  const scannedDailyKeys = new Set();

  function loadHtml5QrScript() {
    return new Promise(function (resolve, reject) {
      if (root.Html5Qrcode) {
        resolve();
        return;
      }
      const existing = document.querySelector('script[data-html5-qrcode="1"]');
      if (existing) {
        existing.addEventListener('load', function () { resolve(); });
        existing.addEventListener('error', function () { reject(new Error('Gagal memuat html5-qrcode.')); });
        return;
      }
      const s = document.createElement('script');
      s.src = HTML5_QRCODE_CDN;
      s.async = true;
      s.setAttribute('data-html5-qrcode', '1');
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Koneksi CDN html5-qrcode gagal.')); };
      document.head.appendChild(s);
    });
  }

  async function stopQrScanner() {
    if (qrScannerInstance) {
      try { await qrScannerInstance.stop(); } catch (e) {}
      try { qrScannerInstance.clear(); } catch (e2) {}
      qrScannerInstance = null;
    }
  }

  // =========================================================================
  // FORMAT PESAN WHATSAPP ORANG TUA (ANTI-SAPAAN GANDA)
  // =========================================================================
  function buildAbsenceWaMessage(siswa, record, settings) {
    const jenjang = AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'sd';
    const cfg = U.getJenjangConfig(jenjang);
    const senderRole = jenjang === 'mapel'
      ? 'Guru Mapel ' + (settings.nama_mapel || 'Matematika') + ' Kelas ' + settings.nama_kelas
      : cfg.roleTitle + ' ' + settings.nama_kelas;
    const tglLabel = U.formatDateId((record && record.tanggal) || selectedDate);
    const sapaanOrtu = U.cleanParentSalutation ? U.cleanParentSalutation(siswa.nama_ortu) : ('Bapak/Ibu ' + (siswa.nama_ortu || 'Orang Tua/Wali'));

    if (!record || record.status === 'Hadir') {
      return (
        'Assalamualaikum/Selamat pagi, ' + sapaanOrtu + ' dari ananda ' + siswa.nama_lengkap +
        ' (Kelas ' + settings.nama_kelas + '). Ananda telah hadir di sekolah pada hari ' +
        tglLabel + ' pukul ' + ((record && record.waktu) || '07:15') + ' WIB. Terima kasih. (' + settings.nama_wali_kelas + ', ' + senderRole + ')'
      );
    }

    const reasonText = record.catatan ? ' (' + record.catatan + ')' : '';
    return (
      'Assalamualaikum, ' + sapaanOrtu + ' dari ananda ' + siswa.nama_lengkap +
      ' (Kelas ' + settings.nama_kelas + '). Pada ' + tglLabel +
      ' ananda tercatat ' + record.status + reasonText +
      '. Mohon konfirmasinya apabila ananda sedang berhalangan hadir. Terima kasih atas perhatiannya. (' + settings.nama_wali_kelas + ', ' + senderRole + ')'
    );
  }

  // =========================================================================
  // MODAL ABSENSI MANUAL MASSAL DENGAN TOGGLE STATUS & KETERANGAN DINAMIS
  // =========================================================================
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
        const isNotHadir = st !== 'Hadir';
        return (
          '<tr data-manual-row="' + U.esc(s.id_siswa) + '">' +
          '<td class="tabular-nums" style="text-align:center;">' + String(idx + 1).padStart(2, '0') + '</td>' +
          '<td><strong>' + U.esc(s.nama_lengkap) + '</strong><br><span style="font-size:0.72rem;color:var(--text-muted);">NIS: ' + U.esc(s.nis || '-') + '</span></td>' +
          '<td><select class="input" data-manual-status="' + U.esc(s.id_siswa) + '" style="min-height:34px;padding:4px 8px;font-weight:700;">' +
          ['Hadir', 'Sakit', 'Izin', 'Alpa'].map(function (opt) {
            return '<option value="' + opt + '"' + (st === opt ? ' selected' : '') + '>' + opt + '</option>';
          }).join('') +
          '</select></td>' +
          '<td><input type="text" class="input" data-manual-note="' + U.esc(s.id_siswa) + '" value="' + U.esc(note) + '" placeholder="Keterangan / alasan..." style="min-height:34px;padding:4px 8px;' + (isNotHadir ? 'border-color:var(--accent-amber-border);background:var(--cream-bg);' : '') + '"></td>' +
          '</tr>'
        );
      })
      .join('');

    UI.openModal({
      title: 'Absensi Manual Massal (' + selectedSession + ')',
      subtitle: 'Tanggal ' + U.formatDateShort(dateVal) + ' | Tandai seluruh siswa sekaligus.',
      widthClass: 'modal-lg',
      bodyHtml:
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap;">' +
        '<span class="field-hint">' + activeSiswa.length + ' siswa aktif</span>' +
        '<div style="display:flex;gap:6px;">' +
        '<button type="button" id="btn-m-all-hadir" class="btn btn-sm btn-sky"><i data-lucide="check"></i> Tandai Semua Hadir</button>' +
        '</div>' +
        '</div>' +
        '<div class="ed-table-scroll" style="max-height:380px;overflow-y:auto;">' +
        '<table class="ed-table ed-table-responsive">' +
        '<thead><tr><th>No</th><th>Nama Siswa</th><th>Status Kehadiran</th><th>Keterangan</th></tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table></div>',
      footerHtml:
        '<button type="button" class="btn btn-soft" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-save-manual-batch" class="btn btn-primary"><i data-lucide="save"></i> Simpan Absensi Massal</button>',
      onMount: function (dialog, close) {
        dialog.querySelectorAll('[data-manual-status]').forEach(function (sel) {
          sel.addEventListener('change', function () {
            const sid = sel.getAttribute('data-manual-status');
            const noteInp = dialog.querySelector('[data-manual-note="' + sid + '"]');
            if (noteInp) {
              const val = sel.value;
              if (val !== 'Hadir') {
                noteInp.style.borderColor = 'var(--accent-amber-border)';
                noteInp.style.backgroundColor = 'var(--cream-bg)';
                if (!noteInp.value) noteInp.placeholder = 'Wajib isi alasan ' + val.toLowerCase() + '...';
                noteInp.focus();
              } else {
                noteInp.style.borderColor = '';
                noteInp.style.backgroundColor = '';
                noteInp.placeholder = 'Keterangan / alasan...';
              }
            }
          });
        });

        dialog.querySelector('#btn-m-all-hadir').addEventListener('click', function () {
          dialog.querySelectorAll('[data-manual-status]').forEach(function (sel) {
            sel.value = 'Hadir';
            const sid = sel.getAttribute('data-manual-status');
            const noteInp = dialog.querySelector('[data-manual-note="' + sid + '"]');
            if (noteInp) {
              noteInp.style.borderColor = '';
              noteInp.style.backgroundColor = '';
            }
          });
          UI.playBeep('success');
          UI.showToast('Semua siswa diset Hadir.', 'info');
        });

        dialog.querySelector('#btn-save-manual-batch').addEventListener('click', async function () {
          const entries = activeSiswa.map(function (s) {
            const st = dialog.querySelector('[data-manual-status="' + s.id_siswa + '"]').value;
            const note = dialog.querySelector('[data-manual-note="' + s.id_siswa + '"]').value.trim();
            return {
              id_siswa: s.id_siswa,
              nama_siswa: s.nama_lengkap,
              status: st,
              catatan: note,
              metode: 'Manual'
            };
          });

          await AWK.API.request('batchPresensi', { tanggal: dateVal, sesi: selectedSession, entries: entries });
          UI.playBeep('success');
          UI.showToast('Absensi ' + entries.length + ' siswa (' + selectedSession + ') disimpan.', 'success');
          close();
        });
      }
    });
  }

  // =========================================================================
  // PEMINDAI KARTU QR SISWA (html5-qrcode + AUDIO FEEDBACK + ANTI-DUPLIKAT)
  // =========================================================================
  function openScanQrModal(settings) {
    const data = AWK.Store.getData();
    const activeSiswa = U.getActiveSiswa(data);
    const dayRecords = (data.presensi || []).filter(function (p) {
      return p.tanggal === selectedDate && ((p.sesi || 'Harian') === selectedSession);
    });
    const hadirNow = dayRecords.filter(function (p) { return p.status === 'Hadir'; }).length;
    let lastScanInfo = null;

    function renderDetectionHtml(info) {
      if (!info) {
        return (
          '<div style="text-align:center;padding:12px;color:var(--text-muted);font-size:0.75rem;">' +
          'Arahkan kartu QR siswa ke kamera atau klik Simulasi Scan Cepat.' +
          '</div>'
        );
      }
      return (
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-radius:12px;background:var(--mint-bg);border:1px solid var(--mint-border);">' +
        '<div><p style="font-size:0.86rem;font-weight:800;color:var(--mint-fg);margin:0;">' + U.esc(info.nama) + '</p>' +
        '<p style="font-size:0.72rem;color:var(--mint-fg);margin:2px 0 0;">NIS ' + U.esc(info.nis) + ' &bull; Tercatat Pukul ' + U.esc(info.waktu) + ' WIB</p></div>' +
        '<span class="badge" style="background:#FFFFFF;color:var(--mint-fg);font-size:0.72rem;font-weight:800;">Hadir</span>' +
        '</div>'
      );
    }

    const bodyHtml =
      '<div class="stack-md">' +
      '<div class="qr-cam-viewfinder">' +
      '<div class="qr-cam-header">' +
      '<div style="display:flex;align-items:center;gap:6px;">' +
      '<span style="width:7px;height:7px;border-radius:50%;background:#22C55E;"></span><span id="qr-cam-state-lbl" style="font-size:0.75rem;font-weight:700;color:#F8FAFC;">Siap Scan</span>' +
      '</div>' +
      '<span id="qr-cam-counter" style="padding:4px 12px;border-radius:999px;background:#1E2430;color:#F8FAFC;font-size:0.75rem;font-weight:800;">' + hadirNow + ' / ' + activeSiswa.length + ' Hadir</span>' +
      '</div>' +
      '<div id="qr-reader-mount" class="qr-cam-live-wrap"></div>' +
      '<div id="qr-target-placeholder" class="qr-cam-target">' +
      '<div style="width:88px;height:88px;background:#FFFFFF;border-radius:10px;padding:6px;color:#09090B;display:flex;align-items:center;justify-content:center;margin-bottom:10px;">' +
      UI.buildQrSvg((activeSiswa[0] && activeSiswa[0].qr_token) || 'DEMO-TOKEN', 3) +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">' +
      '<button type="button" id="btn-qr-start-cam" class="btn btn-sm btn-sky"><i data-lucide="camera"></i> Aktifkan Kamera</button>' +
      '<button type="button" id="btn-qr-sim-scan" class="btn btn-sm" style="background:#1E2430;border:1px solid #374151;color:#FFFFFF;"><i data-lucide="scan-line"></i> Simulasi Scan</button>' +
      '</div>' +
      '<p style="font-size:0.72rem;color:#94A3B8;margin-top:6px;">Arahkan kartu QR siswa atau gunakan tombol simulasi.</p>' +
      '</div>' +
      '</div>' +

      '<div id="qr-detection-slot">' + renderDetectionHtml(lastScanInfo) + '</div>' +

      '<div class="setting-row-box" style="background:var(--bg-soft);">' +
      '<div>' +
      '<p style="font-size:0.8rem;font-weight:700;color:var(--text-primary);margin:0;">Audio Feedback Web Audio &amp; Getar</p>' +
      '<p style="font-size:0.72rem;color:var(--text-muted);margin:2px 0 0;">Nada sukses 880Hz / gagal 220Hz + Anti-Duplikat Harian</p>' +
      '</div>' +
      '<button type="button" id="btn-qr-beep-toggle" class="btn btn-sm ' + (beepEnabled ? 'btn-primary' : 'btn-soft') + '">' + (beepEnabled ? 'Audio Aktif' : 'Senyap') + '</button>' +
      '</div>' +
      '</div>';

    UI.openModal({
      title: 'Scan Kartu QR Siswa',
      subtitle: 'Kelas ' + settings.nama_kelas + ' \u2022 ' + U.formatDateId(selectedDate),
      widthClass: 'modal-lg',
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
          const matchedStu = activeSiswa.find(function (s) {
            return s.qr_token === rawToken || s.id_siswa === rawToken || s.nis === rawToken;
          });

          if (!matchedStu) {
            if (beepEnabled) UI.playBeep('error');
            UI.showToast('Kartu QR tidak cocok dengan daftar siswa kelas.', 'warn');
            return;
          }

          const dailyKey = selectedDate + '_' + matchedStu.id_siswa + '_' + selectedSession;
          const livePresensi = (AWK.Store.getData().presensi || []).filter(function (p) {
            return p.tanggal === selectedDate && ((p.sesi || 'Harian') === selectedSession);
          });
          const already = livePresensi.find(function (p) { return p.id_siswa === matchedStu.id_siswa; });

          if (already && already.status === 'Hadir' && scannedDailyKeys.has(dailyKey)) {
            if (beepEnabled) UI.playBeep('error');
            UI.showToast(matchedStu.nama_lengkap + ' sudah tercatat hadir hari ini.', 'info');
            return;
          }

          scannedDailyKeys.add(dailyKey);
          try {
            const res = await AWK.API.request('recordPresensi', {
              qr_token: rawToken,
              id_siswa: matchedStu.id_siswa,
              nama_siswa: matchedStu.nama_lengkap,
              tanggal: selectedDate,
              sesi: selectedSession,
              metode: methodLabel || 'QR',
              status: 'Hadir'
            });

            if (beepEnabled) UI.playBeep('success');
            const stu = res.data.siswa || matchedStu;
            const rec = res.data.record || {};
            lastScanInfo = {
              nama: stu.nama_lengkap,
              nis: stu.nis || '-',
              waktu: (rec.waktu ? rec.waktu.slice(0, 5) : U.nowTimeHMS().slice(0, 5))
            };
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
            UI.showToast(err.message || 'Gagal mencatat presensi QR.', 'error');
          }
        }

        dialog.querySelector('#btn-qr-start-cam').addEventListener('click', async function () {
          try {
            stateLbl.textContent = 'Menghubungkan kamera...';
            await loadHtml5QrScript();
            dialog.querySelector('#qr-target-placeholder').hidden = true;
            qrScannerInstance = new root.Html5Qrcode('qr-reader-mount');
            await qrScannerInstance.start(
              { facingMode: 'environment' },
              { fps: 10, qrbox: 200 },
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
          if (target) processToken(target.qr_token, 'Simulasi');
        });

        dialog.querySelector('#btn-qr-beep-toggle').addEventListener('click', function (e) {
          beepEnabled = !beepEnabled;
          e.currentTarget.textContent = beepEnabled ? 'Audio Aktif' : 'Senyap';
          e.currentTarget.className = 'btn btn-sm ' + (beepEnabled ? 'btn-primary' : 'btn-soft');
        });

        dialog.querySelector('#btn-qr-open-manual').addEventListener('click', function () {
          stopQrScanner();
          close();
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
    const curStatus = (record && record.status) || 'Izin';
    const curNote = (record && record.catatan) || '';

    UI.openModal({
      title: 'Keterangan ' + curStatus + ': ' + siswa.nama_lengkap,
      subtitle: 'Tanggal ' + U.formatDateId(selectedDate),
      bodyHtml:
        '<div class="stack-md">' +
        '<div class="field"><label class="field-label">Status</label><select id="inp-rs-st" class="input">' +
        ['Sakit', 'Izin', 'Alpa', 'Hadir'].map(function (opt) {
          return '<option value="' + opt + '"' + (curStatus === opt ? ' selected' : '') + '>' + opt + '</option>';
        }).join('') +
        '</select></div>' +
        '<div class="field"><label class="field-label">Alasan / Catatan</label><input type="text" id="inp-rs-note" class="input" value="' + U.esc(curNote) + '" placeholder="Misal: Demam tinggi, izin keperluan keluarga..."></div>' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn btn-soft" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-rs-save" class="btn btn-primary">Simpan Keterangan</button>',
      onMount: function (dialog, close) {
        dialog.querySelector('#btn-rs-save').addEventListener('click', async function () {
          const st = dialog.querySelector('#inp-rs-st').value;
          const note = dialog.querySelector('#inp-rs-note').value.trim();
          await AWK.API.request('recordPresensi', {
            id_siswa: siswa.id_siswa,
            nama_siswa: siswa.nama_lengkap,
            tanggal: selectedDate,
            sesi: selectedSession,
            status: st,
            catatan: note,
            metode: 'Manual'
          });
          UI.showToast('Keterangan presensi diperbarui.', 'success');
          close();
        });
      }
    });
  }

  // =========================================================================
  // RENDER UTAMA VIEW PRESENSI
  // =========================================================================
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
    const absentStudents = [];

    activeSiswa.forEach(function (s) {
      const r = recMap[s.id_siswa];
      if (!r) return;
      if (r.status === 'Hadir') {
        hadirCount++;
      } else if (r.status === 'Sakit') {
        sakitList.push(s);
        absentStudents.push({ siswa: s, status: 'Sakit', catatan: r.catatan || 'Sakit' });
      } else if (r.status === 'Izin') {
        izinList.push(s);
        absentStudents.push({ siswa: s, status: 'Izin', catatan: r.catatan || 'Izin' });
      } else if (r.status === 'Alpa') {
        alpaList.push(s);
        absentStudents.push({ siswa: s, status: 'Alpa', catatan: r.catatan || 'Tanpa keterangan' });
      }
    });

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

    const waStudent =
      activeSiswa.find(function (s) { return s.id_siswa === selectedWaSiswaId; }) ||
      (absentStudents[0] && absentStudents[0].siswa) ||
      activeSiswa[0];
    const waRecord = waStudent ? recMap[waStudent.id_siswa] : null;
    const waPreviewMsg = waStudent ? buildAbsenceWaMessage(waStudent, waRecord, settings) : 'Pilih siswa untuk menyusun pesan WhatsApp orang tua.';
    const waUrl = waStudent ? U.buildWaUrl(waStudent.no_wa_ortu, waPreviewMsg) : '#';

    const ym = selectedDate.slice(0, 7);
    const tableSubtitle =
      activeMode === 'Harian'
        ? ('Presensi Harian (' + U.esc(U.formatDateId(selectedDate)) + ' \u2022 ' + U.esc(selectedSession) + ')')
        : activeMode === 'Bulanan'
          ? ('Rekap Bulanan (' + U.esc(U.formatMonthLabel(ym)) + ')')
          : ('Rekap Semesteran (6 Bulan Penuh Semester ' + U.esc(settings.semester || '1') + ')');

    // 3 RENTANG REKAP: HARIAN, BULANAN, DAN SEMESTERAN (6 BULAN)
    const listContentHtml = activeMode === 'Harian'
      ? (function () {
          const rows = filteredSiswa.map(function (s, idx) {
            const rec = recMap[s.id_siswa];
            const st = rec ? rec.status : '-';
            const stShort = st === 'Hadir' ? 'H' : st === 'Sakit' ? 'S' : st === 'Izin' ? 'I' : st === 'Alpa' ? 'A' : '';
            const jamKetText = st === 'Hadir'
              ? ((rec && rec.waktu ? rec.waktu.slice(0, 5) : '07:15') + ' WIB \u2022 ' + ((rec && rec.metode) || 'Manual'))
              : st === '-'
                ? 'Belum diabsen'
                : (st + ': ' + ((rec && rec.catatan) ? rec.catatan : '+ Tambah alasan'));

            return (
              '<tr class="is-hoverable">' +
              '<td data-label="Nama Siswa"><div class="ed-row-main"><span class="dark-sq">' + String(idx + 1).padStart(2, '0') + '</span>' +
              '<div><p class="ed-row-title">' + U.esc(s.nama_lengkap) + '</p><p class="ed-row-meta">NIS: ' + U.esc(s.nis || '-') + ' &bull; WA: ' + U.esc(s.no_wa_ortu || '-') + '</p></div></div></td>' +
              '<td data-label="Status H/S/I/A"><div class="st-group">' +
              ['Hadir', 'Sakit', 'Izin', 'Alpa'].map(function (opt) {
                const code = opt.charAt(0);
                const actCls = stShort === code ? (' is-' + opt.toLowerCase()) : '';
                return '<button type="button" class="st-btn' + actCls + '" data-abs-id="' + U.esc(s.id_siswa) + '" data-abs-st="' + opt + '" aria-pressed="' + (stShort === code ? 'true' : 'false') + '" title="' + opt + '">' + code + '</button>';
              }).join('') +
              '</div></td>' +
              '<td data-label="Jam / Keterangan">' +
              (st !== 'Hadir' && st !== '-'
                ? '<button type="button" class="btn btn-sm btn-soft" data-edit-reason="' + U.esc(s.id_siswa) + '"><i data-lucide="edit-3"></i> ' + U.esc(jamKetText) + '</button>'
                : '<span class="tabular-nums" style="color:var(--text-muted);font-size:0.75rem;">' + U.esc(jamKetText) + '</span>') +
              '</td>' +
              '<td data-label="Kabar Ortu"><button type="button" class="btn btn-sm ' + (st !== 'Hadir' && st !== '-' ? 'btn-wa' : 'btn-soft') + '" data-pick-wa="' + U.esc(s.id_siswa) + '"><i data-lucide="message-circle"></i> WA Ortu</button></td>' +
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
            : { semesterMonths: 6, sesi: selectedSession };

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
            '<tbody>' + (rows || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px;">Tidak ada data.</td></tr>') + '</tbody>' +
            '</table></div>'
          );
        })();

    container.innerHTML =
      '<section aria-label="Presensi Kelas dan WhatsApp Orang Tua">' +
      '<div class="ed-top-grid">' +
      '<div class="ed-col-left">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Kehadiran Hari Ini</h2>' +
      '<div class="toolbar-actions">' +
      '<button type="button" id="btn-abs-hadirkan-semua" class="btn btn-sm btn-sky"><i data-lucide="check-check"></i> Tandai Semua Hadir</button>' +
      '</div>' +
      '</div>' +
      '<div class="sky-hero">' +
      '<div class="sky-hero-head">' +
      '<div><p class="hero-big-num tabular-nums">' + hadirCount + ' / ' + activeSiswa.length + ' Hadir</p><p class="hero-sub">' + U.esc(selectedSession) + ' &bull; ' + U.formatDateShort(selectedDate) + '</p></div>' +
      '<span class="hero-dark-pill tabular-nums">' + Math.round((hadirCount / Math.max(1, activeSiswa.length)) * 100) + '% Kehadiran</span>' +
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
      ['Harian', 'Bulanan', 'Semesteran'].map(function (m) {
        return '<button type="button" class="tf-btn ' + (activeMode === m ? 'is-active' : '') + '" data-abs-mode="' + m + '">' + m.toUpperCase() + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-col-right">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Daftar Tidak Hadir Hari Ini</h2></div>' +
      '<div class="pastel-trio">' +
      '<div class="pastel-card lavender"><div><p class="pastel-val tabular-nums">' + sakitList.length + ' Siswa</p><p class="pastel-sub">Sakit (S)</p></div>' +
      '<div class="pastel-foot"><span class="white-sq">S</span><span class="pastel-tag">' + (sakitList.length > 0 ? U.esc(sakitList[0].nama_lengkap.split(' ')[0]) : 'Nihil') + '</span></div></div>' +
      '<div class="pastel-card mint"><div><p class="pastel-val tabular-nums">' + izinList.length + ' Siswa</p><p class="pastel-sub">Izin (I)</p></div>' +
      '<div class="pastel-foot"><span class="white-sq">I</span><span class="pastel-tag">' + (izinList.length > 0 ? U.esc(izinList[0].nama_lengkap.split(' ')[0]) : 'Nihil') + '</span></div></div>' +
      '<div class="pastel-card cream"><div><p class="pastel-val tabular-nums">' + alpaList.length + ' Siswa</p><p class="pastel-sub">Alpa (A)</p></div>' +
      '<div class="pastel-foot"><span class="white-sq">A</span><span class="pastel-tag">' + (alpaList.length > 0 ? U.esc(alpaList[0].nama_lengkap.split(' ')[0]) : 'Nihil') + '</span></div></div>' +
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
      '<button type="button" id="btn-abs-scan-qr" class="btn btn-sm btn-sky"><i data-lucide="qr-code"></i> Scan QR Siswa</button>' +
      '<button type="button" id="btn-abs-open-manual" class="btn btn-sm"><i data-lucide="users"></i> Absen Manual</button>' +
      '<button type="button" id="btn-clear-daily-log" class="btn btn-sm btn-soft" style="color:var(--danger-bg);"><i data-lucide="trash-2"></i> Bersihkan Log</button>' +
      '<button type="button" id="btn-abs-pdf" class="btn btn-sm"><i data-lucide="printer"></i> Cetak PDF</button>' +
      '<button type="button" id="btn-abs-upload-drive" class="btn btn-sm btn-soft"><i data-lucide="upload-cloud"></i> Unggah ke Drive</button>' +
      '</div>' +
      '</div>' +
      listContentHtml +
      '</div>' +

      '<div class="dark-action-card">' +
      '<div class="stack-sm">' +
      '<h3>Hubungi Orang Tua via WhatsApp</h3>' +
      '<p>&ldquo;' + U.esc(waPreviewMsg) + '&rdquo;</p>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
      '<a href="' + U.esc(waUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-sky"><i data-lucide="send"></i> Hubungi WA Ortu</a>' +
      '<button type="button" id="btn-abs-copy-wa" class="btn" style="background:var(--dark-card-sub);border-color:var(--dark-card-border);color:#FFFFFF;"><i data-lucide="copy"></i> Salin Pesan</button>' +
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
      render(container, AWK.Store.getData(), settings);
    });

    container.querySelector('#btn-abs-scan-qr').addEventListener('click', function () {
      openScanQrModal(settings);
    });

    container.querySelector('#btn-abs-open-manual').addEventListener('click', function () {
      openManualModal(selectedDate);
    });

    // BERSIHKAN LOG HARIAN (MEMBERSIHKAN TANGGAL TERPILIH DENGAN AMAN)
    container.querySelector('#btn-clear-daily-log').addEventListener('click', function () {
      UI.confirm({
        title: 'Bersihkan Log Harian?',
        message: 'Catatan presensi tanggal ' + U.formatDateShort(selectedDate) + ' (' + selectedSession + ') akan dibersihkan dari tampilan hari ini. Data historis rekap tetap aman.',
        confirmText: 'Bersihkan Log',
        danger: true,
        onConfirm: async function () {
          const allPresensi = (AWK.Store.getData().presensi || []).filter(function (p) {
            return !(p.tanggal === selectedDate && ((p.sesi || 'Harian') === selectedSession));
          });
          const st = AWK.Store.getState();
          st.data.presensi = allPresensi;
          AWK.Store.saveLocal(st.data);
          UI.showToast('Log harian tanggal ' + U.formatDateShort(selectedDate) + ' dibersihkan.', 'info');
          render(container, AWK.Store.getData(), settings);
        }
      });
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

    container.querySelector('#btn-abs-upload-drive').addEventListener('click', async function () {
      try {
        const bodyRows = activeSiswa.map(function (s, idx) {
          const rec = recMap[s.id_siswa];
          return (
            '<tr><td>' + (idx + 1) + '</td><td>' + U.esc(s.nama_lengkap) + '</td><td>' + U.esc(rec ? rec.status : '-') + '</td><td>' + U.esc((rec && rec.catatan) || '-') + '</td></tr>'
          );
        }).join('');
        const html = '<html><body><h2>Presensi Kelas ' + U.esc(settings.nama_kelas) + '</h2><p>Tanggal: ' + U.esc(selectedDate) + '</p><table border="1" cellpadding="6">' + bodyRows + '</table></body></html>';

        await AWK.API.request('uploadDokumenDrive', {
          fileName: 'Presensi_' + settings.nama_kelas + '_' + selectedDate + '.pdf',
          mimeType: 'application/pdf',
          htmlContent: html,
          kategori: 'Ekspor Laporan PDF',
          judul: 'Presensi Kelas ' + settings.nama_kelas + ' - ' + selectedDate,
          diunggah_oleh: settings.nama_wali_kelas || 'Wali Kelas'
        });
        UI.showToast('Laporan presensi PDF berhasil diunggah ke folder Ekspor_Laporan_PDF Drive.', 'success');
      } catch (err) {
        UI.showToast(err.message || 'Gagal mengunggah ke Google Drive.', 'warn');
      }
    });

    container.querySelectorAll('[data-abs-id]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const sid = btn.getAttribute('data-abs-id');
        const nextSt = btn.getAttribute('data-abs-st');
        const oldRec = recMap[sid];
        const stu = activeSiswa.find(function (s) { return s.id_siswa === sid; });
        await AWK.API.request('recordPresensi', {
          id_siswa: sid,
          nama_siswa: stu ? stu.nama_lengkap : 'Siswa',
          tanggal: selectedDate,
          sesi: selectedSession,
          status: nextSt,
          metode: 'Manual',
          catatan: nextSt === 'Hadir' ? '' : ((oldRec && oldRec.catatan) || (nextSt === 'Sakit' ? 'Sakit demam' : nextSt === 'Izin' ? 'Izin keluarga' : 'Tanpa keterangan'))
        });
        selectedWaSiswaId = sid;
        UI.showToast('Status ' + nextSt + ' diperbarui.', 'success');
        render(container, AWK.Store.getData(), settings);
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
