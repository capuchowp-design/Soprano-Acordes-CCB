/* Soprano e Acordes CCB — violão 3D (WebGL2), interface do projeto "Violão solo 3D"
 * que W encaminhou, adaptada ao aplicativo: biblioteca/modos/tom do Soprano,
 * letra embaixo da tablatura, verde-limão padrão com troca de cor, câmera que
 * acompanha/aproxima nas notas e bolinha de pingue-pongue pousando no som.
 * Acordes ao fundo = segundo violão invisível: só a corda do solo anima.
 * Exceção (pedido de W): no modo solo + tônica/baixo, o baixo TAMBÉM anima
 * no braço, com outra bolinha e outra cor, para destacar as notas dele. */
(function (G) {
  'use strict';
  const DH = (G.DH = G.DH || {});
  const isSolo = n => n.role === 'melody' || n.role === 'solo';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = v => v * v * (3 - 2 * v);
  const now_s = () => (G.performance ? G.performance.now() : Date.now()) / 1000;

  /* ---------- cor de destaque (verde-limão do exemplo, trocável) ---------- */
  let ACC = '#a6f01e', ACCV = [.65, .94, .12], RGB = '166,240,30', LIGHT = '219,249,165';
  DH.setAccent = hex => {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return ACC;
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    ACC = hex.toLowerCase(); ACCV = c.map(v => v / 255); RGB = c.join(',');
    LIGHT = c.map(v => Math.round(v + (255 - v) * .6)).join(',');
    if (G.document) G.document.documentElement.style.setProperty('--acc', ACC);
    return ACC;
  };
  DH.getAccent = () => ACC;
  /* cor do baixo: a mais distante da cor do solo, para destacar sempre */
  const BASS_PALETTE = ['#ff4d7a', '#2f9bff', '#f2b233', '#a56bff', '#19c98a', '#ff7a1a'];
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function bassColor() {
    const a = hexRgb(ACC); let best = BASS_PALETTE[0], bd = -1;
    for (const h of BASS_PALETTE) { const c = hexRgb(h); const d = (c[0]-a[0])**2 + (c[1]-a[1])**2 + (c[2]-a[2])**2; if (d > bd) { bd = d; best = h; } }
    return best;
  }
  DH.getBassColor = bassColor;
  /* mão direita do fingerstyle: p polegar (cordas graves), i indicador, m médio, a anelar */
  const RH_FINGERS = [
    { name: 'p', label: 'polegar', col: '#ff4d7a' },
    { name: 'i', label: 'indicador', col: '#2f9bff' },
    { name: 'm', label: 'médio', col: '#f2b233' },
    { name: 'a', label: 'anelar', col: '#a56bff' }];
  DH.RH_FINGERS = RH_FINGERS;
  const rhOf = n => n.s >= 3 ? 0 : n.s === 2 ? 1 : n.s === 1 ? 2 : 3;
  DH.rhOfNote = rhOf;
  /* Voz destacada no fingerstyle (seletor abaixo da legenda de cores):
     Baixo / Soprano / Acompanhamento — independente do dedo da mão direita
     (o soprano se divide entre i/m/a, então destacar por dedo não servia).
     Só a voz escolhida fica destacada (braço/tablatura/bolinha) e com som
     evidente; as outras duas ficam transparentes e com som mais baixo.
     Pressionar de novo volta todas. A legenda p/i/m/a é só legenda. */
  const VOICE_FILTERS = [
    { key: 'bass', label: 'Baixo', col: '#ff4d7a' },
    { key: 'soprano', label: 'Soprano', col: null }, // cor de destaque atual
    { key: 'inner', label: 'Acompanhamento', col: '#2f9bff' }];
  DH.VOICE_FILTERS = VOICE_FILTERS;
  const voiceOf = n => !n ? null : n.role === 'bass' ? 'bass' : isSolo(n) ? 'soprano' : 'inner';
  DH.voiceOfNote = voiceOf;
  let VOICE_SOLO = null;
  DH.getVoiceSolo = () => VOICE_SOLO;
  DH.setVoiceSolo = k => { VOICE_SOLO = VOICE_FILTERS.some(v => v.key === k) ? k : null; return VOICE_SOLO; };
  DH.voiceDim = n => (!VOICE_SOLO || VOICE_SOLO === voiceOf(n)) ? 1 : 0.14; // alfa das outras vozes
  /* prévia/próxima nota: mantém a cor, mas dessaturada (misturada com cinza);
     destaque cheio só na nota que está sendo tocada */
  DH.desatColor = (hex, amt) => { const c = hexRgb(hex), g = Math.round(.299 * c[0] + .587 * c[1] + .114 * c[2]);
    const m = c.map(v => Math.round(v + (g - v) * (amt === undefined ? .72 : amt)));
    return 'rgb(' + m.join(',') + ')'; };
  const rhRgb = k => hexRgb(RH_FINGERS[k].col).join(',');
  const rhLight = k => hexRgb(RH_FINGERS[k].col).map(v => Math.round(v + (255 - v) * .6)).join(',');
  const bassRgb = () => hexRgb(bassColor()).join(',');
  const bassLight = () => hexRgb(bassColor()).map(v => Math.round(v + (255 - v) * .6)).join(',');
  const bassVec = () => hexRgb(bassColor()).map(v => v / 255);

  /* ---------- matemática / geometria (do projeto 3D) ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => mul(a, 1 / Math.hypot(...a));
  function mmul(a, b) { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; }
  function look(e, t, up) { const z = nrm(sub(e, t)), x = nrm(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); }
  function persp(fov, a, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
  function ortho(s, n, f) { return new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); }
  const L = 36, fx = n => L * (1 - Math.pow(2, -n / 12)), XEND = fx(19);
  const neckHW = x => 1.62 + .030 * x, strZ = (s, x) => (-1 + s * 0.4) * (neckHW(x) - .22); // corda 0 = Mi aguda

  class Guitar3D {
    constructor(canvas) {
      this.c = canvas; this.x = canvas.getContext('2d');
      this.notes = []; this.mel = []; this.bass = []; this.mode = 'sacordes'; this.type = 'nylon'; this.capo = 0; this.camMode = 'left';
      this.fing = [1, 2, 3, 4].map(() => ({ a: 0, on: false }));
      this.introT0 = 0; this.introTitle = ''; this.introSub = ''; this.idx = 0; this.spb = 1; this.now = 0; this.last = -1;
      this.gl3 = G.document.createElement('canvas');
      this.gl = this.gl3.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: true });
      if (!this.gl) throw new Error('WebGL2 indisponível');
      this.buildScene(); this.resize();
    }
    resize() {
      const r = this.c.getBoundingClientRect(); const cw = r.width || 405, ch = r.height || 560;
      const dpr = Math.min(2, G.devicePixelRatio || 1, Math.sqrt(720 * 1280 / (cw * ch))); // teto 720x1280 do modelo: sem tranco no celular
      const w = Math.max(300, Math.round(cw * dpr)), h = Math.max(300, Math.round(ch * dpr));
      if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; this.gl3.width = w; this.gl3.height = h; this.allocTargets(); this.bgLayer = null; }
      this.W = w; this.H = h;
    }
    setCamMode(m) { this.camMode = m; }
    setNotes(notes, opts) { this.notes = notes.slice().sort((a, b) => a.t - b.t); this.mel = this.notes.filter(isSolo); this.mode = opts.mode || 'sacordes';
      // baixo só anima no modo solo + tônica/baixo; nos acordes ao fundo segue invisível
      this.bass = this.mode === 'simple' ? this.notes.filter(n => n.role === 'bass') : [];
      // fingerstyle: TODAS as notas animam, repartidas pelos 4 dedos da mão direita
      this.finger = this.mode === 'full' ? [[], [], [], []] : null;
      if (this.finger) for (const n of this.notes) this.finger[rhOf(n)].push(n);
      this.type = opts.type; this.capo = opts.capo || 0; this.idx = 0; this.reset(); }
    startIntro(title, sub) { this.introT0 = now_s(); this.introTitle = title || ''; this.introSub = sub || ''; }
    introElapsed() { return this.introT0 ? now_s() - this.introT0 : 99; }
    reset() { this.idx = 0; this.camFocus = null; this.camSpan = 0; this.camVel = 0; }
    absFret(n) { return this.capo + n.f; } // corda solta com capo soa na casa do capo, não na pestana
    notePos(n) { const f = this.absFret(n); const x = f === 0 ? -.85 : fx(f - 1) * .28 + fx(f) * .72; return [x, .36, strZ(n.s, Math.max(x, 0))]; }

    buildScene() {
      const gl = this.gl, meshes = this.meshes = [];
      const mesh = (P, N, UV, mat, col, extra = {}) => {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        [[P, 3], [N, 3], [UV, 2]].forEach(([d, n], i) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
        const m = Object.assign({ vao, n: P.length / 3, mat, col, glow: 0 }, extra); meshes.push(m); return m;
      };
      const builder = () => { const P = [], N = [], U = []; return { P, N, U,
        tri(a, b, c, na, nb, nc, ua = [0, 0], ub = [0, 0], uc = [0, 0]) { P.push(...a, ...b, ...c); N.push(...na, ...nb, ...nc); U.push(...ua, ...ub, ...uc); },
        quad(a, b, c, d, n, u) { n = n || nrm(cross(sub(b, a), sub(c, a))); u = u || [[a[0], a[2]], [b[0], b[2]], [c[0], c[2]], [d[0], d[2]]]; this.tri(a, b, c, n, n, n, u[0], u[1], u[2]); this.tri(a, c, d, n, n, n, u[0], u[2], u[3]); } }; };
      function tube(B, pts, r, seg = 14, caps = true) {
        const rings = [];
        for (let i = 0; i < pts.length; i++) { const d = nrm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
          const a = nrm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), b = cross(d, a), R = typeof r === 'function' ? r(i) : r, ring = [];
          for (let j = 0; j <= seg; j++) { const t = j / seg * Math.PI * 2, n = add(mul(a, Math.cos(t)), mul(b, Math.sin(t))); ring.push([add(pts[i], mul(n, R)), n, [i, j / seg]]); } rings.push({ ring, d }); }
        for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const a = rings[i].ring[j], b = rings[i + 1].ring[j], c = rings[i + 1].ring[j + 1], d = rings[i].ring[j + 1]; B.tri(a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]); B.tri(a[0], c[0], d[0], a[1], c[1], d[1], a[2], c[2], d[2]); }
        if (caps) for (const [k, s] of [[0, -1], [rings.length - 1, 1]]) { const { ring, d } = rings[k], n = mul(d, s); for (let j = 0; j < seg; j++) B.tri(pts[k], ring[j][0], ring[j + 1][0], n, n, n); }
      }
      function slab(B, poly, y0, y1, bev) {
        const n = poly.length, c = poly.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
        const ins = poly.map(p => { const d = [c[0] - p[0], c[1] - p[1]], l = Math.hypot(...d); return [p[0] + d[0] / l * bev, p[1] + d[1] / l * bev]; });
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = poly[i], b = poly[j];
          B.tri([c[0], y1, c[1]], [ins[i][0], y1, ins[i][1]], [ins[j][0], y1, ins[j][1]], [0, 1, 0], [0, 1, 0], [0, 1, 0], c, ins[i], ins[j]);
          let en = nrm([b[1] - a[1], 0, a[0] - b[0]]); if ((a[0] + b[0]) / 2 * en[0] + (a[1] + b[1]) / 2 * en[2] < c[0] * en[0] + c[1] * en[2]) en = mul(en, -1);
          const m = nrm(add(en, [0, 1, 0]));
          B.quad([ins[i][0], y1, ins[i][1]], [a[0], y1 - bev, a[1]], [b[0], y1 - bev, b[1]], [ins[j][0], y1, ins[j][1]], m);
          B.quad([a[0], y1 - bev, a[1]], [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1 - bev, b[1]], en); }
      }
      const M = (B, mat, col, e) => mesh(B.P, B.N, B.U, mat, col, e);
      // espelho levemente abaulado, filetes e braço
      { let B = builder(); const nx = 40, nz = 16; const pt = (i, j) => { const x = XEND * i / nx, w = neckHW(x), z = -w + 2 * w * j / nz; return [x, -.06 * (z / w) ** 2, z]; };
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) B.quad(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), [0, 1, 0]); M(B, 1, [.050, .022, .013]);
        for (const s of [-1, 1]) { B = builder(); tube(B, [[0, -.13, s * (neckHW(0) + .02)], [XEND, -.13, s * (neckHW(XEND) + .02)]], .085, 10); M(B, 0, [.50, .27, .23]); }
        B = builder(); slab(B, [[0, -neckHW(0)], [XEND, -neckHW(XEND)], [XEND, neckHW(XEND)], [0, neckHW(0)]], -1.0, -.12, .3); M(B, 1, [.13, .055, .025]); }
      for (let n = 1; n <= 19; n++) { const x = fx(n), w = neckHW(x), B = builder(), p = []; for (let j = 0; j <= 12; j++) { const z = -w + 2 * w * j / 12; p.push([x, .015 - .06 * (z / w) ** 2, z]); } tube(B, p, .075, 12); M(B, 2, [.83, .76, .68]); }
      { const B = builder(); slab(B, [[-.34, -neckHW(0) - .03], [0, -neckHW(0) - .03], [0, neckHW(0) + .03], [-.34, neckHW(0) + .03]], -.2, .2, .07); M(B, 0, [.80, .70, .52]); }
      // capotraste 3D (um por casa 1-7; só o da casa escolhida é desenhado)
      for (let cp = 1; cp <= 7; cp++) {
        const cx = fx(cp) - .22, w = neckHW(cx);
        let B = builder(); tube(B, [[cx, .42, -w - .28], [cx, .50, -w * .5], [cx, .52, 0], [cx, .50, w * .5], [cx, .42, w + .28]], .17, 14); M(B, 0, [.035, .035, .04], { capo: cp }); // barra sobre as cordas
        B = builder(); tube(B, [[cx, .46, -w - .28], [cx, -.35, -w - .34], [cx, -.95, -w - .18]], .13, 12); M(B, 0, [.05, .05, .055], { capo: cp }); // braço lateral
        B = builder(); tube(B, [[cx, .46, w + .28], [cx, -.30, w + .36]], .12, 12); M(B, 2, [.62, .64, .66], { capo: cp }); // dobradiça metálica
        B = builder(); tube(B, [[cx, -.95, -w - .18], [cx + .55, -1.35, -w - .05], [cx + 1.25, -1.45, -w + .15]], i => [.14, .17, .10][i], 12); M(B, 0, [.04, .04, .045], { capo: cp }); // alavanca embaixo do braço
        B = builder(); slab(B, [[cx - .16, -w - .05], [cx + .16, -w - .05], [cx + .16, w + .05], [cx - .16, w + .05]], .18, .34, .05); M(B, 0, [.16, .13, .10], { capo: cp }); // borracha pressionando
      }
      const disc = (x, z, r, y, col, mat) => { const B = builder(), p = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; p.push([x + r * Math.cos(a), z + r * Math.sin(a)]); } slab(B, p, y - .05, y, .02); M(B, mat, col); };
      for (const n of [3, 5, 7, 9, 15, 17]) disc((fx(n - 1) + fx(n)) / 2, 0, .2, .012, [.50, .47, .40], 0);
      for (const z of [-.75, .75]) disc((fx(11) + fx(12)) / 2, z, .2, .012, [.50, .47, .40], 0);
      // cabeça + tarraxas
      const HS = [[-.3, -1.66], [-1.6, -1.95], [-7.2, -2.45], [-7.7, -1.6], [-7.45, 0], [-7.7, 1.6], [-7.2, 2.45], [-1.6, 1.95], [-.3, 1.66]];
      { let B = builder(); slab(B, HS, -.75, -.08, .16); M(B, 1, [.009, .008, .009]); B = builder(); slab(B, HS.map(p => [p[0], p[1] * 1.012]), -.95, -.76, .05); M(B, 1, [.16, .07, .03]); }
      const posts = [[-2.0, -1.35], [-3.8, -1.55], [-5.6, -1.75], [-5.6, 1.75], [-3.8, 1.55], [-2.0, 1.35]];
      for (let s = 0; s < 6; s++) {
        const [px, pz] = posts[s], side = Math.sign(pz), chrome = [.72, .74, .76];
        disc(px, pz, .36, -.02, chrome, 2); let B = builder(); tube(B, [[px, -.08, pz], [px, .55, pz], [px, .62, pz], [px, .95, pz], [px, 1.0, pz]], i => [.17, .17, .24, .19, .1][i], 18); M(B, 2, chrome);
        const wound = s > 1;
        if (wound) { const c = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 2 * 4; c.push([px + .205 * Math.cos(a), .18 + .3 * i / 80, pz + .205 * Math.sin(a)]); } B = builder(); tube(B, c, .036, 8); M(B, 2, [.66, .45, .27]); }
        const edge = 1.95 + (-px - 1.6) * .09; B = builder(); tube(B, [[px, -.45, pz], [px, -.45, side * (edge + .75)]], .13, 12); M(B, 2, chrome);
        B = builder(); const z0 = side * (edge + .65), z1 = side * (edge + 1.55); tube(B, [[px, -.45, z0], [px, -.45, z0 + side * .15], [px, -.45, z0 + side * .35], [px, -.45, z1 - side * .15], [px, -.45, z1]], i => [.2, .4, .5, .46, .26][i], 20); M(B, 2, chrome);
        const r = [.021, .026, .036, .047, .060, .072][s], col = wound ? (s > 2 ? [.62, .43, .27] : [.66, .50, .32]) : [.80, .80, .82];
        B = builder(); tube(B, [[px, .38, pz - side * .18], [-.14, .27, strZ(s, 0)]], r, 8); M(B, wound ? 3 : 2, col);
        B = builder(); tube(B, [[-.14, .27, strZ(s, 0)], [0, .27, strZ(s, 0)], [XEND + 1, .34, strZ(s, XEND + 1)]], r, 10); M(B, wound ? 3 : 2, col, { str: s });
      }
      // sem caixa: igual ao modelo, praticamente só o braço grande
      // textura procedural de madeira
      const makeTex = (w, h, paint) => { const c = G.document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
        const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      this.woodTex = makeTex(2048, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
        const streak = (n, len, wid, al) => { for (let i = 0; i < n; i++) { const y = rnd() * h, x = rnd() * w, l = len * (.3 + rnd()), v = rnd() < .5 ? 30 : 215, a = rnd() * 6; g.strokeStyle = `rgba(${v},${v},${v},${al * (.3 + rnd())})`; g.lineWidth = wid * (.4 + rnd()); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * .33, y + a - 3, x + l * .66, y + rnd() * 6 - 3, x + l, y + rnd() * 8 - 4); g.stroke(); } };
        streak(260, 900, 16, .16); streak(1400, 420, 3, .3); streak(5000, 60, 1.2, .4);
        for (let i = 0; i < 14000; i++) { g.fillStyle = `rgba(15,15,15,${.25 + rnd() * .5})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 9, 1); } });
      // shaders
      const VS = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 u;uniform mat4 VP,SV;out vec3 P,N;out vec2 U;out vec4 S;
void main(){P=p;N=n;U=u;S=SV*vec4(p,1);gl_Position=VP*vec4(p,1);}`;
      const FS = `#version 300 es
precision highp float;precision highp sampler2DShadow;in vec3 P,N;in vec2 U;in vec4 S;uniform vec3 eye,col,acc,gpos,bacc,bpos;uniform int mat;uniform float glow,glowB,gamt,bamt;uniform sampler2DShadow sm;uniform sampler2D wood;out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float box(vec3 r,vec3 d,float k){return pow(max(dot(r,normalize(d)),0.),k);}
vec3 env(vec3 r,float rough){float a=smoothstep(-.4,.9,r.y);vec3 c=mix(vec3(.035,.022,.015),vec3(.30,.32,.38),a);
 float k=mix(60.,5.,rough);c+=vec3(3.2,2.85,2.4)*box(r,vec3(-.45,.75,-.4),k);c+=vec3(.8,1.05,1.5)*box(r,vec3(.7,.35,.6),k*.6);c+=vec3(1.6,1.1,.7)*box(r,vec3(-.8,.2,.55),k);
 c+=vec3(1.1,1.05,1.0)*smoothstep(.09,0.,abs(r.y-.32+.08*sin(r.x*5.)))*(1.-rough);c*=1.-.6*smoothstep(.12,0.,abs(r.y-.08));return c;}
float D(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d+1e-5);}
const vec2 PD[16]=vec2[](vec2(-.94,-.4),vec2(.95,-.77),vec2(-.09,-.93),vec2(.34,.29),vec2(-.92,.46),vec2(-.82,-.88),vec2(-.38,.28),vec2(.97,.76),vec2(.44,-.98),vec2(.54,-.47),vec2(-.26,-.42),vec2(.79,.19),vec2(-.24,.99),vec2(-.81,.01),vec2(.2,.79),vec2(.14,-.14));
void main(){vec3 n=normalize(N),v=normalize(eye-P);if(dot(n,v)<0.)n=-n;vec3 base=col;float rough=.45,metal=0.,spec=.04,ao=1.,coat=0.;
 if(mat==1){vec2 uv=vec2(P.x/26.,(P.z+P.y*.7)/6.5);float g=texture(wood,uv).r,g2=texture(wood,uv*vec2(2.3,1.7)+.31).r;
  float gx=texture(wood,uv+vec2(0,.004)).r;float t=g*.7+g2*.3;base=col*(.25+1.5*t)+vec3(.012,.004,0.)*smoothstep(.55,.8,g2);
  n=normalize(n+vec3(0.,0.,(g-gx)*.5));rough=.68-.15*t;spec=.012;}
 if(mat==0){base=col*(.9+.16*nz(P.xz*9.)+.08*nz(P.xz*40.));rough=.2;coat=.25;}
 if(mat==2){metal=1.;rough=.14+.2*nz(P.xz*vec2(3.,30.));base*=.9+.15*nz(vec2(P.x*60.,P.z*4.));}
 if(mat==3){metal=1.;rough=.27;float w=sin(P.x*105.+atan(n.z,n.y)*1.);base*=.62+.5*w*.8;n=normalize(n+vec3(.45*w,0,0));}
 if(mat==1&&P.y>-.2&&P.x>-.1&&P.x<19.){float d=99.;for(int i=0;i<20;i++){float fx=36.*(1.-pow(2.,-float(i)/12.));d=min(d,abs(P.x-fx)-(i==0?0.:.07));}ao*=.45+.55*smoothstep(0.,.28,d);
  float hw=1.62+.030*P.x;ao*=1.-.45*smoothstep(hw-.3,hw,abs(P.z));}
 vec3 sc=S.xyz/S.w*.5+.5;float sh=0.,rot=h(gl_FragCoord.xy)*6.283;mat2 R=mat2(cos(rot),sin(rot),-sin(rot),cos(rot));
 for(int i=0;i<8;i++)sh+=texture(sm,vec3(sc.xy+R*PD[i*2]*.0026,sc.z-.0017));sh/=8.;
 float nv=max(dot(n,v),.001);vec3 F0=mix(vec3(spec),base,metal);vec3 F=F0+(1.-F0)*pow(1.-nv,5.)*(metal>0.?1.:.4);
 vec3 c=base*(1.-metal)*mix(vec3(.13,.09,.07),vec3(.30,.34,.44),n.y*.5+.5)*ao;
 vec3 LD[3]=vec3[](normalize(vec3(-.35,.85,-.4)),normalize(vec3(.75,.35,.55)),normalize(vec3(-.8,.3,.5)));
 vec3 LC[3]=vec3[](vec3(2.7,2.4,2.0),vec3(.45,.72,1.25),vec3(.75,.45,.25));
 for(int i=0;i<3;i++){float nl=max(dot(n,LD[i]),0.);vec3 hv=normalize(LD[i]+v);float s_=i==0?sh:mix(.6,1.,sh);
  c+=(base*(1.-metal)+F*min(D(max(dot(n,hv),0.),max(rough*rough,.03))*.55,9.))*LC[i]*nl*s_*ao;}
 c+=F*env(reflect(-v,n),rough)*(metal>0.?1.1:.5*(1.-rough))*mix(.55,1.,sh)*mix(1.,ao,.6);
 c+=coat*pow(1.-nv,3.)*env(reflect(-v,n),.05);
 vec3 tl=gpos+vec3(0,.7,0)-P;float dl=length(tl);c+=acc*gamt*(base*3.+F*.8)*max(dot(n,tl/dl),.1)/(1.+dl*dl*.9);
 vec3 tb=bpos+vec3(0,.7,0)-P;float db=length(tb);c+=bacc*bamt*(base*3.+F*.8)*max(dot(n,tb/db),.1)/(1.+db*db*.9);
 c+=glow*(acc*1.7+vec3(.6))+glowB*(bacc*1.7+vec3(.6));
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
 o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1);}`;
      const PVS = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
      const PFS = `#version 300 es
precision highp float;in vec2 uv;uniform sampler2D ct,dt;uniform vec2 res;uniform float fd;out vec4 o;
float lin(float d){return 240./(121.-(d*2.-1.)*119.);}
float coc(vec2 p){float d=texture(dt,p).r;return d>.9999?0.:clamp((abs(lin(d)-fd)-2.2)*.75,0.,6.5);}
void main(){float r=coc(uv);vec4 s=texture(ct,uv);float w=1.;
 for(int i=1;i<16;i++){float a=float(i)*2.39996,k=sqrt(float(i)/16.);vec2 q=uv+vec2(cos(a),sin(a))*k*max(r,1.)/res;
  float ww=smoothstep(0.,1.,max(r,coc(q))-.2);s+=texture(ct,q)*ww;w+=ww;}
 o=s/w;}`;
      const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); return p; };
      this.main = prog(VS, FS); this.depth = prog(VS, `#version 300 es\nprecision highp float;void main(){}`); this.post = prog(PVS, PFS);
      const SM = 1024; this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
      for (const [k, v] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v);
      this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
      this.SM = SM;
    }
    allocTargets() {
      const gl = this.gl, W = this.gl3.width, H = this.gl3.height;
      if (!this.msF) { this.msF = gl.createFramebuffer(); this.rsF = gl.createFramebuffer(); }
      const rb = (fmt, att) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 2, fmt, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, att, gl.RENDERBUFFER, r); };
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.msF); rb(gl.RGBA8, gl.COLOR_ATTACHMENT0); rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
      const rt = (int, att, filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, int, W, H); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.framebufferTexture2D(gl.FRAMEBUFFER, att, gl.TEXTURE_2D, t, 0); return t; };
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.rsF); this.colT = rt(gl.RGBA8, gl.COLOR_ATTACHMENT0, gl.LINEAR); this.depT = rt(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, gl.NEAREST);
    }
    /* câmera do modelo: abertura violão deitado → inclina/foca no braço;
       tocando, acompanha e aproxima nas notas (zoom nas casas altas) */
    camera(focus, u, drift) {
      // parâmetros EXATOS do código modelo: capa (braço deitado) -> gira p/ diagonal
      const lerp = (a, b, k) => a + (b - a) * k, lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
      const t = lerp3([2.5 + drift * .6, 0, 0], [focus, 0, 0], u);
      const dir = nrm(lerp3([-.75 + drift * .05, .5, -.55], [.34, 1, .62], u)), dist = lerp(27 - drift, 35 + Math.min(16, (this.focusSpan || 0) * 2.2), u); // afasta p/ caber a região inteira
      let eye = add(t, mul(dir, dist));
      const fwd = nrm(sub(t, eye)), ref = Math.abs(fwd[2]) > .95 ? [1, 0, 0] : [0, 0, -1], r0 = nrm(cross(fwd, ref)), u0 = cross(r0, fwd);
      const ang = Math.atan2(dot([1, 0, 0], u0), dot([1, 0, 0], r0)), want = lerp(-118 + drift * 3, -53, u) * Math.PI / 180, roll = ang - want;
      const up = add(mul(u0, Math.cos(roll)), mul(r0, -Math.sin(roll))), right = cross(fwd, up);
      const tt = add(t, add(mul(up, lerp(1, 5.5 - Math.min(2.8, (this.focusSpan || 0) * .55), u)), mul(right, lerp(0, -.7, u))));
      this.EYE = add(tt, sub(eye, t)); this.FDIST = Math.hypot(...sub(t, eye)) - lerp(1.5, 0, u);
      this.VP = mmul(persp(34 * Math.PI / 180, this.W / this.H, 1, 120), look(this.EYE, tt, up));
    }
    project(p) { const VP = this.VP, v = [0, 1, 2, 3].map(i => VP[i] * p[0] + VP[4 + i] * p[1] + VP[8 + i] * p[2] + VP[12 + i]); return [(v[0] / v[3] * .5 + .5) * this.W, (.5 - v[1] / v[3] * .5) * this.H, v[3]]; }
    render3d(focus, glow, glowB, u, drift, gp, gamt, bp, bamt) { const lerpC = (k, f) => 2 + (f - 1 - 2) * k;
      const gl = this.gl, W = this.W, H = this.H; if (!this.UC) this.UC = new Map(); const U = (p, n) => { const k = p === this.main ? 'm' + n : p === this.post ? 'p' + n : 'd' + n; if (!this.UC.has(k)) this.UC.set(k, gl.getUniformLocation(p, n)); return this.UC.get(k); };
      this.camera(focus, u, drift); const c = lerpC(u, focus);
      const SV = mmul(ortho(15, 1, 60), look(add([c, 0, 0], mul(nrm([-.35, .85, -.4]), 30)), [c, 0, 0], [1, 0, 0]));
      gl.enable(gl.DEPTH_TEST);
      for (const [p, f, w, h] of [[this.depth, this.fb, this.SM, this.SM], [this.main, this.msF, W, H]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.useProgram(p); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(U(p, 'VP'), false, p === this.depth ? SV : this.VP); gl.uniformMatrix4fv(U(p, 'SV'), false, SV);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, p === this.main ? this.tex : null);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, p === this.main ? this.woodTex : null);
        if (p === this.main) { gl.uniform1i(U(p, 'sm'), 0); gl.uniform1i(U(p, 'wood'), 1); gl.uniform3fv(U(p, 'eye'), this.EYE); gl.uniform3fv(U(p, 'acc'), ACCV); gl.uniform3fv(U(p, 'gpos'), gp); gl.uniform1f(U(p, 'gamt'), gamt); gl.uniform3fv(U(p, 'bacc'), bassVec()); gl.uniform3fv(U(p, 'bpos'), bp || [0,0,0]); gl.uniform1f(U(p, 'bamt'), bamt || 0); }
        for (const m of this.meshes) { if (m.capo && m.capo !== this.capo) continue; if (p === this.main) { gl.uniform3fv(U(p, 'col'), m.col); gl.uniform1i(U(p, 'mat'), m.mat); gl.uniform1f(U(p, 'glow'), m.str === undefined ? 0 : glow[m.str]); gl.uniform1f(U(p, 'glowB'), m.str === undefined ? 0 : (glowB[m.str] || 0)); } gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
      }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.rsF); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); gl.useProgram(this.post); gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.colT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.depT);
      gl.uniform1i(U(this.post, 'ct'), 0); gl.uniform1i(U(this.post, 'dt'), 1); gl.uniform2f(U(this.post, 'res'), W, H); gl.uniform1f(U(this.post, 'fd'), this.FDIST); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
    }
    focusAt(now) {
      // foco suave nas próximas notas do solo (câmera acompanha/aproxima, igual ao modelo)
      let s = 0, w = 0, lo = 99, hi = 0;
      for (const n of this.mel) { const d = (n.t - now) * this.spb; if (d < -1.2 || d > 3.2) continue;
        const f = this.absFret(n), k = Math.exp(-Math.pow((d - .35) / 1.15, 2)) + 1.2 * Math.exp(-Math.pow((d - .7) / .85, 2)); // peso contínuo, sem degrau
        s += k * fx(f); w += k; if (d >= -1.2 && d < 2.2) { lo = Math.min(lo, f); hi = Math.max(hi, f); } }
      const focusExtra = this.finger ? this.notes.filter(n => !isSolo(n)) : this.bass;
      for (const n of focusExtra) { const d = (n.t - now) * this.spb; if (d < -1.2 || d > 3.2) continue; // baixo/dedilhado entra no enquadramento (peso menor)
        const f = this.absFret(n), k = .45 * Math.exp(-Math.pow((d - .35) / 1.15, 2));
        s += k * fx(f); w += k; if (d >= -1.2 && d < 2.2) { lo = Math.min(lo, f); hi = Math.max(hi, f); } }
      let focus = w > 1e-4 ? s / w : fx(3), span = 0;
      if (hi > 0) { focus = focus * .35 + fx((lo + 2 * hi) / 3) * .65; span = hi - lo; } // enquadra ida e volta, peso na casa alta
      this.spanTarget = span;
      return clamp(focus, fx(2), fx(12.5)) * .95 - .6;
    }
    update(now, dt, spb) {
      this.spb = spb || 1; this.now = now; this.resize();
      const x2 = this.x, W = this.W, H = this.H;
      const intro = this.introT0 ? this.introElapsed() : 99;
      const m = clamp((intro - 2.5) / 1.9, 0, 1), u = m < .5 ? 4 * m * m * m : 1 - Math.pow(-2 * m + 2, 3) / 2;
      const drift = Math.min(intro, 2.5) / 2.5;
      this.panelK = clamp((intro - 3.7) / .7, 0, 1); this.coverA = clamp((3.2 - intro) / .7, 0, 1); this.introT = intro;
      // nota atual / próxima do solo (acordes = segundo violão invisível)
      let i = -1; while (i + 1 < this.mel.length && this.mel[i + 1].t <= now + 1e-6) i++;
      const n = this.mel[i], nx = this.mel[i + 1];
      const glow = [0, 0, 0, 0, 0, 0]; let en = 0, age = 0;
      if (n) { age = (now - n.t) * this.spb; en = age < Math.max(n.hold, .3) * this.spb + .25 ? Math.exp(-age * .9) : 0; glow[n.s] = .75 * en; }
      // baixo: só existe animado no modo solo + tônica/baixo (this.bass vazio nos demais)
      let bi = -1; while (bi + 1 < this.bass.length && this.bass[bi + 1].t <= now + 1e-6) bi++;
      const bn = this.bass[bi], bnx = this.bass[bi + 1];
      const glowB = [0, 0, 0, 0, 0, 0]; let ben = 0, bage = 0;
      if (bn) { bage = (now - bn.t) * this.spb; ben = bage < Math.max(bn.hold, .3) * this.spb + .25 ? Math.exp(-bage * .9) : 0; glowB[bn.s] = .75 * ben; }
      const BC = bassColor(), BRGB = bassRgb(), BLIGHT = bassLight();
      // fingerstyle: nota atual/próxima de CADA dedo da mão direita
      this.fstate = null;
      if (this.finger) { this.fstate = this.finger.map((list, fk) => {
        let j = -1; while (j + 1 < list.length && list[j + 1].t <= now + 1e-6) j++;
        const cur = list[j], nxt = list[j + 1];
        const a2 = cur ? (now - cur.t) * this.spb : 9;
        const e2 = cur && a2 < Math.max(cur.hold, .3) * this.spb + .25 ? Math.exp(-a2 * .9) : 0;
        if (cur && e2 > 0) glow[cur.s] = Math.max(glow[cur.s], .75 * e2 * DH.voiceDim(cur));
        return { list, j, cur, nxt, age: a2, en: e2 }; }); }
      const fT = this.focusAt(now), dtc = clamp(dt || .016, .001, .05);
      if (this.camFocus == null || u < .98) { this.camFocus = fT; this.camVel = 0; this.camSpan = this.spanTarget || 0; }
      else { const om = 3.2, e = Math.exp(-om * dtc); // mola criticamente amortecida: zoom natural, contínuo, sem tranco
        const d0 = this.camFocus - fT, tmp = (this.camVel + om * d0) * dtc;
        this.camFocus = fT + (d0 + tmp) * e; this.camVel = (this.camVel - om * tmp) * e;
        this.camSpan += ((this.spanTarget || 0) - this.camSpan) * (1 - Math.exp(-dtc / .45)); }
      this.focusSpan = this.camSpan;
      this.render3d(this.camFocus, glow, glowB, u, drift, n ? this.notePos(n) : [0, 0, 0], n ? en * u : 0, bn ? this.notePos(bn) : [0, 0, 0], bn ? ben * u : 0);
      // fundo do modelo + violão 3D composto no canvas visível (gravação captura daqui)
      if (!this.bgLayer || this.bgAcc !== ACC) { // fundo estático em cache (antes: gradientes+bokeh a cada quadro)
        this.bgAcc = ACC; const bc = this.bgLayer = G.document.createElement('canvas'); bc.width = W; bc.height = H; const b = bc.getContext('2d');
        const bg = b.createRadialGradient(W * 520/720, H * 560/1280, 40 * W/720, W/2, H/2, 900 * W/720);
        bg.addColorStop(0, '#4d5262'); bg.addColorStop(.45, '#2b2e37'); bg.addColorStop(1, '#121319');
        b.fillStyle = bg; b.fillRect(0, 0, W, H);
        const wash = b.createRadialGradient(0, H * 1100/1280, 20 * W/720, 0, H * 1100/1280, 620 * W/720);
        wash.addColorStop(0, `rgba(${RGB},.16)`); wash.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = wash; b.fillRect(0, 0, W, H);
        let q = 11; const r2 = () => (q = (q * 16807) % 2147483647) / 2147483647;
        for (let k = 0; k < 14; k++) { const bx = r2() * W, by = H * (380 + r2() * 880) / 1280, br = (14 + r2() * 46) * W / 720, c = k % 3 ? RGB : '255,190,120';
          const g2 = b.createRadialGradient(bx, by, br * .55, bx, by, br); g2.addColorStop(0, `rgba(${c},${.035 + r2() * .04})`); g2.addColorStop(1, `rgba(${c},0)`); b.fillStyle = g2; b.fillRect(bx - br - 10, by - br, br * 2 + 20, br * 2); }
        const vg = b.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .68);
        vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); this.vig = vg;
      }
      x2.drawImage(this.bgLayer, 0, 0);
      // sombra do violão via cópia reduzida (shadowBlur em tela cheia travava)
      if (!this.shC) { this.shC = G.document.createElement('canvas'); this.shC.width = 180; this.shC.height = 320; }
      const shx = this.shC.getContext('2d'); shx.clearRect(0, 0, 180, 320); shx.drawImage(this.gl3, 0, 0, 180, 320);
      shx.globalCompositeOperation = 'source-in'; shx.fillStyle = 'rgba(0,0,0,.55)'; shx.fillRect(0, 0, 180, 320); shx.globalCompositeOperation = 'source-over';
      x2.save(); x2.imageSmoothingQuality = 'high'; x2.drawImage(this.shC, -34 * W/720, 48 * W/720, W, H); x2.restore();
      x2.drawImage(this.gl3, 0, 0);
      if (!this.bloom) { this.bloom = G.document.createElement('canvas'); this.bloom.width = 90; this.bloom.height = 160; }
      const bx2 = this.bloom.getContext('2d');
      bx2.clearRect(0, 0, 90, 160); bx2.drawImage(this.gl3, 0, 0, 90, 160);
      bx2.globalCompositeOperation = 'multiply'; bx2.drawImage(this.bloom, 0, 0); bx2.drawImage(this.bloom, 0, 0); bx2.globalCompositeOperation = 'source-over';
      x2.save(); x2.globalCompositeOperation = 'lighter'; x2.globalAlpha = .3; x2.imageSmoothingQuality = 'high'; x2.drawImage(this.bloom, 0, 0, W, H); x2.restore();
      const S = W / 720;
      const txt = (s, px, py, size, color, weight = 600, align = 'center') => { x2.font = `${weight} ${size * S}px "DM Sans",system-ui,sans-serif`; x2.fillStyle = color; x2.textAlign = align; x2.textBaseline = 'middle'; x2.fillText(s, px, py); };
      x2.save(); x2.globalCompositeOperation = 'lighter';
      const stringGlow = (note, e, a, col, rgb, light) => {
        if (!(e > .02 && u > .98 && note)) return;
        x2.shadowColor = col; x2.shadowBlur = 22 * S; x2.strokeStyle = `rgba(${rgb},${.55 * e})`; x2.lineWidth = 5 * S; x2.beginPath();
        const x0 = Math.max(0, this.notePos(note)[0]);
        for (let k = 0; k <= 12; k++) { const xx = x0 + (XEND - x0) * k / 12, p = this.project([xx, .3, strZ(note.s, xx)]); k ? x2.lineTo(p[0], p[1]) : x2.moveTo(p[0], p[1]); } x2.stroke();
        const p = this.project(this.notePos(note)), g = x2.createRadialGradient(p[0], p[1], 4, p[0], p[1], 85 * S);
        g.addColorStop(0, `rgba(${rgb},${.6 * e})`); g.addColorStop(1, `rgba(${rgb},0)`); x2.fillStyle = g; x2.fillRect(p[0] - 90 * S, p[1] - 90 * S, 180 * S, 180 * S);
        const rp = (a * 1.6) % 1; if (a < .62) { x2.strokeStyle = `rgba(${light},${1 - a / .62})`; x2.lineWidth = 3 * S; x2.beginPath(); x2.ellipse(p[0], p[1], (24 + rp * 42) * S, (24 + rp * 42) * .7 * S, -.15, 0, 7); x2.stroke(); }
      };
      if (this.fstate) this.fstate.forEach((f, k) => stringGlow(f.cur, f.en * DH.voiceDim(f.cur), f.age, RH_FINGERS[k].col, rhRgb(k), rhLight(k)));
      else { stringGlow(bn, ben, bage, BC, BRGB, BLIGHT); // corda do baixo, na cor dele
        stringGlow(n, en, age, ACC, RGB, LIGHT); }
      x2.restore();
      // números das casas
      x2.save(); x2.globalAlpha = clamp((u - .8) * 5, 0, 1);
      for (let k = 1; k <= 14; k++) { const xx = (fx(k - 1) + fx(k)) / 2, p = this.project([xx, 0, -neckHW(xx) - .85]); const on = n && this.absFret(n) === k && en > .1; const onB = bn && this.absFret(bn) === k && ben > .1; const isCapo = k === this.capo;
        if (isCapo) { x2.save(); x2.strokeStyle = ACC; x2.lineWidth = 3 * S; x2.beginPath(); x2.arc(p[0], p[1], 26 * S, 0, 7); x2.stroke(); x2.restore(); }
        txt(k, p[0], p[1], on || onB || isCapo ? 40 : 31, on || isCapo ? ACC : onB ? BC : (this.capo && k < this.capo ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.55)'), 700); }
      x2.restore();
      // FINGERSTYLE: marcadores de todas as notas, cor = dedo da mão direita (p/i/m/a)
      if (this.fstate) {
        const fseen = new Set(), flist = [];
        this.fstate.forEach((f, k) => {
          if (f.cur && f.en > .05) { flist.push([f.cur, k, true]); fseen.add(k + ':' + f.cur.s + '_' + f.cur.f); }
          for (let j = f.j + 1; j < f.list.length && (f.list[j].t - now) * this.spb < 4.5; j++) {
            const mm = f.list[j], key = k + ':' + mm.s + '_' + mm.f;
            if (!fseen.has(key)) { fseen.add(key); flist.push([mm, k, false, (mm.t - now) * this.spb]); } }
        });
        for (const [mm, k, on, d] of flist.reverse()) {
          const col = RH_FINGERS[k].col, colPrev = DH.desatColor(col), p = this.project(this.notePos(mm)), s = clamp(38 / p[2], .95, 1.3) * S;
          // próxima nota = prévia discreta (transparente e dessaturada); tocando = destaque cheio
          x2.globalAlpha = (on ? 1 : .40 * clamp((4.5 - d) / 1.2, 0, 1)) * clamp((u - .8) * 5, 0, 1) * DH.voiceDim(mm);
          x2.beginPath(); x2.ellipse(p[0], p[1], 23 * s, 17 * s, -.15, 0, 7);
          x2.fillStyle = on ? col : '#10131a'; x2.fill(); x2.lineWidth = (on ? 3 : 2) * S; x2.strokeStyle = on ? '#fff' : colPrev; x2.stroke();
          x2.save(); x2.translate(p[0], p[1] + 1); x2.transform(1, 0, -.18, 1, 0, 0);
          txt(mm.f, 0, 0, 22 * s / S, on ? '#10131a' : colPrev, 800); x2.restore();
          // letrinha do dedo (p/i/m/a) no canto do marcador
          x2.beginPath(); x2.arc(p[0] + 20 * s, p[1] - 15 * s, 10 * s, 0, 7); x2.fillStyle = on ? col : colPrev; x2.fill();
          x2.lineWidth = 1.6 * S; x2.strokeStyle = '#fff'; x2.stroke();
          txt(RH_FINGERS[k].name, p[0] + 20 * s, p[1] - 15 * s + 1, 13 * s / S, '#10131a', 800);
          x2.globalAlpha = 1;
        }
      }
      // digitações do BAIXO (só no modo solo + tônica): atual na cor dele, próximas com borda dele
      if (!this.fstate && this.bass.length) {
        const bseen = new Set(), blist = [];
        if (bn && ben > .05) { blist.push([bn, true]); bseen.add(bn.s + '_' + bn.f); }
        for (let k = bi + 1; k < this.bass.length && (this.bass[k].t - now) * this.spb < 4.5; k++) { const mm = this.bass[k], key = mm.s + '_' + mm.f; if (!bseen.has(key)) { bseen.add(key); blist.push([mm, false, (mm.t - now) * this.spb]); } }
        for (const [mm, on, d] of blist.reverse()) {
          const p = this.project(this.notePos(mm)), s = clamp(38 / p[2], .95, 1.3) * S;
          x2.globalAlpha = (on ? 1 : clamp((4.5 - d) / 1.2, 0, 1)) * clamp((u - .8) * 5, 0, 1);
          x2.beginPath(); x2.ellipse(p[0], p[1], 23 * s, 17 * s, -.15, 0, 7); x2.fillStyle = on ? BC : '#10131a'; x2.fill(); x2.lineWidth = 3 * S; x2.strokeStyle = on ? '#fff' : BC; x2.stroke();
          x2.save(); x2.translate(p[0], p[1] + 1); x2.transform(1, 0, -.18, 1, 0, 0); txt(mm.f, 0, 0, 22 * s / S, on ? '#10131a' : BC, 800); x2.restore(); x2.globalAlpha = 1;
        }
      }
      // digitações do solo: atual destacada + próximas (no fingerstyle, bloco acima)
      const seen = new Set(), list = [];
      if (!this.fstate) {
      if (n && en > .05) { list.push([n, true]); seen.add(n.s + '_' + n.f); }
      for (let k = i + 1; k < this.mel.length && (this.mel[k].t - now) * this.spb < 4.5; k++) { const mm = this.mel[k], key = mm.s + '_' + mm.f; if (!seen.has(key)) { seen.add(key); list.push([mm, false, (mm.t - now) * this.spb]); } }
      for (const [mm, on, d] of list.reverse()) {
        const p = this.project(this.notePos(mm)), s = clamp(38 / p[2], .95, 1.3) * S;
        x2.globalAlpha = (on ? 1 : clamp((4.5 - d) / 1.2, 0, 1)) * clamp((u - .8) * 5, 0, 1);
        x2.beginPath(); x2.ellipse(p[0], p[1], 23 * s, 17 * s, -.15, 0, 7); x2.fillStyle = on ? ACC : '#10131a'; x2.fill(); x2.lineWidth = 2.5 * S; x2.strokeStyle = '#fff'; x2.stroke();
        x2.save(); x2.translate(p[0], p[1] + 1); x2.transform(1, 0, -.18, 1, 0, 0); txt(mm.f, 0, 0, 22 * s / S, on ? '#0c1402' : '#fff', 800); x2.restore(); x2.globalAlpha = 1;
      }
      }
      // bolinhas de pingue-pongue: saltam da nota anterior e pousam quando o som toca
      const ball = (cur, next, trailCol, shadowLight, fillCol, coreCol, durMax, letter, alpha) => {
        if (!next || u <= .98) return;
        const a = cur || next, durB = clamp((next.t - (cur ? cur.t : next.t - .5 / this.spb)) * this.spb, .2, durMax);
        const uu = clamp(((now - next.t) * this.spb + durB) / durB, 0, 1);
        if (!(uu > 0 && uu < 1)) return;
        const A = this.notePos(a), Bp = this.notePos(next);
        const pt = v => { const e = ease(v); const p = add(mul(A, 1 - e), mul(Bp, e)); p[1] += Math.sin(Math.PI * v) * (1.6 + Math.hypot(...sub(Bp, A)) * .18); return this.project(p); };
        const tail = Math.max(0, uu - .4);
        x2.save(); x2.globalAlpha = alpha === undefined ? 1 : alpha; x2.shadowColor = `rgb(${shadowLight})`; x2.shadowBlur = 12 * S; x2.lineCap = 'round';
        for (let k = 0; k < 24; k++) { const p = pt(tail + (uu - tail) * k / 24), qq = pt(tail + (uu - tail) * (k + 1) / 24); x2.strokeStyle = trailCol; x2.lineWidth = (1.5 + 10 * k / 24) * S; x2.beginPath(); x2.moveTo(p[0], p[1]); x2.lineTo(qq[0], qq[1]); x2.stroke(); }
        const hp = pt(uu); x2.fillStyle = fillCol; x2.beginPath(); x2.arc(hp[0], hp[1], 9 * S, 0, 7); x2.fill();
        if (coreCol) { x2.fillStyle = coreCol; x2.beginPath(); x2.arc(hp[0] - 2.5 * S, hp[1] - 2.5 * S, 3.5 * S, 0, 7); x2.fill(); }
        if (letter) txt(letter, hp[0], hp[1] + S, 12, '#10131a', 800);
        x2.restore();
      };
      if (this.fstate) this.fstate.forEach((f, k) => ball(f.cur, f.nxt, RH_FINGERS[k].col, rhLight(k), RH_FINGERS[k].col, '#fff', .8, RH_FINGERS[k].name, DH.voiceDim(f.nxt) * .82)); // 4 bolinhas: p i m a
      else { ball(bn, bnx, BC, BLIGHT, BC, '#fff', .8); // bolinha do baixo, na cor dele
        ball(n, nx, '#fff', LIGHT, '#fff', null, .55); } // bolinha do solo, branca como sempre
      x2.fillStyle = this.vig; x2.fillRect(0, 0, W, H);
    }
    overlay() {
      const x2 = this.x, W = this.W, H = this.H, S = W / 720;
      const txt = (s, px, py, size, color, weight = 600, align = 'center') => { x2.font = `${weight} ${size * S}px "DM Sans",system-ui,sans-serif`; x2.fillStyle = color; x2.textAlign = align; x2.textBaseline = 'middle'; x2.fillText(s, px, py); };
      // rótulo do capotraste, preso à barra 3D na casa certa
      if (this.capo > 0 && (this.panelK || 0) > .5) {
        const cx = fx(this.capo) - .22, p = this.project([cx, .55, -neckHW(cx) - .3]);
        const label = 'CAPOTRASTE · casa ' + this.capo;
        x2.font = `800 ${21 * S}px "DM Sans",system-ui,sans-serif`;
        const tw = x2.measureText(label).width, pw = tw + 34 * S, ph = 40 * S;
        const px = clamp(p[0] - pw / 2 - 46 * S, 12 * S, W - pw - 12 * S), py = clamp(p[1] - ph - 34 * S, H * 430 / 1280, H - ph - 12 * S);
        x2.save(); x2.shadowColor = 'rgba(0,0,0,.6)'; x2.shadowBlur = 12 * S;
        x2.beginPath(); x2.roundRect(px, py, pw, ph, 20 * S); x2.fillStyle = 'rgba(10,12,16,.92)'; x2.fill();
        x2.shadowBlur = 0; x2.strokeStyle = ACC; x2.lineWidth = 2 * S; x2.stroke();
        x2.strokeStyle = ACC; x2.beginPath(); x2.moveTo(clamp(p[0], px + 16 * S, px + pw - 16 * S), py + ph); x2.lineTo(p[0], p[1]); x2.stroke();
        x2.fillStyle = ACC; x2.beginPath(); x2.arc(p[0], p[1], 6 * S, 0, 7); x2.fill();
        txt(label, px + pw / 2, py + ph / 2 + S, 21, '#fff', 800); x2.restore();
      }
      // legenda dos dedos da mão direita (fingerstyle) — só legenda, sem clique:
      // as cores dizem qual dedo toca; quem destaca é o seletor de voz abaixo
      this.legendHits = null; this.voiceHits = null;
      if (this.mode === 'full' && (this.panelK || 0) > .5) {
        const labels = RH_FINGERS.map(f => f.name + ' ' + f.label);
        x2.font = `700 ${20 * S}px "DM Sans",system-ui,sans-serif`;
        const widths = labels.map(l => x2.measureText(l).width + 44 * S);
        const total = widths.reduce((a, b) => a + b, 0) + 18 * S * 3;
        let lx = (W - total) / 2; const ly = H * 1036 / 1280;
        x2.save(); x2.beginPath(); x2.roundRect(lx - 18 * S, ly - 27 * S, total + 36 * S, 54 * S, 27 * S);
        x2.fillStyle = 'rgba(10,12,16,.85)'; x2.fill(); x2.strokeStyle = 'rgba(255,255,255,.18)'; x2.lineWidth = 1.4 * S; x2.stroke();
        RH_FINGERS.forEach((f, k) => {
          x2.beginPath(); x2.arc(lx + 15 * S, ly, 14 * S, 0, 7); x2.fillStyle = f.col; x2.fill();
          x2.lineWidth = 1.6 * S; x2.strokeStyle = '#fff'; x2.stroke();
          txt(f.name, lx + 15 * S, ly + S, 16, '#10131a', 800);
          txt(f.label, lx + 36 * S, ly + S, 20, '#fff', 700, 'left');
          lx += widths[k] + 18 * S;
        }); x2.restore();
        // seletor menor, logo abaixo da legenda: destacar Baixo / Soprano /
        // Acompanhamento (independente do dedo); de novo no mesmo volta todas
        x2.font = `700 ${17 * S}px "DM Sans",system-ui,sans-serif`;
        const vw = VOICE_FILTERS.map(v => x2.measureText(v.label).width + 34 * S);
        const vtotal = vw.reduce((a, b) => a + b, 0) + 12 * S * 2;
        let vx = (W - vtotal) / 2; const vy = H * 1104 / 1280;
        x2.save(); this.voiceHits = [];
        VOICE_FILTERS.forEach((v, k) => {
          const col = v.col || ACC, sel = VOICE_SOLO === v.key, dim = VOICE_SOLO && !sel;
          this.voiceHits.push({ key: v.key, x: vx, y: vy - 21 * S, w: vw[k], h: 42 * S });
          x2.save(); x2.globalAlpha = dim ? .45 : 1;
          x2.beginPath(); x2.roundRect(vx, vy - 21 * S, vw[k], 42 * S, 21 * S);
          x2.fillStyle = sel ? col + '33' : 'rgba(10,12,16,.85)'; x2.fill();
          x2.strokeStyle = sel ? col : 'rgba(255,255,255,.25)'; x2.lineWidth = (sel ? 2.4 : 1.4) * S; x2.stroke();
          x2.beginPath(); x2.arc(vx + 17 * S, vy, 6 * S, 0, 7); x2.fillStyle = col; x2.fill();
          txt(v.label, vx + 29 * S, vy + S, 17, sel ? col : '#fff', 700, 'left');
          x2.restore(); vx += vw[k] + 12 * S;
        }); x2.restore();
      }
      // marca d'água
      x2.save(); x2.globalAlpha = .62; x2.shadowColor = 'rgba(0,0,0,.8)'; x2.shadowBlur = 8 * S;
      const wmY = this.mode === 'full' ? 958 : 1040; // no fingerstyle sobe p/ não ficar atrás da legenda/seletor
      x2.fillStyle = ACC; x2.beginPath(); x2.arc(44 * S, H * wmY/1280, 6 * S, 0, 7); x2.fill();
      txt('@digitahinos', 60 * S, H * (wmY + 1)/1280, 28, '#fff', 700, 'left'); x2.restore();
      // capa da abertura: título sobre o braço deitado (sem caixa, igual ao modelo)
      const coverA = this.coverA || 0;
      if (this.introT0 && coverA > 0 && this.introTitle) {
        x2.save(); x2.globalAlpha = coverA;
        const g = x2.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(6,8,14,.55)'); g.addColorStop(.5, 'rgba(6,8,14,.72)'); g.addColorStop(1, 'rgba(6,8,14,.45)');
        x2.fillStyle = g; x2.fillRect(0, 0, W, H);
        let size = 112, lines; const words = this.introTitle.split(/\s+/);
        for (; size > 40; size -= 4) { x2.font = `800 ${size * S}px "DM Sans",system-ui,sans-serif`; lines = [''];
          for (const w of words) { const c = (lines[lines.length - 1] + ' ' + w).trim(); if (x2.measureText(c).width <= 620 * S || !lines[lines.length - 1]) lines[lines.length - 1] = c; else lines.push(w); }
          if (lines.length <= 4 && lines.every(l => x2.measureText(l).width <= 620 * S)) break; }
        const lh = size * 1.08 * S, y0 = H * 590/1280 - (lines.length - 1) * lh / 2;
        const zoom = 1 + Math.min(this.introT || 0, 3.2) * .012; x2.translate(W/2, H*590/1280); x2.scale(zoom, zoom); x2.translate(-W/2, -H*590/1280);
        x2.shadowColor = 'rgba(0,0,0,.7)'; x2.shadowBlur = 26 * S; x2.shadowOffsetY = 8 * S;
        lines.forEach((l, k) => txt(l, W / 2, y0 + k * lh, size, '#fff', 800)); x2.shadowOffsetY = 0;
        x2.shadowColor = ACC; x2.shadowBlur = 18 * S; x2.fillStyle = ACC; x2.fillRect(W / 2 - 70 * S, y0 + (lines.length - 1) * lh + lh * .72, 140 * S, 6 * S); x2.shadowBlur = 0;
        try { x2.letterSpacing = '6px'; } catch (e) { }
        txt('SOLO NO VIOLÃO', W / 2, y0 - lh * .95, 22, ACC, 700);
        try { x2.letterSpacing = '0px'; } catch (e) { }
        if (this.introSub) txt(this.introSub, W / 2, y0 + (lines.length - 1) * lh + lh * .72 + 102 * S, 24, ACC, 600);
        x2.restore();
      }
    }
    voiceHit(px, py) { // toque no seletor de voz -> 'bass'|'soprano'|'inner', ou null fora dele
      if (!this.voiceHits) return null;
      for (const h of this.voiceHits) if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) return h.key;
      return null;
    }
    draw() { /* compatibilidade: update() já desenha */ }
  }
  // usa o 3D quando há WebGL2; senão mantém o desenho 2D anterior
  try {
    const probe = G.document.createElement('canvas');
    if (probe.getContext('webgl2')) { DH.Fretboard2D = DH.Fretboard; DH.Fretboard = Guitar3D; DH.guitar3d = true; }
  } catch (e) { console.warn('Violão 3D indisponível, usando 2D:', e); }
})(typeof window !== 'undefined' ? window : globalThis);
