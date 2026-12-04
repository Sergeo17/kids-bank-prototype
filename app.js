import * as E from './engine.js';
const { fmt, fmtSigned, fmtDay, fmtDayShort, fmtDayLong, fmtPct } = E;

const KEY = 'bank-of-oink-demo-v1';
const BRAND = 'Bank of Oink';
const realToday = () => { const n = new Date(); return E.fromYMD(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
const freshState = () => E.seed(realToday());
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 1 && s.kids) return s; } } catch (e) {}
  return freshState();
}
let S = load();
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
persist();

const ui = { screen: 'home', kid: null, tab: 'home', parent: null, ptab: 'overview', stmt: null, pin: '', pinErr: '', more: {}, pMoney: { kid: 'cora', action: 'deposit' } };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kidList = () => S.kidOrder.map(k => S.kids[k]);
const bal = (k, b) => E.balance(S, k, b);
const avatar = (k, cls = '') => `<span class="avatar ${cls}" style="--c:${k.color}" aria-hidden="true">${k.emoji}</span>`;
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const dayWord = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days';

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

// ---------- screens ----------
function viewHome() {
  const kids = kidList().map(k => `<button class="kid-pick" data-act="pickKid" data-k="${k.id}" style="--c:${k.color}">${avatar(k, 'xl')}<b>${k.name}</b><small>Tap to open my bank</small></button>`).join('');
  return `<main class="home"><header class="brand"><div class="logo">🐷</div><h1>${BRAND}</h1><p>Your family's own piggy bank</p></header>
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
  const k = S.kids[ui.kid]; const tabs = [['home', '🏠', 'Home'], ['spend', '💸', 'Spend'], ['save', '🐷', 'Save'], ['stmts', '📄', 'Statements']];
  const waiting = E.waitingMoves(S, k.id).filter(m => E.moveReady(S, m)).length;
  return `<div class="shell kid" style="--c:${k.color}"><header class="top">${avatar(k)}<div><b>Hi ${k.name}!</b><small>${fmtDayLong(S.today)}</small></div><button class="pill" data-act="home">Log out</button></header>
  <div class="content">${inner}</div>
  <nav class="tabs">${tabs.map(([id, ic, l]) => `<button class="${ui.tab === id ? 'on' : ''}" data-act="tab" data-t="${id}"><span>${ic}</span>${l}${id === 'save' && waiting ? '<em class="badge">!</em>' : ''}</button>`).join('')}</nav></div>`;
}

function kidHome(k) {
  const sp = bal(k.id, 'spend'), sv = bal(k.id, 'save'), pend = S.requests.filter(r => r.kid === k.id && r.status === 'pending').length;
  const ready = E.waitingMoves(S, k.id).filter(m => E.moveReady(S, m));
  const lp = lastPayday(k.id), split = E.allowanceSplit(S, k.id), nd = E.nextAllowanceDay(S);
  const banners = (ready.length ? `<button class="banner good" data-act="tab" data-t="save">🎉 Your Save money is ready to move! Tap to decide.</button>` : '') + (pend ? `<button class="banner" data-act="tab" data-t="spend">⏳ ${plural(pend, 'request')} waiting for a grown-up</button>` : '');
  return `${banners}
  <section class="total"><small>All my money</small><div class="big">${fmt(sp + sv)}</div></section>
  <div class="grid2">
   <button class="bucket spend" data-act="tab" data-t="spend"><span class="b-ic">💸</span><small>Spend</small><div class="num">${fmt(sp)}</div><em>for things I want now</em></button>
   <button class="bucket save" data-act="tab" data-t="save"><span class="b-ic">🐷</span><small>Save</small><div class="num">${fmt(sv)}</div><em>growing super fast ⭐</em></button>
  </div>
  <section class="card interest"><div class="card-h"><b>🌱 Interest earned</b><span class="chip">free money!</span></div><div class="big sm">${fmt(E.interestEarned(S, k.id))}</div>
   <p class="muted">${lp ? `Last payday ${fmtDayShort(lp.day)}: <b class="pos">+${fmt(lp.cents)}</b> · ` : ''}Next payday <b>${fmtDayShort(E.nextInterestDay(S))}</b> (about <b class="pos">+${fmt(estNext(k.id))}</b>)</p>${teaserBlock(k.id)}</section>
  <section class="card"><div class="card-h"><b>💵 My weekly allowance</b><span class="chip">${fmt(S.settings.allowanceCents)}</span></div>
   <p class="muted">Every ${E.DOWS[S.settings.allowanceDow]}. Next one: <b>${fmtDay(nd)}</b> (${dayWord(nd - S.today)})</p>
   <p class="split-say">You choose how it splits!<small> Tap + for more Save, − for more Spend</small></p>
   <div class="split"><button class="round" data-act="split" data-d="-10" aria-label="Less to Save">−</button><div class="split-bar"><i style="width:${k.savePct}%"></i></div><button class="round" data-act="split" data-d="10" aria-label="More to Save">+</button></div>
   <div class="split-nums"><span class="sp">💸 Spend <b>${fmt(split.spend)}</b></span><span class="sv">🐷 Save <b>${fmt(split.save)}</b></span></div></section>
  <section class="card"><div class="card-h"><b>Latest</b></div>${txList(kidTxs(k.id), 'home-' + k.id)}</section>`;
}
function kidSpend(k) {
  const sp = bal(k.id, 'spend'), reqs = S.requests.filter(r => r.kid === k.id).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || b.id - a.id).slice(0, 6);
  const rr = reqs.map(r => `<li class="req ${r.status}"><span class="tx-ic">${r.status === 'pending' ? '⏳' : r.status === 'approved' ? '✅' : '💛'}</span><div class="tx-m"><b>${esc(r.what)}</b><small>${r.status === 'pending' ? 'Waiting for a grown-up' : r.status === 'approved' ? 'Approved by ' + esc(r.decidedBy) : 'Not this time' + (r.note ? ' — ' + esc(r.note) : '')} · ${fmtDayShort(r.day)}</small></div><span class="amt">${fmt(r.cents)}</span></li>`).join('');
  return `<section class="hero spend"><small>💸 Spend</small><div class="big">${fmt(sp)}</div><p>Earns <b>${fmtPct(S.settings.spendAprBps)} a year</b>, paid on the 1st (about <b>${fmt(E.spendInterestFor(S, sp))}</b> if nothing changes)</p></section>
  <div class="actions"><button class="btn primary" data-act="askSpend">🛍️ Can I spend…?</button><button class="btn" data-act="toSave">🐷 Move to Save</button></div>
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
function kidStmts(k) {
  if (ui.stmt) return viewStatement(k, ui.stmt);
  const rows = E.statementMonths(S, k.id).map(key => { const st = E.statement(S, k.id, key); return `<button class="stmt-row" data-act="openStmt" data-key="${key}"><span class="tx-ic">📄</span><div class="tx-m"><b>${E.monthLabel(key)}</b><small>${st.partial ? 'Month so far' : 'Ready to read'} · interest ${fmt(st.total.interest)}</small></div><span class="amt">${fmt(st.total.closing)}</span></button>`; }).join('');
  return `<h2 class="h2">📄 My statements</h2><p class="muted">A new one shows up every month. Tap one to read it.</p><div class="stmt-list">${rows}</div>`;
}
function viewStatement(k, key) {
  const st = E.statement(S, k.id, key);
  const row = (l, f, cls = '') => `<tr class="${cls}"><th>${l}</th>${['spend', 'save', 'total'].map(b => `<td class="${st[b][f] < 0 ? 'neg' : ''}">${f === 'opening' || f === 'closing' ? fmt(st[b][f]) : fmtSigned(st[b][f])}</td>`).join('')}</tr>`;
  const endLbl = st.partial ? 'Today, ' + fmtDayShort(S.today) : fmtDayShort(st.endDay);
  return `<div class="stmt-wrap"><div class="no-print stmt-bar"><button class="back inline" data-act="closeStmt">‹ All statements</button><button class="pill" data-act="print">🖨️ Print</button></div>
  <article class="stmt-paper"><header><div><b class="brand-s">🐷 ${BRAND}</b><small>Monthly statement</small></div><div class="r"><b>${E.monthLabel(key)}</b><small>${k.name}</small></div></header>
  ${st.partial ? `<p class="partial">This month isn't over yet — numbers are through ${endLbl}.</p>` : ''}
  <table class="stmt"><thead><tr><th></th><th>💸 Spend</th><th>🐷 Save</th><th>Total</th></tr></thead><tbody>
   ${row('Opening balance', 'opening')}${row('Deposits', 'deposits')}${row('Spending', 'spending')}${row('🌱 Interest earned', 'interest', 'hl')}${row('Moved between', 'moved')}${row('Closing balance', 'closing', 'tot')}</tbody></table>
  <div class="interest-callout">🌱 You earned <b>${fmt(st.total.interest)}</b> in interest this month!</div>
  <h3>What happened</h3><ul class="txs">${st.txs.slice().reverse().map(t => txRow(t, null).replace('</small>', ' · ' + (t.bucket === 'spend' ? 'Spend' : 'Save') + '</small>')).join('') || '<li class="empty">Nothing this month</li>'}</ul>
  <p class="fine">Pretend money kept in the family ledger. Allowances and interest are posted automatically.</p></article></div>`;
}

// ---------- parent ----------
function parentShell(inner) {
  const pend = S.requests.filter(r => r.status === 'pending').length;
  const tabs = [['overview', '🏠', 'Overview'], ['requests', '✅', 'Requests'], ['money', '💵', 'Money'], ['settings', '⚙️', 'Settings']];
  return `<div class="shell parent"><header class="top"><span class="avatar" style="--c:#8f7cff">${ui.parent.emoji}</span><div><b>Parent mode · ${ui.parent.name}</b><small>${fmtDayLong(S.today)}</small></div><button class="pill" data-act="home">Lock</button></header>
  <div class="content">${inner}</div><nav class="tabs">${tabs.map(([id, ic, l]) => `<button class="${ui.ptab === id ? 'on' : ''}" data-act="ptab" data-t="${id}"><span>${ic}</span>${l}${id === 'requests' && pend ? `<em class="badge">${pend}</em>` : ''}</button>`).join('')}</nav></div>`;
}
const who = t => t.by;
function pOverview() {
  const owed = kidList().reduce((a, k) => a + E.totalBalance(S, k.id), 0);
  const cards = kidList().map(k => { const sp = bal(k.id, 'spend'), sv = bal(k.id, 'save'), w = E.waitingMoves(S, k.id);
    return `<section class="card kid-card" style="--c:${k.color}"><div class="card-h"><span class="who">${avatar(k)}<b>${k.name}</b><small>${k.grade}</small></span><b class="num-s">${fmt(sp + sv)}</b></div>
    <div class="mini2"><div><small>💸 Spend</small><b>${fmt(sp)}</b></div><div><small>🐷 Save</small><b>${fmt(sv)}</b></div><div><small>🌱 Interest earned</small><b>${fmt(E.interestEarned(S, k.id))}</b></div></div>
    ${teaserBlock(k.id)}
    <p class="muted">Allowance split: Save <b>${fmt(E.allowanceSplit(S, k.id).save)}</b> / Spend <b>${fmt(E.allowanceSplit(S, k.id).spend)}</b> · ${w.length ? w.map(m => E.moveReady(S, m) ? `Save→Spend ${fmt(m.cents)} <b>ready for ${k.name} to confirm</b>` : `Save→Spend ${fmt(m.cents)}: ${plural(E.moveDaysLeft(S, m), 'day')} left`).join('; ') : 'No Save withdrawals waiting'}</p>
    <div class="actions"><button class="btn small" data-act="quickMoney" data-k="${k.id}" data-a="deposit">+ Deposit</button><button class="btn small" data-act="quickMoney" data-k="${k.id}" data-a="withdraw">− Withdraw</button></div></section>`; }).join('');
  const feed = S.txs.slice().sort((a, b) => b.day - a.day || b.id - a.id);
  return `<section class="total parent-total"><small>The bank holds IOUs for the kids totaling</small><div class="big">${fmt(owed)}</div><p class="muted">Pretend money — you pay it out when you choose (store, Apple Cash).</p></section><div class="kidcards">${cards}</div>
  <section class="card"><div class="card-h"><b>Recent activity</b></div><ul class="txs">${feed.slice(0, ui.more.pfeed ? 40 : 8).map(t => txRow(t, x => S.kids[t.kid].name + (x.by && x.by !== S.kids[t.kid].name ? ' · ' + x.by : ''))).join('')}</ul>${!ui.more.pfeed ? '<button class="link" data-act="more" data-k="pfeed">Show more</button>' : ''}</section>`;
}
function pRequests() {
  const pend = S.requests.filter(r => r.status === 'pending').sort((a, b) => a.id - b.id), done = S.requests.filter(r => r.status !== 'pending').sort((a, b) => b.id - a.id).slice(0, 6);
  const card = r => { const k = S.kids[r.kid]; return `<li class="preq" style="--c:${k.color}">${avatar(k)}<div class="tx-m"><b>${k.name} wants to spend ${fmt(r.cents)} on “${esc(r.what)}”</b><small>Asked ${fmtDay(r.day)} · ${k.name}'s Spend balance ${fmt(bal(k.id, 'spend'))}</small></div><div class="actions tight"><button class="btn primary small" data-act="decide" data-r="${r.id}" data-ok="1">Approve</button><button class="btn small" data-act="decide" data-r="${r.id}" data-ok="0">Not now</button></div></li>`; };
  const moves = S.moves.filter(m => m.status === 'waiting').map(m => { const k = S.kids[m.kid]; return `<li class="tx"><span class="tx-ic">⏳</span><div class="tx-m"><b>${k.name}: ${fmt(m.cents)} Save → Spend</b><small>${E.moveReady(S, m) ? 'Ready — waiting for ' + k.name + ' to confirm' : plural(E.moveDaysLeft(S, m), 'day') + ' left in the wait'} · no parent approval needed</small></div></li>`; }).join('');
  return `<h2 class="h2">Spend requests</h2><ul class="txs preqs">${pend.map(card).join('') || '<li class="empty">All caught up 🎉</li>'}</ul>
  <h2 class="h2">Kids' Save withdrawals</h2><p class="muted">Kids confirm these themselves after ${S.settings.coolingDays} days.</p><ul class="txs">${moves || '<li class="empty">None waiting</li>'}</ul>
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
   <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Save settings</button></form></section>
  <section class="card"><b>How the rules work</b><ul class="rules"><li>Interest posts on the <b>1st of each month</b>, on each bucket's balance at that moment, rounded to the nearest cent.</li><li>Spend: ${fmtPct(s.spendAprBps)} a year ÷ 12 = <b>${(s.spendAprBps / 1200).toFixed(3).replace(/0+$/, '')}% a month</b>.</li><li>Save: ${fmtPct(s.saveTeaserBps)} a month until a kid's lifetime Save interest reaches ${fmt(s.teaserCapCents)}; then ${fmtPct(s.saveAfterBps)} a month. The month that crosses the line is still paid at the bonus rate.</li><li>Save → Spend takes ${s.coolingDays} days; the kid confirms or cancels. Spend → Save is instant.</li><li>Changing a rate affects future interest only.</li></ul></section>`;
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
    E.updateSettings(S, { allowanceCents: g('allow', E.parseCents), allowanceDow: +fd.get('dow'), spendAprBps: g('spend', E.parseBps), saveTeaserBps: g('teaser', E.parseBps), saveAfterBps: g('after', E.parseBps), teaserCapCents: g('cap', E.parseCents) });
    toast('Settings saved ✓');
  },
};

