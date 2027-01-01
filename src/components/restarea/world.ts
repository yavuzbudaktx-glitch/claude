import * as THREE from "three";
import { skyAt, overcast, moonPhase, seasonGround, emptySky, type Sky, type Ground } from "./sky";
import { toon, noise, fbm, rng, Build, sahin, pickup, shelter, oak, cat, windmill, waterTower, cloud, bluebonnet, type Vehicle, type Cat } from "./models";

// A roadside rest area in which the road is today. Minutes map to x, so the
// car's position IS the time; everything lit by the sun is lit from where the
// sun actually is right now.

export interface RoadSign { key: string; at: number; to?: number; title: string; time: string; kind: "prayer" | "event"; done?: boolean }
export interface Weather { cloud: number; rain: number; snow: number; fog: number; wind: number }
export interface WorldData {
  start: number; end: number; now: number; sunrise: number; sunset: number;
  signs: RoadSign[]; heading: string; tab: string; rows: { label: string; value: string; hot?: boolean }[];
  weather: Weather; month: number; city: string; flowers: number;
}

const FOV = 38, EYE = 6.1, PI = Math.PI, FONT = '"Overpass Variable", Overpass, sans-serif';
const GREEN = "#0a6b43", BLUE = "#17499b", BROWN = "#6b4024", WHITE = "#fbfaf4";
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const LANE = { near: 5.15, far: 2.45 }, ROAD = { far: 1.0, near: 6.7 }, SIGN_Z = -0.1;

const canvasOf = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!];
};
const texOf = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
const fit = (x: CanvasRenderingContext2D, s: string, max: number, px: number, w = 700) => { do { x.font = `${w} ${px}px ${FONT}`; px -= 2; } while (x.measureText(s).width > max && px > 14); return px + 2; };
const clip = (x: CanvasRenderingContext2D, s: string, max: number) => { if (x.measureText(s).width <= max) return s; while (s.length > 1 && x.measureText(s + "…").width > max) s = s.slice(0, -1); return s.trimEnd() + "…"; };

/** A sign face: a rounded slab with a printed front. Retroreflective at night. */
class Face {
  mesh = new THREE.Group(); ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mat: THREE.MeshToonMaterial; private plane: THREE.Mesh;
  constructor(public w: number, public h: number, res: number, r = 0.14, back = "#9aa0a3", solid = h) {
    const [c, x] = canvasOf(Math.round(w * res), Math.round(h * res)); this.ctx = x; this.tex = texOf(c);
    this.mat = toon({ map: this.tex, emissive: "#ffffff", emissiveMap: this.tex, emissiveIntensity: 0, transparent: true, alphaTest: 0.5 });
    const s = new THREE.Shape(), a = w / 2, b = solid / 2;
    s.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b).lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
    const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false, curveSegments: 8 }), toon({ color: back }));
    slab.castShadow = true; slab.position.set(0, (solid - h) / 2, -0.08);
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat); this.plane.receiveShadow = true;
    this.mesh.add(slab, this.plane);
  }
  /** Fill, then the thin inset border every highway sign has. */
  plate(x0: number, y0: number, w: number, h: number, r: number, bg: string, line: string, inset: number, lw: number) {
    const x = this.ctx; x.fillStyle = bg; x.beginPath(); x.roundRect(x0, y0, w, h, r); x.fill();
    x.strokeStyle = line; x.lineWidth = lw; x.beginPath(); x.roundRect(x0 + inset, y0 + inset, w - inset * 2, h - inset * 2, Math.max(4, r - inset)); x.stroke();
  }
}

export class World {
  private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(FOV, 2, 1, 400);
  private sky: Sky = emptySky(); private d!: WorldData; private ready = false;
  private key = new THREE.DirectionalLight("#fff", 3); private hemi = new THREE.HemisphereLight("#fff", "#888", 1.5);
  private bulb = new THREE.PointLight("#ffc46b", 0, 13, 1.5); private beam = new THREE.SpotLight("#ffe9b8", 0, 17, 0.42, 0.7, 1.1);
  private cone!: THREE.Mesh; private skyMat!: THREE.ShaderMaterial; private sway = { value: 0 }; private windU = { value: 0.2 };
  private road = new THREE.Group(); private set = new THREE.Group(); private ridges: { m: THREE.MeshBasicMaterial; base: THREE.Color; k: number }[] = [];
  private roadTex?: THREE.CanvasTexture; private roadMesh!: THREE.Mesh; private ground!: THREE.Mesh; private grass!: THREE.InstancedMesh; private blooms!: THREE.InstancedMesh;
  private board = new Face(13.6, 6.9, 150, 0.35, "#9aa0a3", 6.1); private clock!: { g: THREE.Group; h: THREE.Object3D; m: THREE.Object3D; s: THREE.Object3D; face: THREE.MeshToonMaterial };
  private car: Vehicle; private traffic: { v: Vehicle; on: boolean }[] = []; private cat: Cat; private mill = windmill(); private tower?: THREE.Group; private towerName = "";
  private shelter = shelter(); private oak!: THREE.Group; private clouds: THREE.Mesh[] = []; private rain!: THREE.LineSegments; private snow!: THREE.Points;
  private signs = new Map<string, { g: THREE.Group; face: Face; sig: string; top: number; pop: number; done: boolean }>();
  private W = 30; private D = 20; private L = 28; private narrow = false; private month = -1; private bloomAt: number[] = [];
  private t = 0; private shown = -1; private carX = NaN; private anim: { a: number; b: number; s: number; d: number } | null = null; private hold: number | null = null;
  private raf = 0; private last = 0; private live = true; private clockT = 0; private pet = -9; private nextCar = 7; private passing: { v: Vehicle; x: number; sp: number } | null = null;
  private frame = 0; private ro: ResizeObserver; private io: IntersectionObserver; private onVis = () => this.wake(); private v3 = new THREE.Vector3();
  private seen = true; private lost = false;
  anchors = new Map<string, HTMLElement>(); onTime?: (t: number, moving: boolean) => void;

