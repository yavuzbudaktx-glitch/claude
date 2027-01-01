import { World, CAMPS } from './world.js';
import { Minis } from './models.js';
import { ACTS } from './figure.js';
import { whatsOn, SAYS, TAPS } from './surprise.js';
const $ = id => document.getElementById(id), root = document.documentElement, pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, at = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (k, n) => { const d = at(k); d.setDate(d.getDate() + n); return key(d); }, nf = n => Math.round(n).toLocaleString('en-US'), plural = (n, a, b = a + 's') => `${nf(n)} ${n === 1 ? a : b}`;
const long = k => at(k).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const FIRST = 2027, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const COLOR = { lift: '#ff8fae', run: '#8fdc78', throw: '#ffb35c', shower: '#7f9bff', read: '#ffe07a', sleep: '#5a6fd6', float: '#7fdcc8', drink: '#ffc2a8', dance: '#ffa3d0' }, CHOICES = Object.keys(COLOR);
const DEFAULTS = [['gym', 'Gym', 'lift'], ['move', 'Walk or run', 'run'], ['phone', 'Phone out of the bedroom', 'throw'], ['cold', 'Cold shower', 'shower'], ['read', 'Read 10 pages', 'read'], ['sleep', 'Asleep by midnight', 'sleep']].map(([id, name, act]) => ({ id, name, act }));
const TRAIN = ['Push', 'Pull', 'Legs', 'Upper body', 'Full body', 'Cardio'];

/* ---------- Saved data (this browser only, shared with classic/) ----------
   One record per day: c = 1 clean, -1 slipped, 0 blank; h = habits ticked; w = urges ridden out; why = triggers; g = what was trained. */
const LS = 'climb27', load = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
let S = { days: {}, cfg: {}, ...load(LS) }, pref = { sound: false, motion: null, ...load(LS + '-prefs') };
const cfg = (k, d) => S.cfg[k] ?? d, habits = () => cfg('habits', DEFAULTS), dayOf = k => S.days[k] || {}, blend = (a = {}, b = {}) => ({ ...a, ...b, ...(a.h || b.h ? { h: { ...a.h, ...b.h } } : {}) });
function patch(id, p) { if (id === 'settings') S.cfg = { ...S.cfg, ...p }; else S.days[id] = blend(S.days[id], p); keep(LS, S); render(); }

/* ---------- Numbers ---------- */
let today = key(new Date()); const yearNow = () => Math.max(FIRST, +today.slice(0, 4)), early = () => +today.slice(0, 4) < FIRST;
function sums(until = today) {
  const Y = String(yearNow()), ks = Object.keys(S.days).filter(k => k <= until).sort(), o = { clean: 0, gym: 0, waves: 0, best: 0, streak: 0, reads: 0, perfect: 0, back: 0 }, H = habits(), ids = a => H.filter(h => h.act === a).map(h => h.id), lifts = ids('lift'), reads = ids('read'); let run = 0, last = '', down = false;
  for (const k of ks) { const d = S.days[k]; if (d.c === 1) { run = last && shift(last, 1) === k && run ? run + 1 : 1; last = k; o.best = Math.max(o.best, run); if (down) o.back++; down = false; } else if (d.c === -1) { run = 0; down = true; } if (d.c === 1 && k.startsWith(Y)) o.clean++; if (k.startsWith(Y) || early()) { if (lifts.some(i => d.h?.[i])) o.gym++; if (reads.some(i => d.h?.[i])) o.reads++; if (H.length && H.every(h => d.h?.[h.id])) o.perfect++; o.waves += d.w || 0; } }
  let k = dayOf(until).c === 1 ? until : dayOf(until).c === -1 ? '' : shift(until, -1); while (k && dayOf(k).c === 1) { o.streak++; k = shift(k, -1); } o.len = new Date(+Y, 1, 29).getMonth() === 1 ? 366 : 365; return o;
}
function blanks() { const ks = Object.keys(S.days).filter(k => S.days[k].c).sort(), out = []; let k = early() ? ks[0] : [ks[0] || '9', `${yearNow()}-01-01`].sort()[0]; if (!k) return out; for (; k < today; k = shift(k, 1)) if (!dayOf(k).c) out.push(k); return out; }
const TROPHIES = [
  ['dumbbell', 'First rep', 'Go to the gym once', o => o.gym >= 1], ['pancake', 'Flat monster', 'Ride out one urge', o => o.waves >= 1], ['star', 'Perfect day', 'Tick your whole list in a day', o => o.perfect >= 1], ['goat', 'The goat', '7 days in a row. The goat moves in', o => o.best >= 7], ['plaster', 'Got back up', 'Stay clean the day after a slip', o => o.back >= 1], ['books', 'Bookworm', 'Read on 10 days', o => o.reads >= 10],
  ['kettle', 'Regular', '25 gym sessions', o => o.gym >= 25], ['pine', 'Treeline', '30 clean days', o => o.clean >= 30], ['tent', 'Rock camp', '90 clean days', o => o.clean >= 90], ['arm', 'The arm', '100 gym sessions', o => o.gym >= 100], ['snowman', 'Snow camp', '180 clean days', o => o.clean >= 180], ['summit', 'The summit', 'Every single day', o => o.clean >= o.len]];

