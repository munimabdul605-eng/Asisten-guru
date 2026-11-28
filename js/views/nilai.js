/**
 * View Modul 2: Leger Nilai & e-Rapor
 * Mendukung Per Mapel (Komponen F/STS/SAS), Lintas Mapel (Matriks SD/SMP),
 * Kalkulator Skor Soal (PG & Essay), Impor AI (Upload File & CSV 4 Kolom),
 * Bobot 40/40/20, Sinkronisasi Kehadiran 6 Bulan, dan Ekspor Laporan.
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
  let activeSchemeId = '25-10';

  // =========================================================================
  // 1. MODAL INPUT NILAI SISWA INDIVIDUAL
  // =========================================================================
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
      '<div class="field"><label class="field-label" for="m2-f">Formatif / Harian (' + bf + '%)</label><input type="number" min="0" max="100" id="m2-f" class="input tabular-nums" style="text-align:center;font-weight:800;font-size:1rem;" value="' + init.f + '"></div>' +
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
          const isRem = akhir < kkm;
          const pred = U.calcPredikat(akhir, kkm);

          calcBox.innerHTML =
            '<div><p style="font-size:0.75rem;font-weight:700;color:var(--sky-cta-fg);margin:0;">NILAI AKHIR / CAPAIAN</p>' +
            '<p style="font-size:0.72rem;color:var(--text-muted);margin:2px 0 0;">F(' + pF + ') + STS(' + pSts + ') + SAS(' + pSas + ')' + (bh > 0 ? (' + H(' + pH + ')') : '') + '</p></div>' +
            '<div style="text-align:right;"><span class="tabular-nums" style="font-size:1.35rem;font-weight:900;' + (isRem ? 'color:var(--remidi-fg);' : 'color:var(--mint-fg);') + '">' + akhir + '</span>' +
            '<span style="font-size:0.78rem;font-weight:800;margin-left:6px;padding:3px 8px;border-radius:999px;' + (isRem ? 'background:var(--remidi-bg);color:var(--remidi-fg);' : 'background:var(--mint-bg);color:var(--mint-fg);') + '">' + pred + ' (' + (isRem ? 'Remidi' : 'Tuntas') + ')</span></div>';

          const nextScores = Object.assign({}, (scInfo.row && scInfo.row.mapel_scores) || {}, { [targetMapel.kode]: akhir });
          const sumAll = isMapel ? null : U.calcMapelSummary({ mapel_scores: nextScores, n_akhir: akhir }, jenjang, kkm, settings);
          if (!taDesc.dataset.manual) {
            taDesc.value = AWK.API.composeLocalRaportNote({
              nama_lengkap: currentSiswa.nama_lengkap,
              nama_mapel: targetMapel.nama,
              n_tugas: f,
              n_uts: sts,
              n_uas: sas,
              n_akhir: sumAll ? sumAll.rataRata : akhir,
              predikat: U.calcPredikat(sumAll ? sumAll.rataRata : akhir, kkm),
              peringkat: '#1',
              total_siswa: activeSiswa.length,
              kehadiran_persen: attPct,
              mapel_scores: nextScores,
              mapel_tertinggi: sumAll ? sumAll.highestList : [{ nama: targetMapel.nama, nilai: akhir }],
              mapel_remidi: sumAll ? sumAll.remidiList : (isRem ? [{ nama: targetMapel.nama, singkat: targetMapel.singkat, nilai: akhir }] : []),
              jurnal: (data.jurnal || []).filter(function (j) { return j.id_siswa === currentSiswa.id_siswa; })
            }, kkm, jenjang);
          }
        }

        [inpF, inpSts, inpSas].forEach(function (inp) {
          inp.addEventListener('input', updateLive);
        });
        taDesc.addEventListener('input', function () { taDesc.dataset.manual = '1'; });

        dialog.querySelector('#btn-m2-copy-desc').addEventListener('click', function () {
          UI.copyToClipboard(taDesc.value, 'Deskripsi e-Rapor disalin.');
        });

        if (!isMapel) {
          UI.mountCustomSelect(dialog.querySelector('#m2-mapel-picker'), {
            id: 'm2-mapel-sel',
            label: 'Mata Pelajaran',
            value: targetMapel.kode,
            options: mapels.map(function (m) { return { value: m.kode, label: m.nama }; }),
            onChange: function (mkode) {
              const foundM = mapels.find(function (m) { return m.kode === mkode; });
              if (foundM) {
                targetMapel = foundM;
                metaEl.textContent = 'Kelas ' + settings.nama_kelas + ' \u2022 ' + targetMapel.nama + ' \u2022 KKTP ' + kkm;
                const sc = getStudentScores(currentSiswa, targetMapel);
                inpF.value = sc.f;
                inpSts.value = sc.sts;
                inpSas.value = sc.sas;
                taDesc.dataset.manual = '';
                updateLive();
              }
            }
          });
        }

        UI.mountCustomSelect(dialog.querySelector('#m2-stu-picker'), {
          id: 'm2-stu-sel',
          label: 'Pilih Siswa',
          value: currentSiswa.id_siswa,
          options: activeSiswa.map(function (s) { return { value: s.id_siswa, label: s.nama_lengkap }; }),
          onChange: function (sid) {
            const foundS = activeSiswa.find(function (s) { return s.id_siswa === sid; });
            if (foundS) {
              currentSiswa = foundS;
              dialog.querySelector('#m2-avatar').textContent = U.getInitials(currentSiswa.nama_lengkap);
              dialog.querySelector('#m2-stu-name').textContent = currentSiswa.nama_lengkap;
              metaEl.textContent = 'Kelas ' + settings.nama_kelas + ' \u2022 ' + targetMapel.nama + ' \u2022 KKTP ' + kkm;
              const sc = getStudentScores(currentSiswa, targetMapel);
              inpF.value = sc.f;
              inpSts.value = sc.sts;
              inpSas.value = sc.sas;
              taDesc.dataset.manual = '';
              updateLive();
            }
          }
        });

        updateLive();

        dialog.querySelector('#btn-m2-save').addEventListener('click', async function () {
          const f = U.clampScore(inpF.value);
          const sts = U.clampScore(inpSts.value);
          const sas = U.clampScore(inpSas.value);
          const scInfo = getStudentScores(currentSiswa, targetMapel);
          const attPct = scInfo.attPct;
          const total = bf + bsts + bsas + bh || 100;
          const akhir = Math.round(((f * bf + sts * bsts + sas * bsas + attPct * bh) / total) * 10) / 10;
          const curRow = (data.nilai || []).find(function (n) { return n.id_siswa === currentSiswa.id_siswa; }) || {};

          if (isMapel) {
            await AWK.API.request('saveNilai', {
              id_siswa: currentSiswa.id_siswa,
              nama_siswa: currentSiswa.nama_lengkap,
              n_tugas: f,
              n_uts: sts,
              n_uas: sas,
              n_kehadiran: attPct,
              n_akhir: akhir,
              predikat: U.calcPredikat(akhir, kkm),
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
              akhir: akhir,
              catatan_raport: taDesc.value.trim()
            });
          } else {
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

  // =========================================================================
  // 2. KALKULATOR SKOR SOAL (PG & ESSAY) - PRESET STANDAR MDTA
  // =========================================================================
  function openKalkulatorSkorModal(data, settings, jenjang, focusMapel) {
    const activeSiswa = U.getActiveSiswa(data);
    const kkm = U.parseNum(settings.kkm, 75);
    const schemes = U.UAS_SCHEMES || [];
    let curScheme = schemes.find(function (s) { return s.id === activeSchemeId; }) || schemes[0];

    const schemeBtns = schemes.map(function (s) {
      return '<button type="button" class="calc-scheme-btn' + (s.id === curScheme.id ? ' is-active' : '') + '" data-scheme-id="' + U.esc(s.id) + '">' + U.esc(s.label) + '</button>';
    }).join('');

    const bodyHtml =
      '<div class="stack-md">' +
      '<div class="calc-scheme-bar" id="calc-schemes-wrap">' + schemeBtns + '</div>' +

      '<div id="calc-custom-box" class="calc-custom-card" ' + (curScheme.id === 'custom' ? '' : 'hidden') + '>' +
      '<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;">' +
      '<div class="field"><label class="field-label" for="inp-c-pg">Maks PG</label><input type="number" id="inp-c-pg" class="input tabular-nums" min="1" value="' + curScheme.maxPg + '"></div>' +
      '<div class="field"><label class="field-label" for="inp-c-es">Maks Essay</label><input type="number" id="inp-c-es" class="input tabular-nums" min="1" value="' + curScheme.maxEssay + '"></div>' +
      '<div class="field"><label class="field-label" for="inp-c-pw">Bobot PG (%)</label><input type="number" id="inp-c-pw" class="input tabular-nums" min="0" max="100" value="' + curScheme.bobotPg + '"></div>' +
      '<div class="field"><label class="field-label" for="inp-c-ew">Bobot Essay (%)</label><input type="number" id="inp-c-ew" class="input tabular-nums" min="0" max="100" value="' + curScheme.bobotEssay + '"></div>' +
      '</div>' +
      '</div>' +

      '<div class="calc-formula-banner">' +
      '<span id="calc-formula-text">Rumus Aktif: ' + curScheme.maxPg + ' PG (' + curScheme.bobotPg + '%) + ' + curScheme.maxEssay + ' Essay (' + curScheme.bobotEssay + '%)</span>' +
      '<span id="calc-limits-badge" class="badge" style="background:#FFFFFF;color:var(--sky-cta-fg);font-size:0.7rem;font-weight:700;">Maks Skor 100</span>' +
      '</div>' +

      '<div class="ed-table-scroll" style="max-height:380px;overflow-y:auto;">' +
      '<table class="ed-table ed-table-responsive" id="table-calc-roster">' +
      '<thead><tr><th>No</th><th>Nama Siswa</th><th>PG Benar</th><th>Essay Benar</th><th>Setengah (0.5x)</th><th>Skor Akhir</th><th>Predikat</th></tr></thead>' +
      '<tbody>' +
      activeSiswa.map(function (s, idx) {
        return (
          '<tr data-stu-row="' + U.esc(s.id_siswa) + '">' +
          '<td class="tabular-nums" style="text-align:center;width:40px;">' + (idx + 1) + '</td>' +
          '<td><strong>' + U.esc(s.nama_lengkap) + '</strong><br><span style="font-size:0.72rem;color:var(--text-muted);">NIS: ' + U.esc(s.nis || '-') + '</span></td>' +
          '<td><input type="number" class="input tabular-nums calc-pg" min="0" max="' + curScheme.maxPg + '" value="20" style="text-align:center;min-width:64px;"></td>' +
          '<td><input type="number" class="input tabular-nums calc-es" min="0" max="' + curScheme.maxEssay + '" value="8" style="text-align:center;min-width:64px;"></td>' +
          '<td><input type="number" class="input tabular-nums calc-half" min="0" max="' + curScheme.maxEssay + '" value="0" style="text-align:center;min-width:64px;"></td>' +
          '<td class="tabular-nums" style="text-align:center;"><strong class="calc-final" style="font-size:1.05rem;">-</strong></td>' +
          '<td style="text-align:center;"><span class="calc-pred badge" style="font-size:0.72rem;font-weight:800;">-</span></td>' +
          '</tr>'
        );
      }).join('') +
      '</tbody>' +
      '</table>' +
      '</div>' +
      '</div>';

    UI.openModal({
      title: 'Kalkulator Skor Soal (PG & Essay)',
      subtitle: 'Skema proporsi penilaian otomatis untuk ' + activeSiswa.length + ' siswa kelas ' + settings.nama_kelas,
      bodyHtml: bodyHtml,
      widthClass: 'modal-xl',
      footerHtml:
        '<button type="button" class="btn btn-soft" data-modal-close>Tutup</button>' +
        '<button type="button" id="btn-calc-apply" class="btn btn-primary"><i data-lucide="check-check"></i> Salin ke Nilai / Leger</button>',
      onMount: function (dialog, close) {
        const customBox = dialog.querySelector('#calc-custom-box');
        const formulaTxt = dialog.querySelector('#calc-formula-text');
        const inpCPg = dialog.querySelector('#inp-c-pg');
        const inpCEs = dialog.querySelector('#inp-c-es');
        const inpCPw = dialog.querySelector('#inp-c-pw');
        const inpCEw = dialog.querySelector('#inp-c-ew');

        function getActiveScheme() {
          if (activeSchemeId === 'custom') {
            const mPg = Math.max(1, U.parseNum(inpCPg.value, 25));
            const mEs = Math.max(1, U.parseNum(inpCEs.value, 10));
            const bPg = Math.max(0, U.parseNum(inpCPw.value, 70));
            const bEs = Math.max(0, U.parseNum(inpCEw.value, 30));
            return {
              id: 'custom',
              label: 'Skema Kustom',
              maxPg: mPg,
              maxEssay: mEs,
              bobotPg: bPg,
              bobotEssay: bEs
            };
          }
          return schemes.find(function (s) { return s.id === activeSchemeId; }) || schemes[0];
        }

        function recalculateAll() {
          const scheme = getActiveScheme();
          formulaTxt.textContent = 'Rumus Aktif: ' + scheme.maxPg + ' PG (' + scheme.bobotPg + '%) + ' + scheme.maxEssay + ' Essay (' + scheme.bobotEssay + '%)';

          dialog.querySelectorAll('#table-calc-roster tbody tr').forEach(function (row) {
            const pgInp = row.querySelector('.calc-pg');
            const esInp = row.querySelector('.calc-es');
            const halfInp = row.querySelector('.calc-half');
            const finalEl = row.querySelector('.calc-final');
            const predEl = row.querySelector('.calc-pred');

            pgInp.max = scheme.maxPg;
            esInp.max = scheme.maxEssay;
            halfInp.max = scheme.maxEssay;

            const res = U.computeUasScore(pgInp.value, esInp.value, halfInp.value, scheme, kkm);
            finalEl.textContent = res.nilaiAkhir;
            finalEl.style.color = res.isTuntas ? 'var(--mint-fg)' : 'var(--remidi-fg)';

            predEl.textContent = res.predikat + ' (' + (res.isTuntas ? 'Tuntas' : 'Remidi') + ')';
            predEl.style.background = res.isTuntas ? 'var(--mint-bg)' : 'var(--remidi-bg)';
            predEl.style.color = res.isTuntas ? 'var(--mint-fg)' : 'var(--remidi-fg)';
          });
        }

        dialog.querySelectorAll('.calc-scheme-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            dialog.querySelectorAll('.calc-scheme-btn').forEach(function (b) { b.classList.remove('is-active'); });
            btn.classList.add('is-active');
            activeSchemeId = btn.getAttribute('data-scheme-id');
            customBox.hidden = activeSchemeId !== 'custom';
            recalculateAll();
          });
        });

        [inpCPg, inpCEs, inpCPw, inpCEw].forEach(function (inp) {
          inp.addEventListener('input', recalculateAll);
        });

        dialog.querySelectorAll('.calc-pg, .calc-es, .calc-half').forEach(function (inp) {
          inp.addEventListener('input', recalculateAll);
        });

        recalculateAll();

        dialog.querySelector('#btn-calc-apply').addEventListener('click', async function () {
          const scheme = getActiveScheme();
          const items = [];
          dialog.querySelectorAll('#table-calc-roster tbody tr').forEach(function (row) {
            const sid = row.getAttribute('data-stu-row');
            const s = activeSiswa.find(function (it) { return it.id_siswa === sid; });
            const pgInp = row.querySelector('.calc-pg');
            const esInp = row.querySelector('.calc-es');
            const halfInp = row.querySelector('.calc-half');
            const res = U.computeUasScore(pgInp.value, esInp.value, halfInp.value, scheme, kkm);
            if (s) {
              items.push({
                id_siswa: s.id_siswa,
                nama_siswa: s.nama_lengkap,
                score: res.nilaiAkhir,
                predikat: res.predikat
              });
            }
          });

          if (jenjang === 'mapel') {
            const batch = items.map(function (it) {
              return { id_siswa: it.id_siswa, nama_siswa: it.nama_siswa, n_uas: it.score };
            });
            await AWK.API.request('batchSaveNilai', { items: batch });
          } else if (jenjang === 'sd') {
            const batch = items.map(function (it) {
              return { id_siswa: it.id_siswa, nama_siswa: it.nama_siswa, sas: it.score };
            });
            await AWK.API.request('batchSaveNilaiMapelSd', { mapel_kode: focusMapel.kode, items: batch });
          } else {
            const batch = items.map(function (it) {
              return { id_siswa: it.id_siswa, nama_siswa: it.nama_siswa, mapel_scores: { [focusMapel.kode]: it.score } };
            });
            await AWK.API.request('batchSaveNilaiMatriksSmp', { items: batch });
          }

          UI.showToast('Skor ' + items.length + ' siswa berhasil disalin ke Leger ' + focusMapel.singkat + '.', 'success');
          close();
        });
      }
    });
  }

  // =========================================================================
  // 3. ASISTEN IMPOR NILAI AI (2 METODE: FILE PDF/FOTO & RAW CSV)
  // =========================================================================
  function openImportNilaiModal(data, settings, jenjang) {
    const cfg = U.getJenjangConfig(jenjang);
    const activeSiswa = U.getActiveSiswa(data);

    const bodyHtml =
      '<div class="stack-md">' +
      '<div class="drive-category-tabs" id="import-mode-tabs">' +
      '<button type="button" class="drive-cat-btn is-active" data-imp-tab="file"><i data-lucide="upload-cloud"></i> Unggah PDF / Foto Nilai (AI)</button>' +
      '<button type="button" class="drive-cat-btn" data-imp-tab="csv"><i data-lucide="file-text"></i> Tempel Teks CSV (4 Kolom)</button>' +
      '</div>' +

      '<!-- TAB 1: FILE UPLOAD KE GEMINI 2.5 FLASH -->' +
      '<div id="pane-imp-file" class="stack-sm">' +
      '<p class="field-hint">Unggah foto berkas atau PDF daftar nilai (maks 6 MB). Berkas akan otomatis dianalisis oleh AI dan salinannya diarsipkan ke Google Drive folder <strong>Upload_Nilai_AI</strong>.</p>' +
      '<div style="border:2px dashed var(--border-strong);border-radius:18px;padding:24px;text-align:center;background:var(--bg-soft);cursor:pointer;" id="file-drop-zone">' +
      '<i data-lucide="file-up" style="width:36px;height:36px;color:var(--sky-cta-fg);margin-bottom:8px;"></i>' +
      '<p style="font-weight:700;margin:0;color:var(--text-primary);">Pilih atau Seret Foto / PDF Nilai</p>' +
      '<p style="font-size:0.75rem;color:var(--text-muted);margin:4px 0 0;">Format didukung: PNG, JPG, PDF (maks 6 MB)</p>' +
      '<input type="file" id="inp-imp-file" accept="image/jpeg,image/png,application/pdf" style="display:none;" />' +
      '</div>' +
      '<div id="file-selected-info" class="inline-alert inline-alert-info" hidden>' +
      '<i data-lucide="file-check"></i> <span id="file-name-label">-</span>' +
      '</div>' +
      '</div>' +

      '<!-- TAB 2: TEMPEL TEKS MENTAH CSV 4 KOLOM -->' +
      '<div id="pane-imp-csv" class="stack-sm" hidden>' +
      '<p class="field-hint">Tempel data teks mentah format: <strong>Nama Siswa, Harian, UAS, Kehadiran</strong></p>' +
      '<textarea id="ta-csv-import" class="textarea" rows="5" placeholder="Adinda Kirana Putri, 88, 90, 95&#10;Bintang Pratama, 82, 85, 90"></textarea>' +
      '<div style="display:flex;justify-content:flex-end;">' +
      '<button type="button" id="btn-parse-csv-local" class="btn btn-sm btn-sky"><i data-lucide="table"></i> Urai Teks CSV Lokal</button>' +
      '</div>' +
      '</div>' +

      '<div id="import-preview-box" class="stack-sm" hidden>' +
      '<h4 style="font-size:0.86rem;font-weight:700;margin:0;">Pratinjau Hasil Pemetaan (<span id="imp-match-count">0</span> Siswa)</h4>' +
      '<div class="ed-table-scroll" style="max-height:220px;overflow-y:auto;">' +
      '<table class="ed-table ed-table-responsive" id="table-imp-preview">' +
      '<thead><tr><th>Nama Siswa</th><th>Harian / Formatif</th><th>UAS / SAS</th><th>Kehadiran</th></tr></thead>' +
      '<tbody></tbody>' +
      '</table>' +
      '</div>' +
      '</div>' +
      '</div>';

    UI.openModal({
      title: 'Asisten Impor Nilai AI & CSV',
      subtitle: 'Dukungan berkas PDF/Foto via Gemini 2.5 Flash & Pemetaan CSV 4 Kolom',
      bodyHtml: bodyHtml,
      widthClass: 'modal-lg',
      footerHtml:
        '<button type="button" class="btn btn-soft" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-run-import" class="btn btn-primary" disabled><i data-lucide="check"></i> Proses &amp; Isi Tabel</button>',
      onMount: function (dialog, close) {
        let activeTab = 'file';
        let stagedFile = null;
        let stagedItems = [];

        const tabFile = dialog.querySelector('[data-imp-tab="file"]');
        const tabCsv = dialog.querySelector('[data-imp-tab="csv"]');
        const paneFile = dialog.querySelector('#pane-imp-file');
        const paneCsv = dialog.querySelector('#pane-imp-csv');
        const dropZone = dialog.querySelector('#file-drop-zone');
        const fileInp = dialog.querySelector('#inp-imp-file');
        const fileInfo = dialog.querySelector('#file-selected-info');
        const fileNameLbl = dialog.querySelector('#file-name-label');
        const previewBox = dialog.querySelector('#import-preview-box');
        const matchCountEl = dialog.querySelector('#imp-match-count');
        const previewTableBody = dialog.querySelector('#table-imp-preview tbody');
        const runBtn = dialog.querySelector('#btn-run-import');

        function switchTab(t) {
          activeTab = t;
          tabFile.classList.toggle('is-active', t === 'file');
          tabCsv.classList.toggle('is-active', t === 'csv');
          paneFile.hidden = t !== 'file';
          paneCsv.hidden = t !== 'csv';
        }

        tabFile.addEventListener('click', function () { switchTab('file'); });
        tabCsv.addEventListener('click', function () { switchTab('csv'); });

        dropZone.addEventListener('click', function () { fileInp.click(); });
        dropZone.addEventListener('dragover', function (e) { e.preventDefault(); dropZone.style.borderColor = 'var(--sky-cta-fg)'; });
        dropZone.addEventListener('dragleave', function () { dropZone.style.borderColor = 'var(--border-strong)'; });
        dropZone.addEventListener('drop', function (e) {
          e.preventDefault();
          dropZone.style.borderColor = 'var(--border-strong)';
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFileSelect(e.dataTransfer.files[0]);
          }
        });

        fileInp.addEventListener('change', function () {
          if (fileInp.files && fileInp.files[0]) {
            handleFileSelect(fileInp.files[0]);
          }
        });

        function handleFileSelect(file) {
          if (file.size > 6 * 1024 * 1024) {
            UI.showToast('Ukuran berkas melebihi batas maksimal 6 MB.', 'warn');
            return;
          }
          stagedFile = file;
          fileNameLbl.textContent = file.name + ' (' + Math.round(file.size / 1024) + ' KB)';
          fileInfo.hidden = false;
          runBtn.disabled = false;
          runBtn.innerHTML = '<i data-lucide="sparkles"></i> Analisis Berkas dengan AI Gemini';
          UI.refreshIcons(dialog);
        }

        dialog.querySelector('#btn-parse-csv-local').addEventListener('click', function () {
          const raw = dialog.querySelector('#ta-csv-import').value.trim();
          if (!raw) {
            UI.showToast('Tempelkan teks mentah nilai terlebih dahulu.', 'warn');
            return;
          }
          const lines = raw.split(/\r?\n/).filter(Boolean);
          stagedItems = [];
          lines.forEach(function (line) {
            const parts = line.split(/[,;\t]/).map(function (p) { return p.trim(); });
            if (parts.length >= 2) {
              const nameGuess = parts[0];
              const harian = U.parseNum(parts[1], 80);
              const uas = U.parseNum(parts[2], harian);
              const hadir = U.parseNum(parts[3], 95);
              const matchedStu = activeSiswa.find(function (s) {
                return s.nama_lengkap.toLowerCase().includes(nameGuess.toLowerCase()) ||
                  nameGuess.toLowerCase().includes(s.nama_lengkap.toLowerCase());
              });
              if (matchedStu) {
                stagedItems.push({
                  siswa: matchedStu,
                  harian: harian,
                  uas: uas,
                  kehadiran: hadir
                });
              }
            }
          });

          if (stagedItems.length === 0) {
            UI.showToast('Tidak ada nama siswa yang cocok dengan data kelas.', 'warn');
            return;
          }

          matchCountEl.textContent = stagedItems.length;
          previewTableBody.innerHTML = stagedItems.map(function (it) {
            return (
              '<tr>' +
              '<td><strong>' + U.esc(it.siswa.nama_lengkap) + '</strong></td>' +
              '<td class="tabular-nums">' + it.harian + '</td>' +
              '<td class="tabular-nums">' + it.uas + '</td>' +
              '<td class="tabular-nums">' + it.kehadiran + '%</td>' +
              '</tr>'
            );
          }).join('');

          previewBox.hidden = false;
          runBtn.disabled = false;
          runBtn.innerHTML = '<i data-lucide="check"></i> Proses &amp; Isi Tabel (' + stagedItems.length + ' Siswa)';
          UI.refreshIcons(dialog);
        });

        runBtn.addEventListener('click', async function () {
          if (activeTab === 'file' && stagedFile) {
            runBtn.disabled = true;
            runBtn.innerHTML = '<i data-lucide="loader"></i> Memproses dengan Gemini AI...';
            try {
              const reader = new FileReader();
              reader.onload = async function () {
                const base64Content = reader.result;
                const res = await AWK.API.request('aiParseNilai', {
                  fileName: stagedFile.name,
                  mimeType: stagedFile.type,
                  base64Data: base64Content,
                  jenjang: jenjang,
                  mapelKode: selectedMapelKode !== 'ALL' ? selectedMapelKode : (cfg.mapelList[0] && cfg.mapelList[0].kode)
                });
                UI.showToast('Impor AI selesai. Salinan berkas diarsipkan ke Google Drive.', 'success');
                close();
              };
              reader.readAsDataURL(stagedFile);
            } catch (err) {
              UI.showToast('Gagal memproses file AI: ' + err.message, 'warn');
              runBtn.disabled = false;
            }
          } else if (stagedItems.length > 0) {
            const focusKode = selectedMapelKode !== 'ALL' ? selectedMapelKode : cfg.mapelList[0].kode;
            if (jenjang === 'mapel') {
              const items = stagedItems.map(function (it) {
                return { id_siswa: it.siswa.id_siswa, nama_siswa: it.siswa.nama_lengkap, n_tugas: it.harian, n_uas: it.uas, n_kehadiran: it.kehadiran };
              });
              await AWK.API.request('batchSaveNilai', { items: items });
            } else if (jenjang === 'sd') {
              const items = stagedItems.map(function (it) {
                return { id_siswa: it.siswa.id_siswa, nama_siswa: it.siswa.nama_lengkap, formatif: it.harian, sas: it.uas, akhir: Math.round((it.harian * 0.4 + it.uas * 0.4 + it.kehadiran * 0.2) * 10) / 10 };
              });
              await AWK.API.request('batchSaveNilaiMapelSd', { mapel_kode: focusKode, items: items });
            } else {
              const items = stagedItems.map(function (it) {
                return { id_siswa: it.siswa.id_siswa, nama_siswa: it.siswa.nama_lengkap, mapel_scores: { [focusKode]: it.uas } };
              });
              await AWK.API.request('batchSaveNilaiMatriksSmp', { items: items });
            }
            UI.showToast(stagedItems.length + ' nilai siswa berhasil diisi ke tabel.', 'success');
            close();
          }
        });
      }
    });
  }

  // =========================================================================
  // 4. RENDER UTAMA LEGER NILAI
  // =========================================================================
  function render(container, data, settings) {
    const activeSiswa = U.getActiveSiswa(data);
    const jenjang = AWK.Store.getJenjang();
    const isSd = jenjang === 'sd';
    const isMapel = jenjang === 'mapel';
    const cfg = U.getJenjangConfig(jenjang);
    const kkm = U.parseNum(settings.kkm, cfg.defaultSettings.kkm);

    const mapels = U.getEffectiveMapelList(jenjang, settings);
    if (selectedMapelKode !== 'ALL' && !mapels.some(function (m) { return m.kode === selectedMapelKode; })) {
      selectedMapelKode = 'ALL';
    }
    const focusMapel = mapels.find(function (m) { return m.kode === selectedMapelKode; }) || mapels[0] || { kode: 'MTK', nama: 'Matematika', singkat: 'MTK' };

    const nilaiMap = {};
    (data.nilai || []).forEach(function (n) { nilaiMap[n.id_siswa] = n; });
    const rankings = U.computeClassRankings(data.nilai || [], activeSiswa, jenjang, kkm, settings);

    const mapelSparkPoints = mapels.map(function (m) {
      let sum = 0;
      let count = 0;
      activeSiswa.forEach(function (s) {
        const row = nilaiMap[s.id_siswa];
        if (!row) return;
        if (isSd && row.mapel_detail && row.mapel_detail[m.kode]) {
          sum += U.parseNum(row.mapel_detail[m.kode].akhir, 0);
          count++;
        } else if (row.mapel_scores && row.mapel_scores[m.kode] !== undefined) {
          sum += U.parseNum(row.mapel_scores[m.kode], 0);
          count++;
        }
      });
      const avg = count > 0 ? Math.round((sum / count) * 10) / 10 : 75;
      return { kode: m.kode, label: m.singkat, val: avg };
    });

    const totalAvg = mapelSparkPoints.reduce(function (a, b) { return a + b.val; }, 0) / Math.max(1, mapelSparkPoints.length);
    const activeSparkPt = mapelSparkPoints.find(function (p) { return p.kode === focusMapel.kode; }) || mapelSparkPoints[0];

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

    // MATRIKS MULTI-MAPEL (LINTAS MAPEL) DENGAN PERBAIKAN RATA2 BEBAS NILAI TUNGGAL
    const tableHtml = viewMode === 'lintas-mapel' && !isMapel
      ? (function () {
          const headCols = mapels.map(function (m) { return '<th>' + U.esc(m.singkat) + '</th>'; }).join('');
          const rows = visibleItems.map(function (it) {
            const sc = (it.row && it.row.mapel_scores) || {};
            const det = (it.row && it.row.mapel_detail) || {};
            const cols = mapels.map(function (m) {
              let v = '-';
              if (det[m.kode] && det[m.kode].akhir !== undefined) {
                v = det[m.kode].akhir;
              } else if (sc[m.kode] !== undefined && sc[m.kode] !== null && sc[m.kode] !== '') {
                v = sc[m.kode];
              }
              const numV = Number(v);
              const isRem = !isNaN(numV) && numV < kkm;
              return '<td class="tabular-nums" style="' + (isRem ? 'color:var(--remidi-fg);font-weight:800;' : '') + '">' + v + '</td>';
            }).join('');
            const sumAll = U.calcMapelSummary(it.row, jenjang, kkm, settings);
            return (
              '<tr class="is-hoverable">' +
              '<td data-label="Siswa"><div class="ed-row-main"><span class="dark-sq">#' + it.rank + '</span>' +
              '<div><p class="ed-row-title">' + U.esc(it.siswa.nama_lengkap) + '</p></div></div></td>' +
              cols +
              '<td data-label="Rata2" class="tabular-nums"><strong>' + sumAll.rataRata + '</strong></td>' +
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
      '<button type="button" id="btn-leg-calc" class="btn btn-sm btn-sky" title="Kalkulator PG & Essay"><i data-lucide="calculator"></i> Kalkulator Skor</button>' +
      '<button type="button" id="btn-leg-import" class="btn btn-sm"><i data-lucide="sparkles"></i> Impor Nilai AI</button>' +
      '<button type="button" id="btn-leg-input" class="btn btn-sm btn-primary">+ Input Nilai</button>' +
      '<button type="button" id="btn-leg-remidi" class="btn btn-sm ' + (remidiOnly ? 'btn-danger' : '') + '">Filter Remidi (' + remidiTotal + ')</button>' +
      '<button type="button" id="btn-sync-attendance" class="btn btn-sm btn-soft" title="Hitung Kehadiran Semester"><i data-lucide="refresh-cw"></i> Sinkron Kehadiran</button>' +
      '<button type="button" id="btn-copy-wa" class="btn btn-sm btn-soft" title="Salin format WA"><i data-lucide="share-2"></i> Salin WA</button>' +
      '<button type="button" id="btn-leg-excel" class="btn btn-sm">Ekspor CSV</button>' +
      '<button type="button" id="btn-print-report" class="btn btn-sm btn-soft"><i data-lucide="printer"></i> Cetak</button>' +
      '<button type="button" id="btn-open-drive-archive" class="btn btn-sm btn-soft"><i data-lucide="archive"></i> Arsip Drive</button>' +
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

    container.querySelector('#btn-leg-calc').addEventListener('click', function () {
      openKalkulatorSkorModal(data, settings, jenjang, focusMapel);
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

    // SINKRONKAN KEHADIRAN 1 SEMESTER PENUH (6 BULAN)
    container.querySelector('#btn-sync-attendance').addEventListener('click', async function () {
      const updatedBatch = activeSiswa.map(function (s) {
        const att = U.calcAttendanceSummary(s.id_siswa, data.presensi || [], { semesterMonths: 6 });
        const curRow = nilaiMap[s.id_siswa] || {};
        const nHarian = U.parseNum(curRow.n_tugas, 80);
        const nUas = U.parseNum(curRow.n_uas, 80);
        const nHadir = att.persen;
        const nAkhir = Math.round((nHarian * 0.4 + nUas * 0.4 + nHadir * 0.2) * 10) / 10;
        return {
          id_siswa: s.id_siswa,
          nama_siswa: s.nama_lengkap,
          n_tugas: nHarian,
          n_uas: nUas,
          n_kehadiran: nHadir,
          n_akhir: nAkhir,
          predikat: U.calcPredikat(nAkhir, kkm)
        };
      });

      await AWK.API.request('batchSaveNilai', { items: updatedBatch });
      UI.showToast('Kehadiran 1 semester berhasil disinkronkan ke nilai ' + updatedBatch.length + ' siswa.', 'success');
      render(container, AWK.Store.getData(), settings);
    });

    // SALIN FORMAT WA REKAP NILAI SISWA
    container.querySelector('#btn-copy-wa').addEventListener('click', function () {
      const lines = [
        '*REKAP LEGER NILAI KELAS ' + String(settings.nama_kelas || '').toUpperCase() + '*',
        'Sekolah: ' + settings.nama_sekolah,
        'Mata Pelajaran: ' + (selectedMapelKode === 'ALL' ? 'Semua Mapel (Rata-rata)' : focusMapel.nama),
        'KKTP: ' + kkm,
        '---------------------------------------'
      ];
      visibleItems.forEach(function (it, idx) {
        lines.push((idx + 1) + '. ' + it.siswa.nama_lengkap + ' - Nilai: ' + it.akhir + ' (' + (it.isRem ? 'Remidi' : 'Tuntas') + ')');
      });
      lines.push('---------------------------------------');
      lines.push('Ketuntasan Kelas: ' + pctTuntas + '% (' + tuntasTotal + '/' + visibleItems.length + ' Siswa)');
      UI.copyToClipboard(lines.join('\n'), 'Format laporan WhatsApp disalin ke papan klip.');
    });

    container.querySelector('#btn-leg-excel').addEventListener('click', function () {
      const headers = ['NIS', 'Nama Siswa', 'Nilai Akhir', 'Status', 'Selisih KKTP'];
      const rows = rowItems.map(function (it) {
        return [it.siswa.nis || '-', it.siswa.nama_lengkap, it.akhir, it.isRem ? 'Remidi' : 'Tuntas', it.diff];
      });
      UI.exportCSV('leger-nilai-' + settings.nama_kelas + '.csv', headers, rows);
    });

    container.querySelector('#btn-print-report').addEventListener('click', function () {
      window.print();
    });

    container.querySelector('#btn-open-drive-archive').addEventListener('click', function () {
      if (AWK.API && typeof AWK.API.openDriveArchiveModal === 'function') {
        AWK.API.openDriveArchiveModal();
      }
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
