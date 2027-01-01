import * as THREE from "three";

// The sky, by the sun rather than by the clock: every stop is placed relative
// to the real sunrise and sunset, so a June evening stays gold until nine.

export interface Sky {
  top: THREE.Color; mid: THREE.Color; low: THREE.Color; fog: THREE.Color;
  key: THREE.Color; keyI: number; hemi: THREE.Color; ground: THREE.Color; hemiI: number;
  sun: THREE.Color; star: number; night: number;
}

type Row = [top: string, mid: string, low: string, fog: string, key: string, keyI: number, hemi: string, ground: string, hemiI: number, sun: string, star: number, night: number];

const NIGHT: Row     = ["#0a1029", "#131d45", "#293a74", "#1a2650", "#a9bcff", 1.0, "#5f74c4", "#242c5c", 1.35, "#ffd9a0", 1, 1];
const FIRST: Row     = ["#151f50", "#4b4788", "#c8706d", "#584a80", "#c3a2d6", 0.9, "#7e7cc0", "#3b3766", 1.4, "#ff9a6b", 0.5, 0.85];
const DAWN: Row      = ["#2c4c93", "#bb7a9b", "#ffa966", "#c0808c", "#ffae86", 1.7, "#b39ac8", "#6b5470", 1.5, "#ff8452", 0.06, 0.45];
const SUNRISE: Row   = ["#3a78ba", "#e7b49c", "#ffcf7f", "#dcae93", "#ffc283", 2.5, "#bfbcd6", "#8c6f58", 1.5, "#ffdf7a", 0, 0.05];
const MORNING: Row   = ["#2b84c6", "#8dcbe0", "#fcecbc", "#bcdad2", "#ffe9bf", 2.9, "#c6dcea", "#a2905c", 1.55, "#fff2b8", 0, 0];
const DAY: Row       = ["#1576bf", "#5eb4de", "#d2ece6", "#add7e0", "#fff8e6", 3.0, "#d2e7f2", "#aaa068", 1.6, "#fff7cf", 0, 0];
const AFTERNOON: Row = ["#1c77b9", "#77bbd6", "#fae6b2", "#c5d9c6", "#ffecc2", 3.0, "#cbdde6", "#ab9660", 1.55, "#fff0b0", 0, 0];
const GOLDEN: Row    = ["#2d6aaa", "#dcb58a", "#ffbe56", "#dca871", "#ffb659", 2.9, "#c0b6c8", "#9a6f45", 1.45, "#ffd75e", 0, 0.02];
const SUNSET: Row    = ["#333f91", "#d5577a", "#ff8738", "#c5627a", "#ff8c50", 2.2, "#b287ae", "#74474e", 1.45, "#ffb13d", 0, 0.35];
const DUSK: Row      = ["#222b70", "#8b4a88", "#ef6f5b", "#7b4c80", "#d793b8", 1.2, "#8a74b4", "#4a3a64", 1.4, "#ff7a45", 0.2, 0.75];
const BLUE: Row      = ["#121a4a", "#343c80", "#8d5b88", "#383a72", "#acb0f2", 1.0, "#6f72bd", "#2f2f60", 1.35, "#ff7a45", 0.7, 0.95];

const c = (h: string) => new THREE.Color(h);
const unpack = (r: Row): Sky => ({
  top: c(r[0]), mid: c(r[1]), low: c(r[2]), fog: c(r[3]), key: c(r[4]), keyI: r[5],
  hemi: c(r[6]), ground: c(r[7]), hemiI: r[8], sun: c(r[9]), star: r[10], night: r[11],
});
const S = { NIGHT, FIRST, DAWN, SUNRISE, MORNING, DAY, AFTERNOON, GOLDEN, SUNSET, DUSK, BLUE };
const SK = Object.fromEntries(Object.entries(S).map(([k, v]) => [k, unpack(v)])) as Record<keyof typeof S, Sky>;

export const emptySky = (): Sky => unpack(DAY);

const COLORS = ["top", "mid", "low", "fog", "key", "hemi", "ground", "sun"] as const;
const NUMS = ["keyI", "hemiI", "star", "night"] as const;

/** Blend the stops around minute `t` into `out`. */
export function skyAt(t: number, sr: number, ss: number, out: Sky): Sky {
  const noon = (sr + ss) / 2;
  const stops: [number, Sky][] = [
    [sr - 95, SK.NIGHT], [sr - 48, SK.FIRST], [sr - 8, SK.DAWN], [sr + 30, SK.SUNRISE], [sr + 110, SK.MORNING],
    [noon, SK.DAY], [ss - 130, SK.AFTERNOON], [ss - 48, SK.GOLDEN], [ss - 2, SK.SUNSET], [ss + 26, SK.DUSK], [ss + 58, SK.BLUE], [ss + 100, SK.NIGHT],
  ];
  let a = stops[0], b = stops[0];
  if (t >= stops[stops.length - 1][0]) a = b = stops[stops.length - 1];
  else if (t > stops[0][0]) for (let i = 1; i < stops.length; i++) if (t < stops[i][0]) { a = stops[i - 1]; b = stops[i]; break; }
  const f = a === b ? 0 : (t - a[0]) / (b[0] - a[0]);
  for (const k of COLORS) out[k].lerpColors(a[1][k], b[1][k], f);
  for (const k of NUMS) out[k] = a[1][k] + (b[1][k] - a[1][k]) * f;
  return out;
}

/** Pull the sky toward flat grey for cloud, and dim the sun with it. */
export function overcast(s: Sky, amount: number): Sky {
  if (amount <= 0) return s;
  const day = 1 - s.night;
  const grey = new THREE.Color("#9fb0b8").multiplyScalar(0.16 + day * 0.84);
  for (const [k, w] of [["top", 0.85], ["mid", 0.8], ["low", 0.7], ["fog", 0.75], ["sun", 0.5], ["key", 0.4]] as const) s[k].lerp(grey, w * amount);
  s.keyI *= 1 - 0.55 * amount;
  s.hemiI *= 1 + 0.18 * amount;
  s.star *= 1 - amount;
  return s;
}

/** Age of the moon as a 0–1 fraction of the synodic month; 0 is new, .5 full. */
export function moonPhase(d = new Date()): number {
  const x = (d.getTime() / 864e5 - 10962.76) / 29.530588;
  return x - Math.floor(x);
}

export interface Ground { grass: string; grass2: string; far: string[]; oak: string; oak2: string; bloom: boolean }

/** What the land looks like this month. North Texas: gold, then bluebonnets. */
export function seasonGround(month: number): Ground {
  const far = ["#7f9a6a", "#6f8f86", "#6c83a3"];
  if (month <= 1 || month === 11) return { grass: "#c7a856", grass2: "#a98d47", far: ["#a08f5c", "#8a8777", "#76829c"], oak: "#4c7040", oak2: "#3a5a38", bloom: false };
  if (month <= 4) return { grass: "#86b04a", grass2: "#6d9a43", far, oak: "#4f8a3f", oak2: "#3b7038", bloom: true };
  if (month <= 8) return { grass: "#a9ae50", grass2: "#8f9a46", far, oak: "#4a7d3c", oak2: "#376335", bloom: false };
  return { grass: "#c99d48", grass2: "#ae843f", far: ["#a5875a", "#8d8272", "#7a8098"], oak: "#6d7a35", oak2: "#57652f", bloom: false };
}