// ---------- actions ----------
const A = {
  home() { ui.screen = 'home'; ui.kid = null; ui.parent = null; ui.stmt = null; ui.pin = ''; ui.pinErr = ''; ui.tab = 'home'; ui.ptab = 'overview'; ui.more = {}; },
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
  decide(el) { const ok = el.dataset.ok === '1'; E.decideRequest(S, +el.dataset.r, ok, ui.parent.name, ok ? '' : 'Maybe later!'); toast(ok ? 'Approved — taken from Spend ✅' : 'Declined (kid sees “Not this time”)'); },
  pAction(el) { const f = el.closest('form'), fd = new FormData(f); ui.pMoney = { kid: fd.get('kid'), action: fd.get('action') }; },
  quickMoney(el) { ui.pMoney = { kid: el.dataset.k, action: el.dataset.a }; ui.ptab = 'money'; scrollTo(0, 0); },
  fill(el) { const i = el.closest('form').querySelector('input[name=amt]'); i.value = el.dataset.v; i.focus(); return true; },
  demoMenu() { demoMenu(); return true; },
  closeSheet() { closeSheet(); return true; },
  closeSheetBack(el, e) { if (e.target === el) closeSheet(); return true; },
  ff(el) { const ev = el.dataset.n === 'week' ? E.advanceDays(S, 7) : E.advanceMonth(S); persist(); render(); sheet(`<div class="sheet-h"><b>⏩ Now it's ${fmtDayLong(S.today)}</b><button class="x" data-act="closeSheet">×</button></div><p class="demo-note">While time zoomed ahead:</p><ul class="summary">${summarize(ev)}</ul><button class="btn primary wide" data-act="closeSheet">Cool, show me</button>`); return true; },
  resetAsk() { sheet(`<div class="sheet-h"><b>Reset the demo?</b><button class="x" data-act="closeSheet">×</button></div><p>This wipes everything you tried and puts back the starting demo history.</p><div class="actions"><button class="btn danger" data-act="reset">Yes, reset</button><button class="btn" data-act="closeSheet">Cancel</button></div>`); return true; },
  reset() { S = freshState(); persist(); A.home(); closeSheet(); toast('Demo reset ↺'); },
};

