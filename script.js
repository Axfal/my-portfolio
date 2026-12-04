/**
 * ============================================================
 * MUHAMMAD ANFAL — PORTFOLIO INTERACTION & ANIMATION ENGINE
 * Modeled on Cogent Labs (cogentlabs.co) WebGL2 Swarm & Motion
 * ============================================================
 */
(function () {
  'use strict';

  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const MOB = () => window.innerWidth <= 1000;
  const FULL = MOB() || window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  const TUNE = {
    desktop: { side: 224, speed: 1.4, form: 1.35, drift: 0.85, size: 1.9, maxScale: 1.5, fit: 0.94, intro: 1.4 },
    mobile:  { side: 144, speed: 1.25, form: 1.3, drift: 0.72, size: 2.1, maxScale: 1.5, fit: 0.88, intro: 1.4 },
  };

  /* ============================================================
     1. COGENT LABS WEBGL2 MURMURATION PARTICLE SWARM (#swarm)
     ============================================================ */
  function buildSwarm() {
    if (RM) return null;
    const canvas = document.getElementById('swarm');
    if (!canvas) return null;

    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: FULL,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
    });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;

    const mobile = MOB();
    const VH = () => (FULL ? (canvas.clientHeight || window.innerHeight) : window.innerHeight);
    const C = Object.assign({}, mobile ? TUNE.mobile : TUNE.desktop);
    const SIDE = C.side;
    const N = SIDE * SIDE;

    function sh(t, s) {
      const o = gl.createShader(t);
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o);
      return o;
    }

    function program(vs, fs) {
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'aQ');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw gl.getProgramInfoLog(p);
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const nm = gl.getActiveUniform(p, i).name;
        u[nm] = gl.getUniformLocation(p, nm);
      }
      return { p, u };
    }

    const QVS = `#version 300 es
      in vec2 aQ;
      void main() { gl_Position = vec4(aQ, 0., 1.); }`;

    const UPDATE = `#version 300 es
      precision highp float;
      uniform sampler2D uPos, uVel, uTarget;
      uniform vec3 uCenter;
      uniform float uScale, uSpring, uDamp, uTurb, uTime, uMouseF, uDt;
      uniform vec2 uMouse;
      layout(location = 0) out vec4 oPos;
      layout(location = 1) out vec4 oVel;
      float h(float n) { return fract(sin(n) * 43758.5453); }
      vec3 flow(vec3 p, float t) {
        return vec3(
          sin(p.y * 1.7 + t * .9) + cos(p.z * 2.3 - t * .6),
          sin(p.z * 1.9 + t * .7) + cos(p.x * 2.1 + t * .5),
          sin(p.x * 2.5 - t * .8) + cos(p.y * 1.3 + t * .4)
        );
      }
      void main() {
        ivec2 ij = ivec2(gl_FragCoord.xy);
        vec4 P = texelFetch(uPos, ij, 0);
        vec4 V = texelFetch(uVel, ij, 0);
        vec4 T = texelFetch(uTarget, ij, 0);
        float r = h(float(ij.x * 131 + ij.y * 977) + .5);
        vec3 tgt = uCenter + vec3(T.xy * uScale, T.z * uScale);
        vec3 v = V.xyz;
        v += (tgt - P.xyz) * uSpring * (.5 + r) * uDt;
        vec3 q = P.xyz * 1.8;
        v += (flow(q, uTime) + .55 * flow(q * 2.3 + 4., uTime * 1.3)) * uTurb * (.35 + r * 1.3) * uDt;
        vec2 md = P.xy - uMouse;
        float d2 = dot(md, md);
        v.xy += md / (sqrt(d2) + .02) * uMouseF * exp(-d2 / .018) * uDt;
        v.z += uMouseF * exp(-d2 / .018) * (r - .5) * 2. * uDt;
        v *= pow(uDamp, uDt);
        oPos = vec4(P.xyz + v * uDt, 1.);
        oVel = vec4(v, 0.);
      }`;

    const BANDS = `uniform float uB1, uB2;
      uniform int uM0, uM1, uM2;
      int bandAt(float y) { return y > uB1 ? uM0 : (y > uB2 ? uM1 : uM2); }
      vec3 bgOf(int m) {
        return m == 1 ? vec3(.0235, .09, .227) : (m == 2 ? vec3(.949, .882, .816) : vec3(.976, .925, .878));
      }`;

    const BG = `#version 300 es
      precision highp float;` + BANDS + `
      uniform float uAlpha;
      out vec4 o;
      void main() { o = vec4(bgOf(bandAt(gl_FragCoord.y)), uAlpha); }`;

    const PVS = `#version 300 es
      precision highp float;
      in vec2 aQ;
      uniform sampler2D uPos, uVel;
      uniform mat4 uMVP;
      uniform float uSize;
      uniform int uSide;
      out float vR;
      out float vSp;
      void main() {
        int id = gl_VertexID;
        ivec2 ij = ivec2(id % uSide, id / uSide);
        vec4 P = texelFetch(uPos, ij, 0);
        vec4 c = uMVP * vec4(P.xyz, 1.);
        gl_Position = c;
        vR = fract(sin(float(id) * 12.9898) * 43758.5453);
        vSp = length(texelFetch(uVel, ij, 0).xyz);
        gl_PointSize = uSize * (3.5 / max(c.w, .5)) * (.7 + vR * .65);
      }`;

    const PFS = `#version 300 es
      precision highp float;` + BANDS + `
      in float vR;
      in float vSp;
      out vec4 o;
      void main() {
        vec2 pc = gl_PointCoord - .5;
        float d = length(pc);
        if (d > .5) discard;
        int m = bandAt(gl_FragCoord.y);
        vec3 base = m == 1 ? vec3(.976, .925, .878) : vec3(.0235, .09, .227);
        vec3 col = vR < .09 ? vec3(.949, .62, .392) : (vR < .15 ? vec3(.659, .737, .824) : base);
        col = mix(col, vec3(.949, .62, .392), clamp(vSp * 28. - .25, 0., .85));
        o = vec4(col, smoothstep(.5, .25, d) * .9);
      }`;

    let PU, PB, PP;
    try {
      PU = program(QVS, UPDATE);
      PB = program(QVS, BG);
      PP = program(PVS, PFS);
    } catch (e) {
      return null;
    }

    let dead = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      dead = true;
      document.documentElement.classList.add('no-gl');
    });

    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const qvao = gl.createVertexArray();
    gl.bindVertexArray(qvao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const pvao = gl.createVertexArray();
    gl.bindVertexArray(pvao);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(N * 2), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    function ftex(data) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SIDE, SIDE, 0, gl.RGBA, gl.FLOAT, data);
      return t;
    }

    const init = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.cbrt(Math.random()) * 1.6;
      const s = Math.sqrt(1 - u * u);
      init[i * 4] = Math.cos(a) * s * r * 1.6;
      init[i * 4 + 1] = u * r + 0.4;
      init[i * 4 + 2] = Math.sin(a) * s * r;
      init[i * 4 + 3] = 1;
    }
    const S = [
      { p: ftex(init), v: ftex(new Float32Array(N * 4)) },
      { p: ftex(init), v: ftex(new Float32Array(N * 4)) },
    ];
    for (const s of S) {
      s.f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.p, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, s.v, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
    const SERIF = 'Georgia,"Times New Roman",serif';

    function figure(draw) {
      const W = 1200, H = 480;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = '#000';
      x.textBaseline = 'alphabetic';
      draw(x, W, H);
      const d = x.getImageData(0, 0, W, H).data;
      const pts = [];
      for (let y = 0; y < H; y += 1) {
        for (let xx = 0; xx < W; xx += 1) {
          if (d[(y * W + xx) * 4 + 3] > 140) pts.push(xx, y);
        }
      }
      if (!pts.length) pts.push(W / 2, H / 2);
      let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
      for (let i = 0; i < pts.length; i += 2) {
        mnx = Math.min(mnx, pts[i]);
        mxx = Math.max(mxx, pts[i]);
        mny = Math.min(mny, pts[i + 1]);
        mxy = Math.max(mxy, pts[i + 1]);
      }
      const h = mxy - mny || 1;
      const w = mxx - mnx || 1;
      const cx = (mnx + mxx) / 2;
      const cy = (mny + mxy) / 2;
      const out = new Float32Array(N * 4);
      const cnt = pts.length / 2;
      for (let i = 0; i < N; i++) {
        const k = ((Math.random() * cnt) | 0) * 2;
        out[i * 4] = (pts[k] - cx + Math.random() - 0.5) / h;
        out[i * 4 + 1] = -(pts[k + 1] - cy + Math.random() - 0.5) / h;
        out[i * 4 + 2] = (Math.random() - 0.5) * 0.05;
        out[i * 4 + 3] = 1;
      }
      return { tex: ftex(out), aspect: w / h };
    }

    const txt = (s, font, sz) => (x, W, H) => {
      x.font = `${font} ${sz}px ${font.includes('normal') ? SERIF : SANS}`;
      if ('letterSpacing' in x) x.letterSpacing = font.includes('normal') ? '0px' : (-sz * 0.03) + 'px';
      const w = x.measureText(s).width;
      x.fillText(s, (W - w) / 2, H * 0.78);
    };

    const FIG = {
      hero: figure(txt('AI.', '600', 380)),
      about: figure(txt('34', '600', 380)),
      exp: figure(txt('2+', '600', 380)),
      proj: figure(txt('04', '600', 380)),
      skills: figure(txt('08', '600', 380)),
      edu: figure(txt('3.65', 'normal 400', 360)),
    };

    const slots = [
      { el: document.getElementById('s-hero'), key: () => 'hero' },
      { el: document.getElementById('s-about'), key: () => 'about' },
      { el: document.getElementById('s-exp'), key: () => 'exp' },
      { el: document.getElementById('s-proj'), key: () => 'proj' },
      { el: document.getElementById('s-skills'), key: () => 'skills' },
      { el: document.getElementById('s-edu'), key: () => 'edu' },
    ].filter((s) => s.el);

    let cur = 0;
    let active = slots[0];
    let activeKey = 'hero';
    let turbBoost = 0.01;
    let t0 = 0, last = 0, lastY = window.scrollY, scrollV = 0, simT = 0;
    const bands = [...document.querySelectorAll('[data-bg]')];
    const code = { cream: 0, navy: 1, cream2: 2 };

    const scale = Math.min(window.devicePixelRatio || 1, C.maxScale);
    function size() {
      canvas.width = Math.round(window.innerWidth * scale);
      canvas.height = Math.round(VH() * scale);
    }
    size();
    let lastW = window.innerWidth;
    window.addEventListener('resize', () => {
      if (FULL && window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      size();
    });

    let mxw = 99, myw = 99, mF = 0, pAct = 0;
    const toWorld = (cx, cy) => {
      const ar = window.innerWidth / VH();
      return [(cx / window.innerWidth * 2 - 1) * ar, -(cy / VH() * 2 - 1)];
    };
    window.addEventListener('mousemove', (e) => { [mxw, myw] = toWorld(e.clientX, e.clientY); pAct = 1; });
    window.addEventListener('mouseleave', () => { pAct = 0; });
    window.addEventListener('touchstart', (e) => { const t = e.touches[0]; [mxw, myw] = toWorld(t.clientX, t.clientY); pAct = 1; }, { passive: true });
    window.addEventListener('touchmove', (e) => { const t = e.touches[0]; [mxw, myw] = toWorld(t.clientX, t.clientY); pAct = 1; }, { passive: true });
    window.addEventListener('touchend', () => { pAct = 0; }, { passive: true });

    function mul(a, b) {
      const o = new Float32Array(16);
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          let s = 0;
          for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
          o[i * 4 + j] = s;
        }
      }
      return o;
    }
    function persp(fy, ar, n, f) {
      const t = 1 / Math.tan(fy / 2);
      return new Float32Array([t / ar, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
    }
    const rotX = (a) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]);
    const rotY = (a) => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]);
    const tr = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
    let camX = 0, camY = 0;

    function pickActive() {
      let best = null, bs = 0;
      const mid = window.innerHeight / 2;
      slots.forEach((s) => {
        const r = s.el.getBoundingClientRect();
        if (r.height < 2 || r.bottom < 0 || r.top > window.innerHeight) return;
        const vis = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)) / Math.min(r.height, window.innerHeight);
        const dist = Math.abs((r.top + r.bottom) / 2 - mid) / window.innerHeight;
        const sc = vis * (1.2 - dist);
        if (sc > bs) { bs = sc; best = s; }
      });
      if (best) active = best;
    }

    function bandUniforms() {
      const H = VH();
      const vis = bands
        .map((b) => [b, b.getBoundingClientRect()])
        .filter(([, r]) => r.bottom > 0 && r.top < H)
        .sort((a, b) => a[1].top - b[1].top)
        .slice(0, 3);
      const dH = canvas.height / H;
      const m = vis.map(([b]) => code[b.dataset.bg] || 0);
      while (m.length < 3) m.push(m[m.length - 1] || 0);
      const b1 = vis[1] ? (H - vis[1][1].top) * dH : -1;
      const b2 = vis[2] ? (H - vis[2][1].top) * dH : -1;
      return { m, b1, b2 };
    }

    function setBands(P, B) {
      gl.uniform1f(P.u.uB1, B.b1);
      gl.uniform1f(P.u.uB2, B.b2);
      gl.uniform1i(P.u.uM0, B.m[0]);
      gl.uniform1i(P.u.uM1, B.m[1]);
      gl.uniform1i(P.u.uM2, B.m[2]);
    }

    function frame(now) {
      if (dead) return;
      try {
        if (!t0) { t0 = now; last = now; }
        const raw = now - last;
        const t = (now - t0) / 1000;
        const dt = Math.min(raw / 16.67, 4);
        last = now;
        if (document.body.classList.contains('m-open')) {
          requestAnimationFrame(frame);
          return;
        }
        const sdt = dt * C.speed;
        simT += sdt / 60;
        const y = window.scrollY;
        const dy = y - lastY;
        lastY = y;
        scrollV = lerp(scrollV, Math.abs(dy), 0.15);

        pickActive();
        const k = active.key();
        if (k !== activeKey) {
          activeKey = k;
          turbBoost = 0.012;
        }
        turbBoost *= Math.pow(0.965, sdt);

        const intro = clamp(t / C.intro);
        const fig = FIG[activeKey];
        const r = active.el.getBoundingClientRect();
        const ar = window.innerWidth / VH();
        const [cx, cy] = toWorld(r.left + r.width / 2, r.top + r.height / 2);
        const hw = (r.height / VH()) * 2;
        const ww = (r.width / window.innerWidth) * 2 * ar;
        const fscale = Math.min(hw, ww / fig.aspect) * C.fit;
        mF = lerp(mF, pAct ? (mobile ? 0.0035 : 0.0045) : 0, 0.2);

        const src = S[cur], dst = S[1 - cur];
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f);
        gl.viewport(0, 0, SIDE, SIDE);
        gl.disable(gl.BLEND);
        gl.useProgram(PU.p);
        gl.bindVertexArray(qvao);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.p); gl.uniform1i(PU.u.uPos, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.v); gl.uniform1i(PU.u.uVel, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fig.tex); gl.uniform1i(PU.u.uTarget, 2);
        gl.uniform3f(PU.u.uCenter, cx, cy, 0);
        gl.uniform1f(PU.u.uScale, fscale);
        gl.uniform1f(PU.u.uSpring, lerp(0.0016, 0.011, intro * (2 - intro)) * C.form);
        gl.uniform1f(PU.u.uDamp, 0.875);
        gl.uniform1f(PU.u.uTurb, (0.00022 + turbBoost * (1 - intro * 0.3) + Math.min(scrollV, 60) * 0.00006 + (1 - intro) * 0.003) * C.drift);
        gl.uniform1f(PU.u.uTime, simT * 0.6);
        gl.uniform2f(PU.u.uMouse, mxw, myw);
        gl.uniform1f(PU.u.uMouseF, mF);
        gl.uniform1f(PU.u.uDt, sdt);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        cur = 1 - cur;

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        const B = bandUniforms();
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        if (FULL) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        } else {
          gl.useProgram(PB.p);
          gl.bindVertexArray(qvao);
          setBands(PB, B);
          gl.uniform1f(PB.u.uAlpha, 1.0);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        camX = lerp(camX, pAct && !mobile ? myw * 0.05 : Math.sin(t * 0.3) * 0.02, 0.04);
        camY = lerp(camY, pAct && !mobile ? -mxw * 0.04 : Math.cos(t * 0.25) * 0.03, 0.04);
        const view = mul(tr(0, 0, -3.5), mul(rotX(camX), rotY(camY)));
        const mvp = mul(persp(2 * Math.atan(1 / 3.5), ar, 0.1, 50), view);

        gl.useProgram(PP.p);
        gl.bindVertexArray(pvao);
        setBands(PP, B);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S[cur].p); gl.uniform1i(PP.u.uPos, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S[cur].v); gl.uniform1i(PP.u.uVel, 1);
        gl.uniformMatrix4fv(PP.u.uMVP, false, mvp);
        gl.uniform1i(PP.u.uSide, SIDE);
        const dpr = canvas.width / window.innerWidth;
        gl.uniform1f(PP.u.uSize, C.size * dpr);
        gl.drawArrays(gl.POINTS, 0, N);
        requestAnimationFrame(frame);
      } catch (e) {
        dead = true;
        document.documentElement.classList.add('no-gl');
      }
    }

    return { start: () => requestAnimationFrame(frame) };
  }

  /* ============================================================
     2. 2D DOTTED CANVAS FALLBACK (.no-gl .dots-c)
     ============================================================ */
  function initFallbackDots() {
    if (!document.documentElement.classList.contains('no-gl')) return;
    const SANS = '"Helvetica Neue",Helvetica,Arial,sans-serif';
    const SERIF = 'Georgia,"Times New Roman",serif';
    const all = [];

    function sample(o) {
      const s = o.slot;
      const r = s.getBoundingClientRect();
      const W = Math.round(r.width), H = Math.round(r.height);
      if (W < 20 || H < 20) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      o.c.width = W * dpr;
      o.c.height = H * dpr;
      o.W = W; o.H = H; o.dpr = dpr;

      const off = document.createElement('canvas');
      off.width = W; off.height = H;
      const x = off.getContext('2d');
      const fb = s.getAttribute('data-fb') || '';
      const serif = s.classList.contains('serif');
      const sz = Math.min(H * 0.85, W * 0.36);
      x.fillStyle = '#000';
      x.font = `${serif ? '400' : '600'} ${sz}px ${serif ? SERIF : SANS}`;
      x.textBaseline = 'middle';
      const tw = x.measureText(fb).width;
      x.fillText(fb, (W - tw) / 2, H / 2);

      const d = x.getImageData(0, 0, W, H).data;
      const step = Math.max(2.2, Math.sqrt((W * H) / 6000));
      const pts = [];
      for (let yy = 0; yy < H; yy += step) {
        for (let xx = 0; xx < W; xx += step) {
          const ix = xx | 0, iy = yy | 0;
          if (ix < W && iy < H && d[(iy * W + ix) * 4 + 3] > 140) pts.push(xx, yy);
        }
      }
      const main = s.closest('[data-bg="navy"],.on-navy') ? '249,236,224' : '6,23,58';
      const arr = [];
      for (let i = 0; i < pts.length; i += 2) {
        const rr = Math.random();
        arr.push({
          x: W / 2 + (Math.random() - 0.5) * W,
          y: H / 2 + (Math.random() - 0.5) * H,
          tx: pts[i],
          ty: pts[i + 1],
          vx: 0, vy: 0,
          col: rr < 0.1 ? '242,158,100' : (rr < 0.16 ? '168,188,210' : main),
          sz: 1.05 + Math.random() * 0.65,
          ph: Math.random() * 6.283,
        });
      }
      o.pts = arr;
      return true;
    }

    const io = new IntersectionObserver((es) => {
      es.forEach((e) => {
        const o = e.target.__dots;
        if (!o) return;
        o.vis = e.isIntersecting;
        if (o.vis && !o.pts) sample(o);
      });
    }, { rootMargin: '100px 0px' });

    document.querySelectorAll('.slot').forEach((s) => {
      const c = document.createElement('canvas');
      c.className = 'dots-c';
      c.setAttribute('aria-hidden', 'true');
      s.appendChild(c);
      s.classList.add('dotted');
      const o = { slot: s, c, vis: false, pts: null };
      s.__dots = o;
      all.push(o);
      io.observe(s);
    });

    function tick(now) {
      const t = now / 1000;
      all.forEach((o) => {
        if (!o.vis || !o.pts) return;
        const ctx = o.c.getContext('2d');
        ctx.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
        ctx.clearRect(0, 0, o.W, o.H);
        const by = {};
        o.pts.forEach((p) => {
          const gx = p.tx + Math.sin(p.ph + t * 1.4) * 1.3;
          const gy = p.ty + Math.cos(p.ph + t * 1.1) * 1.3;
          p.vx = (p.vx + (gx - p.x) * 0.06) * 0.82;
          p.vy = (p.vy + (gy - p.y) * 0.06) * 0.82;
          p.x += p.vx;
          p.y += p.vy;
          (by[p.col] = by[p.col] || []).push(p);
        });
        for (const col in by) {
          ctx.fillStyle = `rgba(${col},0.9)`;
          ctx.beginPath();
          by[col].forEach((q) => {
            ctx.moveTo(q.x + q.sz, q.y);
            ctx.arc(q.x, q.y, q.sz, 0, 6.283);
          });
          ctx.fill();
        }
      });
      if (!RM) requestAnimationFrame(tick);
    }
    if (!RM) requestAnimationFrame(tick);
  }

  /* Start WebGL2 swarm or fall back cleanly */
  (function startSwarm() {
    const swarm = buildSwarm();
    if (swarm) {
      if (FULL) document.documentElement.classList.add('swarm-full');
      swarm.start();
    } else {
      document.documentElement.classList.add('no-gl');
      initFallbackDots();
    }
  })();

  /* ============================================================
     3. HERO WORD-BY-WORD BLUR REVEAL (.mega .w)
     ============================================================ */
  (function initHeroWords() {
    const h = document.getElementById('h1');
    const hero = document.getElementById('hero');
    if (!h || !hero) return;
    let idx = 0;
    (function walk(node) {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) {
              frag.appendChild(document.createTextNode(' '));
              return;
            }
            const span = document.createElement('span');
            span.className = 'w';
            span.textContent = tok;
            span.style.transitionDelay = (0.25 + idx++ * 0.05) + 's';
            frag.appendChild(span);
          });
          child.replaceWith(frag);
        } else {
          walk(child);
        }
      });
    })(h);
    requestAnimationFrame(() => hero.classList.add('go'));
  })();

  /* ============================================================
     4. SCROLL REVEALS (.rv) & HONESTY STRIKE-THROUGH
     ============================================================ */
  const rvObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          rvObserver.unobserve(e.target);
        }
      });
    },
    { threshold: 0.1 }
  );
  document.querySelectorAll('.rv').forEach((el, i) => {
    el.style.transitionDelay = (i % 3) * 90 + 'ms';
    rvObserver.observe(el);
  });

  const honestEl = document.getElementById('honest');
  if (honestEl) {
    const hio = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setTimeout(() => honestEl.querySelectorAll('.bad').forEach((b) => b.classList.add('x')), 450);
          hio.disconnect();
        }
      },
      { threshold: 0.5 }
    );
    hio.observe(honestEl);
  }

  /* ============================================================
     5. NAVIGATION INVERSION, AUTO-HIDE, MOBILE MENU & STICKY CTA
     ============================================================ */
  const nav = document.getElementById('nav');
  const burger = document.getElementById('burger');
  const mmenu = document.getElementById('mmenu');
  const sticky = document.getElementById('sticky');
  const contactSec = document.getElementById('contact');
  const navySecs = [...document.querySelectorAll('[data-bg="navy"]')];
  const navLinks = [...document.querySelectorAll('.nav-link')];
  const sections = [...document.querySelectorAll('section[id]')];

  function setMenu(open) {
    document.body.classList.toggle('m-open', open);
    if (burger) burger.setAttribute('aria-expanded', String(open));
  }
  if (burger) {
    burger.addEventListener('click', () => setMenu(!document.body.classList.contains('m-open')));
  }
  if (mmenu) {
    mmenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setMenu(false);
  });

  /* Smooth anchor scroll */
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const id = anchor.getAttribute('href');
      if (!id || id === '#') return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      const top = target.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top: Math.max(0, top), behavior: RM ? 'auto' : 'smooth' });
      history.pushState(null, '', id);
    });
  });

  let prevY = window.scrollY;
  function navLoop() {
    const y = window.scrollY;
    const mob = MOB();
    const open = document.body.classList.contains('m-open');
    const dark = navySecs.some((s) => {
      const r = s.getBoundingClientRect();
      return r.top <= 42 && r.bottom >= 42;
    });

    if (nav) {
      if (y - prevY > 4 && y > 650 && !open) nav.classList.add('hide');
      else if (prevY - y > 4 || y <= 80) nav.classList.remove('hide');
      nav.classList.toggle('dark', dark);
    }

    if (sticky && mob) {
      const hideSticky = contactSec && contactSec.getBoundingClientRect().top < window.innerHeight * 0.85;
      sticky.classList.toggle('on', y > window.innerHeight * 0.8 && !hideSticky && !open);
      const stRect = sticky.getBoundingClientRect();
      const stDark = navySecs.some((s) => {
        const r = s.getBoundingClientRect();
        return r.top <= stRect.top + 20 && r.bottom >= stRect.top + 20;
      });
      sticky.classList.toggle('on-dark', stDark);
    }

    /* Active nav link highlight */
    const mid = window.innerHeight * 0.35;
    let currentId = 'hero';
    sections.forEach((sec) => {
      const r = sec.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) currentId = sec.id;
    });
    navLinks.forEach((lnk) => {
      lnk.classList.toggle('active', lnk.getAttribute('href') === `#${currentId}`);
    });

    prevY = y;
    requestAnimationFrame(navLoop);
  }
  requestAnimationFrame(navLoop);
})();
