// Plasticine: materials, lumpy shapes and rolled "sausages" that everything on the set is made of.
import * as T from './lib/three.module.min.js';
export { T };
const h = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export const rnd = i => h(i, 1.7, 4.2);
const sm = t => t * t * (3 - 2 * t), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => sm(Math.min(1, Math.max(0, (x - a) / (b - a)))); export { mix };
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z), q = (a, b) => mix(h(X, Y + a, Z + b), h(X + 1, Y + a, Z + b), u);
  return mix(mix(q(0, 0), q(1, 0), v), mix(q(0, 1), q(1, 1), v), w) * 2 - 1;
}
// Thumb dents and fingerprints, shared by every piece of clay as a bump map.
const prints = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) { const x = rnd(i) * 512, y = rnd(i + 300) * 512, r = 10 + rnd(i + 600) * 46, d = rnd(i + 900) > .5; for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); q.addColorStop(0, d ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.24)'); q.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = q; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } }
  g.lineWidth = 2; for (let i = 0; i < 9; i++) { const x = 50 + rnd(i + 40) * 410, y = 50 + rnd(i + 80) * 410, a = rnd(i + 11) * 3; for (let k = 2; k < 10; k++) { g.strokeStyle = `rgba(0,0,0,${.34 - k * .03})`; g.beginPath(); g.ellipse(x, y, k * 4.2, k * 5.8, a, 0, 5.2); g.stroke(); } }
  for (let i = 0; i < 1500; i++) { g.fillStyle = rnd(i + 5000) > .5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.13)'; g.fillRect(rnd(i) * 512, rnd(i + 2000) * 512, 2, 2); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
})();
const mats = {};
export const clay = (color, o = {}) => mats[color + JSON.stringify(o)] ||= new T.MeshPhysicalMaterial({ color, roughness: .62, clearcoat: .22, clearcoatRoughness: .55, bumpMap: prints, bumpScale: 2.2, ...o });
export const solid = (geo, mat) => { const m = new T.Mesh(geo, typeof mat === 'string' ? clay(mat) : mat); m.castShadow = m.receiveShadow = true; return m; };
export function lump(geo, amt = .06, f = 2, seed = 0) {
  const p = geo.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = noise(v.x * f + seed, v.y * f + seed * 1.3, v.z * f - seed), l = v.length() || 1; v.multiplyScalar(1 + n * amt / Math.max(.3, l)); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); return geo;
}
let sd = 1;
export const ball = (r, col, sx = 1, sy = 1, sz = 1, amt = .05) => { const m = solid(lump(new T.SphereGeometry(r, 28, 20), r * amt * 2, 2.2 / r, sd++), col); m.scale.set(sx, sy, sz); return m; };
export function slab(w, hh, d, col, r = .06, amt = .02) { // a rounded, slightly wonky block
  const s = new T.Shape(), a = w / 2 - r, b = hh / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
  const g = new T.ExtrudeGeometry(s, { depth: Math.max(.01, d - r), bevelEnabled: true, bevelSize: r * .5, bevelThickness: r * .5, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(d - r) / 2); const p = g.attributes.position, k = sd++;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + noise(p.getX(i) * 3, p.getY(i) * 3, k) * amt, p.getY(i) + noise(p.getX(i) * 3, p.getY(i) * 3, k + 9) * amt, p.getZ(i)); g.computeVertexNormals(); return solid(g, col);
}
export const disc = (r, d, col) => { const m = solid(lump(new T.CylinderGeometry(r, r * 1.02, d, 30, 2), r * .05, 2 / r, sd++), col); return m; };
export const ring = (r, t, col) => solid(lump(new T.TorusGeometry(r, t, 12, 34), t * .5, 3 / r, sd++), col);

