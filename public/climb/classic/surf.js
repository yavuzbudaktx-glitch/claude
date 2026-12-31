// Riding out an urge: three minutes on a wave that builds, peaks and flattens.
const Surf = (() => {
  const LEN = 180, sin = Math.sin, { dot, oval, line, mix, sm } = Guy, man = Guy.make(); man.loop = true; man.act = 'surf';
  let cv, c, W, H, T = 0, t = 0, on = false, jump = 0, vy = 0, spin = 0, drops = [], end, flips = 0;
  const SEA = { day: ['#4cc3dc', '#d3f4ea', '#2ba7bd', '#138399', '#0b5f73', '#ffd23f'], dawn: ['#ff9a76', '#ffe2a6', '#e07f74', '#a8505f', '#6d2f4b', '#fff3c9'], dusk: ['#ff6a4d', '#ffcb63', '#cf5257', '#8c3552', '#541f40', '#fff0a8'], night: ['#04252b', '#15666c', '#127079', '#0c525d', '#073842', '#f2fbf4'] };
  const size = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); };
  const power = () => .22 + .78 * Math.pow(sin(Math.PI * Math.min(1, t / LEN)), 1.3);
  const breath = () => { const b = t % 10; return b < 4 ? sm(0, 4, b) : 1 - sm(4, 10, b); };
  const y = (x, i) => { const A = H * .085 * power() * (1 - i * .22); return H * (.66 + i * .1) - A * sin((x / Math.max(420, W * .75)) * 6.28 - T * (1.05 - i * .15) + i * 1.9) - A * .3 * sin(x / 90 + T * 1.4 + i) - (i === 1 ? 16 * breath() : 0); };
  function frame(dt, phase) {
    if (!on) return; T += dt * (.7 + power() * .7); t += dt; const S = SEA[phase];
    const g = c.createLinearGradient(0, 0, 0, H * .75); g.addColorStop(0, S[0]); g.addColorStop(1, S[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const F = W + H, sx = W * .78, sy = H * .4; if (phase !== 'night') { c.fillStyle = 'rgba(255,255,255,.14)'; for (let i = 0; i < 12; i++) { const a = T * .04 + i * .5236; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a) * F, sy + sin(a) * F); c.lineTo(sx + Math.cos(a + .24) * F, sy + sin(a + .24) * F); c.fill(); } } dot(c, sx, sy, Math.min(70, W * .11), S[5]);
    const sea = i => { c.fillStyle = S[2 + i]; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, y(x, i)); c.lineTo(W + 10, H); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = i === 1 ? 5 : 2.5; c.globalAlpha = i === 1 ? .95 : .4; c.beginPath(); for (let x = 0; x <= W + 10; x += 10) x ? c.lineTo(x, y(x, i)) : c.moveTo(x, y(x, i)); c.stroke(); c.globalAlpha = 1; };
    sea(0); sea(1);
    const mx = W * .42 + sin(T * .5) * W * .06, my = y(mx, 1), sl = Math.atan2(y(mx + 22, 1) - y(mx - 22, 1), 44), k = Math.min(1.7, H / 430);
    if (jump || vy) { vy += 900 * dt; jump += vy * dt; spin += 7.4 * dt; if (jump >= 0) { jump = vy = spin = 0; splash(mx, my, 26); } }
    if (dt && Math.random() < .5) drops.push({ x: mx - 34 * k, y: my, vx: -60 - Math.random() * 120, vy: -60 - Math.random() * 130 * power(), l: 1 });
    Guy.step(man, dt);
    c.save(); c.translate(mx, my + jump - 3); c.rotate(jump ? spin * -1 : sl); c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-46 * k, -5 * k); c.quadraticCurveTo(0, 5 * k, 50 * k, -9 * k); c.quadraticCurveTo(6 * k, 13 * k, -42 * k, 4 * k); c.fill(); line(c, [[-34 * k, 0], [34 * k, -1.5 * k]], 2.4, '#e8391d'); Guy.draw(c, man, 0, 1, k, { air: 1 }); c.restore();
    for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.vy += 420 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.l -= dt * 1.3; if (d.l <= 0) drops.splice(i, 1); else dot(c, d.x, d.y, 3.4 * d.l + 1, '#fff'); }
    sea(2);
    if (t >= LEN) { on = false; end?.(true); }
  }
  const splash = (x, yy, n) => { for (let i = 0; i < n; i++) drops.push({ x: x + (Math.random() - .5) * 70, y: yy, vx: (Math.random() - .5) * 260, vy: -120 - Math.random() * 260, l: 1 }); };
  return { LEN, start(el, f) { cv = el; c = cv.getContext('2d'); size(); t = T = jump = vy = spin = flips = 0; drops = []; end = f; on = true; }, stop() { on = false; }, size, frame, flip() { if (on && !jump) { vy = -520; jump = -1; flips++; return true; } }, idle(dt) { t += dt; if (t >= LEN) { on = false; end?.(true); } }, get on() { return on; }, get left() { return Math.max(0, LEN - t); }, get t() { return t; }, get inhale() { return t % 10 < 4; }, breath, get flips() { return flips; } };
})();
