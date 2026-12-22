/* AgroNex AI v5 - motion enhancer. Purely additive: no view needs to know about it.
   Count-up numbers, button ripples, landing scroll reveal + card tilt, topbar shadow, dashboard sun arc.
   Everything is skipped when the user prefers reduced motion. */
(function (g) {
  'use strict';
  var doc = g.document;
  var reduce = g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !doc) return;

  var NUM_SEL = '.an-stat-value, .an-rec-score b, .an-dh-wx-temp, .lp4-ribbon-item strong, .an-meter-top b';
  var NUM_RE = /^(\D*?)(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/;
  var fmtIN = null;

  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  function countUp(el) {
    var text = el.textContent;
    if (el._moFinal === text || el._moBusy) return;
    var m = NUM_RE.exec(text);
    if (!m) { el._moFinal = text; return; }
    var target = parseFloat(m[2].replace(/,/g, ''));
    if (!isFinite(target) || target === 0) { el._moFinal = text; return; }
    var dec = (m[2].split('.')[1] || '').length, grouped = m[2].indexOf(',') >= 0;
    if (!fmtIN) fmtIN = {};
    var key = dec + (grouped ? 'g' : 'n');
    var nf = fmtIN[key] || (fmtIN[key] = new Intl.NumberFormat('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grouped }));
    var dur = Math.min(1100, 500 + Math.log10(target + 1) * 220), t0 = null;
    el._moBusy = true;
    function frame(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      el.textContent = m[1] + nf.format(target * easeOut(p)) + m[3];
      if (p < 1) g.requestAnimationFrame(frame);
      else { el.textContent = text; el._moBusy = false; el._moFinal = text; }
    }
    g.requestAnimationFrame(frame);
  }

  function scanNumbers(root) {
    if (root.nodeType !== 1) root = root.parentElement;
    if (!root) return;
    if (root.matches && root.matches(NUM_SEL)) { visibleThen(root, countUp); return; }
    var list = root.querySelectorAll ? root.querySelectorAll(NUM_SEL) : [];
    for (var i = 0; i < list.length; i++) visibleThen(list[i], countUp);
  }
  function visibleThen(el, fn) {
    if (!('IntersectionObserver' in g)) { fn(el); return; }
    if (el._moWatch) return;
    el._moWatch = true;
    var io = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { io.disconnect(); el._moWatch = false; fn(el); }
    }, { threshold: 0.4 });
    io.observe(el);
  }

  /* ---- landing: scroll reveal ---- */
  var revealIO = null;
  function armReveal(root) {
    if (!('IntersectionObserver' in g)) return;
    var sel = '.lp4-head, .lp4-tool, .lp4-mode-card, .lp4-step, .lp4-lang-card, .lp4-extras-grid > *, .lp4-honesty-grid > *, .lp4-cta, .lp4-diag-grid > *, .lp4-foot-grid > *';
    var list = root.querySelectorAll(sel);
    if (!list.length) return;
    revealIO = revealIO || new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('mo-seen'); revealIO.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el._moRv) continue;
      el._moRv = true;
      var sib = Array.prototype.indexOf.call(el.parentNode.children, el);
      el.style.setProperty('--rv-d', Math.min(sib, 5) * 80 + 'ms');
      el.classList.add('mo-rv');
      revealIO.observe(el);
    }
  }

  /* ---- landing: pointer tilt on the workbench card ---- */
  doc.addEventListener('pointermove', function (e) {
    var card = e.target.closest && e.target.closest('.lp4-sim-card');
    if (!card) return;
    var r = card.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    card.style.setProperty('--ry', (x * 5).toFixed(2) + 'deg');
    card.style.setProperty('--rx', (-y * 4).toFixed(2) + 'deg');
  }, { passive: true });
  doc.addEventListener('pointerout', function (e) {
    var card = e.target.closest && e.target.closest('.lp4-sim-card');
    if (card && !card.contains(e.relatedTarget)) { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); }
  }, { passive: true });

  /* ---- button ripple ---- */
  doc.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.an-btn, .lp4-navlink');
    if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(), s = doc.createElement('span');
    s.className = 'mo-ripple';
    s.style.left = (e.clientX - r.left) + 'px'; s.style.top = (e.clientY - r.top) + 'px';
    if (g.getComputedStyle(b).position === 'static') b.style.position = 'relative';
    b.appendChild(s);
    g.setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 650);
  }, { passive: true });

  /* ---- sticky bars get a shadow once the page scrolls ---- */
  var ticking = false, lastY = 0;
  g.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    g.requestAnimationFrame(function () {
      ticking = false;
      var y = g.scrollY, on = y > 6, bars = doc.querySelectorAll('.an-topbar, .lp4-nav');
      for (var i = 0; i < bars.length; i++) bars[i].classList.toggle('is-scrolled', on);
      var bn = doc.getElementById('an-bottom-nav');
      if (bn) {
        var down = y > lastY + 6, up = y < lastY - 6;
        if (down && y > 140) bn.classList.add('is-hidden');
        else if (up || y < 60) bn.classList.remove('is-hidden');
      }
      lastY = y;
    });
  }, { passive: true });

  /* ---- dashboard hero: contour lines + a sun that sits where the real sun is ---- */
  var NS = 'http://www.w3.org/2000/svg';
  function addSky(hero) {
    if (hero.querySelector('.mo-sky')) return;
    var h = new Date().getHours() + new Date().getMinutes() / 60;
    var t = Math.max(0.02, Math.min(0.98, (h - 6) / 12)); // 06:00 -> 18:00 across the arc
    var night = h < 5.5 || h > 18.5;
    var p0 = [40, 250], p1 = [500, -190], p2 = [960, 250];
    var x = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0];
    var y = (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1];
    var contours = '';
    for (var i = 0; i < 4; i++) {
      var o = 170 + i * 15;
      contours += '<path class="mo-contour" d="M-40 ' + (o + 30) + ' C 180 ' + (o - 40) + ', 380 ' + (o + 60) + ', 600 ' + (o + 5) + ' S 900 ' + (o - 30) + ', 1040 ' + (o + 20) + '"/>';
    }
    var wrap = doc.createElement('div');
    wrap.className = 'mo-sky'; wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<svg viewBox="0 0 1000 260" preserveAspectRatio="xMidYMax slice"><defs>' +
      '<radialGradient id="mo-sunfill"><stop offset="0" stop-color="' + (night ? '#cfe0ff' : '#ffc233') + '" stop-opacity="0.55"/><stop offset="1" stop-color="' + (night ? '#cfe0ff' : '#ffc233') + '" stop-opacity="0"/></radialGradient></defs>' +
      contours +
      '<path class="mo-arc" d="M' + p0[0] + ' ' + p0[1] + ' Q' + p1[0] + ' ' + p1[1] + ' ' + p2[0] + ' ' + p2[1] + '"/>' +
      '<g class="mo-sun-wrap"><circle class="mo-sun-glow" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="70"/>' +
      '<circle class="mo-sun" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="11"' + (night ? ' style="fill:#dfe9ff"' : '') + '/></g></svg>';
    hero.insertBefore(wrap, hero.firstChild);
  }

  /* ---- observe the app ---- */
  function handle(node) {
    if (node.nodeType !== 1) return;
    scanNumbers(node);
    if (node.matches && node.matches('.an-dh-hero')) addSky(node);
    else if (node.querySelector) {
      var hero = node.querySelector('.an-dh-hero');
      if (hero) addSky(hero);
      if (node.querySelector('.lp4')) armReveal(node);
      else if (node.matches && node.matches('.lp4')) armReveal(node);
    }
  }
  function start() {
    var app = doc.getElementById('app');
    if (!app) return;
    handle(app);
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') { var pe = m.target.parentElement; if (pe && pe.matches && pe.matches(NUM_SEL)) visibleThen(pe, countUp); continue; }
        if (m.target.nodeType === 1 && m.target.matches && m.target.matches(NUM_SEL) && !m.target._moBusy) { visibleThen(m.target, countUp); continue; }
        for (var j = 0; j < m.addedNodes.length; j++) handle(m.addedNodes[j]);
      }
    }).observe(app, { childList: true, subtree: true, characterData: true });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
