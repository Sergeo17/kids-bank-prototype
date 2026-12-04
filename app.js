import * as E from './engine.js?v=2';
const { fmt, fmtSigned, fmtDay, fmtDayShort, fmtDayLong, fmtPct } = E;

const KEY = 'piggy-bank-demo-v1';
const KEY_OLD = 'bank-of-oink-demo-v1';
const BRAND = 'Piggy Bank';
const THEME_KEY = 'piggy-bank-theme-v1';
const realToday = () => { const n = new Date(); return E.fromYMD(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const freshState = () => E.seed(realToday());
function load() {
  try {
    for (const k of [KEY, KEY_OLD]) {
      const raw = localStorage.getItem(k);
      if (raw) { const s = E.migrate(JSON.parse(raw)); if (s && s.kids) return s; }
    }
  } catch (e) {}
  return freshState();
}
let S = load();
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
persist();

const ui = { screen: 'home', kid: null, tab: 'home', parent: null, ptab: 'overview', stmt: null, pin: '', pinErr: '', more: {}, pMoney: { kid: 'cora', action: 'deposit' }, projMode: 'save', weeklySave: null };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kidList = () => S.kidOrder.map(k => S.kids[k]);
const sister = kid => S.kids[E.siblingOf(S, kid)];
const bucketWord = t => ({ spend: 'Spend', save: 'Save', give: 'Give', gift: 'Gift' }[t.bucket] || '');
const matchLabel = () => { const b = S.settings.matchBps || 0; return b === 0 ? 'off' : b === 5000 ? '0.5×' : b === 20000 ? '2×' : (b / 10000).toString().replace(/\.0$/, '') + '×'; };
const bal = (k, b) => E.balance(S, k, b);
const avatar = (k, cls = '') => `<span class="avatar ${cls}" style="--c:${k.color}" aria-hidden="true">${k.emoji}</span>`;
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const dayWord = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days';


function themePref() { try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) { return 'auto'; } }
function systemDark() { return matchMedia('(prefers-color-scheme: dark)').matches; }
function resolvedTheme() { const p = themePref(); return p === 'dark' || (p !== 'light' && systemDark()) ? 'dark' : 'light'; }
function applyTheme() {
  const p = themePref(), r = resolvedTheme();
  document.documentElement.setAttribute('data-theme', p);
  document.documentElement.setAttribute('data-resolved', r);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = r === 'dark' ? '#241c20' : '#ffb3c1';
  const bar = document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]'); if (bar) bar.content = r === 'dark' ? 'black-translucent' : 'default';
  const fab = document.getElementById('theme-fab');
  if (fab) { fab.textContent = r === 'dark' ? '🌙 Dark' : '☀️ Light'; fab.setAttribute('aria-label', 'Color theme, now ' + (p === 'auto' ? 'auto' : r)); }
}
applyTheme();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themePref() === 'auto') applyTheme(); }); } catch (e) {}

function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(toast._t); toast._t = setTimeout(() => t.className = 'toast', 2800); }

// ---------- small components ----------
function keypad() {
  const dots = [0, 1, 2, 3].map(i => `<i class="dot ${i < ui.pin.length ? 'on' : ''}"></i>`).join('');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', '0', 'b'].map(k => k === 'x' ? '<span></span>' : k === 'b' ? '<button class="key key-alt" data-act="key" data-v="back" aria-label="Delete">⌫</button>' : `<button class="key" data-act="key" data-v="${k}">${k}</button>`).join('');
  return `<div class="dots ${ui.pinErr ? 'shake' : ''}">${dots}</div><p class="pin-err">${esc(ui.pinErr) || '&nbsp;'}</p><div class="keypad">${keys}</div>`;
}
function txRow(t, who) {
  return `<li class="tx"><span class="tx-ic">${t.emoji || '💰'}</span><div class="tx-m"><b>${esc(t.label)}</b><small>${fmtDay(t.day)}${who ? ' · ' + esc(who(t)) : ''}${t.note ? ' · ' + esc(t.note) : ''}</small></div><span class="amt ${t.cents < 0 ? 'neg' : 'pos'}">${fmtSigned(t.cents)}</span></li>`;
}
function txList(list, key, who) {
  const lim = ui.more[key] ? 60 : 8; const items = list.slice(0, lim).map(t => txRow(t, who)).join('');
  return `<ul class="txs">${items || '<li class="empty">Nothing yet</li>'}</ul>${list.length > lim ? `<button class="link" data-act="more" data-k="${key}">Show more</button>` : ''}`;
}
const kidTxs = (kid, bucket) => S.txs.filter(t => t.kid === kid && (!bucket || t.bucket === bucket)).sort((a, b) => b.day - a.day || b.id - a.id);
function teaserBlock(kid, big) {
  const earned = E.interestEarned(S, kid, 'save'), cap = S.settings.teaserCapCents, pct = Math.min(100, Math.floor(earned * 100 / Math.max(1, cap)));
  const act = E.teaserActive(S, kid);
  return `<div class="teaser ${big ? 'big' : ''}"><div class="teaser-top"><b>⭐ Bonus interest</b><span>${fmt(earned)} of ${fmt(cap)}</span></div><div class="bar"><i style="width:${Math.max(pct, earned > 0 ? 3 : 0)}%"></i></div><small>${act ? `Save pays <b>${fmtPct(S.settings.saveTeaserBps)} every month</b> until you've earned ${fmt(cap)} in interest. Then it becomes ${fmtPct(S.settings.saveAfterBps)} a month.` : `🎉 You earned the full ${fmt(cap)}! Save now pays <b>${fmtPct(S.settings.saveAfterBps)} a month</b>.`}</small></div>`;
}
const lastPayday = kid => { const it = S.txs.filter(t => t.kid === kid && t.cat === 'interest'); if (!it.length) return null; const d = Math.max(...it.map(t => t.day)); return { day: d, cents: it.filter(t => t.day === d).reduce((a, t) => a + t.cents, 0) }; };
const estNext = kid => E.spendInterestFor(S, bal(kid, 'spend')) + E.saveInterestFor(S, kid, bal(kid, 'save'));


// ---------- SVG charts (no library) ----------
const svg = (w, h, inner, label) => `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label || '')}">${inner}</svg>`;
const fmtAxis = c => '$' + Math.round(c / 100).toLocaleString('en-US');
function niceMax(max, want) {
  const steps = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  for (const st of steps) { const n = Math.ceil(max / st); if (n >= 2 && n <= want) return { ymax: Math.max(st, n * st), step: st }; }
  const st = steps.find(v => v * 4 >= max) || steps[steps.length - 1];
  return { ymax: Math.max(st, Math.ceil(max / st) * st), step: st };
}
function balanceChart(points) {
  if (!points || points.length < 2) return '<p class="empty">Not enough history yet</p>';
  const w = 320, h = 190, L = 42, R = 10, T = 16, B = 28, iw = w - L - R, ih = h - T - B;
  const { ymax, step } = niceMax(Math.max(...points.map(p => p.total), 1), 5);
  const x = i => L + iw * i / (points.length - 1);
  const y = v => T + ih - ih * v / ymax;
  const ticks = []; for (let v = 0; v <= ymax; v += step) ticks.push(v);
  const grid = ticks.map(v => `<line x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmtAxis(v)}</text>`).join('');
  const area = (top, bot) => {
    const t = points.map((p, i) => `${x(i).toFixed(1)},${y(top(p)).toFixed(1)}`).join(' L ');
    const b = points.map((p, i) => `${x(i).toFixed(1)},${y(bot(p)).toFixed(1)}`).reverse().join(' L ');
    return `M ${t} L ${b} Z`;
  };
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.total).toFixed(1)}`).join(' ');
  const labs = [0, points.length - 1].map((i, k) => `<text x="${x(i)}" y="${h - 6}" text-anchor="${k ? 'end' : 'start'}">${E.fmtDayShort(points[i].day)}</text>`).join('');
  return svg(w, h, `${grid}<path d="${area(p => p.save, () => 0)}" fill="var(--save)" fill-opacity="0.5"/><path d="${area(p => p.total, p => p.save)}" fill="var(--spend)" fill-opacity="0.55"/><polyline points="${line}" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>${labs}`, 'Spend and Save over time')
    + `<ul class="legend"><li><i style="background:var(--spend)"></i>💸 Spend</li><li><i style="background:var(--save)"></i>🐷 Save <small style="font-weight:600;color:var(--muted)">(stacked, so the top line is all your money)</small></li></ul>`;
}
function donutChart(src) {
  const parts = src.parts, total = src.totalIn;
  if (total <= 0) return '<p class="empty">No money in yet</p>';
  const cx = 80, cy = 80, r = 56, sw = 24;
  let a = -Math.PI / 2, slices = [];
  const vis = parts.filter(p => p.cents > 0);
  if (vis.length === 1) slices.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${vis[0].color}" stroke-width="${sw}"/>`);
  else for (const p of vis) {
    const da = p.cents / total * Math.PI * 2, a2 = a + da;
    const x1 = cx + r * Math.cos(a), y1 = cy + r * Math.sin(a), x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
    slices.push(`<path d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${da > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}" fill="none" stroke="${p.color}" stroke-width="${sw}"/>`);
    a = a2;
  }
  const legend = `<ul class="legend">${parts.map(p => `<li><i style="background:${p.color}"></i>${p.emoji} ${esc(p.label)}<span>${fmt(p.cents)}</span></li>`).join('')}</ul>`;
  return `<div class="donut-wrap">${svg(160, 160, slices.join('') + `<text x="${cx}" y="${cy - 6}" text-anchor="middle" fill="var(--muted)" font-size="12">In all</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="var(--ink)" font-size="15" font-weight="900">${fmt(total)}</text>`, 'Where money came from')}${legend}</div>`;
}
function interestBars(rows) {
  if (!rows.length || !rows.some(r => r.cents)) return '<p class="empty">No interest yet — it shows up on the 1st of the month!</p>';
  const w = 320, h = 190, L = 42, R = 10, T = 18, B = 28, iw = w - L - R, ih = h - T - B;
  const { ymax, step } = niceMax(Math.max(...rows.map(r => r.cents), 1), 5);
  const y = v => T + ih - ih * v / ymax;
  const n = rows.length, gap = 8, bw = Math.min(40, (iw - gap * (n + 1)) / n);
  const off = L + (iw - (bw + gap) * n + gap) / 2;
  const ticks = []; for (let v = 0; v <= ymax; v += step) ticks.push(v);
  const grid = ticks.map(v => `<line x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmtAxis(v)}</text>`).join('');
  const bars = rows.map((r, i) => {
    const x = off + i * (bw + gap), bh = r.cents ? Math.max(4, ih * r.cents / ymax) : 0, yy = T + ih - bh;
    return `<rect x="${x}" y="${yy}" width="${bw}" height="${bh}" rx="6" fill="var(--save)" fill-opacity="${r.partial ? .55 : 1}"/><text x="${x + bw / 2}" y="${h - 8}" text-anchor="middle">${r.label}</text>`;
  }).join('');
  return svg(w, h, grid + bars, 'Interest earned each month');
}
function projLine(series, marks) {
  if (series.length < 2) return '';
  const w = 320, h = 170, L = 42, R = 14, T = 16, B = 28, iw = w - L - R, ih = h - T - B;
  const { ymax, step } = niceMax(Math.max(...series.map(p => p.total), 1), 4);
  const xOf = d => { const a = series[0].day, b = series[series.length - 1].day; return L + iw * (d - a) / Math.max(1, b - a); };
  const y = v => T + ih - ih * v / ymax;
  const ticks = []; for (let v = 0; v <= ymax; v += step) ticks.push(v);
  const grid = ticks.map(v => `<line x1="${L}" x2="${w - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmtAxis(v)}</text>`).join('');
  const line = series.map(p => `${xOf(p.day).toFixed(1)},${y(p.total).toFixed(1)}`).join(' ');
  const area = `M ${xOf(series[0].day).toFixed(1)},${y(0)} L ` + series.map(p => `${xOf(p.day).toFixed(1)},${y(p.total).toFixed(1)}`).join(' L ') + ` L ${xOf(series[series.length - 1].day).toFixed(1)},${y(0)} Z`;
  const dots = (marks || []).map(m => m && `<circle cx="${xOf(m.day)}" cy="${y(m.total)}" r="5" fill="var(--pink)" stroke="var(--card)" stroke-width="2"/>`).join('');
  const labs = [`<text x="${xOf(series[0].day)}" y="${h - 6}" text-anchor="start">Today</text>`, `<text x="${xOf(series[series.length - 1].day)}" y="${h - 6}" text-anchor="end">1 year</text>`].join('');
  return svg(w, h, `${grid}<path d="${area}" fill="var(--save)" fill-opacity="0.25"/><polyline points="${line}" fill="none" stroke="var(--save)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${dots}${labs}`, 'What your money could grow to');
}

