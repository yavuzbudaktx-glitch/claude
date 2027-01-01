// The climber, his poses and his props. Angles are in degrees: 0 down, 90 to the right, 180 up.
import { T, clay, solid, ball, slab, disc, ring, Sausage, V, roll, group, put, mix, smooth as sm, noise } from './clay.js';
const D = Math.PI / 180, { sin, cos, abs, PI } = Math, U = .02;
const REST = { x: 0, y: 0, rot: 0, lean: 0, head: 0, front: 1, la: -16, lb: -8, ra: 16, rb: 8, lt: -6, ls: -2, rt: 6, rs: 2, seat: 0, sw: 0, eye: 1, smile: 1, open: 0 };
export const ACTS = {
  idle: { label: 'Stand', len: 0, f(t) { const b = sin(t * 2.2), w = t % 7 > 5 ? sm(5, 5.4, t % 7) * (1 - sm(6.6, 7, t % 7)) : 0; return { la: -16 - b * 3, lb: -8, ra: mix(16 + b * 3, 140, w), rb: mix(8, 165 + sin(t * 11) * 24, w), head: sin(t * .8) * 6, eye: t % 3.4 < .17 ? 0 : 1 }; } },
  lift: { label: 'Lift weights', len: 5.6, f(t) { const u = (t % 2.8) / 2.8, k = sm(.08, .32, u) * (1 - sm(.66, .9, u)), d = sin(PI * sm(0, .2, u)) + .6 * sin(PI * sm(.82, 1, u)); return { k, x: k > .97 ? (t * 12 % 2 | 0) * 1.2 : 0, la: -mix(52, 156, k), lb: -mix(168, 176, k), ra: mix(52, 156, k), rb: mix(168, 176, k), lt: -10 - 20 * d, ls: -4 + 16 * d, rt: 10 + 20 * d, rs: 4 - 16 * d, smile: k > .5 ? -.6 : .4, open: k > .5 ? .5 : 0 }; } },
  run: { label: 'Run or walk', len: 4.5, f(t) { const p = t * 9, leg = q => { const a = 42 * sin(q); return [a, a - 14 - 58 * Math.max(0, cos(q))]; }, [rt, rs] = leg(p), [lt, ls] = leg(p + PI); return { front: 0, y: -abs(cos(p)) * 6, lean: 14, rt, rs, lt, ls, ra: -46 * sin(p), rb: -46 * sin(p) + 80, la: 46 * sin(p), lb: 46 * sin(p) + 80, open: .3 }; } },
  throw: { label: 'Throw the phone', len: 6, f(t) { const u = t % 3, w = sm(.1, .7, u), r = sm(.72, .92, u), e = sm(1.5, 2, u); return { front: 0, lean: mix(mix(0, -14, w), mix(18, 0, e), r), ra: mix(mix(20, -115, w), mix(95, 20, e), r), rb: mix(mix(70, -170, w), mix(100, 12, e), r), la: mix(-10, 50, w) * (1 - r), lb: mix(10, 70, w) * (1 - r), rt: 18 * w, rs: 8 * w, lt: -18 * w, ls: -22 * w, smile: r > .5 ? 1.3 : .2 }; } },
  shower: { label: 'Cold shower', len: 5, f(t) { return { x: (t * 12 | 0) % 2 * 2 - 1, la: -26, lb: 66, ra: 26, rb: -66, lt: -4, ls: 1, rt: 4, rs: -1, head: (t * 12 | 0) % 2 * 4 - 2, smile: -.8, open: .5 }; } },
  read: { label: 'Read', len: 5, f(t) { return { front: .25, seat: 27, sw: 1, lean: 6, head: 14 + sin(t) * 4, lt: 76, ls: 4, rt: 86, rs: 10, la: 34, lb: 92, ra: 40, rb: 96, smile: .6 }; } },
  sleep: { label: 'Sleep', len: 5.5, f(t) { return { rot: -90, seat: 15, sw: 1, x: 6, la: -8, lb: -4, ra: 8, rb: 4, lt: -4, ls: -2, rt: 4, rs: 2, eye: 0, smile: .5, open: .3 + sin(t * 1.8) * .2 }; } },
  float: { label: 'Be still', len: 5.5, f(t) { return { seat: 42 + sin(t * 1.9) * 7, sw: 1, la: -38, lb: 20, ra: 38, rb: -20, lt: -76, ls: 60, rt: 76, rs: -60, eye: 0, smile: .7 }; } },
  drink: { label: 'Drink water', len: 5, f(t) { const u = t % 2.5, k = sm(.2, .7, u) * (1 - sm(1.9, 2.3, u)); return { k, front: .3, ra: mix(24, 96, k), rb: mix(70, 206, k), la: -14, lb: -2, head: -16 * k, eye: k > .6 ? 0 : 1, open: k * .4 }; } },
  cheer: { label: 'Celebrate', len: 5, f(t) { const h = abs(sin(t * 4.4)); return { y: -h * 26, la: -150 + sin(t * 12) * 10, lb: -172, ra: 150 - sin(t * 12) * 10, rb: 172, lt: -8 - 22 * h, ls: -4 + 26 * h, rt: 8 + 22 * h, rs: 4 - 26 * h, smile: 1.4, open: .8 }; } },
  dance: { label: 'Dance', len: 6, f(t) { const s = sin(t * 6), k = abs(cos(t * 6)); return { x: s * 9, y: -k * 5, lean: s * 14, head: -s * 14, la: -95 - 55 * s, lb: -130 - 50 * s, ra: 95 - 55 * s, rb: 130 - 50 * s, lt: -14 - 14 * s, ls: 4 + 10 * s, rt: 14 - 14 * s, rs: -4 + 10 * s, smile: 1.4, open: .7 }; } },
  slip: { label: 'Slip', len: 5.2, f(t) { const d = sm(0, .35, t), u = sm(2, 2.7, t), q = d * (1 - u), h = sm(3, 3.4, t); return { q, front: 1 - q, x: -16 * q, y: -26 * sin(PI * d) * (1 - u), rot: -24 * q, seat: 13, sw: q, rt: mix(6, 106, q), rs: mix(2, 100, q), lt: mix(-6, 88, q), ls: mix(-2, 84, q), la: mix(-16, -40, q), lb: mix(-8, -46, q), ra: mix(mix(16, 40, q), 62, h), rb: mix(mix(8, 70, q), 138, h), head: q * 10, eye: q > .6 ? 0 : 1, smile: mix(1, -1, q), open: q * .3 }; } },
  push: { label: 'Push', len: 0, f(t) { const s = sin(t * 5); return { front: 0, lean: 26 + s * 3, rt: 44, rs: -8 + s * 5, lt: -30, ls: -46, ra: 84 + s * 5, rb: 96, la: 78 - s * 5, lb: 92, smile: -.6, open: .3, head: -8 }; } }
};
const SKIN = '#ffc526', BAND = '#f0356f', TANK = '#ffffff', BLUE = '#2f5cf0', INK = '#22143a', HAIR = '#ff7a1c', GOLD = '#ffd42e';

