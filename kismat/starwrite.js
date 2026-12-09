/* kismat: the answer written in the stars. Every letter of a headline is sampled into star points; the stars
 * fly in from the sky and settle into the words, left to right, each letter tied together by a few brighter
 * stars and faint constellation lines, then keep twinkling. The real text stays in the page (for reading
 * aloud, copying and search), invisible but for a soft glow. window.KStarText.write(el, {instant}) */
(function () {
  var DPR = Math.min(2, window.devicePixelRatio || 1);
  function sprite(r, core, mid) {
    var c = document.createElement('canvas'), s = r * 2; c.width = c.height = s; var g = c.getContext('2d');
    var gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, core); gr.addColorStop(0.22, core); gr.addColorStop(0.38, mid); gr.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s); return c;
  }
  var DOT = sprite(16, 'rgba(255,250,240,1)', 'rgba(255,214,160,.2)');
  var BIG = (function () { var c = sprite(32, 'rgba(255,255,250,1)', 'rgba(255,205,140,.4)'), g = c.getContext('2d');
    g.globalCompositeOperation = 'lighter'; [[0, 1], [1, 0]].forEach(function (d) { var gr = g.createLinearGradient(32 - d[0] * 32, 32 - d[1] * 32, 32 + d[0] * 32, 32 + d[1] * 32);
      gr.addColorStop(0, 'rgba(255,220,170,0)'); gr.addColorStop(0.5, 'rgba(255,240,220,.9)'); gr.addColorStop(1, 'rgba(255,220,170,0)'); g.strokeStyle = gr; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(32 - d[0] * 32, 32 - d[1] * 32); g.lineTo(32 + d[0] * 32, 32 + d[1] * 32); g.stroke(); }); return c; })();

  // where each visible character is, exactly as the browser laid it out
  function chars(el) {
    var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, r = document.createRange();
    while ((n = w.nextNode())) for (var i = 0; i < n.data.length; i++) {
      var ch = n.data[i]; if (/\s/.test(ch)) continue;
      r.setStart(n, i); r.setEnd(n, i + 1); var b = r.getClientRects()[0]; if (b && b.width) out.push({ ch: ch, b: b });
    }
    return out;
  }

  function build(el, cv, instant) {
    var cs = getComputedStyle(el), box = el.getBoundingClientRect(), pad = 40;
    var W = Math.ceil(box.width + pad * 2), H = Math.ceil(box.height + pad * 2);
    cv.style.left = -pad + 'px'; cv.style.top = -pad + 'px'; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = W * DPR; cv.height = H * DPR;
    var size = parseFloat(cs.fontSize), off = document.createElement('canvas'); off.width = W; off.height = H;
    var o = off.getContext('2d', { willReadFrequently: true }); o.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; o.fillStyle = '#fff';
    var m = o.measureText('Hg'), asc = m.fontBoundingBoxAscent || size * 0.8, desc = m.fontBoundingBoxDescent || size * 0.2;
    var list = chars(el);
    list.forEach(function (c) { var x = c.b.left - box.left + pad, y = c.b.top - box.top + pad + (c.b.height - (asc + desc)) / 2 + asc; o.fillText(c.ch, x, y); });
    var img = o.getImageData(0, 0, W, H).data, step = Math.max(3, size / 12.5), pts = [], letters = [];
    list.forEach(function (c, ci) {
      var x0 = Math.floor(c.b.left - box.left + pad - 2), x1 = Math.ceil(c.b.right - box.left + pad + 2), y0 = Math.floor(c.b.top - box.top + pad - 4), y1 = Math.ceil(c.b.bottom - box.top + pad + 4), mine = [];
      for (var y = y0; y < y1; y += step) for (var x = x0; x < x1; x += step) {
        var jx = Math.round(x + (Math.random() - 0.5) * step * 0.7), jy = Math.round(y + (Math.random() - 0.5) * step * 0.7);
        if (jx < 0 || jy < 0 || jx >= W || jy >= H || img[(jy * W + jx) * 4 + 3] < 140) continue;
        var bright = Math.random() < 0.07;
        var p = { tx: jx, ty: jy, r: bright ? 1.3 + Math.random() * 0.5 : 0.8 + Math.random() * 0.5, a: bright ? 1 : 0.6 + Math.random() * 0.4, ph: Math.random() * 6.3, w: 1.5 + Math.random() * 3,
          sx: jx + (Math.random() - 0.5) * W * 0.9, sy: jy - 60 - Math.random() * H, d: ci * 0.045 + Math.random() * 0.3, big: false };
        pts.push(p); mine.push(p);
      }
      // a constellation per letter: a few stars far apart, joined nearest to nearest
      if (mine.length > 3) {
        var k = Math.min(6, Math.max(3, Math.round(mine.length / 14))), anc = [mine[Math.floor(Math.random() * mine.length)]];
        while (anc.length < k) { var best = null, bd = -1; mine.forEach(function (p) { var dm = Infinity; anc.forEach(function (a) { var dd = (a.tx - p.tx) * (a.tx - p.tx) + (a.ty - p.ty) * (a.ty - p.ty); if (dd < dm) dm = dd; }); if (dm > bd) { bd = dm; best = p; } }); anc.push(best); }
        var chain = [anc.shift()]; while (anc.length) { var last = chain[chain.length - 1], bi = 0, bv = Infinity; anc.forEach(function (a, i) { var dd = (a.tx - last.tx) * (a.tx - last.tx) + (a.ty - last.ty) * (a.ty - last.ty); if (dd < bv) { bv = dd; bi = i; } }); chain.push(anc.splice(bi, 1)[0]); }
        chain.forEach(function (p) { p.big = true; p.r = 1.5 + Math.random() * 0.9; p.a = 1; });
        letters.push({ chain: chain, d: ci * 0.045 + 0.9 });
      }
    });
    return { pts: pts, letters: letters, W: W, H: H, t0: performance.now() - (instant ? 99999 : 0) };
  }

  function ease(t) { return 1 - Math.pow(1 - t, 3); }

  function write(el, opt) {
    if (!el || el.dataset.stars) return;
    opt = opt || {};
    el.dataset.stars = '1'; el.classList.add('starwrit');
    var cv = document.createElement('canvas'); cv.className = 'starcv'; cv.setAttribute('aria-hidden', 'true'); el.appendChild(cv);
    var ctx = cv.getContext('2d'), S = null, live = true, seen = true, last = 0;
    function start(instant) { S = build(el, cv, instant); }
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () { requestAnimationFrame(function () { start(opt.instant); loop(); }); });
    function loop(now) {
      if (!cv.isConnected) return;
      requestAnimationFrame(loop);
      if (!S || !seen) return;
      now = now || performance.now(); var t = (now - S.t0) / 1000;
      if (t > 4 && now - last < 50) return; last = now;   // after the arrival, twinkle at 20 fps
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, S.W, S.H); ctx.globalCompositeOperation = 'lighter';
      // constellation lines, drawn letter by letter once its stars have landed
      ctx.lineWidth = 0.7;
      S.letters.forEach(function (L) { var k = Math.max(0, Math.min(1, (t - L.d) / 0.6)); if (!k) return; var c = L.chain, n = (c.length - 1) * k;
        ctx.strokeStyle = 'rgba(255,226,184,' + (0.26 * Math.min(1, k * 1.5)).toFixed(3) + ')'; ctx.beginPath(); ctx.moveTo(c[0].tx, c[0].ty);
        for (var i = 1; i <= Math.ceil(n); i++) { var f = Math.min(1, n - (i - 1)), a = c[i - 1], b = c[i]; ctx.lineTo(a.tx + (b.tx - a.tx) * f, a.ty + (b.ty - a.ty) * f); } ctx.stroke(); });
      for (var i = 0; i < S.pts.length; i++) {
        var p = S.pts[i], k = Math.max(0, Math.min(1, (t - p.d) / 1.15)); if (!k) continue;
        var e = ease(k), x = p.sx + (p.tx - p.sx) * e, y = p.sy + (p.ty - p.sy) * e + Math.sin(k * Math.PI) * -18;
        var tw = 0.72 + 0.28 * Math.sin(t * p.w + p.ph), al = p.a * tw * Math.min(1, k * 2.2), flare = k < 1 ? 1 + (1 - k) * 1.4 : 1;
        var r = p.r * flare * (p.big ? 4 : 2.1);
        ctx.globalCompositeOperation = p.big ? 'lighter' : 'source-over'; ctx.globalAlpha = al; ctx.drawImage(p.big ? BIG : DOT, x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (t > 1.6 && !el.classList.contains('glow')) el.classList.add('glow');
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }).observe(el);
    var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (cv.isConnected) start(true); }, 200); });
  }
  window.KStarText = { write: write };
})();
