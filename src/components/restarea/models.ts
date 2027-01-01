import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Everything in the scene is built here from primitives: no model files to
// download. One toon ramp is shared by every material, which is what makes the
// whole set read as one printed poster instead of a pile of parts.

const PI = Math.PI;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const ramp = (() => {
  const d = new Uint8Array([0, 0, 0, 0, 0, 70, 150, 205, 240, 255, 255].flatMap((v) => [v, v, v, 255]));
  const t = new THREE.DataTexture(d, 11, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

export const toon = (o: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });
const shared = toon({ vertexColors: true });

/* ---------- noise ---------- */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), f = x - xi, g = y - yi;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.17;
/** Small seeded generator, so the land is the same land on every visit. */
export const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/* ---------- builder: many primitives, one draw call ---------- */
type At = { p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] | number };
export class Build {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string, at: At = {}): this {
    let q = g.index ? g.toNonIndexed() : g.clone();
    const s = at.s ?? 1;
    const m = new THREE.Matrix4().compose(
      V(...(at.p ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(at.r ?? [0, 0, 0]))),
      typeof s === "number" ? V(s, s, s) : V(...s),
    );
    q = q.applyMatrix4(m);
    for (const k of Object.keys(q.attributes)) if (k !== "position" && k !== "normal") q.deleteAttribute(k);
    const c = new THREE.Color(color), n = q.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    q.setAttribute("color", new THREE.BufferAttribute(a, 3));
    this.parts.push(q);
    return this;
  }
  box(w: number, h: number, d: number, color: string, at?: At, round = 0) {
    return this.add(round ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d), color, at);
  }
  cyl(r1: number, r2: number, h: number, color: string, at?: At, seg = 20) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, at); }
  ball(r: number, color: string, at?: At) { return this.add(new THREE.SphereGeometry(r, 24, 16), color, at); }
  mesh(mat: THREE.Material = shared): THREE.Mesh {
    const m = new THREE.Mesh(mergeGeometries(this.parts), mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/** A rod between two points. */
const rod = (b: Build, a: THREE.Vector3, z: THREE.Vector3, r: number, color: string, r2 = r, seg = 8) => {
  const d = z.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
  const m = a.clone().add(z).multiplyScalar(0.5);
  b.add(g, color, { p: [m.x, m.y, m.z] });
};

/** A side silhouette given depth, with a soft edge. */
const extrude = (pts: [number, number][], depth: number, bevel = 0.05) => {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 12 });
  return g.translate(0, 0, -(depth - bevel * 2) / 2);
};

const wheel = () => new Build()
  .cyl(0.335, 0.335, 0.24, "#17181b", { r: [PI / 2, 0, 0] }, 28)
  .cyl(0.2, 0.2, 0.26, "#c9ccd0", { r: [PI / 2, 0, 0] }, 20)
  .cyl(0.07, 0.07, 0.285, "#5c6066", { r: [PI / 2, 0, 0] }, 12)
  .box(0.3, 0.05, 0.272, "#8b8f95").box(0.05, 0.3, 0.272, "#8b8f95").mesh();

export interface Vehicle extends THREE.Group { wheels: THREE.Mesh[]; lamps: THREE.Material[]; body: THREE.Group; flag?: THREE.Mesh }

function lights(body: THREE.Group, x: number, y: number, rear: number, zs: number[]): THREE.Material[] {
  const head = toon({ color: "#fff6d8", emissive: "#ffe7a3", emissiveIntensity: 0 });
  const tail = toon({ color: "#b3121f", emissive: "#ff2a1f", emissiveIntensity: 0 });
  for (const z of zs) {
    const h = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.19, 0.34, 2, 0.03), head); h.position.set(x, y, z);
    const t = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.17, 0.36, 2, 0.03), tail); t.position.set(rear, y + 0.02, z);
    body.add(h, t);
  }
  return [head, tail];
}

