/* lucaluna.xyz: the account skins, in 3D */
(() => {
  'use strict';

  const cards = Array.from(document.querySelectorAll('[data-account]'));
  if (!cards.length) return;

  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ------------------------------------------------ matrices (column-major) */

  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  };
  const chain = (...ms) => ms.reduce(mul);
  const T = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const RX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const RY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const RZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
  const persp = (fovy, aspect, n, f) => {
    const t = 1 / Math.tan(fovy / 2);
    return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
  };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* -------------------------------------------------------------- geometry */

  // A box in the Minecraft entity layout: position(3) uv(2) normal(3) per vertex.
  // The model faces +Z; its right side is -X. Texture coordinates are in pixels of a tw x th sheet.
  function box(out, x0, y0, z0, x1, y1, z1, u, v, w, h, d, tw, th, grow) {
    x0 -= grow; y0 -= grow; z0 -= grow; x1 += grow; y1 += grow; z1 += grow;
    const faces = [
      [0, 0, 1, [x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], u + d, v + d, w, h],                 // front
      [0, 0, -1, [x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0], u + d * 2 + w, v + d, w, h],       // back
      [-1, 0, 0, [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0], u, v + d, d, h],                   // right
      [1, 0, 0, [x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1], u + d + w, v + d, d, h],            // left
      [0, 1, 0, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], u + d, v, w, d],                    // top
      [0, -1, 0, [x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], u + d + w, v, w, d],               // bottom
    ];
    const e = 0.02;
    for (const [nx, ny, nz, tl, tr, br, bl, fu, fv, fw, fh] of faces) {
      const u0 = (fu + e) / tw, v0 = (fv + e) / th, u1 = (fu + fw - e) / tw, v1 = (fv + fh - e) / th;
      const vtx = (p, s, t) => out.push(p[0], p[1], p[2], s, t, nx, ny, nz);
      vtx(tl, u0, v0); vtx(bl, u0, v1); vtx(br, u1, v1);
      vtx(tl, u0, v0); vtx(br, u1, v1); vtx(tr, u1, v0);
    }
  }

  function buildModel(slim, legacy) {
    const data = [];
    const aw = slim ? 3 : 4;
    const th = legacy ? 32 : 64;
    const parts = {
      head: { pivot: [0, 24, 0], min: [-4, 0, -4], max: [4, 8, 4], uv: [0, 0], ov: [32, 0], d: [8, 8, 8], grow: 0.5 },
      body: { pivot: [0, 24, 0], min: [-4, -12, -2], max: [4, 0, 2], uv: [16, 16], ov: [16, 32], d: [8, 12, 4], grow: 0.25 },
      rArm: { pivot: [-5, 22, 0], min: [1 - aw, -10, -2], max: [1, 2, 2], uv: [40, 16], ov: [40, 32], d: [aw, 12, 4], grow: 0.25 },
      lArm: { pivot: [5, 22, 0], min: [-1, -10, -2], max: [aw - 1, 2, 2], uv: legacy ? [40, 16] : [32, 48], ov: [48, 48], d: [aw, 12, 4], grow: 0.25 },
      rLeg: { pivot: [-2, 12, 0], min: [-2, -12, -2], max: [2, 0, 2], uv: [0, 16], ov: [0, 32], d: [4, 12, 4], grow: 0.25 },
      lLeg: { pivot: [2, 12, 0], min: [-2, -12, -2], max: [2, 0, 2], uv: legacy ? [0, 16] : [16, 48], ov: [0, 48], d: [4, 12, 4], grow: 0.25 },
    };
    const range = (fn) => { const s = data.length / 8; fn(); return [s, data.length / 8 - s]; };
    for (const p of Object.values(parts)) {
      const [w, h, d] = p.d;
      p.base = range(() => box(data, ...p.min, ...p.max, p.uv[0], p.uv[1], w, h, d, 64, th, 0));
      const hasOverlay = !legacy || p === parts.head;
      p.over = hasOverlay ? range(() => box(data, ...p.min, ...p.max, p.ov[0], p.ov[1], w, h, d, 64, th, p.grow)) : [0, 0];
    }
    // The cape: built facing forward, then turned around so its outside faces away from the back.
    const cape = [];
    box(cape, -5, -16, 0, 5, 0, 1, 0, 0, 10, 16, 1, 64, 32, 0);
    for (let i = 0; i < cape.length; i += 8) { cape[i] = -cape[i]; cape[i + 2] = -cape[i + 2]; cape[i + 5] = -cape[i + 5]; cape[i + 7] = -cape[i + 7]; }
    const capeRange = range(() => data.push(...cape));
    return { data: new Float32Array(data), parts, cape: capeRange };
  }

  /* --------------------------------------------------------------- shaders */

  const VERT = `
    attribute vec3 aPos;
    attribute vec2 aUv;
    attribute vec3 aNor;
    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    varying vec2 vUv;
    varying float vShade;
    void main() {
      vec3 n = normalize((uModel * vec4(aNor, 0.0)).xyz);
      float key = max(dot(n, normalize(vec3(-0.35, 0.6, 0.72))), 0.0);
      float fill = max(dot(n, normalize(vec3(0.75, 0.2, 0.3))), 0.0);
      vShade = min(1.0, 0.56 + 0.44 * key + 0.14 * fill);
      vUv = aUv;
      gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
    }
  `;
  const FRAG = `
    precision mediump float;
    uniform sampler2D uTex;
    uniform float uAlphaMode;
    uniform vec3 uTint;
    varying vec2 vUv;
    varying float vShade;
    void main() {
      vec4 c = texture2D(uTex, vUv);
      if (uAlphaMode < 0.5) c.a = 1.0;
      else if (uAlphaMode < 1.5) { if (c.a < 0.5) discard; c.a = 1.0; }
      else if (c.a < 0.02) discard;
      vec3 rgb = c.rgb * vShade * uTint;
      gl_FragColor = vec4(rgb * c.a, c.a);
    }
  `;

  /* ----------------------------------------------------------------- input */

  let ptrX = null, ptrY = null;
  if (finePointer && !reduceMotion) {
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { ptrX = e.clientX; ptrY = e.clientY; } }, { passive: true });
    window.addEventListener('mouseout', (e) => { if (!e.relatedTarget) { ptrX = null; ptrY = null; } });
  }

  const loadImage = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

  /* ---------------------------------------------------------------- viewer */

  const viewers = [];

  function makeViewer(card, index) {
    const name = card.dataset.account;
    const canvas = card.querySelector('canvas');
    const slim = card.dataset.model === 'slim';
    const hasCape = card.dataset.cape === 'true';
    const tags = card.querySelector('[data-tags]');
    const fr = (document.documentElement.lang || '').startsWith('fr');
    if (tags) tags.textContent = [slim ? (fr ? 'Bras fins' : 'Slim arms') : (fr ? 'Bras classiques' : 'Classic arms'), hasCape ? 'Cape' : null].filter(Boolean).join(' · ');

    const n = cards.length;
    const baseYaw = n > 1 ? (0.5 - index / (n - 1)) * 0.9 : -0.35;
    const v = {
      card, canvas, name, slim, hasCape,
      gl: null, prog: null, U: null, model: null, skinTex: null, capeTex: null,
      ready: false, visible: false,
      yaw: baseYaw, yawV: 0, pitch: 0.12, spun: 0, dizzy: false,
      headYaw: 0, headPitch: 0,
      wave: -10, phase: index * 1.7,
      tint: [1, 1, 1],
      w: 0, h: 0, dirty: true,
    };

    let gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    } catch (e) { gl = null; }
    if (!gl) { flatFallback(v); return v; }
    v.gl = gl;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    try {
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      v.prog = prog;
    } catch (e) { flatFallback(v); return v; }

    gl.useProgram(v.prog);
    v.U = {};
    ['uProj', 'uView', 'uModel', 'uTex', 'uAlphaMode', 'uTint'].forEach((k) => { v.U[k] = gl.getUniformLocation(v.prog, k); });
    v.A = { pos: gl.getAttribLocation(v.prog, 'aPos'), uv: gl.getAttribLocation(v.prog, 'aUv'), nor: gl.getAttribLocation(v.prog, 'aNor') };
    gl.uniform1i(v.U.uTex, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);

    const texFrom = (img) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };

    const base = `/assets/skins/${name}`;
    Promise.all([loadImage(`${base}.png`), hasCape ? loadImage(`${base}-cape.png`).catch(() => null) : Promise.resolve(null)])
      .then(([skin, cape]) => {
        const legacy = skin.naturalHeight * 2 === skin.naturalWidth;
        v.model = buildModel(slim, legacy);
        v.buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, v.buf);
        gl.bufferData(gl.ARRAY_BUFFER, v.model.data, gl.STATIC_DRAW);
        const F = 4;
        gl.enableVertexAttribArray(v.A.pos);
        gl.vertexAttribPointer(v.A.pos, 3, gl.FLOAT, false, 8 * F, 0);
        gl.enableVertexAttribArray(v.A.uv);
        gl.vertexAttribPointer(v.A.uv, 2, gl.FLOAT, false, 8 * F, 3 * F);
        gl.enableVertexAttribArray(v.A.nor);
        gl.vertexAttribPointer(v.A.nor, 3, gl.FLOAT, false, 8 * F, 5 * F);
        v.skinTex = texFrom(skin);
        v.capeTex = cape ? texFrom(cape) : null;
        v.ready = true;
        card.classList.add('is-ready');
        kick();
      })
      .catch(() => { card.classList.add('is-ready'); });

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); v.ready = false; });

    bindDrag(v);
    return v;
  }

  // If WebGL is missing, draw the skin's front view flat, at least.
  function flatFallback(v) {
    const ctx = v.canvas.getContext('2d');
    if (!ctx) return;
    loadImage(`/assets/skins/${v.name}.png`).then((img) => {
      const W = v.canvas.width = 320, H = v.canvas.height = 400;
      ctx.imageSmoothingEnabled = false;
      const s = 9, ox = W / 2 - 8 * s, oy = (H - 32 * s) / 2;
      const aw = v.slim ? 3 : 4;
      const draw = (sx, sy, sw, sh, dx, dy) => ctx.drawImage(img, sx, sy, sw, sh, ox + dx * s, oy + dy * s, sw * s, sh * s);
      [[8, 8, 8, 8, 4, 0], [20, 20, 8, 12, 4, 8], [44, 20, aw, 12, 4 - aw, 8], [36, 52, aw, 12, 12, 8], [4, 20, 4, 12, 4, 20], [20, 52, 4, 12, 8, 20],
        [40, 8, 8, 8, 4, 0], [20, 36, 8, 12, 4, 8], [44, 36, aw, 12, 4 - aw, 8], [52, 52, aw, 12, 12, 8], [4, 36, 4, 12, 4, 20], [4, 52, 4, 12, 8, 20]]
        .forEach((r) => draw(...r));
      v.card.classList.add('is-ready', 'is-flat');
    }).catch(() => {});
  }

  /* ------------------------------------------------------------------ drag */

  function bindDrag(v) {
    const c = v.canvas;
    let drag = null;
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, yaw: v.yaw, pitch: v.pitch, t: performance.now(), moved: false, type: e.pointerType };
      v.yawV = 0;
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      v.card.classList.add('is-touched');
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
      turn(v, drag.yaw + dx * 0.012 - v.yaw);
      if (drag.type === 'mouse') v.pitch = clamp(drag.pitch + dy * 0.005, -0.3, 0.6);
      v.yawV = (e.clientX - drag.lx) * 0.012;
      drag.lx = e.clientX;
      c.classList.add('is-dragging');
      kick();
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && performance.now() - drag.t < 450 && e.type === 'pointerup') waveFor(v);
      drag = null;
      c.classList.remove('is-dragging');
      kick();
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    v.isDragging = () => !!drag;
    c.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { turn(v, -0.3); kick(); e.preventDefault(); }
      if (e.key === 'ArrowRight') { turn(v, 0.3); kick(); e.preventDefault(); }
      if (e.key === 'Enter' || e.key === ' ') { waveFor(v); e.preventDefault(); }
    });
  }

  // Two full turns in quick succession makes that account dizzy (one of the hidden bugs).
  function turn(v, d) {
    v.yaw += d;
    v.spun += Math.abs(d);
    if (!v.dizzy && v.spun > Math.PI * 4) {
      v.dizzy = true;
      window.dispatchEvent(new CustomEvent('skin:dizzy', { detail: v.name }));
    }
  }

  function waveFor(v) {
    window.dispatchEvent(new CustomEvent('skin:waved', { detail: v.name }));
    v.wave = performance.now() / 1000;
    v.card.classList.add('is-waving');
    clearTimeout(v.waveTimer);
    v.waveTimer = setTimeout(() => v.card.classList.remove('is-waving'), 1900);
    kick();
  }

  window.addEventListener('skin:wave', (e) => {
    const who = (e.detail || '').toLowerCase();
    viewers.forEach((v, i) => {
      if (!who || v.name.toLowerCase() === who) setTimeout(() => waveFor(v), who ? 0 : i * 180);
    });
  });

  /* ---------------------------------------------------------------- render */

  function resize(v) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(v.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(v.canvas.clientHeight * dpr));
    if (w !== v.w || h !== v.h) { v.w = w; v.h = h; v.canvas.width = w; v.canvas.height = h; }
  }

  function render(v, now, dt) {
    const gl = v.gl;
    resize(v);
    const t = now / 1000 + v.phase;
    const still = reduceMotion;

    // body: inertia, then a slow idle sway
    if (!v.isDragging()) {
      turn(v, v.yawV);
      v.yawV *= Math.pow(0.9, dt * 60);
      if (Math.abs(v.yawV) < 0.0004) v.yawV = 0;
    }
    v.spun *= Math.pow(0.6, dt);
    const sway = still ? 0 : Math.sin(t * 0.35) * 0.14;
    const yaw = v.yaw + sway;

    // head: follows the pointer if there is one, otherwise looks around a little
    let ty, tp;
    if (ptrX !== null && !still) {
      const r = v.canvas.getBoundingClientRect();
      const hx = r.left + r.width / 2, hy = r.top + r.height * 0.28;
      ty = Math.atan2(ptrX - hx, 680) - yaw;
      tp = Math.atan2(ptrY - hy, 760);
    } else {
      ty = still ? 0 : Math.sin(t * 0.43) * 0.35;
      tp = still ? 0 : Math.sin(t * 0.29) * 0.08;
    }
    ty = clamp(ty, -0.85, 0.85);
    tp = clamp(tp, -0.45, 0.5);
    const k = 1 - Math.pow(0.9, dt * 60);
    v.headYaw += (ty - v.headYaw) * k;
    v.headPitch += (tp - v.headPitch) * k;

    // arms: the game's idle breathing sway, plus a wave
    const ticks = still ? 0 : t * 20;
    const armZ = Math.cos(ticks * 0.09) * 0.05 + 0.05;
    const armX = Math.sin(ticks * 0.067) * 0.05;
    const wt = now / 1000 - v.wave;
    const wave = wt >= 0 && wt < 1.9 ? smooth(0, 0.32, wt) * (1 - smooth(1.4, 1.9, wt)) : 0;
    const flap = Math.sin(wt * 15) * 0.24;

    // tint follows day and night
    const night = root.dataset.mode === 'night';
    const target = night ? [0.8, 0.86, 1.0] : [1.0, 0.99, 0.97];
    for (let i = 0; i < 3; i++) v.tint[i] += (target[i] - v.tint[i]) * (1 - Math.pow(0.94, dt * 60));

    gl.viewport(0, 0, v.w, v.h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(v.prog);

    const aspect = v.w / v.h;
    const fov = 0.5;
    const fitH = 44, fitW = 24; // room above the head for the name tag
    const dist = Math.max(fitH / 2 / Math.tan(fov / 2), fitW / 2 / (Math.tan(fov / 2) * aspect));
    gl.uniformMatrix4fv(v.U.uProj, false, persp(fov, aspect, 4, 400));
    gl.uniformMatrix4fv(v.U.uView, false, chain(T(0, 0, -dist), RX(v.pitch), T(0, -15.6, 0)));
    gl.uniform3f(v.U.uTint, v.tint[0], v.tint[1], v.tint[2]);

    const P = v.model.parts;
    const world = RY(yaw);
    const at = (p) => mul(world, T(...p.pivot));
    const M = {
      head: chain(at(P.head), RY(v.headYaw), RX(v.headPitch), RZ(wave * 0.12)),
      body: at(P.body),
      rArm: chain(at(P.rArm), RZ(-armZ - wave * (2.65 + flap)), RX(armX)),
      lArm: chain(at(P.lArm), RZ(armZ), RX(-armX)),
      rLeg: at(P.rLeg),
      lLeg: at(P.lLeg),
    };

    const drawRange = ([start, count]) => { if (count) gl.drawArrays(gl.TRIANGLES, start, count); };

    // 1. the skin's base layer, opaque
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, v.skinTex);
    gl.uniform1f(v.U.uAlphaMode, 0);
    for (const key in M) { gl.uniformMatrix4fv(v.U.uModel, false, M[key]); drawRange(P[key].base); }

    // 2. the cape
    if (v.capeTex) {
      const lift = 0.1 + (still ? 0 : Math.sin(t * 1.3) * 0.025) + Math.min(0.7, Math.abs(v.yawV) * 6);
      gl.bindTexture(gl.TEXTURE_2D, v.capeTex);
      gl.uniform1f(v.U.uAlphaMode, 1);
      gl.uniformMatrix4fv(v.U.uModel, false, chain(world, T(0, 24, -2.3), RX(lift)));
      drawRange(v.model.cape);
      gl.bindTexture(gl.TEXTURE_2D, v.skinTex);
    }

    // 3. the outer layer: inside faces first, then outside, so see-through parts look right
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(v.U.uAlphaMode, 2);
    for (const face of [gl.FRONT, gl.BACK]) {
      gl.cullFace(face);
      for (const key in M) { gl.uniformMatrix4fv(v.U.uModel, false, M[key]); drawRange(P[key].over); }
    }
  }

  /* ------------------------------------------------------------------ loop */

  let running = false;
  let last = 0;
  function kick() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

  function frame(now) {
    running = false;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    let busy = false;
    for (const v of viewers) {
      if (!v.ready || !v.visible) continue;
      render(v, now, dt);
      const waving = now / 1000 - v.wave < 2;
      if (!reduceMotion || v.yawV || waving || v.isDragging()) busy = true;
    }
    if (busy && !document.hidden) { running = true; requestAnimationFrame(frame); }
  }

  cards.forEach((card, i) => viewers.push(makeViewer(card, i)));

  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      const v = viewers.find((x) => x.card === en.target);
      if (v) v.visible = en.isIntersecting;
    });
    kick();
  }, { rootMargin: '80px 0px' });
  cards.forEach((c) => io.observe(c));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  window.addEventListener('resize', kick);
  new MutationObserver(kick).observe(root, { attributes: true, attributeFilter: ['data-mode'] });
})();