/* ---------- Drawing the page ---------- */
function roll(el, to) { // counts up in jumps, like everything else here
  const from = +el.dataset.v || 0; if (from === to && el.textContent) return; el.dataset.v = to; clearInterval(el.timer); if (!pref.motion) { el.textContent = nf(to); return; } let i = 0; el.timer = setInterval(() => { i++; el.textContent = nf(from + (to - from) * (1 - (1 - i / 8) ** 2)); if (i === 8) clearInterval(el.timer); }, 84);
}
const put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
function headline(o) {
  const c = dayOf(today).c; if (early() && !o.streak) { const s = Math.max(0, Math.floor((new Date(FIRST, 0, 1) - Date.now()) / 1000)), d = Math.floor(s / 86400); put($('big'), `${FIRST} starts in ${d ? plural(d, 'day') : `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`}`); }
  else put($('big'), c === -1 ? 'Back up tomorrow' : o.streak ? cfg('discreet') ? `Still going in ${yearNow()}` : `No gooning in ${yearNow()}` : 'Day one starts now');
}
let film = null, had = null; const TRY = new URLSearchParams(location.search).get('try'); // ?try=ufo shows any surprise on any day
const setOf = o => ({ days: o.clean, len: o.len, streak: o.streak, buff: Math.min(1, o.gym / 120), biome: [30, 90, 180, 270].filter(n => o.clean >= n).length, goat: o.best >= 7 });
function render() {
  const o = sums(), D = dayOf(today), H = habits(), done = H.filter(h => D.h?.[h.id]).length, Y = yearNow(), g = cfg('discreet') ? 'it' : 'gooning', camp = CAMPS.map(([d, n]) => [n === 'Summit' ? o.len : d, n]).find(([d]) => d > o.clean);
  document.querySelectorAll('.g').forEach(e => e.textContent = g); headline(o);
  $('sub').textContent = early() ? (cfg('discreet') ? 'The first clean day puts you on the trail.' : 'No gooning next year. The first clean day puts you on the trail.') : camp ? `You're ${nf(o.clean * 10)} m up. ${camp[1]} is ${plural(camp[0] - o.clean, 'clean day')} away.` : 'You\'re standing on the summit.';
  $('clean').textContent = D.c === 1 ? 'Clean today. Undo?' : early() ? 'Count today too' : 'Stayed clean today'; $('clean').classList.toggle('on', D.c === 1); $('slipBtn').textContent = D.c === -1 ? 'Undo today\'s slip' : 'I slipped';
  if (!film) { World.surprise(whatsOn(at(today), cfg('bday', 0), o.streak, TRY)); World.set(setOf(o)); $('tag').textContent = o.streak === 1 ? 'day clean' : 'days clean'; }
  $('dateLine').textContent = long(today); $('doneLine').textContent = done === H.length && done ? 'All done. Perfect day.' : `${done} of ${H.length} done`;
  const b = blanks(); $('blank').hidden = !b.length; if (b.length) $('blankText').textContent = b.length === 1 ? `${at(b[0]).toLocaleDateString('en-US', { weekday: 'long' })} is blank. How did it go?` : `${b.length} days are blank. How did they go?`;
  tiles(H, D, o); gym(H, D); stats(o); calendar(); trophies(o); hours(o); $('play').hidden = Object.values(S.days).filter(d => d.c).length < 2;
  $('bday').textContent = cfg('bday') ? `Birthday: ${MONTHS[Math.floor(cfg('bday') / 100) - 1]} ${cfg('bday') % 100}` : 'Add your birthday';
  if (document.activeElement !== $('note')) $('note').value = cfg('note', '');
  for (const [id, v, t] of [['sound', pref.sound, 'Sound is'], ['motion', pref.motion, 'Motion is'], ['discreet', !!cfg('discreet'), 'Discreet wording is']]) { $(id).textContent = `${t} ${v ? 'on' : 'off'}`; $(id).setAttribute('aria-pressed', v); }
  if (!pref.motion) still();
}
let sprites = [], sig = ''; const weekStart = () => shift(today, -((at(today).getDay() + 6) % 7));
function tiles(H, D, o) {
  const s = JSON.stringify(H);
  if (s !== sig) {
    sig = s; sprites.forEach(p => Minis.drop(p.m)); $('tiles').innerHTML = H.map((h, i) => `<button class="tile" id="t${i}" style="--r:${[-.8, .7, -.4, 1, -.9, .5][i % 6]}deg"><span class="art"><canvas></canvas></span><svg class="tick" viewBox="0 0 34 34" aria-hidden="true"><path d="M10 18l5 5 9-11"/></svg><span class="txt"><b></b><span class="pips"></span></span></button>`).join('');
    sprites = H.map((h, i) => { const el = $('t' + i), p = { h, el, m: Minis.add(el.querySelector('canvas'), { act: h.act, live: false }) }; el.querySelector('b').textContent = h.name; el.style.setProperty('--c', COLOR[h.act] || '#ffd42e'); el.onclick = () => tick(p); el.onpointerenter = e => { if (e.pointerType === 'mouse') { p.hover = true; mood(p); } }; el.onpointerleave = () => { p.hover = false; mood(p); }; return p; });
  }
  const w = weekStart(), buff = Math.min(1, o.gym / 120);
  for (const p of sprites) { p.on = !!D.h?.[p.h.id]; p.el.setAttribute('aria-pressed', p.on); p.m.buff = buff; mood(p); p.el.querySelector('.pips').innerHTML = [...'MTWTFSS'].map((l, i) => { const k = shift(w, i); return `<span class="${k === today ? 'now' : ''}"><i class="${dayOf(k).h?.[p.h.id] ? 'y' : ''}"></i>${l}</span>`; }).join(''); }
}
const mood = p => { const live = !!(p.on || p.hover); if (p.m.live !== live) Minis.change(p.m, { live }); };
function gym(H, D) {
  const on = H.some(h => h.act === 'lift' && D.h?.[h.id]); $('gymRow').hidden = !on; if (!on) return; if (!$('gymChips').children.length) chips($('gymChips'), TRAIN.map(t => [t, t]), t => dayOf(today).g === t, t => patch(today, { g: dayOf(today).g === t ? '' : t })); [...$('gymChips').children].forEach(b => b.setAttribute('aria-pressed', b.textContent === D.g));
  const seen = {}, days = Object.keys(S.days).filter(k => k < today && S.days[k].g).sort().reverse(); for (const k of days) seen[S.days[k].g] ||= Math.round((at(today) - at(k)) / 864e5); const l = Object.entries(seen).slice(0, 4).map(([g, n]) => `${g} ${n === 1 ? 'yesterday' : n + ' days ago'}`); $('gymLast').textContent = l.length ? `Before today: ${l.join(', ')}.` : '';
}
const STAT = [['streak', 'days in a row'], ['best', 'best run'], ['clean', 'clean days'], ['gym', 'gym sessions'], ['waves', 'urges ridden out']]; $('stats').innerHTML = STAT.map(([k, l]) => `<div><b id="s-${k}">0</b>${l}</div>`).join('');
function stats(o) { $('yearTitle').textContent = `Your ${yearNow()} so far`; for (const [k] of STAT) roll($('s-' + k), o[k]); const why = {}; let n = 0; for (const k in S.days) if (S.days[k].c === -1) { n++; for (const w of S.days[k].why || []) why[w] = (why[w] || 0) + 1; } const top = Object.entries(why).sort((a, b) => b[1] - a[1])[0]; $('why').textContent = top ? `What trips you up most: ${top[0].toLowerCase()} (${top[1]} of ${plural(n, 'slip')}).` : ''; }
let view = null, calSig = '';
function calendar() {
  const Y = yearNow(); view ||= today.slice(0, 7); const [y, m] = view.split('-').map(Number), n = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, H = habits(), s = view + today; $('monthName').textContent = `${MONTHS[m - 1]} ${y}`;
  const cells = Array.from({ length: n }, (_, i) => { const k = `${view}-${pad(i + 1)}`, d = dayOf(k), q = H.filter(h => d.h?.[h.id]).length; return { k, q, cls: `${d.c === 1 ? 'c' : d.c === -1 ? 's' : ''} ${k === today ? 't' : ''}`, w: H.length ? q / H.length * 100 : 0, l: `${MONTHS[m - 1]} ${i + 1}, ${d.c === 1 ? 'clean' : d.c === -1 ? 'slipped' : 'blank'}, ${plural(q, 'habit')} done` }; });
  if (s !== calSig) { calSig = s; $('cal').innerHTML = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('') + '<span></span>'.repeat(lead) + cells.map((c, i) => `<button id="d${c.k}" data-k="${c.k}" style="--i:${i}" ${c.k > today ? 'disabled' : ''}></button>`).join(''); }
  for (const c of cells) { const e = $('d' + c.k); e.className = c.cls; e.setAttribute('aria-label', c.l); e.innerHTML = +c.k.slice(8) + (c.q ? `<em style="--w:${c.w}%"></em>` : ''); }
  $('months').innerHTML = MONTHS.map((l, i) => { const p = `${Y}-${pad(i + 1)}`; let q = 0; const bar = Array.from({ length: new Date(Y, i + 1, 0).getDate() }, (_, j) => { const c = dayOf(`${p}-${pad(j + 1)}`).c; q += c === 1 ? 1 : 0; return `<i class="${c === 1 ? 'c' : c === -1 ? 's' : ''}"></i>`; }).join(''); return `<button data-m="${p}" class="${p === view ? 'sel' : ''}" aria-label="Show ${l}, ${plural(q, 'clean day')}">${l.slice(0, 3)}<div>${bar}</div><span>${q || ''}</span></button>`; }).join('');
  const lo = [today.slice(0, 7), `${Y}-01`, ...Object.keys(S.days).map(k => k.slice(0, 7))].sort()[0]; $('prev').disabled = view <= lo; $('next').disabled = view >= `${Y}-12`; for (const b of [$('prev'), $('next')]) b.style.opacity = b.disabled ? .35 : 1;
}
const go = n => { const [y, m] = view.split('-').map(Number); view = key(new Date(y, m - 1 + n, 1)).slice(0, 7); calendar(); }; $('prev').onclick = () => go(-1); $('next').onclick = () => go(1);
$('months').onclick = e => { const b = e.target.closest('[data-m]'); if (b) { const m = view = b.dataset.m; calendar(); document.querySelector(`[data-m="${m}"]`).focus({ preventScroll: true }); } }; $('cal').onclick = e => { const b = e.target.closest('[data-k]'); if (b) openDay(b.dataset.k); };

