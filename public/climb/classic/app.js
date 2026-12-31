{
const $ = id => document.getElementById(id), root = document.documentElement, pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, at = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (k, n) => { const d = at(k); d.setDate(d.getDate() + n); return key(d); }, nf = n => Math.round(n).toLocaleString('en-US');
const FIRST = 2027, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const COLOR = { lift: '#ff7a5e', run: '#a5dc62', throw: '#ffd23f', shower: '#1b7f96', read: '#ffab6b', sleep: '#1d5f73', float: '#27a08f', drink: '#ffc9ba', dance: '#ff9b4d' };
const CHOICES = ['lift', 'run', 'throw', 'shower', 'read', 'sleep', 'float', 'drink', 'dance'];
const DEFAULTS = [['gym', 'Gym', 'lift'], ['move', 'Walk or run', 'run'], ['phone', 'Phone out of the bedroom', 'throw'], ['cold', 'Cold shower', 'shower'], ['read', 'Read 10 pages', 'read'], ['sleep', 'Asleep by midnight', 'sleep']].map(([id, name, act]) => ({ id, name, act }));

/* ---------- Saved data ----------
   One record per day: c = 1 clean, -1 slipped, 0 blank; h = habits ticked; w = urges ridden out; why = triggers.
   `cfg` holds the list, the note and the calculator. `pend` holds changes not yet confirmed by the account store. */
const LS = 'climb27', read = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
let S = { days: {}, cfg: {}, pend: {}, ...read(LS) }, pref = { sound: false, motion: null, ...read(LS + '-prefs') };
const cfg = (k, d) => S.cfg[k] ?? d, habits = () => cfg('habits', DEFAULTS), dayOf = k => S.days[k] || {};
const blend = (a = {}, b = {}) => ({ ...a, ...b, ...(a.h || b.h ? { h: { ...a.h, ...b.h } } : {}) });
let col = null, ready = false, busy = false, where = 'device';
function patch(id, p) {
  if (id === 'settings') S.cfg = { ...S.cfg, ...p }; else S.days[id] = blend(S.days[id], p);
  S.pend[id] = blend(S.pend[id], p); keep(LS, S); render(); flush();
}
async function flush() {
  if (!col || !ready || busy) return; busy = true;
  try {
    for (let id; (id = Object.keys(S.pend)[0]);) {
      const sent = JSON.stringify(S.pend[id]); await col.doc(id).set(JSON.parse(JSON.stringify(id === 'settings' ? S.cfg : S.days[id])));
      if (JSON.stringify(S.pend[id]) === sent) delete S.pend[id]; keep(LS, S);
    }
    where = 'account';
  } catch (e) { where = e?.code === 'invalid_argument' ? 'readonly' : 'waiting'; if (where === 'waiting') setTimeout(flush, 20000); }
  busy = false; sync();
}
const sync = () => $('sync').textContent = { device: 'Your log is saved in this browser only.', account: 'Your log is saved to your Claude account, so it follows you between phone and computer. Nobody else can see it, even if you share this page.', waiting: 'Not synced yet. Your changes are saved in this browser and will be sent when the connection is back.', readonly: 'This page can\'t save to an account for you, so your log stays in this browser.' }[where];
(async () => {
  try {
    const [db, user] = await Promise.all([window.claude?.use('db'), window.claude?.use('user')]), id = await user?.id(); if (!db || !id) return;
    col = db.collection('data/users/' + id); const slow = setTimeout(() => { where = 'waiting'; sync(); }, 10000);
    col.onSnapshot(q => {
      if (q.metadata.fromCache && (ready || q.empty)) return;
      const days = {}; let c = {}; for (const d of q.docs) if (d.id === 'settings') c = d.data(); else if (/^\d{4}-\d\d-\d\d$/.test(d.id)) days[d.id] = d.data();
      for (const p in S.pend) if (p === 'settings') c = { ...c, ...S.pend[p] }; else days[p] = blend(days[p], S.pend[p]);
      const was = JSON.stringify([S.days, S.cfg]); S.days = days; S.cfg = c; keep(LS, S); if (JSON.stringify([days, c]) !== was) render();
      if (!q.metadata.fromCache) { clearTimeout(slow); if (where !== 'readonly') where = 'account'; ready = true; sync(); flush(); }
    }, () => { clearTimeout(slow); col = null; where = 'waiting'; sync(); });
  } catch { where = 'device'; sync(); }
})();

/* ---------- Numbers ---------- */
let today = key(new Date());
const yearNow = () => Math.max(FIRST, +today.slice(0, 4)), early = () => +today.slice(0, 4) < FIRST;
function sums() {
  const Y = String(yearNow()), ks = Object.keys(S.days).filter(k => k <= today).sort(), o = { clean: 0, gym: 0, waves: 0, best: 0, streak: 0 }; let run = 0, last = '';
  const lifts = habits().filter(h => h.act === 'lift').map(h => h.id);
  for (const k of ks) { const d = S.days[k]; if (d.c === 1) { run = shift(last || k, 1) === k && run ? run + 1 : 1; last = k; o.best = Math.max(o.best, run); } else if (d.c === -1) run = 0; if (k.startsWith(Y) || early()) { if (d.c === 1 && k.startsWith(Y)) o.clean++; if (lifts.some(i => d.h?.[i])) o.gym++; o.waves += d.w || 0; } }
  let k = dayOf(today).c === 1 ? today : dayOf(today).c === -1 ? '' : shift(today, -1); while (k && dayOf(k).c === 1) { o.streak++; k = shift(k, -1); }
  o.len = (new Date(+Y + 1, 0, 1) - new Date(+Y, 0, 1)) / 864e5 | 0; o.len = o.len > 365 ? 366 : 365; return o;
}
function blanks() {
  const ks = Object.keys(S.days).filter(k => S.days[k].c).sort(), out = []; let k = early() ? ks[0] : [ks[0] || '9', `${yearNow()}-01-01`].sort()[0]; if (!k) return out;
  for (; k < today; k = shift(k, 1)) if (!dayOf(k).c) out.push(k); return out;
}

/* ---------- Drawing the page ---------- */
const plural = (n, a, b = a + 's') => `${nf(n)} ${n === 1 ? a : b}`;
function roll(el, to) {
  const from = +el.dataset.v || 0; if (from === to && el.textContent) return; el.dataset.v = to; if (!pref.motion) { el.textContent = nf(to); return; }
  const t0 = performance.now(), id = el.roll = {}; (function f(t) { if (el.roll !== id) return; const k = Math.min(1, Math.max(0, (t - t0) / 700)); el.textContent = nf(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(f); })(t0);
}
let bigText = '';
function big(t) { if (t === bigText) return; const live = /starts in/.test(t) && /starts in/.test(bigText); bigText = t; $('big').innerHTML = live ? t : t.split(' ').map((w, i) => `<span style="animation-delay:${i * 90}ms">${w}</span>`).join(' '); }
function hero(o) {
  const c = dayOf(today).c;
  if (o.streak) big(`${plural(o.streak, 'day')} clean`);
  else if (early()) { const s = Math.max(0, Math.floor((new Date(FIRST, 0, 1) - Date.now()) / 1000)), d = Math.floor(s / 86400); big(`${FIRST} starts in ${d ? plural(d, 'day') : `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`}`); }
  else big(c === -1 ? 'Back up tomorrow' : 'Day one starts now');
}
function render() {
  const o = sums(), D = dayOf(today), H = habits(), done = H.filter(h => D.h?.[h.id]).length, Y = yearNow(), night = Scene.st.phase === 'night';
  const camp = CAMPS.map(([d, n]) => [n === 'Summit' ? o.len : d, n]).find(([d]) => d > o.clean), g = cfg('discreet') ? 'the habit' : 'gooning';
  document.querySelectorAll('.g').forEach(e => e.textContent = g);
  hero(o); const rule = cfg('discreet') ? `Skipping it all of ${Y}.` : `No gooning in ${Y}.`;
  $('sub').textContent = early() ? `${rule} The first clean day puts you on the trail.` : camp ? `${rule} You're ${nf(o.clean * 10)} m up, and ${camp[1]} is ${plural(camp[0] - o.clean, 'clean day')} away.` : `${rule} You're standing on the summit.`;
  $('clean').textContent = D.c === 1 ? 'Clean today. Undo?' : early() ? 'Count today too' : 'Stayed clean today'; $('clean').classList.toggle('on', D.c === 1); $('slipBtn').textContent = D.c === -1 ? 'Undo today\'s slip' : 'I slipped';
  const biome = [30, 90, 180, 270].filter(n => o.clean >= n).length; Scene.set({ days: o.clean, len: o.len, streak: o.streak, buff: Math.min(1, o.gym / 120), biome }); root.style.setProperty('--ground', GROUNDS[biome][night ? 1 : 0]);
  $('dateLine').textContent = at(today).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); $('doneLine').textContent = done === H.length && done ? 'All done. Perfect day.' : `${done} of ${H.length} done`;
  const b = blanks(); $('blank').hidden = !b.length; if (b.length) $('blankText').textContent = b.length === 1 ? `${at(b[0]).toLocaleDateString('en-US', { weekday: 'long' })} is blank. How did it go?` : `${b.length} days are blank. How did they go?`;
  tiles(H, D); stats(o); calendar(); hours(o);
  if (document.activeElement !== $('note')) $('note').value = cfg('note', '');
  for (const [id, v, t] of [['sound', pref.sound, 'Sound is'], ['motion', pref.motion, 'Motion is'], ['discreet', !!cfg('discreet'), 'Discreet wording is']]) { $(id).textContent = `${t} ${v ? 'on' : 'off'}`; $(id).setAttribute('aria-pressed', v); }
  if (!pref.motion) still();
}

let sprites = [], sig = '';
const weekStart = () => shift(today, -((at(today).getDay() + 6) % 7));
function tiles(H, D) {
  const s = JSON.stringify(H);
  if (s !== sig) {
    sig = s; seen.disconnect(); $('tiles').innerHTML = H.map((h, i) => `<button class="tile" id="t${i}"><span class="art"><canvas></canvas><svg class="tick" viewBox="0 0 34 34"><path d="M10 18l5 5 9-11"/></svg></span><span class="txt"><b></b><span class="pips"></span></span></button>`).join('');
    sprites = H.map((h, i) => {
      const el = $('t' + i), cv = el.querySelector('canvas'), sp = { h, el, cv, c: cv.getContext('2d'), man: Guy.make(), vis: true }; el.querySelector('b').textContent = h.name; el.style.setProperty('--c', COLOR[h.act] || '#ffd23f'); sp.man.t = i * .8;
      el.onclick = () => tick(sp); el.onpointerenter = e => { if (e.pointerType === 'mouse') { sp.hover = true; mood(sp); } }; el.onpointerleave = () => { sp.hover = false; mood(sp); }; cv.sp = sp; seen.observe(cv); return sp;
    }); fit(); for (const x of sprites) drawTile(x, 1e-4);
  }
  const w = weekStart();
  for (const sp of sprites) {
    const on = !!D.h?.[sp.h.id]; sp.el.setAttribute('aria-pressed', on); sp.on = on; mood(sp); let n = 0;
    sp.el.querySelector('.pips').innerHTML = [...'MTWTFSS'].map((l, i) => { const k = shift(w, i), y = dayOf(k).h?.[sp.h.id]; n += y ? 1 : 0; return `<span class="${k === today ? 'now' : ''}"><i class="${y ? 'y' : ''}"></i>${l}</span>`; }).join(''); sp.week = n;
  }
}
function mood(sp) { const a = sp.on || sp.hover ? sp.h.act : 'idle'; sp.man.loop = true; if (sp.man.act !== a) Guy.play(sp.man, a); }
function drawTile(sp, dt) { const { c, pw: w, ph: h } = sp; if (!w) return; c.clearRect(0, 0, w, h); Guy.step(sp.man, dt); Guy.draw(c, sp.man, w / 2, h - 13, h / 172, { ghost: sp.on || sp.hover ? null : getGhost(), buff: Scene.st.buff }); }
const getGhost = () => Scene.st.phase === 'night' ? '#4f8089' : '#9db9be';
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.target.sp) e.target.sp.vis = e.isIntersecting; else vis[e.target.id] = e.isIntersecting; })), vis = { mountain: true, dots: true };
function fit() { const d = Math.min(2, devicePixelRatio || 1); for (const s of sprites) { s.pw = s.cv.clientWidth; s.ph = s.cv.clientHeight; s.cv.width = s.pw * d; s.cv.height = s.ph * d; s.c.setTransform(d, 0, 0, d, 0, 0); } const c = $('dots'); c.width = c.clientWidth * d; c.height = c.clientHeight * d; c.getContext('2d').setTransform(d, 0, 0, d, 0, 0); }

