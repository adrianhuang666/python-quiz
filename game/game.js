{
/* 贪吃蟒学 Python。关卡在 levels.json，原题在 bank.json，答案都由真实 Python 算好。 */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const rand = n => Math.floor(Math.random() * n);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
// 使用者在答题卡右上角添加和切换，游戏跟着用同一个人，各记各的
const who = read('pta-python-quiz-v1-people'), me = who?.list?.find(x => x.id === who.now);
const KEY = 'python-snake-game-v1' + (me?.id ? ':' + me.id : '');
const KW = /(#[^\n]*)|([fr]?"(?:\\.|[^"\\\n])*"|[fr]?'(?:\\.|[^'\\\n])*')|\b(False|None|True|and|as|assert|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|not|or|pass|raise|return|try|while|with)\b/g;
const gaps = s => s.replace(/⟦(\d+)⟧/g, '<b class="gap">$1</b>');
function code(s) {
  let out = '', i = 0;
  for (const m of s.matchAll(KW)) { out += esc(s.slice(i, m.index)) + `<i class="${m[1] ? 'r' : m[2] ? 's' : 'k'}">${esc(m[0])}</i>`; i = m.index + m[0].length; }
  return gaps(out + esc(s.slice(i)));
}
const rich = o => (o || []).map(x => typeof x === 'string' ? gaps(esc(x)).replace(/\n/g, '<br>')
  : x[0] === 'p' ? `<pre>${code(x[1])}</pre>`
  : x[0] === 't' ? `<table>${x[1].map((r, i) => `<tr>${r.map(c => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</table>`
  : `<code>${gaps(esc(x[1]))}</code>`).join('');

let A = [], B = [], byArea = {}, byId = {}, quizById = {};

/* ---------- 进度 ----------
   st[关] = 果子数 1–3；q[原题] = [对次数, 错次数, 最近一次对不对, 时间]；it[果子题] = [最近一次对不对, 时间]；len[章] = 最长蛇身 */
let S = { st: {}, q: {}, it: {}, len: {}, w: {}, mute: 0 };
const fix = o => ({ st: {}, q: {}, it: {}, len: {}, w: {}, mute: 0, ...(o || {}) });
function merge(o) {
  o = fix(o);
  for (const k of ['st', 'len', 'w']) for (const i in o[k]) S[k][i] = Math.max(S[k][i] || 0, +o[k][i] || 0);
  for (const i in o.q) if (Array.isArray(o.q[i]) && (o.q[i][3] || 0) > (S.q[i]?.[3] || 0)) S.q[i] = [...o.q[i]];
  for (const i in o.it) if (Array.isArray(o.it[i]) && (o.it[i][1] || 0) > (S.it[i]?.[1] || 0)) S.it[i] = [...o.it[i]];
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

/* ---------- 声音 ---------- */
let ac = null;
function beep(kind) {
  if (S.mute) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const N = { eat: [[520, 0], [780, .07]], no: [[190, 0], [140, .1]], tick: [[420, 0]], win: [[523, 0], [659, .1], [784, .2], [1046, .3]], hit: [[300, 0], [600, .05]] }[kind];
    for (const [f, t] of N) {
      const o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime + t;
      o.type = kind === 'no' ? 'sawtooth' : 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(kind === 'tick' ? .04 : .1, at); g.gain.exponentialRampToValueAtTime(.001, at + .14);
      o.connect(g).connect(ac.destination); o.start(at); o.stop(at + .15);
    }
  } catch {}
}

/* ---------- 图形 ---------- */
const HEAD = `<ellipse rx="25" ry="20" fill="#54301a"/><ellipse rx="22" ry="17" fill="#f6bd34"/><path d="M-20 -6Q-4 -17 9 -12Q0 -3 -20 -2ZM-20 6Q-4 17 9 12Q0 3 -20 2Z" fill="#54301a"/><circle cx="8" cy="-10" r="5.2" fill="#fff"/><circle cx="8" cy="10" r="5.2" fill="#fff"/><circle cx="10" cy="-10" r="2.7" fill="#10291d"/><circle cx="10" cy="10" r="2.7" fill="#10291d"/><path d="M22 0H33M33 0L39 -4M33 0L39 4" stroke="#dc2f55" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
const HEART = off => `<svg viewBox="0 0 24 24" class="${off ? 'off' : ''}"><path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 4-3 7-10 13z"/></svg>`;
const hearts = (n, all = 3) => `<div class="hearts" aria-label="还剩 ${n} 条命">${Array.from({ length: all }, (_, i) => HEART(i >= n)).join('')}</div>`;
const pips = n => `<span class="pips" aria-label="${n} 个果子">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
const PIC = {
  eat: '<circle cx="24" cy="27" r="15" fill="#dc2f55"/><path d="M24 13q1-8 9-8q0 8-9 8" fill="#0b7a4b"/><circle cx="18" cy="22" r="4" fill="#fff" opacity=".55"/>',
  tap: '<path d="M7 31q6-17 17-7t17-7" stroke="#54301a" stroke-width="15" stroke-linecap="round" fill="none"/><path d="M7 31q6-17 17-7t17-7" stroke="#f6bd34" stroke-width="10" stroke-linecap="round" fill="none"/><circle cx="24" cy="24" r="6" fill="#dc2f55"/>',
  walk: '<rect x="5" y="6" width="38" height="36" rx="7" fill="#e6f3d6"/><path d="M19 15h17M23 24h13M19 33h14" stroke="#0a5a94" stroke-width="4" stroke-linecap="round"/><path d="M11 13l5 3l-5 3z" fill="#dc2f55"/>',
  build: '<rect x="5" y="7" width="29" height="9" rx="4" fill="#f6bd34"/><rect x="13" y="20" width="29" height="9" rx="4" fill="#0a5a94"/><rect x="5" y="33" width="24" height="9" rx="4" fill="#dc2f55"/>',
  boss: '<ellipse cx="8" cy="18" rx="5" ry="6" fill="#54301a"/><ellipse cx="40" cy="18" rx="5" ry="6" fill="#54301a"/><path d="M6 22C6 9 14 4 24 4S42 9 42 22C42 31 34 33 31 41Q24 47 17 41C14 33 6 31 6 22Z" fill="#d6a86f"/><path d="M18 29Q24 25 30 29L29 40Q24 44 19 40Z" fill="#f1dcb8"/><ellipse cx="15.500" cy="22" rx="6" ry="5.500" fill="#54301a"/><ellipse cx="32.500" cy="22" rx="6" ry="5.500" fill="#54301a"/><circle cx="15.500" cy="22" r="2.500" fill="#fff"/><circle cx="32.500" cy="22" r="2.500" fill="#fff"/><ellipse cx="24" cy="37" rx="3.500" ry="2.500" fill="#10291d"/>',
};
const pic = k => `<svg class="pic" viewBox="0 0 48 48" aria-hidden="true">${PIC[k]}</svg>`;
const BACK = '<svg viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7l7 7"/></svg>';

/* ---------- 章与关 ---------- */
const KINDS = {
  eat: ['吃果子', a => `${a.eat.length} 道快题，吃熟了 ${a.eat.filter(i => S.it[i.id]?.[0]).length} 道`],
  tap: ['点蛇鳞', a => a.k === 'loop' ? '每次随机出 range，练不完' : '每次随机出切片，练不完'],
  walk: ['走代码', a => `${a.walk.length} 段程序，每次走 2 段`],
  build: ['拼程序', a => a.build.map(b => b.t).join('、')],
  boss: ['斗猫鼬', a => a.k === 'final' ? '模拟卷原题，答对 15 题过关' : `${byArea[a.k].length} 道原题，已拿下 ${won(a.k)} 道`],
};
const stagesOf = a => a.k === 'final' ? ['boss'] : ['eat', ...(['str', 'list', 'loop'].includes(a.k) ? ['tap'] : []), ...(a.walk.length ? ['walk'] : []), ...(a.build.length ? ['build'] : []), 'boss'];
const starOf = (a, s) => S.st[a.k + '/' + s] || 0;
const areaStar = a => { const L = stagesOf(a).map(s => starOf(a, s)); return L.some(x => !x) ? 0 : Math.max(1, Math.floor(L.reduce((x, y) => x + y, 0) / L.length)); };
const won = k => byArea[k].filter(q => S.q[q.id]?.[2]).length;
const badOnes = () => B.filter(q => S.q[q.id] && !S.q[q.id][2]);

let cleanup = null;
function view(id) { cleanup?.(); cleanup = null; closePop(); for (const v of ['map', 'area', 'stage']) $(v).hidden = v !== id; scrollTo(0, 0); }

/* ---------- 地图 ---------- */
function map() {
  if ($('map').hidden) view('map');
  const total = A.flatMap(a => stagesOf(a)).length, got = A.flatMap(a => stagesOf(a).filter(s => starOf(a, s))).length;
  const right = B.filter(q => S.q[q.id]?.[2]).length, bad = badOnes().length;
  $('stat').innerHTML = `<div><b>${got}<small> / ${total}</small></b>过关数</div><div><b>${right}<small> / ${B.length}</small></b>拿下的原题</div>` + (bad ? `<button data-do="fix"><b>${bad} 题</b>错题加餐</button>` : '<div><b>0 题</b>错题加餐</div>');
  $('mute').innerHTML = `<svg viewBox="0 0 24 24" width="24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.500h3.500L12 5.500v13L7.500 14.500H4z" fill="#fff"/>${S.mute ? '<path d="M16 9.500l5 5M21 9.500l-5 5"/>' : '<path d="M15.500 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>'}</svg>`;
  $('mute').setAttribute('aria-label', S.mute ? '打开声音' : '关闭声音');
  world();
}
function world() {
  const w = $('world').clientWidth || 360, cols = w < 540 ? 3 : w < 900 ? 4 : 6, rows = Math.ceil(A.length / cols), dx = w / cols, dy = 134, top = 52;
  const at = A.map((a, i) => { const r = Math.floor(i / cols), c = i % cols; return { x: dx * ((r % 2 ? cols - 1 - c : c) + .5), y: top + r * dy }; });
  let d = `M-30 ${top}`; const bend = Math.min(dx * .62, 150);
  for (let r = 0; r < rows; r++) { const e = at[Math.min(A.length, (r + 1) * cols) - 1], s = r % 2 ? -1 : 1; d += `L${e.x} ${e.y}`; if (r < rows - 1) d += `C${e.x + s * bend} ${e.y} ${e.x + s * bend} ${e.y + dy} ${e.x} ${e.y + dy}`; }
  const h = top + (rows - 1) * dy + 84, next = A.findIndex(a => !areaStar(a)), all = next < 0;
  const leaf = (x, y, s, r, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0C30 -46 104 -52 150 0C104 52 30 46 0 0Z" fill="${c}"/><path d="M4 0H142M34 0L56 -26M34 0L56 26M66 0L90 -29M66 0L90 29M98 0L118 -20M98 0L118 20" stroke="#094a33" stroke-opacity=".35" stroke-width="4" fill="none" stroke-linecap="round"/></g>`;
  let back = '';
  for (let r = 0; r < rows; r++) back += leaf(-24, top + r * dy + 74, 1.050, r % 2 ? 18 : -26, '#137a53') + leaf(w + 24, top + r * dy + 52, 1.150, r % 2 ? 160 : 204, '#0c5c40') + leaf(w * (r % 2 ? .3 : .56), top + r * dy + 92, .62, r % 2 ? 200 : -20, '#117350');
  $('world').innerHTML = `<svg viewBox="0 0 ${w} ${h}" height="${h}" aria-hidden="true">${back}<path id="way" d="${d}" fill="none" stroke="#073c2a" stroke-width="42" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#2a9a6c" stroke-width="3" stroke-dasharray="3 13" stroke-linecap="round"/><g id="snake"></g></svg>`
    + A.map((a, i) => { const n = areaStar(a); return `<button class="node${n ? ' done' : ''}${i === next ? ' now' : ''}" data-area="${a.k}" style="left:${at[i].x}px;top:${at[i].y}px"><span class="ball">${esc(a.sign)}</span><strong>${esc(a.name)}</strong>${pips(n)}</button>`; }).join('');
  // 蛇爬到第一个还没打通的章前面
  const way = $('way'), L = way.getTotalLength(), stop = at[all ? A.length - 1 : next]; let len = L;
  for (let s = 0; s <= L; s += 3) { const p = way.getPointAtLength(s); if (Math.hypot(p.x - stop.x, p.y - stop.y) < 4) { len = s; break; } }
  len = Math.max(26, all ? L : len - Math.min(54, dx * .47)); const P = [];
  for (let s = 0; s <= len; s += 6) P.push(way.getPointAtLength(s)); P.push(way.getPointAtLength(len));
  const body = 'M' + P.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L'); let spots = '';
  for (let s = 14, k = 0; s < len - 22; s += 27, k++) { const p = way.getPointAtLength(s), q = way.getPointAtLength(s + 1); spots += `<ellipse cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" rx="8.500" ry="${k % 2 ? 11 : 8}" fill="#54301a" transform="rotate(${(Math.atan2(q.y - p.y, q.x - p.x) * 57.3).toFixed(0)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})"/>`; }
  const e = P[P.length - 1], f = way.getPointAtLength(len - 3);
  $('snake').innerHTML = `<path d="${body}" fill="none" stroke="#54301a" stroke-width="37" stroke-linecap="round" stroke-linejoin="round"/><path d="${body}" fill="none" stroke="#f6bd34" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>${spots}<path d="${body}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="4" transform="translate(0 -9)" stroke-linecap="round"/><g transform="translate(${e.x} ${e.y}) rotate(${Math.atan2(e.y - f.y, e.x - f.x) * 57.3})">${HEAD}</g>`;
}
let lastW = 0;
const ro = new ResizeObserver(() => { const w = $('world').clientWidth; if (w && w !== lastW && A.length) { lastW = w; world(); } });

/* ---------- 章页 ---------- */
let cur = null;
const tipList = a => `<dl>${a.tips.map(([c, t]) => `<div><dt>${esc(c)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>`;
function area(k) {
  cur = A.find(a => a.k === k); view('area');
  const a = cur, n = byArea[k].length;
  $('area').innerHTML = `<div class="bar"><div class="wide"><button class="ico" data-do="map" aria-label="回地图">${BACK}</button><h2>${esc(a.name)}</h2></div></div>
    <div class="top"><p class="wide">${k === 'final' ? '两份文件里的模拟卷，判断、单选、填空混着来。5 条命，答对 15 题过关。' : `题库里有 <b>${n}</b> 道原题考这一章。从上往下玩，最后拿原题检验。`}</p></div>
    <div class="cols wide"><div class="stages">${stagesOf(a).map(s => `<button data-stage="${s}">${pic(s)}<strong>${KINDS[s][0]}</strong><span>${esc(KINDS[s][1](a))}</span>${pips(starOf(a, s))}</button>`).join('')}</div>
    ${a.tips.length ? `<section class="tips"><h3>速记</h3>${tipList(a)}</section>` : ''}</div>`;
}

/* ---------- 弹层 ---------- */
let popDone = null;
function pop(html, done) { popDone = done || null; $('pop').innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`; $('pop').querySelector('.btn')?.focus({ preventScroll: true }); }
function closePop() { $('pop').innerHTML = ''; popDone = null; }
const label = id => (id[0] === 'm' ? '模拟 ' : '练习 ') + id.slice(1);
const refs = r => r?.length ? `<div class="refs">题库同类题 ${r.map(i => byId[i] ? `<button data-ref="${i}">${label(i)}</button>` : `<span>${label(i)}${i[1] === '7' ? ' 编程' : ''}</span>`).join('')}</div>` : '';
function openRef(id) {
  const q = byId[id], back = $('pop').innerHTML, done = popDone;
  pop(`<div class="bar" style="display:contents"></div><div id="refq"></div><button class="btn alt" data-pop="back">返回</button>`);
  popDone = () => { if (back) { $('pop').innerHTML = back; popDone = done; } else closePop(); };
  askQ(q, $('refq'), () => {});
}

/* ---------- 关卡外壳 ---------- */
function shell(title, right, html) {
  $('stage').innerHTML = `<div class="bar"><div class="wide"><button class="ico" data-do="leave" aria-label="退出这一关">${BACK}</button><h2>${title}</h2><span id="hud">${right}</span>${cur?.tips.length ? '<button class="pill" data-do="tips">速记</button>' : ''}</div></div>${html}`;
}
const hud = h => { const e = $('hud'); if (e) e.innerHTML = h; };
let again = null;
function play(s) { again = () => play(s); view('stage'); ({ eat, tap, walk, build, boss: () => boss(cur) })[s](cur); }
function finish(kind, stars, title, sub, list = '') {
  cleanup?.(); cleanup = null;
  const k = cur && kind !== 'fix' ? cur.k + '/' + kind : null, first = k && stars && !S.st[k];
  if (k && stars) S.st[k] = Math.max(S.st[k] || 0, stars);
  save(); beep(stars ? 'win' : 'no'); scrollTo(0, 0);
  const L = cur && kind !== 'fix' ? stagesOf(cur) : [], nx = stars ? L.find((s, i) => i > L.indexOf(kind) && !starOf(cur, s)) || L.find(s => !starOf(cur, s)) : null;
  const na = stars && !nx && kind !== 'fix' ? A.find(a => !areaStar(a)) : null;
  $('stage').innerHTML = `<div class="bar"><div class="wide"><button class="ico" data-do="leave" aria-label="返回">${BACK}</button><h2>${kind === 'fix' ? '错题加餐' : KINDS[kind][0]}</h2></div></div>
    <div class="body"><div class="end"><h2>${title}</h2>${kind === 'fix' ? '' : pips(stars)}<p>${sub}</p></div>
    <div class="row">${nx ? `<button class="btn" data-stage="${nx}">下一关：${KINDS[nx][0]}</button>` : na ? `<button class="btn" data-area="${na.k}">去下一章：${esc(na.name)}</button>` : ''}<button class="btn ${nx || na ? 'alt' : ''}" data-do="again">再玩一次</button><button class="btn alt" data-do="${kind === 'fix' ? 'map' : 'leave'}">${kind === 'fix' ? '回地图' : '回本章'}</button></div>${list}</div>`;
}

/* ---------- 吃果子 ---------- */
const COL = ['#dc2f55', '#d9640a', '#7a3fc0', '#1468b8'], ABC = 'ABCD';
function eat(a) {
  const now = Date.now(), rank = i => { const r = S.it[i.id]; return !r ? 0 : r[0] ? 2 : 1; };
  const pick = shuffle(a.eat).sort((x, y) => rank(x) - rank(y)).slice(0, 8);
  let queue = shuffle(pick), item, opts, out, life = 3, done = 0, log = {}, streak = 0, best = 0;
  shell('吃果子', '', `<div class="body eat"><div id="q"></div><div class="legend" id="lg"></div><div class="strip" id="tip" role="status"></div><canvas id="board"></canvas><div class="pad">${[['left', 'M15 5l-8 7l8 7z'], ['up', 'M5 15l7-8l7 8z'], ['down', 'M5 9l7 8l7-8z'], ['right', 'M9 5l8 7l-8 7z']].map(([d, p]) => `<button data-dir="${d}" aria-label="${{ left: '左', up: '上', down: '下', right: '右' }[d]}"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></button>`).join('')}</div></div>`);
  const cv = $('board'), g = cv.getContext('2d');
  const face = it => `<p class="ask">${esc(it.q)}</p>${it.c ? `<div class="codebox"><pre>${code(it.c)}</pre></div>` : ''}`;
  const leg = o => ($('lg').style.gridTemplateColumns = o.every(x => x.length < 7) ? `repeat(${o.length},1fr)` : '', o).map((x, i) => `<div class="${out?.has(i) ? 'out' : ''}"><b style="background:${COL[i]}">${ABC[i]}</b><span>${esc(x)}</span></div>`).join('');
  // 棋盘大小按这一轮最长的题来定，中途不变
  let tall = 0; for (const it of queue) { $('q').innerHTML = face(it); $('lg').innerHTML = leg(it.o); tall = Math.max(tall, $('q').offsetHeight + $('lg').offsetHeight); }
  const W = cv.clientWidth, cols = W < 460 ? 11 : 15, cell = W / cols, rows = Math.max(6, Math.min(11, Math.floor((innerHeight - 62 - tall - 50 - 62 - 54) / cell)));
  const dpr = Math.min(3, devicePixelRatio || 1); cv.style.height = rows * cell + 'px'; cv.width = W * dpr; cv.height = rows * cell * dpr; g.setTransform(dpr * cell, 0, 0, dpr * cell, 0, 0);
  const D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const y0 = rows >> 1; let body = [4, 3, 2, 1].map(x => ({ x, y: y0 })), gone = { x: 0, y: y0 }, dir = 'right', turns = [], grow = 0, fruits = [], paused = true, t = 0, last = 0, ate = false, raf = 0, dead = false, cutAt = 0;
  const wrap = p => ({ x: (p.x + cols) % cols, y: (p.y + rows) % rows });
  function ask() {
    item = queue.shift(); opts = shuffle(item.o); out = new Set(); paused = true; turns = [];
    $('q').innerHTML = face(item); $('lg').innerHTML = leg(opts); hud(hearts(life)); fruits = [];
    opts.forEach((_, i) => {
      for (let n = 0; n < 400; n++) {
        const p = { x: rand(cols), y: rand(rows), i }, h = body[0], far = n < 250 ? 3 : 2;
        if (body.some(b => b.x === p.x && b.y === p.y) || Math.abs(p.x - h.x) + Math.abs(p.y - h.y) < far || (p.y === h.y && dir === 'right' && p.x > h.x && n < 200) || fruits.some(f => Math.abs(f.x - p.x) < 2 && Math.abs(f.y - p.y) < 2)) continue;
        fruits.push(p); break;
      }
      if (fruits.length <= i) for (let y = 0; y < rows && fruits.length <= i; y++) for (let x = 0; x < cols && fruits.length <= i; x++) if (!body.some(b => b.x === x && b.y === y) && !fruits.some(f => f.x === x && f.y === y)) fruits.push({ x, y, i });
    });
  }
  function steer(d) {
    if (dead || $('pop').innerHTML) return;
    const from = turns.length ? turns[turns.length - 1] : dir, opp = D[d][0] === -D[from][0] && D[d][1] === -D[from][1];
    if (paused) { paused = false; last = 0; if (opp) { const s = d === 'left' || d === 'right' ? 'up' : 'left'; turns = [s, d]; return; } }
    if (d !== from && !opp && turns.length < 3) turns.push(d);
  }
  function tick() {
    if (turns.length) dir = turns.shift();
    const h = wrap({ x: body[0].x + D[dir][0], y: body[0].y + D[dir][1] }), j = body.findIndex((b, i) => i && i < body.length - (grow ? 0 : 1) && b.x === h.x && b.y === h.y);
    if (j > 0) { const lost = body.length - j; body.length = j; grow = 0; cutAt = performance.now(); $('tip').innerHTML = `咬到自己，断了 ${lost} 节`; beep('no'); }
    gone = body[body.length - 1]; body.unshift(h); if (grow) { grow--; gone = body[body.length - 1]; } else body.pop();
    ate = false; best = Math.max(best, body.length);
  }
  function arrive() {
    ate = true; const f = fruits.find(f => f.x === body[0].x && f.y === body[0].y); if (!f) return;
    const ok = opts[f.i] === item.o[0]; log[item.id] ??= { it: item, ok }; S.it[item.id] = [ok && log[item.id].ok ? 1 : 0, Date.now()];
    const real = item.e ? `${item.o[0]} ${item.e}` : item.o[0];
    if (ok) {
      streak++; grow += 1 + Math.min(3, streak); done++; beep('eat'); save();
      $('tip').innerHTML = `<span><span class="y">对，${esc(real)}。</span>${esc(item.x)}</span>`;
      if (done >= pick.length || !queue.length) { paused = true; dead = true; setTimeout(end, 900); } else ask();
    } else {
      streak = 0; life--; paused = true; beep('no'); save(); hud(hearts(life)); queue.splice(Math.min(2, queue.length), 0, item);
      pop(`<h3 class="n">吃错了</h3><p>你吃的是 <code>${esc(opts[f.i])}</code>，正确答案是 <code><b>${esc(real)}</b></code></p>${item.c ? `<div class="codebox"><pre>${code(item.c)}</pre></div>` : ''}<p>${esc(item.x)}</p>${refs(item.r)}<button class="btn" data-pop="ok">${life ? '记住了，继续' : '看看这一局'}</button>`, () => { if (!life) { dead = true; end(); } else { $('tip').textContent = '这题过一会儿还会再来。滑动开始'; ask(); } });
    }
  }
  function end() {
    if (!cv.isConnected) return;
    const L = Object.values(log), bad = L.filter(l => !l.ok), old = S.len[a.k] || 0; S.len[a.k] = Math.max(old, best);
    finish('eat', life <= 0 ? 0 : life, life <= 0 ? '果子没吃完' : bad.length ? '吃饱了' : '一个都没吃错', `最长 ${best} 节${best > old && old ? '，破了纪录' : old ? `，纪录 ${Math.max(old, best)} 节` : ''}。答对 ${L.length - bad.length} / ${L.length} 题。`,
      bad.length ? `<div class="list"><h3>再看一眼吃错的</h3>${bad.map(({ it }) => `<div><p class="ask">${esc(it.q)}</p>${it.c ? `<pre>${code(it.c)}</pre>` : ''}<p>答案 <code><b>${esc(it.e ? it.o[0] + ' ' + it.e : it.o[0])}</b></code>。${esc(it.x)}</p>${refs(it.r)}</div>`).join('')}</div>` : '');
  }
  const lerp = (p, q, k) => { let x = q.x - p.x, y = q.y - p.y; if (x > 1) x = -1; if (x < -1) x = 1; if (y > 1) y = -1; if (y < -1) y = 1; return { x: p.x + x * k, y: p.y + y * k }; };
  function draw() {
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { g.fillStyle = (x + y) % 2 ? '#9ad879' : '#8ecf6c'; g.fillRect(x, y, 1.020, 1.020); }
    for (const f of fruits) {
      const x = f.x + .5, y = f.y + .54;
      g.fillStyle = 'rgb(20 70 30/.25)'; g.beginPath(); g.ellipse(x, y + .36, .34, .12, 0, 0, 7); g.fill();
      g.fillStyle = COL[f.i]; g.beginPath(); g.arc(x, y, .43, 0, 7); g.fill();
      g.fillStyle = '#0b7a4b'; g.beginPath(); g.ellipse(x + .13, y - .46, .2, .09, -.5, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = '700 .58px "JetBrains Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ABC[f.i], x, y + .04);
    }
    const k = Math.min(1, t), P = [lerp(body[1] || body[0], body[0], k), ...body.slice(1), lerp(gone, body[body.length - 1], k)];
    P.splice(P.length - 2, 1);
    const seg = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y; if (Math.abs(dx) > 1.500 || Math.abs(dy) > 1.500) { const sx = Math.abs(dx) > 1.500 ? -Math.sign(dx) : 0, sy = Math.abs(dy) > 1.500 ? -Math.sign(dy) : 0; g.moveTo(p.x + .5, p.y + .5); g.lineTo(p.x + .5 + sx, p.y + .5 + sy); g.moveTo(q.x + .5 - sx, q.y + .5 - sy); g.lineTo(q.x + .5, q.y + .5); } else { g.moveTo(p.x + .5, p.y + .5); g.lineTo(q.x + .5, q.y + .5); } };
    g.lineCap = g.lineJoin = 'round';
    for (const [w, c] of [[.84, '#54301a'], [.66, '#f6bd34']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 1; i < P.length; i++) seg(P[i - 1], P[i]); g.stroke(); }
    g.fillStyle = '#54301a'; body.slice(1, -1).forEach((b, i) => { g.beginPath(); g.ellipse(b.x + .5, b.y + .5, (i + body.length) % 2 ? .23 : .15, .19, 0, 0, 7); g.fill(); });
    const h = P[0], [ux, uy] = D[dir]; g.save(); g.translate(h.x + .5, h.y + .5); g.rotate(Math.atan2(uy, ux));
    if (!paused && Math.floor(performance.now() / 260) % 3 === 0) { g.strokeStyle = '#dc2f55'; g.lineWidth = .07; g.beginPath(); g.moveTo(.4, 0); g.lineTo(.68, 0); g.lineTo(.8, -.1); g.moveTo(.68, 0); g.lineTo(.8, .1); g.stroke(); }
    g.fillStyle = '#54301a'; g.beginPath(); g.ellipse(.04, 0, .54, .47, 0, 0, 7); g.fill(); g.fillStyle = '#f6bd34'; g.beginPath(); g.ellipse(.04, 0, .45, .38, 0, 0, 7); g.fill();
    for (const s of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(.16, .22 * s, .14, 0, 7); g.fill(); g.fillStyle = '#10291d'; g.beginPath(); g.arc(.21, .22 * s, .075, 0, 7); g.fill(); }
    g.restore();
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if ($('pop').firstChild) last = 0;
    else if (!paused) { const step = Math.max(150, 235 - done * 8); t += last ? Math.min(80, ts - last) / step : 0; last = ts; if (!ate && t >= .7) arrive(); if (t >= 1 && !paused) { t -= 1; tick(); } else if (t > 1) t = 1; }
    draw();
  }
  let sw = null;
  const down = e => { sw = [e.clientX, e.clientY]; e.preventDefault(); }, move = e => {
    if (!sw) return; const x = e.clientX - sw[0], y = e.clientY - sw[1]; if (Math.max(Math.abs(x), Math.abs(y)) < 20) return;
    steer(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up')); sw = [e.clientX, e.clientY];
  }, up = () => sw = null;
  cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  const pad = e => { const b = e.target.closest('[data-dir]'); if (b) { e.preventDefault(); steer(b.dataset.dir); } }; document.querySelector('.pad').addEventListener('pointerdown', pad);
  const key = e => { const d = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }[e.key]; if (d && !$('pop').innerHTML) { e.preventDefault(); steer(d); } else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.dataset?.dir) steer(document.activeElement.dataset.dir); };
  addEventListener('keydown', key);
  const blur = () => { if (document.hidden) paused = true; }; document.addEventListener('visibilitychange', blur);
  cleanup = () => { dead = true; cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('keydown', key); document.removeEventListener('visibilitychange', blur); };
  ask(); t = 1; ate = true; $('tip').textContent = '先看题。在草地上滑动，或按下面的方向键，去吃正确答案。'; raf = requestAnimationFrame(frame);
  window.__eat = { get s() { return { body, fruits, opts, item, dir, paused, cols, rows, dead }; }, steer };
}

/* ---------- 点蛇鳞 ---------- */
// 和 Python 的切片规则完全一致
function slice(n, a, b, c) {
  c ??= 1; const lo = c < 0 ? -1 : 0, hi = c < 0 ? n - 1 : n, f = (v, d) => v == null ? d : v < 0 ? Math.max(v + n, lo) : Math.min(v, hi);
  const s = f(a, c < 0 ? hi : lo), e = f(b, c < 0 ? lo : hi), r = [];
  for (let i = s; c > 0 ? i < e : i > e; i += c) r.push(i);
  return r;
}
const range = (a, b, c) => { const r = []; for (let i = a; c > 0 ? i < b : i > b; i += c) r.push(i); return r; };
function makeTap(k, n) {
  const R = (a, b) => a + rand(b - a + 1);
  if (k === 'loop') {
    const [a, b, c] = [() => [0, R(4, 9), 1], () => [R(1, 4), R(7, 11), 1], () => [R(0, 3), R(8, 12), R(2, 3)], () => [R(7, 11), R(0, 3), -1], () => [R(8, 11), R(0, 3), -R(2, 3)], () => rand(2) ? [R(6, 10), R(0, 3), 1] : [R(1, 4), R(6, 12), R(2, 4)]][n]();
    const txt = n === 0 ? `range(${b})` : c === 1 ? `range(${a}, ${b})` : `range(${a}, ${b}, ${c})`, want = range(a, b, c);
    const x = !want.length ? `从 ${a} 开始每次加 ${c}，方向和 ${b} 相反，一个都取不到。` : `从 ${a} 开始，每次${c > 0 ? '加' : '减'} ${Math.abs(c)}，到 ${b} 之前停下。${want.includes(b) ? '' : `${b} 自己取不到。`}一共 ${want.length} 次。`;
    return { txt: `for i in ${txt}`, q: '依次点出 i 会取到的数', cells: Array.from({ length: 13 }, (_, i) => String(i)), want, x };
  }
  const str = k === 'str', word = str ? ['snakebox', 'function', 'computer', 'keyboard', 'triangle', 'notebook'][rand(6)] : null, len = 8;
  const cells = str ? [...word] : shuffle(Array.from({ length: 30 }, (_, i) => i + 10)).slice(0, len).map(String);
  const [a, b, c] = [() => [R(1, 3), R(5, 7)], () => rand(2) ? [null, R(2, 5)] : [R(3, 6), null], () => rand(2) ? [-R(2, 5), null] : [null, -R(1, 4)], () => [R(0, 2), R(6, 8), 2], () => rand(2) ? [null, null, -1] : [null, null, -2], () => [() => [R(3, 5), 100], () => [R(5, 7), R(1, 3)], () => [R(5, 7), R(1, 3), -1], () => [-R(5, 7), -R(1, 3)]][rand(4)]()][n]();
  const want = slice(len, a, b, c), f = v => v == null ? '' : v, txt = `s[${f(a)}:${f(b)}${c == null ? '' : ':' + c}]`;
  const nn = v => v != null && v < 0 ? `${v} 就是下标 ${v + len}。` : '', st = c ?? 1;
  const x = nn(a) + nn(b) + (!want.length ? '起点在终点右边，步长又是正的，取不到任何元素，得到空的。' : `取下标 ${want.join('、')}` + (b != null && b < 100 && b !== len ? `，到下标 ${b < 0 ? b + len : b} 之前停下。` : b === 100 ? '。右边超出范围也不报错，取到末尾为止。' : st < 0 ? '，从后往前。' : b == null ? '，右边省略就取到末尾。' : '，正好到末尾。'));
  return { txt, pre: str ? `s = "${word}"` : `s = [${cells.join(', ')}]`, q: '按顺序点出会取到的几节', cells, want, x, idx: 1 };
}
function tap(a) {
  let n = 0, life = 3, show = true, p, sel, log = [];
  shell('点蛇鳞', hearts(3), '<div class="body" id="tb"></div>');
  const next = () => { p = makeTap(a.k, n); sel = []; show = n < 3; paint(); };
  function paint(mark) {
    const len = p.cells.length;
    $('tb').innerHTML = `<p class="ask">第 ${n + 1} / 6 题。${p.q}</p>${p.pre ? `<div class="codebox"><pre style="white-space:pre-wrap">${code(p.pre)}</pre></div>` : ''}<p class="big" style="margin-top:10px">${code(p.txt)}</p>
      <div class="scales${p.idx ? ' eight' : ''}">${p.cells.map((c, i) => `<div>${p.idx && show ? i : ''}<button data-cell="${i}" class="${sel.includes(i) ? 'on' : ''} ${mark && p.want.includes(i) ? 'want' : ''}" aria-pressed="${sel.includes(i)}">${esc(c)}${sel.includes(i) ? `<small>${sel.indexOf(i) + 1}</small>` : ''}</button>${p.idx && show ? i - len : ''}</div>`).join('')}</div>
      <div class="row"><button class="btn" data-tap="ok">${sel.length ? '选好了' : '一个都取不到'}</button><button class="btn alt" data-tap="clear"${sel.length ? '' : ' disabled'}>清空</button>${p.idx ? `<button class="btn alt" data-tap="idx">${show ? '藏起下标' : '显示下标'}</button>` : ''}</div>`;
  }
  $('tb').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cell) { const i = +b.dataset.cell; sel = sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i]; beep('tick'); paint(); }
    if (b.dataset.tap === 'clear') { sel = []; paint(); }
    if (b.dataset.tap === 'idx') { show = !show; paint(); }
    if (b.dataset.tap === 'ok') {
      const ok = sel.join() === p.want.join(), same = !ok && [...sel].sort().join() === [...p.want].sort().join(), ans = p.want.map(i => p.cells[i]);
      if (!ok) life--; log.push(ok); beep(ok ? 'eat' : 'no'); show = true; paint(!ok); hud(hearts(life));
      const val = p.idx ? (p.pre.includes('[') ? `[${ans.join(', ')}]` : `'${ans.join('')}'`) : ans.join(' ') || '（一次都不循环）';
      pop(`<h3 class="${ok ? 'y' : 'n'}">${ok ? '点对了' : same ? '选对了，顺序不对' : '不对'}</h3><p><code>${esc(p.idx ? p.txt : p.txt.slice(9))}</code> 得到 <code><b>${esc(val)}</b></code></p><p>${esc(p.x)}</p><button class="btn" data-pop="ok">继续</button>`, () => {
        n++; if (!life || n >= 6) finish('tap', life, life ? (life === 3 ? '全部点对' : '点完了') : '再练几条', `答对 ${log.filter(Boolean).length} / ${log.length} 题。每次的题都不一样，可以反复练。`); else next();
      });
    }
  };
  next(); window.__tap = { get want() { return p.want; } };
}

