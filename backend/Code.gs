/**
 * Piggy Bank — family ledger API (Google Apps Script web app)
 *
 * Bound to the private Google Sheet "Piggy Bank Ledger" (Extensions -> Apps Script).
 * Deploy as a Web app: Execute as "Me", Who has access "Anyone".
 * Security comes from the long family code (checked here against a salted hash in the
 * Settings tab), per-person PINs / passcodes (salted hashes in Kids / Parents), and
 * short-lived session tokens. No secrets live in this file.
 *
 * Every request is a POST with Content-Type text/plain (a "simple" request, so the
 * browser sends no CORS preflight) and a JSON body:
 *   { action, familyCode, token?, reqId?, args? }
 * GET <exec-url> returns { ok, api, version, features } as a health check.
 *
 * Money is always integer cents. Balances are derived from the append-only
 * Transactions tab. All rules are enforced here, not in the browser.
 */

var API = 'piggy-bank';
var API_VERSION = 1;
var TZ = 'America/Los_Angeles';
var KID_TTL = 6 * 3600;      // seconds (CacheService max is 6h)
var PARENT_TTL = 3600;
var PIN_MAX_FAILS = 5;
var PIN_LOCK_SECS = 15 * 60;
var PARENT_LOCK_SECS = 30 * 60;
var PAIR_TTL = 5 * 60;   // pairing QR / short code, seconds
var FEATURES = { giveFromSave: true, pairQr: true };

var HEADERS = {
  Kids: ['id', 'name', 'grade', 'emoji', 'color', 'savePct', 'pinHash', 'pinSalt', 'active', 'order'],
  Parents: ['id', 'name', 'emoji', 'passHash', 'passSalt', 'active'],
  Settings: ['key', 'value', 'note'],
  Transactions: ['id', 'ts', 'date', 'kid', 'bucket', 'envId', 'cat', 'type', 'cents', 'label', 'memo', 'actor', 'status', 'relatedId', 'idemKey', 'meta'],
  Requests: ['id', 'ts', 'date', 'kind', 'kid', 'otherKid', 'envId', 'charityId', 'cents', 'what', 'status', 'readyDate', 'decidedBy', 'decidedDate', 'note', 'meta'],
  Goals: ['id', 'ts', 'kid', 'name', 'emoji', 'cents', 'active'],
  Envelopes: ['id', 'ts', 'kid', 'kind', 'forKid', 'title', 'occasion', 'createdBy', 'active'],
  Charities: ['id', 'name', 'emoji', 'blurb', 'example', 'active', 'url', 'cause', 'impacts'],
  Statements: ['kid', 'month', 'frozenTs', 'json'],
  AuditLog: ['ts', 'actor', 'role', 'action', 'ok', 'detail'],
};

var DEFAULTS = {
  allowanceCents: 1000, allowanceDow: 0, allowanceHour: 8,
  spendAprBps: 1000, saveTeaserBps: 500, saveAfterBps: 100, teaserCapCents: 50000,
  coolingDays: 14, matchBps: 10000, matchCapCents: 0,
  allowNegative: false, charityExampleOnly: false,
};
var INT_SETTINGS = ['allowanceCents', 'allowanceDow', 'allowanceHour', 'spendAprBps', 'saveTeaserBps', 'saveAfterBps', 'teaserCapCents', 'coolingDays', 'matchBps', 'matchCapCents', 'nextId'];
var BOOL_SETTINGS = ['allowNegative', 'charityExampleOnly'];
var EDITABLE_SETTINGS = ['allowanceCents', 'allowanceDow', 'allowanceHour', 'spendAprBps', 'saveTeaserBps', 'saveAfterBps', 'teaserCapCents', 'matchBps', 'matchCapCents', 'allowNegative'];

var DEPOSIT_TYPES = { iou: ['IOU paid in', '📝'], allowance: ['Extra allowance', '💵'], chores: ['Chore money', '🧹'], gift: ['Gift', '🎁'] };
var WITHDRAW_TYPES = { store: ['Covered at the store', '🛒'], apple: ['Apple Cash payout', '⌚'] };

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
function doGet() {
  return json_({ ok: true, api: API, version: API_VERSION, features: FEATURES });
}

function doPost(e) {
  var body;
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ ok: false, error: 'bad_json', message: 'Bad request.' }); }
  try { return json_(handle_(body || {})); }
  catch (err) {
    var code = (err && err.code) || 'error';
    var msg = (err && err.code) ? err.message : 'Something went wrong on the bank server.';
    if (!err || !err.code) console.error(err && err.stack || err);
    return json_({ ok: false, error: code, message: msg });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function E_(code, message) { var e = new Error(message); e.code = code; return e; }
function bad_(message) { return E_('invalid', message); }

function handle_(b) {
  resetMemo_();
  var action = String(b.action || '');
  if (action === 'redeemPairToken') return redeemPairToken_(b);
  if (!checkFamily_(b.familyCode)) {
    Utilities.sleep(400);
    throw E_('family', 'That family code doesn’t match this bank.');
  }
  if (action === 'ping') return { ok: true, api: API, version: API_VERSION, today: today_(), features: FEATURES };
  if (action === 'profiles') return { ok: true, profiles: profiles_() };
  if (action === 'login') return login_(b);

  var sess = session_(b.token);
  if (action === 'logout') { CacheService.getScriptCache().remove('sess:' + b.token); return { ok: true }; }
  if (action === 'state') return { ok: true, state: buildState_(sess) };
  if (action === 'createPairToken') {
    if (sess.role !== 'parent') throw E_('forbidden', 'A grown-up has to add a new device.');
    return runParentAction_(sess, b, function () { return createPairToken_(sess, b.familyCode); });
  }

  var table = sess.role === 'kid' ? KID_ACTIONS : PARENT_ACTIONS;
  var fn = table[action];
  if (!fn) throw E_('forbidden', 'That isn’t allowed here.');

  var cache = CacheService.getScriptCache();
  var reqKey = b.reqId ? 'rq:' + String(b.reqId).slice(0, 80) : null;
  if (reqKey) {
    var prev = cache.get(reqKey);
    if (prev) { var p = JSON.parse(prev); p.state = buildState_(sess); p.replayed = true; return p; }
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw E_('busy', 'The bank is busy. Try again in a moment.');
  var result;
  try {
    resetMemo_();
    result = fn(sess, b.args || {}) || {};
    audit_(sess.name, sess.role, action, true, summarizeArgs_(b.args));
  } catch (err) {
    try { audit_(sess.name, sess.role, action, false, String(err && err.message || err).slice(0, 200)); } catch (e2) {}
    throw err;
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
  resetMemo_();
  var res = { ok: true, result: result };
  if (reqKey) cache.put(reqKey, JSON.stringify(res), 600);
  res.state = buildState_(sess);
  return res;
}

function summarizeArgs_(a) {
  if (!a) return '';
  var copy = {};
  Object.keys(a).forEach(function (k) { if (!/pin|pass|code/i.test(k)) copy[k] = a[k]; });
  return JSON.stringify(copy).slice(0, 300);
}

// ---------------------------------------------------------------------------
// Sheet access (memoized per request)
// ---------------------------------------------------------------------------
var MEMO = {};
function resetMemo_() { MEMO = {}; }
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw E_('setup', 'The ledger is missing the "' + name + '" tab. Run setup().');
  return sh;
}
function cell_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return v === null || v === undefined ? '' : v;
}
function rows_(name) {
  if (MEMO[name]) return MEMO[name];
  var sh = sheet_(name);
  var last = sh.getLastRow();
  var h = HEADERS[name];
  var out = [];
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, h.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i];
      if (r.every(function (c) { return c === '' || c === null; })) continue;
      var o = { _row: i + 2 };
      for (var j = 0; j < h.length; j++) o[h[j]] = cell_(r[j]);
      out.push(o);
    }
  }
  MEMO[name] = out;
  return out;
}
function append_(name, objs) {
  if (!objs.length) return;
  var sh = sheet_(name), h = HEADERS[name];
  var vals = objs.map(function (o) { return h.map(function (k) { var v = o[k]; return v === undefined || v === null ? '' : v; }); });
  sh.getRange(sh.getLastRow() + 1, 1, vals.length, h.length).setValues(vals);
  delete MEMO[name];
}
function update_(name, o) {
  var sh = sheet_(name), h = HEADERS[name];
  sh.getRange(o._row, 1, 1, h.length).setValues([h.map(function (k) { var v = o[k]; return v === undefined || v === null ? '' : v; })]);
  delete MEMO[name];
}
function int_(v) { var n = Math.round(Number(v)); return isFinite(n) ? n : 0; }
function bool_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function meta_(v) { try { return v ? JSON.parse(v) : {}; } catch (e) { return {}; } }

