// The climber: a jointed cartoon figure drawn on canvas.
// Angles are in degrees: 0 points down, 90 to the right, 180 up. An act is a function of
// time that returns a pose; `under` and `over` draw its props behind and in front of him.
const Guy = (() => {
  const D = Math.PI / 180, sin = Math.sin, cos = Math.cos, abs = Math.abs;
  const mix = (a, b, k) => a + (b - a) * k;
  const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const REST = { x: 0, y: 0, rot: 0, lean: 0, head: 0, front: 1, la: -14, lb: -6, ra: 14, rb: 6, lt: -5, ls: -2, rt: 5, rs: 2, seat: 0, sw: 0, eye: 1, smile: 1, open: 0 };
  const PAL = { skin: '#e9a878', hair: '#3a1d14', band: '#ffd23f', tank: '#e8391d', shorts: '#0f4c56', shoe: '#ffffff', sole: '#10282e', ink: '#10282e' };

  const line = (c, pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); };
  const dot = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  const oval = (c, x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
  const box = (c, x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };

  const ACTS = {
    idle: { label: 'Stand', len: 0, f(t) {
      const b = sin(t * 2), w = t % 7 > 5 ? sm(5, 5.4, t % 7) * (1 - sm(6.6, 7, t % 7)) : 0;
      return { la: -14 - b * 2, lb: -6, ra: mix(14 + b * 2, 140, w), rb: mix(6, 165 + sin(t * 11) * 22, w), head: sin(t * .7) * 5, eye: t % 3.4 < .13 ? 0 : 1 };
    } },
    lift: { label: 'Lift weights', len: 5.6, f(t) {
      const u = (t % 2.8) / 2.8, k = sm(.08, .32, u) * (1 - sm(.66, .9, u)), dip = sin(Math.PI * sm(0, .2, u)) + .6 * sin(Math.PI * sm(.82, 1, u)), hold = k > .97 ? sin(t * 45) * .9 : 0;
      return { x: hold, la: -mix(52, 156, k), lb: -mix(168, 176, k), ra: mix(52, 156, k), rb: mix(168, 176, k), lt: -10 - 20 * dip, ls: -4 + 16 * dip, rt: 10 + 20 * dip, rs: 4 - 16 * dip, smile: k > .5 ? -.4 : .4, open: k > .5 ? .5 : 0,
        over(c, j) {
          const y = (j.lh[1] + j.rh[1]) / 2, sag = 3 * k + 2 * dip;
          c.strokeStyle = '#7d9296'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(j.x - 50, y + sag); c.quadraticCurveTo(j.x, y - sag, j.x + 50, y + sag); c.stroke();
          for (const s of [-1, 1]) { box(c, j.x + s * 40 - 3.5, y + sag - 19, 7, 38, 3, '#10282e'); box(c, j.x + s * 48 - 3, y + sag - 14, 6, 28, 3, '#e8391d'); }
          dot(c, j.lh[0], j.lh[1], 4.6, PAL.skin); dot(c, j.rh[0], j.rh[1], 4.6, PAL.skin);
          if (k > .6) for (let i = 0; i < 3; i++) { const q = (t * 1.6 + i / 3) % 1; dot(c, j.head[0] + (i - 1) * 16 * (1 + q), j.head[1] - 4 + q * 26 - 14 * sin(q * 3), 1.8 * (1 - q) + .5, '#9fe3ee'); }
        } };
    } },
    run: { label: 'Run or walk', len: 4.5, f(t) {
      const p = t * 10, leg = q => { const a = 40 * sin(q); return [a, a - 14 - 58 * Math.max(0, cos(q))]; }, [rt, rs] = leg(p), [lt, ls] = leg(p + Math.PI);
      return { front: 0, y: -abs(cos(p)) * 5, lean: 14, rt, rs, lt, ls, ra: -44 * sin(p), rb: -44 * sin(p) + 80, la: 44 * sin(p), lb: 44 * sin(p) + 80, open: .3,
        under(c) { for (let i = 0; i < 6; i++) { const q = (t * 1.7 + i / 6) % 1; c.globalAlpha = (1 - q) * .75; dot(c, -14 - q * 52, -3 - (i % 3) * 5 * q, 2 + q * 5, '#ffffff'); line(c, [[-34 - q * 40, -22 - i * 12], [-52 - q * 56, -22 - i * 12]], 2, '#ffffff'); } c.globalAlpha = 1; } };
    } },
    throw: { label: 'Throw the phone', len: 6, f(t) {
      const u = t % 3, w = sm(.1, .7, u), r = sm(.72, .92, u), e = sm(1.5, 2, u);
      const phone = (c, x, y, a) => { c.save(); c.translate(x, y); c.rotate(a); box(c, -6, -10.5, 12, 21, 3, '#10282e'); box(c, -4.4, -8, 8.8, 16, 1, '#63d6e6'); c.restore(); };
      return { front: 0, lean: mix(mix(0, -14, w), mix(18, 0, e), r), ra: mix(mix(20, -115, w), mix(95, 20, e), r), rb: mix(mix(70, -170, w), mix(100, 12, e), r), la: mix(-10, 50, w) * (1 - r), lb: mix(10, 70, w) * (1 - r), rt: 18 * w, rs: 8 * w, lt: -18 * w, ls: -22 * w, smile: r > .5 ? 1.3 : .2,
        over(c, j) { if (u < .8) phone(c, j.rh[0] + 2, j.rh[1] - 7, -.3); else { const q = u - .8; phone(c, 34 + q * 135, -74 - q * 150 + q * q * 150, q * 13); } } };
    } },
    shower: { label: 'Cold shower', len: 5, f(t) {
      return { x: sin(t * 58) * 1.1, la: -26, lb: 66, ra: 26, rb: -66, lt: -3, ls: 1, rt: 3, rs: -1, head: sin(t * 40) * 2, smile: -.7, open: .5,
        over(c) {
          c.lineCap = 'round';
          for (let i = 0; i < 16; i++) { const q = (t * 1.9 + i * .377) % 1, x = -27 + (i * 7.3) % 54; line(c, [[x, -126 + q * 116], [x, -117 + q * 116]], 2.4, i % 3 ? '#63d6e6' : '#ffffff'); }
          for (let i = 0; i < 6; i++) { const q = (t * 2.4 + i / 6) % 1, s = i % 2 ? 1 : -1; c.globalAlpha = 1 - q; dot(c, s * (12 + q * 22), -2 - 14 * sin(q * 3.1), 2, '#63d6e6'); } c.globalAlpha = 1;
          const b = sin(t * 3) * 1.5; for (const [x, y, r] of [[-22, -132, 13], [0, -140, 18], [20, -133, 14], [0, -128, 12]]) dot(c, x, y + b, r, '#dff3f5'); box(c, -34, -134 + b, 67, 13, 6.5, '#b9dde2');
        } };
    } },
    read: { label: 'Read', len: 5, f(t) {
      return { front: .1, seat: 25, sw: 1, lean: 6, head: 16 + sin(t) * 3, lt: 72, ls: 4, rt: 86, rs: 10, la: 34, lb: 92, ra: 40, rb: 96, eye: .55, smile: .6,
        under(c) { box(c, -20, -20, 32, 22, 4, '#8a5a3a'); oval(c, -4, -20, 16, 4.5, '#d9a877'); oval(c, -4, -20, 9, 2.4, '#b98254'); },
        over(c, j) {
          const x = j.rh[0] + 6, y = j.rh[1] - 5, p = (t * 1.1) % 1, a = Math.PI * p;
          for (const s of [-1, 1]) { c.fillStyle = '#e8391d'; c.beginPath(); c.moveTo(x, y + 5); c.lineTo(x + s * 17, y); c.lineTo(x + s * 17, y - 17); c.lineTo(x, y - 12); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x + s * 15, y - 1.5); c.lineTo(x + s * 15, y - 18); c.lineTo(x, y - 14); c.fill(); }
          c.fillStyle = '#d8ecee'; c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x + 15 * cos(a), y - 1.5 - 8 * sin(a)); c.lineTo(x + 15 * cos(a), y - 18 - 8 * sin(a)); c.lineTo(x, y - 14); c.fill();
          for (let i = 0; i < 4; i++) { const q = (t * .5 + i / 4) % 1; c.globalAlpha = 1 - q; dot(c, x + sin(q * 6 + i) * 12, y - 20 - q * 46, 2.4, i % 2 ? '#ffd23f' : '#fff'); } c.globalAlpha = 1;
        } };
    } },
    sleep: { label: 'Sleep', len: 5.5, f(t) {
      const b = sin(t * 1.8);
      return { rot: -90, seat: 15, sw: 1, x: 6, la: -8, lb: -4, ra: 8, rb: 4, eye: 0, smile: .5, open: .25 + b * .2,
        under(c) { box(c, -62, -9, 116, 11, 5, '#0f4c56'); box(c, -60, -20, 30, 15, 7, '#ffffff'); },
        over(c) {
          c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-22, -6); c.lineTo(-22, -24 - b * 2); c.quadraticCurveTo(6, -34 - b * 4, 30, -24); c.quadraticCurveTo(54, -24, 53, -6); c.fill();
          c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-26, -25 - b * 2, 9, 20 + b * 2, 4); c.fill();
          c.font = "18px 'Lilita One',sans-serif"; c.fillStyle = '#fff'; c.strokeStyle = '#10282e'; c.lineWidth = 3; c.lineJoin = 'round';
          for (let i = 0; i < 3; i++) { const q = (t * .42 + i / 3) % 1; c.save(); c.globalAlpha = sin(q * Math.PI); c.translate(-38 + sin(q * 5) * 8 + q * 14, -34 - q * 52); c.scale(.6 + q * .8, .6 + q * .8); c.strokeText('Z', 0, 0); c.fillText('Z', 0, 0); c.restore(); }
        } };
    } },
    float: { label: 'Be still', len: 5.5, f(t) {
      const b = sin(t * 1.9);
      return { seat: 40 + b * 6, sw: 1, la: -34, lb: 24, ra: 34, rb: -24, lt: -76, ls: 64, rt: 76, rs: -64, eye: 0, smile: .7,
        under(c) { for (let i = 0; i < 3; i++) { const q = (t * .45 + i / 3) % 1; c.globalAlpha = 1 - q; c.strokeStyle = '#ffd23f'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, -4, 12 + q * 38, 3 + q * 8, 0, 0, 7); c.stroke(); } c.globalAlpha = 1; },
        over(c) { for (let i = 0; i < 6; i++) { const a = t * 1.1 + i * 1.047; dot(c, cos(a) * 42, -66 - b * 5 + sin(a) * 30, 2.6, i % 2 ? '#fff' : '#ffd23f'); } } };
    } },
    drink: { label: 'Drink water', len: 5, f(t) {
      const u = t % 2.5, k = sm(.2, .7, u) * (1 - sm(1.9, 2.3, u));
      return { front: .15, ra: mix(24, 96, k), rb: mix(70, 206, k), la: -10, lb: 4, head: -16 * k, eye: k > .6 ? 0 : 1, open: k * .4,
        over(c, j) { c.save(); c.translate(j.rh[0], j.rh[1]); c.rotate(mix(.1, -1.9, k)); box(c, -5, -21, 10, 24, 3, '#63d6e6'); box(c, -5, -21 + 8 * k + 5, 10, 8, 2, '#2aa3b8'); box(c, -3, -26, 6, 6, 1.5, '#e8391d'); c.restore(); if (k > .8) dot(c, j.head[0] + 9, j.head[1] + 8 + (t * 30 % 16), 1.7, '#63d6e6'); } };
    } },
    cheer: { label: 'Celebrate', len: 5, f(t) {
      const h = abs(sin(t * 4.6)), g = sm(0, .35, t);
      return { y: -h * 24, la: -150 + sin(t * 12) * 10, lb: -172, ra: 150 - sin(t * 12) * 10, rb: 172, lt: -8 - 22 * h, ls: -4 + 26 * h, rt: 8 + 22 * h, rs: 4 - 26 * h, smile: 1.4, open: .8,
        under(c) { const X = 44; line(c, [[X, 2], [X, -104 * g]], 3.6, '#ffffff'); c.fillStyle = '#e8391d'; c.beginPath(); c.moveTo(X, -104 * g); for (let i = 0; i <= 8; i++) c.lineTo(X + i * 5, -104 * g + sin(t * 8 - i * .8) * i * .55); for (let i = 8; i >= 0; i--) c.lineTo(X + i * 5, -104 * g + 24 + sin(t * 8 - i * .8) * i * .55); c.fill(); dot(c, X, -105 * g, 3.4, '#ffd23f'); } };
    } },
    dance: { label: 'Dance', len: 6, f(t) {
      const s = sin(t * 6.4), k = abs(cos(t * 6.4));
      return { x: s * 9, y: -k * 5, lean: s * 12, head: -s * 14, la: -95 - 55 * s, lb: -130 - 50 * s, ra: 95 - 55 * s, rb: 130 - 50 * s, lt: -14 - 14 * s, ls: 4 + 10 * s, rt: 14 - 14 * s, rs: -4 + 10 * s, smile: 1.4, open: .7 };
    } },
    slip: { label: 'Slip', len: 5.2, f(t) {
      const d = sm(0, .35, t), u = sm(2, 2.7, t), q = d * (1 - u), th = sm(3, 3.4, t);
      return { front: 1 - q, x: -16 * q, y: -26 * sin(Math.PI * sm(0, .35, t)) * (1 - u), rot: -24 * q, seat: 10, sw: q, rt: mix(5, 106, q), rs: mix(2, 100, q), lt: mix(-5, 88, q), ls: mix(-2, 84, q), la: mix(-14, -40, q), lb: mix(-6, -46, q), ra: mix(mix(14, 40, q), 62, th), rb: mix(mix(6, 70, q), 138, th), head: q * 10, eye: q > .6 ? .2 : 1, smile: mix(1, -1, q), open: q * .3,
        over(c, j) { if (q > .5) for (let i = 0; i < 4; i++) { const a = t * 5 + i * 1.57; dot(c, j.head[0] + cos(a) * 17, j.head[1] - 13 + sin(a) * 5, 2.8, '#ffd23f'); } if (th > .9) line(c, [[j.rh[0], j.rh[1] - 1], [j.rh[0], j.rh[1] - 9]], 3.6, PAL.skin); } };
    } },
    surf: { label: 'Surf', len: 0, f(t) {
      const s = sin(t * 1.7);
      return { front: 0, lean: 12 + s * 5, rt: 58, rs: -4, lt: -26, ls: -62, la: -84 + s * 9, lb: -76, ra: 82 + s * 9, rb: 98, smile: 1.1, open: .2 };
    } }
  };

  const make = () => ({ cur: { ...REST }, act: 'idle', t: 0 });
  const play = (s, a) => { s.act = a; s.t = 0; };
  function step(s, dt) {
    s.t += dt; const A = ACTS[s.act] || ACTS.idle;
    if (A.len && s.t > A.len && !s.loop) play(s, 'idle');
    s.pose = (ACTS[s.act] || ACTS.idle).f(s.t);
    const k = dt ? 1 - Math.exp(-dt * 20) : 1;
    for (const p in REST) s.cur[p] = mix(s.cur[p], s.pose[p] ?? REST[p], k);
  }

  function draw(c, s, X, Y, size, o = {}) {
    const p = s.cur, b = o.buff || 0, g = o.ghost, P = g ? new Proxy({}, { get: () => g }) : PAL, f = p.front;
    const v = (a, l) => [sin(a * D) * l, cos(a * D) * l], add = (a, d) => [a[0] + d[0], a[1] + d[1]];
    const hipX = 5 * f, up = v(180 - p.lean, 27), sh = mix(3, 9 + 5 * b, f), wd = 6.4 + 4.2 * b;
    const chain = (o, a, b, l1, l2) => { const m = add(o, v(a, l1)); return [o, m, add(m, v(b, l2))]; };
    let R = chain([hipX, 0], p.rt, p.rs, 20, 20), L = chain([-hipX, 0], p.lt, p.ls, 20, 20);
    const hip = mix(Math.max(R[2][1], L[2][1]) + 4, p.seat, p.sw), cr = cos(p.rot * D), sr = sin(p.rot * D);
    const T = q => [q[0] * cr - q[1] * sr + p.x, q[0] * sr + q[1] * cr + p.y - hip];
    const top = [up[0], up[1] + 3], RA = chain([top[0] + sh, top[1]], p.ra, p.rb, 14, 14).map(T), LA = chain([top[0] - sh, top[1]], p.la, p.lb, 14, 14).map(T);
    R = R.map(T); L = L.map(T);
    const neck = T(up), head = T([up[0] + sin((p.lean + p.head) * D) * 13, up[1] - 13]), H = T([0, 0]);
    const j = { x: p.x, lh: LA[2], rh: RA[2], head };
    c.save(); c.translate(X, Y); c.scale(size, size);
    if (!g && !o.air) { c.globalAlpha = .22; oval(c, p.x, 1, 24 + p.y * .3, 4.5, '#10282e'); c.globalAlpha = 1; }
    if (!g) s.pose?.under?.(c, j);
    const leg = q => {
      line(c, q, 8 + b * 2, P.skin); const m = [mix(q[0][0], q[1][0], .72), mix(q[0][1], q[1][1], .72)]; line(c, [q[0], m], 11 + b * 2, P.shorts);
      const d = Math.atan2(q[2][1] - q[1][1], q[2][0] - q[1][0]) - Math.PI / 2; c.save(); c.translate(q[2][0], q[2][1]); c.rotate(d); const w = mix(4, q === L ? -2 : 2, f); box(c, -6 + w, -3, 13, 7.5, 3.5, P.shoe); box(c, -6 + w, 2.4, 13, 2.4, 1.2, P.sole); c.restore();
    };
    const arm = q => { line(c, q, wd, P.skin); if (b > .25) { const m = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2]; dot(c, m[0], m[1], wd * .5 + 1.6 * b, P.skin); } dot(c, q[2][0], q[2][1], 4.4, P.skin); };
    if (f < .5) { arm(LA); leg(L); } else { leg(L); leg(R); if (abs(p.la) < 120) arm(LA); if (abs(p.ra) < 120) arm(RA); }
    // torso
    const n = [cos(p.lean * D), sin(p.lean * D)], sw = mix(4.5 + 2 * b, 8.5 + 5.5 * b, f), ww = mix(4, 6 + b, f);
    const q = [[top[0] - n[0] * sw, top[1] - n[1] * sw], [top[0] + n[0] * sw, top[1] + n[1] * sw], [ww, -1], [-ww, -1]].map(T);
    c.fillStyle = c.strokeStyle = P.tank; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath(); q.forEach((a, i) => i ? c.lineTo(...a) : c.moveTo(...a)); c.closePath(); c.fill(); c.stroke();
    line(c, [q[3], q[2]], 7, P.shorts);
    if (f < .5) leg(R);
    if (!g && f > .7 && o.bib != null) { c.save(); c.translate((H[0] + neck[0]) / 2, (H[1] + neck[1]) / 2 - 1); c.rotate((p.rot + p.lean) * D); c.font = "13px 'Lilita One',sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(o.bib, 0, 0); c.restore(); }
    line(c, [neck, head], 7, P.skin);
    // head
    c.save(); c.translate(...head); c.rotate((p.rot + p.lean * .5 + p.head) * D);
    const wv = sin(s.t * 7) * 3; if (!g) { line(c, [[-9, -4], [-15, -3 + wv * .4], [-21, -5 + wv]], 3, P.band); line(c, [[-9, -3], [-14, 1 - wv * .3], [-18, 3 - wv]], 3, P.band); }
    dot(c, 0, 0, 11.5, P.skin);
    if (!g) {
      c.save(); c.beginPath(); c.arc(0, 0, 11.6, 0, 7); c.clip(); c.fillStyle = P.hair; c.beginPath(); c.moveTo(-13, -13); c.lineTo(13, -13); c.lineTo(12, -6); c.lineTo(-7 - 0 * f, -6); c.lineTo(mix(-6, -12, f), mix(5, -3, f)); c.lineTo(-13, 6); c.fill(); c.fillStyle = P.band; c.fillRect(-13, -7.4, 26, 3.6); c.restore();
      c.fillStyle = P.hair; c.beginPath(); c.moveTo(-9, -8); c.quadraticCurveTo(-6, -17, 1, -14); c.quadraticCurveTo(9, -16, 10, -7.4); c.fill();
      const fx = 5 * (1 - f), e = 4.2 * mix(.45, 1, f);
      for (const k of [-1, 1]) if (p.eye > .3) oval(c, fx + k * e, .4, 1.5, 2.1 * p.eye, P.ink); else line(c, [[fx + k * e - 1.8, .8], [fx + k * e, 1.6], [fx + k * e + 1.8, .8]], 1.2, P.ink);
      if (p.open > .2) oval(c, fx, 5.6, 2.8, 2.6 * p.open + .6, '#7a1f14'); else { c.strokeStyle = P.ink; c.lineWidth = 1.5; c.beginPath(); c.moveTo(fx - 3, 5.2 - p.smile * .4); c.quadraticCurveTo(fx, 5.2 + p.smile * 2.8, fx + 3, 5.2 - p.smile * .4); c.stroke(); }
    }
    c.restore();
    if (f < .5) arm(RA); else { if (abs(p.la) >= 120) arm(LA); if (abs(p.ra) >= 120) arm(RA); }
    if (!g) s.pose?.over?.(c, j);
    c.restore();
    return j;
  }
  return { ACTS, make, play, step, draw, line, dot, oval, box, mix, sm };
})();
