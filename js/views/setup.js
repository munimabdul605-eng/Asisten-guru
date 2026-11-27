/**
 * View: Setup Awal & Pemilih Status Mengajar (Setup-Awal-Web & Setup-Awal-Mobile)
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const U = AWK.Utils;
  const UI = AWK.UI;

  let draftRole = '';

  function render(container) {
    const activeRole = AWK.Store.getRoleProfile ? AWK.Store.getRoleProfile() : 'sd';
    if (!draftRole) draftRole = activeRole;

    const roles = [
      AWK.ROLE_PROFILES.sd,
      AWK.ROLE_PROFILES.mapel,
      AWK.ROLE_PROFILES.smp,
      AWK.ROLE_PROFILES.dual
    ];
    const selectedProfile = AWK.ROLE_PROFILES[draftRole] || AWK.ROLE_PROFILES.sd;

    const cardsHtml = roles
      .map(function (r) {
        const isSel = r.id === draftRole;
        return (
          '<button type="button" class="setup-role-card ' + r.tone + (isSel ? ' is-selected' : '') + '" data-setup-role="' + r.id + '" aria-pressed="' + (isSel ? 'true' : 'false') + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:10px;">' +
          '<span class="dark-sq" style="border-radius:11px;">' + U.esc(r.code) + '</span>' +
          '<span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:' + (isSel ? '#181A1F' : 'rgba(255,255,255,0.6)') + ';color:' + (isSel ? '#FFFFFF' : 'transparent') + ';border:1px solid ' + (isSel ? '#181A1F' : '#CBD5E1') + ';">' +
          '<i data-lucide="check" aria-hidden="true" style="width:13px;height:13px;"></i>' +
          '</span>' +
          '</div>' +
          '<div>' +
          '<p style="font-size:1.02rem;font-weight:800;color:var(--text-primary);margin-bottom:4px;">' + U.esc(r.title) + '</p>' +
          '<p style="font-size:0.78rem;line-height:1.45;color:var(--text-secondary);">' + U.esc(r.desc) + '</p>' +
          '</div>' +
          '</button>'
        );
      })
      .join('');

    container.innerHTML =
      '<section aria-label="Pilih Status Mengajar">' +
      '<p style="font-size:0.84rem;color:var(--text-muted);margin-bottom:18px;">Menu utama menyesuaikan peran Anda dan dapat diubah kapan saja melalui ikon Pengaturan.</p>' +
      '<div class="setup-split">' +
      '<div class="setup-cards-grid">' + cardsHtml + '</div>' +
      '<div class="dark-action-card" style="min-height:100%;justify-content:space-between;">' +
      '<div class="stack-sm">' +
      '<span style="font-size:0.6875rem;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:var(--dark-card-muted);">Menu Aktif (' + selectedProfile.menuCount + ' Modul)</span>' +
      '<h2 style="font-size:1.35rem;font-weight:800;color:var(--dark-card-fg);">' + U.esc(selectedProfile.title) + '</h2>' +
      '<p style="font-size:0.8125rem;line-height:1.55;color:#D1D5DB;">' + U.esc(selectedProfile.menusSummary) + '</p>' +
      '</div>' +
      '<button type="button" id="btn-setup-apply" class="btn btn-sky" style="width:100%;justify-content:center;min-height:42px;margin-top:16px;">' +
      '<span>Simpan &amp; Masuk Beranda</span>' +
      '</button>' +
      '</div>' +
      '</div>' +
      '</section>';

    UI.refreshIcons(container);

    container.querySelectorAll('[data-setup-role]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        draftRole = btn.getAttribute('data-setup-role');
        render(container);
      });
    });

    container.querySelector('#btn-setup-apply').addEventListener('click', function () {
      if (AWK.Store.setRoleProfile) {
        AWK.Store.setRoleProfile(draftRole);
      } else {
        AWK.Store.setJenjang(draftRole === 'dual' ? 'smp' : draftRole);
      }
      UI.showToast('Mode ' + selectedProfile.title + ' diaktifkan.', 'success');
      if (AWK.App && typeof AWK.App.navigateTo === 'function') {
        AWK.App.navigateTo('beranda');
      } else {
        root.location.hash = '#beranda';
      }
    });
  }

  AWK.Views = AWK.Views || {};
  AWK.Views.setup = {
    title: 'Pilih Status Mengajar Anda',
    render: render,
    unmount: function () {}
  };
})(window);
