/* kismat sky3d: the real sky in 3D (three.js), shown while an answer is worked out.
 * The planets sit at tonight's true positions on the zodiac ring (from sky.js); the camera flies to the one
 * that answers the question. Loaded lazily; if WebGL or the module can't load, callers fall back to plain text.
 * Sets window.KSky = { mount(host, opts) -> Promise<{ focus(name), stop() }> }. */
(function () {
  'use strict';
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
  var threeP = null;
  function three() { return threeP || (threeP = import(THREE_URL)); }
  var SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  var BODIES = [['Sun', 0.62, 0xffffff], ['Moon', 0.42, 0xf2f2f2], ['Mercury', 0.2, 0xd9d9d9], ['Venus', 0.3, 0xffffff], ['Mars', 0.26, 0xcfcfcf], ['Jupiter', 0.46, 0xeeeeee], ['Saturn', 0.4, 0xdddddd]];

  function label(THREE, text, size, alpha) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), f = (size || 44) + 'px Geist, system-ui, sans-serif';
    x.font = f; var w = Math.ceil(x.measureText(text).width) + 24; c.width = w; c.height = (size || 44) + 24;
    x.font = f; x.fillStyle = 'rgba(255,255,255,' + (alpha || 1) + ')'; x.textBaseline = 'middle'; x.fillText(text, 12, c.height / 2);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    s.scale.set(w / 100, c.height / 100, 1); return s;
  }

  function mount(host, opts) {
    opts = opts || {};
    return three().then(function (THREE) {
      var W = host.clientWidth, H = host.clientHeight;
      var r = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(W, H); r.setClearColor(0x0a0a0a);
      host.appendChild(r.domElement);
      var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 400);
      scene.fog = new THREE.Fog(0x0a0a0a, 30, 120);

      // a sphere of background stars
      var n = 2600, pos = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { var u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, rr = 70 + Math.random() * 40, s = Math.sqrt(1 - u * u);
        pos[i * 3] = rr * s * Math.cos(th); pos[i * 3 + 1] = rr * u; pos[i * 3 + 2] = rr * s * Math.sin(th); }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, sizeAttenuation: true, transparent: true, opacity: 0.8 })));

      // the zodiac ring: the ecliptic, twelve divisions, the sign names, your own sign drawn heavier
      var RING = 12, ring = new THREE.Group(); scene.add(ring);
      var circ = []; for (var a = 0; a <= 256; a++) { var t = a / 256 * Math.PI * 2; circ.push(new THREE.Vector3(Math.cos(t) * RING, 0, -Math.sin(t) * RING)); }
      ring.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(circ), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })));
      var inner = circ.map(function (v) { return v.clone().multiplyScalar(0.86); });
      ring.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(inner), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18 })));
      SIGNS.forEach(function (sg, k) {
        var t0 = k * Math.PI / 6, mine = sg === opts.sun;
        var tick = [new THREE.Vector3(Math.cos(t0) * RING * 0.86, 0, -Math.sin(t0) * RING * 0.86), new THREE.Vector3(Math.cos(t0) * RING * 1.06, 0, -Math.sin(t0) * RING * 1.06)];
        ring.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(tick), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 })));
        var tm = t0 + Math.PI / 12, L = label(THREE, sg, mine ? 52 : 40, mine ? 1 : 0.55);
        L.position.set(Math.cos(tm) * RING * 1.2, 0.4, -Math.sin(tm) * RING * 1.2); ring.add(L);
        if (mine) { var arc = []; for (var q = 0; q <= 32; q++) { var tt = t0 + q / 32 * Math.PI / 6; arc.push(new THREE.Vector3(Math.cos(tt) * RING * 0.93, 0, -Math.sin(tt) * RING * 0.93)); }
          var band = new THREE.Line(new THREE.BufferGeometry().setFromPoints(arc), new THREE.LineBasicMaterial({ color: 0xffffff })); ring.add(band); }
      });

      // the planets, where they really are right now
      var P = (window.PXSky && window.PXSky.positions(opts.date || new Date())) || {}, planets = {};
      BODIES.forEach(function (b) {
        if (P[b[0]] == null) return;
        var lon = P[b[0]] * Math.PI / 180, rad = RING * (0.95 - BODIES.indexOf(b) * 0.012);
        var m = new THREE.Mesh(new THREE.SphereGeometry(b[1], 32, 16), new THREE.MeshStandardMaterial({ color: b[2], roughness: 0.6, metalness: 0.1, emissive: 0x222222 }));
        m.position.set(Math.cos(lon) * rad, (BODIES.indexOf(b) % 2 ? 0.25 : -0.25), -Math.sin(lon) * rad); ring.add(m);
        var L = label(THREE, b[0], 34, 0.9); L.position.copy(m.position).add(new THREE.Vector3(0, b[1] + 0.55, 0)); ring.add(L);
        planets[b[0]] = m;
      });
      scene.add(new THREE.AmbientLight(0xffffff, 0.6));
      var sun = new THREE.PointLight(0xffffff, 60, 0, 1.6); sun.position.set(0, 6, 0); scene.add(sun);

      // a thin halo that marks the planet being read
      var halo = new THREE.Mesh(new THREE.RingGeometry(1, 1.06, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0 }));
      scene.add(halo);

      var t0 = performance.now(), focus = null, alive = true, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      var camFrom = new THREE.Vector3(0, 26, 26), camTo = camFrom.clone(), look = new THREE.Vector3(), lookTo = new THREE.Vector3(), fstart = 0;
      cam.position.copy(camFrom); cam.lookAt(0, 0, 0);
      function setFocus(name) {
        var m = planets[name]; if (!m) return; focus = m; fstart = performance.now();
        var wp = new THREE.Vector3(); m.getWorldPosition(wp);
        var out = wp.clone().setY(0).normalize();
        camFrom = cam.position.clone(); camTo = wp.clone().add(out.multiplyScalar(6)).add(new THREE.Vector3(0, 2.4, 0));
        lookTo = wp.clone();
      }
      function ease(x) { return x < 0 ? 0 : x > 1 ? 1 : 1 - Math.pow(1 - x, 3); }
      function frame(now) {
        if (!alive) return;
        var el = (now - t0) / 1000;
        if (!focus) {
          ring.rotation.y = still ? 0 : el * 0.12;
          var a = el * 0.15; cam.position.set(Math.sin(a) * 4, 22 - Math.min(el, 2) * 3, 24 - Math.min(el, 2) * 2); cam.lookAt(0, 0, 0);
        } else {
          var k = ease((now - fstart) / 1400);
          cam.position.lerpVectors(camFrom, camTo, k); look.lerp(lookTo, 0.08); cam.lookAt(look);
          var wp = new THREE.Vector3(); focus.getWorldPosition(wp);
          halo.position.copy(wp); halo.lookAt(cam.position); var sc = focus.geometry.parameters.radius * (1.8 + Math.sin(now / 300) * 0.08); halo.scale.set(sc, sc, sc);
          halo.material.opacity = Math.min(1, k * 1.4);
        }
        r.render(scene, cam); requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      function resize() { W = host.clientWidth; H = host.clientHeight; if (!W || !H) return; r.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); }
      addEventListener('resize', resize);
      return { focus: setFocus, stop: function () { alive = false; removeEventListener('resize', resize); r.dispose(); } };
    });
  }
  window.KSky = { mount: mount, preload: three };
})();
