/**
 * Mesin Motion Modular (Adaptasi prompt-motion.com: Calm-Sharp / Critically Damped)
 * Menangani blur-to-sharp entrance, shared-element FLIP modal, sliding tab indicator,
 * canvas QR reveal, dan preferensi aksesibilitas reduce-motion.
 */
(function (root) {
  'use strict';

  const AWK = (root.AWK = root.AWK || {});
  const REDUCE_KEY = 'awk_reduce_motion';

  const CURVE_MORPH = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const CURVE_EXIT = 'cubic-bezier(0.7, 0, 0.84, 0)';

  let enterTimer = null;

  function prefersOsReduced() {
    try {
      return Boolean(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function isReduced() {
    return prefersOsReduced() || document.documentElement.classList.contains('reduce-motion');
  }

  function initReducedPref() {
    let saved = false;
    try {
      saved = localStorage.getItem(REDUCE_KEY) === '1';
    } catch (e) {
      saved = false;
    }
    document.documentElement.classList.toggle('reduce-motion', saved);
    return saved;
  }

  function getReducedPref() {
    return document.documentElement.classList.contains('reduce-motion');
  }

  function setReducedPref(enabled) {
    const on = Boolean(enabled);
    document.documentElement.classList.toggle('reduce-motion', on);
    try {
      if (on) {
        localStorage.setItem(REDUCE_KEY, '1');
      } else {
        localStorage.removeItem(REDUCE_KEY);
      }
    } catch (e) {
      // Abaikan jika storage diblokir
    }
    return on;
  }

  function animateViewEnter(container) {
    if (!container || isReduced()) return;

    if (enterTimer) {
      clearTimeout(enterTimer);
      enterTimer = null;
    }

    const targets = [];
    const intro = container.querySelector('.showcase-intro');
    if (intro) targets.push(intro);
    const featureCards = Array.from(container.querySelectorAll('.feature-card'));
    if (featureCards.length > 0) {
      for (let i = 0; i < featureCards.length && targets.length < 7; i++) {
        targets.push(featureCards[i]);
      }
    } else {
      const header = container.querySelector('.view-header');
      if (header) targets.push(header);
      const panels = Array.from(container.querySelectorAll('.panel'));
      for (let i = 0; i < panels.length && targets.length < 5; i++) {
        targets.push(panels[i]);
      }
    }

    targets.forEach(function (el, idx) {
      el.classList.add('pm-stagger');
      el.style.setProperty('--stagger-i', String(idx));
    });

    container.classList.remove('is-view-entering');
    void container.offsetWidth;
    container.classList.add('is-view-entering');

    enterTimer = setTimeout(function () {
      container.classList.remove('is-view-entering');
      targets.forEach(function (el) {
        el.classList.remove('pm-stagger');
        el.style.removeProperty('--stagger-i');
      });
      enterTimer = null;
    }, 620);
  }

  function computeFlipTransform(originRect, targetRect) {
    const dx = originRect.left + originRect.width / 2 - (targetRect.left + targetRect.width / 2);
    const dy = originRect.top + originRect.height / 2 - (targetRect.top + targetRect.height / 2);
    const sx = Math.max(0.28, Math.min(1.15, originRect.width / Math.max(targetRect.width, 1)));
    const sy = Math.max(0.18, Math.min(1.15, originRect.height / Math.max(targetRect.height, 1)));
    return (
      'translate3d(' +
      Math.round(dx) +
      'px, ' +
      Math.round(dy) +
      'px, 0) scale(' +
      sx.toFixed(3) +
      ', ' +
      sy.toFixed(3) +
      ')'
    );
  }

  function flipEnter(el, originRect) {
    if (!el || !originRect || isReduced() || root.innerWidth <= 768 || typeof el.animate !== 'function') {
      return null;
    }
    const targetRect = el.getBoundingClientRect();
    if (!targetRect.width || !targetRect.height) return null;

    const fromTransform = computeFlipTransform(originRect, targetRect);
    el.classList.add('is-flipping');

    const anim = el.animate(
      [
        { opacity: 0.92, transform: fromTransform },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1, 1)' }
      ],
      {
        duration: 180,
        easing: CURVE_MORPH,
        fill: 'none'
      }
    );

    anim.finished
      .catch(function () {})
      .finally(function () {
        el.classList.remove('is-flipping');
      });

    return anim;
  }

  function flipExit(el, originRect) {
    if (!el || !originRect || isReduced() || root.innerWidth <= 768 || typeof el.animate !== 'function') {
      return Promise.resolve();
    }
    const targetRect = el.getBoundingClientRect();
    if (!targetRect.width || !targetRect.height) return Promise.resolve();

    const toTransform = computeFlipTransform(originRect, targetRect);
    el.classList.add('is-flipping');

    const anim = el.animate(
      [
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1, 1)' },
        { opacity: 0, transform: toTransform }
      ],
      {
        duration: 160,
        easing: CURVE_EXIT,
        fill: 'forwards'
      }
    );

    return anim.finished
      .catch(function () {})
      .finally(function () {
        el.classList.remove('is-flipping');
      });
  }

  function getActiveTabMetrics(tabListEl) {
    if (!tabListEl) return null;
    const active = tabListEl.querySelector('[role="tab"][aria-selected="true"]');
    if (!active) return null;
    const listRect = tabListEl.getBoundingClientRect();
    const tabRect = active.getBoundingClientRect();
    if (!tabRect.width || !tabRect.height) return null;
    return {
      left: Math.round(tabRect.left - listRect.left),
      top: Math.round(tabRect.top - listRect.top),
      width: Math.round(tabRect.width),
      height: Math.round(tabRect.height)
    };
  }

  function syncTabIndicator(tabListEl, prevMetrics) {
    if (!tabListEl) return;
    const target = getActiveTabMetrics(tabListEl);
    if (!target) return;

    let indicator = tabListEl.querySelector('.tab-indicator');
    if (!indicator) {
      indicator = document.createElement('span');
      indicator.className = 'tab-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      tabListEl.insertBefore(indicator, tabListEl.firstChild);
    }
    tabListEl.classList.add('has-indicator');

    function applyMetrics(m) {
      indicator.style.width = m.width + 'px';
      indicator.style.height = m.height + 'px';
      indicator.style.transform = 'translate3d(' + m.left + 'px, ' + m.top + 'px, 0)';
    }

    if (prevMetrics && !isReduced()) {
      indicator.style.transition = 'none';
      applyMetrics(prevMetrics);
      void indicator.offsetWidth;
      indicator.style.transition = '';
      applyMetrics(target);
    } else {
      indicator.style.transition = 'none';
      applyMetrics(target);
      requestAnimationFrame(function () {
        if (indicator.isConnected) indicator.style.transition = '';
      });
    }
  }

  function revealCanvas(canvasEl) {
    if (!canvasEl || isReduced()) return;
    canvasEl.classList.remove('is-revealing');
    void canvasEl.offsetWidth;
    canvasEl.classList.add('is-revealing');
    setTimeout(function () {
      if (canvasEl.isConnected) canvasEl.classList.remove('is-revealing');
    }, 420);
  }

  function assignDrawerStagger(drawerEl) {
    if (!drawerEl) return;
    const links = drawerEl.querySelectorAll('.drawer-link');
    links.forEach(function (link, idx) {
      link.style.setProperty('--nav-i', String(idx));
    });
  }

  root.addEventListener('resize', function () {
    document.querySelectorAll('.tab-list.has-indicator').forEach(function (listEl) {
      syncTabIndicator(listEl, null);
    });
  }, { passive: true });

  AWK.Motion = {
    isReduced: isReduced,
    initReducedPref: initReducedPref,
    getReducedPref: getReducedPref,
    setReducedPref: setReducedPref,
    animateViewEnter: animateViewEnter,
    flipEnter: flipEnter,
    flipExit: flipExit,
    getActiveTabMetrics: getActiveTabMetrics,
    syncTabIndicator: syncTabIndicator,
    revealCanvas: revealCanvas,
    assignDrawerStagger: assignDrawerStagger
  };
})(window);