export class Figure extends T.Group {
  constructor() {
    super(); this.act = 'idle'; this.t = 0; this.cur = { ...REST }; this.buff = 0; const B = this.B = {}, add = (n, m, p = this) => (B[n] = m, p.add(m), m);
    for (const s of ['l', 'r']) { add(s + 'leg', new Sausage(SKIN)); add(s + 'short', new Sausage(BLUE, 8)); add(s + 'arm', new Sausage(SKIN)); add(s + 'hand', ball(.1, SKIN)); add(s + 'shoe', ball(.13, '#ffffff', 1.45, .75, 1.05)); }
    const chest = add('torso', ball(.3, TANK, 1, 1.15, .72)), cp = chest.geometry.attributes.position; for (let i = 0; i < cp.count; i++) { const q = 1 + cp.getY(i) * .95; cp.setX(i, cp.getX(i) * q); cp.setZ(i, cp.getZ(i) * (1 + cp.getY(i) * .4)); } chest.geometry.computeVertexNormals(); add('hips', ball(.21, BLUE, 1.12, .82, .95)); add('neck', new Sausage(SKIN, 4));
    const H = add('head', new T.Group()); H.add(ball(.31, SKIN, 1, 1.04, .98, .035)); const band = ring(.305, .045, BAND); put(band, 0, .1, 0, PI / 2 - .12); H.add(band);
    H.add(put(ball(.26, HAIR, 1, .6, .95), -.01, .2, -.05)); B.quiff = group(roll([[-.2, .27, .08], [-.04, .4, .14], [.14, .4, .14], [.24, .33, .1]], .1, HAIR, .05, 10), roll([[-.16, .34, -.06], [.02, .45, 0], [.17, .46, .02]], .085, HAIR, .035, 8)); H.add(B.quiff);
    B.tails = [new Sausage(BAND, 6), new Sausage(BAND, 6)]; H.add(...B.tails); B.eyes = []; B.lids = [];
    for (const s of [-1, 1]) { const e = put(ball(.082, '#ffffff', 1, 1.15, .7, .01), s * .115, .0, .265); e.add(put(ball(.036, INK, 1, 1, .7, .01), s * -.012, -.008, .072)); B.eyes.push(e); const l = roll([[s * .115 - .06, -.005, .3], [s * .115, -.035, .315], [s * .115 + .06, -.005, .3]], .015, INK, .015, 6); B.lids.push(l); H.add(e, l); }
    H.add(put(ball(.052, '#ff9d1e'), 0, -.065, .315)); B.smile = new Sausage(INK, 8, 8); B.mouth = put(ball(.062, '#5e1030', 1, 1, .5, .01), 0, -.2, .262); H.add(B.smile, B.mouth); this.props(); this.pose(0);
  }
  props() {
    const P = this.P = {}, on = (act, g) => { g.visible = false; (P[act] ||= []).push(g); this.add(g); return g; }, W = '#ffffff', A = '#e63a7a', C = '#35c3e8';
    const bar = this.bar = on('lift', group(roll([[-1.1, 0, 0], [0, 0, 0], [1.1, 0, 0]], .035, '#9aa3b8'))); for (const s of [-1, 1]) bar.add(put(disc(.36, .13, INK), s * .78, 0, 0, 0, 0, PI / 2), put(disc(.27, .12, A), s * .95, 0, 0, 0, 0, PI / 2));
    this.dust = on('run', group(...[0, 1, 2, 3, 4].map(() => ball(.1, W))));
    this.phone = on('throw', group(slab(.24, .42, .07, INK, .04, .005), put(slab(.19, .33, .02, clay(C, { emissive: C, emissiveIntensity: .5 }), .02, .004), 0, 0, .042)));
    this.rain = on('shower', group(...[...Array(14)].map((_, i) => ball(.042, i % 3 ? C : W, .8, 2.1, .8)))); on('shower', put(group(...[[-.44, 0, .27], [0, .14, .36], [.42, .02, .29], [.05, -.1, .28], [-.2, .05, .28]].map(([x, y, r]) => put(ball(r, W), x, y, 0))), 0, 2.72, 0));
    on('read', group(put(disc(.32, .44, '#9a5b34'), -.1, .22, 0), put(disc(.3, .05, '#e8b27a'), -.1, .45, 0))); this.book = on('read', group(put(slab(.34, .4, .05, A, .02), -.17, 0, 0, 0, .35, 0), put(slab(.34, .4, .05, A, .02), .17, 0, 0, 0, -.35, 0), put(slab(.3, .36, .05, W, .015), -.15, .01, .045, 0, .35, 0), put(slab(.3, .36, .05, W, .015), .15, .01, .045, 0, -.35, 0))); this.page = put(slab(.29, .35, .012, W, .01), 0, .01, .06); this.book.add(this.page);
    on('sleep', group(put(slab(2.5, .16, 1, BLUE, .07), 0, .08, 0), put(ball(.34, W, 1, .45, 1.1), -.92, .24, 0))); this.quilt = on('sleep', put(ball(.62, BAND, 1.25, .42, .95), .42, .3, .02));
    this.zed = on('sleep', group(...[0, 1, 2].map(() => roll([[-.1, .1, 0], [.0, .1, 0], [.1, .1, 0], [0, 0, 0], [-.1, -.1, 0], [0, -.1, 0], [.1, -.1, 0]], .026, W, .026, 24))));
    this.halo = on('float', group(...[...Array(8)].map((_, i) => ball(.065, i % 2 ? GOLD : A)))); this.ripple = on('float', group(...[0, 1, 2].map(() => put(ring(.5, .035, GOLD), 0, .04, 0, PI / 2))));
    this.bottle = on('drink', group(put(disc(.1, .34, C), 0, .1, 0), put(disc(.055, .1, A), 0, .32, 0)));
    const pole = roll([[0, 0, 0], [0, 1.1, 0], [.02, 2.2, 0]], .038, W); this.cloth = solid(new T.PlaneGeometry(.8, .5, 10, 4), new T.MeshPhysicalMaterial({ color: A, roughness: .6, side: T.DoubleSide })); this.flag = on('cheer', put(group(pole, put(this.cloth, .42, 1.9, 0), put(ball(.07, GOLD), .02, 2.24, 0)), .95, 0, -.1));
    this.stars = on('slip', group(...[...Array(4)].map(() => ball(.06, GOLD))));
  }
  play(a) { this.act = a; this.t = 0; }
  step(dt, loop) { this.t += dt; const A = ACTS[this.act]; if (A.len && !loop && this.t > A.len) this.play('idle'); this.pose(dt); }
  pose(dt, snap) {
    const t = this.t, raw = ACTS[this.act].f(t), p = this.cur, k = dt && !snap ? .72 : 1, B = this.B, bf = this.buff, fr = Math.round(t * 12); for (const i in REST) p[i] = mix(p[i], raw[i] ?? REST[i], k);
    const f = p.front, g = 1 - f, v = (a, l) => [sin(a * D) * l, cos(a * D) * l], hx = 6 * f, hz = 5.5 * g, up = v(180 - p.lean, 27), sh = mix(3, 12 + 4 * bf, f), sz = (11 + 3 * bf) * g;
    const chain = (o, a, b, l) => { const m = [o[0] + v(a, l)[0], o[1] + v(a, l)[1]]; return [o, m, [m[0] + v(b, l)[0], m[1] + v(b, l)[1]]]; };
    let R = chain([hx, 0], p.rt, p.rs, 19), L = chain([-hx, 0], p.lt, p.ls, 19); const hip = mix(Math.max(R[2][1], L[2][1]) + 5, p.seat, p.sw), cr = cos(p.rot * D), sr = sin(p.rot * D);
    const W = (q, z = 0) => V((q[0] * cr - q[1] * sr + p.x) * U, -(q[0] * sr + q[1] * cr + p.y - hip) * U, z * U);
    const top = [up[0], up[1] + 4], ra = chain([top[0] + sh, top[1]], p.ra, p.rb, 14.5).map(q => W(q, sz)), la = chain([top[0] - sh, top[1]], p.la, p.lb, 14.5).map(q => W(q, -sz)); R = R.map((q, i) => W(q, hz + (p.sw > .5 && f > .6 ? i * 3 : 0))); L = L.map(q => W(q, -hz));
    const boil = fr % 5 * .7, ar = .088 + .05 * bf;
    for (const [s, leg, arm, n] of [['l', L, la, 1], ['r', R, ra, 4]]) {
      B[s + 'leg'].set(leg, .1 + .02 * bf, .082, n + boil); B[s + 'short'].set([leg[0], leg[0].clone().lerp(leg[1], .4), leg[0].clone().lerp(leg[1], .8)], (.15 + .025 * bf), .158, n + boil); B[s + 'arm'].set(arm, ar * 1.08, ar * .8, n + 2 + boil); B[s + 'hand'].position.copy(arm[2]); B[s + 'hand'].scale.setScalar(1 + bf * .15);
      const a = Math.atan2(leg[2].y - leg[1].y, leg[2].x - leg[1].x) + PI / 2, F = B[s + 'shoe']; F.rotation.set(0, -mix(PI / 2 + (s === 'l' ? .35 : -.35), 0, g), 0); F.rotation.order = 'ZYX'; F.rotation.z = a; F.position.copy(leg[2]).add(V(.05 * g, -.01, .05 * f).applyAxisAngle(V(0, 0, 1), a));
    }
    const mid = W([up[0] * .62, up[1] * .62]), tilt = -(p.rot + p.lean) * D; B.torso.position.copy(mid); B.torso.rotation.set(0, 0, tilt); B.torso.scale.set(mix(.66 + .24 * bf, .9 + .4 * bf, f), 1.14, mix(1 + .3 * bf, .74 + .16 * bf, f)); B.hips.position.copy(W([0, -1])); B.hips.rotation.z = tilt;
    const neck = W(up), head = W([up[0] + sin((p.lean + p.head) * D) * 17, up[1] - 17]); B.neck.set([neck, neck.clone().lerp(head, .3), neck.clone().lerp(head, .6)], .1, .1, 2);
    const H = B.head; H.position.copy(head); H.rotation.order = 'ZYX'; H.rotation.set(0, g * 1.05, -(p.rot + p.lean * .5 + p.head) * D); const w = sin(t * 7) * .09; B.tails.forEach((s, i) => s.set([V(-.2, .1, -.24), V(-.34, .08 + w * (i ? -.5 : .5), -.34), V(-.5, .06 - i * .13 + w, -.36)], .038, .03, i));
    const open = p.eye > .5; B.eyes.forEach(e => e.visible = open); B.lids.forEach(e => e.visible = !open); B.mouth.visible = p.open > .2; B.mouth.scale.set(1.25, .35 + p.open * .6, .5); B.smile.visible = !B.mouth.visible; if (B.smile.visible) B.smile.set([V(-.1, -.165 + p.smile * .018, .275), V(0, -.165 - p.smile * .035, .3), V(.1, -.165 + p.smile * .018, .275)], .019, .019);
    for (const n in this.P) this.P[n].forEach(o => o.visible = n === this.act); this.anim(raw, t, la[2], ra[2], head); this.headY = head.y; this.headX = head.x;
  }
  anim(r, t, lh, rh, hd) {
    const a = this.act, bits = g => g.children.entries();
    if (a === 'lift') this.bar.position.set((lh.x + rh.x) / 2, (lh.y + rh.y) / 2, .06);
    if (a === 'run') for (const [i, m] of bits(this.dust)) { const q = (t * 1.6 + i / 5) % 1; m.position.set(-.3 - q * 1.1, .08 + sin(q * 3) * .16 * (i % 3), (i % 3 - 1) * .16); m.scale.setScalar(Math.max(.01, 1.15 * (1 - q))); }
    if (a === 'throw') { const u = t % 3, q = u - .8; if (q < 0) { this.phone.position.copy(rh).add(V(.03, .16, .05)); this.phone.rotation.set(0, .5, .4); } else { this.phone.position.set(.7 + q * 3, 1.5 + q * 3 - q * q * 3, .3 + q); this.phone.rotation.set(q * 9, q * 5, q * 11); this.phone.visible = q < 1.7; } }
    if (a === 'shower') for (const [i, m] of bits(this.rain)) { const q = (t * 1.7 + i * .377) % 1; m.position.set(-.5 + (i * .29) % 1.02, 2.5 - q * 2.4, (i % 3 - 1) * .24 + .1); }
    if (a === 'read') { this.book.position.copy(rh).add(V(.16, .12, .06)); this.book.rotation.set(-.35, -.35, .06); const q = (t * .9) % 1 * PI; this.page.rotation.y = -q; this.page.position.set(.15 * cos(q), .01, .06 + .15 * sin(q)); }
    if (a === 'sleep') { this.quilt.scale.set(1.25, .42 + sin(t * 1.8) * .05, .95); for (const [i, m] of bits(this.zed)) { const q = (t * .4 + i / 3) % 1; m.position.set(-.75 + sin(q * 5) * .15, .75 + q * 1.1, .15); m.scale.setScalar(Math.max(.01, sin(q * PI) * 1.4)); } }
    if (a === 'float') { for (const [i, m] of bits(this.halo)) { const q = t * 1.2 + i * PI / 4; m.position.set(cos(q) * .95, 1.25 + sin(q * 2) * .1, sin(q) * .75); } for (const [i, m] of bits(this.ripple)) { const q = (t * .4 + i / 3) % 1; m.scale.set(.4 + q * 1.3, .4 + q * 1.3, Math.max(.01, 1 - q)); } }
    if (a === 'drink') { this.bottle.position.copy(rh).add(V(0, .02, .08)); this.bottle.rotation.z = mix(-.1, 1.95, r.k); }
    if (a === 'cheer') { const p = this.cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, sin(t * 8 - p.getX(i) * 7) * .09 * (p.getX(i) + .4)); p.needsUpdate = true; this.cloth.geometry.computeVertexNormals(); this.flag.scale.y = Math.max(.05, sm(0, .3, t)); }
    if (a === 'slip') { this.stars.visible = r.q > .5; for (const [i, m] of bits(this.stars)) { const q = t * 5 + i * PI / 2; m.position.set(hd.x + cos(q) * .42, hd.y + .34, sin(q) * .3); } }
  }
}