function settings_() {
  if (MEMO._settings) return MEMO._settings;
  var s = {};
  Object.keys(DEFAULTS).forEach(function (k) { s[k] = DEFAULTS[k]; });
  rows_('Settings').forEach(function (r) {
    var k = String(r.key);
    if (INT_SETTINGS.indexOf(k) >= 0) s[k] = int_(r.value);
    else if (BOOL_SETTINGS.indexOf(k) >= 0) s[k] = bool_(r.value);
    else s[k] = String(r.value);
  });
  MEMO._settings = s;
  return s;
}
function setSetting_(key, value) {
  var row = rows_('Settings').filter(function (r) { return r.key === key; })[0];
  if (row) { row.value = value; update_('Settings', row); }
  else append_('Settings', [{ key: key, value: value, note: '' }]);
  delete MEMO._settings;
}
function nextId_() {
  var s = settings_();
  var n = Math.max(int_(s.nextId) || 0, 1000);
  setSetting_('nextId', n + 1);
  return n;
}

function kids_() { return rows_('Kids').filter(function (k) { return bool_(k.active); }).sort(function (a, b) { return int_(a.order) - int_(b.order); }); }
function kid_(id) { var k = kids_().filter(function (x) { return x.id === id; })[0]; if (!k) throw bad_('Unknown kid.'); return k; }
function parents_() { return rows_('Parents').filter(function (p) { return bool_(p.active); }); }

function txs_() {
  if (MEMO._txs) return MEMO._txs;
  MEMO._txs = rows_('Transactions').map(function (r) {
    return { id: int_(r.id), ts: String(r.ts), date: String(r.date), kid: String(r.kid), bucket: String(r.bucket), envId: r.envId === '' ? '' : int_(r.envId), cat: String(r.cat), type: String(r.type), cents: int_(r.cents), label: String(r.label), memo: String(r.memo), actor: String(r.actor), status: String(r.status), relatedId: String(r.relatedId), idemKey: String(r.idemKey), meta: meta_(r.meta) };
  });
  return MEMO._txs;
}
function reqs_() {
  if (MEMO._reqs) return MEMO._reqs;
  MEMO._reqs = rows_('Requests').map(function (r) {
    return { _row: r._row, id: int_(r.id), ts: String(r.ts), date: String(r.date), kind: String(r.kind), kid: String(r.kid), otherKid: String(r.otherKid), envId: r.envId === '' ? '' : int_(r.envId), charityId: String(r.charityId), cents: int_(r.cents), what: String(r.what), status: String(r.status), readyDate: String(r.readyDate), decidedBy: String(r.decidedBy), decidedDate: String(r.decidedDate), note: String(r.note), meta: meta_(r.meta) };
  });
  return MEMO._reqs;
}
function saveReq_(r) {
  var o = {}; HEADERS.Requests.forEach(function (k) { o[k] = r[k]; });
  o._row = r._row; o.meta = JSON.stringify(r.meta || {});
  update_('Requests', o); delete MEMO._reqs;
}
function addReq_(r) {
  r.id = nextId_(); r.ts = new Date().toISOString(); r.date = today_();
  var o = {}; HEADERS.Requests.forEach(function (k) { o[k] = r[k]; });
  o.meta = JSON.stringify(r.meta || {});
  append_('Requests', [o]); delete MEMO._reqs;
  return r;
}
function req_(id, kind) {
  var r = reqs_().filter(function (x) { return x.id === int_(id) && (!kind || x.kind === kind); })[0];
  if (!r) throw bad_('That request isn’t here anymore.');
  return r;
}

// ---------------------------------------------------------------------------
// Time (calendar days in America/Los_Angeles; day numbers like the website)
// ---------------------------------------------------------------------------
function nowParts_(asOf) {
  if (asOf) {
    var m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(String(asOf));
    if (!m) throw bad_('asOf must look like 2026-12-06 08:30');
    return { date: m[1], hour: m[2] ? +m[2] : 12, minute: m[3] ? +m[3] : 0 };
  }
  var s = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
  return { date: s.slice(0, 10), hour: +s.slice(11, 13), minute: +s.slice(14, 16) };
}
function today_() { if (!MEMO._today) MEMO._today = MEMO._asOf ? MEMO._asOf.date : nowParts_().date; return MEMO._today; }
function dayNum_(ymd) { var p = String(ymd).split('-').map(Number); return Math.floor(Date.UTC(p[0], p[1] - 1, p[2]) / 86400000); }
function ymd_(n) { var d = new Date(n * 86400000); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
function addDays_(ymd, n) { return ymd_(dayNum_(ymd) + n); }
function dow_(ymd) { var n = dayNum_(ymd); return (((n + 4) % 7) + 7) % 7; }
function monthOf_(ymd) { return String(ymd).slice(0, 7); }
function nextMonth_(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) + 1; if (m > 12) { m = 1; y++; } return y + '-' + ('0' + m).slice(-2); }
function nowIso_() { return new Date().toISOString(); }