// ---------- screens ----------
function viewHome() {
  const kids = kidList().map(k => `<button class="kid-pick" data-act="pickKid" data-k="${k.id}" style="--c:${k.color}">${avatar(k, 'xl')}<b>${k.name}</b><small>Tap to open my bank</small></button>`).join('');
  return `<main class="home"><header class="brand"><div class="logo">🐷</div><h1>${BRAND}</h1><p>A family bank just for you</p></header>
  <h2 class="ask">Who's banking today?</h2><div class="kid-picks">${kids}</div>
  <button class="grownups" data-act="parentLogin">🔒 Grown-ups</button>
  <aside class="hint"><b>Demo hint</b><span>Cora PIN <code>1111</code> · Amelia PIN <code>2222</code> · Grown-ups passcode <code>0000</code></span></aside>
  <p class="fine">Pretend money — no real bank. Demo data only.</p></main>`;
}
function viewPin() {
  const k = S.kids[ui.kid];
  return `<main class="pin"><button class="back" data-act="home">‹ Back</button>${avatar(k, 'xl')}<h2>Hi ${k.name}!</h2><p class="sub">Type your secret 4-number PIN</p>${keypad()}<p class="fine">Demo PIN for ${k.name}: <code>${k.pin}</code></p></main>`;
}
function viewParentCode() {
  return `<main class="pin"><button class="back" data-act="home">‹ Back</button><div class="avatar xl" style="--c:#8f7cff">🔒</div><h2>Grown-ups only</h2><p class="sub">Enter the parent passcode</p>${keypad()}<p class="fine">Demo passcode: <code>${S.parentCode}</code></p></main>`;
}
function viewParentWho() {
  const ps = S.parents.map(p => `<button class="kid-pick" data-act="pickParent" data-p="${p.id}" style="--c:#8f7cff"><span class="avatar xl" style="--c:#8f7cff">${p.emoji}</span><b>${p.name}</b><small>Sign in as ${p.name}</small></button>`).join('');
  return `<main class="home"><button class="back" data-act="home">‹ Back</button><h2 class="ask">Who's signing in?</h2><div class="kid-picks">${ps}</div></main>`;
}

function kidShell(inner) {
  const k = S.kids[ui.kid]; const tabs = [['home', '🏠', 'Home'], ['spend', '💸', 'Spend'], ['save', '🐷', 'Save'], ['give', '💛', 'Give'], ['grow', '🌱', 'Grow'], ['stmts', '📄', 'Stmt']];
  const waiting = E.waitingMoves(S, k.id).filter(m => E.moveReady(S, m)).length;
  const giveN = (S.sibReqs.filter(r => r.to === k.id && r.status === 'pending').length) + (S.donations.filter(d => d.kid === k.id && d.status === 'pending').length) + (E.visibleEnvelopes(S, k.id).filter(e => e.kind === 'gift' && E.envBalance(S, e.id) > 0).length ? 0 : 0);
  const pendSib = S.sibReqs.filter(r => r.to === k.id && r.status === 'pending').length;
  return `<div class="shell kid" style="--c:${k.color}"><header class="top">${avatar(k)}<div><b>Hi ${k.name}!</b><small>${fmtDayLong(S.today)}</small></div><button class="pill" data-act="home">Log out</button></header>
  <div class="content">${inner}</div>
  <nav class="tabs">${tabs.map(([id, ic, l]) => `<button class="${ui.tab === id ? 'on' : ''}" data-act="tab" data-t="${id}"><span>${ic}</span>${l}${id === 'save' && waiting ? '<em class="badge">!</em>' : ''}${id === 'give' && pendSib ? '<em class="badge">!</em>' : ''}</button>`).join('')}</nav></div>`;
}