$('trophies').innerHTML = TROPHIES.map(([m, n, d]) => `<button class="trophy" id="tr-${m}"><canvas></canvas><span><b>${n}</b>${d}</span></button>`).join(''); let cups = null;
function trophies(o) {
  cups ||= TROPHIES.map(([m]) => { const el = $('tr-' + m), c = Minis.add(el.querySelector('canvas'), { model: 'lump', spin: false }); el.onclick = () => { if (!c.spin) return; c.fast = true; setTimeout(() => c.fast = false, 1600); tone(SND.win); const r = el.getBoundingClientRect(); Fx.burst(r.left + r.width / 2, r.top + 70, 22, 320); }; return c; });
  const got = TROPHIES.map(t => !!t[3](o)); got.forEach((g, i) => { const model = g ? TROPHIES[i][0] : 'lump'; if (cups[i].model !== model) Minis.change(cups[i], { model, spin: g }); $('tr-' + TROPHIES[i][0]).setAttribute('aria-label', `${TROPHIES[i][1]}, ${g ? 'earned' : 'not yet'}: ${TROPHIES[i][2]}`); });
  const n = got.filter(Boolean).length; $('shelfCount').textContent = `${n} of ${got.length} made. The rest are still lumps.`; if (n === got.length) $('shelfCount').textContent = 'All of them. The shelf is full.'; if (had) { const i = got.findIndex((g, i) => g && !had[i]); if (i >= 0) setTimeout(() => { say(`New on the shelf: ${TROPHIES[i][1]}.`, 5200); tone(SND.win); }, 3400); } had = got;
}