/** A Tofaş Şahin: all straight lines, and about as Turkish as a car gets. */
export function sahin(paint = "#e23d28"): Vehicle {
  const g = new THREE.Group() as Vehicle, body = new THREE.Group();
  const dark = "#17181b", glass = "#24404f", chrome = "#dfe2e4";
  const b = new Build()
    .add(extrude([[-2.08, 0.42], [-2.1, 0.98], [-1.28, 1.05], [1.02, 1.03], [2.02, 0.93], [2.08, 0.84], [2.06, 0.42]], 1.62), paint)
    .add(extrude([[-1.36, 1.0], [-0.92, 1.56], [0.38, 1.57], [0.98, 1.0]], 1.42, 0.06), paint)
    .box(3.9, 0.16, 1.5, dark, { p: [0, 0.36, 0] })
    // side glass, screens
    .add(extrude([[-0.82, 1.09], [-0.66, 1.46], [-0.26, 1.46], [-0.26, 1.09]], 1.47, 0.02), glass)
    .add(extrude([[-0.17, 1.09], [-0.17, 1.46], [0.33, 1.46], [0.7, 1.09]], 1.47, 0.02), glass)
    .box(0.04, 0.58, 1.22, glass, { p: [0.72, 1.3, 0], r: [0, 0, 0.84] })
    .box(0.04, 0.56, 1.2, glass, { p: [-1.18, 1.3, 0], r: [0, 0, -0.68] })
    // trim
    .box(4.0, 0.05, 1.66, dark, { p: [0, 0.7, 0] })
    .box(0.16, 0.16, 1.7, dark, { p: [2.1, 0.5, 0] }, 0.05).box(0.16, 0.16, 1.7, dark, { p: [-2.12, 0.5, 0] }, 0.05)
    .box(0.05, 0.03, 1.5, chrome, { p: [2.19, 0.53, 0] })
    .box(0.06, 0.18, 0.86, dark, { p: [2.07, 0.76, 0] }).box(0.07, 0.035, 0.9, chrome, { p: [2.08, 0.76, 0] })
    .box(0.03, 0.12, 0.46, "#f4f4f0", { p: [-2.15, 0.7, 0] })
    .box(0.02, 0.5, 1.665, "#a62c1c", { p: [-0.22, 0.82, 0] }).box(0.02, 0.34, 1.665, "#a62c1c", { p: [0.86, 0.84, 0] });
  for (const z of [-0.73, 0.73]) {
    b.box(0.17, 0.035, 0.05, chrome, { p: [-0.42, 0.93, z * 1.13] }).box(0.17, 0.035, 0.05, chrome, { p: [0.16, 0.93, z * 1.13] });
    b.box(0.12, 0.1, 0.14, dark, { p: [0.72, 1.1, z * 1.16] }, 0.03);
    for (const x of [-1.32, 1.3]) b.cyl(0.42, 0.42, 0.14, dark, { p: [x, 0.42, z * 1.02], r: [PI / 2, 0, 0] }, 28);
  }
  b.cyl(0.012, 0.012, 0.75, dark, { p: [-1.5, 1.38, -0.6], r: [0, 0, 0.14] }, 6);
  body.add(b.mesh());
  // a black and white flag on the aerial
  const fg = new THREE.PlaneGeometry(0.62, 0.36, 12, 1).translate(-0.31, 0, 0);
  const fc = new Float32Array(fg.attributes.position.count * 3);
  for (let i = 0; i < fg.attributes.position.count; i++) { const k = Math.floor((-fg.attributes.position.getX(i) / 0.62) * 4.99) % 2 ? 0.03 : 0.95; fc.set([k, k, k], i * 3); }
  fg.setAttribute("color", new THREE.BufferAttribute(fc, 3));
  const flag = new THREE.Mesh(fg, toon({ vertexColors: true, side: THREE.DoubleSide }));
  flag.position.set(-1.58, 1.56, -0.6); flag.castShadow = true; body.add(flag);
  g.lamps = lights(body, 2.07, 0.77, -2.11, [-0.58, 0.58]);
  g.wheels = [];
  for (const x of [-1.32, 1.3]) for (const z of [-0.74, 0.74]) { const w = wheel(); w.position.set(x, 0.335, z); g.add(w); g.wheels.push(w); }
  g.add(body); g.body = body; g.flag = flag;
  return g;
}