function kidHome(k) {
  const sp = bal(k.id, 'spend'), sv = bal(k.id, 'save'), pend = S.requests.filter(r => r.kid === k.id && r.status === 'pending').length;
  const ready = E.waitingMoves(S, k.id).filter(m => E.moveReady(S, m));
  const lp = lastPayday(k.id), split = E.allowanceSplit(S, k.id), nd = E.nextAllowanceDay(S);
  const sis = sister(k.id);
  const sibPend = S.sibReqs.filter(r => r.to === k.id && r.status === 'pending').length;
  const give = E.giveSplit(S, k.id);
  const gifts = E.visibleEnvelopes(S, k.id).filter(e => e.kind === 'gift' && E.envBalance(S, e.id) > 0);
  const banners = (ready.length ? `<button class="banner good" data-act="tab" data-t="save">🎉 Your Save money is ready to move! Tap to decide.</button>` : '') + (pend ? `<button class="banner" data-act="tab" data-t="spend">⏳ ${plural(pend, 'request')} waiting for a grown-up</button>` : '') + (sibPend ? `<button class="banner good" data-act="tab" data-t="give">💌 ${sis.name} asked you to pay — take a look</button>` : '');
  const extra = `<div class="grid2">
    <button class="bucket giveb" data-act="tab" data-t="give"><span class="b-ic">💛</span><small>Give</small><div class="num">${fmt(give.total)}</div><em>for helping others</em></button>
    ${gifts.length ? `<button class="bucket giftb" data-act="tab" data-t="give"><span class="b-ic">🎁</span><small>${esc(gifts[0].title)}</small><div class="num">${fmt(gifts.reduce((a, e) => a + E.envBalance(S, e.id), 0))}</div><em>a surprise you're holding</em></button>` : `<button class="bucket giftb" data-act="tab" data-t="give"><span class="b-ic">💌</span><small>With ${esc(sis.name)}</small><div class="num" style="font-size:1.3rem">Send or ask</div><em>from your Spend</em></button>`}
  </div>`;
  return `${banners}
  <section class="total"><small>All my money</small><div class="big">${fmt(sp + sv)}</div></section>
  <div class="grid2">
   <button class="bucket spend" data-act="tab" data-t="spend"><span class="b-ic">💸</span><small>Spend</small><div class="num">${fmt(sp)}</div><em>for things I want now</em></button>
   <button class="bucket save" data-act="tab" data-t="save"><span class="b-ic">🐷</span><small>Save</small><div class="num">${fmt(sv)}</div><em>growing super fast ⭐</em></button>
  </div>
  ${extra}
  <section class="card interest"><div class="card-h"><b>🌱 Interest earned</b><span class="chip">free money!</span></div><div class="big sm">${fmt(E.interestEarned(S, k.id))}</div>
   <p class="muted">${lp ? `Last payday ${fmtDayShort(lp.day)}: <b class="pos">+${fmt(lp.cents)}</b> · ` : ''}Next payday <b>${fmtDayShort(E.nextInterestDay(S))}</b> (about <b class="pos">+${fmt(estNext(k.id))}</b>)</p>${teaserBlock(k.id)}</section>
  <section class="card"><div class="card-h"><b>💵 My weekly allowance</b><span class="chip">${fmt(S.settings.allowanceCents)}</span></div>
   <p class="muted">Every ${E.DOWS[S.settings.allowanceDow]}. Next one: <b>${fmtDay(nd)}</b> (${dayWord(nd - S.today)})</p>
   <p class="split-say">You choose how it splits!<small> Tap + for more Save, − for more Spend</small></p>
   <div class="split"><button class="round" data-act="split" data-d="-10" aria-label="Less to Save">−</button><div class="split-bar"><i style="width:${k.savePct}%"></i></div><button class="round" data-act="split" data-d="10" aria-label="More to Save">+</button></div>
   <div class="split-nums"><span class="sp">💸 Spend <b>${fmt(split.spend)}</b></span><span class="sv">🐷 Save <b>${fmt(split.save)}</b></span></div></section>
  <button class="card grow-jump" data-act="tab" data-t="grow"><div class="card-h"><b>🔮 What will my money grow to?</b></div><p class="muted">See charts and a peek at 3, 6, and 12 months from now.</p></button>
  <section class="card"><div class="card-h"><b>Latest</b></div>${txList(kidTxs(k.id), 'home-' + k.id)}</section>`;
}
function kidSpend(k) {
  const sp = bal(k.id, 'spend'), reqs = S.requests.filter(r => r.kid === k.id).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || b.id - a.id).slice(0, 6);
  const rr = reqs.map(r => `<li class="req ${r.status}"><span class="tx-ic">${r.status === 'pending' ? '⏳' : r.status === 'approved' ? '✅' : '💛'}</span><div class="tx-m"><b>${esc(r.what)}</b><small>${r.status === 'pending' ? 'Waiting for a grown-up' : r.status === 'approved' ? 'Approved by ' + esc(r.decidedBy) : 'Not this time' + (r.note ? ' — ' + esc(r.note) : '')} · ${fmtDayShort(r.day)}</small></div><span class="amt">${fmt(r.cents)}</span></li>`).join('');
  const sis = sister(k.id);
  return `<section class="hero spend"><small>💸 Spend</small><div class="big">${fmt(sp)}</div><p>Earns <b>${fmtPct(S.settings.spendAprBps)} a year</b>, paid on the 1st (about <b>${fmt(E.spendInterestFor(S, sp))}</b> if nothing changes)</p></section>
  <div class="actions"><button class="btn primary" data-act="askSpend">🛍️ Can I spend…?</button><button class="btn" data-act="toSave">🐷 Move to Save</button></div>
  <div class="actions"><button class="btn" data-act="sibSend">💌 Send to ${esc(sis.name)}</button><button class="btn" data-act="sibAsk">💌 Ask ${esc(sis.name)} to pay me</button></div>
  <section class="card"><div class="card-h"><b>My requests</b></div><ul class="txs">${rr || '<li class="empty">No requests yet — ask for something!</li>'}</ul></section>
  <section class="card"><div class="card-h"><b>Spend history</b></div>${txList(kidTxs(k.id, 'spend'), 'spend-' + k.id)}</section>`;
}
function kidSave(k) {
  const sv = bal(k.id, 'save'), moves = E.waitingMoves(S, k.id);
  const goals = S.goals.filter(g => g.kid === k.id).map(g => { const pct = Math.min(100, Math.floor(sv * 100 / g.cents)), done = sv >= g.cents; return `<li class="goal ${done ? 'done' : ''}"><span class="g-ic">${g.emoji}</span><div class="g-m"><div class="g-top"><b>${esc(g.name)}</b><span>${fmt(Math.min(sv, g.cents))} of ${fmt(g.cents)}</span></div><div class="bar"><i style="width:${pct}%"></i></div><small>${done ? '🎉 You have enough!' : fmt(g.cents - sv) + ' to go'}</small></div><button class="x" data-act="delGoal" data-g="${g.id}" aria-label="Remove goal">×</button></li>`; }).join('');
  const mv = moves.map(m => { const ready = E.moveReady(S, m), left = E.moveDaysLeft(S, m), total = S.settings.coolingDays, pct = Math.floor((total - left) * 100 / total);
    return ready ? `<li class="move ready"><div class="m-top"><b>🎉 Ready! Move ${fmt(m.cents)} to Spend?</b><small>You asked on ${fmtDayShort(m.startDay)}. It kept earning interest while it waited.</small></div><div class="actions"><button class="btn primary" data-act="confirmMove" data-m="${m.id}">Yes, move it</button><button class="btn" data-act="cancelMove" data-m="${m.id}">Keep it saved</button></div></li>`
      : `<li class="move"><div class="m-top"><b>⏳ ${fmt(m.cents)} on its way to Spend</b><span class="count"><b>${left}</b> ${left === 1 ? 'day' : 'days'} to go</span></div><div class="bar"><i style="width:${pct}%"></i></div><small>Ready on ${fmtDay(m.readyDay)}. It stays in Save and keeps earning until then.</small><button class="link" data-act="cancelMove" data-m="${m.id}">Never mind, cancel</button></li>`; }).join('');
  return `<section class="hero save"><small>🐷 Save</small><div class="big">${fmt(sv)}</div><p>Interest so far: <b>${fmt(E.interestEarned(S, k.id, 'save'))}</b> · Rate now <b>${fmtPct(E.saveRateBps(S, k.id))} a month</b></p></section>
  <section class="card">${teaserBlock(k.id, true)}</section>
  <section class="card"><div class="card-h"><b>🎯 My goals</b><button class="pill" data-act="newGoal">+ New goal</button></div><ul class="goals">${goals || '<li class="empty">Pick something to save for!</li>'}</ul></section>
  ${moves ? `<section class="card"><div class="card-h"><b>Moving money out</b></div><ul class="moves">${mv}</ul></section>` : ''}
  <div class="actions"><button class="btn primary" data-act="askMove" ${E.movableSave(S, k.id) <= 0 ? 'disabled' : ''}>⏳ Ask to move to Spend</button></div>
  <p class="fine">Taking money out of Save needs a ${S.settings.coolingDays}-day wait so we don't buy on impulse. After the wait, you decide: move it or keep saving.</p>
  <section class="card"><div class="card-h"><b>Save history</b></div>${txList(kidTxs(k.id, 'save'), 'save-' + k.id)}</section>`;
}


function kidGive(k) {
  const sis = sister(k.id);
  const give = E.giveSplit(S, k.id);
  const gifts = E.visibleEnvelopes(S, k.id).filter(e => e.kind === 'gift');
  const used = E.matchUsedInMonth(S, k.id, S.today);
  const cap = S.settings.matchCapCents || 0;
  const ratio = matchLabel();
  const sibToMe = S.sibReqs.filter(r => r.to === k.id).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || b.id - a.id).slice(0, 6);
  const sibFromMe = S.sibReqs.filter(r => r.from === k.id).sort((a, b) => b.id - a.id).slice(0, 4);
  const dons = (S.donations || []).filter(d => d.kid === k.id).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || b.id - a.id);
  const sibLi = r => {
    const mine = r.to === k.id;
    if (mine && r.status === 'pending') return `<li class="move ready"><div class="m-top"><b>${esc(S.kids[r.from].name)} says you owe ${fmt(r.cents)}</b><small>${esc(r.what)} · ${fmtDayShort(r.day)}</small></div><div class="actions"><button class="btn primary" data-act="decideSib" data-r="${r.id}" data-ok="1">Pay ${fmt(r.cents)}</button><button class="btn" data-act="decideSib" data-r="${r.id}" data-ok="0">Not now</button></div></li>`;
    const st = r.status === 'pending' ? 'Waiting for ' + S.kids[r.to].name : r.status === 'accepted' ? 'Paid' : 'Declined';
    return `<li class="tx"><span class="tx-ic">💌</span><div class="tx-m"><b>${mine ? S.kids[r.from].name + ' asked you' : 'You asked ' + S.kids[r.to].name} for ${fmt(r.cents)}</b><small>${esc(r.what)} · ${st} · ${fmtDayShort(r.day)}</small></div><span class="amt">${fmt(r.cents)}</span></li>`;
  };
  const giftCards = gifts.map(e => {
    const left = E.envBalance(S, e.id);
    return `<li class="env-card"><div class="m-top"><b>🎁 ${esc(e.title)}</b><span class="amt">${fmt(left)}</span></div><small>${esc(e.occasion)} · a surprise — don't tell ${esc(S.kids[e.forKid].name)}!</small>
      ${left > 0 ? `<button class="btn primary small" data-act="askGift" data-e="${e.id}">Ask to spend this on a gift for ${esc(S.kids[e.forKid].name)}</button>` : '<small class="muted">All used up</small>'}</li>`;
  }).join('');
  const cards = (S.charities || []).map(c => `<button class="charity-card" data-act="pickCharity" data-id="${esc(c.id)}" ${give.total <= 0 ? 'disabled' : ''}>${c.example ? '<em class="example-tag">Example charity</em>' : ''}<span class="g-ic">${c.emoji}</span><b>${esc(c.name)}</b><small>${esc(c.blurb)}</small></button>`).join('');
  const donLi = dons.map(d => {
    const capn = E.donationCaption(d, d.donatedBy || 'a grown-up');
    if (d.status === 'pending') return `<li class="move"><div class="m-top"><b>${d.charityEmoji} ${esc(d.charityName)}</b><span class="amt">${fmt(d.cents + d.matchCents)}</span></div><small>${esc(capn)} · waiting for a grown-up to mark it donated</small></li>`;
    return `<li class="tx"><span class="tx-ic">${d.status === 'donated' ? '✅' : '💛'}</span><div class="tx-m"><b>${esc(d.charityName)}</b><small>${d.status === 'donated' ? esc(capn) : 'Cancelled'} · ${fmtDayShort(d.donatedDay || d.day)}</small></div><span class="amt">${fmt(d.cents + (d.matchCents || 0))}</span></li>`;
  }).join('');
  const matchSay = (S.settings.matchBps || 0) === 0
    ? 'Grown-ups are not matching donations right now.'
    : `Grown-ups match what <b>you</b> give from your own money at <b>${ratio}</b>${cap ? ` (up to ${fmt(cap)} per month — ${fmt(Math.max(0, cap - used))} left this month)` : ''}. Money they already put in Give is not matched again.`;
  return `<section class="hero giveh"><small>💛 Give</small><div class="big">${fmt(give.total)}</div><p>You put in <b>${fmt(give.fromKid)}</b> · family put in <b>${fmt(give.fromParent)}</b> · doesn't earn interest</p></section>
  <p class="est">${matchSay}</p>
  <div class="actions"><button class="btn" data-act="toGive" data-from="spend" ${bal(k.id, 'spend') <= 0 ? 'disabled' : ''}>Move from Spend</button><button class="btn" data-act="toGive" data-from="save" ${E.movableSave(S, k.id) <= 0 ? 'disabled' : ''}>Move from Save</button></div>
  <p class="fine">Money you move here stops earning interest. Save money can move here right away, with a confirm, because it's for giving — not for buying.</p>
  <section class="card"><div class="card-h"><b>💌 With ${esc(sis.name)}</b></div>
    <div class="actions"><button class="btn" data-act="sibSend">Send money</button><button class="btn" data-act="sibAsk">Ask ${esc(sis.name)} to pay me</button></div>
    <ul class="moves" style="margin-top:10px">${[...sibToMe, ...sibFromMe.filter(r => r.status === 'pending' || sibToMe.every(x => x.id !== r.id))].map(sibLi).join('') || '<li class="empty">Send a little, or ask for a pay-back</li>'}</ul>
  </section>
  ${gifts.length ? `<section class="card"><div class="card-h"><b>🎁 Gift envelopes I'm holding</b></div><ul class="envs">${giftCards}</ul></section>` : ''}
  <section class="card"><div class="card-h"><b>Pick a place to give</b></div>
    <p class="muted">These are <b>example</b> charities for this prototype — not real ones yet.</p>
    <div class="charity-grid">${cards || '<p class="empty">A grown-up needs to add example charities in settings.</p>'}</div>
    <ul class="txs" style="margin-top:12px">${donLi || '<li class="empty">You haven\'t picked a donation yet</li>'}</ul>
  </section>
  <section class="card"><div class="card-h"><b>Give history</b></div>${txList(kidTxs(k.id, 'give').concat(kidTxs(k.id, 'gift')).sort((a, b) => b.day - a.day || b.id - a.id), 'give-' + k.id)}</section>`;
}

function weeklySaveFor(k) {
  const cap = S.settings.allowanceCents;
  const v = ui.weeklySave == null ? E.allowanceSplit(S, k.id).save : ui.weeklySave;
  return Math.max(0, Math.min(cap, v));
}
function projInner(k) {
  const contribute = ui.projMode === 'save';
  const wSave = weeklySaveFor(k);
  const p = E.project(S, k.id, { months: 12, contribute, weeklySaveCents: contribute ? wSave : 0 });
  const cells = [3, 6, 12].map(n => {
    const h = p.horizons[n], grown = h.total - p.start.total;
    const label = n === 12 ? '1 year' : n + ' months';
    return `<div class="hcell"><small>In ${label}</small><b>${fmt(h.total)}</b><em>${grown >= 0 ? '+' : ''}${fmt(grown)}</em></div>`;
  }).join('');
  const year = p.horizons[12];
  const cap = contribute
    ? `If you keep putting <b>${fmt(wSave)} in Save</b> and <b>${fmt(S.settings.allowanceCents - wSave)} in Spend</b> every week, your ${fmt(p.start.total)} could grow to <b>${fmt(year.total)}</b> in a year. About <b>${fmt(year.interest)}</b> of that is interest your money earned by itself.`
    : `If you don't add any more money, interest alone could grow your ${fmt(p.start.total)} to <b>${fmt(year.total)}</b> in a year — that's <b>${fmt(year.interest)}</b> your money earned by itself.`;
  return `${projLine(p.series, [p.horizons[3], p.horizons[6], p.horizons[12]])}<div class="horiz">${cells}</div><p class="est">⚠️ This is only an estimate. It uses today's rules and assumes you don't spend from the bank. Real life can be different!</p><p class="muted">${cap}</p>`;
}
function kidGrow(k) {
  const contribute = ui.projMode === 'save';
  const wSave = weeklySaveFor(k);
  const src = E.moneySources(S, k.id);
  const months = E.interestByMonth(S, k.id);
  const yearInt = months.reduce((a, m) => a + m.cents, 0);
  const slider = contribute ? `<label class="l">Each week, put this much in Save <b>${fmt(wSave)}</b></label>
    <input class="slider" type="range" min="0" max="${S.settings.allowanceCents}" step="100" value="${wSave}" data-act="projSave" aria-label="Weekly amount to Save">
    <div class="split-nums"><span class="sp">💸 Spend <b>${fmt(S.settings.allowanceCents - wSave)}</b></span><span class="sv">🐷 Save <b>${fmt(wSave)}</b></span></div>` : '';
  return `<h2 class="h2">🔮 What will my money grow to?</h2>
  <section class="card">
    <div class="proj-modes">
      <button class="${contribute ? 'on' : ''}" data-act="projMode" data-m="save">If I keep saving my allowance</button>
      <button class="${!contribute ? 'on' : ''}" data-act="projMode" data-m="stop">If I stop adding money</button>
    </div>
    ${slider}
    <div id="proj-live">${projInner(k)}</div>
  </section>
  <section class="card"><div class="card-h"><b>📈 All my money over time</b></div>
    <p class="muted">🧡 Spend sits on top of 💚 Save. The top of the stack is everything you have.</p>
    ${balanceChart(E.balanceSeries(S, k.id))}</section>
  <section class="card"><div class="card-h"><b>🥧 Where my money came from</b></div>
    ${donutChart(src)}</section>
  <section class="card"><div class="card-h"><b>🌱 Interest each month</b></div>
    <p class="muted">Your money earned <b class="pos">${fmt(yearInt)}</b> by itself!</p>
    ${interestBars(months)}</section>`;
}
function kidStmts(k) {
  if (ui.stmt) return viewStatement(k, ui.stmt);
  const rows = E.statementMonths(S, k.id).map(key => { const st = E.statement(S, k.id, key); return `<button class="stmt-row" data-act="openStmt" data-key="${key}"><span class="tx-ic">📄</span><div class="tx-m"><b>${E.monthLabel(key)}</b><small>${st.partial ? 'Month so far' : 'Ready to read'} · interest ${fmt(st.total.interest)}</small></div><span class="amt">${fmt(st.total.closing)}</span></button>`; }).join('');
  return `<h2 class="h2">📄 My statements</h2><p class="muted">A new one shows up every month. Tap one to read it.</p><div class="stmt-list">${rows}</div>`;
}
function viewStatement(k, key) {
  const st = E.statement(S, k.id, key);
  const cols = ['spend', 'save', 'give', 'gift', 'total'];
  const always = new Set(['opening', 'deposits', 'spending', 'interest', 'closing']);
  const labels = { opening: 'Opening balance', deposits: 'Deposits', spending: 'Spending', interest: '🌱 Interest earned', moved: 'Moved Spend ↔ Save', toGive: 'Moved to Give', sibling: 'Sister payments', giftIn: 'Gift envelopes in', giftOut: 'Gifts spent', donated: '💛 Donations', closing: 'Closing balance' };
  const show = f => always.has(f) || cols.some(b => st[b][f]);
  const row = (l, f, cls = '') => show(f) ? `<tr class="${cls}"><th>${l}</th>${cols.map(b => `<td class="${st[b][f] < 0 ? 'neg' : ''}">${f === 'opening' || f === 'closing' ? fmt(st[b][f]) : fmtSigned(st[b][f])}</td>`).join('')}</tr>` : '';
  const endLbl = st.partial ? 'Today, ' + fmtDayShort(S.today) : fmtDayShort(st.endDay);
  const giveCall = st.donations.length ? `<div class="interest-callout">💛 You gave <b>${fmt(st.donations.reduce((a, d) => a + d.cents, 0))}</b>${st.match ? ` and a grown-up matched <b>${fmt(st.match)}</b>, so <b>${fmt(st.given)}</b> went to example charities` : ''}.</div>` : '';
  return `<div class="stmt-wrap"><div class="no-print stmt-bar"><button class="back inline" data-act="closeStmt">‹ All statements</button><button class="pill" data-act="print">🖨️ Print</button></div>
  <article class="stmt-paper"><header><div><b class="brand-s">🐷 ${BRAND}</b><small>Monthly statement</small></div><div class="r"><b>${E.monthLabel(key)}</b><small>${k.name}</small></div></header>
  ${st.partial ? `<p class="partial">This month isn't over yet — numbers are through ${endLbl}.</p>` : ''}
  <div class="stmt-scroll"><table class="stmt"><thead><tr><th></th><th>💸 Spend</th><th>🐷 Save</th><th>💛 Give</th><th>🎁 Gifts</th><th>Total</th></tr></thead><tbody>
   ${row('Opening balance', 'opening')}${row('Deposits', 'deposits')}${row('Spending', 'spending')}${row('🌱 Interest earned', 'interest', 'hl')}${row('Moved Spend ↔ Save', 'moved')}${row('Moved to Give', 'toGive')}${row('Sister payments', 'sibling')}${row('Gift envelopes in', 'giftIn')}${row('Gifts spent', 'giftOut')}${row('💛 Donations', 'donated')}${row('Closing balance', 'closing', 'tot')}</tbody></table></div>
  <p class="stmt-all">All together: opened at ${fmt(st.total.opening)}, ended at <b>${fmt(st.total.closing)}</b></p>
  <div class="interest-callout">🌱 You earned <b>${fmt(st.total.interest)}</b> in interest this month!</div>
  ${giveCall}
  <h3>What happened</h3><ul class="txs">${st.txs.slice().reverse().map(t => txRow(t, null).replace('</small>', ' · ' + bucketWord(t) + '</small>')).join('') || '<li class="empty">Nothing this month</li>'}</ul>
  <p class="fine">Pretend money kept in the family ledger. Gift envelopes you hold for a surprise stay off your sister's statement. Allowances and interest are posted automatically.</p></article></div>`;
}