let dotN = 0, dotOn = 0, pel = null; const BUYS = [['b1', 1.25, 'gym sessions of 75 minutes'], ['b2', 6, 'books, at about 6 hours each'], ['b3', 8, 'full nights of sleep']]; $('buys').innerHTML = BUYS.map(([i, , l]) => `<div><b id="${i}">0</b>${l}</div>`).join('');
function hours(o) {
  const m = cfg('mins', 60), t = cfg('times', 4), h = m * t * o.len / 7 / 60, back = o.clean * m * t / 7 / 60; if (document.activeElement !== $('mins')) $('mins').value = m; if (document.activeElement !== $('times')) $('times').value = t;
  $('minsOut').textContent = m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; $('timesOut').textContent = t; roll($('hrs'), Math.round(h)); for (const [i, d] of BUYS) roll($(i), Math.floor(h / d)); dotN = Math.round(h); dotOn = back; $('back').textContent = o.clean ? `You've taken back ${back < 10 ? back.toFixed(1) : nf(back)} hours so far.` : 'Every clean day takes some of these back.';
}
const pellet = (a, b, d) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(24, 20, 2, 32, 34, 32); q.addColorStop(0, a); q.addColorStop(.55, b); q.addColorStop(1, d); g.fillStyle = q; g.beginPath(); for (let i = 0; i < 24; i++) { const n = i / 24 * 6.283, r = 29 + Math.sin(i * 2.1) * 1.6; g.lineTo(32 + Math.cos(n) * r, 32 + Math.sin(n) * r); } g.fill(); return c; };
function drawDots(t) {
  pel ||= [pellet('#dfe8ff', '#8fa9ff', '#4a63cf'), pellet('#fff6c4', '#ffd42e', '#c98a10')]; const cv = $('dots'), d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; if (cv.width !== (w * d | 0)) { cv.width = w * d; cv.height = h * d; } const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); if (!dotN) return;
  let g = Math.min(36, Math.sqrt(w * h / dotN)); while (Math.ceil(dotN / Math.floor(w / g)) * g > h) g *= .98; const cols = Math.floor(w / g);
  for (let i = 0; i < dotN; i++) { const x = (i % cols + .5) * g, y = (Math.floor(i / cols) + .5) * g, on = i < dotOn, q = Math.hypot(x - ptr.dx, y - ptr.dy), s = g * (.8 + .1 * Math.sin(t * 2.4 - (x + y) / 48) + (on ? .12 : 0) - Math.max(0, .42 - q / 190)); c.drawImage(pel[on ? 1 : 0], x - s / 2, y - s / 2 + (on ? Math.sin(t * 5 + i) * g * .07 : 0), s, s); }
}
let slide, typing; for (const id of ['mins', 'times']) $(id).oninput = e => { clearTimeout(slide); S.cfg[id] = +e.target.value; hours(sums()); slide = setTimeout(() => patch('settings', { [id]: S.cfg[id] }), 400); if (!pref.motion) drawDots(0); };
$('note').oninput = e => { clearTimeout(typing); const v = e.target.value; typing = setTimeout(() => patch('settings', { note: v }), 500); }; $('note').onblur = e => { clearTimeout(typing); if (e.target.value !== cfg('note', '')) patch('settings', { note: e.target.value }); };
$('cards').innerHTML = [['clock', 'Your evenings', 'An hour goes in and nothing comes out. That same hour is a workout, a call, or half a chapter.'], ['moon', 'Your sleep', 'It usually happens late. Bedtime slides, and tomorrow\'s training pays for it.'], ['tabs', 'Your focus', 'Hours of flipping between tabs is practice at never staying with one thing. Ten pages of a book is practice at the opposite.'], ['heart', 'Real people', 'A screen never needs anything from you. People do, and that\'s the part worth having.'], ['stamp', 'Your word', 'You said you\'d stop. Each day you do is proof that when you say something, it happens. That carries into everything else.'], ['toggle', 'Your off switch', 'If this is how you deal with stress or boredom, you never practise another way. Riding out an urge is that practice.']].map(([m, h, p]) => `<div><canvas data-m="${m}" aria-hidden="true"></canvas><h3>${h}</h3><p>${p}</p></div>`).join('');

/* ---------- Clay bits that fly off when you press things ---------- */
const Fx = (() => { const cv = $('fx'), c = cv.getContext('2d'), P = [], COL = ['#f0356f', '#ffd42e', '#ffffff', '#2f5cf0', '#5fc24b', '#ff7a1c'], pl = {}; let acc = 0; const size = () => { cv.width = innerWidth; cv.height = innerHeight; }; size(); addEventListener('resize', size); const shade = h => pl[h] ||= pellet('#ffffff', h, h);
  return { burst(x, y, n = 36, v = 430, cols = COL) { if (pref.motion) for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = v * (.25 + Math.random() * .75); P.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * .4, r: 5 + Math.random() * 9, c: cols[i % cols.length], sq: .6 + Math.random() * .4 }); } }, rain(n = 130) { if (pref.motion) for (let i = 0; i < n; i++) P.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight, vx: 0, vy: 160 + Math.random() * 120, r: 5 + Math.random() * 9, c: COL[i % 6], sq: .6 + Math.random() * .4, g: 120 }); },
    frame(dt) { if (!P.length || (acc += dt) < 1 / 12) return; const s = Math.min(.17, acc); acc = 0; c.clearRect(0, 0, cv.width, cv.height); for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.vy += (p.g ?? 900) * s; p.x += p.vx * s; p.y += p.vy * s; if (p.y > cv.height + 40) { P.splice(i, 1); continue; } c.drawImage(shade(p.c), p.x - p.r, p.y - p.r * p.sq, p.r * 2, p.r * 2 * p.sq); } } }; })();