/** Passing traffic. Faces -x, because it is going home. */
export function pickup(paint: string): Vehicle {
  const g = new THREE.Group() as Vehicle, body = new THREE.Group(), dark = "#1b1c20", glass = "#28424f";
  const b = new Build()
    .add(extrude([[-2.5, 0.5], [-2.52, 1.08], [0.55, 1.08], [0.55, 1.12], [1.5, 1.12], [2.38, 1.0], [2.42, 0.5]], 1.74), paint)
    .add(extrude([[-0.62, 1.06], [-0.52, 1.72], [0.86, 1.72], [1.42, 1.06]], 1.54, 0.07), paint)
    .add(extrude([[-0.42, 1.18], [-0.36, 1.6], [0.16, 1.6], [0.16, 1.18]], 1.59, 0.02), glass)
    .add(extrude([[0.26, 1.18], [0.26, 1.6], [0.8, 1.6], [1.14, 1.18]], 1.59, 0.02), glass)
    .box(0.04, 0.68, 1.3, glass, { p: [1.17, 1.42, 0], r: [0, 0, 0.7] })
    .box(1.66, 0.06, 1.44, dark, { p: [-1.55, 1.11, 0] })
    .box(4.7, 0.2, 1.5, dark, { p: [0, 0.42, 0] })
    .box(0.14, 0.2, 1.8, "#c9ccd0", { p: [2.46, 0.58, 0] }, 0.05).box(0.14, 0.18, 1.8, "#c9ccd0", { p: [-2.56, 0.58, 0] }, 0.05)
    .box(4.5, 0.07, 1.78, "#d9dcde", { p: [0, 0.74, 0] });
  for (const z of [-0.8, 0.8]) for (const x of [-1.5, 1.52]) b.cyl(0.47, 0.47, 0.14, dark, { p: [x, 0.5, z], r: [PI / 2, 0, 0] }, 24);
  body.add(b.mesh());
  g.lamps = lights(body, 2.41, 0.9, -2.53, [-0.64, 0.64]);
  g.wheels = [];
  for (const x of [-1.5, 1.52]) for (const z of [-0.8, 0.8]) { const w = wheel(); w.scale.setScalar(1.18); w.position.set(x, 0.395, z); g.add(w); g.wheels.push(w); }
  g.add(body); g.body = body; g.rotation.y = PI;
  return g;
}