const STAT = [['streak', 'days in a row'], ['best', 'best run'], ['clean', 'clean days'], ['gym', 'gym sessions'], ['waves', 'urges ridden out']];
$('stats').innerHTML = STAT.map(([k, l]) => `<div><b id="s-${k}">0</b>${l}</div>`).join('');
function stats(o) {
  $('yearTitle').textContent = `Your ${yearNow()} so far`; for (const [k] of STAT) roll($('s-' + k), o[k]);
  const why = {}; let n = 0; for (const k in S.days) if (S.days[k].c === -1) { n++; for (const w of S.days[k].why || []) why[w] = (why[w] || 0) + 1; } const top = Object.entries(why).sort((a, b) => b[1] - a[1])[0]; $('why').textContent = top ? `What trips you up most: ${top[0].toLowerCase()} (${top[1]} of ${plural(n, 'slip')}).` : '';
}
let view = null, calSig = '';
function calendar() {
  const Y = yearNow(); view ||= today.slice(0, 7); const [y, m] = view.split('-').map(Number), n = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, H = habits(), s = view + today; $('monthName').textContent = `${MONTHS[m - 1]} ${y}`;
  const cells = Array.from({ length: n }, (_, i) => { const k = `${view}-${pad(i + 1)}`, d = dayOf(k), q = H.filter(h => d.h?.[h.id]).length; return { k, cls: `${d.c === 1 ? 'c' : d.c === -1 ? 's' : ''} ${k === today ? 't' : ''}`, w: H.length ? q / H.length * 100 : 0, q, l: `${MONTHS[m - 1]} ${i + 1}, ${d.c === 1 ? 'clean' : d.c === -1 ? 'slipped' : 'blank'}, ${plural(q, 'habit')} done` }; });
  if (s !== calSig) { calSig = s; $('cal').innerHTML = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('') + '<span></span>'.repeat(lead) + cells.map((c, i) => `<button id="d${c.k}" data-k="${c.k}" style="--i:${i}" ${c.k > today ? 'disabled' : ''}>${i + 1}</button>`).join(''); }
  for (const c of cells) { const e = $('d' + c.k); e.className = c.cls; e.setAttribute('aria-label', c.l); e.innerHTML = +c.k.slice(8) + (c.q ? `<em style="--w:${c.w}%"></em>` : ''); }
  $('months').innerHTML = MONTHS.map((l, i) => { const p = `${Y}-${pad(i + 1)}`, n = new Date(Y, i + 1, 0).getDate(); let q = 0; const bar = Array.from({ length: n }, (_, j) => { const c = dayOf(`${p}-${pad(j + 1)}`).c; q += c === 1 ? 1 : 0; return `<i class="${c === 1 ? 'c' : c === -1 ? 's' : ''}"></i>`; }).join(''); return `<button data-m="${p}" class="${p === view ? 'sel' : ''}" aria-label="Show ${l}, ${plural(q, 'clean day')}">${l.slice(0, 3)}<div>${bar}</div><span>${q || ''}</span></button>`; }).join('');
  const lo = [today.slice(0, 7), `${Y}-01`, ...Object.keys(S.days).map(k => k.slice(0, 7))].sort()[0]; $('prev').disabled = view <= lo; $('next').disabled = view >= `${Y}-12`; for (const b of [$('prev'), $('next')]) b.style.opacity = b.disabled ? .35 : 1;
}
const go = n => { const [y, m] = view.split('-').map(Number), d = new Date(y, m - 1 + n, 1); view = key(d).slice(0, 7); calendar(); };
$('prev').onclick = () => go(-1); $('next').onclick = () => go(1);
$('months').onclick = e => { const b = e.target.closest('[data-m]'); if (b) { const m = b.dataset.m; view = m; calendar(); document.querySelector(`[data-m="${m}"]`).focus({ preventScroll: true }); } };
$('cal').onclick = e => { const b = e.target.closest('[data-k]'); if (b) openDay(b.dataset.k); };

