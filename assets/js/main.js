/* =============================================================================
   assets/js/main.js — shared behaviour for every page (vanilla JS, no deps)
   -----------------------------------------------------------------------------
   Features
   - Theme toggle: button#themeToggle; persists in localStorage("theme");
     respects prefers-color-scheme when nothing stored. The tiny inline snippet
     in <head> (see SHELL.md) sets data-theme before first paint.
   - Mobile nav: #hamburger opens #mobileNav + #overlay; #mobileNavClose,
     overlay click, Esc or clicking a link closes. aria-expanded kept in sync.
   - Navbar gets .scrolled after scrolling (adds shadow).
   - Scroll reveal: .animate-up gets .show via IntersectionObserver.
   - Back-to-top: #backToTop shown after 300px.
   - Footer year: #year textContent = current year.
   - Stat counters: .stat-number[data-count] animates 0 -> N (+ data-suffix).
   - Profile hover-swap: img[data-hover-src] swaps src on hover/focus (preloaded).
   - Site config: fetches assets/data/site.json and sets href of every
     [data-scholar-link] element. Exposes window.Site = { config, scholarUrl }.
     `Site.config` is a Promise resolving to the parsed JSON (or {}).
   Everything fails silently (e.g. file:// or missing JSON).
   ============================================================================= */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js');

  var SCHOLAR_FALLBACK = 'https://scholar.google.com/scholar?q=%22Faizanuddin+Ansari%22';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Base URL of the site, derived from this script's location (assets/js/main.js).
  var scriptEl = document.currentScript;
  var SITE_BASE = (function () {
    try {
      if (scriptEl && scriptEl.src) return new URL('../../', scriptEl.src).href;
    } catch (e) { /* ignore */ }
    return '';
  })();

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* ---------- Theme ---------- */
  function storedTheme() {
    try { return localStorage.getItem('theme'); } catch (e) { return null; }
  }
  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    var btn = document.getElementById('themeToggle');
    if (btn) {
      var next = theme === 'dark' ? 'light' : 'dark';
      btn.setAttribute('aria-label', 'Switch to ' + next + ' theme');
      btn.setAttribute('title', 'Switch to ' + next + ' theme');
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    }
  }
  applyTheme(storedTheme() || root.getAttribute('data-theme') || systemTheme());

  function initTheme() {
    var btn = document.getElementById('themeToggle');
    applyTheme(root.getAttribute('data-theme') || 'light');
    if (btn) {
      btn.addEventListener('click', function () {
        var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem('theme', next); } catch (e) { /* ignore */ }
      });
    }
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function (e) { if (!storedTheme()) applyTheme(e.matches ? 'dark' : 'light'); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ---------- Mobile navigation ---------- */
  function initMobileNav() {
    var hamburger = document.getElementById('hamburger');
    var drawer = document.getElementById('mobileNav');
    var closeBtn = document.getElementById('mobileNavClose');
    var overlay = document.getElementById('overlay');
    if (!hamburger || !drawer) return;

    function open() {
      drawer.classList.add('active');
      if (overlay) overlay.classList.add('active');
      drawer.setAttribute('aria-hidden', 'false');
      hamburger.setAttribute('aria-expanded', 'true');
      document.body.classList.add('no-scroll');
      var first = drawer.querySelector('a, button');
      if (first) setTimeout(function () { first.focus(); }, 50);
    }
    function close(returnFocus) {
      if (!drawer.classList.contains('active')) return;
      drawer.classList.remove('active');
      if (overlay) overlay.classList.remove('active');
      drawer.setAttribute('aria-hidden', 'true');
      hamburger.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('no-scroll');
      if (returnFocus) hamburger.focus();
    }

    hamburger.addEventListener('click', function () {
      if (drawer.classList.contains('active')) close(true); else open();
    });
    if (closeBtn) closeBtn.addEventListener('click', function () { close(true); });
    if (overlay) overlay.addEventListener('click', function () { close(false); });
    $all('a', drawer).forEach(function (a) { a.addEventListener('click', function () { close(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') close(true);
    });
    window.addEventListener('resize', function () { if (window.innerWidth > 992) close(false); });
  }

  /* ---------- Scroll: navbar shadow + back-to-top ---------- */
  function initScroll() {
    var nav = $('.navbar');
    var btn = document.getElementById('backToTop');
    var ticking = false;
    function update() {
      var y = window.pageYOffset || document.documentElement.scrollTop;
      if (nav) nav.classList.toggle('scrolled', y > 8);
      if (btn) btn.classList.toggle('visible', y > 300);
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { window.requestAnimationFrame(update); ticking = true; }
    }, { passive: true });
    update();
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    }
  }

  /* ---------- Reveal + counters ---------- */
  function animateCount(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    if (isNaN(target)) return;
    var suffix = el.getAttribute('data-suffix') || '';
    if (reduceMotion) { el.textContent = target + suffix; return; }
    var duration = 1200, start = null;
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min((ts - start) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (p < 1) window.requestAnimationFrame(step);
    }
    window.requestAnimationFrame(step);
  }

  function initReveal() {
    var items = $all('.animate-up');
    var counters = $all('.stat-number[data-count]');
    if (!('IntersectionObserver' in window) || reduceMotion) {
      items.forEach(function (el) { el.classList.add('show'); });
      counters.forEach(function (el) {
        el.textContent = el.getAttribute('data-count') + (el.getAttribute('data-suffix') || '');
      });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        if (el.classList.contains('animate-up')) el.classList.add('show');
        if (el.hasAttribute('data-count')) animateCount(el);
        io.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    items.forEach(function (el) { io.observe(el); });
    counters.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Footer year ---------- */
  function initYear() {
    $all('#year, [data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
  }

  /* ---------- Profile photo hover swap ---------- */
  function initPhotoSwap() {
    $all('img[data-hover-src]').forEach(function (img) {
      var original = img.getAttribute('src');
      var hover = img.getAttribute('data-hover-src');
      if (!hover) return;
      var pre = new Image(); pre.src = hover; // preload
      var target = img.closest('.profile-frame') || img;
      function on() { img.setAttribute('src', hover); }
      function off() { img.setAttribute('src', original); }
      target.addEventListener('mouseenter', on);
      target.addEventListener('mouseleave', off);
      target.addEventListener('focusin', on);
      target.addEventListener('focusout', off);
    });
  }

  /* ---------- Site config (Scholar link) ---------- */
  function scholarUrl(cfg) {
    var id = cfg && typeof cfg.scholar_id === 'string' ? cfg.scholar_id.trim() : '';
    return id ? 'https://scholar.google.com/citations?user=' + encodeURIComponent(id) + '&hl=en' : SCHOLAR_FALLBACK;
  }

  var configPromise = (function () {
    if (!window.fetch) return Promise.resolve({});
    var url = SITE_BASE ? SITE_BASE + 'assets/data/site.json' : 'assets/data/site.json';
    return fetch(url, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function () { return {}; });
  })();

  window.Site = {
    base: SITE_BASE,
    config: configPromise,
    scholarUrl: scholarUrl,
    SCHOLAR_FALLBACK: SCHOLAR_FALLBACK
  };

  function initScholarLinks() {
    configPromise.then(function (cfg) {
      var href = scholarUrl(cfg);
      $all('[data-scholar-link]').forEach(function (a) { a.setAttribute('href', href); });
    }).catch(function () { /* silent */ });
  }

  /* ---------- Boot ---------- */
  function boot() {
    initTheme();
    initMobileNav();
    initScroll();
    initReveal();
    initYear();
    initPhotoSwap();
    initScholarLinks();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