/** Butterfly-roof picnic shelter, the 1950s Texas highway department kind. */
export function shelter(): THREE.Group {
  const g = new THREE.Group();
  const stone = ["#c9a27c", "#b98d68", "#d8b892", "#a87f5f"], r = rng(7);
  const b = new Build().box(6.6, 0.16, 3.6, "#d8d3c6", { p: [0, 0.08, 0] }, 0.04);
  for (const x of [-2.25, 2.25]) {
    for (let y = 0; y < 7; y++) for (let k = 0; k < 2; k++) {
      const w = 0.34 + r() * 0.16;
      b.box(w, 0.27, 1.02, stone[Math.floor(r() * 4)], { p: [x - 0.21 + k * 0.42, 0.3 + y * 0.28, (r() - 0.5) * 0.05] }, 0.05);
    }
  }
  // two wings meeting low in the middle
  const wing = (s: number) => b
    .box(3.95, 0.13, 3.9, "#f5f1e6", { p: [s * 1.9, 2.62, 0], r: [0, 0, s * 0.17] }, 0.03)
    .box(3.95, 0.2, 0.1, "#d8402a", { p: [s * 1.9, 2.59, 1.96], r: [0, 0, s * 0.17] })
    .box(3.95, 0.2, 0.1, "#d8402a", { p: [s * 1.9, 2.59, -1.96], r: [0, 0, s * 0.17] })
    .box(0.1, 0.2, 4.0, "#d8402a", { p: [s * 3.85, 2.92, 0], r: [0, 0, s * 0.17] })
    .box(3.7, 0.12, 0.14, "#8a5a3a", { p: [s * 1.9, 2.5, 0.9], r: [0, 0, s * 0.17] })
    .box(3.7, 0.12, 0.14, "#8a5a3a", { p: [s * 1.9, 2.5, -0.9], r: [0, 0, s * 0.17] });
  wing(1); wing(-1);
  // table and benches
  const wood = "#b06a38", leg = "#5a5d60";
  for (let i = 0; i < 4; i++) b.box(2.3, 0.07, 0.19, wood, { p: [0, 0.92, -0.33 + i * 0.22] }, 0.02);
  for (const z of [-0.85, 0.85]) b.box(2.3, 0.07, 0.3, wood, { p: [0, 0.58, z] }, 0.02);
  for (const x of [-0.8, 0.8]) {
    rod(b, V(x, 0.16, -0.75), V(x, 0.9, 0.25), 0.04, leg); rod(b, V(x, 0.16, 0.75), V(x, 0.9, -0.25), 0.04, leg);
    b.box(0.07, 0.07, 1.8, leg, { p: [x, 0.52, 0] });
  }
  // thermos and a tea glass, because someone stopped here
  b.cyl(0.07, 0.08, 0.3, "#1f6f5c", { p: [0.5, 1.1, 0.1] }).cyl(0.05, 0.06, 0.08, "#dfe2e4", { p: [0.5, 1.29, 0.1] })
    .cyl(0.045, 0.035, 0.11, "#a8321b", { p: [0.24, 1.01, 0.2] }, 12).cyl(0.075, 0.075, 0.015, "#f5f1e6", { p: [0.24, 0.965, 0.2] });
  g.add(b.mesh());
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshBasicMaterial({ color: "#ffe2a0" }));
  bulb.position.set(0, 2.18, 0.2); bulb.name = "bulb"; g.add(bulb);
  return g;
}

/** A live oak: wide, low, leaning, older than the road. */
export function oak(c1: string, c2: string): THREE.Group {
  const g = new THREE.Group(), r = rng(23), t = new Build(), bark = "#6d5644";
  const seg = (a: THREE.Vector3, z: THREE.Vector3, r1: number, r2: number) => { rod(t, a, z, r1, bark, r2, 10); t.ball(r2 * 1.02, bark, { p: [z.x, z.y, z.z] }); };
  seg(V(0, -0.2, 0), V(0.16, 1.1, 0), 0.42, 0.33);
  seg(V(0.16, 1.1, 0), V(-0.9, 2.25, 0.3), 0.26, 0.17); seg(V(-0.9, 2.25, 0.3), V(-2.1, 2.75, 0.1), 0.17, 0.09);
  seg(V(0.16, 1.1, 0), V(0.75, 2.35, -0.25), 0.27, 0.18); seg(V(0.75, 2.35, -0.25), V(2.0, 3.0, 0.1), 0.18, 0.09);
  seg(V(0.16, 1.1, 0), V(0.1, 2.9, 0.1), 0.2, 0.12);
  g.add(t.mesh());
  const leaves = new Build();
  const blob = (x: number, y: number, z: number, s: number, c: string) => {
    const q = mergeVertices(new THREE.IcosahedronGeometry(1, 4).deleteAttribute("uv").deleteAttribute("normal")), p = q.attributes.position as THREE.BufferAttribute, v = V(0, 0, 0), o = r() * 50;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.82 + fbm(v.x * 2.3 + o, v.y * 2.3 + v.z * 1.9 + o) * 0.42; p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k); }
    q.computeVertexNormals();
    leaves.add(q, c, { p: [x, y, z], s });
  };
  const C: [number, number, number, number][] = [[-2.5, 3.0, 0.1, 1.05], [-1.5, 3.5, -0.3, 1.25], [-0.5, 3.9, 0.2, 1.35], [0.7, 3.95, -0.2, 1.4], [1.8, 3.6, 0.1, 1.25], [2.7, 3.1, 0, 1.0], [-1.9, 2.9, 0.8, 0.85], [0.1, 3.3, 0.95, 1.05], [1.5, 3.0, 0.8, 0.9], [-0.7, 3.2, -0.9, 1.1], [1.1, 3.2, -0.9, 1.05]];
  C.forEach(([x, y, z, s], i) => blob(x, y, z, s, i % 3 === 1 ? c2 : c1));
  const crown = leaves.mesh(); crown.name = "crown"; g.add(crown);
  return g;
}