let dotN = 0, dotOn = 0;
const BUYS = [['b1', 1.25, 'gym sessions of 75 minutes'], ['b2', 6, 'books, at about 6 hours each'], ['b3', 8, 'full nights of sleep']]; $('buys').innerHTML = BUYS.map(([i, , l]) => `<div><b id="${i}">0</b>${l}</div>`).join('');
function hours(o) {
  const m = cfg('mins', 60), t = cfg('times', 4), h = m * t * o.len / 7 / 60, back = o.clean * m * t / 7 / 60; if (document.activeElement !== $('mins')) $('mins').value = m; if (document.activeElement !== $('times')) $('times').value = t;
  $('minsOut').textContent = m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; $('timesOut').textContent = t; roll($('hrs'), Math.round(h)); for (const [i, d] of BUYS) roll($(i), Math.floor(h / d));
  dotN = Math.round(h); dotOn = back; $('back').textContent = o.clean ? `You've taken back ${back < 10 ? back.toFixed(1) : nf(back)} hours so far.` : 'Every clean day takes some of these back.';
}
function drawDots(t) {
  const cv = $('dots'), c = cv.getContext('2d'), w = cv.clientWidth, h = cv.clientHeight; c.clearRect(0, 0, w, h); if (!dotN) return;
  const s = Math.min(34, Math.sqrt(w * h / dotN)), n = Math.floor(w / s) || 1, k = Math.min(1, h / (Math.ceil(dotN / n) * s)), g = s * k, cols = Math.floor(w / g), night = Scene.st.phase === 'night', px = ptr.dx, py = ptr.dy;
  for (let i = 0; i < dotN; i++) { const x = (i % cols + .5) * g, y = (Math.floor(i / cols) + .5) * g, on = i < dotOn, d = Math.hypot(x - px, y - py), wave = Math.sin(t * 2.4 - (x + y) / 48), r = g * (.3 + .06 * wave + (on ? .06 : 0) + Math.max(0, .2 - d / 400)); Guy.dot(c, x, y + (on ? Math.sin(t * 5 + i) * g * .08 : 0), r, on ? '#e8391d' : night ? '#4fa3ae' : '#ffffff'); }
}
for (const id of ['mins', 'times']) $(id).oninput = e => { clearTimeout(slide); S.cfg[id] = +e.target.value; hours(sums()); slide = setTimeout(() => patch('settings', { [id]: S.cfg[id] }), 400); if (!pref.motion) still(); }; let slide, typing;
$('note').oninput = e => { clearTimeout(typing); const v = e.target.value; typing = setTimeout(() => patch('settings', { note: v }), 600); };
$('note').onblur = e => { clearTimeout(typing); if (e.target.value !== cfg('note', '')) patch('settings', { note: e.target.value }); };