function render() {
  const app = $('#app'); const scr = ui.screen; let html;
  if (scr === 'home') html = viewHome(); else if (scr === 'pin') html = viewPin(); else if (scr === 'parentCode') html = viewParentCode(); else if (scr === 'parentWho') html = viewParentWho();
  else if (scr === 'kid') { const k = S.kids[ui.kid]; html = kidShell({ home: kidHome, spend: kidSpend, save: kidSave, stmts: kidStmts }[ui.tab](k)); }
  else html = parentShell({ overview: pOverview, requests: pRequests, money: pMoney, settings: pSettings }[ui.ptab]());
  app.className = 'screen-' + scr; app.innerHTML = html;
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.matches('input')) return;
  const f = A[el.dataset.act]; if (!f) return; let skip = false;
  try { skip = f(el, e) === true; } catch (err) { toast(err.message, true); }
  persist(); if (!skip) render();
});
document.addEventListener('change', e => { if (e.target.matches('input[data-act=pAction]')) { A.pAction(e.target); render(); } });
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  try { forms[f.dataset.form](new FormData(f)); persist(); render(); } catch (err) { const p = f.querySelector('.form-err'); if (p) p.textContent = err.message; else toast(err.message, true); }
});
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__bank = { get state() { return S; }, ui, E, render };
