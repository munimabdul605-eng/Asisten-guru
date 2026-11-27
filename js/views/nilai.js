/**
 * View Modul 2: Leger Nilai & e-Rapor (04 Leger Nilai & e-Rapor + Modal-02 Input Komponen Nilai)
 * Mendukung Per Mapel (Komponen F/STS/SAS) dan Lintas Mapel (Matriks 6 SD / 8 SMP/SMA),
 * Impor CSV/XLS, Deteksi Remidi KKTP, & Catatan Otomatis e-Rapor.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  let viewMode = 'per-mapel'; // 'per-mapel' | 'lintas-mapel'
  let selectedMapelKode = 'ALL';
  let remidiOnly = false;
  let searchQuery = '';
  let previewStudentId = '';

  function openModal02InputNilai(siswa, settings, jenjang, mapelObj) {
    const data = AWK.Store.getData();
    const activeSiswa = U.getActiveSiswa(data);
    let currentSiswa = siswa || activeSiswa[0];
    if (!currentSiswa) {
      UI.showToast('Belum ada data siswa aktif.', 'warn');
      return;
    }

    const cfg = U.getJenjangConfig(jenjang);
    const isSd = jenjang === 'sd';
    const isMapel = jenjang === 'mapel';
    const mapels = U.getEffectiveMapelList(jenjang, settings);
    let targetMapel = mapelObj || mapels[0] || { kode: 'MTK', nama: 'Matematika', singkat: 'MTK' };
    const kkm = U.parseNum(settings.kkm, cfg.defaultSettings.kkm);
    const bf = U.parseNum(settings.bobot_formatif ?? settings.bobot_tugas, 40);
    const bsts = U.parseNum(settings.bobot_sts ?? settings.bobot_uts, 30);
    const bsas = U.parseNum(settings.bobot_sas ?? settings.bobot_uas, 30);
    const bh = Math.max(0, U.parseNum(settings.bobot_kehadiran, 0));
    const rankings = U.computeClassRankings(data.nilai || [], activeSiswa, jenjang, kkm, settings);

    function getStudentScores(stu, mObj) {
      const m = mObj || targetMapel;
      const row = (data.nilai || []).find(function (n) { return n.id_siswa === stu.id_siswa; }) || {};
      const attPct = U.calcAttendanceSummary(stu.id_siswa, data.presensi || [], {}).persen;
      if (isMapel) {
        return {
          row: row,
          f: U.parseNum(row.n_tugas, 80),
          sts: U.parseNum(row.n_uts, 80),
          sas: U.parseNum(row.n_uas, 80),
          attPct: attPct
        };
      }
      if (isSd && row.mapel_detail && row.mapel_detail[m.kode]) {
        const d = row.mapel_detail[m.kode];
        return { row: row, f: U.parseNum(d.formatif, 80), sts: U.parseNum(d.sts, 80), sas: U.parseNum(d.sas, 80), attPct: attPct };
      }
      const val = U.parseNum((row.mapel_scores && row.mapel_scores[m.kode]) ?? row.n_akhir, 80);
      return { row: row, f: val, sts: val, sas: val, attPct: attPct };
    }

    const init = getStudentScores(currentSiswa, targetMapel);

    const bodyHtml =
      '<div class="stack-md">' +
      '<div class="setting-row-box" style="background:var(--bg-soft);flex-wrap:wrap;">' +
      '<div class="ed-row-main"><span class="dark-sq" id="m2-avatar">' + U.esc(U.getInitials(currentSiswa.nama_lengkap)) + '</span>' +
      '<div><p class="ed-row-title" id="m2-stu-name">' + U.esc(currentSiswa.nama_lengkap) + '</p>' +
      '<p class="ed-row-meta" id="m2-stu-meta">Kelas ' + U.esc(settings.nama_kelas) + ' &bull; ' + U.esc(targetMapel.nama) + ' &bull; KKTP ' + kkm + '</p></div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;min-width:220px;">' +
      (!isMapel ? '<div id="m2-mapel-picker" style="min-width:135px;flex:1;"></div>' : '') +
      '<div id="m2-stu-picker" style="min-width:145px;flex:1;"></div>' +
      '</div>' +
      '</div>' +

      '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;">' +
      '<div class="field"><label class="field-label" for="m2-f">Formatif (' + bf + '%)</label><input type="number" min="0" max="100" id="m2-f" class="input tabular-nums" style="text-align:center;font-weight:800;font-size:1rem;" value="' + init.f + '"></div>' +
      '<div class="field"><label class="field-label" for="m2-sts">STS / UTS (' + bsts + '%)</label><input type="number" min="0" max="100" id="m2-sts" class="input tabular-nums" style="text-align:center;font-weight:800;font-size:1rem;" value="' + init.sts + '"></div>' +
      '<div class="field"><label class="field-label" for="m2-sas">SAS / UAS (' + bsas + '%)</label><input type="number" min="0" max="100" id="m2-sas" class="input tabular-nums" style="text-align:center;font-weight:800;font-size:1rem;" value="' + init.sas + '"></div>' +
      '</div>' +

      '<div id="m2-calc-preview" class="modal-calc-sky"></div>' +

      '<div class="detail-kv-box" style="border-radius:14px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">' +
      '<span class="field-label" style="color:var(--text-primary);">Deskripsi Otomatis e-Rapor</span>' +
      '<button type="button" id="btn-m2-copy-desc" class="btn btn-sm" style="background:var(--mint-bg);color:var(--mint-fg);border:0;">Siap Salin</button>' +
      '</div>' +
      '<textarea id="m2-desc" class="textarea" rows="3">' + U.esc(init.row.catatan_raport || '') + '</textarea>' +
      '</div>' +
      '</div>';

    const subtitleBobot = 'Bobot aktif: Formatif ' + bf + '% \u2022 STS ' + bsts + '% \u2022 SAS ' + bsas + '%' + (bh > 0 ? (' \u2022 Hadir ' + bh + '%') : '');

    UI.openModal({
      title: 'Input Nilai Komponen',
      subtitle: subtitleBobot,
      bodyHtml: bodyHtml,
      footerHtml:
        '<button type="button" class="btn btn-soft" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-m2-save" class="btn btn-primary">Simpan ke Leger Kelas ' + U.esc(settings.nama_kelas) + '</button>',
      onMount: function (dialog, close) {
        const inpF = dialog.querySelector('#m2-f');
        const inpSts = dialog.querySelector('#m2-sts');
        const inpSas = dialog.querySelector('#m2-sas');
        const taDesc = dialog.querySelector('#m2-desc');
        const calcBox = dialog.querySelector('#m2-calc-preview');
        const metaEl = dialog.querySelector('#m2-stu-meta');

        function updateLive() {
          const f = U.clampScore(inpF.value);
          const sts = U.clampScore(inpSts.value);
          const sas = U.clampScore(inpSas.value);
          const scInfo = getStudentScores(currentSiswa, targetMapel);
          const attPct = scInfo.attPct;
          const total = bf + bsts + bsas + bh || 100;
          const pF = Math.round((f * bf / total) * 10) / 10;
          const pSts = Math.round((sts * bsts / total) * 10) / 10;
          const pSas = Math.round((sas * bsas / total) * 10) / 10;
          const pH = bh > 0 ? Math.round((attPct * bh / total) * 10) / 10 : 0;
          const akhir = Math.round(((f * bf + sts * bsts + sas * bsas + attPct * bh) / total) * 10) / 10;
          const diff = Math.round((akhir - kkm) * 10) / 10;
          const isRem = akhir < kkm;
          const formulaStr = pF + ' + ' + pSts + ' + ' + pSas + (bh > 0 ? (' + ' + pH) : '') + ' = ' + akhir;
          if (metaEl) {
            metaEl.textContent = 'Kelas ' + settings.nama_kelas + ' \u2022 ' + targetMapel.nama + ' \u2022 KKTP ' + kkm + ' \u2022 Hadir ' + attPct + '%';
          }
          calcBox.innerHTML =
            '<div><p style="font-size:0.7rem;font-weight:700;color:var(--sky-ink);">Nilai Akhir Otomatis (' + U.esc(targetMapel.singkat) + ')</p>' +
            '<p class="tabular-nums" style="display:flex;align-items:baseline;gap:10px;margin-top:2px;">' +
            '<strong style="font-size:1.55rem;font-weight:800;">' + akhir + '</strong>' +
            '<span style="font-size:0.72rem;color:var(--text-secondary);">' + formulaStr + '</span></p></div>' +
            '<span class="badge ' + (isRem ? 'badge-alpa' : 'badge-hadir') + '">' +
            (isRem ? ('Remidi (' + diff + ' KKTP)') : ('Tuntas (+' + diff + ' KKTP)')) +
            '</span>';
          if (!taDesc.dataset.touched) {
            const stuJurnal = (data.jurnal || []).filter(function (j) { return j.id_siswa === currentSiswa.id_siswa; });
            const nextScores = Object.assign({}, (scInfo.row && scInfo.row.mapel_scores) || {}, { [targetMapel.kode]: akhir });
            const sumAll = isMapel ? null : U.calcMapelSummary({ mapel_scores: nextScores, n_akhir: akhir }, jenjang, kkm, settings);
            taDesc.value = AWK.API.composeLocalRaportNote(
              {
                nama_lengkap: currentSiswa.nama_lengkap,
                nama_mapel: targetMapel.nama,
                n_tugas: f,
                n_uts: sts,
                n_uas: sas,
                n_akhir: sumAll ? sumAll.rataRata : akhir,
                predikat: U.calcPredikat(sumAll ? sumAll.rataRata : akhir, kkm),
                peringkat: rankings[currentSiswa.id_siswa],
                total_siswa: activeSiswa.length,
                kehadiran_persen: attPct,
                mapel_scores: nextScores,
                mapel_tertinggi: sumAll ? sumAll.highestList : [{ nama: targetMapel.nama, nilai: akhir }],
                mapel_remidi: sumAll ? sumAll.remidiList : (isRem ? [{ nama: targetMapel.nama, singkat: targetMapel.singkat, nilai: akhir }] : []),
                jurnal: stuJurnal
              },
              kkm,
              jenjang
            );
          }
        }
        updateLive();
        [inpF, inpSts, inpSas].forEach(function (inp) { inp.addEventListener('input', updateLive); });
        taDesc.addEventListener('input', function () { taDesc.dataset.touched = '1'; });

        if (!isMapel) {
          UI.mountCustomSelect(dialog.querySelector('#m2-mapel-picker'), {
            id: 'm2-mapel-sel',
            label: 'Pilih Mata Pelajaran',
            value: targetMapel.kode,
            options: mapels.map(function (m) { return { value: m.kode, label: m.nama }; }),
            onChange: function (mkode) {
              const foundM = mapels.find(function (m) { return m.kode === mkode; });
              if (!foundM) return;
              targetMapel = foundM;
              const nextSc = getStudentScores(currentSiswa, targetMapel);
              inpF.value = nextSc.f;
              inpSts.value = nextSc.sts;
              inpSas.value = nextSc.sas;
              delete taDesc.dataset.touched;
              updateLive();
            }
          });
        }

        UI.mountCustomSelect(dialog.querySelector('#m2-stu-picker'), {
          id: 'm2-stu-sel',
          label: 'Pilih Siswa',
          value: currentSiswa.id_siswa,
          searchable: true,
          options: activeSiswa.map(function (s) { return { value: s.id_siswa, label: s.nama_lengkap }; }),
          onChange: function (sid) {
            const found = activeSiswa.find(function (s) { return s.id_siswa === sid; });
            if (!found) return;
            currentSiswa = found;
            dialog.querySelector('#m2-avatar').textContent = U.getInitials(found.nama_lengkap);
            dialog.querySelector('#m2-stu-name').textContent = found.nama_lengkap;
            const nextSc = getStudentScores(found, targetMapel);
            inpF.value = nextSc.f;
            inpSts.value = nextSc.sts;
            inpSas.value = nextSc.sas;
            delete taDesc.dataset.touched;
            updateLive();
          }
        });

        dialog.querySelector('#btn-m2-copy-desc').addEventListener('click', function () {
          UI.copyToClipboard(taDesc.value, 'Deskripsi e-Rapor disalin.');
        });

        dialog.querySelector('#btn-m2-save').addEventListener('click', async function () {
          const f = U.clampScore(inpF.value);
          const sts = U.clampScore(inpSts.value);
          const sas = U.clampScore(inpSas.value);
          const scInfo = getStudentScores(currentSiswa, targetMapel);
          if (isMapel) {
            await AWK.API.request('saveNilai', {
              id_siswa: currentSiswa.id_siswa,
              nama_siswa: currentSiswa.nama_lengkap,
              n_tugas: f,
              n_uts: sts,
              n_uas: sas,
              n_kehadiran: scInfo.attPct,
              catatan_raport: taDesc.value.trim()
            });
          } else if (isSd) {
            await AWK.API.request('saveNilaiMapelSd', {
              id_siswa: currentSiswa.id_siswa,
              nama_siswa: currentSiswa.nama_lengkap,
              mapel_kode: targetMapel.kode,
              formatif: f,
              sts: sts,
              sas: sas,
              catatan_raport: taDesc.value.trim()
            });
          } else {
            const akhir = U.calcNilaiMapelSd({ formatif: f, sts: sts, sas: sas }, settings, scInfo.attPct);
            const curRow = (AWK.Store.getData().nilai || []).find(function (n) { return n.id_siswa === currentSiswa.id_siswa; }) || {};
            const scores = Object.assign({}, curRow.mapel_scores || {}, { [targetMapel.kode]: akhir });
            await AWK.API.request('saveNilaiMatriksSmp', {
              id_siswa: currentSiswa.id_siswa,
              nama_siswa: currentSiswa.nama_lengkap,
              mapel_scores: scores,
              catatan_raport: taDesc.value.trim()
            });
          }
          previewStudentId = currentSiswa.id_siswa;
          UI.showToast('Nilai ' + targetMapel.singkat + ' ' + currentSiswa.nama_lengkap + ' disimpan ke Leger.', 'success');
          close();
        });
      }
    });
  }

  function openImportNilaiModal(data, settings, jenjang) {
    const cfg = U.getJenjangConfig(jenjang);
    const activeSiswa = U.getActiveSiswa(data);
    const bodyHtml =
      '<div class="stack-md">' +
      '<p class="field-hint">Tempel data CSV/Excel (kolom: Nama Siswa, Nilai) untuk impor massal ke Leger Kelas ' + U.esc(settings.nama_kelas) + '.</p>' +
      '<textarea id="ta-csv-import" class="textarea" rows="5" placeholder="Nama Siswa, Formatif, STS, SAS&#10;Adinda Kirana Putri, 88, 90, 91"></textarea>' +
      '</div>';

    UI.openModal({
      title: 'Impor Nilai XLS / CSV ke Leger',
      subtitle: 'Cocokkan otomatis berdasarkan nama atau NIS siswa.',
      bodyHtml: bodyHtml,
      footerHtml:
        '<button type="button" class="btn" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-run-csv-import" class="btn btn-primary">Proses &amp; Simpan Nilai</button>',
      onMount: function (dialog, close) {
        dialog.querySelector('#btn-run-csv-import').addEventListener('click', async function () {
          const text = dialog.querySelector('#ta-csv-import').value.trim();
          if (!text) {
            UI.showToast('Tempel data nilai terlebih dahulu.', 'warn');
            return;
          }
          const items = AWK.API.parseCsvLocally(text, activeSiswa, {
            jenjang: jenjang,
            mapelKode: selectedMapelKode !== 'ALL' ? selectedMapelKode : (cfg.mapelList[0] && cfg.mapelList[0].kode)
          });
          if (items.length === 0) {
            UI.showToast('Tidak ada baris siswa yang cocok.', 'warn');
            return;
          }
          if (jenjang === 'mapel') {
            await AWK.API.request('batchSaveNilai', { items: items });
          } else if (jenjang === 'sd') {
            const kode = selectedMapelKode !== 'ALL' ? selectedMapelKode : cfg.mapelList[0].kode;
            await AWK.API.request('batchSaveNilaiMapelSd', { mapel_kode: kode, items: items });
          } else {
            await AWK.API.request('batchSaveNilaiMatriksSmp', { items: items });
          }
          UI.showToast(items.length + ' nilai siswa berhasil diimpor.', 'success');
          close();
        });
      }
    });
  }

  function render(container, data, settings) {
    const jenjang = AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'sd';
    const isSd = jenjang === 'sd';
    const isMapel = jenjang === 'mapel';
    const cfg = U.getJenjangConfig(jenjang);
    const kkm = U.parseNum(settings.kkm, cfg.defaultSettings.kkm);
    const activeSiswa = U.getActiveSiswa(data);
    const nilaiMap = {};
    (data.nilai || []).forEach(function (n) { nilaiMap[n.id_siswa] = n; });

    const mapels = U.getEffectiveMapelList(jenjang, settings);
    if (selectedMapelKode !== 'ALL' && !mapels.some(function (m) { return m.kode === selectedMapelKode; })) {
      selectedMapelKode = 'ALL';
    }
    const focusMapel = mapels.find(function (m) { return m.kode === selectedMapelKode; }) || mapels[0];
    const rankings = U.computeClassRankings(data.nilai || [], activeSiswa, jenjang, kkm, settings);

    // Compute per-subject averages for hero sparkline
    const mapelSparkPoints = mapels.map(function (m) {
      let sum = 0;
      activeSiswa.forEach(function (s) {
        const row = nilaiMap[s.id_siswa] || {};
        if (isMapel) sum += U.calcNilaiMapelSingle(row, settings);
        else sum += U.parseNum((row.mapel_scores && row.mapel_scores[m.kode]) ?? row.n_akhir, 0);
      });
      return {
        kode: m.kode,
        label: m.singkat.slice(0, 6).toUpperCase(),
        val: activeSiswa.length > 0 ? Math.round((sum / activeSiswa.length) * 10) / 10 : 0
      };
    });
    if (mapelSparkPoints.length === 1) {
      const p0 = mapelSparkPoints[0];
      mapelSparkPoints.unshift({ label: 'Tugas', val: Math.max(60, p0.val - 2) });
      mapelSparkPoints.push({ label: 'SAS', val: p0.val });
    }

    const totalAvg = mapelSparkPoints.reduce(function (a, b) { return a + b.val; }, 0) / Math.max(1, mapelSparkPoints.length);
    const activeSparkPt = mapelSparkPoints.find(function (p) { return p.kode === focusMapel.kode; }) || mapelSparkPoints[0];

    // Build rows
    const rowItems = activeSiswa.map(function (s) {
      const row = nilaiMap[s.id_siswa] || {};
      const attPct = U.calcAttendanceSummary(s.id_siswa, data.presensi || [], {}).persen;
      const rankNum = rankings[s.id_siswa] || '-';
      let akhir = 0;
      let detailLine = '';
      const sum = isMapel ? null : U.calcMapelSummary(row, jenjang, kkm, settings);
      if (isMapel) {
        akhir = U.calcNilaiMapelSingle(row, settings);
        detailLine = (settings.nama_mapel || 'MTK').toUpperCase() + ' \u2022 F:' + U.parseNum(row.n_tugas, 0) + ' STS:' + U.parseNum(row.n_uts, 0) + ' SAS:' + U.parseNum(row.n_uas, 0);
      } else if (isSd) {
        const d = (row.mapel_detail && row.mapel_detail[focusMapel.kode]) || { formatif: 80, sts: 80, sas: 80, akhir: 80 };
        akhir = selectedMapelKode === 'ALL'
          ? sum.rataRata
          : U.calcNilaiMapelSd(d, settings, attPct);
        detailLine = selectedMapelKode === 'ALL'
          ? ('Peringkat #' + rankNum + ' \u2022 ' + (sum.remidiList.length > 0 ? ('Remidi: ' + sum.remidiList.map(function (r) { return r.singkat; }).join(', ')) : 'Semua mapel tuntas'))
          : (focusMapel.singkat.toUpperCase() + ' \u2022 F:' + d.formatif + ' STS:' + d.sts + ' SAS:' + d.sas);
      } else {
        akhir = selectedMapelKode === 'ALL'
          ? sum.rataRata
          : U.parseNum((row.mapel_scores && row.mapel_scores[focusMapel.kode]) ?? sum.rataRata, 0);
        detailLine = selectedMapelKode === 'ALL'
          ? ('Peringkat #' + rankNum + ' \u2022 ' + (sum.remidiList.length > 0 ? ('Remidi: ' + sum.remidiList.map(function (r) { return r.singkat; }).join(', ')) : 'Semua mapel tuntas'))
          : (focusMapel.nama + ' \u2022 Predikat ' + U.calcPredikat(akhir, kkm));
      }
      return {
        siswa: s,
        row: row,
        akhir: akhir,
        attPct: attPct,
        rank: rankNum,
        isRem: akhir < kkm,
        diff: Math.round((akhir - kkm) * 10) / 10,
        detailLine: detailLine,
        summary: sum
      };
    });

    const remidiTotal = rowItems.filter(function (i) { return i.isRem; }).length;
    const tuntasTotal = Math.max(0, rowItems.length - remidiTotal);
    const pctTuntas = rowItems.length > 0 ? Math.round((tuntasTotal / rowItems.length) * 1000) / 10 : 100;
    const pctRem = Math.round((100 - pctTuntas) * 10) / 10;

    const q = searchQuery.trim().toLowerCase();
    const visibleItems = rowItems.filter(function (i) {
      if (remidiOnly && !i.isRem) return false;
      if (q && !i.siswa.nama_lengkap.toLowerCase().includes(q)) return false;
      return true;
    });

    const prevItem = rowItems.find(function (i) { return i.siswa.id_siswa === previewStudentId; }) ||
      rowItems.find(function (i) { return i.isRem; }) ||
      rowItems[0];
    const prevJurnal = prevItem
      ? (data.jurnal || []).filter(function (j) { return j.id_siswa === prevItem.siswa.id_siswa; })
      : [];
    const autoNoteText = prevItem
      ? ((prevItem.row && prevItem.row.catatan_raport) || AWK.API.composeLocalRaportNote({
          nama_lengkap: prevItem.siswa.nama_lengkap,
          nama_mapel: focusMapel.nama,
          n_tugas: prevItem.row.n_tugas,
          n_uts: prevItem.row.n_uts,
          n_uas: prevItem.row.n_uas,
          n_akhir: prevItem.akhir,
          predikat: U.calcPredikat(prevItem.akhir, kkm),
          peringkat: prevItem.rank,
          total_siswa: activeSiswa.length,
          kehadiran_persen: prevItem.attPct,
          mapel_scores: (prevItem.row && prevItem.row.mapel_scores) || {},
          mapel_tertinggi: prevItem.summary ? prevItem.summary.highestList : [{ nama: focusMapel.nama, nilai: prevItem.akhir }],
          mapel_remidi: prevItem.summary ? prevItem.summary.remidiList : (prevItem.isRem ? [{ nama: focusMapel.nama, singkat: focusMapel.singkat, nilai: prevItem.akhir }] : []),
          jurnal: prevJurnal
        }, kkm, jenjang))
      : 'Klik Rapor pada siswa untuk melihat ringkasan e-Rapor.';

    const tableHtml = viewMode === 'lintas-mapel' && !isMapel
      ? (function () {
          const headCols = mapels.map(function (m) { return '<th>' + U.esc(m.singkat) + '</th>'; }).join('');
          const rows = visibleItems.map(function (it) {
            const sc = (it.row && it.row.mapel_scores) || {};
            const cols = mapels.map(function (m) {
              const v = U.parseNum(sc[m.kode] ?? it.akhir, 0);
              return '<td class="tabular-nums" style="' + (v < kkm ? 'color:var(--remidi-fg);font-weight:800;' : '') + '">' + v + '</td>';
            }).join('');
            return (
              '<tr class="is-hoverable">' +
              '<td data-label="Siswa"><div class="ed-row-main"><span class="dark-sq">#' + it.rank + '</span>' +
              '<div><p class="ed-row-title">' + U.esc(it.siswa.nama_lengkap) + '</p></div></div></td>' +
              cols +
              '<td data-label="Rata2" class="tabular-nums"><strong>' + it.akhir + '</strong></td>' +
              '<td data-label="Aksi"><button type="button" class="btn btn-sm btn-soft" data-edit-nilai="' + U.esc(it.siswa.id_siswa) + '">Input</button></td>' +
              '</tr>'
            );
          }).join('');
          return '<div class="ed-table-scroll"><table class="ed-table ed-table-matrix"><thead><tr><th>Siswa</th>' + headCols + '<th>Rata2</th><th>Aksi</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
        })()
      : (function () {
          const rows = visibleItems.map(function (it) {
            return (
              '<tr class="is-hoverable">' +
              '<td data-label="Siswa &amp; Mapel"><div class="ed-row-main"><span class="dark-sq">' + U.esc(U.getInitials(it.siswa.nama_lengkap)) + '</span>' +
              '<div><p class="ed-row-title">' + U.esc(it.siswa.nama_lengkap) + '</p><p class="ed-row-meta">' + U.esc(it.detailLine) + '</p></div></div></td>' +
              '<td data-label="Akhir" class="tabular-nums"><strong>' + it.akhir + '</strong></td>' +
              '<td data-label="Status"><span style="font-weight:700;color:' + (it.isRem ? 'var(--remidi-fg)' : 'var(--mint-fg)') + ';">' + (it.isRem ? 'Remidi' : 'Tuntas') + '</span></td>' +
              '<td data-label="Selisih" class="tabular-nums" style="color:var(--text-muted);font-size:0.75rem;">' + (it.diff >= 0 ? ('+' + it.diff) : it.diff) + ' KKTP</td>' +
              '<td data-label="e-Rapor"><div class="cell-actions">' +
              '<button type="button" class="btn btn-sm btn-soft" data-edit-nilai="' + U.esc(it.siswa.id_siswa) + '">Ubah</button>' +
              '<button type="button" class="btn btn-sm btn-sky" data-pick-rapor="' + U.esc(it.siswa.id_siswa) + '">Rapor</button>' +
              '</div></td>' +
              '</tr>'
            );
          }).join('');
          return '<div class="ed-table-scroll"><table class="ed-table ed-table-responsive"><thead><tr><th>Siswa &amp; Mapel</th><th>Akhir</th><th>Status</th><th>Selisih</th><th>e-Rapor</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
        })();

    container.innerHTML =
      '<section aria-label="Leger Nilai dan e-Rapor">' +
      '<div class="ed-top-grid">' +
      '<div class="ed-col-left">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Rata-Rata Capaian Kelas</h2>' +
      (!isMapel
        ? '<div class="mode-seg seg-dark-active"><button type="button" class="seg-btn ' + (viewMode === 'per-mapel' ? 'is-active' : '') + '" data-leg-mode="per-mapel">Per Mapel</button>' +
          '<button type="button" class="seg-btn ' + (viewMode === 'lintas-mapel' ? 'is-active' : '') + '" data-leg-mode="lintas-mapel">Lintas Mapel</button></div>'
        : '') +
      '</div>' +
      '<div class="sky-hero">' +
      '<div class="sky-hero-head">' +
      '<div><p class="hero-big-num tabular-nums">' + (Math.round(totalAvg * 10) / 10) + ' / 100</p><p class="hero-sub">Rata-rata kelas &bull; KKTP ' + kkm + '</p></div>' +
      '<span class="hero-dark-pill tabular-nums">' + tuntasTotal + '/' + rowItems.length + ' Tuntas</span>' +
      '</div>' +
      '<div class="spark-box">' +
      UI.renderSparklineSvg(mapelSparkPoints, {
        minVal: 60,
        maxVal: 100,
        targetVal: kkm,
        targetLabel: 'KKTP ' + kkm,
        tooltipText: activeSparkPt.label + ' \u2022 ' + activeSparkPt.val,
        ariaLabel: 'Capaian nilai per mata pelajaran'
      }) +
      '</div>' +
      '<div class="tf-row">' +
      '<button type="button" class="tf-btn ' + (selectedMapelKode === 'ALL' ? 'is-active' : '') + '" data-leg-mapel="ALL">SEMUA MAPEL</button>' +
      mapels.map(function (m) {
        return '<button type="button" class="tf-btn ' + (selectedMapelKode === m.kode ? 'is-active' : '') + '" data-leg-mapel="' + U.esc(m.kode) + '">' + U.esc(m.singkat.toUpperCase()) + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-col-right">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Status Ketuntasan</h2></div>' +
      '<div class="pastel-trio">' +
      '<div class="pastel-card mint"><div><p class="pastel-val tabular-nums">' + tuntasTotal + ' Siswa</p><p class="pastel-sub">Tuntas KKTP</p></div>' +
      '<div class="pastel-foot"><span class="white-sq"><i data-lucide="check"></i></span><span class="pastel-tag">' + pctTuntas + '%</span></div></div>' +
      '<div class="pastel-card lavender"><div><p class="pastel-val tabular-nums">' + remidiTotal + ' Siswa</p><p class="pastel-sub">Perlu Remidi</p></div>' +
      '<div class="pastel-foot"><span class="white-sq">!</span><span class="pastel-tag">' + pctRem + '%</span></div></div>' +
      '<div class="pastel-card cream"><div><p class="pastel-val tabular-nums">' + activeSiswa.length + ' Draf</p><p class="pastel-sub">Catatan e-Rapor</p></div>' +
      '<div class="pastel-foot"><span class="white-sq"><i data-lucide="file-text"></i></span><span class="pastel-tag">Siap Salin</span></div></div>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-bottom-grid">' +
      '<div>' +
      '<div class="ed-table-toolbar">' +
      '<h2 class="ed-sec-title">Leger Nilai</h2>' +
      '<div class="ed-toolbar-actions">' +
      '<input type="search" id="inp-leg-search" class="ed-search-input" value="' + U.esc(searchQuery) + '" placeholder="Cari siswa...">' +
      '<button type="button" id="btn-leg-import" class="btn btn-sm">Impor Nilai XLS</button>' +
      '<button type="button" id="btn-leg-input" class="btn btn-sm btn-primary">+ Input Nilai</button>' +
      '<button type="button" id="btn-leg-remidi" class="btn btn-sm ' + (remidiOnly ? 'btn-danger' : '') + '">Filter Remidi (' + remidiTotal + ')</button>' +
      '<button type="button" id="btn-leg-excel" class="btn btn-sm">Ekspor Excel</button>' +
      '</div>' +
      '</div>' +
      tableHtml +
      '</div>' +

      '<div class="dark-action-card">' +
      '<div class="stack-sm">' +
      '<h3>Catatan Siap Salin ke e-Rapor</h3>' +
      '<p>&ldquo;' + U.esc(autoNoteText) + '&rdquo;</p>' +
      '</div>' +
      '<button type="button" id="btn-leg-copy-rapor" class="btn btn-sky">Salin ke e-Rapor</button>' +
      '</div>' +
      '</div>' +
      '</section>';

    UI.refreshIcons(container);

    container.querySelectorAll('[data-leg-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        viewMode = btn.getAttribute('data-leg-mode');
        render(container, data, settings);
      });
    });

    container.querySelectorAll('[data-leg-mapel]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedMapelKode = btn.getAttribute('data-leg-mapel');
        render(container, data, settings);
      });
    });

    container.querySelector('#inp-leg-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      render(container, data, settings);
      const el = container.querySelector('#inp-leg-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });

    container.querySelector('#btn-leg-import').addEventListener('click', function () {
      openImportNilaiModal(data, settings, jenjang);
    });

    container.querySelector('#btn-leg-input').addEventListener('click', function () {
      openModal02InputNilai(prevItem ? prevItem.siswa : activeSiswa[0], settings, jenjang, focusMapel);
    });

    container.querySelector('#btn-leg-remidi').addEventListener('click', function () {
      remidiOnly = !remidiOnly;
      render(container, data, settings);
    });

    container.querySelector('#btn-leg-excel').addEventListener('click', function () {
      const headers = ['NIS', 'Nama Siswa', 'Nilai Akhir', 'Status', 'Selisih KKTP'];
      const rows = rowItems.map(function (it) {
        return [it.siswa.nis || '-', it.siswa.nama_lengkap, it.akhir, it.isRem ? 'Remidi' : 'Tuntas', it.diff];
      });
      UI.exportCSV('leger-nilai-' + settings.nama_kelas + '.csv', headers, rows);
    });

    container.querySelectorAll('[data-edit-nilai]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-edit-nilai');
        const found = activeSiswa.find(function (s) { return s.id_siswa === sid; });
        openModal02InputNilai(found, settings, jenjang, focusMapel);
      });
    });

    container.querySelectorAll('[data-pick-rapor]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        previewStudentId = btn.getAttribute('data-pick-rapor');
        render(container, data, settings);
      });
    });

    container.querySelector('#btn-leg-copy-rapor').addEventListener('click', function () {
      UI.copyToClipboard(autoNoteText, 'Deskripsi e-Rapor disalin ke papan klip.');
    });
  }

  AWK.Views = AWK.Views || {};
  AWK.Views.nilai = {
    title: 'Leger Nilai & e-Rapor',
    render: render,
    unmount: function () {}
  };
})(window);