/* ---------- Reasons ---------- */
const an = (n, d, e = 'ease-in-out') => `style="animation:${n} ${d}s ${e} infinite"`;
$('cards').innerHTML = [
  ['Your evenings', 'An hour goes in and nothing comes out. That same hour is a workout, a call, or half a chapter.', `<circle cx="50" cy="50" r="46" fill="#fff"/><circle cx="50" cy="50" r="46" fill="none" stroke="#10282e" stroke-width="7"/><path class="hand" ${an('spin', 14, 'linear')} d="M50 50V28" stroke="#10282e" stroke-width="7" stroke-linecap="round"/><path class="hand" ${an('spin', 2.4, 'linear')} d="M50 50V16" stroke="#e8391d" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="50" r="5" fill="#10282e"/>`],
  ['Your sleep', 'It usually happens late. Bedtime slides, and tomorrow\'s training pays for it.', `<g ${an('bob', 3.6)}><path d="M64 8a42 42 0 1 0 28 60A36 36 0 0 1 64 8Z" fill="#fff" stroke="#10282e" stroke-width="7" stroke-linejoin="round"/></g><g fill="#e8391d"><circle ${an('beat', 2)} cx="82" cy="22" r="6"/><circle ${an('beat', 2.7)} cx="94" cy="44" r="4"/></g>`],
  ['Your focus', 'Hours of flipping between tabs is practice at never staying with one thing. Ten pages of a book is practice at the opposite.', `<rect x="20" y="36" width="62" height="50" rx="8" fill="#0f4c56" stroke="#10282e" stroke-width="6"/><g ${an('flick', 2.6, 'steps(1)')}><rect x="16" y="32" width="66" height="52" rx="8" fill="#4cc3dc" stroke="#10282e" stroke-width="6"/></g><g ${an('flick', 1.7, 'steps(1)')}><rect x="10" y="40" width="66" height="52" rx="8" fill="#fff" stroke="#10282e" stroke-width="6"/><path d="M13 54h60" stroke="#10282e" stroke-width="5"/><circle cx="22" cy="47" r="3" fill="#e8391d"/></g>`],
  ['Real people', 'A screen never needs anything from you. People do, and that\'s the part worth having.', `<path ${an('beat', 1.5)} d="M50 90C12 62 4 46 8 30 13 10 38 8 50 28 62 8 87 10 92 30c4 16-4 32-42 60Z" fill="#e8391d" stroke="#10282e" stroke-width="7" stroke-linejoin="round"/>`],
  ['Your word', 'You said you\'d stop. Each day you do is proof that when you say something, it happens. That carries into everything else.', `<rect x="12" y="70" width="76" height="24" rx="5" fill="#fff" stroke="#10282e" stroke-width="6"/><path d="M38 82l8 6 16-12" fill="none" stroke="#e8391d" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><g ${an('stamp', 2.4, 'cubic-bezier(.6,0,.4,1)')}><rect x="40" y="18" width="20" height="34" rx="9" fill="#e8391d" stroke="#10282e" stroke-width="6"/><rect x="24" y="48" width="52" height="19" rx="5" fill="#e8391d" stroke="#10282e" stroke-width="6"/></g>`],
  ['Your off switch', 'If this is how you deal with stress or boredom, you never practise another way. Riding out an urge is that practice.', `<rect x="7" y="27" width="86" height="48" rx="24" fill="#4fb06a" stroke="#10282e" stroke-width="7"/><circle ${an('slide', 3.4)} cx="31" cy="51" r="16" fill="#fff" stroke="#10282e" stroke-width="6"/>`]
].map(([h, p, s]) => `<div><svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg><h3>${h}</h3><p>${p}</p></div>`).join('');

