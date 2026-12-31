// The mountain. Everything here is drawn from `Scene.set({...})`; nothing is saved here.
const CAMPS = [[7, 'First ledge'], [30, 'Treeline'], [90, 'Rock camp'], [180, 'Snow camp'], [270, 'Ice ridge'], [365, 'Summit']];
const PHASES = {
  dawn: { sky: ['#ff9a76', '#ffe2a6'], ray: 'rgba(255,255,255,.16)', sun: '#fff3c9', far: '#f0a48a', mid: '#c9716f', mtn: '#8c4a5c', shade: 'rgba(52,18,48,.36)', snow: '#fff4ea', cloud: '#fff0df', ink: '#10282e' },
  day: { sky: ['#4cc3dc', '#d3f4ea'], ray: 'rgba(255,255,255,.17)', sun: '#ffd23f', far: '#93d6d8', mid: '#55a8b4', mtn: '#26748a', shade: 'rgba(8,44,60,.38)', snow: '#ffffff', cloud: '#ffffff', ink: '#0c2830' },
  dusk: { sky: ['#ff6a4d', '#ffcb63'], ray: 'rgba(255,240,190,.17)', sun: '#fff0a8', far: '#e97a5f', mid: '#b84b58', mtn: '#74304e', shade: 'rgba(36,8,40,.4)', snow: '#ffe3cf', cloud: '#ffd3a6', ink: '#23101a' },
  night: { sky: ['#04252b', '#15666c'], ray: 'rgba(255,255,255,0)', sun: '#f2fbf4', far: '#17616a', mid: '#0f4a54', mtn: '#0a3640', shade: 'rgba(1,14,18,.42)', snow: '#b8dcdc', cloud: '#1f7179', ink: '#eefaf6' }
};
const GROUNDS = [['#8fd04a', '#0d4a3a'], ['#4fb06a', '#0a4037'], ['#e0a26b', '#1c4448'], ['#e9f7f8', '#24606a'], ['#a9e4ee', '#1d5c6c']];