/* ---------- Things you press ---------- */
let ac; function tone(notes, type = 'triangle', v = .15) { if (!pref.sound) return; try { ac ||= new AudioContext(); ac.resume(); notes.forEach(([f, t, d, f2]) => { const o = ac.createOscillator(), g = ac.createGain(), a = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, a); if (f2) o.frequency.exponentialRampToValueAtTime(f2, a + d); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + d); o.connect(g).connect(ac.destination); o.start(a); o.stop(a + d); }); } catch {} }
const SND = { lift: [[150, 0, .35, 45]], run: [[300, 0, .08], [360, .12, .08], [300, .24, .08], [360, .36, .08]], throw: [[300, 0, .7, 1500]], shower: [[900, 0, .5, 180]], read: [[500, 0, .12], [620, .14, .16]], sleep: [[330, 0, .5, 220], [260, .5, .7, 165]], float: [[260, 0, 1.4], [390, .1, 1.4]], drink: [[280, 0, .1, 420], [300, .22, .1, 450], [320, .44, .1, 480]], win: [[392, 0, .16], [494, .11, .16], [587, .22, .16], [784, .34, .5]], sad: [[330, 0, .25, 260], [240, .26, .4, 150]], squash: [[210, 0, .16, 70], [90, .08, .18, 190]], goat: [[420, 0, .09, 380], [400, .1, .09, 360], [420, .2, .09, 370], [390, .3, .2, 330]] };
let sayT; const place = (e, p, min = 0) => { e.style.left = Math.min(innerWidth - min, Math.max(min, p.x)) + 'px'; e.style.top = p.y + 'px'; };
function say(t, ms = 4600, who = 'man') { if (film) return; const e = $('say'), p = World.where(who); e.textContent = t; if (who === 'pet') p.y -= 50; p.y -= 14; const u = $('urge').getBoundingClientRect(), top = $('scene').getBoundingClientRect().top, x = p.x; if (p.y - 84 < u.bottom - top && x - 126 < u.right) p.x = u.right + 132; e.style.setProperty('--tail', `${x - p.x}px`); place(e, p, 128); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), ms); }
const LINES = { lift: n => `Gym session ${n}. ${n < 5 ? 'My arms noticed.' : n < 40 ? 'I\'m getting bigger, look.' : 'We need more clay for these arms.'}`, run: () => 'Legs done. Head\'s clearer too.', throw: () => 'Bye, phone. See you at breakfast.', shower: () => 'C-c-cold. But awake.', read: () => 'Ten pages. No tabs.', sleep: () => 'Best habit on the list. Goodnight.', float: () => 'Quiet up here.', drink: () => 'Hydrated. Dangerous.', dance: () => 'That\'s the one!' };
function fireworks(n) { const r = $('scene').getBoundingClientRect(), p = World.where('top'); for (let i = 0; i < n; i++) setTimeout(() => Fx.burst(r.left + p.x + (Math.random() - .5) * Math.min(420, innerWidth * .6), r.top + 60 + Math.random() * 160, 30, 380), i * 250); }
function tick(p) {
  const on = !dayOf(today).h?.[p.h.id], H = habits(), was = H.every(h => dayOf(today).h?.[h.id]), a = p.h.act; patch(today, { h: { [p.h.id]: on ? 1 : 0 } }); if (!on) return;
  const r = p.el.getBoundingClientRect(); Fx.burst(r.left + r.width / 2, r.top + 90, 26, 430, [COLOR[a], '#ffffff', '#ffd42e', '#f0356f']); p.el.classList.remove('hit'); void p.el.offsetWidth; p.el.classList.add('hit'); tone(SND[a] || SND.win); navigator.vibrate?.(30);
  if (!was && H.every(h => dayOf(today).h?.[h.id])) { World.play('dance'); say('Every single one. Perfect day!', 3200); setTimeout(() => { Fx.rain(); tone(SND.win); }, 350); } else { World.play(a); say(a === 'lift' ? LINES.lift(sums().gym) : (LINES[a] || LINES.dance)()); } if (!pref.motion) still();
}
$('clean').onclick = () => {
  const undo = dayOf(today).c === 1, before = sums().clean; patch(today, { c: undo ? 0 : 1, why: [] }); if (undo) return; const o = sums(), camp = o.clean > before && CAMPS.find(([d, n]) => (n === 'Summit' ? o.len : d) === o.clean); World.play('cheer'); tone(SND.win); navigator.vibrate?.([30, 40, 60]); fireworks(camp ? 10 : 4); if (camp) Fx.rain(170);
  say(camp ? (camp[1] === 'Summit' ? 'The summit. You did the whole year.' : `We made it to ${camp[1]}!`) : o.streak === 1 ? 'Flag\'s in. That\'s day one.' : `${o.streak} in a row. Ten metres higher.`, 5200); if (!pref.motion) still();
};
const chips = (el, items, on, pick) => { el.textContent = ''; for (const [v, l] of items) { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.setAttribute('aria-pressed', on(v)); b.onclick = () => { pick(v); for (const [i, x] of [...el.children].entries()) x.setAttribute('aria-pressed', on(items[i][0])); }; el.append(b); } };
let trig = new Set(); $('slipBtn').onclick = () => { if (dayOf(today).c === -1) return patch(today, { c: 0, why: [] }); trig = new Set(); chips($('trig'), ['Bored', 'Stressed', 'Lonely', 'Late night', 'Phone in bed', 'Saw something online'].map(t => [t, t]), t => trig.has(t), t => trig.has(t) ? trig.delete(t) : trig.add(t)); $('slip').returnValue = ''; $('slip').showModal(); };
$('slip').onclose = () => { if ($('slip').returnValue !== 'yes') return; patch(today, { c: -1, why: [...trig] }); World.play('slip'); tone(SND.sad, 'sine'); say('Ow. Okay. Still on the mountain.', 5200); scrollTo({ top: 0 }); if (!pref.motion) still(); };
$('blankClean').onclick = () => { for (const k of blanks()) S.days[k] = blend(S.days[k], { c: 1 }); keep(LS, S); render(); World.play('cheer'); fireworks(3); say('Caught up.'); }; $('blankOpen').onclick = () => { view = blanks()[0].slice(0, 7); calendar(); $('monthName').scrollIntoView({ block: 'center' }); };
function openDay(k) { $('dayName').textContent = long(k); chips($('dayState'), [[1, 'Clean'], [-1, 'Slipped'], [0, 'Blank']], v => (dayOf(k).c || 0) === v, v => patch(k, { c: v, ...(v === -1 ? {} : { why: [] }) })); chips($('dayHabits'), habits().map(h => [h.id, h.name]), i => !!dayOf(k).h?.[i], i => patch(k, { h: { [i]: dayOf(k).h?.[i] ? 0 : 1 } })); $('day').showModal(); }
let draft = []; function rows() { $('rows').innerHTML = draft.map((h, i) => `<div><input type="text" id="hn${i}" maxlength="40" aria-label="Name" placeholder="Name"><select id="ha${i}" aria-label="What the climber does">${CHOICES.map(a => `<option value="${a}">${ACTS[a].label}</option>`).join('')}</select><button type="button" class="round" data-x="${i}" aria-label="Remove">×</button></div>`).join(''); draft.forEach((h, i) => { $('hn' + i).value = h.name; $('ha' + i).value = h.act; $('hn' + i).oninput = e => h.name = e.target.value; $('ha' + i).onchange = e => h.act = e.target.value; }); }
$('edit').onclick = () => { draft = habits().map(h => ({ ...h })); rows(); $('list').returnValue = ''; $('list').showModal(); }; $('add').onclick = () => { draft.push({ id: 'h' + Date.now().toString(36), name: '', act: 'float' }); rows(); $('hn' + (draft.length - 1)).focus(); };
$('rows').onclick = e => { const i = e.target.dataset?.x; if (i != null) { draft.splice(+i, 1); rows(); } }; $('rows').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); $('add').click(); } };
$('list').onclose = () => { if ($('list').returnValue === 'ok') { const l = draft.filter(h => h.name.trim()).map(h => ({ ...h, name: h.name.trim() })); if (l.length) patch('settings', { habits: l }); } draft = []; };
$('discreet').onclick = () => patch('settings', { discreet: !cfg('discreet') }); $('sound').onclick = () => { pref.sound = !pref.sound; keep(LS + '-prefs', pref); render(); tone(SND.win); }; $('motion').onclick = () => { pref.motion = !pref.motion; keep(LS + '-prefs', pref); root.classList.toggle('calm', !pref.motion); stopFilm(); render(); };

