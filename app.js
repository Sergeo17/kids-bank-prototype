import * as E from './engine.js?v=18';
import { installExt } from './ext.js?v=18';
import { API_URL, APPLE_CLIENT_ID, APPLE_REDIRECT_URI, GOOGLE_CLIENT_ID, APP_VERSION } from './config.js?v=18';
const { fmt, fmtSigned, fmtDay, fmtDayShort, fmtDayLong, fmtPct } = E;

let X = null; // ext.js (admin page + feedback), installed after A and forms exist
const KEY = 'piggy-bank-demo-v1';
const KEY_OLD = 'bank-of-oink-demo-v1';
const BRAND = 'Centsible Kids';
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
// ---------- device setup: demo vs. our real family bank ----------
const DEVICE_KEY = 'piggy-bank-device-v1', SESSION_KEY = 'piggy-bank-session-v1', PROFILES_KEY = 'piggy-bank-profiles-v1';
// v12: the family bank API (no more Apps Script / family code). ?api= overrides it for local testing.
// ?api= is a local-testing knob only (localhost); a link can never point a device at another server.
const API_OVERRIDE = (() => { try { const a = new URLSearchParams(location.search).get('api') || ''; return /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(a) ? a.replace(/\/$/, '') : ''; } catch (e) { return ''; } })();
const getJSON = (k, st = localStorage) => { try { return JSON.parse(st.getItem(k) || 'null'); } catch (e) { return null; } };
const setJSON = (k, v, st = localStorage) => { try { if (v == null) st.removeItem(k); else st.setItem(k, JSON.stringify(v)); } catch (e) {} };
let dev = getJSON(DEVICE_KEY);            // { mode: 'demo' | 'real', v: 2, apiUrl, familyId, deviceToken, real? }
// Devices set up for the old Apps Script bank (family code) start fresh.
if (dev && dev.mode === 'real' && dev.v !== 2) { dev = null; setJSON(DEVICE_KEY, null); setJSON(SESSION_KEY, null); setJSON(PROFILES_KEY, null); }
if (dev && dev.mode === 'demo' && dev.real && dev.real.v !== 2) { dev.real = null; setJSON(DEVICE_KEY, dev); }
/* Demo is opt-in per version. A demo (or leftover local-only v17 data) from an older version never shows up as a family:
   it is dropped once, and the device falls back to the real session it came from, or to the welcome screen. */
const DEMO_V = 3, LEGACY_KEY = 'piggy-bank-legacy-v3';
if (dev && dev.mode === 'demo' && dev.demoV !== DEMO_V) { dev = dev.real && dev.real.v === 2 ? dev.real : null; setJSON(DEVICE_KEY, dev); }
if (!(dev && dev.mode === 'demo')) { try { if (!localStorage.getItem(LEGACY_KEY) || localStorage.getItem(KEY) || localStorage.getItem(KEY_OLD)) { localStorage.removeItem(KEY); localStorage.removeItem(KEY_OLD); localStorage.setItem(LEGACY_KEY, '1'); } } catch (e) {} }
const isReal = () => !!(dev && dev.mode === 'real');
const isDemo = () => !!(dev && dev.mode === 'demo' && dev.demoV === DEMO_V);
const apiBase = () => (isReal() && dev.apiUrl) || API_OVERRIDE || API_URL;
const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
let sess = isReal() ? getJSON(SESSION_KEY) : null;   // { token, role, kid, parent, exp }
if (sess && !(sess.exp > Date.now())) { sess = null; setJSON(SESSION_KEY, null); }
let profiles = isReal() ? getJSON(PROFILES_KEY) : null;
function profileState(p) {
  const s = E.newState(realToday());
  p = p || { kids: [], parents: [] };
  s.kids = {}; p.kids.forEach(k => { s.kids[k.id] = { ...k, grade: '', savePct: 50 }; });
  s.kidOrder = p.kids.map(k => k.id); s.parents = p.parents; s.charities = []; s.real = true; delete s.parentCode;
  s.settings.choresOn = !!(p.features && p.features.chores); s.settings.giftsOn = !!(p.features && p.features.gifts); // so the welcome screen knows before anyone signs in
  return s;
}
let S = isDemo() ? load() : profileState(profiles);
const persist = () => { if (!isDemo()) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
persist();

const ui = { screen: dev ? 'home' : 'welcome', busy: false, dirty: false, setupApi: '', parentPick: null, kid: null, tab: 'home', parent: null, ptab: 'overview', pKid: null, stmt: null, pin: '', pinErr: '', more: {}, pMoney: { kid: null, action: 'deposit' }, projMode: 'save', weeklySave: null, extraSave: 0, charity: null, invite: '', signup: null, setupStep: '', inviteRec: null, familyName: '', identities: null, identLoading: false };
try { ui.invite = (new URLSearchParams(location.search).get('invite') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 11); } catch (e) {}
if (ui.invite && !(isReal() && sess && sess.role === 'parent')) ui.screen = 'welcome';
try { const su = getJSON('piggy-bank-signup-v1', sessionStorage); if (su && su.exp > Date.now()) { ui.signup = su; if (!sess) { ui.screen = 'setup'; ui.setupStep = 'family'; } } } catch (e) {}
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kidList = () => S.kidOrder.map(k => S.kids[k]);
const sister = kid => S.kids[E.siblingOf(S, kid)];
const parentPeek = () => ui.screen === 'parent' && !!(ui.pKid && S.kids[ui.pKid]);
const EMOJI_KEY = 'piggy-bank-emoji-v1';
const KID_EMOJIS = E.KID_EMOJIS;
const PARENT_EMOJIS = E.PARENT_EMOJIS;
function emojiOverrides() { return getJSON(EMOJI_KEY) || {}; }
function applyEmojiOverrides() {
  const o = emojiOverrides();
  Object.keys(o).forEach(id => { if (S.kids && S.kids[id] && o[id]) S.kids[id].emoji = o[id]; });
}
function rememberEmoji(kid, emoji) {
  const o = emojiOverrides(); o[kid] = emoji; setJSON(EMOJI_KEY, o);
  if (S.kids[kid]) S.kids[kid].emoji = emoji;
}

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
}
applyTheme();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themePref() === 'auto') applyTheme(); }); } catch (e) {}

function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(toast._t); toast._t = setTimeout(() => t.className = 'toast', 2800); }

// ---------- small components ----------
const PASS_LEN_KEY = 'piggy-bank-pass-len-v1';
/* "Remember this device" (parents): a long-lived device token from the server lives in localStorage (first-party; cross-site
   cookies from the API host are unreliable on iOS). The parent opens the app with their own PIN. Locking = ending the short
   session (the remembered token stays), so kids on a shared device cannot reach parent mode without the PIN. */
const REMEMBER_KEY = 'piggy-bank-remember-v1', AUTOLOCK_KEY = 'piggy-bank-autolock-v1', ACTIVE_KEY = 'piggy-bank-active-v1';
let rem = getJSON(REMEMBER_KEY);   // { token, rid, parent, name, familyId, pinLen }
const remOk = () => !!(rem && rem.token && isReal() && dev && dev.familyId === rem.familyId);
const AUTOLOCK_CHOICES = [5, 15, 30, 60];
const autoLockMin = () => { const n = getJSON(AUTOLOCK_KEY); return AUTOLOCK_CHOICES.includes(n) ? n : 15; };
const weakParentPinClient = p => { if (!/^\d{4,6}$/.test(p)) return true; const d = p.split('').map(Number); if (d.every(x => x === d[0])) return true; const st = d[1] - d[0]; if ((st === 1 || st === -1) && d.every((x, i) => !i || x - d[i - 1] === st)) return true; const h = p.length / 2; return (p.length % 2 === 0 && p.slice(0, h) === p.slice(h)); };
let lastTouchA = 0, lastProfAt = 0;
function touchActive() { const n = Date.now(); if (n - lastTouchA < 4000) return; lastTouchA = n; if (sess && sess.role === 'parent') { try { localStorage.setItem(ACTIVE_KEY, String(n)); } catch (e) {} } }
const parentIdleMs = () => Date.now() - (+localStorage.getItem(ACTIVE_KEY) || 0);
function clearRemember() { rem = null; setJSON(REMEMBER_KEY, null); }
/** End the parent's short session and ask for the PIN (or Google when this device is not remembered). */
function lockNow(msg) {
  if (!sess || sess.role !== 'parent') return;
  const t = sess.token; apiCall('logout', { token: t }).catch(() => {});
  sess = null; setJSON(SESSION_KEY, null); ui.identities = null; ui.parent = null; ui.pKid = null; ui.pMoney = null; ui.tour = null;
  try { S = profileState(profiles); } catch (e) {}
  if (kioskSticky()) { goKiosk(); render(); return; } // the kiosk never drops to "Who is using": the session ends quietly, the board keeps running on the device
  closeSheet(); ui.screen = 'home'; ui.pin = ''; ui.pinErr = ''; ui.parentPick = null;
  if (msg) toast(msg); render();
}
function checkAutoLock() { if (remOk() && sess && sess.role === 'parent' && parentIdleMs() > autoLockMin() * 60000) lockNow('Locked after a break 🔒'); }
const passLenIgnore = new Set();
function parentPassLen(id) {
  const map = getJSON(PASS_LEN_KEY) || {};
  const n = id != null ? +map[id] : 0;
  return (n >= 6 && n <= 12) ? n : null;
}
function rememberParentPassLen(id, len) {
  if (!id || len < 6 || len > 12) return;
  const map = getJSON(PASS_LEN_KEY) || {};
  map[id] = len;
  setJSON(PASS_LEN_KEY, map);
}
function pinExpected() {
  if (ui.screen === 'pin') return 4;
  if (ui.screen === 'parentCode') {
    if (!isReal()) return String(S.parentCode || '').length || 4;
    if (remOk()) return rem.pinLen >= 4 && rem.pinLen <= 6 ? rem.pinLen : null;
    const id = ui.parentPick && ui.parentPick.id;
    if (id && passLenIgnore.has(id)) return null;
    return parentPassLen(id);
  }
  return 4;
}
const pinMax = () => pinExpected() || (isReal() && remOk() && ui.screen === 'parentCode' ? 6 : 12);
const pinDotCount = () => pinExpected() || Math.max(6, ui.pin.length || 6);
let pinSubmitting = false;
function paintPin() {
  const dots = document.querySelector('.dots');
  const err = document.querySelector('.pin-err');
  const nd = pinDotCount();
  if (dots) {
    if (dots.children.length !== nd) {
      dots.innerHTML = Array.from({ length: nd }, (_, i) => `<i class="dot ${i < ui.pin.length ? 'on' : ''}"></i>`).join('');
    } else {
      [...dots.children].forEach((d, i) => d.classList.toggle('on', i < ui.pin.length));
    }
    dots.classList.toggle('shake', !!ui.pinErr);
    dots.classList.toggle('busy', !!(ui.busy || pinSubmitting));
  }
  if (err) err.textContent = ui.pinErr || ' ';
  const ok = document.querySelector('.key-ok');
  if (ok) ok.classList.toggle('quiet', !!pinExpected());
}
/** PIN screens use only the on-screen keypad: if a text field still has focus (iOS would keep its keyboard up), let it go. */
function blurPinKeyboard() {
  if (ui.screen !== 'pin' && ui.screen !== 'parentCode') return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && typeof a.blur === 'function') a.blur();
}
function submitPin() {
  if (ui.busy || pinSubmitting) return true;
  pinSubmitting = true;
  if (isReal() && ui.screen === 'parentCode') {
    return Promise.resolve(unlockParent()).finally(() => { pinSubmitting = false; });
  }
  if (isReal()) {
    const p = realLogin();
    return Promise.resolve(p).finally(() => { pinSubmitting = false; });
  }
  render();
  setTimeout(() => {
    const code = ui.screen === 'pin' ? (S.kids[ui.kid] && S.kids[ui.kid].pin) : S.parentCode;
    if (ui.pin === code) {
      if (ui.screen === 'pin') { ui.screen = 'kid'; ui.tab = 'home'; ui.stmt = null; setTimeout(afterKidLogin, 0); }
      else ui.screen = 'parentWho';
      ui.pin = ''; ui.pinErr = '';
    } else {
      ui.pinErr = 'Oops, try again';
      ui.pin = '';
    }
    pinSubmitting = false;
    render();
  }, 180);
  return true;
}
function pinEntry(v) {
  if (ui.busy || pinSubmitting) return true;
  if (ui.screen !== 'pin' && ui.screen !== 'parentCode') return true;
  const max = pinMax(), expected = pinExpected();
  if (v === 'ok') {
    if (ui.screen === 'parentCode' && ui.pin.length < (remOk() ? 4 : 6)) { ui.pinErr = remOk() ? 'Your PIN is 4 to 6 numbers' : 'Use at least 6 numbers'; paintPin(); return true; }
    if (ui.screen === 'pin' && ui.pin.length < 4) return true;
    return submitPin();
  }
  if (v === 'back') { ui.pin = ui.pin.slice(0, -1); ui.pinErr = ''; paintPin(); return true; }
  if (!/^[0-9]$/.test(v)) return true;
  if (ui.pin.length >= max) return true;
  ui.pinErr = '';
  ui.pin += v;
  paintPin();
  if (expected && ui.pin.length === expected) return submitPin();
  return true;
}
function keypad() {
  const expected = pinExpected(), nd = pinDotCount();
  const showOk = ui.screen === 'parentCode' && !expected;
  const dots = Array.from({ length: nd }, (_, i) => `<i class="dot ${i < ui.pin.length ? 'on' : ''}"></i>`).join('');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', '0', 'b'].map(k => k === 'x' ? (showOk ? '<button class="key key-ok" data-act="key" data-v="ok" aria-label="OK">OK</button>' : '<span></span>') : k === 'b' ? '<button class="key key-alt" data-act="key" data-v="back" aria-label="Delete">⌫</button>' : `<button class="key" data-act="key" data-v="${k}">${k}</button>`).join('');
  return `<div class="pin-entry">
    <div class="dots ${ui.pinErr ? 'shake' : ''} ${ui.busy ? 'busy' : ''}" aria-hidden="true">${dots}</div>
  </div><p class="pin-err" role="status">${esc(ui.pinErr) || '&nbsp;'}</p><div class="keypad">${keys}</div>`;
}
function txRow(t, who) {
  const don = t.donationId != null && (t.cat === 'donate' || t.cat === 'donate-return') ? (S.donations || []).find(d => d.id === t.donationId) : null;
  const paid = !!(don && t.cat === 'donate' && don.payoutId);
  let badge = paid ? 'Donated' : '', note = t.note;
  if (don && t.cat === 'donate' && don.held) {
    const aud = audNow(), kn = (S.kids[don.kid] || {}).name || '';
    if (don.status === 'pending') { badge = 'Waiting'; note = aud === 'kid' ? 'Waiting for ' + kidWho() : 'Waiting for you'; }
    else if (don.status === 'cancelled') { badge = 'Returned'; note = 'Money returned to Give'; }
    else { badge = paid ? 'Donated' : 'Donated'; note = E.say('donationDone', aud, { ...don, kidName: kn, who: kidWho(), by: don.donatedBy }); }
  } else if (don && t.cat === 'donate-return') note = (audNow() === 'kid' ? 'Back in your Give' : 'Back in ' + ((S.kids[don.kid] || {}).name || '') + '’s Give');
  return `<li class="tx"><span class="tx-ic">${t.emoji || '💰'}</span><div class="tx-m"><b>${esc(t.label)}${badge ? ` <span class="donated-badge ${badge.toLowerCase()}">${badge}</span>` : ''}</b><small>${fmtDay(t.day)}${who ? ' · ' + esc(who(t)) : ''}${note ? ' · ' + esc(note) : ''}</small></div><span class="amt ${t.cents < 0 ? 'neg' : 'pos'}">${fmtSigned(t.cents)}</span></li>`;
}
function txList(list, key, who) {
  const lim = ui.more[key] ? 60 : 8; const items = list.slice(0, lim).map(t => txRow(t, who)).join('');
  return `<ul class="txs">${items || '<li class="empty">Nothing yet</li>'}</ul>${list.length > lim ? `<button class="link" data-act="more" data-k="${key}">Show more</button>` : ''}`;
}
const kidTxs = (kid, bucket) => S.txs.filter(t => t.kid === kid && (!bucket || t.bucket === bucket)).sort((a, b) => b.day - a.day || b.id - a.id);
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
    + `<ul class="legend"><li><i style="background:var(--spend)"></i>💸 Spend</li><li><i style="background:var(--save)"></i>🌱 Save <small style="font-weight:600;color:var(--muted)">(stacked, so the top line is all your money)</small></li></ul>`;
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
  return `<main class="home"><header class="brand"><div class="logo ck" role="img" aria-label="Centsible Kids">CK</div><h1>${BRAND}</h1><p>A family bank just for you</p></header>
  <h2 class="ask">${isReal() ? 'Who’s using Centsible?' : 'Who’s banking today?'}</h2>${isReal() ? whoGrid(false, true) : `<div class="kid-picks">${kids}</div>
  <button class="grownups" data-act="parentLogin">🔒 Parents</button>`}
  ${E.choresOn(S) ? '<button class="kiosk-enter" data-act="openBoard"><span class="ke-ic" aria-hidden="true">🖥️</span><span class="ke-t"><b>Family kiosk</b><small>Tasks to earn on a shared screen. Tap Done, no PIN needed.</small></span></button>' : ''}
  ${isReal() ? (kidList().length ? '' : `<p class="info">${profiles ? 'No kids yet — a parent can add them after signing in.' : 'Connecting to your family bank…'}</p>`) + '<p class="fine">Our family bank · money is tracked by Mom and Dad, not a real bank.</p>'
    : `<aside class="hint"><b>Demo hint</b><span>Cora PIN <code>1111</code> · Amelia PIN <code>2222</code> · Parent passcode <code>0000</code></span></aside>
  <p class="fine">Pretend money — no real bank. Demo data only.</p>`}</main>`;
}
const appleOn = () => !!APPLE_CLIENT_ID && !!(apiFeatures && apiFeatures.apple);
const legalLinks = () => '<p class="legal-links"><a href="privacy.html">Privacy</a><span aria-hidden="true">·</span><a href="terms.html">Terms</a></p>';
/** Google first (permanent). Apple appears only when the server says it is set up. */
function signInButtons(join) {
  const apple = appleOn() ? `<div class="or"><span>or</span></div><button class="btn apple wide" data-act="appleSignIn"${ui.busy ? ' disabled' : ''}><span class="apple-logo" aria-hidden="true"></span>${join ? 'Sign in with Apple to join' : 'Sign in with Apple'}</button>` : '';
  return `${googleBlock()}${apple}
  ${apiFeatures.devAuth ? `<form data-form="devAuth" class="form dev-auth"><label>Local test sign-in <small>(DEV only)</small></label><input name="email" type="email" placeholder="parent@example.test" required><input name="name" placeholder="First name"><p class="form-err" role="alert"></p><button class="btn wide" type="submit">Dev sign-in</button></form>` : ''}
  <p class="fine signin-fine">We use your Google account only to sign you in. We never post, read your email or share anything.</p>`;
}
function googleBlock() {
  if (!GOOGLE_CLIENT_ID) return '<p class="muted">Sign-in is not available right now. Please try again later.</p>';
  return `<div class="g-wrap${ui.busy ? ' busy' : ''}"><div id="g-btn" class="g-btn" aria-label="Continue with Google"><span class="g-skel" aria-hidden="true"></span></div></div>${ui.busy ? '<p class="fine">Signing in…</p>' : ''}`;
}
let googleLoading = null, googleInit = false;
function loadGoogleJs() {
  if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
  if (googleLoading) return googleLoading;
  googleLoading = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => { googleLoading = null; bad(new Error('Could not load Google sign-in.')); };
    document.head.appendChild(s);
  });
  return googleLoading;
}
async function drawGoogleButton() {
  const el = document.getElementById('g-btn');
  if (!el || !GOOGLE_CLIENT_ID || el.dataset.drawn) return;
  el.dataset.drawn = '1';
  try {
    await loadGoogleJs();
    if (!googleInit) {
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogleCredential, ux_mode: 'popup', auto_select: false });
      googleInit = true;
    }
    const live = document.getElementById('g-btn'); if (!live) return;
    live.innerHTML = ''; window.google.accounts.id.renderButton(live, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', logo_alignment: 'left', width: Math.min(360, Math.max(240, (live.parentElement && live.parentElement.clientWidth) || 300)) });
  } catch (e) { el.dataset.drawn = ''; el.innerHTML = '<p class="fine">Google sign-in could not load. Check the Wi-Fi.</p>'; }
}
async function onGoogleCredential(resp) {
  if (!resp || !resp.credential || ui.busy) return;
  ui.busy = true; render();
  try {
    const res = await apiCall('authOidc', { args: { provider: 'google', idToken: resp.credential } });
    await afterParentAuth(res);
  } catch (e) { toast(e.message || 'Google sign-in did not finish.', true); }
  finally { ui.busy = false; }
  render();
}
function viewWelcome() {
  const inviteCard = ui.invite ? `<section class="card setup signin-card invite-card"><h3>💌 You're invited</h3>
    <p class="muted">Someone in your family invited you to help run your family's Centsible Kids. Sign in with Google to join. Invite code <code>${esc(ui.invite)}</code>.</p>
    ${signInButtons(true)}</section>` : '';
  const grown = ui.invite ? '' : `<section class="card setup signin-card"><h3>Parents, welcome</h3>
    <p class="muted">Sign in with your Google account. The first time, you'll name your family bank and add your kids.</p>
    ${signInButtons(false)}</section>`;
  const pairCard = `<section class="card setup"><h3>📱 Kid's phone or iPad</h3>
    <p class="muted">A parent opens Settings → <b>Set up a kid's device</b>. Scan that QR code, or type the 8-digit number.</p>
    <button class="btn primary wide" data-act="scanDevice"${ui.busy ? ' disabled' : ''}>📷 Scan a QR code</button>
    <form data-form="pairCode" class="form" style="margin-top:12px">
      <label>Or type the 8-digit code</label>
      <input name="short" inputmode="numeric" autocomplete="one-time-code" maxlength="9" pattern="[0-9 ]{8,9}" placeholder="1234 5678" ${ui.busy ? 'disabled' : ''}>
      <p class="form-err" role="alert"></p>
      <button class="btn wide" type="submit"${ui.busy ? ' disabled' : ''}>${ui.busy ? 'Connecting…' : 'Connect with this code'}</button>
    </form></section>`;
  return `<main class="home welcome"><header class="brand"><div class="logo ck" role="img" aria-label="Centsible Kids">CK</div><h1>${BRAND}</h1><p>A family bank just for you</p></header>
  ${inviteCard}${grown}${ui.invite ? '' : pairCard}
  <section class="card"><h3>🧪 Just looking?</h3><p class="muted">Play with pretend money. Nothing you do here touches the real bank.</p><button class="btn wide" data-act="useDemo">Try the demo</button></section>${legalLinks()}</main>`;
}
function viewParentSignIn() {
  return `<main class="home welcome"><button class="back" data-act="home">‹ Back</button>
  <div class="avatar xl" style="--c:#1c5e66;margin:8px auto">🔒</div><h2 class="ask">Parents only</h2>
  <section class="card setup signin-card"><p class="muted">Sign in to open ${esc(ui.familyName || 'your family bank')}.</p>${signInButtons(false)}</section>${legalLinks()}</main>`;
}
async function linkApple() {
  const got = await getAppleSignIn(); if (!got) return;
  const res = await api('linkIdentity', { args: { provider: 'apple', idToken: got.idToken } });
  ui.identities = res.result.providers; toast('Apple is linked ✓');
}
async function loadIdentities() {
  try { ui.identities = (await api('listIdentities')).result.providers; if (ui.screen === 'parent' && ui.ptab === 'settings') render(); } catch (e) {}
}
const KID_COLORS = ['#ff7eb6', '#ff9f4a', '#ffc94a', '#5cc98a', '#4ab8ff', '#1c5e66', '#c77dff', '#ff6b6b'];
const saveKidLabel = n => { n = String(n || '').trim(); return n ? 'Save ' + n : 'Save kid'; };
function kidForm(k, opts = {}) {
  const emoji = (k && k.emoji) || KID_EMOJIS[(kidList().length) % KID_EMOJIS.length];
  const color = (k && k.color) || KID_COLORS[kidList().length % KID_COLORS.length];
  return `<form data-form="${opts.form || 'addKid'}" class="form kid-form">${k ? `<input type="hidden" name="kid" value="${esc(k.id)}">` : ''}
    <label>Name</label><input name="name" maxlength="24" autocomplete="off" autocapitalize="words" placeholder="First name" value="${esc((k && k.name) || '')}" required>
    <label>Picture</label><div class="pick-emojis">${KID_EMOJIS.map(e => `<label class="emoji-opt"><input type="radio" name="emoji" value="${e}" ${e === emoji ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div>
    <label>Color</label><div class="color-row">${KID_COLORS.map(c => `<label class="color-opt" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === color ? 'checked' : ''} aria-label="Color ${c}"><span></span></label>`).join('')}</div>
    <label>${k ? 'New 4-number PIN <small>(leave blank to keep it)</small>' : 'Secret 4-number PIN'}</label>
    <input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="new-password" placeholder="••••" ${k ? '' : 'required'}>
    <input name="pin2" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="new-password" placeholder="Type it again" ${k ? '' : 'required'}>
    <p class="form-err" role="alert"></p>
    <button class="btn primary wide save-kid-btn" type="submit"${ui.busy ? ' disabled' : ''}>${saveKidLabel(k ? k.name : '')}</button>
    ${k ? '' : '<p class="fine">Starts at $0. Weekly allowance begins on the next allowance day.</p>'}</form>`;
}
function inviteBlock(rec) {
  if (!rec) return `<p class="muted">Making an invite…</p>`;
  const link = appUrl() + '?invite=' + encodeURIComponent(rec.code);
  return `<div class="invite-box"><p class="muted">On your spouse's iPhone, open this link (or scan the QR), then sign in.</p>
    <div class="pair-qr" id="invite-qr" data-link="${esc(link)}" role="img" aria-label="QR code for the invite link"></div>
    <p class="muted">Invite code</p><div class="pair-short">${esc(rec.code)}</div>
    ${apiFeatures.emailInvites ? `<form data-form="sendInvite" class="form email-invite"><label>Or email it from Centsible Kids</label>
      <input name="email" type="email" inputmode="email" autocomplete="off" autocapitalize="off" placeholder="their@email.com" required>
      <input name="name" maxlength="40" autocomplete="off" placeholder="Their first name (optional)">
      <p class="form-err" role="alert"></p><button class="btn wide" type="submit">✉️ Send invite</button></form><p class="fine">— or share it yourself —</p>` : ''}
    <div class="actions"><button class="btn primary" data-act="shareInvite" data-link="${esc(link)}">📤 Share link</button><button class="btn" data-act="copyInvite" data-link="${esc(link)}">📋 Copy link</button></div>
    <p class="fine">Works once, for 14 days. It does not include anyone's PIN.</p></div>`;
}
// "Your name" + "What your kids call you" (Dad / Mom / Papa), used when creating the family, joining by invite, and in Settings.
const KID_NAME_CHIPS = ['Dad', 'Mom', 'Papa', 'Mama'];
function parentEmojiPicker(cur, instant) {
  const e = PARENT_EMOJIS.includes(cur) ? cur : '🙂';
  const act = instant ? 'setParentEmoji' : 'pickParentEmoji';
  return `<label>Your picture</label><div class="pick-emojis parent-emos" role="listbox" aria-label="Your picture">${PARENT_EMOJIS.map(x => `<button type="button" class="emo${x === e ? ' on' : ''}" data-act="${act}" data-e="${x}" aria-label="Choose ${x}"><span>${x}</span></button>`).join('')}<input type="hidden" name="emoji" value="${e}"></div>`;
}
function parentNameFields(name, kidName, emoji) {
  const pic = parentEmojiPicker(emoji, false);

  const kn = String(kidName || '');
  return `${pic}<label>Your name</label><input name="parentName" maxlength="40" autocomplete="name" value="${esc(name || '')}" placeholder="Your name" required>
    <label>What your kids call you</label>
    <div class="chips kn-chips" role="group" aria-label="What your kids call you">${KID_NAME_CHIPS.map(c => `<button type="button" class="chip-btn${kn === c ? ' on' : ''}" data-act="knPick" data-v="${c}">${c}</button>`).join('')}<button type="button" class="chip-btn${kn && !KID_NAME_CHIPS.includes(kn) ? ' on' : ''}" data-act="knPick" data-v="">Other…</button></div>
    <input name="kidName" maxlength="20" autocomplete="off" value="${esc(kn)}" placeholder="Dad, Mom, Papa…" required>
    <p class="fine">Kids see this name everywhere (“${esc(kn || 'Dad')} handed over your cash”). You see real names.</p>`;
}
const SETUP_STEPS = [['family', 'Your bank'], ['kids', 'Your kids'], ['invite', 'Invite']];
function setupKidsStep() {
  const kids = kidList(), kf = ui.kidForm || { mode: 'add', open: true };
  const editing = kf.mode === 'edit' && S.kids[kf.kid] ? S.kids[kf.kid] : null;
  const open = !kids.length || kf.open !== false;
  const rows = kids.map(k => `<li class="kid-row sk${ui.justAdded === k.id ? ' pop' : ''}${editing && editing.id === k.id ? ' editing' : ''}" data-kid="${esc(k.id)}">${avatar(k)}<div class="who"><b>${esc(k.name)}</b>${k.grade ? `<small>${esc(k.grade)}</small>` : ''}</div><span class="chk" role="img" aria-label="Added">✓</span><button type="button" class="link" data-act="editKidInline" data-k="${esc(k.id)}" aria-label="Edit ${esc(k.name)}">Edit</button>${apiFeatures.removeKid ? `<button type="button" class="link danger" data-act="removeKidAsk" data-k="${esc(k.id)}" aria-label="Remove ${esc(k.name)}">Remove</button>` : ''}</li>`).join('');
  const list = `<section class="card kids-have" id="kids-have"><div class="card-h"><b>Your kids</b><span class="count" aria-label="${plural(kids.length, 'kid')} added">${kids.length}</span></div>
    ${kids.length ? `<ul class="kid-list">${rows}</ul>` : '<p class="muted empty-kids">No kids added yet</p>'}
    ${ui.addedNote ? `<p class="added-note" role="status">✓ ${esc(ui.addedNote)}</p>` : ''}</section>`;
  const form = open ? `<section class="card add-card" id="add-card"><div class="card-h"><b>${editing ? 'Edit ' + esc(editing.name) : 'Add a kid'}</b>${kids.length ? '<button type="button" class="link" data-act="closeKidForm">Cancel</button>' : ''}</div>${kidForm(editing, { form: editing ? 'editKid' : 'addKid' })}</section>` : '';
  const foot = `<div class="setup-foot">${!open || editing ? '<button type="button" class="btn wide" data-act="addAnotherKid">＋ Add another kid</button>' : ''}
    <button type="button" class="btn primary wide" data-act="kidsContinue"${kids.length ? '' : ' disabled'}>${kids.length ? 'Continue with ' + plural(kids.length, 'kid') : 'Done — continue'}</button>
    <p class="fine">${kids.length ? 'Next: invite your spouse (optional).' : 'Save at least one kid to continue.'}</p></div>`;
  return `<h2>Add your kids</h2><p class="sub">Each kid gets a picture, a color, and a secret 4-number PIN. Save each kid, then continue.</p>${list}${form}${foot}`;
}
function viewSetup() {
  const step = ui.setupStep || 'family';
  const steps = SETUP_STEPS.map(x => x[0]); const si = steps.indexOf(step);
  const dots = step === 'join' ? '' : `<ol class="steps" aria-label="Setup progress">${steps.map((s, i) => `<li class="${s === step ? 'on' : si > i || step === 'done' ? 'done' : ''}"${s === step ? ' aria-current="step"' : ''}>${si > i || step === 'done' ? '✓' : i + 1}</li>`).join('')}</ol>${si >= 0 ? `<p class="step-label">Step ${si + 1} of ${steps.length} · ${SETUP_STEPS[si][1]}</p>` : ''}`;
  let body = '';
  if (step === 'family') {
    const nm = (ui.signup && ui.signup.name) || '';
    body = `<h2>Name your family bank</h2><p class="sub">This is just for your family. You can change your settings later.</p>
    <section class="card"><form data-form="createFamily" class="form">
      <label>Family bank name</label><input name="name" maxlength="40" placeholder="Our Family Bank" required>
      ${parentNameFields(nm, '')}
      <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit"${ui.busy ? ' disabled' : ''}>${ui.busy ? 'Creating…' : 'Create our bank'}</button></form></section>`;
  } else if (step === 'join') {
    const nm = (ui.signup && ui.signup.name) || '';
    body = `<h2>Join the family bank</h2><p class="sub">You were invited. Tell the kids (and the bank) who you are.</p>
    <section class="card"><form data-form="joinFamily" class="form">${parentNameFields(nm, '')}
      <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit"${ui.busy ? ' disabled' : ''}>${ui.busy ? 'Joining…' : 'Join the family'}</button></form></section>`;
  } else if (step === 'kids') {
    body = setupKidsStep();
  } else if (step === 'invite') {
    body = `<h2>Invite your spouse</h2><p class="sub">They'll sign in with their own Google account and see the same family bank.</p>
    <section class="card">${inviteBlock(ui.inviteRec)}</section>
    <button class="btn primary wide" data-act="setupNext" data-to="done">Done</button><button class="link wide-link" data-act="setupNext" data-to="done">Skip for now</button>`;
  } else {
    body = `<div class="logo big-logo">🎉</div><h2>Your family bank is ready</h2>
    <section class="card"><ul class="summary"><li>${plural(kidList().length, 'kid')} added: ${kidList().map(k => esc(k.emoji + ' ' + k.name)).join(', ') || '—'}</li>
    <li>Next: on each kid's iPad, open Centsible Kids and scan the code from <b>Settings → Set up a kid's device</b>.</li></ul></section>
    <button class="btn primary wide" data-act="setupFinish">Go to the family bank</button>`;
  }
  return `<main class="setup-wizard">${step !== 'done' ? dots : ''}${body}</main>`;
}
function viewPin() {
  const k = S.kids[ui.kid];
  return `<main class="pin"><button class="back" data-act="home">‹ Back</button>${avatar(k, 'xl')}<h2>Hi ${k.name}!</h2><p class="sub">Type your secret 4-number PIN</p>${keypad()}${isReal() ? '' : `<p class="fine">Demo PIN for ${k.name}: <code>${k.pin}</code></p>`}</main>`;
}
function viewParentCode() {
  if (isReal() && remOk()) { const n = pinExpected(); return `<main class="pin unlock"><button class="back" data-act="home">‹ Who’s using Centsible?</button><div class="avatar xl" style="--c:#1c5e66">🔒</div><h2>Welcome back, ${esc(rem.name || 'there')}</h2><p class="sub">${n ? `Type your ${n}-number PIN` : 'Type your PIN (4 to 6 numbers), then OK'}</p>${keypad()}<div class="unlock-links"><button type="button" class="link" data-act="useGoogle">Use Google instead</button><button type="button" class="link" data-act="notYou">Not you? Sign out</button></div></main>`; }
  if (isReal()) { const p = ui.parentPick || {}; const n = pinExpected(); const sub = n ? `Type your ${n}-number passcode` : 'Type your passcode (6 or more numbers), then OK'; return `<main class="pin"><button class="back" data-act="home">‹ Back</button><div class="avatar xl" style="--c:#1c5e66">${p.emoji || '🔒'}</div><h2>Hi ${esc(p.name)}</h2><p class="sub">${sub}</p>${keypad()}</main>`; }
  return `<main class="pin"><button class="back" data-act="home">‹ Back</button><div class="avatar xl" style="--c:#1c5e66">🔒</div><h2>Parents only</h2><p class="sub">Enter the parent passcode</p>${keypad()}<p class="fine">Demo passcode: <code>${S.parentCode}</code></p></main>`;
}
function viewParentWho() {
  const ps = S.parents.map(p => `<button class="kid-pick" data-act="pickParent" data-p="${p.id}" style="--c:#1c5e66"><span class="avatar xl" style="--c:#1c5e66">${p.emoji}</span><b>${p.name}</b><small>Sign in as ${p.name}</small></button>`).join('');
  return `<main class="home"><button class="back" data-act="home">‹ Back</button><h2 class="ask">Who's signing in?</h2><div class="kid-picks">${ps}</div></main>`;
}

function viewPair() {
  const p = ui.pair || {};
  const sec = Math.max(0, Math.ceil(((p.exp || 0) - Date.now()) / 1000));
  const mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
  return `<main class="pair-screen"><button class="back" data-act="backSettings">‹ Settings</button>
    <h2>Set up a kid's device</h2>
    <p class="sub">On the kid's iPad or phone, open Centsible Kids and tap <b>Scan a QR code</b> (or use the Camera app), or type the number below. Kids then log in there with their PIN.</p>
    ${!isReal() ? '<p class="demo-note">Demo — this practice code will not connect a real device.</p>' : ''}
    <div class="pair-qr${sec ? '' : ' expired'}" id="pair-qr" role="img" aria-label="QR code for adding a device"></div>
    <p class="muted">Or type this code</p>
    <div class="pair-short" id="pair-short">${esc(fmtShort(p.short))}</div>
    <p class="pair-timer" id="pair-left">${sec ? 'Expires in ' + mm + ':' + ss : 'This code expired'}</p>
    <button class="btn wide" data-act="refreshPair"${ui.busy ? ' disabled' : ''}>⟳ Refresh</button>
    <p class="fine">The code works for 5 minutes and only once. It does not include anyone’s PIN.</p>
  </main>`;
}
function viewScan() {
  return `<main class="pair-screen scan"><button class="back" data-act="setupDevice">‹ Back</button>
    <h2>Scan a setup code</h2>
    <p class="sub">Point this camera at the QR code on the parent’s device.</p>
    <div class="scan-box"><video id="pair-video" playsinline autoplay muted></video></div>
    <p class="fine" id="scan-note">If the camera doesn’t open, type the 8-digit code instead.</p>
    <form data-form="pairCode" class="form">
      <label>8-digit code</label>
      <input name="short" inputmode="numeric" autocomplete="one-time-code" maxlength="9" pattern="[0-9 ]{8,9}" placeholder="1234 5678" ${ui.busy ? 'disabled' : ''}>
      <p class="form-err" role="alert"></p>
      <button class="btn primary wide" type="submit"${ui.busy ? ' disabled' : ''}>${ui.busy ? 'Connecting…' : 'Connect with this code'}</button>
    </form>
  </main>`;
}
function kidTabs(k) {
  const tabs = [['home', '🏠', 'Home'], ['spend', '💸', 'Spend'], ['save', '🌱', 'Save'], ['give', '💛', 'Give'], ['chores', '🧹', 'Earn']]; // v18: at most 5 tabs; Grow lives inside Save, Statements inside Kid Settings
  const waiting = E.waitingMoves(S, k.id).filter(m => E.moveReady(S, m)).length;
  if (S.settings.giveOn === false) tabs.splice(3, 1);
  if (!E.choresOn(S)) tabs.splice(tabs.findIndex(t => t[0] === 'chores'), 1);
  return `<nav class="tabs">${tabs.map(([id, ic, l]) => `<button class="${ui.tab === id || (id === 'save' && ui.tab === 'grow') ? 'on' : ''}" data-act="tab" data-t="${id}"><span>${ic}</span>${l}${id === 'save' && waiting ? '<em class="badge">!</em>' : ''}</button>`).join('')}</nav>`;
}
/** Easy-to-guess PINs a kid can't pick for themselves (the server checks the same rules). */
function weakPinClient(p) {
  if (!/^\d{4}$/.test(p)) return true; const d = p.split('').map(Number);
  if (d.every(x => x === d[0])) return true;
  const st = d[1] - d[0]; if ((st === 1 || st === -1) && d[2] - d[1] === st && d[3] - d[2] === st) return true;
  return p[0] === p[2] && p[1] === p[3];
}
const pinInput = (name, label, ac) => `<label>${label}</label><input name="${name}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="${ac || 'off'}" class="pin-field" placeholder="••••" required>`;
const gpMatch = (it, q) => q.split(/\s+/).filter(Boolean).every(w => it.k.includes(w));
function gpGrid(f) {
  const q = (document.getElementById('gp-q') || {}).value ? document.getElementById('gp-q').value.trim().toLowerCase() : '';
  const cur = f.querySelector('input[name=emoji]').value, cat = f.dataset.cat || GOAL_CATS[0].id;
  const items = q ? [...new Map(GOAL_CATS.flatMap(c => c.items).filter(it => gpMatch(it, q)).map(it => [it.e, it])).values()] : (GOAL_CATS.find(c => c.id === cat) || GOAL_CATS[0]).items;
  document.getElementById('gp-grid').innerHTML = items.length ? items.map(it => `<button type="button" class="gp-e${it.e === cur ? ' on' : ''}" data-act="gpPick" data-e="${it.e}" aria-label="${esc(it.k.trim())}" aria-pressed="${it.e === cur}">${it.e}</button>`).join('') : '<p class="muted gp-none">No pictures match. Try another word, like “ball” or “cake”.</p>';
  f.querySelectorAll('.gp-tab').forEach(b => { b.classList.toggle('on', !q && b.dataset.c === cat); b.setAttribute('aria-selected', String(!q && b.dataset.c === cat)); });
}
function gpPreview(f) {
  const prev = document.getElementById('gp-prev'); if (!prev) return;
  const em = f.querySelector('input[name=emoji]').value, bg = f.querySelector('input[name=bg]').value, photo = f.dataset.photoUrl;
  const nm = (f.querySelector('input[name=name]') || {}).value || f.dataset.gname || 'My goal', c = E.parseCents((f.querySelector('input[name=amt]') || {}).value) || +f.dataset.gcents || 0;
  prev.style.background = bg || ''; prev.classList.toggle('has-bg', !!bg);
  prev.querySelector('.gp-pic').innerHTML = photo ? `<img class="g-img" alt="" src="${photo}">` : `<span class="g-ic">${esc(em)}</span>`;
  prev.querySelector('b').textContent = nm; prev.querySelector('small').textContent = c ? fmt(c) + ' goal' : 'Pick a goal amount';
  const rm = f.querySelector('.gp-rm'); if (rm) rm.hidden = !(photo || f.dataset.hadPhoto === '1' && f.dataset.rmPhoto !== '1');
}
/** photo = {dataUrl, b64, mime} to set, null to clear/leave; clear=true marks an existing server photo for removal. */
function gpPhoto(f, photo, clear) {
  if (photo) { f.dataset.photoUrl = photo.dataUrl; f.dataset.photoB64 = photo.b64; f.dataset.photoMime = photo.mime; f.dataset.rmPhoto = ''; }
  else { delete f.dataset.photoUrl; delete f.dataset.photoB64; delete f.dataset.photoMime; if (clear) f.dataset.rmPhoto = '1'; }
}
/** Center-crop to a square, shrink to 512px and re-encode (this drops EXIF/GPS). WebP when the browser can, else JPEG, under ~150KB. */
async function squarePhoto(file) {
  let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('That picture could not be opened.')); im.src = URL.createObjectURL(file); }); }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, side = Math.min(w, h), size = Math.min(512, side);
  const cv = document.createElement('canvas'); cv.width = cv.height = size; cv.getContext('2d').drawImage(bmp, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
  const enc = (mime, q) => new Promise(r => cv.toBlob(b => r(b), mime, q));
  for (const mime of ['image/webp', 'image/jpeg']) for (const q of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25]) {
    const b = await enc(mime, q); if (b && b.type === mime && b.size <= GOAL_PHOTO_MAX) {
      const dataUrl = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
      return { dataUrl, b64: dataUrl.split(',')[1], mime, bytes: b.size };
    }
  }
  throw new Error('That picture is too big to use. Try another one.');
}
/** Where a goal sits in the waterfall, shown at the top of its edit sheet. */
function goalPlanNote(g) {
  const plan = E.goalPlan(S, g.kid), r = plan.find(x => x.goal.id === g.id); if (!r) return '';
  return `<p class="info gp-plan">Priority <b>#${r.rank}</b> of ${plan.length} · ${fmt(r.funded)} of ${fmt(g.cents)} saved so far.</p>`;
}
function goalSheet(g) {
  const editing = !!g, photosOk = S.settings.kidPhotosOn !== false || ui.screen !== 'kid';
  const emoji = g ? g.emoji : '🎯', bg = g ? (g.bg || '') : '';
  const tabs = GOAL_CATS.map((c, i) => `<button type="button" role="tab" class="gp-tab${i === 0 ? ' on' : ''}" data-act="gpCat" data-c="${c.id}" aria-selected="${i === 0}"><span aria-hidden="true">${c.icon}</span> ${c.label}</button>`).join('');
  const sw = `<button type="button" class="gp-sw none${bg ? '' : ' on'}" data-act="gpBg" data-v="" aria-label="No color">∅</button>` + GOAL_BGS.map(c => `<button type="button" class="gp-sw${c === bg ? ' on' : ''}" style="background:${c}" data-act="gpBg" data-v="${c}" aria-label="Color ${c}"></button>`).join('');
  sheet(`<div class="sheet-h"><b>${editing ? '✏️ Edit goal' : '🎯 New goal'}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <form data-form="${editing ? 'goalEdit' : 'goal'}" id="gp-form" class="form gp" data-cat="${GOAL_CATS[0].id}" data-gname="${esc(g ? g.name : '')}" data-gcents="${g ? g.cents : 0}" data-had-photo="${g && g.photo > 0 ? 1 : 0}">
    ${editing ? `<input type="hidden" name="id" value="${g.id}">` : ''}<input type="hidden" name="emoji" value="${esc(emoji)}"><input type="hidden" name="bg" value="${esc(bg)}">
    <div id="gp-prev" class="goal gp-prev${bg ? ' has-bg' : ''}" style="${bg ? 'background:' + esc(bg) : ''}"><span class="gp-pic">${g ? goalIcon(g) : `<span class="g-ic">${esc(emoji)}</span>`}</span><div class="g-m"><b>${esc(g ? g.name : 'My goal')}</b><small>${g ? fmt(g.cents) + ' goal' : 'Pick a goal amount'}</small></div></div>
    ${editing ? goalPlanNote(g) : ''}${editing ? `<div class="gp-del-row"><button type="button" class="link gp-del" data-act="delGoalAsk" data-g="${g.id}">🗑️ Delete this goal</button></div>` : ''}<label>What are you saving for?</label><input name="name" maxlength="40" placeholder="A bike, a game, a trip…" value="${esc(g ? g.name : '')}" required><label>How much does it cost?</label><div class="amt-in"><span>$</span><input name="amt" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${g ? (g.cents / 100).toFixed(2) : ''}" required></div>
    <label>Pick a picture</label><input id="gp-q" type="search" class="gp-q" placeholder="Search: dog, bike, pizza…" aria-label="Search pictures" autocomplete="off">
    <div class="gp-tabs" role="tablist" aria-label="Picture categories">${tabs}</div><div id="gp-grid" class="gp-grid" role="group" aria-label="Pictures"></div>
    <label>Card color <small>(optional)</small></label><div class="gp-sws">${sw}</div>
    ${photosOk ? `<label>Or use a photo</label><div class="gp-photo"><button type="button" class="btn" data-act="gpPhotoBtn" data-cam="1">📷 Take a photo</button><button type="button" class="btn" data-act="gpPhotoBtn">🖼️ Choose a photo</button><button type="button" class="link gp-rm" data-act="gpPhotoClear"${g && g.photo > 0 ? '' : ' hidden'}>Remove photo</button></div>
      <input type="file" accept="image/*" capture="environment" data-gp-file="cam" hidden><input type="file" accept="image/*" data-gp-file="pick" hidden><p class="fine">Photos stay in your family bank. They are shrunk and cleaned (no location) before saving.</p>` : `<p class="fine">Photos are turned off. Ask ${esc(kidWho())} if you want one.</p>`}
    <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">${editing ? 'Save changes' : 'Add goal'}</button></form>`);
  const f = document.getElementById('gp-form'); gpGrid(f); gpPreview(f);
}
/** Netflix-style profile picker. Kids always type their own PIN; a parent's tile asks for the parent PIN (or Google). */
const profileParents = () => (profiles && profiles.parents && profiles.parents.length ? profiles.parents : (S && S.parents) || []);
function whoGrid(inSheet, withParents) {
  const cur = inSheet && ui.screen === 'kid' ? ui.kid : null;
  const kids = kidList().map(k => `<button class="kid-pick${k.id === cur ? ' current' : ''}" data-act="${inSheet ? 'pickWho' : 'pickKid'}" data-k="${esc(k.id)}" style="--c:${k.color}">${avatar(k, 'xl')}<b>${esc(k.name)}</b><small>${k.id === cur ? 'You’re here' : 'Type your PIN'}</small></button>`).join('');
  const ps = withParents ? profileParents().map(p => `<button class="kid-pick parent-pick" data-act="pickWhoParent" data-p="${esc(p.id)}" style="--c:#1c5e66"><span class="avatar xl" style="--c:#1c5e66">${esc(p.emoji || '🙂')}</span><b>${esc(p.kidName || p.name)}</b><small>🔒 ${isReal() && remOk() && (!rem.parent || rem.parent === p.id) ? 'Parent PIN' : 'Parent sign-in'}</small></button>`).join('') : '';
  return `<div class="kid-picks who-grid">${kids}${ps}</div>`;
}
function switchUserSheet() {
  const fromKid = ui.screen === 'kid' || (sess && sess.role === 'kid');
  // From Kid view: the other kids, then a clear way to the parent login or the family kiosk. From Parent view ("Hand to a kid"): just pick a kid.
  const exits = fromKid ? `<div class="set-list sw-exits">
    <button type="button" class="set-row sw-parent" data-act="kidParentLogin"><span class="set-ic" aria-hidden="true">🔒</span><span class="pm-t"><b>Parent login</b><small>For grown-ups. Needs the parent PIN.</small></span><span class="chev" aria-hidden="true">›</span></button>
    ${E.choresOn(S) ? '<button type="button" class="set-row sw-kiosk" data-act="kidOpenKiosk"><span class="set-ic" aria-hidden="true">📋</span><span class="pm-t"><b>Family Kiosk</b><small>Tasks to earn on the family board.</small></span><span class="chev" aria-hidden="true">›</span></button>' : ''}
  </div>` : '';
  sheet(`<div class="sheet-h"><b>${fromKid ? 'Who’s using Centsible?' : 'Hand to a kid'}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <p class="muted">${fromKid ? 'Tap your name. Everyone types their own PIN.' : 'Pick a kid. They type their own PIN. To come back, tap your name and type your PIN — you never need to sign out.'}</p>${whoGrid(true, false)}${exits}`);
}
/** v18: tapping the parent's name opens this menu (like the kid name tap). Lock is always first and always ends the parent session. */
function parentMenuSheet() {
  const real = isReal(), on = remOk();
  const lockSub = 'Back to “Who’s using Centsible?” with the Family kiosk.';
  const kioskRow = E.choresOn(S) ? '<button type="button" class="set-row pm-kiosk" data-act="parentOpenKiosk"><span class="set-ic" aria-hidden="true">🖥️</span><span class="pm-t"><b>Open Family Kiosk</b><small>Lock parent view and open the family board.</small></span><span class="chev" aria-hidden="true">›</span></button>' : '';
  sheet(`<div class="sheet-h"><b>${esc((ui.parent && ui.parent.name) || 'Parent')}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
  <div class="set-list pm-list">
  ${kioskRow}
  <button type="button" class="set-row pm-lock" data-act="parentLock"><span class="set-ic" aria-hidden="true">🔒</span><span class="pm-t"><b>Lock</b><small>${lockSub}</small></span><span class="chev" aria-hidden="true">›</span></button>
  <button type="button" class="set-row" data-act="parentHandKid"><span class="set-ic" aria-hidden="true">🧒</span><span class="pm-t"><b>Hand to a kid</b><small>Pick a kid. They type their own PIN.</small></span><span class="chev" aria-hidden="true">›</span></button>
  ${real && !on ? '<button type="button" class="set-row" data-act="rememberNow"><span class="set-ic" aria-hidden="true">📌</span><span class="pm-t"><b>Remember this device</b><small>Open the parent view with just your PIN next time.</small></span><span class="chev" aria-hidden="true">›</span></button>' : ''}
  ${real ? '<button type="button" class="set-row" data-act="signOutDeviceAsk"><span class="set-ic" aria-hidden="true">🚪</span><span class="pm-t"><b>Sign out of this device</b></span><span class="chev" aria-hidden="true">›</span></button>' : ''}
  </div>`);
}
function rememberSheet() {
  const has = !!(S.parentPin && S.parentPin.set);
  sheet(`<div class="sheet-h"><b>🔒 Stay signed in here?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <p class="muted">Next time you open Centsible Kids on this ${/iPad|iPhone|iPod/.test(navigator.userAgent) ? 'device' : 'device'}, just type your PIN instead of signing in with Google. It locks again after ${autoLockMin()} minutes away, or when someone switches to a kid. You can turn this off any time in Settings.</p>
    <form data-form="rememberDev" class="form">${has ? '<p class="fine">You already have a parent PIN. You will use it here too.</p>' : `<p class="fine">Choose a PIN for you (4 to 6 numbers). It’s separate from your kids’ PINs and nobody can look it up.</p>${pinInput('pin', 'Your PIN', 'new-password').replace('maxlength="4"', 'maxlength="6"')}${pinInput('pin2', 'Your PIN again', 'new-password').replace('maxlength="4"', 'maxlength="6"')}`}
    <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Remember this device</button><button type="button" class="link wide-link" data-act="closeSheet">Not now</button></form>`);
}
function parentSecurityCard() {
  if (!isReal()) return '';
  const on = remOk();
  return `<section class="card" data-tour="security"><div class="card-h"><b>🔒 This device &amp; security</b></div>
    ${on ? `<p class="muted">Remembered on this device. Open it with your PIN instead of Google.</p>
    <div class="set-list"><button type="button" class="set-row" data-act="changeParentPinSheet"><span class="set-ic" aria-hidden="true">🔑</span><b>Change my PIN</b><span class="chev" aria-hidden="true">›</span></button>
    <button type="button" class="set-row" data-act="lockNowBtn"><span class="set-ic" aria-hidden="true">🔒</span><b>Lock now</b><span class="chev" aria-hidden="true">›</span></button></div>
    <label class="mt">Lock after being away</label><div class="chips" role="radiogroup" aria-label="Lock after">${AUTOLOCK_CHOICES.map(m => `<button type="button" class="chip-btn${m === autoLockMin() ? ' on' : ''}" data-act="setAutoLock" data-m="${m}" role="radio" aria-checked="${m === autoLockMin()}">${m === 60 ? '1 hour' : m + ' min'}</button>`).join('')}</div>`
    : `<p class="muted">Sign-in is needed each visit. Remember this device to open with just a PIN.</p><button class="btn primary wide" data-act="rememberNow">Remember this device</button>`}
    <div class="set-list"><button type="button" class="set-row" data-act="pDevList"><span class="set-ic" aria-hidden="true">📱</span><b>Devices signed in</b><span class="chev" aria-hidden="true">›</span></button><button type="button" class="set-row" data-act="signOutDeviceAsk"><span class="set-ic" aria-hidden="true">🚪</span><b>Sign out of this device</b><span class="chev" aria-hidden="true">›</span></button></div></section>`;
}
function changeParentPinSheet() {
  sheet(`<div class="sheet-h"><b>🔑 Change my PIN</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <form data-form="changeParentPin" class="form">${[['cur', 'Your PIN now', 'current-password'], ['new1', 'New PIN (4 to 6 numbers)', 'new-password'], ['new2', 'New PIN again', 'new-password']].map(([n, l, a]) => pinInput(n, l, a).replace('maxlength="4"', 'maxlength="6"')).join('')}
    <p class="form-err" role="alert"></p><p class="fine">Not 0000, 1234 or 1212. 5 wrong tries lock this for 15 minutes.</p><button class="btn primary wide" type="submit">Change my PIN</button></form>`);
}
const fmtWhen = iso => { const d = new Date(iso); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
async function pDevListSheet() {
  sheet('<div class="sheet-h"><b>📱 Devices signed in</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p class="muted">Loading…</p>');
  let list = [];
  try { list = (await api('listParentDevices')).result.devices; } catch (e) { closeSheet(); handleErr(e); return; }
  sheet(`<div class="sheet-h"><b>📱 Devices signed in</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <p class="muted">Devices where you opened Centsible Kids with your PIN. Revoke one and it must sign in with Google again.</p>
    <ul class="txs pdev-list">${list.map(d => `<li class="tx"><span class="tx-ic">${/iPad/.test(d.label) ? '📱' : /Mac|PC|Windows|Linux/.test(d.label) ? '💻' : '📱'}</span><div class="tx-m"><b>${esc(d.label)}${d.id === (rem && rem.rid) || d.current ? ' <span class="donated-badge">This device</span>' : ''}</b><small>Last used ${fmtWhen(d.lastUsedAt)} · stays signed in until ${fmtWhen(d.expiresAt).replace(/ .*/, '')} if unused</small></div><button class="btn small danger" data-act="revokePDev" data-id="${esc(d.id)}">Revoke</button></li>`).join('') || '<li class="empty">No remembered devices.</li>'}</ul>
    <button class="btn danger wide" data-act="signOutAllAsk">Sign out everywhere</button>`);
}
function kidSettingsSheet() {
  const k = S.kids[ui.kid];
  sheet(`<div class="sheet-h"><b>⚙️ My settings</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <div class="set-list"><button type="button" class="set-row" data-act="pickEmoji"><span aria-hidden="true">${avatar(k)}</span><b>Change my picture</b><span class="chev" aria-hidden="true">›</span></button>
    <button type="button" class="set-row" data-act="changePinSheet"><span class="set-ic" aria-hidden="true">🔑</span><b>Change PIN</b><span class="chev" aria-hidden="true">›</span></button>${X ? X.kidRow() : ''}</div>${themeBlock()}<div class="set-list set-more"><button type="button" class="set-row" data-act="startTour" data-id="kid"><span class="set-ic" aria-hidden="true">🧭</span><b>Take the tour</b><span class="chev" aria-hidden="true">›</span></button><button type="button" class="set-row" data-act="kidStmts"><span class="set-ic" aria-hidden="true">📄</span><b>Statements</b><span class="chev" aria-hidden="true">›</span></button></div>`);
}
function changePinSheet() {
  sheet(`<div class="sheet-h"><button class="back" data-act="kidSettings" aria-label="Back">‹</button><b>🔑 Change PIN</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <form data-form="changePin" class="form">${pinInput('cur', 'Your PIN now', 'current-password')}${pinInput('new1', 'New PIN (4 numbers)', 'new-password')}${pinInput('new2', 'New PIN again', 'new-password')}
    <p class="form-err" role="alert"></p><p class="fine">Pick numbers that are hard to guess. Not 0000 or 1234. ${esc(kidWhoCap())} gets a note that you changed it.</p>
    <button class="btn primary wide" type="submit">Change my PIN</button></form>`);
}
/** Parent: reset a kid's PIN (PINs are never shown to anyone), and link to setting up a device. */
function devicesSheet(kidId) {
  const k = S.kids[kidId]; if (!k) return;
  sheet(`<div class="sheet-h"><b>📱 Devices &amp; PIN · ${esc(k.name)}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <section class="sheet-sec"><h3>PIN</h3><p class="muted">${esc(pinChangedNote(k))}. Nobody can look up a PIN. If ${esc(k.name)} forgot it, set a new one here. ${esc(k.name)} will be signed out everywhere.</p>
    <form data-form="kidPin" class="form"><input type="hidden" name="kid" value="${esc(k.id)}">${pinInput('pin', 'New PIN for ' + esc(k.name) + ' (4 numbers)', 'off')}<p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Reset PIN</button></form></section>
    <section class="sheet-sec"><h3>Devices</h3><p class="muted">Show a QR code on ${esc(k.name)}’s iPad or phone, then ${esc(k.name)} signs in there with their PIN.</p><button class="btn wide" data-act="addDevice">📱 Set up a kid’s device</button></section>`);
}
/** Parent notices ("Cora changed their PIN"), shown once at the top of the overview. */
function noticesBanner() {
  const n = (S.notices || []); if (!n.length) return '';
  return `<section class="card notice-card" role="status">${n.map(x => `<p>🔑 ${esc(x.text)}</p>`).join('')}<button type="button" class="btn small" data-act="dismissNotices">Got it</button></section>`;
}
function kidShell(inner) {
  const k = S.kids[ui.kid];
  const board = ui.boardMode || kitchenOn();
  return `<div class="shell kid" style="--c:${k.color}"><header class="top kid-top">
    <div class="top-id"><button class="who-btn" data-act="switchUser" data-tour="k-who" aria-label="${esc(k.name)}. Switch user">${avatar(k)}<b>${esc(k.name)} <span aria-hidden="true">▾</span></b></button></div>
    <div class="top-actions"><button type="button" class="pill switch-user kid-switch" data-act="switchUser" aria-haspopup="dialog" aria-label="Switch user, parent login, or family kiosk"><span aria-hidden="true">⇄</span> Switch</button><button class="pill icon-btn" data-act="kidSettings" aria-label="Settings">⚙️</button>${board ? '<button class="pill switch-user" data-act="home">Done</button>' : ''}</div>
  </header>
  <div class="content">${inner}</div>
  ${kidTabs(k)}</div>`;
}

function kidHome(k) {
  const peek = parentPeek();
  const sp = bal(k.id, 'spend'), sv = bal(k.id, 'save');
  const ready = E.waitingMoves(S, k.id).filter(m => E.moveReady(S, m));
  const split = E.allowanceSplit(S, k.id), nd = E.nextAllowanceDay(S);
  const give = E.giveSplit(S, k.id);
  const gifts = !E.giftsOn(S) ? [] : (peek ? E.giftEnvelopes(S, k.id) : E.visibleEnvelopes(S, k.id)).filter(e => e.kind === 'gift' && E.envBalance(S, e.id) > 0);
  const hidden = peek && E.giftsOn(S) ? (S.envelopes || []).filter(e => e.kind === 'gift' && e.forKid === k.id && e.kid !== k.id && E.envBalance(S, e.id) > 0) : [];
  const earned = E.interestEarned(S, k.id);
  const note = ready.length ? `<p class="quiet-note">${peek ? k.name + "'s wait is over — " + k.name + " can move money to Spend." : "Your wait is over — you can move money to Spend."} <button type="button" class="link" data-act="tab" data-t="save">Take a look</button></p>` : '';
  const giftCard = gifts.length ? `<button class="bucket giftb wide" data-act="tab" data-t="give"><span class="b-ic">🎁</span><span class="b-copy"><small>${esc(gifts[0].title)}</small><em>${peek ? 'a surprise ' + k.name + " is holding" : "a surprise you're holding"}</em></span><div class="num">${fmt(gifts.reduce((a, e) => a + E.envBalance(S, e.id), 0))}</div></button>` : '';
  const surprise = hidden.map(e => `<button class="bucket giftb wide" data-act="tab" data-t="give"><span class="b-ic">🎁</span><span class="b-copy"><small>${esc(e.title)}</small><em>${esc(S.kids[e.kid].name)} is holding this as a surprise — ${esc(k.name)} doesn't see it</em></span><div class="num">${fmt(E.envBalance(S, e.id))}</div></button>`).join('');
  const splitCtl = peek ? '' : `<p class="split-say">How it splits<small> Tap + for more Save, − for more Spend</small></p>
   <div class="split"><button class="round" data-act="split" data-d="-10" aria-label="Less to Save">−</button><div class="split-bar"><i style="width:${k.savePct}%"></i></div><button class="round" data-act="split" data-d="10" aria-label="More to Save">+</button></div>`;
  return `${peek ? '' : note}
  <section class="total" data-tour="k-total"><small>${peek ? esc(k.name) + "'s money" : 'All my money'}</small><div class="big">${fmt(sp + sv)}</div>${earned ? `<p class="quiet">includes ${fmt(earned)} interest</p>` : ''}</section>
  <button class="bucket save wide" data-act="tab" data-t="save" data-tour="k-save"><span class="b-ic">🌱</span><span class="b-copy"><small>Save</small><em>for later</em></span><div class="num">${fmt(sv)}</div></button>
  <div class="grid2">
   <button class="bucket spend" data-act="tab" data-t="spend" data-tour="k-spend"><span class="b-ic">💸</span><small>Spend</small><div class="num">${fmt(sp)}</div><em>for things I want now</em></button>
   ${S.settings.giveOn === false ? '' : `<button class="bucket giveb" data-tour="k-give" data-act="tab" data-t="give"><span class="b-ic">💛</span><small>Give</small><div class="num">${fmt(give.total)}</div><em>for helping others</em></button>`}
  </div>
  ${giftCard}${surprise}
  ${peek ? pKidTools(k) : ''}
  <section class="card" data-tour="k-allow"><div class="card-h"><b>💵 ${peek ? 'Weekly allowance' : 'My weekly allowance'}</b></div>
   <p class="muted">${fmt(E.allowanceFor(S, k.id))} every ${E.DOWS[S.settings.allowanceDow]}. Next one: <b>${fmtDay(nd)}</b> (${dayWord(nd - S.today)})</p>
   ${splitCtl}
   <div class="split-nums"><span class="sp">💸 Spend <b>${fmt(split.spend)}</b></span><span class="sv">🌱 Save <b>${fmt(split.save)}</b></span></div></section>
  <button class="card grow-jump" data-act="tab" data-t="grow" data-tour="k-grow"><div class="card-h"><b>🔮 ${peek ? 'What will ' + esc(k.name) + "'s money grow to?" : 'What will my money grow to?'}</b></div><p class="muted">See charts and a peek at 3, 6, and 12 months from now.</p></button>
  ${kidStarsCard(k, peek)}
  <section class="card"><div class="card-h"><b>Latest</b></div>${txList(kidTxs(k.id), 'home-' + k.id)}</section>`;
}
// ---------- goal picture picker (v18): 10 categories, 160+ emoji with search words ----------
const GOAL_CATS = (() => {
  const mk = (id, label, icon, s) => ({ id, label, icon, items: s.split('|').map(x => { const [e, k] = x.split(':'); return { e, k: (k || '') + ' ' + label.toLowerCase() }; }) });
  return [
    mk('toys', 'Toys', '🧸', '🧸:teddy bear plush stuffed|🪀:yo-yo|🪁:kite|🧩:puzzle|🎲:dice board game|♟️:chess|🪆:nesting doll|🚂:train|🚗:toy car|🏎️:race car|🚁:helicopter|🛴:scooter|🦖:dinosaur trex|🦕:dinosaur long neck|🤖:robot|🧱:blocks lego bricks|🪅:pinata|🎠:carousel horse|🪄:magic wand|🎪:circus'),
    mk('games', 'Games & tech', '🎮', '🎮:video game controller console|🕹️:joystick arcade|💻:laptop computer|📱:phone|🎧:headphones music|⌚:watch|📷:camera|📸:photo|🔋:battery|🖥️:desktop monitor|⌨️:keyboard|🖱️:mouse|📺:tv television|🔊:speaker|🎤:microphone karaoke|💾:disk|🎬:movie film|📀:disc|🕶️:sunglasses|🔭:telescope|🛰️:satellite|🧮:abacus'),
    mk('animals', 'Animals', '🐶', '🐶:dog puppy|🐱:cat kitten|🐰:rabbit bunny|🐹:hamster|🐠:fish aquarium|🐢:turtle|🐴:horse pony|🦄:unicorn|🐦:bird|🦜:parrot|🐍:snake|🦎:lizard|🐸:frog|🦋:butterfly|🐝:bee|🐞:ladybug|🦊:fox|🐻:bear|🐼:panda|🦁:lion|🐘:elephant|🦒:giraffe|🐬:dolphin|🐳:whale|🦈:shark|🐙:octopus|🦉:owl|🐧:penguin'),
    mk('sports', 'Sports & outdoors', '⚽', '⚽:soccer football|🏀:basketball|🏈:football|⚾:baseball|🎾:tennis|🏐:volleyball|🏓:ping pong|🏒:hockey|🥍:lacrosse|🏸:badminton|🛹:skateboard|🚲:bike bicycle|⛸️:ice skates|🛼:roller skates|🏂:snowboard|⛷️:ski|🏊:swim|🧗:climbing|🏕️:camping tent|🎣:fishing|🪂:parachute|🛶:canoe|🥋:karate martial arts|🤸:gymnastics|⛳:golf|🏹:archery'),
    mk('art', 'Art & crafts', '🎨', '🎨:paint palette|🖌️:paintbrush|🖍️:crayon|✏️:pencil|📓:notebook journal|✂️:scissors|🧵:thread sewing|🧶:yarn knit|🪡:needle|🎭:theater drama|🎸:guitar|🎹:piano keyboard|🥁:drums|🎻:violin|🎺:trumpet|🎷:saxophone|🪘:drum|🎼:music notes|📸:photography|🧪:science experiment|🧫:lab|🔬:microscope|💎:gems jewelry|🪩:disco'),
    mk('books', 'Books & school', '📚', '📚:books reading|📖:book|📕:red book|📗:green book|🎒:backpack|🖊️:pen|📐:ruler|🧮:math|🌍:globe world|🗺️:map|🔤:letters abc|🧠:brain|🏫:school|🎓:graduation|📝:notes|📏:ruler|💡:idea light|🔢:numbers'),
    mk('treats', 'Treats', '🍦', '🍦:ice cream|🍰:cake|🧁:cupcake|🍩:donut|🍪:cookie|🍫:chocolate|🍬:candy|🍭:lollipop|🍕:pizza|🍔:burger|🌮:taco|🍟:fries|🍿:popcorn|🥤:soda drink|🧋:boba bubble tea|🍓:strawberry|🍉:watermelon|🍎:apple|🥞:pancakes|🍿:movie snack|🧇:waffle|🍯:honey'),
    mk('trips', 'Trips & fun', '🎢', '🎢:roller coaster theme park|🎡:ferris wheel|🎠:carnival|✈️:airplane flight|🚀:rocket space|🏖️:beach|🏝️:island|🏔️:mountain|🗽:statue liberty new york|🏰:castle|🚢:cruise ship|🚌:bus trip|🎳:bowling|🎯:darts target|🎟️:tickets|🎬:movies|🎤:concert|🏟️:stadium game|⛺:camp|🌋:volcano|🎆:fireworks|🎡:fair'),
    mk('clothes', 'Clothes', '👟', '👟:sneakers shoes|👕:t-shirt|👗:dress|👖:jeans|🧥:jacket coat|🧢:cap hat|👒:sun hat|🧣:scarf|🧤:gloves|🩳:shorts|🥾:boots|🩴:sandals|👜:bag purse|🎽:jersey|🧦:socks|👓:glasses|💍:ring|🎀:bow|👑:crown|🩰:ballet shoes'),
    mk('gifts', 'Gifts', '🎁', '🎁:present gift|🎈:balloon|🎉:party|🎂:birthday|💐:flowers bouquet|🌹:rose|💌:card letter|💝:heart gift|🧸:teddy|🕯️:candle|🛍️:shopping|💰:money|🐷:piggy bank|🏆:trophy|⭐:star|🌈:rainbow|🏠:house room|🛏️:bed room|🪴:plant|🎄:christmas|🕎:hanukkah|🪔:diwali lamp'),
  ];
})();
const GOAL_BGS = ['#ffd6e8', '#ffe3c2', '#fff3b0', '#d8f5d0', '#cdeefd', '#e0d8ff', '#f5d9ff', '#e6e6e6'];
const goalEmojiCount = () => GOAL_CATS.reduce((a, c) => a + c.items.length, 0);
const GOAL_PHOTO_MAX = 150 * 1024;

// goal photos live on the server (authenticated, per family); we fetch them once and keep a blob URL
const photoCache = {}; const photoAsk = new Set();
function goalIcon(g) {
  if (g.photo > 0) {
    const key = g.id + ':' + g.photo, url = photoCache[key];
    if (url) return `<img class="g-img" alt="" src="${url}">`;
    if (isReal() && !photoAsk.has(key)) { photoAsk.add(key); api('goalPhoto', { args: { id: g.id } }).then(r => { const x = r.result; const bin = atob(x.data); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); photoCache[key] = URL.createObjectURL(new Blob([u8], { type: x.mime })); render(); }).catch(() => photoAsk.delete(key)); }
  } else if (photoCache['d' + g.id]) return `<img class="g-img" alt="" src="${photoCache['d' + g.id]}">`;
  return `<span class="g-ic">${esc(g.emoji)}</span>`;
}
const wdWhen = r => fmtDayShort(r.day);
/** Who a kid asks: what the kid calls the grown-ups (Dad, or Dad or Mom). Never a real full name; 'a parent' when we don't know. */
function kidWho() {
  if (!(isReal() && sess && sess.role === 'kid')) return 'a parent';
  const names = [...new Set((S.parents || []).map(p => String(p.name || '').trim()).filter(Boolean))];
  return names.length === 1 ? names[0] : names.length === 2 ? names[0] + ' or ' + names[1] : 'a parent';
}
const kidWhoCap = () => { const w = kidWho(); return w.charAt(0).toUpperCase() + w.slice(1); };
/** Who is reading: the kid's own screens, or a parent (including a parent looking at a kid's page). */
const audNow = () => (ui.screen === 'kid' ? 'kid' : 'parent');
const wdCtx = r => ({ kidName: (S.kids[r.kid] || {}).name || '', method: E.withdrawalMethod(r), status: r.status, what: r.what, cents: r.cents, who: kidWho(), by: r.decidedBy });
const wdStatusText = r => E.say('withdrawStatus', audNow(), wdCtx(r));
const wdIcon = r => r.status === 'undone' ? '↩️' : r.status === 'handed' ? '✅' : (E.withdrawalMethod(r) === 'buy' ? '🛍️' : '💵');
const wdTitle = r => r.what || (E.withdrawalMethod(r) === 'buy' ? 'Something to buy' : 'Cash');
function wdRow(r, peek) {
  const icon = wdIcon(r);
  return `<li class="req wd ${r.status}"><button type="button" class="wd-row" data-act="${peek ? 'wdSheet' : 'wdReceipt'}" data-r="${r.id}"><span class="tx-ic">${icon}</span><div class="tx-m"><b>${esc(wdTitle(r))}</b><small>${wdStatusText(r)} · ${wdWhen(r)}</small></div><span class="amt${r.status === 'undone' ? ' undone' : ''}">${fmt(r.cents)}</span></button></li>`;
}
function kidSpend(k) {
  const sp = bal(k.id, 'spend');
  const peek = parentPeek();
  const wds = S.requests.filter(r => r.kid === k.id && r.kind === 'withdrawal').sort((a, b) => b.id - a.id).slice(0, 6);
  const legacy = S.requests.filter(r => r.kid === k.id && r.kind !== 'gift' && r.kind !== 'withdrawal' && r.status !== 'pending').sort((a, b) => b.id - a.id).slice(0, 3);
  const gifts = !E.giftsOn(S) ? [] : S.requests.filter(r => r.kid === k.id && r.kind === 'gift' && r.status === 'pending');
  const rr = wds.map(r => wdRow(r, peek)).join('') + legacy.map(r => `<li class="req ${r.status}"><span class="tx-ic">${r.status === 'approved' ? '✅' : '↩️'}</span><div class="tx-m"><b>${esc(r.what)}</b><small>${r.status === 'approved' ? 'Paid out' : 'Not paid out'} · ${fmtDayShort(r.day)}</small></div><span class="amt">${fmt(r.cents)}</span></li>`).join('');
  const gl = gifts.map(r => `<li class="req pending"><span class="tx-ic">🎁</span><div class="tx-m"><b>${esc(r.what)}</b><small>Gift request waiting for ${esc(kidWho())} · ${fmtDayShort(r.day)}</small></div><span class="amt">${fmt(r.cents)}</span></li>`).join('');
  return `<section class="hero spend"><small>💸 Spend</small><div class="big">${fmt(sp)}</div><p class="quiet rate-line">Earning <b>${fmtPct(S.settings.spendAprBps)} a year</b>${sp > 0 && S.settings.spendAprBps ? ` · about ${cNice(E.spendInterestFor(S, sp))} this month` : ''}</p></section>
  ${peek ? '' : `<div class="actions"><button class="btn primary" data-act="askSpend"${sp <= 0 ? ' disabled' : ''}>💸 Take out money</button><button class="btn" data-act="toSave">🌱 Move to Save</button></div>${sp <= 0 ? '<p class="fine">Nothing in Spend to take out yet.</p>' : ''}`}
  <section class="card"><div class="card-h"><b>${peek ? 'Withdrawals' : 'My withdrawals'}</b></div><ul class="txs">${rr || `<li class="empty">${peek ? 'None yet' : 'No withdrawals yet — you can take money out of Spend any time.'}</li>`}</ul></section>
  ${gl ? `<section class="card"><div class="card-h"><b>Gift requests</b></div><ul class="txs">${gl}</ul></section>` : ''}
  <section class="card"><div class="card-h"><b>Spend history</b></div>${txList(kidTxs(k.id, 'spend'), 'spend-' + k.id)}</section>`;
}
let goalMoveT = 0;
/** Keep keyboard focus on the same arrow after a move re-renders the list (or the other arrow if that one is now disabled). */
function goalFocus(gid, d, had) { if (!had) return; const q = s => document.querySelector(`#app [data-act=goalMove][data-g="${gid}"][data-d="${s}"]`); const b = q(d); const el = b && !b.disabled ? b : q(-d); if (el) el.focus({ preventScroll: true }); }
/**
 * v18 goals list (kid Save tab and the parent's page for a kid). Savings fill goals in priority order (#1 first), so
 * $15 across three $10 goals shows $10 / $5 / $0 instead of "enough" for every one. manage = show reorder + edit controls.
 */
function goalList(k, { manage, who }) {
  const plan = E.goalPlan(S, k.id), n = plan.length; if (!n) return '';
  const sv = bal(k.id, 'save'), need = plan.reduce((a, r) => a + r.goal.cents, 0), ready = plan.filter(r => r.state === 'ready').length;
  const kidSays = who === 'kid';
  const sum = `<div class="wf-sum"><p><b>${fmt(sv)}</b> in Save covers <b>${ready} of ${n}</b> ${n === 1 ? 'goal' : 'goals'}${need > sv ? ` · ${fmt(need - sv)} more for all` : ' 🎉'}</p>${n > 1 ? `<small>Savings fill #1 first, then #2, and so on.${manage ? ' Use the up and down arrows to change what comes first.' : ''}</small>` : ''}</div>`;
  const rows = plan.map(r => {
    const g = r.goal, st = r.state;
    const status = st === 'ready' ? (kidSays ? '🎉 You have enough!' : '🎉 Enough saved · ready to buy') : st === 'partial' ? `${fmt(r.left)} to go · ${r.pct}% saved` : (r.rank > 1 ? `Waiting for #${r.rank - 1} · ${fmt(r.left)} to go` : `${fmt(r.left)} to go`);
    const pic = manage ? `<button type="button" class="g-pic" data-act="editGoal" data-g="${g.id}" aria-label="Edit ${esc(g.name)}">${goalIcon(g)}<em class="g-edit" aria-hidden="true">✎</em></button>` : `<span class="g-pic">${goalIcon(g)}</span>`;
    const ord = manage && n > 1 ? `<div class="g-ord" role="group" aria-label="Priority for ${esc(g.name)}"><button type="button" class="g-mv" data-act="goalMove" data-k="${esc(k.id)}" data-g="${g.id}" data-d="-1" aria-label="Move ${esc(g.name)} up"${r.rank === 1 ? ' disabled' : ''}><svg class="g-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 15 12 8.5 18.5 15"/></svg></button><button type="button" class="g-mv" data-act="goalMove" data-k="${esc(k.id)}" data-g="${g.id}" data-d="1" aria-label="Move ${esc(g.name)} down"${r.rank === n ? ' disabled' : ''}><svg class="g-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 9 12 15.5 18.5 9"/></svg></button></div>` : '';
    return `<li class="goal wf wf-${st}${st === 'ready' ? ' done' : ''}${g.bg ? ' has-bg' : ''}${ui.goalFlash === g.id ? ' moved' : ''}"${g.bg ? ` style="--gbg:${esc(g.bg)}"` : ''} data-goal="${g.id}"><span class="g-lead"><span class="g-rank" aria-label="Priority ${r.rank}">#${r.rank}</span>${pic}</span><div class="g-m"><div class="g-top"><b>${esc(g.name)}</b><span>${fmt(r.funded)} of ${fmt(g.cents)}</span></div><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.pct}" aria-label="${esc(g.name)} ${r.pct}% saved"><i style="width:${r.pct}%"></i></div><small class="g-st">${status}</small></div>${ord}</li>`;
  }).join('');
  return `${sum}<ul class="goals wf-list">${rows}</ul>`;
}
function kidSave(k) {
  const sv = bal(k.id, 'save'), moves = E.waitingMoves(S, k.id);
  const peek = parentPeek();
  const goals = goalList(k, { manage: !peek, who: peek ? 'parent' : 'kid' });
  const mv = moves.map(m => { const ready = E.moveReady(S, m), left = E.moveDaysLeft(S, m), total = S.settings.coolingDays, pct = Math.floor((total - left) * 100 / total);
    return ready ? `<li class="move ready"><div class="m-top"><b>${peek ? 'Ready — waiting for ' + k.name + ' to confirm ' + fmt(m.cents) + ' to Spend' : '🎉 Ready! Move ' + fmt(m.cents) + ' to Spend?'}</b><small>${peek ? 'Asked' : 'You asked'} on ${fmtDayShort(m.startDay)}. It kept earning interest while it waited.</small></div>${peek ? '' : '<div class="actions"><button class="btn primary" data-act="confirmMove" data-m="' + m.id + '">Yes, move it</button><button class="btn" data-act="cancelMove" data-m="' + m.id + '">Keep it saved</button></div>'}</li>`
      : `<li class="move"><div class="m-top"><b>⏳ ${fmt(m.cents)} on its way to Spend</b><span class="count"><b>${left}</b> ${left === 1 ? 'day' : 'days'} to go</span></div><div class="bar"><i style="width:${pct}%"></i></div><small>Ready on ${fmtDay(m.readyDay)}. It stays in Save and keeps earning until then.</small>${peek ? '' : `<button class="link" data-act="cancelMove" data-m="${m.id}">Never mind, cancel</button>`}</li>`; }).join('');
  const earned = E.interestEarned(S, k.id, 'save');
  return `<section class="hero save" data-tour="k-savehero"><small>🌱 Save</small><div class="big">${fmt(sv)}</div><p class="quiet rate-line">Earning ${E.teaserActive(S, k.id) ? moRate(E.saveRateBps(S, k.id)) + ' · ⭐ super interest' : `<b>${yr(E.saveRateBps(S, k.id))} a year</b>`}${sv > 0 ? ` · about ${cNice(E.saveInterestFor(S, k.id, sv))} this month` : ''}</p>${earned ? `<p class="quiet">Interest so far ${fmt(earned)}</p>` : ''}</section>
  <section class="card goals-card"><div class="card-h"><b>🎯 ${peek ? 'Goals' : 'My goals'}</b>${peek ? '' : '<button class="pill" data-act="newGoal">+ New goal</button>'}</div>${goals || `<ul class="goals"><li class="empty">${peek ? 'No goals yet' : 'Pick something to save for!'}</li></ul>`}</section>
  <button type="button" class="grow-entry" data-act="openGrow" data-tour="k-grow"><span class="ge-ic" aria-hidden="true">📈</span><span class="ge-copy"><b>${peek ? 'See how ' + esc(k.name) + '’s savings grow' : 'See how your savings grow'}</b><small>Try saving more and watch it grow over time</small></span><span class="chev" aria-hidden="true">›</span></button>
  ${moves.length ? `<section class="card"><div class="card-h"><b>Moving money out</b></div><ul class="moves">${mv}</ul></section>` : ''}
  ${peek ? '' : `<div class="actions"><button class="btn primary" data-act="askMove" ${E.movableSave(S, k.id) <= 0 ? 'disabled' : ''}>⏳ Ask to move to Spend</button></div>
  ${S.settings.lockupOn === false || !S.settings.coolingDays ? '<p class="fine">You can move money from Save to Spend any time.</p>' : `<p class="fine" data-tour="k-lockup">Taking money out of Save needs a ${S.settings.coolingDays}-day wait so we don't buy on impulse. After the wait, you decide: move it or keep saving.</p>`}`}
  <section class="card"><div class="card-h"><b>Save history</b></div>${txList(kidTxs(k.id, 'save'), 'save-' + k.id)}</section>`;
}


function kidGive(k) {
  const give = E.giveSplit(S, k.id);
  const peek = parentPeek();
  const gifts = !E.giftsOn(S) ? [] : (peek ? E.giftEnvelopes(S, k.id) : E.visibleEnvelopes(S, k.id)).filter(e => e.kind === 'gift');
  const hidden = peek && E.giftsOn(S) ? (S.envelopes || []).filter(e => e.kind === 'gift' && e.forKid === k.id && e.kid !== k.id) : [];
  const used = E.matchUsedInMonth(S, k.id, S.today);
  const cap = S.settings.matchCapCents || 0;
  const ratio = matchLabel();
  const dons = (S.donations || []).filter(d => d.kid === k.id).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || b.id - a.id);
  const giftCards = gifts.map(e => {
    const left = E.envBalance(S, e.id);
    return `<li class="env-card"><div class="m-top"><b>🎁 ${esc(e.title)}</b><span class="amt">${fmt(left)}</span></div><small>${esc(e.occasion)} · a surprise — don't tell ${esc(S.kids[e.forKid].name)}!</small>
      ${left > 0 ? (peek ? `<small class="muted">A surprise ${k.name} is holding for ${esc(S.kids[e.forKid].name)}</small>` : `<button class="btn primary small" data-act="askGift" data-e="${e.id}">Ask to spend this on a gift for ${esc(S.kids[e.forKid].name)}</button>`) : '<small class="muted">All used up</small>'}</li>`;
  }).join('');
  const cards = E.visibleCharities(S).map(c => { const ch = E.enrichCharity(c) || c; return `<button class="charity-card" data-act="openCharity" data-id="${esc(ch.id)}"><span class="g-ic">${ch.emoji}</span><b>${esc(ch.name)}</b>${ch.cause ? `<em class="cause-tag">${esc(ch.cause)}</em>` : ''}<small>${esc(ch.blurb)}</small></button>`; }).join('');
  const donLi = '';
  const matchSay = (S.settings.matchBps || 0) === 0
    ? (peek ? 'You are not matching donations right now.' : kidWhoCap() + ' is not matching donations right now.')
    : `${esc(E.say('matchRule', peek ? 'parent' : 'kid', { s: S, kidName: k.name, who: kidWhoCap() }))}${cap ? ` — ${fmt(Math.max(0, cap - used))} left this month` : ''}. Money already put in Give by the family is not matched again.`;
  const hiddenCards = hidden.map(e => {
    const left = E.envBalance(S, e.id);
    return `<li class="env-card"><div class="m-top"><b>🎁 ${esc(e.title)}</b><span class="amt">${fmt(left)}</span></div><small>${esc(e.occasion)} · ${esc(S.kids[e.kid].name)} is holding this as a surprise — ${esc(k.name)} doesn't see it</small></li>`;
  }).join('');
  const fresh = dons.filter(d => d.payoutId && S.today - (d.paidDay || 0) <= 14);
  const deliveredNote = fresh.length ? `<p class="delivered-note" role="status">🎉 Your gift was delivered 💛 <span>${fresh.map(d => esc(d.charityName) + ' · ' + fmt(d.cents + (d.matchCents || 0))).join(' · ')}</span></p>` : '';
  return `${deliveredNote}<section class="hero giveh"><small>💛 Give</small><div class="big">${fmt(give.total)}</div><p>${peek ? esc(k.name) + ' put in' : 'You put in'} <b>${fmt(give.fromKid)}</b> · family put in <b>${fmt(give.fromParent)}</b> · doesn't earn interest</p></section>
  <p class="est">${matchSay}</p>
  ${peek ? '' : `<div class="actions"><button class="btn" data-act="toGive" data-from="spend" ${bal(k.id, 'spend') <= 0 ? 'disabled' : ''}>Move from Spend</button><button class="btn" data-act="toGive" data-from="save" ${E.movableSave(S, k.id) <= 0 ? 'disabled' : ''}>Move from Save</button></div>
  <p class="fine">You can also give straight from Spend or Save when you pick a place${S.settings.lockupOn !== false && S.settings.coolingDays && S.settings.giveFromSaveExempt === false ? '. Save has a ' + S.settings.coolingDays + '-day wait first, even for giving.' : ' — Save does not have a wait when it\'s for giving.'}</p>`}
  ${gifts.length ? `<section class="card"><div class="card-h"><b>🎁 ${peek ? 'Gift envelopes ' + k.name + ' is holding' : "Gift envelopes I'm holding"}</b></div><ul class="envs">${giftCards}</ul></section>` : ''}
  ${hiddenCards ? `<section class="card"><div class="card-h"><b>🎁 Surprises for ${esc(k.name)}</b></div><p class="muted">${k.name} can't see these.</p><ul class="envs">${hiddenCards}</ul></section>` : ''}
  <section class="card" data-tour="k-charities"><div class="card-h"><b>Pick a place to give</b></div>
    <p class="muted">Tap a card to learn what they do, then give from Spend, Save, or Give.</p>
    <div class="charity-grid">${cards || '<p class="empty">' + esc(kidWhoCap()) + ' needs to add places to give in settings.</p>'}</div>
  </section>
  ${givingCard(k, peek)}
  <section class="card"><div class="card-h"><b>Give history</b></div>${txList(kidTxs(k.id, 'give').concat(kidTxs(k.id, 'gift')).sort((a, b) => b.day - a.day || b.id - a.id), 'give-' + k.id)}</section>`;
}

/** "My giving": lifetime totals (kid part and the match kept apart), per charity, milestones, and a timeline with a status. */
function givingCard(k, peek, compact) {
  const g = E.givingSummary(S, k.id), who = kidWhoCap();
  const aud = peek || ui.screen !== 'kid' ? 'parent' : 'kid';
  const youGave = aud === 'kid' ? 'You gave' : esc(k.name) + ' gave', adder = aud === 'kid' ? who + ' added' : 'you added';
  const line = g.total || g.waiting ? `${youGave} <b>${fmt(g.gave)}</b>${g.matched ? ` · ${adder} <b>${fmt(g.matched)}</b>` : ''} · <b>${fmt(g.total)}</b> total` : (aud === 'kid' ? 'Nothing given yet. Pick a place above to start 💛' : esc(k.name) + ' has not given yet');
  if (compact) return `<p class="giving-line">💛 ${line}${g.waiting ? ` · ${fmt(g.waiting)} waiting` : ''}</p>`;
  const stat = d => d.status === 'waiting' ? (aud === 'kid' ? 'Waiting for ' + who : 'Waiting for you') : d.status === 'returned' ? 'Returned to Give' : 'Donated' + (d.matchCents ? ' · ' + (aud === 'kid' ? who : 'You') + ' added ' + fmt(d.matchCents) : '');
  const raw = S.donations || [];
  const tl = g.timeline.map(d => { const full = raw.find(x => x.id === d.id) || {}; const sent = d.status === 'donated' && full.payoutId;
    return `<li class="tx giving-${d.status}"><span class="tx-ic">${d.status === 'waiting' ? '⏳' : d.status === 'returned' ? '↩️' : '💛'}</span><div class="tx-m"><b>${esc(d.emoji || '')} ${esc(d.name)} <span class="donated-badge ${d.status}">${d.status === 'waiting' ? 'Waiting' : d.status === 'returned' ? 'Returned' : sent ? 'Delivered' : 'Donated'}</span></b><small>${esc(stat(d))} · ${fmtDayShort(d.day)}</small>${d.status === 'waiting' && aud === 'kid' ? `<button type="button" class="link" data-act="takeBackDon" data-d="${d.id}">Take it back</button>` : ''}</div><span class="amt">${fmt(d.cents + d.matchCents)}</span></li>`; });
  const shown = ui.givingAll === k.id ? tl : tl.slice(0, 5);
  const per = g.charities.map(c => `<li><span>${esc(c.emoji || '💛')} ${esc(c.name)}</span><b>${fmt(c.total)}</b></li>`).join('');
  const ms = E.MILESTONES.map(m => `<span class="ms${g.reached.includes(m) ? ' on' : ''}" title="${fmt(m)} given">${g.reached.includes(m) ? '⭐' : '☆'} ${fmt(m).replace('.00', '')}</span>`).join('');
  return `<section class="card giving-card" data-tour="k-giving"><div class="card-h"><b>💛 ${aud === 'kid' ? 'My giving' : esc(k.name) + '’s giving'}</b></div>
    <div class="giving-total"><div class="big">${fmt(g.total)}</div><small>given to charities in all</small></div>
    <p class="giving-line">${line}</p>${g.waiting ? `<p class="fine">${fmt(g.waiting)} is on hold, waiting for ${aud === 'kid' ? esc(who) : 'you'} to say yes.</p>` : ''}
    ${per ? `<ul class="giving-per" aria-label="Given to each charity">${per}</ul>` : ''}
    ${g.total ? `<div class="milestones" aria-label="Giving milestones">${ms}</div>${g.next ? `<p class="fine">${fmt(g.nextLeft)} more to reach ${fmt(g.next).replace('.00', '')} 🎯</p>` : ''}` : ''}
    <ul class="txs giving-tl">${shown.join('') || '<li class="empty">No gifts yet</li>'}</ul>${tl.length > 5 ? `<button type="button" class="link" data-act="givingAll" data-k="${k.id}">${ui.givingAll === k.id ? 'Show less' : 'See all ' + tl.length}</button>` : ''}</section>`;
}
function kidCharityDetail(k) {
  const raw = (S.charities || []).find(c => String(c.id) === String(ui.charity));
  const ch = E.enrichCharity(raw);
  if (!ch) return kidGive(k);
  const impacts = (ch.impacts || []).slice(0, 4).map(t => `<li>${esc(t)}</li>`).join('');
  const host = (() => { try { return new URL(ch.url).host.replace(/^www\./, ''); } catch (e) { return ''; } })();
  return `<button class="back inline" data-act="backGive">‹ All places to give</button>
    <section class="charity-hero">
      <div class="charity-emo" aria-hidden="true">${ch.emoji}</div>
      <h2>${esc(ch.name)}</h2>
      ${ch.cause ? `<p class="cause-tag">${esc(ch.cause)}</p>` : ''}
      <p class="lead">${esc(ch.blurb)}</p>
    </section>
    ${impacts ? `<section class="card"><div class="card-h"><b>What your money can do</b></div><ul class="impact">${impacts}</ul><p class="fine">These are things ${esc(ch.name)} publishes about its work.</p></section>` : ''}
    ${parentPeek() ? '' : `<button class="btn primary wide" data-act="startDonate" data-id="${esc(ch.id)}">💛 Give</button>`}
    ${ch.url ? `<p class="fine">A parent can read more on the official site${host ? ` (${esc(host)})` : ''}. <button type="button" class="link" data-act="openCharitySite" data-url="${esc(ch.url)}">Open site</button></p>` : ''}`;
}
function weeklySaveFor(k) {
  const cap = E.allowanceFor(S, k.id);
  const v = ui.weeklySave == null ? E.allowanceSplit(S, k.id).save : ui.weeklySave;
  return Math.max(0, Math.min(cap, Math.round(v)));
}
function extraSaveFor() {
  const v = ui.extraSave;
  return Number.isInteger(v) && v > 0 ? Math.min(100000, v) : 0;
}
function paintGrow(k) {
  const box = document.getElementById('proj-live');
  if (box) box.innerHTML = projInner(k);
  const allow = E.allowanceFor(S, k.id), w = weeklySaveFor(k), x = extraSaveFor(), dow = E.DOWS[S.settings.allowanceDow];
  const amt = document.getElementById('grow-save-amt'); if (amt) amt.innerHTML = `<b>${fmt(w)}</b> to Save`;
  const nums = document.querySelector('.grow-card .split-nums'); if (nums) nums.innerHTML = `<span class="sp">💸 Spend <b>${fmt(allow - w)}</b></span><span class="sv">🌱 Save <b>${fmt(w)}</b></span>`;
  const lab = document.getElementById('grow-allow-note'); if (lab) lab.textContent = `That’s ${fmt(w)} of your ${fmt(allow)} allowance, every ${dow}.`;
  const tot = document.getElementById('grow-week-total'); if (tot) tot.innerHTML = x ? `All together, that’s <b>${fmt(w + x)}</b> going into Save every ${dow} (${fmt(w)} from your allowance and ${fmt(x)} extra).` : `All together, that’s <b>${fmt(w)}</b> going into Save every ${dow}.`;
  document.querySelectorAll('.grow-extra .chip-btn').forEach(b => b.classList.toggle('on', +b.dataset.v === x));
}
function projInner(k) {
  const wSave = weeklySaveFor(k), extra = extraSaveFor();
  const p = E.project(S, k.id, { months: 12, contribute: true, weeklySaveCents: wSave, extraSaveCents: extra });
  const cells = [3, 6, 12].map(n => {
    const h = p.horizons[n], grown = h.total - p.start.total;
    const label = n === 12 ? '1 year' : n + ' months';
    return `<div class="hcell"><small>In ${label}</small><b>${fmt(h.total)}</b><em>${grown >= 0 ? '+' : ''}${fmt(grown)}</em></div>`;
  }).join('');
  const year = p.horizons[12];
  const peek = parentPeek(), who = peek ? k.name : 'you', yours = peek ? k.name + "'s" : 'your';
  const weekly = wSave + extra;
  const how = extra ? `<b>${fmt(weekly)} in Save</b> every week (${fmt(wSave)} from allowance and ${fmt(extra)} extra)` : `<b>${fmt(wSave)} in Save</b> and <b>${fmt(E.allowanceFor(S, k.id) - wSave)} in Spend</b> every week`;
  const cap = `If ${who} keep${peek ? 's' : ''} putting ${how}, ${yours} ${fmt(p.start.total)} could grow to <b>${fmt(year.total)}</b> in a year, including about <b>${fmt(year.interest)}</b> interest.`;
  return `${projLine(p.series, [p.horizons[3], p.horizons[6], p.horizons[12]])}<div class="horiz">${cells}</div><p class="est">This is only an estimate. It uses today's rules and assumes you don't spend from the bank. Nothing here moves money yet.</p><p class="muted">${cap}</p>`;
}
function kidGrow(k) {
  const wSave = weeklySaveFor(k), extra = extraSaveFor(), allow = E.allowanceFor(S, k.id);
  const dow = E.DOWS[S.settings.allowanceDow];
  const peek = parentPeek();
  const yours = peek ? esc(k.name) + "'s" : 'your';
  const extraVal = extra ? (extra / 100).toFixed(2) : '';
  const chips = [0, 100, 200, 500, 1000].map(c => `<button type="button" class="chip-btn${extra === c ? ' on' : ''}" data-act="projExtraChip" data-v="${c}">${c === 0 ? 'None' : fmt(c)}</button>`).join('');
  return `<div class="sub-top"><button type="button" class="pill" data-act="tab" data-t="save">‹ Save</button><b>🔮 ${peek ? 'What will ' + esc(k.name) + "'s money grow to?" : 'What will my money grow to?'}</b></div>
  <section class="card grow-card">
    <label class="l" for="grow-save">Each ${dow}, how much of ${yours} <b>${fmt(allow)}</b> allowance goes to Save?</label>
    <p class="grow-amt" id="grow-save-amt"><b>${fmt(wSave)}</b> to Save</p>
    <input id="grow-save" class="slider" type="range" min="0" max="${allow}" step="25" value="${wSave}" data-act="projSave" aria-valuemin="0" aria-valuemax="${allow}" aria-valuenow="${wSave}" aria-label="Allowance to Save each ${dow}">
    <div class="split-nums"><span class="sp">💸 Spend <b>${fmt(allow - wSave)}</b></span><span class="sv">🌱 Save <b>${fmt(wSave)}</b></span></div>
    <p class="fine" id="grow-allow-note">That’s ${fmt(wSave)} of your ${fmt(allow)} allowance, every ${dow}.</p>
    <label class="l" for="grow-extra">Extra I want to save each ${dow}</label>
    <p class="fine">From tasks, gifts, or other money. This is only a what-if — it doesn’t move any money.</p>
    <div class="grow-extra"><input id="grow-extra" class="amt-in" inputmode="decimal" enterkeyhint="done" name="extraSave" value="${extraVal}" placeholder="0.00" data-act="projExtra" aria-label="Extra to save each ${dow}, in dollars"><div class="chips">${chips}</div></div>
    <p class="grow-total" id="grow-week-total">${extra ? `All together, that’s <b>${fmt(wSave + extra)}</b> going into Save every ${dow} (${fmt(wSave)} from your allowance and ${fmt(extra)} extra).` : `All together, that’s <b>${fmt(wSave)}</b> going into Save every ${dow}.`}</p>
    <div id="proj-live">${projInner(k)}</div>
  </section>
  <section class="card"><div class="card-h"><b>📈 ${peek ? esc(k.name) + "'s money over time" : 'All my money over time'}</b></div>
    <p class="muted">🧡 Spend sits on top of 💚 Save. The top of the stack is everything ${peek ? k.name + ' has' : 'you have'}.</p>
    ${balanceChart(E.balanceSeries(S, k.id))}</section>
  <section class="card"><div class="card-h"><b>🥧 ${peek ? 'Where ' + esc(k.name) + "'s money came from" : 'Where my money came from'}</b></div>
    ${donutChart(E.moneySources(S, k.id))}</section>
  <section class="card"><div class="card-h"><b>🌱 Interest each month</b></div>
    ${(() => { const months = E.interestByMonth(S, k.id), yearInt = months.reduce((a, m) => a + m.cents, 0); return (yearInt ? `<p class="quiet">Interest this year ${fmt(yearInt)}</p>` : '') + interestBars(months); })()}</section>`;
}
function fmtStmtShort(cents) {
  const a = Math.abs(Math.round(cents));
  return a % 100 === 0 ? '$' + (a / 100) : '$' + (a / 100).toFixed(2);
}
function kidStmts(k) {
  const months = E.statementMonths(S, k.id);
  if (!months.length) {
    return `${parentPeek() ? '' : '<div class="sub-top"><button type="button" class="pill" data-act="kidSettingsBack">‹ Settings</button></div>'}<h2 class="h2">📄 ${parentPeek() ? esc(k.name) + "'s statements" : 'My statements'}</h2><p class="muted">A visual monthly summary shows up here once money starts moving.</p>`;
  }
  const curMonth = E.monthKey(S.today);
  const defKey = months.find(m => m !== curMonth) || months[0];
  const key = (ui.stmt && months.includes(ui.stmt)) ? ui.stmt : defKey;
  return viewStatement(k, key, months);
}
function viewStatement(k, key, monthsList) {
  const months = monthsList || E.statementMonths(S, k.id);
  const st = E.statement(S, k.id, key);
  const sum = st.summary || { opening: st.total.opening, closing: st.total.closing, delta: st.total.closing - st.total.opening, allowance: 0, allowanceSave: 0, allowanceSpend: 0, gifts: 0, starsCents: 0, starsTotal: 0, starsPaid: 0, starsBonus: 0, tasksCents: 0, tasksCount: 0, interest: st.total.interest, spent: Math.max(0, -st.total.spending), given: Math.max(0, -st.total.donated), matched: st.match || 0, totalIn: Math.max(0, st.total.deposits + st.total.interest), totalOut: Math.max(0, -st.total.spending - st.total.donated) };
  const [yr, mo] = key.split('-').map(Number);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MSHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mName = MONTHS[mo - 1] || key, mShort = MSHORT[mo - 1] || key, mYear = mName + ' ' + yr;
  const endDayNum = st.partial ? E.toYMD(st.endDay).d : new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  const startLbl = mShort + ' 1', endLbl = mShort + ' ' + endDayNum;

  const maxBal = Math.max(sum.opening, sum.closing, 1);
  const h1 = sum.opening <= 0 ? 8 : Math.max(24, Math.round((sum.opening / maxBal) * 140));
  const h2 = sum.closing <= 0 ? 8 : Math.max(24, Math.round((sum.closing / maxBal) * 140));

  const deltaPill = sum.delta > 0
    ? `<span class="sv3-pill pos">🎉 +${fmt(sum.delta)} MORE!</span>`
    : sum.delta === 0
      ? `<span class="sv3-pill flat">✨ Steady month!</span>`
      : `<span class="sv3-pill neg">💸 ${fmt(sum.delta)} this month</span>`;

  const interestCard = sum.interest > 0 ? `
    <div class="sv3-free">
      <div class="sv3-free-ico" aria-hidden="true">🌱</div>
      <div>
        <div class="sv3-free-amt">+${fmt(sum.interest)}</div>
        <div class="sv3-free-t">Interest earned! ✨</div>
        <div class="sv3-free-sub">Your savings grew all by itself</div>
      </div>
    </div>` : '';

  const inRows = [];
  if (sum.allowance > 0) {
    const sv = sum.allowanceSave || 0, sp = sum.allowanceSpend || 0;
    let split = '';
    if (sv > 0 && sp > 0) {
      const svPct = Math.max(8, Math.min(92, Math.round((sv / (sv + sp)) * 100)));
      split = `<div class="sv3-split-bar"><span class="sv3-sp-save" style="width:${svPct}%"></span><span class="sv3-sp-spend" style="width:${100 - svPct}%"></span></div>
        <div class="sv3-split-lbl"><span class="g">🌱 ${fmtStmtShort(sv)} Save</span><span class="b">💸 ${fmtStmtShort(sp)} Spend</span></div>`;
    } else if (sv > 0) split = `<div class="sv3-split-lbl"><span class="g">🌱 ${fmtStmtShort(sv)} Save</span></div>`;
    else if (sp > 0) split = `<div class="sv3-split-lbl"><span class="b">💸 ${fmtStmtShort(sp)} Spend</span></div>`;
    inRows.push({ icon: '💵', label: 'Allowance', amt: '+' + fmt(sum.allowance), cents: sum.allowance, color: '#f08a3c', extra: split });
  }
  if (sum.gifts > 0) inRows.push({ icon: '🎁', label: 'Gifts', amt: '+' + fmt(sum.gifts), cents: sum.gifts, color: '#e04f88' });
  if (sum.starsCents > 0 || sum.starsTotal > 0) {
    const shown = Math.min(5, sum.starsTotal);
    const starsVis = sum.starsTotal > 0
      ? ` <span class="sv3-stars">${'★'.repeat(shown)}</span>${sum.starsTotal > 5 ? ` <span class="sv3-star-more">+${sum.starsTotal - 5}</span>` : ''}${sum.starsBonus > 0 ? ` <span class="sv3-star-note">(${sum.starsPaid} paid, ${sum.starsBonus} bonus)</span>` : ''}`
      : '';
    inRows.push({ icon: '⭐', label: 'Stars' + starsVis, amt: sum.starsCents > 0 ? '+' + fmt(sum.starsCents) : '⭐', cents: sum.starsCents, color: '#f2b21b' });
  }
  if (sum.tasksCents > 0) {
    const cnt = sum.tasksCount > 0 ? ` <span class="sv3-task-cnt">(${sum.tasksCount} done)</span>` : '';
    inRows.push({ icon: '✅', label: 'Tasks' + cnt, amt: '+' + fmt(sum.tasksCents), cents: sum.tasksCents, color: '#8b6fd6' });
  }
  if (sum.interest > 0) inRows.push({ icon: '🌱', label: 'Interest', amt: '+' + fmt(sum.interest), cents: sum.interest, color: '#22a35a' });

  const maxIn = Math.max(...inRows.map(r => r.cents), 1);
  const moneyInHtml = inRows.length ? `
    <div class="sv3-in">
      <div class="sv3-in-h"><b>💰 Money In</b><span class="sv3-in-tot">+${fmt(sum.totalIn)}</span></div>
      ${inRows.map(r => {
        const pct = r.cents > 0 ? Math.max(5, Math.min(100, Math.round((r.cents / maxIn) * 100))) : 0;
        return `<div class="sv3-row"><div class="sv3-ico" aria-hidden="true">${r.icon}</div><div class="sv3-row-b">
          <div class="sv3-row-top"><span>${r.label}</span><b>${r.amt}</b></div>
          ${pct > 0 ? `<div class="sv3-bar"><span style="width:${pct}%;background:${r.color}"></span></div>` : ''}
          ${r.extra || ''}
        </div></div>`;
      }).join('')}
    </div>` : '';

  const spentTile = `<div class="sv3-tile spent"><div class="sv3-t-ico" aria-hidden="true">🛍️</div><div class="sv3-t-lbl">Spent</div><div class="sv3-t-amt">${fmt(sum.spent)}</div></div>`;
  const givenTile = `<div class="sv3-tile given"><div class="sv3-t-ico" aria-hidden="true">💛</div><div class="sv3-t-lbl">Given</div><div class="sv3-t-amt">${fmt(sum.given)}</div>${sum.matched > 0 ? `<span class="sv3-match">💗 +${fmtStmtShort(sum.matched)} matched!</span>` : ''}</div>`;
  const moneyOutHtml = (sum.spent > 0 || sum.given > 0) ? `
    <div class="sv3-out">
      <div class="sv3-out-h">🛍️ Money Out</div>
      <div class="sv3-tiles ${sum.spent > 0 && sum.given > 0 ? 'two' : 'one'}">${sum.spent > 0 ? spentTile : ''}${sum.given > 0 ? givenTile : ''}</div>
    </div>` : '';

  const monthOpts = months.map(m => `<option value="${m}" ${m === key ? 'selected' : ''}>${E.monthLabel(m)}${m === E.monthKey(S.today) ? ' (so far)' : ''}</option>`).join('');
  const backBtn = parentPeek() ? '' : '<button type="button" class="pill" data-act="kidSettingsBack">‹ Settings</button>';
  const mathLine = `${startLbl} ${fmt(sum.opening)} + In ${fmt(sum.totalIn)} − Out ${fmt(sum.totalOut)} = ${fmt(sum.closing)}`;

  return `<div class="stmt-wrap">
    <div class="no-print stmt-bar sv3-bar-top">
      ${backBtn}
      <label class="sv3-pick-wrap"><span class="sr-only">Choose month</span><select class="sv3-pick" data-act="pickStmtMonth" aria-label="Choose statement month">${monthOpts}</select></label>
      <button type="button" class="pill" data-act="print">🖨️ Print</button>
    </div>
    <article class="sv3-card">
      <div class="sv3-brand">
        <div class="sv3-brand-l"><span class="sv3-ck">CK</span><b>${BRAND}</b></div>
        <span class="sv3-brand-m">${mYear}</span>
      </div>
      <div class="sv3-hero">
        <div class="sv3-avatar" aria-hidden="true">${esc(k.emoji || '🧒')}</div>
        <h2 class="sv3-title">${esc(k.name)}'s ${mName}!</h2>
        ${st.partial ? `<p class="sv3-partial">Month so far (through ${endLbl})</p>` : `<p class="sv3-sub">${mYear}</p>`}
        <div class="sv3-have">💰 I have</div>
        <div class="sv3-total">${fmt(sum.closing)}</div>
        <div class="sv3-pill-wrap">${deltaPill}</div>
        <div class="sv3-towers">
          <div class="sv3-tw">
            <div class="sv3-tw-amt muted">${fmt(sum.opening)}</div>
            <div class="sv3-tw-bar b1" style="height:${h1}px"></div>
            <div class="sv3-tw-lbl muted">${startLbl}</div>
          </div>
          <div class="sv3-tw-arr" aria-hidden="true">➜</div>
          <div class="sv3-tw">
            ${sum.delta > 0 ? `<span class="sv3-rocket">🚀 +${fmt(sum.delta)}</span>` : ''}
            <div class="sv3-tw-amt ${sum.delta < 0 ? 'b' : 'g'}">${fmt(sum.closing)}</div>
            <div class="sv3-tw-bar ${sum.delta < 0 ? 'b2n' : 'b2'}" style="height:${h2}px"></div>
            <div class="sv3-tw-lbl ${sum.delta < 0 ? 'b' : 'g'}">${endLbl}</div>
          </div>
        </div>
      </div>
      <div class="sv3-body">
        ${interestCard}
        ${moneyInHtml}
        ${moneyOutHtml}
        <p class="sv3-math">${mathLine}</p>
        <details class="sv3-txs no-print"><summary>What happened (${st.txs.length})</summary>
          <ul class="txs">${st.txs.slice().reverse().map(t => txRow(t, null).replace('</small>', ' · ' + bucketWord(t) + '</small>')).join('') || '<li class="empty">Nothing this month</li>'}</ul>
        </details>
      </div>
    </article>
  </div>`;
}

// ---------- parent insights (v18): balance over time + totals; server `insights` in real mode, local mirror in demo ----------
const INS_JARS = [['spend', 'Spend', '#4a90c2'], ['save', 'Save', '#2f9e7a'], ['give', 'Give', '#d9a53a'], ['gift', 'Gifts', '#8a6bd1']];
const INS_RANGES = [['1m', '1M'], ['3m', '3M'], ['ytd', 'YTD'], ['1y', '1Y'], ['all', 'All']];
const INS_PERIODS = [['month', 'This month'], ['year', 'This year'], ['all', 'All time']];
function localInsights() {
  const kids = kidList(), today = S.today, ty = E.toYMD(today);
  const starts = { month: E.fromYMD(ty.y, ty.m, 1), year: E.fromYMD(ty.y, 1, 1), all: -1e9 };
  const z = () => ({ allowance: 0, interest: 0, otherIn: 0, spent: 0, saved: 0, donated: 0, match: 0, donations: 0 });
  const totals = {};
  for (const p of Object.keys(starts)) {
    totals[p] = { family: z() }; kids.forEach(k => { totals[p][k.id] = z(); });
    for (const t of S.txs) {
      const o = totals[p][t.kid]; if (!o || t.day < starts[p] || t.day > today) continue;
      if (t.type === 'allowance') o.allowance += t.cents; else if (t.type === 'interest') o.interest += t.cents;
      else if (t.cat === 'deposit' || (t.cat === 'give-in' && t.source === 'parent')) o.otherIn += t.cents;
      if (t.cat === 'spend') o.spent -= t.cents;
      if (t.bucket === 'save' && t.type !== 'interest') o.saved += t.cents;
    }
    for (const d of (S.donations || [])) { const o = totals[p][d.kid]; const day = d.donatedDay != null ? d.donatedDay : d.day; if (!o || d.status !== 'donated' || day < starts[p] || day > today) continue; o.donated += d.cents; o.match += d.matchCents || 0; o.donations++; }
    kids.forEach(k => { for (const f of Object.keys(totals[p].family)) totals[p].family[f] += totals[p][k.id][f]; });
  }
  const first = Math.min(S.txs.length ? Math.min(...S.txs.map(t => t.day)) : today, today - 1), span = Math.max(1, today - first + 1), step = span > 400 ? 7 : 1, days = [];
  for (let d = first; d <= today; d += step) days.push(d); if (days[days.length - 1] !== today) days.push(today);
  const zeros = () => days.map(() => 0), kidSeries = {}, jarSeries = {}, kidJars = {};
  kids.forEach(k => { kidSeries[k.id] = zeros(); kidJars[k.id] = {}; INS_JARS.forEach(([j]) => { kidJars[k.id][j] = zeros(); }); }); INS_JARS.forEach(([j]) => { jarSeries[j] = zeros(); });
  const idx = d => { let lo = 0, hi = days.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (days[m] >= d) hi = m; else lo = m + 1; } return lo; };
  for (const t of S.txs) { if (!kidSeries[t.kid] || !jarSeries[t.bucket]) continue; const i = idx(t.day); kidSeries[t.kid][i] += t.cents; jarSeries[t.bucket][i] += t.cents; kidJars[t.kid][t.bucket][i] += t.cents; }
  const run = a => { let c = 0; for (let i = 0; i < a.length; i++) { c += a[i]; a[i] = c; } };
  Object.values(kidSeries).forEach(run); Object.values(jarSeries).forEach(run); Object.values(kidJars).forEach(m => Object.values(m).forEach(run));
  const jars = {}; INS_JARS.forEach(([j]) => { if (jarSeries[j].some(v => v !== 0)) jars[j] = jarSeries[j]; });
  return { today, kids: kids.map(k => ({ id: k.id, name: k.name, emoji: k.emoji, color: k.color })), totals, series: { days, kids: kidSeries, jars, kidJars }, hasData: S.txs.length > 0 };
}
const insState = () => (ui.ins = ui.ins || { kid: 'all', period: 'month', view: 'kids', range: '3m', data: null, key: '', loading: false, err: '' });
function insData() {
  const st = insState(), key = S.txs.length + ':' + S.today + ':' + kidList().length + ':' + (isReal() ? 'r' : 'd');
  if (st.key !== key) { st.data = null; st.err = ''; st.key = key; }
  if (st.data) return st.data;
  if (!isReal()) { st.data = localInsights(); return st.data; }
  if (!st.loading && !st.err) {
    st.loading = true;
    api('insights').then(r => { st.data = r.result; st.loading = false; if (ui.screen === 'parent' && ui.ptab === 'overview') render(); }).catch(e => { st.loading = false; st.err = e.code === 'offline' ? 'Offline. Charts will load when the connection is back.' : 'Could not load insights.'; if (ui.screen === 'parent' && ui.ptab === 'overview') render(); });
  }
  return null;
}
const insMoney = c => (c < 0 ? '−' : '') + fmt(Math.abs(c)).replace(/\.00$/, '');
function insChartSvg(d) {
  const st = insState(), ser = d.series, today = d.today, ty = E.toYMD(today);
  const start = { '1m': today - 30, '3m': today - 91, ytd: E.fromYMD(ty.y, 1, 1), '1y': today - 365, all: -1e9 }[st.range];
  let from = ser.days.findIndex(x => x >= start); if (from < 0) from = 0; if (ser.days.length - from < 2) from = Math.max(0, ser.days.length - 2);
  const days = ser.days.slice(from);
  let layers;
  if (st.kid === 'all' && st.view === 'kids') layers = d.kids.map(k => ({ name: k.name, color: k.color, vals: ser.kids[k.id].slice(from) }));
  else { const src = st.kid === 'all' ? ser.jars : ser.kidJars[st.kid] || {}; layers = INS_JARS.filter(([j]) => src[j] && src[j].some(v => v !== 0)).map(([j, n, c]) => ({ name: n, color: c, vals: src[j].slice(from) })); }
  layers = layers.filter(l => l.vals.some(v => v !== 0));
  if (!d.hasData || !layers.length || days.length < 2) return { html: '<p class="ins-empty">Charts fill in as money moves.</p>', layers: [], days: [] };
  const byKid = st.kid === 'all' && st.view === 'kids';
  const W = 600, H = 220, L = 40, R = byKid ? 78 : 8, T = 8, B = 24, pw = W - L - R, ph = H - T - B;
  // By kid: each kid's own balance, so the axis tops out at the highest single kid. Stacked (by jar): the stacked total.
  const totals = byKid ? layers.flatMap(l => l.vals.map(v => Math.max(0, v))) : days.map((_, i) => layers.reduce((a, l) => a + Math.max(0, l.vals[i]), 0)), mx = Math.max(100, ...totals);
  const nice = (() => { const raw = mx / 3, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag; })(), top = nice * 3;
  const X = i => L + (days.length === 1 ? 0 : pw * i / (days.length - 1)), Y = v => T + ph - ph * v / top;
  let base = days.map(() => 0), paths = '';
  if (byKid) {
    layers.forEach(l => {
      const pts = l.vals.map((v, i) => X(i).toFixed(1) + ',' + Y(Math.max(0, v)).toFixed(1)).join(' ');
      paths += '<polyline class="ins-line" points="' + pts + '" fill="none" stroke="' + esc(l.color) + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>';
    });
    // end dots + end labels (nudged apart when two kids finish close together)
    const ends = layers.map(l => ({ l, y: Y(Math.max(0, l.vals[l.vals.length - 1])) })).sort((a, b) => a.y - b.y);
    for (let j = 1; j < ends.length; j++) if (ends[j].y - ends[j - 1].y < 15) ends[j].y = ends[j - 1].y + 15;
    const over = ends.length ? ends[ends.length - 1].y - (T + ph) : 0; if (over > 0) ends.forEach(e => { e.y -= over; });
    ends.forEach(e => {
      const ey = Y(Math.max(0, e.l.vals[e.l.vals.length - 1])), nm = e.l.name.length > 9 ? e.l.name.slice(0, 8) + '…' : e.l.name;
      paths += '<circle cx="' + X(days.length - 1).toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="4.5" fill="' + esc(e.l.color) + '" stroke="var(--card)" stroke-width="2"/><text class="ins-end" x="' + (W - R + 10).toFixed(1) + '" y="' + (e.y + 4).toFixed(1) + '" fill="' + esc(e.l.color) + '">' + esc(nm) + '</text>';
    });
  } else layers.forEach(l => {
    const upper = l.vals.map((v, i) => base[i] + Math.max(0, v));
    const pts = upper.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' L'), back = base.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).reverse().join(' L');
    paths += `<path d="M${pts} L${back} Z" fill="${esc(l.color)}" fill-opacity=".82" stroke="${esc(l.color)}" stroke-width="1"/>`; base = upper;
  });
  const grid = [0, 1, 2, 3].map(g => { const v = nice * g, y = Y(v); return `<line x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="ins-grid"/><text x="${L - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="ins-ax">$${Math.round(v / 100)}</text>`; }).join('');
  const xl = [...new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])].map((i, n, arr) => `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="${n === 0 ? 'start' : n === arr.length - 1 ? 'end' : 'middle'}" class="ins-ax">${esc(E.fmtDayShort(days[i]))}</text>`).join('');
  const last = layers.map(l => `${l.name} ${insMoney(l.vals[l.vals.length - 1])}`).join(', ');
  const html = `<div class="ins-plot${byKid ? ' ins-lines' : ''}" data-ins-plot><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Balance over time${byKid ? ', one line per kid' : ''}, ${esc(E.fmtDayShort(days[0]))} to ${esc(E.fmtDayShort(days[days.length - 1]))}. Now: ${esc(last)}" >${grid}${paths}${xl}<line class="ins-cur" x1="0" x2="0" y1="${T}" y2="${T + ph}" hidden/></svg><div class="ins-tip" role="status" hidden></div></div>
    <ul class="ins-legend">${layers.map(l => `<li><i style="background:${esc(l.color)}"></i>${esc(l.name)}</li>`).join('')}</ul>`;
  return { html, layers, days, geo: { W, L, R, pw } };
}
function insTiles(d) {
  const st = insState(), t = (d.totals[st.period] || {})[st.kid === 'all' ? 'family' : st.kid] || {};
  const tile = (label, v, sub, tp) => `<div class="ins-tile"><small>${label}${tp ? tip(tp) : ''}</small><b>${insMoney(v || 0)}</b>${sub ? `<em>${sub}</em>` : ''}</div>`;
  return `<div class="ins-tiles">${tile('Allowance in', t.allowance, '', 'Weekly allowance paid in this period.')}${tile('Interest earned', t.interest, '', 'Interest paid into Spend and Save.')}${tile('Saved', t.saved, '', 'Net added to Save (not counting interest). Moves out of Save lower it.')}${tile('Spent', t.spent, '', 'Cash and buy withdrawals from Spend.')}${S.settings.giveOn === false ? '' : tile('Donated', t.donated, t.match ? '+ ' + insMoney(t.match) + ' your match' : (t.donations ? '' : ''), 'Gifts a parent approved. Your match is shown apart because it is your money, not the kid’s.')}</div>`;
}
function insightsCard() {
  const kids = kidList(); if (!kids.length) return '';
  const st = insState(), d = insData();
  const chip = (grp, v, l, on) => `<button type="button" class="ins-chip${on ? ' on' : ''}" data-act="insSet" data-g="${grp}" data-v="${esc(v)}" aria-pressed="${on}">${esc(l)}</button>`;
  let body;
  if (!d) body = `<p class="ins-empty">${st.err ? esc(st.err) : 'Loading…'}</p>`;
  else {
    const ch = insChartSvg(d); ui.insChart = ch.layers.length ? ch : null;
    body = `<div class="ins-row"><div class="ins-chips" role="group" aria-label="Kid">${chip('kid', 'all', 'All', st.kid === 'all')}${kids.map(k => chip('kid', k.id, k.name, st.kid === k.id)).join('')}</div></div>
      <h4 class="ins-h">Balance over time${tip('Each kid has their own line, so you can follow every child’s balance over time. Choose “By jar” to see the family total split into Spend, Save and Give. Tap or hover the chart for the exact amounts on a day.')}</h4>
      <div class="ins-row ins-ctl">${st.kid === 'all' ? `<div class="ins-chips" role="group" aria-label="Show by">${chip('view', 'kids', 'By kid', st.view === 'kids')}${chip('view', 'jars', 'By jar', st.view === 'jars')}</div>` : ''}<div class="ins-chips" role="group" aria-label="Range">${INS_RANGES.map(([v, l]) => chip('range', v, l, st.range === v)).join('')}</div></div>
      ${ch.html}
      <h4 class="ins-h">Totals</h4>
      <div class="ins-row"><div class="ins-chips" role="group" aria-label="Period">${INS_PERIODS.map(([v, l]) => chip('period', v, l, st.period === v)).join('')}</div></div>
      ${insTiles(d)}`;
  }
  return `<section class="card insights" data-tour="insights"><div class="card-h"><b>Insights</b></div>${body}</section>`;
}
function insHover(plot, clientX) {
  const ch = ui.insChart; if (!ch || !ch.days.length) return;
  const svg = plot.querySelector('svg'), r = svg.getBoundingClientRect(), g = ch.geo;
  const x = (clientX - r.left) / r.width * g.W, f = Math.max(0, Math.min(1, (x - g.L) / g.pw)), i = Math.round(f * (ch.days.length - 1));
  const cur = plot.querySelector('.ins-cur'), tp = plot.querySelector('.ins-tip'), px = g.L + g.pw * i / (ch.days.length - 1);
  cur.setAttribute('x1', px); cur.setAttribute('x2', px); cur.removeAttribute('hidden');
  const rows = ch.layers.map(l => `<span><i style="background:${esc(l.color)}"></i>${esc(l.name)} <b>${insMoney(l.vals[i])}</b></span>`).join('');
  tp.innerHTML = `<b>${esc(E.fmtDay(ch.days[i]))}</b>${rows}<span class="ins-sum">Total <b>${insMoney(ch.layers.reduce((a, l) => a + l.vals[i], 0))}</b></span>`; tp.hidden = false;
  const frac = px / g.W; tp.style.left = Math.max(0, Math.min(r.width - tp.offsetWidth, frac * r.width - tp.offsetWidth / 2)) + 'px';
}
document.addEventListener('pointermove', e => { const pl = e.target.closest && e.target.closest('[data-ins-plot]'); if (pl && (e.pointerType !== 'mouse' || true)) insHover(pl, e.clientX); });
document.addEventListener('pointerdown', e => { const pl = e.target.closest && e.target.closest('[data-ins-plot]'); if (pl) insHover(pl, e.clientX); });

// ---------- parent ----------
function parentShell(inner) {
  const onSet = ui.ptab === 'settings', onChores = ui.ptab === 'chores' || ui.ptab === 'history';
  const peekKid = !onSet && !onChores && ui.pKid && S.kids[ui.pKid];
  let head, style = '', tabs = '';
  const menuMini = `<div class="top-actions"><button type="button" class="who-btn parent-who parent-menu-mini" data-act="parentMenu" aria-haspopup="dialog" aria-label="Open parent menu to lock, switch, or open kiosk"><span class="avatar" style="--c:#1c5e66">${esc((ui.parent && ui.parent.emoji) || '🙂')}</span><b aria-hidden="true">▾</b></button></div>`;
  if (onSet) {
    head = `<div class="top-id"><div class="top-title"><button class="pill" data-act="parentHome">‹ Home</button><b>Settings</b></div></div>${menuMini}`;
  } else if (onChores) {
    head = `<div class="top-id"><div class="top-title"><button class="pill" data-act="${ui.ptab === 'history' ? 'taskHistoryBack' : 'parentHome'}">${ui.ptab === 'history' ? '‹ Earn' : '‹ Home'}</button><b>${ui.ptab === 'history' ? 'Task history' : 'Earn'}</b></div></div>${menuMini}`;
  } else if (peekKid && !ui.pPreview) {
    head = `<div class="top-id"><div class="top-title"><button class="pill" data-act="closePKid">‹ Family</button><div class="who-mini">${avatar(peekKid)}<span><b>${esc(peekKid.name)}</b><small class="pv">· parent view</small></span></div></div></div>${menuMini}`;
  } else if (peekKid) {
    head = `<div class="top-id"><div class="top-title"><button class="pill" data-act="pAdmin">‹ Parent view</button><div class="who-mini">${avatar(peekKid)}<b>${esc(peekKid.name)}</b><small class="pv">· preview</small></div></div></div>${menuMini}`;
    style = ` style="--c:${peekKid.color}"`;
    tabs = kidTabs(peekKid);
  } else {
    head = `<div class="top-id"><button type="button" class="who-btn parent-who" data-act="parentMenu" aria-haspopup="dialog" aria-label="Hi ${esc(ui.parent.name)}! Open your menu to lock or switch">${`<span class="avatar" style="--c:#1c5e66">${ui.parent.emoji}</span>`}<b>Hi ${esc(ui.parent.name)}! <span aria-hidden="true">▾</span></b></button></div><div class="top-actions"><button class="pill switch-kids" data-act="switchUser">Kid view</button></div>`;
  }
  return `<div class="shell parent${onSet ? ' on-settings' : ''}${peekKid ? (ui.pPreview ? ' peek' : ' padmin') : ''}"${style}><header class="top parent-top">${head}</header>
  <div class="content">${inner}</div>${tabs}</div>`;
}
const who = t => t.by;
function pKidCard(k) {
  return `<div class="pkid-wrap">${pKidCardBtn(k)}<button type="button" class="link pkid-move" data-act="pMoveMoney" data-k="${k.id}">🔀 Move money</button></div>`;
}
function pKidCardBtn(k) {
  const sp = bal(k.id, 'spend'), sv = bal(k.id, 'save'), gv = E.giveSplit(S, k.id);
  const total = E.owedTotal(S, k.id);
  const earned = E.interestEarned(S, k.id);
  const gifts = !E.giftsOn(S) ? [] : E.giftEnvelopes(S, k.id).filter(e => E.envBalance(S, e.id) > 0);
  const giftLine = gifts.map(e => `🎁 ${esc(e.title)} · ${fmt(E.envBalance(S, e.id))}`).join(' · ');
  const plan = E.goalPlan(S, k.id), nextG = plan.find(r => r.state !== 'ready');
  const goalLine = !plan.length ? '' : nextG ? `🎯 Next goal: ${esc(nextG.goal.name)} · ${fmt(nextG.left)} to go` : `🎯 ${plan.length === 1 ? 'Goal' : 'All ' + plan.length + ' goals'} saved for`;
  const quiet = [earned ? `includes ${fmt(earned)} interest` : '', giftLine, goalLine].filter(Boolean).join(' · ');
  return `<button type="button" class="card pkid" style="--c:${k.color}" data-act="openPKid" data-k="${k.id}" aria-label="View ${esc(k.name)}'s bank"><div class="card-h"><span class="who">${avatar(k)}<span><b>${k.name}</b><small>${k.grade}</small></span></span><b class="num-s">${fmt(total)}</b></div>
    <div class="mini2 split3"><div><small>💸 Spend</small><b>${fmt(sp)}</b></div><div><small>🌱 Save</small><b>${fmt(sv)}</b></div><div><small>💛 Give</small><b>${fmt(gv.total)}</b></div></div>
    ${quiet ? `<p class="quiet pkid-quiet">${quiet}</p>` : ''}</button>`;
}
function pendingItems(kidId) {
  const giftPend = !E.giftsOn(S) ? [] : S.requests.filter(r => r.status === 'pending' && r.kind === 'gift' && (!kidId || r.kid === kidId)).sort((a, b) => a.id - b.id);
  const donPend = (S.donations || []).filter(d => d.status === 'pending' && (!kidId || d.kid === kidId)).sort((a, b) => a.id - b.id);
  const moves = S.moves.filter(m => m.status === 'waiting' && (!kidId || m.kid === kidId));
  const giftCard = r => { const k = S.kids[r.kid], who = S.kids[r.forKid]; const env = (S.envelopes || []).find(e => e.id === r.envId); return `<li class="preq" style="--c:${k.color}">${avatar(k)}<div class="tx-m"><b>${k.name} wants ${fmt(r.cents)} from “${esc(env ? env.title : 'Gift')}” for “${esc(r.what)}”</b><small>Gift for ${who.name} · envelope has ${fmt(E.envBalance(S, r.envId))} · ${fmtDay(r.day)}</small></div><div class="actions tight"><button class="btn primary small" data-act="decide" data-r="${r.id}" data-ok="1">Approve</button><button class="btn small" data-act="decide" data-r="${r.id}" data-ok="0">Not now</button></div></li>`; };
  const donCard = d => { const k = S.kids[d.kid]; const plan = E.donationPlanFor(S, d); const ask = E.say('donationAsk', 'parent', { kidName: k.name, charityName: d.charityName, cents: d.cents, kidCents: plan.kidCents, parentGiveCents: plan.parentGiveCents, matchCents: plan.matchCents, by: ui.parent.name }); return `<li class="preq don-card" style="--c:${k.color}">${avatar(k)}<div class="tx-m"><b>${d.charityEmoji} ${esc(ask)}</b><small>${esc(fmt(d.cents))} is on hold in ${esc(k.name)}’s Give${plan.matchCents ? ' · total to charity ' + esc(fmt(d.cents + plan.matchCents)) : ''} · you'll pay it from the Ready to donate list</small></div><div class="actions tight"><button class="btn primary small" data-act="decideDon" data-d="${d.id}" data-ok="1">Approve</button><button class="btn small" data-act="decideDon" data-d="${d.id}" data-ok="0">Not now</button></div></li>`; };
  const moveRow = m => { const k = S.kids[m.kid]; return `<li class="tx quiet-move"><span class="tx-ic">⏳</span><div class="tx-m"><b>${k.name}: ${fmt(m.cents)} Save → Spend</b><small>${E.moveReady(S, m) ? 'Ready — waiting for ' + k.name + ' to confirm' : plural(E.moveDaysLeft(S, m), 'day') + ' left in the wait'}</small></div></li>`; };
  const actionRows = (E.choresOn(S) ? choreApproveRows(kidId) : '') + giftPend.map(giftCard).join('') + donPend.map(donCard).join('');
  const moveRows = moves.map(moveRow).join('');
  if (!actionRows && !moveRows) return cashSection(kidId);
  return cashSection(kidId) + `<section class="pending-sec"><h2 class="h2">Waiting for you</h2><ul class="txs preqs">${actionRows}${moveRows}</ul></section>`;
}
// ---------- cash withdrawals (v18) ----------
function receiptSheet(rc, fresh) {
  const k = S.kids[rc.kid] || { name: rc.name || '' };
  const st = rc.status || 'out';
  sheet(`<div class="sheet-h"><b>${fresh ? (rc.method === 'buy' ? '🛍️ Request sent' : '💵 Withdrawal complete') : 'Receipt'}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
  <div class="receipt" role="group" aria-label="Receipt"><div class="rc-top"><span class="logo-mini">CK</span><b>Centsible Kids</b></div>
    <div class="rc-amt">${fmt(rc.cents)}</div><div class="rc-kind">${esc(E.withdrawalKindText({ method: rc.method }))}</div>
    <dl><div><dt>Account</dt><dd>${esc(k.name)} · Spend</dd></div><div><dt>Date</dt><dd>${esc(fmtDayLong(rc.day))}</dd></div>${rc.what ? `<div><dt>${rc.method === 'buy' ? 'To buy' : 'For'}</dt><dd>${esc(rc.what)}</dd></div>` : ''}<div><dt>Reference</dt><dd>#${rc.id}</dd></div><div><dt>Status</dt><dd>${esc(E.say('withdrawStatus', audNow(), { ...wdCtx({ ...rc, kid: rc.kid }), kidName: k.name, method: rc.method, status: st }))}</dd></div>${fresh ? `<div class="rc-bal"><dt>Spend balance now</dt><dd>${fmt(rc.balanceAfterCents)}</dd></div>` : ''}</dl></div>
  ${fresh ? `<p class="fine">${esc(E.say('withdrawDone', 'kid', { method: rc.method, who: kidWho(), what: rc.what, cents: rc.cents }))}</p>` : ''}
  <button class="btn primary wide" data-act="closeSheet">Done</button>`);
}
function withdrawalSheet(rid) {
  const r = S.requests.find(x => x.id === rid); if (!r) return;
  const k = S.kids[r.kid];
  sheet(`<div class="sheet-h"><b>${esc(E.withdrawalKindText(r))}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
  <div class="receipt" style="--c:${k.color}"><div class="rc-amt">${fmt(r.cents)}</div><div class="rc-kind">${esc(k.name)} took this out of Spend</div>
    <dl><div><dt>${E.withdrawalMethod(r) === 'buy' ? 'To buy' : 'For'}</dt><dd>${esc(r.what || '—')}</dd></div><div><dt>Date</dt><dd>${esc(fmtDayLong(r.day))}</dd></div><div><dt>Status</dt><dd>${esc(wdStatusText(r))}${r.status === 'handed' && r.decidedBy && E.withdrawalMethod(r) !== 'buy' ? '' : ''}</dd></div><div><dt>Reference</dt><dd>#${r.id}</dd></div></dl></div>
  ${r.status === 'out' ? `<button class="btn primary wide" data-act="handOver" data-r="${r.id}">${E.withdrawalMethod(r) === 'buy' ? 'Bought it' : 'Handed over'}</button>` : ''}
  ${r.status !== 'undone' ? `<p class="quiet-undo"><button type="button" class="link" data-act="undoWdAsk" data-r="${r.id}">Undo</button><small>For mistakes. Puts the money back in ${esc(k.name)}'s Spend.</small></p>` : ''}`);
}
function cashSection(kidId) {
  const cash = E.cashToHandOver(S, kidId).sort((a, b) => a.id - b.id), buy = E.thingsToBuy(S, kidId).sort((a, b) => a.id - b.id);
  if (!cash.length && !buy.length) return '';
  const tot = l => l.reduce((a, r) => a + r.cents, 0);
  const row = r => { const k = S.kids[r.kid], isBuy = E.withdrawalMethod(r) === 'buy'; return `<li class="preq cash" style="--c:${k.color}">${avatar(k)}<button type="button" class="tx-m cash-m" data-act="wdSheet" data-r="${r.id}"><b>${esc(k.name)} · ${fmt(r.cents)}</b><small>${esc(isBuy ? 'Buy: ' + (r.what || 'something') : (r.what ? 'For ' + r.what : 'Cash'))} · ${fmtDay(r.day)}</small></button><div class="actions tight"><button class="btn primary small" data-act="handOver" data-r="${r.id}">${isBuy ? 'Bought it' : 'Handed over'}</button></div></li>`; };
  return `${cash.length ? `<section class="pending-sec cash-sec" data-tour="cash"><h2 class="h2">Cash to hand over <small>${fmt(tot(cash))}</small></h2><ul class="txs preqs">${cash.map(row).join('')}</ul></section>` : ''}
  ${buy.length ? `<section class="pending-sec cash-sec buy-sec"><h2 class="h2">Things to buy <small>${fmt(tot(buy))}</small></h2><ul class="txs preqs">${buy.map(row).join('')}</ul></section>` : ''}`;
}
// ---------- chores & family board (v16) ----------
const KITCHEN_KEY = 'centsible-kitchen-v1';
const kitchenSet = () => { try { return localStorage.getItem(KITCHEN_KEY) === '1'; } catch (e) { return false; } };
const choresKnownOff = () => !!(profiles && profiles.features && profiles.features.chores === false);
// With nobody signed in the device only knows what the family's switches said at the last profile refresh. Unknown counts as on.
const kitchenOn = () => kitchenSet() && ((sess || !isReal()) ? E.choresOn(S) : !choresKnownOff());
/* v18: the kiosk is a DEVICE mode. Tapping "Family kiosk" on the family login screen turns it on; it runs on the paired device token
   with no parent or kid session, and it stays on across idle time, session expiry, auto-lock and app relaunches until someone taps ‹ Back. */
const KIOSK_KEY = 'centsible-kiosk-v1';
const kioskFlag = () => { try { return localStorage.getItem(KIOSK_KEY) === '1'; } catch (e) { return false; } };
const setKioskFlag = on => { try { if (on) localStorage.setItem(KIOSK_KEY, '1'); else localStorage.removeItem(KIOSK_KEY); } catch (e) {} };
const kioskSticky = () => isReal() ? !!(dev && dev.deviceToken && (ui.boardMode || ui.screen === 'board' || kioskFlag() || kitchenOn())) : !!(ui.boardMode || kitchenOn());
/** Go (back) to the kiosk without a word. Used whenever something would otherwise send the device to "Who is using". */
function goKiosk() {
  if ($('#sheet-root').innerHTML) closeSheet();
  ui.kid = null; ui.parent = null; ui.pKid = null; ui.pin = ''; ui.pinErr = ''; ui.parentPick = null; ui.grabItem = null; ui.tour = null;
  ui.screen = 'board'; ui.boardMode = true; if (isReal()) setKioskFlag(true);
  loadBoard();
}
function leaveKiosk() { setKioskFlag(false); ui.boardMode = false; ui.board = null; ui.screen = 'home'; }
const JAR_LABEL = { spend: 'Spend', save: 'Save', give: 'Give' };
const timeLabel = tm => { if (!tm) return ''; const [h, m] = String(tm).split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); };
const choreItems = () => S.choreItems || [];
const memberIds = i => i.open ? (i.claimers || []) : [i.kid];
const teamPct = () => (S.settings && S.settings.teamBonusOn !== false) ? (Number.isInteger(S.settings.teamBonusPct) ? S.settings.teamBonusPct : 50) : 0;
const teamChip = () => teamPct() > 0 ? `<span class="team-chip">Together +${teamPct()}%</span>` : '';
const namesOf = i => memberIds(i).filter(Boolean).map(id => S.kids[id] ? S.kids[id].name : '?');
const andList = a => a.length < 3 ? a.join(' & ') : a.slice(0, -1).join(', ') + ' & ' + a[a.length - 1];
const paidOf = (i, kid) => i.paid ? ((i.paid.find(x => x.kid === kid) || {}).cents || 0) : i.cents;
const choreSub = (i, kid) => fmt(i.cents) + ' → ' + JAR_LABEL[i.bucket] + (i.dueTime ? ' · by ' + timeLabel(i.dueTime) : '') + (i.day < S.today && i.status !== 'approved' && !i.open ? ' · from ' + fmtDayShort(i.day) : '') + (i.open && memberIds(i).length > 1 && kid ? ' · with ' + andList(namesOf(i).filter(n => !S.kids[kid] || n !== S.kids[kid].name)) : '');
const approveBtns = i => `<button class="btn primary small" data-act="choreApprove" data-i="${esc(i.id)}" data-c="${i.cents}">Approve</button><button class="btn small" data-act="choreNo" data-i="${esc(i.id)}">Not yet</button>`;
const scheduleText = c => c.kind === 'anytime' ? 'Anytime' : c.kind === 'daily' ? 'Every day' : c.kind === 'weekdays' ? 'Weekdays' : c.kind === 'weekly' ? 'Every week' : c.kind === 'days' ? (c.days || []).map(d => E.DOWS[d].slice(0, 3)).join(', ') : 'Once · ' + fmtDayShort(c.onceDay);
/** v18 simple chores: plain cadence words. Older kinds (weekdays, chosen days, once) keep their own label. */
const OFTEN_LABEL = { anytime: 'Anytime', weekly: 'Once a week', daily: 'Once a day' };
const OFTEN_HINT = { anytime: 'Anytime', weekly: 'Weekly', daily: 'Daily' };
const choreKindOf = i => i.kind || ((S.chores || []).find(c => c.id === i.choreId) || {}).kind || '';
const oftenText = c => OFTEN_LABEL[c.kind] || scheduleText(c);
/** Is an approved item still "this period's" (paid for the rest of the week/day)? Anytime ones are shown only on the day they were paid. */
const paidThisPeriod = i => { const kd = choreKindOf(i); return kd === 'weekly' ? i.day === E.choreWeekStart(S.today) : kd === 'daily' ? i.day === S.today : i.decidedDay === S.today; };
const kidChoreItems = kid => choreItems().filter(i => (i.status === 'todo' && (i.open ? !memberIds(i).length || memberIds(i).includes(kid) : i.kid === kid)) || (i.status === 'pending' && memberIds(i).includes(kid)) || (i.status === 'approved' && memberIds(i).includes(kid) && (choreKindOf(i) === 'anytime' ? true : paidThisPeriod(i))));
/** ONE "Tasks to earn" card for a kid: title, a quiet cadence hint, the pay, and one Done button. */
function kidChoresCard(k, peek) {
  const items = kidChoreItems(k.id);
  // An anytime chore that is on offer again shows a small "Paid today" note when this kid already did it today.
  const paidToday = choreItems().filter(i => i.status === 'approved' && choreKindOf(i) === 'anytime' && i.decidedDay === S.today && memberIds(i).includes(k.id));
  const rank = { todo: 0, pending: 1, approved: 2 };
  const rows = items.filter(i => i.status !== 'approved' || isRecentTask(i)).slice().sort((a, b) => (rank[a.status] - rank[b.status]) || (a.title < b.title ? -1 : 1)).map(i => {
    const hint = OFTEN_HINT[choreKindOf(i)] || '';
    const paidN = i.status === 'todo' ? paidToday.filter(p => p.choreId === i.choreId).length : 0;
    const sub = [hint, paidN ? 'Paid today' + (paidN > 1 ? ' ×' + paidN : '') + ' ✓' : ''].filter(Boolean).join(' · ');
    const note = i.status === 'todo' && i.note ? '<small class="chore-note">Not yet: ' + esc(i.note) + '</small>' : '';
    const pendIds = memberIds(i).filter(Boolean);
    let right;
    if (i.status === 'approved') right = '<span class="chore-st paid">Paid ' + fmt(paidOf(i, k.id)) + ' ✓</span>';
    else if (i.status === 'pending') right = peek ? '<span class="chore-acts">' + approveBtns(i) + '</span>' : '<span class="chore-wait"><span class="chore-st">Waiting for a parent</span><small class="chore-amt">' + fmt(pendIds.length > 1 ? E.chorePayout(S, i.cents, pendIds.length).shares[Math.max(0, pendIds.indexOf(k.id))] : i.cents) + (pendIds.length > 1 ? ' · with ' + esc(andList(pendIds.filter(id => id !== k.id && S.kids[id]).map(id => S.kids[id].name))) : '') + '</small></span><span class="tap-chev" aria-hidden="true">›</span>';
    else right = '<span class="chore-pay">' + fmt(i.cents) + '</span>' + (peek ? '' : '<button class="btn primary small chore-done" data-act="choreDone" data-i="' + esc(i.id) + '" aria-label="Done: ' + esc(i.title) + '">Done</button>');
    const tap = i.status === 'pending' && !peek ? ' tap" role="button" tabindex="0" data-act="kidTaskEdit" data-i="' + esc(i.id) + '" aria-label="' + esc(i.title) + ': waiting for a parent. Tap to change who did it or undo' : '';
    return '<li class="chore ' + i.status + tap + '"><div class="chore-m"><b>' + esc(i.title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + note + '</div>' + right + '</li>';
  }).join('');
  const seeAll = choreHistoryFor(k.id).length ? '<button type="button" class="link see-all" data-act="taskHistory" data-k="' + esc(k.id) + '">See all ›</button>' : '';
  return '<section class="card chores-card" data-tour="k-chores"><div class="card-h"><b>' + (peek ? esc(k.name) + "'s tasks" : 'Tasks to earn') + '</b>' + seeAll + '</div>' + (rows ? '<ul class="chore-list">' + rows + '</ul>' : '<p class="muted">' + (peek ? 'No tasks set up yet.' : 'No tasks right now. Check back later!') + '</p>') + '</section>';
}
/** Kid Earn tab (v18): the dedicated chores screen; Kid Home stays focused on saving. */
// v18: "Earned this week" = PAID task earnings since the last allowance day (the kid's own share, team bonus included). It starts over at the start of allowance day
// (Money rules, default Sunday). Money still waiting for a parent is shown separately, muted.
function earnWeekCard(kid) {
  const w = E.earnedThisWeek(S, kid), dn = E.DOWS[Number.isInteger(S.settings.allowanceDow) ? S.settings.allowanceDow : 0];
  return `<section class="card week-card" aria-label="Earned this week"><div class="week-row"><span class="week-l">Earned this week</span><b class="week-amt">${fmt(w.cents)}</b></div><p class="week-sub">${w.waiting ? 'Waiting: ' + fmt(w.waiting) + ' · ' : ''}Starts over on ${dn}</p></section>`;
}
function kidChores(k) {
  const peek = parentPeek();
  const paidToday = choreItems().filter(i => i.status === 'approved' && choreKindOf(i) === 'anytime' && i.decidedDay === S.today && memberIds(i).includes(k.id));
  const earned = paidToday.reduce((a, i) => a + paidOf(i, k.id), 0);
  return earnWeekCard(k.id) + kidChoresCard(k, peek) + kidStarsCard(k, peek) + (earned ? '<p class="quiet center chore-earned">Earned from tasks today: ' + fmt(earned) + ' ✓</p>' : '');
}
function choreApproveRows(kidId) {
  return choreItems().filter(i => i.status === 'pending' && (!kidId || memberIds(i).includes(kidId))).sort((a, b) => (a.doneDay || 0) - (b.doneDay || 0)).map(i => {
    const ids = memberIds(i).filter(id => S.kids[id]); if (!ids.length) return '';
    const k = S.kids[ids[0]], p = E.chorePayout(S, i.cents, ids.length);
    const when = (i.doneDay || S.today) === S.today ? 'today' : fmtDay(i.doneDay);
    const avs = ids.length > 1 ? '<span class="preq-avs">' + ids.map(id => avatar(S.kids[id])).join('') + '</span>' : avatar(k);
    const pay = ids.length > 1 ? (p.shares.every(x => x === p.shares[0]) ? fmt(p.shares[0]) + ' each' : p.shares.map(x => fmt(x)).join(' + ')) : fmt(p.total);
    return '<li class="preq" style="--c:' + k.color + '">' + avs + '<div class="tx-m"><b>' + esc(andList(ids.map(id => S.kids[id].name))) + ' did “' + esc(i.title) + '”</b><small>' + pay + ' · ' + esc(when) + '</small></div><div class="actions tight">' + approveBtns(i) + '</div></li>';
  }).join('');
}
function choresCard() {
  const act = (S.chores || []).filter(c => c.status === 'active'), waiting = choreItems().filter(i => i.status === 'pending').length;
  const line = act.length ? plural(act.length, 'task') + (waiting ? ' · <b>' + waiting + ' waiting for you</b>' : '') : 'List a few tasks kids can do to earn money. Kids tap Done, you approve, and the money lands in Spend.';
  return '<section class="card chores-sum" data-tour="chores"><div class="card-h"><b>Earn</b></div><p class="muted">' + line + '</p><div class="actions"><button class="btn primary" data-act="openChoreList">' + (act.length ? 'Manage tasks' : '+ Add a task') + '</button></div></section>';
}
function pChores() {
  const act = (S.chores || []).filter(c => c.status === 'active');
  const approvals = choreApproveRows();
  const defRows = act.map(c => '<li class="chore-def"><div class="tx-m"><b>' + esc(c.title) + '</b><small>' + fmt(c.cents) + ' · ' + esc(oftenText(c)) + (c.assignment !== 'open' && (c.kids || []).length === 1 && S.kids[c.kids[0]] ? ' · Only ' + esc(S.kids[c.kids[0]].name) : '') + '</small></div><div class="actions tight"><button class="btn small" data-act="choreEdit" data-id="' + c.id + '">Edit</button><button class="btn small" data-act="choreRetireAsk" data-id="' + c.id + '">Remove</button></div></li>').join('');
  return '<section class="card" data-tour="p-chore-wait"><div class="card-h"><b>Waiting for approval</b></div>' + (approvals ? '<ul class="txs preqs">' + approvals + '</ul>' : '<p class="muted">Nothing waiting. When a kid taps Done, it shows up here.</p>') + '</section>'
    + '<section class="card"><div class="card-h"><b>Tasks to earn</b><button class="pill" data-act="choreAdd">+ Add</button></div>' + (defRows ? '<ul class="chore-defs">' + defRows + '</ul>' : '<p class="muted">Start with one or two, like “Take out the garbage” once a week.</p>') + '<button class="link kiosk-link hist-link" data-act="taskHistory">🕘 Task history</button></section>';
}
function payChipsPaint(f) { const c = E.parseCents(f.elements.amt.value); f.querySelectorAll('.pay-chips .chip').forEach(b => { const on = c !== null && +b.dataset.v === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); const dec = f.querySelector('.pay-step [data-d="-25"]'); if (dec) dec.disabled = c !== null && c <= 25; }
function choreForm(c, formName = 'chore') {
  const def = Number.isInteger(S.settings.choreDefaultCents) ? S.settings.choreDefaultCents : E.CHORE_DEFAULT_CENTS;
  const kind = c ? c.kind : 'anytime', legacyKind = c && !OFTEN_LABEL[c.kind];
  const radio = (name, v, label, on) => '<label><input type="radio" name="' + name + '" value="' + esc(v) + '"' + (on ? ' checked' : '') + '><span>' + esc(label) + '</span></label>';
  const often = (legacyKind ? radio('often', 'keep', scheduleText(c), true) : '') + E.CHORE_SIMPLE_KINDS.map(v => radio('often', v, OFTEN_LABEL[v], !legacyKind && kind === v)).join('');
  const sugg = c ? '' : '<div class="sugg">' + E.CHORE_SUGGESTIONS.map((s, n) => '<button type="button" class="chip" data-act="choreSuggest" data-n="' + n + '">' + esc(s.title) + '</button>').join('') + '</div>';
  return '<form data-form="' + formName + '" class="form chore-form"><input type="hidden" name="id" value="' + (c ? c.id : '') + '">'
    + '<label>Task name</label><input name="title" maxlength="60" required placeholder="Do the dishes" value="' + (c ? esc(c.title) : '') + '">' + sugg
    + '<label>Pays</label><div class="pay-step"><button type="button" class="stp-b" data-act="payStep" data-d="-25" aria-label="Pays 25 cents less">−</button><div class="amt-in"><span>$</span><input name="amt" inputmode="decimal" step="0.25" required value="' + ((c ? c.cents : def) / 100).toFixed(2) + '" aria-label="Pays"></div><button type="button" class="stp-b" data-act="payStep" data-d="25" aria-label="Pays 25 cents more">+</button></div><div class="pay-chips">' + [25, 50, 75, 100, 200].map(v => '<button type="button" class="chip' + ((c ? c.cents : def) === v ? ' on' : '') + '" data-act="paySet" data-v="' + v + '" aria-pressed="' + ((c ? c.cents : def) === v) + '">' + fmt(v) + '</button>').join('') + '</div>'
    + '<label>How often</label><div class="seg often">' + often + '</div>'
    + '<p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">' + (c ? 'Save task' : 'Add task') + '</button></form>';
}
function choreSheet(c) { sheet('<div class="sheet-h"><b>' + (c ? 'Edit task' : 'New task') + '</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>' + choreForm(c)); }

// ---------- v18 task history: kiosk + kid Earn show only the last RECENT_HOURS of paid tasks; Task history shows everything ----------
const RECENT_HOURS = 6;
/** When a task was finished: paid -> approval time, waiting -> check-off time, sent back -> the "Not yet" time.
 *  Older rows have no exact time; the server's last-change time (changedAt) stands in, else only the day is known. */
function taskTime(i) {
  if (i.status === 'approved') return i.decidedAt || i.changedAt || null;
  if (i.status === 'pending') return i.doneAt || i.changedAt || null;
  return i.decidedAt || i.changedAt || null;
}
const taskDay = i => i.status === 'pending' ? (i.doneDay ?? i.day) : (i.decidedDay ?? i.doneDay ?? i.day);
function isRecentTask(i) {
  const t = taskTime(i);
  if (t) return Date.now() - t <= RECENT_HOURS * 3600e3;
  return taskDay(i) === S.today; // no time known: today's tasks count as recent
}
const histStatus = i => i.status === 'approved' ? 'paid' : i.status === 'pending' ? 'waiting' : 'notyet';
/** History rows: paid, waiting, and sent back ("Not yet", still to do after a rejection). kidId limits to that kid. */
function choreHistoryFor(kidId) {
  return choreItems().filter(i => i.status === 'approved' || i.status === 'pending' || (i.status === 'todo' && (i.rejects || 0) > 0))
    .filter(i => !kidId || memberIds(i).includes(kidId))
    .sort((a, b) => (taskDay(b) - taskDay(a)) || ((taskTime(b) || 0) - (taskTime(a) || 0)) || String(b.id).localeCompare(String(a.id)));
}
function taskHistoryView(kidId) {
  const kid = kidId && S.kids[kidId];
  const rows = choreHistoryFor(kid ? kidId : null);
  const clock = t => { const d = new Date(t); return (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + (d.getHours() < 12 ? 'AM' : 'PM'); };
  let lastDay = null, html = '';
  for (const i of rows) {
    const day = taskDay(i);
    if (day !== lastDay) { html += (lastDay !== null ? '</ul></section>' : '') + '<section class="card hist-day"><div class="card-h"><b>' + esc(day === S.today ? 'Today' : day === S.today - 1 ? 'Yesterday' : fmtDay(day)) + '</b></div><ul class="chore-list hist-list">'; lastDay = day; }
    const ids = memberIds(i).filter(id => S.kids[id]);
    const together = ids.length > 1;
    const who = ids.length ? '<span class="hist-avs">' + ids.map(id => avatar(S.kids[id])).join('') + '</span><span>' + esc(andList(ids.map(id => S.kids[id].name))) + (together ? ' · together' : '') + '</span>' : '';
    const st = histStatus(i);
    const amt = st === 'paid' ? (kid && !together ? paidOf(i, kidId) : (i.paidTotal != null ? i.paidTotal : i.cents)) : (kid && together ? E.chorePayout(S, i.cents, ids.length).shares[Math.max(0, ids.indexOf(kidId))] : i.cents);
    const label = st === 'paid' ? 'Paid ✓' : st === 'waiting' ? 'Waiting' : 'Not yet';
    const t = taskTime(i);
    html += '<li class="chore hist ' + st + '"><div class="chore-m"><b>' + esc(i.title) + '</b><small class="hist-who">' + who + (t ? '<span class="hist-time">' + esc(clock(t)) + '</span>' : '') + '</small>' + (st === 'notyet' && i.note ? '<small class="chore-note">Not yet: ' + esc(i.note) + '</small>' : '') + '</div><div class="hist-r"><span class="hist-amt">' + fmt(amt) + '</span><span class="hist-st ' + st + '">' + label + '</span></div></li>';
  }
  if (lastDay !== null) html += '</ul></section>';
  return (ui.screen === 'parent' && !parentPeek() ? '' : '<div class="sub-top hist-top"><button type="button" class="pill" data-act="taskHistoryBack">‹ Earn</button><b>🕘 Task history' + (kid && ui.screen === 'parent' ? ' · ' + esc(kid.name) : '') + '</b></div>')
    + (rows.length ? html : '<section class="card"><p class="muted">No finished tasks yet. When a task is done, it shows up here.</p></section>');
}
// -- family board
async function loadBoard() {
  if (!isReal()) return;
  try {
    // The kiosk always reads the board with the paired DEVICE token, so no parent or kid session can expire underneath it.
    const r = await apiCall('choreBoard', dev && dev.deviceToken ? { deviceToken: dev.deviceToken } : { token: sess && sess.token });
    ui.board = r.result; ui.boardErr = '';
    if (!sess && Date.now() - lastProfAt > 60000) refreshProfiles();
  } catch (e) {
    ui.boardErr = e.message;
    if (e.code === 'device') handleErr(e);
    else if (/turned off/i.test(e.message || '') && ui.screen === 'board') { if (profiles) { profiles.features = { ...(profiles.features || {}), chores: false }; setJSON(PROFILES_KEY, { ...profiles, familyName: ui.familyName }); } leaveKiosk(); toast('Tasks are turned off for this family.'); }
  }
  if (ui.screen === 'board') safeRender();
}
const parentIn = () => isReal() ? !!(sess && sess.role === 'parent') : !!ui.parent;
function boardData() { if (isReal()) return ui.board; const b = E.choreBoard(S); return { ...b, familyName: 'Our family', canApprove: !!ui.parent }; }
// ---------- Kiosk mode (v18): a communal iPad, tasks first, nobody is "logged in" ----------
const KIOSK_STATE = { todo: 0, pending: 1, approved: 2 };
function kioskTasks(b) {
  const seen = new Set(), out = [];
  const add = (i, kid) => { if (!i || seen.has(i.id) || !(i.status in KIOSK_STATE)) return; seen.add(i.id); out.push({ ...i, _kid: kid || i.kid || '' }); };
  (b.openChores || []).forEach(i => add(i));
  (b.kids || []).forEach(k => (k.chores || []).filter(i => !i.open).forEach(i => add(i, k.id)));
  return out.sort((x, y) => (KIOSK_STATE[x.status] - KIOSK_STATE[y.status]) || String(x.title).localeCompare(String(y.title)));
}
function kioskCard(i, b) {
  const byId = Object.fromEntries((b.kids || []).map(k => [k.id, k]));
  const ids = (i.claimers && i.claimers.length ? i.claimers : [i._kid]).filter(Boolean);
  const kids = ids.map(id => byId[id]).filter(Boolean);
  const who = kids.length ? '<span class="kt-avs">' + kids.map(k => avatar(k)).join('') + '</span><b>' + esc(andList(kids.map(k => k.name))) + '</b>' : '';
  const hint = OFTEN_HINT[i.kind || choreKindOf(i)] || '';
  const head = `<div class="kt-m"><b>${esc(i.title)}</b><small>${esc(hint)}</small></div>`;
  let right;
  if (i.status === 'todo') right = `<span class="kt-pay">${fmt(i.cents)}</span><button class="btn primary kt-done" data-act="kioskDone" data-i="${esc(i.id)}" data-k="${esc(i.open ? '' : i._kid)}" aria-label="Done: ${esc(i.title)}, pays ${fmt(i.cents)}">Done</button>`;
  else if (i.status === 'pending') right = `<span class="kt-who">${who}<span class="kt-st">Waiting for a parent</span></span><span class="kt-amt">${fmt(i.cents)}</span><span class="tap-chev" aria-hidden="true">›</span>`;
  else right = `<span class="kt-who paid">${who}<span class="kt-st">Paid ${fmt(i.paidTotal != null ? i.paidTotal : i.cents)} ✓</span></span>`;
  const tap = i.status === 'pending' ? ` role="button" tabindex="0" data-act="kioskTaskEdit" data-i="${esc(i.id)}" aria-label="${esc(i.title)}: waiting for a parent. Tap to change who did it or undo"` : '';
  return `<li class="kt ${i.status}${i.status === 'pending' ? ' tap' : ''}"${tap}>${head}<div class="kt-r">${right}</div></li>`;
}
function boardView() {
  const b = boardData();
  const bits = [];
  if (b && b.familyName) bits.push(esc(b.familyName));
  if (b) bits.push(esc(fmtDayLong(b.today)));
  // v18 kid-safe kiosk: no approvals here, and leaving to the parent view always needs the parent PIN (or parent sign-in).
  // ‹ Back returns to the family login screen (kid-safe, no PIN). Parents (the parent app) and + Add task need a parent's own PIN.
  const acts = `<button class="btn primary kiosk-add" data-act="kioskAdd">+ Add task</button><button class="pill" data-act="closeBoard">‹ Back</button><button class="pill" data-act="kioskParents">Parents</button>`;
  const top = `<header class="kiosk-top"><div class="kiosk-id"><span class="board-brand">Family kiosk</span><h1>Tasks to earn</h1><p>${bits.join(' · ')}</p></div><div class="kiosk-acts">${acts}</div></header>`;
  if (!b) return `<main class="board kiosk">${top}<p class="board-hint">${ui.boardErr ? esc(ui.boardErr) : 'Loading the family kiosk…'}</p></main>`;
  const tasks = kioskTasks(b).filter(i => i.status !== 'approved' || isRecentTask(i)), waiting = tasks.filter(i => i.status === 'pending').length;
  const sum = [waiting ? plural(waiting, 'task') + ' waiting for a parent' : '', b.earnedTodayCents ? 'Earned today ' + fmt(b.earnedTodayCents) : ''].filter(Boolean).join(' · ');
  const grid = tasks.length ? `<ul class="kiosk-grid">${tasks.map(i => kioskCard(i, b)).join('')}</ul>` : `<p class="board-hint kiosk-empty">No tasks right now. A parent can add one with + Add task.</p>`;
  const showStars = b.kioskShowStars !== false; // family setting "Show stars on kiosk" (default on); Give a star stays either way
  const mine = (b.kids || []).length ? `<footer class="kiosk-foot"><span>Open my bank</span>${b.kids.map(k => `<button class="kid-chip" data-act="boardKid" data-k="${esc(k.id)}" aria-label="${esc(k.name)}${showStars ? ': ' + starWord(kioskStars(k)) + ' this week' : ''}, open my bank${k.earnedAllowWeekCents ? ', earned ' + fmt(k.earnedAllowWeekCents) + ' this week' : ''}">${avatar(k)}<span class="kc-t"><b>${esc(k.name)}</b>${k.earnedAllowWeekCents ? `<small class="kc-stars">${fmt(k.earnedAllowWeekCents)}</small>` : ''}</span></button>`).join('')}${showStars ? '' : '<button class="btn kiosk-star" data-act="kioskStar">⭐ Give a star</button>'}</footer>` : '';
  return `<main class="board kiosk">${kioskStarsStrip(b)}${top}${sum ? `<p class="kiosk-sum">${sum}</p>` : ''}${grid}${mine}</main>`;
}
// "Who did this?": the kiosk never assumes a signed-in kid. Whoever taps Done says who they are.
async function kioskCall(name, a) {
  if (!isReal()) {
    if (name === 'kioskDone' && Array.isArray(a.kidIds) && a.kidIds.length >= 2) E.completeChoreTogether(S, a.itemId, a.kidIds);
    else if (name === 'kioskDone') E.completeChore(S, a.itemId, a.kid);
    else if (name === 'kioskReassign') E.reassignChore(S, a.itemId, Array.isArray(a.kidIds) && a.kidIds.length ? a.kidIds : [a.kid]);
    else { const it = (S.choreItems || []).find(x => x.id === a.itemId); if (!it) throw new Error('Unknown task.'); E.uncompleteChore(S, a.itemId, (it.claimers || [])[0] || it.kid); }
    persist(); render(); return;
  }
  if (!dev || !dev.deviceToken) throw new Error('This device is not set up yet.');
  await apiCall(name, { args: { deviceToken: dev.deviceToken, ...a } });
  await loadBoard();
}
const kioskFind = id => { const b = boardData(); return b ? kioskTasks(b).find(i => i.id === id) : null; };
function kioskWhoSheet(i, b) {
  const kids = (b.kids || []).map(k => `<button type="button" class="who-pick" style="--c:${k.color}" data-act="kioskPick" data-i="${esc(i.id)}" data-k="${esc(k.id)}" aria-label="${esc(k.name)} did it">${avatar(k, 'xl')}<b>${esc(k.name)}</b></button>`).join('');
  const all = b.kids || [];
  // v18 "We both did it": quiet, no mention of any bonus
  const both = all.length >= 2 && i.open ? `<button type="button" class="who-both" data-act="kioskPickBoth" data-i="${esc(i.id)}"><span class="who-avs">${all.map(k => avatar(k)).join('')}</span><b>${all.length === 2 ? 'We both did it' : 'We all did it'}</b></button>` : '';
  sheet(`<div class="sheet-h"><b>Who did this?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p class="who-task"><b>${esc(i.title)}</b><span>${fmt(i.cents)}</span></p><div class="who-grid">${kids}</div>${both}<button class="btn wide" data-act="closeSheet">Cancel</button>`);
}

// ---------- v18: Undo is tucked away. Tapping a waiting task opens this panel: change who did it, or undo. ----------
function kioskEditSheet(i, b) {
  const all = b.kids || [], byId = Object.fromEntries(all.map(k => [k.id, k]));
  const cur = (i.claimers && i.claimers.length ? i.claimers : [i._kid]).filter(Boolean);
  const together = cur.length >= 2;
  const who = all.map(k => { const on = !together && cur.includes(k.id); return `<button type="button" class="who-pick${on ? ' on' : ''}" style="--c:${k.color}" data-act="kioskReassign" data-i="${esc(i.id)}" data-k="${esc(k.id)}" aria-pressed="${on}" aria-label="${esc(k.name)} did it">${avatar(k, 'xl')}<b>${esc(k.name)}</b>${on ? '<span class="pick-now">✓ Did it</span>' : ''}</button>`; }).join('');
  const both = all.length >= 2 && i.open ? `<button type="button" class="who-both${together ? ' on' : ''}" data-act="kioskReassign" data-i="${esc(i.id)}" data-both="1" aria-pressed="${together}"><span class="who-avs">${all.map(k => avatar(k)).join('')}</span><b>${all.length === 2 ? 'We both did it' : 'We all did it'}</b>${together ? '<span class="pick-now">✓</span>' : ''}</button>` : '';
  const picker = i.open ? `<p class="edit-lbl">Who did it?</p><div class="who-grid">${who}</div>${both}` : `<p class="edit-who-fixed">${cur.map(id => byId[id]).filter(Boolean).map(k => avatar(k)).join('')} <b>${esc(andList(cur.map(id => byId[id] && byId[id].name).filter(Boolean)))}</b></p>`;
  sheet(`<div class="sheet-h"><b>${esc(i.title)}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p class="who-task edit-meta"><span>${fmt(i.cents)}</span><span class="chore-st">Waiting for a parent</span></p>${picker}<div class="edit-parent"><p class="edit-lbl">Parent only · needs a PIN</p><div class="edit-parent-btns"><button class="btn quiet" data-act="kioskApprove" data-i="${esc(i.id)}" data-d="approve">Parent: Approve</button><button class="btn quiet" data-act="kioskApprove" data-i="${esc(i.id)}" data-d="reject">Parent: Not yet</button></div></div><button class="btn wide undo-btn" data-act="kioskUndo" data-i="${esc(i.id)}">Undo — not done yet</button><button class="btn wide" data-act="closeSheet">Cancel</button>`);
}
function kidEditSheet(i, kid) {
  const ids = memberIds(i).filter(Boolean), together = ids.length >= 2;
  const all = S.kidOrder.filter(id => S.kids[id]);
  let picker = '';
  if (i.open && all.length >= 2) {
    const opt = (on, label, tg) => `<button type="button" class="kid-opt${on ? ' on' : ''}" data-act="kidReassign" data-i="${esc(i.id)}" data-t="${tg}" aria-pressed="${on}">${label}${on ? ' <span class="pick-now">✓</span>' : ''}</button>`;
    picker = `<p class="edit-lbl">Who did it?</p><div class="kid-opts">${opt(!together, 'Just me', 0)}${opt(together, all.length === 2 ? 'We both did it' : 'We all did it', 1)}</div>`;
  }
  sheet(`<div class="sheet-h"><b>${esc(i.title)}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p class="who-task edit-meta"><span>${fmt(together ? E.chorePayout(S, i.cents, ids.length).shares[Math.max(0, ids.indexOf(kid))] : i.cents)}${together ? ' your share' : ''}</span><span class="chore-st">Waiting for a parent</span></p>${picker}<button class="btn wide undo-btn" data-act="choreUndo" data-i="${esc(i.id)}">Undo — not done yet</button><button class="btn wide" data-act="closeSheet">Cancel</button>`);
}
// ---------- v18: a parent PIN on the kiosk. First "Who's the parent?", then THAT parent's own PIN. Own keypad (no text field, so no iOS keyboard). ----------
const firstName = n => String(n || 'Parent').trim().split(/\s+/)[0] || 'Parent';
/** Parents the kiosk can offer. A PIN belongs to one parent; hasPin / pinLen come from the server (deviceProfiles). Demo: both parents share the demo passcode. */
function kioskParentList() {
  if (!isReal()) return (S.parents || []).map(p => ({ id: p.id, name: p.name, emoji: p.emoji, hasPin: p.hasPin !== false, pinLen: String(S.parentCode || '').length || 4 }));
  return ((profiles && profiles.parents) || []).map(p => ({ id: p.id, name: p.name, emoji: p.emoji, hasPin: !!p.hasPin, pinLen: p.digits >= 4 && p.digits <= 6 ? p.digits : 0 }));
}
function kpWhat(kp) {
  const c = kp.ctx || {}, t = c.title ? '“' + c.title + '”' : 'this task';
  return kp.purpose === 'star' ? 'to give ' + ((c.kid && S.kids[c.kid] && S.kids[c.kid].name) || 'a kid') + ' a star' : kp.purpose === 'exit' ? 'to open the parent view' : kp.purpose === 'approve' ? 'to approve ' + t + (c.cents ? ' (' + fmt(c.cents) + ')' : '') : kp.purpose === 'reject' ? 'to send ' + t + ' back' : 'to add a task';
}
const kpLen = () => { const kp = ui.kp, p = kp && kioskParentList().find(x => x.id === kp.parent); return p && p.pinLen ? p.pinLen : null; };
function kpHtml() {
  const kp = ui.kp || { pin: '', err: '', len: 4 }, nd = kp.len || Math.max(4, kp.pin.length || 4);
  const dots = Array.from({ length: nd }, (_, n) => `<i class="dot ${n < kp.pin.length ? 'on' : ''}"></i>`).join('');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', '0', 'b'].map(k => k === 'x' ? (kp.len ? '<span></span>' : '<button class="key key-ok" data-act="kpKey" data-v="ok" aria-label="OK">OK</button>') : k === 'b' ? '<button class="key key-alt" data-act="kpKey" data-v="back" aria-label="Delete">⌫</button>' : `<button class="key" data-act="kpKey" data-v="${k}">${k}</button>`).join('');
  return `<div class="pin-entry"><div class="dots ${kp.err ? 'shake' : ''} ${kp.busy ? 'busy' : ''}" aria-hidden="true">${dots}</div></div><p class="pin-err" role="status">${esc(kp.err) || '&nbsp;'}</p><div class="keypad">${keys}</div>`;
}
const kpPaint = () => { const el = document.querySelector('#sheet-root .kp'); if (el) el.innerHTML = kpHtml(); };
const kpRepaintSheet = () => { const el = document.querySelector('#sheet-root .kp-sheet'); if (el) el.innerHTML = kpSheetInner(); };
function kpSheetInner() {
  const kp = ui.kp, ps = kioskParentList(), x = '<button class="x" data-act="closeSheet" aria-label="Close">×</button>';
  if (kp.stage === 'none') return `<div class="sheet-h"><b>Parent PIN</b>${x}</div><p class="muted kp-note">No parent has a PIN on this iPad yet. A parent can set one up in their parent settings (“Stay signed in on this device”), or sign in with Google.</p><div class="actions"><button class="btn primary" data-act="kioskParentSignIn">Parent sign in</button><button class="btn" data-act="closeSheet">Cancel</button></div>`;
  if (kp.stage === 'pick') {
    const av = p => `<span class="avatar xl" style="--c:#1c5e66" aria-hidden="true">${esc(p.emoji || '🙂')}</span>`;
    const rows = ps.map(p => p.hasPin
      ? `<button type="button" class="who-pick kp-parent" data-act="kpPickParent" data-p="${esc(p.id)}" style="--c:#1c5e66" aria-label="${esc(firstName(p.name))}: enter PIN">${av(p)}<b>${esc(firstName(p.name))}</b></button>`
      : `<button type="button" class="who-pick kp-parent off" disabled aria-label="${esc(firstName(p.name))} has no PIN on this iPad yet">${av(p)}<b>${esc(firstName(p.name))}</b><small>Set up a PIN on this iPad from your parent settings</small></button>`).join('');
    return `<div class="sheet-h"><b>Who’s the parent?</b>${x}</div><p class="muted kp-note">Pick yourself, then type your PIN ${esc(kpWhat(kp))}.</p><div class="who-grid kp-grid">${rows}</div><button class="link kp-alt" data-act="kioskParentSignIn">Sign in with Google instead</button>`;
  }
  const p = ps.find(q => q.id === kp.parent) || {}, nm = firstName(p.name), multi = ps.filter(q => q.hasPin).length > 1;
  return `<div class="sheet-h">${multi ? '<button type="button" class="pill kp-back" data-act="kpBackToPick" aria-label="Choose another parent">‹</button>' : ''}<b>${esc(nm)}’s PIN</b>${x}</div><p class="muted kp-note">Enter ${esc(nm)}’s PIN ${esc(kpWhat(kp))}.</p><div class="kp">${kpHtml()}</div>${!multi && ps.some(q => !q.hasPin) ? `<p class="fine kp-other">${esc(firstName(ps.find(q => !q.hasPin).name))} can set a PIN on this iPad from parent settings.</p>` : ''}`;
}
function kpChoose(id) { const p = kioskParentList().find(x => x.id === id), kp = ui.kp; if (!p || !kp) return; kp.parent = id; kp.stage = 'pin'; kp.pin = ''; kp.err = ''; kp.len = p.pinLen || null; }
/** purpose: add (+ Add task), exit (Parents), approve / reject (the waiting-task panel). Only parents WITH a PIN are offered; with exactly one, the picker is skipped. */
function kioskPinSheet(purpose = 'add', ctx = {}) {
  const usable = kioskParentList().filter(p => p.hasPin);
  ui.kp = { pin: '', err: '', busy: false, len: null, purpose, ctx, parent: null, stage: usable.length === 1 ? 'pin' : usable.length ? 'pick' : 'none' };
  if (usable.length === 1) kpChoose(usable[0].id);
  sheet('<div class="kp-sheet">' + kpSheetInner() + '</div>');
}
function kioskTaskSheet() { sheet('<div class="sheet-h"><b>New task</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>' + choreForm(null, 'kioskTask')); }
function kioskDrop() { const k = ui.kioskParent; ui.kioskParent = null; ui.kp = null; if (k && k.token) apiCall('logout', { token: k.token }).catch(() => {}); }
async function kpSubmit() {
  const kp = ui.kp; if (!kp || kp.busy || !kp.pin || kp.stage !== 'pin') return;
  kp.busy = true; kp.err = ''; kpPaint();
  const par = kioskParentList().find(x => x.id === kp.parent) || {}, purpose = kp.purpose, c = kp.ctx || {}, who = firstName(par.name);
  try {
    if (!isReal() && kp.pin !== String(S.parentCode)) throw new Error('That PIN isn’t right for ' + who + '.');
    if (purpose === 'star') {
      // One-shot, like kiosk approvals: the PIN is checked for this one star and no parent session is opened.
      let out;
      if (!isReal()) { const r = E.grantStar(S, { kid: c.kid, reason: c.reason, by: par.name, source: 'kiosk' }); out = { name: S.kids[c.kid].name, bonus: r.bonus }; persist(); }
      else out = (await apiCall('kioskGrantStar', { args: { deviceToken: dev.deviceToken, parentId: kp.parent, pin: kp.pin, kid: c.kid, reason: c.reason } })).result;
      ui.kp = null; $('#sheet-root').innerHTML = '';
      toast('Star for ' + out.name + ' ⭐' + (out.bonus ? ' (bonus star)' : ''));
      if (isReal()) await loadBoard(); else render();
      return;
    }
    if (purpose === 'approve' || purpose === 'reject') {
      // One-shot: the PIN is checked for this one decision and no parent session is ever opened.
      let out;
      if (!isReal()) {
        const it = (S.choreItems || []).find(x => x.id === c.itemId);
        if (!it || it.status !== 'pending') throw new Error(it && it.status === 'approved' ? 'This one is already paid.' : 'That task is not waiting for a parent.');
        if (purpose === 'approve') { const r = E.approveChore(S, c.itemId, par.name, c.cents); out = { total: r.item.paidTotal, paid: r.item.paid.map(x => ({ name: S.kids[x.kid] ? S.kids[x.kid].name : '', cents: x.cents })) }; }
        else { E.rejectChore(S, c.itemId, par.name, ''); out = { total: 0, paid: [] }; }
        persist();
      } else out = (await apiCall('kioskApprove', { args: { deviceToken: dev.deviceToken, parentId: kp.parent, pin: kp.pin, itemId: c.itemId, decision: purpose, cents: c.cents } })).result;
      ui.kp = null; $('#sheet-root').innerHTML = '';
      toast(purpose === 'approve' ? 'Approved — ' + fmt(out.total) + ' to ' + andList(out.paid.map(x => x.name).filter(Boolean)) : 'Sent back — they can try again');
      if (isReal()) await loadBoard(); else render();
      return;
    }
    const res = isReal() ? await apiCall('kioskParentLogin', { args: { deviceToken: dev.deviceToken, parentId: kp.parent, pin: kp.pin } }) : { demo: true, name: par.name, parent: par.id };
    ui.kp = null;
    if (purpose === 'exit') {
      // the right parent PIN opens the parent app; this is the only way out of the kiosk besides ‹ Back
      $('#sheet-root').innerHTML = ''; setKioskFlag(false); ui.boardMode = false; ui.board = null; ui.ptab = 'overview'; ui.pKid = null; scrollTo(0, 0);
      if (!isReal()) { ui.parent = (S.parents || []).find(p => p.id === res.parent) || { id: res.parent, name: res.name }; ui.screen = 'parent'; }
      else { await startParentSession(res); ui.screen = 'parent'; lastTouchA = 0; touchActive(); }
      render();
    } else { ui.kioskParent = res.demo ? { demo: true, name: res.name } : { token: res.token, name: res.name }; kioskTaskSheet(); }
  } catch (e) {
    if (isReal() && e.code === 'device') { ui.kp = null; $('#sheet-root').innerHTML = ''; handleErr(e); render(); return; }
    kp.busy = false; kp.pin = ''; kp.err = e.message || 'Oops, try again'; kpPaint();
    if (isReal() && e.code !== 'pin' && e.code !== 'locked' && e.code !== 'offline' && (purpose === 'approve' || purpose === 'reject')) loadBoard();
  }
}
// ---------- tours ----------
const TOUR_KEY = 'piggy-bank-tour-v1';
const PARENT_STEPS = [
  { ptab: 'overview', title: 'Welcome to your family bank 👋', text: "A quick tour of where things are. It takes about a minute, and you can replay it any time in Settings." },
  { sel: '.parent-total', ptab: 'overview', title: "Everyone's money", text: "The total across all your kids. Tap a kid below to open their Spend, Save and Give jars, history and goals.", when: () => kidList().length },
  { sel: '.switch-kids', ptab: 'overview', title: 'Kid view', text: "Hand the device to a kid. They pick their name and type their own PIN. To come back, tap your name on the “Who’s using Centsible?” screen and type your PIN. You never have to sign out.", when: () => kidList().length },
  { sel: '.kidcards .pkid', ptab: 'overview', title: 'Each kid', text: "💸 Spend is for now, 🌱 Save grows with interest, 💛 Give is for helping others.", when: () => kidList().length },
  { sel: '.parent-acts-card', ptab: 'overview', title: 'Adding money', get text() { return 'Deposit extra money' + (E.choresOn(S) ? ', log tasks' : '') + (E.giftsOn(S) ? ', or add a gift envelope' : '') + ". “Withdraw” logs money you take out for a store or Apple Cash, and Add to Give fills a kid's Give jar."; }, when: () => kidList().length },
  { sel: '[data-tour=cash]', ptab: 'overview', title: 'Cash to hand over', text: "When a kid takes cash out of Spend it leaves their balance right away, like an ATM. It shows up here. Give them the cash and tap Handed over. When a kid asks you to buy something, it shows under Things to buy; tap Bought it when you have. Tap an item for details, or to undo it. To move a kid's money between jars, open their page and tap Move money.", when: () => E.cashToHandOver(S).length },
  { when: () => E.choresOn(S), sel: '[data-tour=chores]', ptab: 'overview', title: 'Earn', text: "List a few tasks kids can do to earn money, and what they pay. Kids tap Done, you approve in one tap, and the money lands in their Spend.", when: () => kidList().length },
  { sel: '[data-tour=ready]', ptab: 'overview', title: 'Ready to donate', text: "When a kid gives and you say yes, the gift waits here. Tap Pay out: we open the charity's page with the amount filled in. You pay there, then tell us it's done." },
  { sel: '[data-tour=rules-allow]', ptab: 'settings', title: 'Allowance', text: "One amount, day and time for every kid; the bank pays by itself. Want different amounts? Turn on “Different allowance per kid” in Edit. Use the tabs at the top to jump between sections, and tap ⓘ for details." },
  { sel: '[data-tour=rules-interest]', ptab: 'settings', title: 'Interest', text: "One set of rates for every kid. Save and Spend are a percent a year, paid monthly. Super interest is a higher Save rate per month that ends once a kid has earned the limit you choose." },
  { sel: '[data-tour=rules-lockup]', ptab: 'settings', title: 'Save lockup', text: "Money in Save waits before it can move to Spend, then the kid decides. You choose how many days, or turn it off. Giving from Save can skip the wait.", },
  { sel: '[data-tour=rules-features]', ptab: 'settings', title: 'Features', text: "Earn (tasks kids can do to earn money) and gifts between sisters are off until you turn them on here. Nothing is deleted when a feature is off, and turning it back on brings everything back." },
  { sel: '[data-tour=charities]', ptab: 'settings', title: 'Charities', text: "Choose which places kids can give to in Money rules, and add your own here." },
  { sel: '[data-tour=grownups]', ptab: 'settings', title: 'Invite your spouse', text: "Send an invite by email, share a link, or show a QR code. They sign in with Google and see the same family bank.", when: () => isReal() },
  { sel: '[data-tour=devices]', ptab: 'settings', title: "Set up a kid's device", text: "Show a QR code on your kid's iPad or phone. After that, they log in there with their own PIN." },
  { ptab: 'overview', title: "You're all set 🎉", text: "Replay this any time from Settings → Take the tour." },
];
const KID_STEPS = [
  { tab: 'home', title: 'Welcome to Centsible Kids 👋', text: "Let's take a quick look at how it works. It's easy!" },
  { sel: '[data-tour=k-who]', tab: 'home', title: 'Who’s using this?', text: "Tap your name any time to switch to a brother, sister or a parent. Everyone types their own PIN, so your money stays yours." },
  { sel: '[data-tour=k-total]', tab: 'home', title: 'All my money', text: "This is all of your money added up." },
  { sel: '[data-tour=k-spend]', tab: 'home', title: '💸 Spend', get text() { return "Spend is for things you want right now, like a toy or a treat. Tap “Take out money” to get cash, or ask " + kidWho() + " to buy something for you."; } },
  { sel: '[data-tour=k-save]', tab: 'home', title: '🌱 Save', text: "Save is for later. Money in here grows all by itself!" },
  { sel: '[data-tour=k-savehero]', tab: 'save', title: 'What is interest?', text: "Interest is money your money earns! Your Save jar earns interest, and every month the bank adds a little extra. Super interest gives you a bigger rate each month at first. The more you save, the more it grows." },
  { sel: '[data-tour=k-lockup]', tab: 'save', title: 'The Save wait ⏳', text: "Taking money out of Save means waiting a few days first. That helps you think: do I really want it? Then you choose.", when: () => S.settings.lockupOn !== false && S.settings.coolingDays > 0 },
  { sel: '[data-tour=k-give]', tab: 'home', title: '💛 Give', text: "Give is for helping others. You can give to a charity you care about.", when: () => S.settings.giveOn !== false },
  { sel: '[data-tour=k-charities]', tab: 'give', title: 'Pick a place to give', get text() { return "Tap a card to learn what they do. " + kidWhoCap() + " says yes and sends your gift. Then you'll see “Your gift was delivered 💛”."; }, when: () => S.settings.giveOn !== false },
  { sel: '[data-act=tab][data-t=chores]', tab: 'home', title: '🧹 Earn', text: "Tasks live in the Earn tab at the bottom. Did a task? Tap Done. A parent checks it, and you get paid!", when: () => E.choresOn(S) && kidChoreItems(ui.kid).length > 0 },
  { sel: '[data-tour=k-allow]', tab: 'home', title: '💵 Allowance', text: "Your allowance shows up every week. You choose how much goes to Save and how much to Spend." },
  { tab: 'home', title: "That's it! 🎉", text: "See this again any time from ⚙️ Settings → Take the tour." },
];
const tourSeenLocal = id => { const m = getJSON(TOUR_KEY) || {}; return !!(m[id] || m.__all); };
const tourKeyFor = role => role === 'kid' ? 'kid:' + ui.kid : 'parent:' + (ui.parent && ui.parent.id);
const tourSeen = role => tourSeenLocal(tourKeyFor(role)) || !!(S.prefs && S.prefs.tourSeen);
function markTourSeen(role) {
  const key = tourKeyFor(role);
  setJSON(TOUR_KEY, { ...(getJSON(TOUR_KEY) || {}), [key]: true });
  S.prefs = { ...(S.prefs || {}), tourSeen: true };
  if (isReal() && sess) apiCall('setPref', { token: sess.token, args: { key: 'tourSeen', value: true } }).catch(() => {});
}
function startTour(role) {
  closeSheet();
  const steps = (role === 'kid' ? KID_STEPS : PARENT_STEPS);
  ui.tour = { role, steps, i: -1, dir: 1 };
  tourListen(true);
  tourGo(1);
}
function tourGo(dir) {
  const T = ui.tour; if (!T) return;
  T.dir = dir; T.busy = true;   // renders inside this loop must not redraw/skip the old step
  let i = T.i + dir;
  for (; i >= 0 && i < T.steps.length; i += dir) {
    const st = T.steps[i];
    if (st.when && !st.when()) continue;
    if (st.ptab && ui.screen === 'parent' && (ui.ptab !== st.ptab || ui.pKid)) { ui.ptab = st.ptab; ui.pKid = null; render(); }
    if (st.tab && ui.screen === 'kid' && ui.tab !== st.tab) { ui.tab = st.tab; ui.stmt = null; ui.charity = null; render(); }
    if (st.sel && !document.querySelector(st.sel)) continue;   // target missing (hidden feature): skip the step
    break;
  }
  T.busy = false;
  if (i < 0) { T.i = 0; i = 0; }
  if (i >= T.steps.length) return endTour(true);
  T.i = i; drawTour(true);
}
function endTour(done) {
  const T = ui.tour; if (!T) return;
  ui.tour = null; tourListen(false); $('#tour-root').innerHTML = '';
  markTourSeen(T.role);
  if (T.role === 'kid' && ui.screen === 'kid') { ui.tab = 'home'; render(); }
  if (T.role === 'parent' && ui.screen === 'parent') { ui.ptab = 'overview'; render(); }
  scrollTo(0, 0);
}
// --- tour tracking + scroll lock ---------------------------------------------------------------------------
// The spotlight is position:fixed, so it must follow its target whenever anything moves it. Two layers:
//  1) lock manual scrolling while the tour is open (overlay has touch-action:none, wheel/touchmove/keys are
//     cancelled) but let the tour's own scrollIntoView through;
//  2) track anyway (scroll in any container, resize, rotation, visual viewport) with rAF throttling.
let tourRaf = 0, tourSettle = 0;
const TOUR_KEYS = new Set([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown']);
const tourReduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function tourQueue() { if (!tourRaf) tourRaf = requestAnimationFrame(() => { tourRaf = 0; placeTour(); }); }
function tourOnScroll() { if (ui.tour) tourQueue(); }
function tourBlock(e) { if (ui.tour && e.cancelable) e.preventDefault(); }
function tourKeyBlock(e) { if (ui.tour && TOUR_KEYS.has(e.key) && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) e.preventDefault(); }
function tourListen(on) {
  const m = on ? 'addEventListener' : 'removeEventListener', vv = window.visualViewport;
  window[m]('scroll', tourOnScroll, true); window[m]('resize', tourOnScroll); window[m]('orientationchange', tourOnScroll);
  if (vv) { vv[m]('resize', tourOnScroll); vv[m]('scroll', tourOnScroll); }
  document[m]('wheel', tourBlock, { passive: false }); document[m]('touchmove', tourBlock, { passive: false }); document[m]('keydown', tourKeyBlock, true);
  document.documentElement.classList.toggle('tour-lock', on);
  if (!on) { cancelAnimationFrame(tourRaf); tourRaf = 0; clearTimeout(tourSettle); }
}
// keep re-placing for a moment after a programmatic (smooth) scroll so the spotlight rides along with it
function tourFollow(ms) {
  const end = performance.now() + ms; let lastY = NaN, still = 0;
  (function tick() {
    if (!ui.tour) return;
    placeTour();
    const y = scrollY; still = y === lastY ? still + 1 : 0; lastY = y;
    if (performance.now() < end && still < 8) requestAnimationFrame(tick);
  })();
}
function placeTour() {
  const T = ui.tour, layer = document.querySelector('.tour-layer'); if (!T || !layer || T.busy) return;
  const st = T.steps[T.i]; if (!st) return;
  const el = st.sel ? document.querySelector(st.sel) : null;
  const spot = layer.querySelector('.tour-spot'), card = $('#tour-card'); if (!card) return;
  const vh = layer.clientHeight || innerHeight, vw = layer.clientWidth || innerWidth, pad = 6;
  const r = el ? el.getBoundingClientRect() : null;
  if (st.sel && !el && !T.skipping) { T.skipping = true; try { tourGo(T.dir || 1); } finally { T.skipping = false; } return; }   // target vanished (re-render): skip
  if (spot && r) { spot.style.top = (r.top - pad) + 'px'; spot.style.left = (r.left - pad) + 'px'; spot.style.width = (r.width + pad * 2) + 'px'; spot.style.height = (r.height + pad * 2) + 'px'; }
  const cw = Math.min(340, vw - 24); card.style.width = cw + 'px';
  const ch = card.offsetHeight;
  const left = Math.max(12, Math.min(vw - cw - 12, r ? r.left + r.width / 2 - cw / 2 : (vw - cw) / 2));
  let top;
  if (!r) top = Math.max(12, (vh - ch) / 2);
  else if (r.bottom + pad + 12 + ch < vh - 8) top = r.bottom + pad + 12;          // below
  else if (r.top - pad - 12 - ch > 8) top = r.top - pad - 12 - ch;                 // flips above
  else top = Math.max(12, Math.min(vh - ch - 12, vh - ch - 12));                    // neither fits: pin to the bottom
  card.style.top = top + 'px'; card.style.left = left + 'px';
}
function drawTour(scroll) {
  const T = ui.tour, root = $('#tour-root'); if (!T) { root.innerHTML = ''; return; }
  if (T.busy) return;
  const st = T.steps[T.i]; if (!st) return;
  const el = st.sel ? document.querySelector(st.sel) : null;
  if (st.sel && !el) { if (!T.skipping) { T.skipping = true; try { tourGo(T.dir || 1); } finally { T.skipping = false; } } return; }
  const vis = T.steps.filter(s => !s.when || s.when());
  const n = vis.indexOf(st) + 1;
  const last = vis.indexOf(st) === vis.length - 1, first = vis.indexOf(st) === 0;
  const spot = el ? '<div class="tour-spot"></div>' : '<div class="tour-dim"></div>';
  root.innerHTML = `<div class="tour-layer" role="dialog" aria-modal="true" aria-label="Tour" data-sel="${esc(st.sel || '')}">${spot}
   <div class="tour-card" id="tour-card"><div class="tour-n">${n} of ${vis.length}</div><b>${esc(st.title)}</b><p>${esc(st.text)}</p>
    <div class="tour-btns"><button class="link" data-act="tourSkip">Skip</button><span class="sp"></span>${first ? '' : '<button class="btn small" data-act="tourBack">Back</button>'}<button class="btn primary small" data-act="tourNext">${last ? 'Done' : 'Next'}</button></div></div></div>`;
  if (el && scroll) {
    // bring the target to the middle of the screen (top of the screen if it is taller than the screen), then follow it
    const tall = el.getBoundingClientRect().height > innerHeight * 0.55;
    el.scrollIntoView({ block: tall ? 'start' : 'center', behavior: tourReduced() ? 'auto' : 'smooth' });
    tourFollow(1500);
  }
  placeTour();
  const nb = $('#tour-card') && $('#tour-card').querySelector('[data-act=tourNext]'); if (nb) nb.focus({ preventScroll: true });
}
let tourTimer = null, promptHold = 0;
/** Tours never start over a sheet or a pending prompt (e.g. "Stay signed in here?"). They wait, then start when the screen is free. */
const tourBlocked = () => promptHold > 0 || !!$('#sheet-root').innerHTML.trim() || ui.screen === 'setup' || ui.busy;
function queueRememberPrompt(delay) {
  if (!isReal() || remOk()) return;
  promptHold++;
  setTimeout(() => { promptHold = Math.max(0, promptHold - 1); if (sess && sess.role === 'parent' && ui.screen === 'parent' && !remOk() && !$('#sheet-root').innerHTML.trim()) rememberSheet(); else maybeAutoTour(); }, delay);
}
function maybeAutoTour() {
  if (ui.tour || tourTimer || tourBlocked()) return;
  let role = null;
  if (ui.screen === 'kid' && ui.tab === 'home' && ui.kid && S.kids[ui.kid]) role = 'kid';
  else if (ui.screen === 'parent' && ui.ptab === 'overview' && !ui.pKid && ui.parent && kidList().length) role = 'parent';
  if (!role || tourSeen(role) || ui.sheetOpen) return;
  tourTimer = setTimeout(() => { tourTimer = null; if (!ui.tour && !tourBlocked() && ((role === 'kid' && ui.screen === 'kid' && ui.tab === 'home') || (role === 'parent' && ui.screen === 'parent' && ui.ptab === 'overview' && !ui.pKid)) && !tourSeen(role)) startTour(role); }, 600);
}
function tourCard() {
  return `<section class="card"><div class="card-h"><b>Take the tour</b></div><p class="muted">A quick walk through the screens. Kids can replay theirs from ⚙️ Settings → Take the tour.</p><button class="btn wide" data-act="startTour" data-id="parent">🧭 Take the tour</button></section>`;
}
function showPayConfirm() {
  const pc = ui.payConfirm; if (!pc) return;
  sheet(`<div class="sheet-h"><b>Did you finish giving?</b><button class="x" data-act="paidNot" aria-label="Close">×</button></div>
   <p class="pay-q">Did you complete the <b>${fmt(pc.cents)}</b> donation to <b>${esc(pc.emoji || '💛')} ${esc(pc.name)}</b>?</p>
   <p class="muted">${/^https:\/\/www\.every\.org\//.test(pc.url) ? 'We opened their page in a new tab with the amount filled in.' : 'We opened their page in a new tab. Enter ' + fmt(pc.cents) + ' there.'} You pay there; no money moves from this app.</p>
   <div class="actions"><button class="btn primary" data-act="paidYes">Yes, mark paid</button><button class="btn" data-act="paidNot">Not yet</button></div>
   <p class="fine"><a href="${esc(pc.url)}" target="_blank" rel="noopener">Open the donation page again</a></p>`);
}
function readyCard() {
  const ready = E.readyToDonate(S);
  const recent = (S.payouts || []).slice().sort((a, b) => b.id - a.id).slice(0, 4);
  const rows = ready.map(r => `<li class="ready-row"><span class="g-ic">${esc(r.emoji || '💛')}</span><div class="tx-m"><b>${esc(r.name)}</b><small>${plural(r.count, 'gift')} from ${Object.keys(r.kids).map(id => esc(S.kids[id] ? S.kids[id].name : 'a kid')).join(' & ')}</small></div><span class="amt">${fmt(r.cents)}</span><button class="btn primary small" data-act="payOut" data-c="${esc(r.charityId)}">Pay out</button></li>`).join('');
  const done = recent.map(p => `<li class="tx"><span class="tx-ic">${esc(p.charityEmoji || '💛')}</span><div class="tx-m"><b>${esc(p.charityName)} <span class="donated-badge">Donated</span></b><small>${fmtDayShort(p.day)} · paid by ${esc(p.by)}</small></div><span class="amt">${fmt(p.cents)}</span></li>`).join('');
  return `<section class="card" data-tour="ready"><div class="card-h"><b>💛 Ready to donate</b></div>
    ${rows ? `<ul class="ready-list">${rows}</ul><p class="fine">Pay out opens the charity's own donation page with the amount filled in. You pay there; nothing moves from this app. Then tell us it's done.</p>` : '<p class="muted">When your kids give and you approve it, the gift waits here. One tap opens the charity\'s page to pay.</p>'}
    ${done ? `<div class="card-h sub"><b>Recently donated</b></div><ul class="txs">${done}</ul>` : ''}</section>`;
}
function pOverview() {
  const owed = kidList().reduce((a, k) => a + E.owedTotal(S, k.id), 0);
  const cards = kidList().map(pKidCard).join('');
  const feed = S.txs.slice().sort((a, b) => b.day - a.day || b.id - a.id);
  if (!kidList().length) return `<section class="card setup"><h3>👋 Let's add your kids</h3><p class="muted">Each kid gets a picture, a color, and a 4-number PIN.</p><button class="btn primary wide" data-act="addKidSheet">+ Add a kid</button></section>`;
  return `<section class="total parent-total"><small>Together</small><div class="big">${fmt(owed)}</div></section>
  ${noticesBanner()}
  <div class="kidcards">${cards}</div>
  ${pendingItems()}
  ${E.choresOn(S) ? choresCard() : ''}
  ${parentStarsCard()}
  ${readyCard()}
  ${insightsCard()}
  <section class="card parent-acts-card"><div class="actions parent-acts"><button class="btn" data-act="openDeposit">💵 Deposit</button>${E.choresOn(S) ? '<button class="btn" data-act="openChores">🧹 Log task</button>' : ''}${E.giftsOn(S) ? '<button class="btn" data-act="openGiftEnv">🎁 Gift envelope</button>' : ''}</div>
    <p class="fine acts-more"><button type="button" class="link" data-act="openWithdraw">Withdraw</button> · <button type="button" class="link" data-act="openAddGive">Add to Give</button></p></section>
  <section class="card"><div class="card-h"><b>Latest</b></div><ul class="txs">${feed.slice(0, ui.more.pfeed ? 40 : 8).map(t => txRow(t, x => S.kids[t.kid].name + (x.by && x.by !== S.kids[t.kid].name ? ' · ' + x.by : ''))).join('')}</ul>${!ui.more.pfeed ? '<button class="link" data-act="more" data-k="pfeed">Show more</button>' : ''}</section>`;
}
function pKidTools(k) {
  return `<section class="card parent-acts-card pkid-tools">
    <div class="actions parent-acts"><button class="btn" data-act="openDeposit">💵 Deposit</button>${E.choresOn(S) ? '<button class="btn" data-act="openChores">🧹 Log task</button>' : ''}${E.giftsOn(S) ? '<button class="btn" data-act="openGiftEnv">🎁 Gift envelope</button>' : ''}</div>
    <p class="fine acts-more"><button type="button" class="link" data-act="openWithdraw">Withdraw</button> · <button type="button" class="link" data-act="openAddGive">Add to Give</button></p></section>
    ${pendingItems(k.id)}`;
}
function pKidDetail(k) {
  const tab = ui.tab || 'home';
  if (ui.pPreview) {
    const body = (tab === 'give' && ui.charity ? kidCharityDetail(k) : ({ home: kidHome, spend: kidSpend, save: kidSave, give: kidGive, grow: kidGrow, chores: kidChores, stmts: kidStmts }[tab] || kidHome)(k));
    return `<p class="preview-banner" role="note"><span>👀 You are looking at ${esc(k.name)}’s screen (preview).</span>${tab === 'stmts' ? '' : '<button type="button" class="pill" data-act="kidStmts">📄 Statements</button>'}<button type="button" class="pill" data-act="pAdmin">Back to parent view</button></p><div class="preview-frame" aria-label="Preview of ${esc(k.name)}’s screen">${body}</div>`;
  }
  return pKidAdmin(k);
}
const pinChangedNote = k => { const p = (S.pins || {})[k.id]; return p && p.changedAt ? 'PIN changed ' + new Date(p.changedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'PINs are kept private, even from you'; };
/** The parent's page for one kid: numbers, what needs attention, actions, recent activity. Not the kid's screen. */
function pKidAdmin(k) {
  const sp = bal(k.id, 'spend'), sv = bal(k.id, 'save'), gv = E.giveSplit(S, k.id), total = E.owedTotal(S, k.id);
  const waiting = E.waitingMoves(S, k.id), reserved = E.reservedInMoves(S, k.id), movable = E.movableSave(S, k.id);
  const nextUnlock = waiting.length ? Math.min(...waiting.map(m => m.readyDay)) : null;
  const earned = E.interestEarned(S, k.id, 'save'), cap = S.settings.teaserCapCents || 0, tOn = E.teaserActive(S, k.id) && cap > 0;
  const saveNote = reserved ? `${fmt(reserved)} locked${nextUnlock != null ? ' · unlocks ' + fmtDay(nextUnlock) : ''} · ${fmt(movable)} available` : (S.settings.lockupOn === false ? 'No wait to move out' : `${fmt(movable)} available · ${S.settings.coolingDays}-day wait`);
  const rows = [
    ['💸', 'Spend', sp, yr2(S.settings.spendAprBps), sp > 0 ? 'Cash or buy requests come out right away' : ''],
    ['🌱', 'Save', sv, E.teaserActive(S, k.id) ? moRate(E.saveRateBps(S, k.id)) : yr(E.saveRateBps(S, k.id)) + ' a year', saveNote],
    ...(S.settings.giveOn === false ? [] : [['💛', 'Give', gv.total, 'No interest', gv.fromParent ? fmt(gv.fromKid) + ' kid · ' + fmt(gv.fromParent) + ' family' : 'Kid’s own money']]),
  ];
  const table = `<table class="ptable" aria-label="${esc(k.name)}’s balances"><thead><tr><th scope="col">Jar</th><th scope="col" class="r">Balance</th><th scope="col">Rate</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row"><span aria-hidden="true">${r[0]}</span> ${r[1]}</th><td class="r"><b>${fmt(r[2])}</b></td><td>${r[3]}</td></tr><tr class="sub"><td colspan="3">${esc(r[4])}</td></tr>`).join('')}</tbody></table>`;
  const sup = tOn ? `<div class="super-prog"><div class="sp-top"><span>⭐ Super interest</span><b>${fmt(earned)} of ${fmt(cap)}</b></div><div class="bar"><i style="width:${Math.min(100, Math.floor(earned * 100 / cap))}%"></i></div></div>` : '';
  const attention = pendingItems(k.id);
  const nd = E.nextAllowanceDay(S), split = E.allowanceSplit(S, k.id);
  const recent = kidTxs(k.id).slice(0, ui.more['pk' + k.id] ? 40 : 6);
  const recRows = recent.map(t => `<li><span class="r-ic">${esc(t.emoji || '💰')}</span><span class="r-m"><b>${esc(t.label)}</b><small>${fmtDayShort(t.day)}${t.by && t.by !== k.name ? ' · ' + esc(t.by) : ''}</small></span><span class="amt ${t.cents < 0 ? 'neg' : 'pos'}">${fmtSigned(t.cents)}</span></li>`).join('');
  const est = E.spendInterestFor(S, sp) + E.saveInterestFor(S, k.id, sv);
  const upcoming = [
    `<li><span>💵 Allowance</span><b>${fmt(E.allowanceFor(S, k.id))}</b><small>${fmtDay(nd)} (${dayWord(nd - S.today)}) · ${fmt(split.spend)} Spend / ${fmt(split.save)} Save</small></li>`,
    `<li><span>✨ Interest</span><b>about ${cNice(est)}</b><small>${fmtDay(E.nextInterestDay(S))}</small></li>`,
    ...waiting.map(m => `<li><span>🔓 Save unlock</span><b>${fmt(m.cents)}</b><small>${E.moveReady(S, m) ? 'Ready now — ' + esc(k.name) + ' decides' : fmtDay(m.readyDay) + ' (' + dayWord(m.readyDay - S.today) + ')'}</small></li>`),
  ].join('');
  const acts = `<div class="pk-acts" role="group" aria-label="Actions for ${esc(k.name)}">
    <button class="btn" data-act="openDeposit">💵 Add money</button>
    <button class="btn primary" data-act="pMoveMoney" data-k="${k.id}">🔀 Move money</button>
    <button class="btn" data-act="openWithdraw">✏️ Adjust / correct</button>
    <button class="btn" data-act="pRules">⚙️ Money rules for ${esc(k.name)}</button>
    <button class="btn" data-act="pStmts">📄 Statement</button>
    <button class="btn" data-act="pDevices" data-k="${k.id}">📱 Devices &amp; PIN</button></div>
    <p class="fine">Kids can move money themselves from their own screen.</p>`;
  return `<div class="pkid-admin">
    <div class="pk-col a"><section class="card pk-sum"><div class="pk-total"><small>Total for ${esc(k.name)}</small><b>${fmt(total)}</b></div>${table}${sup}</section>
    <section class="card pk-attn" data-tour="pk-attn"><div class="card-h"><b>Needs attention</b></div>${attention || '<p class="muted ok-line">✓ Nothing needs your attention for ' + esc(k.name) + '.</p>'}</section>
    <section class="card pk-actions">${acts}<button type="button" class="btn ghost wide pk-preview" data-act="pPreview">👀 See what ${esc(k.name)} sees</button></section></div>
    <div class="pk-col b"><section class="card goals-card pk-goals"><div class="card-h"><b>🎯 ${esc(k.name)}’s savings goals</b></div>${goalList(k, { manage: true, who: 'parent' }) || `<p class="muted">No goals yet. ${esc(k.name)} can add one from the Save tab.</p>`}</section><section class="card"><div class="card-h"><b>Recent activity</b></div><ul class="dense">${recRows || '<li class="empty">Nothing yet</li>'}</ul>${!ui.more['pk' + k.id] && kidTxs(k.id).length > 6 ? `<button class="link" data-act="more" data-k="pk${k.id}">See all</button>` : ''}</section>
    <section class="card"><div class="card-h"><b>Upcoming</b></div><ul class="upcoming">${upcoming}</ul></section>
    ${S.settings.giveOn === false ? '' : `<section class="card"><div class="card-h"><b>Giving</b></div>${givingCard(k, true, true)}${(S.donations || []).some(d => d.kid === k.id) ? '' : ''}</section>`}</div></div>`;
}
const yr2 = bps => fmtPct(bps) + ' a year';
/** One "Move money" sheet for a parent moving a kid's money: from and to chips, amount chips, a preview and the rules that apply. */
function moveSheetP(kidId, pre) {
  const k = S.kids[kidId]; if (!k) return;
  const from = (pre && pre.from) || 'spend', to = (pre && pre.to) || (from === 'spend' ? 'save' : 'spend');
  const bals = { spend: bal(kidId, 'spend'), save: E.movableSave(S, kidId), give: E.giveSplit(S, kidId).total };
  const jar = (id, label, ic) => `<label class="jar-chip"><input type="radio" name="__ID__" value="${id}"><span><i aria-hidden="true">${ic}</i><b>${label}</b><small>${fmt(bals[id])}</small></span></label>`;
  const chipsFor = (nm, only) => ['spend', 'save', 'give'].filter(x => !only || only.includes(x)).map(x => jar(x, JAR_LABEL[x], { spend: '💸', save: '🌱', give: '💛' }[x]).replace('__ID__', nm)).join('');
  sheet(`<div class="sheet-h"><b>Move money · ${esc(k.name)}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <form data-form="pMove" class="form mm" data-bals='${JSON.stringify(bals)}'><input type="hidden" name="kid" value="${esc(kidId)}">
    <label>From</label><div class="jar-row">${chipsFor('from', ['spend', 'save'])}</div>
    <div class="mm-swap"><button type="button" class="pill" data-act="mmSwap" aria-label="Swap from and to">⇅ Swap</button></div>
    <label>To</label><div class="jar-row">${chipsFor('to')}</div>
    <label>Amount</label>${amtField('amt', Math.max(1, bals[from]))}
    <p class="info mm-info" aria-live="polite"></p><p class="form-err" role="alert"></p>
    <button class="btn primary wide mm-go" type="submit">Move</button></form>`);
  const f = document.querySelector('#sheet-root form[data-form=pMove]');
  const set = (n, v) => { const r = f.querySelector(`input[name=${n}][value=${v}]`); if (r) r.checked = true; };
  set('from', from); set('to', to); mmRefresh(f);
}
function mmRefresh(f) {
  const kidId = f.querySelector('input[name=kid]').value, k = S.kids[kidId];
  let from = (f.querySelector('input[name=from]:checked') || {}).value, to = (f.querySelector('input[name=to]:checked') || {}).value;
  const bals = JSON.parse(f.dataset.bals);
  f.querySelectorAll('input[name=to]').forEach(r => { r.disabled = r.value === from; if (r.disabled && r.checked) { r.checked = false; to = null; } });
  if (!to) { to = from === 'spend' ? 'save' : 'spend'; const r = f.querySelector(`input[name=to][value=${to}]`); if (r) r.checked = true; }
  const c = E.parseCents((f.querySelector('input[name=amt]') || {}).value) || 0, max = bals[from] || 0;
  let say = '';
  if (from === 'spend' && to === 'save') say = 'Moves right away. Save earns more than Spend' + (E.teaserActive(S, kidId) ? ', and counts toward ⭐ super interest.' : '.');
  else if (from === 'save' && to === 'spend') say = S.settings.lockupOn === false || !S.settings.coolingDays ? 'Moves right away (lockups are off).' : `Starts a ${S.settings.coolingDays}-day wait. The money stays in Save and keeps earning. After that, ${k.name} chooses to move it or keep saving.`;
  else if (to === 'give') say = 'One way: money in Give can only go to a charity, and it stops earning interest.';
  const over = c > max;
  f.querySelector('.mm-info').textContent = (c && !over ? E.say(from === 'save' && to === 'spend' && S.settings.lockupOn !== false && S.settings.coolingDays ? 'moveWait' : 'moveDone', 'parent', { kidName: k.name, cents: c, from: JAR_LABEL[from], to: JAR_LABEL[to], days: S.settings.coolingDays }) + '. ' : '') + say + (over ? ' ' + k.name + ' only has ' + fmt(max) + ' there to move.' : '');
  const all = [...f.querySelectorAll('.chip-btn')].pop(); if (all && /^All/.test(all.textContent)) { all.textContent = 'All ' + fmt(max); all.dataset.v = (max / 100).toFixed(2); all.hidden = max <= 0; }
  const go = f.querySelector('.mm-go'); if (go) go.textContent = from === 'save' && to === 'spend' && S.settings.lockupOn !== false && S.settings.coolingDays ? 'Start the wait' : 'Move ' + (c && !over ? fmt(c) : 'money');
}
function moneySheet(opts) {
  const action = opts.action || 'deposit', isD = action === 'deposit';
  const kid = opts.kid || ui.pKid || (ui.pMoney && ui.pMoney.kid) || (kidList()[0] && kidList()[0].id);
  const preset = opts.type || '';
  ui.pMoney = { kid, action, type: preset };
  const types = isD ? E.DEPOSIT_TYPES : E.withdrawTypes(S);
  const title = !isD ? 'Withdraw' : (preset === 'chores' ? 'Task money' : 'Deposit');
  const typeField = (isD && preset && types[preset])
    ? `<input type="hidden" name="type" value="${preset}">`
    : `<label>Type</label><select name="type">${Object.entries(types).map(([k, v]) => `<option value="${k}" ${preset === k ? 'selected' : ''}>${v.emoji} ${v.label}${k === 'iou' ? ' (money I owe them)' : ''}</option>`).join('')}</select>`;
  const info = !isD
    ? '<p class="info">💡 This logs money that already left the bank, so the balance stays right. Kids can also take out cash or ask you to buy something from their own screen.</p>'
    : (preset === 'chores' ? '<p class="fine">This is paid into their Spend or Save, however you choose.</p>' : '<p class="info">💡 An IOU is money you owe them. Deposit it here and the kid sees it right away — pay out later.</p>');
  const go = !isD ? 'Take out' : (preset === 'chores' ? 'Add task money' : 'Add to their bank');
  sheet(`<div class="sheet-h"><b>${title}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <form data-form="pMoney" class="form"><input type="hidden" name="action" value="${action}">
    <label>Who?</label><div class="seg">${kidList().map(k => `<label><input type="radio" name="kid" value="${k.id}" ${kid === k.id ? 'checked' : ''}><span>${k.emoji} ${k.name}</span></label>`).join('')}</div>
    ${typeField}
    <label>Bucket</label><div class="seg"><label><input type="radio" name="bucket" value="spend" checked><span>💸 Spend</span></label><label><input type="radio" name="bucket" value="save"><span>🌱 Save</span></label></div>
    <label>Amount</label><div class="amt-in"><span>$</span><input name="amt" inputmode="decimal" autocomplete="off" placeholder="0.00" required></div>
    <label>Note <small>(optional)</small></label><input name="note" maxlength="40" placeholder="${preset === 'chores' ? 'Fed the dog' : isD ? 'Raked leaves' : 'What was it for?'}">
    <p class="form-err" role="alert"></p>${info}<button class="btn primary wide" type="submit">${go}</button></form>`);
}
function giftEnvSheet() {
  const kid = ui.pKid || (ui.pMoney && ui.pMoney.kid) || (kidList()[0] && kidList()[0].id);
  sheet(`<div class="sheet-h"><b>🎁 Gift envelope</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <form data-form="giftEnv" class="form">
    <label>Who holds it? <small>(the other sister won't see this)</small></label>
    <div class="seg">${kidList().map(k => `<label><input type="radio" name="kid" value="${k.id}" ${kid === k.id ? 'checked' : ''}><span>${k.emoji} ${k.name}</span></label>`).join('')}</div>
    <label>It's a gift for</label>
    <div class="seg">${kidList().map(k => `<label><input type="radio" name="forKid" value="${k.id}"><span>${k.emoji} ${k.name}</span></label>`).join('')}</div>
    <label>Occasion</label><input name="occasion" maxlength="40" placeholder="Amelia's birthday" required>
    <label>Amount</label><div class="amt-in"><span>$</span><input name="amt" inputmode="decimal" autocomplete="off" placeholder="20.00" required></div>
    <p class="form-err" role="alert"></p>
    <p class="info">It lands in a locked envelope, earns no interest, and can only be spent on a gift for that sister after you approve it.</p>
    <button class="btn primary wide" type="submit">Add gift envelope</button></form>`);
}
function addGiveSheet() {
  const kid = ui.pKid || (ui.pMoney && ui.pMoney.kid) || (kidList()[0] && kidList()[0].id);
  sheet(`<div class="sheet-h"><b>💛 Add to Give</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
    <form data-form="addGive" class="form">
    <label>Whose Give envelope?</label>
    <div class="seg">${kidList().map(k => `<label><input type="radio" name="kid" value="${k.id}" ${kid === k.id ? 'checked' : ''}><span>${k.emoji} ${k.name}</span></label>`).join('')}</div>
    <label>Amount</label><div class="amt-in"><span>$</span><input name="amt" inputmode="decimal" autocomplete="off" placeholder="50.00" required></div>
    <p class="form-err" role="alert"></p>
    <p class="info">This is family money for giving. It is <b>not</b> matched again. Kids can also move their own Spend or Save into Give, and you can match <b>their</b> part.</p>
    <button class="btn primary wide" type="submit">Add to Give</button></form>`);
}
function signInMethodsCard() {
  const ids = ui.identities || [];
  const has = n => ids.some(i => i.provider === n);
  const row = (n, label) => `<li class="kid-row"><b>${label}</b>${has(n) ? '<span class="muted">Signed in with this ✓</span>' : ''}</li>`;
  const showApple = appleOn() || has('apple');
  const link = (!has('apple') && appleOn()) ? `<button class="btn apple wide" data-act="linkApple"><span class="apple-logo" aria-hidden="true"></span>Link Apple</button>` : '';
  return `<section class="card"><div class="card-h"><b>How you sign in</b></div>
    <ul class="kid-list">${row('google', 'Google')}${showApple ? row('apple', 'Apple') : ''}</ul>${link}
    <p class="fine">Google is only used to sign you in. <a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a></p></section>`;
}
function youCard() {
  const meP = (S.parents || []).find(p => (isReal() && sess && p.id === sess.parent) || (!isReal() && ui.parent && p.id === ui.parent.id)) || (S.parents || [])[0] || {};
  if (isReal()) {
    return `<section class="card" data-tour="profile"><div class="card-h"><b>You</b></div><form data-form="profile" class="form">${parentNameFields(meP.name || '', meP.kidName || '', meP.emoji || '🙂', true)}<p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Save</button></form></section>`;
  }
  return `<section class="card" data-tour="profile"><div class="card-h"><b>You</b></div>${parentEmojiPicker(meP.emoji || '🙂', true)}<p class="fine">This picture shows up on the family picker and at the top of the parent home.</p></section>`;
}
function statementEmailCard() {
  return `<section class="card" data-tour="stmt-emails"><div class="card-h"><b>📧 Monthly statements</b></div>
    <label class="switch"><input type="checkbox" data-act="toggleStatementEmails" ${S.settings.statementEmailsOn !== false ? 'checked' : ''}><span class="knob"></span><span class="sw-l">Email monthly statements</span></label>
    <p class="muted">Sends each kid’s visual summary to all parents on the 1st of the month at 12:00 PM PT, after interest posts.</p>
    <button type="button" class="btn wide" data-act="sendStatementPreview">📧 Send preview to me</button></section>`;
}
function realSettings() {
  if (!ui.identities && !ui.identLoading) { ui.identLoading = true; loadIdentities().finally(() => { ui.identLoading = false; }); }
  const kids = kidList().map(k => `<li class="kid-row">${avatar(k)}<b>${esc(k.name)}</b><button class="link" data-act="editKidSheet" data-k="${esc(k.id)}">Edit</button></li>`).join('');
  const meP = (S.parents || []).find(p => sess && p.id === sess.parent) || {};
  const parents = (S.parents || []).map(p => `<li class="kid-row"><span class="avatar" style="--c:#1c5e66">${esc(p.emoji || '🙂')}</span><div class="who"><b>${esc(p.name)}</b><small>Kids call ${meP.id === p.id ? 'you' : 'them'} ${esc(p.kidName || String(p.name).split(' ')[0])}</small></div></li>`).join('');
  return `${X ? X.settingsCard() : ''}${parentSecurityCard()}<section class="card"><div class="card-h"><b>Kids</b><button class="pill" data-act="addKidSheet">+ Add a kid</button></div>
    <ul class="kid-list">${kids || '<li class="muted">No kids yet.</li>'}</ul><p class="fine">Edit changes a kid's name, picture, color, or PIN.</p></section>
  <section class="card" data-tour="grownups"><div class="card-h"><b>Parents</b><button class="pill" data-act="inviteSheet">+ Invite</button></div>
    <ul class="kid-list">${parents}</ul><p class="fine">Parents sign in with Google. Invite your spouse so they can sign in too.</p></section>
  ${signInMethodsCard()}
  <section class="card"><h3>⏰ Automatic money</h3><p class="muted">The bank pays allowance on ${E.DOWS[S.settings.allowanceDow]}s at ${S.settings.allowanceHour || 8}:00 and interest on the 1st, by itself. Safe to check anytime:</p><button class="btn wide" data-act="jobsDry">🧪 Check what's due (dry run)</button></section>`;
}
const themeBlockCard = () => `<section class="card">${themeBlock()}</section>`;
function themeBlock() {
  const p = themePref();
  const opt = (id, ic, label, sub) => `<button class="${p === id ? 'on' : ''}" data-act="setTheme" data-t="${id}">${ic} <b>${label}</b><div class="muted" style="margin:0">${sub}</div></button>`;
  return `<p class="l">Color theme</p><div class="theme-opts">${opt('light', '☀️', 'Light', 'Always use the sunny look')}${opt('dark', '🌙', 'Dark', 'Always use the nighttime look')}${opt('auto', '📱', 'Auto', 'Match this iPad or phone')}</div>`;
}
function kitchenRow() { return `<label class="switch kitchen-sw"><input type="checkbox" data-act="toggleKitchen" ${kitchenOn() ? 'checked' : ''}><span class="knob"></span><span class="sw-l">Kiosk mode: this iPad opens the family kiosk first</span></label><p class="fine">Made for a shared iPad on its side. Kids tap Done and say who they are, no PIN needed. A parent still approves, and adds new tasks with their PIN.</p>`; }
function deviceSettingsCard() {
  if (isReal()) {
    return `<section class="card"><div class="card-h"><b>This device</b></div>
      <p class="muted">${deviceLine()}</p>
      ${syncState === 'offline' ? '<p class="today warn-line">Offline. Changes will sync when the connection is back.</p>' : ''}
      ${E.choresOn(S) ? kitchenRow() : ''}
      <div class="actions"><button class="btn primary" data-act="refreshNow">⟳ Refresh now</button><button class="btn" data-act="useDemo">🧪 Try the demo</button></div>
      <button class="btn danger wide" data-act="forgetAsk">Forget this device</button></section>`;
  }
  return `<section class="card"><div class="card-h"><b>Demo</b></div>
    ${E.choresOn(S) ? kitchenRow() : ''}
    <p class="demo-note">Demo only — these buttons speed up time so you can try allowance and interest.</p>
    <p class="today">Pretend today: <b>${fmtDayLong(S.today)}</b></p>
    <div class="actions"><button class="btn primary" data-act="ff" data-n="week">⏩ Fast-forward 1 week</button><button class="btn primary" data-act="ff" data-n="month">⏭️ Fast-forward 1 month</button></div>
    <p class="fine">1 week pays an allowance. 1 month crosses the 1st, so interest posts and a statement appears. Try 2 weeks (tap twice) to finish a cooling-off wait.</p>
    <div class="hintbox"><b>Demo logins</b><br>Cora <code>1111</code> · Amelia <code>2222</code> · Parents <code>0000</code></div>
    <button class="btn danger wide" data-act="resetAsk">↺ Reset demo</button>
    ${dev && dev.real ? '<button class="btn wide" data-act="useReal">🏠 Back to our family bank</button>' : '<button class="btn wide" data-act="setupDevice">📱 Set up this device for real</button>'}</section>`;
}
function deviceLine() {
  const host = (() => { try { return new URL(apiBase()).host; } catch (e) { return '?'; } })();
  return `Connected to ${esc(ui.familyName || 'our family bank')} <span class="muted">(${esc(host)}${dev && dev.deviceToken ? ', kids can log in here' : ''})</span>.`;
}
const hourLabel = h => (h % 12 || 12) + ':00 ' + (h < 12 ? 'AM' : 'PM');
const pctStr = b => String(+(b / 100).toFixed(2));
const cNice = c => c < 100 ? c + '¢' : fmt(c);
const yr = monthlyBps => fmtPct(E.yearlyBps(monthlyBps));
const MO = '<b class="mo">a month</b>'; // Super interest is the one rate shown per month
const moRate = bps => `<b>${fmtPct(bps)}</b> ${MO}`;
const saveMo = (cents, monthlyBps) => E.roundDiv(cents * monthlyBps, 10000);
const spendMo = (cents, aprBps) => E.roundDiv(cents * aprBps, 120000);
/** v = { teaserOn, teaser (monthly bps), after (monthly bps), spend (yearly bps) } */
function rulesPreviewText(v) {
  const exact = bps => bps % 12 === 0 ? '' : '';
  return `On $20: Save at ${yr(v.after)} a year earns about ${cNice(saveMo(2000, v.after))} this month${v.teaserOn ? `; with Super interest (${fmtPct(v.teaser)} a month) about ${cNice(saveMo(2000, v.teaser))}` : ''}. Spend at ${fmtPct(v.spend)} a year earns about ${cNice(spendMo(2000, v.spend))}.`;
}
// ---------- parent settings (v18): grouped cards, one Edit sheet each ----------
const kline = (k, html) => `<li class="kline"><span class="kchip" style="--c:${k.color}">${k.emoji} ${esc(k.name)}</span><span class="kl-t">${html}</span></li>`;
const matchText = () => { const b = S.settings.matchBps || 0; return b === 0 ? 'No match' : b === 5000 ? '50% match' : b === 10000 ? '1:1 match' : b % 10000 === 0 ? (b / 10000) + ':1 match' : (b / 100) + '% match'; };
const tip = t => `<span class="tip"><button type="button" class="tip-b" data-act="tipToggle" aria-expanded="false" aria-label="More info">ⓘ</button><span class="tip-t" role="note">${t}</span></span>`;
const rcard = (id, ac, ic, title, head, sub, lines, example, tour, tipText) => `<section class="rc" id="rules-${id}" style="--ac:${ac}"${tour ? ` data-tour="${tour}"` : ''} data-g="${id}"><div class="rc-h"><span class="rc-ic" aria-hidden="true">${ic}</span><b>${title}${tipText ? tip(tipText) : ''}</b><button class="pill" data-act="ruleEdit" data-g="${id}" aria-label="Edit ${esc(title)}">Edit</button></div>
  <div class="rc-head">${head}</div>${sub ? `<p class="rc-sub">${sub}</p>` : ''}${lines ? `<ul class="klines">${lines}</ul>` : ''}${example ? `<p class="rc-ex">${example}</p>` : ''}</section>`;
const RULE_TABS = [['allowance', 'Allowance'], ['interest', 'Interest'], ['lockup', 'Savings'], ['giving', 'Giving'], ['features', 'Features']];
function rulesTabs() {
  const tabs = RULE_TABS.slice(); if (E.choresOn(S)) tabs.splice(4, 0, ['chores', 'Earn']);
  return `<nav class="rtabs" aria-label="Jump to a section" data-tour="rules-tabs">${tabs.map(([id, l], i) => `<button type="button" class="rtab${i === 0 ? ' on' : ''}" data-act="ruleTab" data-t="${id}"${i === 0 ? ' aria-current="true"' : ''}>${l}</button>`).join('')}</nav>`;
}
/** Family-wide by default: one allowance, one interest, one lockup, one match. Kids appear here only when "Different allowance per kid" is on. */
function rulesCards() {
  const s = S.settings, kids = kidList();
  const teaserOn = s.teaserOn !== false, per = !!s.perKidAllowance;
  const aLines = per ? kids.map(k => kline(k, `<b>${fmt(E.allowanceFor(S, k.id))}</b> a week`)).join('') : '';
  const allowance = rcard('allowance', '#1c5e66', '💵', 'Allowance', per ? `<b>Different per kid</b> · every ${E.DOWS[s.allowanceDow]}` : `<b>${fmt(s.allowanceCents)}</b> every ${E.DOWS[s.allowanceDow]}`, hourLabel(s.allowanceHour ?? 8) + ' Pacific', aLines, '', 'rules-allow', `Paid automatically each week. Each kid chooses how to split it between Spend and Save, and can move money to Give any time.${per ? '' : ' Turn on “Different allowance per kid” in Edit to give kids their own amounts.'}`);
  const interest = rcard('interest', 'var(--save)', '🌱', 'Interest', `Save <b>${yr(s.saveAfterBps)}</b> · Spend <b>${fmtPct(s.spendAprBps)}</b> <span class="u">a year</span>`, teaserOn ? `⭐ Super interest ${moRate(s.saveTeaserBps)} until ${fmt(s.teaserCapCents)} earned` : 'Super interest off', '', '', 'rules-interest', 'Same for every kid. Paid on the 1st of each month. Super interest is a higher monthly Save rate that ends once a kid has earned the limit in Save interest; then the regular rate applies. Changing a rate only affects future interest.');
  const lockOn = s.lockupOn !== false && s.coolingDays > 0;
  const lockup = rcard('lockup', 'var(--spend)', '⏳', 'Savings lockup', lockOn ? `Waits <b>${plural(s.coolingDays, 'day')}</b> to leave Save` : '<b>Off</b>', lockOn ? (s.giveFromSaveExempt !== false ? 'Giving from Save skips the wait' : 'Giving from Save waits too') : '', '', '', 'rules-lockup', 'Same for every kid. After the wait, the kid chooses to move the money or cancel and keep it in Save. Spend → Save is always instant.');
  const hidden = (s.hiddenCharities || []).length, total = (S.charities || []).length;
  const giving = rcard('giving', '#d9a53a', '💛', 'Giving', s.giveOn === false ? '<b>Give jar is off</b>' : `<b>${matchText()}</b>${s.matchBps ? (s.matchCapCents ? ' · up to ' + fmt(s.matchCapCents) + ' a month' : '') : ''}`, s.giveOn === false ? '' : `${total - hidden} of ${total} places shown`, '', '', 'rules-give', 'Same match for every kid. It applies to money a kid moves into Give from Spend or Save. Gifts wait on your Home screen under “Ready to donate”; you pay the charity yourself.');
  const tp = Number.isInteger(s.teamBonusPct) ? s.teamBonusPct : 50, def = Number.isInteger(s.choreDefaultCents) ? s.choreDefaultCents : 25;
  const chores = rcard('chores', '#1c5e66', '🧹', 'Earn', `New tasks pay <b>${fmt(def)}</b>`, 'Kids tap Done, you approve', '', '', 'rules-chores', 'Nothing is paid until a parent approves it.');
  const stars = rcard('stars', '#c9a227', '⭐', 'Stars', `Up to <b>${E.starPaidCap(S)} paid ${E.starPaidCap(S) === 1 ? 'star' : 'stars'}</b> a week`, `${fmt(E.starUnitCents(S))} per star · up to ${fmt(E.starWeekMaxCents(S))}/wk · stars ${S.settings.kioskShowStars === false ? 'hidden on' : 'shown on'} the kiosk`, '', '', 'rules-stars', starRuleText() + ' Star dollars are paid into Spend on allowance day.');
  const featRow = (key, ic, name, desc, on) => `<div class="feat-row"><div class="feat-t"><b>${ic} ${name}</b>${tip(desc)}</div><label class="switch"><input type="checkbox" data-act="featureToggle" data-k="${key}" ${on ? 'checked' : ''} aria-label="${name}"><span class="knob"></span><span class="sw-l">${on ? 'On' : 'Off'}</span></label></div>`;
  const features = `<section class="rc" id="rules-features" style="--ac:#6c5ce7" data-tour="rules-features" data-g="features"><div class="rc-h"><span class="rc-ic" aria-hidden="true">🧩</span><b>Features${tip('Turn on what your family wants. Nothing is deleted when something is off, and turning it back on brings everything back.')}</b></div>
    ${featRow('kidPhotosOn', '📷', 'Goal photos', 'Kids can add a photo to a savings goal. You can always add one yourself.', S.settings.kidPhotosOn !== false)}${featRow('choresOn', '🧹', 'Earn', 'Tasks kids can do to earn money, plus the family board and shared iPad mode.', E.choresOn(S))}${featRow('giftsOn', '🎁', 'Sister gifts', 'Gift envelopes and sending money to a sister.', E.giftsOn(S))}</section>`;
  return allowance + interest + lockup + giving + (E.choresOn(S) ? chores : '') + stars + features;
}
// ----- compact controls for the Edit sheets (v18). A hidden input holds each value, so forms still read with FormData. -----
const fld = (label, hint, ctl, wide) => `<div class="fld${wide ? ' wide' : ''}"><label><b>${label}${hint ? tip(hint) : ''}</b></label><div class="fld-c">${ctl}</div></div>`;
const swf = (name, on, label) => `<label class="switch"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span class="knob"></span><span class="sw-l">${label === 'On' ? (on ? 'On' : 'Off') : label}</span></label>`;
/** Stepper: kind 'money' (value in cents) or 'num' (whole number). Tap the value to type an exact amount. */
function stepper(name, label, val, o) {
  const attrs = `data-kind="${o.kind || 'money'}" data-step="${o.step}" data-min="${o.min}" data-max="${o.max}"${o.zero ? ` data-zero="${esc(o.zero)}"` : ''}${o.unit ? ` data-unit="${esc(o.unit)}"` : ''}${o.optional ? ` data-optional="1" data-family="${o.family}"` : ''} data-label="${esc(label)}"`;
  const presets = (o.presets || []).map(v => `<button type="button" class="chip-btn" data-act="stpSet" data-v="${v}">${v}</button>`).join('');
  return `<div class="stp-wrap"><div class="stp" ${attrs} data-val="${val === null || val === undefined ? '' : val}"><button type="button" class="stp-b" data-act="stpDec" aria-label="Decrease ${esc(label)}">−</button><button type="button" class="stp-v" data-act="stpEdit" aria-label="${esc(label)}, tap to type an exact amount"></button><button type="button" class="stp-b" data-act="stpInc" aria-label="Increase ${esc(label)}">+</button><input type="hidden" name="${name}" value=""></div>${presets ? `<div class="stp-presets">${presets}</div>` : ''}${o.optional ? '<button type="button" class="link stp-clear" data-act="stpClear">Use the family amount</button>' : ''}</div>`;
}
const moneyStep = (name, label, cents, o) => stepper(name, label, cents, { kind: 'money', ...o });
/** Yearly-rate slider with labeled stops, a big value, fine ±1 buttons. Value is a yearly percent (string). */
function rateCtl(name, label, pct, o) {
  const max = Math.max(o.max, Math.ceil(pct)), stops = o.stops, unit = o.unit || 'a year';
  return `<div class="rate" data-max="${max}" data-label="${esc(label)}" data-unit="${unit}"><div class="rate-top"><b class="rate-v" aria-live="polite"></b><span class="rate-unit${unit === 'a month' ? ' mo' : ''}">${unit}</span><span class="rate-fine"><button type="button" class="stp-b" data-act="rateStep" data-d="-1" aria-label="Lower ${esc(label)} by 1%">−</button><button type="button" class="stp-b" data-act="rateStep" data-d="1" aria-label="Raise ${esc(label)} by 1%">+</button></span></div>
    <input type="range" class="rate-rng" min="0" max="${max}" step="1" value="${Math.round(pct)}" aria-label="${esc(label)}, percent ${unit}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.round(pct)}">
    <div class="rate-stops">${stops.map(v => `<button type="button" data-act="rateStop" data-v="${v}">${v}%</button>`).join('')}</div><input type="hidden" name="${name}" value="${pctStr(Math.round(pct * 100))}"></div>`;
}
/** A compact segmented row (radio buttons under the hood). */
const segc = (name, opts, cur, cls) => `<div class="seg-c ${cls || ''}" role="radiogroup">${opts.map(([v, l, aria]) => `<label><input type="radio" name="${name}" value="${v}" ${String(v) === String(cur) ? 'checked' : ''}><span${aria ? ` aria-label="${esc(aria)}"` : ''}>${l}</span></label>`).join('')}</div>`;
const rateOf = (el, sel) => el.querySelector(sel);
function stpFmt(root, cents) { return root.dataset.kind === 'money' ? fmt(cents) : cents + ' ' + (root.dataset.unit || ''); }
function stpPaint(root) {
  const v = root.dataset.val, hid = root.querySelector('input[type=hidden]'), btn = root.querySelector('.stp-v');
  const optional = root.dataset.optional === '1', unset = v === '';
  const n = unset ? null : +v;
  hid.value = unset ? '' : (root.dataset.kind === 'money' ? (n / 100).toFixed(2) : String(n));
  btn.textContent = unset ? 'Family ' + fmt(+root.dataset.family) : (n === 0 && root.dataset.zero) ? root.dataset.zero : stpFmt(root, n);
  btn.classList.toggle('unset', unset);
  root.setAttribute('role', 'group'); btn.setAttribute('aria-valuenow', unset ? root.dataset.family : n);
  const wrap = root.closest('.stp-wrap'), clr = wrap && wrap.querySelector('.stp-clear'); if (clr) clr.hidden = unset;
  if (wrap) wrap.querySelectorAll('.stp-presets .chip-btn').forEach(b => b.classList.toggle('on', !unset && +b.dataset.v === n));
  root.querySelector('[data-act=stpDec]').disabled = !unset && n <= +root.dataset.min && !optional;
  root.querySelector('[data-act=stpInc]').disabled = !unset && n >= +root.dataset.max;
}
function stpSet(root, n) {
  if (n === null) root.dataset.val = '';
  else root.dataset.val = String(Math.max(+root.dataset.min, Math.min(+root.dataset.max, Math.round(n))));
  stpPaint(root); const f = root.closest('form'); if (f) f.dispatchEvent(new Event('input', { bubbles: true }));
}
const stpRoot = el => el.closest('.stp') || el.closest('.stp-wrap').querySelector('.stp');
function ratePaint(root, pct) {
  const max = +root.dataset.max; pct = Math.max(0, Math.min(max, Math.round(pct * 100) / 100));
  const hid = root.querySelector('input[type=hidden]'); hid.value = String(+pct.toFixed(2));
  root.querySelector('.rate-v').textContent = String(+pct.toFixed(2)) + '%';
  const r = root.querySelector('.rate-rng'); r.value = Math.round(pct); r.setAttribute('aria-valuenow', pct);
  root.querySelectorAll('.rate-stops button').forEach(b => b.classList.toggle('on', +b.dataset.v === pct));
  r.style.setProperty('--fill', (max ? 100 * Math.round(pct) / max : 0) + '%');
  const f = root.closest('form'); if (f) f.dispatchEvent(new Event('input', { bubbles: true }));
}
function initControls(scope) {
  (scope || document).querySelectorAll('.stp').forEach(stpPaint);
  (scope || document).querySelectorAll('.rate').forEach(r => { const hid = r.querySelector('input[type=hidden]'); ratePaint(r, +hid.value); });
}
/** Plain sentence about the match for the parent's Money rules, e.g. "You add $2 for every $1 Cora gives (up to $20 a month)". */
function matchRuleLine(bps, cap) {
  if (!bps) return 'You are not matching donations right now.';
  const per = fmt(Math.round(bps / 100)).replace('.00', ''), ex = Math.round(500 * bps / 10000);
  return 'You add ' + per + ' for every $1 a kid gives' + (cap ? ' (up to ' + fmt(cap).replace('.00', '') + ' a month each)' : '') + '. A kid gives $5, you add ' + fmt(cap ? Math.min(ex, cap) : ex).replace('.00', '') + '.';
}
function matchPreview(f) {
  const p = f.querySelector('[data-matchprev]'); if (!p) return;
  const v = (f.querySelector('input[name=match]:checked') || {}).value;
  const cw = f.querySelector('.match-custom'); if (cw) cw.hidden = v !== 'custom';
  const bps = v === 'custom' ? Math.round((+((f.querySelector('input[name=mcustom]') || {}).value) || 0)) * 100 : +v;
  const raw = String((f.querySelector('input[name=mcap]') || {}).value || '').trim();
  p.textContent = matchRuleLine(bps || 0, raw === '' ? 0 : (E.parseCents(raw) || 0));
}
function ruleSheet(g) {
  const s = S.settings, kids = kidList();
  let title, body;
  if (g === 'allowance') {
    title = '💵 Allowance';
    const per = !!s.perKidAllowance;
    body = fld('Amount a week', 'Paid automatically every week to every kid. Each kid chooses their own Spend / Save split.', moneyStep('allow', 'Weekly allowance', s.allowanceCents, { step: 100, min: 0, max: 50000 }))
      + fld('Day', '', segc('dow', E.DOWS.map((d, i) => [i, d[0], d]), s.allowanceDow, 'days'), true)
      + fld('Time', 'Pacific Time', `<select name="hour" class="sel-compact" aria-label="Time of day">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${(s.allowanceHour ?? 8) === h ? 'selected' : ''}>${hourLabel(h)}</option>`).join('')}</select>`)
      + fld('Different allowance per kid', 'Off means everyone gets the amount above. Turn on to set each kid’s own amount.', swf('perKid', per, 'On'))
      + `<div class="perkid-list"${per ? '' : ' hidden'}>` + kids.map(k => { const own = (s.kidAllowance || {})[k.id]; return fld(`${k.emoji} ${esc(k.name)}`, '', moneyStep('ka_' + k.id, esc(k.name) + "'s allowance", Number.isInteger(own) ? own : s.allowanceCents, { step: 100, min: 0, max: 50000 })); }).join('') + '</div>';
  } else if (g === 'interest') {
    title = '🌱 Interest';
    body = fld('Save interest', 'A yearly rate, paid monthly. Same for every kid.', rateCtl('after', 'Save interest', E.yearlyBps(s.saveAfterBps) / 100, { max: 60, stops: [0, 2, 5, 10, 12, 24, 60] }), true)
      + fld('Spend interest', 'A yearly rate, paid monthly.', rateCtl('spend', 'Spend interest', s.spendAprBps / 100, { max: 30, stops: [0, 1, 2, 5, 10, 20, 30] }), true)
      + `<h4 class="sh-sub">⭐ Super interest</h4>` + fld('Super interest', 'A higher Save rate to get kids started.', swf('teaserOn', s.teaserOn !== false, 'On'))
      + fld('Super rate', 'A monthly rate (not yearly), used until the limit below.', rateCtl('teaser', 'Super interest rate', s.saveTeaserBps / 100, { max: 10, stops: [0, 1, 2, 3, 5, 10], unit: 'a month' }), true)
      + fld('Limit', 'Total Save interest a kid earns at the super rate. Then the regular rate.', moneyStep('cap', 'Super interest limit', s.teaserCapCents, { step: 5000, min: 0, max: 10000000 }));
  } else if (g === 'lockup') {
    title = '⏳ Savings lockup';
    body = fld('Lockup', 'Money leaving Save for Spend has to wait, then the kid decides. Same for every kid.', swf('lockupOn', s.lockupOn !== false, 'On'))
      + fld('Days', '0 to 90 days. A kid can cancel a wait and keep the money in Save.', stepper('cool', 'Lockup days', s.coolingDays, { kind: 'num', step: 1, min: 0, max: 90, unit: 'days', presets: [7, 14, 30] }))
      + fld('Giving skips the wait', 'Kids can give from Save with no wait.', swf('exempt', s.giveFromSaveExempt !== false, 'On'));
  } else if (g === 'giving') {
    title = '💛 Giving';
    const chRows = (S.charities || []).map(c => `<label class="check"><input type="checkbox" name="ch_${esc(c.id)}" ${(s.hiddenCharities || []).includes(c.id) ? '' : 'checked'}> ${c.emoji} ${esc(c.name)}</label>`).join('');
    body = fld('Give jar', 'Turn it off to hide giving from kids.', swf('giveOn', s.giveOn !== false, 'On'))
      + fld('Match', 'What you add when a kid gives their own money. Same for every kid.', segc('match', [[0, 'Off'], [5000, '50%'], [10000, '1:1'], [20000, '2:1'], [30000, '3:1'], ['custom', 'Custom']], [0, 5000, 10000, 20000, 30000].includes(s.matchBps) ? s.matchBps : 'custom'), true)
      + `<div class="match-custom"${[0, 5000, 10000, 20000, 30000].includes(s.matchBps) ? ' hidden' : ''}>` + fld('Custom match', '0% to 500%, in steps of 25%.', stepper('mcustom', 'Custom match percent', Math.round((s.matchBps || 10000) / 100), { kind: 'num', step: 25, min: 0, max: 500, unit: '%' })) + '</div>'
      + fld('Monthly limit', 'The most you add per kid each month.', moneyStep('mcap', 'Match limit per month', s.matchCapCents || 0, { step: 500, min: 0, max: 1000000, zero: 'No cap' }))
      + `<p class="info match-preview" data-matchprev aria-live="polite">${esc(matchRuleLine(s.matchBps || 0, s.matchCapCents || 0))}</p>`
      + `<h4 class="sh-sub">Places kids can give${tip('Uncheck one to hide it from kids. Add your own under “Places to give”.')}</h4><div class="check-list">${chRows}</div>`;
  } else if (g === 'stars') {
    title = '⭐ Stars';
    const cap = E.starPaidCap(S), unit = E.starUnitCents(S), units = [...new Set([25, 50, 75, 100, 150, 200, unit])].sort((a, b) => a - b);
    body = fld('Paid stars a week', 'How many stars a week can earn money, for each kid. Paid into Spend on allowance day.', `<div class="chips star-cap-chips" role="radiogroup" aria-label="Paid stars a week">${Array.from({ length: 10 }, (_, i) => i + 1).map(v => `<label class="chip-btn"><input type="radio" name="starWeekCap" value="${v}" ${cap === v ? 'checked' : ''}> ${v}</label>`).join('')}</div>`, true)
      + fld('Amount per star', 'What each paid star is worth.', `<div class="chips star-unit-chips" role="radiogroup" aria-label="Amount per star">${units.map(v => `<label class="chip-btn"><input type="radio" name="starUnit" value="${v}" ${unit === v ? 'checked' : ''}> ${fmt(v)}</label>`).join('')}</div>`, true)
      + `<p class="info star-rule-preview" data-starprev aria-live="polite">${esc(starRuleText(cap, unit))}</p>`
      + fld('Show stars on kiosk', 'Kids see their stars for the week at the top of the family kiosk. Turn this off to hide them. Parents can still give a star from the kiosk with their PIN.', swf('kioskShowStars', S.settings.kioskShowStars !== false, 'On'), true);
  } else {
    title = '🧹 Earn';
    const tp = Number.isInteger(s.teamBonusPct) ? s.teamBonusPct : 50, def = Number.isInteger(s.choreDefaultCents) ? s.choreDefaultCents : 25;
    body = fld('Default payout', 'What a new task pays unless you type another amount. Steps of 25¢.', moneyStep('choreAmt', 'Default task payout', def, { step: 25, min: 25, max: 50000 }))
      + fld('“We both did it” bonus', 'When kids do a task together, the payout splits evenly with this extra bonus (not advertised to kids).', stepper('teamBonus', 'We both did it bonus', s.teamBonusOn === false ? 0 : tp, { kind: 'num', step: 25, min: 0, max: 100, unit: '%', zero: 'No bonus', presets: [0, 25, 50, 100] }))
;
  }
  sheet(`<div class="sheet-h"><b>${title}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><form data-form="ruleGroup" class="form rules-form sheet-form"><input type="hidden" name="g" value="${g}">${body}<p class="form-err" role="alert"></p><div class="actions"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-act="closeSheet">Cancel</button></div></form>`);
  initControls($('#sheet-root'));
}
function readRules(fd) {
  const g = fd.get('g');
  const num = (n, f, label) => { const v = f(String(fd.get(n) || '').trim()); if (v === null) throw new Error('Check “' + label + '” — use a plain number like 5 or 0.8'); return v; };
  if (g === 'allowance') {
    const out = { allowanceCents: num('allow', E.parseCents, 'Weekly amount'), allowanceDow: +fd.get('dow'), allowanceHour: +fd.get('hour'), perKidAllowance: fd.get('perKid') === 'on' };
    if (out.perKidAllowance) {
      const kidAllowance = {};
      for (const k of kidList()) { const c = E.parseCents(String(fd.get('ka_' + k.id) || '').trim()); if (c === null) throw new Error('Check ' + k.name + '’s allowance.'); kidAllowance[k.id] = c; }
      out.kidAllowance = kidAllowance;
    }
    return out;
  }
  if (g === 'interest') return { spendAprBps: num('spend', E.parseBps, 'Spend interest'), saveAfterBps: E.monthlyBpsFromYearly(num('after', E.parseBps, 'Save interest')), saveTeaserBps: num('teaser', E.parseBps, 'Super rate'), teaserCapCents: num('cap', E.parseCents, 'Ends after'), teaserOn: fd.get('teaserOn') === 'on' };
  if (g === 'lockup') {
    const cool = parseInt(String(fd.get('cool') || ''), 10);
    if (!Number.isInteger(cool) || cool < 0 || cool > 90) throw new Error('Lockup days: a number from 0 to 90.');
    return { lockupOn: fd.get('lockupOn') === 'on', coolingDays: cool, giveFromSaveExempt: fd.get('exempt') === 'on' };
  }
  if (g === 'giving') {
    const mcapRaw = String(fd.get('mcap') || '').trim(); const mcap = mcapRaw === '' ? 0 : E.parseCents(mcapRaw);
    if (mcap === null) throw new Error('Match limit should be like 20 or 0');
    return { giveOn: fd.get('giveOn') === 'on', matchBps: fd.get('match') === 'custom' ? Math.max(0, Math.min(500, Math.round((+fd.get('mcustom') || 0) / 25) * 25)) * 100 : +fd.get('match'), matchCapCents: mcap, hiddenCharities: (S.charities || []).filter(c => fd.get('ch_' + c.id) !== 'on').map(c => c.id) };
  }
  if (g === 'chores') {
    const def = E.parseCents(String(fd.get('choreAmt') || '').trim());
    if (def === null || def <= 0) throw new Error('Default payout should be more than $0, like 1 or 0.50');
    const out = { choreDefaultCents: def };
    if (fd.get('teamBonus') !== null) { const pct = parseInt(String(fd.get('teamBonus')), 10); if (!Number.isInteger(pct) || pct < 0 || pct > 100) throw new Error('Bonus: 0% to 100%.'); out.teamBonusPct = pct; out.teamBonusOn = pct > 0; }
    return out;
  }
  if (g === 'stars') {
    const cap = parseInt(String(fd.get('starWeekCap') || ''), 10), unit = parseInt(String(fd.get('starUnit') || ''), 10);
    if (!Number.isInteger(cap) || cap < 1 || cap > 10) throw new Error('Pick 1 to 10 paid stars a week.');
    if (!Number.isInteger(unit) || unit < 25 || unit > 500) throw new Error('Pick an amount per star.');
    return { starWeekCap: cap, starUnitCents: unit, kioskShowStars: fd.get('kioskShowStars') === 'on' };
  }
  throw new Error('Pick something to edit.');
}
function updateRulesPreview(rf) {
  try {
    const fd = new FormData(rf), pv = document.getElementById('rules-preview'); if (!pv) return;
    const sp = E.parseBps(String(fd.get('spend') || '')), af = E.parseBps(String(fd.get('after') || '')), te = E.parseBps(String(fd.get('teaser') || ''));
    if (sp !== null && af !== null && te !== null) pv.textContent = rulesPreviewText({ teaserOn: fd.get('teaserOn') === 'on', teaser: te, after: E.monthlyBpsFromYearly(af), spend: sp });
  } catch (x) {}
}
function pSettings() {
  const s = S.settings;
  const devices = canPairQr() ? `<section class="card" data-tour="devices"><div class="card-h"><b>Kid devices</b></div>
    <p class="muted">Show a QR code that a kid's phone or iPad can scan. After that, kids log in there with their PIN. The code works for 5 minutes and only once.</p>
    <button class="btn primary wide" data-act="addDevice">📱 Set up a kid's device</button></section>` : '';
  const places = `<section class="card places" data-tour="charities"><div class="card-h"><b>💛 Places to give</b><button class="pill" data-act="editCharity">+ Add</button></div>
    <p class="muted">Kids see a short description and what a gift can do. Official sites are linked for parents. Choose which ones kids can see under Giving above.</p>
    <ul class="charity-admin">${(S.charities || []).map(c => { const ch = E.enrichCharity(c) || c; return `<li class="env-card"><div class="m-top"><b>${ch.emoji} ${esc(ch.name)}</b><span><button class="link" data-act="editCharity" data-id="${esc(ch.id)}">Edit</button> <button class="link" data-act="delCharity" data-id="${esc(ch.id)}">Remove</button></span></div><small>${ch.cause ? esc(ch.cause) + ' · ' : ''}${esc(ch.blurb)}${ch.url ? ` · <a href="${esc(ch.url)}" target="_blank" rel="noopener">${esc((() => { try { return new URL(ch.url).host.replace(/^www\./,''); } catch (e) { return 'Official site'; } })())}</a>` : ''}</small></li>`; }).join('')}</ul>
  </section>`;
  return `<div class="rules-block">${rulesTabs()}<section class="set-intro"><h2 class="h2 first">Money rules${tip('The same for every kid. Tap Edit on a card to change it. Changes apply going forward and never rewrite history.')}</h2></section>
  <div class="rc-grid" data-tour="rules">${rulesCards()}</div></div>
  ${places}
  <h2 class="h2">Family &amp; devices</h2>
  <div class="set-stack">${youCard()}${devices}${statementEmailCard()}${isReal() ? realSettings() : ''}${deviceSettingsCard()}</div>
  <h2 class="h2">Look &amp; help</h2>
  <div class="set-stack">${themeBlockCard()}${tourCard()}
  <details class="card how-rules"><summary><b>How the rules work</b></summary><ul class="rules"><li>Interest posts on the <b>1st of each month</b>, on each bucket's balance at that moment, rounded to the nearest cent.</li><li>Save and Spend rates are a percent <b>a year</b>; the bank pays one twelfth of it each month. Super interest is the exception: a percent <b>a month</b>.</li><li>Spend: <b>${fmtPct(s.spendAprBps)} a year</b>. $20 earns about ${cNice(spendMo(2000, s.spendAprBps))} this month.</li><li>Save: ${moRate(s.saveTeaserBps)} (super interest) until a kid's lifetime Save interest reaches ${fmt(s.teaserCapCents)}; then <b>${yr(s.saveAfterBps)} a year</b>. $20 earns about ${cNice(saveMo(2000, s.saveAfterBps))} this month at the regular rate. The month that crosses the line is still paid at the super rate.</li><li>Save → Spend takes ${s.coolingDays} days; the kid confirms or cancels. Spend → Save is instant. Spend or Save → Give is instant after a confirm, and kids can also give straight from Spend or Save with no 14-day wait; Give earns no interest.</li><li>Taking cash out of Spend is a withdrawal: the money leaves Spend right away and a parent hands over the cash. Save and lockups are not touched.</li>${E.giftsOn(S) ? '<li>Gift envelopes are locked, earn no interest, and are hidden from the sister the gift is for.</li>' : ''}<li>Charity match applies only to money the kid moved into Give from Spend or Save, not to family money you already put in Give. Match comes from you, not the kid's balance.</li><li>Changing a rate affects future interest and future matches only.</li></ul></details>
  <p class="legal-links in-set"><a href="privacy.html">Privacy</a><span aria-hidden="true">·</span><a href="terms.html">Terms</a><span aria-hidden="true">·</span><span>Centsible Kids v${APP_VERSION}</span></p></div>`;
}

// ---------- tooltips + sticky Money-rules tabs ----------
function tipFit(t) {
  const tt = t.querySelector('.tip-t'); if (!tt) return;
  tt.style.left = '0px'; tt.style.right = 'auto';
  const r = tt.getBoundingClientRect(), vw = document.documentElement.clientWidth;
  if (r.right > vw - 10) tt.style.left = (-(r.right - (vw - 10))) + 'px';
  if (r.left < 10) tt.style.left = (parseFloat(tt.style.left) + (10 - r.left)) + 'px';
}
document.addEventListener('click', e => { if (!(e.target.closest && e.target.closest('.tip'))) document.querySelectorAll('.tip.open').forEach(x => { x.classList.remove('open'); const b = x.querySelector('.tip-b'); if (b) b.setAttribute('aria-expanded', 'false'); }); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.tip.open').forEach(x => x.classList.remove('open')); });
document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('.tip'); if (t && matchMedia('(hover:hover)').matches) tipFit(t); });
let ruleObs = null, ruleTabHold = 0;
function setRuleTab(id) {
  document.querySelectorAll('.rtab').forEach(b => { const on = b.dataset.t === id; b.classList.toggle('on', on); if (on) { b.setAttribute('aria-current', 'true'); const bar = b.parentElement; if (bar && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: b.offsetLeft - 16, behavior: 'smooth' }); } else b.removeAttribute('aria-current'); });
}
function initRuleTabs() {
  if (ruleObs) { ruleObs.disconnect(); ruleObs = null; }
  const secs = document.querySelectorAll('.rc[data-g]'); if (!secs.length || !document.querySelector('.rtabs') || typeof IntersectionObserver === 'undefined') return;
  const live = new Set();
  ruleObs = new IntersectionObserver(entries => {
    entries.forEach(x => { if (x.isIntersecting) live.add(x.target); else live.delete(x.target); });
    if (Date.now() < ruleTabHold || !live.size) return;
    const order = [...document.querySelectorAll('.rc[data-g]')];
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6;
    const cur = atEnd ? order[order.length - 1] : order.find(x => live.has(x));
    if (cur) setRuleTab(cur.dataset.g);
  }, { rootMargin: '-64px 0px -62% 0px', threshold: 0 });
  secs.forEach(x => ruleObs.observe(x));
}

// ---------- sheets ----------
function sheet(html) { if (ui.tour) { ui.tour = null; try { tourListen(false); } catch (e) {} $('#tour-root').innerHTML = ''; } $('#sheet-root').innerHTML = `<div class="sheet-back" data-act="closeSheetBack"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`; const i = $('#sheet-root input:not([type=radio])'); if (i && matchMedia('(pointer:fine)').matches) i.focus(); }
const closeSheet = () => { if (ui.kioskParent || ui.kp) kioskDrop(); $('#sheet-root').innerHTML = ''; if (ui.dirty) { ui.dirty = false; setTimeout(render, 0); } setTimeout(maybeAutoTour, 700); };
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
  for (const e of ev.filter(e => e.kind === 'teaserEnded')) out.push(`<li>${SUMMARY_NAME(e.kid)}'s Save interest reached ${fmt(S.settings.teaserCapCents)} — Save now earns ${yr(S.settings.saveAfterBps)} a year.</li>`);
  return out.join('');
}
function deviceMenu() {
  sheet(`<div class="sheet-h"><b>📱 This device</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
  <p>${deviceLine()}</p>
  ${syncState === 'offline' ? '<p class="today warn-line">Offline. Changes will sync when the connection is back.</p>' : ''}
  <div class="actions"><button class="btn primary" data-act="refreshNow">⟳ Refresh now</button><button class="btn" data-act="useDemo">🧪 Try the demo</button></div>
  <button class="btn danger wide" data-act="forgetAsk">Forget this device</button>`);
}
function settingsMenu() {
  if (ui.screen === 'parent') { closeSheet(); ui.ptab = 'settings'; scrollTo(0, 0); if (isReal()) refresh(); return; }
  const theme = themeBlock();
  if (isReal()) {
    const st = ({ ok: 'Synced', syncing: 'Syncing…', offline: 'Can’t reach the bank — will retry' })[syncState] || syncState;
    sheet(`<div class="sheet-h"><b>⚙️ Settings</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
      ${theme}
      <p class="muted">${deviceLine()}</p>
      <p class="today">Status: <b>${esc(st)}</b></p>
      <div class="actions"><button class="btn primary" data-act="refreshNow">⟳ Refresh now</button><button class="btn" data-act="useDemo">🧪 Try the demo</button></div>
      <button class="btn danger wide" data-act="forgetAsk">Forget this device</button>`);
    return true;
  }
  sheet(`<div class="sheet-h"><b>⚙️ Settings</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
      ${theme}
  <p class="demo-note">Demo only — these buttons speed up time so you can try allowance and interest.</p>
  <p class="today">Pretend today: <b>${fmtDayLong(S.today)}</b></p>
  <div class="actions"><button class="btn primary" data-act="ff" data-n="week">⏩ Fast-forward 1 week</button><button class="btn primary" data-act="ff" data-n="month">⏭️ Fast-forward 1 month</button></div>
  <p class="fine">1 week pays an allowance. 1 month crosses the 1st, so interest posts and a statement appears. Try 2 weeks (tap twice) to finish a cooling-off wait.</p>
  <div class="hintbox"><b>Demo logins</b><br>Cora <code>1111</code> · Amelia <code>2222</code> · Parents <code>0000</code></div>
  <button class="btn danger wide" data-act="resetAsk">↺ Reset demo</button>
  ${dev && dev.real ? '<button class="btn wide" data-act="useReal">🏠 Back to our family bank</button>' : '<button class="btn wide" data-act="setupDevice">📱 Set up this device for real</button>'}`);
  return true;
}

// ---------- talking to the bank (real mode) ----------
let syncState = 'ok';
let apiFeatures = {};
const canGiveFromSave = () => !isReal() || !!(apiFeatures && apiFeatures.giveFromSave);
const canPairQr = () => true;
const pairLink = token => appUrl() + '?pair=' + encodeURIComponent(token);
const fmtShort = c => String(c || '').replace(/\D/g, '').replace(/(\d{4})(\d{4})/, '$1 $2');
async function loadFeatures() {
  if (dev && dev.mode === 'demo') return;
  const url = apiBase() + '/health';
  try {
    const r = await fetch(url, { cache: 'no-store' });
    const j = await r.json();
    apiFeatures = (j && j.features) || {};
  } catch (e) {}
}
function demoCreatePair() {
  const bytes = (crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(16)) : [0]);
  const token = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('') || Date.now().toString(16);
  const short = String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
  return { token, short, expiresIn: 300 };
}

function setSync(st) {
  syncState = st;
  const fail = isReal() && st === 'offline';
  const gear = document.getElementById('gear');
  if (gear) { gear.classList.toggle('warn', fail); gear.setAttribute('aria-label', fail ? 'Settings — can’t sync' : 'Settings'); }
  const err = document.getElementById('sync-err');
  if (err) { err.hidden = !fail; err.textContent = fail ? 'Offline · changes will sync' : ''; }
}
const newReqId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
async function apiCall(action, extra = {}) {
  let res;
  try {
    // text/plain keeps this a "simple" request (no CORS preflight); the API parses it as JSON.
    res = await fetch(apiBase() + '/api', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...extra }), cache: 'no-store' });
  } catch (e) { const er = new Error('Can’t reach the bank right now. Check the Wi-Fi and try again.'); er.code = 'offline'; throw er; }
  let j; try { j = await res.json(); } catch (e) { const er = new Error('The bank sent back something odd. Try again in a moment.'); er.code = 'badresponse'; throw er; }
  if (!j.ok) { const eo = j.error && typeof j.error === 'object' ? j.error : { code: j.error, message: j.message }; const er = new Error(eo.message || 'Something went wrong.'); er.code = eo.code || 'error'; throw er; }
  return j;
}
const api = (action, extra = {}) => apiCall(action, { token: sess && sess.token, ...extra });
// Demo mode runs the same actions against the local pretend bank.
const DEMO = {
  withdrawCash: a => E.withdrawCash(S, { kid: ui.kid, ...a }), withdrawBuy: a => E.withdrawBuy(S, { kid: ui.kid, ...a }), styleGoal: a => E.styleGoal(S, a), setGoalPhoto: () => ({}), removeGoalPhoto: () => ({}), moveMoney: a => (a.from === 'spend' && a.to === 'save' ? E.spendToSave(S, { kid: a.kid, cents: a.cents }) : a.from === 'save' && a.to === 'spend' ? E.requestMove(S, { kid: a.kid, cents: a.cents }) : E.moveToGive(S, { kid: a.kid, fromBucket: a.from, cents: a.cents })), cancelDonate: a => E.cancelDonate(S, a.id, ui.kid, (S.kids[ui.kid] || {}).name || 'kid'), markBought: a => E.markBought(S, a.id, ui.parent ? ui.parent.name : 'Parent'), requestSpend: a => E.withdrawCash(S, { kid: ui.kid, ...a }), handOver: a => E.handOver(S, a.id, ui.parent.name), undoWithdrawal: a => E.undoWithdrawal(S, a.id, ui.parent.name, a.note), requestMove: a => E.requestMove(S, { kid: ui.kid, ...a }),
  confirmMove: a => E.confirmMove(S, a.id), cancelMove: a => E.cancelMove(S, a.id), spendToSave: a => E.spendToSave(S, { kid: ui.kid, ...a }),
  addGoal: a => E.addGoal(S, { kid: ui.kid, ...a }), removeGoal: a => E.removeGoal(S, a.id), editGoal: a => E.editGoal(S, a), reorderGoals: a => E.reorderGoals(S, a.kid || ui.kid, a.ids), setSplit: a => E.setSplit(S, ui.kid, a.pct),
  siblingSend: a => E.siblingSend(S, { from: ui.kid, ...a }), requestSibling: a => E.requestSibling(S, { from: ui.kid, ...a }), decideSibling: a => E.decideSibling(S, a.id, a.accept),
  moveToGive: a => E.moveToGive(S, { kid: ui.kid, ...a }), requestGiftSpend: a => E.requestGiftSpend(S, { kid: ui.kid, ...a }), requestDonate: a => E.requestDonate(S, { kid: ui.kid, ...a }),
  deposit: a => E.deposit(S, { ...a, note: a.memo, by: ui.parent.name }), withdraw: a => E.withdraw(S, { ...a, note: a.memo, by: ui.parent.name }),
  decideRequest: a => E.decideRequest(S, a.id, a.approve, ui.parent.name, a.note), decideDonate: a => E.decideDonate(S, a.id, a.donate, ui.parent.name),
  addGiftEnvelope: a => E.addGiftEnvelope(S, { ...a, by: ui.parent.name }), addToGive: a => E.addToGive(S, { ...a, by: ui.parent.name }),
  updateSettings: a => E.updateSettings(S, a.patch), markPaid: a => E.markPaid(S, { ...a, by: ui.parent.name }), upsertCharity: a => E.upsertCharity(S, a), removeCharity: a => E.removeCharity(S, a.id),
  grantStar: a => E.grantStar(S, { kid: a.kid, reason: a.reason, by: (ui.parent && ui.parent.name) || 'Parent' }), undoStar: a => E.undoStar(S, a.starId, (ui.parent && ui.parent.name) || 'Parent'),
  setKidEmoji: a => E.setKidEmoji(S, ui.kid, a.emoji),
  setParentEmoji: a => E.setParentEmoji(S, (ui.parent && ui.parent.id) || a.parent, a.emoji),
  createChore: a => E.createChore(S, a, ui.parent.name), updateChore: a => E.updateChore(S, a.id, a), retireChore: a => E.retireChore(S, a.id), skipChore: a => E.skipChore(S, a.itemId, ui.parent.name),
  approveChore: a => E.approveChore(S, a.itemId, ui.parent.name, a.cents), rejectChore: a => E.rejectChore(S, a.itemId, ui.parent.name, a.note),
  completeChore: a => E.completeChore(S, a.itemId, ui.kid), uncompleteChore: a => E.uncompleteChore(S, a.itemId, ui.kid), kidReassignChore: a => { const it = (S.choreItems || []).find(x => x.id === a.itemId); if (!it) throw new Error('Unknown task.'); if (!it.open) throw new Error('This task is for one kid only.'); if (!memberIds(it).includes(ui.kid)) throw new Error('That task is not yours.'); return E.reassignChore(S, a.itemId, a.together ? S.kidOrder.filter(k => S.kids[k]) : [ui.kid]); },
  claimChore: a => E.claimChore(S, a.itemId, ui.kid, { together: !!a.together }), joinChore: a => E.joinChore(S, a.itemId, ui.kid), leaveChore: a => E.leaveChore(S, a.itemId, ui.kid), releaseChore: a => E.releaseChore(S, a.itemId, ui.parent.name),
};
async function act(name, args) {
  if (!isReal()) { const f = DEMO[name]; if (!f) throw new Error('That only works in the real bank.'); return f(args); }
  if (ui.busy) throw new Error('Hang on — still saving the last thing…');
  ui.busy = true; setSync('syncing');
  const reqId = newReqId();
  try {
    let res;
    try { res = await api(name, { args, reqId }); }
    catch (e) { if (e.code !== 'offline') throw e; await new Promise(r => setTimeout(r, 1500)); res = await api(name, { args, reqId }); }
    S = res.state; setSync('ok'); return res.result || {};
  } catch (e) { setSync(e.code === 'offline' ? 'offline' : 'ok'); throw e; }
  finally { ui.busy = false; }
}
function handleErr(err) {
  const code = err && err.code;
  if (code === 'session' && isReal()) { const wasParent = sess && sess.role === 'parent'; sess = null; setJSON(SESSION_KEY, null); S = profileState(profiles); if (kioskSticky()) { goKiosk(); return; } ui.screen = 'home'; ui.pin = ''; ui.pinErr = ''; ui.kid = null; ui.parent = null; closeSheet(); toast(wasParent && remOk() ? 'Locked 🔒 Tap your name and type your PIN.' : 'Please sign in again 🔒', true); return; }
  if (code === 'device' && isReal()) { forgetDevice(); closeSheet(); toast('This device was removed from the family bank. A parent can set it up again.', true); return; }
  toast((err && err.message) || 'Something went wrong', true);
}
async function realLogin() {
  const pin = ui.pin;
  if (!dev || !dev.deviceToken) { ui.pin = ''; ui.pinErr = 'This device is not set up for kids yet.'; render(); return true; }
  ui.busy = true; setSync('syncing'); render();
  try {
    const res = await apiCall('loginKid', { args: { deviceToken: dev.deviceToken, kid: ui.kid, pin } });
    sess = { token: res.token, role: 'kid', kid: res.kid, ttl: res.ttl, exp: Date.now() + (res.ttl - 60) * 1000 }; setJSON(SESSION_KEY, sess);
    S = res.state; ui.pin = ''; ui.pinErr = ''; setSync('ok');
    ui.screen = 'kid'; ui.tab = 'home'; ui.stmt = null; setTimeout(afterKidLogin, 0);
  } catch (e) {
    ui.pin = ''; setSync(e.code === 'offline' ? 'offline' : 'ok');
    if (e.code === 'device') { ui.busy = false; handleErr(e); render(); return true; }
    ui.pinErr = e.message || 'Oops, try again';
  } finally { ui.busy = false; }
  render(); return true;
}
async function unlockParent() {
  const pin = ui.pin;
  if (!remOk()) { ui.pin = ''; ui.screen = 'parentSignIn'; render(); return true; }
  ui.busy = true; setSync('syncing'); render();
  try {
    const res = await apiCall('resumeParent', { args: { rememberToken: rem.token, pin, deviceToken: dev && dev.deviceToken } });
    ui.pin = ''; ui.pinErr = '';
    rem = { ...rem, rid: res.rid || rem.rid, pinLen: res.pinLen || rem.pinLen, name: String(res.name || rem.name || '').split(' ')[0] }; setJSON(REMEMBER_KEY, rem);
    await startParentSession(res);
    ui.screen = 'parent'; ui.ptab = 'overview'; lastTouchA = 0; touchActive(); setSync('ok');
  } catch (e) {
    ui.pin = ''; setSync(e.code === 'offline' ? 'offline' : 'ok');
    if (e.code === 'reauth') { clearRemember(); ui.screen = 'parentSignIn'; ui.busy = false; toast(e.message, true); render(); return true; }
    if (e.code === 'device') { ui.busy = false; handleErr(e); render(); return true; }
    ui.pinErr = e.message || 'Oops, try again';
  } finally { ui.busy = false; }
  render(); return true;
}
function forgetDevice() {
  dev = null; sess = null; profiles = null; ui.familyName = ''; ui.identities = null;
  [DEVICE_KEY, SESSION_KEY, PROFILES_KEY, PASS_LEN_KEY, REMEMBER_KEY].forEach(k => setJSON(k, null)); rem = null;
  S = profileState(null); ui.screen = 'welcome'; ui.kid = null; ui.parent = null; ui.pKid = null; setSync('ok');
}
async function refreshProfiles() {
  if (!isReal() || !dev.deviceToken) return;
  lastProfAt = Date.now();
  try {
    const res = await apiCall('deviceProfiles', { args: { deviceToken: dev.deviceToken } });
    profiles = { ...res.profiles, features: res.features || {} }; ui.familyName = res.familyName || ''; setJSON(PROFILES_KEY, { ...profiles, familyName: ui.familyName });
    if (!sess) { S = profileState(profiles); safeRender(); }
    if (syncState === 'offline') setSync('ok');
  } catch (e) { if (e.code === 'device') { handleErr(e); render(); } else if (e.code === 'offline') setSync('offline'); }
}
let refreshing = false;
async function refresh() {
  if (!isReal() || ui.busy || refreshing) return;
  if (!sess) return refreshProfiles();
  refreshing = true; setSync('syncing');
  try {
    const res = await api('state'); S = res.state; setSync('ok');
    if (profiles && S.settings) { const f = { chores: !!S.settings.choresOn, gifts: !!S.settings.giftsOn }; if (!profiles.features || profiles.features.chores !== f.chores || profiles.features.gifts !== f.gifts) { profiles.features = f; setJSON(PROFILES_KEY, { ...profiles, familyName: ui.familyName }); } }
    if (sess.role === 'kid') { if (ui.screen !== 'kid') { ui.kid = sess.kid; ui.screen = 'kid'; ui.tab = 'home'; } }
    else if (ui.screen !== 'parent' && ui.screen !== 'setup' && ui.screen !== 'pair' && ui.screen !== 'board' && ui.screen !== 'admin') { ui.parent = S.parents.find(p => p.id === sess.parent); ui.screen = 'parent'; ui.ptab = ui.ptab || 'overview'; }
    else if (!ui.parent || !S.parents.find(p => p.id === ui.parent.id)) ui.parent = S.parents.find(p => p.id === sess.parent) || ui.parent;
    sess.exp = Date.now() + ((sess.ttl || (sess.role === 'kid' ? 6 * 3600 : 3600)) - 60) * 1000; setJSON(SESSION_KEY, sess);
    if (X) X.onState();
    safeRender();
  } catch (e) { setSync(e.code === 'offline' ? 'offline' : 'ok'); if (e.code === 'session' || e.code === 'device') { handleErr(e); render(); } }
  finally { refreshing = false; }
}
function safeRender() {
  const typing = document.activeElement && document.activeElement.matches && document.activeElement.matches('input, select, textarea');
  if ($('#sheet-root').innerHTML || typing) { ui.dirty = true; return; }
  render();
}

// ---------- form handlers ----------
/** After a kid signs in from "I'll do it" on the family board, take the chore for them. */
async function afterKidLogin() {
  const g = ui.grabItem; ui.grabItem = null; if (!g) return;
  try { await act(g.join ? 'joinChore' : 'claimChore', { itemId: g.id }); toast(g.join ? 'You joined the team 🤝' : 'Yours! Go get it 💪'); }
  catch (e) { toast(e.message || 'Someone else got that one', true); }
  persist(); render();
}
function amt(fd, name) { const c = E.parseCents(fd.get(name)); if (c === null || c <= 0) throw new Error('Type an amount like 5 or 5.50'); return c; }
const forms = {
  async grantStar(fd) {
    const kid = String(fd.get('kid') || ''), reason = starReasonOf(fd);
    if (!kid) throw new Error('Pick a kid.'); if (!reason) throw new Error('Pick a reason, or write a few details.');
    const r = await act('grantStar', { kid, reason });
    closeSheet(); toast('Star for ' + S.kids[kid].name + ' ⭐' + (r && r.bonus ? ' (bonus star)' : ''));
  },
  kioskStarNext(fd) {
    const kid = String(fd.get('kid') || ''), reason = starReasonOf(fd);
    if (!kid) throw new Error('Pick a kid.'); if (!reason) throw new Error('Pick a reason, or write a few details.');
    kioskPinSheet('star', { kid, reason });
  },
  async chore(fd) {
    const cents = E.parseCents(fd.get('amt')); if (cents === null || cents <= 0) throw new Error('Type a payout like 1 or 1.50');
    // v18: every task is fair game for any kid (no Who picker).
    const title = String(fd.get('title') || '').trim(), often = String(fd.get('often') || 'anytime');
    const args = { title, cents, assignment: 'open', kids: [] };
    if (often !== 'keep') args.schedule = { kind: often };
    const id = fd.get('id');
    if (id) await act('updateChore', { id: +id, ...args }); else await act('createChore', { ...args, notes: '', bucket: 'spend', dueTime: null });
    closeSheet(); toast(id ? 'Task saved ✓' : 'Task added ✓'); if (ui.screen === 'board' && isReal()) await loadBoard();
  },
  async kioskTask(fd) {
    const kp = ui.kioskParent; if (!kp) throw new Error('Enter the parent PIN first.');
    const cents = E.parseCents(fd.get('amt')); if (cents === null || cents <= 0) throw new Error('Type a payout like 1 or 1.50');
    const title = String(fd.get('title') || '').trim(), often = String(fd.get('often') || 'anytime');
    const args = { title, cents, assignment: 'open', kids: [], schedule: { kind: often }, notes: '', bucket: 'spend', dueTime: null };
    if (kp.demo) E.createChore(S, args, kp.name); else await apiCall('createChore', { token: kp.token, args, reqId: newReqId() });
    closeSheet(); toast('Task added ✓'); if (isReal()) await loadBoard();
  },
  async choreNote(fd) { await act('rejectChore', { itemId: String(fd.get('item')), note: String(fd.get('note') || '').trim() }); closeSheet(); if (ui.screen === 'board') await loadBoard(); toast('Sent back to do again'); },
  async spendReq(fd) { const buy = fd.get('method') === 'buy'; const r = await act(buy ? 'withdrawBuy' : 'withdrawCash', { cents: amt(fd, 'amt'), what: String(fd.get('what') || '').trim() }); const rc = (r && r.receipt) || E.withdrawalReceipt(S, S.requests.find(x => x.id === (r && r.id)) || {}); closeSheet(); receiptSheet(rc, true); },
  async moveSave(fd) { await act('requestMove', { cents: amt(fd, 'amt') }); closeSheet(); toast('Started the ' + S.settings.coolingDays + '-day wait ⏳'); },
  async moveSpend(fd) { const c = amt(fd, 'amt'); await act('spendToSave', { cents: c }); closeSheet(); toast('Moved ' + fmt(c) + ' to Save 🌱'); },
  async goal(fd) {
    const f = document.getElementById('gp-form'), name = String(fd.get('name') || '').trim();
    const r = await act('addGoal', { name, cents: amt(fd, 'amt'), emoji: fd.get('emoji'), bg: fd.get('bg') || '' });
    const mine = S.goals.filter(g => g.kid === ui.kid && g.name === name); const gid = (r && r.id) || (mine.length && mine[mine.length - 1].id);
    if (f && f.dataset.photoB64 && gid) { try { await act('setGoalPhoto', { id: gid, data: f.dataset.photoB64, mime: f.dataset.photoMime }); if (!isReal()) photoCache['d' + gid] = f.dataset.photoUrl; } catch (e) { toast(e.message, true); } }
    closeSheet(); toast('Goal added 🎯');
  },
  async goalEdit(fd) {
    const f = document.getElementById('gp-form'), gid = +fd.get('id');
    const name = String(fd.get('name') || '').trim(); if (!name) throw new Error('Name your goal.');
    await act('editGoal', { id: gid, name, cents: amt(fd, 'amt'), emoji: fd.get('emoji'), bg: fd.get('bg') || '' });
    if (f.dataset.photoB64) { await act('setGoalPhoto', { id: gid, data: f.dataset.photoB64, mime: f.dataset.photoMime }); if (!isReal()) photoCache['d' + gid] = f.dataset.photoUrl; }
    else if (f.dataset.rmPhoto === '1') { await act('removeGoalPhoto', { id: gid }); delete photoCache['d' + gid]; }
    closeSheet(); toast('Goal saved ✓');
  },
  async pMoney(fd) {
    const a = fd.get('action'), args = { kid: fd.get('kid'), bucket: fd.get('bucket'), type: fd.get('type'), cents: amt(fd, 'amt'), memo: String(fd.get('note') || '').trim() };
    ui.pMoney = { kid: args.kid, action: a }; await act(a === 'deposit' ? 'deposit' : 'withdraw', args);
    closeSheet(); toast((a === 'deposit' ? 'Deposited ' : 'Withdrew ') + fmt(args.cents) + (a === 'deposit' ? ' for ' : ' from ') + S.kids[args.kid].name);
  },
  async ruleGroup(fd) {
    await act('updateSettings', { patch: readRules(fd) });
    closeSheet(); toast('Saved ✓');
  },
  async settings(fd) {
    const g = (n, f) => { const v = f(fd.get(n)); if (v === null) throw new Error('Check the numbers — use plain numbers like 5 or 0.8'); return v; };
    const capRaw = String(fd.get('mcap') || '').trim();
    const mcap = capRaw === '' ? 0 : E.parseCents(capRaw);
    if (mcap === null || mcap < 0) throw new Error('Match cap should be like 20 or 0');
    await act('updateSettings', { patch: { allowanceCents: g('allow', E.parseCents), allowanceDow: +fd.get('dow'), spendAprBps: g('spend', E.parseBps), saveTeaserBps: g('teaser', E.parseBps), saveAfterBps: g('after', E.parseBps), teaserCapCents: g('cap', E.parseCents), matchBps: +fd.get('match'), matchCapCents: mcap } });
    toast('Settings saved ✓');
  },
  async sibSend(fd) { const sis = sister(ui.kid); await act('siblingSend', { to: sis.id, cents: amt(fd, 'amt'), note: String(fd.get('note') || '').trim() }); closeSheet(); toast('Sent to ' + sis.name + ' 💌'); },
  async sibAsk(fd) { const sis = sister(ui.kid); await act('requestSibling', { to: sis.id, cents: amt(fd, 'amt'), what: String(fd.get('what') || '').trim() }); closeSheet(); toast('Asked ' + sis.name + ' 💌'); },
  async toGive(fd) { const from = fd.get('from'); await act('moveToGive', { fromBucket: from, cents: amt(fd, 'amt') }); closeSheet(); toast('Moved to Give 💛'); },
  async giftSpend(fd) { await act('requestGiftSpend', { envId: +fd.get('env'), cents: amt(fd, 'amt'), what: String(fd.get('what') || '').trim() }); closeSheet(); toast('Request sent — a parent will take a look 🎁'); },
  async donate(fd) { await act('requestDonate', { charityId: fd.get('cid'), cents: amt(fd, 'amt'), fromBucket: fd.get('from') || 'give' }); closeSheet(); toast('Asked ' + kidWho() + ' to donate 💛 Your ' + fmt(amt(fd, 'amt')) + ' is on hold'); },
  async giftEnv(fd) { const kid = fd.get('kid'), forKid = fd.get('forKid'); await act('addGiftEnvelope', { kid, forKid, occasion: String(fd.get('occasion') || '').trim(), cents: amt(fd, 'amt') }); closeSheet(); toast('Gift envelope added for ' + S.kids[kid].name + ' (hidden from ' + S.kids[forKid].name + ')'); },
  async addGive(fd) { await act('addToGive', { kid: fd.get('kid'), cents: amt(fd, 'amt') }); closeSheet(); toast('Added to ' + S.kids[fd.get('kid')].name + "'s Give 💛"); },
  async pairCode(fd) {
    const short = String(fd.get('short') || '').replace(/\D/g, '');
    if (short.length !== 8) throw new Error('Type the 8-digit code from the other device.');
    await redeemAndConnect({ short });
  },
  async devAuth(fd) {
    const res = await apiCall('authDev', { args: { email: String(fd.get('email') || '').trim(), name: String(fd.get('name') || '').trim() } });
    await afterParentAuth(res);
  },
  async sendInvite(fd) {
    const email = String(fd.get('email') || '').trim();
    const res = await api('sendInvite', { args: { email, name: String(fd.get('name') || '').trim() } });
    toast('Invite sent to ' + res.result.sentTo + ' ✉️');
    document.querySelectorAll('form[data-form="sendInvite"]').forEach(f => f.reset());
  },
  async joinFamily(fd) {
    if (!ui.signup || !ui.signup.invite) throw new Error('Please open your invite link again.');
    const kidName = parentKidName(fd);
    ui.busy = true; render();
    try {
      const j = await apiCall('acceptInvite', { args: { signupToken: ui.signup.token, code: ui.signup.invite, parentName: String(fd.get('parentName') || '').trim(), kidName, emoji: String(fd.get('emoji') || '🙂') } });
      ui.invite = ''; clearSignup();
      try { history.replaceState({}, '', location.pathname); } catch (e) {}
      await startParentSession(j);
      ui.screen = 'parent'; ui.ptab = 'overview'; toast('You joined the family bank 🎉');
    } finally { ui.busy = false; }
  },
  async profile(fd) {
    const res = await api('updateProfile', { args: { name: String(fd.get('parentName') || '').trim(), kidName: parentKidName(fd) } });
    if (res.state) S = res.state;
    ui.parent = S.parents.find(p => p.id === (sess && sess.parent)) || ui.parent;
    toast('Saved ✓ Kids will see “' + (res.result && res.result.kidName || 'Dad') + '”');
  },
  async createFamily(fd) {
    if (!ui.signup) throw new Error('Please sign in again first.');
    const kidName = parentKidName(fd); // check before anything re-renders, so typed answers are never lost
    ui.busy = true; render();
    try {
      const res = await apiCall('createFamily', { args: { signupToken: ui.signup.token, name: String(fd.get('name') || '').trim(), parentName: String(fd.get('parentName') || '').trim(), kidName, emoji: String(fd.get('emoji') || '🙂') } });
      clearSignup();
      await startParentSession(res);
      ui.screen = 'setup'; ui.setupStep = 'kids'; toast('Your family bank is created 🎉');
    } finally { ui.busy = false; }
  },
  async addKid(fd) {
    const f = kidFields(fd, true);
    const res = await api('addKid', { args: f });
    if (res.state) S = res.state;
    closeSheet(); toast(f.name + ' added 🎉');
    if (ui.screen === 'setup') { ui.justAdded = res.result && res.result.id; ui.addedNote = f.name + ' added'; ui.kidForm = { mode: 'add', open: true }; setTimeout(() => { ui.justAdded = null; }, 1500); afterKidSaved(); }
  },
  async editKid(fd) {
    const f = kidFields(fd, false);
    const res = await api('editKid', { args: { kid: fd.get('kid'), ...f } });
    if (res.state) S = res.state;
    closeSheet(); toast(f.name + ' saved ✓');
    if (ui.screen === 'setup') { ui.addedNote = f.name + ' saved'; ui.kidForm = { mode: 'add', open: true }; afterKidSaved(); }
  },
  async pMove(fd) {
    const kid = fd.get('kid'), from = fd.get('from'), to = fd.get('to'), c = amt(fd, 'amt');
    const bals = { spend: bal(kid, 'spend'), save: E.movableSave(S, kid) };
    if (c > (bals[from] || 0)) throw new Error(S.kids[kid].name + ' only has ' + fmt(bals[from] || 0) + ' there to move.');
    await act('moveMoney', { kid, from, to, cents: c });
    closeSheet();
    const wait = from === 'save' && to === 'spend' && S.settings.lockupOn !== false && S.settings.coolingDays;
    toast(E.say(wait ? 'moveWait' : 'moveDone', 'parent', { kidName: S.kids[kid].name, cents: c, from: JAR_LABEL[from], to: JAR_LABEL[to], days: S.settings.coolingDays }) + ' ✓');
  },
  async changePin(fd) {
    const cur = String(fd.get('cur') || ''), n1 = String(fd.get('new1') || ''), n2 = String(fd.get('new2') || '');
    if (!/^\d{4}$/.test(cur)) throw new Error('Type your current 4-number PIN.');
    if (!/^\d{4}$/.test(n1)) throw new Error('Your new PIN is exactly 4 numbers.');
    if (n1 !== n2) throw new Error('The two new PINs are not the same.');
    if (weakPinClient(n1)) throw new Error('That PIN is too easy to guess (like 0000 or 1234). Pick another.');
    if (n1 === cur) throw new Error('Your new PIN should be different from your old one.');
    if (!isReal()) throw new Error('This is the practice bank. PINs change in your real family bank.');
    const res = await api('changeMyPin', { args: { currentPin: cur, newPin: n1, newPin2: n2 } });
    if (res.state) S = res.state;
    closeSheet(); toast('Your PIN is changed 🔑 Use the new one next time.');
  },
  async kidPin(fd) {
    const pin = String(fd.get('pin') || ''); if (!/^\d{4}$/.test(pin)) throw new Error('Kid PINs are exactly 4 numbers.');
    await act('setKidPin', { kid: fd.get('kid'), pin }); closeSheet(); toast('New PIN saved for ' + S.kids[fd.get('kid')].name + ' 🔑');
  },
  async rememberDev(fd) {
    const need = !(S.parentPin && S.parentPin.set), pin = String(fd.get('pin') || ''), pin2 = String(fd.get('pin2') || '');
    if (need) { if (!/^\d{4,6}$/.test(pin)) throw new Error('Your PIN is 4 to 6 numbers.'); if (pin !== pin2) throw new Error('The two PINs are not the same.'); if (weakParentPinClient(pin)) throw new Error('That PIN is too easy to guess (like 0000, 1234 or 1212). Pick another.'); }
    const r = (await api('rememberDevice', { args: { pin: need ? pin : undefined, pin2: need ? pin2 : undefined, label: deviceLabel('Parent device'), deviceToken: dev && dev.deviceToken } })).result;
    rem = { token: r.rememberToken, rid: r.rid, parent: sess.parent, name: String((ui.parent && ui.parent.name) || 'there').split(' ')[0], familyId: dev.familyId, pinLen: r.pinLen }; setJSON(REMEMBER_KEY, rem);
    S.parentPin = { set: true, len: r.pinLen }; lastTouchA = 0; touchActive(); closeSheet(); toast('Remembered 🔒 Next time, just your PIN.');
  },
  async changeParentPin(fd) {
    const cur = String(fd.get('cur') || ''), n1 = String(fd.get('new1') || ''), n2 = String(fd.get('new2') || '');
    if (!/^\d{4,6}$/.test(n1)) throw new Error('Your new PIN is 4 to 6 numbers.'); if (n1 !== n2) throw new Error('The two new PINs are not the same.');
    if (weakParentPinClient(n1)) throw new Error('That PIN is too easy to guess (like 0000, 1234 or 1212). Pick another.');
    const r = (await api('changeParentPin', { args: { currentPin: cur, newPin: n1, newPin2: n2 } })).result;
    if (rem) { rem.pinLen = r.pinLen; setJSON(REMEMBER_KEY, rem); } closeSheet(); toast('Your PIN is changed 🔑');
  },
  async myPass(fd) {
    const a = String(fd.get('p1') || ''), b = String(fd.get('p2') || '');
    if (!/^\d{6,12}$/.test(a)) throw new Error('Use 6 to 12 numbers.'); if (a !== b) throw new Error('Those two don’t match.');
    await act('setPasscode', { passcode: a }); toast('Your passcode is changed 🔒');
  },
  async charity(fd) { await act('upsertCharity', { id: fd.get('id') || undefined, name: String(fd.get('name') || '').trim(), emoji: fd.get('emoji'), blurb: String(fd.get('blurb') || '').trim() }); closeSheet(); toast('Saved'); },
};

// ---------- actions ----------

// ---------- v18 spot reward stars ----------
// A parent gives a kid a star for doing something great. The first 5 stars each allowance week count toward dollars
// (weekly star value from Money rules, split over the 5); later stars are bonus recognition with no dollars.
const STAR = '<span class="star-ic" aria-hidden="true">★</span>';
const kioskStars = k => Number.isInteger(k.starsWeek) ? k.starsWeek : (isReal() ? 0 : starWeekOf(k.id).count);
const starWord = n => n + (n === 1 ? ' star' : ' stars');
function starWeekOf(kid) {
  if (isReal() && S.starWeeks && S.starWeeks[kid]) return S.starWeeks[kid];
  return E.starWeek(S, kid);
}
function starRowsFor(kid) {
  if (isReal() && Array.isArray(S.stars)) return S.stars.filter(x => !kid || x.kid === kid);
  return E.starLedger(S, kid || null);
}
/** Preset reason + optional details, joined for display everywhere the star's reason shows. */
function starReasonOf(fd) {
  const preset = String(fd.get('preset') || '').trim(), details = String(fd.get('reason') || '').trim().replace(/\s+/g, ' ');
  if (preset && details) return details.toLowerCase() === preset.toLowerCase() ? preset : preset + ' — ' + details;
  return preset || details;
}
function starComboPaint(f) {
  const out = f && f.querySelector('.star-combo'); if (!out) return;
  const fd = new FormData(f), r = starReasonOf(fd);
  out.textContent = r && fd.get('preset') && String(fd.get('reason') || '').trim() ? 'Will show as: ' + r : '';
}
document.addEventListener('input', e => { const f = e.target && e.target.closest && e.target.closest('form.star-form'); if (f) starComboPaint(f); });
// Stars edit sheet: keep the plain-language rule in step with the picked paid-stars-a-week and amount per star.
document.addEventListener('change', e => { const i = e.target; if (!i || !i.matches || !i.matches('input[name=starWeekCap], input[name=starUnit]')) return; const f = i.form; const out = f && f.querySelector('[data-starprev]'); if (!out) return; const fd = new FormData(f); out.textContent = starRuleText(parseInt(String(fd.get('starWeekCap') || '5'), 10), parseInt(String(fd.get('starUnit') || '100'), 10)); });
const starPresets = () => (isReal() && Array.isArray(S.starPresets) && S.starPresets.length ? S.starPresets : E.STAR_PRESETS);
const starDayName = () => E.DOWS[Number.isInteger(S.settings.allowanceDow) ? S.settings.allowanceDow : 0];
function starDots(w) {
  const max = Number.isInteger(w.max) && w.max > 0 ? w.max : E.STARS_PAID_PER_WEEK;
  const showSlots = Math.min(max, 5), filled = Math.min(w.count, showSlots), moreN = Math.max(0, w.count - showSlots);
  const dots = Array.from({ length: showSlots }, (_, i) => `<i class="sd${i < filled ? ' on' : ''}">★</i>`).join('');
  return `<span class="star-dots" aria-label="${w.counting} of ${max} paid stars this week">${dots}</span>${moreN ? `<span class="star-bonus">+${moreN}</span>` : ''}`;
}
/** Plain-language star rule: paid stars a week, amount each, weekly max, and that extras still show but aren't paid. */
function starRuleText(cap = E.starPaidCap(S), unit = E.starUnitCents(S)) {
  const stars = n => n + (n === 1 ? ' star' : ' stars');
  return 'Up to ' + cap + ' paid ' + (cap === 1 ? 'star' : 'stars') + ' a week (' + fmt(unit) + ' each, up to ' + fmt(cap * unit) + '/wk). Kids can earn more than ' + stars(cap) + '—extras still show on their board, they just aren’t paid.';
}
const kioskStarCap = b => Number.isInteger(b && b.starWeekCap) && b.starWeekCap > 0 ? b.starWeekCap : (isReal() ? E.STARS_PAID_PER_WEEK : E.starPaidCap(S));
/** Kiosk: each kid's stars this week, drawn as stars, above the Tasks to earn heading. Hidden when the family turns off Show stars on kiosk. */
function kioskStarsStrip(b) {
  if (!b || b.kioskShowStars === false || !(b.kids || []).length) return '';
  const cap = kioskStarCap(b), showSlots = Math.min(cap, 5);
  const rows = b.kids.map(k => {
    const n = kioskStars(k), filled = Math.min(n, showSlots), moreN = Math.max(0, n - showSlots), extra = Math.max(0, n - cap);
    const slots = Array.from({ length: showSlots }, (_, i) => '<i class="ks' + (i < filled ? ' on' : '') + '" aria-hidden="true">★</i>').join('');
    const more = moreN > 0 ? '<span class="ks-extra" aria-hidden="true"><b>+' + moreN + '</b></span>' : '';
    return '<li class="ks-kid" style="--c:' + (k.color || '#c9a227') + '">' + avatar(k) + '<b class="ks-name">' + esc(k.name) + '</b><span class="ks-stars" role="img" aria-label="' + esc(k.name) + ': ' + starWord(n) + ' this week' + (extra ? ', ' + extra + ' more than the ' + cap + ' paid' : '') + '">' + slots + more + '</span><span class="ks-n">' + starWord(n) + '</span></li>';
  }).join('');
  // Give a star sits right next to the stars (still parent picker + PIN, one-shot). When stars are hidden it stays in the footer.
  return '<section class="kiosk-stars" aria-label="Stars this week"><div class="ks-h"><span class="ks-t"><span aria-hidden="true">⭐</span> Stars this week</span><button class="btn kiosk-star ks-give" data-act="kioskStar">⭐ Give a star</button></div><ul class="ks-list">' + rows + '</ul></section>';
}
/** Kid Home / Earn: quiet stars card. */
function kidStarsCard(k, peek) {
  const w = starWeekOf(k.id);
  const recent = starRowsFor(k.id).filter(x => !x.undone).slice(0, 2);
  return `<section class="card stars-card" aria-label="Stars"><div class="card-h"><b>${STAR} ${peek ? esc(k.name) + '’s stars' : 'My stars'}</b><button class="link" data-act="starHistory" data-k="${esc(k.id)}">Star history ›</button></div>
  <div class="star-week">${starDots(w)}<span class="star-week-n">${starWord(w.count)} this week</span></div>
  <p class="star-sub">${w.counting} of ${w.max} count toward ${fmt(w.pendingCents)} so far · paid on ${starDayName()}${w.bonus ? ' · bonus stars are extra recognition' : ''}</p>
  ${recent.length ? `<ul class="star-recent">${recent.map(x => `<li>${STAR} <span>${esc(x.reason)}</span></li>`).join('')}</ul>` : `<p class="muted star-none">No stars yet. A parent can give you one for doing something great.</p>`}</section>`;
}
function starLedgerList(kid, parent) {
  const rows = starRowsFor(kid);
  if (!rows.length) return '<p class="muted">No stars yet.</p>';
  let lastDay = null, html = '';
  for (const x of rows) {
    if (x.day !== lastDay) { html += (lastDay !== null ? '</ul></section>' : '') + `<section class="card hist-day"><div class="card-h"><b>${esc(x.day === S.today ? 'Today' : x.day === S.today - 1 ? 'Yesterday' : fmtDay(x.day))}</b></div><ul class="chore-list hist-list">`; lastDay = x.day; }
    const k = S.kids[x.kid];
    const status = x.undone ? '<span class="star-st undone">Undone</span>' : x.bonus ? '<span class="star-st bonus">Bonus · unpaid</span>' : `<span class="star-st">${x.settled ? 'Paid' : 'Counts'} · ${fmt(x.cents)}</span>`;
    html += `<li class="star-row${x.undone ? ' is-undone' : ''}"><span class="star-ic${x.bonus || x.undone ? ' dim' : ''}" aria-hidden="true">★</span><div class="tx-m"><b>${esc(x.reason)}</b><small>${parent && k ? esc(k.name) + ' · ' : ''}${x.by ? 'from ' + esc(x.by) : ''}${x.source === 'kiosk' ? ' · kiosk' : ''}</small></div>${status}${parent && !x.undone ? `<button class="btn small" data-act="starUndoAsk" data-id="${esc(x.id)}">Undo</button>` : ''}</li>`;
  }
  return html + '</ul></section>';
}
function starHistorySheet(kid, parent) {
  const k = kid && S.kids[kid];
  sheet(`<div class="sheet-h"><b>⭐ Star history${k ? ' · ' + esc(k.name) : ''}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><div class="star-ledger">${starLedgerList(kid || null, parent)}</div>`);
}
/** Grant form: kid picker (optional), presets, free-form reason. mode 'parent' submits directly; 'kiosk' goes on to the parent PIN. */
function starGrantSheet(mode, kid) {
  const kids = kidList();
  const pick = kids.map(k => `<label class="star-kid" style="--c:${k.color}"><input type="radio" name="kid" value="${esc(k.id)}"${(kid || kids[0].id) === k.id ? ' checked' : ''}>${avatar(k)}<b>${esc(k.name)}</b></label>`).join('');
  sheet(`<div class="sheet-h"><b>⭐ Give a star</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
  <form data-form="${mode === 'kiosk' ? 'kioskStarNext' : 'grantStar'}" class="form star-form">
  <p class="star-lbl">Who gets it?</p><div class="star-kids">${pick}</div>
  <p class="star-lbl">Why?</p><div class="star-presets" role="group" aria-label="Reasons">${starPresets().map(t => `<button type="button" class="chip-btn" data-act="starPreset" data-t="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('')}</div>
  <input type="hidden" name="preset" value="">
  <input name="reason" maxlength="120" placeholder="Add details (optional)" autocomplete="off" aria-label="More details (optional)">
  <p class="fine star-combo" aria-live="polite"></p>
  <p class="fine">Up to ${E.starPaidCap(S)} ${E.starPaidCap(S) === 1 ? 'star counts' : 'stars count'} toward dollars each week, paid on ${starDayName()}. More stars still show, they just aren’t paid.</p>
  <p class="form-err" role="alert"></p>
  <button class="btn primary wide" type="submit">${mode === 'kiosk' ? 'Next: parent PIN' : 'Give star'}</button></form>`);
}
function parentStarsCard() {
  const rows = kidList().map(k => { const w = starWeekOf(k.id); return `<li class="star-kid-row" style="--c:${k.color}">${avatar(k)}<b>${esc(k.name)}</b>${starDots(w)}<span class="star-week-n">${w.count}</span></li>`; }).join('');
  return `<section class="card stars-sum"><div class="card-h"><b>${STAR} Stars</b><button class="link" data-act="starHistoryAll">Star history ›</button></div><p class="muted">Spot rewards for doing something great. Up to ${E.starPaidCap(S)} ${E.starPaidCap(S) === 1 ? 'star' : 'stars'} a week ${E.starPaidCap(S) === 1 ? 'counts' : 'count'} toward dollars.</p><ul class="star-kids-list">${rows}</ul><div class="actions"><button class="btn primary" data-act="starGrant">⭐ Give a star</button></div></section>`;
}

const A = {
  openChoreList() { ui.ptab = 'chores'; ui.pKid = null; scrollTo(0, 0); if (!(S.chores || []).some(c => c.status === 'active')) setTimeout(() => choreSheet(null), 0); },
  choreAdd() { choreSheet(null); return true; },
  choreEdit(el) { const c = (S.chores || []).find(x => String(x.id) === el.dataset.id); if (c) choreSheet(c); return true; },
  choreRetireAsk(el) { const c = (S.chores || []).find(x => String(x.id) === el.dataset.id); if (!c) return true; sheet(`<div class="sheet-h"><b>Remove “${esc(c.title)}”?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p>The kids won’t see it any more. Anything waiting for you can still be approved, and money already paid stays put.</p><div class="actions"><button class="btn danger" data-act="choreRetire" data-id="${c.id}">Remove task</button><button class="btn" data-act="closeSheet">Keep it</button></div>`); return true; },
  async choreRetire(el) { await act('retireChore', { id: +el.dataset.id }); closeSheet(); toast('Task removed'); },
  async choreSkip(el) { await act('skipChore', { itemId: el.dataset.i }); toast('Skipped for today'); },
  async choreDone(el) { await act('completeChore', { itemId: el.dataset.i }); toast('Nice work! A parent will check it ✓'); },
  async choreClaim(el) { await act('claimChore', { itemId: el.dataset.i, together: el.dataset.together === '1' }); toast(el.dataset.together === '1' ? 'Yours! Wait for a teammate to tap Join 🤝' : 'Yours! Go get it 💪'); },
  async choreJoin(el) { await act('joinChore', { itemId: el.dataset.i }); toast('You joined the team 🤝'); },
  async choreLeave(el) { await act('leaveChore', { itemId: el.dataset.i }); toast('Dropped. It is up for grabs again.'); },
  async choreRelease(el) { await act('releaseChore', { itemId: el.dataset.i }); if (ui.screen === 'board') await loadBoard(); toast('Released. It is up for grabs again.'); },
  payStep(el) {
    const f = el.closest('form'), inp = f && f.elements.amt; if (!inp) return true;
    const cur = E.parseCents(inp.value), d = +el.dataset.d || 0;
    let n = cur === null ? 25 : cur + d; n = Math.max(25, n);
    if (d > 0 && cur !== null && cur % 25) n = Math.ceil(cur / 25) * 25; if (d < 0 && cur !== null && cur % 25) n = Math.floor(cur / 25) * 25;
    n = Math.max(25, n); inp.value = (n / 100).toFixed(2); payChipsPaint(f); return true;
  },
  paySet(el) { const f = el.closest('form'), inp = f && f.elements.amt; if (!inp) return true; inp.value = (+el.dataset.v / 100).toFixed(2); payChipsPaint(f); return true; },
  choreSuggest(el) {
    const s = E.CHORE_SUGGESTIONS[+el.dataset.n], f = el.closest('form'); if (!s || !f) return true;
    f.elements.title.value = s.title; const r = f.querySelector('input[name=often][value="' + s.kind + '"]'); if (r) r.checked = true;
    return true;
  },
  boardGrab(el) {
    const b = boardData(); const it = ((b && b.openChores) || []).find(x => x.id === el.dataset.i); if (!it) return true;
    const kids = (b.kids || []).filter(k => !(it.claimers || []).includes(k.id));
    const join = (it.claimers || []).length > 0;
    sheet(`<div class="sheet-h"><b>${join ? 'Who’s joining' : 'Who’s doing'} “${esc(it.title)}”?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p class="muted">Pays ${fmt(it.cents)}. Tap your name, then enter your PIN.</p><div class="who-grid">${kids.map(k => `<button class="kid-pick" data-act="boardGrabKid" data-k="${k.id}" data-i="${esc(it.id)}" data-join="${join ? 1 : 0}" style="--c:${k.color}">${avatar(k, 'xl')}<b>${esc(k.name)}</b></button>`).join('')}</div>`); return true;
  },
  boardGrabKid(el) { closeSheet(); ui.grabItem = { id: el.dataset.i, join: el.dataset.join === '1' }; ui.boardMode = true; A.pickKid({ dataset: { k: el.dataset.k } }); },
  async choreUndo(el) { const fromSheet = !!el.closest('#sheet-root'); await act('uncompleteChore', { itemId: el.dataset.i }); if (fromSheet) { closeSheet(); toast('Put back. You can do it later.'); } },
  kidTaskEdit(el) { const i = choreItems().find(x => x.id === el.dataset.i); if (!i || i.status !== 'pending' || parentPeek()) return true; kidEditSheet(i, ui.kid || ui.pKid); return true; },
  async kidReassign(el) {
    const i = choreItems().find(x => x.id === el.dataset.i); if (!i) return true;
    const tg = el.dataset.t === '1';
    try { await act('kidReassignChore', { itemId: i.id, together: tg }); const n = choreItems().find(x => x.id === i.id); if (n && n.status === 'pending') kidEditSheet(n, ui.kid || ui.pKid); else closeSheet(); }
    catch (e) { handleErr(e); }
    return true;
  },
  async choreApprove(el) { const r = await act('approveChore', { itemId: el.dataset.i, cents: +el.dataset.c }); toast('Approved · paid ' + fmt(+el.dataset.c) + ' ✓'); if (ui.screen === 'board') await loadBoard(); },
  choreNo(el) { sheet(`<div class="sheet-h"><b>Not yet</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><form data-form="choreNote" class="form"><input type="hidden" name="item" value="${esc(el.dataset.i)}"><label>Tell them what to fix <small>(optional)</small></label><input name="note" maxlength="140" placeholder="Under the pillows too"><p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Send back</button></form>`); return true; },
  featureToggle(el) {
    const key = el.dataset.k, on = el.checked, name = key === 'choresOn' ? 'Earn' : key === 'kidPhotosOn' ? 'Kid photos' : 'Gifts between sisters';
    return act('updateSettings', { patch: { [key]: on } }).then(() => { toast(name + (on ? ' are on. Kids and parents can see them now.' : ' are off. Everything is hidden, nothing was deleted.')); });
  },
  // The kiosk starts from the family login screen ("Who's using Centsible?"), on the paired device token, with no parent or kid signed in.
  openBoard() {
    if (isReal()) { if (!dev || !dev.deviceToken) { toast('This device is not set up yet.', true); return; } if (choresKnownOff()) return; if (sess) { const t = sess.token; apiCall('logout', { token: t }).catch(() => {}); sess = null; setJSON(SESSION_KEY, null); try { S = profileState(profiles); } catch (e) {} } }
    else if (!E.choresOn(S)) return;
    ui.board = null; ui.boardErr = ''; goKiosk(); scrollTo(0, 0);
  },
  // ‹ Back: the family login screen. It is already kid-safe, so no PIN.
  closeBoard() { leaveKiosk(); ui.parent = null; ui.kid = null; scrollTo(0, 0); },
  kioskAdd() { kioskPinSheet('add'); return true; },
  kioskParentSignIn() { closeSheet(); leaveKiosk(); A.parentLogin(); },
  kioskParents() { kioskPinSheet('exit'); return true; },
  kioskApprove(el) {
    const i = kioskFind(el.dataset.i); if (!i || i.status !== 'pending') { closeSheet(); loadBoard(); return true; }
    kioskPinSheet(el.dataset.d === 'reject' ? 'reject' : 'approve', { itemId: i.id, title: i.title, cents: i.cents }); return true;
  },
  kpPickParent(el) { if (!ui.kp) return true; kpChoose(el.dataset.p); kpRepaintSheet(); return true; },
  kpBackToPick() { const kp = ui.kp; if (!kp) return true; kp.stage = 'pick'; kp.parent = null; kp.pin = ''; kp.err = ''; kp.len = null; kpRepaintSheet(); return true; },
  kpKey(el) {
    const kp = ui.kp; if (!kp || kp.busy || kp.stage !== 'pin') return true; const v = el.dataset.v;
    if (v === 'back') kp.pin = kp.pin.slice(0, -1); else if (v === 'ok') { kpSubmit(); return true; }
    else if (/^[0-9]$/.test(v) && kp.pin.length < (kp.len || 6)) { kp.pin += v; kp.err = ''; if (kp.len && kp.pin.length === kp.len) { kpPaint(); kpSubmit(); return true; } }
    kpPaint(); return true;
  },
  kioskDone(el) {
    const i = kioskFind(el.dataset.i), b = boardData(); if (!i || !b) return true;
    if (el.dataset.k) return A.kioskPick({ dataset: { i: i.id, k: el.dataset.k } });
    kioskWhoSheet(i, b); return true;
  },
  async kioskPick(el) {
    const i = kioskFind(el.dataset.i), k = ((boardData() || {}).kids || []).find(x => x.id === el.dataset.k);
    try { await kioskCall('kioskDone', { itemId: el.dataset.i, kid: el.dataset.k }); closeSheet(); toast('Thanks' + (k ? ', ' + k.name : '') + '! A parent will check it ✓'); }
    catch (e) { closeSheet(); handleErr(e); if (isReal()) await loadBoard(); else render(); }
    return true;
  },
  async kioskPickBoth(el) {
    const b = boardData() || {}, names = (b.kids || []).map(k => k.name);
    try { await kioskCall('kioskDone', { itemId: el.dataset.i, kidIds: (b.kids || []).map(k => k.id) }); closeSheet(); toast('Thanks' + (names.length ? ', ' + andList(names) : '') + '! A parent will check it ✓'); }
    catch (e) { closeSheet(); handleErr(e); if (isReal()) await loadBoard(); else render(); }
    return true;
  },
  kioskTaskEdit(el) { const b = boardData(), i = kioskFind(el.dataset.i); if (!b || !i || i.status !== 'pending') return true; kioskEditSheet(i, b); return true; },
  async kioskReassign(el) {
    const id = el.dataset.i, b = boardData() || {};
    const ids = el.dataset.both === '1' ? (b.kids || []).map(k => k.id) : [el.dataset.k];
    try {
      await kioskCall('kioskReassign', { itemId: id, kidIds: ids });
      const nb = boardData(), n = kioskFind(id);
      if (nb && n && n.status === 'pending') kioskEditSheet(n, nb); else closeSheet();
    } catch (e) { closeSheet(); handleErr(e); if (isReal()) await loadBoard(); else render(); }
    return true;
  },
  async kioskUndo(el) {
    try { if (el.closest('#sheet-root')) closeSheet(); await kioskCall('kioskUndo', { itemId: el.dataset.i }); toast('Put back. Anyone can do it now.'); }
    catch (e) { handleErr(e); if (isReal()) await loadBoard(); else render(); }
    return true;
  },
  boardKid(el) { if (parentIn()) return true; ui.boardMode = true; A.pickKid(el); },
  toggleKitchen(el) { try { localStorage.setItem(KITCHEN_KEY, el.checked ? '1' : '0'); } catch (e) {} toast(el.checked ? 'This iPad opens the family kiosk first' : 'Back to the normal start screen'); },
  home() { if (isReal() && sess) { const t = sess.token; apiCall('logout', { token: t }).catch(() => {}); sess = null; ui.identities = null; setJSON(SESSION_KEY, null); S = profileState(profiles); refreshProfiles(); } if (isReal() && !dev.deviceToken) { ui.screen = 'welcome'; ui.parent = null; ui.pKid = null; return; } ui.parentPick = null; ui.charity = null; ui.screen = 'home'; ui.kid = null; ui.parent = null; ui.pKid = null; ui.stmt = null; ui.pin = ''; ui.pinErr = ''; ui.tab = 'home'; ui.ptab = 'overview'; ui.more = {}; ui.projMode = 'save'; ui.weeklySave = null; ui.extraSave = 0; },
  pickKid(el) { ui.kid = el.dataset.k; ui.screen = 'pin'; ui.pin = ''; ui.pinErr = ''; },
  parentLogin() { ui.screen = isReal() ? (remOk() ? 'parentCode' : 'parentSignIn') : 'parentCode'; ui.pin = ''; ui.pinErr = ''; },
  async appleSignIn() { await appleSignIn(); },
  startTour(el) { startTour(el.dataset.id === 'kid' ? 'kid' : 'parent'); return true; },
  tourNext() { const T = ui.tour; if (!T) return true; tourGo(1); return true; },
  tourBack() { tourGo(-1); return true; },
  tourSkip() { endTour(false); return true; },
  async linkApple() { await linkApple(); },
  async setupNext(el) { ui.setupStep = el.dataset.to; if (ui.setupStep === 'invite' && !ui.inviteRec) { render(); ui.inviteRec = (await api('createInvite')).result; } scrollTo(0, 0); },
  knPick(el) {
    const f = el.closest('form'); const inp = f && f.querySelector('input[name=kidName]'); if (!inp) return true;
    inp.value = el.dataset.v; if (!el.dataset.v) inp.focus();
    f.querySelectorAll('.kn-chips .chip-btn').forEach(b => b.classList.toggle('on', b === el));
    const hint = f.querySelector('.fine'); if (hint && hint.textContent.includes('Kids see this name')) hint.innerHTML = 'Kids see this name everywhere (“' + esc(inp.value || 'Dad') + ' handed over your cash”). You see real names.';
    return true;
  },
  editKidInline(el) { ui.kidForm = { mode: 'edit', kid: el.dataset.k, open: true }; ui.addedNote = ''; setTimeout(() => { const c = document.getElementById('add-card'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center', behavior: tourReduced() ? 'auto' : 'smooth' }); }, 60); },
  closeKidForm() { ui.kidForm = { mode: 'add', open: false }; ui.addedNote = ''; },
  addAnotherKid() { ui.kidForm = { mode: 'add', open: true }; ui.addedNote = ''; setTimeout(() => { const i = document.querySelector('form.kid-form input[name=name]'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus({ preventScroll: true }); } }, 80); },
  kidsContinue() {
    if (!kidList().length) return true;
    const st = kidFormState();
    if (st.dirty) {
      sheet(`<div class="sheet-h"><b>${st.name ? 'Save ' + esc(st.name) + ' first?' : 'Save this kid first?'}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
        <p class="muted">${st.name ? esc(st.name) + ' is typed in but not saved yet.' : 'You have typed something in the form.'}</p>
        <button class="btn primary wide" data-act="kidSaveContinue">Save and continue</button>
        <button class="btn wide" data-act="kidDiscardContinue">Discard</button>
        <p class="quiet-undo"><button type="button" class="link" data-act="closeSheet">Keep editing</button></p>`);
      return true;
    }
    return A.setupNext({ dataset: { to: 'invite' } });
  },
  async kidSaveContinue() {
    const st = kidFormState(); closeSheet();
    if (!st.f) return A.setupNext({ dataset: { to: 'invite' } });
    try { await forms[st.form](new FormData(st.f)); } catch (err) { const p = st.f.querySelector('.form-err'); if (p) p.textContent = err.message; else toast(err.message, true); return true; }
    ui.kidForm = { mode: 'add', open: false }; ui.addedNote = '';
    return A.setupNext({ dataset: { to: 'invite' } });
  },
  kidDiscardContinue() { closeSheet(); ui.kidForm = { mode: 'add', open: false }; ui.addedNote = ''; return A.setupNext({ dataset: { to: 'invite' } }); },
  removeKidAsk(el) {
    const k = S.kids[el.dataset.k]; if (!k) return true;
    sheet(`<div class="sheet-h"><b>Remove ${esc(k.name)}?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
      <p class="muted">${esc(k.name)} has no money activity yet, so ${esc(k.name)} can simply be taken out. You can add ${esc(k.name)} again any time. Once money moves, a kid can't be removed.</p>
      <button class="btn primary wide danger-btn" data-act="removeKid" data-k="${esc(k.id)}">Remove ${esc(k.name)}</button>
      <p class="quiet-undo"><button type="button" class="link" data-act="closeSheet">Keep ${esc(k.name)}</button></p>`);
    return true;
  },
  async removeKid(el) {
    const k = S.kids[el.dataset.k]; const nm = k ? k.name : 'Kid';
    const res = await api('removeKid', { args: { kid: el.dataset.k } });
    if (res.state) S = res.state;
    closeSheet(); ui.kidForm = { mode: 'add', open: true }; ui.addedNote = ''; toast(nm + ' removed');
  },
  setupFinish() { ui.screen = 'parent'; ui.ptab = 'overview'; ui.setupStep = ''; ui.inviteRec = null; scrollTo(0, 0); queueRememberPrompt(700); },
  addKidSheet() { sheet(`<div class="sheet-h"><b>Add a kid</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>${kidForm(null)}`); return true; },
  editKidSheet(el) { const k = S.kids[el.dataset.k]; if (!k) return true; sheet(`<div class="sheet-h"><b>Edit ${esc(k.name)}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>${kidForm(k, { form: 'editKid' })}`); return true; },
  async inviteSheet() {
    const rec = (await api('createInvite')).result;
    sheet(`<div class="sheet-h"><b>Invite a parent</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>${inviteBlock(rec)}`);
    drawInviteQr(); return true;
  },
  async shareInvite(el) {
    const url = el.dataset.link;
    try { if (navigator.share) { await navigator.share({ title: 'Join our Centsible Kids', text: 'Join our family Centsible Kids:', url }); return true; } } catch (e) { if (e && e.name === 'AbortError') return true; }
    return A.copyInvite(el);
  },
  async copyInvite(el) { try { await navigator.clipboard.writeText(el.dataset.link); toast('Link copied 📋'); } catch (e) { toast('Copy this link: ' + el.dataset.link); } return true; },
  pickParent(el) {
    const p = S.parents.find(p => p.id === el.dataset.p);
    if (isReal()) { ui.parentPick = p; ui.screen = 'parentCode'; ui.pin = ''; ui.pinErr = ''; return; }
    ui.parent = p; ui.screen = 'parent'; ui.ptab = 'overview';
  },
  key(el) { return pinEntry(el.dataset.v); },
  tab(el) { ui.tab = el.dataset.t; ui.stmt = null; ui.charity = null; ui.kidHistory = false; scrollTo(0, 0); },
  taskHistory(el) { if (ui.screen === 'kid' || parentPeek()) { ui.kidHistory = true; ui.tab = 'chores'; } else { ui.ptab = 'history'; } scrollTo(0, 0); },
  taskHistoryBack() { if (ui.screen === 'kid' || parentPeek()) { ui.kidHistory = false; ui.tab = 'chores'; } else { ui.ptab = 'chores'; } scrollTo(0, 0); },
  ptab(el) { ui.ptab = el.dataset.t; scrollTo(0, 0); },
  kidSettings() { kidSettingsSheet(); return true; },
  openGrow() { ui.tab = 'grow'; ui.stmt = null; scrollTo(0, 0); },
  kidStmts() { closeSheet(); ui.tab = 'stmts'; ui.stmt = null; scrollTo(0, 0); },
  kidSettingsBack() { ui.tab = 'home'; ui.stmt = null; scrollTo(0, 0); setTimeout(kidSettingsSheet, 0); },
  changePinSheet() { changePinSheet(); return true; },
  async dismissNotices() { const r = await api('dismissNotices'); if (r.state) S = r.state; },
  pMoveMoney(el) { moveSheetP(el.dataset.k || ui.pKid); return true; },
  mmSwap(el) { const f = el.closest('form'); const a = (f.querySelector('input[name=from]:checked') || {}).value, b = (f.querySelector('input[name=to]:checked') || {}).value; if (b === 'give') return true; const r1 = f.querySelector(`input[name=from][value=${b}]`), r2 = f.querySelector(`input[name=to][value=${a}]`); if (r1 && r2) { r1.checked = true; r2.checked = true; mmRefresh(f); } return true; },
  pPreview() { ui.pPreview = true; ui.tab = 'home'; scrollTo(0, 0); },
  pAdmin() { ui.pPreview = false; ui.tab = 'home'; ui.stmt = null; ui.charity = null; scrollTo(0, 0); },
  pStmts() { ui.pPreview = true; ui.tab = 'stmts'; ui.stmt = null; scrollTo(0, 0); },
  pRules() { ruleSheet('allowance'); return true; },
  pDevices(el) { devicesSheet(el.dataset.k || ui.pKid); return true; },
  openPKid(el) { ui.pPreview = false; ui.pKid = el.dataset.k; ui.tab = 'home'; ui.stmt = null; ui.charity = null; ui.weeklySave = null; ui.pMoney = { ...(ui.pMoney || {}), kid: el.dataset.k }; scrollTo(0, 0); },
  closePKid() { ui.pPreview = false; ui.pKid = null; ui.tab = 'home'; ui.stmt = null; ui.charity = null; ui.weeklySave = null; ui.ptab = 'overview'; scrollTo(0, 0); },
  parentHome() { ui.pKid = null; ui.tab = 'home'; ui.stmt = null; ui.charity = null; ui.ptab = 'overview'; scrollTo(0, 0); },
  more(el) { ui.more[el.dataset.k] = true; },
  async split(el) { if (ui.busy) return true; const k = S.kids[ui.kid], pct = Math.max(0, Math.min(100, k.savePct + +el.dataset.d)); if (isReal()) { k.savePct = pct; render(); } await act('setSplit', { pct }); },
  askSpend() {
    const sp = bal(ui.kid, 'spend'); if (sp <= 0) { toast('Nothing in Spend to take out yet'); return true; }
    const opt = m => `<button type="button" class="wd-opt" data-act="wdMethod" data-m="${m}"><span class="wd-ic" aria-hidden="true">${E.WITHDRAW_METHODS[m].emoji}</span><span><b>${E.WITHDRAW_METHODS[m].label}</b><small>${esc(E.WITHDRAW_METHODS[m].blurb(kidWho()))}</small></span><span class="chev" aria-hidden="true">›</span></button>`;
    sheet(`<div class="sheet-h"><b>Take out money</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><div class="wd-bal"><small>Available in Spend</small><b>${fmt(sp)}</b></div><div class="wd-opts">${opt('cash')}${opt('buy')}</div><p class="fine">The money leaves Spend right away. Save and your lockups are not touched.</p>`); return true;
  },
  wdMethod(el) {
    const m = el.dataset.m === 'buy' ? 'buy' : 'cash', sp = bal(ui.kid, 'spend'), M = E.WITHDRAW_METHODS[m];
    sheet(`<div class="sheet-h"><button class="back" data-act="askSpend" aria-label="Back">‹</button><b>${M.emoji} ${M.label}</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><div class="wd-bal"><small>Available in Spend</small><b>${fmt(sp)}</b></div>
      <form data-form="spendReq" class="form"><input type="hidden" name="method" value="${m}">
      ${m === 'buy' ? '<label>What do you want to buy?</label><input name="what" maxlength="40" placeholder="Slime, a book, ice cream…" required>' : ''}
      <label>${m === 'buy' ? 'How much will it cost?' : 'How much?'}</label>${amtField('amt', sp)}
      ${m === 'cash' ? '<label>What for? <small>(optional)</small></label><input name="what" maxlength="40" placeholder="Allowance for the fair…">' : ''}
      <p class="form-err" role="alert"></p><p class="fine">${esc(M.blurb(kidWho()))}.</p><button class="btn primary wide" type="submit">${m === 'buy' ? 'Ask ' + esc(kidWho()) + ' to buy it' : 'Take out cash'}</button></form>`); return true;
  },
  ruleEdit(el) { ruleSheet(el.dataset.g); return true; },
  insSet(el) { const st = insState(), g = el.dataset.g, v = el.dataset.v; st[g] = v; if (g === 'kid' && v !== 'all') st.view = 'jars'; if (g === 'kid' && v === 'all') st.view = 'kids'; },
  tipToggle(el) {
    const t = el.closest('.tip'), open = !t.classList.contains('open');
    document.querySelectorAll('.tip.open').forEach(x => { x.classList.remove('open'); const b = x.querySelector('.tip-b'); if (b) b.setAttribute('aria-expanded', 'false'); });
    if (open) { t.classList.add('open'); el.setAttribute('aria-expanded', 'true'); tipFit(t); }
    return true;
  },
  ruleTab(el) {
    const sec = document.getElementById('rules-' + el.dataset.t); if (!sec) return true;
    const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    sec.scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'start' });
    setRuleTab(el.dataset.t); ruleTabHold = Date.now() + 900; return true;
  },
  stpInc(el) { const r = stpRoot(el); const v = r.dataset.val; stpSet(r, v === '' ? +r.dataset.family + +r.dataset.step : +v + +r.dataset.step); return true; },
  stpDec(el) { const r = stpRoot(el); const v = r.dataset.val; stpSet(r, v === '' ? Math.max(0, +r.dataset.family - +r.dataset.step) : +v - +r.dataset.step); return true; },
  stpSet(el) { stpSet(stpRoot(el), +el.dataset.v); return true; },
  stpClear(el) { stpSet(stpRoot(el), null); return true; },
  stpEdit(el) {
    const r = stpRoot(el), money = r.dataset.kind === 'money', cur = r.dataset.val === '' ? r.dataset.family : r.dataset.val;
    const inp = document.createElement('input'); inp.className = 'stp-in'; inp.setAttribute('inputmode', money ? 'decimal' : 'numeric'); inp.size = 7; inp.autocomplete = 'off'; inp.setAttribute('aria-label', r.dataset.label + ', type an exact amount');
    inp.value = money ? (+cur / 100).toFixed(2) : String(cur);
    el.replaceWith(inp); inp.focus(); inp.select();
    let fin = false; const done = ok => { if (fin || !inp.isConnected) return; fin = true; if (ok) { const n = money ? E.parseCents(inp.value.trim()) : parseInt(inp.value, 10); if (n !== null && Number.isFinite(n)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'stp-v'; b.dataset.act = 'stpEdit'; inp.replaceWith(b); stpSet(r, n); return; } } const b = document.createElement('button'); b.type = 'button'; b.className = 'stp-v'; b.dataset.act = 'stpEdit'; inp.replaceWith(b); stpPaint(r); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } });
    inp.addEventListener('blur', () => done(true));
    return true;
  },
  rateStep(el) { const r = el.closest('.rate'); ratePaint(r, +r.querySelector('input[type=hidden]').value + +el.dataset.d); return true; },
  rateStop(el) { ratePaint(el.closest('.rate'), +el.dataset.v); return true; },
  wdReceipt(el) { const r = S.requests.find(x => x.id === +el.dataset.r); if (r) receiptSheet(E.withdrawalReceipt(S, r), false); return true; },
  wdSheet(el) { withdrawalSheet(+el.dataset.r); return true; },
  async handOver(el) { await act('handOver', { id: +el.dataset.r }); const r = S.requests.find(x => x.id === +el.dataset.r); closeSheet(); toast('Marked handed over' + (r ? ' · ' + fmt(r.cents) + ' to ' + S.kids[r.kid].name : '') + ' ✓'); },
  undoWdAsk(el) { const r = S.requests.find(x => x.id === +el.dataset.r); if (!r) return true; const k = S.kids[r.kid]; sheet(`<div class="sheet-h"><b>Undo this withdrawal?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p>${fmt(r.cents)} for “${esc(r.what || 'Cash withdrawal')}” goes back into ${esc(k.name)}'s Spend. Use this for mistakes, like a wrong amount.</p><div class="actions"><button class="btn danger" data-act="undoWd" data-r="${r.id}">Put it back</button><button class="btn" data-act="closeSheet">Keep it</button></div>`); return true; },
  async undoWd(el) { await act('undoWithdrawal', { id: +el.dataset.r }); closeSheet(); toast('Put back in Spend ↩️'); },
  toSave() { const k = ui.kid; sheet(`<div class="sheet-h"><b>🌱 Move to Save</b><button class="x" data-act="closeSheet">×</button></div><form data-form="moveSpend" class="form"><label>How much?</label>${amtField('amt', bal(k, 'spend'))}<p class="form-err" role="alert"></p><p class="fine">Moving to Save is instant. Save earns interest each month.</p><button class="btn primary wide" type="submit">Move it</button></form>`); return true; },
  askMove() { const k = ui.kid, max = E.movableSave(S, k); sheet(`<div class="sheet-h"><b>⏳ Move Save → Spend</b><button class="x" data-act="closeSheet">×</button></div><form data-form="moveSave" class="form"><label>How much?</label>${amtField('amt', max)}<p class="form-err" role="alert"></p><p class="info">You'll wait <b>${S.settings.coolingDays} days</b> (until ${fmtDay(S.today + S.settings.coolingDays)}). The money stays in Save and keeps earning. Then you pick: move it or cancel.</p><button class="btn primary wide" type="submit">Start the wait</button></form>`); return true; },
  newGoal() { goalSheet(null); return true; },
  editGoal(el) { const g = S.goals.find(x => x.id === +el.dataset.g); if (g) goalSheet(g); return true; },
  gpCat(el) { const f = document.getElementById('gp-form'); f.dataset.cat = el.dataset.c; const q = document.getElementById('gp-q'); if (q) q.value = ''; gpGrid(f); return true; },
  gpPick(el) { const f = document.getElementById('gp-form'); f.querySelector('input[name=emoji]').value = el.dataset.e; gpPhoto(f, null, false); gpPreview(f); gpGrid(f); return true; },
  gpBg(el) { const f = document.getElementById('gp-form'); f.querySelector('input[name=bg]').value = el.dataset.v; gpPreview(f); f.querySelectorAll('.gp-sw').forEach(b => b.classList.toggle('on', b === el)); return true; },
  gpPhotoBtn(el) { const f = document.getElementById('gp-form'); const i = f.querySelector(el.dataset.cam ? 'input[data-gp-file=cam]' : 'input[data-gp-file=pick]'); if (i) i.click(); return true; },
  gpPhotoClear() { const f = document.getElementById('gp-form'); gpPhoto(f, null, true); gpPreview(f); return true; },
  delGoalAsk(el) { const g = S.goals.find(x => x.id === +el.dataset.g); if (!g) return true; sheet(`<div class="sheet-h"><b>Delete ${esc(g.name)}?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p>Your money stays in Save. Only the goal goes away.</p><div class="actions"><button class="btn danger" data-act="delGoal" data-g="${g.id}">Delete goal</button><button class="btn" data-act="closeSheet">Keep it</button></div>`); return true; },
  async delGoal(el) { await act('removeGoal', { id: +el.dataset.g }); closeSheet(); toast('Goal deleted. Your money is still in Save.'); },
  /** ▲/▼ on a goal: swap it with its neighbour, show it at once, then save. Put it back if the bank says no. */
  async goalMove(el) {
    const kid = el.dataset.k, gid = +el.dataset.g, d = +el.dataset.d, had = document.activeElement === el;
    const ids = E.goalsFor(S, kid).map(g => g.id), i = ids.indexOf(gid), j = i + d;
    if (i < 0 || j < 0 || j >= ids.length) return true;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const before = S.goals.map(g => ({ ...g }));
    ids.forEach((id, n) => { const g = S.goals.find(x => x.id === id); if (g) g.order = n; });
    ui.goalFlash = gid; render(); goalFocus(gid, d, had);
    clearTimeout(goalMoveT); goalMoveT = setTimeout(() => { ui.goalFlash = null; }, 900);
    try { await act('reorderGoals', { kid, ids }); } catch (e) { S.goals = before; throw e; }
    render(); goalFocus(gid, d, had); return true;
  },
  async confirmMove(el) { const m = S.moves.find(x => x.id === +el.dataset.m); await act('confirmMove', { id: m.id }); toast('Moved ' + fmt(m.cents) + ' to Spend ✅'); },
  async cancelMove(el) { await act('cancelMove', { id: +el.dataset.m }); toast('Okay — it stays in Save 🌱'); },
  openStmt(el) { ui.stmt = el.dataset.key; scrollTo(0, 0); },
  pickStmtMonth(el) { ui.stmt = el.value || el.dataset.key; scrollTo(0, 0); },
  toggleStatementEmails(el) {
    const on = !!el.checked;
    return act('updateSettings', { patch: { statementEmailsOn: on } }).then(() => {
      toast(on ? 'Monthly statement emails turned on.' : 'Monthly statement emails turned off.');
    });
  },
  async sendStatementPreview() {
    if (!isReal() || !sess) { toast('Sign in to send a preview email.', true); return true; }
    try {
      const r = await apiCall('sendStatementPreview', { token: sess.token, args: {} });
      const res = r.result || {};
      toast(`Preview sent to ${res.to || 'your email'} (${res.sent || 0} for ${res.month ? E.monthLabel(res.month) : 'last month'})`);
    } catch (e) { handleErr(e); }
    return true;
  },
  closeStmt() { ui.stmt = null; },
  print() { window.print(); return true; },
  async decide(el) { const ok = el.dataset.ok === '1'; const r = S.requests.find(x => x.id === +el.dataset.r); await act('decideRequest', { id: +el.dataset.r, approve: ok, note: ok ? '' : 'Maybe later!' }); toast(ok ? 'Approved — taken from the gift envelope 🎁' : 'Declined (kid sees “Not this time”)'); },
  payOut(el) {
    const cid = el.dataset.c; const r = E.readyToDonate(S).find(x => String(x.charityId) === String(cid)); if (!r) return true;
    const ch = (S.charities || []).find(c => String(c.id) === String(cid)) || { id: cid };
    const url = E.donateUrl(ch, r.cents);
    ui.payConfirm = { charityId: cid, cents: r.cents, name: r.name, emoji: r.emoji, url };
    try { window.open(url, '_blank', 'noopener'); } catch (e) {}
    showPayConfirm(); return true;
  },
  async paidYes() {
    const pc = ui.payConfirm; if (!pc) return true;
    await act('markPaid', { charityId: pc.charityId, cents: pc.cents });
    ui.payConfirm = null; closeSheet(); toast('Marked paid. Thank you for giving 💛'); return;
  },
  paidNot() { ui.payConfirm = null; closeSheet(); toast('No problem — it stays in Ready to donate'); return true; },
  async decideDon(el) { const ok = el.dataset.ok === '1'; await act('decideDonate', { id: +el.dataset.d, donate: ok }); toast(ok ? 'Approved — it\'s in Ready to donate' : 'Not now — the money went back to Give'); },
  givingAll(el) { ui.givingAll = ui.givingAll === el.dataset.k ? null : el.dataset.k; },
  async takeBackDon(el) { await act('cancelDonate', { id: +el.dataset.d }); toast('Taken back — the money is in Give again ↩️'); },
  async decideSib(el) { const ok = el.dataset.ok === '1'; await act('decideSibling', { id: +el.dataset.r, accept: ok }); toast(ok ? 'Paid your sister 💌' : 'Okay, not this time'); },
  sibSend() { const sis = sister(ui.kid), max = bal(ui.kid, 'spend'); sheet(`<div class="sheet-h"><b>💌 Send to ${esc(sis.name)}</b><button class="x" data-act="closeSheet">×</button></div><form data-form="sibSend" class="form"><label>How much? <small>from Spend, instant</small></label>${amtField('amt', max)}<label>What's it for? <small>(optional)</small></label><input name="note" maxlength="40" placeholder="For sharing stickers"><p class="form-err" role="alert"></p><p class="info">This comes out of your Spend right away and shows up in ${esc(sis.name)}'s Spend.</p><button class="btn primary wide" type="submit">Send to ${esc(sis.name)}</button></form>`); return true; },
  sibAsk() { const sis = sister(ui.kid); sheet(`<div class="sheet-h"><b>💌 Ask ${esc(sis.name)} to pay you</b><button class="x" data-act="closeSheet">×</button></div><form data-form="sibAsk" class="form"><label>How much?</label>${amtField('amt', 2000)}<label>What for?</label><input name="what" maxlength="40" placeholder="Ice cream I bought you" required><p class="form-err" role="alert"></p><p class="fine">${esc(sis.name)} can accept or decline. A parent does not have to approve it.</p><button class="btn primary wide" type="submit">Send the ask</button></form>`); return true; },
  toGive(el) { const from = el.dataset.from, max = from === 'save' ? E.movableSave(S, ui.kid) : bal(ui.kid, from); sheet(`<div class="sheet-h"><b>💛 Move ${from === 'save' ? 'Save' : 'Spend'} → Give</b><button class="x" data-act="closeSheet">×</button></div><form data-form="toGive" class="form"><input type="hidden" name="from" value="${from}"><label>How much?</label>${amtField('amt', max)}<p class="form-err" role="alert"></p><p class="info">${from === 'save' ? 'This leaves Save right away and <b>stops earning interest</b>.' : 'This leaves Spend right away.'} Parents can match money you give from your own money.</p><button class="btn primary wide" type="submit">Move to Give</button></form>`); return true; },
  askGift(el) { const env = S.envelopes.find(e => e.id === +el.dataset.e), who = S.kids[env.forKid], max = E.envBalance(S, env.id); sheet(`<div class="sheet-h"><b>🎁 Spend from ${esc(env.title)}</b><button class="x" data-act="closeSheet">×</button></div><form data-form="giftSpend" class="form"><input type="hidden" name="env" value="${env.id}"><label>How much?</label>${amtField('amt', max)}<label>What is the gift?</label><input name="what" maxlength="40" placeholder="A dinosaur book" required><p class="form-err" role="alert"></p><p class="info">A parent has to say yes. ${esc(who.name)} won't see this envelope.</p><button class="btn primary wide" type="submit">Ask to spend it</button></form>`); return true; },
  openCharity(el) { ui.charity = el.dataset.id; ui.tab = 'give'; scrollTo(0, 0); },
  backGive() { ui.charity = null; ui.tab = 'give'; scrollTo(0, 0); },
  openCharitySite(el) { const u = el.dataset.url; if (u) window.open(u, '_blank', 'noopener'); return true; },
  startDonate(el) {
    const raw = (S.charities || []).find(c => String(c.id) === String(el.dataset.id || ui.charity));
    const ch = E.enrichCharity(raw); if (!ch) return true;
    const give = E.giveSplit(S, ui.kid);
    const spend = bal(ui.kid, 'spend'), save = E.movableSave(S, ui.kid);
    const directOk = canGiveFromSave();
    const sources = [
      ['give', '💛 Already in Give', give.total, true, 'Already set aside for giving'],
      ['spend', '💸 Spend', spend, directOk, directOk ? 'Leaves Spend right away' : 'Needs a bank update from a parent'],
      ['save', '🌱 Save', save, directOk, directOk ? 'Leaves Save right away — no 14-day wait' : 'Needs a bank update from a parent'],
    ];
    if (give.total <= 0 && spend <= 0 && save <= 0) { toast('Add some money to Spend, Save, or Give first.', true); return true; }
    const def = sources.find(x => x[3] && x[2] > 0) || sources[0];
    const preview = (cents, from) => {
      // the same computation the server uses when it holds the money (moving from Spend/Save first makes it the kid's own money)
      const kidC = from === 'give' ? Math.min(cents, give.fromKid) : cents;
      const match = E.matchEstimate(S, ui.kid, kidC);
      return 'You give ' + fmt(cents) + (match ? ' + ' + kidWho() + ' adds ' + fmt(match) + ' = ' + fmt(cents + match) : '') + ' to ' + ch.name + '. ' + fmt(cents) + ' leaves ' + ({ give: 'Give', spend: 'Spend', save: 'Save' })[from] + ' right now.';
    };
    const radios = sources.map(([id, label, max, ok]) => `<label class="src ${!ok || max <= 0 ? 'off' : ''}"><input type="radio" name="from" value="${id}" ${id === def[0] ? 'checked' : ''} ${!ok || max <= 0 ? 'disabled' : ''}><span><b>${label}</b> ${fmt(max)}</span></label>`).join('');
    sheet(`<div class="sheet-h"><b>💛 Give to ${esc(ch.name)}</b><button class="x" data-act="closeSheet">×</button></div>
      <form data-form="donate" class="form"><input type="hidden" name="cid" value="${esc(ch.id)}">
      <label>Give from</label><div class="src-list">${radios}</div>
      ${directOk ? '' : '<p class="fine">Giving straight from Spend or Save needs a bank update. You can still move money into Give first, then donate.</p>'}
      <label>How much?</label><div id="don-amt">${amtField('amt', def[2])}</div>
      <p class="info" id="don-preview">${def[2] ? esc(preview(Math.min(def[2], 500) || def[2], def[0])) : ''}</p>
      <p class="form-err" role="alert"></p>
      <p class="fine" id="don-note">${def[4]}. ${esc(kidWhoCap())} says yes, then pays the charity for real. If it is “not now”, your money goes back to Give.</p>
      <button class="btn primary wide" type="submit">Ask to donate</button></form>`);
    const form = document.querySelector('#sheet-root form[data-form=donate]');
    let lastFrom = def[0];
    const refresh = ev => {
      const from = (form.querySelector('input[name=from]:checked') || {}).value || 'give';
      const src = sources.find(x => x[0] === from) || def;
      if (from !== lastFrom) {
        lastFrom = from;
        const box = document.getElementById('don-amt');
        const prev = form.querySelector('input[name=amt]') && form.querySelector('input[name=amt]').value;
        if (box) box.innerHTML = amtField('amt', src[2]);
        const inp2 = form.querySelector('input[name=amt]');
        if (inp2 && prev) inp2.value = prev;
      }
      const inp = form.querySelector('input[name=amt]');
      const c = E.parseCents(inp && inp.value);
      const p = document.getElementById('don-preview');
      const n = document.getElementById('don-note');
      if (p && c && c > 0) p.textContent = preview(c, from);
      if (n) n.textContent = src[4] + '. ' + kidWhoCap() + ' says yes, then pays the charity for real. If it is “not now”, your money goes back to Give.';
    };
    form.addEventListener('input', refresh);
    form.addEventListener('change', refresh);
    return true;
  },
  pickCharity(el) { return A.openCharity(el); },
  editCharity(el) {
    const c = el.dataset.id ? E.enrichCharity(S.charities.find(x => String(x.id) === String(el.dataset.id))) : { name: '', emoji: '💛', blurb: '' };
    sheet(`<div class="sheet-h"><b>${c.id ? 'Edit a place to give' : 'New place to give'}</b><button class="x" data-act="closeSheet">×</button></div>
      <form data-form="charity" class="form">${c.id ? `<input type="hidden" name="id" value="${esc(c.id)}">` : ''}
      <label>Picture</label><div class="emojis">${['🐾','🍋','🌟','📚','🍎','🏞️','💛','🌳','🏥','🎨','⭐'].map(e => `<label><input type="radio" name="emoji" value="${e}" ${e === (c.emoji || '💛') ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div>
      <label>Name</label><input name="name" maxlength="40" value="${esc(c.name || '')}" required>
      <label>Kid-friendly description</label><input name="blurb" maxlength="120" value="${esc(c.blurb || '')}" placeholder="They help kids in a simple way." required>
      <p class="form-err" role="alert"></p><button class="btn primary wide" type="submit">Save card</button></form>`);
    return true;
  },
  async delCharity(el) { await act('removeCharity', { id: el.dataset.id }); toast('Removed'); },

  pAction(el) { const f = el.closest('form'), fd = new FormData(f); ui.pMoney = { kid: fd.get('kid'), action: fd.get('action') }; },
  openDeposit() { moneySheet({ action: 'deposit', kid: ui.pKid || (ui.pMoney && ui.pMoney.kid) }); return true; },
  openChores() { moneySheet({ action: 'deposit', type: 'chores', kid: ui.pKid || (ui.pMoney && ui.pMoney.kid) }); return true; },
  openWithdraw() { moneySheet({ action: 'withdraw', kid: ui.pKid || (ui.pMoney && ui.pMoney.kid) }); return true; },
  openGiftEnv() { giftEnvSheet(); return true; },
  openAddGive() { addGiveSheet(); return true; },
  fill(el) { const i = el.closest('form').querySelector('input[name=amt]'); i.value = el.dataset.v; i.focus(); i.dispatchEvent(new Event('input', { bubbles: true })); return true; },
  demoMenu() { return settingsMenu(); },
  settingsMenu() { return settingsMenu(); },
  switchUser() { switchUserSheet(); return true; },
  starGrant(el) { if (ui.screen !== 'parent') return true; starGrantSheet('parent', el && el.dataset && el.dataset.k); return true; },
  kioskStar() { if (ui.screen !== 'board') return true; starGrantSheet('kiosk'); return true; },
  starPreset(el) {
    // Picking a preset only marks it; anything typed in the details box stays as it is. Tap again to unpick.
    const f = el.closest('form'); if (!f) return true;
    const on = !el.classList.contains('on');
    f.querySelectorAll('.star-presets .chip-btn').forEach(b => { const sel = on && b === el; b.classList.toggle('on', sel); b.setAttribute('aria-pressed', sel ? 'true' : 'false'); });
    f.elements.preset.value = on ? el.dataset.t : '';
    starComboPaint(f);
    return true;
  },
  starHistory(el) { const kid = (el && el.dataset && el.dataset.k) || ui.kid; starHistorySheet(kid, ui.screen === 'parent' || !!parentPeek()); return true; },
  starHistoryAll() { starHistorySheet(null, true); return true; },
  starUndoAsk(el) { if (ui.screen !== 'parent') return true; const x = starRowsFor(null).find(r => r.id === el.dataset.id); if (!x) return true; const k = S.kids[x.kid]; sheet(`<div class="sheet-h"><b>Undo this star?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p>${k ? esc(k.name) + ': ' : ''}“${esc(x.reason)}”</p><p class="muted">It stays in the star history, marked Undone, and no longer counts.${x.settled && x.paidCents ? ' The ' + fmt(x.paidCents) + ' already paid for it is taken back.' : ''}</p><div class="actions"><button class="btn danger" data-act="starUndo" data-id="${esc(x.id)}">Undo star</button><button class="btn" data-act="closeSheet">Cancel</button></div>`); return true; },
  async starUndo(el) { if (ui.screen !== 'parent') return true; await act('undoStar', { starId: el.dataset.id }); closeSheet(); toast('Star undone'); return true; },
  parentMenu() { if (ui.screen !== 'parent') return true; parentMenuSheet(); return true; },
  parentHandKid() { switchUserSheet(); return true; },
  /** Menu Lock: always ends the parent session on the server too, and always lands on "Who's using Centsible?" (also on a remembered device, so the Family kiosk is one tap away). */
  parentLock() {
    closeSheet();
    if (!isReal()) { ui.parent = null; ui.pKid = null; ui.screen = 'home'; ui.pin = ''; ui.pinErr = ''; render(); return true; }
    if (sess && sess.role === 'parent') lockNow('');
    ui.screen = 'home'; ui.kid = null; ui.parent = null; ui.pKid = null; ui.pin = ''; ui.pinErr = ''; ui.parentPick = null; render();
    return true;
  },
  /** Menu "Open Family Kiosk": ends the parent session exactly like Lock (server logout + saved session cleared), then opens the kiosk board with no session. */
  parentOpenKiosk() {
    if (ui.screen !== 'parent') return true;
    closeSheet();
    if (isReal() && sess && sess.role === 'parent') lockNow('');
    ui.parent = null; ui.pKid = null; ui.kid = null;
    return A.openBoard();
  },
  /** Kid switcher "Parent login": ends the kid session, then the parent PIN / sign-in. */
  kidParentLogin() {
    closeSheet();
    if (isReal() && sess) { const t = sess.token; apiCall('logout', { token: t }).catch(() => {}); sess = null; setJSON(SESSION_KEY, null); ui.identities = null; try { S = profileState(profiles); } catch (e) {} }
    ui.kid = null; ui.boardMode = false;
    return A.parentLogin();
  },
  /** Kid switcher "Family Kiosk": ends the kid session (openBoard logs it out), then opens the kiosk board. */
  kidOpenKiosk() {
    if (ui.screen !== 'kid') return true;
    closeSheet();
    ui.kid = null;
    return A.openBoard();
  },
  pickWho(el) { closeSheet(); A.home(); A.pickKid(el); },
  pickWhoParent(el) {
    closeSheet();
    if (!isReal()) return A.parentLogin();
    if (sess) { const t = sess.token; apiCall('logout', { token: t }).catch(() => {}); sess = null; setJSON(SESSION_KEY, null); ui.identities = null; try { S = profileState(profiles); } catch (e) {} }
    ui.kid = null; ui.pin = ''; ui.pinErr = ''; ui.parentPick = null;
    ui.screen = remOk() && (!rem.parent || rem.parent === el.dataset.p) ? 'parentCode' : 'parentSignIn';
  },
  signOutDeviceAsk() { sheet(`<div class="sheet-h"><b>Sign out of this device?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p>You will need Google to open parent mode here again. Kids can still pick their name and use their PINs on this device.</p><div class="actions"><button class="btn danger" data-act="signOutDevice">Sign out of this device</button><button class="btn" data-act="closeSheet">Cancel</button></div>`); return true; },
  signOutDevice() { const t = rem && rem.token; if (t) apiCall('forgetRemembered', { args: { rememberToken: t } }).catch(() => {}); clearRemember(); if (sess) apiCall('logout', { token: sess.token }).catch(() => {}); sess = null; setJSON(SESSION_KEY, null); ui.identities = null; ui.parent = null; ui.pKid = null; try { S = profileState(profiles); } catch (e) {} closeSheet(); ui.screen = 'home'; toast('Signed out of this device'); },
  useGoogle() { ui.screen = 'parentSignIn'; ui.pin = ''; ui.pinErr = ''; },
  async notYou() { const t = rem && rem.token; clearRemember(); if (t) apiCall('forgetRemembered', { args: { rememberToken: t } }).catch(() => {}); ui.screen = 'home'; ui.pin = ''; ui.pinErr = ''; toast('Signed out on this device'); },
  rememberNow() { rememberSheet(); return true; },
  changeParentPinSheet() { changeParentPinSheet(); return true; },
  lockNowBtn() { if (remOk()) lockNow('Locked 🔒'); else toast('Remember this device first to use the PIN lock.'); return true; },
  setAutoLock(el) { setJSON(AUTOLOCK_KEY, +el.dataset.m); toast('Locks after ' + (+el.dataset.m === 60 ? '1 hour' : el.dataset.m + ' minutes') + ' away'); },
  pDevList() { pDevListSheet(); return true; },
  async revokePDev(el) { const mine = rem && el.dataset.id === rem.rid; await api('revokeParentDevice', { args: { id: el.dataset.id } }); if (mine) { clearRemember(); closeSheet(); toast('This device is no longer remembered. Sign in with Google next time.'); return; } toast('Device revoked'); pDevListSheet(); return true; },
  signOutAllAsk() { sheet(`<div class="sheet-h"><b>Sign out everywhere?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p>Every device you remembered will need Google again, including this one.</p><div class="actions"><button class="btn danger" data-act="signOutAll">Sign out everywhere</button><button class="btn" data-act="closeSheet">Cancel</button></div>`); return true; },
  async signOutAll() { await api('signOutEverywhere'); clearRemember(); sess = null; setJSON(SESSION_KEY, null); ui.identities = null; ui.parent = null; ui.pKid = null; closeSheet(); try { S = profileState(profiles); } catch (e) {} ui.screen = 'parentSignIn'; toast('Signed out everywhere'); },
  leaveDemo() {
    closeSheet(); const real = dev && dev.real;
    try { localStorage.removeItem(KEY); localStorage.removeItem(KEY_OLD); } catch (e) {}
    sess = null; setJSON(SESSION_KEY, null); ui.kid = null; ui.parent = null; ui.pKid = null; ui.parentPick = null; ui.pin = ''; ui.pinErr = ''; ui.tour = null;
    if (real && real.v === 2 && real.mode === 'real') { dev = { ...real }; setJSON(DEVICE_KEY, dev); profiles = getJSON(PROFILES_KEY); S = profileState(profiles); ui.screen = 'home'; refreshProfiles(); }
    else { dev = null; setJSON(DEVICE_KEY, null); profiles = null; S = profileState(null); ui.screen = 'welcome'; }
    setSync('ok'); toast('Left the demo');
  },
  useDemo() { closeSheet(); const real = isReal() ? { ...dev, real: undefined } : (dev && dev.real) || null; if (sess) A.home(); dev = { mode: 'demo', demoV: DEMO_V, real }; setJSON(DEVICE_KEY, dev); sess = null; S = freshState(); persist(); ui.screen = 'home'; setSync('ok'); toast('Demo mode — pretend money 🧪'); },
  useReal() { closeSheet(); if (!dev || !dev.real) return A.setupDevice(); dev = { mode: 'real', ...dev.real }; setJSON(DEVICE_KEY, dev); profiles = getJSON(PROFILES_KEY); S = profileState(profiles); ui.kid = null; ui.parent = null; ui.screen = 'home'; refreshProfiles(); },
  setupDevice() { closeSheet(); stopScan(); ui.screen = 'welcome'; ui.kid = null; ui.parent = null; },
  backSettings() { stopPairClock(); ui.screen = 'parent'; ui.ptab = 'settings'; ui.pair = null; },
  scanDevice() { ui.screen = 'scan'; },
  async addDevice() {
    if (isReal() && !canPairQr()) { toast('Adding a device by QR needs a bank update from a parent.', true); return true; }
    await startPair();
  },
  async refreshPair() { await startPair(); return true; },

  refreshNow() { closeSheet(); refresh(); return true; },
  forgetAsk() { sheet(`<div class="sheet-h"><b>Forget this device?</b><button class="x" data-act="closeSheet">×</button></div><p>This signs out and disconnects this device. The bank itself is not changed. A parent can set it up again with a new code.</p><div class="actions"><button class="btn danger" data-act="forget">Forget it</button><button class="btn" data-act="closeSheet">Cancel</button></div>`); return true; },
  forget() { closeSheet(); if (sess) apiCall('logout', { token: sess.token }).catch(() => {}); forgetDevice(); passLenIgnore.clear(); toast('This device is forgotten'); },
  async jobsDry() {
    const r = await act('runJobs', { dryRun: true });
    const list = (r.wouldPost || []).map(x => `<li>${esc(S.kids[x.kid] ? S.kids[x.kid].name : x.kid)}: ${x.type === 'interest' ? '🌱 interest' : '💵 allowance'} to ${x.bucket} ${fmt(x.cents)} <span class="muted">(${esc(x.date)})</span></li>`).join('');
    sheet(`<div class="sheet-h"><b>🧪 Scheduled jobs (dry run)</b><button class="x" data-act="closeSheet">×</button></div><p class="muted">Checked ${esc(r.now.date)} ${String(r.now.hour).padStart(2, '0')}:${String(r.now.minute).padStart(2, '0')} Pacific. Nothing was posted.</p>
      <ul class="summary">${list || '<li>Nothing is due right now — allowance and interest are already up to date.</li>'}${(r.wouldFreeze || []).length ? `<li>📄 Would freeze ${r.wouldFreeze.length} monthly statement(s).</li>` : ''}</ul>
      <p class="fine">Allowance: ${E.DOWS[S.settings.allowanceDow]}s at ${S.settings.allowanceHour || 8}:00. Interest: the 1st of each month, just after midnight.</p><button class="btn primary wide" data-act="closeSheet">OK</button>`);
    return true;
  },
  closeSheet() { closeSheet(); return true; },
  closeSheetBack(el, e) { if (e.target === el) closeSheet(); return true; },
  ff(el) { const ev = el.dataset.n === 'week' ? E.advanceDays(S, 7) : E.advanceMonth(S); persist(); render(); sheet(`<div class="sheet-h"><b>⏩ Now it's ${fmtDayLong(S.today)}</b><button class="x" data-act="closeSheet">×</button></div><p class="demo-note">While time zoomed ahead:</p><ul class="summary">${summarize(ev)}</ul><button class="btn primary wide" data-act="closeSheet">Cool, show me</button>`); return true; },
  resetAsk() { sheet(`<div class="sheet-h"><b>Reset the demo?</b><button class="x" data-act="closeSheet">×</button></div><p>This wipes everything you tried and puts back the starting demo history.</p><div class="actions"><button class="btn danger" data-act="reset">Yes, reset</button><button class="btn" data-act="closeSheet">Cancel</button></div>`); return true; },
  reset() { S = freshState(); persist(); A.home(); closeSheet(); toast('Demo reset ↺'); },
  pickEmoji() {
    const cur = S.kids[ui.kid] && S.kids[ui.kid].emoji;
    const cells = KID_EMOJIS.map(e => `<button type="button" class="emo ${e === cur ? 'on' : ''}" data-act="setEmoji" data-e="${e}" aria-label="Choose ${e}"><span>${e}</span></button>`).join('');
    sheet(`<div class="sheet-h"><b>Pick your picture</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
      <p class="muted">Choose a picture for your bank. You can change it anytime.</p>
      <div class="emoji-grid">${cells}</div>`);
    return true;
  },
  async setEmoji(el) {
    const emoji = el.dataset.e;
    if (!KID_EMOJIS.includes(emoji) || !ui.kid) return true;
    rememberEmoji(ui.kid, emoji);
    closeSheet();
    if (!isReal()) { E.setKidEmoji(S, ui.kid, emoji); persist(); toast('Picture saved'); return; }
    try {
      await act('setKidEmoji', { emoji });
      rememberEmoji(ui.kid, emoji);
      toast('Picture saved');
    } catch (err) {
      // Until the bank script is updated, keep the picture on this device only.
      if (err && (err.code === 'forbidden' || err.code === 'invalid')) toast('Picture saved on this device');
      else throw err;
    }
  },
  themeMenu() { return settingsMenu(); },

  setTheme(el) { try { localStorage.setItem(THEME_KEY, el.dataset.t); } catch (e) {} applyTheme(); closeSheet(); toast(el.dataset.t === 'auto' ? 'Theme follows this device' : 'Theme set to ' + el.dataset.t); if (ui.screen === 'parent' && ui.ptab === 'settings') return; return true; },
  pickParentEmoji(el) {
    const box = el.closest('.parent-emos'); if (!box) return true;
    box.querySelectorAll('.emo').forEach(b => b.classList.toggle('on', b === el));
    const hid = box.querySelector('input[name=emoji]'); if (hid) hid.value = el.dataset.e;
    return true;
  },
  async setParentEmoji(el) {
    const emoji = el.dataset.e;
    if (!PARENT_EMOJIS.includes(emoji)) return true;
    const box = el.closest('.parent-emos'); if (box) { box.querySelectorAll('.emo').forEach(b => b.classList.toggle('on', b === el)); const hid = box.querySelector('input[name=emoji]'); if (hid) hid.value = emoji; }
    if (!isReal()) {
      const p = (S.parents || []).find(x => x.id === (ui.parent && ui.parent.id));
      if (p) { E.setParentEmoji(S, p.id, emoji); ui.parent = p; persist(); toast('Picture saved'); }
      return;
    }
    const res = await act('setParentEmoji', { emoji });
    if (res && res.state) S = res.state;
    ui.parent = (S.parents || []).find(x => x.id === (sess && sess.parent)) || ui.parent;
    toast('Picture saved');
  },
  projSave(el) {
    ui.weeklySave = +el.value;
    if (ui.kid) paintGrow(S.kids[ui.kid]);
    return true;
  },
  projExtra(el) {
    const raw = String(el.value || '').trim();
    if (raw === '') { ui.extraSave = 0; if (ui.kid) paintGrow(S.kids[ui.kid]); return true; }
    const c = E.parseCents(raw);
    if (c === null || c < 0) return true;
    ui.extraSave = Math.min(100000, c);
    if (ui.kid) paintGrow(S.kids[ui.kid]);
    return true;
  },
  projExtraChip(el) {
    ui.extraSave = +el.dataset.v;
    const inp = document.getElementById('grow-extra'); if (inp) inp.value = ui.extraSave ? (ui.extraSave / 100).toFixed(2) : '';
    if (ui.kid) paintGrow(S.kids[ui.kid]);
    return true;
  },
};



function parsePairToken(data) {
  const raw = String(data || '').trim();
  try {
    const u = new URL(raw);
    const t = u.searchParams.get('pair');
    if (t) return t.replace(/[^a-fA-F0-9]/g, '');
  } catch (e) {}
  const m = raw.match(/[?&]pair=([a-fA-F0-9]+)/i);
  return m ? m[1] : '';
}
let scanStream = null, scanTimer = 0, pairClock = 0;
function stopScan() {
  if (scanTimer) cancelAnimationFrame(scanTimer);
  scanTimer = 0;
  if (scanStream) { try { scanStream.getTracks().forEach(t => t.stop()); } catch (e) {} }
  scanStream = null;
}
function stopPairClock() { if (pairClock) clearInterval(pairClock); pairClock = 0; }
function startPairClock() {
  stopPairClock();
  const tick = () => {
    const el = document.getElementById('pair-left');
    const box = document.getElementById('pair-qr');
    if (!ui.pair || !el) return;
    const sec = Math.max(0, Math.ceil((ui.pair.exp - Date.now()) / 1000));
    el.textContent = sec ? 'Expires in ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') : 'This code expired';
    if (box) box.classList.toggle('expired', sec === 0);
    if (!sec) stopPairClock();
  };
  tick();
  pairClock = setInterval(tick, 250);
}
function drawPairQr() {
  const el = document.getElementById('pair-qr');
  if (!el || !ui.pair || typeof qrcode !== 'function') return;
  try {
    const qr = qrcode(0, 'M');
    qr.addData(pairLink(ui.pair.token));
    qr.make();
    el.innerHTML = qr.createSvgTag(8, 2);
  } catch (e) {}
}
async function startScan() {
  stopScan();
  const video = document.getElementById('pair-video');
  const note = document.getElementById('scan-note');
  if (!video) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (note) note.textContent = 'Camera isn’t available on this device. Type the 8-digit code instead.';
    return;
  }
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
    video.srcObject = scanStream;
    video.setAttribute('playsinline', 'true');
    await video.play();
    const canvas = document.createElement('canvas');
    const tick = () => {
      if (!scanStream) return;
      if (video.readyState >= 2 && video.videoWidth && typeof jsQR === 'function') {
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
        if (found && found.data) {
          const token = parsePairToken(found.data);
          if (token) {
            stopScan();
            redeemAndConnect({ token }).then(() => { persist(); render(); }, err => { handleErr(err); persist(); render(); });
            return;
          }
        }
      }
      scanTimer = requestAnimationFrame(tick);
    };
    scanTimer = requestAnimationFrame(tick);
  } catch (e) {
    if (note) note.textContent = 'Camera isn’t available. Type the 8-digit code instead.';
  }
}
function afterRender() {
  if (ui.screen === 'pair') { drawPairQr(); startPairClock(); } else stopPairClock();
  if (ui.screen === 'scan' && !ui.busy) startScan();
  else if (ui.screen !== 'scan') stopScan();
  blurPinKeyboard();
  drawInviteQr(); drawGoogleButton();
  if (ui.tour) drawTour(false); else maybeAutoTour();
}
async function startPair() {
  ui.busy = true; render();
  try {
    const rec = isReal() ? (await api('createPairToken')).result : demoCreatePair();
    if (!rec || !rec.token || !rec.short) throw new Error('Could not make a pairing code. Try again.');
    ui.pair = { token: rec.token, short: rec.short, exp: Date.now() + (rec.expiresIn || 300) * 1000 };
    ui.screen = 'pair';
  } finally { ui.busy = false; }
}
async function redeemAndConnect({ token, short }) {
  if (sess && sess.role === 'parent') throw new Error('This device is signed in as a parent. Scan the code on the kid\'s device instead.');
  ui.busy = true; render();
  try {
    const res = await apiCall('redeemPairToken', { args: { token, short, label: deviceLabel('Kid device') } });
    const r = res && res.result;
    if (!r || !r.deviceToken) throw new Error('That code did not work. Ask a parent for a new one.');
    dev = { mode: 'real', v: 2, apiUrl: apiBase(), familyId: r.familyId, deviceToken: r.deviceToken }; setJSON(DEVICE_KEY, dev);
    sess = null; setJSON(SESSION_KEY, null);
    await refreshProfiles();
    S = profileState(profiles); ui.screen = 'home'; ui.pair = null;
    stopScan();
    try { history.replaceState({}, '', location.pathname + (location.hash || '')); } catch (e) {}
    setSync('ok'); toast('This device is connected 🎉');
  } finally { ui.busy = false; }
}
const deviceLabel = base => { const ua = navigator.userAgent || ''; const kind = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'Browser'; return base + ' · ' + kind; };
function clearSignup() { ui.signup = null; setJSON('piggy-bank-signup-v1', null, sessionStorage); }
function afterKidSaved() { setTimeout(() => { const el = document.getElementById('kids-have'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: tourReduced() ? 'auto' : 'smooth', block: 'start' }); }, 60); }
// is there typed-in, unsaved kid data in the setup form?
function kidFormState() {
  const f = document.querySelector('form.kid-form'); if (!f) return { dirty: false };
  const g = n => (f.querySelector(`[name="${n}"]`) || {}).value || '';
  const editing = f.dataset.form === 'editKid' ? S.kids[g('kid')] : null;
  const name = g('name').trim();
  const dirty = editing ? (name !== editing.name || !!g('pin') || !!g('pin2') || (f.querySelector('input[name=emoji]:checked') || {}).value !== editing.emoji || (f.querySelector('input[name=color]:checked') || {}).value !== editing.color) : !!(name || g('pin') || g('pin2'));
  return { dirty, name, form: f.dataset.form, f };
}
function parentKidName(fd) {
  const v = String(fd.get('kidName') || '').replace(/\s+/g, ' ').trim();
  if (!String(fd.get('parentName') || '').trim()) throw new Error('Type your name.');
  if (!v) throw new Error('Type what your kids call you, like Dad or Mom.');
  return v.slice(0, 20);
}
function kidFields(fd, isNew) {
  const name = String(fd.get('name') || '').trim(), pin = String(fd.get('pin') || ''), pin2 = String(fd.get('pin2') || '');
  if (!name) throw new Error('Type a name.');
  if (isNew || pin || pin2) {
    if (!/^\d{4}$/.test(pin)) throw new Error('The PIN is exactly 4 numbers.');
    if (pin !== pin2) throw new Error('Those two PINs don’t match.');
  }
  const out = { name, emoji: fd.get('emoji'), color: fd.get('color') };
  if (pin) out.pin = pin;
  return out;
}
let appleLoading = null;
function loadAppleJs() {
  if (window.AppleID) return Promise.resolve();
  if (appleLoading) return appleLoading;
  appleLoading = new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';
    s.onload = () => ok(); s.onerror = () => { appleLoading = null; bad(new Error('Could not load Sign in with Apple. Check the Wi-Fi and try again.')); };
    document.head.appendChild(s);
  });
  return appleLoading;
}
async function getAppleSignIn() {
  if (!APPLE_CLIENT_ID) throw new Error('Sign in with Apple is not set up yet.');
  await loadAppleJs();
  const state = newReqId();
  window.AppleID.auth.init({ clientId: APPLE_CLIENT_ID, scope: 'name email', redirectURI: APPLE_REDIRECT_URI || appUrl(), state, usePopup: true });
  let r;
  try { r = await window.AppleID.auth.signIn(); }
  catch (e) { if (e && (e.error === 'popup_closed_by_user' || e.error === 'user_cancelled_authorize')) return null; throw new Error('Apple sign-in did not finish. Try again.'); }
  const idToken = r && r.authorization && r.authorization.id_token;
  if (!idToken) throw new Error('Apple sign-in did not finish. Try again.');
  if (r.authorization.state && r.authorization.state !== state) throw new Error('Apple sign-in did not match. Try again.');
  return { idToken, user: r.user || null };
}
async function appleSignIn() {
  const got = await getAppleSignIn(); if (!got) return;
  const { idToken, user } = got; const r = { user };
  ui.busy = true; render();
  try {
    // Apple only includes the name the very first time someone signs in.
    const res = await apiCall('authOidc', { args: { provider: 'apple', idToken, user: r.user || null } });
    await afterParentAuth(res);
  } finally { ui.busy = false; }
}
async function afterParentAuth(res) {
  if (res.needsFamily) {
    if (ui.invite) {
      // ask for a name and what the kids call her/him before joining
      ui.signup = { token: res.signupToken, name: (res.pending && res.pending.name) || '', invite: ui.invite, exp: Date.now() + 25 * 60 * 1000 };
      setJSON('piggy-bank-signup-v1', ui.signup, sessionStorage);
      ui.screen = 'setup'; ui.setupStep = 'join';
      return ui.invite;
    }
    if (isReal() && dev.familyId) throw new Error('That Apple ID isn’t part of this family bank yet. Ask for an invite.');
    ui.signup = { token: res.signupToken, name: (res.pending && res.pending.name) || '', exp: Date.now() + 25 * 60 * 1000 };
    setJSON('piggy-bank-signup-v1', ui.signup, sessionStorage);
    ui.screen = 'setup'; ui.setupStep = 'family';
    return;
  }
  if (isReal() && dev.familyId && dev.familyId !== res.familyId) {
    apiCall('logout', { token: res.token }).catch(() => {});
    throw new Error('That Apple ID belongs to a different family bank.');
  }
  if (ui.invite) { ui.invite = ''; try { history.replaceState({}, '', location.pathname); } catch (e) {} toast('You already belong to a family bank — signed you in.'); }
  await startParentSession(res);
  ui.screen = 'parent'; ui.ptab = 'overview';
}
async function startParentSession(res) {
  sess = { token: res.token, role: 'parent', parent: res.parent, ttl: res.ttl, exp: Date.now() + ((res.ttl || 3600) - 60) * 1000 }; setJSON(SESSION_KEY, sess);
  const prev = isReal() ? dev : (dev && dev.real) || null;
  dev = { mode: 'real', v: 2, apiUrl: apiBase(), familyId: res.familyId, deviceToken: prev && prev.familyId === res.familyId ? prev.deviceToken : undefined };
  setJSON(DEVICE_KEY, dev);
  const st = await api('state'); S = st.state;
  ui.parent = S.parents.find(p => p.id === res.parent) || { id: res.parent, name: 'Parent', emoji: '🙂' };
  // Let kids log in on this parent's device too ("Switch to kids").
  if (!dev.deviceToken) {
    try {
      const pr = (await api('createPairToken')).result;
      const rd = (await apiCall('redeemPairToken', { args: { token: pr.token, label: deviceLabel('Parent device') } })).result;
      dev.deviceToken = rd.deviceToken; setJSON(DEVICE_KEY, dev);
    } catch (e) {}
  }
  refreshProfiles();
  setSync('ok');
  lastTouchA = 0; touchActive();
  queueRememberPrompt(900);
}
function drawInviteQr() {
  const el = document.getElementById('invite-qr');
  if (!el || el.dataset.drawn || typeof qrcode !== 'function') return;
  try { const qr = qrcode(0, 'M'); qr.addData(el.dataset.link); qr.make(); el.innerHTML = qr.createSvgTag(6, 2); el.dataset.drawn = '1'; } catch (e) {}
}
async function tryPairFromUrl() {
  let token = '';
  try { token = (new URLSearchParams(location.search).get('pair') || '').replace(/[^a-fA-F0-9]/g, ''); } catch (e) {}
  if (!token) return;
  try { await redeemAndConnect({ token }); persist(); render(); }
  catch (err) { handleErr(err); persist(); render(); }
}

/** Remember the family's feature switches on this device so the welcome screen can hide things before sign-in. */
function syncFeatures() {
  if (!isReal() || !S || !S.settings || !profiles || S.role === undefined) return;
  const f = { chores: S.settings.choresOn === true, gifts: S.settings.giftsOn === true }, o = profiles.features || {};
  if (o.chores !== f.chores || o.gifts !== f.gifts) { profiles.features = f; setJSON(PROFILES_KEY, { ...profiles, familyName: ui.familyName }); }
}
function syncDemoBanner() {
  let b = document.getElementById('demo-banner');
  if (!isDemo()) { if (b) b.remove(); document.body.classList.remove('demo-on'); return; }
  if (!b) { b = document.createElement('div'); b.id = 'demo-banner'; b.setAttribute('role', 'status'); b.innerHTML = '<span>🧪 Demo — pretend money</span><button type="button" data-act="leaveDemo">Leave demo</button>'; document.body.prepend(b); }
  document.body.classList.add('demo-on');
}
function render() {
  if (X && ui.screen === 'parent') X.onState();
  syncFeatures(); syncDemoBanner(); if (ui.screen === 'parent' && ui.ptab === 'settings') setTimeout(initRuleTabs, 0);
  if ((ui.ptab === 'chores' || ui.ptab === 'history') && !E.choresOn(S)) ui.ptab = 'overview';
  if (ui.screen === 'board' && !E.choresOn(S) && !(isReal() && !sess && !choresKnownOff())) leaveKiosk();
  applyEmojiOverrides();
  if (!isReal() && S.chores) E.spawnChores(S);
  const app = $('#app'); const scr = ui.screen; let html;
  if (scr === 'welcome') html = viewWelcome(); else if (scr === 'home') html = viewHome(); else if (scr === 'pin') html = viewPin(); else if (scr === 'parentCode') html = viewParentCode(); else if (scr === 'parentWho') html = viewParentWho(); else if (scr === 'pair') html = viewPair(); else if (scr === 'scan') html = viewScan(); else if (scr === 'setup') html = viewSetup(); else if (scr === 'parentSignIn') html = viewParentSignIn();
  else if (scr === 'kid') { const k = S.kids[ui.kid]; html = kidShell(ui.tab === 'give' && ui.charity ? kidCharityDetail(k) : (ui.tab === 'chores' && ui.kidHistory && E.choresOn(S) ? taskHistoryView(k.id) : 0) || (ui.tab === 'chores' && !E.choresOn(S) ? (ui.tab = 'home') : 0, 0) || { home: kidHome, spend: kidSpend, save: kidSave, give: kidGive, grow: kidGrow, chores: kidChores, stmts: kidStmts }[ui.tab](k)); }
  else if (scr === 'board') html = boardView();
  else if (scr === 'admin') html = X.adminView();
  else if (ui.ptab === 'settings') html = parentShell(pSettings());
  else if (ui.ptab === 'chores') html = parentShell(pChores());
  else if (ui.ptab === 'history') html = parentShell(taskHistoryView(null));
  else if (ui.pKid && S.kids[ui.pKid]) html = parentShell(pKidDetail(S.kids[ui.pKid]));
  else html = parentShell(pOverview());
  app.className = 'screen-' + scr + (scr === 'parent' && ui.ptab === 'settings' ? ' ptab-settings' : ''); app.innerHTML = html;
  afterRender();
}

{ const homeBase = A.home; A.home = function (el) { const r = homeBase.call(A, el); if (ui.screen === 'home' && kioskSticky()) goKiosk(); return r; }; }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.matches('input, select, textarea')) return;
  const f = A[el.dataset.act]; if (!f) return; let r;
  try { r = f(el, e); } catch (err) { handleErr(err); persist(); render(); return; }
  if (r && typeof r.then === 'function') { r.then(skip => { persist(); if (skip !== true) render(); }, err => { handleErr(err); persist(); render(); }); return; }
  persist(); if (r !== true) render();
});
document.addEventListener('change', e => { if (e.target.matches && e.target.matches('input[data-gp-file]')) { const file = e.target.files && e.target.files[0]; if (!file) return; const f = document.getElementById('gp-form'); squarePhoto(file).then(ph => { gpPhoto(f, ph); gpPreview(f); }).catch(err => toast(err.message, true)); e.target.value = ''; return; } if (e.target.matches('input[data-act=featureToggle]')) { let r; try { r = A.featureToggle(e.target); } catch (err) { handleErr(err); render(); return; } r.then(() => { persist(); render(); }, err => { handleErr(err); persist(); render(); }); return; } if (e.target.matches('input[data-act=toggleKitchen]')) { A.toggleKitchen(e.target); render(); return; } if (e.target.matches('input[data-act=toggleStatementEmails]')) { let r; try { r = A.toggleStatementEmails(e.target); } catch (err) { handleErr(err); render(); return; } r.then(() => { persist(); render(); }, err => { handleErr(err); persist(); render(); }); return; } if (e.target.matches('select[data-act=pickStmtMonth]')) { A.pickStmtMonth(e.target); render(); return; } if (e.target.matches('form[data-form=chore] input[name=assignment]')) { const f = e.target.form, o = e.target.value === 'open'; f.querySelector('.who-assigned').classList.toggle('hide', o); f.querySelector('.who-open').classList.toggle('hide', !o); return; } if (e.target.matches('form[data-form=chore] select[name=kind]')) { const f = e.target.form, k = e.target.value; f.querySelector('.kind-days').classList.toggle('hide', k !== 'days'); f.querySelector('.kind-once').classList.toggle('hide', k !== 'once'); return; } const rf = e.target && e.target.closest && e.target.closest('form[data-form="ruleGroup"]'); if (rf) rf.dispatchEvent(new Event('input', { bubbles: true })); if (e.target.matches('input[data-act=pAction]')) { A.pAction(e.target); render(); } });
document.addEventListener('input', e => {
  { const t = e.target; if (t && t.name === 'amt' && t.form && t.form.matches('form.chore-form')) payChipsPaint(t.form); }
  { const fe = e.target && e.target.closest && e.target.closest('form[data-form]'); const er = fe && fe.querySelector('.form-err'); if (er && er.textContent) er.textContent = ''; }
  if (e.target && e.target.id === 'gp-q') { gpGrid(document.getElementById('gp-form')); return; }
  if (e.target && e.target.closest && e.target.closest('#gp-form') && /^(name|amt)$/.test(e.target.name || '')) gpPreview(document.getElementById('gp-form'));
  if (e.target && e.target.matches && e.target.matches('.kid-form input[name=name]')) { const b = e.target.closest('form').querySelector('.save-kid-btn'); if (b) b.textContent = saveKidLabel(e.target.value); const n = document.querySelector('.added-note'); if (n) n.remove(); }
  if (e.target && e.target.matches && e.target.matches('input[name=kidName]')) { const f = e.target.closest('form'); f.querySelectorAll('.kn-chips .chip-btn').forEach(b => b.classList.toggle('on', b.dataset.v !== '' ? b.dataset.v === e.target.value : !KID_NAME_CHIPS.includes(e.target.value) && !!e.target.value)); }
  { const mf = e.target && e.target.closest && e.target.closest('form[data-form="pMove"]'); if (mf) { mmRefresh(mf); return; } }
  const rf = e.target && e.target.closest && e.target.closest('form[data-form="ruleGroup"]');
  if (e.target && e.target.matches && e.target.matches('.rate-rng')) { ratePaint(e.target.closest('.rate'), +e.target.value); return; }
  if (rf) { matchPreview(rf); updateRulesPreview(rf); const pl = rf.querySelector('.perkid-list'), sw = rf.querySelector('input[name=perKid]'); if (pl && sw) pl.hidden = !sw.checked; rf.querySelectorAll('.switch input[type=checkbox]').forEach(c => { const l = c.parentElement.querySelector('.sw-l'); if (l) l.textContent = c.checked ? 'On' : 'Off'; }); return; }
  const el = e.target.closest('[data-act=projSave], [data-act=projExtra]'); if (!el) return;
  try { A[el.dataset.act](el); } catch (err) { toast(err.message, true); }
});

document.addEventListener('keydown', e => { if (ui.tour) { if (e.key === 'Escape') endTour(false); else if (e.key === 'ArrowRight' || e.key === 'Enter') { tourGo(1); e.preventDefault(); } else if (e.key === 'ArrowLeft') tourGo(-1); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  // Never steal keys from a text field (Give a star details, Add task, Change PIN, ...).
  const typing = el => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '') || el.isContentEditable);
  if (typing(e.target) || typing(document.activeElement)) return;
  const digit = /^[0-9]$/.test(e.key) ? e.key : (/^Numpad[0-9]$/.test(e.code || '') && /^[0-9]$/.test(e.key) ? e.key : null);
  const enter = e.key === 'Enter';
  const root = document.querySelector('#sheet-root');
  const sheetOpen = !!(root && root.querySelector('.sheet'));
  // Kiosk parent PIN sheet (Give a star, Approve/Not yet, Add task, Parents): same as tapping its keypad.
  if (ui.kp && ui.kp.stage === 'pin' && root && root.querySelector('.kp .keypad')) {
    if (digit != null) { e.preventDefault(); A.kpKey({ dataset: { v: digit } }); }
    else if (e.key === 'Backspace') { e.preventDefault(); A.kpKey({ dataset: { v: 'back' } }); }
    else if (enter) { e.preventDefault(); if (!kpLen() && root.querySelector('.kp .key-ok')) A.kpKey({ dataset: { v: 'ok' } }); }
    else if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
    return;
  }
  if (sheetOpen) return; // some other sheet is open: leave the keys alone
  if (ui.screen !== 'pin' && ui.screen !== 'parentCode') return;
  if (digit != null) { e.preventDefault(); pinEntry(digit); }
  else if (e.key === 'Backspace') { e.preventDefault(); pinEntry('back'); }
  else if (enter) { e.preventDefault(); if (document.querySelector('#app .key-ok')) pinEntry('ok'); }
  else if (e.key === 'Escape') { const back = document.querySelector('#app main.pin [data-act="home"]'); if (back) { e.preventDefault(); back.click(); } }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  const showErr = err => { if (err && (err.code === 'session' || err.code === 'family')) { handleErr(err); render(); return; } const p = document.querySelector(`form[data-form="${f.dataset.form}"] .form-err`) || f.querySelector('.form-err'); if (p) p.textContent = err.message; else toast(err.message, true); };
  if (ui.busy) { toast('Hang on — still saving…'); return; }
  let r; const fd = new FormData(f);
  try { r = forms[f.dataset.form](fd); } catch (err) { showErr(err); return; }
  Promise.resolve(r).then(() => { persist(); render(); }, err => { if (f.dataset.form === 'createFamily') { const keep = [...f.elements].filter(x => x.name && x.type !== 'submit').map(x => [x.name, x.value]); render(); keep.forEach(([n, v]) => { const el = document.querySelector(`form[data-form="createFamily"] [name="${n}"]`); if (el && !el.value) el.value = v; }); } showErr(err); });
});
X = installExt({ A, forms, api, ui, esc, toast, sheet, closeSheet, render, getSess: () => sess, isReal, handleErr, APP_VERSION });
if (isReal() && dev.deviceToken && ui.screen === 'home' && (kioskFlag() || kitchenOn())) {
  // a device that was a kiosk comes back as a kiosk: no leftover parent or kid session, straight to the board
  if (sess) { const t = sess.token; apiCall('logout', { token: t }).catch(() => {}); sess = null; setJSON(SESSION_KEY, null); try { S = profileState(profiles); } catch (e) {} }
  goKiosk();
} else if (!isReal() && kitchenOn() && ui.screen === 'home') { ui.screen = 'board'; ui.boardMode = true; }
if (isReal()) { if (sess && sess.role === 'parent' && remOk() && parentIdleMs() > autoLockMin() * 60000) { const t = sess.token; apiCall('logout', { token: t }).catch(() => {}); sess = null; setJSON(SESSION_KEY, null); try { S = profileState(profiles); } catch (e) {} ui.screen = 'home'; } }
render(); setSync('ok');
loadFeatures().then(() => { if (ui.screen === 'welcome' || ui.screen === 'parentSignIn' || (ui.screen === 'parent' && ui.ptab === 'settings')) render(); });
if (isReal()) { if (profiles && profiles.familyName) ui.familyName = profiles.familyName; refreshProfiles(); if (sess) refresh(true); }
tryPairFromUrl();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refresh(); if (ui.screen === 'board') loadBoard(); } });
window.addEventListener('focus', () => refresh());
window.addEventListener('online', () => refresh());
setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 45000);
let lastTouch = Date.now();
['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, touchActive, { passive: true, capture: true }));
setInterval(checkAutoLock, 15000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkAutoLock(); });
['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { lastTouch = Date.now(); }, { passive: true, capture: true }));
setInterval(() => {
  const idle = Date.now() - lastTouch;
  if (!kioskSticky()) return;
  if ((ui.screen === 'kid' || ui.screen === 'pin') && idle > 120000) { A.home(); render(); toast('Back to the family kiosk'); }
  else if (kitchenOn() && parentIn() && idle > 180000) { A.home(); render(); toast('Signed out to keep things private'); }
  else if (kitchenOn() && ui.screen === 'home' && idle > 300000) { goKiosk(); render(); }
}, 5000);
setInterval(() => { if (ui.screen === 'board' && document.visibilityState === 'visible' && !$('#sheet-root').innerHTML) loadBoard(); }, 20000);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js?v=18').catch(() => {});
window.__bank = { get state() { return S; }, get dev() { return dev; }, get sess() { return sess; }, ui, E, render, refresh, applyTheme, setTheme: t => { try { localStorage.setItem(THEME_KEY, t); } catch (e) {} applyTheme(); }, setFeatures: f => { apiFeatures = Object.assign({}, apiFeatures, f || {}); } };
