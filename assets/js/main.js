/* lucaluna.xyz */
(() => {
  'use strict';

  const root = document.documentElement;
  // French at /, English at /en/: everything this script writes follows the page's lang.
  const FR = (root.lang || '').toLowerCase().startsWith('fr');
  const L = (en, fr) => (FR ? fr : en);
  const NB = '\u00a0';  // French puts a space before : and these
  const NNB = '\u202f'; // ... and a thin one before ! and ?
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  const hero = $('.hero');
  const bar = $('#bar');
  const switchBtn = $('#switch');
  const dayPic = $('.hero-pic[data-mode-pic="day"]');
  const nightPic = $('.hero-pic[data-mode-pic="night"]');
  const dayImg = $('img', dayPic);
  const nightImg = $('img', nightPic);

  /* ---------------------------------------------------------------- mode */

  const modeListeners = [];
  const getMode = () => (root.dataset.mode === 'night' ? 'night' : 'day');

  // Tonight's moon, from the mean length of a lunar month counted from the new moon of
  // 6 January 2000, 18:14 UTC. Close enough to name the phase (within about half a day).
  const moonAge = (((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853) % 1 + 1) % 1;
  const moonName = (() => {
    const exact = [[0, L('new moon', 'nouvelle lune')], [0.25, L('first quarter', 'premier quartier')], [0.5, L('full moon', 'pleine lune')],
      [0.75, L('last quarter', 'dernier quartier')], [1, L('new moon', 'nouvelle lune')]]
      .find(([at]) => Math.abs(moonAge - at) < 0.034); // within a day
    if (exact) return exact[1];
    return moonAge < 0.25 ? L('waxing crescent', 'premier croissant') : moonAge < 0.5 ? L('waxing gibbous', 'lune gibbeuse croissante')
      : moonAge < 0.75 ? L('waning gibbous', 'lune gibbeuse décroissante') : L('waning crescent', 'dernier croissant');
  })();
  const moonLit = $('#moonLit');
  if (moonLit) {
    const rx = (9 * Math.abs(Math.cos(moonAge * 2 * Math.PI))).toFixed(2);
    const waxing = moonAge < 0.5;
    const edge = waxing ? 1 : 0;
    const shadow = waxing ? (moonAge < 0.25 ? 0 : 1) : (moonAge < 0.75 ? 0 : 1);
    moonLit.setAttribute('d', `M12 3A9 9 0 0 ${edge} 12 21A${rx} 9 0 0 ${shadow} 12 3Z`);
  }
  const moonTip = $('#moonTip');

  const flips = [];
  function setMode(mode) {
    if (mode === getMode()) return;
    root.dataset.mode = mode;
    try { localStorage.setItem('mode', mode); } catch (e) { /* private mode */ }
    syncSwitch();
    if (mode === 'night') loadNight();
    modeListeners.forEach((fn) => fn(mode));
    const t = performance.now();
    flips.push(t);
    while (flips.length && t - flips[0] > 5000) flips.shift();
    if (flips.length >= 6) found('flip');
  }

  function syncSwitch() {
    const night = getMode() === 'night';
    switchBtn.setAttribute('aria-pressed', String(night));
    switchBtn.setAttribute('aria-label', night
      ? L(`Switch to day (the moon tonight: ${moonName})`, `Passer en mode jour (la lune ce soir${NB}: ${moonName})`)
      : L('Switch to night', 'Passer en mode nuit'));
    if (moonTip) moonTip.textContent = night ? L(`${moonName} tonight`, `${moonName} ce soir`) : L('night mode', 'mode nuit');
  }

  switchBtn.addEventListener('click', () => setMode(getMode() === 'night' ? 'day' : 'night'));
  $$('.name-part').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.set)));
  syncSwitch();

  /* --------------------------------------------------- hero still images */

  function markLoaded(pic, img, cb) {
    const done = () => { pic.classList.add('is-loaded'); if (cb) cb(); };
    if (img.complete && img.naturalWidth) done();
    else img.addEventListener('load', done, { once: true });
  }

  let nightRequested = false;
  function loadNight() {
    if (nightRequested) return;
    nightRequested = true;
    $$('source[data-srcset]', nightPic).forEach((s) => { s.srcset = s.dataset.srcset; });
    if (nightImg.dataset.srcset) nightImg.srcset = nightImg.dataset.srcset;
    nightImg.src = nightImg.dataset.src;
    markLoaded(nightPic, nightImg);
  }

  let introStarted = false;
  function startIntro() {
    if (introStarted) return;
    introStarted = true;
    requestAnimationFrame(() => hero.classList.add('is-in'));
  }

  if (getMode() === 'night') {
    loadNight();
    markLoaded(nightPic, nightImg, startIntro);
    markLoaded(dayPic, dayImg);
  } else {
    markLoaded(dayPic, dayImg, startIntro);
  }
  setTimeout(startIntro, 1400); // never hold the title back for a slow image

  // Fetch the other half once the page has settled, so switching is instant.
  window.addEventListener('load', () => {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
    idle(() => loadNight());
  });

  /* ------------------------------------------------------- hero, WebGL */

  const VERT = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
  `;
  const FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uDay;
    uniform sampler2D uNight;
    uniform sampler2D uDepth;
    uniform vec2 uView;
    uniform vec2 uImg;
    uniform vec2 uFocus;
    uniform vec2 uPtr;
    uniform float uMix;
    uniform float uZoom;
    uniform float uDepthOn;

    vec2 cover(vec2 uv) {
      float va = uView.x / uView.y;
      float ia = uImg.x / uImg.y;
      vec2 s = va > ia ? vec2(1.0, ia / va) : vec2(va / ia, 1.0);
      s /= uZoom;
      return (1.0 - s) * uFocus + uv * s;
    }

    void main() {
      vec2 uv = cover(vUv);
      vec2 amp = vec2(0.011, 0.008) * uDepthOn;
      float d = texture2D(uDepth, uv).r;
      vec2 shift = uPtr * amp * (d - 0.3);
      d = texture2D(uDepth, uv + shift).r;
      shift = uPtr * amp * (d - 0.3);
      vec2 suv = clamp(uv + shift, vec2(0.001), vec2(0.999));
      vec3 day = texture2D(uDay, suv).rgb;
      vec3 night = texture2D(uNight, suv).rgb;
      float fromTop = 1.0 - vUv.y;
      float m = clamp(uMix * 1.6 - fromTop * 0.6, 0.0, 1.0);
      m = m * m * (3.0 - 2.0 * m);
      gl_FragColor = vec4(mix(day, night, m), 1.0);
    }
  `;

  function initHeroGL() {
    const canvas = $('#heroGl');
    if (!canvas || reduceMotion) return;
    let gl;
    try {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'low-power' });
    } catch (e) { gl = null; }
    if (!gl) return;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    let prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (e) { return; }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const U = {};
    ['uDay', 'uNight', 'uDepth', 'uView', 'uImg', 'uFocus', 'uPtr', 'uMix', 'uZoom', 'uDepthOn'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
    gl.uniform1i(U.uDay, 0);
    gl.uniform1i(U.uNight, 1);
    gl.uniform1i(U.uDepth, 2);

    const makeTex = (unit) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([10, 14, 23]));
      return t;
    };
    const tex = { day: makeTex(0), night: makeTex(1), depth: makeTex(2) };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    const has = { day: false, night: false, depth: false };
    let imgSize = [3840, 2160];
    let layout = '';

    const upload = (key, unit, img) => {
      try {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex[key]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        has[key] = true;
        return true;
      } catch (e) {
        return false; // e.g. opened from file://, where the still images stay in charge
      }
    };

    const layoutOf = (img) => (/hero-p-/.test(img.currentSrc || img.src) ? 'p' : 'l');

    const loadDepth = (which) => {
      const d = new Image();
      d.decoding = 'async';
      d.onload = () => { if (layout === which && upload('depth', 2, d)) draw(true); };
      d.src = which === 'p' ? '/assets/img/hero-p-depth.webp' : '/assets/img/hero-depth.webp';
    };

    const onImage = (key, unit, img) => {
      if (!img.complete || !img.naturalWidth) return;
      const l = layoutOf(img);
      if (key === 'day' || !has.day) {
        if (l !== layout) { layout = l; has.depth = false; loadDepth(l); }
        imgSize = [img.naturalWidth, img.naturalHeight];
      }
      if (!upload(key, unit, img)) return;
      if (has.day && (getMode() === 'day' || has.night) && !hero.classList.contains('gl-ready')) {
        introStart = performance.now();
        hero.classList.add('gl-ready');
      }
      draw(true);
    };

    const watch = (key, unit, img) => {
      img.addEventListener('load', () => onImage(key, unit, img));
      onImage(key, unit, img);
    };

    // state
    let mix = getMode() === 'night' ? 1 : 0;
    let mixFrom = mix, mixTo = mix, mixStart = 0;
    const MIX_MS = 1500;
    modeListeners.push((m) => {
      mixFrom = mix; mixTo = m === 'night' ? 1 : 0; mixStart = performance.now();
      kick();
    });

    let ptrX = 0, ptrY = 0, tgtX = 0, tgtY = 0;
    if (finePointer) {
      hero.addEventListener('pointermove', (e) => {
        const r = hero.getBoundingClientRect();
        tgtX = ((e.clientX - r.left) / r.width) * 2 - 1;
        tgtY = -(((e.clientY - r.top) / r.height) * 2 - 1);
        kick();
      });
      hero.addEventListener('pointerleave', () => { tgtX = 0; tgtY = 0; kick(); });
    }

    let scrollP = 0;
    let introStart = 0;

    let w = 0, h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      draw(true);
    };

    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const easeOut = (t) => 1 - Math.pow(1 - t, 4);

    let running = false, visible = true;
    function kick() { if (!running && visible) { running = true; requestAnimationFrame(frame); } }

    function draw(force) {
      if (!has.day) return;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(U.uView, w, h);
      gl.uniform2f(U.uImg, imgSize[0], imgSize[1]);
      gl.uniform2f(U.uFocus, layout === 'p' ? 0.5 : 0.63, 0.5);
      gl.uniform2f(U.uPtr, ptrX, ptrY);
      gl.uniform1f(U.uMix, has.night ? mix : 0);
      const intro = introStart ? Math.min(1, (performance.now() - introStart) / 2400) : 0;
      gl.uniform1f(U.uZoom, 1 + 0.06 * (1 - easeOut(intro)) + 0.07 * scrollP);
      gl.uniform1f(U.uDepthOn, has.depth ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (force) kick();
    }

    function frame(now) {
      running = false;
      if (!visible) return;
      let busy = false;

      if (mix !== mixTo) {
        if (!has.night && mixTo === 1) {
          busy = true; // wait for the night image
        } else {
          const t = Math.min(1, (now - mixStart) / MIX_MS);
          mix = mixFrom + (mixTo - mixFrom) * ease(t);
          if (t >= 1) mix = mixTo;
          busy = true;
        }
      }

      if (!finePointer) {
        const s = now / 1000;
        tgtX = Math.sin(s * 0.17) * 0.55;
        tgtY = Math.sin(s * 0.11 + 1.3) * 0.35;
        busy = true;
      }
      ptrX += (tgtX - ptrX) * 0.055;
      ptrY += (tgtY - ptrY) * 0.055;
      if (Math.abs(tgtX - ptrX) > 0.0005 || Math.abs(tgtY - ptrY) > 0.0005) busy = true;
      if (!introStart || now - introStart < 2500) busy = true;

      draw(false);
      if (busy) { running = true; requestAnimationFrame(frame); }
    }

    window.addEventListener('resize', resize);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
    io.observe(hero);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

    window.addEventListener('heroscroll', (e) => { scrollP = e.detail; kick(); });

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); hero.classList.remove('gl-ready'); visible = false; });

    resize();
    watch('day', 0, dayImg);
    watch('night', 1, nightImg);
  }

  /* ------------------------------------------------- scroll: hero + bar */

  const heroContent = $('.hero-content');
  const heroFoot = $('.hero-foot');
  let lastY = window.scrollY;
  let ticking = false;

  function onScroll() {
    const y = window.scrollY;
    const hh = hero.offsetHeight;
    const p = Math.min(1, Math.max(0, y / hh));

    if (!reduceMotion) {
      heroContent.style.transform = `translate3d(0, ${y * -0.18}px, 0)`;
      heroContent.style.opacity = String(Math.max(0, 1 - p * 1.6));
      heroFoot.style.opacity = String(Math.max(0, 1 - p * 3));
      window.dispatchEvent(new CustomEvent('heroscroll', { detail: p }));
    }

    const pastHero = y > hh - bar.offsetHeight;
    bar.classList.toggle('is-solid', pastHero);
    const goingDown = y > lastY + 4;
    const goingUp = y < lastY - 4;
    if (pastHero && goingDown && y > hh + 200) bar.classList.add('is-hidden');
    else if (goingUp || !pastHero) bar.classList.remove('is-hidden');
    lastY = y;
    ticking = false;
  }
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  bar.addEventListener('focusin', () => bar.classList.remove('is-hidden'));
  onScroll();

  /* ------------------------------------------------- title screen menu */

  const menu = $('#menu');
  const menuItems = menu ? $$('a', menu) : [];
  let sel = -1;
  function select(i) {
    if (i === sel || !menuItems[i]) return;
    sel = i;
    menuItems.forEach((a, k) => a.classList.toggle('is-sel', k === i));
  }
  menuItems.forEach((a, i) => {
    a.addEventListener('mouseenter', () => select(i));
    a.addEventListener('focus', () => select(i));
  });
  select(0);

  const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|CANVAS)$/.test(t.tagName));
  const onTitle = () => window.scrollY < hero.offsetHeight * 0.5;
  document.addEventListener('keydown', (e) => {
    if (!menuItems.length || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || !onTitle()) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const next = sel + (e.key === 'ArrowDown' ? 1 : -1);
      if (next < 0 || next >= menuItems.length) return; // past either end the page scrolls as usual
      e.preventDefault();
      select(next);
      menuItems[next].focus({ preventScroll: true });
    } else if (e.key === 'Enter' && (e.target === document.body || e.target === document.documentElement)) {
      e.preventDefault();
      menuItems[sel].click();
    }
  });

  /* ---------------------------------------------------------- reveals */

  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      revealIO.unobserve(en.target);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
  $$('.reveal').forEach((el) => revealIO.observe(el));

  /* ------------------------------------------------------------- atlas */

  // Centres in schematic blocks (2266 x 2305); in-game X/Z are counted from the Core.
  const PLACES = [
    [L('The Tree of Life', 'L\u2019Arbre de Vie'), 1303, 1138],
    [L('Cathedral', 'Cathédrale'), 1201, 1530],
    [L('Market Square', 'Place du Marché'), 998, 1448],
    [L('The Harbour', 'Le Port'), 1634, 878],
    [L('Lantern Keeper', 'Gardien des Lanternes'), 1911, 848],
    [L('Isle of Time', 'Île du Temps'), 1824, 378],
    [L('Bridge of Worlds', 'Pont des Mondes'), 1662, 1818],
    [L('Ark of Life', 'Arche de Vie'), 2074, 1818],
    [L('Sky Kingdom', 'Royaume céleste'), 1426, 2016],
    [L('Citadel', 'Citadelle'), 1092, 1992],
    [L('Kingdom of the Crag', 'Royaume du Rocher'), 587, 1986],
    [L('Observatory', 'Observatoire'), 294, 1798],
    [L('Great Vault', 'Grande Chambre forte'), 504, 1618],
    [L('Moon Shrine', 'Sanctuaire de la Lune'), 512, 1138],
    [L('Colosseum', 'Colisée'), 544, 585],
    [L('Heart of the World', 'Cœur du Monde'), 400, 360],
    [L('Equilibrium Gardens', 'Jardins de l\u2019Équilibre'), 802, 506],
  ];
  const SW = 2266, SL = 2305, CX = 1303, CZ = 1138;

  const map = $('#map');
  const pinsEl = $('#pins');
  const list = $('#places');
  const num = (n) => (n < 0 ? '−' + Math.abs(n) : String(n));
  let atlasFocus = null;
  if (map && pinsEl && list) {
    const pins = [];
    const items = [];
    PLACES.forEach(([name, sx, sz], i) => {
      const x = (sx / SW) * 100, y = (sz / SL) * 100;
      const pin = document.createElement('span');
      pin.className = 'pin';
      pin.style.setProperty('--x', x + '%');
      pin.style.setProperty('--y', y + '%');
      pin.innerHTML = `<span class="pin-label">${name}</span>`;
      pinsEl.appendChild(pin);
      pins.push(pin);

      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span class="p-name">${name}</span><span class="p-xy">X ${num(sx - CX)} &middot; Z ${num(sz - CZ)}</span>`;
      li.appendChild(b);
      list.appendChild(li);
      items.push(b);

      b.addEventListener('mouseenter', () => hover(i));
      b.addEventListener('focus', () => hover(i));
      b.addEventListener('click', () => toggle(i));
    });

    let active = -1, zoomed = false, focusX = 0.5, focusY = 0.5;
    const setFocus = (i) => {
      const [, sx, sz] = PLACES[i];
      focusX = sx / SW; focusY = sz / SL;
      map.style.setProperty('--fx', focusX * 100 + '%');
      map.style.setProperty('--fy', focusY * 100 + '%');
    };
    function highlight(i) {
      active = i;
      pins.forEach((p, k) => p.classList.toggle('is-active', k === i));
      items.forEach((b, k) => b.classList.toggle('is-active', k === i));
    }
    let holdUntil = 0;
    function hover(i) {
      if (performance.now() < holdUntil) return;
      highlight(i);
      if (zoomed) setFocus(i);
    }
    function zoomTo(on) {
      zoomed = on;
      map.classList.toggle('is-focus', on);
      items.forEach((b, k) => b.setAttribute('aria-pressed', String(on && k === active)));
    }
    function toggle(i) {
      if (zoomed && active === i) { zoomTo(false); return; }
      highlight(i);
      setFocus(i);
      zoomTo(true);
    }
    list.addEventListener('mouseleave', () => { if (!zoomed) highlight(-1); });
    map.addEventListener('click', () => { if (zoomed) zoomTo(false); });
    // On a touch screen there's no cursor, so a tap near 0, 0 counts.
    map.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const r = map.getBoundingClientRect();
      let fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      if (zoomed) { fx = focusX + (fx - focusX) / 1.5; fy = focusY + (fy - focusY) / 1.5; }
      if (Math.abs(fx * SW - CX) <= 12 && Math.abs(fy * SL - CZ) <= 12) found('origin');
    });
    // Used by /tp: ignore the list moving under a resting cursor for a moment.
    atlasFocus = (i) => { holdUntil = performance.now() + 1600; highlight(i); setFocus(i); zoomTo(true); };

    // In-game coordinates under the cursor.
    const xy = $('#mapXY');
    if (xy && finePointer) {
      map.addEventListener('mousemove', (e) => {
        const r = map.getBoundingClientRect();
        let fx = (e.clientX - r.left) / r.width;
        let fy = (e.clientY - r.top) / r.height;
        if (zoomed) { fx = focusX + (fx - focusX) / 1.5; fy = focusY + (fy - focusY) / 1.5; }
        const gx = Math.round(fx * SW - CX), gz = Math.round(fy * SL - CZ);
        xy.textContent = `X ${num(gx)} · Z ${num(gz)}`;
        xy.classList.add('is-on');
        if (Math.abs(gx) <= 5 && Math.abs(gz) <= 5) found('origin');
      });
      map.addEventListener('mouseleave', () => xy.classList.remove('is-on'));
    }
  }

  /* --------------------------------------------------------- provincia */

  const roman = (n) => [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
    .reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, '');
  const now = new Date();
  const romanEl = $('#romanYear');
  if (romanEl) romanEl.textContent = roman(now.getFullYear());

  // 2b2t opened in December 2010.

  /* ------------------------------------------------------- 2b2t, live */

  // French groups thousands with a thin space, which the pixel font draws too thin to see: use a full one.
  const fmtN = (n) => Math.round(n).toLocaleString(L('en-US', 'fr-FR')).replace(/\u202f/g, '\u00a0');
  const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  const liveState = { online: null, queue: null, icon: '', at: 0 };

  async function fetchLive() {
    const [srv, q] = await Promise.allSettled([
      getJSON('https://api.mcsrvstat.us/3/2b2t.org'),
      getJSON('https://api.2b2t.vc/queue'),
    ]);
    liveState.online = srv.status === 'fulfilled' && srv.value && srv.value.online && srv.value.players ? srv.value.players.online : null;
    const icon = srv.status === 'fulfilled' && srv.value && srv.value.icon;
    if (typeof icon === 'string' && icon.length < 200000 && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(icon)) liveState.icon = icon;
    liveState.queue = q.status === 'fulfilled' && q.value && typeof q.value.regular === 'number' ? q.value.regular + (q.value.prio || 0) : null;
    liveState.at = Date.now();
    paintLive();
    return liveState;
  }

  function tween(el, to) {
    const from = Number(el.dataset.v || 0);
    el.dataset.v = String(to);
    if (reduceMotion || from === to) { el.textContent = fmtN(to); return; }
    const t0 = performance.now();
    const dur = from ? 900 : 1600;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = fmtN(from + (to - from) * (1 - Math.pow(1 - k, 4)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  const live = $('#live');
  function paintLive() {
    if (!live) return;
    let any = false;
    ['online', 'queue'].forEach((key) => {
      const el = $(`[data-live="${key}"]`, live);
      const val = liveState[key];
      if (val === null) { el.textContent = '–'; el.dataset.v = ''; return; }
      any = true;
      tween(el, val);
    });
    live.classList.toggle('is-live', any);
    const pic = $('.server-icon img', live);
    if (pic && liveState.icon && pic.getAttribute('src') !== liveState.icon) {
      pic.src = liveState.icon;
      pic.hidden = false;
      pic.parentNode.classList.add('has-img');
    }
  }

  if (live) {
    let timer = 0;
    const start = () => {
      if (!timer) {
        if (Date.now() - liveState.at > 55000) fetchLive();
        timer = setInterval(() => { if (!document.hidden) fetchLive(); }, 60000);
      }
    };
    const stop = () => { clearInterval(timer); timer = 0; };
    new IntersectionObserver(([en]) => (en.isIntersecting ? start() : stop()), { rootMargin: '200px 0px' }).observe(live);
  }

  /* ------------------------------- listening to and playing (Lanyard, ListenBrainz) */

  // Lanyard (free) mirrors a Discord presence over a WebSocket: the Spotify song and the game,
  // the moment they change. ListenBrainz (free) keeps Spotify history, for "Last played".
  // Set data-discord on .now to a Discord user ID, and data-listenbrainz on #np to a username.
  // French is longer, so it gets the short form ("il y a 7 h") to keep the card's top line on one line.
  const rtf = new Intl.RelativeTimeFormat(L('en', 'fr'), { numeric: 'auto', style: L('long', 'short') });
  const ago = (sec) => {
    const min = (Date.now() / 1000 - sec) / 60;
    if (min < 1) return L('just now', '\u00e0 l\u2019instant');
    if (min < 60) return rtf.format(-Math.round(min), 'minute');
    if (min < 60 * 24) return rtf.format(-Math.round(min / 60), 'hour');
    const days = min / 1440;
    if (days < 30) return rtf.format(-Math.round(days), 'day');
    if (days < 365) return rtf.format(-Math.round(days / 30.44), 'month');
    return rtf.format(-Math.round(days / 365.25), 'year');
  };

  // Fade the old row out and the new one in, unless it's the first paint.
  const swap = (el, first, apply) => {
    if (first || reduceMotion) { apply(); el.classList.remove('is-loading', 'is-swapping'); return; }
    el.classList.add('is-swapping');
    setTimeout(() => { apply(); el.classList.remove('is-loading', 'is-swapping'); }, 380);
  };

  // Calls onPresence with each presence; with null if Lanyard has been unreachable for a minute.
  function lanyard(id, onPresence) {
    let ws = null;
    let beat = 0;
    let lost = 0;
    let wait = 2000;
    const open = () => {
      try { ws = new WebSocket('wss://api.lanyard.rest/socket'); } catch (e) { return; }
      ws.onmessage = (m) => {
        let e;
        try { e = JSON.parse(m.data); } catch (err) { return; }
        if (e.op === 1) {
          clearInterval(beat);
          beat = setInterval(() => { if (ws.readyState === 1) ws.send('{"op":3}'); }, (e.d && e.d.heartbeat_interval) || 30000);
          ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: id } }));
        } else if (e.op === 0 && (e.t === 'INIT_STATE' || e.t === 'PRESENCE_UPDATE') && e.d && e.d.discord_user) {
          clearTimeout(lost); lost = 0; wait = 2000;
          onPresence(e.d);
        }
      };
      ws.onclose = (e) => {
        clearInterval(beat);
        if (!lost) lost = setTimeout(() => onPresence(null), 60000);
        // 4000+ means Lanyard refused (for example the ID isn't in its server yet): try again much later.
        setTimeout(open, e.code >= 4000 ? 300000 : wait);
        wait = Math.min(wait * 2, 60000);
      };
    };
    open();
  }

  const nowList = $('.now');
  const discordId = nowList && /^\d{15,21}$/.test((nowList.dataset.discord || '').trim()) ? nowList.dataset.discord.trim() : '';
  const np = $('#np');
  const gameEl = $('#game');
  const music = np ? musicRow(np, (np.dataset.listenbrainz || '').trim()) : null;
  const game = gameEl && discordId ? gameRow(gameEl) : null;
  const signEl = $('#presence');
  const sign = signEl && discordId ? statusSign(signEl) : null;
  if (gameEl && !game) gameEl.remove();
  if (discordId && (music || game || sign)) {
    let started = false;
    new IntersectionObserver(([en]) => {
      if (!en.isIntersecting || started) return;
      started = true;
      lanyard(discordId, (p) => { if (music) music.fromDiscord(p); if (game) game(p); if (sign) sign(p); });
    }, { rootMargin: '400px 0px' }).observe(nowList);
  }

  function musicRow(el, user) {
    const api = user ? `https://api.listenbrainz.org/1/user/${encodeURIComponent(user)}` : '';
    if (!api && !discordId) { el.remove(); return null; }
    const label = $('.np-label', el);
    const when = $('.np-when', el);
    const link = $('.np-track', el);
    const img = $('.np-art img', el);
    const title = $('.np-title', el);
    const artist = $('.np-artist', el);
    const arts = new Map();
    let shown = '';
    let playedAt = 0;
    let playing = false;
    let discord = null; // latest Discord presence, null while unknown
    let ended = null;   // the last song Discord showed, kept once it stops, until ListenBrainz has something newer
    let seq = 0;

    const paintWhen = () => { when.textContent = !playing && playedAt ? ago(playedAt) : ''; };

    const fromSpotify = (s) => ({
      name: s.song || '',
      by: (s.artist || '').split('; ').join(', '),
      url: /^[A-Za-z0-9]{22}$/.test(s.track_id || '') ? `https://open.spotify.com/track/${s.track_id}` : '',
      art: /^https:\/\/i\.scdn\.co\/image\/[A-Za-z0-9]+$/.test(s.album_art_url || '') ? s.album_art_url : '',
    });
    const fromListen = (l, live) => {
      const meta = l.track_metadata || {};
      const info = meta.additional_info || {};
      const url = [info.spotify_id, info.origin_url].find((u) => /^https:\/\/open\.spotify\.com\/track\//.test(u || '')) || '';
      return { name: meta.track_name || '', by: meta.artist_name || '', url, meta, playing: live, at: (!live && l.listened_at) || 0 };
    };

    // ListenBrainz: playing now (only when Discord can't say), else the last song played.
    async function fromListenBrainz(askLive) {
      if (!api) return null;
      if (askLive) {
        const now = await getJSON(`${api}/playing-now`);
        const live = now.payload && now.payload.listens && now.payload.listens[0];
        if (live) return fromListen(live, true);
      }
      const recent = await getJSON(`${api}/listens?count=1`);
      const last = recent.payload && recent.payload.listens && recent.payload.listens[0];
      return last ? fromListen(last, false) : null;
    }

    // Cover art: Spotify's own picture when the song came from Spotify, else the Cover Art Archive.
    async function coverFor(meta, spotifyUrl) {
      if (spotifyUrl) {
        if (!arts.has(spotifyUrl)) {
          arts.set(spotifyUrl, getJSON(`https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`)
            .then((d) => d.thumbnail_url || '').catch(() => ''));
        }
        const art = await arts.get(spotifyUrl);
        if (art) return art;
      }
      const m = meta && meta.mbid_mapping;
      return m && m.caa_release_mbid && m.caa_id ? `https://coverartarchive.org/release/${m.caa_release_mbid}/${m.caa_id}-250.jpg` : '';
    }

    async function pick() {
      const s = discord && discord.listening_to_spotify && discord.spotify;
      if (s) {
        const t = fromSpotify(s);
        ended = { ...t, playing: false, at: 0 };
        return { ...t, playing: true };
      }
      if (ended && !ended.at) ended.at = Date.now() / 1000;
      // While you're online on Discord it knows nothing is playing; otherwise ListenBrainz may.
      let lb = null;
      try { lb = await fromListenBrainz(!discord || discord.discord_status === 'offline'); } catch (e) { lb = null; }
      if (ended && (!lb || (!lb.playing && lb.at < ended.at && `${lb.by}\n${lb.name}` !== `${ended.by}\n${ended.name}`))) return ended;
      if (lb && ended && !lb.playing && lb.at >= ended.at) ended = null;
      return lb;
    }

    async function update() {
      const mine = ++seq;
      const t = await pick();
      if (mine !== seq) return;
      if (!t) { if (!shown) el.hidden = true; return; }
      el.hidden = false;
      playing = t.playing;
      playedAt = t.at;
      el.classList.toggle('is-playing', playing);
      label.textContent = playing ? L('Listening to', 'En écoute') : L('Last played', 'Dernière écoute');
      paintWhen();

      const id = `${t.by}\n${t.name}`;
      if (id === shown) return;
      const first = !shown;
      shown = id;
      const art = t.art !== undefined ? t.art : await coverFor(t.meta, t.url);
      if (shown !== id) return;
      swap(el, first, () => {
        title.textContent = t.name;
        artist.textContent = t.by;
        link.href = t.url || `https://open.spotify.com/search/${encodeURIComponent(`${t.name} ${t.by}`)}`;
        link.setAttribute('aria-label', L(`${t.name} by ${t.by}, on Spotify`, `${t.name} de ${t.by}, sur Spotify`));
        el.classList.toggle('no-art', !art);
        if (art) img.src = art; else img.removeAttribute('src');
      });
    }

    img.addEventListener('error', () => { el.classList.add('no-art'); });
    if (api) update(); else el.hidden = true;
    let timer = 0;
    const live = () => discord && discord.listening_to_spotify;
    const start = () => {
      if (timer) return;
      timer = setInterval(() => { if (!document.hidden && !live() && api) update(); paintWhen(); }, 30000);
    };
    const stop = () => { clearInterval(timer); timer = 0; };
    new IntersectionObserver(([en]) => {
      if (en.isIntersecting) { if (!live() && api) update(); start(); } else stop();
    }, { rootMargin: '200px 0px' }).observe(el);

    return { fromDiscord(p) { discord = p; update(); } };
  }

  // One line at the top of the "right now" card, with Discord's own status icons. Hidden while Lanyard can't be reached.
  function statusSign(el) {
    const text = $('.now-status-text', el);
    // Discord's own names for each status, in English and in French.
    const WORDS = FR
      ? { online: 'En ligne', idle: 'Inactif', dnd: 'Ne pas déranger', offline: 'Hors ligne' }
      : { online: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', offline: 'Offline' };
    return (p) => {
      const st = p && WORDS[p.discord_status] ? p.discord_status : '';
      el.hidden = !st;
      if (!st) return;
      el.dataset.st = st;
      text.textContent = WORDS[st];
    };
  }

  function gameRow(el) {
    const label = $('.np-label', el);
    const when = $('.np-when', el);
    const img = $('.np-art img', el);
    const title = $('.np-title', el);
    let shown = '';
    let since = 0; // ms, while playing
    let endAt = 0; // ms, for the last game

    const forHow = (ms) => {
      const m = Math.max(1, Math.round(ms / 60000));
      if (FR) return m < 60 ? `depuis ${m}${NB}min` : `depuis ${Math.floor(m / 60)}${NB}h${m % 60 ? ` ${m % 60}${NB}min` : ''}`;
      return m < 60 ? `for ${m} min` : `for ${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`;
    };
    const paint = () => { when.textContent = since ? forHow(Date.now() - since) : endAt ? ago(endAt / 1000) : ''; };

    // Game pictures come from Discord's CDN; the field is set by the game, so only accept those two hosts.
    const iconOf = (a) => {
      const pic = (a.assets && a.assets.large_image) || '';
      if (pic.startsWith('mp:')) {
        try {
          const u = new URL(`https://media.discordapp.net/${pic.slice(3)}`);
          return u.hostname === 'media.discordapp.net' ? u.href : '';
        } catch (e) { return ''; }
      }
      return /^\d+$/.test(pic) && /^\d+$/.test(a.application_id || '') ? `https://cdn.discordapp.com/app-assets/${a.application_id}/${pic}.png` : '';
    };
    const safeIcon = (u) => (/^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\/[^\s"'<>]+$/.test(u || '') ? u : '');

    // Most games don't send a picture. Discord still knows each game's icon, so ask it, once per game.
    const appIcons = new Map();
    const appIcon = (id) => {
      if (!/^\d{15,21}$/.test(id || '')) return Promise.resolve('');
      if (!appIcons.has(id)) {
        appIcons.set(id, getJSON(`https://discord.com/api/v10/applications/${id}/rpc`)
          .then((d) => (d && /^[a-f0-9]{32}$/.test(d.icon || '') ? `https://cdn.discordapp.com/app-icons/${id}/${d.icon}.png?size=128` : ''))
          .catch(() => ''));
      }
      return appIcons.get(id);
    };
    let seq = 0;

    img.addEventListener('error', () => { el.classList.add('no-art'); });
    setInterval(paint, 30000);

    return async (p) => {
      const mine = ++seq;
      if (!p) { el.hidden = true; shown = ''; return; }
      const g = (p.activities || []).find((a) => a.type === 0 && a.name);
      const kv = p.kv || {};
      let name = '';
      let icon = '';
      if (g) {
        name = g.name; icon = iconOf(g);
        since = (g.timestamps && Number(g.timestamps.start)) || Date.now(); endAt = 0;
      } else if (kv.last_game && Number(kv.last_game_end) > 0) {
        name = kv.last_game; icon = safeIcon(kv.last_game_icon);
        since = 0; endAt = Number(kv.last_game_end);
      }
      if (!name) { el.hidden = true; shown = ''; return; }
      if (g && !icon) icon = await appIcon(g.application_id);
      if (mine !== seq) return;
      const first = el.hidden || !shown;
      el.hidden = false;
      el.classList.toggle('is-playing', !!g);
      label.textContent = g ? L('Playing', 'En jeu') : L('Last game', 'Dernier jeu');
      paint();
      const id = `${name}\n${icon}`;
      if (id === shown) return;
      shown = id;
      swap(el, first, () => {
        title.textContent = name;
        el.classList.toggle('no-art', !icon);
        if (icon) img.src = icon; else img.removeAttribute('src');
      });
    };
  }

  /* ---------------------------------------------------------- accounts */

  const wavedAt = new Set();
  window.addEventListener('skin:waved', (e) => {
    wavedAt.add(e.detail);
    if (wavedAt.size >= $$('[data-account]').length) found('wave');
  });

  window.addEventListener('skin:dizzy', (e) => {
    const card = $$('[data-account]').find((el) => el.dataset.account === e.detail);
    if (card) { card.classList.add('is-dizzy'); setTimeout(() => card.classList.remove('is-dizzy'), 4000); }
    found('dizzy');
  });

  $$('[data-copy]').forEach((b) => {
    b.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(b.dataset.copy); ok = true; } catch (e) { ok = false; }
      const text = $('span', b) || b;
      text.textContent = ok ? L('Copied', 'Copié') : L('Copy failed', 'Échec de la copie');
      b.classList.toggle('is-done', ok);
      clearTimeout(b._t);
      b._t = setTimeout(() => { text.textContent = L('Copy name', 'Copier le pseudo'); b.classList.remove('is-done'); }, 1600);
    });
  });

  /* ------------------------------------------------------- FR / EN */

  // Remember the choice (the French page sends people who chose English to /en/),
  // and open the other language at the section that's on screen now.
  $$('[data-lang]').forEach((a) => {
    a.addEventListener('click', () => {
      try { localStorage.setItem('lang', a.dataset.lang); } catch (e) { /* private mode */ }
      const here = $$('main > section[id], footer [id="bugs"]').filter((s) => s.getBoundingClientRect().top <= innerHeight * 0.4).pop();
      a.href = a.getAttribute('href').split('#')[0] + (here && here.id !== 'top' ? `#${here.id}` : '');
    });
  });

  /* -------------------------------------------------------------- chat */

  const chat = $('#chat');
  const chatLog = $('#chatLog');
  const chatForm = $('#chatForm');
  const chatInput = $('#chatInput');
  const chatOpenBtn = $('#chatOpen');

  if (chat && chatLog && chatForm && chatInput) {
    if (chatOpenBtn && !finePointer) chatOpenBtn.textContent = L('Open chat', 'Ouvrir le chat');
    const sent = [];
    let back = -1;
    let typed = '';
    let open = false;

    const say = (parts, cls) => {
      const li = document.createElement('li');
      (Array.isArray(parts) ? parts : [[parts, cls]]).forEach(([text, c]) => {
        const s = document.createElement('span');
        if (c) s.className = c;
        s.textContent = text;
        li.appendChild(s);
      });
      chatLog.appendChild(li);
      while (chatLog.children.length > 10) chatLog.firstElementChild.remove();
      setTimeout(() => li.classList.add('is-old'), 10000);
    };

    const openChat = (prefill) => {
      open = true;
      chat.classList.add('is-open');
      chatInput.value = prefill || '';
      back = -1;
      chatInput.focus({ preventScroll: true });
      if (!chatLog.children.length) say(L('Type /help for commands.', 'Tape /help pour voir les commandes.'), 'c-muted');
    };
    const closeChat = () => {
      open = false;
      chat.classList.remove('is-open');
      chatInput.value = '';
      chatInput.blur();
    };
    chatInput.addEventListener('focus', () => { if (!open) { open = true; chat.classList.add('is-open'); } });

    // Lower case, no accents, no "the", "le", "la", "les" or "l'" in front.
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|le|la|les|l) /, '');
    const go = (el, block = 'start') => { if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block }); };
    const SECTIONS = {
      spawn: '#top', top: '#top', home: '#top', about: '#about', longevity: '#longevity',
      atlas: '#atlas', map: '#atlas', provincia: '#provincia', rome: '#provincia', '2b2t': '#live', accounts: '#accounts', skins: '#accounts',
      accueil: '#top', 'a propos': '#about', carte: '#atlas', comptes: '#accounts',
    };
    const findPlace = (q) => {
      const n = norm(q);
      if (!n) return -1;
      const names = PLACES.map(([name]) => norm(name));
      let i = names.indexOf(n);
      if (i < 0) i = names.findIndex((x) => x.startsWith(n));
      if (i < 0) i = names.findIndex((x) => x.includes(n));
      return i;
    };
    const accounts = $$('[data-account]').map((el) => el.dataset.account);

    const commands = {
      help() {
        say([[L('Commands', 'Commandes'), 'c-name']]);
        say(L('/time set day  or  /time set night', '/time set day  ou  /time set night'));
        say(L('/tp <place>      try /tp harbour', '/tp <lieu>       essaie /tp port'));
        say(L('/wave [account]  try /wave luna', '/wave [compte]   essaie /wave luna'));
        say(L('/queue           2b2t, right now', '/queue           2b2t en ce moment'));
        say(L('/bugs            how many you\u2019ve found', '/bugs            combien tu en as trouvé'));
      },
      time(args) {
        if (args[0] !== 'set' || !args[1]) { say(L('Usage: /time set day | night', `Utilisation${NB}: /time set day | night`), 'c-err'); return; }
        const a = args[1];
        let mode = null;
        if (a === 'day' || a === 'noon' || a === 'jour') mode = 'day';
        else if (a === 'night' || a === 'midnight' || a === 'nuit') mode = 'night';
        else if (/^\d+$/.test(a)) { const t = Number(a) % 24000; mode = t >= 13000 && t < 23000 ? 'night' : 'day'; }
        if (!mode) { say(L(`That isn't a time: ${a}`, `Ce n\u2019est pas une heure${NB}: ${a}`), 'c-err'); return; }
        setMode(mode);
        say(L(`Set the time to ${a}`, `Heure réglée sur ${a}`), 'c-muted');
      },
      tp(args) {
        const q = args.join(' ');
        if (!q) { say(L('Usage: /tp <place>. Try harbour, isle of time, ark or provincia.', `Utilisation${NB}: /tp <lieu>. Essaie port, île du temps, arche ou provincia.`), 'c-err'); return; }
        const key = norm(q);
        if (SECTIONS[key]) { go($(SECTIONS[key])); say(L(`Teleported to ${key}`, `Téléportation vers ${key}`), 'c-muted'); return; }
        if (/^~?0 (~?0 )?~?0$/.test(key) || key === '0 0') {
          go(map, 'center');
          setTimeout(() => { if (atlasFocus) atlasFocus(0); }, reduceMotion ? 0 : 750);
          say(L('Teleported to 0, 0: the Core, under the Tree of Life', `Téléportation en 0, 0${NB}: le Noyau, sous l\u2019Arbre de Vie`), 'c-muted');
          found('origin');
          return;
        }
        const i = findPlace(q);
        if (i < 0 || !map) { say(L(`There's nowhere called "${q}". Try /tp harbour`, `Aucun lieu ne s\u2019appelle «${NB}${q}${NB}». Essaie /tp port`), 'c-err'); return; }
        const [name, sx, sz] = PLACES[i];
        go(map, 'center');
        setTimeout(() => { if (atlasFocus) atlasFocus(i); }, reduceMotion ? 0 : 750);
        say(`${L('Teleported to', 'Téléportation vers')} ${name} (X ${num(sx - CX)}, Z ${num(sz - CZ)})`, 'c-muted');
      },
      wave(args) {
        const q = (args[0] || '').toLowerCase();
        const who = q ? accounts.find((a) => a.toLowerCase().startsWith(q)) || accounts.find((a) => a.toLowerCase().includes(q)) : '';
        if (q && !who) { say(L(`No account called "${args[0]}". Try ${accounts.join(', ')}`, `Aucun compte ne s\u2019appelle «${NB}${args[0]}${NB}». Essaie ${accounts.join(', ')}`), 'c-err'); return; }
        const target = who ? $(`[data-account="${who}"]`) : $('#accounts .skins');
        go(target, 'center');
        setTimeout(() => window.dispatchEvent(new CustomEvent('skin:wave', { detail: who || '' })), reduceMotion ? 0 : 800);
        say(who ? L(`${who} waves`, `${who} fait coucou`) : L('Everyone waves', 'Tout le monde fait coucou'), 'c-muted');
      },
      queue() {
        fetchLive().then((s) => {
          if (s.queue === null && s.online === null) { say(L("Couldn't reach 2b2t right now.", 'Impossible de joindre 2b2t pour le moment.'), 'c-err'); return; }
          const parts = [];
          if (s.online !== null) parts.push(L(`${fmtN(s.online)} online`, `${fmtN(s.online)} en ligne`));
          if (s.queue !== null) parts.push(L(`${fmtN(s.queue)} in the queue`, `${fmtN(s.queue)} dans la file d\u2019attente`));
          say(`2b2t${L('', NB)}: ${parts.join(', ')}.`);
        });
      },
      seed() { say(L('Nice try.', 'Bien essayé.'), 'c-muted'); found('seed'); },
      bugs() {
        say(L(`${foundCount()}/${BUGS.length} bugs found.`, `${foundCount()}/${BUGS.length} bugs trouvés.`), 'c-muted');
        const list = $('#bugs');
        if (list) list.open = true;
        go(list, 'center');
      },
    };
    commands.teleport = commands.tp;
    commands.skin = commands.wave;
    commands['?'] = commands.help;

    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = chatInput.value.trim().slice(0, 200);
      closeChat();
      if (!text) return;
      sent.unshift(text);
      if (text[0] === '/') {
        const [cmd, ...args] = text.slice(1).split(/\s+/);
        const fn = Object.prototype.hasOwnProperty.call(commands, cmd.toLowerCase()) ? commands[cmd.toLowerCase()] : null;
        if (fn) fn(args.map((a) => a.toLowerCase()));
        else say(L(`Unknown command: /${cmd}. Try /help`, `Commande inconnue${NB}: /${cmd}. Essaie /help`), 'c-err');
      } else {
        say([[L('<you> ', '<toi> '), 'c-name'], [text]]);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (open || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (/^[a-z]$/i.test(e.key)) {
        typed = (typed + e.key.toLowerCase()).slice(-8);
        if (/luca$|luna$/.test(typed)) { setMode(typed.endsWith('luna') ? 'night' : 'day'); found('name'); typed = ''; }
      }
      if (e.key === 't' || e.key === 'T' || e.key === '/') { e.preventDefault(); openChat(e.key === '/' ? '/' : ''); }
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeChat(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (back < sent.length - 1) chatInput.value = sent[++back]; }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (back > 0) chatInput.value = sent[--back]; else { back = -1; chatInput.value = ''; } }
    });
    chatInput.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== chatInput) closeChat(); }, 150));
    if (chatOpenBtn) chatOpenBtn.addEventListener('click', () => openChat(''));
  }

  /* -------------------------------------------------------------- bugs */

  // Eight hidden things. Found ones are kept in this browser only (localStorage).
  const BUGS = FR ? [
    ['crawler', `Attrapé${NNB}!`, 'Quelque chose n\u2019arrête pas de traverser la page.'],
    ['wave', `Coucou${NNB}!`, 'Fais faire coucou à mes trois comptes.'],
    ['name', 'Tu connais mon nom', 'Tape mon nom sur ton clavier, en dehors du chat.'],
    ['seed', 'Bien essayé', 'Demande au chat un truc que je ne partagerai pas.'],
    ['origin', 'Spawn', 'Trouve le 0, 0 sur la carte.'],
    ['dizzy', 'Le tournis', 'Fais tourner un de mes comptes très vite.'],
    ['flip', `Jour ou nuit${NNB}?`, 'Jour, nuit, jour, nuit, jour, nuit\u2026'],
    ['console', 'Dans les coulisses', 'Regarde dans la console de ton navigateur.'],
  ] : [
    ['crawler', 'Caught one', 'Something keeps walking across the page.'],
    ['wave', 'Hello!', 'Get all three of my accounts to wave.'],
    ['name', 'You know my name', 'Type my name on your keyboard, outside the chat.'],
    ['seed', 'Nice try', 'Ask the chat for something I won\u2019t share.'],
    ['origin', 'Spawn', 'Find 0, 0 on the map.'],
    ['dizzy', 'Dizzy', 'Spin one of my accounts really fast.'],
    ['flip', 'Can\u2019t decide', 'Day, night, day, night, day, night\u2026'],
    ['console', 'Poking around', 'Look in your browser\u2019s console.'],
  ];
  const BUG_SVG = '<svg viewBox="0 0 13 12" aria-hidden="true"><path d="M3 0h1v1H3zM9 0h1v1H9zM4 1h1v1H4zM8 1h1v1H8zM5 2h3v1H5zM4 3h5v1H4zM3 4h7v1H3zM2 5h4v5H2zM7 5h4v5H7zM3 10h3v1H3zM7 10h3v1H7zM4 11h2v1H4zM7 11h2v1H7zM1 5h1v1H1zM11 5h1v1h-1zM1 7h1v1H1zM11 7h1v1h-1zM1 9h1v1H1zM11 9h1v1h-1zM0 4h1v1H0zM12 4h1v1h-1zM0 10h1v1H0zM12 10h1v1h-1z"/></svg>';
  let foundBugs = [];
  try { foundBugs = JSON.parse(localStorage.getItem('bugs') || '[]').filter((id) => BUGS.some(([b]) => b === id)); } catch (e) { foundBugs = []; }
  const foundCount = () => foundBugs.length;
  const bugGrid = $('#bugGrid');
  const forget = $('#bugForget');

  function paintBugs(fresh) {
    $$('[data-bug-count]').forEach((el) => { el.textContent = `${foundBugs.length}/${BUGS.length}`; });
    if (forget) forget.hidden = !foundBugs.length;
    if (!bugGrid) return;
    bugGrid.innerHTML = '';
    BUGS.forEach(([id, name, hint]) => {
      const got = foundBugs.includes(id);
      const li = document.createElement('li');
      li.className = `bug${got ? ' is-found' : ''}${id === fresh ? ' is-new' : ''}`;
      li.innerHTML = BUG_SVG;
      const n = document.createElement('span');
      n.className = 'bug-name';
      n.textContent = got ? name : '???';
      const h = document.createElement('span');
      h.className = 'bug-hint';
      h.textContent = hint;
      li.append(n, h);
      bugGrid.appendChild(li);
    });
  }

  const toasts = [];
  let toastEl = null;
  function toast(title, line) {
    toasts.push([title, line]);
    if (toasts.length === 1) nextToast();
  }
  function nextToast() {
    if (!toasts.length) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.innerHTML = `${BUG_SVG}<b></b><span></span>`;
      document.body.appendChild(toastEl);
    }
    const [title, line] = toasts[0];
    $('b', toastEl).textContent = title;
    $('span', toastEl).textContent = line;
    requestAnimationFrame(() => toastEl.classList.add('is-on'));
    setTimeout(() => {
      toastEl.classList.remove('is-on');
      setTimeout(() => { toasts.shift(); nextToast(); }, 600);
    }, 3600);
  }

  function found(id) {
    if (foundBugs.includes(id)) return;
    const bug = BUGS.find(([b]) => b === id);
    if (!bug) return;
    foundBugs.push(id);
    try { localStorage.setItem('bugs', JSON.stringify(foundBugs)); } catch (e) { /* private mode */ }
    paintBugs(id);
    toast(L(`Bug found: ${bug[1]}`, `Bug trouvé${NB}: ${bug[1]}`), foundBugs.length === BUGS.length
      ? L(`You found all ${BUGS.length}!`, `Tu les as tous trouvés${NNB}!`)
      : L(`${foundBugs.length} of ${BUGS.length}`, `${foundBugs.length} sur ${BUGS.length}`));
  }

  if (forget) {
    let armed = 0;
    forget.addEventListener('click', () => {
      if (!armed) {
        forget.textContent = L('Sure? Click again', `Vraiment${NNB}? Clique encore`);
        armed = setTimeout(() => { armed = 0; forget.textContent = L('Forget the bugs I found', 'Oublier les bugs trouvés'); }, 3000);
        return;
      }
      clearTimeout(armed); armed = 0;
      forget.textContent = L('Forget the bugs I found', 'Oublier les bugs trouvés');
      foundBugs = [];
      try { localStorage.removeItem('bugs'); } catch (e) { /* private mode */ }
      paintBugs();
    });
  }
  paintBugs();

  // A little bug that walks across the screen now and then. Catch it.
  (function crawler() {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'crawler';
    el.hidden = true;
    el.setAttribute('aria-label', L('A bug. Catch it!', `Un bug. Attrape-le${NNB}!`));
    el.innerHTML = BUG_SVG;
    document.body.appendChild(el);
    let raf = 0, busy = false, walk = 0;

    const later = (first) => {
      const s = foundBugs.includes('crawler') ? [120, 240] : first ? [14, 24] : [45, 90];
      setTimeout(run, (s[0] + Math.random() * (s[1] - s[0])) * 1000);
    };
    const place = (x, y, deg) => { el.style.transform = `translate(${x}px, ${y}px) rotate(${deg}deg)`; };

    function run() {
      if (document.hidden || busy) { later(); return; }
      busy = true;
      const id = ++walk;
      const W = window.innerWidth, H = window.innerHeight;
      el.classList.remove('is-caught');
      el.hidden = false;
      if (reduceMotion) {
        place(40 + Math.random() * (W - 80), H * (0.3 + Math.random() * 0.5), Math.random() * 360);
        setTimeout(() => done(id), 10000);
        return;
      }
      el.classList.add('is-walking');
      const ltr = Math.random() < 0.5;
      const x0 = ltr ? -30 : W + 30, x1 = ltr ? W + 30 : -30;
      const y0 = H * (0.25 + Math.random() * 0.5), y1 = H * (0.25 + Math.random() * 0.5);
      const wig = 18 + Math.random() * 22, waves = 2 + Math.random() * 3;
      const dur = (Math.abs(x1 - x0) / (90 + Math.random() * 50)) * 1000;
      const stopAt = 0.3 + Math.random() * 0.4;
      let t = 0, last = performance.now(), paused = 0;
      const pos = (k) => {
        const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI * 2 * waves) * wig;
        return [x, y];
      };
      const step = (now) => {
        const dt = Math.min(64, now - last);
        last = now;
        if (t >= stopAt && paused < 1400) { paused += dt; el.classList.remove('is-walking'); }
        else { t += dt / dur; el.classList.add('is-walking'); }
        if (t >= 1) { done(id); return; }
        const [x, y] = pos(t), [nx, ny] = pos(Math.min(1, t + 0.004));
        place(x, y, Math.atan2(ny - y, nx - x) * 180 / Math.PI + 90);
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    // Ends walk number id, once: a late timer from an earlier walk does nothing.
    function done(id) {
      if (id !== walk || !busy) return;
      cancelAnimationFrame(raf);
      el.hidden = true;
      el.classList.remove('is-walking');
      busy = false;
      later();
    }
    el.addEventListener('click', () => {
      cancelAnimationFrame(raf);
      el.classList.remove('is-walking');
      el.classList.add('is-caught');
      found('crawler');
      const id = walk;
      setTimeout(() => done(id), 650);
    });
    later(true);
  })();

  // For anyone who opens the developer console.
  window.hunt = () => { found('console'); return L('Got it. That one counts.', 'Trouvé. Celui-là compte.'); };
  console.log(L('%cHi! Type hunt() and press Enter.', `%cSalut${NNB}! Tape hunt() puis appuie sur Entrée.`), 'font: 600 14px monospace; color: #2b4fb3');

  /* -------------------------------------------------------------- misc */

  // Always show the newest version: see sw.js.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => { /* the site works without it */ });
    });
  }

  const yr = $('#year');
  if (yr) yr.textContent = String(new Date().getFullYear());

  initHeroGL();
})();