/* ---------- Moving the log between devices ---------- */
const packed = () => btoa(Array.from(new TextEncoder().encode(JSON.stringify({ climb: 1, days: S.days, cfg: S.cfg })), c => String.fromCharCode(c)).join(''));
$('move').onclick = () => { $('code').value = packed(); $('codeMsg').textContent = ''; $('pack').showModal(); }; $('copy').onclick = async () => { $('code').value = packed(); $('code').select(); try { await navigator.clipboard.writeText($('code').value); $('codeMsg').textContent = 'Copied. Now paste it on the other device.'; } catch { $('codeMsg').textContent = 'Select the code and copy it by hand.'; } };
$('load').onclick = () => {
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob($('code').value.trim()), c => c.charCodeAt(0)))); if (!d.climb || typeof d.days !== 'object') throw 0; let n = 0; const num = (v, a, b) => Math.min(b, Math.max(a, +v || 0));
    for (const k in d.days) if (/^\d{4}-\d\d-\d\d$/.test(k)) { const x = d.days[k], h = {}; for (const i in x.h || {}) h[String(i)] = x.h[i] ? 1 : 0; S.days[k] = blend(S.days[k], { ...(x.c ? { c: num(x.c, -1, 1) } : {}), ...(x.w ? { w: num(x.w, 0, 99) } : {}), ...(x.g ? { g: String(x.g) } : {}), ...(x.why?.length ? { why: x.why.map(String) } : {}), h }); n++; }
    const c = d.cfg || {}; if (Array.isArray(c.habits)) S.cfg.habits = c.habits.filter(h => h?.id && h.name && COLOR[h.act]).map(h => ({ id: String(h.id), name: String(h.name).slice(0, 40), act: h.act })); if (!S.cfg.habits?.length) delete S.cfg.habits; if (c.note) S.cfg.note = String(c.note).slice(0, 400); if (c.mins) S.cfg.mins = num(c.mins, 10, 180); if (c.times) S.cfg.times = num(c.times, 1, 14); S.cfg.discreet = !!c.discreet; if (c.bday) S.cfg.bday = num(c.bday, 101, 1231); keep(LS, S); World.snap(); render(); $('codeMsg').textContent = `Loaded ${plural(n, 'day')}.`;
  } catch { $('codeMsg').textContent = 'That code didn\'t work. Copy the whole thing from the other device and try again.'; }
};

/* ---------- Birthday: month and day only, for the cake ---------- */
$('bMonth').innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join(''); const fillDays = () => { const d = +$('bDay').value || 1, n = new Date(2028, +$('bMonth').value, 0).getDate(); $('bDay').innerHTML = Array.from({ length: n }, (_, i) => `<option>${i + 1}</option>`).join(''); $('bDay').value = Math.min(d, n); }; $('bMonth').onchange = fillDays;
$('bday').onclick = () => { const b = cfg('bday', 101); $('bMonth').value = Math.floor(b / 100); fillDays(); $('bDay').value = b % 100; $('bClear').hidden = !cfg('bday'); $('cake').returnValue = ''; $('cake').showModal(); };
$('cake').onclose = () => { const v = $('cake').returnValue, was = World.fun.day; if (v === 'ok') patch('settings', { bday: +$('bMonth').value * 100 + +$('bDay').value }); if (v === 'clear') patch('settings', { bday: 0 }); if (was !== 'birthday' && World.fun.day === 'birthday') { scrollTo({ top: 0 }); hello(); } };

