/* lucaluna.xyz */
(() => {
  'use strict';

  const root = document.documentElement;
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

  function setMode(mode) {
    if (mode === getMode()) return;
    root.dataset.mode = mode;
    try { localStorage.setItem('mode', mode); } catch (e) { /* private mode */ }
    syncSwitch();
    if (mode === 'night') loadNight();
    modeListeners.forEach((fn) => fn(mode));
  }

  function syncSwitch() {
    const night = getMode() === 'night';
    switchBtn.setAttribute('aria-pressed', String(night));
    switchBtn.setAttribute('aria-label', night ? 'Switch to day' : 'Switch to night');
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
      d.src = which === 'p' ? 'assets/img/hero-p-depth.webp' : 'assets/img/hero-depth.webp';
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

  /* ---------------------------------------------------------- reveals */

  const counters = new WeakSet();
  function countUp(el) {
    if (counters.has(el)) return;
    counters.add(el);
    const target = Number(el.dataset.count);
    const fmt = (n) => Math.round(n).toLocaleString('en-US');
    if (reduceMotion) { el.textContent = fmt(target); return; }
    const dur = 1800 + Math.min(900, Math.log10(target + 1) * 150);
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      el.textContent = fmt(target * (1 - Math.pow(2, -10 * t)) / (1 - Math.pow(2, -10)));
      if (t < 1) requestAnimationFrame(step); else el.textContent = fmt(target);
    };
    requestAnimationFrame(step);
  }

  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      $$('[data-count]', en.target).forEach(countUp);
      if (en.target.matches('[data-count]')) countUp(en.target);
      revealIO.unobserve(en.target);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
  $$('.reveal').forEach((el) => revealIO.observe(el));

  /* ------------------------------------------------------------- atlas */

  // Centres in schematic blocks (2266 x 2305); in-game X/Z are counted from the Core.
  const PLACES = [
    ['The Tree of Life', 1303, 1138],
    ['Cathedral', 1201, 1530],
    ['Market Square', 998, 1448],
    ['The Harbour', 1634, 878],
    ['Lantern Keeper', 1911, 848],
    ['Isle of Time', 1824, 378],
    ['Bridge of Worlds', 1662, 1818],
    ['Ark of Life', 2074, 1818],
    ['Sky Kingdom', 1426, 2016],
    ['Citadel', 1092, 1992],
    ['Kingdom of the Crag', 587, 1986],
    ['Observatory', 294, 1798],
    ['Great Vault', 504, 1618],
    ['Moon Shrine', 512, 1138],
    ['Colosseum', 544, 585],
    ['Heart of the World', 400, 360],
    ['Equilibrium Gardens', 802, 506],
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
        xy.textContent = `X ${num(Math.round(fx * SW - CX))} · Z ${num(Math.round(fy * SL - CZ))}`;
        xy.classList.add('is-on');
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
  const ageEl = $('[data-age]');
  if (ageEl) ageEl.textContent = `${now.getFullYear() - 2010 - (now.getMonth() < 11 ? 1 : 0)} years`;

  /* ------------------------------------------------------- 2b2t, live */

  const fmtN = (n) => Math.round(n).toLocaleString('en-US');
  const getJSON = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  const liveState = { online: null, queue: null, at: 0 };

  async function fetchLive() {
    const [srv, q] = await Promise.allSettled([
      getJSON('https://api.mcsrvstat.us/3/2b2t.org'),
      getJSON('https://api.2b2t.vc/queue'),
    ]);
    liveState.online = srv.status === 'fulfilled' && srv.value && srv.value.online && srv.value.players ? srv.value.players.online : null;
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

  /* --------------------------------- listening to (Spotify, via ListenBrainz) */

  // Spotify only tells signed-in apps what you're playing. ListenBrainz (free) records it from
  // Spotify and has a public API, so the page asks ListenBrainz. Set data-listenbrainz on #np.
  const np = $('#np');
  if (np) {
    const user = (np.dataset.listenbrainz || '').trim();
    if (!user) np.remove();
    else nowPlaying(np, user);
  }

  function nowPlaying(el, user) {
    const api = `https://api.listenbrainz.org/1/user/${encodeURIComponent(user)}`;
    const label = $('.np-label', el);
    const when = $('.np-when', el);
    const link = $('.np-track', el);
    const img = $('.np-art img', el);
    const title = $('.np-title', el);
    const artist = $('.np-artist', el);
    const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    const arts = new Map();
    let shown = '';
    let playedAt = 0;
    let playing = false;

    const ago = (ts) => {
      const min = (Date.now() / 1000 - ts) / 60;
      if (min < 1) return 'just now';
      if (min < 60) return rtf.format(-Math.round(min), 'minute');
      if (min < 60 * 24) return rtf.format(-Math.round(min / 60), 'hour');
      const days = min / 1440;
      if (days < 30) return rtf.format(-Math.round(days), 'day');
      if (days < 365) return rtf.format(-Math.round(days / 30.44), 'month');
      return rtf.format(-Math.round(days / 365.25), 'year');
    };
    const paintWhen = () => { when.textContent = !playing && playedAt ? ago(playedAt) : ''; };

    // Playing right now if there is one, otherwise the last song played.
    async function latest() {
      const now = await getJSON(`${api}/playing-now`);
      const live = now.payload && now.payload.listens && now.payload.listens[0];
      if (live) return { listen: live, playing: true };
      const recent = await getJSON(`${api}/listens?count=1`);
      const last = recent.payload && recent.payload.listens && recent.payload.listens[0];
      return last ? { listen: last, playing: false } : null;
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
      const m = meta.mbid_mapping;
      return m && m.caa_release_mbid && m.caa_id ? `https://coverartarchive.org/release/${m.caa_release_mbid}/${m.caa_id}-250.jpg` : '';
    }

    async function update() {
      let res;
      try { res = await latest(); } catch (e) { res = null; }
      if (!res) { if (!shown) el.remove(); return; }

      const meta = res.listen.track_metadata || {};
      const info = meta.additional_info || {};
      playing = res.playing;
      playedAt = res.listen.listened_at || 0;
      el.classList.toggle('is-playing', playing);
      label.textContent = playing ? 'Listening to' : 'Last played';
      paintWhen();

      const name = meta.track_name || '';
      const by = meta.artist_name || '';
      const id = `${by}\n${name}`;
      if (id === shown) return;
      const first = !shown;
      shown = id;

      const spotifyUrl = [info.spotify_id, info.origin_url].find((u) => /^https:\/\/open\.spotify\.com\/track\//.test(u || '')) || '';
      const art = await coverFor(meta, spotifyUrl);
      if (shown !== id) return;

      const apply = () => {
        title.textContent = name;
        artist.textContent = by;
        link.href = spotifyUrl || `https://open.spotify.com/search/${encodeURIComponent(`${name} ${by}`)}`;
        link.setAttribute('aria-label', `${name} by ${by}, on Spotify`);
        el.classList.toggle('no-art', !art);
        if (art) img.src = art; else img.removeAttribute('src');
        el.classList.remove('is-loading', 'is-swapping');
      };
      if (first || reduceMotion) apply();
      else { el.classList.add('is-swapping'); setTimeout(apply, 380); }
    }

    img.addEventListener('error', () => { el.classList.add('no-art'); });
    update();
    let timer = 0;
    const start = () => {
      if (timer) return;
      timer = setInterval(() => { if (!document.hidden) { update(); } paintWhen(); }, 30000);
    };
    const stop = () => { clearInterval(timer); timer = 0; };
    new IntersectionObserver(([en]) => {
      if (en.isIntersecting) { update(); start(); } else stop();
    }, { rootMargin: '200px 0px' }).observe(el);
  }

  /* ---------------------------------------------------------- accounts */

  $$('[data-copy]').forEach((b) => {
    b.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(b.dataset.copy); ok = true; } catch (e) { ok = false; }
      b.textContent = ok ? 'Copied' : 'Copy failed';
      b.classList.add('is-done');
      clearTimeout(b._t);
      b._t = setTimeout(() => { b.textContent = 'Copy name'; b.classList.remove('is-done'); }, 1600);
    });
  });

  /* -------------------------------------------------------------- chat */

  const chat = $('#chat');
  const chatLog = $('#chatLog');
  const chatForm = $('#chatForm');
  const chatInput = $('#chatInput');
  const chatOpenBtn = $('#chatOpen');

  if (chat && chatLog && chatForm && chatInput) {
    if (chatOpenBtn && !finePointer) chatOpenBtn.textContent = 'Open chat';
    const sent = [];
    let back = -1;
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
      if (!chatLog.children.length) say('Type /help for commands.', 'c-muted');
    };
    const closeChat = () => {
      open = false;
      chat.classList.remove('is-open');
      chatInput.value = '';
      chatInput.blur();
    };
    chatInput.addEventListener('focus', () => { if (!open) { open = true; chat.classList.add('is-open'); } });

    const norm = (s) => s.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const go = (el, block = 'start') => { if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block }); };
    const SECTIONS = {
      spawn: '#top', top: '#top', home: '#top', about: '#about', longevity: '#longevity',
      atlas: '#atlas', map: '#atlas', provincia: '#provincia', rome: '#provincia', '2b2t': '#live', accounts: '#accounts', skins: '#accounts',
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
        say([['Commands', 'c-name']]);
        say('/time set day  or  /time set night');
        say('/tp <place>      try /tp harbour');
        say('/wave [account]  try /wave luna');
        say('/queue           2b2t, right now');
        say('/seed');
      },
      time(args) {
        if (args[0] !== 'set' || !args[1]) { say('Usage: /time set day | night', 'c-err'); return; }
        const a = args[1];
        let mode = null;
        if (a === 'day' || a === 'noon') mode = 'day';
        else if (a === 'night' || a === 'midnight') mode = 'night';
        else if (/^\d+$/.test(a)) { const t = Number(a) % 24000; mode = t >= 13000 && t < 23000 ? 'night' : 'day'; }
        if (!mode) { say(`That isn't a time: ${a}`, 'c-err'); return; }
        setMode(mode);
        say(`Set the time to ${a}`, 'c-muted');
      },
      tp(args) {
        const q = args.join(' ');
        if (!q) { say('Usage: /tp <place>. Try harbour, isle of time, ark or provincia.', 'c-err'); return; }
        const key = norm(q);
        if (SECTIONS[key]) { go($(SECTIONS[key])); say(`Teleported to ${key}`, 'c-muted'); return; }
        const i = findPlace(q);
        if (i < 0 || !map) { say(`There's nowhere called "${q}". Try /tp harbour`, 'c-err'); return; }
        const [name, sx, sz] = PLACES[i];
        go(map, 'center');
        setTimeout(() => { if (atlasFocus) atlasFocus(i); }, reduceMotion ? 0 : 750);
        say(`Teleported to ${name} (X ${num(sx - CX)}, Z ${num(sz - CZ)})`, 'c-muted');
      },
      wave(args) {
        const q = (args[0] || '').toLowerCase();
        const who = q ? accounts.find((a) => a.toLowerCase().startsWith(q)) || accounts.find((a) => a.toLowerCase().includes(q)) : '';
        if (q && !who) { say(`No account called "${args[0]}". Try ${accounts.join(', ')}`, 'c-err'); return; }
        const target = who ? $(`[data-account="${who}"]`) : $('#accounts .skins');
        go(target, 'center');
        setTimeout(() => window.dispatchEvent(new CustomEvent('skin:wave', { detail: who || '' })), reduceMotion ? 0 : 800);
        say(who ? `${who} waves` : 'Everyone waves', 'c-muted');
      },
      queue() {
        fetchLive().then((s) => {
          if (s.queue === null && s.online === null) { say("Couldn't reach 2b2t right now.", 'c-err'); return; }
          const parts = [];
          if (s.online !== null) parts.push(`${fmtN(s.online)} online`);
          if (s.queue !== null) parts.push(`${fmtN(s.queue)} in the queue`);
          say(`2b2t: ${parts.join(', ')}.`);
        });
      },
      seed() { say('Nice try.', 'c-muted'); },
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
        else say(`Unknown command: /${cmd}. Try /help`, 'c-err');
      } else {
        say([['<you> ', 'c-name'], [text]]);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (open || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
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

  /* -------------------------------------------------------------- misc */

  const yr = $('#year');
  if (yr) yr.textContent = String(new Date().getFullYear());

  initHeroGL();
})();
