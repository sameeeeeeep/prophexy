/* kismat world: one living 3D scene behind the opening, so nothing on the first screens is flat or still.
 * Home: glass orbs, each holding its own little world, turning around a glowing centre. Drag to spin, tap one to ask it.
 * The story: the camera travels through the same scene as you scroll. The names of fate orbit the centre (spin them to read each one);
 * the planets run on fixed rails ("is it written?"); one breaks free ("both"); the stars, your number and your card come forward;
 * the camera flies toward a light ("the life you picture"); then everything blooms.
 * Sets window.KWorld = { mount(opts) }. opts: { orbs: [[question, colourName, texture]], names: [[name, meaning]], onAsk(q), onOrb(q), onName(i) } */
(function () {
  'use strict';
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
  var COL = { rose: '#ff7aa2', violet: '#a68bff', gold: '#f2c46b', teal: '#5fd4c0', sky: '#7cc4ff' };
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var on = false;

  function mount(opt) {
    if (on) return; on = true;
    var c = document.createElement('canvas');
    if (!(c.getContext('webgl2') || c.getContext('webgl'))) return;
    // if the first CDN hiccups, try a second one before giving up on the 3D world
    import(THREE_URL).catch(function () { return import('https://unpkg.com/three@0.170.0/build/three.module.js'); }).then(function (T) { try { build(T, opt || {}); } catch (e) { document.body.classList.remove('w3d'); } }, function () {});
  }

  function glowTex(T, inner, outer) {
    var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d');
    var r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, inner); r.addColorStop(0.35, outer); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function textTex(T, s, size) {
    var c = document.createElement('canvas'), g = c.getContext('2d'), f = '400 ' + size + 'px Geist, system-ui, sans-serif';
    g.font = f; var w = Math.ceil(g.measureText(s).width) + 24; c.width = w; c.height = size * 1.5;
    g.font = f; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(s, 12, c.height / 2);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return { t: t, a: w / c.height };
  }

  function textPair(T, s, size) {
    var f = '500 ' + size + 'px Geist, system-ui, sans-serif', pad = size * 0.6;
    var words = s.split(' '), best = [s], bd = 1e9;
    if (words.length > 2) for (var k = 1; k < words.length; k++) { var a1 = words.slice(0, k).join(' '), a2 = words.slice(k).join(' '), d = Math.abs(a1.length - a2.length); if (d < bd) { bd = d; best = [a1, a2]; } }
    function make(blur) { var c = document.createElement('canvas'), g = c.getContext('2d'); g.font = f; var w = Math.ceil(Math.max.apply(null, best.map(function (l) { return g.measureText(l).width; })) + pad * 2), lh = size * 1.08; c.width = w; c.height = Math.ceil(lh * best.length + pad * 1.2);
      g.font = f; g.fillStyle = '#f6ead6'; g.textBaseline = 'middle'; if (blur) g.filter = 'blur(' + blur + 'px)'; best.forEach(function (l, j) { g.fillText(l, pad, pad * 0.6 + lh * (j + 0.5)); });
      var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return { t: t, a: w / c.height }; }
    return { sharp: make(0), soft: make(size * 0.3) };
  }

  function build(T, opt) {
    var canvas = document.createElement('canvas'); canvas.className = 'world'; canvas.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(canvas, document.body.firstChild);
    var R = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = T.SRGBColorSpace;
    var S = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 0.1, 300);
    function size() { var w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 52 : 40; cam.updateProjectionMatrix(); }
    size(); addEventListener('resize', size);

    // light the glass with a warm room: a gold window, a violet wall, a white lamp
    var env = new T.Scene(), eg = new T.SphereGeometry(1, 16, 16);
    [['#ffb45a', 9, [6, 4, 4], 3], ['#8b6bff', 6, [-7, -2, -3], 4], ['#ffffff', 14, [0, 8, -2], 1.4], ['#ff6f91', 4, [3, -6, 5], 2.5]].forEach(function (l) {
      var m = new T.Mesh(eg, new T.MeshBasicMaterial({ color: new T.Color(l[0]).multiplyScalar(l[1]) })); m.position.set(l[2][0], l[2][1], l[2][2]); m.scale.setScalar(l[3]); env.add(m); });
    var pm = new T.PMREMGenerator(R); S.environment = pm.fromScene(env, 0.04).texture;
    S.add(new T.AmbientLight(0xffffff, 0.25));
    var key = new T.DirectionalLight(0xffd9a0, 2.4); key.position.set(5, 6, 5); S.add(key);
    var rim = new T.PointLight(0x8b7dff, 60, 30); rim.position.set(-6, -2, -4); S.add(rim);

    // stars: thousands of points that twinkle, in a shell around everything
    var N = still ? 600 : 1100, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (var i = 0; i < N; i++) { var u = Math.random() * 2 - 1, th = Math.random() * 6.283, rr = 18 + Math.random() * 70, s1 = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(th) * s1 * rr; pos[i * 3 + 1] = u * rr * 0.7; pos[i * 3 + 2] = Math.sin(th) * s1 * rr; seed[i] = Math.random(); }
    var sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3)); sg.setAttribute('seed', new T.BufferAttribute(seed, 1));
    var starU = { uTime: { value: 0 }, uSize: { value: 2.2 }, uCol: { value: new T.Color('#ffe9c4') } };
    var stars = new T.Points(sg, new T.ShaderMaterial({ uniforms: starU, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'uniform float uTime,uSize;attribute float seed;varying float vA;varying float vG;varying float vR;varying vec3 vC;void main(){vec3 p=position+vec3(sin(uTime*.07+seed*31.),cos(uTime*.05+seed*17.)*.6,sin(uTime*.06+seed*9.))*(1.2+seed*1.6);vec4 mv=modelViewMatrix*vec4(p,1.);float big=step(.93,fract(seed*13.7));float g=pow(max(0.,sin(uTime*(.18+fract(seed*5.3)*.5)+seed*60.)),18.);vG=g;vA=.22+.3*fract(seed*3.9)+g*.9;vR=fract(seed*2.1)>.5?.785:0.;float c=fract(seed*11.3);vC=c<.55?vec3(1.,.86,.6):c<.8?vec3(1.,.72,.68):vec3(.9,.93,1.);gl_PointSize=uSize*(.35+.6*fract(seed*7.13)+big*1.2+g*(1.2+big*2.5))*(300./-mv.z);gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform vec3 uCol;varying float vA;varying float vG;varying float vR;varying vec3 vC;void main(){vec2 q=gl_PointCoord-.5;float d=length(q);float core=smoothstep(.16,0.,d);float ray=0.;for(int k=0;k<3;k++){float an=1.5708+float(k)*1.0472;vec2 dir=vec2(cos(an),sin(an));float al=dot(q,dir),ac=dot(q,vec2(-dir.y,dir.x));ray+=smoothstep(.014,0.,abs(ac))*smoothstep(.5,0.,abs(al));}ray+=.45*smoothstep(.01,0.,abs(q.y))*smoothstep(.32,0.,abs(q.x));ray*=(.25+vG*.9);float halo=smoothstep(.5,0.,d)*.18;float a=clamp(core+ray+halo,0.,1.);gl_FragColor=vec4(mix(vC,uCol,.25)+vG*.3,a*vA);}' }));
    S.add(stars);

    // soft coloured clouds far behind
    var clouds = [['rgba(255,170,80,.9)', 'rgba(255,120,40,.25)', [-9, 4, -30], 40], ['rgba(140,110,255,.8)', 'rgba(90,60,200,.2)', [12, -6, -36], 46], ['rgba(255,110,150,.6)', 'rgba(200,60,110,.15)', [2, 10, -40], 34]].map(function (cl) {
      var sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T, cl[0], cl[1]), transparent: true, opacity: 0.32, depthWrite: false, blending: T.AdditiveBlending }));
      sp.position.set(cl[2][0], cl[2][1], cl[2][2]); sp.scale.setScalar(cl[3]); S.add(sp); sp.userData.base = sp.position.clone(); return sp; });

    var loader = new T.TextureLoader();
    function tex(p) { var t = loader.load(p); t.colorSpace = T.SRGBColorSpace; return t; }
    function glass(r, tint) {
      if (opt.textSwirl) { var nb = new T.Object3D(); return nb; }
      // clear like a soap bubble: mostly see-through, the room reflected on its skin, a rainbow sheen at the edges
      return new T.Mesh(new T.SphereGeometry(r, 48, 48), new T.MeshPhysicalMaterial({ color: tint || '#ffffff', metalness: 0.1, roughness: 0.04,
        iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [220, 900], clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.4, transparent: true, opacity: 0.32, depthWrite: false }));
    }

    // the centre: a small sun inside a glass shell, with a halo
    var core = new T.Group(); S.add(core);
    var sunTex = tex('art/orb/sky-sun.jpg');
    var coreIn = new T.Mesh(new T.SphereGeometry(0.62, 48, 48), new T.MeshStandardMaterial({ map: sunTex, emissive: '#ffb050', emissiveMap: sunTex, emissiveIntensity: 1.3, roughness: 0.6 }));
    var coreShell = glass(0.95); var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T, 'rgba(255,214,140,1)', 'rgba(255,150,60,.35)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    halo.scale.setScalar(5.5); core.add(halo); if (!opt.textSwirl) core.add(coreIn);

    // home: one glass orb per question, a little world inside each
    var orbs = new T.Group(); S.add(orbs);
    var Q = (opt.orbs || []).slice(0, opt.textSwirl ? 9 : 99), orbList = [];
    Q.forEach(function (q, i) {
      var g = new T.Group(), n = Q.length, y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996, s = 0.75 + ((i * 37) % 10) / 24;
      // an object for the question floats inside the bubble (its black falls away); older lists still get a little textured world
      if (opt.textSwirl) {
        var tp = textPair(T, q[0], 120), h = 1.15;
        var sharp = new T.Sprite(new T.SpriteMaterial({ map: tp.sharp.t, transparent: true, depthWrite: false }));
        var soft = new T.Sprite(new T.SpriteMaterial({ map: tp.soft.t, transparent: true, depthWrite: false }));
        sharp.scale.set(h * tp.sharp.a, h, 1); soft.scale.set(h * tp.soft.a, h, 1); g.add(soft, sharp);
        var yy = 1.9 - (i + 0.5) / n * 3.8, rr = 2.3;
        g.userData = { q: q[0], txt: 1, sharp: sharp, soft: soft, home: new T.Vector3(Math.cos(i * 2.39996) * rr * 0.5, yy * 1.7 - 0.9, Math.sin(i * 2.39996) * rr), spin: 0, inner: sharp, s: 1 };
        g.position.copy(g.userData.home); sharp.userData.orb = g; soft.userData.orb = g; orbs.add(g); orbList.push(g); return;
      }
      var inner;
      var solid = q[3] && /\.png$/.test(q[3]);
      if (q[3]) { inner = new T.Sprite(new T.SpriteMaterial({ map: tex(q[3]), transparent: true, depthWrite: false, blending: solid ? T.NormalBlending : T.AdditiveBlending })); inner.scale.setScalar(solid ? 1.25 : 0.98); inner.userData.sprite = 1; inner.userData.base = solid ? 1.25 : 0.98; }
      else { var t = tex('art/orb/' + q[2].replace('/', '-') + '.jpg'); inner = new T.Mesh(new T.SphereGeometry(0.42, 40, 40), new T.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.85, roughness: 0.5 })); }
      var shell = solid ? new T.Sprite(new T.SpriteMaterial({ map: glowTex(T, 'rgba(255,190,110,.55)', 'rgba(255,140,60,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending })) : glass(0.56, new T.Color(COL[q[1]] || '#fff').lerp(new T.Color('#fff'), 0.7));
      if (solid) shell.scale.setScalar(1.5);
      g.add(shell, inner); g.scale.setScalar(s);
      g.userData = { q: q[0], home: new T.Vector3(Math.cos(th) * r * 2.5, y * 2.1, Math.sin(th) * r * 2.5), spin: 0.2 + Math.random() * 0.4, inner: inner, s: s };
      g.position.copy(g.userData.home); shell.userData.orb = g; inner.userData.orb = g;
      orbs.add(g); orbList.push(g);
    });

    // the names of fate, on a tilted ring around the centre
    var ring = new T.Group(); ring.rotation.x = 0.32; ring.position.y = 0.9; S.add(ring);
    var NAMES = opt.names || [], nameSprites = NAMES.map(function (nm, i) {
      var tt = textTex(T, nm[0], 72), sp = new T.Sprite(new T.SpriteMaterial({ map: tt.t, transparent: true, depthWrite: false }));
      var a = i / NAMES.length * Math.PI * 2; sp.position.set(Math.sin(a) * 3.1, 0, Math.cos(a) * 3.1); sp.scale.set(0.42 * tt.a, 0.42, 1); sp.userData.a = tt.a;
      ring.add(sp); return sp;
    });
    var ringLine = new T.LineLoop(new T.BufferGeometry().setFromPoints(new T.EllipseCurve(0, 0, 3.1, 3.1).getPoints(128).map(function (p) { return new T.Vector3(p.x, 0, p.y); })),
      new T.LineBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.25 }));
    ring.add(ringLine);

    // the planets, each on its own fixed rail
    var rails = new T.Group(); rails.rotation.x = 0.18; S.add(rails);
    var PL = [['#cfd3da', 1.7, 0.16, 1.6], ['#ffcf9a', 2.25, 0.2, 1.2], ['#9ad0ff', 2.8, 0.22, 0.95], ['#ff8a6a', 3.35, 0.18, 0.8], ['#f2c46b', 4.0, 0.36, 0.55], ['#e6d4a8', 4.7, 0.3, 0.42]];
    var planets = PL.map(function (p, i) {
      var line = new T.LineLoop(new T.BufferGeometry().setFromPoints(new T.EllipseCurve(0, 0, p[1], p[1]).getPoints(160).map(function (q) { return new T.Vector3(q.x, 0, q.y); })),
        new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.18 }));
      var m = new T.Mesh(new T.SphereGeometry(p[2], 32, 32), new T.MeshPhysicalMaterial({ color: p[0], roughness: 0.35, clearcoat: 1, sheen: 1, sheenColor: '#ffffff', envMapIntensity: 1.2, transparent: true }));
      rails.add(line, m); return { m: m, line: line, r: p[1], sp: p[3], a: i * 1.3 };
    });
    var free = planets[2], trailN = 90, trailPts = new Float32Array(trailN * 3), trail = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({ color: '#9ad0ff', transparent: true, opacity: 0 }));
    trail.geometry.setAttribute('position', new T.BufferAttribute(trailPts, 3)); rails.add(trail);

    // stars, numbers, cards: the three readings as objects
    var trio = new T.Group(); S.add(trio);
    var numTex = textTex(T, String(opt.number || 7), 180), numOrb = new T.Group();
    var numSp = new T.Sprite(new T.SpriteMaterial({ map: numTex.t, transparent: true, depthWrite: false })); numSp.scale.set(0.7 * numTex.a, 0.7, 1);
    numOrb.add(glass(0.8, '#c9bcff'), numSp); numOrb.position.set(0, 0.3, 0);
    var sunB = new T.Mesh(new T.SphereGeometry(0.62, 48, 48), new T.MeshStandardMaterial({ map: sunTex, emissive: '#ffb050', emissiveMap: sunTex, emissiveIntensity: 1.1 })); sunB.position.set(-2.1, 0, 0);
    var cardT = tex('art/orb/cards-17.jpg'), card = new T.Mesh(new T.BoxGeometry(1.0, 1.65, 0.03), [0, 1, 2, 3].map(function () { return new T.MeshStandardMaterial({ color: '#c9a45c', metalness: 0.8, roughness: 0.3 }); })
      .concat([new T.MeshStandardMaterial({ map: cardT, roughness: 0.4 }), new T.MeshStandardMaterial({ color: '#1b1430', metalness: 0.6, roughness: 0.3 })]));
    card.position.set(2.1, 0, 0);
    trio.add(sunB, numOrb, card);

    // behind an answer: the topic's world in a big glass orb, or the card drawn, standing in the dark
    var reelG = new T.Group(); S.add(reelG);
    var reelIn = new T.Mesh(new T.SphereGeometry(1.45, 64, 64), new T.MeshStandardMaterial({ map: sunTex, emissive: '#ffffff', emissiveMap: sunTex, emissiveIntensity: 0.8, roughness: 0.5 }));
    var reelHalo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T, 'rgba(255,255,255,.9)', 'rgba(255,255,255,.2)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    reelHalo.scale.setScalar(7); reelG.add(reelHalo, reelIn, glass(1.75)); reelG.position.set(0, 0.9, 0);
    var reelObj = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending })); reelObj.scale.setScalar(2.9); reelObj.visible = false; reelG.add(reelObj);
    var rcardMats = [0, 1, 2, 3].map(function () { return new T.MeshStandardMaterial({ color: '#c9a45c', metalness: 0.8, roughness: 0.3 }); });
    var rcardFront = new T.MeshStandardMaterial({ map: cardT, roughness: 0.4 }), rcard = new T.Mesh(new T.BoxGeometry(2.0, 3.0, 0.05), rcardMats.concat([rcardFront, new T.MeshStandardMaterial({ color: '#1b1430', metalness: 0.6, roughness: 0.3 })]));
    rcard.position.set(0, 1.0, 0); S.add(rcard);
    var texCache = {}; function texC(p) { return texCache[p] || (texCache[p] = tex(p)); }
    var dayK = 1, lastReel = null, reelTop = 76, reelY = 0;
    function setReel(el) {
      if (el === lastReel) return; lastReel = el; if (!el) return;
      var c = new T.Color(COL[el.dataset.c] || '#ffffff');
      reelHalo.material.color = c;
      reelObj.visible = !!el.dataset.obj && !opt.textSwirl; reelIn.visible = !el.dataset.obj; if (el.dataset.obj) { reelObj.material.map = texC(el.dataset.obj); reelObj.material.blending = /\.png$/.test(el.dataset.obj) ? T.NormalBlending : T.AdditiveBlending; reelObj.material.needsUpdate = true; }
      if (el.dataset.orb) { var t = texC(el.dataset.orb); reelIn.material.map = t; reelIn.material.emissiveMap = t; reelIn.material.needsUpdate = true; }
      if (el.dataset.card) { rcardFront.map = texC(el.dataset.card); rcardFront.needsUpdate = true; }
    }

    // the light ahead: where the camera flies in "the life you picture"
    var future = new T.Sprite(new T.SpriteMaterial({ map: glowTex(T, 'rgba(255,255,255,1)', 'rgba(255,200,120,.4)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    future.position.set(0, 0, -26); future.scale.setScalar(6); S.add(future);

    // where the camera stands and what is on stage, per part of the page
    var V3 = function (x, y, z) { return new T.Vector3(x, y, z); };
    var MODES = {
      home: { p: V3(0, 0.3, 11.5), l: V3(0, -2.1, 0), orbs: 1, core: 1, ring: 0, rails: 0, trio: 0, fut: 0, dim: 1 },
      names: { p: V3(0, 1.8, 10), l: V3(0, -2.2, 0), orbs: 0, core: 1, ring: 1, rails: 0.25, trio: 0, fut: 0, dim: 1 },
      written: { p: V3(0, 9.5, 8), l: V3(0, -2.4, 0), orbs: 0, core: 0.8, ring: 0, rails: 1, trio: 0, fut: 0, dim: 1 },
      both: { p: V3(7.5, 2.6, 7.5), l: V3(0, -1.8, 0), orbs: 0, core: 0.8, ring: 0, rails: 1, trio: 0, fut: 0, dim: 1, free: 1 },
      three: { p: V3(0, 0.3, 9), l: V3(0, -2, 0), orbs: 0, core: 0, ring: 0, rails: 0, trio: 1, fut: 0, dim: 1 },
      jump: { p: V3(0, 0.3, 4), l: V3(0, -0.4, -30), orbs: 0, core: 0, ring: 0, rails: 0, trio: 0, fut: 0, dim: 1, warp: 1.8 },
      coach: { p: V3(0, 0, -6), l: V3(0, -0.6, -30), orbs: 0, core: 0, ring: 0, rails: 0, trio: 0, fut: 1, dim: 1, warp: 1 },
      cta: { p: V3(0, 0.2, 7.5), l: V3(0, -2, 0), orbs: 0, core: 1.4, ring: 0, rails: 0.4, trio: 0, fut: 0, dim: 1, bloom: 1 },
      reel: { p: V3(0, 0.2, 8.5), l: V3(0, -1.6, 0), orbs: 0, core: 0, ring: 0, rails: 0.15, trio: 0, fut: 0, dim: 1, reel: 1 },
      rcard: { p: V3(0, 0.2, 8.5), l: V3(0, -1.6, 0), orbs: 0, core: 0, ring: 0, rails: 0.15, trio: 0, fut: 0, dim: 1, rcard: 1 },
      think: { p: V3(0, 0.6, 6.2), l: V3(0, -0.4, 0), orbs: 0, core: 1.25, ring: 0, rails: 0.9, trio: 0, fut: 0, dim: 1, warp: 0.35, bloom: 1 },
      ambient: { p: V3(0, 0, 11), l: V3(0, 0, 0), orbs: 0, core: 0.5, ring: 0, rails: 0.3, trio: 0, fut: 0, dim: 0.45 }
    };
    var FRAME_MODES = ['names', 'written', 'both', 'three', 'coach', 'cta'];
    var st = { orbs: 1, core: 1, ring: 0, rails: 0, trio: 0, fut: 0, dim: 1, free: 0, warp: 0, bloom: 0, reel: 0, rcard: 0 }, look = MODES.home.l.clone(), mode = 'home';
    cam.position.copy(MODES.home.p);
    function pickMode() {
      if (document.body.classList.contains('warping')) return 'jump';
      if (document.body.classList.contains('home')) return 'home';
      var fr = document.querySelectorAll('.story .frame'), mid = innerHeight / 2, best = null, bd = 1e9;
      for (var i = 0; i < fr.length; i++) { var r = fr[i].getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue; var d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < bd) { bd = d; best = i % FRAME_MODES.length; } }
      if (best !== null && bd < innerHeight * 0.45) return FRAME_MODES[best];
      // while kismat reads, the camera moves in on the sun in its glass and the planets circle it
      var cs = document.querySelector('.msg.scene.consult'); if (cs) { var cr = cs.getBoundingClientRect(); if (cr.bottom > 0 && cr.top < innerHeight) return 'think'; }
      // the card whose top half is on screen owns the object; the object rides up with it as you scroll
      var rs = document.querySelectorAll('.msg.scene[data-orb], .msg.scene[data-card]'), rb = null;
      for (var j = rs.length - 1; j >= 0 && j >= rs.length - 40; j--) { var q = rs[j].getBoundingClientRect(); if (q.top < innerHeight * 0.55 && q.bottom > innerHeight * 0.35) { rb = rs[j]; reelTop = q.top; break; } }
      if (rb) { setReel(rb); return rb.dataset.card ? 'rcard' : 'reel'; }
      return 'ambient';
    }

    // touch and pointer: drag sideways to spin the orbs or the ring, tap an orb to ask it, the scene leans toward your finger
    var spinV = 0, spinA = 0, ringA = 0, px = 0, py = 0, tx = 0, ty = 0, down = null, ray = new T.Raycaster(), lastName = -1, lastOrb = null;
    function free3d(e) { return !(e.target.closest && e.target.closest('button,a,input,textarea,select,.dock,.top,dialog,.menu,.ymap,.scene,.msg')); }
    addEventListener('pointerdown', function (e) { if (!free3d(e) || (mode !== 'home' && mode !== 'names')) return; down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, h: false }; }, { passive: true });
    addEventListener('pointermove', function (e) {
      tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2;
      if (!down) return; var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.h && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) down.h = true;
      if (down.h) { spinV = (e.clientX - down.lx) * 0.006; down.lx = e.clientX; }
    }, { passive: true });
    addEventListener('pointerup', function (e) {
      if (!down) return; var tap = !down.h && Math.abs(e.clientX - down.x) < 8 && Math.abs(e.clientY - down.y) < 8 && performance.now() - down.t < 400; down = null;
      if (!tap || mode !== 'home') return;
      ray.setFromCamera(new T.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), cam);
      var hit = ray.intersectObjects(orbs.children, true)[0];
      if (hit) { var o = hit.object.userData.orb || hit.object.parent.userData && hit.object.parent; if (o && o.userData.q) { pulse = o; pulseT = 0; setTimeout(function () { opt.onAsk && opt.onAsk(o.userData.q); }, 480); } }
    }, { passive: true });
    addEventListener('deviceorientation', function (e) { if (e.gamma == null) return; tx = Math.max(-1, Math.min(1, e.gamma / 30)); ty = Math.max(-1, Math.min(1, (e.beta - 45) / 30)); }, { passive: true });
    var pulse = null, pulseT = 0;

    var clock = new T.Clock(), wp = new T.Vector3(), frameSkip = 0;
    function lerp(a, b, k) { return a + (b - a) * k; }
    function vis(obj, v) { obj.visible = v > 0.01; obj.traverse(function (o) { if (o.material && !Array.isArray(o.material)) { if (o.material.userData.o == null) o.material.userData.o = o.material.opacity; o.material.opacity = o.material.userData.o * Math.min(1, v); o.material.transparent = true; } }); }
    function tick() {
      requestAnimationFrame(tick);
      if (document.hidden) return;
      if (mode === 'ambient' && (frameSkip++ & 1)) return;
      var dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, sp = still ? 0.25 : 1;
      mode = pickMode(); var M = MODES[mode], k = 1 - Math.pow(0.04, dt);
      ['orbs', 'core', 'ring', 'rails', 'trio', 'fut', 'dim', 'reel', 'rcard'].forEach(function (n) { st[n] = lerp(st[n], M[n] || 0, k); });
      ['free', 'warp', 'bloom'].forEach(function (n) { st[n] = lerp(st[n], M[n] || 0, k * 0.7); });
      canvas.style.opacity = st.dim.toFixed(3);
      // camera: glide to this part's stand, breathe, and lean toward the finger
      px = lerp(px, tx, k * 0.6); py = lerp(py, ty, k * 0.6);
      var want = M.p.clone().add(V3(px * 0.6 + Math.sin(t * 0.21) * 0.25, -py * 0.4 + Math.cos(t * 0.17) * 0.18, 0));
      cam.position.lerp(want, k * 0.8); look.lerp(M.l, k * 0.8); cam.lookAt(look);
      starU.uTime.value = t; starU.uSize.value = (2.2 + st.warp * 3.5) * dayK; stars.rotation.y += dt * 0.006 * sp * (1 + st.warp * 14); stars.rotation.x = Math.sin(t * 0.05) * 0.05;
      clouds.forEach(function (c, i) { if (opt.textSwirl) c.visible = false; c.position.x = c.userData.base.x + Math.sin(t * 0.07 + i * 2) * 3; c.position.y = c.userData.base.y + Math.cos(t * 0.05 + i) * 2; c.material.rotation = t * 0.01 * (i % 2 ? 1 : -1); });
      // centre
      vis(core, st.core); var cs = Math.max(0.001, st.core) * (1 + Math.sin(t * 1.3) * 0.025 + st.bloom * (0.25 + Math.sin(t * 2) * 0.08));
      core.scale.setScalar(cs); coreIn.rotation.y += dt * 0.15 * sp; halo.material.opacity = Math.min(1, st.core) * (opt.textSwirl ? 0.18 : 1) * (0.55 + Math.sin(t * 0.9) * 0.12 + st.bloom * 0.4); halo.scale.setScalar(5.5 + st.bloom * 6);
      // orbs: a turning cluster, spun by your finger, the front one named under it
      spinV *= Math.pow(0.12, dt); spinA += (0.12 * sp + spinV * 60) * dt;
      vis(orbs, st.orbs); orbs.rotation.y = spinA; orbs.rotation.x = Math.sin(t * 0.13) * 0.12;
      var front = null, fz = -1e9;
      orbList.forEach(function (o, i) {
        var h = o.userData.home, spread = 1 + (1 - st.orbs) * 2.2;
        o.position.set(h.x * spread, h.y * spread + Math.sin(t * 0.8 + i) * 0.08, h.z * spread);
        if (o.userData.txt) {
          o.position.set(h.x * spread, h.y * spread + Math.sin(t * 0.6 + i) * 0.06, h.z * spread);
          o.getWorldPosition(wp); var dz = Math.max(0, Math.min(1, (wp.z + 2.3) / 4.6)), vv = Math.min(1, st.orbs), foc = Math.max(0, 1 - Math.abs(dz - 0.6) * 2.6);
          o.userData.sharp.material.opacity = foc * vv; o.userData.soft.material.opacity = (1 - foc) * (0.3 + dz * 0.55) * vv;
          var ts = (0.4 + dz * dz * 1.1) * Math.max(0.001, st.orbs);
          if (o === pulse) { pulseT += dt; ts *= 1 + Math.sin(Math.min(1, pulseT * 2.4) * Math.PI) * 0.25; }
          o.scale.setScalar(ts); if (wp.z > fz) { fz = wp.z; front = o; } return;
        }
        var inn = o.userData.inner; if (inn.userData.sprite) { inn.material.rotation = Math.sin(t * o.userData.spin + o.userData.s * 9) * 0.22; inn.position.y = Math.sin(t * 0.9 + o.userData.s * 7) * 0.04; } else inn.rotation.y += dt * o.userData.spin * sp;
        var sc = o.userData.s * Math.max(0.001, st.orbs);
        if (o === pulse) { pulseT += dt; var k = Math.min(1, pulseT * 2.4); sc *= 1 + Math.sin(k * Math.PI) * 0.3;
          if (inn.userData.base) { inn.scale.set(inn.userData.base * Math.cos(k * Math.PI * 2), inn.userData.base, 1); inn.position.y += Math.sin(k * Math.PI) * 0.35; } }
        else if (inn.userData.base) inn.scale.set(inn.userData.base, inn.userData.base, 1);
        o.scale.setScalar(sc);
        o.getWorldPosition(wp); if (wp.z > fz) { fz = wp.z; front = o; }
      });
      if (mode === 'home' && front !== lastOrb) { lastOrb = front; opt.onOrb && opt.onOrb(front && front.userData.q); }
      // the ring of names
      vis(ring, st.ring); ringA += (0.09 * sp + (mode === 'names' ? spinV * 60 : 0)) * dt; ring.rotation.y = ringA;
      var bestN = -1, bz = -1e9;
      nameSprites.forEach(function (s, i) { s.getWorldPosition(wp); var dz = (wp.z + 3.1) / 6.2; var a = s.userData.a, sc = 0.22 + dz * 0.24;
        s.scale.set(sc * a, sc, 1); s.material.opacity = (0.18 + dz * 0.82) * Math.min(1, st.ring); if (wp.z > bz) { bz = wp.z; bestN = i; } });
      if (mode === 'names' && bestN !== lastName) { lastName = bestN; opt.onName && opt.onName(bestN); }
      ring.scale.setScalar(0.6 + st.ring * 0.4);
      // rails: every planet locked to its path; in "both", one leaves its path and spirals free with a trail
      vis(rails, opt.textSwirl ? 0 : st.rails); rails.rotation.y = t * 0.03;
      planets.forEach(function (p, i) {
        p.a += dt * 0.25 * p.sp * sp; var x = Math.cos(p.a) * p.r, z = Math.sin(p.a) * p.r, y = 0;
        if (p === free && st.free > 0.01) { var f = st.free, w = t * 0.9; x += Math.cos(w * 1.7) * 1.4 * f; z += Math.sin(w * 1.3) * 1.1 * f; y = Math.sin(w) * 1.6 * f; }
        p.m.position.set(x, y, z); p.m.rotation.y += dt;
        p.line.material.opacity = (p === free ? 0.18 * (1 - st.free) : 0.18 + 0.12 * Math.min(1, st.rails)) * Math.min(1, st.rails);
      });
      trailPts.copyWithin(3, 0, (trailN - 1) * 3); trailPts[0] = free.m.position.x; trailPts[1] = free.m.position.y; trailPts[2] = free.m.position.z;
      trail.geometry.attributes.position.needsUpdate = true; trail.material.opacity = st.free * 0.6 * Math.min(1, st.rails);
      // the three readings
      var nar = innerWidth < innerHeight; sunB.position.x = nar ? -1.55 : -2.1; card.position.x = nar ? 1.55 : 2.1; trio.scale.setScalar(1);
      vis(trio, st.trio); trio.position.y = -0.7 + (1 - st.trio) * -2; trio.scale.setScalar(Math.max(0.001, st.trio) * (nar ? 0.85 : 1));
      sunB.rotation.y += dt * 0.3; numOrb.rotation.y = Math.sin(t * 0.6) * 0.4; numOrb.position.y = 0.3 + Math.sin(t * 1.1) * 0.12;
      card.rotation.y = Math.sin(t * 0.5) * 0.6 + 0.2; card.rotation.x = Math.sin(t * 0.4) * 0.12; card.position.y = Math.cos(t * 0.9) * 0.1;
      sunB.position.y = Math.sin(t * 0.8 + 2) * 0.1;
      // behind the answer
      var vh = 2 * cam.position.distanceTo(look) * Math.tan(cam.fov * Math.PI / 360); reelY = lerp(reelY, Math.max(0, (76 - reelTop) / innerHeight) * vh, Math.min(1, k * 3));
      vis(reelG, st.reel); reelG.scale.setScalar(Math.max(0.001, st.reel) * (innerWidth < innerHeight ? 0.78 : 1.1)); reelIn.rotation.y += dt * 0.12 * sp; reelG.position.y = 0.9 + reelY + Math.sin(t * 0.7) * 0.08;
      reelHalo.material.opacity = st.reel * (0.35 + Math.sin(t * 0.9) * 0.08);
      vis(rcard, st.rcard); rcard.scale.setScalar(Math.max(0.001, st.rcard)); rcard.rotation.y = Math.sin(t * 0.45) * 0.45; rcard.rotation.x = Math.sin(t * 0.35) * 0.08; rcard.position.y = 1.0 + reelY + Math.cos(t * 0.8) * 0.08;
      // the light ahead
      future.material.opacity = st.fut * (0.8 + Math.sin(t * 2) * 0.2); future.scale.setScalar(6 + st.fut * 8 + Math.sin(t * 1.5));
      R.render(S, cam);
    }
    // daytime: the same world on a light page. glows that add light vanish on white, so they blend normally; the stars become gold dust
    var ADD = []; S.traverse(function (o) { if (o.material && o.material.blending === T.AdditiveBlending) ADD.push([o.material, o.material.opacity]); });
    function theme() {
      var day = !document.documentElement.classList.contains('night');
      ADD.forEach(function (a) { a[0].blending = day ? T.NormalBlending : T.AdditiveBlending; a[0].needsUpdate = true; });
      clouds.forEach(function (c) { c.material.opacity = day ? 0.14 : 0.32; });
      starU.uCol.value.set(day ? '#c4a05a' : '#ffe9c4'); dayK = day ? 0.55 : 1;
      R.toneMappingExposure = day ? 1.2 : 1.05;
    }
    theme(); new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    document.body.classList.add('w3d');
    tick();
  }

  window.KWorld = { mount: mount };
})();