/* ---------- Things you press ---------- */
let ac; function tone(notes, type = 'triangle', v = .14) { if (!pref.sound) return; try { ac ||= new AudioContext(); ac.resume(); notes.forEach(([f, t, d, f2]) => { const o = ac.createOscillator(), g = ac.createGain(), a = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, a); if (f2) o.frequency.exponentialRampToValueAtTime(f2, a + d); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + d); o.connect(g).connect(ac.destination); o.start(a); o.stop(a + d); }); } catch {} }
const SND = { lift: [[150, 0, .35, 45]], run: [[300, 0, .08], [360, .12, .08], [300, .24, .08], [360, .36, .08]], throw: [[300, 0, .7, 1500]], shower: [[900, 0, .5, 180]], read: [[500, 0, .12], [620, .14, .16]], sleep: [[330, 0, .5, 220], [260, .5, .7, 165]], float: [[260, 0, 1.4], [390, .1, 1.4]], drink: [[280, 0, .1, 420], [300, .22, .1, 450], [320, .44, .1, 480]], win: [[392, 0, .16], [494, .11, .16], [587, .22, .16], [784, .34, .5]], sad: [[330, 0, .25, 260], [240, .26, .4, 150]] };
let sayT; function say(t, ms = 4600) { const e = $('say'), h = Scene.head(); e.textContent = t; e.style.left = Math.max(125, h.x) + 'px'; e.style.top = h.y + 'px'; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), ms); }
const LINES = { lift: n => `Gym session ${n}. ${n < 5 ? 'My arms noticed.' : n < 40 ? 'I\'m getting bigger, look.' : 'I need a new tank top.'}`, run: () => 'Legs done. Head\'s clearer too.', throw: () => 'Bye, phone. See you at breakfast.', shower: () => 'C-c-cold. But awake.', read: () => 'Ten pages. No tabs.', sleep: () => 'Best habit on the list. Goodnight.', float: () => 'Quiet up here.', drink: () => 'Hydrated. Dangerous.', dance: () => 'That\'s the one!' };
const scenePos = () => $('mountain').getBoundingClientRect();
function fireworks(n) { const r = scenePos(), p = Scene.peak(); for (let i = 0; i < n; i++) setTimeout(() => Fx.burst(r.left + p.x + (Math.random() - .5) * p.w * 1.5, r.top + 40 + Math.random() * 150, 46, 380), i * 260); }
function tick(sp) {
  const on = !dayOf(today).h?.[sp.h.id], H = habits(), was = H.every(h => dayOf(today).h?.[h.id]); patch(today, { h: { [sp.h.id]: on ? 1 : 0 } }); if (!on) return;
  const r = sp.el.getBoundingClientRect(), a = sp.h.act; Fx.burst(r.left + r.width / 2, r.top + 90, 34, 430, [COLOR[a], '#ffffff', '#ffd23f', '#e8391d']); sp.el.classList.remove('hit'); void sp.el.offsetWidth; sp.el.classList.add('hit'); tone(SND[a] || SND.win); navigator.vibrate?.(30);
  if (!was && H.every(h => dayOf(today).h?.[h.id])) { Scene.play('dance'); say('Every single one. Perfect day!', 6000); setTimeout(() => { Fx.rain(); tone(SND.win); }, 350); } else { Scene.play(a); say(a === 'lift' ? LINES.lift(sums().gym) : (LINES[a] || LINES.dance)()); }
  if (!pref.motion) still();
}
$('clean').onclick = () => {
  const undo = dayOf(today).c === 1, before = sums().clean; patch(today, { c: undo ? 0 : 1, why: [] }); if (undo) return;
  const o = sums(), camp = o.clean > before && CAMPS.find(([d, n]) => (n === 'Summit' ? o.len : d) === o.clean); $('big').classList.remove('pop'); void $('big').offsetWidth; $('big').classList.add('pop'); Scene.play('cheer'); tone(SND.win); navigator.vibrate?.([30, 40, 60]); fireworks(camp ? 12 : 4); if (camp) Fx.rain(200);
  say(camp ? (camp[1] === 'Summit' ? 'The summit. You did the whole year.' : `We made it to ${camp[1]}!`) : o.streak === 1 ? 'Flag\'s in. That\'s day one.' : `${o.streak} in a row. Ten metres higher.`, 6000); if (!pref.motion) still();
};
const chips = (el, items, on, pick) => { el.textContent = ''; for (const [v, l] of items) { const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.setAttribute('aria-pressed', on(v)); b.onclick = () => { pick(v); for (const [i, x] of [...el.children].entries()) x.setAttribute('aria-pressed', on(items[i][0])); }; el.append(b); } };
let trig = new Set();
$('slipBtn').onclick = () => { if (dayOf(today).c === -1) return patch(today, { c: 0, why: [] }); trig = new Set(); chips($('trig'), ['Bored', 'Stressed', 'Lonely', 'Late night', 'Phone in bed', 'Saw something online'].map(t => [t, t]), t => trig.has(t), t => trig.has(t) ? trig.delete(t) : trig.add(t)); $('slip').returnValue = ''; $('slip').showModal(); };
$('slip').onclose = () => { if ($('slip').returnValue !== 'yes') return; patch(today, { c: -1, why: [...trig] }); Scene.play('slip'); tone(SND.sad, 'sine'); say('Ow. Okay. Still on the mountain.', 5200); scrollTo({ top: 0 }); if (!pref.motion) still(); };
$('blankClean').onclick = () => { for (const k of blanks()) { S.days[k] = blend(S.days[k], { c: 1 }); S.pend[k] = blend(S.pend[k], { c: 1 }); } keep(LS, S); render(); flush(); Scene.play('cheer'); fireworks(3); say('Caught up.'); };
$('blankOpen').onclick = () => { view = blanks()[0].slice(0, 7); calendar(); $('monthName').scrollIntoView({ block: 'center' }); };
function openDay(k) {
  $('dayName').textContent = at(k).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  chips($('dayState'), [[1, 'Clean'], [-1, 'Slipped'], [0, 'Blank']], v => (dayOf(k).c || 0) === v, v => patch(k, { c: v, ...(v === -1 ? {} : { why: [] }) })); chips($('dayHabits'), habits().map(h => [h.id, h.name]), i => !!dayOf(k).h?.[i], i => patch(k, { h: { [i]: dayOf(k).h?.[i] ? 0 : 1 } })); $('day').showModal();
}
let draft = [];
function rows() {
  $('rows').innerHTML = draft.map((h, i) => `<div><input type="text" id="hn${i}" maxlength="40" aria-label="Name" placeholder="Name"><select id="ha${i}" aria-label="What the climber does">${CHOICES.map(a => `<option value="${a}">${Guy.ACTS[a].label}</option>`).join('')}</select><button type="button" class="round" data-x="${i}" aria-label="Remove">×</button></div>`).join('');
  draft.forEach((h, i) => { $('hn' + i).value = h.name; $('ha' + i).value = h.act; $('hn' + i).oninput = e => h.name = e.target.value; $('ha' + i).onchange = e => h.act = e.target.value; });
}
const openList = d => { draft = d; rows(); $('list').returnValue = ''; $('list').showModal(); };
$('edit').onclick = () => openList(habits().map(h => ({ ...h }))); $('add').onclick = () => { draft.push({ id: 'h' + Date.now().toString(36), name: '', act: 'float' }); rows(); $('hn' + (draft.length - 1)).focus(); };
$('rows').onclick = e => { const i = e.target.dataset?.x; if (i != null) { draft.splice(+i, 1); rows(); } };
$('rows').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); $('add').click(); } };
$('list').onclose = () => { if ($('list').returnValue === 'ok') { const l = draft.filter(h => h.name.trim()).map(h => ({ ...h, name: h.name.trim() })); if (l.length) patch('settings', { habits: l }); } draft = []; };
$('discreet').onclick = () => patch('settings', { discreet: !cfg('discreet') });
$('sound').onclick = () => { pref.sound = !pref.sound; keep(LS + '-prefs', pref); render(); tone(SND.win); };
$('motion').onclick = () => { pref.motion = !pref.motion; keep(LS + '-prefs', pref); calm(); render(); };