// ---------- parent ----------
function parentShell(inner) {
  const pend = S.requests.filter(r => r.status === 'pending').length + (S.donations || []).filter(d => d.status === 'pending').length;
  const tabs = [['overview', '🏠', 'Overview'], ['requests', '✅', 'Requests'], ['money', '💵', 'Money'], ['settings', '⚙️', 'Settings']];
  return `<div class="shell parent"><header class="top"><span class="avatar" style="--c:#8f7cff">${ui.parent.emoji}</span><div><b>Parent mode · ${ui.parent.name}</b><small>${fmtDayLong(S.today)}</small></div><button class="pill" data-act="home">Lock</button></header>
  <div class="content">${inner}</div><nav class="tabs">${tabs.map(([id, ic, l]) => `<button class="${ui.ptab === id ? 'on' : ''}" data-act="ptab" data-t="${id}"><span>${ic}</span>${l}${id === 'requests' && pend ? `<em class="badge">${pend}</em>` : ''}</button>`).join('')}</nav></div>`;
}
const who = t => t.by;
function pOverview() {
  const owed = kidList().reduce((a, k) => a + E.owedTotal(S, k.id), 0);
  const cards = kidList().map(k => { const sp = bal(k.id, 'spend'), sv = bal(k.id, 'save'), w = E.waitingMoves(S, k.id);
    const gv = E.giveSplit(S, k.id), gifts = E.giftEnvelopes(S, k.id).filter(e => E.envBalance(S, e.id) > 0);
    const giftLine = gifts.map(e => `${esc(e.title)} ${fmt(E.envBalance(S, e.id))} (${esc(e.occasion)})`).join(' · ');
    return `<section class="card kid-card" style="--c:${k.color}"><div class="card-h"><span class="who">${avatar(k)}<b>${k.name}</b><small>${k.grade}</small></span><b class="num-s">${fmt(E.owedTotal(S, k.id))}</b></div>
    <div class="mini2"><div><small>💸 Spend</small><b>${fmt(sp)}</b></div><div><small>🐷 Save</small><b>${fmt(sv)}</b></div><div><small>🌱 Interest earned</small><b>${fmt(E.interestEarned(S, k.id))}</b></div></div>
    <p class="muted">💛 Give <b>${fmt(gv.total)}</b> (kid ${fmt(gv.fromKid)} · family ${fmt(gv.fromParent)})${giftLine ? `<br>🎁 ${giftLine}` : ''}</p>
    ${teaserBlock(k.id)}
    <p class="muted">Allowance split: Save <b>${fmt(E.allowanceSplit(S, k.id).save)}</b> / Spend <b>${fmt(E.allowanceSplit(S, k.id).spend)}</b> · ${w.length ? w.map(m => E.moveReady(S, m) ? `Save→Spend ${fmt(m.cents)} <b>ready for ${k.name} to confirm</b>` : `Save→Spend ${fmt(m.cents)}: ${plural(E.moveDaysLeft(S, m), 'day')} left`).join('; ') : 'No Save withdrawals waiting'}</p>
    <div class="actions"><button class="btn small" data-act="quickMoney" data-k="${k.id}" data-a="deposit">+ Deposit</button><button class="btn small" data-act="quickMoney" data-k="${k.id}" data-a="withdraw">− Withdraw</button></div></section>`; }).join('');
  const feed = S.txs.slice().sort((a, b) => b.day - a.day || b.id - a.id);
  return `<section class="total parent-total"><small>The bank holds IOUs for the kids totaling</small><div class="big">${fmt(owed)}</div><p class="muted">Includes Spend, Save, Give, and gift envelopes. Pretend money — you pay it out when you choose (store, Apple Cash).</p></section><div class="kidcards">${cards}</div>
  <section class="card"><div class="card-h"><b>Recent activity</b></div><ul class="txs">${feed.slice(0, ui.more.pfeed ? 40 : 8).map(t => txRow(t, x => S.kids[t.kid].name + (x.by && x.by !== S.kids[t.kid].name ? ' · ' + x.by : ''))).join('')}</ul>${!ui.more.pfeed ? '<button class="link" data-act="more" data-k="pfeed">Show more</button>' : ''}</section>`;
}
function pRequests() {
  const spendPend = S.requests.filter(r => r.status === 'pending' && r.kind !== 'gift').sort((a, b) => a.id - b.id);
  const giftPend = S.requests.filter(r => r.status === 'pending' && r.kind === 'gift').sort((a, b) => a.id - b.id);
  const donPend = (S.donations || []).filter(d => d.status === 'pending').sort((a, b) => a.id - b.id);
  const done = S.requests.filter(r => r.status !== 'pending').sort((a, b) => b.id - a.id).slice(0, 6);
  const card = r => { const k = S.kids[r.kid]; return `<li class="preq" style="--c:${k.color}">${avatar(k)}<div class="tx-m"><b>${k.name} wants to spend ${fmt(r.cents)} on “${esc(r.what)}”</b><small>Asked ${fmtDay(r.day)} · ${k.name}'s Spend balance ${fmt(bal(k.id, 'spend'))}</small></div><div class="actions tight"><button class="btn primary small" data-act="decide" data-r="${r.id}" data-ok="1">Approve</button><button class="btn small" data-act="decide" data-r="${r.id}" data-ok="0">Not now</button></div></li>`; };
  const giftCard = r => { const k = S.kids[r.kid], who = S.kids[r.forKid]; const env = (S.envelopes || []).find(e => e.id === r.envId); return `<li class="preq" style="--c:${k.color}">${avatar(k)}<div class="tx-m"><b>${k.name} wants to use ${fmt(r.cents)} from “${esc(env ? env.title : 'Gift')}” on “${esc(r.what)}”</b><small>Gift for ${who.name} · envelope has ${fmt(E.envBalance(S, r.envId))} · ${fmtDay(r.day)}</small></div><div class="actions tight"><button class="btn primary small" data-act="decide" data-r="${r.id}" data-ok="1">Approve</button><button class="btn small" data-act="decide" data-r="${r.id}" data-ok="0">Not now</button></div></li>`; };
  const donCard = d => { const k = S.kids[d.kid]; return `<li class="preq" style="--c:${k.color}">${avatar(k)}<div class="tx-m"><b>${k.name} wants to give to ${d.charityEmoji} ${esc(d.charityName)}</b><small>${esc(E.donationCaption(d, ui.parent.name))} · mark Donated after you give the money for real</small></div><div class="actions tight"><button class="btn primary small" data-act="decideDon" data-d="${d.id}" data-ok="1">Mark donated</button><button class="btn small" data-act="decideDon" data-d="${d.id}" data-ok="0">Cancel</button></div></li>`; };
  const moves = S.moves.filter(m => m.status === 'waiting').map(m => { const k = S.kids[m.kid]; return `<li class="tx"><span class="tx-ic">⏳</span><div class="tx-m"><b>${k.name}: ${fmt(m.cents)} Save → Spend</b><small>${E.moveReady(S, m) ? 'Ready — waiting for ' + k.name + ' to confirm' : plural(E.moveDaysLeft(S, m), 'day') + ' left in the wait'} · no parent approval needed</small></div></li>`; }).join('');
  const sibs = (S.sibReqs || []).filter(r => r.status === 'pending').map(r => `<li class="tx"><span class="tx-ic">💌</span><div class="tx-m"><b>${S.kids[r.from].name} asked ${S.kids[r.to].name} for ${fmt(r.cents)}</b><small>${esc(r.what)} · waiting on ${S.kids[r.to].name} · no parent approval needed</small></div></li>`).join('');
  return `<h2 class="h2">Spend requests</h2><ul class="txs preqs">${spendPend.map(card).join('') || '<li class="empty">All caught up 🎉</li>'}</ul>
  <h2 class="h2">Gift-envelope spends</h2><p class="muted">These come out of a locked surprise envelope, not Spend.</p><ul class="txs preqs">${giftPend.map(giftCard).join('') || '<li class="empty">None waiting</li>'}</ul>
  <h2 class="h2">Donations to mark</h2><p class="muted">Match money comes from you, not the kid's balance. After you give for real, tap Mark donated.</p><ul class="txs preqs">${donPend.map(donCard).join('') || '<li class="empty">None waiting</li>'}</ul>
  <h2 class="h2">Kids' Save withdrawals</h2><p class="muted">Kids confirm these themselves after ${S.settings.coolingDays} days.</p><ul class="txs">${moves || '<li class="empty">None waiting</li>'}</ul>
  <h2 class="h2">Sister payments</h2><p class="muted">Kids accept or decline these themselves.</p><ul class="txs">${sibs || '<li class="empty">None waiting</li>'}</ul>
  <h2 class="h2">Recently answered</h2><ul class="txs">${done.map(r => `<li class="tx"><span class="tx-ic">${r.status === 'approved' ? '✅' : '💛'}</span><div class="tx-m"><b>${S.kids[r.kid].name}: ${esc(r.what)}</b><small>${r.status === 'approved' ? 'Approved' : 'Declined'} by ${esc(r.decidedBy)} · ${fmtDayShort(r.decidedDay)}</small></div><span class="amt">${fmt(r.cents)}</span></li>`).join('') || '<li class="empty">Nothing yet</li>'}</ul>`;
}
function pMoney() {
  const m = ui.pMoney, isD = m.action === 'deposit', types = isD ? E.DEPOSIT_TYPES : E.WITHDRAW_TYPES;
  const feed = S.txs.filter(t => t.cat === 'deposit' && t.type !== 'allowance' || t.cat === 'spend' && t.type !== 'request' || t.type === 'allowance' && t.by !== 'Bank').sort((a, b) => b.day - a.day || b.id - a.id).slice(0, 8);
  return `<h2 class="h2">Deposit or withdraw</h2><section class="card"><form data-form="pMoney" class="form">
   <label>Who?</label><div class="seg">${kidList().map(k => `<label><input type="radio" name="kid" value="${k.id}" ${m.kid === k.id ? 'checked' : ''}><span>${k.emoji} ${k.name}</span></label>`).join('')}</div>
   <label>What?</label><div class="seg"><label><input type="radio" name="action" value="deposit" ${isD ? 'checked' : ''} data-act="pAction"><span>＋ Deposit</span></label><label><input type="radio" name="action" value="withdraw" ${!isD ? 'checked' : ''} data-act="pAction"><span>－ Withdraw</span></label></div>
   <label>Type</label><select name="type">${Object.entries(types).map(([k, v]) => `<option value="${k}">${v.emoji} ${v.label}${k === 'iou' ? ' (money I owe them)' : k === 'apple' ? ' (logged manually)' : ''}</option>`).join('')}</select>
   <label>Bucket</label><div class="seg"><label><input type="radio" name="bucket" value="spend" checked><span>💸 Spend</span></label><label><input type="radio" name="bucket" value="save"><span>🐷 Save</span></label></div>
   <label>Amount</label><div class="amt-in"><span>$</span><input name="amt" inputmode="decimal" autocomplete="off" placeholder="0.00" required></div>
   <label>Note <small>(optional)</small></label><input name="note" maxlength="40" placeholder="${isD ? 'Raked leaves' : 'What was it for?'}">
   <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">${isD ? 'Add to their bank' : 'Take out'}</button></form>
   ${!isD ? '<p class="info">⌚ <b>Apple Cash payout</b> is for later, when the kids have Apple Watches. Sending Apple Cash happens in your Wallet app; here you just <b>log it by hand</b> so the balance stays right. Nothing is sent automatically.</p>' : '<p class="info">💡 An IOU is money you owe them. Deposit it here and the kid sees it right away — pay out later.</p>'}</section>
  <h2 class="h2">Add a surprise gift envelope</h2>
  <section class="card"><form data-form="giftEnv" class="form">
   <label>Who holds it? <small>(the other sister won't see this)</small></label>
   <div class="seg">${kidList().map(k => `<label><input type="radio" name="kid" value="${k.id}" ${m.kid === k.id ? 'checked' : ''}><span>${k.emoji} ${k.name}</span></label>`).join('')}</div>
   <label>It's a gift for</label>
   <div class="seg">${kidList().map(k => `<label><input type="radio" name="forKid" value="${k.id}"><span>${k.emoji} ${k.name}</span></label>`).join('')}</div>
   <label>Occasion</label><input name="occasion" maxlength="40" placeholder="Amelia's birthday" required>
   <label>Amount</label><div class="amt-in"><span>$</span><input name="amt" inputmode="decimal" autocomplete="off" placeholder="20.00" required></div>
   <p class="form-err" role="alert"></p>
   <p class="info">It lands in a locked envelope, earns no interest, and can only be spent on a gift for that sister after you approve it.</p>
   <button class="btn primary wide" type="submit">Add gift envelope</button></form></section>
  <h2 class="h2">Add money to Give</h2>
  <section class="card"><form data-form="addGive" class="form">
   <label>Whose Give envelope?</label>
   <div class="seg">${kidList().map(k => `<label><input type="radio" name="kid" value="${k.id}" ${m.kid === k.id ? 'checked' : ''}><span>${k.emoji} ${k.name}</span></label>`).join('')}</div>
   <label>Amount</label><div class="amt-in"><span>$</span><input name="amt" inputmode="decimal" autocomplete="off" placeholder="50.00" required></div>
   <p class="form-err" role="alert"></p>
   <p class="info">This is family money for giving. It is <b>not</b> matched again. Kids can also move their own Spend or Save into Give, and you can match <b>their</b> part.</p>
   <button class="btn primary wide" type="submit">Add to Give</button></form></section>
  <h2 class="h2">Recent grown-up entries</h2><ul class="txs">${feed.map(t => txRow(t, x => S.kids[x.kid].name + (x.by && x.by !== S.kids[x.kid].name ? ' · ' + x.by : ''))).join('')}</ul>`;
}
function pSettings() {
  const s = S.settings, pc = b => (b / 100).toString();
  return `<h2 class="h2">Settings</h2><section class="card"><form data-form="settings" class="form">
   <label>Weekly allowance (each kid)</label><div class="amt-in"><span>$</span><input name="allow" inputmode="decimal" value="${(s.allowanceCents / 100).toFixed(2)}"></div>
   <label>Allowance day</label><select name="dow">${E.DOWS.map((d, i) => `<option value="${i}" ${s.allowanceDow === i ? 'selected' : ''}>${d}</option>`).join('')}</select>
   <label>Spend interest (per year, paid monthly at ÷12)</label><div class="amt-in"><input name="spend" inputmode="decimal" value="${pc(s.spendAprBps)}"><span>% / year</span></div>
   <label>Save bonus rate (per month)</label><div class="amt-in"><input name="teaser" inputmode="decimal" value="${pc(s.saveTeaserBps)}"><span>% / month</span></div>
   <label>Bonus ends after a kid earns this much Save interest</label><div class="amt-in"><span>$</span><input name="cap" inputmode="decimal" value="${(s.teaserCapCents / 100).toFixed(2)}"></div>
   <label>Save rate after the bonus (per month)</label><div class="amt-in"><input name="after" inputmode="decimal" value="${pc(s.saveAfterBps)}"><span>% / month</span></div>
   <label>Charity match (what you add when a kid donates their own money)</label>
   <select name="match">${[[0,'Off — no match'],[5000,'0.5×  (they give $10, you add $5)'],[10000,'1×  (dollar for dollar)'],[20000,'2×  (they give $10, you add $20)']].map(([v,l]) => `<option value="${v}" ${s.matchBps === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
   <label>Match cap per kid, per month <small>($0 = no cap)</small></label><div class="amt-in"><span>$</span><input name="mcap" inputmode="decimal" value="${((s.matchCapCents || 0) / 100).toFixed(2)}"></div>
   <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Save settings</button></form></section>
  <section class="card"><div class="card-h"><b>Example charity cards</b><button class="pill" data-act="editCharity">+ Add example</button></div>
    <p class="muted">Placeholder cards only — names must start with “Example.” Real charities will be researched later.</p>
    <ul class="charity-admin">${(S.charities || []).map(c => `<li class="env-card"><div class="m-top"><b>${c.emoji} ${esc(c.name)}</b><span><button class="link" data-act="editCharity" data-id="${esc(c.id)}">Edit</button> <button class="link" data-act="delCharity" data-id="${esc(c.id)}">Remove</button></span></div><small>${c.example ? 'Example charity · ' : ''}${esc(c.blurb)}</small></li>`).join('')}</ul>
  </section>
  <section class="card"><b>How the rules work</b><ul class="rules"><li>Interest posts on the <b>1st of each month</b>, on each bucket's balance at that moment, rounded to the nearest cent.</li><li>Spend: ${fmtPct(s.spendAprBps)} a year ÷ 12 = <b>${(s.spendAprBps / 1200).toFixed(3).replace(/0+$/, '')}% a month</b>.</li><li>Save: ${fmtPct(s.saveTeaserBps)} a month until a kid's lifetime Save interest reaches ${fmt(s.teaserCapCents)}; then ${fmtPct(s.saveAfterBps)} a month. The month that crosses the line is still paid at the bonus rate.</li><li>Save → Spend takes ${s.coolingDays} days; the kid confirms or cancels. Spend → Save is instant. Spend or Save → Give is instant after a confirm; Give earns no interest.</li><li>Gift envelopes are locked, earn no interest, and are hidden from the sister the gift is for.</li><li>Charity match applies only to money the kid moved into Give from Spend or Save, not to family money you already put in Give. Match comes from you, not the kid's balance.</li><li>Changing a rate affects future interest and future matches only.</li></ul></section>`;
}

// ---------- sheets ----------
function sheet(html) { $('#sheet-root').innerHTML = `<div class="sheet-back" data-act="closeSheetBack"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`; const i = $('#sheet-root input:not([type=radio])'); if (i && matchMedia('(pointer:fine)').matches) i.focus(); }
const closeSheet = () => { $('#sheet-root').innerHTML = ''; };
const chips = (v) => `<div class="chips">${v.map(([l, c]) => `<button type="button" class="chip-btn" data-act="fill" data-v="${(c / 100).toFixed(2)}">${l}</button>`).join('')}</div>`;
const amtField = (name, max) => `<div class="amt-in big"><span>$</span><input name="${name}" inputmode="decimal" autocomplete="off" placeholder="0.00" required></div>${chips([['$1', 100], ['$5', 500], ['$10', 1000], ['All ' + fmt(max), max]].filter(x => x[1] > 0))}`;
const SUMMARY_NAME = k => S.kids[k].name;
function summarize(ev) {
  if (!ev.length) return '<li>Nothing special happened — just quiet days.</li>';
  const out = []; const al = ev.filter(e => e.kind === 'allowance');
  if (al.length) { const days = [...new Set(al.map(e => e.day))]; out.push(`<li>💵 <b>Allowance paid ${plural(days.length, 'time')}</b> — ${fmt(S.settings.allowanceCents)} each to ${kidList().map(k => k.name).join(' and ')}, split how each kid chose.</li>`); }
  const ints = ev.filter(e => e.kind === 'interest'); const pd = [...new Set(ints.map(e => e.day))];
  for (const d of pd) { out.push(`<li>🌱 <b>Interest posted ${fmtDayShort(d)}</b><ul>${S.kidOrder.map(k => { const sp = ints.find(e => e.day === d && e.kid === k && e.bucket === 'spend'), sv = ints.find(e => e.day === d && e.kid === k && e.bucket === 'save'); return `<li>${SUMMARY_NAME(k)}: Spend +${fmt(sp ? sp.cents : 0)}, Save +${fmt(sv ? sv.cents : 0)}</li>`; }).join('')}</ul></li>`); }
  if (pd.length) out.push('<li>📄 A new monthly statement is ready in each kid\'s app.</li>');
  for (const e of ev.filter(e => e.kind === 'moveReady')) out.push(`<li>🎉 ${SUMMARY_NAME(e.kid)}'s ${fmt(e.cents)} Save withdrawal finished its ${S.settings.coolingDays}-day wait. ${SUMMARY_NAME(e.kid)} can confirm or cancel now.</li>`);
  for (const e of ev.filter(e => e.kind === 'teaserEnded')) out.push(`<li>⭐ ${SUMMARY_NAME(e.kid)} reached the bonus-interest limit — Save drops to ${fmtPct(S.settings.saveAfterBps)} a month.</li>`);
  return out.join('');
}
function demoMenu() {
  sheet(`<div class="sheet-h"><b>🧪 Demo controls</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
  <p class="demo-note">Only for trying out the prototype. These buttons speed up time — they wouldn't exist in the real app.</p>
  <p class="today">Pretend today: <b>${fmtDayLong(S.today)}</b></p>
  <div class="actions"><button class="btn primary" data-act="ff" data-n="week">⏩ Fast-forward 1 week</button><button class="btn primary" data-act="ff" data-n="month">⏭️ Fast-forward 1 month</button></div>
  <p class="fine">1 week pays an allowance. 1 month crosses the 1st, so interest posts and a statement appears. Try 2 weeks (tap twice) to finish a cooling-off wait.</p>
  <div class="hintbox"><b>Demo logins</b><br>Cora <code>1111</code> · Amelia <code>2222</code> · Grown-ups <code>0000</code></div>
  <button class="btn danger wide" data-act="resetAsk">↺ Reset demo</button>`);
}

// ---------- form handlers ----------
function amt(fd, name) { const c = E.parseCents(fd.get(name)); if (c === null || c <= 0) throw new Error('Type an amount like 5 or 5.50'); return c; }
const forms = {
  spendReq(fd) { const k = ui.kid; E.requestSpend(S, { kid: k, cents: amt(fd, 'amt'), what: fd.get('what') }); closeSheet(); toast('Request sent! A grown-up will take a look 💌'); },
  moveSave(fd) { const m = E.requestMove(S, { kid: ui.kid, cents: amt(fd, 'amt') }); closeSheet(); toast('Started the ' + S.settings.coolingDays + '-day wait ⏳'); },
  moveSpend(fd) { const c = amt(fd, 'amt'); E.spendToSave(S, { kid: ui.kid, cents: c }); closeSheet(); toast('Moved ' + fmt(c) + ' to Save 🐷'); },
  goal(fd) { E.addGoal(S, { kid: ui.kid, name: fd.get('name'), cents: amt(fd, 'amt'), emoji: fd.get('emoji') }); closeSheet(); toast('Goal added 🎯'); },
  pMoney(fd) {
    const a = fd.get('action'), args = { kid: fd.get('kid'), bucket: fd.get('bucket'), type: fd.get('type'), cents: amt(fd, 'amt'), note: String(fd.get('note') || '').trim(), by: ui.parent.name };
    ui.pMoney = { kid: args.kid, action: a }; if (a === 'deposit') E.deposit(S, args); else E.withdraw(S, args);
    toast((a === 'deposit' ? 'Deposited ' : 'Withdrew ') + fmt(args.cents) + (a === 'deposit' ? ' for ' : ' from ') + S.kids[args.kid].name);
  },
  settings(fd) {
    const g = (n, f) => { const v = f(fd.get(n)); if (v === null) throw new Error('Check the numbers — use plain numbers like 5 or 0.8'); return v; };
    const capRaw = String(fd.get('mcap') || '').trim();
    const mcap = capRaw === '' ? 0 : E.parseCents(capRaw);
    if (mcap === null || mcap < 0) throw new Error('Match cap should be like 20 or 0');
    E.updateSettings(S, { allowanceCents: g('allow', E.parseCents), allowanceDow: +fd.get('dow'), spendAprBps: g('spend', E.parseBps), saveTeaserBps: g('teaser', E.parseBps), saveAfterBps: g('after', E.parseBps), teaserCapCents: g('cap', E.parseCents), matchBps: +fd.get('match'), matchCapCents: mcap });
    toast('Settings saved ✓');
  },
  sibSend(fd) { const sis = sister(ui.kid); E.siblingSend(S, { from: ui.kid, to: sis.id, cents: amt(fd, 'amt'), note: String(fd.get('note') || '').trim() }); closeSheet(); toast('Sent to ' + sis.name + ' 💌'); },
  sibAsk(fd) { const sis = sister(ui.kid); E.requestSibling(S, { from: ui.kid, to: sis.id, cents: amt(fd, 'amt'), what: fd.get('what') }); closeSheet(); toast('Asked ' + sis.name + ' 💌'); },
  toGive(fd) { const from = fd.get('from'); E.moveToGive(S, { kid: ui.kid, fromBucket: from, cents: amt(fd, 'amt') }); closeSheet(); toast('Moved to Give 💛'); },
  giftSpend(fd) { E.requestGiftSpend(S, { kid: ui.kid, envId: +fd.get('env'), cents: amt(fd, 'amt'), what: fd.get('what') }); closeSheet(); toast('Request sent — a grown-up will take a look 🎁'); },
  donate(fd) { const d = E.requestDonate(S, { kid: ui.kid, charityId: fd.get('cid'), cents: amt(fd, 'amt') }); closeSheet(); toast('Asked a grown-up to donate 💛'); },
  giftEnv(fd) { const kid = fd.get('kid'), forKid = fd.get('forKid'); E.addGiftEnvelope(S, { kid, forKid, occasion: fd.get('occasion'), cents: amt(fd, 'amt'), by: ui.parent.name }); toast('Gift envelope added for ' + S.kids[kid].name + ' (hidden from ' + S.kids[forKid].name + ')'); },
  addGive(fd) { E.addToGive(S, { kid: fd.get('kid'), cents: amt(fd, 'amt'), by: ui.parent.name }); toast('Added to ' + S.kids[fd.get('kid')].name + "'s Give 💛"); },
  charity(fd) { E.upsertCharity(S, { id: fd.get('id') || undefined, name: fd.get('name'), emoji: fd.get('emoji'), blurb: fd.get('blurb') }); closeSheet(); toast('Example charity saved'); },
};

// ---------- actions ----------
const A = {
  home() { ui.screen = 'home'; ui.kid = null; ui.parent = null; ui.stmt = null; ui.pin = ''; ui.pinErr = ''; ui.tab = 'home'; ui.ptab = 'overview'; ui.more = {}; ui.projMode = 'save'; ui.weeklySave = null; },
  pickKid(el) { ui.kid = el.dataset.k; ui.screen = 'pin'; ui.pin = ''; ui.pinErr = ''; },
  parentLogin() { ui.screen = 'parentCode'; ui.pin = ''; ui.pinErr = ''; },
  pickParent(el) { ui.parent = S.parents.find(p => p.id === el.dataset.p); ui.screen = 'parent'; ui.ptab = 'overview'; },
  key(el) {
    if (ui.pin.length >= 4 && el.dataset.v !== 'back') return true; ui.pinErr = '';
    if (el.dataset.v === 'back') ui.pin = ui.pin.slice(0, -1); else ui.pin += el.dataset.v;
    if (ui.pin.length === 4) { render(); setTimeout(() => { const code = ui.screen === 'pin' ? S.kids[ui.kid].pin : S.parentCode; if (ui.pin === code) { if (ui.screen === 'pin') { ui.screen = 'kid'; ui.tab = 'home'; ui.stmt = null; } else ui.screen = 'parentWho'; ui.pin = ''; } else { ui.pinErr = 'Oops, try again'; ui.pin = ''; } render(); }, 180); return true; }
  },
  tab(el) { ui.tab = el.dataset.t; ui.stmt = null; scrollTo(0, 0); },
  ptab(el) { ui.ptab = el.dataset.t; scrollTo(0, 0); },
  more(el) { ui.more[el.dataset.k] = true; },
  split(el) { const k = S.kids[ui.kid]; E.setSplit(S, k.id, k.savePct + +el.dataset.d); persist(); },
  askSpend() { const k = ui.kid; sheet(`<div class="sheet-h"><b>🛍️ Can I spend…?</b><button class="x" data-act="closeSheet">×</button></div><form data-form="spendReq" class="form"><label>How much?</label>${amtField('amt', bal(k, 'spend'))}<label>What for?</label><input name="what" maxlength="40" placeholder="Slime, a book, ice cream…" required><p class="form-err" role="alert"></p><p class="fine">You have ${fmt(bal(k, 'spend'))} in Spend. A grown-up has to say yes.</p><button class="btn primary wide" type="submit">Send request</button></form>`); return true; },
  toSave() { const k = ui.kid; sheet(`<div class="sheet-h"><b>🐷 Move to Save</b><button class="x" data-act="closeSheet">×</button></div><form data-form="moveSpend" class="form"><label>How much?</label>${amtField('amt', bal(k, 'spend'))}<p class="form-err" role="alert"></p><p class="fine">Moving to Save is instant, and Save earns bonus interest!</p><button class="btn primary wide" type="submit">Move it</button></form>`); return true; },
  askMove() { const k = ui.kid, max = E.movableSave(S, k); sheet(`<div class="sheet-h"><b>⏳ Move Save → Spend</b><button class="x" data-act="closeSheet">×</button></div><form data-form="moveSave" class="form"><label>How much?</label>${amtField('amt', max)}<p class="form-err" role="alert"></p><p class="info">You'll wait <b>${S.settings.coolingDays} days</b> (until ${fmtDay(S.today + S.settings.coolingDays)}). The money stays in Save and keeps earning. Then you pick: move it or cancel.</p><button class="btn primary wide" type="submit">Start the wait</button></form>`); return true; },
  newGoal() { sheet(`<div class="sheet-h"><b>🎯 New goal</b><button class="x" data-act="closeSheet">×</button></div><form data-form="goal" class="form"><label>Pick a picture</label><div class="emojis">${['🦄', '🎮', '🎨', '🧸', '🚲', '📚', '🎧', '🏰', '⚽', '🐶', '🧩', '⭐'].map((e, i) => `<label><input type="radio" name="emoji" value="${e}" ${i === 0 ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div><label>What are you saving for?</label><input name="name" maxlength="28" placeholder="New bike" required><label>How much does it cost?</label><div class="amt-in big"><span>$</span><input name="amt" inputmode="decimal" autocomplete="off" placeholder="0.00" required></div><p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Add goal</button></form>`); return true; },
  delGoal(el) { E.removeGoal(S, +el.dataset.g); toast('Goal removed'); },
  confirmMove(el) { const m = S.moves.find(x => x.id === +el.dataset.m); E.confirmMove(S, m.id); toast('Moved ' + fmt(m.cents) + ' to Spend ✅'); },
  cancelMove(el) { E.cancelMove(S, +el.dataset.m); toast('Okay — it stays in Save 🐷'); },
  openStmt(el) { ui.stmt = el.dataset.key; scrollTo(0, 0); },
  closeStmt() { ui.stmt = null; },
  print() { window.print(); return true; },
  decide(el) { const ok = el.dataset.ok === '1'; const r = S.requests.find(x => x.id === +el.dataset.r); E.decideRequest(S, +el.dataset.r, ok, ui.parent.name, ok ? '' : 'Maybe later!'); toast(ok ? (r && r.kind === 'gift' ? 'Approved — taken from the gift envelope 🎁' : 'Approved — taken from Spend ✅') : 'Declined (kid sees “Not this time”)'); },
  decideDon(el) { const ok = el.dataset.ok === '1'; E.decideDonate(S, +el.dataset.d, ok, ui.parent.name); toast(ok ? 'Marked donated — match comes from you, not their balance' : 'Donation cancelled'); },
  decideSib(el) { const ok = el.dataset.ok === '1'; E.decideSibling(S, +el.dataset.r, ok); toast(ok ? 'Paid your sister 💌' : 'Okay, not this time'); },
  sibSend() { const sis = sister(ui.kid), max = bal(ui.kid, 'spend'); sheet(`<div class="sheet-h"><b>💌 Send to ${esc(sis.name)}</b><button class="x" data-act="closeSheet">×</button></div><form data-form="sibSend" class="form"><label>How much? <small>from Spend, instant</small></label>${amtField('amt', max)}<label>What's it for? <small>(optional)</small></label><input name="note" maxlength="40" placeholder="For sharing stickers"><p class="form-err" role="alert"></p><p class="info">This comes out of your Spend right away and shows up in ${esc(sis.name)}'s Spend.</p><button class="btn primary wide" type="submit">Send to ${esc(sis.name)}</button></form>`); return true; },
  sibAsk() { const sis = sister(ui.kid); sheet(`<div class="sheet-h"><b>💌 Ask ${esc(sis.name)} to pay you</b><button class="x" data-act="closeSheet">×</button></div><form data-form="sibAsk" class="form"><label>How much?</label>${amtField('amt', 2000)}<label>What for?</label><input name="what" maxlength="40" placeholder="Ice cream I bought you" required><p class="form-err" role="alert"></p><p class="fine">${esc(sis.name)} can accept or decline. A grown-up does not have to approve it.</p><button class="btn primary wide" type="submit">Send the ask</button></form>`); return true; },
  toGive(el) { const from = el.dataset.from, max = from === 'save' ? E.movableSave(S, ui.kid) : bal(ui.kid, from); sheet(`<div class="sheet-h"><b>💛 Move ${from === 'save' ? 'Save' : 'Spend'} → Give</b><button class="x" data-act="closeSheet">×</button></div><form data-form="toGive" class="form"><input type="hidden" name="from" value="${from}"><label>How much?</label>${amtField('amt', max)}<p class="form-err" role="alert"></p><p class="info">${from === 'save' ? 'This leaves Save right away and <b>stops earning interest</b>.' : 'This leaves Spend right away.'} Grown-ups can match money you give from your own money.</p><button class="btn primary wide" type="submit">Move to Give</button></form>`); return true; },
  askGift(el) { const env = S.envelopes.find(e => e.id === +el.dataset.e), who = S.kids[env.forKid], max = E.envBalance(S, env.id); sheet(`<div class="sheet-h"><b>🎁 Spend from ${esc(env.title)}</b><button class="x" data-act="closeSheet">×</button></div><form data-form="giftSpend" class="form"><input type="hidden" name="env" value="${env.id}"><label>How much?</label>${amtField('amt', max)}<label>What is the gift?</label><input name="what" maxlength="40" placeholder="A dinosaur book" required><p class="form-err" role="alert"></p><p class="info">A grown-up has to say yes. ${esc(who.name)} won't see this envelope.</p><button class="btn primary wide" type="submit">Ask to spend it</button></form>`); return true; },
  pickCharity(el) {
    const ch = S.charities.find(c => String(c.id) === String(el.dataset.id)); const give = E.giveSplit(S, ui.kid);
    if (give.total <= 0) { toast('Move some money into Give first, or ask a grown-up to add some.', true); return true; }
    const preview = (cents) => { const kidC = Math.min(cents, give.fromKid), par = cents - kidC, match = E.matchEstimate(S, ui.kid, kidC); return E.donationCaption({ cents, kidCents: kidC, parentGiveCents: par, matchCents: match, charityName: ch.name }, 'a grown-up'); };
    sheet(`<div class="sheet-h"><b>${ch.emoji} ${esc(ch.name)}</b><button class="x" data-act="closeSheet">×</button></div>
      ${ch.example ? '<p class="demo-note">Example charity — not a real organization (yet).</p>' : ''}
      <p class="muted">${esc(ch.blurb)}</p>
      <form data-form="donate" class="form"><input type="hidden" name="cid" value="${esc(ch.id)}"><label>How much from Give?</label>${amtField('amt', give.total)}
      <p class="info" id="don-preview">${esc(preview(Math.min(give.total, give.fromKid || give.total)))}</p>
      <p class="form-err" role="alert"></p><p class="fine">You have ${fmt(give.total)} in Give (you put in ${fmt(give.fromKid)}). A grown-up marks it donated after they give for real.</p>
      <button class="btn primary wide" type="submit">Ask to donate</button></form>`);
    const inp = document.querySelector('#sheet-root input[name=amt]');
    if (inp) inp.addEventListener('input', () => { const c = E.parseCents(inp.value); const p = document.getElementById('don-preview'); if (p && c) p.textContent = preview(Math.min(c, give.total)); });
    return true;
  },
  editCharity(el) {
    const c = el.dataset.id ? S.charities.find(x => String(x.id) === String(el.dataset.id)) : { name: 'Example ', emoji: '💛', blurb: '' };
    sheet(`<div class="sheet-h"><b>${c.id ? 'Edit example charity' : 'New example charity'}</b><button class="x" data-act="closeSheet">×</button></div>
      <form data-form="charity" class="form">${c.id ? `<input type="hidden" name="id" value="${esc(c.id)}">` : ''}
      <label>Picture</label><div class="emojis">${['🌳','🐾','📚','💛','🌍','🏥','🎨','🥣','🧒','⭐'].map(e => `<label><input type="radio" name="emoji" value="${e}" ${e === (c.emoji || '💛') ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div>
      <label>Name <small>(must start with “Example”)</small></label><input name="name" maxlength="40" value="${esc(c.name || 'Example ')}" required>
      <label>Kid-friendly description</label><input name="blurb" maxlength="80" value="${esc(c.blurb || '')}" placeholder="They help kids in a simple way." required>
      <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Save card</button></form>`);
    return true;
  },
  delCharity(el) { E.removeCharity(S, el.dataset.id); toast('Example card removed'); },

  pAction(el) { const f = el.closest('form'), fd = new FormData(f); ui.pMoney = { kid: fd.get('kid'), action: fd.get('action') }; },
  quickMoney(el) { ui.pMoney = { kid: el.dataset.k, action: el.dataset.a }; ui.ptab = 'money'; scrollTo(0, 0); },
  fill(el) { const i = el.closest('form').querySelector('input[name=amt]'); i.value = el.dataset.v; i.focus(); return true; },
  demoMenu() { demoMenu(); return true; },
  closeSheet() { closeSheet(); return true; },
  closeSheetBack(el, e) { if (e.target === el) closeSheet(); return true; },
  ff(el) { const ev = el.dataset.n === 'week' ? E.advanceDays(S, 7) : E.advanceMonth(S); persist(); render(); sheet(`<div class="sheet-h"><b>⏩ Now it's ${fmtDayLong(S.today)}</b><button class="x" data-act="closeSheet">×</button></div><p class="demo-note">While time zoomed ahead:</p><ul class="summary">${summarize(ev)}</ul><button class="btn primary wide" data-act="closeSheet">Cool, show me</button>`); return true; },
  resetAsk() { sheet(`<div class="sheet-h"><b>Reset the demo?</b><button class="x" data-act="closeSheet">×</button></div><p>This wipes everything you tried and puts back the starting demo history.</p><div class="actions"><button class="btn danger" data-act="reset">Yes, reset</button><button class="btn" data-act="closeSheet">Cancel</button></div>`); return true; },
  reset() { S = freshState(); persist(); A.home(); closeSheet(); toast('Demo reset ↺'); },
  themeMenu() {
    const p = themePref();
    const opt = (id, ic, label, sub) => `<button class="${p === id ? 'on' : ''}" data-act="setTheme" data-t="${id}">${ic} <b>${label}</b><div class="muted" style="margin:0">${sub}</div></button>`;
    sheet(`<div class="sheet-h"><b>☀️ Color theme</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
      <div class="theme-opts">${opt('light', '☀️', 'Light', 'Always use the sunny look')}
      ${opt('dark', '🌙', 'Dark', 'Always use the nighttime look')}
      ${opt('auto', '📱', 'Auto', 'Match this iPad or phone')}</div>`);
    return true;
  },
  setTheme(el) { try { localStorage.setItem(THEME_KEY, el.dataset.t); } catch (e) {} applyTheme(); closeSheet(); toast(el.dataset.t === 'auto' ? 'Theme follows this device' : 'Theme set to ' + el.dataset.t); return true; },
  projMode(el) { ui.projMode = el.dataset.m; },
  projSave(el) {
    ui.weeklySave = +el.value;
    const box = document.getElementById('proj-live');
    if (box && ui.kid) box.innerHTML = projInner(S.kids[ui.kid]);
    const cap = S.settings.allowanceCents, v = weeklySaveFor(S.kids[ui.kid]);
    const lab = el.previousElementSibling; if (lab && lab.tagName === 'LABEL') lab.innerHTML = 'Each week, put this much in Save <b>' + fmt(v) + '</b>';
    const nums = el.nextElementSibling; if (nums && nums.classList.contains('split-nums')) nums.innerHTML = `<span class="sp">💸 Spend <b>${fmt(cap - v)}</b></span><span class="sv">🐷 Save <b>${fmt(v)}</b></span>`;
    return true;
  },
};



function render() {
  const app = $('#app'); const scr = ui.screen; let html;
  if (scr === 'home') html = viewHome(); else if (scr === 'pin') html = viewPin(); else if (scr === 'parentCode') html = viewParentCode(); else if (scr === 'parentWho') html = viewParentWho();
  else if (scr === 'kid') { const k = S.kids[ui.kid]; html = kidShell({ home: kidHome, spend: kidSpend, save: kidSave, give: kidGive, grow: kidGrow, stmts: kidStmts }[ui.tab](k)); }
  else html = parentShell({ overview: pOverview, requests: pRequests, money: pMoney, settings: pSettings }[ui.ptab]());
  app.className = 'screen-' + scr; app.innerHTML = html;
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.matches('input, select, textarea')) return;
  const f = A[el.dataset.act]; if (!f) return; let skip = false;
  try { skip = f(el, e) === true; } catch (err) { toast(err.message, true); }
  persist(); if (!skip) render();
});
document.addEventListener('change', e => { if (e.target.matches('input[data-act=pAction]')) { A.pAction(e.target); render(); } });
document.addEventListener('input', e => {
  const el = e.target.closest('[data-act=projSave]'); if (!el) return;
  try { A.projSave(el); } catch (err) { toast(err.message, true); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  try { forms[f.dataset.form](new FormData(f)); persist(); render(); } catch (err) { const p = f.querySelector('.form-err'); if (p) p.textContent = err.message; else toast(err.message, true); }
});
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js?v=2').catch(() => {});
window.__bank = { get state() { return S; }, ui, E, render, applyTheme, setTheme: t => { try { localStorage.setItem(THEME_KEY, t); } catch (e) {} applyTheme(); } };
