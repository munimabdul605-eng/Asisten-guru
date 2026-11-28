/**
 * Utilitas UI bersama: Icon refresh, Web Audio API feedback, Toast, Focus Trap,
 * Modal Master-Detail, Custom Select (Dropdown & Mobile Bottom Sheet), CSV & Cetak PDF.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;

  let audioCtx = null;
  let activeModalCleanup = null;
  let activeSelectCleanup = null;

  function refreshIcons(scope) {
    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      try {
        root.lucide.createIcons({
          root: scope || document,
          attrs: { 'aria-hidden': 'true' }
        });
      } catch (e) {
        // Abaikan jika ikon belum siap
      }
    }
  }

  function announce(message, assertive) {
    const el = document.getElementById(assertive ? 'aria-live-assertive' : 'aria-live-polite');
    if (!el) return;
    el.textContent = '';
    requestAnimationFrame(function () {
      el.textContent = U.sanitizeText(message);
    });
  }

  function showToast(message, variant) {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const type = variant || 'info';
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const msgSpan = document.createElement('span');
    msgSpan.textContent = U.sanitizeText(message);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-ghost';
    closeBtn.style.minHeight = '32px';
    closeBtn.style.padding = '4px 8px';
    closeBtn.style.fontSize = '0.78rem';
    closeBtn.textContent = 'Tutup';
    closeBtn.setAttribute('aria-label', 'Tutup notifikasi');
    function dismissToast() {
      if (!toast.isConnected || toast.classList.contains('is-closing')) return;
      if (AWK.Motion && AWK.Motion.isReduced()) {
        toast.remove();
        return;
      }
      toast.classList.add('is-closing');
      setTimeout(function () {
        if (toast.isConnected) toast.remove();
      }, 170);
    }

    closeBtn.addEventListener('click', dismissToast);

    toast.appendChild(msgSpan);
    toast.appendChild(closeBtn);
    region.appendChild(toast);
    announce(message, type === 'error');

    setTimeout(dismissToast, 4500);
  }

  /**
   * Umpan balik suara Web Audio API untuk scan QR sukses / gagal.
   */
  function playBeep(kind) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        if (kind === 'success') {
          navigator.vibrate([80, 50, 80]);
        } else {
          navigator.vibrate([200]);
        }
      }
      const Ctx = root.AudioContext || root.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (kind === 'success') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.08);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.setValueAtTime(160, now + 0.1);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.start(now);
        osc.stop(now + 0.27);
      }
    } catch (e) {
      // Abaikan jika audio diblokir oleh kebijakan browser
    }
  }

  function trapFocus(container, onClose) {
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    function getFocusable() {
      return Array.from(container.querySelectorAll(focusableSelector)).filter(function (el) {
        return el.offsetParent !== null || el === document.activeElement;
      });
    }

    function onKeydown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (onClose) onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = getFocusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    container.addEventListener('keydown', onKeydown);
    const initial = getFocusable()[0];
    if (initial) initial.focus();

    return function () {
      container.removeEventListener('keydown', onKeydown);
    };
  }

  function closeModal(immediate) {
    if (activeModalCleanup) {
      activeModalCleanup(Boolean(immediate));
      activeModalCleanup = null;
    }
  }

  function openModal(opts) {
    const previousFocus = document.activeElement;
    const rawOrigin =
      opts.originEl ||
      (previousFocus && previousFocus.closest && previousFocus.closest('#main-content button, #main-content a, #main-content tr')
        ? previousFocus
        : null);
    const originRect = rawOrigin && rawOrigin.isConnected ? rawOrigin.getBoundingClientRect() : null;

    closeModal(true);
    const rootEl = document.getElementById('modal-root');
    if (!rootEl) return { close: function () {} };

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';

    const dialog = document.createElement('div');
    dialog.className = 'modal-dialog' + (opts.size === 'lg' ? ' modal-lg' : '');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const titleId = 'modal-title-' + Date.now();
    dialog.setAttribute('aria-labelledby', titleId);

    const headHtml =
      '<div class="modal-head">' +
      '<div>' +
      '<h2 id="' + titleId + '" class="modal-title">' + U.esc(opts.title || '') + '</h2>' +
      (opts.subtitle ? '<p class="modal-subtitle">' + U.esc(opts.subtitle) + '</p>' : '') +
      '</div>' +
      '<button type="button" class="btn-icon-only" data-modal-close aria-label="Tutup dialog">' +
      '<i data-lucide="x" aria-hidden="true"></i>' +
      '</button>' +
      '</div>';

    const bodyHtml = '<div class="modal-body">' + (opts.bodyHtml || '') + '</div>';
    const footHtml = opts.footerHtml ? '<div class="modal-foot">' + opts.footerHtml + '</div>' : '';

    dialog.innerHTML = headHtml + bodyHtml + footHtml;
    overlay.appendChild(dialog);
    rootEl.appendChild(overlay);
    refreshIcons(overlay);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    requestAnimationFrame(function () {
      if (!overlay.isConnected) return;
      overlay.classList.add('is-open');
      if (AWK.Motion && originRect) {
        AWK.Motion.flipEnter(dialog, originRect);
      }
    });

    let closing = false;
    function finishClose() {
      if (releaseFocus) releaseFocus();
      if (overlay.isConnected) overlay.remove();
      document.body.style.overflow = prevOverflow;
      activeModalCleanup = null;
      if (opts.onClose) opts.onClose();
      if (previousFocus && typeof previousFocus.focus === 'function' && previousFocus.isConnected) {
        previousFocus.focus();
      }
    }

    function close(immediate) {
      if (closing) return;
      closing = true;
      if (immediate === true || (AWK.Motion && AWK.Motion.isReduced())) {
        finishClose();
        return;
      }
      overlay.classList.add('is-closing');
      const liveRect = rawOrigin && rawOrigin.isConnected ? rawOrigin.getBoundingClientRect() : null;
      if (AWK.Motion && liveRect) {
        AWK.Motion.flipExit(dialog, liveRect);
      }
      setTimeout(finishClose, 170);
    }

    const releaseFocus = trapFocus(dialog, function () { close(false); });
    activeModalCleanup = close;

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close(false);
    });
    dialog.querySelectorAll('[data-modal-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { close(false); });
    });

    if (typeof opts.onMount === 'function') {
      opts.onMount(dialog, close);
      refreshIcons(dialog);
    }

    return { close: close, dialog: dialog };
  }

  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      let resolved = false;
      const footerHtml =
        '<button type="button" class="btn" data-confirm-cancel>Batal</button>' +
        '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-confirm-ok>' +
        U.esc(opts.confirmLabel || 'Ya, Lanjutkan') +
        '</button>';

      openModal({
        title: opts.title || 'Konfirmasi',
        subtitle: opts.subtitle || '',
        bodyHtml: '<p>' + U.esc(opts.message || '') + '</p>',
        footerHtml: footerHtml,
        onMount: function (dialog, close) {
          dialog.querySelector('[data-confirm-cancel]').addEventListener('click', function () {
            resolved = true;
            close();
            resolve(false);
          });
          dialog.querySelector('[data-confirm-ok]').addEventListener('click', function () {
            resolved = true;
            close();
            resolve(true);
          });
        },
        onClose: function () {
          if (!resolved) resolve(false);
        }
      });
    });
  }

  /**
   * Solid Custom Select: dropdown desktop & bottom sheet di HP (<= 768px).
   */
  function closeCustomSelect(immediate) {
    if (activeSelectCleanup) {
      activeSelectCleanup(Boolean(immediate));
      activeSelectCleanup = null;
    }
  }

  function mountCustomSelect(container, config) {
    if (!container) return null;
    closeCustomSelect();

    let currentValue = config.value ?? '';
    let options = Array.isArray(config.options) ? config.options : [];

    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'cselect';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cselect-trigger';
    if (config.id) trigger.id = config.id;
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (config.ariaLabel) trigger.setAttribute('aria-label', config.ariaLabel);

    const valueSpan = document.createElement('span');
    valueSpan.className = 'cselect-value';

    const chevWrap = document.createElement('span');
    chevWrap.className = 'cselect-chevron';
    chevWrap.setAttribute('aria-hidden', 'true');
    chevWrap.innerHTML = '<i data-lucide="chevron-down" aria-hidden="true"></i>';

    trigger.appendChild(valueSpan);
    trigger.appendChild(chevWrap);
    wrapper.appendChild(trigger);
    container.appendChild(wrapper);

    function updateTriggerText() {
      const found = options.find(function (o) {
        return String(o.value) === String(currentValue);
      });
      valueSpan.textContent = found ? found.label : (config.placeholder || 'Pilih opsi');
    }
    updateTriggerText();
    refreshIcons(wrapper);

    function openPopover() {
      closeCustomSelect(true);
      const portal = document.getElementById('select-portal');
      if (!portal) return;

      const backdrop = document.createElement('div');
      backdrop.className = 'cselect-backdrop';

      const pop = document.createElement('div');
      pop.className = 'cselect-popover';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', config.label || 'Pilih opsi');

      const sheetHead = document.createElement('div');
      sheetHead.className = 'cselect-sheet-head';
      sheetHead.innerHTML =
        '<span>' + U.esc(config.label || 'Pilih Opsi') + '</span>' +
        '<button type="button" class="btn-icon-only" data-sheet-close aria-label="Tutup pilihan">' +
        '<i data-lucide="x" aria-hidden="true"></i>' +
        '</button>';
      pop.appendChild(sheetHead);

      let searchInput = null;
      if (config.searchable) {
        const sw = document.createElement('div');
        sw.className = 'cselect-search-wrap';
        searchInput = document.createElement('input');
        searchInput.type = 'search';
        searchInput.className = 'input';
        searchInput.placeholder = 'Cari pilihan...';
        searchInput.setAttribute('aria-label', 'Cari pilihan');
        sw.appendChild(searchInput);
        pop.appendChild(sw);
      }

      const listEl = document.createElement('div');
      listEl.className = 'cselect-options';
      listEl.setAttribute('role', 'listbox');
      pop.appendChild(listEl);

      portal.appendChild(backdrop);
      portal.appendChild(pop);
      refreshIcons(pop);
      trigger.setAttribute('aria-expanded', 'true');

      // Posisi popover di desktop (> 768px)
      function positionDesktop() {
        if (root.innerWidth <= 768) return;
        const rect = trigger.getBoundingClientRect();
        const width = Math.max(rect.width, 220);
        const left = Math.min(rect.left, root.innerWidth - width - 12);
        const spaceBelow = root.innerHeight - rect.bottom - 12;
        pop.style.width = Math.min(width, root.innerWidth - 24) + 'px';
        pop.style.left = Math.max(12, left) + 'px';
        if (spaceBelow >= 200 || spaceBelow >= rect.top) {
          pop.style.top = rect.bottom + 6 + 'px';
          pop.style.bottom = 'auto';
          pop.style.maxHeight = Math.min(320, Math.max(160, spaceBelow)) + 'px';
        } else {
          pop.style.bottom = root.innerHeight - rect.top + 6 + 'px';
          pop.style.top = 'auto';
          pop.style.maxHeight = Math.min(320, Math.max(160, rect.top - 12)) + 'px';
        }
      }
      positionDesktop();

      function renderOptions(filterText) {
        listEl.innerHTML = '';
        const q = String(filterText || '').trim().toLowerCase();
        const filtered = q
          ? options.filter(function (o) {
              return (
                String(o.label).toLowerCase().includes(q) ||
                String(o.sublabel || '').toLowerCase().includes(q)
              );
            })
          : options;

        if (filtered.length === 0) {
          const empty = document.createElement('p');
          empty.className = 'state-desc';
          empty.style.padding = '12px';
          empty.textContent = 'Tidak ada pilihan yang cocok.';
          listEl.appendChild(empty);
          return;
        }

        filtered.forEach(function (opt) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cselect-option';
          btn.setAttribute('role', 'option');
          const isSelected = String(opt.value) === String(currentValue);
          btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');

          const left = document.createElement('span');
          left.textContent = opt.label;
          if (opt.sublabel) {
            const sub = document.createElement('span');
            sub.className = 'cselect-option-sub';
            sub.textContent = opt.sublabel;
            left.appendChild(sub);
          }
          btn.appendChild(left);

          if (isSelected) {
            const check = document.createElement('i');
            check.setAttribute('data-lucide', 'check');
            check.setAttribute('aria-hidden', 'true');
            btn.appendChild(check);
          }

          btn.addEventListener('click', function () {
            currentValue = opt.value;
            updateTriggerText();
            close(true);
            if (typeof config.onChange === 'function') {
              config.onChange(opt.value, opt);
            }
          });
          listEl.appendChild(btn);
        });
        refreshIcons(listEl);
      }

      renderOptions('');

      if (searchInput) {
        searchInput.addEventListener('input', function () {
          renderOptions(searchInput.value);
        });
      }

      function onDocKeydown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          close(false);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const btns = Array.from(listEl.querySelectorAll('.cselect-option'));
          if (btns.length === 0) return;
          e.preventDefault();
          const activeIdx = btns.indexOf(document.activeElement);
          let nextIdx = e.key === 'ArrowDown' ? activeIdx + 1 : activeIdx - 1;
          if (nextIdx < 0) nextIdx = btns.length - 1;
          if (nextIdx >= btns.length) nextIdx = 0;
          btns[nextIdx].focus();
        }
      }

      let selectClosing = false;
      function finishSelectClose() {
        document.removeEventListener('keydown', onDocKeydown);
        if (backdrop.isConnected) backdrop.remove();
        if (pop.isConnected) pop.remove();
        trigger.setAttribute('aria-expanded', 'false');
        activeSelectCleanup = null;
        if (trigger.isConnected) trigger.focus();
      }

      function close(immediate) {
        if (selectClosing) return;
        selectClosing = true;
        if (immediate === true || (AWK.Motion && AWK.Motion.isReduced())) {
          finishSelectClose();
          return;
        }
        backdrop.classList.add('is-closing');
        pop.classList.add('is-closing');
        setTimeout(finishSelectClose, 155);
      }

      activeSelectCleanup = close;
      document.addEventListener('keydown', onDocKeydown);
      backdrop.addEventListener('click', function () { close(false); });
      sheetHead.querySelector('[data-sheet-close]').addEventListener('click', function () { close(false); });

      requestAnimationFrame(function () {
        if (!backdrop.isConnected) return;
        backdrop.classList.add('is-open');
        pop.classList.add('is-open');
      });

      if (searchInput && root.innerWidth > 768) {
        searchInput.focus();
      } else {
        const selectedBtn = listEl.querySelector('[aria-selected="true"]') || listEl.querySelector('.cselect-option');
        if (selectedBtn) selectedBtn.focus();
      }
    }

    trigger.addEventListener('click', openPopover);

    return {
      getValue: function () {
        return currentValue;
      },
      setValue: function (val) {
        currentValue = val;
        updateTriggerText();
      },
      setOptions: function (nextOpts, nextVal) {
        options = Array.isArray(nextOpts) ? nextOpts : [];
        if (nextVal !== undefined) currentValue = nextVal;
        updateTriggerText();
      }
    };
  }

  function statusBadgeHtml(status) {
    const map = {
      Hadir: { cls: 'badge-hadir', icon: 'check-circle-2' },
      Izin: { cls: 'badge-izin', icon: 'file-text' },
      Sakit: { cls: 'badge-sakit', icon: 'thermometer' },
      Alpa: { cls: 'badge-alpa', icon: 'alert-circle' },
      Lunas: { cls: 'badge-hadir', icon: 'check-circle-2' },
      Belum: { cls: 'badge-alpa', icon: 'clock' },
      Aktif: { cls: 'badge-hadir', icon: 'check' },
      Nonaktif: { cls: 'badge-neutral', icon: 'minus-circle' },
      Prestasi: { cls: 'badge-hadir', icon: 'award' },
      'Prestasi Akademik/Non-Akademik': { cls: 'badge-hadir', icon: 'award' },
      'Sikap Baik': { cls: 'badge-brand', icon: 'heart-handshake' },
      Keterlambatan: { cls: 'badge-sakit', icon: 'clock' },
      'Pelanggaran Tata Tertib': { cls: 'badge-alpa', icon: 'shield-alert' },
      'Konseling/Pembinaan': { cls: 'badge-alpa', icon: 'clipboard-list' },
      'Konseling / Koordinasi BK': { cls: 'badge-amber', icon: 'clipboard-list' },
      'Kemajuan Belajar': { cls: 'badge-hadir', icon: 'sparkles' },
      'Kebiasaan Baik': { cls: 'badge-brand', icon: 'heart-handshake' },
      'Perlu Pendampingan': { cls: 'badge-amber', icon: 'hand-helping' },
      'Info Kesehatan': { cls: 'badge-sakit', icon: 'heart-pulse' },
      'Keaktifan Kelas': { cls: 'badge-brand', icon: 'sparkles' },
      'Progres Tugas / Praktik': { cls: 'badge-izin', icon: 'clipboard-check' },
      'Perlu Pendampingan Remidi': { cls: 'badge-alpa', icon: 'hand-helping' },
      'Prestasi Mapel': { cls: 'badge-hadir', icon: 'award' },
      Menunggu: { cls: 'badge-alpa', icon: 'clock' },
      Diproses: { cls: 'badge-amber', icon: 'loader' },
      Selesai: { cls: 'badge-hadir', icon: 'check-circle-2' }
    };
    const item = map[status] || { cls: 'badge-neutral', icon: 'tag' };
    return (
      '<span class="badge ' + item.cls + '">' +
      '<i data-lucide="' + item.icon + '" aria-hidden="true"></i>' +
      '<span>' + U.esc(status) + '</span>' +
      '</span>'
    );
  }

  function renderStateBox(opts) {
    const cls = opts.type === 'error' ? 'state-box state-error' : opts.type === 'loading' ? 'state-box state-loading' : 'state-box';
    return (
      '<div class="' + cls + '" role="' + (opts.type === 'error' ? 'alert' : 'status') + '">' +
      '<p class="state-title">' + U.esc(opts.title || '') + '</p>' +
      (opts.description ? '<p class="state-desc">' + U.esc(opts.description) + '</p>' : '') +
      (opts.actionHtml ? '<div style="margin-top:8px;">' + opts.actionHtml + '</div>' : '') +
      '</div>'
    );
  }

  function exportCSV(filename, headers, rows) {
    const escapeCell = function (val) {
      const s = U.sanitizeText(String(val ?? '')).replace(/"/g, '""');
      return '"' + s + '"';
    };
    const lines = [headers.map(escapeCell).join(',')];
    (rows || []).forEach(function (r) {
      lines.push(r.map(escapeCell).join(','));
    });
    const csv = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Berkas CSV ' + filename + ' berhasil diunduh.', 'success');
  }

  async function copyToClipboard(text, successMsg) {
    const clean = U.sanitizeText(text);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(clean);
      } else {
        throw new Error('Fallback');
      }
      showToast(successMsg || 'Teks disalin ke papan klip.', 'success');
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = clean;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showToast(successMsg || 'Teks disalin ke papan klip.', 'success');
        return true;
      } catch (err2) {
        showToast('Gagal menyalin teks otomatis. Silakan salin manual.', 'error');
        return false;
      } finally {
        ta.remove();
      }
    }
  }

  function buildPrintableDocumentHtml(opts) {
    const settings = opts.settings || AWK.Store.getSettings();
    const jenjang = (settings && settings.jenjang) || (AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'smp');
    const roleLabel = U.getJenjangConfig(jenjang).roleTitle;
    const isMapel = jenjang === 'mapel';
    const metaLine = isMapel
      ? 'Mapel ' + (settings.nama_mapel || 'Matematika') + ' | Kelas ' + settings.nama_kelas + ' | Semester ' + settings.semester + ' ' + settings.tahun_ajaran + ' | ' + roleLabel + ': ' + settings.nama_wali_kelas
      : 'Kelas ' + settings.nama_kelas + ' | Semester ' + settings.semester + ' ' + settings.tahun_ajaran + ' | ' + roleLabel + ': ' + settings.nama_wali_kelas;
    const signLine = isMapel
      ? roleLabel + ' ' + (settings.nama_mapel || '') + ' (' + settings.nama_kelas + ')'
      : roleLabel + ' ' + settings.nama_kelas;
    return (
      '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
      '<title>' + U.esc(opts.title || 'Laporan ' + roleLabel) + '</title>' +
      '<style>' +
      'body{font-family:Georgia,serif;color:#0F172A;margin:28px;font-size:13px;line-height:1.5;}' +
      '.kop{border-bottom:2px solid #1E3A8A;padding-bottom:10px;margin-bottom:16px;}' +
      '.kop h1{margin:0;font-size:18px;color:#1E3A8A;}' +
      '.kop p{margin:2px 0 0;font-family:sans-serif;font-size:12px;color:#334155;}' +
      '.doc-title{font-size:16px;margin:0 0 4px;}' +
      '.doc-sub{font-family:sans-serif;font-size:12px;color:#475569;margin:0 0 14px;}' +
      'table{width:100%;border-collapse:collapse;font-family:sans-serif;font-size:12px;margin-bottom:18px;}' +
      'th,td{border:1px solid #CBD5E1;padding:6px 8px;text-align:left;vertical-align:top;}' +
      'th{background:#EDF1F7;color:#0F172A;font-weight:700;}' +
      '.warn{background:#FEF2F2;color:#991B1B;font-weight:700;}' +
      '.ttd{margin-top:28px;display:flex;justify-content:flex-end;font-family:sans-serif;}' +
      '.ttd-box{text-align:center;min-width:220px;}' +
      '.ttd-space{height:58px;}' +
      '.no-print-bar{font-family:sans-serif;margin-bottom:14px;padding:8px 12px;background:#EDF1F7;border-radius:6px;display:flex;justify-content:space-between;align-items:center;}' +
      '@media print{.no-print-bar{display:none;} body{margin:12mm;}}' +
      '</style></head><body>' +
      '<div class="no-print-bar"><span>Pratinjau Cetak Resmi (Simpan sebagai PDF dari dialog cetak)</span>' +
      '<button type="button" onclick="window.print()" style="padding:8px 14px;background:#1E3A8A;color:#fff;border:0;border-radius:6px;cursor:pointer;font-weight:600;">Cetak / Simpan PDF</button></div>' +
      '<div class="kop"><h1>' + U.esc(settings.nama_sekolah) + '</h1>' +
      '<p>' + U.esc(metaLine) + '</p></div>' +
      '<h2 class="doc-title">' + U.esc(opts.title || 'Laporan') + '</h2>' +
      (opts.subtitle ? '<p class="doc-sub">' + U.esc(opts.subtitle) + '</p>' : '') +
      (opts.bodyHtml || '') +
      '<div class="ttd"><div class="ttd-box">' +
      '<p>Dicetak pada ' + U.esc(U.formatDateId(U.todayISO())) + '</p>' +
      '<p>' + U.esc(signLine) + '</p>' +
      '<div class="ttd-space"></div>' +
      '<p><strong>' + U.esc(settings.nama_wali_kelas) + '</strong></p>' +
      '</div></div></body></html>'
    );
  }

  function buildQrSvg(text, cellSize) {
    const val = String(text || 'QR-KELAS').trim();
    if (typeof root.qrcode === 'function') {
      try {
        const qr = root.qrcode(0, 'M');
        qr.addData(val);
        qr.make();
        return qr.createSvgTag(cellSize || 3, 2);
      } catch (e) {
        // Fallback ke pola sederhana
      }
    }
    return '<svg viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="6" height="6" fill="currentColor"/><rect x="14" y="1" width="6" height="6" fill="currentColor"/><rect x="1" y="14" width="6" height="6" fill="currentColor"/><rect x="9" y="9" width="3" height="3" fill="currentColor"/></svg>';
  }

  /**
   * Monotone cubic spline (Fritsch-Carlson) area sparkline SVG generator.
   * Mengembalikan markup SVG responsif lengkap dengan garis target, titik aktif halo, & tooltip.
   */
  function renderSparklineSvg(points, opts) {
    const o = opts || {};
    const pts = Array.isArray(points) && points.length >= 2
      ? points
      : [
          { label: '19/11', val: 90 },
          { label: '20/11', val: 93 },
          { label: '23/11', val: 87 },
          { label: '24/11', val: 90 },
          { label: '25/11', val: 96 },
          { label: '26/11', val: 93.3 }
        ];
    const W = 430;
    const H = 90;
    const padL = 12;
    const padR = 14;
    const padT = 22;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const vals = pts.map(function (p) { return U.parseNum(p.val, 0); });
    const rawMin = o.minVal !== undefined ? o.minVal : Math.min.apply(null, vals);
    const rawMax = o.maxVal !== undefined ? o.maxVal : Math.max.apply(null, vals);
    const span = Math.max(8, rawMax - rawMin);
    const minV = rawMin - span * 0.18;
    const maxV = rawMax + span * 0.22;

    const coords = pts.map(function (p, i) {
      const x = padL + (i / Math.max(1, pts.length - 1)) * plotW;
      const ratio = (U.parseNum(p.val, 0) - minV) / Math.max(1, maxV - minV);
      const y = padT + (1 - Math.max(0, Math.min(1, ratio))) * plotH;
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, label: p.label || '', val: p.val };
    });

    // Compute Fritsch-Carlson monotone tangents
    const n = coords.length;
    const secants = [];
    for (let i = 0; i < n - 1; i++) {
      secants.push((coords[i + 1].y - coords[i].y) / Math.max(0.01, coords[i + 1].x - coords[i].x));
    }
    const tangents = [secants[0] || 0];
    for (let i = 1; i < n - 1; i++) {
      if (secants[i - 1] * secants[i] <= 0) {
        tangents.push(0);
      } else {
        tangents.push((secants[i - 1] + secants[i]) / 2);
      }
    }
    tangents.push(secants[n - 2] || 0);

    let linePath = 'M ' + coords[0].x + ' ' + coords[0].y;
    for (let i = 0; i < n - 1; i++) {
      const dx = (coords[i + 1].x - coords[i].x) / 3;
      const c1x = Math.round((coords[i].x + dx) * 10) / 10;
      const c1y = Math.round((coords[i].y + tangents[i] * dx) * 10) / 10;
      const c2x = Math.round((coords[i + 1].x - dx) * 10) / 10;
      const c2y = Math.round((coords[i + 1].y - tangents[i + 1] * dx) * 10) / 10;
      linePath += ' C ' + c1x + ' ' + c1y + ', ' + c2x + ' ' + c2y + ', ' + coords[i + 1].x + ' ' + coords[i + 1].y;
    }

    const baseY = H - padB + 4;
    const areaPath = linePath + ' L ' + coords[n - 1].x + ' ' + baseY + ' L ' + coords[0].x + ' ' + baseY + ' Z';
    const uid = 'spg-' + Math.random().toString(36).slice(2, 7);

    let activeIdx = o.activeIdx !== undefined ? o.activeIdx : n - 1;
    if (activeIdx < 0 || activeIdx >= n) activeIdx = n - 1;
    const act = coords[activeIdx];

    let targetLineHtml = '';
    if (o.targetVal !== undefined && o.targetVal !== null) {
      const tr = (o.targetVal - minV) / Math.max(1, maxV - minV);
      const ty = Math.round((padT + (1 - Math.max(0.08, Math.min(0.92, tr))) * plotH) * 10) / 10;
      const lbl = o.targetLabel || '';
      const lw = lbl ? Math.max(54, lbl.length * 5.2 + 12) : 0;
      targetLineHtml =
        '<line x1="' + padL + '" y1="' + ty + '" x2="' + (W - padR) + '" y2="' + ty + '" stroke="#94A3B8" stroke-width="1" stroke-dasharray="3 3" opacity="0.75"/>' +
        (lbl
          ? '<rect x="' + (padL + 2) + '" y="' + (ty - 14) + '" width="' + lw + '" height="13" rx="6.5" fill="var(--bg-elevated)" fill-opacity="0.92"/>' +
            '<text x="' + (padL + 8) + '" y="' + (ty - 4.8) + '" font-size="8.2" font-weight="700" fill="var(--text-secondary)">' + U.esc(lbl) + '</text>'
          : '');
    }

    const labelsHtml = coords
      .map(function (c, i) {
        const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
        const isAct = i === activeIdx;
        return (
          '<text x="' + c.x + '" y="' + (H - 3) + '" text-anchor="' + anchor + '" font-size="9" font-weight="' + (isAct ? '700' : '600') + '" fill="' + (isAct ? 'var(--sky-ink)' : 'var(--text-subtle)') + '">' +
          U.esc(c.label) +
          '</text>'
        );
      })
      .join('');

    let tooltipHtml = '';
    if (o.tooltipText) {
      const tw = Math.min(165, Math.max(76, o.tooltipText.length * 6.1 + 18));
      const tx = Math.max(padL, Math.min(W - padR - tw, act.x - tw * 0.72));
      const ty = Math.max(2, act.y - 24);
      tooltipHtml =
        '<g>' +
        '<rect x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" width="' + tw.toFixed(1) + '" height="18" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1"/>' +
        '<circle cx="' + (tx + 9).toFixed(1) + '" cy="' + (ty + 9).toFixed(1) + '" r="2.8" fill="#2563EB"/>' +
        '<text x="' + (tx + 16).toFixed(1) + '" y="' + (ty + 12.2).toFixed(1) + '" font-size="9" font-weight="700" fill="var(--sky-ink)">' + U.esc(o.tooltipText) + '</text>' +
        '</g>';
    }

    return (
      '<svg class="spark-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + U.esc(o.ariaLabel || 'Grafik ringkasan') + '">' +
      '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#3B82F6" stop-opacity="0.26"/>' +
      '<stop offset="100%" stop-color="#3B82F6" stop-opacity="0.02"/>' +
      '</linearGradient></defs>' +
      targetLineHtml +
      '<path d="' + areaPath + '" fill="url(#' + uid + ')"/>' +
      '<path d="' + linePath + '" fill="none" stroke="#2563EB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<line x1="' + act.x + '" y1="' + act.y + '" x2="' + act.x + '" y2="' + baseY + '" stroke="#3B82F6" stroke-width="1" stroke-dasharray="2 2" opacity="0.65"/>' +
      '<circle cx="' + act.x + '" cy="' + act.y + '" r="6" fill="#3B82F6" fill-opacity="0.22"/>' +
      '<circle cx="' + act.x + '" cy="' + act.y + '" r="3.4" fill="#2563EB" stroke="#FFFFFF" stroke-width="1.5"/>' +
      tooltipHtml +
      labelsHtml +
      '</svg>'
    );
  }

  function openRombelPickerModal() {
    if (!AWK.Store) return;
    const roleProfile = AWK.Store.getRoleProfile ? AWK.Store.getRoleProfile() : AWK.Store.getJenjang();
    const effJenjang = AWK.Store.getJenjang();
    const settings = AWK.Store.getSettings();
    const isMapelMode = effJenjang === 'mapel';
    const kelasList = AWK.Store.getMapelKelasList ? AWK.Store.getMapelKelasList() : ['10A', '10B', '10C'];
    const activeK = AWK.Store.getActiveKelas ? AWK.Store.getActiveKelas() : settings.nama_kelas;

    if (!isMapelMode) {
      let quickCls = settings.nama_kelas || '5A';
      const bodyHtml =
        '<form id="form-quick-kelas" class="form-grid">' +
        '<div class="field"><label class="field-label" for="inp-quick-kelas">Nama Rombel / Kelas Aktif</label>' +
        '<input type="text" id="inp-quick-kelas" class="input" value="' + U.esc(quickCls) + '" required></div>' +
        (roleProfile === 'dual'
          ? '<p class="field-hint">Saat ini berada di mode <strong>Kelas Binaan</strong>. Anda bisa beralih ke mode Mengajar dari switcher di header.</p>'
          : '<p class="field-hint">Ubah nama rombel kelas aktif atau buka pengaturan peran di ikon gerigi.</p>') +
        '</form>';
      openModal({
        title: 'Ubah Kelas Aktif',
        subtitle: 'Kelas tampil langsung pada header, kartu QR, dan laporan cetak.',
        bodyHtml: bodyHtml,
        footerHtml:
          '<button type="button" class="btn" data-modal-close>Batal</button>' +
          '<button type="button" id="btn-save-quick-kelas" class="btn btn-primary">Terapkan Kelas</button>',
        onMount: function (dialog, close) {
          dialog.querySelector('#btn-save-quick-kelas').addEventListener('click', async function () {
            const val = dialog.querySelector('#inp-quick-kelas').value.trim();
            if (!val) return;
            await AWK.API.request('saveSettings', Object.assign({}, settings, { nama_kelas: val }));
            showToast('Kelas aktif diperbarui ke ' + val + '.', 'success');
            close();
          });
        }
      });
      return;
    }

    const pillsHtml = kelasList
      .map(function (k) {
        const act = k === activeK;
        return (
          '<button type="button" class="btn ' + (act ? 'btn-primary' : 'btn-soft') + '" data-pick-rombel="' + U.esc(k) + '">' +
          'Kelas ' + U.esc(k) +
          '</button>'
        );
      })
      .join('');

    const bodyHtml =
      '<div class="stack-md">' +
      '<div><p class="field-label" style="margin-bottom:8px;">Pilih Rombel Mengajar (' + U.esc(settings.nama_mapel || 'Matematika') + ')</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' + pillsHtml + '</div></div>' +
      '<div class="field"><label class="field-label" for="inp-add-rombel">Tambah Rombel Baru (Opsional)</label>' +
      '<div style="display:flex;gap:8px;">' +
      '<input type="text" id="inp-add-rombel" class="input" placeholder="Misal: 10D atau 9C">' +
      '<button type="button" id="btn-add-rombel-go" class="btn btn-sky">+ Tambah</button>' +
      '</div></div>' +
      '</div>';

    openModal({
      title: 'Pilih & Tambah Rombel Ajar',
      subtitle: 'Setiap rombel memiliki daftar siswa, presensi, dan nilai masing-masing.',
      bodyHtml: bodyHtml,
      footerHtml: '<button type="button" class="btn" data-modal-close>Tutup</button>',
      onMount: function (dialog, close) {
        dialog.querySelectorAll('[data-pick-rombel]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const k = btn.getAttribute('data-pick-rombel');
            AWK.Store.setActiveKelas(k);
            showToast('Berpindah ke rombel ' + k + '.', 'success');
            close();
          });
        });
        dialog.querySelector('#btn-add-rombel-go').addEventListener('click', function () {
          const inp = dialog.querySelector('#inp-add-rombel');
          const nextK = inp.value.trim().toUpperCase();
          if (!nextK) {
            showToast('Masukkan kode kelas terlebih dahulu.', 'warn');
            return;
          }
          AWK.Store.addCustomKelas(nextK);
          showToast('Rombel ' + nextK + ' ditambahkan dan diaktifkan.', 'success');
          close();
        });
      }
    });
  }

  /**
   * Modal-04: Pengaturan Cepat Peran (di balik ikon roda gigi Header / Mobile Topbar).
   */
  function openQuickRoleModal() {
    if (!AWK.Store) return;
    if (root.AWK_EDITION) {
      if (AWK.App && typeof AWK.App.navigateTo === 'function') {
        AWK.App.navigateTo('pengaturan');
      } else {
        root.location.hash = '#pengaturan';
      }
      return;
    }

    let selectedRole = AWK.Store.getRoleProfile ? AWK.Store.getRoleProfile() : 'sd';
    const profiles = [
      AWK.ROLE_PROFILES.sd,
      AWK.ROLE_PROFILES.mapel,
      AWK.ROLE_PROFILES.smp,
      AWK.ROLE_PROFILES.dual
    ];

    function buildBodyHtml() {
      const cardsHtml = profiles
        .map(function (p) {
          const act = p.id === selectedRole;
          return (
            '<button type="button" class="role-card-btn ' + (act ? 'is-active' : '') + '" data-quick-role="' + p.id + '" aria-pressed="' + (act ? 'true' : 'false') + '" style="min-height:66px;padding:12px 14px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:6px;">' +
            '<span class="role-card-title" style="font-size:0.8rem;">' + U.esc(p.title) + '</span>' +
            (act ? '<span class="badge badge-hadir" style="font-size:0.65rem;padding:2px 8px;">Aktif</span>' : '') +
            '</div>' +
            '<span class="role-card-sub" style="font-size:0.69rem;">' + U.esc(p.shortSub) + '</span>' +
            '</button>'
          );
        })
        .join('');

      const activeProf = AWK.ROLE_PROFILES[selectedRole] || AWK.ROLE_PROFILES.sd;
      const binaanKls = AWK.Store && AWK.Store.getBinaanKelasName ? AWK.Store.getBinaanKelasName() : '8B';
      const activeAjarKls = (AWK.Store && AWK.Store.getActiveKelas ? AWK.Store.getActiveKelas() : '') || '10A';
      const dualPreviewHtml = selectedRole === 'dual'
        ? '<div class="sky-hero" style="min-height:auto;padding:14px 16px;gap:8px;border-radius:16px;">' +
          '<p style="font-size:0.72rem;font-weight:700;color:var(--sky-ink);">Pratinjau Switcher Mode Gabungan</p>' +
          '<div class="mode-seg seg-dark-active" style="width:100%;display:grid;grid-template-columns:1fr 1fr;padding:4px;">' +
          '<span class="seg-btn is-active" style="justify-content:center;">Kelas Binaan &bull; ' + U.esc(binaanKls) + '</span>' +
          '<span class="seg-btn" style="justify-content:center;">Mengajar &bull; ' + U.esc(activeAjarKls) + ' &#9662;</span>' +
          '</div>' +
          '</div>'
        : '';

      return (
        '<div class="stack-md">' +
        '<div class="role-2x2-modal">' + cardsHtml + '</div>' +
        dualPreviewHtml +
        '<div class="detail-kv-box" style="border-radius:14px;padding:14px;">' +
        '<p class="field-label" style="color:var(--text-primary);margin-bottom:8px;">Penyesuaian Otomatis Menu &amp; Modul (' + activeProf.menuCount + ' Menu Aktif)</p>' +
        '<p class="field-hint" style="margin-bottom:4px;">&bull; <strong>Peran:</strong> ' + U.esc(activeProf.desc) + '</p>' +
        '<p class="field-hint">&bull; <strong>Navigasi Aktif:</strong> ' + U.esc(activeProf.menusSummary) + '</p>' +
        '</div>' +
        '</div>'
      );
    }

    openModal({
      title: 'Status Mengajar & Adaptasi',
      subtitle: 'Tersembunyi di balik ikon Pengaturan • Menu otomatis menyesuaikan',
      bodyHtml: '<div id="quick-role-modal-body">' + buildBodyHtml() + '</div>',
      footerHtml:
        '<button type="button" id="btn-qr-full-settings" class="btn btn-soft">Pengaturan Penuh</button>' +
        '<button type="button" id="btn-qr-apply-role" class="btn btn-primary">Terapkan Status Mengajar</button>',
      onMount: function (dialog, close) {
        const bodyMount = dialog.querySelector('#quick-role-modal-body');

        function wireCards() {
          bodyMount.querySelectorAll('[data-quick-role]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              selectedRole = btn.getAttribute('data-quick-role');
              bodyMount.innerHTML = buildBodyHtml();
              wireCards();
            });
          });
        }
        wireCards();

        dialog.querySelector('#btn-qr-full-settings').addEventListener('click', function () {
          close(true);
          if (AWK.App && typeof AWK.App.navigateTo === 'function') {
            AWK.App.navigateTo('pengaturan');
          } else {
            root.location.hash = '#pengaturan';
          }
        });

        dialog.querySelector('#btn-qr-apply-role').addEventListener('click', function () {
          AWK.Store.setRoleProfile(selectedRole);
          const p = AWK.ROLE_PROFILES[selectedRole];
          showToast('Status mengajar diubah ke ' + (p ? p.title : selectedRole) + '.', 'success');
          close();
        });
      }
    });
  }

  function renderMapelKelasBar(settings) {
    const jenjang = (AWK.Store && AWK.Store.getJenjang ? AWK.Store.getJenjang() : 'smp');
    if (jenjang !== 'mapel') return '';
    const kelasList = AWK.Store.getMapelKelasList ? AWK.Store.getMapelKelasList() : ['10A', '10B', '10C'];
    const activeKelas =
      (AWK.Store && AWK.Store.getActiveKelas ? AWK.Store.getActiveKelas() : '') ||
      (settings && settings.nama_kelas) ||
      kelasList[0];
    const buttonsHtml = kelasList
      .map(function (k) {
        const isActive = k === activeKelas;
        return (
          '<button type="button" class="seg-btn ' + (isActive ? 'is-active' : '') + '" data-mapel-kelas="' + U.esc(k) + '" aria-pressed="' + (isActive ? 'true' : 'false') + '">' +
          'Kelas ' + U.esc(k) +
          '</button>'
        );
      })
      .join('');
    return (
      '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:14px;">' +
      '<div class="mode-seg seg-dark-active" role="group" aria-label="Pilih kelas ajar">' + buttonsHtml + '</div>' +
      '</div>'
    );
  }

  function bindMapelKelasBar(container) {
    if (!container) return;
    container.querySelectorAll('[data-mapel-kelas]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const target = btn.getAttribute('data-mapel-kelas');
        if (!target || !AWK.Store || typeof AWK.Store.setActiveKelas !== 'function') return;
        if (target === AWK.Store.getActiveKelas()) return;
        AWK.Store.setActiveKelas(target);
        showToast('Berpindah ke Kelas Ajar ' + target + '.', 'success');
      });
    });
  }

  function openPrintWindow(opts) {
    const html = buildPrintableDocumentHtml(opts);
    const win = root.open('', '_blank', 'width=900,height=720');
    if (!win) {
      showToast('Pop-up diblokir browser. Izinkan pop-up untuk mencetak PDF.', 'warn');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  AWK.UI = {
    refreshIcons: refreshIcons,
    announce: announce,
    showToast: showToast,
    playBeep: playBeep,
    trapFocus: trapFocus,
    openModal: openModal,
    closeModal: closeModal,
    confirmDialog: confirmDialog,
    mountCustomSelect: mountCustomSelect,
    closeCustomSelect: closeCustomSelect,
    statusBadgeHtml: statusBadgeHtml,
    renderStateBox: renderStateBox,
    exportCSV: exportCSV,
    copyToClipboard: copyToClipboard,
    buildPrintableDocumentHtml: buildPrintableDocumentHtml,
    buildQrSvg: buildQrSvg,
    renderSparklineSvg: renderSparklineSvg,
    openRombelPickerModal: openRombelPickerModal,
    openQuickRoleModal: openQuickRoleModal,
    renderMapelKelasBar: renderMapelKelasBar,
    bindMapelKelasBar: bindMapelKelasBar,
    openPrintWindow: openPrintWindow
  };
})(window);