const Scene = (() => {
  const { line, dot, oval, box, mix, sm } = Guy, sin = Math.sin, cos = Math.cos;
  const st = { phase: 'day', days: 0, len: 365, streak: 0, buff: 0, biome: 0, shown: null };
  const man = Guy.make(); let cv, c, W = 0, H = 0, T = 0, px = 0, py = 0, geo = {}, stars = [], bits = [];
  const rnd = i => { const x = sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function init(el) {
    cv = el; c = cv.getContext('2d'); stars = Array.from({ length: 90 }, (_, i) => [rnd(i), rnd(i + 200), rnd(i + 400)]);
    bits = Array.from({ length: 30 }, (_, i) => [rnd(i + 7), rnd(i + 70), rnd(i + 170)]); size();
  }
  function size() {
    const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0);
    const wide = W > 760, gy = H - (wide ? 62 : 54), peak = [wide ? W * .73 : W * .66, wide ? H * .11 : H * .45], mw = wide ? Math.min(W * .36, 520) : W * .56;
    geo = { wide, gy, peak, mw, mh: gy - peak[1] + 14, gx: wide ? Math.min(W * .46, W / 2 + 40) : W * .27, k: wide ? Math.min(2.15, H / 300) : 1.32 };
  }
  const M = ([u, v]) => [geo.peak[0] + u * geo.mw, geo.peak[1] + (1 - v) * geo.mh];
  const SIL = [[-1.25, -.05], [-1, .04], [-.8, .18], [-.66, .21], [-.5, .43], [-.4, .46], [-.26, .72], [-.18, .75], [-.06, .97], [0, 1], [.06, .95], [.16, .78], [.25, .74], [.38, .5], [.5, .46], [.68, .22], [.82, .17], [1, .03], [1.25, -.05]];
  const DARK = [[0, 1], [.04, .86], [-.05, .72], [.07, .55], [-.03, .38], [.1, .2], [.03, -.05], [1.3, -.05], [1, .03], [.82, .17], [.68, .22], [.5, .46], [.38, .5], [.25, .74], [.16, .78], [.06, .95]];
  const CAP = [[-.5, 1.1], [.5, 1.1], [.3, .62], [.2, .7], [.13, .6], [.05, .71], [-.03, .58], [-.1, .7], [-.18, .61], [-.25, .69], [-.34, .6]];
  const PATH = [[-.44, .1], [.4, .15], [-.44, .27], [.3, .38], [-.27, .49], [.2, .59], [-.15, .7], [.1, .8], [-.05, .89], [0, 1]];
  const poly = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...M(p)) : c.moveTo(...M(p))); c.closePath(); c.fill(); };
  function walk(f) {
    const q = PATH.map(M), L = q.slice(1).map((b, i) => Math.hypot(b[0] - q[i][0], b[1] - q[i][1])); let d = L.reduce((a, b) => a + b) * Math.min(1, Math.max(0, f)); const out = [q[0]];
    for (let i = 0; i < L.length; i++) { if (d <= L[i]) { const k = d / L[i]; out.push([mix(q[i][0], q[i + 1][0], k), mix(q[i][1], q[i + 1][1], k)]); break; } out.push(q[i + 1]); d -= L[i]; }
    return out;
  }
  function ridge(seed, y, amp, col, off) {
    c.fillStyle = col; c.beginPath(); c.moveTo(-60, H); const n = Math.ceil(W / 60) + 3;
    for (let i = 0; i <= n; i++) { const h = (i % 2 ? .35 : 1) * (.45 + .55 * rnd(i + seed)); c.lineTo(-60 + i * 60 + off + rnd(i * 3 + seed) * 22, y - amp * h); }
    c.lineTo(W + 90, H); c.fill();
  }
  const cloud = (x, y, k, col) => { for (const [a, b, r] of [[-26, 2, 14], [-6, -7, 20], [18, -2, 16], [36, 4, 10]]) dot(c, x + a * k, y + b * k, r * k, col); box(c, x - 40 * k, y + 2 * k, 86 * k, 13 * k, 6.5 * k, col); };
  function pine(x, y, k, col, dk, s) {
    box(c, x - 2.5 * k, y - 10 * k, 5 * k, 12 * k, 1, '#6b4328');
    for (let i = 0; i < 3; i++) { const w = (20 - i * 4.5) * k, b = y - (8 + i * 15) * k, sx = s * (i + 1) * .5, tip = [x + sx * 1.6, b - 26 * k]; c.fillStyle = col; c.beginPath(); c.moveTo(x - w + sx, b); c.lineTo(...tip); c.lineTo(x + w + sx, b); c.fill(); c.fillStyle = dk; c.beginPath(); c.moveTo(x + 2 * k + sx, b); c.lineTo(...tip); c.lineTo(x + w + sx, b); c.fill(); }
  }
  const tent = (x, y, on, k) => { c.fillStyle = on ? '#ffd23f' : '#ffffff'; c.beginPath(); c.moveTo(x - 8 * k, y); c.lineTo(x, y - 12 * k); c.lineTo(x + 8 * k, y); c.fill(); c.fillStyle = '#10282e'; c.beginPath(); c.moveTo(x - 2.4 * k, y); c.lineTo(x, y - 7 * k); c.lineTo(x + 2.4 * k, y); c.fill(); };

  function deco(P, night) {
    const { gy, gx, wide } = geo, b = st.biome, sway = i => sin(T * 1.6 + i) * 3, y = x => ground(x) + 1;
    const spots = wide ? [.05, .13, .22, .31, .6, .69, .8, .9, .97] : [.06, .5, .64, .8, .94];
    if (b === 0) for (let i = 0; i < (wide ? 46 : 22); i++) { const x = rnd(i + 31) * W, g = y(x), h = 9 + rnd(i) * 15, s = sway(i); line(c, [[x, g + 2], [x + s * .4, g - h * .6], [x + s, g - h]], 2.2, night ? '#1a6b4d' : '#5da62f'); if (i % 2) { const col = ['#ffffff', '#e8391d', '#ffd23f'][i % 3]; for (let a = 0; a < 5; a++) dot(c, x + s + cos(a * 1.257 + T * .3) * 3, g - h + sin(a * 1.257 + T * .3) * 3, 2.3, col); dot(c, x + s, g - h, 1.8, '#10282e'); } }
    if (b === 1) spots.forEach((f, i) => pine(f * W, y(f * W), (wide ? 1.7 : 1.1) * (.7 + rnd(i) * .6), night ? '#12604f' : '#1f7a4d', night ? '#0b483d' : '#145a3c', sway(i)));
    if (b === 2) spots.forEach((f, i) => { const x = f * W, g = y(x), k = (wide ? 1.3 : .9) * (.6 + rnd(i) * .7); c.fillStyle = night ? '#3a6a6c' : '#b86f45'; c.beginPath(); c.moveTo(x - 26 * k, g + 3); c.lineTo(x - 18 * k, g - 18 * k); c.lineTo(x + 2 * k, g - 27 * k); c.lineTo(x + 20 * k, g - 14 * k); c.lineTo(x + 27 * k, g + 3); c.fill(); c.fillStyle = night ? '#25504f' : '#8f4d30'; c.beginPath(); c.moveTo(x + 2 * k, g - 27 * k); c.lineTo(x + 20 * k, g - 14 * k); c.lineTo(x + 27 * k, g + 3); c.lineTo(x + 6 * k, g + 3); c.fill(); });
    if (b === 3) spots.forEach((f, i) => { const x = f * W, g = y(x); if (i % 2) pine(x, g, (wide ? 1.5 : 1) * (.7 + rnd(i) * .5), night ? '#8fc0c2' : '#ffffff', night ? '#5f999f' : '#b5dbe2', sway(i) * .5); else oval(c, x, g + 5, 38, 13, night ? '#3a7c85' : '#ffffff'); });
    if (b >= 4) spots.forEach((f, i) => { const x = f * W, g = y(x), k = (wide ? 1.4 : .9) * (.6 + rnd(i) * .7), gl = .55 + .45 * sin(T * 2 + i * 2); for (const [a, h] of [[-10, 26], [0, 46], [11, 30]]) { c.fillStyle = night ? '#4fb3c4' : '#6fd0e0'; c.beginPath(); c.moveTo(x + (a - 7) * k, g + 3); c.lineTo(x + a * k * 1.4, g - h * k); c.lineTo(x + (a + 7) * k, g + 3); c.fill(); c.globalAlpha = gl; c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(x + (a - 7) * k, g + 3); c.lineTo(x + a * k * 1.4, g - h * k); c.lineTo(x + a * k, g + 3); c.fill(); c.globalAlpha = 1; } });
  }
  const ground = x => { const { gy, gx } = geo, d = Math.abs(x - gx) / W; return gy + 4 + 26 * sm(.12, .75, d) - 6 * sin(x / W * 5) * sm(.15, .4, d); };

  function frame(dt) {
    T += dt; const P = PHASES[st.phase], night = st.phase === 'night', { gy, gx, k, peak, mw, wide } = geo; if (!W) return;
    const g = c.createLinearGradient(0, 0, 0, gy); g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const sx = peak[0] - mw * (wide ? .62 : .72) + px * 5, sy = peak[1] + geo.mh * (wide ? .26 : .12) + py * 4, R = wide ? 54 : 34;
    if (night) {
      stars.forEach(([a, b, s], i) => { if (b < .45 && a < (wide ? .5 : 1)) return; const tw = .35 + .65 * Math.abs(sin(T * (.6 + s) + i)); c.globalAlpha = tw; dot(c, a * W + px * 3, b * gy * .8, .7 + s * 1.3, '#fff'); }); c.globalAlpha = 1;
      const q = (T % 7) / 1.1; if (q < 1) { const x = W * (.2 + rnd(Math.floor(T / 7)) * .5) + q * 190, y = 30 + q * 90; c.globalAlpha = 1 - q; line(c, [[x - 60, y - 28], [x, y]], 2.4, '#fff'); c.globalAlpha = 1; }
      dot(c, sx, sy, R * .8, P.sun); dot(c, sx - 10, sy - 6, R * .17, '#cfe6de'); dot(c, sx + 12, sy + 10, R * .12, '#cfe6de'); dot(c, sx + 6, sy - 17, R * .09, '#cfe6de');
    } else {
      const F = Math.hypot(W, H); c.fillStyle = P.ray; for (let i = 0; i < 14; i++) { const a = T * .035 + i * Math.PI / 7; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + cos(a) * F, sy + sin(a) * F); c.lineTo(sx + cos(a + .22) * F, sy + sin(a + .22) * F); c.fill(); }
      dot(c, sx, sy, R * (1.22 + .05 * sin(T * 2)), P.ray); dot(c, sx, sy, R, P.sun);
    }
    ridge(3, gy + 6, gy * .34, P.far, px * 5);
    for (let i = 0; i < 5; i++) { const s = 6 + i * 3, w = W + 260, x = ((rnd(i + 5) * w + T * s) % w) - 130; cloud(x + px * 8, (wide ? H * .08 : H * .42) + rnd(i + 9) * gy * .36, .6 + rnd(i) * .7, P.cloud); }
    ridge(40, gy + 10, gy * .23, P.mid, px * 9);
    if (!night) for (let i = 0; i < 4; i++) { const w = W + 200, x = w - ((T * 26 + i * 34) % w) - 60, y = (wide ? H * .3 : H * .5) + (i % 2) * 14 + sin(T + i) * 8, f = sin(T * 7 + i) * 5; line(c, [[x - 8, y - f], [x, y], [x + 8, y - f]], 2, P.ink); }
    // main mountain
    c.save(); c.translate(px * 12, py * 3);
    poly(SIL, P.mtn); c.save(); c.beginPath(); SIL.forEach((p, i) => i ? c.lineTo(...M(p)) : c.moveTo(...M(p))); c.clip(); poly(CAP, P.snow); poly(DARK, P.shade); c.restore();
    const want = st.days / st.len; if (st.shown == null || !dt) st.shown = want; st.shown += (want - st.shown) * (1 - Math.exp(-dt * 1.6));
    c.setLineDash([2, 8]); line(c, PATH.map(M), 3.2, '#ffffff'); c.setLineDash([]); const w = walk(st.shown); line(c, w, 5, '#ff4b2b');
    CAMPS.slice(0, -1).forEach(([d]) => { const q = walk(d / st.len).pop(); tent(q[0], q[1] - 1, st.days >= d, wide ? 1.15 : .85); });
    const S = M([0, 1]), fl = i => sin(T * 6 - i * .9) * i * .5; line(c, [[S[0], S[1]], [S[0], S[1] - 32]], 3, night ? '#fff' : P.ink); c.fillStyle = '#ff4b2b'; c.beginPath(); c.moveTo(S[0], S[1] - 32); for (let i = 0; i < 7; i++) c.lineTo(S[0] + i * 4.4, S[1] - 32 + fl(i)); for (let i = 6; i >= 0; i--) c.lineTo(S[0] + i * 4.4, S[1] - 17 + fl(i)); c.fill();
    c.restore();
    // ground
    const G = GROUNDS[st.biome][night ? 1 : 0]; c.fillStyle = G; c.beginPath(); c.moveTo(-2, H + 2); for (let x = -2; x <= W + 12; x += 12) c.lineTo(x, ground(x)); c.lineTo(W + 12, H + 2); c.fill();
    deco(P, night);
    c.save(); c.translate(px * 12, py * 3);
    // you are here
    const m = w[w.length - 1], bob = sin(T * 3.4) * 2.5, pu = (T * .8) % 1; c.globalAlpha = 1 - pu; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(m[0], m[1], 5 + pu * 17, 0, 7); c.stroke(); c.globalAlpha = 1; dot(c, m[0], m[1], 6, '#fff'); dot(c, m[0], m[1], 3.6, '#ff4b2b');
    c.font = "15px 'Lilita One',sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; const tx = 'You', tw = c.measureText(tx).width + 18, by = m[1] - 28 + bob; box(c, m[0] - tw / 2, by - 12, tw, 24, 12, '#ffffff'); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(m[0] - 5, by + 10); c.lineTo(m[0], by + 18); c.lineTo(m[0] + 5, by + 10); c.fill(); c.fillStyle = '#10282e'; c.fillText(tx, m[0], by + 1);
    c.restore();
    if (night) {
      const fx = gx - 62 * k, fy = ground(fx) + 6; line(c, [[fx - 15, fy], [fx + 15, fy - 6]], 6, '#7a4a2c'); line(c, [[fx - 15, fy - 6], [fx + 15, fy]], 6, '#5b341d');
      for (const [w2, h, col] of [[15, 44, '#ff4b2b'], [10, 31, '#ff9b3d'], [5.5, 18, '#ffe27a']]) { const f = 1 + .16 * sin(T * 11 + w2) + .08 * sin(T * 23), l = sin(T * 7 + w2) * 5; c.fillStyle = col; c.beginPath(); c.moveTo(fx - w2, fy - 6); c.quadraticCurveTo(fx - w2, fy - h * .55, fx + l, fy - 6 - h * f); c.quadraticCurveTo(fx + w2, fy - h * .5, fx + w2, fy - 6); c.fill(); }
      for (let i = 0; i < 7; i++) { const q = (T * .5 + i / 7) % 1; c.globalAlpha = 1 - q; dot(c, fx + sin(q * 7 + i * 2) * 14, fy - 30 - q * 90, 1.8, '#ffb35c'); } c.globalAlpha = 1;
    }
    Guy.step(man, dt); Guy.draw(c, man, gx, gy + 6, k, { buff: st.buff, bib: st.streak });
    // weather
    bits.forEach(([a, b, s], i) => {
      const q = (b + T * (.05 + s * .05)) % 1, x = ((a + sin(T * .4 + i) * .02 + T * .012) % 1) * W, y = q * H;
      if (st.biome >= 3) dot(c, x, y, 1.4 + s * 2.4, '#ffffff'); else if (i % 3 === 0 && !night) { c.save(); c.translate(x, y); c.rotate(T * (1 + s) + i); oval(c, 0, 0, 5, 2.2, st.biome === 1 ? '#ffd23f' : st.biome === 2 ? '#ffe0b8' : '#ffffff'); c.restore(); } else if (night && i % 3 === 0) { c.globalAlpha = Math.abs(sin(T * 1.3 + i)); dot(c, x, gy - 20 - (y % (gy * .3)), 2.2, '#ffe27a'); c.globalAlpha = 1; }
    });
  }
  return { st, man, init, size, frame, set: o => Object.assign(st, o), play: a => Guy.play(man, a), point: (x, y) => { px = x; py = y; }, still() { man.t = 0; frame(0); },
    head: () => ({ x: geo.gx, y: geo.gy - 116 * geo.k }), hit: (x, y) => Math.abs(x - geo.gx) < 48 * geo.k && y > geo.gy - 125 * geo.k && y < geo.gy + 14, peak: () => ({ x: geo.peak[0], y: geo.peak[1], w: geo.mw }) };
})();

