/**
 * View: Dashboard Utama (02 Dashboard Utama Web & Mobile Editorial Dashboard)
 * Adaptif 4 peran: Guru Kelas SD, Guru Mapel, Wali Kelas SMP/SMA, & Wali + Guru Mapel.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  let timeframe = '1M'; // '1H' | '1M' | '1B' | '1S' | 'ALL'
  let tableFilter = 'ALL'; // 'ALL' | 'BELUM'

  function render(container, data, settings) {
    const jenjang = AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'sd';
    const isMapel = jenjang === 'mapel';
    const isSd = jenjang === 'sd';
    const cfg = U.getJenjangConfig(jenjang);
    const activeSiswa = U.getActiveSiswa(data);
    const today = U.todayISO();

    // Presensi Hari Ini (Sesi Harian Utama)
    const todayRecs = (data.presensi || []).filter(function (p) {
      return p.tanggal === today && ((p.sesi || 'Harian') === 'Harian');
    });
    const recMap = {};
    todayRecs.forEach(function (r) { recMap[r.id_siswa] = r; });

    let countHadir = 0;
    let countSakit = 0;
    let countIzin = 0;
    let countAlpa = 0;
    const belumAbsen = [];
    activeSiswa.forEach(function (s) {
      const r = recMap[s.id_siswa];
      if (!r) { belumAbsen.push(s); return; }
      if (r.status === 'Hadir') countHadir++;
      else if (r.status === 'Sakit') countSakit++;
      else if (r.status === 'Izin') countIzin++;
      else if (r.status === 'Alpa') countAlpa++;
    });

    const pctHadir = activeSiswa.length > 0 ? Math.round((countHadir / activeSiswa.length) * 1000) / 10 : 100;
    const pctStr = String(pctHadir).replace('.', ',');

    // Riwayat Sparkline Kehadiran
    const dates = Array.from(new Set((data.presensi || []).map(function (p) { return p.tanggal; }))).sort();
    let sparkPoints = [];
    if (timeframe === '1S' && dates.length >= 4) {
      const chunkSize = Math.max(2, Math.ceil(dates.length / 4));
      for (let i = 0; i < dates.length; i += chunkSize) {
        const group = dates.slice(i, i + chunkSize);
        let sumPct = 0;
        group.forEach(function (tgl) {
          const dayRecs = (data.presensi || []).filter(function (p) {
            return p.tanggal === tgl && ((p.sesi || 'Harian') === 'Harian');
          });
          const h = dayRecs.filter(function (p) { return p.status === 'Hadir'; }).length;
          const tot = Math.max(activeSiswa.length, dayRecs.length, 1);
          sumPct += (h / tot) * 100;
        });
        sparkPoints.push({
          label: 'Pkn ' + (sparkPoints.length + 1),
          val: Math.round((sumPct / group.length) * 10) / 10
        });
      }
    } else {
      const sliceCount = timeframe === '1H' ? 2 : timeframe === '1M' ? 5 : timeframe === '1B' ? 9 : dates.length;
      const chartDates = dates.slice(-Math.max(2, sliceCount));
      sparkPoints = chartDates.map(function (tgl) {
        const dayRecs = (data.presensi || []).filter(function (p) {
          return p.tanggal === tgl && ((p.sesi || 'Harian') === 'Harian');
        });
        const h = dayRecs.filter(function (p) { return p.status === 'Hadir'; }).length;
        const tot = Math.max(activeSiswa.length, dayRecs.length, 1);
        const val = Math.round((h / tot) * 1000) / 10;
        const parts = tgl.split('-');
        return { label: parts[2] + '/' + parts[1], val: val };
      });
    }
    const lastPt = sparkPoints[sparkPoints.length - 1] || { label: 'Hari ini', val: pctHadir };

    // Leger Ringkas
    const kkm = U.parseNum(settings.kkm, cfg.defaultSettings.kkm);
    const nilaiMap = {};
    (data.nilai || []).forEach(function (n) { nilaiMap[n.id_siswa] = n; });
    let remidiCount = 0;
    let sumAvg = 0;
    activeSiswa.forEach(function (s) {
      const row = nilaiMap[s.id_siswa] || {};
      if (isMapel) {
        const val = U.calcNilaiMapelSingle(row, settings);
        sumAvg += val;
        if (val < kkm) remidiCount++;
      } else {
        const sum = U.calcMapelSummary(row, jenjang, kkm, settings);
        sumAvg += sum.rataRata;
        if (sum.remidiList.length > 0) remidiCount++;
      }
    });
    const tuntasCount = Math.max(0, activeSiswa.length - remidiCount);

    // Kas atau Rombel Ajar (Kartu ke-3 adaptif)
    const kasSum = isMapel ? null : U.calcKasSummary(data.kas || []);
    const iuranLunasCount = isMapel
      ? 0
      : (data.kas || []).filter(function (k) { return k.jenis === 'Masuk' && k.status === 'Lunas'; }).length;
    const pctKas = activeSiswa.length > 0 ? Math.round((iuranLunasCount / activeSiswa.length) * 100) : 0;

    const mapelSummaries = isMapel && AWK.Store.getMapelKelasSummaries ? AWK.Store.getMapelKelasSummaries() : [];

    const thirdPastelHtml = isMapel
      ? '<a href="#nilai" class="pastel-card cream">' +
        '<div><p class="pastel-val">' + mapelSummaries.length + ' Rombel</p><p class="pastel-sub">Kelas Ajar Aktif</p></div>' +
        '<div class="pastel-foot"><span class="white-sq" aria-hidden="true"><i data-lucide="layers"></i></span><span class="pastel-tag">Aktif: ' + U.esc(settings.nama_kelas) + '</span></div>' +
        '</a>'
      : '<a href="#kas" class="pastel-card cream">' +
        '<div><p class="pastel-val">' + iuranLunasCount + ' Lunas</p><p class="pastel-sub">' + (isSd ? 'Kas &amp; Tabungan' : 'Kas Kelas') + '</p></div>' +
        '<div class="pastel-foot"><span class="white-sq" aria-hidden="true"><i data-lucide="wallet"></i></span><span class="pastel-tag">' + pctKas + '% Masuk</span></div>' +
        '</a>';

    // Pantauan Cepat Hari Ini rows
    const quickRows = [
      {
        code: 'PR',
        title: 'Presensi Harian ' + U.esc(settings.nama_kelas),
        sub: 'PRESENSI HARIAN',
        status: countHadir + '/' + activeSiswa.length,
        prog: '+' + pctStr + '%',
        progColor: 'var(--mint-fg)',
        upd: belumAbsen.length > 0 ? (belumAbsen.length + ' belum absen') : 'Lengkap',
        href: '#absensi',
        cta: 'Buka',
        ctaCls: 'btn-sky',
        isAlert: belumAbsen.length > 0
      },
      {
        code: 'LG',
        title: isMapel ? ('Remidi ' + U.esc(settings.nama_mapel || 'Mapel')) : 'Remidi Leger Nilai',
        sub: 'LEGER NILAI',
        status: remidiCount + ' Siswa',
        prog: remidiCount > 0 ? ('Di bawah ' + kkm) : 'Tuntas Semua',
        progColor: remidiCount > 0 ? 'var(--cream-fg)' : 'var(--mint-fg)',
        upd: 'Semester ' + U.esc(settings.semester || 'Genap'),
        href: '#nilai',
        cta: 'Cek',
        ctaCls: '',
        isAlert: remidiCount > 0
      },
      {
        code: 'JR',
        title: isSd ? 'Buku Penghubung Ortu' : (isMapel ? 'Catatan Perkembangan' : 'Jurnal Pembinaan &amp; BK'),
        sub: 'CATATAN &amp; SIKAP',
        status: (data.jurnal || []).length + ' Entri',
        prog: 'Aktif',
        progColor: 'var(--mint-fg)',
        upd: 'Hari ini',
        href: '#jurnal',
        cta: 'Catat',
        ctaCls: '',
        isAlert: false
      }
    ];

    if (isMapel) {
      mapelSummaries.slice(0, 2).forEach(function (ms) {
        if (!ms.isActive) {
          quickRows.push({
            code: ms.kelas.slice(0, 3),
            title: 'Rombel Ajar ' + U.esc(ms.kelas) + ' (' + U.esc(ms.namaMapel) + ')',
            sub: 'KELAS AJAR LAIN',
            status: 'Hadir ' + ms.hadirHariIni + '/' + ms.totalSiswa,
            prog: 'Rata2 ' + ms.rataRata,
            progColor: 'var(--sky-cta-fg)',
            upd: ms.remidiCount + ' remidi',
            href: '#beranda',
            switchKelas: ms.kelas,
            cta: 'Buka',
            ctaCls: '',
            isAlert: ms.remidiCount > 0
          });
        }
      });
    } else {
      quickRows.push({
        code: 'KS',
        title: 'Checklist Kas &amp; Berkas',
        sub: 'KAS &amp; BERKAS',
        status: iuranLunasCount + '/' + activeSiswa.length,
        prog: U.formatRupiah(kasSum.saldo),
        progColor: 'var(--mint-fg)',
        upd: Math.max(0, activeSiswa.length - iuranLunasCount) + ' Belum',
        href: '#kas',
        cta: 'Buka',
        ctaCls: '',
        isAlert: activeSiswa.length - iuranLunasCount > 0
      });
    }

    const filteredQuickRows = tableFilter === 'BELUM' ? quickRows.filter(function (r) { return r.isAlert; }) : quickRows;

    const tableRowsHtml = filteredQuickRows
      .map(function (r) {
        const actionHtml = r.switchKelas
          ? '<button type="button" class="btn btn-sm" data-dash-switch-kelas="' + U.esc(r.switchKelas) + '">' + U.esc(r.cta) + '</button>'
          : '<a href="' + r.href + '" class="btn btn-sm ' + r.ctaCls + '">' + U.esc(r.cta) + '</a>';
        return (
          '<tr class="is-hoverable">' +
          '<td data-label="Modul">' +
          '<div class="ed-row-main"><span class="dark-sq">' + U.esc(r.code) + '</span>' +
          '<div><p class="ed-row-title">' + r.title + '</p><p class="ed-row-meta">' + r.sub + '</p></div></div>' +
          '</td>' +
          '<td data-label="Status" class="tabular-nums" style="font-weight:700;">' + U.esc(r.status) + '</td>' +
          '<td data-label="Progres" class="tabular-nums" style="font-weight:700;color:' + r.progColor + ';">' + U.esc(r.prog) + '</td>' +
          '<td data-label="Pembaruan" style="color:var(--text-subtle);font-size:0.75rem;">' + U.esc(r.upd) + '</td>' +
          '<td data-label="Aksi">' + actionHtml + '</td>' +
          '</tr>'
        );
      })
      .join('');

    const quickCheckInHtml = belumAbsen.length > 0
      ? '<div style="margin-top:16px;padding:12px 14px;border-radius:16px;background:var(--cream-bg);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">' +
        '<div><p style="font-size:0.8rem;font-weight:700;color:var(--cream-fg);">' + belumAbsen.length + ' siswa belum memiliki catatan presensi hari ini</p>' +
        '<p style="font-size:0.72rem;color:var(--text-secondary);">Klik untuk menandai ' + U.esc(belumAbsen[0].nama_lengkap) + ' hadir sekarang.</p></div>' +
        '<button type="button" class="btn btn-sm btn-primary" data-quick-hadir="' + U.esc(belumAbsen[0].id_siswa) + '">' +
        '<i data-lucide="check" aria-hidden="true"></i><span>Tandai Hadir</span></button>' +
        '</div>'
      : '';

    const tidakHadirCount = countSakit + countIzin + countAlpa;
    const heroPillText = belumAbsen.length > 0 ? (belumAbsen.length + ' Belum Absen') : 'Presensi Lengkap';
    const firstPastelVal = tidakHadirCount > 0 ? (tidakHadirCount + ' Tidak Hadir') : (belumAbsen.length > 0 ? (belumAbsen.length + ' Antrean') : 'Nihil Absen');

    container.innerHTML =
      '<section aria-label="Ringkasan Utama Kelas">' +
      '<div class="ed-top-grid">' +
      '<div class="ed-col-left">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Kehadiran Kelas</h2></div>' +
      '<div class="sky-hero">' +
      '<div class="sky-hero-head">' +
      '<div>' +
      '<p class="hero-big-num tabular-nums">' + pctStr + '% Hadir</p>' +
      '<p class="hero-sub">' + countHadir + ' dari ' + activeSiswa.length + ' siswa &bull; Kelas ' + U.esc(settings.nama_kelas) + '</p>' +
      '</div>' +
      '<span class="hero-dark-pill tabular-nums">' + U.esc(heroPillText) + '</span>' +
      '</div>' +
      '<div class="spark-box">' +
      UI.renderSparklineSvg(sparkPoints, {
        minVal: 60,
        maxVal: 100,
        targetVal: 90,
        targetLabel: 'Target 90%',
        tooltipText: lastPt.label + ' \u2022 ' + lastPt.val + '%',
        ariaLabel: 'Grafik tren kehadiran siswa'
      }) +
      '</div>' +
      '<div class="tf-row" role="group" aria-label="Rentang grafik">' +
      ['1H', '1M', '1B', '1S', 'ALL'].map(function (tf) {
        return '<button type="button" class="tf-btn ' + (timeframe === tf ? 'is-active' : '') + '" data-tf="' + tf + '">' + tf + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-col-right">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Ringkasan Modul</h2></div>' +
      '<div class="pastel-trio">' +
      '<a href="#absensi" class="pastel-card lavender">' +
      '<div><p class="pastel-val tabular-nums">' + U.esc(firstPastelVal) + '</p><p class="pastel-sub">Rekap S / I / A Hari Ini</p></div>' +
      '<div class="pastel-foot"><span class="white-sq" aria-hidden="true"><i data-lucide="check"></i></span><span class="pastel-tag">S:' + countSakit + ' I:' + countIzin + ' A:' + countAlpa + '</span></div>' +
      '</a>' +
      '<a href="#nilai" class="pastel-card mint">' +
      '<div><p class="pastel-val tabular-nums">' + tuntasCount + ' Tuntas</p><p class="pastel-sub">Leger &amp; e-Rapor</p></div>' +
      '<div class="pastel-foot"><span class="white-sq" aria-hidden="true"><i data-lucide="file-spreadsheet"></i></span><span class="pastel-tag">' + remidiCount + ' Remidi</span></div>' +
      '</a>' +
      thirdPastelHtml +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-bottom-grid">' +
      '<div>' +
      '<div class="ed-table-toolbar">' +
      '<h2 class="ed-sec-title">Pantauan Cepat Hari Ini</h2>' +
      '<div class="ed-toolbar-actions">' +
      '<button type="button" class="btn btn-sm ' + (tableFilter === 'ALL' ? 'btn-soft' : 'btn-primary') + '" id="btn-dash-toggle-filter">' +
      (tableFilter === 'ALL' ? 'Semua Modul &#9662;' : 'Perlu Tindak Lanjut &#9662;') +
      '</button>' +
      '</div>' +
      '</div>' +
      '<div class="ed-table-scroll">' +
      '<table class="ed-table ed-table-responsive">' +
      '<thead><tr><th>Modul / Siswa</th><th>Status</th><th>Progres</th><th>Pembaruan</th><th>Aksi</th></tr></thead>' +
      '<tbody>' + (tableRowsHtml || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">Semua indikator sudah tuntas.</td></tr>') + '</tbody>' +
      '</table>' +
      '</div>' +
      quickCheckInHtml +
      '</div>' +

      '<div class="dark-action-card">' +
      '<div class="stack-sm">' +
      '<h3>' + (isMapel ? 'Ekspor Laporan Guru Mapel' : 'Ekspor Otomatis ke Google Drive') + '</h3>' +
      '<p>' + (isMapel
        ? 'Unduh rekap S/I/A, leger nilai mapel, dan catatan perkembangan ke CSV atau arsip Cloud dalam 1 klik.'
        : 'Semua rekap S/I/A, leger nilai, jurnal, dan kas tersimpan aman dalam CSV, PDF &amp; Cloud Sheet.') + '</p>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
      '<button type="button" id="btn-dash-sync-now" class="btn btn-sky">Sinkronkan Sekarang</button>' +
      '<button type="button" id="btn-dash-export-rekap" class="btn" style="background:var(--dark-card-sub);border-color:var(--dark-card-border);color:#FFFFFF;">Unduh Rekap</button>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</section>';

    UI.refreshIcons(container);

    container.querySelectorAll('[data-tf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        timeframe = btn.getAttribute('data-tf');
        render(container, data, settings);
      });
    });

    container.querySelector('#btn-dash-toggle-filter').addEventListener('click', function () {
      tableFilter = tableFilter === 'ALL' ? 'BELUM' : 'ALL';
      render(container, data, settings);
    });

    container.querySelectorAll('[data-dash-switch-kelas]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const k = btn.getAttribute('data-dash-switch-kelas');
        AWK.Store.setActiveKelas(k);
        UI.showToast('Berpindah ke kelas ajar ' + k + '.', 'success');
      });
    });

    const quickHadirBtn = container.querySelector('[data-quick-hadir]');
    if (quickHadirBtn) {
      quickHadirBtn.addEventListener('click', async function () {
        const sid = quickHadirBtn.getAttribute('data-quick-hadir');
        quickHadirBtn.disabled = true;
        try {
          await AWK.API.request('recordPresensi', { id_siswa: sid, tanggal: today, status: 'Hadir', metode: 'Manual' });
          UI.playBeep('success');
          UI.showToast('Kehadiran siswa dicatat.', 'success');
        } catch (err) {
          UI.showToast(err.message || 'Gagal mencatat kehadiran.', 'error');
          quickHadirBtn.disabled = false;
        }
      });
    }

    container.querySelector('#btn-dash-sync-now').addEventListener('click', async function () {
      const res = await AWK.Store.revalidate(true);
      if (res && res.online) {
        UI.showToast('Sinkronisasi server Google Sheets berhasil.', 'success');
      } else {
        UI.showToast('Data tersimpan aman secara lokal (siap sinkron saat URL Web App aktif).', 'info');
      }
    });

    container.querySelector('#btn-dash-export-rekap').addEventListener('click', function () {
      const headers = ['NIS', 'Nama Lengkap', 'Status Hari Ini', 'Nilai Rata2'];
      const rows = activeSiswa.map(function (s) {
        const rec = recMap[s.id_siswa];
        const nRow = nilaiMap[s.id_siswa] || {};
        const nVal = isMapel ? U.calcNilaiMapelSingle(nRow, settings) : U.calcMapelSummary(nRow, jenjang, kkm).rataRata;
        return [s.nis || '-', s.nama_lengkap, rec ? rec.status : 'Belum Absen', nVal];
      });
      UI.exportCSV('ringkasan-kelas-' + settings.nama_kelas + '.csv', headers, rows);
    });
  }

  AWK.Views = AWK.Views || {};
  AWK.Views.beranda = {
    title: 'Ringkasan Kelas',
    render: render,
    unmount: function () {}
  };
})(window);
