/* kismat sky3d: the real sky in 3D (three.js), shown while an answer is worked out.
 * Every body sits at its true longitude (from sky.js), each on its own orbit so conjunctions don't overlap, with the
 * path it actually travelled over the last 30 days drawn behind it (retrograde loops included). The Sun lights the
 * scene from where it really is, so the Moon shows its real phase. Labels are HTML, so they stay sharp at any density.
 * Sets window.KSky = { mount(host, opts) -> Promise<{ focus(name), stop() }>, preload() }. */
(function () {
  'use strict';
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
  var threeP = null;
  function three() { return threeP || (threeP = import(THREE_URL)); }
  var SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  var GLYPH = ['♈︎', '♉︎', '♊︎', '♋︎', '♌︎', '♍︎', '♎︎', '♏︎', '♐︎', '♑︎', '♒︎', '♓︎'];
  // name, size, orbit (fraction of the ring), what it rules
  var BODIES = [['Moon', 0.62, 0.40, 'feelings'], ['Mercury', 0.4, 0.52, 'messages'], ['Venus', 0.52, 0.62, 'love and money'], ['Sun', 1.05, 0.74, 'who you are'],
    ['Mars', 0.46, 0.84, 'drive'], ['Jupiter', 0.86, 0.95, 'luck and growth'], ['Saturn', 0.74, 1.06, 'work and time']];
  var GOLD = '#f2c46b';

  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function canvasTex(THREE, w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  // surfaces, painted once: bands for the gas giants, craters and patches for the rocky ones
  function banded(cols, seed) {
    return function (x, w, h) { var r = rng(seed);
      for (var y = 0; y < h; y++) { var k = y / h, v = Math.sin(k * 26 + Math.sin(k * 9) * 2) * 0.5 + Math.sin(k * 71) * 0.25 + 0.5, i = Math.max(0, Math.min(cols.length - 1, Math.floor(v * cols.length)));
        x.fillStyle = cols[i]; x.fillRect(0, y, w, 1); }
      for (var n = 0; n < 900; n++) { x.fillStyle = 'rgba(255,255,255,' + (r() * 0.05) + ')'; x.fillRect(r() * w, r() * h, r() * 40 + 6, 1); }
      if (seed === 5) { x.fillStyle = 'rgba(178,92,58,.85)'; x.beginPath(); x.ellipse(w * 0.62, h * 0.64, 26, 13, 0, 0, 7); x.fill(); } };
  }
  function rocky(base, dark, light, seed, craters) {
    return function (x, w, h) { var r = rng(seed); x.fillStyle = base; x.fillRect(0, 0, w, h);
      for (var n = 0; n < 160; n++) { var rr = r() * (craters ? 22 : 60) + 4; x.fillStyle = (r() < 0.6 ? dark : light); x.globalAlpha = r() * 0.35 + 0.08; x.beginPath(); x.arc(r() * w, r() * h, rr, 0, 7); x.fill(); }
      x.globalAlpha = 1; };
  }
  function glowTex(THREE, rgb) {
    return canvasTex(THREE, 256, 256, function (x, w) { var g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(0.18, 'rgba(' + rgb + ',.55)'); g.addColorStop(0.5, 'rgba(' + rgb + ',.12)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.fillStyle = g; x.fillRect(0, 0, w, w); });
  }
  var SURF = {
    Sun: banded(['#ffb547', '#ffc85e', '#ffd879', '#ffcf6a'], 1), Moon: rocky('#c9c6c0', '#8d8a85', '#e8e5df', 2, true), Mercury: rocky('#9c8f84', '#6f655d', '#c2b6aa', 3, true),
    Venus: banded(['#e9d3a1', '#f1dfb4', '#e2c48c', '#f6e7c5'], 4), Mars: rocky('#c1532e', '#7d2f18', '#e08055', 6, false),
    Jupiter: banded(['#c99b6d', '#e8d2b0', '#a8724a', '#f1e3c8', '#b98557'], 5), Saturn: banded(['#d9bf86', '#ecd9ae', '#c4a46a', '#f2e5c4'], 7) };

  function mount(host, opts) {
    opts = opts || {};
    return three().then(function (THREE) {
      var W = host.clientWidth, H = host.clientHeight, date = opts.date || new Date();
      var r = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      r.setPixelRatio(Math.min(devicePixelRatio || 1, 3)); r.setSize(W, H);
      r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
      r.domElement.style.cssText = 'display:block;width:100%;height:100%';
      host.appendChild(r.domElement);
      var labels = document.createElement('div'); labels.className = 'sky-labels'; host.appendChild(labels);
      var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, W / H, 0.1, 600);

      // the night: a deep indigo dome, two soft nebulae, and stars in warm and cool whites
      var dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
        uniforms: { a: { value: new THREE.Color('#04050d') }, b: { value: new THREE.Color('#1a1760') }, c: { value: new THREE.Color('#3b1858') } },
        vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform vec3 a; uniform vec3 b; uniform vec3 c; varying vec3 p; void main(){ float h = 1.-abs(p.y); vec3 col = mix(a, b, .35 + .65*pow(h, 2.)); col = mix(col, c, smoothstep(.3,1.,p.x*.5+.5)*.55); col *= .75 + .25*smoothstep(-1.,0.,p.z); gl_FragColor = vec4(col,1.); }' }));
      scene.add(dome);
      [['140,110,255', -70, -60, -60, 220], ['60,200,190', 90, -70, 30, 180], ['255,140,170', 10, -80, -110, 160], ['120,90,255', -40, 40, -150, 200]].forEach(function (n) {
        var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(THREE, n[0]), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
        s.position.set(n[1], n[2], n[3]); s.scale.set(n[4], n[4], 1); scene.add(s); });
      var dot = canvasTex(THREE, 64, 64, function (x, w) { var g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
      var starLayers = [];
      [[2400, 0.55, 1], [700, 1.1, 2]].forEach(function (L) {
        var n = L[0], pos = new Float32Array(n * 3), col = new Float32Array(n * 3), rr0 = rng(L[2] * 99);
        for (var i = 0; i < n; i++) { var u = rr0() * 2 - 1, th = rr0() * Math.PI * 2, rr = 120 + rr0() * 120, s = Math.sqrt(1 - u * u), warm = rr0();
          pos[i * 3] = rr * s * Math.cos(th); pos[i * 3 + 1] = rr * u; pos[i * 3 + 2] = rr * s * Math.sin(th);
          col[i * 3] = warm < 0.3 ? 1 : 0.8; col[i * 3 + 1] = warm < 0.3 ? 0.86 : 0.88; col[i * 3 + 2] = warm < 0.3 ? 0.7 : 1; }
        var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        var pts = new THREE.Points(g, new THREE.PointsMaterial({ size: L[1], map: dot, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
        scene.add(pts); starLayers.push(pts); });

      // the zodiac: a glowing band, twelve dividers, glyphs and names; your sign in gold
      var RING = 12, sky = new THREE.Group(); scene.add(sky);
      function circlePts(rad, seg) { var a = []; for (var i = 0; i <= seg; i++) { var t = i / seg * Math.PI * 2; a.push(new THREE.Vector3(Math.cos(t) * rad, 0, -Math.sin(t) * rad)); } return a; }
      var bandTex = canvasTex(THREE, 512, 8, function (x, w, h) { var g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
      var band = new THREE.Mesh(new THREE.RingGeometry(RING * 1.16, RING * 1.3, 256, 1), new THREE.MeshBasicMaterial({ color: '#4b3fd1', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
      band.rotation.x = -Math.PI / 2; sky.add(band);
      [1.16, 1.3].forEach(function (k, j) { sky.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(circlePts(RING * k, 256)), new THREE.LineBasicMaterial({ color: '#c9c3ff', transparent: true, opacity: j ? 0.6 : 0.35, toneMapped: false }))); });
      var signLabels = [];
      SIGNS.forEach(function (sg, k) {
        var t0 = k * Math.PI / 6, mine = sg === opts.sun;
        sky.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(Math.cos(t0) * RING * 1.16, 0, -Math.sin(t0) * RING * 1.16), new THREE.Vector3(Math.cos(t0) * RING * 1.3, 0, -Math.sin(t0) * RING * 1.3)]),
          new THREE.LineBasicMaterial({ color: '#c9c3ff', transparent: true, opacity: 0.4, toneMapped: false })));
        if (mine) { var seg = new THREE.Mesh(new THREE.RingGeometry(RING * 1.16, RING * 1.3, 48, 1, t0, Math.PI / 6), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
          seg.rotation.x = -Math.PI / 2; sky.add(seg); }
        var tm = t0 + Math.PI / 12, anchor = new THREE.Object3D(); anchor.position.set(Math.cos(tm) * RING * 1.23, 0, -Math.sin(tm) * RING * 1.23); sky.add(anchor);
        var el = document.createElement('span'); el.className = 'sl' + (mine ? ' mine' : ''); el.innerHTML = '<i>' + GLYPH[k] + '</i>' + (mine ? '<b>' + sg + '</b>' : ''); el.title = sg; labels.appendChild(el);
        signLabels.push({ o: anchor, el: el });
      });

      // the bodies, where they really are, each on its own orbit, each trailing the path it took this month
      var S = window.PXSky, P = (S && S.positions(date)) || {}, planets = {}, bodyLabels = [];
      var sunLight = new THREE.PointLight('#fff1d6', 900, 0, 2); sky.add(sunLight);
      scene.add(new THREE.AmbientLight('#8a90c8', 0.35));
      BODIES.forEach(function (b, bi) {
        var name = b[0]; if (P[name] == null) return;
        var rad = RING * b[2], lon = P[name] * Math.PI / 180;
        sky.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(circlePts(rad, 192)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.07 })));
        // the path over the last 30 days (60 for the slow ones), fading in toward today
        if (S && S.lonOf) {
          var days = name === 'Moon' ? 6 : name === 'Sun' || name === 'Mercury' || name === 'Venus' || name === 'Mars' ? 30 : 90, pts = [], cols = [];
          for (var i = 0; i <= 60; i++) { var d = new Date(date.getTime() - (1 - i / 60) * days * 864e5), L0 = S.lonOf(name, d) * Math.PI / 180; pts.push(Math.cos(L0) * rad, 0, -Math.sin(L0) * rad); var a = i / 60; cols.push(a, a * 0.85, a * 0.55); }
          var tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
          sky.add(new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })));
        }
        var mat = name === 'Sun' ? new THREE.MeshBasicMaterial({ map: canvasTex(THREE, 512, 256, SURF.Sun), color: '#ffe2a8' }) : new THREE.MeshStandardMaterial({ map: canvasTex(THREE, 512, 256, SURF[name]), roughness: 0.92, metalness: 0 });
        var m = new THREE.Mesh(new THREE.SphereGeometry(b[1], 64, 32), mat);
        m.position.set(Math.cos(lon) * rad, 0, -Math.sin(lon) * rad); m.rotation.z = 0.2; sky.add(m);
        if (name === 'Sun') { sunLight.position.copy(m.position);
          var gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(THREE, '255,190,90'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          gl.scale.set(6, 6, 1); m.add(gl); }
        if (name === 'Saturn') {
          var rg = new THREE.RingGeometry(b[1] * 1.35, b[1] * 2.3, 128, 1), uv = rg.attributes.uv, v3 = new THREE.Vector3();
          for (var q = 0; q < rg.attributes.position.count; q++) { v3.fromBufferAttribute(rg.attributes.position, q); uv.setXY(q, (v3.length() - b[1] * 1.35) / (b[1] * 0.95), 0.5); }
          var ringTex = canvasTex(THREE, 256, 4, function (x, w, h) { for (var i = 0; i < w; i++) { var k = i / w, al = (Math.sin(k * 40) * 0.25 + 0.6) * (k > 0.55 && k < 0.6 ? 0.1 : 1); x.fillStyle = 'rgba(232,214,170,' + al + ')'; x.fillRect(i, 0, 1, h); } });
          var ringM = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false }));
          ringM.rotation.x = -Math.PI / 2 + 0.45; m.add(ringM); }
        var el = document.createElement('span'); el.className = 'bl'; el.innerHTML = '<b>' + name + '</b><em>' + b[3] + '</em>'; labels.appendChild(el);
        bodyLabels.push({ o: m, el: el, r: b[1], name: name });
        planets[name] = m;
      });

      // the marker for the body being read: a soft gold glow and a thin turning ring
      var mark = new THREE.Group(); scene.add(mark); mark.visible = false;
      var mglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(THREE, '242,196,107'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 })); mark.add(mglow);
      var mring = new THREE.Mesh(new THREE.RingGeometry(1, 1.03, 128), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); mark.add(mring);

      // frame the whole ring whatever the screen shape: portrait phones pull the camera back
      function homeDist() { var vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect), need = RING * 1.42; return Math.max(need * 0.98 / Math.tan(hf / 2), need * 0.62 / Math.tan(vf / 2)); }
      var t0 = performance.now(), focus = null, alive = true, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      var camFrom = new THREE.Vector3(), camTo = new THREE.Vector3(), look = new THREE.Vector3(), lookFrom = new THREE.Vector3(), lookTo = new THREE.Vector3(), fstart = 0;
      function homePos(el) { var d = homeDist(), a = el * 0.06; return new THREE.Vector3(Math.sin(a) * d * 0.25, d * 0.62, d * 0.8); }
      cam.position.copy(homePos(0)).multiplyScalar(1.6); cam.lookAt(0, 0, 0);
      function setFocus(name) {
        var m = planets[name]; if (!m) return; focus = m; fstart = performance.now();
        var wp = new THREE.Vector3(); m.getWorldPosition(wp);
        var out = wp.clone().setY(0).normalize(), dist = m.geometry.parameters.radius * 9 + 2.5;
        camFrom = cam.position.clone(); lookFrom = look.clone();
        camTo = wp.clone().add(out.multiplyScalar(dist * 0.85)).add(new THREE.Vector3(0, dist * 0.45, 0)); lookTo = wp.clone();
        mark.visible = true;
        bodyLabels.forEach(function (b) { b.el.classList.toggle('on', b.o === m); });
      }
      function ease(x) { return x < 0 ? 0 : x > 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
      var v = new THREE.Vector3();
      function place(list, lift) {
        list.forEach(function (it) { it.o.getWorldPosition(v); if (lift) v.y += it.r + 0.25; v.project(cam);
          var vis = v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1;
          it.el.style.opacity = vis ? '' : 0;
          it.x = (v.x + 1) / 2 * W; it.y = (1 - v.y) / 2 * H; it.z = v.z; it.vis = vis;
          if (vis) it.el.style.transform = (lift ? 'translate(-50%,-100%)' : 'translate(-50%,-50%)') + ' translate(' + it.x.toFixed(1) + 'px,' + it.y.toFixed(1) + 'px)'; });
      }
      // no two labels touch: the planet in focus first, then nearer planets, then your sign, then the other signs
      function declutter() {
        var on = function (a) { return a.el.classList.contains('on') || a.el.classList.contains('mine'); };
        var order = bodyLabels.filter(function (a) { return a.vis; }).sort(function (a, b) { return (on(b) - on(a)) || a.z - b.z; })
          .concat(signLabels.filter(function (a) { return a.vis; }).sort(function (a, b) { return on(b) - on(a); })), kept = [];
        order.forEach(function (a) { var w = a.el.offsetWidth || 60, h = a.el.offsetHeight || 18;
          var hit = kept.some(function (k) { return Math.abs(k.x - a.x) < (w + k.w) / 2 + 8 && Math.abs(k.cy - (a.cy = a.y - (bodyLabels.indexOf(a) >= 0 ? h / 2 : 0))) < (h + k.h) / 2 + 6; });
          if (hit) a.el.style.opacity = 0; else { a.w = w; a.h = h; a.cy = a.y - (bodyLabels.indexOf(a) >= 0 ? h / 2 : 0); kept.push(a); } });
      }
      function frame(now) {
        if (!alive) return;
        var el = (now - t0) / 1000;
        starLayers[0].rotation.y = el * 0.004; starLayers[1].rotation.y = -el * 0.006;
        BODIES.forEach(function (b) { var m = planets[b[0]]; if (m) m.rotation.y = el * (b[0] === 'Jupiter' || b[0] === 'Saturn' ? 0.35 : 0.15); });
        if (!focus) {
          sky.rotation.y = still ? 0 : el * 0.05;
          var hp = homePos(el), k0 = ease(Math.min(1, el / 2.2)); cam.position.lerp(hp, k0 * 0.08 + 0.02); look.set(0, 0, 0); cam.lookAt(look);
        } else {
          var k = ease((now - fstart) / 1600);
          cam.position.lerpVectors(camFrom, camTo, k); look.lerpVectors(lookFrom, lookTo, k); cam.lookAt(look);
          var wp = new THREE.Vector3(); focus.getWorldPosition(wp); mark.position.copy(wp); mring.lookAt(cam.position);
          var rr = focus.geometry.parameters.radius, s = rr * (1.7 + Math.sin(now / 420) * 0.05); mring.scale.set(s, s, s); mglow.scale.set(rr * 7, rr * 7, 1);
          mring.material.opacity = 0.9 * k; mglow.material.opacity = 0.75 * k;
        }
        r.render(scene, cam);
        place(signLabels, false); place(bodyLabels, true); declutter();
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      function resize() { W = host.clientWidth; H = host.clientHeight; if (!W || !H) return; r.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); }
      var ro = window.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(host); else addEventListener('resize', resize);
      resize();
      return { focus: setFocus, stop: function () { alive = false; if (ro) ro.disconnect(); else removeEventListener('resize', resize); labels.remove(); r.dispose(); } };
    });
  }
  window.KSky = { mount: mount, preload: three };
})();