export interface Cat extends THREE.Group { sit: THREE.Group; sleep: THREE.Group; head: THREE.Group; tail: THREE.Group; lids: THREE.Mesh[]; breath: THREE.Mesh }

/** A tuxedo street cat. Black and white, naturally. */
export function cat(): Cat {
  const g = new THREE.Group() as Cat, blk = "#2a2c37", wht = "#f6f3ea", pink = "#e79a95";
  const sit = new THREE.Group(), sleep = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group();
  sit.add(new Build()
    .ball(0.4, blk, { p: [0, 0.4, -0.06], s: [0.92, 1, 1.05] }).ball(0.3, blk, { p: [0, 0.74, 0.06], s: [0.88, 1.1, 0.86] })
    .ball(0.22, wht, { p: [0, 0.66, 0.2], s: [0.8, 1.35, 0.72] })
    .ball(0.17, blk, { p: [-0.27, 0.16, 0.12], s: [0.9, 0.9, 1.5] }).ball(0.17, blk, { p: [0.27, 0.16, 0.12], s: [0.9, 0.9, 1.5] })
    .cyl(0.075, 0.085, 0.5, blk, { p: [-0.11, 0.3, 0.3] }).cyl(0.075, 0.085, 0.5, blk, { p: [0.11, 0.3, 0.3] })
    .ball(0.1, wht, { p: [-0.11, 0.07, 0.35], s: [1, 0.72, 1.25] }).ball(0.1, wht, { p: [0.11, 0.07, 0.35], s: [1, 0.72, 1.25] })
    .ball(0.09, wht, { p: [-0.29, 0.06, 0.34], s: [1, 0.7, 1.2] }).ball(0.09, wht, { p: [0.29, 0.06, 0.34], s: [1, 0.7, 1.2] }).mesh());
  const ear = (s: number) => new THREE.ConeGeometry(0.105, 0.22, 4).rotateY(PI / 4).rotateZ(-s * 0.2).translate(s * 0.17, 0.27, 0);
  const hd = new Build().ball(0.285, blk, { s: [1.04, 0.92, 0.95] })
    .add(ear(1), blk).add(ear(-1), blk)
    .add(new THREE.ConeGeometry(0.06, 0.14, 4).rotateY(PI / 4).rotateZ(-0.2).translate(0.17, 0.26, 0.045), pink)
    .add(new THREE.ConeGeometry(0.06, 0.14, 4).rotateY(PI / 4).rotateZ(0.2).translate(-0.17, 0.26, 0.045), pink)
    .ball(0.085, wht, { p: [-0.062, -0.075, 0.235] }).ball(0.085, wht, { p: [0.062, -0.075, 0.235] })
    .ball(0.06, wht, { p: [0, 0.02, 0.255], s: [0.5, 1.8, 0.4] })
    .ball(0.028, pink, { p: [0, -0.02, 0.312], s: [1.2, 0.8, 0.8] });
  for (const s of [-1, 1]) hd.ball(0.062, "#c9dc4c", { p: [s * 0.115, 0.055, 0.225], s: [1, 1.06, 0.6] }).ball(0.032, "#101114", { p: [s * 0.113, 0.055, 0.257], s: [0.62, 1.3, 0.5] });
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) hd.box(0.2, 0.007, 0.007, "#f6f3ea", { p: [s * 0.22, -0.07 + k * 0.028, 0.23], r: [0, s * -0.35, s * k * 0.16] });
  head.add(hd.mesh()); head.position.set(0, 1.1, 0.14);
  const lidM = toon({ color: blk });
  g.lids = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), lidM); m.position.set(s * 0.115, 0.058, 0.225); m.scale.set(1, 0.05, 0.66); m.visible = false; head.add(m); return m; });
  const tube = (pts: THREE.Vector3[], rad: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, rad, 10);
  tail.add(new Build().add(tube([V(0, 0, 0), V(0.28, 0.02, 0.02), V(0.55, 0.12, 0.12), V(0.62, 0.34, 0.16), V(0.5, 0.48, 0.14)], 0.062), blk).ball(0.072, wht, { p: [0.49, 0.49, 0.14] }).mesh());
  tail.position.set(0.22, 0.1, -0.26); sit.add(head, tail);
  const curl = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 18), toon({ color: blk })); curl.scale.set(1.18, 0.6, 0.92); curl.position.y = 0.26; curl.castShadow = true;
  sleep.add(curl, new Build().ball(0.24, blk, { p: [-0.36, 0.22, 0.24], s: [1.04, 0.86, 0.95] })
    .add(ear(1), blk, { p: [-0.36, 0.17, 0.22], s: 0.85 }).add(ear(-1), blk, { p: [-0.36, 0.17, 0.22], s: 0.85 })
    .ball(0.075, wht, { p: [-0.38, 0.15, 0.45] })
    .box(0.09, 0.012, 0.02, "#6a6b72", { p: [-0.45, 0.25, 0.455], r: [0, 0, 0.25] }).box(0.09, 0.012, 0.02, "#6a6b72", { p: [-0.28, 0.25, 0.465], r: [0, 0, -0.25] })
    .add(tube([V(0.5, 0.14, 0.05), V(0.42, 0.1, 0.38), V(0.1, 0.09, 0.5), V(-0.15, 0.09, 0.48)], 0.07), blk).ball(0.08, wht, { p: [-0.16, 0.09, 0.48] })
    .ball(0.11, wht, { p: [-0.05, 0.1, 0.42], s: [1.3, 0.6, 0.9] }).mesh());
  sleep.visible = false;
  g.add(sit, sleep);
  Object.assign(g, { sit, sleep, head, tail, breath: curl });
  return g;
}