/* ---------- Watch it back: the year so far as a short film ---------- */
$('play').onclick = () => {
  const marked = Object.keys(S.days).filter(k => S.days[k].c && k <= today).sort(); if (marked.length < 2) return; const list = []; for (let k = marked[0]; k <= today; k = shift(k, 1)) if (dayOf(k).c) list.push(k); scrollTo({ top: 0, behavior: pref.motion ? 'smooth' : 'auto' }); $('say').classList.remove('on'); film = { list, i: -1, wait: 700, step: Math.min(420, Math.max(90, 17000 / list.length)) }; root.classList.add('filming'); $('reel').hidden = false; $('reelDay').textContent = long(list[0]); World.snap(); World.surprise({ day: '', guest: '', winter: false }); World.set({ days: 0, streak: 0, buff: 0, biome: 0, goat: false }); World.play('idle'); $('reelStop').focus({ preventScroll: true });
};
function reel(ms) {
  if (!film || (film.wait -= ms) > 0) return; film.i++; const k = film.list[film.i]; if (!k) { stopFilm(); World.play('cheer'); fireworks(4); say('And that\'s where we are.'); return; } const o = sums(k), slip = dayOf(k).c === -1; World.set(setOf(o)); $('reelDay').textContent = at(k).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); $('tag').textContent = o.streak === 1 ? 'day clean' : 'days clean';
  if (slip) { World.play('slip'); film.wait = 1500; } else { const h = habits().find(h => h.act === 'lift'); const a = film.step > 250 && h && dayOf(k).h?.[h.id] ? 'lift' : 'run'; if (World.man.act !== a || World.man.t > 4) World.play(a); film.wait = film.step; } if (!pref.motion) World.still();
}
function stopFilm() { if (!film) return; film = null; root.classList.remove('filming'); $('reel').hidden = true; World.play('idle'); World.snap(); render(); } $('reelStop').onclick = stopFilm;

/* ---------- The urge monster: grows, peaks, shrinks, over three minutes ---------- */
const TIPS = ['Stand up. Whatever room you\'re in, get ready to leave it.', 'It\'s going to get bigger before it gets smaller. That\'s all it knows how to do.', 'Drop your shoulders. Unclench your jaw.', 'Notice where you feel it. You don\'t have to do anything about it.', 'This is as big as it gets. It\'s still only clay.', 'You\'ve felt this before, and it ended every time.', 'Look at it. It\'s shrinking.', 'When this ends, put the phone down and go do one small thing.', 'It\'s basically a pea now.'], LEN = 180;
let ride = null, slaps = 0;
$('urge').onclick = () => { const n = cfg('note', '').trim(); $('mine').hidden = !n; $('mine').textContent = n; $('passed').textContent = 'It passed'; $('tap').textContent = 'Tap it to squash it'; $('tip').textContent = TIPS[0]; slaps = 0; ride = { t: 0, won: false }; World.beast.won = false; World.beast.man.play('push'); $('stage').append($('film')); World.stage('beast'); $('beast').showModal(); fitFilm(); $('passed').focus(); };
function rideFrame(dt) {
  const r = ride; r.t += dt; const b = r.t % 10, inh = b < 4, br = inh ? b / 4 : 1 - (b - 4) / 6, bell = r.won ? 0 : .12 + .88 * Math.pow(Math.sin(Math.PI * Math.min(1, r.t / LEN)), 1.2); r.p = r.p == null ? bell : r.p + (bell - r.p) * Math.min(1, dt * (r.won ? 5 : 2)); World.beast.power = Math.max(0, r.p); World.beast.breath = br;
  if (!r.won) { const s = Math.ceil(Math.max(0, LEN - r.t)); put($('clock'), `${Math.floor(s / 60)}:${pad(s % 60)}`); put($('breath'), inh ? 'Breathe in' : 'Breathe out'); put($('tip'), TIPS[Math.min(TIPS.length - 1, Math.floor(r.t / 20))]); if (pref.motion) $('breath').style.transform = `scale(${(.86 + Math.round(br * 5) * .04).toFixed(2)})`; if (r.t >= LEN) won(); }
}
function won() { ride.won = World.beast.won = true; patch(today, { w: (dayOf(today).w || 0) + 1 }); $('clock').textContent = `Urge number ${sums().waves} ridden out`; $('breath').textContent = 'You beat it'; $('breath').style.transform = ''; $('tip').textContent = 'Now leave the room. Water, ten push-ups, or a walk around the block. Anything that isn\'t this screen.'; $('tap').textContent = ''; $('passed').textContent = 'Back to the mountain'; Fx.rain(); tone(SND.win); if (!pref.motion) still(); }
$('passed').onclick = () => { if (ride?.won) { $('beast').close(); World.play('cheer'); say('Gone. We\'re still here.'); if (!pref.motion) still(); } else won(); }; $('leave').onclick = () => $('beast').close(); $('beast').onclose = () => { ride = null; $('set').append($('film')); World.stage('set'); fitFilm(); };
$('stage').onpointerdown = e => { if (!ride || ride.won) return; World.beast.hit = 1; ride.p = Math.max(.05, ride.p - .09); slaps++; tone(SND.squash, 'sine', .25); navigator.vibrate?.(20); Fx.burst(e.clientX, e.clientY, 9, 300, ['#e0307e', '#ff7ab0']); $('tap').textContent = plural(slaps, 'squash', 'squashes'); if (!pref.motion) World.still(); };

