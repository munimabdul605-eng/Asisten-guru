/**
 * Klien API Google Apps Script ('Content-Type': 'text/plain;charset=utf-8' bebas CORS)
 * serta mesin handler Dual-Mode SD/MI & SMP/SMA yang persisten di localStorage.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;

  async function postGAS(url, action, payload, timeoutMs) {
    const targetUrl = String(url || AWK.Store.getGasUrl() || '').trim();
    if (!targetUrl) {
      throw new Error('URL Web App Apps Script belum dikonfigurasi.');
    }

    const controller = new AbortController();
    const timer = setTimeout(function () {
      controller.abort();
    }, timeoutMs || 30000);

    let response;
    try {
      response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify({
          action: action,
          payload: payload || {}
        }),
        redirect: 'follow',
        signal: controller.signal
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('Waktu koneksi ke Google Apps Script habis (timeout 30 detik).');
      }
      throw new Error('Gagal menghubungi server Apps Script. Periksa koneksi internet Anda.');
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new Error('Server Apps Script mengembalikan status HTTP ' + response.status + '.');
    }

    let parsed;
    try {
      parsed = await response.json();
    } catch (e) {
      throw new Error('Respons dari Apps Script bukan JSON valid.');
    }

    if (!parsed || parsed.success !== true) {
      throw new Error((parsed && parsed.message) || 'Operasi Apps Script gagal dijalankan.');
    }

    return parsed;
  }

  async function fetchBootstrapFromGas(forceRefresh) {
    const res = await postGAS(null, 'getBootstrapData', { forceRefresh: Boolean(forceRefresh) }, 30000);
    return res.data;
  }

  async function pingUrl(url) {
    return postGAS(url, 'ping', {}, 15000);
  }

  function applyLocalMutation(action, payload) {
    let returnData = null;
    const activeJenjang = AWK.Store.getJenjang();
    const cfg = U.getJenjangConfig(activeJenjang);

    AWK.Store.mutate(function (db) {
      const settings = db.pengaturan || Object.assign({}, cfg.defaultSettings);
      const today = U.todayISO();
      const nowTime = U.nowTimeHMS();
      db.nilai = db.nilai || [];
      db.jurnal = db.jurnal || [];
      db.kas = db.kas || [];
      db.tabungan = db.tabungan || [];
      db.checklist_item = db.checklist_item || [];
      db.checklist_status = db.checklist_status || [];

      switch (action) {
        case 'saveSettings': {
          const next = Object.assign({}, settings, {
            jenjang: settings.jenjang || activeJenjang,
            nama_sekolah: U.sanitizeText(String(payload.nama_sekolah || settings.nama_sekolah).trim()),
            nama_wali_kelas: U.sanitizeText(String(payload.nama_wali_kelas || settings.nama_wali_kelas).trim()),
            nama_kelas: U.sanitizeText(String(payload.nama_kelas || settings.nama_kelas).trim()),
            semester: U.sanitizeText(String(payload.semester || settings.semester).trim()),
            tahun_ajaran: U.sanitizeText(String(payload.tahun_ajaran || settings.tahun_ajaran).trim()),
            kkm: U.parseNum(payload.kkm, settings.kkm),
            bobot_formatif: U.parseNum(payload.bobot_formatif, settings.bobot_formatif ?? 40),
            bobot_sts: U.parseNum(payload.bobot_sts, settings.bobot_sts ?? 30),
            bobot_sas: U.parseNum(payload.bobot_sas, settings.bobot_sas ?? 30),
            bobot_tugas: U.parseNum(payload.bobot_tugas, settings.bobot_tugas ?? 30),
            bobot_uts: U.parseNum(payload.bobot_uts, settings.bobot_uts ?? 25),
            bobot_uas: U.parseNum(payload.bobot_uas, settings.bobot_uas ?? 35),
            bobot_kehadiran: U.parseNum(payload.bobot_kehadiran, settings.bobot_kehadiran ?? 10),
            nominal_kas_default: U.parseNum(payload.nominal_kas_default, settings.nominal_kas_default),
            extra_mapel: Array.isArray(payload.extra_mapel) ? payload.extra_mapel : (settings.extra_mapel || [])
          });
          if (activeJenjang === 'mapel') {
            next.nama_mapel = U.sanitizeText(String(payload.nama_mapel || settings.nama_mapel || 'Matematika').trim());
          }
          db.pengaturan = next;
          const effMapels = U.getEffectiveMapelList(activeJenjang, next);

          db.nilai = db.nilai.map(function (n) {
            const copy = Object.assign({}, n, {
              periode: next.semester + ' ' + next.tahun_ajaran
            });
            if (activeJenjang === 'mapel') {
              copy.n_akhir = U.calcNilaiMapelSingle(copy, next);
              copy.mapel_scores = { MAPEL: copy.n_akhir };
              copy.predikat = U.calcPredikat(copy.n_akhir, next.kkm);
              return copy;
            }
            if (activeJenjang === 'sd' && copy.mapel_detail) {
              const nextDetail = {};
              const nextScores = Object.assign({}, copy.mapel_scores || {});
              effMapels.forEach(function (m) {
                const det = copy.mapel_detail[m.kode] || { formatif: 80, sts: 80, sas: 80, akhir: 80 };
                const comp = {
                  formatif: U.clampScore(det.formatif),
                  sts: U.clampScore(det.sts),
                  sas: U.clampScore(det.sas),
                  akhir: 0
                };
                comp.akhir = U.calcNilaiMapelSd(comp, next, copy.n_kehadiran);
                nextDetail[m.kode] = comp;
                nextScores[m.kode] = comp.akhir;
              });
              copy.mapel_detail = nextDetail;
              copy.mapel_scores = nextScores;
            }
            const sum = U.calcMapelSummary(copy, activeJenjang, next.kkm, next);
            copy.n_akhir = sum.rataRata;
            copy.predikat = sum.predikat;
            return copy;
          });
          returnData = next;
          break;
        }

        case 'saveSiswa': {
          const id = String(payload.id_siswa || '').trim() || U.generateId('SIS');
          const prefixKelas = String(settings.nama_kelas || 'KLS').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'KLS';
          const nis = String(payload.nis || '').trim();
          const rec = {
            id_siswa: id,
            nis: nis,
            nama_lengkap: U.sanitizeText(String(payload.nama_lengkap || '').trim()),
            jenis_kelamin: payload.jenis_kelamin === 'P' ? 'P' : 'L',
            nama_ortu: U.sanitizeText(String(payload.nama_ortu || '').trim()),
            no_wa_ortu: U.normalizeWa(payload.no_wa_ortu || ''),
            qr_token: String(payload.qr_token || '').trim() || ('QR-' + prefixKelas + '-' + (nis || id)),
            status: payload.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif'
          };
          const idx = db.siswa.findIndex(function (s) { return s.id_siswa === id; });
          if (idx !== -1) {
            db.siswa[idx] = rec;
            db.nilai.forEach(function (n) { if (n.id_siswa === id) n.nama_siswa = rec.nama_lengkap; });
            db.kas.forEach(function (k) { if (k.id_siswa === id) k.nama_siswa = rec.nama_lengkap; });
            db.tabungan.forEach(function (t) { if (t.id_siswa === id) t.nama_siswa = rec.nama_lengkap; });
            db.checklist_status.forEach(function (c) { if (c.id_siswa === id) c.nama_siswa = rec.nama_lengkap; });
          } else {
            db.siswa.push(rec);
            const mapel_scores = {};
            const mapel_detail = {};
            U.getEffectiveMapelList(activeJenjang, settings).forEach(function (m) {
              mapel_scores[m.kode] = 0;
              if (activeJenjang === 'sd') {
                mapel_detail[m.kode] = { formatif: 0, sts: 0, sas: 0, akhir: 0 };
              }
            });
            const nilRow = {
              id_nilai: U.generateId('NIL'),
              id_siswa: id,
              nama_siswa: rec.nama_lengkap,
              periode: settings.semester + ' ' + settings.tahun_ajaran,
              n_tugas: 0,
              n_uts: 0,
              n_uas: 0,
              n_kehadiran: 100,
              mapel_scores: mapel_scores,
              n_akhir: 0,
              predikat: U.calcPredikat(0, settings.kkm),
              catatan_raport: ''
            };
            if (activeJenjang === 'sd') {
              nilRow.mapel_detail = mapel_detail;
            }
            db.nilai.push(nilRow);
            db.checklist_item.forEach(function (item) {
              db.checklist_status.push({
                id_status: U.generateId('CKS'),
                id_item: item.id_item,
                id_siswa: id,
                nama_siswa: rec.nama_lengkap,
                sudah_kumpul: false,
                tanggal_kumpul: '',
                catatan: ''
              });
            });
          }
          returnData = rec;
          break;
        }

        case 'deleteSiswa': {
          const id = payload.id_siswa;
          db.siswa = db.siswa.filter(function (s) { return s.id_siswa !== id; });
          db.nilai = db.nilai.filter(function (n) { return n.id_siswa !== id; });
          db.tabungan = db.tabungan.filter(function (t) { return t.id_siswa !== id; });
          db.checklist_status = db.checklist_status.filter(function (c) { return c.id_siswa !== id; });
          returnData = { deletedId: id };
          break;
        }

        case 'recordPresensi': {
          const tgl = payload.tanggal || today;
          const wkt = payload.waktu || nowTime;
          const sesi = U.sanitizeText(String(payload.sesi || 'Harian').trim()) || 'Harian';
          const token = String(payload.qr_token || '').trim();
          const target = token
            ? db.siswa.find(function (s) { return s.qr_token === token || s.id_siswa === token || s.nis === token; })
            : db.siswa.find(function (s) { return s.id_siswa === payload.id_siswa; });
          if (!target) {
            throw new Error('Token QR atau data siswa tidak ditemukan di kelas ini.');
          }
          const idx = db.presensi.findIndex(function (p) {
            return p.tanggal === tgl && p.id_siswa === target.id_siswa && ((p.sesi || 'Harian') === sesi);
          });
          const duplicate = idx !== -1 && db.presensi[idx].status === (payload.status || 'Hadir') && payload.metode === 'QR';
          const rec = {
            id_presensi: idx !== -1 ? db.presensi[idx].id_presensi : U.generateId('PRS'),
            tanggal: tgl,
            waktu: wkt,
            sesi: sesi,
            id_siswa: target.id_siswa,
            nama_siswa: target.nama_lengkap,
            status: payload.status || 'Hadir',
            metode: payload.metode || 'QR',
            catatan: U.sanitizeText(String(payload.catatan || '').trim())
          };
          if (idx !== -1) db.presensi[idx] = rec;
          else db.presensi.push(rec);
          returnData = { record: rec, siswa: target, duplicate: duplicate };
          break;
        }

        case 'batchPresensi': {
          const tgl = payload.tanggal || today;
          const wkt = payload.waktu || nowTime;
          const batchSesi = U.sanitizeText(String(payload.sesi || 'Harian').trim()) || 'Harian';
          (payload.entries || []).forEach(function (entry) {
            const entrySesi = U.sanitizeText(String(entry.sesi || batchSesi).trim()) || 'Harian';
            const idx = db.presensi.findIndex(function (p) {
              return p.tanggal === tgl && p.id_siswa === entry.id_siswa && ((p.sesi || 'Harian') === entrySesi);
            });
            const rec = {
              id_presensi: idx !== -1 ? db.presensi[idx].id_presensi : U.generateId('PRS'),
              tanggal: tgl,
              waktu: entry.waktu || wkt,
              sesi: entrySesi,
              id_siswa: entry.id_siswa,
              nama_siswa: entry.nama_siswa,
              status: entry.status || 'Hadir',
              metode: entry.metode || 'Manual',
              catatan: U.sanitizeText(String(entry.catatan || '').trim())
            };
            if (idx !== -1) db.presensi[idx] = rec;
            else db.presensi.push(rec);
          });
          returnData = { tanggal: tgl, sesi: batchSesi, count: (payload.entries || []).length };
          break;
        }

        case 'saveNilaiMapelSd': {
          const idSiswa = payload.id_siswa;
          const kode = payload.mapel_kode || cfg.mapelList[0].kode;
          const idx = db.nilai.findIndex(function (n) { return n.id_siswa === idSiswa; });
          const existing = idx !== -1 ? db.nilai[idx] : {
            id_nilai: U.generateId('NIL'),
            id_siswa: idSiswa,
            nama_siswa: payload.nama_siswa || '',
            periode: settings.semester + ' ' + settings.tahun_ajaran,
            mapel_detail: {},
            mapel_scores: {},
            n_kehadiran: 100,
            catatan_raport: ''
          };
          const detail = Object.assign({}, existing.mapel_detail || {});
          const scores = Object.assign({}, existing.mapel_scores || {});
          const prevComp = detail[kode] || { formatif: 0, sts: 0, sas: 0, akhir: 0 };
          const comp = {
            formatif: U.clampScore(payload.formatif !== undefined ? payload.formatif : prevComp.formatif),
            sts: U.clampScore(payload.sts !== undefined ? payload.sts : prevComp.sts),
            sas: U.clampScore(payload.sas !== undefined ? payload.sas : prevComp.sas),
            akhir: 0
          };
          comp.akhir = U.calcNilaiMapelSd(comp, settings, existing.n_kehadiran);
          detail[kode] = comp;
          scores[kode] = comp.akhir;

          const nextRow = Object.assign({}, existing, {
            nama_siswa: payload.nama_siswa || existing.nama_siswa || '',
            periode: settings.semester + ' ' + settings.tahun_ajaran,
            mapel_detail: detail,
            mapel_scores: scores,
            catatan_raport: payload.catatan_raport !== undefined ? U.sanitizeText(payload.catatan_raport) : (existing.catatan_raport || '')
          });
          const summary = U.calcMapelSummary(nextRow, 'sd', settings.kkm, settings);
          nextRow.n_akhir = summary.rataRata;
          nextRow.predikat = summary.predikat;
          if (idx !== -1) db.nilai[idx] = nextRow;
          else db.nilai.push(nextRow);
          returnData = nextRow;
          break;
        }

        case 'batchSaveNilaiMapelSd': {
          const kode = payload.mapel_kode || cfg.mapelList[0].kode;
          (payload.items || []).forEach(function (item) {
            const idx = db.nilai.findIndex(function (n) { return n.id_siswa === item.id_siswa; });
            const existing = idx !== -1 ? db.nilai[idx] : {
              id_nilai: U.generateId('NIL'),
              id_siswa: item.id_siswa,
              nama_siswa: item.nama_siswa || item.nama_lengkap || '',
              periode: settings.semester + ' ' + settings.tahun_ajaran,
              mapel_detail: {},
              mapel_scores: {},
              n_kehadiran: 100,
              catatan_raport: ''
            };
            const detail = Object.assign({}, existing.mapel_detail || {});
            const scores = Object.assign({}, existing.mapel_scores || {});
            const prevComp = detail[kode] || { formatif: 0, sts: 0, sas: 0, akhir: 0 };
            const comp = {
              formatif: U.clampScore(item.formatif !== undefined && item.formatif !== null ? item.formatif : prevComp.formatif),
              sts: U.clampScore(item.sts !== undefined && item.sts !== null ? item.sts : prevComp.sts),
              sas: U.clampScore(item.sas !== undefined && item.sas !== null ? item.sas : prevComp.sas),
              akhir: 0
            };
            comp.akhir = U.calcNilaiMapelSd(comp, settings, existing.n_kehadiran);
            detail[kode] = comp;
            scores[kode] = comp.akhir;
            const nextRow = Object.assign({}, existing, {
              mapel_detail: detail,
              mapel_scores: scores
            });
            const summary = U.calcMapelSummary(nextRow, 'sd', settings.kkm, settings);
            nextRow.n_akhir = summary.rataRata;
            nextRow.predikat = summary.predikat;
            if (idx !== -1) db.nilai[idx] = nextRow;
            else db.nilai.push(nextRow);
          });
          returnData = { updatedCount: (payload.items || []).length };
          break;
        }

        case 'saveNilaiMatriksSmp': {
          const idSiswa = payload.id_siswa;
          const idx = db.nilai.findIndex(function (n) { return n.id_siswa === idSiswa; });
          const existing = idx !== -1 ? db.nilai[idx] : {
            id_nilai: U.generateId('NIL'),
            id_siswa: idSiswa,
            nama_siswa: payload.nama_siswa || '',
            periode: settings.semester + ' ' + settings.tahun_ajaran,
            mapel_scores: {},
            n_kehadiran: 100,
            catatan_raport: ''
          };
          const scores = Object.assign({}, existing.mapel_scores || {});
          const incomingScores = payload.mapel_scores || {};
          Object.keys(incomingScores).forEach(function (kode) {
            if (incomingScores[kode] !== undefined && incomingScores[kode] !== null && incomingScores[kode] !== '') {
              scores[kode] = U.clampScore(incomingScores[kode]);
            }
          });
          const nextRow = Object.assign({}, existing, {
            nama_siswa: payload.nama_siswa || existing.nama_siswa || '',
            periode: settings.semester + ' ' + settings.tahun_ajaran,
            mapel_scores: scores,
            catatan_raport: payload.catatan_raport !== undefined ? U.sanitizeText(payload.catatan_raport) : (existing.catatan_raport || '')
          });
          const summary = U.calcMapelSummary(nextRow, 'smp', settings.kkm, settings);
          nextRow.n_akhir = summary.rataRata;
          nextRow.n_tugas = summary.rataRata;
          nextRow.n_uts = summary.rataRata;
          nextRow.n_uas = summary.rataRata;
          nextRow.predikat = summary.predikat;
          if (idx !== -1) db.nilai[idx] = nextRow;
          else db.nilai.push(nextRow);
          returnData = nextRow;
          break;
        }

        case 'batchSaveNilaiMatriksSmp': {
          (payload.items || []).forEach(function (item) {
            const idx = db.nilai.findIndex(function (n) { return n.id_siswa === item.id_siswa; });
            const existing = idx !== -1 ? db.nilai[idx] : {
              id_nilai: U.generateId('NIL'),
              id_siswa: item.id_siswa,
              nama_siswa: item.nama_siswa || item.nama_lengkap || '',
              periode: settings.semester + ' ' + settings.tahun_ajaran,
              mapel_scores: {},
              n_kehadiran: 100,
              catatan_raport: ''
            };
            const scores = Object.assign({}, existing.mapel_scores || {});
            const inc = item.mapel_scores || {};
            Object.keys(inc).forEach(function (kode) {
              if (inc[kode] !== undefined && inc[kode] !== null && inc[kode] !== '') {
                scores[kode] = U.clampScore(inc[kode]);
              }
            });
            const nextRow = Object.assign({}, existing, {
              mapel_scores: scores,
              catatan_raport: item.catatan_raport !== undefined ? U.sanitizeText(item.catatan_raport) : (existing.catatan_raport || '')
            });
            const summary = U.calcMapelSummary(nextRow, 'smp', settings.kkm);
            nextRow.n_akhir = summary.rataRata;
            nextRow.n_tugas = summary.rataRata;
            nextRow.n_uts = summary.rataRata;
            nextRow.n_uas = summary.rataRata;
            nextRow.predikat = summary.predikat;
            if (idx !== -1) db.nilai[idx] = nextRow;
            else db.nilai.push(nextRow);
          });
          returnData = { updatedCount: (payload.items || []).length };
          break;
        }

        case 'saveNilai': {
          const id = payload.id_siswa;
          const idx = db.nilai.findIndex(function (n) { return n.id_siswa === id; });
          const existing = idx !== -1 ? db.nilai[idx] : {};
          const nextRow = Object.assign({}, existing, {
            id_nilai: existing.id_nilai || U.generateId('NIL'),
            id_siswa: id,
            nama_siswa: payload.nama_siswa || existing.nama_siswa || '',
            periode: settings.semester + ' ' + settings.tahun_ajaran,
            n_tugas: U.clampScore(payload.n_tugas !== undefined ? payload.n_tugas : existing.n_tugas),
            n_uts: U.clampScore(payload.n_uts !== undefined ? payload.n_uts : existing.n_uts),
            n_uas: U.clampScore(payload.n_uas !== undefined ? payload.n_uas : existing.n_uas),
            n_kehadiran: U.clampScore(payload.n_kehadiran !== undefined ? payload.n_kehadiran : (existing.n_kehadiran ?? 100)),
            catatan_raport: U.sanitizeText(payload.catatan_raport !== undefined ? payload.catatan_raport : (existing.catatan_raport || ''))
          });
          if (activeJenjang === 'mapel') {
            nextRow.n_akhir = U.calcNilaiMapelSingle(nextRow, settings);
            nextRow.mapel_scores = { MAPEL: nextRow.n_akhir };
            nextRow.predikat = U.calcPredikat(nextRow.n_akhir, settings.kkm);
          } else if (nextRow.mapel_scores) {
            const summary = U.calcMapelSummary(nextRow, activeJenjang, settings.kkm);
            nextRow.n_akhir = summary.rataRata;
            nextRow.predikat = summary.predikat;
          } else {
            nextRow.n_akhir = U.calcNilaiAkhir(nextRow, settings);
            nextRow.predikat = U.calcPredikat(nextRow.n_akhir, settings.kkm);
          }
          if (idx !== -1) db.nilai[idx] = nextRow;
          else db.nilai.push(nextRow);
          returnData = nextRow;
          break;
        }

        case 'batchSaveNilai': {
          (payload.items || []).forEach(function (item) {
            const idx = db.nilai.findIndex(function (n) { return n.id_siswa === item.id_siswa; });
            const existing = idx !== -1 ? db.nilai[idx] : {};
            const nextRow = Object.assign({}, existing, {
              id_nilai: existing.id_nilai || U.generateId('NIL'),
              id_siswa: item.id_siswa,
              nama_siswa: item.nama_siswa || existing.nama_siswa || '',
              periode: settings.semester + ' ' + settings.tahun_ajaran,
              n_tugas: U.clampScore(item.n_tugas !== undefined && item.n_tugas !== null ? item.n_tugas : existing.n_tugas),
              n_uts: U.clampScore(item.n_uts !== undefined && item.n_uts !== null ? item.n_uts : existing.n_uts),
              n_uas: U.clampScore(item.n_uas !== undefined && item.n_uas !== null ? item.n_uas : existing.n_uas),
              n_kehadiran: U.clampScore(item.n_kehadiran !== undefined && item.n_kehadiran !== null ? item.n_kehadiran : (existing.n_kehadiran ?? 100)),
              catatan_raport: U.sanitizeText(item.catatan_raport !== undefined ? item.catatan_raport : (existing.catatan_raport || ''))
            });
            if (activeJenjang === 'mapel') {
              nextRow.n_akhir = U.calcNilaiMapelSingle(nextRow, settings);
              nextRow.mapel_scores = { MAPEL: nextRow.n_akhir };
              nextRow.predikat = U.calcPredikat(nextRow.n_akhir, settings.kkm);
            } else if (nextRow.mapel_scores) {
              const summary = U.calcMapelSummary(nextRow, activeJenjang, settings.kkm);
              nextRow.n_akhir = summary.rataRata;
              nextRow.predikat = summary.predikat;
            } else {
              nextRow.n_akhir = U.calcNilaiAkhir(nextRow, settings);
              nextRow.predikat = U.calcPredikat(nextRow.n_akhir, settings.kkm);
            }
            if (idx !== -1) db.nilai[idx] = nextRow;
            else db.nilai.push(nextRow);
          });
          returnData = { updatedCount: (payload.items || []).length };
          break;
        }

        case 'saveJurnal': {
          const id = String(payload.id_jurnal || '').trim() || U.generateId('JRN');
          const kat = payload.kategori || cfg.jurnalKategori[0];
          const defaultStatus = /prestasi|kemajuan|kebiasaan/i.test(kat) ? 'Selesai' : 'Menunggu';
          const rec = {
            id_jurnal: id,
            tanggal: payload.tanggal || today,
            id_siswa: payload.id_siswa,
            nama_siswa: payload.nama_siswa,
            kategori: kat,
            judul: U.sanitizeText(String(payload.judul || '').trim()),
            catatan: U.sanitizeText(String(payload.catatan || '').trim()),
            tindak_lanjut: U.sanitizeText(String(payload.tindak_lanjut || '').trim()),
            status_tindak_lanjut: payload.status_tindak_lanjut || defaultStatus
          };
          const idx = db.jurnal.findIndex(function (j) { return j.id_jurnal === id; });
          if (idx !== -1) db.jurnal[idx] = rec;
          else db.jurnal.unshift(rec);
          returnData = rec;
          break;
        }

        case 'updateJurnalStatus': {
          const item = db.jurnal.find(function (j) { return j.id_jurnal === payload.id_jurnal; });
          if (item) {
            item.status_tindak_lanjut = payload.status_tindak_lanjut || 'Selesai';
            returnData = item;
          }
          break;
        }

        case 'deleteJurnal': {
          db.jurnal = db.jurnal.filter(function (j) { return j.id_jurnal !== payload.id_jurnal; });
          returnData = { deletedId: payload.id_jurnal };
          break;
        }

        case 'saveTabungan': {
          const id = String(payload.id_tabungan || '').trim() || U.generateId('TAB');
          const rec = {
            id_tabungan: id,
            tanggal: payload.tanggal || today,
            id_siswa: payload.id_siswa || '',
            nama_siswa: U.sanitizeText(String(payload.nama_siswa || '').trim()),
            jenis: payload.jenis === 'Tarik' ? 'Tarik' : 'Setor',
            nominal: Math.max(0, Math.round(U.parseNum(payload.nominal, 0))),
            keterangan: U.sanitizeText(String(payload.keterangan || 'Tabungan siswa').trim())
          };
          const idx = db.tabungan.findIndex(function (t) { return t.id_tabungan === id; });
          if (idx !== -1) db.tabungan[idx] = rec;
          else db.tabungan.unshift(rec);
          returnData = rec;
          break;
        }

        case 'deleteTabungan': {
          db.tabungan = db.tabungan.filter(function (t) { return t.id_tabungan !== payload.id_tabungan; });
          returnData = { deletedId: payload.id_tabungan };
          break;
        }

        case 'saveKas': {
          const id = String(payload.id_kas || '').trim() || U.generateId('KAS');
          const rec = {
            id_kas: id,
            tanggal: payload.tanggal || today,
            jenis: payload.jenis === 'Keluar' ? 'Keluar' : 'Masuk',
            id_siswa: payload.id_siswa || '',
            nama_siswa: payload.nama_siswa || '',
            keterangan: U.sanitizeText(String(payload.keterangan || '').trim()),
            nominal: Math.max(0, Math.round(U.parseNum(payload.nominal, 0))),
            status: payload.status === 'Belum' ? 'Belum' : 'Lunas'
          };
          const idx = db.kas.findIndex(function (k) { return k.id_kas === id; });
          if (idx !== -1) db.kas[idx] = rec;
          else db.kas.push(rec);
          returnData = rec;
          break;
        }

        case 'toggleKasIuran': {
          const idSiswa = payload.id_siswa;
          const nextStatus = payload.status === 'Lunas' ? 'Lunas' : 'Belum';
          const nom = Math.max(0, Math.round(U.parseNum(payload.nominal, settings.nominal_kas_default)));
          const existing = db.kas.find(function (k) {
            return k.jenis === 'Masuk' && k.id_siswa === idSiswa;
          });
          if (existing) {
            existing.status = nextStatus;
            if (nom > 0) existing.nominal = nom;
            if (nextStatus === 'Lunas') existing.tanggal = today;
            returnData = existing;
          } else {
            const rec = {
              id_kas: U.generateId('KAS'),
              tanggal: today,
              jenis: 'Masuk',
              id_siswa: idSiswa,
              nama_siswa: payload.nama_siswa || '',
              keterangan: activeJenjang === 'sd' ? 'Kas Mingguan Kelas' : 'Iuran Kas Kelas Bulanan',
              nominal: nom,
              status: nextStatus
            };
            db.kas.push(rec);
            returnData = rec;
          }
          break;
        }

        case 'deleteKas': {
          db.kas = db.kas.filter(function (k) { return k.id_kas !== payload.id_kas; });
          returnData = { deletedId: payload.id_kas };
          break;
        }

        case 'saveChecklistItem': {
          const idItem = String(payload.id_item || '').trim() || U.generateId('CHK');
          const rec = {
            id_item: idItem,
            judul: U.sanitizeText(String(payload.judul || '').trim()),
            kategori: payload.kategori || cfg.checklistKategori[0],
            tenggat: payload.tenggat || today,
            keterangan: U.sanitizeText(String(payload.keterangan || '').trim()),
            tanggal_dibuat: payload.tanggal_dibuat || today,
            status: payload.status || 'Aktif'
          };
          const idx = db.checklist_item.findIndex(function (i) { return i.id_item === idItem; });
          if (idx !== -1) {
            db.checklist_item[idx] = rec;
          } else {
            db.checklist_item.unshift(rec);
            U.getActiveSiswa(db).forEach(function (s) {
              db.checklist_status.push({
                id_status: U.generateId('CKS'),
                id_item: idItem,
                id_siswa: s.id_siswa,
                nama_siswa: s.nama_lengkap,
                sudah_kumpul: false,
                tanggal_kumpul: '',
                catatan: ''
              });
            });
          }
          returnData = rec;
          break;
        }

        case 'deleteChecklistItem': {
          const idItem = payload.id_item;
          db.checklist_item = db.checklist_item.filter(function (i) { return i.id_item !== idItem; });
          db.checklist_status = db.checklist_status.filter(function (s) { return s.id_item !== idItem; });
          returnData = { deletedId: idItem };
          break;
        }

        case 'toggleChecklistStatus': {
          const idx = db.checklist_status.findIndex(function (s) {
            return s.id_item === payload.id_item && s.id_siswa === payload.id_siswa;
          });
          const sudah = Boolean(payload.sudah_kumpul);
          if (idx !== -1) {
            db.checklist_status[idx].sudah_kumpul = sudah;
            db.checklist_status[idx].tanggal_kumpul = sudah ? today : '';
            returnData = db.checklist_status[idx];
          } else {
            const rec = {
              id_status: U.generateId('CKS'),
              id_item: payload.id_item,
              id_siswa: payload.id_siswa,
              nama_siswa: payload.nama_siswa || '',
              sudah_kumpul: sudah,
              tanggal_kumpul: sudah ? today : '',
              catatan: ''
            };
            db.checklist_status.push(rec);
            returnData = rec;
          }
          break;
        }
      }
    });

    return returnData;
  }

  function mapHeaderToSmpKode(headerCol) {
    const clean = String(headerCol || '').trim().toLowerCase();
    if (!clean) return '';
    if (clean === 'pai' || clean.includes('agama')) return 'PAI';
    if (clean === 'ppkn' || clean === 'pkn' || clean.includes('pancasila')) return 'PPKN';
    if (clean === 'bin' || clean.includes('indo')) return 'BIN';
    if (clean === 'mtk' || clean.includes('matematika')) return 'MTK';
    if (clean === 'ipa' || clean.includes('alam')) return 'IPA';
    if (clean === 'ips' || clean.includes('sosial')) return 'IPS';
    if (clean === 'big' || clean.includes('inggris') || clean === 'b. ing') return 'BIG';
    if (clean === 'inf' || clean.includes('informatika') || clean === 'tik') return 'INF';
    return '';
  }

  function parseCsvLocally(csvText, siswaList, options) {
    const opts = options || {};
    const jenjang = opts.jenjang || (AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'smp');
    const cfg = U.getJenjangConfig(jenjang);
    const mapelKode = opts.mapelKode || (jenjang === 'sd' ? cfg.mapelList[0].kode : 'AUTO');
    const settings = (AWK.Store && AWK.Store.getSettings ? AWK.Store.getSettings() : cfg.defaultSettings);

    const lines = String(csvText || '')
      .split(/\r?\n/)
      .map(function (l) { return l.trim(); })
      .filter(Boolean);
    if (lines.length === 0) return [];

    const first = lines[0];
    const delim = first.includes(';') ? ';' : first.includes('\t') ? '\t' : ',';
    const firstCols = first.split(delim).map(function (c) { return c.trim().replace(/^"|"$/g, ''); });
    const hasHeader = /nama|nis|formatif|sts|sas|tugas|uts|nilai|pai|mtk|ipa|ips|indo|inggris|informatika/i.test(firstCols.join(' '));
    const headerCols = hasHeader ? firstCols : null;
    const items = [];

    lines.forEach(function (line, idx) {
      if (idx === 0 && hasHeader) return;
      const cols = line.split(delim).map(function (c) { return c.trim().replace(/^"|"$/g, ''); });
      if (cols.length < 2) return;

      let matched = siswaList.find(function (s) {
        return s.nis === cols[0] || s.id_siswa === cols[0];
      });
      let scoreStartIdx = 1;
      if (matched) {
        if (cols[1] && isNaN(Number(cols[1].replace(',', '.')))) {
          scoreStartIdx = 2;
        }
      } else {
        const needle = cols[0].toLowerCase();
        matched = siswaList.find(function (s) {
          return s.nama_lengkap.toLowerCase().includes(needle) || needle.includes(s.nama_lengkap.toLowerCase().split(' ')[0]);
        });
      }
      if (!matched) return;

      if (jenjang === 'mapel') {
        const nums = cols.slice(scoreStartIdx).map(function (c) {
          const cleaned = c.replace(',', '.').trim();
          if (cleaned === '' || cleaned === '-') return null;
          const n = Number(cleaned);
          return Number.isFinite(n) ? U.clampScore(n) : null;
        });
        const tVal = nums[0] !== undefined && nums[0] !== null ? nums[0] : 0;
        const uVal = nums[1] !== undefined && nums[1] !== null ? nums[1] : tVal;
        const aVal = nums[2] !== undefined && nums[2] !== null ? nums[2] : uVal;
        const akhir = U.calcNilaiMapelSingle({ n_tugas: tVal, n_uts: uVal, n_uas: aVal }, settings);
        items.push({
          id_siswa: matched.id_siswa,
          nis: matched.nis,
          nama_siswa: matched.nama_lengkap,
          n_tugas: tVal,
          n_uts: uVal,
          n_uas: aVal,
          n_akhir: akhir,
          catatan_ai: 'Impor ' + (settings.nama_mapel || 'Mapel')
        });
        return;
      }

      if (jenjang === 'sd') {
        const nums = cols.slice(scoreStartIdx).map(function (c) {
          const cleaned = c.replace(',', '.').trim();
          if (cleaned === '' || cleaned === '-') return null;
          const n = Number(cleaned);
          return Number.isFinite(n) ? U.clampScore(n) : null;
        });
        const f = nums[0] !== undefined && nums[0] !== null ? nums[0] : 0;
        const sVal = nums[1] !== undefined && nums[1] !== null ? nums[1] : f;
        const aVal = nums[2] !== undefined && nums[2] !== null ? nums[2] : sVal;
        const akhir = U.calcNilaiMapelSd({ formatif: f, sts: sVal, sas: aVal }, settings);
        items.push({
          id_siswa: matched.id_siswa,
          nis: matched.nis,
          nama_lengkap: matched.nama_lengkap,
          mapel_kode: mapelKode,
          formatif: f,
          sts: sVal,
          sas: aVal,
          akhir: akhir,
          catatan_ai: 'Impor ' + mapelKode
        });
        return;
      }

      // Mode SMP/SMA: satu mapel spesifik atau AUTO multi-mapel
      const mapel_scores = {};
      if (mapelKode !== 'AUTO') {
        const rawScore = cols.slice(scoreStartIdx).find(function (c) {
          const n = Number(c.replace(',', '.').trim());
          return c !== '' && c !== '-' && Number.isFinite(n);
        });
        if (rawScore !== undefined) {
          mapel_scores[mapelKode] = U.clampScore(rawScore);
        }
      } else if (headerCols) {
        for (let c = scoreStartIdx; c < cols.length; c++) {
          const detectedKode = mapHeaderToSmpKode(headerCols[c]);
          const valClean = (cols[c] || '').replace(',', '.').trim();
          const num = Number(valClean);
          if (detectedKode && valClean !== '' && valClean !== '-' && Number.isFinite(num)) {
            mapel_scores[detectedKode] = U.clampScore(num);
          }
        }
        // Fallback jika header tidak mencantumkan nama mapel
        if (Object.keys(mapel_scores).length === 0) {
          const sliceVals = cols.slice(scoreStartIdx);
          cfg.mapelList.forEach(function (m, mIdx) {
            if (sliceVals[mIdx] !== undefined) {
              const num = Number(sliceVals[mIdx].replace(',', '.').trim());
              if (Number.isFinite(num)) mapel_scores[m.kode] = U.clampScore(num);
            }
          });
        }
      } else {
        const sliceVals = cols.slice(scoreStartIdx);
        cfg.mapelList.forEach(function (m, mIdx) {
          if (sliceVals[mIdx] !== undefined) {
            const num = Number(sliceVals[mIdx].replace(',', '.').trim());
            if (Number.isFinite(num)) mapel_scores[m.kode] = U.clampScore(num);
          }
        });
      }

      if (Object.keys(mapel_scores).length > 0) {
        items.push({
          id_siswa: matched.id_siswa,
          nis: matched.nis,
          nama_lengkap: matched.nama_lengkap,
          mapel_scores: mapel_scores,
          catatan_ai: mapelKode === 'AUTO' ? 'Impor lintas mapel' : ('Impor guru mapel ' + mapelKode)
        });
      }
    });

    return items;
  }

  function composeLocalRaportNote(entry, kkm, jenjang) {
    const mode = jenjang || (AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'smp');
    const cfg = U.getJenjangConfig(mode);
    const kkmVal = U.parseNum(kkm, cfg.defaultSettings.kkm);
    const namaDepan = String(entry.nama_lengkap || 'Ananda').trim().split(/\s+/)[0];
    const nilai = U.parseNum(entry.n_akhir, 0);
    const hadir = U.parseNum(entry.kehadiran_persen, 100);
    const jurnalList = Array.isArray(entry.jurnal) ? entry.jurnal : [];

    let highest = Array.isArray(entry.mapel_tertinggi) ? entry.mapel_tertinggi : [];
    let remidi = Array.isArray(entry.mapel_remidi) ? entry.mapel_remidi : [];
    if ((highest.length === 0 || remidi.length === 0) && entry.mapel_scores) {
      const derived = U.calcMapelSummary({ mapel_scores: entry.mapel_scores, n_akhir: nilai }, mode, kkmVal);
      if (highest.length === 0) highest = derived.highestList;
      if (remidi.length === 0) remidi = derived.remidiList;
    }

    const parts = [];

    if (mode === 'mapel') {
      const settings = (AWK.Store && AWK.Store.getSettings ? AWK.Store.getSettings() : cfg.defaultSettings);
      const mapelName = entry.nama_mapel || settings.nama_mapel || 'mata pelajaran ini';
      const tVal = U.parseNum(entry.n_tugas, nilai);
      const uVal = U.parseNum(entry.n_uts, nilai);
      const aVal = U.parseNum(entry.n_uas, nilai);
      parts.push(
        'Pada mata pelajaran ' +
          mapelName +
          ', ananda ' +
          namaDepan +
          ' meraih nilai akhir ' +
          nilai +
          ' (Tugas ' +
          tVal +
          ', UTS ' +
          uVal +
          ', UAS ' +
          aVal +
          ') dengan tingkat kehadiran ' +
          hadir +
          '%.'
      );
      if (nilai < kkmVal) {
        const minVal = Math.min(tVal, uVal, aVal);
        const weakComp =
          minVal === tVal ? 'tugas/formatif' : minVal === uVal ? 'evaluasi UTS/STS' : 'evaluasi UAS/SAS';
        parts.push(
          'Nilai tersebut masih di bawah KKM ' +
            kkmVal +
            ', sehingga perlu pendampingan dan remidi terarah terutama pada aspek ' +
            weakComp +
            '.'
        );
      } else {
        const maxVal = Math.max(tVal, uVal, aVal);
        const strongComp =
          maxVal === tVal ? 'ketuntasan tugas/formatif' : maxVal === uVal ? 'capaian UTS/STS' : 'evaluasi UAS/SAS';
        parts.push(
          'Ananda telah menuntaskan KKM (' +
            kkmVal +
            ') dengan capaian paling kuat pada ' +
            strongComp +
            '.'
        );
      }
      const remNote = jurnalList.find(function (j) {
        return /remidi|pendampingan/i.test(j.kategori);
      });
      const posNote = jurnalList.find(function (j) {
        return /prestasi|keaktifan/i.test(j.kategori);
      });
      if (remNote && remNote.tindak_lanjut) {
        parts.push('Tindak lanjut mapel: ' + remNote.tindak_lanjut);
      } else if (posNote) {
        parts.push('Pertahankan konsistensi belajar dalam ' + posNote.judul.toLowerCase() + '.');
      }
      return U.sanitizeText(parts.join(' '));
    }

    if (mode === 'sd') {
      const avgLine =
        'Ananda ' + namaDepan + ' memperoleh rata-rata nilai ' + nilai + ' dengan tingkat kehadiran ' + hadir + '% selama semester ini.';
      parts.push(avgLine);

      if (highest.length > 0) {
        const strongNames = highest.slice(0, 2).map(function (h) {
          return h.nama + ' (' + h.nilai + ')';
        });
        parts.push('Ananda menonjol pada mata pelajaran ' + strongNames.join(' dan ') + '.');
      }

      if (remidi.length > 0) {
        const needList = remidi.map(function (r) {
          return r.nama + ' (' + r.nilai + ')';
        });
        parts.push(
          'Perlu pendampingan belajar rutin pada ' + remidi.length + ' mata pelajaran yang masih di bawah KKM ' + kkmVal + ', yaitu ' + needList.join(', ') + '.'
        );
      } else {
        parts.push('Semua mata pelajaran sudah mencapai KKM (' + kkmVal + ') dengan baik.');
      }

      const kebaikan = jurnalList.find(function (j) {
        return j.kategori === 'Kemajuan Belajar' || j.kategori === 'Kebiasaan Baik';
      });
      const bimbingan = jurnalList.find(function (j) {
        return j.kategori === 'Perlu Pendampingan' || j.kategori === 'Info Kesehatan';
      });
      if (bimbingan && bimbingan.tindak_lanjut) {
        parts.push('Catatan kerja sama orang tua: ' + bimbingan.tindak_lanjut);
      } else if (kebaikan) {
        parts.push('Teruskan kebiasaan positif ananda dalam ' + kebaikan.judul.toLowerCase() + '.');
      }
      return U.sanitizeText(parts.join(' '));
    }

    // Mode SMP/SMA: soroti rata-rata, peringkat, mapel tertinggi, mapel remidi, kehadiran, dan BK/jurnal
    const rankStr =
      entry.peringkat && entry.total_siswa
        ? ' (peringkat ' + entry.peringkat + ' dari ' + entry.total_siswa + ' siswa)'
        : '';
    parts.push(
      'Ananda ' + namaDepan + ' mencatat rata-rata nilai lintas mapel ' + nilai + rankStr + ' dengan tingkat kehadiran ' + hadir + '%.'
    );

    if (highest.length > 0) {
      const topPairs = highest.slice(0, 2).map(function (h) {
        return h.nama + ' (' + h.nilai + ')';
      });
      parts.push('Kekuatan akademik paling menonjol terdapat pada mata pelajaran ' + topPairs.join(' dan ') + '.');
    }

    if (remidi.length > 0) {
      const remPairs = remidi.map(function (r) {
        return r.nama + ' (' + r.nilai + ')';
      });
      parts.push(
        'Namun, ananda perlu mengikuti program remidi pada ' + remidi.length + ' mata pelajaran di bawah KKM ' + kkmVal + ': ' + remPairs.join(', ') + '.'
      );
    } else {
      parts.push('Seluruh mata pelajaran telah melampaui KKM (' + kkmVal + ').');
    }

    const prestasi = jurnalList.find(function (j) {
      return j.kategori === 'Prestasi Akademik/Non-Akademik' || j.kategori === 'Prestasi';
    });
    const pembinaan = jurnalList.find(function (j) {
      return j.kategori === 'Konseling / Koordinasi BK' || j.kategori === 'Pelanggaran Tata Tertib' || j.kategori === 'Keterlambatan';
    });
    if (pembinaan) {
      parts.push(
        'Sebagai tindak lanjut pembinaan, ' +
          (pembinaan.tindak_lanjut
            ? pembinaan.tindak_lanjut.charAt(0).toLowerCase() + pembinaan.tindak_lanjut.slice(1)
            : 'diperlukan koordinasi berkala bersama wali murid dan guru BK.')
      );
    } else if (prestasi) {
      parts.push('Apresiasi atas prestasi dalam ' + prestasi.judul.toLowerCase() + '; pertahankan konsistensi belajar.');
    }

    return U.sanitizeText(parts.join(' '));
  }

  async function request(action, payload) {
    const gasUrl = AWK.Store.getGasUrl();
    const jenjang = AWK.Store.getJenjang();

    if (action === 'seedDemoData') {
      const fresh = AWK.Store.resetJenjangDb(jenjang, AWK.Store.getActiveKelas());
      return { success: true, data: fresh, message: 'Data contoh berhasil dimuat ulang.' };
    }

    if (action === 'aiParseNilai') {
      const data = AWK.Store.getData();
      const activeSiswa = U.getActiveSiswa(data);
      if (payload && payload.csvText) {
        const parsedItems = parseCsvLocally(payload.csvText, activeSiswa, {
          jenjang: payload.jenjang || jenjang,
          mapelKode: payload.mapelKode
        });
        return {
          success: true,
          data: { items: parsedItems, driveArchive: null },
          message: parsedItems.length + ' baris nilai berhasil diproses.'
        };
      }
      if (payload && payload.base64Data) {
        if (!gasUrl) {
          throw new Error(
            'Ekstraksi foto atau PDF memerlukan koneksi Web App Google Apps Script dengan GEMINI_API_KEY aktif. Silakan gunakan kotak tempel CSV untuk impor instan.'
          );
        }
        return postGAS(gasUrl, 'aiParseNilai', Object.assign({ jenjang: jenjang }, payload));
      }
      throw new Error('Pilih file atau tempel data nilai terlebih dahulu.');
    }

    if (action === 'aiGenerateCatatanRaport') {
      const settings = AWK.Store.getSettings();
      const reqPayload = Object.assign({ jenjang: jenjang }, payload || {});
      if (gasUrl) {
        try {
          const liveRes = await postGAS(gasUrl, 'aiGenerateCatatanRaport', reqPayload, 18000);
          if (liveRes && liveRes.data && Array.isArray(liveRes.data.results) && liveRes.data.results.length > 0) {
            return liveRes;
          }
        } catch (err) {
          // Fallback mulus ke generator cerdas lokal saat demo / kunci Gemini belum aktif
        }
      }
      const results = ((payload && payload.siswaData) || []).map(function (entry) {
        return {
          id_siswa: entry.id_siswa,
          catatan_raport: composeLocalRaportNote(entry, settings.kkm, jenjang)
        };
      });
      return {
        success: true,
        data: { results: results },
        message: 'Catatan berhasil dirangkai otomatis.'
      };
    }

    if (action === 'uploadToDrive') {
      if (!gasUrl) {
        throw new Error('Arsip ke Google Drive hanya tersedia saat terhubung ke server penyimpanan online.');
      }
      return postGAS(gasUrl, 'uploadToDrive', payload);
    }

    const result = applyLocalMutation(action, payload || {});

    // Jika URL Google Apps Script aktif & pengguna sudah mengaktifkan koneksi cloud,
    // dorong mutasi ke Google Sheets secara asinkron (optimistic local-first sync).
    const syncEligible = (function () {
      if (!gasUrl) return false;
      const st = AWK.Store.getState ? AWK.Store.getState() : null;
      return Boolean(st && st.syncStatus === 'synced');
    })();

    if (syncEligible) {
      if (AWK.Store.setSyncState) AWK.Store.setSyncState('syncing');
      const remotePayload = Object.assign(
        { jenjang: jenjang, kelas: AWK.Store.getActiveKelas ? AWK.Store.getActiveKelas() : '' },
        payload || {}
      );
      postGAS(gasUrl, action, remotePayload, 20000)
        .then(function () {
          if (AWK.Store.setSyncState) AWK.Store.setSyncState('synced');
        })
        .catch(function (err) {
          // Jika server Apps Script versi lama belum mengenali aksi baru, coba fallback ping
          pingUrl(gasUrl)
            .then(function () {
              if (AWK.Store.setSyncState) AWK.Store.setSyncState('synced');
            })
            .catch(function () {
              if (AWK.Store.setSyncState) AWK.Store.setSyncState('demo', (err && err.message) || '');
            });
        });
    }

    return {
      success: true,
      data: result,
      message: 'Perubahan tersimpan.'
    };
  }

  async function syncSnapshotToGas(url, data, jenjang, activeKelas) {
    const targetUrl = String(url || AWK.Store.getGasUrl() || '').trim();
    if (!targetUrl) {
      throw new Error('URL Google Apps Script belum diisi.');
    }
    try {
      return await postGAS(
        targetUrl,
        'syncSnapshot',
        {
          jenjang: jenjang || AWK.Store.getJenjang(),
          kelas: activeKelas || (AWK.Store.getActiveKelas ? AWK.Store.getActiveKelas() : ''),
          snapshot: data || AWK.Store.getData()
        },
        25000
      );
    } catch (err) {
      // Fallback kompatibilitas jika deployment GAS lama belum memiliki handler syncSnapshot
      return await pingUrl(targetUrl);
    }
  }

  let syncPollTimer = null;
  let localSyncTs = '0';
  let isSyncInFlight = false;

  function updateLiveSyncUi(statusKey) {
    const syncBtn = document.getElementById('btn-sync-status');
    const syncText = document.getElementById('sync-status-text');
    if (!syncBtn || !syncText) return;

    syncBtn.setAttribute('data-status', statusKey);
    if (statusKey === 'syncing') {
      syncText.textContent = 'Menyinkronkan...';
    } else if (statusKey === 'synced' || statusKey === 'active') {
      syncText.textContent = 'Live Sync Aktif';
    } else if (statusKey === 'paused') {
      syncText.textContent = 'Live Sync Dijeda';
    } else {
      syncText.textContent = 'Tersimpan Lokal';
    }
  }

  function startLiveSyncPolling(onRemoteUpdate, intervalMs) {
    if (syncPollTimer) clearInterval(syncPollTimer);
    const ms = intervalMs || 5000;
    syncPollTimer = setInterval(async function () {
      if (typeof document !== 'undefined' && document.hidden) return;
      const gasUrl = AWK.Store && AWK.Store.getGasUrl ? AWK.Store.getGasUrl() : '';
      if (!gasUrl) {
        updateLiveSyncUi('demo');
        return;
      }
      if (isSyncInFlight) return;
      isSyncInFlight = true;
      try {
        const res = await postGAS(gasUrl, 'getSyncVersion', {}, 8000);
        if (res && res.data && res.data.ts) {
          const remoteTs = String(res.data.ts);
          if (localSyncTs === '0') {
            localSyncTs = remoteTs;
            updateLiveSyncUi('active');
          } else if (remoteTs !== localSyncTs) {
            localSyncTs = remoteTs;
            updateLiveSyncUi('syncing');
            if (typeof onRemoteUpdate === 'function') {
              await onRemoteUpdate();
            }
            updateLiveSyncUi('active');
          } else {
            updateLiveSyncUi('active');
          }
        }
      } catch (err) {
        updateLiveSyncUi('paused');
      } finally {
        isSyncInFlight = false;
      }
    }, ms);
  }

  function stopLiveSyncPolling() {
    if (syncPollTimer) {
      clearInterval(syncPollTimer);
      syncPollTimer = null;
    }
  }

  async function openDriveArchiveModal() {
    const UI = root.AWK && root.AWK.UI;
    if (!UI) return;

    let docs = [];
    try {
      const res = await request('getDokumenArsip', {});
      docs = (res && res.data) || [];
    } catch (e) {
      docs = JSON.parse(localStorage.getItem('AWK_DOKUMEN_ARSIP') || '[]');
    }

    let activeCat = 'Semua';
    let searchQuery = '';

    function renderList(container) {
      const filtered = docs.filter(function (d) {
        if (activeCat !== 'Semua' && d.kategori !== activeCat) return false;
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const matchJudul = String(d.judul || '').toLowerCase().includes(q);
          const matchKat = String(d.kategori || '').toLowerCase().includes(q);
          if (!matchJudul && !matchKat) return false;
        }
        return true;
      });

      if (filtered.length === 0) {
        container.innerHTML = '<div style="text-align:center;padding:24px;color:var(--text-muted);font-size:0.84rem;">Tidak ada dokumen arsip yang sesuai.</div>';
        return;
      }

      container.innerHTML = filtered.map(function (d) {
        const isPdf = String(d.judul || '').toLowerCase().endsWith('.pdf') || d.kategori === 'Ekspor Laporan PDF';
        const iconName = isPdf ? 'file-text' : (d.kategori === 'Upload Nilai AI' ? 'file-spreadsheet' : 'file');
        const driveUrl = d.drive_url && d.drive_url !== '#' ? d.drive_url : null;
        return (
          '<div class="drive-item-card">' +
            '<div style="display:flex;align-items:center;gap:12px;min-width:0;">' +
              '<div style="width:36px;height:36px;border-radius:10px;background:var(--sky-bg);color:var(--sky-cta-fg);display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
                '<i data-lucide="' + iconName + '" style="width:18px;height:18px;"></i>' +
              '</div>' +
              '<div style="min-width:0;">' +
                '<p style="font-size:0.86rem;font-weight:700;color:var(--text-primary);margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + U.esc(d.judul || 'Dokumen') + '</p>' +
                '<p style="font-size:0.72rem;color:var(--text-muted);margin:2px 0 0;">' + U.esc(d.kategori) + ' &bull; ' + U.esc(d.tanggal || '-') + ' &bull; Oleh: ' + U.esc(d.diunggah_oleh || 'Guru') + '</p>' +
              '</div>' +
            '</div>' +
            (driveUrl
              ? '<a href="' + U.esc(driveUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-sky" style="flex-shrink:0;">Buka di Drive</a>'
              : '<span class="status-pill status-izin" style="font-size:0.68rem;">Tersimpan Lokal</span>'
            ) +
          '</div>'
        );
      }).join('');
      UI.refreshIcons(container);
    }

    const categories = ['Semua', 'Arsip Resmi', 'Upload Nilai AI', 'Ekspor Laporan PDF'];
    const tabsHtml = categories.map(function (c) {
      return '<button type="button" class="drive-cat-btn' + (c === 'Semua' ? ' is-active' : '') + '" data-cat="' + U.esc(c) + '">' + U.esc(c) + '</button>';
    }).join('');

    const bodyHtml =
      '<div class="drive-category-tabs" id="drive-cat-tabs">' + tabsHtml + '</div>' +
      '<div style="margin-bottom:12px;">' +
        '<input type="search" id="drive-search-inp" class="input" placeholder="Cari nama dokumen atau arsip..." style="font-size:0.84rem;min-height:36px;" />' +
      '</div>' +
      '<div id="drive-items-list" style="max-height:360px;overflow-y:auto;padding-right:4px;"></div>';

    const dialog = UI.showModal({
      title: 'Arsip Dokumen Google Drive',
      subtitle: '3 Folder Otomatis: Arsip_Resmi, Upload_Nilai_AI, Ekspor_Laporan_PDF',
      bodyHtml: bodyHtml,
      widthClass: 'modal-lg',
      footerHtml: '<button type="button" class="btn btn-soft" data-close-modal="1">Tutup</button>'
    });

    const listEl = dialog.querySelector('#drive-items-list');
    renderList(listEl);

    dialog.querySelectorAll('.drive-cat-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dialog.querySelectorAll('.drive-cat-btn').forEach(function (b) { b.classList.remove('is-active'); });
        btn.classList.add('is-active');
        activeCat = btn.getAttribute('data-cat');
        renderList(listEl);
      });
    });

    const searchInp = dialog.querySelector('#drive-search-inp');
    if (searchInp) {
      searchInp.addEventListener('input', function () {
        searchQuery = searchInp.value.trim();
        renderList(listEl);
      });
    }
  }

  AWK.API = {
    postGAS: postGAS,
    fetchBootstrapFromGas: fetchBootstrapFromGas,
    pingUrl: pingUrl,
    syncSnapshotToGas: syncSnapshotToGas,
    request: request,
    parseCsvLocally: parseCsvLocally,
    composeLocalRaportNote: composeLocalRaportNote,
    startLiveSyncPolling: startLiveSyncPolling,
    stopLiveSyncPolling: stopLiveSyncPolling,
    updateLiveSyncUi: updateLiveSyncUi,
    openDriveArchiveModal: openDriveArchiveModal
  };
})(window);