/** Aermotor windmill. Its wheel turns at today's actual wind speed. */
export function windmill(): { group: THREE.Group; wheel: THREE.Group } {
  const g = new THREE.Group(), b = new Build(), steel = "#8d949a", H = 6;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rod(b, V(x * 0.95, 0, z * 0.95), V(x * 0.14, H, z * 0.14), 0.045, steel);
  for (let i = 1; i < 6; i++) { const k = 0.95 - (0.81 * i) / 6, y = (H * i) / 6; for (const [a, c] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) rod(b, V(a[0] * k, y, a[1] * k), V(c[0] * k, y, c[1] * k), 0.025, steel); }
  b.box(0.04, 0.5, 1.1, "#d8402a", { p: [0, H + 0.12, -1.1] }).box(0.05, 0.05, 1.3, steel, { p: [0, H + 0.1, -0.5] }).cyl(0.9, 0.9, 0.5, "#9a8f78", { p: [1.9, 0.25, 0.4] }, 24);
  g.add(b.mesh());
  const w = new THREE.Group(), f = new Build().cyl(0.14, 0.14, 0.16, "#5c6066", { r: [PI / 2, 0, 0] });
  for (let i = 0; i < 18; i++) { const a = (i / 18) * PI * 2; f.add(new THREE.BoxGeometry(0.2, 0.8, 0.02).rotateY(0.5).translate(0, 0.82, 0).rotateZ(a), i % 2 ? "#eceae2" : "#d9d6cb"); }
  f.add(new THREE.TorusGeometry(0.98, 0.02, 6, 40), steel);
  w.add(f.mesh()); w.position.set(0, H + 0.12, 0.3); g.add(w);
  return { group: g, wheel: w };
}