/* ---------- Riding out an urge ---------- */
const TIPS = ['Stand up. Whatever room you\'re in, get ready to leave it.', 'It\'s a wave. It climbs, it peaks, it drops. You only have to stay on the board.', 'Drop your shoulders. Unclench your jaw.', 'Notice where you feel it. You don\'t have to do anything about it.', 'This is about as big as it gets. Keep breathing.', 'You\'ve felt this before, and it ended every time.', 'It\'s getting smaller. Feel that?', 'When this ends, put the phone down and go do one small thing.', 'Nearly flat water now.'];
let rideOver = false;
$('urge').onclick = () => { const n = cfg('note', '').trim(); $('mine').hidden = !n; $('mine').textContent = n; rideOver = false; $('passed').textContent = 'It passed'; $('tap').textContent = 'Tap the water to do a flip'; $('surf').showModal(); $('passed').focus(); Surf.start($('sea'), won); };
function won() { rideOver = true; Surf.stop(); patch(today, { w: (dayOf(today).w || 0) + 1 }); $('clock').textContent = `Urge number ${sums().waves} ridden out`; $('breath').textContent = 'You rode it'; $('tip').textContent = 'Now leave the room. Water, ten push-ups, or a walk around the block. Anything that isn\'t this screen.'; $('tap').textContent = ''; $('passed').textContent = 'Back to the mountain'; Fx.rain(); tone(SND.win); }
$('passed').onclick = () => { if (rideOver) { $('surf').close(); Scene.play('cheer'); say('Wave\'s gone. We\'re still here.'); } else won(); }; $('leave').onclick = () => $('surf').close(); $('surf').addEventListener('close', () => Surf.stop());
$('sea').onpointerdown = () => { if (pref.motion && Surf.flip()) { tone([[300, 0, .4, 700]]); $('tap').textContent = plural(Surf.flips, 'flip'); } };
const put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
function ride() { if (!Surf.on) return; const s = Math.ceil(Surf.left); put($('clock'), `${Math.floor(s / 60)}:${pad(s % 60)}`); put($('breath'), Surf.inhale ? 'Breathe in' : 'Breathe out'); put($('tip'), TIPS[Math.min(TIPS.length - 1, Math.floor(Surf.t / 20))]); if (pref.motion) $('breath').style.transform = `scale(${(.84 + .2 * Surf.breath()).toFixed(3)})`; }