// A rolled piece of clay along a path. `set` can be called every frame to re-pose it.
export class Sausage extends T.Mesh {
  constructor(col, seg = 14, rad = 12) {
    super(new T.BufferGeometry(), typeof col === 'string' ? clay(col) : col); this.castShadow = this.receiveShadow = true; this.seg = seg; this.rad = rad; const R = this.R = seg + 7, n = R * (rad + 1), ix = [], uv = new Float32Array(n * 2); this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    for (let i = 0; i < R; i++) for (let j = 0; j <= rad; j++) { uv[(i * (rad + 1) + j) * 2] = j / rad; uv[(i * (rad + 1) + j) * 2 + 1] = i / R * 2; if (i < R - 1 && j < rad) { const a = i * (rad + 1) + j, b = a + rad + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } }
    this.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2)); this.geometry.setIndex(ix); this.frustumCulled = false;
  }
  set(pts, r0, r1 = r0, seed = 0, amt = .09, closed = false) {
    const c = new T.CatmullRomCurve3(pts, closed, 'centripetal'), p = this.geometry.attributes.position, { seg, rad, R } = this, P = new T.Vector3(), t = new T.Vector3(), N = new T.Vector3(), B = new T.Vector3(), Z = new T.Vector3(); let o = 0;
    for (let i = 0; i < R; i++) {
      const k = Math.min(1, Math.max(0, (i - 3) / seg)); c.getPoint(k, P); c.getTangent(k, t); let r = mix(r0, r1, k); if (!closed && (i < 3 || i > seg + 3)) { const a = (i < 3 ? 3 - i : i - seg - 3) / 3 * Math.PI / 2; P.addScaledVector(t, (i < 3 ? -1 : 1) * r * Math.sin(a)); r *= Math.max(.001, Math.cos(a)); }
      Z.set(Math.abs(t.z) > .92 ? 1 : 0, 0, Math.abs(t.z) > .92 ? 0 : 1); N.crossVectors(Z, t).normalize(); B.crossVectors(t, N);
      for (let j = 0; j <= rad; j++) { const a = j / rad * 6.28318 - 1.5708, cx = Math.cos(a), sx = Math.sin(a), q = r * (1 + amt * noise(cx * 1.6 + seed, k * 5 + seed * 2, sx * 1.6)); p.setXYZ(o++, P.x + (N.x * cx + B.x * sx) * q, P.y + (N.y * cx + B.y * sx) * q, P.z + (N.z * cx + B.z * sx) * q); }
    }
    p.needsUpdate = true; this.geometry.computeVertexNormals(); return this;
  }
}
export const V = (x, y, z = 0) => new T.Vector3(x, y, z);
export const roll = (pts, r, col, r1 = r, seg = 18) => new Sausage(col, seg).set(pts.map(p => V(...p)), r, r1, sd++);
export const group = (...a) => { const g = new T.Group(); a.forEach(x => g.add(x)); return g; };
export const put = (m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };

// Digits rolled out of clay. Each is one or two strokes in a 1 x 1.6 box.
const G = { 0: [[[.5, 1.6], [.08, 1.25], [.08, .35], [.5, 0], [.92, .35], [.92, 1.25], [.52, 1.6]]], 1: [[[.2, 1.25], [.55, 1.6], [.55, .8], [.55, 0]]], 2: [[[.1, 1.22], [.3, 1.55], [.72, 1.52], [.86, 1.1], [.5, .5], [.1, .02], [.5, .03], [.92, .02]]], 3: [[[.12, 1.42], [.5, 1.6], [.86, 1.25], [.42, .86], [.9, .5], [.55, 0], [.1, .16]]], 4: [[[.62, 1.6], [.35, 1.05], [.06, .5], [.5, .5], [.98, .5]], [[.7, 1.0], [.7, .5], [.7, 0]]], 5: [[[.86, 1.58], [.5, 1.58], [.2, 1.56], [.14, .95], [.55, 1.02], [.9, .6], [.6, .02], [.1, .12]]], 6: [[[.75, 1.58], [.3, 1.15], [.08, .5], [.42, 0], [.88, .3], [.72, .78], [.35, .8], [.12, .5]]], 7: [[[.08, 1.56], [.5, 1.56], [.92, 1.55], [.62, .8], [.4, 0]]], 8: [[[.5, .86], [.14, 1.22], [.5, 1.6], [.86, 1.22], [.5, .86], [.08, .42], [.5, 0], [.92, .42], [.53, .86]]], 9: [[[.86, 1.1], [.5, .82], [.12, 1.15], [.45, 1.6], [.86, 1.3], [.84, .7], [.5, 0]]] };
const digits = {};
export function digit(n, col) { const m = digits[n + col] ||= G[n].map(s => new Sausage(col, s.length * 9, 14).set((n === '0' || n === '8' ? s.slice(0, -1) : s).map(([x, y]) => V(x, y)), .165, .165, +n + 3, .1, n === '0' || n === '8').geometry); return group(...m.map(g => solid(g, col))); }

// Stop-motion clock: poses change twelve times a second, never in between.
export const FPS = 12;
