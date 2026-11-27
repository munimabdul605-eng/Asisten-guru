/**
 * View Modul 4: Kas, Berkas & Drive (06 Kas, Berkas & Drive + Modal-03 Catat Kas & Tabungan)
 * 4 tab mode: Iuran | Keluar | Tabung | Berkas + live net balance preview.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  let activeModeTab = 'Iuran'; // 'Iuran' | 'Keluar' | 'Tabung' | 'Berkas'
  let periodTab = 'ALL';
  let selectedChecklistId = '';

  /**
   * Modal-03: Catat Kas & Tabungan (3-way segmented control + dark net balance preview)
   */
  function openModal03CatatKas(data, settings, initialOpts) {
    const opts = initialOpts || {};
    const activeSiswa = U.getActiveSiswa(data);
    const kasSum = U.calcKasSummary(data.kas || []);
    const tabSum = U.calcTabunganSummary(data.tabungan || []);
    let mode = opts.mode || 'Keluar'; // 'Masuk' | 'Keluar' | 'Tabungan'
    let tabJenis = opts.jenisTabungan === 'Tarik' ? 'Tarik' : 'Setor';
    let selectedSid = opts.id_siswa || (activeSiswa[0] ? activeSiswa[0].id_siswa : '');
    const defaultNom = mode === 'Tabungan' ? 10000 : mode === 'Masuk' ? U.parseNum(settings.nominal_kas_default, 15000) : 35000;
    const defaultDesc =
      mode === 'Tabungan'
        ? (tabJenis === 'Tarik' ? 'Penarikan tabungan siswa' : 'Setor tabungan siswa kelas ' + settings.nama_kelas)
        : mode === 'Masuk'
          ? 'Iuran kas kelas bulan ini'
          : 'Fotokopi lembar latihan kelas';

    const bodyHtml =
      '<div class="stack-md">' +
      '<div class="mode-seg seg-dark-active" id="m3-mode-seg" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);padding:4px;">' +
      '<button type="button" class="seg-btn ' + (mode === 'Masuk' ? 'is-active' : '') + '" data-m3-mode="Masuk">Iuran Masuk</button>' +
      '<button type="button" class="seg-btn ' + (mode === 'Keluar' ? 'is-active' : '') + '" data-m3-mode="Keluar">Pengeluaran</button>' +
      '<button type="button" class="seg-btn ' + (mode === 'Tabungan' ? 'is-active' : '') + '" data-m3-mode="Tabungan">Tabungan</button>' +
      '</div>' +

      '<div id="m3-tab-jenis-wrap"' + (mode === 'Tabungan' ? '' : ' hidden') + '>' +
      '<label class="field-label" style="display:block;margin-bottom:6px;">Jenis Transaksi Tabungan</label>' +
      '<div class="mode-seg" style="width:100%;display:grid;grid-template-columns:1fr 1fr;padding:4px;">' +
      '<button type="button" class="seg-btn ' + (tabJenis === 'Setor' ? 'is-active' : '') + '" data-m3-tab-jenis="Setor">+ Setor Tabungan</button>' +
      '<button type="button" class="seg-btn ' + (tabJenis === 'Tarik' ? 'is-active' : '') + '" data-m3-tab-jenis="Tarik">- Tarik Tabungan</button>' +
      '</div>' +
      '</div>' +

      '<div id="m3-stu-wrap"' + (mode === 'Keluar' ? ' hidden' : '') + '>' +
      '<label class="field-label" style="display:block;margin-bottom:6px;">Pilih Siswa</label>' +
      '<div id="m3-stu-mount"></div>' +
      '</div>' +

      '<div class="form-grid cols-2">' +
      '<div class="field"><label class="field-label" for="m3-date">Tanggal Transaksi</label>' +
      '<input type="date" id="m3-date" class="input" value="' + U.esc(U.todayISO()) + '"></div>' +
      '<div class="field"><label class="field-label" for="m3-nom">Nominal (Rupiah)</label>' +
      '<input type="number" min="500" step="500" id="m3-nom" class="input tabular-nums" value="' + defaultNom + '" style="font-weight:800;"></div>' +
      '</div>' +

      '<div class="field"><label class="field-label" for="m3-desc">Keterangan Transaksi</label>' +
      '<input type="text" id="m3-desc" class="input" value="' + U.esc(defaultDesc) + '"></div>' +

      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      ['ATK & Cetak', 'Kebersihan', 'Kegiatan', 'Tabungan Rutin'].map(function (c) {
        return '<button type="button" class="btn btn-sm btn-soft" data-m3-chip="' + c + '">' + c + '</button>';
      }).join('') +
      '</div>' +

      '<div class="modal-bal-dark" id="m3-bal-preview"></div>' +
      '</div>';

    UI.openModal({
      title: 'Catat Transaksi Kas & Tabungan',
      subtitle: 'Kelas ' + settings.nama_kelas + ' \u2022 Saldo kas & tabungan siswa terpisah otomatis',
      bodyHtml: bodyHtml,
      footerHtml:
        '<button type="button" class="btn btn-soft" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-m3-save" class="btn btn-primary">Simpan Transaksi</button>',
      onMount: function (dialog, close) {
        const nomInp = dialog.querySelector('#m3-nom');
        const balBox = dialog.querySelector('#m3-bal-preview');
        const stuWrap = dialog.querySelector('#m3-stu-wrap');
        const tabJenisWrap = dialog.querySelector('#m3-tab-jenis-wrap');
        const descInp = dialog.querySelector('#m3-desc');

        function updateBalPreview() {
          const nom = U.parseNum(nomInp.value, 0);
          if (mode === 'Tabungan') {
            const stu = activeSiswa.find(function (s) { return s.id_siswa === selectedSid; });
            const stuSaldo = (stu && tabSum.perSiswa[stu.id_siswa]) || 0;
            const isTarik = tabJenis === 'Tarik';
            const nextStuSaldo = isTarik ? (stuSaldo - nom) : (stuSaldo + nom);
            const diffVal = (isTarik ? '- ' : '+ ') + U.formatRupiah(nom);
            const diffColor = isTarik ? '#FCA5A5' : '#86EFAC';
            balBox.innerHTML =
              '<div class="modal-bal-row"><span>Saldo Tabungan ' + U.esc(stu ? stu.nama_lengkap.split(' ')[0] : 'Siswa') + '</span><span class="tabular-nums">' + U.esc(U.formatRupiah(stuSaldo)) + '</span></div>' +
              '<div class="modal-bal-row"><span>' + (isTarik ? 'Penarikan Tabungan' : 'Setoran Tabungan') + '</span><span class="tabular-nums" style="color:' + diffColor + ';font-weight:700;">' + U.esc(diffVal) + '</span></div>' +
              '<div class="modal-bal-row is-total"><span>Estimasi Saldo Tabungan Siswa</span><span class="tabular-nums" style="color:' + (nextStuSaldo < 0 ? '#FCA5A5' : '#86EFAC') + ';">' + U.esc(U.formatRupiah(nextStuSaldo)) + '</span></div>';
            return;
          }
          const nextSaldo = mode === 'Keluar' ? (kasSum.saldo - nom) : (kasSum.saldo + nom);
          const diffLbl = mode === 'Keluar' ? 'Pengeluaran Kas Baru' : 'Iuran Kas Masuk';
          const diffVal = (mode === 'Keluar' ? '- ' : '+ ') + U.formatRupiah(nom);
          const diffColor = mode === 'Keluar' ? '#FCA5A5' : '#86EFAC';
          balBox.innerHTML =
            '<div class="modal-bal-row"><span>Saldo Kas Kelas Sebelum</span><span class="tabular-nums">' + U.esc(U.formatRupiah(kasSum.saldo)) + '</span></div>' +
            '<div class="modal-bal-row"><span>' + diffLbl + '</span><span class="tabular-nums" style="color:' + diffColor + ';font-weight:700;">' + U.esc(diffVal) + '</span></div>' +
            '<div class="modal-bal-row is-total"><span>Estimasi Saldo Kas Kelas</span><span class="tabular-nums" style="color:#86EFAC;">' + U.esc(U.formatRupiah(nextSaldo)) + '</span></div>';
        }

        UI.mountCustomSelect(dialog.querySelector('#m3-stu-mount'), {
          id: 'm3-stu-sel',
          label: 'Pilih Siswa',
          value: selectedSid,
          searchable: true,
          options: activeSiswa.map(function (s) {
            const sBal = tabSum.perSiswa[s.id_siswa] || 0;
            return { value: s.id_siswa, label: s.nama_lengkap, sublabel: 'Saldo Tabungan: ' + U.formatRupiah(sBal) };
          }),
          onChange: function (v) {
            selectedSid = v;
            updateBalPreview();
          }
        });

        updateBalPreview();
        nomInp.addEventListener('input', updateBalPreview);

        dialog.querySelectorAll('[data-m3-mode]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            mode = btn.getAttribute('data-m3-mode');
            dialog.querySelectorAll('[data-m3-mode]').forEach(function (b) {
              b.classList.toggle('is-active', b === btn);
            });
            stuWrap.hidden = mode === 'Keluar';
            tabJenisWrap.hidden = mode !== 'Tabungan';
            if (mode === 'Masuk') descInp.value = 'Iuran kas kelas bulan ini';
            else if (mode === 'Tabungan') descInp.value = (tabJenis === 'Tarik' ? 'Penarikan tabungan siswa' : 'Setor tabungan siswa kelas ' + settings.nama_kelas);
            else descInp.value = 'Fotokopi lembar latihan kelas';
            updateBalPreview();
          });
        });

        dialog.querySelectorAll('[data-m3-tab-jenis]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            tabJenis = btn.getAttribute('data-m3-tab-jenis');
            dialog.querySelectorAll('[data-m3-tab-jenis]').forEach(function (b) {
              b.classList.toggle('is-active', b === btn);
            });
            descInp.value = tabJenis === 'Tarik' ? 'Penarikan tabungan keperluan siswa' : ('Setor tabungan siswa kelas ' + settings.nama_kelas);
            updateBalPreview();
          });
        });

        dialog.querySelectorAll('[data-m3-chip]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            descInp.value = btn.getAttribute('data-m3-chip') + ' kelas ' + settings.nama_kelas;
          });
        });

        dialog.querySelector('#btn-m3-save').addEventListener('click', async function () {
          const nom = U.parseNum(nomInp.value, 0);
          if (nom <= 0) {
            UI.showToast('Nominal transaksi harus lebih dari 0.', 'warn');
            return;
          }
          const tgl = dialog.querySelector('#m3-date').value || U.todayISO();
          const ket = descInp.value.trim() || 'Transaksi kelas';
          const stu = activeSiswa.find(function (s) { return s.id_siswa === selectedSid; });
          if (mode === 'Tabungan' && stu) {
            const stuSaldo = tabSum.perSiswa[stu.id_siswa] || 0;
            if (tabJenis === 'Tarik' && nom > stuSaldo) {
              UI.showToast('Nominal penarikan melebihi saldo tabungan siswa (' + U.formatRupiah(stuSaldo) + ').', 'warn');
              return;
            }
            await AWK.API.request('saveTabungan', {
              id_siswa: stu.id_siswa,
              nama_siswa: stu.nama_lengkap,
              tanggal: tgl,
              jenis: tabJenis,
              nominal: nom,
              keterangan: ket
            });
            activeModeTab = 'Tabung';
            UI.showToast((tabJenis === 'Tarik' ? 'Penarikan ' : 'Setoran ') + U.formatRupiah(nom) + ' untuk ' + stu.nama_lengkap + ' disimpan.', 'success');
          } else {
            await AWK.API.request('saveKas', {
              tanggal: tgl,
              id_siswa: mode === 'Masuk' && stu ? stu.id_siswa : '',
              nama_siswa: mode === 'Masuk' && stu ? stu.nama_lengkap : '',
              jenis: mode,
              keterangan: ket,
              nominal: nom,
              status: 'Lunas'
            });
            activeModeTab = mode === 'Keluar' ? 'Keluar' : 'Iuran';
            UI.showToast('Transaksi kas ' + U.formatRupiah(nom) + ' disimpan.', 'success');
          }
          close();
        });
      }
    });
  }

  function openAddChecklistModal(settings) {
    const jenjang = AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'sd';
    const cfg = U.getJenjangConfig(jenjang);
    const cats = (cfg.checklistKategori && cfg.checklistKategori.length > 0)
      ? cfg.checklistKategori
      : ['Berkas Administrasi', 'Surat Izin Orang Tua', 'Tugas & Proyek Kelas'];
    const bodyHtml =
      '<div class="stack-md">' +
      '<div class="field"><label class="field-label" for="chk-judul">Nama Berkas / Tugas</label>' +
      '<input type="text" id="chk-judul" class="input" placeholder="Misal: Fotokopi Akta Kelahiran / Surat Izin Outing" required></div>' +
      '<div class="form-grid cols-2">' +
      '<div class="field"><label class="field-label" for="chk-kat">Kategori</label>' +
      '<select id="chk-kat" class="input">' +
      cats.map(function (c) { return '<option value="' + U.esc(c) + '">' + U.esc(c) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="field"><label class="field-label" for="chk-tenggat">Tenggat Pengumpulan</label>' +
      '<input type="date" id="chk-tenggat" class="input" value="' + U.esc(U.todayISO()) + '"></div>' +
      '</div>' +
      '</div>';

    UI.openModal({
      title: 'Tambah Checklist Berkas / Tugas',
      subtitle: 'Kelas ' + settings.nama_kelas,
      bodyHtml: bodyHtml,
      footerHtml:
        '<button type="button" class="btn btn-soft" data-modal-close>Batal</button>' +
        '<button type="button" id="btn-save-chk-new" class="btn btn-primary">Simpan Berkas</button>',
      onMount: function (dialog, close) {
        dialog.querySelector('#btn-save-chk-new').addEventListener('click', async function () {
          const judul = dialog.querySelector('#chk-judul').value.trim();
          if (!judul) {
            UI.showToast('Nama berkas atau tugas wajib diisi.', 'warn');
            return;
          }
          const res = await AWK.API.request('saveChecklistItem', {
            judul: judul,
            kategori: dialog.querySelector('#chk-kat').value,
            tenggat: dialog.querySelector('#chk-tenggat').value || U.todayISO()
          });
          if (res && res.data && res.data.id_item) {
            selectedChecklistId = res.data.id_item;
          }
          UI.showToast('Checklist "' + judul + '" ditambahkan.', 'success');
          close();
        });
      }
    });
  }

  function render(container, data, settings) {
    const activeSiswa = U.getActiveSiswa(data);
    const kasList = data.kas || [];
    const tabunganList = data.tabungan || [];
    const kasSum = U.calcKasSummary(kasList);
    const tabSum = U.calcTabunganSummary(tabunganList);
    const defaultFee = U.parseNum(settings.nominal_kas_default, 20000);

    const iuranMap = {};
    kasList.forEach(function (k) {
      if (k.jenis === 'Masuk' && k.id_siswa) iuranMap[k.id_siswa] = k;
    });

    const lunasCount = activeSiswa.filter(function (s) {
      return iuranMap[s.id_siswa] && iuranMap[s.id_siswa].status === 'Lunas';
    }).length;
    const pctLunas = activeSiswa.length > 0 ? Math.round((lunasCount / activeSiswa.length) * 100) : 0;

    // Checklist Berkas summary
    const items = data.checklist_item || [];
    if (!selectedChecklistId || !items.some(function (it) { return it.id_item === selectedChecklistId; })) {
      selectedChecklistId = items[0] ? items[0].id_item : '';
    }
    const curItem = items.find(function (it) { return it.id_item === selectedChecklistId; }) || items[0];
    const doneFiles = curItem
      ? (data.checklist_status || []).filter(function (st) { return st.id_item === curItem.id_item && st.sudah_kumpul; }).length
      : activeSiswa.length;
    const pctFiles = activeSiswa.length > 0 ? Math.round((doneFiles / activeSiswa.length) * 100) : 100;

    // Sparkline saldo kas nyata berdasarkan tanggal transaksi
    const txDates = Array.from(new Set(kasList.map(function (k) { return k.tanggal || U.todayISO(); }))).sort();
    let runningBal = 0;
    const realSpark = txDates.map(function (tgl) {
      kasList.forEach(function (k) {
        if ((k.tanggal || U.todayISO()) === tgl) {
          const nom = U.parseNum(k.nominal, 0);
          if (k.jenis === 'Keluar') runningBal -= nom;
          else if (k.status === 'Lunas') runningBal += nom;
        }
      });
      const parts = String(tgl).split('-');
      return { label: (parts[2] || '01') + '/' + (parts[1] || '11'), val: Math.max(0, Math.round(runningBal / 1000)) };
    });
    const kasSpark = realSpark.length >= 2
      ? realSpark.slice(-6)
      : [
          { label: 'Awal', val: Math.max(0, Math.round(kasSum.saldo * 0.6 / 1000)) },
          { label: 'Kini', val: Math.max(0, Math.round(kasSum.saldo / 1000)) }
        ];

    const belumNames = activeSiswa
      .filter(function (s) { return !iuranMap[s.id_siswa] || iuranMap[s.id_siswa].status !== 'Lunas'; })
      .slice(0, 3)
      .map(function (s) { return s.nama_lengkap.split(' ').slice(0, 2).join(' '); });
    const waRekapMsg =
      'Update Kas ' + settings.nama_kelas + ': Lunas ' + lunasCount + ', Belum ' + (activeSiswa.length - lunasCount) +
      (belumNames.length > 0 ? ' (' + belumNames.join(', ') + ', ...)' : '') +
      '. Saldo bersih: ' + U.formatRupiah(kasSum.saldo) + '.';

    let tableHtml = '';
    if (activeModeTab === 'Iuran') {
      const visibleSiswa = periodTab === 'BELUM'
        ? activeSiswa.filter(function (s) { return !iuranMap[s.id_siswa] || iuranMap[s.id_siswa].status !== 'Lunas'; })
        : periodTab === 'LUNAS'
          ? activeSiswa.filter(function (s) { return iuranMap[s.id_siswa] && iuranMap[s.id_siswa].status === 'Lunas'; })
          : activeSiswa;
      const rows = visibleSiswa.map(function (s, idx) {
        const kRow = iuranMap[s.id_siswa];
        const isLunas = kRow && kRow.status === 'Lunas';
        const nomStr = isLunas ? U.formatRupiah(kRow.nominal || defaultFee) : U.formatRupiah(defaultFee);
        return (
          '<tr class="is-hoverable">' +
          '<td data-label="Nama Siswa"><div class="ed-row-main"><span class="dark-sq">' + String(idx + 1).padStart(2, '0') + '</span>' +
          '<div><p class="ed-row-title">' + U.esc(s.nama_lengkap) + '</p><p class="ed-row-meta">' + (isLunas ? 'IURAN LUNAS' : 'BELUM LUNAS') + '</p></div></div></td>' +
          '<td data-label="Nominal" class="tabular-nums" style="font-weight:700;">' + U.esc(nomStr) + '</td>' +
          '<td data-label="Status"><span style="font-weight:700;color:' + (isLunas ? 'var(--mint-fg)' : 'var(--cream-fg)') + ';">' + (isLunas ? 'Lunas' : 'Belum') + '</span></td>' +
          '<td data-label="Tanggal" style="color:var(--text-subtle);font-size:0.75rem;">' + (isLunas && kRow.tanggal ? U.esc(U.formatDateShort(kRow.tanggal)) : 'Belum bayar') + '</td>' +
          '<td data-label="Checklist"><button type="button" class="btn btn-sm ' + (isLunas ? 'btn-sky' : '') + '" data-toggle-kas="' + U.esc(s.id_siswa) + '">' + (isLunas ? '\u2713 Lunas' : 'Centang') + '</button></td>' +
          '</tr>'
        );
      }).join('');
      tableHtml = '<div class="ed-table-scroll"><table class="ed-table ed-table-responsive"><thead><tr><th>Nama Siswa</th><th>Nominal</th><th>Status</th><th>Tanggal</th><th>Checklist</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px;">Tidak ada siswa pada filter ini.</td></tr>') + '</tbody></table></div>';
    } else if (activeModeTab === 'Keluar') {
      const keluarRows = kasList.filter(function (k) { return k.jenis === 'Keluar'; });
      const rows = keluarRows.map(function (k, idx) {
        return (
          '<tr class="is-hoverable">' +
          '<td data-label="Keterangan"><div class="ed-row-main"><span class="dark-sq">' + String(idx + 1).padStart(2, '0') + '</span>' +
          '<div><p class="ed-row-title">' + U.esc(k.keterangan) + '</p><p class="ed-row-meta">PENGELUARAN KAS</p></div></div></td>' +
          '<td data-label="Nominal" class="tabular-nums" style="font-weight:700;color:var(--remidi-fg);">- ' + U.esc(U.formatRupiah(k.nominal)) + '</td>' +
          '<td data-label="Tanggal">' + U.esc(U.formatDateShort(k.tanggal)) + '</td>' +
          '<td data-label="Aksi"><button type="button" class="btn btn-sm btn-soft" data-del-kas="' + U.esc(k.id_kas) + '">Hapus</button></td>' +
          '</tr>'
        );
      }).join('');
      tableHtml = '<div class="ed-table-scroll"><table class="ed-table ed-table-responsive"><thead><tr><th>Keterangan</th><th>Nominal</th><th>Tanggal</th><th>Aksi</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:18px;">Belum ada catatan pengeluaran kas.</td></tr>') +
        '</tbody></table></div>';
    } else if (activeModeTab === 'Tabung') {
      const rows = activeSiswa.map(function (s, idx) {
        const bal = tabSum.perSiswa[s.id_siswa] || 0;
        const stuTxCount = tabunganList.filter(function (t) { return t.id_siswa === s.id_siswa; }).length;
        return (
          '<tr class="is-hoverable">' +
          '<td data-label="Siswa"><div class="ed-row-main"><span class="dark-sq">' + String(idx + 1).padStart(2, '0') + '</span>' +
          '<div><p class="ed-row-title">' + U.esc(s.nama_lengkap) + '</p><p class="ed-row-meta">' + stuTxCount + ' TRANSAKSI TABUNGAN</p></div></div></td>' +
          '<td data-label="Saldo" class="tabular-nums" style="font-weight:800;">' + U.esc(U.formatRupiah(bal)) + '</td>' +
          '<td data-label="Aksi"><div class="cell-actions">' +
          '<button type="button" class="btn btn-sm btn-sky" data-setor-tabung="' + U.esc(s.id_siswa) + '">+ Setor</button>' +
          '<button type="button" class="btn btn-sm btn-soft" data-tarik-tabung="' + U.esc(s.id_siswa) + '"' + (bal <= 0 ? ' disabled' : '') + '>- Tarik</button>' +
          '</div></td>' +
          '</tr>'
        );
      }).join('');
      tableHtml = '<div class="ed-table-scroll"><table class="ed-table ed-table-responsive"><thead><tr><th>Siswa</th><th>Saldo Tabungan</th><th>Aksi Setor / Tarik</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    } else {
      const targetItem = curItem || { id_item: 'DEFAULT', judul: 'KK & Akta Siswa', kategori: 'Berkas Administrasi', tenggat: U.todayISO() };
      const stMap = {};
      (data.checklist_status || []).forEach(function (st) {
        if (st.id_item === targetItem.id_item) stMap[st.id_siswa] = st;
      });
      const itemPillsHtml =
        '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
        '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">' +
        items.map(function (it) {
          const act = it.id_item === targetItem.id_item;
          return '<button type="button" class="btn btn-sm ' + (act ? 'btn-primary' : 'btn-soft') + '" data-pick-chk-item="' + U.esc(it.id_item) + '">' + U.esc(it.judul) + '</button>';
        }).join('') +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;">' +
        '<button type="button" id="btn-chk-add-item" class="btn btn-sm btn-sky">+ Berkas Baru</button>' +
        (items.length > 1 ? '<button type="button" id="btn-chk-del-item" class="btn btn-sm btn-soft" data-del-chk-id="' + U.esc(targetItem.id_item) + '">Hapus Berkas</button>' : '') +
        '</div>' +
        '</div>';

      const visibleChkSiswa = periodTab === 'BELUM'
        ? activeSiswa.filter(function (s) { return !(stMap[s.id_siswa] && stMap[s.id_siswa].sudah_kumpul); })
        : periodTab === 'LUNAS'
          ? activeSiswa.filter(function (s) { return Boolean(stMap[s.id_siswa] && stMap[s.id_siswa].sudah_kumpul); })
          : activeSiswa;
      const rows = visibleChkSiswa.map(function (s, idx) {
        const ok = stMap[s.id_siswa] && stMap[s.id_siswa].sudah_kumpul;
        return (
          '<tr class="is-hoverable">' +
          '<td data-label="Siswa"><div class="ed-row-main"><span class="dark-sq">' + String(idx + 1).padStart(2, '0') + '</span>' +
          '<div><p class="ed-row-title">' + U.esc(s.nama_lengkap) + '</p><p class="ed-row-meta">' + U.esc(targetItem.judul.toUpperCase()) + '</p></div></div></td>' +
          '<td data-label="Status"><span style="font-weight:700;color:' + (ok ? 'var(--mint-fg)' : 'var(--cream-fg)') + ';">' + (ok ? 'Lengkap' : 'Belum') + '</span></td>' +
          '<td data-label="Checklist"><button type="button" class="btn btn-sm ' + (ok ? 'btn-sky' : '') + '" data-toggle-chk-stu="' + U.esc(s.id_siswa) + '" data-toggle-chk-item="' + U.esc(targetItem.id_item) + '">' + (ok ? '\u2713 Lengkap' : 'Centang') + '</button></td>' +
          '</tr>'
        );
      }).join('');
      tableHtml = itemPillsHtml + '<div class="ed-table-scroll"><table class="ed-table ed-table-responsive"><thead><tr><th>Siswa</th><th>Status Berkas</th><th>Checklist</th></tr></thead><tbody>' + (rows || '<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:18px;">Tidak ada siswa pada filter ini.</td></tr>') + '</tbody></table></div>';
    }

    container.innerHTML =
      '<section aria-label="Kas, Berkas, dan Drive">' +
      '<div class="ed-top-grid">' +
      '<div class="ed-col-left">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Saldo Kas Kelas ' + U.esc(settings.nama_kelas) + '</h2></div>' +
      '<div class="sky-hero">' +
      '<div class="sky-hero-head">' +
      '<div>' +
      '<p class="hero-big-num tabular-nums">' + U.esc(U.formatRupiah(kasSum.saldo)) + '</p>' +
      '<p class="hero-sub tabular-nums">' + lunasCount + '/' + activeSiswa.length + ' lunas &bull; Keluar ' + U.esc(U.formatRupiah(kasSum.keluar)) + ' &bull; Tabungan ' + U.esc(U.formatRupiah(tabSum.totalSaldo)) + '</p>' +
      '</div>' +
      '<span class="hero-dark-pill tabular-nums">' + pctLunas + '% Terkumpul</span>' +
      '</div>' +
      '<div class="spark-box">' +
      UI.renderSparklineSvg(kasSpark, {
        minVal: 0,
        tooltipText: 'Saldo \u2022 ' + U.formatRupiah(kasSum.saldo),
        ariaLabel: 'Grafik pertumbuhan saldo kas'
      }) +
      '</div>' +
      '<div class="tf-row">' +
      [
        { id: 'ALL', lbl: 'SEMUA (' + activeSiswa.length + ')' },
        { id: 'LUNAS', lbl: 'LUNAS / LENGKAP (' + lunasCount + ')' },
        { id: 'BELUM', lbl: 'BELUM (' + (activeSiswa.length - lunasCount) + ')' }
      ].map(function (p) {
        return '<button type="button" class="tf-btn ' + (periodTab === p.id ? 'is-active' : '') + '" data-kas-per="' + p.id + '">' + p.lbl + '</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-col-right">' +
      '<div class="ed-sec-head"><h2 class="ed-sec-title">Ringkasan Administrasi</h2></div>' +
      '<div class="pastel-trio">' +
      '<div class="pastel-card mint"><div><p class="pastel-val tabular-nums">' + lunasCount + ' Lunas</p><p class="pastel-sub">Kas Kelas</p></div>' +
      '<div class="pastel-foot"><span class="white-sq"><i data-lucide="check"></i></span><span class="pastel-tag">' + pctLunas + '%</span></div></div>' +
      '<div class="pastel-card lavender"><div><p class="pastel-val tabular-nums">' + doneFiles + ' Berkas</p><p class="pastel-sub">Berkas Siswa</p></div>' +
      '<div class="pastel-foot"><span class="white-sq"><i data-lucide="folder-check"></i></span><span class="pastel-tag">' + pctFiles + '%</span></div></div>' +
      '<div class="pastel-card cream"><div><p class="pastel-val">PDF / XLS</p><p class="pastel-sub">Google Drive</p></div>' +
      '<div class="pastel-foot"><span class="white-sq"><i data-lucide="cloud"></i></span><span class="pastel-tag">Aman</span></div></div>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="ed-bottom-grid">' +
      '<div>' +
      '<div class="ed-table-toolbar">' +
      '<h2 class="ed-sec-title">Checklist Kas &amp; Berkas</h2>' +
      '<div class="ed-toolbar-actions">' +
      '<div class="mode-seg">' +
      ['Iuran', 'Keluar', 'Tabung', 'Berkas'].map(function (t) {
        return '<button type="button" class="seg-btn ' + (activeModeTab === t ? 'is-active' : '') + '" data-kas-tab="' + t + '">' + t + '</button>';
      }).join('') +
      '</div>' +
      '<button type="button" id="btn-kas-catat-modal" class="btn btn-sm btn-primary">+ Catat Kas</button>' +
      '<button type="button" id="btn-kas-pdf" class="btn btn-sm">PDF</button>' +
      '<button type="button" id="btn-kas-excel" class="btn btn-sm">Excel</button>' +
      '</div>' +
      '</div>' +
      tableHtml +
      '</div>' +

      '<div class="dark-action-card">' +
      '<div class="stack-sm">' +
      '<h3>Salin Rekap Kas ke Grup WA</h3>' +
      '<p>' + U.esc(waRekapMsg) + '</p>' +
      '</div>' +
      '<button type="button" id="btn-kas-copy-wa" class="btn btn-sky">Salin ke Grup WA</button>' +
      '</div>' +
      '</div>' +
      '</section>';

    UI.refreshIcons(container);

    container.querySelectorAll('[data-kas-per]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        periodTab = btn.getAttribute('data-kas-per');
        render(container, data, settings);
      });
    });

    container.querySelectorAll('[data-kas-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeModeTab = btn.getAttribute('data-kas-tab');
        render(container, data, settings);
      });
    });

    container.querySelector('#btn-kas-catat-modal').addEventListener('click', function () {
      openModal03CatatKas(data, settings);
    });

    container.querySelectorAll('[data-toggle-kas]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const sid = btn.getAttribute('data-toggle-kas');
        const stu = activeSiswa.find(function (s) { return s.id_siswa === sid; });
        const cur = iuranMap[sid];
        await AWK.API.request('toggleKasIuran', {
          id_siswa: sid,
          nama_siswa: stu ? stu.nama_lengkap : '',
          nominal: defaultFee,
          status: cur && cur.status === 'Lunas' ? 'Belum' : 'Lunas'
        });
        UI.showToast('Status iuran kas diperbarui.', 'success');
      });
    });

    container.querySelectorAll('[data-del-kas]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const idKas = btn.getAttribute('data-del-kas');
        const target = kasList.find(function (k) { return k.id_kas === idKas; });
        const ok = await UI.confirmDialog({
          title: 'Hapus Transaksi Pengeluaran?',
          subtitle: target ? target.keterangan : 'Kas Kelas',
          message: 'Transaksi pengeluaran sebesar ' + (target ? U.formatRupiah(target.nominal) : '') + ' akan dihapus dan saldo kas dihitung ulang.',
          confirmLabel: 'Ya, Hapus',
          danger: true
        });
        if (!ok) return;
        await AWK.API.request('deleteKas', { id_kas: idKas });
        UI.showToast('Transaksi pengeluaran dihapus.', 'success');
      });
    });

    container.querySelectorAll('[data-setor-tabung]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-setor-tabung');
        openModal03CatatKas(data, settings, { mode: 'Tabungan', jenisTabungan: 'Setor', id_siswa: sid });
      });
    });

    container.querySelectorAll('[data-tarik-tabung]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-tarik-tabung');
        openModal03CatatKas(data, settings, { mode: 'Tabungan', jenisTabungan: 'Tarik', id_siswa: sid });
      });
    });

    container.querySelectorAll('[data-pick-chk-item]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedChecklistId = btn.getAttribute('data-pick-chk-item');
        render(container, data, settings);
      });
    });

    const addChkBtn = container.querySelector('#btn-chk-add-item');
    if (addChkBtn) {
      addChkBtn.addEventListener('click', function () {
        openAddChecklistModal(settings);
      });
    }

    const delChkBtn = container.querySelector('#btn-chk-del-item');
    if (delChkBtn) {
      delChkBtn.addEventListener('click', async function () {
        const itemId = delChkBtn.getAttribute('data-del-chk-id');
        const itemObj = items.find(function (it) { return it.id_item === itemId; });
        const ok = await UI.confirmDialog({
          title: 'Hapus Checklist Berkas?',
          subtitle: itemObj ? itemObj.judul : 'Checklist Berkas',
          message: 'Seluruh status pengumpulan siswa pada item berkas ini akan ikut dihapus.',
          confirmLabel: 'Ya, Hapus',
          danger: true
        });
        if (!ok) return;
        await AWK.API.request('deleteChecklistItem', { id_item: itemId });
        selectedChecklistId = '';
        UI.showToast('Item checklist berkas dihapus.', 'success');
      });
    }

    container.querySelectorAll('[data-toggle-chk-stu]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const sid = btn.getAttribute('data-toggle-chk-stu');
        const itemId = btn.getAttribute('data-toggle-chk-item');
        const existing = (data.checklist_status || []).find(function (c) {
          return c.id_item === itemId && c.id_siswa === sid;
        });
        await AWK.API.request('toggleChecklistStatus', {
          id_item: itemId,
          id_siswa: sid,
          sudah_kumpul: !(existing && existing.sudah_kumpul)
        });
        UI.showToast('Status kelengkapan berkas diperbarui.', 'success');
      });
    });

    container.querySelector('#btn-kas-excel').addEventListener('click', function () {
      if (activeModeTab === 'Keluar') {
        const keluarRows = kasList.filter(function (k) { return k.jenis === 'Keluar'; });
        UI.exportCSV(
          'pengeluaran-kas-' + settings.nama_kelas + '.csv',
          ['No', 'Tanggal', 'Keterangan', 'Nominal'],
          keluarRows.map(function (k, idx) { return [idx + 1, k.tanggal, k.keterangan, k.nominal]; })
        );
        return;
      }
      if (activeModeTab === 'Tabung') {
        UI.exportCSV(
          'tabungan-siswa-' + settings.nama_kelas + '.csv',
          ['No', 'NIS', 'Nama Siswa', 'Saldo Tabungan'],
          activeSiswa.map(function (s, idx) { return [idx + 1, s.nis || '-', s.nama_lengkap, tabSum.perSiswa[s.id_siswa] || 0]; })
        );
        return;
      }
      if (activeModeTab === 'Berkas' && curItem) {
        const stMap = {};
        (data.checklist_status || []).forEach(function (st) {
          if (st.id_item === curItem.id_item) stMap[st.id_siswa] = st;
        });
        UI.exportCSV(
          'checklist-berkas-' + settings.nama_kelas + '.csv',
          ['No', 'Nama Siswa', 'Berkas / Tugas', 'Status'],
          activeSiswa.map(function (s, idx) {
            const ok = stMap[s.id_siswa] && stMap[s.id_siswa].sudah_kumpul;
            return [idx + 1, s.nama_lengkap, curItem.judul, ok ? 'Lengkap' : 'Belum'];
          })
        );
        return;
      }
      const headers = ['No', 'Nama Siswa', 'Status Iuran', 'Nominal'];
      const rows = activeSiswa.map(function (s, idx) {
        const r = iuranMap[s.id_siswa];
        const lunas = r && r.status === 'Lunas';
        return [idx + 1, s.nama_lengkap, lunas ? 'Lunas' : 'Belum', lunas ? (r.nominal || defaultFee) : 0];
      });
      UI.exportCSV('rekap-kas-' + settings.nama_kelas + '.csv', headers, rows);
    });

    container.querySelector('#btn-kas-pdf').addEventListener('click', function () {
      if (activeModeTab === 'Tabung') {
        const rows = activeSiswa.map(function (s, idx) {
          return '<tr><td>' + (idx + 1) + '</td><td>' + U.esc(s.nama_lengkap) + '</td><td>' + U.esc(U.formatRupiah(tabSum.perSiswa[s.id_siswa] || 0)) + '</td></tr>';
        }).join('');
        UI.openPrintWindow({
          title: 'Laporan Tabungan Siswa',
          subtitle: 'Kelas ' + settings.nama_kelas + ' | Total Saldo Tabungan: ' + U.formatRupiah(tabSum.totalSaldo),
          settings: settings,
          bodyHtml: '<table><thead><tr><th>No</th><th>Nama Siswa</th><th>Saldo Tabungan</th></tr></thead><tbody>' + rows + '</tbody></table>'
        });
        return;
      }
      if (activeModeTab === 'Berkas' && curItem) {
        const stMap = {};
        (data.checklist_status || []).forEach(function (st) {
          if (st.id_item === curItem.id_item) stMap[st.id_siswa] = st;
        });
        const rows = activeSiswa.map(function (s, idx) {
          const ok = stMap[s.id_siswa] && stMap[s.id_siswa].sudah_kumpul;
          return '<tr><td>' + (idx + 1) + '</td><td>' + U.esc(s.nama_lengkap) + '</td><td>' + U.esc(curItem.judul) + '</td><td>' + (ok ? 'Lengkap' : 'Belum') + '</td></tr>';
        }).join('');
        UI.openPrintWindow({
          title: 'Laporan Kelengkapan Berkas & Tugas Siswa',
          subtitle: curItem.judul + ' | Kelas ' + settings.nama_kelas,
          settings: settings,
          bodyHtml: '<table><thead><tr><th>No</th><th>Nama Siswa</th><th>Berkas</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table>'
        });
        return;
      }
      const rows = activeSiswa.map(function (s, idx) {
        const r = iuranMap[s.id_siswa];
        const lunas = r && r.status === 'Lunas';
        return '<tr><td>' + (idx + 1) + '</td><td>' + U.esc(s.nama_lengkap) + '</td><td>' + (lunas ? 'Lunas' : 'Belum') + '</td><td>' + (lunas ? U.esc(U.formatRupiah(r.nominal || defaultFee)) : '-') + '</td></tr>';
      }).join('');
      UI.openPrintWindow({
        title: 'Laporan Kas & Kelengkapan Berkas',
        subtitle: 'Kelas ' + settings.nama_kelas + ' | Saldo Bersih: ' + U.formatRupiah(kasSum.saldo),
        settings: settings,
        bodyHtml: '<table><thead><tr><th>No</th><th>Nama Siswa</th><th>Status</th><th>Nominal</th></tr></thead><tbody>' + rows + '</tbody></table>'
      });
    });

    container.querySelector('#btn-kas-copy-wa').addEventListener('click', function () {
      UI.copyToClipboard(waRekapMsg, 'Rekap kas disalin untuk ditempel ke grup WA.');
    });
  }

  AWK.Views = AWK.Views || {};
  AWK.Views.kas = {
    title: 'Kas, Berkas & Drive',
    render: render,
    unmount: function () {}
  };
})(window);