/* ---------- Tapping the climber ---------- */
const CHAT = ['Boredom isn\'t an emergency.', 'Stand up. That\'s half of it.', 'It takes ten seconds to close a tab.', 'You\'ve never finished and thought "great use of a night".', 'Drink some water and look at a tree.', 'December you is going to be so smug.', 'Text someone back. A real one.', 'I can see the summit from here. Sort of.'], LATE = ['Phone on the charger, other room. Go.', 'Nothing good is loading at this hour.', 'Fire\'s warm. Bed\'s warmer.'];
let ci = Math.floor(Math.random() * 8); const chat = () => { const h = new Date().getHours(), L = h >= 22 || h < 5 ? [...LATE, ...CHAT] : CHAT; say(L[ci++ % L.length]); };
$('mountain').onclick = e => { const r = scenePos(); if (Scene.hit(e.clientX - r.left, e.clientY - r.top)) { const a = ['dance', 'cheer', 'float', 'lift', 'drink', 'run']; Scene.play(a[ci % a.length]); chat(); if (!pref.motion) still(); } };
const ptr = { x: 0, y: 0, dx: -999, dy: -999 };
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; const r = $('dots').getBoundingClientRect(); ptr.dx = e.clientX - r.left; ptr.dy = e.clientY - r.top; }, { passive: true });