/** Town water tower with the city's name on it. */
export function waterTower(name: string): THREE.Group {
  const g = new THREE.Group(), b = new Build(), w = "#eef0ea";
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; rod(b, V(Math.cos(a) * 1.7, 0, Math.sin(a) * 1.7), V(Math.cos(a) * 1.35, 5.2, Math.sin(a) * 1.35), 0.09, "#c3c8c6"); }
  b.cyl(0.28, 0.28, 5.2, "#c3c8c6", { p: [0, 2.6, 0] }).add(new THREE.SphereGeometry(1.95, 32, 16, 0, PI * 2, PI / 2, PI / 2), w, { p: [0, 5.6, 0], s: [1, 0.45, 1] })
    .cyl(1.95, 1.95, 1.3, w, { p: [0, 6.25, 0] }, 32).add(new THREE.SphereGeometry(1.95, 32, 16, 0, PI * 2, 0, PI / 2), "#d8402a", { p: [0, 6.9, 0], s: [1, 0.5, 1] })
    .add(new THREE.TorusGeometry(2.05, 0.05, 6, 40).rotateX(PI / 2), "#c3c8c6", { p: [0, 5.66, 0] }).ball(0.12, "#d8402a", { p: [0, 7.95, 0] });
  g.add(b.mesh());
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 256;
  const x = cv.getContext("2d")!; x.fillStyle = w; x.fillRect(0, 0, 1024, 256); x.fillStyle = "#1d3c52"; x.textAlign = "center"; x.textBaseline = "middle";
  let px = 190; do { x.font = `800 ${px}px Overpass, sans-serif`; px -= 8; } while (x.measureText(name.toUpperCase()).width > 900 && px > 40);
  x.fillText(name.toUpperCase(), 512, 140);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.965, 1.965, 1.1, 32, 1, true, -1.15, 2.3), toon({ map: t })); band.position.y = 6.25; g.add(band);
  return g;
}

/** Mid-century clouds: stacked rounded bars, flat to the viewer. */
export function cloud(seed: number): THREE.Mesh {
  const r = rng(seed + 3), b = new Build(), n = 3 + Math.floor(r() * 2); let w = 7 + r() * 5, x = 0;
  for (let i = 0; i < n; i++) { b.add(new THREE.CapsuleGeometry(0.62, w, 8, 20).rotateZ(PI / 2), "#ffffff", { p: [x, i * 0.95, -i * 0.12], s: [1, 1, 0.55] }); const k = w * (0.42 + r() * 0.28); x += (r() - 0.5) * (w - k) * 1.3; w = k; }
  const m = b.mesh(toon({ vertexColors: true, fog: false })); m.castShadow = m.receiveShadow = false;
  return m;
}

/** One bluebonnet; the world instances these, one per task you finish. */
export function bluebonnet(): THREE.BufferGeometry {
  const b = new Build().cyl(0.02, 0.025, 0.5, "#4d8a3a", { p: [0, 0.25, 0] }, 6);
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) { const a = (k / 5) * PI * 2 + i, q = 0.085 - i * 0.011; b.add(new THREE.SphereGeometry(0.05 - i * 0.004, 8, 6), i === 4 ? "#f7f4ff" : i % 2 ? "#3350c8" : "#4767e6", { p: [Math.cos(a) * q, 0.42 + i * 0.085, Math.sin(a) * q] }); }
  for (let k = 0; k < 5; k++) { const a = (k / 5) * PI * 2; b.box(0.2, 0.015, 0.05, "#5b9a44", { p: [Math.cos(a) * 0.1, 0.16, Math.sin(a) * 0.1], r: [0, -a, 0.35] }); }
  return b.mesh().geometry;
}