/* ---------- 走代码 ---------- */
function walk(a) {
  const pick = shuffle(a.walk).sort((x, y) => (S.w[x.id] || 0) - (S.w[y.id] || 0)).slice(0, 2);
  let n = 0, miss = 0, pr, i, mode, past, vars, out, timers = [], note, bad, auto;
  shell('走代码', '', '<div class="body walk" id="wb"></div>');
  const later = (f, ms) => timers.push(setTimeout(f, calm.matches ? Math.min(ms, 200) : ms));
  cleanup = () => timers.forEach(clearTimeout);
  const line = l => pr.c[l - 1].trim();
  function begin() {
    pr = pick[n]; i = 0; past = []; vars = []; out = ''; note = '从第 1 行开始。'; bad = false; hud(`第 ${n + 1} / ${pick.length} 段`);
    $('wb').innerHTML = `<p class="ask">${esc(pr.t)}</p><div class="say" id="say" role="status"></div><div class="lines" id="ln"><svg><path id="tr" fill="none" stroke="#54301a" stroke-width="11" stroke-linecap="round"/><path id="tr2" fill="none" stroke="#f6bd34" stroke-width="6" stroke-linecap="round"/><g id="hd"><g transform="scale(.46)">${HEAD}</g></g></svg>${pr.c.map((c, j) => `<button class="cl" data-l="${j + 1}"><small>${j + 1}</small><span>${code(c)}</span></button>`).join('')}<button class="fin" data-l="0">程序结束</button></div><div id="ch"></div><div class="mem" id="mem"></div><div class="outp" id="op"></div>`;
    arrive();
  }
  const yOf = l => { const b = $('ln').querySelector(`[data-l="${l}"]`); return b.offsetTop + b.offsetHeight / 2; };
  function paint() {
    const st = pr.s[i];
    $('ln').querySelectorAll('button').forEach(b => b.classList.toggle('cur', +b.dataset.l === st.l));
    $('ln').classList.toggle('pick', mode === 'go');
    $('hd').style.transform = `translate(19px,${yOf(st.l)}px)`;
    const P = [...past.slice(-3), st.l]; let d = '';
    P.forEach((l, j) => { const y = yOf(l); if (!j) d += `M19 ${y}`; else { const y1 = yOf(P[j - 1]), bend = Math.abs(l - P[j - 1]) > 1 || l < P[j - 1] ? 1 : 19; d += l === P[j - 1] ? '' : `C${bend} ${y1} ${bend} ${y} 19 ${y}`; } });
    $('tr').setAttribute('d', d); $('tr2').setAttribute('d', d);
    $('mem').innerHTML = vars.length ? '变量 ' + vars.map(([f, k, v, nw]) => `<span class="${nw ? 'new' : ''}">${f ? esc(f) + ' 里的 ' : ''}${esc(k)} = ${esc(v)}</span>`).join('') : '变量 还没有';
    $('op').textContent = out.replace(/\n$/, ''); $('say').innerHTML = note; $('say').classList.toggle('bad', !!bad);
  }
  function arrive() {   // 蛇头到了第 i 步
    const st = pr.s[i]; mode = '';
    if (st.ask) {
      mode = 'val'; note = `${note} 执行完第 ${st.l} 行，<b>${esc(st.ask[0])}</b> 变成什么？`; paint();
      $('ch').innerHTML = `<div class="choose">${shuffle(st.ask.slice(1)).map(v => `<button data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>`;
    } else { paint(); later(run, st.d ? 60 : 420); }
  }
  function run() {      // 执行这一行
    const st = pr.s[i], hold = st.c != null && !('f' in st) || st.f || st.e;
    if (!hold) apply(st);
    if (i === pr.s.length - 1) { apply(st); note = `${note} 程序结束。`; bad = false; paint(); return later(done, 900); }
    if (st.d) { mode = 'go'; if (!bad) note = `${note} <b>${st.e ? '注意，这一行会出错。' : ''}接下来执行哪一行？点它。</b>`; paint(); }
    else { paint(); later(() => { note = ''; step(); }, 480); }
  }
  function apply(st) { const old = Object.fromEntries(vars.map(v => [v[0] + '.' + v[1], v[2]])); vars = st.v.map(v => [...v, old[v[0] + '.' + v[1]] !== v[2]]); if (st.o) { out += st.o; st.o && beep('tick'); } }
  function step() { past.push(pr.s[i].l); i++; bad = false; arrive(); }
  function why(st, nx) {
    const L = line(st.l), to = nx ? `第 ${nx.l} 行` : '结束', c = st.c != null ? `<code>${esc(st.c)}</code>` : '';
    if (st.e) return `这一行抛出 ${esc(st.e)}，try 里剩下的跳过，去找对得上的 except。`;
    if (st.def) return 'def 只是把函数记下来，里面的代码要等调用时才执行。';
    if (st.f) return st.b ? `${c}，进入循环体。` : '已经取完了，离开循环。' + (pr.al && Object.values(pr.al).includes(nx?.l) && /else/.test(pr.c[nx.l - 2] || '') ? '没有被 break，所以执行 else。' : '');
    if (st.c != null) return `${c} 是 ${st.b ? 'True，进入它下面缩进的代码。' : /^while/.test(L) ? 'False，循环结束。' : 'False，跳过下面缩进的代码。'}`;
    if (/^except/.test(L)) return nx && nx.l === st.l + 1 ? '类型对得上，执行这一块。' : '类型对不上，看下一个 except。';
    if (L === 'break') return 'break 直接离开这一层循环，循环的 else 也不执行。';
    if (L === 'continue') return 'continue 跳过这一轮剩下的，回到循环开头。';
    if (/^return/.test(L) && nx && !('ret' in nx)) return `这一行里又调用了函数，要先等它算完，从${to}重新开始。`;
    if (/^return/.test(L)) return `return 立刻结束函数，带着 ${esc(nx?.ret ?? '')} 回到调用它的地方。`;
    if (nx && 'ret' in nx) return `函数做完，没有 return 就返回 ${esc(nx.ret)}，回到调用它的地方。`;
    if (nx && /^(for|while)/.test(line(nx.l)) && nx.l < st.l) return '循环体做完一轮，回到循环开头。';
    if (nx && /^def /.test(pr.c.slice(0, nx.l - 1).reverse().find(x => /^\S/.test(x)) || '') && /\(/.test(L)) return `调用函数，跳进函数里面，从${to}开始。`;
    const up = nx ? (pr.c[nx.l - 2] || '') : '', ind = up.match(/^ */)[0];
    if (up.trim() === 'finally:') return '不管有没有出错，都要执行 finally。';
    if (up.trim() === 'else:' && pr.c.slice(0, nx.l - 2).reverse().find(x => x.match(/^ */)[0] === ind)?.trim().startsWith('except')) return '没有出错，执行 else。';
    if (nx && nx.l > st.l + 1) return `这一块做完了，中间不成立的分支都跳过，来到${to}。`;
    return `来到${to}。`;
  }
  $('wb').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const st = pr.s[i];
    if (mode === 'val' && b.dataset.v != null) {
      if (b.dataset.v === st.ask[1]) { beep('eat'); mode = ''; $('ch').innerHTML = ''; note = `对，${esc(st.ask[0])} = ${esc(st.ask[1])}。`; bad = false; run(); }
      else { miss++; beep('no'); b.disabled = true; b.style.opacity = .4; note = `不是 ${esc(b.dataset.v)}。看看第 ${st.l} 行：<code>${esc(line(st.l))}</code>，把现在的变量值代进去。`; bad = true; paint(); }
    } else if (mode === 'go' && b.dataset.l != null) {
      const l = +b.dataset.l, nx = pr.s[i + 1], ok = l === st.n || pr.al[l] === st.n;
      if (ok) { mode = ''; beep('tick'); const hold = st.c != null && !st.f || st.f || st.e; if (hold) apply(st); note = why(st, nx); bad = false; $('ln').querySelectorAll('.no').forEach(x => x.classList.remove('no')); step(); }
      else { miss++; beep('no'); b.classList.add('no'); note = `不是这一行。${why(st, nx)}`; bad = true; paint(); }
    }
  };
  function done() {
    S.w[pr.id] = (S.w[pr.id] || 0) + 1; save();
    pop(`<h3 class="y">走完了</h3><p>完整输出</p><div class="outp">${esc(pr.out.replace(/\n$/, ''))}</div>${refs(pr.r)}<button class="btn" data-pop="ok">${n + 1 < pick.length ? '走下一段' : '结算'}</button>`, () => {
      n++; if (n < pick.length) begin(); else finish('walk', miss < 2 ? 3 : miss < 5 ? 2 : 1, miss ? '两段都走通了' : '一步都没走错', miss ? `点错 ${miss} 次。考试读程序题，就照这样一行一行走。` : '考试读程序题，就照这样一行一行走。');
    });
  }
  begin(); window.__walk = { get s() { return { st: pr.s[i], mode }; } };
}

/* ---------- 拼程序 ---------- */
function build(a) {
  let n = 0, miss = 0, p, pool, slot, need, mark;
  shell('拼程序', '', '<div class="body" id="bb"></div>');
  function begin() {
    p = a.build[n]; const L = p.w[0].split('\n'); need = L.length; mark = null;
    pool = shuffle([...L, ...p.bad.map(b => b[0])]).map((t, i) => ({ t, i })); slot = Array(need).fill(null);
    hud(`第 ${n + 1} / ${a.build.length} 个`); paint();
  }
  function paint() {
    const used = new Set(slot.filter(x => x != null)), left = pool.filter(x => !used.has(x.i));
    $('bb').innerHTML = `<p class="ask">${esc(p.t)}</p><p>${esc(p.q)}</p>${p.io[0][0] || p.io[0][1] ? `<div class="io"><div>输入<pre>${esc(p.io[0][0]) || '（没有）'}</pre></div><div>输出<pre>${esc(p.io[0][1])}</pre></div></div>` : ''}
      <div class="slots">${p.g.map(t => `<button disabled>${code(t)}</button>`).join('')}${slot.map((s, i) => s == null ? (i === slot.indexOf(null) || slot.slice(i).some(x => x != null) ? `<div>第 ${p.g.length + i + 1} 行${i === slot.indexOf(null) ? `，还要放 ${slot.filter(x => x == null).length} 行` : ''}</div>` : '') : `<button data-slot="${i}" class="${mark ? mark[i] || '' : ''}">${code(pool[s].t)}</button>`).join('')}</div>
      ${mark?.say ? `<p style="margin-top:10px;color:var(--fruit);font-weight:600" role="status">${mark.say}</p>` : ''}
      ${left.length && slot.includes(null) ? `<div class="pool">${left.map(x => `<button data-pick="${x.i}">${code(x.t)}</button>`).join('')}</div>` : ''}
      <div class="row">${slot.includes(null) ? '' : '<button class="btn" data-b="run">运行</button>'}<button class="btn alt" data-b="clear"${used.size ? '' : ' disabled'}>全部拿下来</button></div>
      <p style="margin-top:12px;font-size:14.5px;color:var(--soft)">点下面的行放进空位，点已放好的行可以拿下来。${p.bad.length ? `混进了 ${p.bad.length} 行错的，用不上。` : ''}</p>`;
  }
  $('bb').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pick) { slot[slot.indexOf(null)] = +b.dataset.pick; mark = null; beep('tick'); paint(); }
    if (b.dataset.slot) { slot[+b.dataset.slot] = null; mark = null; paint(); }
    if (b.dataset.b === 'clear') { slot.fill(null); mark = null; paint(); }
    if (b.dataset.b === 'run') {
      const me = slot.map(s => pool[s].t);
      if (p.w.includes(me.join('\n'))) {
        beep('win'); pop(`<h3 class="y">运行通过</h3><div class="codebox"><pre>${code([...p.g, ...me].join('\n'))}</pre></div><p>${p.r.some(r => r[1] === '7') ? '编程题考的就是这一段。想自己从头敲一遍，去答题卡里写。' : ''}</p>${refs(p.r)}<button class="btn" data-pop="ok">${n + 1 < a.build.length ? '拼下一个' : '结算'}</button>`, () => {
          n++; if (n < a.build.length) begin(); else finish('build', miss < 1 ? 3 : miss < 4 ? 2 : 1, miss ? '全部拼好了' : '一次就拼对', miss ? `一共试错 ${miss} 次。` : '去答题卡里把这几道编程题自己写一遍，效果最好。');
        });
      } else {
        miss++; beep('no'); let good = -1; for (const w of p.w) { const L = w.split('\n'); let k = 0; while (L[k] === me[k]) k++; good = Math.max(good, k); }
        const wrong = me.map((t, i) => [i, p.bad.find(x => x[0] === t)]).find(x => x[1]);
        mark = me.map((t, i) => i < good ? 'good' : ''); const at = wrong && wrong[0] <= good ? wrong[0] : good; mark[at] = 'err';
        mark.say = wrong && at === wrong[0] ? esc(wrong[1][1]) : `前 ${p.g.length + good} 行没问题，第 ${p.g.length + good + 1} 行不该是这一句。`; if (!good && !p.g.length && !(wrong && at === wrong[0])) mark.say = '第 1 行就不对，想想程序最先要做什么。';
        paint();
      }
    }
  };
  begin(); window.__build = { get s() { return { want: p.w[0].split('\n'), pool, slot }; } };
}

/* ---------- 原题 ---------- */
const trim = s => String(s ?? '').replace(/[\s\u00a0\u3000]+/g, ' ').trim();
const loose = s => trim(String(s ?? '').replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/。/g, '.')).replace(/ ?([^\w\s\u4e00-\u9fff]) ?/g, '$1');
const hit = (v, ways) => !!trim(v) && ways.some(w => loose(w) === loose(v));
function marks(q, a) {
  const m = q.a.map((w, i) => hit(a[i], w));
  for (const g of q.any || []) { const alt = g.map((gi, j) => hit(a[gi], q.a[g[(j + 1) % g.length]])); if (alt.filter(Boolean).length > g.filter(gi => m[gi]).length) g.forEach((gi, j) => m[gi] = alt[j]); }
  return m;
}
function askQ(q, el, done) {
  const k = q.id[1], O = k === '1' ? [['T', '对'], ['F', '错']] : k === '2' ? q.o.map((o, i) => [ABC[i], rich(o)]) : null;
  el.innerHTML = `<div class="qno"><b>${label(q.id)}</b><span>${{ 1: '判断', 2: '单选', 4: '填空' }[k]}</span><span>${q.s} 分</span></div><div class="qt">${rich(q.q)}</div>`
    + (O ? `<div class="opts${k === '1' ? ' tf' : ''}">${O.map(([v, t]) => `<button class="opt" data-o="${v}"><b>${v}</b><span>${t}</span></button>`).join('')}</div>`
      : `<form>${q.a.map((_, i) => `<label class="blank"><span>${q.a.length > 1 ? `第 ${i + 1} 空` : '答案'}</span><input id="fill-${i}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`).join('')}<div class="row"><button class="btn" type="submit">提交</button></div></form>`) + '<div class="after"></div>';
  const judge = (ok, me) => {
    const r = S.q[q.id] ||= [0, 0, 0, 0]; r[ok ? 0 : 1]++; r[2] = ok ? 1 : 0; r[3] = Date.now(); save(); beep(ok ? 'hit' : 'no');
    const ans = O ? (k === '1' ? (q.a === 'T' ? '对' : '错') : q.a) : q.a.map(w => w[0]).join('；');
    el.querySelector('.after').innerHTML = `<h3 style="margin-top:16px;font-size:24px;color:var(${ok ? '--ok' : '--fruit'})" role="status">${ok ? '答对了' : '答错了'}</h3>${ok && O ? '' : `<p>正确答案 <code><b>${esc(ans)}</b></code></p>`}<p class="exp">${rich(q.x)}</p>`;
    done(ok, el.querySelector('.after'));
  };
  let over = false;
  el.onclick = e => { const b = e.target.closest('[data-o]'); if (!b || over) return; over = true; el.querySelectorAll('.opt').forEach(x => { x.disabled = true; if (x.dataset.o === q.a) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); }); judge(b.dataset.o === q.a); };
  el.querySelector('form')?.addEventListener('submit', e => { e.preventDefault(); if (over) return; const a = q.a.map((_, i) => el.querySelector('#fill-' + i).value); if (!a.some(x => x.trim())) return el.querySelector('input').focus(); over = true; el.querySelectorAll('input').forEach(x => x.disabled = true); el.querySelector('form .row').hidden = true; judge(marks(q, a).every(Boolean)); });
}

/* ---------- 斗猫鼬 ---------- */
const ARENA = `<svg viewBox="0 0 360 118"><g id="me"><path d="M-8 104C34 112 66 104 64 84S40 58 60 42S96 40 108 40" fill="none" stroke="#54301a" stroke-width="27" stroke-linecap="round"/><path d="M-8 104C34 112 66 104 64 84S40 58 60 42S96 40 108 40" fill="none" stroke="#f6bd34" stroke-width="20" stroke-linecap="round"/><path d="M12 106h.1M46 100h.1M62 78h.1M54 54h.1M76 41h.1" stroke="#54301a" stroke-width="11" stroke-linecap="round"/><g transform="translate(116 40) scale(.92)">${HEAD}</g></g>
<g id="foe"><path d="M300 114C336 116 350 96 344 62" fill="none" stroke="#c4935c" stroke-width="9" stroke-linecap="round"/><path d="M345 70L343 56" stroke="#54301a" stroke-width="9" stroke-linecap="round"/><path d="M255 118C250 94 261 74 281 74S312 94 307 118Z" fill="#c4935c"/><path d="M267 118C264 98 270 84 281 84S298 98 295 118Z" fill="#f1dcb8"/><ellipse cx="254" cy="33" rx="7" ry="8" fill="#54301a"/><ellipse cx="308" cy="33" rx="7" ry="8" fill="#54301a"/><path d="M252 40C252 20 266 12 281 12S310 20 310 40C310 55 297 58 293 70Q281 82 269 70C265 58 252 55 252 40Z" fill="#d6a86f"/><path d="M272 50Q281 44 290 50Q290 66 288 70Q281 76 274 70Q272 66 272 50Z" fill="#f1dcb8"/><ellipse cx="267" cy="39" rx="9.500" ry="8.500" fill="#54301a" transform="rotate(-18 267 39)"/><ellipse cx="295" cy="39" rx="9.500" ry="8.500" fill="#54301a" transform="rotate(18 295 39)"/><circle cx="267" cy="39" r="4.600" fill="#fff"/><circle cx="295" cy="39" r="4.600" fill="#fff"/><circle cx="265.500" cy="40" r="2.500" fill="#10291d"/><circle cx="293.500" cy="40" r="2.500" fill="#10291d"/><path d="M258 27L273 31M304 27L289 31" stroke="#54301a" stroke-width="3" stroke-linecap="round"/><ellipse cx="281" cy="64" rx="5" ry="3.600" fill="#10291d"/><path d="M275 71Q281 75 287 71" stroke="#10291d" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M259 88Q256 106 270 108M303 88Q306 106 292 108" stroke="#a87843" stroke-width="8" fill="none" stroke-linecap="round"/></g></svg>`;
function boss(a, fixing) {
  const fin = a?.k === 'final', rank = q => { const r = S.q[q.id]; return !r ? 1 : r[2] ? 2 : 0; };
  const src = fixing ? badOnes() : byArea[a.k]; if (!src.length) return leave();
  let queue = shuffle(src).sort((x, y) => rank(x) - rank(y));
  if (!fixing) { const seen = queue.filter(q => rank(q) === 0).slice(0, fin ? 4 : 2), rest = queue.filter(q => !seen.includes(q)).sort((x, y) => (rank(x) || 3) - (rank(y) || 3)); queue = [...shuffle([...seen, ...rest.slice(0, fin ? 11 : 5)]), ...rest.slice(fin ? 11 : 5)]; }
  const HP = fixing ? Math.min(10, src.length) : fin ? 15 : 6, LIFE = fin ? 5 : 3; let hp = HP, life = LIFE, n = 0, bad = [];
  shell(fixing ? '错题加餐' : '斗猫鼬', fixing ? '' : hearts(life, LIFE), `<div class="body"><div class="arena" id="ar">${ARENA}<div class="hp" aria-hidden="true"><i id="hp" style="width:100%"></i></div></div><div id="qq"></div></div>`);
  function next() {
    const q = queue[n++]; if (!q) return end(); $('ar').className = 'arena'; if (n > 1) scrollTo(0, 0);
    askQ(q, $('qq'), (ok, el) => {
      if (ok) hp--; else { bad.push(q); if (!fixing) life--; else if (queue.length - n < hp) queue.push(q); }
      $('hp').style.width = hp / HP * 100 + '%'; $('ar').classList.add(ok ? 'hit' : 'ouch'); if (!fixing) hud(hearts(life, LIFE));
      const over = hp <= 0 || !fixing && life <= 0;
      const b = document.createElement('button'); b.className = 'btn'; b.style.cssText = 'width:100%;margin-top:14px'; b.textContent = over ? '看结果' : ok ? `继续，还差 ${hp} 题` : '记住了，下一题'; b.onclick = () => over ? end() : next(); el.append(b);
      b.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
    });
    window.__boss = { q };
  }
  function end() {
    const win = hp <= 0, uniq = [...new Set(bad)], list = uniq.length ? `<div class="list"><h3>这次答错的</h3>${uniq.map(q => `<div><div class="refs" style="margin:0"><button data-ref="${q.id}">再做一次 ${label(q.id)}</button></div><div class="qt">${rich(q.q)}</div></div>`).join('')}</div>` : '';
    if (fixing) finish('fix', 3, win ? '加餐吃完了' : '先吃到这里', `错题还剩 ${badOnes().length} 道。`, list);
    else finish('boss', win ? (fin ? (life >= 5 ? 3 : life >= 3 ? 2 : 1) : life) : 0, win ? '猫鼬跑了' : '被猫鼬赶回来了', win ? `用 ${HP} 道原题过关，答错 ${uniq.length} 道。` : `还差 ${hp} 题。答错的已经记进错题，看完解析再来。`, list);
  }
  next();
}

/* ---------- 操作 ---------- */
function leave() { if (cur) area(cur.k); else map(); if (!cur) view('map'), map(); }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.pop) { if (d.pop === 'back') return popDone?.(); const f = popDone; closePop(); f?.(); return; }
  if (d.ref) return openRef(d.ref);
  if (d.area) return area(d.area);
  if (d.stage) return play(d.stage);
  if (b.id === 'mute') { S.mute = S.mute ? 0 : 1; save(); map(); beep('eat'); return; }
  if (d.do === 'map') { cur = null; view('map'); map(); }
  if (d.do === 'leave') leave();
  if (d.do === 'again') again();
  if (d.do === 'fix') { cur = null; again = () => { if (badOnes().length) { view('stage'); boss(null, true); } else { view('map'); map(); } }; again(); }
  if (d.do === 'tips') pop(`<h3>${esc(cur.name)}速记</h3><div class="tips" style="padding:6px 0 0">${tipList(cur)}</div><button class="btn" data-pop="ok">回到游戏</button>`);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('pop').innerHTML) $('pop').querySelector('[data-pop]')?.click(); });

/* ---------- 启动 ---------- */
async function start() {
  const old = read(KEY); merge(old); S.mute = old?.mute || 0;
  try { const get = async f => { const r = await fetch(f); if (!r.ok) throw 0; return r.json(); }; [A, B] = await Promise.all([get('levels.json'), get('bank.json')]); }
  catch { $('foot').textContent = '关卡没有加载出来，检查网络后刷新页面。'; return; }
  for (const a of A) byArea[a.k] = B.filter(q => a.k === 'final' ? q.id[0] === 'm' : q.g === a.k); for (const q of B) byId[q.id] = q;
  $('foot').innerHTML = `整份题库和编程题在 <a href="../">Python 刷题答题卡</a> 里。进度存在这个浏览器里。${who?.list?.length > 1 && me ? `现在的使用者是 ${esc(me.name)}，换人请到答题卡右上角。` : '几个人共用一台电脑时，先到答题卡右上角添加使用者，游戏进度也会分开。'}`;
  map(); lastW = $('world').clientWidth; ro.observe($('world'));
}
start();
}