// ---------------------------------------------------------------------------
// Hashing, family code, sessions, PIN rate limits
// ---------------------------------------------------------------------------
function hex_(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) { var b = (bytes[i] + 256) % 256; s += (b < 16 ? '0' : '') + b.toString(16); } return s; }
function sha_(s) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
function hashSecret_(secret, salt, iter) {
  iter = iter || 200;
  var h = sha_(salt + ':' + secret);
  for (var i = 1; i < iter; i++) h = sha_(salt + ':' + h);
  return 'sha256$' + iter + '$' + h;
}
function newSalt_() { return 's$' + sha_(Utilities.getUuid() + ':' + Math.random() + ':' + Date.now()).slice(0, 32); }
function safeEq_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
function verifySecret_(secret, stored, salt) {
  var parts = String(stored || '').split('$');
  if (parts[0] !== 'sha256' || !parts[2]) return false;
  return safeEq_(hashSecret_(String(secret), String(salt), +parts[1]), stored);
}
function normFamily_(code) { return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function checkFamily_(code) {
  var c = normFamily_(code);
  if (c.length < 16) return false;
  var cache = CacheService.getScriptCache();
  var ck = 'fc:' + sha_('fc:' + c);
  if (cache.get(ck) === '1') return true;
  var s = settings_();
  var ok = verifySecret_(c, s.familyCodeHash, s.familyCodeSalt);
  if (ok) cache.put(ck, '1', 1800);
  return ok;
}
function session_(token) {
  if (!token) throw E_('session', 'Please sign in again.');
  var cache = CacheService.getScriptCache();
  var raw = cache.get('sess:' + token);
  if (!raw) throw E_('session', 'Please sign in again.');
  var s = JSON.parse(raw);
  cache.put('sess:' + token, raw, s.role === 'kid' ? KID_TTL : PARENT_TTL); // sliding
  s.token = token;
  return s;
}
function newToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function runParentAction_(sess, b, fn) {
  var cache = CacheService.getScriptCache();
  var reqKey = b.reqId ? 'rq:' + String(b.reqId).slice(0, 80) : null;
  if (reqKey) {
    var prev = cache.get(reqKey);
    if (prev) { var p = JSON.parse(prev); p.state = buildState_(sess); p.replayed = true; return p; }
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw E_('busy', 'The bank is busy. Try again in a moment.');
  var result;
  try {
    resetMemo_();
    result = fn() || {};
    audit_(sess.name, sess.role, String(b.action || ''), true, '');
  } catch (err) {
    try { audit_(sess.name, sess.role, String(b.action || ''), false, String(err && err.message || err).slice(0, 200)); } catch (e2) {}
    throw err;
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
  resetMemo_();
  var res = { ok: true, result: result };
  if (reqKey) cache.put(reqKey, JSON.stringify(res), 600);
  res.state = buildState_(sess);
  return res;
}

function newShortCode_() {
  var n = '', i;
  for (i = 0; i < 8; i++) n += String(Math.floor(Math.random() * 10));
  return n;
}

function createPairToken_(sess, familyCode) {
  var fc = normFamily_(familyCode);
  if (fc.length < 16) throw bad_('This device is missing its family setup.');
  var cache = CacheService.getScriptCache();
  var parentKey = 'pair:p:' + String(sess.parent || sess.name || '');
  var prev = cache.get(parentKey);
  if (prev) {
    var oldRaw = cache.get('pair:t:' + prev);
    if (oldRaw) {
      try {
        var old = JSON.parse(oldRaw);
        if (old && old.short) cache.remove('pair:s:' + old.short);
      } catch (e) {}
    }
    cache.remove('pair:t:' + prev);
  }
  var token = newToken_().slice(0, 32);
  var short = newShortCode_(), tries = 0;
  while (cache.get('pair:s:' + short) && tries < 8) { short = newShortCode_(); tries++; }
  var rec = { fc: fc, short: short, by: String(sess.name || ''), parent: String(sess.parent || '') };
  var payload = JSON.stringify(rec);
  cache.put('pair:t:' + token, payload, PAIR_TTL);
  cache.put('pair:s:' + short, token, PAIR_TTL);
  cache.put(parentKey, token, PAIR_TTL);
  return { token: token, short: short, expiresIn: PAIR_TTL };
}

function redeemPairToken_(b) {
  var a = b.args || {};
  var token = String(a.token || b.token || '').replace(/[^a-fA-F0-9]/g, '');
  var short = String(a.short || a.code || b.short || b.code || '').replace(/\D/g, '');
  var cache = CacheService.getScriptCache();
  var fails = int_(cache.get('fail:pair'));
  if (fails >= 12) {
    Utilities.sleep(400);
    throw E_('locked', 'Too many tries. Wait a few minutes and ask a grown-up for a new code.');
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw E_('busy', 'The bank is busy. Try again in a moment.');
  try {
    if (!token && short.length === 8) token = String(cache.get('pair:s:' + short) || '');
    var raw = token ? cache.get('pair:t:' + token) : null;
    if (!raw) {
      fails++;
      cache.put('fail:pair', String(fails), 15 * 60);
      Utilities.sleep(400);
      audit_('device', 'pair', 'redeemPairToken', false, 'invalid or expired');
      throw E_('invalid', 'That code is expired or already used. Ask a grown-up for a new one.');
    }
    var rec = JSON.parse(raw);
    cache.remove('pair:t:' + token);
    if (rec.short) cache.remove('pair:s:' + rec.short);
    if (rec.parent) cache.remove('pair:p:' + rec.parent);
    cache.remove('fail:pair');
    audit_((rec.by || 'device'), 'pair', 'redeemPairToken', true, 'ok');
    return { ok: true, result: { familyCode: rec.fc } };
  } finally {
    lock.releaseLock();
  }
}


function login_(b) {
  var cache = CacheService.getScriptCache();
  var who = String(b.who || '');
  var row, key, secret, ttl, sess, lockSecs;
  if (who === 'kid') {
    row = kids_().filter(function (k) { return k.id === String(b.kid || ''); })[0];
    if (!row) throw bad_('Pick a kid.');
    key = 'fail:kid:' + row.id; secret = String(b.pin || ''); ttl = KID_TTL; lockSecs = PIN_LOCK_SECS;
    sess = { role: 'kid', kid: row.id, name: String(row.name) };
  } else if (who === 'parent') {
    row = parents_().filter(function (p) { return p.id === String(b.parent || ''); })[0];
    if (!row) throw bad_('Pick a grown-up.');
    key = 'fail:parent:' + row.id; secret = String(b.passcode || ''); ttl = PARENT_TTL; lockSecs = PARENT_LOCK_SECS;
    sess = { role: 'parent', parent: row.id, name: String(row.name) };
  } else throw bad_('Pick who is signing in.');
  var fails = int_(cache.get(key));
  if (fails >= PIN_MAX_FAILS) { audit_(sess.name, sess.role, 'login', false, 'locked'); throw E_('locked', 'Too many tries. Wait ' + Math.round(lockSecs / 60) + ' minutes and try again.'); }
  var ok = who === 'kid' ? verifySecret_(secret, row.pinHash, row.pinSalt) : verifySecret_(secret, row.passHash, row.passSalt);
  if (!ok) {
    fails++; cache.put(key, String(fails), lockSecs);
    audit_(sess.name, sess.role, 'login', false, 'wrong code (' + fails + ')');
    var left = PIN_MAX_FAILS - fails;
    throw E_(left > 0 ? 'pin' : 'locked', left > 0 ? 'Oops, try again. ' + left + (left === 1 ? ' try' : ' tries') + ' left.' : 'Too many tries. Wait ' + Math.round(lockSecs / 60) + ' minutes and try again.');
  }
  cache.remove(key);
  var token = newToken_();
  cache.put('sess:' + token, JSON.stringify(sess), ttl);
  audit_(sess.name, sess.role, 'login', true, '');
  sess.token = token;
  return { ok: true, token: token, role: sess.role, kid: sess.kid || null, parent: sess.parent || null, ttl: ttl, state: buildState_(sess) };
}

function audit_(actor, role, action, ok, detail) {
  // appendRow is atomic, so logins (which don't take the write lock) can't clobber each other.
  sheet_('AuditLog').appendRow([nowIso_(), actor || '', role || '', action, ok ? 'TRUE' : 'FALSE', detail || '']);
}

// ---------------------------------------------------------------------------
// Ledger math
// ---------------------------------------------------------------------------
function bal_(kid, bucket, beforeDate) {
  return txs_().reduce(function (a, t) { return a + (t.kid === kid && t.bucket === bucket && (!beforeDate || t.date < beforeDate) ? t.cents : 0); }, 0);
}
function envBal_(envId) { return txs_().reduce(function (a, t) { return a + (t.bucket === 'gift' && t.envId === int_(envId) ? t.cents : 0); }, 0); }
function interestEarned_(kid, bucket, beforeDate) {
  return txs_().reduce(function (a, t) { return a + (t.kid === kid && t.cat === 'interest' && (!bucket || t.bucket === bucket) && (!beforeDate || t.date < beforeDate) ? t.cents : 0); }, 0);
}
function roundDiv_(n, d) { return Math.floor((2 * n + d) / (2 * d)); }
function waitingMoves_(kid) { return reqs_().filter(function (r) { return r.kind === 'move' && r.kid === kid && r.status === 'waiting'; }); }
function movableSave_(kid) { return bal_(kid, 'save') - waitingMoves_(kid).reduce(function (a, r) { return a + r.cents; }, 0); }
function giveSplit_(kid) {
  var k = 0, p = 0;
  txs_().filter(function (t) { return t.kid === kid && t.bucket === 'give'; }).sort(function (a, b) { return a.id - b.id; }).forEach(function (t) {
    if (t.cat === 'give-in' && t.meta.source === 'kid') k += t.cents;
    else if (t.cat === 'give-in') p += t.cents;
    else if (t.cat === 'donate') { k -= int_(t.meta.kidCents); p -= int_(t.meta.parentGiveCents); }
  });
  return { fromKid: k, fromParent: p, total: k + p };
}
function pendingDonations_(kid) { return reqs_().filter(function (r) { return r.kind === 'donation' && r.kid === kid && r.status === 'pending'; }).reduce(function (a, r) { return a + r.cents; }, 0); }
function matchUsedThisMonth_(kid, ymd) {
  var ym = monthOf_(ymd);
  return reqs_().filter(function (r) { return r.kind === 'donation' && r.kid === kid && r.status === 'donated' && monthOf_(r.decidedDate) === ym; })
    .reduce(function (a, r) { return a + int_(r.meta.matchCents); }, 0);
}
function matchFor_(kid, kidCents) {
  var s = settings_();
  var raw = roundDiv_(Math.max(0, kidCents) * (s.matchBps || 0), 10000);
  return s.matchCapCents > 0 ? Math.min(raw, Math.max(0, s.matchCapCents - matchUsedThisMonth_(kid, today_()))) : raw;
}

function cents_(v, what) {
  var n = Number(v);
  if (!isFinite(n) || Math.floor(n) !== n || n <= 0) throw bad_('Enter an amount bigger than $0' + (what ? ' for ' + what : '') + '.');
  if (n > 10000000) throw bad_('That amount is too big.');
  return n;
}
function text_(v, max, label) { var s = String(v || '').trim().slice(0, max || 60); if (!s) throw bad_('Add ' + (label || 'a note') + '.'); return s; }
function fmt_(c) { var neg = c < 0; c = Math.abs(c); var s = '$' + Math.floor(c / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + ('0' + (c % 100)).slice(-2); return neg ? '-' + s : s; }
function noNeg_(kid, bucket, cents, who) {
  var have = bal_(kid, bucket);
  if (cents > have && !(who === 'parent' && settings_().allowNegative)) throw bad_('Not enough in ' + bucketName_(bucket) + ' (' + fmt_(have) + ').');
}
function bucketName_(b) { return { spend: 'Spend', save: 'Save', give: 'Give', gift: 'the gift envelope' }[b] || b; }

function tx_(o) {
  var meta = o.meta || {};
  if (o.emoji) meta.emoji = o.emoji;
  return { id: nextId_(), ts: nowIso_(), date: o.date || today_(), kid: o.kid, bucket: o.bucket, envId: o.envId || '', cat: o.cat, type: o.type, cents: o.cents, label: o.label, memo: o.memo || '', actor: o.actor || 'Bank', status: 'posted', relatedId: o.relatedId || '', idemKey: o.idemKey || '', meta: JSON.stringify(meta) };
}
function post_(list) { append_('Transactions', list); delete MEMO._txs; }
function otherKid_(sess, to) {
  var k = kid_(String(to || ''));
  if (k.id === sess.kid) throw bad_('Pick your sister.');
  return k;
}

// ---------------------------------------------------------------------------
// Kid actions (identity always comes from the session, never from args)
// ---------------------------------------------------------------------------
var KID_ACTIONS = {
  requestSpend: function (s, a) {
    var c = cents_(a.cents), what = text_(a.what, 60, 'what it is for');
    if (c > bal_(s.kid, 'spend')) throw bad_('You only have ' + fmt_(bal_(s.kid, 'spend')) + ' in Spend.');
    return { id: addReq_({ kind: 'spend', kid: s.kid, cents: c, what: what, status: 'pending' }).id };
  },
  requestMove: function (s, a) {
    var c = cents_(a.cents);
    var max = movableSave_(s.kid);
    if (c > max) throw bad_('You can ask to move up to ' + fmt_(max) + ' (some Save money may already be waiting).');
    var days = settings_().coolingDays;
    return { id: addReq_({ kind: 'move', kid: s.kid, cents: c, what: 'Save to Spend', status: 'waiting', readyDate: addDays_(today_(), days) }).id };
  },
  confirmMove: function (s, a) {
    var r = req_(a.id, 'move');
    if (r.kid !== s.kid || r.status !== 'waiting') throw bad_('That move is not waiting.');
    if (today_() < r.readyDate) throw bad_('Not yet — wait until ' + r.readyDate + '.');
    if (r.cents > bal_(s.kid, 'save')) throw bad_('Not enough in Save.');
    post_([
      tx_({ kid: s.kid, bucket: 'save', cat: 'transfer', type: 'move', cents: -r.cents, label: 'Moved to Spend', emoji: '➡️', actor: s.name, relatedId: r.id }),
      tx_({ kid: s.kid, bucket: 'spend', cat: 'transfer', type: 'move', cents: r.cents, label: 'Moved from Save', emoji: '⬅️', actor: s.name, relatedId: r.id }),
    ]);
    r.status = 'done'; r.decidedBy = s.name; r.decidedDate = today_(); saveReq_(r);
    return {};
  },
  cancelMove: function (s, a) {
    var r = req_(a.id, 'move');
    if (r.kid !== s.kid || r.status !== 'waiting') throw bad_('That move is not waiting.');
    r.status = 'cancelled'; r.decidedBy = s.name; r.decidedDate = today_(); saveReq_(r);
    return {};
  },
  spendToSave: function (s, a) {
    var c = cents_(a.cents);
    noNeg_(s.kid, 'spend', c, 'kid');
    post_([
      tx_({ kid: s.kid, bucket: 'spend', cat: 'transfer', type: 'move', cents: -c, label: 'Moved to Save', emoji: '➡️', actor: s.name }),
      tx_({ kid: s.kid, bucket: 'save', cat: 'transfer', type: 'move', cents: c, label: 'Moved from Spend', emoji: '⬅️', actor: s.name }),
    ]);
    return {};
  },
  siblingSend: function (s, a) {
    var to = otherKid_(s, a.to), c = cents_(a.cents), note = String(a.note || '').trim().slice(0, 60);
    noNeg_(s.kid, 'spend', c, 'kid');
    sibTransfer_(s.kid, to.id, c, note, s.name, '');
    return {};
  },
  requestSibling: function (s, a) {
    var to = otherKid_(s, a.to), c = cents_(a.cents), what = text_(a.what, 60, 'what it is for');
    return { id: addReq_({ kind: 'sibling', kid: s.kid, otherKid: to.id, cents: c, what: what, status: 'pending' }).id };
  },
  decideSibling: function (s, a) {
    var r = req_(a.id, 'sibling');
    if (r.otherKid !== s.kid || r.status !== 'pending') throw bad_('That was already answered.');
    if (a.accept) {
      noNeg_(s.kid, 'spend', r.cents, 'kid');
      sibTransfer_(s.kid, r.kid, r.cents, r.what, s.name, r.id);
      r.status = 'accepted';
    } else r.status = 'declined';
    r.decidedBy = s.name; r.decidedDate = today_(); saveReq_(r);
    return {};
  },
  moveToGive: function (s, a) {
    var c = cents_(a.cents), from = String(a.fromBucket || '');
    if (from !== 'spend' && from !== 'save') throw bad_('Pick Spend or Save.');
    var avail = from === 'save' ? movableSave_(s.kid) : bal_(s.kid, 'spend');
    if (c > avail) throw bad_('You only have ' + fmt_(avail) + ' in ' + bucketName_(from) + ' to move.');
    post_([
      tx_({ kid: s.kid, bucket: from, cat: 'transfer', type: 'give', cents: -c, label: 'Moved to Give', emoji: '💛', actor: s.name }),
      tx_({ kid: s.kid, bucket: 'give', cat: 'give-in', type: 'give', cents: c, label: 'Moved from ' + bucketName_(from), emoji: '💛', actor: s.name, meta: { source: 'kid' } }),
    ]);
    return {};
  },
  requestGiftSpend: function (s, a) {
    var env = rows_('Envelopes').filter(function (e) { return int_(e.id) === int_(a.envId) && e.kid === s.kid && e.kind === 'gift' && bool_(e.active); })[0];
    if (!env) throw bad_('That gift envelope is not here.');
    var c = cents_(a.cents), what = text_(a.what, 60, 'what the gift is');
    var pend = reqs_().filter(function (r) { return r.kind === 'gift' && r.envId === int_(env.id) && r.status === 'pending'; }).reduce(function (x, r) { return x + r.cents; }, 0);
    var left = envBal_(env.id) - pend;
    if (c > left) throw bad_('This envelope only has ' + fmt_(Math.max(0, left)) + ' left to ask for.');
    return { id: addReq_({ kind: 'gift', kid: s.kid, otherKid: String(env.forKid), envId: int_(env.id), cents: c, what: what, status: 'pending' }).id };
  },
  requestDonate: function (s, a) {
    var ch = rows_('Charities').filter(function (c) { return String(c.id) === String(a.charityId) && bool_(c.active); })[0];
    if (!ch) throw bad_('Pick a place to give.');
    var c = cents_(a.cents);
    var from = String(a.fromBucket || 'give');
    if (from === 'spend' || from === 'save') KID_ACTIONS.moveToGive(s, { fromBucket: from, cents: c });
    else if (from !== 'give') throw bad_('Pick Spend, Save, or Give.');
    var split = giveSplit_(s.kid);
    var free = split.total - pendingDonations_(s.kid);
    if (c > free) throw bad_('You have ' + fmt_(Math.max(0, free)) + ' in Give that isn’t already waiting to be donated.');
    var kidC = Math.min(c, Math.max(0, split.fromKid)), parC = c - kidC;
    var r = addReq_({ kind: 'donation', kid: s.kid, charityId: String(ch.id), cents: c, what: String(ch.name), status: 'pending', meta: { kidCents: kidC, parentGiveCents: parC, matchCents: matchFor_(s.kid, kidC), charityName: String(ch.name), charityEmoji: String(ch.emoji) } });
    return { id: r.id };
  },
  addGoal: function (s, a) {
    var c = cents_(a.cents), name = text_(a.name, 28, 'a goal name');
    var g = { id: nextId_(), ts: nowIso_(), kid: s.kid, name: name, emoji: String(a.emoji || '⭐').slice(0, 8), cents: c, active: 'TRUE' };
    append_('Goals', [g]);
    return { id: g.id };
  },
  removeGoal: function (s, a) {
    var g = rows_('Goals').filter(function (x) { return int_(x.id) === int_(a.id) && x.kid === s.kid; })[0];
    if (!g) throw bad_('That goal is gone.');
    g.active = 'FALSE'; update_('Goals', g);
    return {};
  },
  setSplit: function (s, a) {
    var pct = Math.max(0, Math.min(100, int_(a.pct)));
    var k = rows_('Kids').filter(function (x) { return x.id === s.kid; })[0];
    k.savePct = pct; update_('Kids', k);
    return { pct: pct };
  },
  // New in v4: a kid may change their own profile emoji. Until this is redeployed,
  // the website keeps the choice on the device only.
  setKidEmoji: function (s, a) {
    var e = String(a.emoji || '').trim();
    var allowed = ['🦄','🦊','🐱','🐶','🐻','🐼','🐨','🦁','🐯','🐸','🐵','🐰','🐮','🐷','🐙','🦋','🐝','🐢','🐬','🐳','🐧','🦉','🐤','🌸','🌈','⭐','🌙','🎈','🎀','⚽','🎮','🎨','📚','🎵','🍕','🍦','🍓','🚀'];
    if (allowed.indexOf(e) < 0) throw bad_('Pick a picture from the list.');
    var k = rows_('Kids').filter(function (x) { return x.id === s.kid; })[0];
    if (!k) throw bad_('Unknown kid.');
    k.emoji = e; update_('Kids', k);
    return { emoji: e };
  },
};

function sibTransfer_(from, to, c, note, actor, relatedId) {
  var a = kid_(from), b = kid_(to);
  post_([
    tx_({ kid: from, bucket: 'spend', cat: 'sibling', type: 'send', cents: -c, label: 'Sent to ' + b.name, emoji: '💌', memo: note, actor: actor, relatedId: relatedId, meta: { other: to } }),
    tx_({ kid: to, bucket: 'spend', cat: 'sibling', type: 'receive', cents: c, label: 'From ' + a.name, emoji: '💌', memo: note, actor: actor, relatedId: relatedId, meta: { other: from } }),
  ]);
}

// ---------------------------------------------------------------------------
// Parent actions
// ---------------------------------------------------------------------------
var PARENT_ACTIONS = {
  deposit: function (s, a) {
    var k = kid_(a.kid), c = cents_(a.cents), t = DEPOSIT_TYPES[a.type];
    if (!t) throw bad_('Pick a deposit type.');
    if (a.bucket !== 'spend' && a.bucket !== 'save') throw bad_('Pick Spend or Save.');
    post_([tx_({ kid: k.id, bucket: a.bucket, cat: 'deposit', type: a.type, cents: c, label: a.type === 'iou' ? 'IOU from ' + s.name : t[0], emoji: t[1], memo: String(a.memo || a.note || '').trim().slice(0, 60), actor: s.name })]);
    return {};
  },
  withdraw: function (s, a) {
    var k = kid_(a.kid), c = cents_(a.cents), t = WITHDRAW_TYPES[a.type];
    if (!t) throw bad_('Pick a withdrawal type.');
    if (a.bucket !== 'spend' && a.bucket !== 'save') throw bad_('Pick Spend or Save.');
    noNeg_(k.id, a.bucket, c, 'parent');
    post_([tx_({ kid: k.id, bucket: a.bucket, cat: 'spend', type: a.type, cents: -c, label: t[0], emoji: t[1], memo: String(a.memo || a.note || '').trim().slice(0, 60), actor: s.name })]);
    return {};
  },
  decideRequest: function (s, a) {
    var r = req_(a.id);
    if ((r.kind !== 'spend' && r.kind !== 'gift') || r.status !== 'pending') throw bad_('That request was already answered.');
    if (a.approve) {
      if (r.kind === 'gift') {
        var left = envBal_(r.envId);
        if (r.cents > left) throw bad_('Not enough left in that gift envelope (' + fmt_(left) + ').');
        var forName = kid_(r.otherKid).name;
        post_([tx_({ kid: r.kid, bucket: 'gift', envId: r.envId, cat: 'gift-out', type: 'gift-spend', cents: -r.cents, label: r.what, emoji: '🎁', memo: 'Gift for ' + forName + ', approved by ' + s.name, actor: s.name, relatedId: r.id, meta: { forKid: r.otherKid } })]);
      } else {
        noNeg_(r.kid, 'spend', r.cents, 'parent');
        post_([tx_({ kid: r.kid, bucket: 'spend', cat: 'spend', type: 'request', cents: -r.cents, label: r.what, emoji: '🛍️', memo: 'Approved by ' + s.name, actor: s.name, relatedId: r.id })]);
      }
      r.status = 'approved';
    } else r.status = 'declined';
    r.decidedBy = s.name; r.decidedDate = today_(); r.note = String(a.note || '').slice(0, 80); saveReq_(r);
    return {};
  },
  decideDonate: function (s, a) {
    var r = req_(a.id, 'donation');
    if (r.status !== 'pending') throw bad_('That donation was already handled.');
    if (!a.donate) { r.status = 'cancelled'; r.decidedBy = s.name; r.decidedDate = today_(); saveReq_(r); return {}; }
    var split = giveSplit_(r.kid);
    if (r.cents > split.total) throw bad_('Not enough in Give anymore (' + fmt_(split.total) + ').');
    var kidC = Math.min(r.cents, Math.max(0, split.fromKid)), parC = r.cents - kidC, match = matchFor_(r.kid, kidC);
    var cap = 'You gave ' + fmt_(kidC) + (parC ? ' + ' + fmt_(parC) + ' from your Give envelope' : '') + (match ? ' + ' + s.name + ' matched ' + fmt_(match) : '') + ' = ' + fmt_(r.cents + match) + ' to ' + r.meta.charityName;
    post_([tx_({ kid: r.kid, bucket: 'give', cat: 'donate', type: 'donate', cents: -r.cents, label: r.meta.charityName, emoji: r.meta.charityEmoji || '💛', memo: cap, actor: s.name, relatedId: r.id, meta: { kidCents: kidC, parentGiveCents: parC, matchCents: match, charityId: r.charityId, donationId: r.id } })]);
    r.meta.kidCents = kidC; r.meta.parentGiveCents = parC; r.meta.matchCents = match;
    r.status = 'donated'; r.decidedBy = s.name; r.decidedDate = today_(); saveReq_(r);
    return { matchCents: match };
  },
  addGiftEnvelope: function (s, a) {
    var k = kid_(a.kid), f = kid_(a.forKid), c = cents_(a.cents);
    if (k.id === f.id) throw bad_('Pick who the gift is for.');
    var occasion = String(a.occasion || '').trim().slice(0, 40) || (f.name + '’s birthday');
    var env = { id: nextId_(), ts: nowIso_(), kid: k.id, kind: 'gift', forKid: f.id, title: 'Gift for ' + f.name, occasion: occasion, createdBy: s.name, active: 'TRUE' };
    append_('Envelopes', [env]);
    post_([tx_({ kid: k.id, bucket: 'gift', envId: env.id, cat: 'gift-in', type: 'gift-env', cents: c, label: env.title, emoji: '🎁', memo: occasion, actor: s.name, meta: { forKid: f.id } })]);
    return { id: env.id };
  },
  addToGive: function (s, a) {
    var k = kid_(a.kid), c = cents_(a.cents);
    post_([tx_({ kid: k.id, bucket: 'give', cat: 'give-in', type: 'give', cents: c, label: 'For giving', emoji: '💛', memo: 'From ' + s.name, actor: s.name, meta: { source: 'parent' } })]);
    return {};
  },
  updateSettings: function (s, a) {
    var patch = a.patch || a;
    var cur = settings_();
    EDITABLE_SETTINGS.forEach(function (k) {
      if (patch[k] === undefined) return;
      var v = patch[k];
      if (BOOL_SETTINGS.indexOf(k) >= 0) v = !!v;
      else {
        v = Number(v);
        if (!isFinite(v) || Math.floor(v) !== v || v < 0) throw bad_('Check the number for ' + k + '.');
        if (k === 'allowanceDow' && v > 6) throw bad_('Pick a day of the week.');
        if (k === 'allowanceHour' && v > 23) throw bad_('Pick an hour from 0 to 23.');
        if (/Bps$/.test(k) && v > 100000) throw bad_('That rate looks too high.');
      }
      if (v !== cur[k]) setSetting_(k, BOOL_SETTINGS.indexOf(k) >= 0 ? (v ? 'TRUE' : 'FALSE') : v);
    });
    return {};
  },
  upsertCharity: function (s, a) {
    var name = text_(a.name, 40, 'a name'), blurb = text_(a.blurb, 80, 'a short description'), emoji = String(a.emoji || '💛').trim().slice(0, 8) || '💛';
    var exampleOnly = settings_().charityExampleOnly;
    if (exampleOnly && !/^example\b/i.test(name)) throw bad_('For now, names should start with “Example” — real charities come later.');
    var rows = rows_('Charities');
    if (a.id) {
      var c = rows.filter(function (x) { return String(x.id) === String(a.id); })[0];
      if (!c) throw bad_('That card is gone.');
      c.name = name; c.blurb = blurb; c.emoji = emoji; c.example = /^example\b/i.test(name) ? 'TRUE' : 'FALSE'; c.active = 'TRUE';
      update_('Charities', c);
      return { id: c.id };
    }
    var id = 'c' + nextId_();
    append_('Charities', [{ id: id, name: name, emoji: emoji, blurb: blurb, example: /^example\b/i.test(name) ? 'TRUE' : 'FALSE', active: 'TRUE' }]);
    return { id: id };
  },
  removeCharity: function (s, a) {
    if (reqs_().some(function (r) { return r.kind === 'donation' && String(r.charityId) === String(a.id) && r.status === 'pending'; })) throw bad_('A donation is still waiting for this one.');
    var c = rows_('Charities').filter(function (x) { return String(x.id) === String(a.id); })[0];
    if (!c) throw bad_('That card is gone.');
    c.active = 'FALSE'; update_('Charities', c);
    return {};
  },
  setKidPin: function (s, a) {
    var pin = String(a.pin || '');
    if (!/^\d{4}$/.test(pin)) throw bad_('Kid PINs are exactly 4 digits.');
    var k = rows_('Kids').filter(function (x) { return x.id === String(a.kid); })[0];
    if (!k) throw bad_('Unknown kid.');
    k.pinSalt = newSalt_(); k.pinHash = hashSecret_(pin, k.pinSalt); update_('Kids', k);
    CacheService.getScriptCache().remove('fail:kid:' + k.id);
    return {};
  },
  setPasscode: function (s, a) {
    var pc = String(a.passcode || '');
    if (!/^\d{6,12}$/.test(pc)) throw bad_('Use 6 to 12 digits.');
    var p = rows_('Parents').filter(function (x) { return x.id === s.parent; })[0];
    p.passSalt = newSalt_(); p.passHash = hashSecret_(pc, p.passSalt); update_('Parents', p);
    return {};
  },
  runJobs: function (s, a) {
    var dry = a.dryRun !== false;
    if (!dry && a.asOf) throw bad_('A real run always uses the current time.');
    return runJobs_({ dryRun: dry, asOf: a.asOf || null });
  },
};

// ---------------------------------------------------------------------------
// Scheduled jobs: weekly allowance, monthly interest, statement snapshots.
// Idempotent: every automatic row has an idemKey, so reruns never double-post.
// ---------------------------------------------------------------------------
function tick() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    resetMemo_();
    var r = runJobs_({ dryRun: false });
    if (r.posted || r.statements) audit_('Bank', 'system', 'tick', true, JSON.stringify({ posted: r.posted, statements: r.statements }));
  } catch (err) {
    try { audit_('Bank', 'system', 'tick', false, String(err && err.message || err).slice(0, 200)); } catch (e2) {}
    throw err;
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function runJobs_(opts) {
  resetMemo_();
  var now = nowParts_(opts.asOf);
  MEMO._asOf = opts.asOf ? now : null;
  MEMO._today = now.date;
  var s = settings_();
  var kids = kids_();
  var keys = {};
  txs_().forEach(function (t) { if (t.idemKey) keys[t.idemKey] = true; });
  var start = String(s.startDate || '0000-00-00');
  var plan = [];

  // 1) Interest for the current month, posted on the 1st (or the next run if a trigger was missed).
  var ym = monthOf_(now.date), monthStart = ym + '-01';
  if (monthStart > start) {
    kids.forEach(function (k) {
      var spendOpen = bal_(k.id, 'spend', monthStart), saveOpen = bal_(k.id, 'save', monthStart);
      var lifetime = interestEarned_(k.id, 'save', monthStart);
      var teaser = lifetime < s.teaserCapCents;
      var rate = teaser ? s.saveTeaserBps : s.saveAfterBps;
      var sp = roundDiv_(Math.max(0, spendOpen) * s.spendAprBps, 120000);
      var sv = roundDiv_(Math.max(0, saveOpen) * rate, 10000);
      var kSp = 'int:' + k.id + ':' + ym + ':spend', kSv = 'int:' + k.id + ':' + ym + ':save';
      if (sp > 0 && !keys[kSp]) plan.push({ kid: k.id, bucket: 'spend', cat: 'interest', type: 'interest', cents: sp, label: 'Interest', emoji: '🌱', memo: pct_(s.spendAprBps) + ' a year, paid monthly', date: monthStart, idemKey: kSp });
      if (sv > 0 && !keys[kSv]) plan.push({ kid: k.id, bucket: 'save', cat: 'interest', type: 'interest', cents: sv, label: teaser ? 'Super interest' : 'Interest', emoji: teaser ? '⭐' : '🌱', memo: pct_(rate) + ' this month' + (teaser ? ' (bonus rate)' : ''), date: monthStart, idemKey: kSv });
    });
  }

  // 2) Weekly allowance for the most recent allowance day (catches up within a week).
  if (s.allowanceCents > 0) {
    for (var back = 6; back >= 0; back--) {
      var d = addDays_(now.date, -back);
      if (dow_(d) !== s.allowanceDow || d < start) continue;
      if (back === 0 && now.hour < s.allowanceHour) continue;
      kids.forEach(function (k) {
        var save = roundDiv_(s.allowanceCents * Math.max(0, Math.min(100, int_(k.savePct))), 100), spend = s.allowanceCents - save;
        var kS = 'allow:' + k.id + ':' + d + ':save', kP = 'allow:' + k.id + ':' + d + ':spend';
        if (save > 0 && !keys[kS]) plan.push({ kid: k.id, bucket: 'save', cat: 'deposit', type: 'allowance', cents: save, label: 'Weekly allowance', emoji: '💵', memo: 'Your Save share', date: d, idemKey: kS });
        if (spend > 0 && !keys[kP]) plan.push({ kid: k.id, bucket: 'spend', cat: 'deposit', type: 'allowance', cents: spend, label: 'Weekly allowance', emoji: '💵', memo: 'Your Spend share', date: d, idemKey: kP });
      });
    }
  }

  // 3) Freeze statements for finished months that don't have a snapshot yet.
  var frozen = {};
  rows_('Statements').forEach(function (r) { frozen[r.kid + '|' + r.month] = true; });
  var stmts = [];
  kids.forEach(function (k) {
    var mine = txs_().filter(function (t) { return t.kid === k.id; });
    if (!mine.length) return;
    var first = mine.reduce(function (m, t) { return t.date < m ? t.date : m; }, '9999-99-99');
    for (var m = monthOf_(first); m < ym; m = nextMonth_(m)) {
      if (!frozen[k.id + '|' + m]) stmts.push({ kid: k.id, month: m });
    }
  });

  if (opts.dryRun) {
    return { dryRun: true, now: now, wouldPost: plan.map(function (p) { return { kid: p.kid, bucket: p.bucket, type: p.type, cents: p.cents, date: p.date, idemKey: p.idemKey }; }), wouldFreeze: stmts };
  }
  if (plan.length) post_(plan.map(function (p) { return tx_(p); }));
  if (stmts.length) {
    append_('Statements', stmts.map(function (x) { return { kid: x.kid, month: x.month, frozenTs: nowIso_(), json: JSON.stringify(statement_(x.kid, x.month)) }; }));
  }
  return { dryRun: false, now: now, posted: plan.length, statements: stmts.length };
}
function pct_(bps) { var v = bps / 100; return (Math.round(v * 100) / 100).toString() + '%'; }

function statement_(kid, ym) {
  var start = ym + '-01', end = nextMonth_(ym) + '-01';
  var res = { kid: kid, month: ym };
  ['spend', 'save', 'give', 'gift'].forEach(function (b) {
    var all = txs_().filter(function (t) { return t.kid === kid && t.bucket === b; });
    var opening = all.filter(function (t) { return t.date < start; }).reduce(function (a, t) { return a + t.cents; }, 0);
    var inM = all.filter(function (t) { return t.date >= start && t.date < end; });
    var sum = function (f) { return inM.filter(f).reduce(function (a, t) { return a + t.cents; }, 0); };
    res[b] = {
      opening: opening,
      deposits: sum(function (t) { return t.cat === 'deposit' || (t.cat === 'give-in' && t.meta.source !== 'kid'); }),
      spending: sum(function (t) { return t.cat === 'spend'; }),
      interest: sum(function (t) { return t.cat === 'interest'; }),
      moved: sum(function (t) { return t.cat === 'transfer' && t.type === 'move'; }),
      toGive: sum(function (t) { return (t.cat === 'transfer' && t.type === 'give') || (t.cat === 'give-in' && t.meta.source === 'kid'); }),
      sibling: sum(function (t) { return t.cat === 'sibling'; }),
      giftIn: sum(function (t) { return t.cat === 'gift-in'; }),
      giftOut: sum(function (t) { return t.cat === 'gift-out'; }),
      donated: sum(function (t) { return t.cat === 'donate'; }),
      closing: opening + inM.reduce(function (a, t) { return a + t.cents; }, 0),
    };
  });
  return res;
}

// ---------------------------------------------------------------------------
// What each person is allowed to see (shaped like the website's demo state)
// ---------------------------------------------------------------------------
function profiles_() {
  return {
    kids: kids_().map(function (k) { return { id: k.id, name: String(k.name), emoji: String(k.emoji), color: String(k.color) }; }),
    parents: parents_().map(function (p) { return { id: p.id, name: String(p.name), emoji: String(p.emoji) }; }),
  };
}

function buildState_(sess) {
  var s = settings_();
  var isKid = sess.role === 'kid', me = sess.kid;
  var kidsAll = kids_();
  var kids = {};
  kidsAll.forEach(function (k) {
    kids[k.id] = { id: k.id, name: String(k.name), grade: String(k.grade), emoji: String(k.emoji), color: String(k.color), savePct: isKid && k.id !== me ? 0 : int_(k.savePct) };
  });
  var mineTx = function (t) { return !isKid || t.kid === me; };
  var txs = txs_().filter(mineTx).map(function (t) {
    var o = { id: t.id, day: dayNum_(t.date), kid: t.kid, bucket: t.bucket, cat: t.cat, type: t.type, cents: t.cents, label: t.label, note: t.memo, by: t.actor, emoji: t.meta.emoji || '' };
    if (t.envId !== '') o.envId = t.envId;
    ['source', 'other', 'forKid', 'kidCents', 'parentGiveCents', 'matchCents', 'charityId', 'donationId'].forEach(function (k) { if (t.meta[k] !== undefined) o[k] = t.meta[k]; });
    return o;
  });
  var R = reqs_();
  var moves = R.filter(function (r) { return r.kind === 'move' && (!isKid || r.kid === me); }).map(function (r) {
    return { id: r.id, kid: r.kid, cents: r.cents, startDay: dayNum_(r.date), readyDay: dayNum_(r.readyDate), status: r.status, doneDay: r.decidedDate ? dayNum_(r.decidedDate) : undefined };
  });
  var requests = R.filter(function (r) { return (r.kind === 'spend' || r.kind === 'gift') && (!isKid || r.kid === me); }).map(function (r) {
    var o = { id: r.id, kid: r.kid, cents: r.cents, what: r.what, day: dayNum_(r.date), status: r.status, decidedBy: r.decidedBy, decidedDay: r.decidedDate ? dayNum_(r.decidedDate) : undefined, note: r.note };
    if (r.kind === 'gift') { o.kind = 'gift'; o.envId = r.envId; o.forKid = r.otherKid; }
    return o;
  });
  var sibReqs = R.filter(function (r) { return r.kind === 'sibling' && (!isKid || r.kid === me || r.otherKid === me); }).map(function (r) {
    return { id: r.id, from: r.kid, to: r.otherKid, cents: r.cents, what: r.what, day: dayNum_(r.date), status: r.status, decidedDay: r.decidedDate ? dayNum_(r.decidedDate) : undefined };
  });
  var donations = R.filter(function (r) { return r.kind === 'donation' && (!isKid || r.kid === me); }).map(function (r) {
    return { id: r.id, kid: r.kid, charityId: r.charityId, charityName: r.meta.charityName || r.what, charityEmoji: r.meta.charityEmoji || '💛', cents: r.cents, kidCents: int_(r.meta.kidCents), parentGiveCents: int_(r.meta.parentGiveCents), matchCents: int_(r.meta.matchCents), status: r.status, day: dayNum_(r.date), donatedDay: r.decidedDate ? dayNum_(r.decidedDate) : undefined, donatedBy: r.decidedBy };
  });
  var goals = rows_('Goals').filter(function (g) { return bool_(g.active) && (!isKid || g.kid === me); }).map(function (g) {
    return { id: int_(g.id), kid: g.kid, name: String(g.name), emoji: String(g.emoji), cents: int_(g.cents) };
  });
  // Gift envelopes: a kid sees only envelopes she holds, and never one meant for her.
  var envelopes = rows_('Envelopes').filter(function (e) { return bool_(e.active) && (!isKid || (e.kid === me && e.forKid !== me)); }).map(function (e) {
    return { id: int_(e.id), kid: e.kid, kind: String(e.kind), forKid: String(e.forKid), title: String(e.title), occasion: String(e.occasion), emoji: '🎁', by: String(e.createdBy) };
  });
  var charities = rows_('Charities').filter(function (c) { return bool_(c.active); }).map(function (c) {
    var impacts = [];
    try { if (c.impacts) impacts = JSON.parse(c.impacts); } catch (e) { impacts = []; }
    if (!Array.isArray(impacts)) impacts = [];
    return { id: String(c.id), name: String(c.name), emoji: String(c.emoji), blurb: String(c.blurb), example: bool_(c.example), url: String(c.url || ''), cause: String(c.cause || ''), impacts: impacts };
  });
  var settingsOut = {};
  ['allowanceCents', 'allowanceDow', 'allowanceHour', 'spendAprBps', 'saveTeaserBps', 'saveAfterBps', 'teaserCapCents', 'coolingDays', 'matchBps', 'matchCapCents', 'allowNegative', 'charityExampleOnly'].forEach(function (k) { settingsOut[k] = s[k]; });
  return {
    v: 2, real: true, role: sess.role, me: isKid ? me : sess.parent, meName: sess.name,
    today: dayNum_(today_()), todayDate: today_(),
    settings: settingsOut,
    parents: parents_().map(function (p) { return { id: p.id, name: String(p.name), emoji: String(p.emoji) }; }),
    kids: kids, kidOrder: kidsAll.map(function (k) { return k.id; }),
    txs: txs, moves: moves, requests: requests, goals: goals, envelopes: envelopes, sibReqs: sibReqs, donations: donations, charities: charities,
    nextId: 0,
  };
}

// ---------------------------------------------------------------------------
// One-time setup: run this from the Apps Script editor (Run > setup).
// Creates any missing tabs/headers, formats text columns, installs triggers.
// It never changes existing data or secrets.
// ---------------------------------------------------------------------------
function setup() {
  var ss = ss_();
  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var h = HEADERS[name];
    var cur = sh.getRange(1, 1, 1, h.length).getValues()[0];
    if (cur.join('|') !== h.join('|')) sh.getRange(1, 1, 1, h.length).setValues([h]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@'); // keep dates/hashes as text
  });
  var s = settings_();
  if (!s.familyCodeHash) throw new Error('Settings is missing familyCodeHash. Ask Grok Bot to seed the ledger first.');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('tick').timeBased().onMonthDay(1).atHour(0).nearMinute(5).inTimezone(TZ).create();
  ScriptApp.newTrigger('tick').timeBased().everyDays(1).atHour(s.allowanceHour || 8).nearMinute(0).inTimezone(TZ).create();
  resetMemo_();
  audit_('Bank', 'system', 'setup', true, 'tabs ok, 3 triggers installed');
  Logger.log('Piggy Bank setup done. Now Deploy > New deployment > Web app.');
}