  constructor(private canvas: HTMLCanvasElement, private reduced: boolean) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.r.shadowMap.autoUpdate = false;
    this.scene.fog = new THREE.Fog("#fff", 40, 170);
    this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.05; this.key.shadow.radius = 2;
    this.scene.add(this.key, this.key.target, this.hemi, this.road, this.set);
    this.buildSky(); this.buildRidges(); this.buildRain();
    this.car = sahin(); this.car.scale.setScalar(1); this.car.position.z = LANE.near; this.road.add(this.car);
    this.beam.position.set(1.9, 0.75, 0); this.beam.target.position.set(9, -0.2, 0); this.car.add(this.beam, this.beam.target);
    const cg = new THREE.ConeGeometry(1.25, 7, 32, 1, true).translate(0, -3.5, 0).rotateZ(PI / 2);
    this.cone = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { a: { value: 0 } },
      vertexShader: "varying float k;void main(){k=position.x/7.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "uniform float a;varying float k;void main(){gl_FragColor=vec4(1.,.86,.55,pow(1.-k,2.)*a);}" }));
    this.cone.position.set(2.1, 0.72, 0); this.cone.rotation.z = -0.05; this.car.add(this.cone);
    for (const p of ["#e9dfc6", "#2f7d86", "#c98a1e", "#3d4650"]) { const v = pickup(p); v.scale.setScalar(1.02); v.visible = false; v.position.z = LANE.far; this.scene.add(v); this.traffic.push({ v, on: false }); }
    this.cat = cat(); this.cat.scale.setScalar(1.15); this.set.add(this.cat);
    this.buildBoard(); this.buildClock();
    this.mill.group.scale.setScalar(1.25); this.scene.add(this.mill.group); this.set.add(this.shelter);
    this.bulb.position.set(0, 2.1, 0.5); this.shelter.add(this.bulb); this.shelter.scale.setScalar(1.12);
    for (let i = 0; i < 7; i++) { const c = cloud(i * 7); this.clouds.push(c); this.scene.add(c); }
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas.parentElement!);
    this.io = new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }); this.io.observe(canvas);
    document.addEventListener("visibilitychange", this.onVis);
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.lost = false; this.r.shadowMap.needsUpdate = true; this.wake(); });
  }

  /* ---------- construction ---------- */
  private buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector4() }, star: { value: 0 }, asp: { value: 2 }, hor: { value: 0.42 }, time: { value: 0 }, haze: { value: 0 } },
      vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}",
      fragmentShader: `varying vec2 u;uniform vec3 top,mid,low,sunC,sun;uniform vec4 moon;uniform float star,asp,hor,time,haze;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){
          float y=clamp((u.y-hor)/(1.-hor),0.,1.);
          vec3 c=mix(low,mid,smoothstep(0.,.42,y));c=mix(c,top,smoothstep(.3,1.,y));
          vec2 p=vec2(u.x*asp,u.y);
          // the sun: a flat disc in printed halos, and a faint fan of rays
          vec2 q=p-vec2(sun.x*asp,sun.y);float d=length(q);float clr=1.-haze;
          float a=atan(q.y,q.x);float ray=smoothstep(.48,.52,abs(fract(a*18./6.28318)-.5)*2.);
          c=mix(c,sunC,ray*.10*clr*sun.z*smoothstep(1.25,.1,d));
          float ring=(1.-smoothstep(.30,.302,d))*.13+(1.-smoothstep(.20,.202,d))*.16+(1.-smoothstep(.125,.127,d))*.22;
          c=mix(c,sunC,ring*clr*sun.z);c=mix(c,sunC*1.06,(1.-smoothstep(.066,.068,d))*sun.z*(1.-haze*.8));
          // stars, then the moon at its real phase
          vec2 g=p*58.;vec2 id=floor(g);float n=h(id);float tw=.72+.28*sin(time*(1.+n*2.)+n*40.);
          float s=step(.945,n)*(1.-smoothstep(.03,.05+.09*h(id+3.),length(fract(g)-.25-.5*vec2(h(id+1.),h(id+2.)))));
          c+=vec3(.95,.95,1.)*s*star*tw*smoothstep(.02,.3,y);
          vec2 m=p-vec2(moon.x*asp,moon.y);float r=.052;float md=length(m);
          if(md<r*3.4){c=mix(c,vec3(.62,.68,.95),moon.w*.14*(1.-smoothstep(r*2.2,r*2.22,md)));c=mix(c,vec3(.62,.68,.95),moon.w*.14*(1.-smoothstep(r*1.55,r*1.57,md)));
            if(md<r){float z=sqrt(1.-dot(m,m)/(r*r));float ph=moon.z*6.28318;float lit=dot(vec3(m/r,z),vec3(sin(ph),0.,-cos(ph)));
              vec3 mc=mix(vec3(.24,.28,.46),vec3(1.,.96,.84),smoothstep(-.03,.05,lit));mc-=.10*step(.56,h(floor(m/r*3.+8.)))*step(0.,lit);c=mix(c,mc,moon.w*smoothstep(r,r*.97,md));}}
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.skyMat); q.frustumCulled = false; q.renderOrder = -10; this.scene.add(q);
  }

  private buildRidges() {
    // far to near: mesas first, then rolling hills
    [[-130, 16, 0.016, 5, 1], [-92, 10.5, 0.026, 6, 2], [-62, 6.2, 0.045, 4, 3]].forEach(([z, h, f, amp, k], i) => {
      const s = new THREE.Shape(); s.moveTo(-170, -6);
      for (let x = -170; x <= 170; x += 1.2) { let y = fbm(x * f + k * 9.3, k * 4.1); if (i === 0) y = clamp((y - 0.4) * 5) * 0.55 + y * 0.35; s.lineTo(x, 3.5 + y * (h - 3.5) + (i === 2 ? noise(x * 0.9, 3) * 0.9 : 0) + (amp - amp)); }
      s.lineTo(170, -6);
      const m = new THREE.MeshBasicMaterial({ fog: false }), mesh = new THREE.Mesh(new THREE.ShapeGeometry(s), m); mesh.position.z = z; mesh.renderOrder = -5 + i; this.scene.add(mesh);
      this.ridges.push({ m, base: new THREE.Color(), k: [0.72, 0.5, 0.28][i] });
    });
  }

  private plant(seas: Ground) {
    for (const o of [this.ground, this.grass, this.blooms, this.oak]) if (o) { o.parent?.remove(o); o.traverse((c) => (c as THREE.Mesh).geometry?.dispose()); }
    seas.far.forEach((c, i) => this.ridges[2 - i].base.set(c));
    const g = new THREE.PlaneGeometry(260, 150, 200, 110).rotateX(-PI / 2).translate(0, 0, -61), p = g.attributes.position, col = new Float32Array(p.count * 3);
    const a = new THREE.Color(seas.grass), b = new THREE.Color(seas.grass2), dirt = new THREE.Color("#b99a6b"), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), off = Math.max(0, -3 - z);
      p.setY(i, this.h(x, z)); c.lerpColors(a, b, clamp(fbm(x * 0.13, z * 0.2) * 1.7 - 0.35)); if (off < 0.1) c.lerp(dirt, clamp(1 - Math.min(Math.abs(z - ROAD.far), Math.abs(z - ROAD.near)) / 1.2) * 0.7);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    this.ground = new THREE.Mesh(g, toon({ vertexColors: true })); this.ground.receiveShadow = true; this.scene.add(this.ground);
    // grass: bent blades that lean with the wind
    const blade: number[] = [], r = rng(91);
    for (let i = 0; i < 7; i++) { const q = r() * PI * 2, w = 0.035, h = 0.35 + r() * 0.4, lx = Math.cos(q) * 0.17, lz = Math.sin(q) * 0.17, ox = (r() - 0.5) * 0.3, oz = (r() - 0.5) * 0.2; blade.push(ox - w, 0, oz, ox + w, 0, oz, ox + lx, h, oz + lz); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.Float32BufferAttribute(blade, 3)); bg.setAttribute("normal", new THREE.Float32BufferAttribute(blade.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const gm = this.bend(toon({ side: THREE.DoubleSide }), true), N = 2600; this.grass = new THREE.InstancedMesh(bg, gm, N);
    const o = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      const near = i % 13 === 0, x = (r() - 0.5) * 74, z = near ? 8.1 + r() * 1.6 : -0.9 - Math.pow(r(), 1.4) * 30;
      o.position.set(x, this.h(x, z), z); o.rotation.y = r() * 6; o.scale.setScalar((0.7 + r() * 0.9) * (near ? 0.7 : 0.95)); o.updateMatrix(); this.grass.setMatrixAt(i, o.matrix);
      this.grass.setColorAt(i, c.lerpColors(a, b, r() * 1.15).offsetHSL(0, 0, (r() - 0.35) * 0.08));
    }
    this.grass.receiveShadow = true; this.scene.add(this.grass);
    // a few weeks of the year the verge is full of them; the rest you plant yourself
    this.bloomAt = []; const B = 240; this.blooms = new THREE.InstancedMesh(bluebonnet(), this.bend(toon({ vertexColors: true })), B);
    for (let i = 0; i < B; i++) { this.bloomAt.push(0); this.blooms.setMatrixAt(i, o.matrix.makeScale(0, 0, 0)); }
    this.scene.add(this.blooms);
    this.oak = oak(seas.oak, seas.oak2); this.oak.scale.setScalar(1.6); this.set.add(this.oak);
  }
  private h = (x: number, z: number) => { const k = z > 0 ? clamp(z - 7.2) * 0.25 : clamp((-z - 2) / 6); return z > 0 ? (z > 7.2 ? k * (0.2 + noise(x * 0.5, z) * 0.5) : -0.02) : -0.02 + k * (fbm(x * 0.07, z * 0.07) * 2.0 - 0.5); };
  private bloomPos(i: number): [number, number, number] { const f = (k: number) => { const q = Math.sin((i + 1) * k) * 43758.5453; return q - Math.floor(q); }, a = f(12.9898), b = f(78.233); const x = (i < 40 ? -0.02 + (a - 0.5) * 0.62 : (a - 0.5) * 1.06) * this.W, z = i % 4 === 1 ? 8.5 + b * 0.7 : -0.9 - b * 5.5; return [x, this.h(x, z), z]; }

  private bend<T extends THREE.Material>(m: T, flat = false): T {
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = this.sway; s.uniforms.uW = this.windU;
      s.vertexShader = "uniform float uT,uW;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vec2 ip=vec2(instanceMatrix[3][0],instanceMatrix[3][2]);float gu=sin(ip.x*.35-uT*(1.2+uW)+ip.y*.3)*.6+sin(ip.x*1.7+uT*2.3)*.25;
        transformed.x+=(gu*.22+.25)*uW*transformed.y*transformed.y*2.2;`);
      // blades have no back: light both faces as if from above
      if (flat) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;");
    };
    return m;
  }

  private buildRain() {
    const N = 420, a = new Float32Array(N * 6), e = new Float32Array(N * 2), r = rng(5);
    for (let i = 0; i < N; i++) { const x = (r() - 0.5) * 60, y = r() * 22, z = -14 + r() * 26; a.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3)); g.setAttribute("e", new THREE.BufferAttribute(e, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: this.sway, a: { value: 0 }, w: this.windU },
      vertexShader: "attribute float e;uniform float t,w;void main(){vec3 p=position;p.y=mod(p.y-t*15.,22.);p.x+=(22.-p.y)*w*.14-11.*w*.14;p.y+=e*.55;p.x-=e*.08*w;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}",
      fragmentShader: "uniform float a;void main(){gl_FragColor=vec4(.86,.92,1.,a);}" })); this.rain.frustumCulled = false; this.rain.visible = false; this.scene.add(this.rain);
    const s = new Float32Array(500 * 3); for (let i = 0; i < 500; i++) s.set([(r() - 0.5) * 60, r() * 22, -14 + r() * 26], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(s, 3));
    this.snow = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: this.sway, px: { value: 1 } },
      vertexShader: "uniform float t,px;void main(){vec3 p=position;p.y=mod(p.y-t*1.1,22.);p.x+=sin(t*.6+position.z*3.)*.7;vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=px*125./-m.z;gl_Position=projectionMatrix*m;}",
      fragmentShader: "void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(1.,1.,1.,.9);}" })); this.snow.frustumCulled = false; this.snow.visible = false; this.scene.add(this.snow);
  }

  private buildBoard() {
    const b = new Build(), w = this.board.w; for (const x of [-w * 0.33, w * 0.33]) b.box(0.34, 10.2, 0.34, "#7d5a3d", { p: [x, 5, -0.3] });
    for (const y of [-2.2, 0, 1.8]) b.box(w * 0.94, 0.16, 0.1, "#6d7377", { p: [0, 7.3 + y, -0.14] });
    const posts = b.mesh(); this.board.mesh.position.y = 7.45; const g = new THREE.Group(); g.add(posts, this.board.mesh); g.name = "board"; this.set.add(g);
  }

  private drawBoard(d: WorldData) {
    const { ctx: x, tex } = this.board, W = tex.image.width as number, H = tex.image.height as number, tabH = 130, pad = 92;
    x.clearRect(0, 0, W, H); this.board.plate(0, tabH - 10, W, H - tabH + 10, 52, GREEN, WHITE, 18, 10);
    x.font = `700 66px ${FONT}`; const tw = Math.max(430, x.measureText(d.tab).width + 120);
    this.board.plate(W - tw - 46, 0, tw, tabH + 8, 40, GREEN, WHITE, 16, 9);
    x.fillStyle = WHITE; x.textBaseline = "middle"; x.textAlign = "center"; x.fillText(d.tab, W - tw / 2 - 46, tabH / 2 + 8);
    x.textAlign = "left"; fit(x, d.heading, W - pad * 2, 178, 700); x.fillText(d.heading, pad, tabH + 148);
    x.fillRect(pad, tabH + 252, W - pad * 2, 9);
    d.rows.slice(0, 3).forEach((r, i) => {
      const y = tabH + 362 + i * 172; x.textAlign = "right"; x.font = `700 132px ${FONT}`; x.fillStyle = WHITE; const vw = x.measureText(r.value).width; x.fillText(r.value, W - pad, y);
      x.textAlign = "left"; x.fillText(clip(x, r.label, W - pad * 2 - vw - 70), pad, y);
    });
    tex.needsUpdate = true;
  }

  private buildClock() {
    const [c, x] = canvasOf(512, 512), R = 256; x.fillStyle = "#f8f4e6"; x.beginPath(); x.arc(R, R, R, 0, 7); x.fill();
    for (let i = 0; i < 60; i++) { const q = (i / 60) * PI * 2, big = i % 5 === 0; x.strokeStyle = "#16181c"; x.lineWidth = big ? 17 : 5; x.beginPath(); x.moveTo(R + Math.sin(q) * (big ? 186 : 218), R - Math.cos(q) * (big ? 186 : 218)); x.lineTo(R + Math.sin(q) * 234, R - Math.cos(q) * 234); x.stroke(); }
    const face = toon({ map: texOf(c), emissive: "#fff3cf", emissiveIntensity: 0 }), g = new THREE.Group(), b = new Build(), iron = "#23302c";
    b.cyl(0.11, 0.15, 5.1, iron, { p: [0, 2.55, 0] }).cyl(0.34, 0.42, 0.45, iron, { p: [0, 0.22, 0] }).cyl(0.2, 0.2, 0.16, iron, { p: [0, 1.2, 0] }).cyl(0.2, 0.14, 0.3, iron, { p: [0, 4.95, 0] }).cyl(1.34, 1.34, 0.5, iron, { p: [0, 6.35, 0], r: [PI / 2, 0, 0] }, 40).ball(0.14, iron, { p: [0, 7.78, 0] });
    const f = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), face); f.position.set(0, 6.35, 0.26);
    const hand = (len: number, w: number, color: string, z: number) => { const p = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(w, len * 1.2, 0.03).translate(0, len * 0.4, 0), new THREE.MeshBasicMaterial({ color })); p.add(m); p.position.set(0, 6.35, z); return p; };
    const h = hand(0.66, 0.15, "#16181c", 0.31), m = hand(0.98, 0.1, "#16181c", 0.35), s = hand(0.94, 0.035, "#d8402a", 0.39), pin = new THREE.Mesh(new THREE.CircleGeometry(0.085, 20), new THREE.MeshBasicMaterial({ color: "#d8402a" })); pin.position.set(0, 6.35, 0.42);
    const lolly = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), new THREE.MeshBasicMaterial({ color: "#d8402a" })); lolly.position.y = 0.7; s.add(lolly);
    g.add(b.mesh(), f, h, m, s, pin); this.set.add(g); this.clock = { g, h, m, s, face };
  }

  private buildRoad() {
    const d = this.d, PX = 4096, PY = 560, span = this.L + 46, depth = ROAD.near - ROAD.far; const [c, x] = canvasOf(PX, PY), r = rng(61);
    const X = (u: number) => ((u + span / 2) / span) * PX, k = PX / span; x.fillStyle = "#56585c"; x.fillRect(0, 0, PX, PY);
    for (let i = 0; i < 26000; i++) { const v = 62 + r() * 62; x.fillStyle = `rgba(${v},${v},${v + 4},.35)`; x.fillRect(r() * PX, r() * PY, 1 + r() * 3, 1 + r() * 2.5); }
    for (const y of [0.15, 0.36, 0.65, 0.86]) { const g = x.createLinearGradient(0, PY * (y - 0.05), 0, PY * (y + 0.05)); g.addColorStop(0, "rgba(30,31,34,0)"); g.addColorStop(0.5, "rgba(30,31,34,.3)"); g.addColorStop(1, "rgba(30,31,34,0)"); x.fillStyle = g; x.fillRect(0, PY * (y - 0.05), PX, PY * 0.1); }
    x.strokeStyle = "rgba(33,34,38,.6)"; x.lineCap = "round"; // tar snakes
    for (let i = 0; i < 15; i++) { let a = r() * PX, b = r() * PY; x.lineWidth = 3 + r() * 3; x.beginPath(); x.moveTo(a, b); for (let j = 0; j < 9; j++) { a += (r() - 0.3) * 60; b += (r() - 0.5) * 62; x.lineTo(a, b); } x.stroke(); }
    x.fillStyle = "#eceade"; x.fillRect(0, 26, PX, 15); x.fillRect(0, PY - 44, PX, 17);
    x.fillStyle = "#f0b323"; for (let u = -span / 2; u < span / 2; u += 3.2) x.fillRect(X(u), PY / 2 - 9, 1.55 * k, 18);
    // events are painted along the far edge, for as long as they last
    for (const s of d.signs) if (s.kind === "event" && s.to) { const q = this.depth(ROAD.far + 0.25), a = X(this.x(s.at) * q), b = X(this.x(s.to) * q); x.fillStyle = "#f0b323"; x.beginPath(); x.roundRect(a, 14, Math.max(14, b - a), 38, 8); x.fill(); }
    // hours, stencilled on the asphalt
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "rgba(236,234,222,.92)";
    const step = this.narrow || (this.L / (d.end - d.start)) * 60 > 1.5 ? 1 : 2;
    for (let h = Math.ceil(d.start / 60); h <= d.end / 60; h++) {
      const a = X(this.x(h * 60) * this.depth(6.1)); x.fillRect(a - 4, PY - 76, 8, 36); if (h % step) continue;
      x.save(); x.translate(X(this.x(h * 60) * this.depth(5.3)), PY - 138); x.scale(0.5, 1); x.font = `800 124px ${FONT}`; x.fillText(String(h % 12 || 12), 0, 0); x.restore();
    }
    this.roadTex?.dispose(); this.roadTex = texOf(c);
    if (!this.roadMesh) { this.roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), toon()); this.roadMesh.receiveShadow = true; this.road.add(this.roadMesh); }
    const m = this.roadMesh.material as THREE.MeshToonMaterial; m.map = this.roadTex; m.needsUpdate = true; this.roadMesh.scale.set(span, 1, depth); this.roadMesh.position.set(0, 0.012, (ROAD.near + ROAD.far) / 2);
  }

  private drawSign(s: RoadSign, face: Face) {
    const x = face.ctx, W = face.tex.image.width as number, H = face.tex.image.height as number; x.clearRect(0, 0, W, H); x.textAlign = "center"; x.textBaseline = "middle";
    face.plate(0, 0, W, H, 34, s.kind === "prayer" ? BLUE : BROWN, WHITE, 11, 7); x.fillStyle = WHITE;
    if (s.kind === "prayer") {
      if (s.done) { x.strokeStyle = WHITE; x.lineWidth = 22; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(W * 0.35, H * 0.25); x.lineTo(W * 0.46, H * 0.35); x.lineTo(W * 0.67, H * 0.14); x.stroke(); }
      else { // dome and two minarets
        const a = W / 2, y = H * 0.37; x.beginPath(); x.arc(a, y - 22, 46, PI, 0); x.fill(); x.fillRect(a - 60, y - 22, 120, 30); x.fillRect(a - 88, y - 74, 15, 82); x.fillRect(a + 73, y - 74, 15, 82);
        for (const q of [-80.5, 80.5]) { x.beginPath(); x.moveTo(a + q - 10, y - 74); x.lineTo(a + q, y - 102); x.lineTo(a + q + 10, y - 74); x.fill(); } x.fillRect(a - 2.5, y - 88, 5, 24);
        x.fillStyle = BLUE; x.beginPath(); x.arc(a, y + 2, 14, PI, 0); x.lineTo(a + 14, y + 9); x.lineTo(a - 14, y + 9); x.fill(); x.fillStyle = WHITE;
      }
      fit(x, s.title, W - 50, 74, 750); x.fillText(s.title, W / 2, H * 0.575); x.font = `600 62px ${FONT}`; x.fillText(s.time, W / 2, H * 0.81);
    } else {
      const words = s.title.split(/\s+/), lines: string[] = []; x.font = `700 54px ${FONT}`; let cur = "";
      for (const w of words) { const n = cur ? cur + " " + w : w; if (x.measureText(n).width > W - 48 && cur) { lines.push(cur); cur = w; } else cur = n; } lines.push(cur);
      const show = lines.slice(0, 2); if (lines.length > 2) show[1] = show[1] + "…"; show.forEach((l, i) => x.fillText(clip(x, l, W - 44), W / 2, H * (show.length === 1 ? 0.37 : 0.25 + i * 0.235)));
      x.font = `600 62px ${FONT}`; x.fillText(s.time, W / 2, H * 0.79);
    }
    face.tex.needsUpdate = true;
  }

  private layoutSigns() {
    const keep = new Set(this.d.signs.map((s) => s.key)); for (const [k, s] of this.signs) if (!keep.has(k)) { this.road.remove(s.g); this.signs.delete(k); }
    const W = 1.95, row: number[] = [-1e9, -1e9, -1e9];
    for (const s of [...this.d.signs].sort((a, b) => a.at - b.at)) {
      const x = this.x(s.at) * this.depth(SIGN_Z); let lvl = row.findIndex((e) => x - e >= W + 0.12); if (lvl < 0) lvl = 2; row[lvl] = x; const h = s.kind === "prayer" ? 2.08 : 1.6, top = 3.75 + lvl * 2.05, sig = JSON.stringify([s, this.L, lvl, this.ready]);
      let e = this.signs.get(s.key); if (e?.sig === sig) continue;
      if (!e) { e = { g: new THREE.Group(), face: new Face(W, h, 150, 0.22), sig, top, pop: -1, done: !!s.done }; this.signs.set(s.key, e); this.road.add(e.g); }
      if (s.done !== e.done) { e.pop = this.clockT; e.done = !!s.done; }
      e.sig = sig; e.top = top; e.g.clear(); const post = new Build().box(0.12, top - 0.15, 0.09, "#8d9498", { p: [0, (top - 0.15) / 2, -0.14] }).mesh(); this.drawSign(s, e.face); e.face.mesh.position.set(0, top - h / 2, 0); e.g.add(post, e.face.mesh); e.g.position.set((x / this.depth(SIGN_Z)) * this.depth(SIGN_Z - lvl * 0.5), 0, SIGN_Z - lvl * 0.5);
    }
  }

  /* ---------- state ---------- */
  private depth(z: number) { return (this.D + 3 - z) / (this.D + 3 - LANE.near); }
  private x(min: number) { return ((min - this.d.start) / (this.d.end - this.d.start) - 0.5) * this.L; }

  async load() { await Promise.all(["700 40px", "600 40px", "800 40px"].map((f) => document.fonts.load(`${f} ${FONT}`).catch(() => null))); this.ready = true; }

  set data(d: WorldData) {
    const old = this.d, first = !old; this.d = d;
    if (this.month !== d.month) { this.month = d.month; this.plant(seasonGround(d.month)); }
    if (this.towerName !== d.city) { if (this.tower) this.scene.remove(this.tower); this.towerName = d.city; this.tower = waterTower(d.city); this.tower.scale.setScalar(1.35); this.scene.add(this.tower); }
    if (first) this.resize(); else { if (old.start !== d.start || old.end !== d.end || JSON.stringify(old.signs) !== JSON.stringify(d.signs)) { this.buildRoad(); this.layoutSigns(); } this.place(); }
    if (first || old.heading !== d.heading || old.tab !== d.tab || JSON.stringify(old.rows) !== JSON.stringify(d.rows)) this.drawBoard(d);
    if (!first) { if (this.anim) this.anim.b = d.now; else if (this.hold === null) this.t = d.now; }
    this.shown = -1; this.wake();
  }

  /** Drive from `from` to now. The whole sky goes with it. */
  play(from: number, secs: number) { if (this.reduced) { this.t = this.d.now; return; } this.t = from; this.carX = NaN; this.anim = { a: from, b: this.d.now, s: this.clockT, d: secs }; this.wake(); }
  jump() { this.t = this.d.now; this.shown = -1; this.wake(); }
  scrub(min: number | null) {
    if (min === null) { if (this.hold === null) return; this.hold = null; if (this.reduced) { this.t = this.d.now; this.shown = -1; } else this.anim = { a: this.t, b: this.d.now, s: this.clockT, d: 0.7 + Math.min(1, Math.abs(this.t - this.d.now) / 500) }; }
    else { this.anim = null; this.hold = clamp(min, this.d.start, this.d.end); if (this.reduced) this.t = this.hold; } this.wake();
  }
  /** Minute under a screen x, for dragging along the road. */
  minuteAt(px: number) { const w = this.canvas.clientWidth; if (this.narrow) return this.t + ((px / w - 0.5) * this.W / this.L) * (this.d.end - this.d.start) * 0.5; return this.d.start + clamp(((px / w - 0.5) * this.W * ((this.D - 2.15) / this.D)) / this.L + 0.5) * (this.d.end - this.d.start); }
  get minute() { return this.t; }
  petCat() { this.pet = this.clockT; this.wake(); }

  private resize() {
    const p = this.canvas.parentElement!, w = p.clientWidth, h = p.clientHeight; if (!w || !h || !this.d) return;
    const asp = w / h, H = asp < 1.25 ? 15.5 : Math.max(14.2, 27 / asp), dist = H / 2 / Math.tan((FOV * PI) / 360); this.narrow = asp < 1.25; this.W = H * asp; this.L = this.narrow ? 24 : this.W * ((dist - 2.15) / dist) * 0.84;
    this.ratio = Math.min(this.ratio, window.devicePixelRatio || 1, w > 1700 ? 1.5 : 2); this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.cam.aspect = asp; this.D = dist; this.cam.position.set(0, EYE, 3 + dist); this.cam.lookAt(0, H / 2 - 2.0, 3); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    this.skyMat.uniforms.asp.value = asp; this.v3.set(0, EYE, -300).project(this.cam); this.skyMat.uniforms.hor.value = this.v3.y / 2 + 0.5;
    const S = this.key.shadow.camera; S.left = -this.W * 0.62; S.right = this.W * 0.62; S.top = 20; S.bottom = -14; S.near = 1; S.far = 120; S.updateProjectionMatrix();
    (this.snow.material as THREE.ShaderMaterial).uniforms.px.value = this.r.getPixelRatio() * (h / 700);
    this.buildRoad(); this.layoutSigns(); this.place(); this.shown = -1; this.wake();
  }

  /** Arrange the set for the current width. */
  private place() {
    const W = this.W, n = this.narrow, b = this.set.getObjectByName("board")!;
    // x for a fraction of the screen width, at any depth
    const at = (f: number, z: number) => (f - 0.5) * W * ((this.D + 3 - z) / this.D);
    const bs = n ? (W * 1.02) / this.board.w : Math.min(1, (W * 0.5) / this.board.w); b.scale.setScalar(bs); b.position.set(n ? 0 : at(0.27, -3.2), n ? 4.2 : 0.55 + (1 - bs) * 5, -3.2);
    this.shelter.position.set(at(n ? 0.76 : 0.765, -4.6), 0, -4.6); this.shelter.scale.setScalar(n ? 0.66 : 1.2); this.shelter.rotation.y = -0.22;
    this.oak.position.set(at(n ? 1.0 : 0.925, -7.5), 0, -7.5); this.oak.scale.setScalar(n ? 1 : 1.6);
    this.clock.g.position.set(at(n ? 0.13 : 0.548, -2.1), 0, -2.1); this.clock.g.scale.setScalar(n ? 0.62 : 0.92);
    this.seat();
    this.mill.group.position.set(at(n ? 0.42 : 0.625, -24), 0, -24); this.tower!.position.set(at(n ? 0.6 : 0.705, -50), 0, -50); this.tower!.rotation.y = 0; this.mill.group.visible = this.tower!.visible = !n;
    this.clouds.forEach((c, i) => { const r = rng(i * 91 + 17); c.userData.x = [-66, 34, -14, 78, 4, -92, 54][i] + (r() - 0.5) * 12; c.userData.v = 0.16 + r() * 0.2; c.position.set(c.userData.x, [35, 29, 38, 33, 26, 28, 40][i], -100 - i * 2.5); c.scale.setScalar(0.72 + r() * 0.5); });
    const want = Math.min(240, this.d.flowers + (seasonGround(this.month).bloom ? 150 : 0)); for (let i = 0; i < 240; i++) { if (i < want && !this.bloomAt[i]) this.bloomAt[i] = this.frame < 5 || this.reduced ? -9 : Math.max(0.01, this.clockT); else if (i >= want) this.bloomAt[i] = 0; } this.growBlooms();
  }
  private growBlooms() { const o = new THREE.Object3D(); let on = false; for (let i = 0; i < 240; i++) { const b = this.bloomAt[i]; let s = 0; if (b) { const k = (this.clockT - b) / 0.9; if (k < 1) on = true; const q = clamp(k); s = (1 + 1.7 * Math.pow(q - 1, 3) + 0.7 * Math.pow(q - 1, 2)) * (i % 4 === 1 ? 0.8 : 1.15 + (i % 5) * 0.09); } o.position.set(...this.bloomPos(i)); o.rotation.y = i * 2.4; o.scale.setScalar(Math.max(0, s)); o.updateMatrix(); this.blooms.setMatrixAt(i, o.matrix); } this.blooms.instanceMatrix.needsUpdate = true; this.growing = on; }
  private growing = false;

  private light(t: number) {
    const d = this.d, s = overcast(skyAt(t, d.sunrise, d.sunset, this.sky), clamp(d.weather.cloud * 0.9)), u = this.skyMat.uniforms, hor = u.hor.value as number, night = s.night;
    u.top.value.copy(s.top); u.mid.value.copy(s.mid); u.low.value.copy(s.low); u.sunC.value.copy(s.sun); u.star.value = s.star; u.haze.value = clamp(d.weather.cloud * 1.05);
    const f = (t - d.sunrise) / (d.sunset - d.sunrise), up = Math.sin(clamp(f, -0.15, 1.15) * PI); u.sun.value.set(this.narrow ? 0.15 + f * 0.7 : 0.07 + f * 0.86, hor + 0.06 + up * 0.35, f > -0.12 && f < 1.12 ? 1 : 0);
    const nl = 1440 - (d.sunset - d.sunrise), g = (((t - d.sunset + 1440) % 1440) / nl); u.moon.value.set(0.16 + g * 0.74, hor + 0.17 + Math.sin(g * PI) * 0.17, moonPhase(), clamp(night * 1.5 - 0.4) * (1 - d.weather.cloud * 0.85));
    const day = f > -0.03 && f < 1.03; this.key.color.copy(s.key); this.key.intensity = s.keyI * 0.86; this.key.position.set(day ? (f - 0.5) * 42 : -14, day ? 9 + up * 22 : 24, 25); this.key.target.position.set(0, 2, 0);
    this.hemi.color.copy(s.hemi); this.hemi.groundColor.copy(s.ground); this.hemi.intensity = s.hemiI * 0.98; const fog = this.scene.fog as THREE.Fog; fog.color.copy(s.fog); fog.near = 42 - d.weather.fog * 22; fog.far = 185 - d.weather.fog * 125 - d.weather.rain * 30;
    const amb = s.hemi.clone().multiplyScalar(s.hemiI * 0.32).add(s.key.clone().multiplyScalar(s.keyI * 0.2)); for (const r of this.ridges) r.m.color.copy(r.base).multiply(amb).lerp(s.fog, clamp(r.k + d.weather.fog * 0.3));
    const retro = 0.13 + night * 0.5; this.board.mat.emissiveIntensity = retro; for (const q of this.signs.values()) q.face.mat.emissiveIntensity = retro; this.clock.face.emissiveIntensity = 0.08 + night * 0.67;
    this.bulb.intensity = night * 30; (this.shelter.getObjectByName("bulb") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.color.set(night > 0.3 ? "#ffe2a0" : "#d9d5c8");
    const lamps = clamp(Math.max(night * 1.5, d.weather.rain)); this.beam.intensity = lamps * 130 * clamp(night + 0.15); (this.cone.material as THREE.ShaderMaterial).uniforms.a.value = lamps * 0.3 * clamp(night + 0.1);
    for (const v of [this.car, ...this.traffic.map((q) => q.v)]) { (v.lamps[0] as THREE.MeshToonMaterial).emissiveIntensity = lamps * 1.4; (v.lamps[1] as THREE.MeshToonMaterial).emissiveIntensity = lamps * 0.9; }
    this.clouds.forEach((c, i) => { c.visible = i < 3 + Math.round(d.weather.cloud * 4); const m = c.material as THREE.MeshToonMaterial; m.transparent = true; m.opacity = 0.94 - night * 0.45; });
    this.rain.visible = d.weather.rain > 0; (this.rain.material as THREE.ShaderMaterial).uniforms.a.value = 0.14 + d.weather.rain * 0.16; this.snow.visible = d.weather.snow > 0; this.windU.value = 0.12 + clamp(d.weather.wind / 45) * 0.75;
    const late = t > d.sunset + 150 || t < d.sunrise - 20, sl = late && this.clockT - this.pet > 6; if (this.pet < 0 || this.clockT - this.pet > 6) { this.cat.sit.visible = !sl; this.cat.sleep.visible = sl; this.seat(); }
  }

  /** By day the cat watches the road; at night it sleeps under the shelter light. */
  private seat() {
    const sl = this.cat.sleep.visible, n = this.narrow, s = this.shelter; if (!sl) { const z = 7.9; this.cat.position.set((n ? 0.34 : 0.4) * this.W * ((this.D + 3 - z) / this.D), 0.06, z); this.cat.rotation.y = -0.4; this.cat.scale.setScalar(n ? 0.95 : 1.05); return; }
    this.cat.position.set(3.15, 0.16, 1.15).multiplyScalar(s.scale.x).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.rotation.y).add(s.position); this.cat.rotation.y = 0.15; this.cat.scale.setScalar(n ? 0.9 : 1.35);
  }

  /* ---------- loop ---------- */
  private wake = () => { cancelAnimationFrame(this.raf); if (!this.live || this.lost || !this.d || document.hidden || !this.seen) return; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); };
  private tick = (now: number) => {
    const moving = !!this.anim || this.hold !== null || !!this.passing || this.growing, gap = moving ? 15 : 32; if (now - this.last < gap && this.frame > 2) { this.raf = requestAnimationFrame(this.tick); return; }
    const dt = Math.min(0.25, (now - this.last) / 1000); this.pace(now - this.last - gap); this.last = now; if (!this.reduced) this.clockT += dt; this.frame++; this.step(dt); this.r.render(this.scene, this.cam); this.project();
    if (this.reduced && this.hold === null) return; this.raf = requestAnimationFrame(this.tick);
  };

  /** If this machine cannot keep up, draw fewer pixels rather than fewer frames. */
  private pace(over: number) {
    this.slow = clamp(this.slow + (over > 26 ? 1 : -0.5), 0, 99); if (this.slow < 18 || this.ratio <= 0.75) return;
    this.slow = 0; this.ratio = Math.max(0.75, this.ratio * 0.7); this.r.setPixelRatio(this.ratio); this.r.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
  }
  private slow = 0; private ratio = 9;

  private step(dt: number) {
    const T = this.clockT, d = this.d; this.sway.value = T; this.skyMat.uniforms.time.value = T;
    if (this.anim) { const k = clamp((T - this.anim.s) / this.anim.d); this.t = this.anim.a + (this.anim.b - this.anim.a) * ease(k); if (k >= 1) this.anim = null; }
    else if (this.hold !== null && !this.reduced) this.t += (this.hold - this.t) * Math.min(1, dt * 9);
    if (Math.abs(this.t - this.shown) > 0.15) { this.light(this.t); this.shown = this.t; this.r.shadowMap.needsUpdate = true; this.onTime?.(this.t, !!this.anim || this.hold !== null); }
    // car: wheels roll by distance, body squats with acceleration
    const x = this.x(this.t), prev = Number.isNaN(this.carX) ? x : this.carX, dx = x - prev; this.carX = x; this.car.position.x = x; for (const w of this.car.wheels) w.rotation.z -= dx / 0.335;
    const v = dt > 0 ? dx / dt : 0, ud = this.car.userData, acc = v - (ud.v ?? 0); ud.v = v; ud.p = (ud.p ?? 0) * 0.86 + clamp(acc * 0.012, -0.035, 0.035); this.car.body.rotation.z = ud.p; this.car.body.position.y = this.reduced ? 0 : Math.sin(T * 27) * 0.0035 + Math.min(0.02, Math.abs(v) * 0.001) * Math.sin(T * 19);
    const f = this.car.flag!, fp = f.geometry.attributes.position as THREE.BufferAttribute, gust = clamp(Math.abs(v) * 0.05 + this.windU.value, 0.15, 1); for (let i = 0; i < fp.count; i++) { const q = -fp.getX(i) / 0.62; fp.setZ(i, Math.sin(q * 7 - T * (5 + gust * 8)) * 0.09 * q * gust); } fp.needsUpdate = true; f.rotation.z = (1 - gust) * 0.8;
    if (this.narrow) { this.road.position.x = -x * 1.08; } else this.road.position.x = 0;
    // passing traffic, now and then
    if (!this.passing && T > this.nextCar && !this.reduced) { const q = this.traffic[Math.floor(Math.random() * this.traffic.length)].v; q.visible = true; this.passing = { v: q, x: this.W * 0.62 + 6, sp: 10 + Math.random() * 4 }; }
    if (this.passing) { const p = this.passing; p.x -= p.sp * dt; p.v.position.x = p.x; p.v.body.position.y = Math.sin(T * 21) * 0.008; for (const w of p.v.wheels) w.rotation.z -= (p.sp * dt) / 0.47; this.r.shadowMap.needsUpdate = true; if (p.x < -this.W * 0.62 - 6) { p.v.visible = false; this.passing = null; this.nextCar = T + 16 + Math.random() * 22; } }
    // the rest of the small life
    this.mill.wheel.rotation.z -= dt * (0.15 + d.weather.wind * 0.09); for (const c of this.clouds) { c.userData.x += c.userData.v * dt; if (c.userData.x > 105) c.userData.x = -105; c.position.x = c.userData.x; }
    const now = new Date(), q = this.hold !== null || this.anim ? this.t : d.now + now.getSeconds() / 60; this.clock.m.rotation.z = -((q % 60) / 60) * PI * 2; this.clock.h.rotation.z = -((q % 720) / 720) * PI * 2; const sec = now.getSeconds() + (this.reduced ? 0 : now.getMilliseconds() / 1000); this.clock.s.rotation.z = -(Math.floor(sec * 8) / 8 / 60) * PI * 2;
    const c = this.cat, pa = T - this.pet, love = pa >= 0 && pa < 3.2, look = clamp((this.car.position.x + this.road.position.x - c.position.x) / 16, -1, 1), want = love ? 0.35 : look * 0.95 + 0.35; c.head.rotation.y += (want - c.head.rotation.y) * Math.min(1, dt * 4); c.head.rotation.z = love ? Math.sin(pa * 5) * 0.14 : 0; c.head.rotation.x = love ? -0.22 : Math.sin(T * 0.7) * 0.03;
    c.tail.rotation.y = Math.sin(T * (love ? 4 : 1.3)) * 0.22; c.tail.rotation.z = Math.max(0, Math.sin(T * 0.9)) * 0.08; const blink = love || T % 4.7 < 0.14; for (const l of c.lids) { l.visible = blink; l.scale.y = blink ? 1.15 : 0.05; } c.breath.scale.y = 0.6 + Math.sin(T * 1.5) * 0.018; if (!c.sleep.visible) c.position.y = 0.06 + (love ? Math.abs(Math.sin(pa * 6)) * 0.05 * (1 - pa / 3.2) : 0);
    for (const s of this.signs.values()) { const k = s.pop < 0 ? 9 : T - s.pop; s.face.mesh.rotation.y = k < 1.1 ? Math.pow(1 - k / 1.1, 2) * Math.sin(k * 22) * 0.6 : 0; s.g.rotation.z = Math.sin(T * 1.6 + s.g.position.x) * 0.006 * this.windU.value; } if (this.growing) this.growBlooms(); if (this.frame % 5 === 0) this.r.shadowMap.needsUpdate = true;
  }

  private project() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, put = (k: string, x: number, y: number, z: number) => { const el = this.anchors.get(k); if (!el) return; this.v3.set(x, y, z).project(this.cam); el.style.transform = `translate(${((this.v3.x + 1) / 2) * w}px,${((1 - this.v3.y) / 2) * h}px)`; };
    put("car", this.car.position.x + this.road.position.x, 2.15, LANE.near); put("cat", this.cat.position.x, this.cat.position.y + (this.cat.sleep.visible ? 0.35 : 0.8), this.cat.position.z); for (const [k, s] of this.signs) put(k, s.g.position.x + this.road.position.x, s.top - s.face.h / 2, s.g.position.z);
  }
  /** CSS pixels per world unit at the sign line. */
  get scale() { return this.canvas.clientWidth / (this.W * 1.1); }

  dispose() { this.live = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.io.disconnect(); document.removeEventListener("visibilitychange", this.onVis); this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const q of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) { const k = q as THREE.MeshToonMaterial; k.map?.dispose(); q.dispose(); } }); this.r.dispose(); }
}