/* ---------- Time of day, and the one animation loop ---------- */
const dark = matchMedia('(prefers-color-scheme:dark)');
function phase() { const h = new Date().getHours(), th = root.dataset.theme, p = th === 'dark' || (th !== 'light' && dark.matches) ? 'night' : h < 5 || h >= 20 ? 'night' : h < 9 ? 'dawn' : h < 17 ? 'day' : 'dusk'; if (p === Scene.st.phase && ran) return; ran = true; Scene.set({ phase: p }); root.classList.toggle('night', p === 'night'); render(); } let ran = false;
function calm() { root.classList.toggle('calm', !pref.motion); Fx.on = pref.motion; }
function still() { const pose = (m, a) => { m.t = { cheer: .34, throw: 1.3, lift: 1.3, slip: 1, shower: .5, read: .3, sleep: .6, drink: 1.2, run: .15 }[a] ?? .3; }; pose(Scene.man, Scene.man.act); Scene.frame(0); for (const s of sprites) { pose(s.man, s.man.act); drawTile(s, 0); } drawDots(0); }
let last = 0, cx = 0, cy = 0, sec = 0;
function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; requestAnimationFrame(loop);
  if (Math.floor(t / 1000) !== sec) { sec = Math.floor(t / 1000); const k = key(new Date()); if (k !== today) { today = k; view = null; render(); } else if (early()) hero(sums()); if (sec % 30 === 0) phase(); }
  if (Surf.on) { Surf.frame(pref.motion ? dt : 0, Scene.st.phase); if (!pref.motion) Surf.idle?.(dt); ride(); Fx.frame(dt); return; }
  if (!pref.motion) return; if ($('surf').open) { Fx.frame(dt); return; }
  cx += (ptr.x - cx) * dt * 4; cy += (ptr.y - cy) * dt * 4; Scene.point(cx, cy); if (vis.mountain) Scene.frame(dt); for (const s of sprites) if (s.vis) drawTile(s, dt); if (vis.dots) drawDots(t / 1000); Fx.frame(dt);
}
if (pref.motion == null) pref.motion = !matchMedia('(prefers-reduced-motion:reduce)').matches;
Scene.init($('mountain')); Fx.init($('fx')); calm(); sync(); phase(); seen.observe($('mountain')); seen.observe($('dots'));
// Resizing a canvas wipes it, so resize only on a real change and repaint in the same frame.
let shape = ''; const repaint = () => { if (!pref.motion) return still(); Scene.frame(1e-4); for (const s of sprites) drawTile(s, 1e-4); drawDots(performance.now() / 1000); };
const ro = new ResizeObserver(() => { const n = [innerWidth, innerHeight, $('mountain').clientWidth, $('mountain').clientHeight, $('dots').clientWidth, $('tiles').clientWidth, $('tiles').clientHeight].join(); if (n === shape) return; shape = n; Scene.size(); fit(); if ($('surf').open) Surf.size(); repaint(); }); ro.observe(document.body); ro.observe($('mountain'));
new MutationObserver(phase).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); dark.addEventListener('change', phase);
document.fonts?.ready.then(() => { if (!pref.motion) still(); });
addEventListener('storage', e => { if (e.key === LS && !col) { S = { days: {}, cfg: {}, pend: {}, ...read(LS) }; render(); } });
const hot = window.claude?.hot; hot?.snapshot(() => ({ draft: $('list').open ? draft : null })); hot?.ready?.(d => { if (d?.draft?.length) openList(d.draft); });
requestAnimationFrame(loop); setTimeout(chat, 1800);
}