// Confetti and fireworks, on one sheet over the whole page.
const Fx = (() => {
  let cv, c, W, H, on = true; const P = [], COL = ['#ff4b2b', '#ffd23f', '#ffffff', '#4cc3dc', '#8fd04a'];
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); };
  const burst = (x, y, n = 40, v = 420, cols = COL) => { if (on) for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = v * (.25 + Math.random() * .75); P.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * .35, r: 3 + Math.random() * 5, a, w: (Math.random() - .5) * 14, l: 1, d: .5 + Math.random() * .5, c: cols[i % cols.length], q: i % 3 }); } };
  const rain = (n = 140) => { if (on) for (let i = 0; i < n; i++) P.push({ x: Math.random() * W, y: -20 - Math.random() * H * .7, vx: (Math.random() - .5) * 60, vy: 120 + Math.random() * 160, r: 4 + Math.random() * 5, a: Math.random() * 6, w: (Math.random() - .5) * 12, l: 1, d: .2, c: COL[i % 5], q: 0, g: 40 }); };
  function frame(dt) {
    if (!P.length) return; c.clearRect(0, 0, W, H);
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.vy += (p.g ?? 620) * dt; p.vx *= 1 - dt * .9; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt; p.l -= p.d * dt; if (p.l <= 0 || p.y > H + 30) { P.splice(i, 1); continue; } c.globalAlpha = Math.min(1, p.l * 2.5); if (p.q === 1) Guy.dot(c, p.x, p.y, p.r * .55, p.c); else { c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.scale(1, Math.cos(p.a * 1.7)); c.fillStyle = p.c; c.fillRect(-p.r / 2, -p.r, p.r, p.r * 2); c.restore(); } }
    c.globalAlpha = 1; if (!P.length) c.clearRect(0, 0, W, H);
  }
  return { init(el) { cv = el; c = cv.getContext('2d'); size(); addEventListener('resize', size); }, burst, rain, frame, set on(v) { on = v; } };
})();