/* ---------- Tapping the climber and the goat, turning the set ---------- */
const CHAT = ['Boredom isn\'t an emergency.', 'Stand up. That\'s half of it.', 'It takes ten seconds to close a tab.', 'You\'ve never finished and thought "great use of a night".', 'Drink some water and look at a tree.', 'December you is going to be so smug.', 'Text someone back. A real one.', 'I\'m made of clay and even I have self-control.'], LATE = ['Phone on the charger, other room. Go.', 'Nothing good is loading at this hour.', 'Fire\'s warm. Bed\'s warmer.'], GOAT = ['Meh.', 'Meeeh.', 'Meh?', 'MEH.'];
const NOISE = { ufo: [[300, 0, .5, 900], [900, .5, .6, 300]], penguin: [[700, 0, .1, 900], [700, .18, .12, 500]], yeti: [[130, 0, .5, 70]], balloon: [[200, 0, .8, 420]], snail: [[500, 0, .6, 420]], whale: [[160, 0, .9, 330], [330, .9, .7, 140]], halloween: [[300, 0, .7, 140]], birthday: [[392, 0, .18], [392, .2, .12], [440, .34, .28], [392, .64, .28], [523, .94, .28], [494, 1.24, .5]] };
function poke(w, r) { const n = World.fun.guest || World.fun.day; World.poke(); tone(NOISE[n] || SND.win); navigator.vibrate?.(20); say(TAPS[n], 4600); if (n === 'birthday') { Fx.burst(r.left + w.x, r.top + w.y, 46, 520); World.play('cheer'); } if (n === 'whale') World.play('shower'); if (!pref.motion) still(); }
function hello() { const f = World.fun, n = f.day || f.guest || (f.winter ? 'winter' : ''); if (!n) return chat(); if (film || ride) return; say(SAYS[n](yearNow(), sums().streak), 6000); if (n === 'newyear' || n === 'birthday' || n === 'fifty') { World.play('cheer'); fireworks(5); tone(SND.win); } if (!pref.motion) still(); }
let ci = Math.floor(Math.random() * 8), drag = null; const chat = () => { const h = new Date().getHours(), L = h >= 22 || h < 5 ? [...LATE, ...CHAT] : CHAT; say(L[ci++ % L.length]); }, ptr = { dx: -999, dy: -999 }, F = $('film');
F.onpointerdown = e => { if (ride) return; drag = { x: e.clientX, y: e.clientY, yaw: World.yaw, far: 0 }; F.setPointerCapture?.(e.pointerId); }; F.onpointermove = e => { if (!drag) return; const d = e.clientX - drag.x; drag.far = Math.max(drag.far, Math.abs(d)); if (drag.far > 6) { World.turn(drag.yaw - d / innerWidth * 1.5); $('say').classList.remove('on'); $('tag').style.visibility = 'hidden'; if (!pref.motion) World.turn(World.yaw, true), World.still(); } };
F.onpointerup = F.onpointercancel = e => {
  const d = drag; drag = null; if (!d) return; if (d.far > 6) { World.turn(0, !pref.motion); setTimeout(() => $('tag').style.visibility = '', pref.motion ? 500 : 0); if (!pref.motion) World.still(); return; } if (film || e.type !== 'pointerup') return; const r = F.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, p = World.where(), q = World.where('pet'), u = World.px;
  const z = World.guest, w = z && World.where('guest'), near = z && Math.hypot(x - w.x, y - w.y) < Math.max(34, u * z.r);
  if (near) poke(w, r); else if ((World.st.goat || World.fun.day === 'fool') && Math.hypot(x - q.x, y - q.y) < u * .8) { World.pet(); tone(SND.goat, 'sawtooth', .06); say(GOAT[ci++ % 4], 2200, 'pet'); } else if (Math.abs(x - p.x) < u * .9 && y > p.y - 10 && y < p.y + u * 3) { const a = ['dance', 'cheer', 'float', 'lift', 'drink', 'run']; World.play(a[ci % 6]); chat(); } if (!pref.motion) still();
};
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = $('dots').getBoundingClientRect(); ptr.dx = e.clientX - r.left; ptr.dy = e.clientY - r.top; }, { passive: true });

/* ---------- Time of day, sizes, and the one loop ---------- */
const dark = matchMedia('(prefers-color-scheme:dark)'), vis = { film: true, dots: false }, look = new IntersectionObserver(es => es.forEach(e => vis[e.target.id === 'scene' ? 'film' : 'dots'] = e.isIntersecting)); let shown = '';
function phase() { const h = new Date().getHours(), p = dark.matches || h < 5 || h >= 20 ? 'night' : h < 9 ? 'dawn' : h < 17 ? 'day' : 'dusk'; if (p === shown) return; shown = p; root.classList.toggle('night', p === 'night'); World.set({ phase: p }); render(); }
function fitFilm() { const b = F.parentElement.getBoundingClientRect(); if (!b.width) return; World.size(Math.round(b.width), Math.round(b.height)); if (!pref.motion) World.still(); else World.frame(0); if (!ride) place($('tag'), World.where('num'), 66); }
function still() { if (World.mode === 'set') { const m = World.man; m.t = { cheer: .36, throw: .5, lift: 1.3, slip: 1, float: .8, sleep: 1.2, drink: 1.2, run: .2 }[m.act] ?? .6; } World.still(); Minis.still(); drawDots(0); }
let last = 0, sec = 0, dacc = 0;
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.17, (t - last) / 1000 || 0); last = t;
  if (Math.floor(t / 1000) !== sec) { sec = Math.floor(t / 1000); const k = key(new Date()); if (k !== today) { today = k; view = null; render(); hello(); } else if (early()) headline(sums()); if (sec % 30 === 0) phase(); }
  if (ride) { rideFrame(dt); if (pref.motion) World.frame(dt); Fx.frame(dt); return; } reel(dt * 1000); if (!pref.motion) return; if (vis.film) World.frame(dt); Minis.frame(dt); if (vis.dots && (dacc += dt) > 1 / 12) { dacc = 0; drawDots(t / 1000); } Fx.frame(dt);
}
if (pref.motion == null) pref.motion = !matchMedia('(prefers-reduced-motion:reduce)').matches; root.classList.toggle('calm', !pref.motion);
World.build(F); Minis.init(); document.querySelectorAll('#cards canvas').forEach(c => Minis.add(c, { model: c.dataset.m, spin: true })); World.set(setOf(sums())); fitFilm(); phase(); look.observe($('scene')); look.observe($('dots'));
let shape = ''; new ResizeObserver(() => { const b = F.parentElement.getBoundingClientRect(), n = [b.width, b.height, innerWidth].join(); if (n !== shape) { shape = n; fitFilm(); drawDots(0); } }).observe($('set')); new ResizeObserver(() => { if (ride) fitFilm(); }).observe($('stage'));
dark.addEventListener('change', phase); document.fonts?.ready.then(() => fitFilm()); addEventListener('storage', e => { if (e.key === LS) { S = { days: {}, cfg: {}, ...load(LS) }; render(); } }); addEventListener('pageshow', e => { if (e.persisted) { S = { days: {}, cfg: {}, ...load(LS) }; render(); } });
requestAnimationFrame(loop); setTimeout(hello, 1800); if (location.protocol === 'https:') navigator.serviceWorker?.register('sw.js').catch(() => {});
