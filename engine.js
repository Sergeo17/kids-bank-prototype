// Centsible Kids — pure ledger engine. All money is integer cents. No DOM here.
export const DAY_MS = 86400000;
export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export const DOWS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

export const toYMD = d => { const t = new Date(d * DAY_MS); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
export const fromYMD = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
export const dow = d => (((d + 4) % 7) + 7) % 7; // 0 = Sunday
export const monthKey = d => { const { y, m } = toYMD(d); return y + '-' + String(m).padStart(2, '0'); };
export const monthStartDay = key => { const [y, m] = key.split('-').map(Number); return fromYMD(y, m, 1); };
export const nextMonthKey = key => { let [y, m] = key.split('-').map(Number); m++; if (m > 12) { m = 1; y++; } return y + '-' + String(m).padStart(2, '0'); };
export const monthLabel = key => { const [y, m] = key.split('-').map(Number); return MONTHS[m - 1] + ' ' + y; };
export const fmtDay = d => { const { m, d: dd } = toYMD(d); return DOWS[dow(d)].slice(0, 3) + ', ' + MONTHS[m - 1].slice(0, 3) + ' ' + dd; };
export const fmtDayShort = d => { const { m, d: dd } = toYMD(d); return MONTHS[m - 1].slice(0, 3) + ' ' + dd; };
export const fmtDayLong = d => { const { y, m, d: dd } = toYMD(d); return DOWS[dow(d)] + ', ' + MONTHS[m - 1] + ' ' + dd + ', ' + y; };
export const firstOfNextMonth = d => { const { y, m } = toYMD(d); return m === 12 ? fromYMD(y + 1, 1, 1) : fromYMD(y, m + 1, 1); };
export const addMonths = (d, n) => { const { y, m, d: dd } = toYMD(d); const idx = y * 12 + (m - 1) + n; const ny = Math.floor(idx / 12), nm = (idx % 12) + 1; const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate(); return fromYMD(ny, nm, Math.min(dd, last)); };

export const fmt = c => { const neg = c < 0; c = Math.abs(c); const s = '$' + Math.floor(c / 100).toLocaleString('en-US') + '.' + String(c % 100).padStart(2, '0'); return neg ? '-' + s : s; };
export const fmtSigned = c => (c > 0 ? '+' : '') + fmt(c);
// Parse "12", "12.5", "$12.50" -> cents (integer) without float math. Returns null if invalid.
export const parseCents = s => { s = String(s ?? '').trim().replace(/^\$/, '').replace(/,/g, ''); const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s); if (!m) return null; return parseInt(m[1], 10) * 100 + (m[2] ? parseInt(m[2].padEnd(2, '0'), 10) : 0); };
// Parse percent like "5", "0.8", "12.5" -> basis points (500, 80, 1250)
export const parseBps = s => { s = String(s ?? '').trim().replace(/%$/, ''); const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s); if (!m) return null; return parseInt(m[1], 10) * 100 + (m[2] ? parseInt(m[2].padEnd(2, '0'), 10) : 0); };
/** Save rates are stored as a monthly rate in bps; everything people see or type is a yearly rate (monthly x 12). */
export const yearlyBps = monthlyBps => monthlyBps * 12;
export const monthlyBpsFromYearly = yBps => Math.round(yBps / 12);
export const fmtPct = bps => { const v = bps / 100; return (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')) + '%'; };
export const roundDiv = (n, d) => Math.floor((2 * n + d) / (2 * d)); // round half up, n >= 0

export const defaultCharities = () => ([
  {
    id: 'best-friends', name: 'Best Friends Animal Society', emoji: '🐾', cause: 'Animals',
    url: 'https://bestfriends.org/', example: false,
    blurb: 'They help homeless dogs and cats find safe places to live and families to love them.',
    impacts: [
      'Gifts help pay for food, veterinary care, and shelter for homeless pets.',
      'They work with animal shelters so more dogs and cats can find families.',
      'They also help pets stay with their people when a family needs support.',
    ],
  },
  {
    id: 'alexs-lemonade', name: "Alex's Lemonade Stand Foundation", emoji: '🍋', cause: 'Childhood cancer',
    url: 'https://www.alexslemonade.org/', example: false,
    blurb: 'Started by a girl who sold lemonade, this group funds research so kids with cancer can get better.',
    impacts: [
      'They say a $50 gift funds one hour of childhood cancer research.',
      'Gifts also help families travel to the hospital for treatment.',
      'They have programs that support brothers and sisters of kids with cancer.',
    ],
  },
  {
    id: 'st-jude', name: "St. Jude Children's Research Hospital", emoji: '🌟', cause: "Kids' health",
    url: 'https://www.stjude.org/', example: false,
    blurb: 'They treat kids with cancer and other serious illnesses, and families never get a bill for care.',
    impacts: [
      'Families never receive a bill from St. Jude for treatment, travel, housing, or food.',
      'That way, a family can focus on helping their child get better.',
      'Gifts also help St. Jude find better treatments for childhood cancer and other serious illnesses.',
    ],
  },
  {
    id: 'donorschoose', name: 'DonorsChoose', emoji: '📚', cause: 'Kids and classrooms',
    url: 'https://www.donorschoose.org/', example: false,
    blurb: 'They buy books, pencils, and other supplies for classrooms that do not have enough.',
    impacts: [
      'You can give as little as $1.',
      'They buy the exact items a teacher asked for and ship them to the classroom.',
      'Every donor gets a thank-you from the teacher and a report of how the money was spent.',
    ],
  },
  {
    id: 'feeding-america', name: 'Feeding America', emoji: '🍎', cause: 'Hunger',
    url: 'https://www.feedingamerica.org/', example: false,
    blurb: 'They help fill food banks so families who need dinner can have a meal.',
    impacts: [
      'They say $1 helps provide at least 10 meals.',
      'A lot of the food is donated so it does not go to waste.',
      'Your gift helps cover sorting, storing, and transporting that food to food banks.',
    ],
  },
  {
    id: 'national-park-foundation', name: 'National Park Foundation', emoji: '🏞️', cause: 'Parks and outdoors',
    url: 'https://www.nationalparks.org/', example: false,
    blurb: "They help take care of America's national parks — the trails, trees, and wild places we visit.",
    impacts: [
      'Gifts help take care of trails, visitor centers, and historic places in the parks.',
      'They help protect wildlife and wild places.',
      'They also help kids and families visit and learn in the parks.',
    ],
  },
]);
export const enrichCharity = (c) => {
  if (!c) return c;
  const cat = defaultCharities().find(x => x.id === c.id);
  if (!cat) return c;
  return { ...cat, ...c, impacts: (c.impacts && c.impacts.length) ? c.impacts : cat.impacts, url: c.url || cat.url, cause: c.cause || cat.cause };
};
export const defaultSettings = () => ({ allowanceCents: 1000, allowanceDow: 0, spendAprBps: 200, saveTeaserBps: 500, saveAfterBps: 100, teaserCapCents: 50000, coolingDays: 14, charityExampleOnly: false, matchBps: 10000, matchCapCents: 0,
  // Money rules a parent can change (today's rules are the defaults). Changes only apply going forward.
  allowanceHour: 8, teaserOn: true, lockupOn: true, giveFromSaveExempt: true, giveOn: true, choresOn: false, giftsOn: false, kidPhotosOn: true, perKidAllowance: false, kidAllowance: {}, hiddenCharities: [], boardTotals: true, teamBonusOn: true, teamBonusPct: 50, choreDefaultCents: 25, starWeekCents: 500, kioskShowStars: true, statementEmailsOn: true });

export function newState(today) {
  return {
    v: 1, today, nextId: 1, settings: defaultSettings(),
    parents: [{ id: 'sergio', name: 'Sergio', emoji: '🧔' }, { id: 'ashley', name: 'Ashley', emoji: '👩' }],
    kids: {
      cora: { id: 'cora', name: 'Cora', grade: '1st grade', emoji: '🦄', color: '#ff7eb6', pin: '1111', savePct: 50 },
      amelia: { id: 'amelia', name: 'Amelia', grade: '3rd grade', emoji: '🦊', color: '#ff9f4a', pin: '2222', savePct: 60 },
    },
    kidOrder: ['cora', 'amelia'], parentCode: '0000',
    txs: [], moves: [], requests: [], goals: [], envelopes: [], sibReqs: [], donations: [], payouts: [], chores: [], choreItems: [], charities: defaultCharities(),
  };
}
const id = s => s.nextId++;

export function addTx(s, t) { const tx = { id: id(s), day: s.today, by: 'Bank', note: '', ...t }; s.txs.push(tx); return tx; }
export const balance = (s, kid, bucket) => s.txs.reduce((a, t) => a + (t.kid === kid && t.bucket === bucket ? t.cents : 0), 0);
export const totalBalance = (s, kid) => balance(s, kid, 'spend') + balance(s, kid, 'save');
export const giftBalance = (s, kid) => s.txs.reduce((a, t) => a + (t.kid === kid && t.bucket === 'gift' ? t.cents : 0), 0);
export const giveBalance = (s, kid) => balance(s, kid, 'give');
export const owedTotal = (s, kid) => totalBalance(s, kid) + giveBalance(s, kid) + giftBalance(s, kid);
export const siblingOf = (s, kid) => s.kidOrder.find(k => k !== kid);
export const kidName = (s, kid) => (s.kids[kid] && s.kids[kid].name) || kid;
export const interestEarned = (s, kid, bucket) => s.txs.reduce((a, t) => a + (t.kid === kid && t.cat === 'interest' && (!bucket || t.bucket === bucket) ? t.cents : 0), 0);
export const teaserActive = (s, kid) => s.settings.teaserOn !== false && interestEarned(s, kid, 'save') < s.settings.teaserCapCents;
export const saveRateBps = (s, kid) => (teaserActive(s, kid) ? s.settings.saveTeaserBps : s.settings.saveAfterBps);
export const allowanceFor = (s, kid) => { const m = s.settings.perKidAllowance ? (s.settings.kidAllowance || {}) : {}; return Number.isInteger(m[kid]) ? m[kid] : s.settings.allowanceCents; };
export const lockupDays = s => (s.settings.lockupOn === false ? 0 : s.settings.coolingDays);
export const visibleCharities = s => (s.charities || []).filter(c => !(s.settings.hiddenCharities || []).includes(c.id));
export const spendInterestFor = (s, bal) => roundDiv(Math.max(0, bal) * s.settings.spendAprBps, 120000); // APR/12
export const saveInterestFor = (s, kid, bal) => roundDiv(Math.max(0, bal) * saveRateBps(s, kid), 10000);
export const nextInterestDay = s => firstOfNextMonth(s.today);

const err = m => { throw new Error(m); };
/** Feature switches (v18): chores and gifts between sisters are off until a parent turns them on. Data is kept while off. */
export const choresOn = s => !!s && !!s.settings && s.settings.choresOn === true;
export const giftsOn = s => !!s && !!s.settings && s.settings.giftsOn === true;
const needChores = s => { if (!choresOn(s)) err('Earn is turned off for your family. A parent can turn it on in Money rules → Features.'); };
const needGifts = s => { if (!giftsOn(s)) err('Gifts between sisters are turned off for your family. A parent can turn them on in Money rules → Features.'); };
const posCents = c => { if (!Number.isInteger(c) || c <= 0) err('Enter an amount bigger than $0.'); };

export const DEPOSIT_TYPES = {
  iou: { label: 'IOU paid in', emoji: '📝' }, allowance: { label: 'Extra allowance', emoji: '💵' },
  chores: { label: 'Task money', emoji: '🧹' }, gift: { label: 'Gift', emoji: '🎁' },
};
export const WITHDRAW_TYPES = {
  store: { label: 'Covered at the store', emoji: '🛒' },
  apple: { label: 'Apple Cash payout', emoji: '⌚' }, // kept only so old history keeps its label; not offered (see applePayoutOn)
};
/** What a parent can log by hand today. Apple Cash payout is behind the settings flag applePayoutOn (default off). */
export const withdrawTypes = s => Object.fromEntries(Object.entries(WITHDRAW_TYPES).filter(([k]) => k !== 'apple' || (s && s.settings && s.settings.applePayoutOn === true)));

export function deposit(s, { kid, bucket, type, cents, note = '', by }) {
  posCents(cents); const t = DEPOSIT_TYPES[type] || err('Pick a deposit type.');
  const label = type === 'iou' ? 'IOU from ' + by : t.label;
  return addTx(s, { kid, bucket, cat: 'deposit', type, cents, label, emoji: t.emoji, note, by });
}
export function withdraw(s, { kid, bucket, type, cents, note = '', by }) {
  posCents(cents); const t = withdrawTypes(s)[type] || err(type === 'apple' ? 'Apple Cash payouts are not available yet.' : 'Pick a withdrawal type.');
  if (cents > balance(s, kid, bucket)) err('That is more than the ' + bucket + ' balance (' + fmt(balance(s, kid, bucket)) + ').');
  return addTx(s, { kid, bucket, cat: 'spend', type, cents: -cents, label: t.label, emoji: t.emoji, note, by });
}

// ---- Withdrawals from Spend (v18): two ways, "Cash" or "Buy something" ---------------------------------------------
// Either way the money leaves Spend at once, like an ATM. Cash: a parent hands over real money. Buy: a parent buys the thing.
// Statuses: out (still to hand over / to buy) -> handed (handed over / bought), or undone (refunded after a mistake).
// Legacy 'spend requests' (pending/approved/declined) are kept readable; any still pending are converted by settleLegacySpend.
export const WITHDRAW_METHODS = {
  cash: { label: 'Cash', emoji: '💵', blurb: who => 'Get real money from ' + who },
  buy: { label: 'Buy something', emoji: '🛍️', blurb: who => who + ' buys it for you with your money' },
};
export const withdrawalMethod = r => (r && r.method === 'buy' ? 'buy' : 'cash');
/** One wording for receipts, statements and history. who = what the kid calls the parent (Dad). */
export const WITHDRAWAL_STATUS_LABEL = { out: 'Cash to pick up', handed: 'Cash handed over', undone: 'Put back in Spend' };
export function withdrawalStatusText(r, who = 'a parent') {
  if (r.status === 'undone') return 'Put back in Spend';
  if (withdrawalMethod(r) === 'buy') return r.status === 'handed' ? 'Bought' : 'Waiting for ' + who + ' to buy';
  return r.status === 'handed' ? 'Cash handed over' : 'Cash to pick up';
}
export const withdrawalKindText = r => (withdrawalMethod(r) === 'buy' ? 'Buy something, from Spend' : 'Cash withdrawal from Spend');
function makeWithdrawal(s, { kid, cents, what, method }) {
  if (!s.kids[kid]) err('Pick who is taking money out.');
  posCents(cents); what = String(what || '').trim().slice(0, 40);
  if (method === 'buy' && !what) err('Tell us what you want to buy.');
  const bal = balance(s, kid, 'spend');
  if (cents > bal) err('You only have ' + fmt(bal) + ' in Spend.');
  const rid = id(s), buy = method === 'buy';
  const tx = addTx(s, { kid, bucket: 'spend', cat: 'spend', type: 'withdrawal', cents: -cents, label: what || 'Cash withdrawal', emoji: buy ? '🛍️' : '🏧', note: buy ? 'Parent buys it' : (what ? 'Cash withdrawal' : ''), by: kidName(s, kid), reqId: rid });
  const r = { id: rid, kind: 'withdrawal', method: buy ? 'buy' : 'cash', kid, cents, what, day: s.today, status: 'out', txId: tx.id };
  s.requests.push(r);
  return { ...r, receipt: withdrawalReceipt(s, r) };
}
export function withdrawCash(s, { kid, cents, what = '' }) { return makeWithdrawal(s, { kid, cents, what, method: 'cash' }); }
export function withdrawBuy(s, { kid, cents, what = '' }) { return makeWithdrawal(s, { kid, cents, what, method: 'buy' }); }
export const withdrawals = (s, kid) => s.requests.filter(r => r.kind === 'withdrawal' && (!kid || r.kid === kid));
export const cashToHandOver = (s, kid) => withdrawals(s, kid).filter(r => r.status === 'out' && withdrawalMethod(r) === 'cash');
export const thingsToBuy = (s, kid) => withdrawals(s, kid).filter(r => r.status === 'out' && withdrawalMethod(r) === 'buy');
export function withdrawalReceipt(s, r) {
  return { id: r.id, kid: r.kid, name: kidName(s, r.kid), cents: r.cents, what: r.what || '', method: withdrawalMethod(r), day: r.day, status: r.status, balanceAfterCents: balance(s, r.kid, 'spend') };
}
const findWithdrawal = (s, rid) => { const r = s.requests.find(x => x.id === rid && x.kind === 'withdrawal'); if (!r) err('That withdrawal was not found.'); return r; };
/** A parent has handed over the cash (or bought the thing). Safe to tap twice. */
export function handOver(s, rid, by) {
  const r = findWithdrawal(s, rid);
  if (r.status === 'handed') return r;
  if (r.status !== 'out') err('That withdrawal was undone.');
  r.status = 'handed'; r.decidedBy = by; r.decidedDay = s.today; return r;
}
export const markBought = handOver;
/** For mistakes: put the money back in Spend. Safe to tap twice. */
export function undoWithdrawal(s, rid, by, note = '') {
  const r = findWithdrawal(s, rid);
  if (r.status === 'undone') return r;
  addTx(s, { kid: r.kid, bucket: 'spend', cat: 'spend', type: 'withdrawal-undo', cents: r.cents, label: 'Put back in Spend', emoji: '↩️', note: (r.what ? r.what + ' · ' : '') + 'Put back by ' + by, by, reqId: r.id });
  r.status = 'undone'; r.decidedBy = by; r.decidedDay = s.today; r.note = String(note || ''); return r;
}
/** Old API/iOS name: now takes the money out right away. */
export function requestSpend(s, a) { return withdrawCash(s, a); }
/** Spend requests that were still waiting when v18 arrived become withdrawals to hand over (or are closed if the money is gone). */
export function settleLegacySpend(s) {
  let n = 0;
  for (const r of s.requests) {
    if (r.kind === 'gift' || r.kind === 'withdrawal' || r.status !== 'pending') continue;
    r.kind = 'withdrawal'; n++;
    if (r.cents <= balance(s, r.kid, 'spend')) {
      const tx = addTx(s, { kid: r.kid, bucket: 'spend', cat: 'spend', type: 'withdrawal', cents: -r.cents, label: r.what || 'Cash withdrawal', emoji: '🏧', note: 'Cash withdrawal', by: kidName(s, r.kid), reqId: r.id });
      r.status = 'out'; r.txId = tx.id;
    } else { r.status = 'undone'; r.note = 'Not enough in Spend'; r.decidedBy = 'Bank'; r.decidedDay = s.today; }
  }
  return n;
}
export function decideRequest(s, rid, approve, by, note = '') {
  const r = s.requests.find(x => x.id === rid);
  if (r && r.kind === 'withdrawal') return approve ? handOver(s, rid, by) : undoWithdrawal(s, rid, by, note); // old callers
  if (!r || r.status !== 'pending') err('That request was already answered.');
  if (approve) {
    if (r.kind === 'gift') {
      if (r.cents > envBalance(s, r.envId)) err('Not enough left in that gift envelope (' + fmt(envBalance(s, r.envId)) + ').');
      const who = kidName(s, r.forKid);
      addTx(s, { kid: r.kid, bucket: 'gift', envId: r.envId, cat: 'gift-out', type: 'gift-spend', cents: -r.cents, label: r.what, emoji: '🎁', note: 'Gift for ' + who + ', approved by ' + by, by, forKid: r.forKid });
    } else {
      if (r.cents > balance(s, r.kid, 'spend')) err('Not enough in Spend for this anymore (' + fmt(balance(s, r.kid, 'spend')) + ').');
      addTx(s, { kid: r.kid, bucket: 'spend', cat: 'spend', type: 'request', cents: -r.cents, label: r.what, emoji: '🛍️', note: 'Approved by ' + by, by });
    }
    r.status = 'approved';
  } else r.status = 'declined';
  r.decidedBy = by; r.decidedDay = s.today; r.note = note; return r;
}

// ---- Save -> Spend (14 day cooling-off) / Spend -> Save (instant) ----------
export const waitingMoves = (s, kid) => s.moves.filter(m => m.kid === kid && m.status === 'waiting');
export const moveReady = (s, m) => m.status === 'waiting' && s.today >= m.readyDay;
export const moveDaysLeft = (s, m) => Math.max(0, m.readyDay - s.today);
export const reservedInMoves = (s, kid) => waitingMoves(s, kid).reduce((a, m) => a + m.cents, 0);
export const movableSave = (s, kid) => balance(s, kid, 'save') - reservedInMoves(s, kid);
export function requestMove(s, { kid, cents }) {
  posCents(cents); if (cents > movableSave(s, kid)) err('You can ask to move up to ' + fmt(movableSave(s, kid)) + ' (some Save money is already waiting).');
  const m = { id: id(s), kid, cents, startDay: s.today, readyDay: s.today + lockupDays(s), status: 'waiting' }; s.moves.push(m);
  if (lockupDays(s) === 0) confirmMove(s, m.id); // lockup is off: the move is instant
  return m;
}
export function confirmMove(s, mid) {
  const m = s.moves.find(x => x.id === mid); if (!m || m.status !== 'waiting') err('That move is not waiting.');
  if (!moveReady(s, m)) err('Not yet — ' + moveDaysLeft(s, m) + ' more days.');
  if (m.cents > balance(s, m.kid, 'save')) err('Not enough in Save.');
  addTx(s, { kid: m.kid, bucket: 'save', cat: 'transfer', type: 'move', cents: -m.cents, label: 'Moved to Spend', emoji: '➡️', by: s.kids[m.kid].name });
  addTx(s, { kid: m.kid, bucket: 'spend', cat: 'transfer', type: 'move', cents: m.cents, label: 'Moved from Save', emoji: '⬅️', by: s.kids[m.kid].name });
  m.status = 'done'; m.doneDay = s.today; return m;
}
export function cancelMove(s, mid) { const m = s.moves.find(x => x.id === mid); if (!m || m.status !== 'waiting') err('That move is not waiting.'); m.status = 'cancelled'; m.doneDay = s.today; return m; }
export function spendToSave(s, { kid, cents }) {
  posCents(cents); if (cents > balance(s, kid, 'spend')) err('You only have ' + fmt(balance(s, kid, 'spend')) + ' in Spend.');
  addTx(s, { kid, bucket: 'spend', cat: 'transfer', type: 'move', cents: -cents, label: 'Moved to Save', emoji: '➡️', by: s.kids[kid].name });
  addTx(s, { kid, bucket: 'save', cat: 'transfer', type: 'move', cents, label: 'Moved from Spend', emoji: '⬅️', by: s.kids[kid].name });
}

// ---- Goals & allowance split ---------------------------------------------
const goalBg = v => (/^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : '');
export function addGoal(s, { kid, name, cents, emoji, bg }) { posCents(cents); name = String(name || '').trim().slice(0, 40); if (!name) err('Name your goal.'); const mine = s.goals.filter(x => x.kid === kid); const order = mine.length ? Math.max(...mine.map(x => +x.order || 0)) + 1 : 0; const g = { id: id(s), kid, name, cents, emoji: String(emoji || '⭐').slice(0, 8), bg: goalBg(bg), created: s.today, order }; s.goals.push(g); return g; }
/** A kid's active goals in priority order (#1 first). Goals without an order keep the order they were made in. */
export function goalsFor(s, kid) { return s.goals.filter(g => g.kid === kid).slice().sort((a, b) => (+a.order || 0) - (+b.order || 0) || a.id - b.id); }
/**
 * Waterfall: pour the savings into goals in the order given. Each goal takes what it needs before the next one gets anything,
 * so $15 over three $10 goals is $10 / $5 / $0, never "enough" for all three. Pure: no state, no side effects.
 * Returns one row per goal: { goal, rank (1-based), funded, left, pct (0-100, floor), state: 'ready' | 'partial' | 'waiting' }.
 */
export function waterfall(goals, savings) {
  let pool = Math.max(0, Math.floor(+savings || 0));
  return (goals || []).map((g, i) => {
    const need = Math.max(0, Math.floor(+g.cents || 0)), funded = Math.min(pool, need); pool -= funded;
    const left = need - funded, pct = need ? Math.floor(funded * 100 / need) : 100;
    return { goal: g, rank: i + 1, funded, left, pct, state: left === 0 ? 'ready' : funded > 0 ? 'partial' : 'waiting' };
  });
}
/** The waterfall for one kid: their Save balance across their goals in priority order. */
export function goalPlan(s, kid) { return waterfall(goalsFor(s, kid), balance(s, kid, 'save')); }
/** Edit a goal: name, price, picture, color. Only the fields given change. The caller checks who may edit it. */
export function editGoal(s, { id: gid, name, cents, emoji, bg }) {
  const g = s.goals.find(x => x.id === gid); if (!g) err('That goal was not found.');
  if (name !== undefined) { const n = String(name || '').trim().slice(0, 40); if (!n) err('Name your goal.'); g.name = n; }
  if (cents !== undefined) { posCents(cents); if (cents > 100000000) err('That price is too big.'); g.cents = cents; }
  if (emoji !== undefined) g.emoji = String(emoji || '⭐').slice(0, 8);
  if (bg !== undefined) g.bg = goalBg(bg);
  return g;
}
/** Set a kid's goal priorities. ids must list every one of that kid's goals exactly once, #1 first. */
export function reorderGoals(s, kid, ids) {
  const mine = s.goals.filter(g => g.kid === kid); const want = (Array.isArray(ids) ? ids : []).map(Number);
  if (want.length !== mine.length || new Set(want).size !== want.length || !want.every(i => mine.some(g => g.id === i))) err('The goal list changed. Refresh and try again.');
  want.forEach((gid, i) => { mine.find(g => g.id === gid).order = i; });
  return goalsFor(s, kid);
}
/** Change a goal's look (emoji and/or card color). Kids can only touch their own goals; the caller checks who is asking. */
export function styleGoal(s, { id: gid, emoji, bg }) { const g = s.goals.find(x => x.id === gid); if (!g) err('That goal was not found.'); if (emoji !== undefined) g.emoji = String(emoji || '⭐').slice(0, 8); if (bg !== undefined) g.bg = goalBg(bg); return g; }
export function removeGoal(s, gid) { s.goals = s.goals.filter(g => g.id !== gid); }
export function setSplit(s, kid, pct) { s.kids[kid].savePct = Math.max(0, Math.min(100, Math.round(pct))); }
export const PARENT_EMOJIS = ['🙂','😊','😄','😎','🤓','😇','🤗','🤩','😌','🤠','🧑','👨','👩','🧔','👱','👴','👵','🦊','🐻','🐼','🦁','🐯','🐺','🦉','🐈','🐕','🐧','🐬','🐢','🌻','🌿','🍀','☕','📚','🎨','🎵','⚽','🚴','✈️','🌟','🌙','🌈','🏠'];
export function setParentEmoji(s, parentId, emoji) {
  if (!PARENT_EMOJIS.includes(emoji)) err('Pick a picture from the list.');
  const p = (s.parents || []).find(x => x.id === parentId);
  if (!p) err('Unknown parent.');
  p.emoji = emoji;
  return p;
}

export const KID_EMOJIS = ['🦄','🦊','🐱','🐶','🐻','🐼','🐨','🦁','🐯','🐸','🐵','🐰','🐮','🐙','🦋','🐝','🐢','🐬','🐳','🐧','🦉','🐤','🌸','🌈','⭐','🌙','🎈','🎀','⚽','🎮','🎨','📚','🎵','🍕','🍦','🍓','🚀'];
export function setKidEmoji(s, kid, emoji) {
  emoji = String(emoji || '').trim();
  if (!KID_EMOJIS.includes(emoji)) err('Pick a picture from the list.');
  if (!s.kids[kid]) err('Unknown kid.');
  s.kids[kid].emoji = emoji;
}
export const allowanceSplit = (s, kid) => { const a = allowanceFor(s, kid); const save = roundDiv(a * s.kids[kid].savePct, 100); return { save, spend: a - save }; };
/** First day of the current allowance "week": the most recent allowance day (today counts), starting at the beginning of that day. Sunday when not configured. */
export const allowanceWeekStart = s => { const a = s.settings && Number.isInteger(s.settings.allowanceDow) ? s.settings.allowanceDow : 0; return s.today - ((dow(s.today) - a + 7) % 7); };
/** What a kid has earned from PAID tasks since the allowance week started (their share, team bonus included), and what is still waiting for a parent. */
export function earnedThisWeek(s, kid) {
  const from = allowanceWeekStart(s); let cents = 0, waiting = 0;
  for (const i of (s.choreItems || [])) {
    if (!choreMembers(i).includes(kid)) continue;
    if (i.status === 'approved') { const d = i.decidedDay ?? i.day; if (d >= from) cents += paidTo(i, kid); }
    else if (i.status === 'pending') { const m = choreMembers(i).filter(Boolean); waiting += chorePayout(s, i.cents, Math.max(1, m.length)).shares[m.indexOf(kid)] || 0; }
  }
  return { cents, waiting, from };
}
export const nextAllowanceDay = s => { let d = s.today + 1; while (dow(d) !== s.settings.allowanceDow) d++; return d; };

export const SETTING_LIMITS = { allowanceCents: [0, 50000], allowanceDow: [0, 6], allowanceHour: [0, 23], spendAprBps: [0, 3000], saveTeaserBps: [0, 2000], saveAfterBps: [0, 2000], teaserCapCents: [0, 10000000], coolingDays: [0, 90], matchBps: [0, 50000], matchCapCents: [0, 1000000], teamBonusPct: [0, 100], choreDefaultCents: [1, 50000], starWeekCents: [100, 500] };
export function validateSettings(n, kids) {
  for (const [k, [lo, hi]] of Object.entries(SETTING_LIMITS)) {
    if (!Number.isInteger(n[k]) || n[k] < lo || n[k] > hi) err('Check “' + k + '”: it should be a whole number from ' + lo + ' to ' + hi + '.');
  }
  for (const k of ['teaserOn', 'lockupOn', 'giveFromSaveExempt', 'giveOn', 'boardTotals', 'teamBonusOn', 'choresOn', 'giftsOn', 'kidPhotosOn', 'perKidAllowance', 'kioskShowStars', 'statementEmailsOn']) if (typeof n[k] !== 'boolean') err('“' + k + '” must be on or off.');
  const ka = n.kidAllowance;
  if (!ka || typeof ka !== 'object' || Array.isArray(ka)) err('Per-kid allowance must be a list.');
  for (const [kid, c] of Object.entries(ka)) {
    if (kids && !kids.includes(kid)) err('Unknown kid in the allowance list.');
    if (!Number.isInteger(c) || c < 0 || c > 50000) err('A kid’s allowance must be $0 to $500.');
  }
  if (!Array.isArray(n.hiddenCharities) || n.hiddenCharities.some(x => typeof x !== 'string' || x.length > 60) || n.hiddenCharities.length > 100) err('Check the list of hidden charities.');
  // v18 stars v3: optional per-family paid stars per week and amount per star. Unset = legacy weekly value split over 5.
  if (n.starWeekCap !== undefined && n.starWeekCap !== null && (!Number.isInteger(n.starWeekCap) || n.starWeekCap < 1 || n.starWeekCap > 10)) err('Paid stars a week should be a whole number from 1 to 10.');
  if (n.starUnitCents !== undefined && n.starUnitCents !== null && (!Number.isInteger(n.starUnitCents) || n.starUnitCents < 25 || n.starUnitCents > 500 || n.starUnitCents % 5 !== 0)) err('The amount per star should be $0.25 to $5.00, in 5¢ steps.');
}
export function updateSettings(s, patch) {
  const n = { ...defaultSettings(), ...s.settings, ...patch };
  validateSettings(n, s.kidOrder);
  // An older app that only changes the weekly star value goes back to the legacy rule (that value split over 5).
  if (patch && patch.starWeekCents !== undefined && patch.starWeekCap === undefined && patch.starUnitCents === undefined && s.settings && s.settings.starWeekCents !== patch.starWeekCents) { delete n.starWeekCap; delete n.starUnitCents; }
  for (const k of ['starWeekCap', 'starUnitCents']) if (n[k] === null) delete n[k];
  // Only known keys are kept.
  const known = Object.keys(defaultSettings()).concat(['charityExampleOnly', 'starWeekCap', 'starUnitCents']);
  s.settings = Object.fromEntries(Object.entries(n).filter(([k]) => known.includes(k)));
  return s.settings;
}
export function settingsDiff(before, after) {
  const out = [];
  for (const k of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    const a = JSON.stringify(before ? before[k] : undefined), b = JSON.stringify(after ? after[k] : undefined);
    if (a !== b) out.push(k + ': ' + a + ' → ' + b);
  }
  return out;
}

// ---- Time travel ------------------------------------------------------------
export function advanceDay(s) {
  const ev = []; s.today += 1; const d = s.today; spawnChores(s);
  if (toYMD(d).d === 1) {
    for (const kid of s.kidOrder) {
      const sp = spendInterestFor(s, balance(s, kid, 'spend'));
      const rate = saveRateBps(s, kid);
      const sv = saveInterestFor(s, kid, balance(s, kid, 'save'));
      const teaser = teaserActive(s, kid);
      const SP = s.settings.spendAprBps;
      if (sp > 0) { addTx(s, { kid, bucket: 'spend', cat: 'interest', type: 'interest', cents: sp, label: 'Interest', emoji: '🌱', note: fmtPct(SP) + ' a year, paid monthly' }); ev.push({ day: d, kind: 'interest', kid, bucket: 'spend', cents: sp }); }
      if (sv > 0) { addTx(s, { kid, bucket: 'save', cat: 'interest', type: 'interest', cents: sv, label: teaser ? 'Super interest' : 'Interest', emoji: teaser ? '⭐' : '🌱', note: teaser ? fmtPct(rate) + ' a month (super interest)' : fmtPct(yearlyBps(rate)) + ' a year, paid monthly' }); ev.push({ day: d, kind: 'interest', kid, bucket: 'save', cents: sv }); }
      if (teaser && !teaserActive(s, kid)) ev.push({ day: d, kind: 'teaserEnded', kid });
    }
  }
  if (dow(d) === s.settings.allowanceDow) {
    ev.push(...settleStars(s)); // star rewards for the week that just ended
    for (const kid of s.kidOrder) {
      if (allowanceFor(s, kid) <= 0) continue;
      const sp = allowanceSplit(s, kid);
      if (sp.save > 0) addTx(s, { kid, bucket: 'save', cat: 'deposit', type: 'allowance', cents: sp.save, label: 'Weekly allowance', emoji: '💵', note: 'Your Save share' });
      if (sp.spend > 0) addTx(s, { kid, bucket: 'spend', cat: 'deposit', type: 'allowance', cents: sp.spend, label: 'Weekly allowance', emoji: '💵', note: 'Your Spend share' });
      ev.push({ day: d, kind: 'allowance', kid, cents: allowanceFor(s, kid) });
    }
  }
  for (const m of s.moves) if (m.status === 'waiting' && m.readyDay === d) ev.push({ day: d, kind: 'moveReady', kid: m.kid, cents: m.cents });
  return ev;
}
export function advanceDays(s, n) { let ev = []; for (let i = 0; i < n; i++) ev = ev.concat(advanceDay(s)); return ev; }
export function advanceMonth(s) { const target = addMonths(s.today, 1); return advanceDays(s, target - s.today); }

// ---- Statements ---------------------------------------------------------------
export function statementMonths(s, kid) {
  const days = s.txs.filter(t => t.kid === kid).map(t => t.day); if (!days.length) return [];
  let k = monthKey(Math.min(...days)); const last = monthKey(s.today); const out = [];
  while (true) { out.push(k); if (k === last) break; k = nextMonthKey(k); }
  return out.reverse();
}
export function statement(s, kid, key) {
  const start = monthStartDay(key), end = monthStartDay(nextMonthKey(key));
  const res = {};
  const fields = ['opening', 'deposits', 'spending', 'interest', 'moved', 'toGive', 'sibling', 'giftIn', 'giftOut', 'donated', 'closing'];
  for (const bucket of ['spend', 'save', 'give', 'gift']) {
    const all = s.txs.filter(t => t.kid === kid && t.bucket === bucket);
    const opening = all.filter(t => t.day < start).reduce((a, t) => a + t.cents, 0);
    const inM = all.filter(t => t.day >= start && t.day < end);
    const sum = (pred) => inM.filter(pred).reduce((a, t) => a + t.cents, 0);
    const r = {
      opening,
      deposits: sum(t => t.cat === 'deposit' || (t.cat === 'give-in' && (t.source === 'parent' || t.source === 'chore'))),
      spending: sum(t => t.cat === 'spend'),
      interest: sum(t => t.cat === 'interest'),
      moved: sum(t => t.cat === 'transfer' && t.type === 'move'),
      toGive: sum(t => (t.cat === 'transfer' && t.type === 'give') || (t.cat === 'give-in' && t.source === 'kid')),
      sibling: sum(t => t.cat === 'sibling'),
      giftIn: sum(t => t.cat === 'gift-in'),
      giftOut: sum(t => t.cat === 'gift-out'),
      donated: sum(t => t.cat === 'donate' || t.cat === 'donate-return'),
    };
    r.closing = opening + r.deposits + r.spending + r.interest + r.moved + r.toGive + r.sibling + r.giftIn + r.giftOut + r.donated;
    const raw = opening + inM.reduce((a, t) => a + t.cents, 0);
    if (r.closing !== raw) r.closing = raw; // keep identity even if a new cat appears
    res[bucket] = r;
  }
  res.total = {}; for (const f of fields) res.total[f] = res.spend[f] + res.save[f] + res.give[f] + res.gift[f];
  res.txs = s.txs.filter(t => t.kid === kid && t.day >= start && t.day < end).sort((a, b) => a.day - b.day || a.id - b.id);
  res.donations = (s.donations || []).filter(d => d.kid === kid && d.status === 'donated' && d.donatedDay >= start && d.donatedDay < end);
  res.match = res.donations.reduce((a, d) => a + (d.matchCents || 0), 0);
  res.given = res.donations.reduce((a, d) => a + d.cents + (d.matchCents || 0), 0);
  res.partial = key === monthKey(s.today); res.start = start; res.endDay = Math.min(end - 1, s.today);
  // Income-by-source & Money Out summary with exact opening + totalIn - totalOut === closing identity.
  let allowance = 0, allowanceSave = 0, allowanceSpend = 0, allowanceGive = 0;
  let gifts = 0, starsNet = 0, tasksNet = 0, interest = 0, interestSave = 0, interestSpend = 0;
  let spentNet = 0, donateNet = 0;
  const taskItemIds = new Set();
  let looseTasks = 0;
  for (const t of res.txs) {
    if (t.cat === 'transfer' || (t.cat === 'give-in' && t.source === 'kid')) continue;
    if (t.cat === 'deposit' && t.type === 'allowance') {
      allowance += t.cents;
      if (t.bucket === 'save') allowanceSave += t.cents;
      else if (t.bucket === 'spend') allowanceSpend += t.cents;
      else if (t.bucket === 'give') allowanceGive += t.cents;
    } else if (t.type === 'stars') {
      starsNet += t.cents;
    } else if (t.type === 'chores' || (t.cat === 'give-in' && t.source === 'chore')) {
      tasksNet += t.cents;
      if (t.cents > 0) {
        if (t.choreItemId != null) taskItemIds.add(String(t.choreItemId));
        else looseTasks++;
      }
    } else if (t.cat === 'interest') {
      interest += t.cents;
      if (t.bucket === 'save') interestSave += t.cents;
      else if (t.bucket === 'spend') interestSpend += t.cents;
    } else if (t.cat === 'donate' || t.cat === 'donate-return') {
      donateNet += t.cents;
    } else if (t.cat === 'spend' || t.cat === 'gift-out' || (t.cat === 'withdraw' && t.type !== 'stars')) {
      spentNet += t.cents;
    } else if (t.cents >= 0) {
      gifts += t.cents;
    } else {
      spentNet += t.cents;
    }
  }
  let starsCents = starsNet > 0 ? starsNet : 0;
  if (starsNet < 0) spentNet += starsNet;
  let tasksCents = tasksNet > 0 ? tasksNet : 0;
  if (tasksNet < 0) spentNet += tasksNet;
  let given = donateNet < 0 ? -donateNet : 0;
  if (donateNet > 0) gifts += donateNet;
  let spent = spentNet < 0 ? -spentNet : 0;
  if (spentNet > 0) gifts += spentNet;
  const opening = res.total.opening, closing = res.total.closing;
  let totalIn = allowance + gifts + starsCents + tasksCents + interest;
  let totalOut = spent + given;
  const residual = (closing - opening) - (totalIn - totalOut);
  if (residual > 0) { gifts += residual; totalIn += residual; }
  else if (residual < 0) { spent += -residual; totalOut += -residual; }
  const monthStars = (s.stars || []).filter(x => x.kid === kid && !x.undone && x.day >= start && x.day < end);
  let starsPaid = 0;
  for (const x of monthStars) {
    if (x.settled) { if ((x.paidCents || 0) > 0) starsPaid++; }
    else {
      const wkLive = liveStars(s, kid, x.weekStart);
      const idx = wkLive.findIndex(y => y.id === x.id);
      if (idx >= 0 && idx < starPaidCap(s)) starsPaid++;
    }
  }
  const starsTotal = monthStars.length, starsBonus = Math.max(0, starsTotal - starsPaid);
  res.summary = {
    opening, closing, delta: closing - opening,
    allowance, allowanceSave, allowanceSpend, allowanceGive,
    gifts,
    starsCents, starsTotal, starsPaid, starsBonus,
    tasksCents, tasksCount: taskItemIds.size + looseTasks,
    interest, interestSave, interestSpend,
    spent, given, matched: res.match,
    totalIn, totalOut,
  };
  return res;
}

// ---- Seed demo history -----------------------------------------------------------
export function seed(today) {
  const N = 126; // ~18 weeks of history
  const s = newState(today - N);
  s.settings.choresOn = true; s.settings.giftsOn = true; // the demo history needs them; both are switched off again at the end (data stays, UI hides it)
  const A = (fn) => fn;
  const ev = {
    0: () => { deposit(s, { kid: 'cora', bucket: 'save', type: 'gift', cents: 2000, note: 'Birthday money', by: 'Ashley' }); deposit(s, { kid: 'amelia', bucket: 'save', type: 'gift', cents: 6000, note: 'Birthday money', by: 'Sergio' }); deposit(s, { kid: 'amelia', bucket: 'spend', type: 'iou', cents: 1500, note: 'Lemonade stand cleanup', by: 'Sergio' });
      addGoal(s, { kid: 'cora', name: 'Unicorn castle', cents: 20000, emoji: '🦄' }); addGoal(s, { kid: 'amelia', name: 'Switch game', cents: 25000, emoji: '🎮' }); },
    14: () => { const r = withdrawCash(s, { kid: 'amelia', cents: 800, what: 'Slime' }); s.today += 1; handOver(s, r.id, 'Ashley'); s.today -= 1; },
    20: () => deposit(s, { kid: 'amelia', bucket: 'spend', type: 'chores', cents: 500, note: 'Raked the yard', by: 'Sergio' }),
    28: () => { const r = withdrawCash(s, { kid: 'cora', cents: 400, what: 'Sticker book' }); handOver(s, r.id, 'Sergio'); },
    33: () => deposit(s, { kid: 'cora', bucket: 'spend', type: 'chores', cents: 300, note: 'Fed the dog all week', by: 'Ashley' }),
    40: () => { requestMove(s, { kid: 'amelia', cents: 1500 }); },
    55: () => { const m = s.moves.find(x => x.kid === 'amelia' && x.status === 'waiting'); confirmMove(s, m.id); },
    58: () => deposit(s, { kid: 'amelia', bucket: 'spend', type: 'iou', cents: 1200, note: 'Pizza night IOU', by: 'Sergio' }),
    64: () => { const r = withdrawCash(s, { kid: 'amelia', cents: 1200, what: 'Chapter book' }); handOver(s, r.id, 'Sergio'); },
    75: () => deposit(s, { kid: 'cora', bucket: 'save', type: 'gift', cents: 1000, note: 'From Grandma', by: 'Ashley' }),
    84: () => { const r = withdrawCash(s, { kid: 'cora', cents: 350, what: 'Ice cream' }); handOver(s, r.id, 'Ashley'); },
    90: () => { withdraw(s, { kid: 'amelia', bucket: 'spend', type: 'store', cents: 1000, note: 'Art supplies', by: 'Ashley' }); addGoal(s, { kid: 'amelia', name: 'Art kit', cents: 3500, emoji: '🎨' }); },
    100: () => spendToSave(s, { kid: 'cora', cents: 300 }),
    104: () => withdraw(s, { kid: 'amelia', bucket: 'spend', type: 'store', cents: 500, note: 'Covered at the store (logged by hand)', by: 'Sergio' }),
    70: () => { addToGive(s, { kid: 'amelia', cents: 2000, by: 'Ashley' }); addToGive(s, { kid: 'cora', cents: 1500, by: 'Sergio' }); },
    82: () => { siblingSend(s, { from: 'amelia', to: 'cora', cents: 200, note: 'Thanks for sharing stickers' }); },
    95: () => { addGiftEnvelope(s, { kid: 'cora', forKid: 'amelia', occasion: "Amelia's birthday", cents: 2000, by: 'Sergio' }); },
    101: () => { moveToGive(s, { kid: 'cora', fromBucket: 'spend', cents: 500 }); },
    108: () => { moveToGive(s, { kid: 'amelia', fromBucket: 'spend', cents: 1500 }); },
    109: () => { const d = requestDonate(s, { kid: 'amelia', charityId: 'donorschoose', cents: 1000 }); decideDonate(s, d.id, true, 'Ashley'); },
    [N - 16]: () => { requestMove(s, { kid: 'cora', cents: 500 }); },
    [N - 9]: () => { requestMove(s, { kid: 'amelia', cents: 1000 }); },
    [N - 5]: () => { requestDonate(s, { kid: 'amelia', charityId: 'national-park-foundation', cents: 500 }); },
    [N - 3]: () => { requestSibling(s, { from: 'cora', to: 'amelia', cents: 300, what: 'Ice cream I bought you' }); },
    [N - 2]: () => { withdrawCash(s, { kid: 'amelia', cents: 800, what: 'Glitter slime kit' }); },
    [N - 1]: () => { withdrawCash(s, { kid: 'cora', cents: 300, what: 'Hair clips' }); },
  };
  for (let i = 0; i < N; i++) { ev[i]?.(); advanceDay(s); }
  ev[N]?.();
  // Demo chores (v16): a few for today so the family board is not empty.
  s.today = today;
  createChore(s, { title: 'Take out the garbage', cents: 200, assignment: 'open', schedule: { kind: 'weekly' } }, 'Sergio');
  createChore(s, { title: 'Clean up after the dog', cents: 100, assignment: 'open', schedule: { kind: 'anytime' } }, 'Ashley');
  createChore(s, { title: 'Do the dishes', cents: 150, assignment: 'open', schedule: { kind: 'anytime' } }, 'Ashley');
  createChore(s, { title: 'Make your bed', cents: 50, kids: ['cora'], schedule: { kind: 'daily' } }, 'Sergio');
  s.settings.choresOn = false; s.settings.giftsOn = false;
  return s;
}


// ---- Charts & projections (integer cents, no DOM) -------------------------------
export function balanceSeries(s, kid) {
  const txs = s.txs.filter(t => t.kid === kid).sort((a, b) => a.day - b.day || a.id - b.id);
  if (!txs.length) return [{ day: s.today, spend: 0, save: 0, total: 0 }];
  const start = txs[0].day;
  const pts = [];
  let spend = 0, save = 0, i = 0;
  for (let d = start; d <= s.today; d++) {
    while (i < txs.length && txs[i].day === d) {
      if (txs[i].bucket === 'spend') spend += txs[i].cents;
      else if (txs[i].bucket === 'save') save += txs[i].cents;
      i++;
    }
    if (d === start || d === s.today || dow(d) === 0 || toYMD(d).d === 1)
      pts.push({ day: d, spend, save, total: spend + save });
  }
  return pts;
}

export function moneySources(s, kid) {
  let allowance = 0, extras = 0, interest = 0, spent = 0, fromSis = 0, toSis = 0, toGive = 0;
  for (const t of s.txs) {
    if (t.kid !== kid) continue;
    if (t.cat === 'interest' && t.cents > 0) interest += t.cents;
    else if (t.cat === 'deposit' && t.type === 'allowance' && t.cents > 0) allowance += t.cents;
    else if (t.cat === 'deposit' && t.cents > 0) extras += t.cents;
    else if (t.cat === 'spend') spent += -t.cents; // a withdrawal that was undone nets out
    else if (t.cat === 'sibling' && t.cents > 0) fromSis += t.cents;
    else if (t.cat === 'sibling' && t.cents < 0) toSis += -t.cents;
    else if (t.cat === 'transfer' && t.type === 'give' && t.cents < 0) toGive += -t.cents;
  }
  const parts = [
    { id: 'allowance', label: 'Allowance', emoji: '💵', cents: allowance, color: 'var(--spend)' },
    { id: 'extras', label: choresOn(s) ? 'Gifts, IOUs & tasks' : 'Gifts & IOUs', emoji: '🎁', cents: extras, color: 'var(--purple)' },
    { id: 'interest', label: 'Interest', emoji: '🌱', cents: interest, color: 'var(--save)' },
  ];
  if (fromSis) parts.push({ id: 'sister', label: 'From my sister', emoji: '💌', cents: fromSis, color: 'var(--pink)' });
  return {
    allowance, extras, interest, spent, fromSis, toSis, toGive,
    totalIn: allowance + extras + interest + fromSis,
    parts,
  };
}

export function interestByMonth(s, kid) {
  return statementMonths(s, kid).slice().reverse().map(key => {
    const st = statement(s, kid, key);
    const [y, m] = key.split('-').map(Number);
    return { key, label: MONTHS[m - 1].slice(0, 3), year: y, cents: st.total.interest, spend: st.spend.interest, save: st.save.interest, partial: st.partial };
  });
}

/** Project balances months ahead. contribute=false means interest only (no new deposits). weeklySaveCents overrides the Save share of allowance (Spend gets the rest). extraSaveCents is more the kid imagines putting in Save each allowance day (chores, gifts); it is not capped by the allowance. */
export function project(s, kid, { months = 12, contribute = true, weeklySaveCents, extraSaveCents } = {}) {
  const allow = allowanceFor(s, kid);
  const cap = s.settings.teaserOn === false ? 0 : s.settings.teaserCapCents;
  let wSave = weeklySaveCents;
  if (wSave == null) wSave = allowanceSplit(s, kid).save;
  wSave = Math.max(0, Math.min(allow, Math.round(wSave)));
  const extra = Math.max(0, Math.min(100000, Math.round(Number(extraSaveCents) || 0)));
  const wSpend = contribute ? (allow - wSave) : 0;
  if (!contribute) { wSave = 0; }
  const wExtra = contribute ? extra : 0;
  let spend = balance(s, kid, 'spend'), save = balance(s, kid, 'save'), life = interestEarned(s, kid, 'save');
  const start = { spend, save, total: spend + save };
  const marks = [3, 6, 12].filter(n => n <= months).map(n => addMonths(s.today, n));
  const horizons = {};
  const series = [{ day: s.today, month: 0, spend, save, total: spend + save, interest: 0, added: 0 }];
  let interest = 0, added = 0;
  const endDay = addMonths(s.today, months);
  for (let d = s.today + 1; d <= endDay; d++) {
    if (toYMD(d).d === 1) {
      const sp = spendInterestFor(s, spend);
      const rate = life < cap ? s.settings.saveTeaserBps : s.settings.saveAfterBps;
      const sv = roundDiv(Math.max(0, save) * rate, 10000);
      spend += sp; save += sv; life += sv; interest += sp + sv;
    }
    if (contribute && dow(d) === s.settings.allowanceDow && (allow > 0 || wExtra > 0)) {
      if (allow > 0) { spend += wSpend; save += wSave; added += wSpend + wSave; }
      if (wExtra > 0) { save += wExtra; added += wExtra; }
    }
    const snap = { day: d, spend, save, total: spend + save, interest, added };
    for (let i = 0; i < marks.length; i++) if (d === marks[i]) horizons[[3, 6, 12].filter(n => n <= months)[i]] = snap;
    if (toYMD(d).d === 1 || d === endDay) series.push({ ...snap, month: series.length });
  }
  return { start, horizons, series, weeklySave: contribute ? wSave : 0, weeklySpend: wSpend, weeklyExtra: wExtra, contribute, interest, added };
}


// ---- Sibling payments -------------------------------------------------------
export function siblingSend(s, { from, to, cents, note = '' }) {
  needGifts(s);
  posCents(cents);
  if (!to || from === to) err('Pick your sister.');
  if (cents > balance(s, from, 'spend')) err('You only have ' + fmt(balance(s, from, 'spend')) + ' in Spend.');
  const a = kidName(s, from), b = kidName(s, to);
  addTx(s, { kid: from, bucket: 'spend', cat: 'sibling', type: 'send', cents: -cents, label: 'Sent to ' + b, emoji: '💌', note, by: a, other: to });
  addTx(s, { kid: to, bucket: 'spend', cat: 'sibling', type: 'receive', cents, label: 'From ' + a, emoji: '💌', note, by: a, other: from });
}
export function requestSibling(s, { from, to, cents, what }) {
  needGifts(s);
  posCents(cents); what = String(what || '').trim(); if (!what) err('Tell them what it is for.');
  if (!to || from === to) err('Pick your sister.');
  const r = { id: id(s), from, to, cents, what, day: s.today, status: 'pending' }; s.sibReqs.push(r); return r;
}
export function decideSibling(s, rid, accept) {
  needGifts(s);
  const r = s.sibReqs.find(x => x.id === rid); if (!r || r.status !== 'pending') err('That was already answered.');
  if (accept) { siblingSend(s, { from: r.to, to: r.from, cents: r.cents, note: r.what }); r.status = 'accepted'; }
  else r.status = 'declined';
  r.decidedDay = s.today; return r;
}

// ---- Gift envelopes (hidden from the recipient) ------------------------------
export const envBalance = (s, envId) => s.txs.filter(t => t.envId === envId).reduce((a, t) => a + t.cents, 0);
export const giftEnvelopes = (s, kid) => (s.envelopes || []).filter(e => e.kind === 'gift' && e.kid === kid);
/** Envelopes this viewer is allowed to see: never a surprise gift meant for them, held by their sister. */
export function visibleEnvelopes(s, viewer) {
  return (s.envelopes || []).filter(e => e.kid === viewer && !(e.kind === 'gift' && e.forKid === viewer));
}
export function addGiftEnvelope(s, { kid, forKid, occasion, cents, by }) {
  needGifts(s);
  posCents(cents);
  if (!forKid || forKid === kid) err('Pick who the gift is for.');
  occasion = String(occasion || '').trim() || (kidName(s, forKid) + "'s birthday");
  const title = 'Gift for ' + kidName(s, forKid);
  const env = { id: id(s), kid, kind: 'gift', forKid, title, occasion, emoji: '🎁', created: s.today, by };
  s.envelopes.push(env);
  addTx(s, { kid, bucket: 'gift', envId: env.id, cat: 'gift-in', type: 'gift-env', cents, label: title, emoji: '🎁', note: occasion, by, forKid });
  return env;
}
export function requestGiftSpend(s, { kid, envId, cents, what }) {
  needGifts(s);
  const env = (s.envelopes || []).find(e => e.id === envId && e.kid === kid && e.kind === 'gift');
  if (!env) err('That gift envelope is not here.');
  posCents(cents); what = String(what || '').trim(); if (!what) err('Tell us what the gift is.');
  if (cents > envBalance(s, envId)) err('This envelope only has ' + fmt(envBalance(s, envId)) + '.');
  const r = { id: id(s), kind: 'gift', kid, envId, forKid: env.forKid, cents, what, day: s.today, status: 'pending' };
  s.requests.push(r); return r;
}

// ---- Give envelope & charity match ------------------------------------------
export function giveSplit(s, kid) {
  let k = 0, p = 0;
  for (const t of s.txs.filter(t => t.kid === kid && t.bucket === 'give').sort((a, b) => a.id - b.id)) {
    if (t.cat === 'give-in' && (t.source === 'kid' || t.source === 'chore')) k += t.cents;
    else if (t.cat === 'give-in' && t.source === 'parent') p += t.cents;
    else if (t.cat === 'donate') { k -= (t.kidCents || 0); p -= (t.parentGiveCents || 0); }
    else if (t.cat === 'donate-return') { k += (t.kidCents || 0); p += (t.parentGiveCents || 0); }
  }
  return { fromKid: k, fromParent: p, total: k + p };
}
export function addToGive(s, { kid, cents, by }) {
  if (s.settings.giveOn === false) err('The Give jar is turned off.');
  posCents(cents);
  addTx(s, { kid, bucket: 'give', cat: 'give-in', type: 'give', source: 'parent', cents, label: 'For giving', emoji: '💛', note: 'From ' + by, by });
}
export function moveToGive(s, { kid, fromBucket, cents }) {
  posCents(cents);
  if (s.settings.giveOn === false) err('The Give jar is turned off.');
  if (fromBucket !== 'spend' && fromBucket !== 'save') err('Pick Spend or Save.');
  if (fromBucket === 'save' && lockupDays(s) > 0 && s.settings.giveFromSaveExempt === false) err('Save money is locked for ' + lockupDays(s) + ' days, so it can’t go straight to Give.');
  const avail = fromBucket === 'save' ? movableSave(s, kid) : balance(s, kid, fromBucket);
  if (cents > avail) err('You only have ' + fmt(avail) + ' in ' + (fromBucket === 'save' ? 'Save' : 'Spend') + ' to move.');
  const fromLabel = fromBucket === 'save' ? 'Save' : 'Spend';
  addTx(s, { kid, bucket: fromBucket, cat: 'transfer', type: 'give', cents: -cents, label: 'Moved to Give', emoji: '💛', by: kidName(s, kid) });
  addTx(s, { kid, bucket: 'give', cat: 'give-in', type: 'give', source: 'kid', cents, label: 'Moved from ' + fromLabel, emoji: '💛', by: kidName(s, kid) });
}
export function matchUsedInMonth(s, kid, day) {
  const start = monthStartDay(monthKey(day)), end = monthStartDay(nextMonthKey(monthKey(day)));
  return (s.donations || []).filter(d => d.kid === kid && d.status === 'donated' && d.donatedDay >= start && d.donatedDay < end)
    .reduce((a, d) => a + (d.matchCents || 0), 0);
}
export function matchEstimate(s, kid, kidCents, day = s.today) {
  const raw = roundDiv(Math.max(0, kidCents) * (s.settings.matchBps || 0), 10000);
  const cap = s.settings.matchCapCents || 0;
  return cap > 0 ? Math.min(raw, Math.max(0, cap - matchUsedInMonth(s, kid, day))) : raw;
}
/**
 * THE one computation for a donation: how much comes from the kid's own money, from family money already in Give, and what the
 * parent match adds. Used when the kid asks (preview + stored estimate), on the parent's approval card, and when the parent says
 * yes (the ledger), so what anyone is shown is exactly what is booked.
 */
export function donationPlan(s, { kid, cents }) {
  const split = giveSplit(s, kid);
  const kidCents = Math.max(0, Math.min(cents, split.fromKid)), parentGiveCents = cents - kidCents;
  const matchCents = matchEstimate(s, kid, kidCents);
  return { cents, kidCents, parentGiveCents, matchCents, total: cents + matchCents, giveTotal: split.total };
}
/** Plain-words version of the current match rule, e.g. "adds $2 for every $1 Cora gives (up to $20 a month)". */
export function matchRuleText(s, { who = 'A parent', kidName: kn = 'your kid', voice = 'third' } = {}) {
  const b = s.settings.matchBps || 0, cap = s.settings.matchCapCents || 0;
  if (!b) return voice === 'you' ? 'You are not matching donations right now' : 'Nobody is matching donations right now';
  const per = fmt(roundDiv(100 * b, 10000));
  return (voice === 'you' ? 'You add ' : who + ' adds ') + per + ' for every $1 ' + kn + ' gives' + (cap ? ' (up to ' + fmt(cap) + ' a month)' : '');
}
/**
 * One sentence about a donation for whoever is reading. audience: 'kid' (You gave $5 + Dad added $10), 'parent' (Cora gave $5, you add $10),
 * 'coparent' (Cora gave $5 + Sergio added $10). Legacy call donationCaption(d, 'Sergio') means the kid voice.
 */
export function donationCaption(d, opt) {
  const legacy = typeof opt === 'string' || opt == null;
  const o = legacy ? { matcher: opt } : opt;
  const aud = legacy ? 'kid' : (o.audience || 'kid'), pending = !legacy && (d.status === 'pending' || o.pending);
  const kn = o.kidName || 'Your kid', matcher = o.matcher || d.donatedBy || 'a parent';
  const bits = [(aud === 'kid' ? 'You gave ' : kn + (pending ? ' wants to give ' : ' gave ')) + fmt(d.kidCents || 0)];
  if (d.parentGiveCents) bits.push(fmt(d.parentGiveCents) + ' from family Give money');
  if (d.matchCents) {
    const m = fmt(d.matchCents);
    if (legacy) bits.push(matcher + ' matched ' + m);
    else if (aud === 'parent') bits.push(pending ? 'you’ll add ' + m : 'you added ' + m);
    else bits.push(matcher + (pending ? ' will add ' : ' added ') + m);
  }
  return bits.join(' + ') + ' = ' + fmt((d.cents || 0) + (d.matchCents || 0)) + ' to ' + d.charityName;
}
/**
 * Audience-aware copy. ONE place for the sentences that change with who is reading.
 * audience: 'kid' (talks to the kid: "you", "Dad"), 'parent' (talks to the parent about the kid: "Cora", "you"),
 * 'coparent' (the other parent: names both, never "you" for the kid).  d.who = what the kid calls the parent (Dad),
 * d.by = the real name of the parent who acted, d.kidName = the kid.
 */
export const AUDIENCES = ['kid', 'parent', 'coparent'];
export const COPY_EVENTS = ['withdrawStatus', 'withdrawKind', 'withdrawDone', 'withdrawUndone', 'donationAsk', 'donationDone', 'donationNo', 'matchRule', 'moveDone', 'moveWait', 'moveCancelled', 'waitingOn'];
export function say(event, audience, d = {}) {
  const aud = AUDIENCES.includes(audience) ? audience : 'kid';
  const kn = d.kidName || 'Your kid', who = d.who || 'a parent', by = d.by || 'A parent';
  const buy = d.method === 'buy', money = d.cents != null ? fmt(d.cents) : '';
  const poss = aud === 'kid' ? 'your' : kn + '’s';
  switch (event) {
    case 'withdrawStatus': {
      if (d.status === 'undone') return 'Put back in ' + (aud === 'kid' ? 'your' : kn + '’s') + ' Spend';
      if (d.status === 'handed') {
        if (aud === 'kid') return buy ? who + ' bought it' : who + ' handed over your cash';
        if (aud === 'parent') return buy ? 'Bought for ' + kn : 'Cash handed over to ' + kn;
        return buy ? by + ' bought it for ' + kn : by + ' handed over ' + kn + '’s cash';
      }
      if (aud === 'kid') return buy ? 'Waiting for ' + who + ' to buy' : 'Cash to pick up from ' + who;
      if (aud === 'parent') return buy ? 'Buy this for ' + kn : 'Cash to hand over to ' + kn;
      return buy ? kn + ' is waiting for something to be bought' : kn + ' is waiting for cash';
    }
    case 'withdrawKind': return buy ? 'Buy something, from Spend' : 'Cash withdrawal from Spend';
    case 'withdrawDone': return aud === 'kid' ? (buy ? 'Your request is in. ' + who + ' will buy it.' : 'Ask ' + who + ' for your cash. It shows up on the list.') : (buy ? kn + ' wants ' + (d.what ? 'to buy ' + d.what : 'something bought') + ' (' + money + ').' : kn + ' took out ' + money + '. It is on the cash to hand over list.');
    case 'withdrawUndone': return aud === 'kid' ? money + ' is back in your Spend.' : money + ' is back in ' + kn + '’s Spend.';
    case 'donationAsk': {
      const pend = { ...d, status: 'pending' };
      if (aud === 'kid') return 'You asked to give ' + money + ' to ' + d.charityName + '.' + (d.matchCents ? ' ' + who + ' may add ' + fmt(d.matchCents) + '.' : '');
      return kn + ' wants to give ' + fmt(d.kidCents != null ? d.kidCents + (d.parentGiveCents || 0) : d.cents || 0) + ' to ' + d.charityName + '.' + (d.matchCents ? (aud === 'parent' ? ' You’ll add ' : ' ' + by + ' will add ') + fmt(d.matchCents) + ' match.' : '');
    }
    case 'donationDone': return donationCaption(d, { audience: aud, kidName: kn, matcher: aud === 'kid' ? who : by });
    case 'donationNo': return aud === 'kid' ? who + ' said not now. Your money stays in Give.' : (aud === 'parent' ? 'You said not now. ' : by + ' said not now. ') + kn + '’s money stays in Give.';
    case 'matchRule': return matchRuleText(d.s || { settings: { matchBps: d.matchBps || 0, matchCapCents: d.matchCapCents || 0 } }, { who: aud === 'kid' ? who : (aud === 'parent' ? 'You' : by), kidName: aud === 'kid' ? 'you' : kn, voice: 'third' }).replace(/^You adds/, 'You add').replace(/ you gives/, ' you give');
    case 'moveDone': return aud === 'kid' ? 'Moved ' + money + ' from ' + d.from + ' to ' + d.to : 'Moved ' + money + ' for ' + kn + ' from ' + d.from + ' to ' + d.to;
    case 'moveWait': return aud === 'kid' ? money + ' is locked in Save for ' + d.days + ' days, then it can move to Spend' : money + ' of ' + kn + '’s Save is waiting ' + d.days + ' days before it can move to Spend';
    case 'moveCancelled': return aud === 'kid' ? 'You kept ' + money + ' in Save' : kn + ' keeps ' + money + ' in Save';
    case 'waitingOn': return aud === 'kid' ? 'Waiting for ' + who : 'Waiting for ' + (aud === 'parent' ? 'you' : by);
    default: return '';
  }
}
export function requestDonate(s, { kid, charityId, cents, fromBucket }) {
  if (s.settings.giveOn === false) err('The Give jar is turned off.');
  const ch = visibleCharities(s).find(c => String(c.id) === String(charityId)); if (!ch) err('Pick a place to give.');
  posCents(cents);
  const from = fromBucket || 'give';
  if (from === 'spend' || from === 'save') moveToGive(s, { kid, fromBucket: from, cents });
  else if (from !== 'give') err('Pick Spend, Save, or Give.');
  const plan = donationPlan(s, { kid, cents });
  if (cents > plan.giveTotal) err('You have ' + fmt(plan.giveTotal) + ' in Give.');
  const { kidCents, parentGiveCents, matchCents } = plan;
  // The money is HELD right away (taken out of Give) so it can't be spent twice. The match is only booked when a parent says yes.
  const d = { id: id(s), kid, charityId: ch.id, charityName: ch.name, charityEmoji: ch.emoji, cents, kidCents, parentGiveCents, matchCents, status: 'pending', day: s.today, held: true };
  addTx(s, { kid, bucket: 'give', cat: 'donate', type: 'donate', cents: -cents, kidCents, parentGiveCents, label: ch.name, emoji: ch.emoji || '💛', note: 'Waiting for a parent', by: kidName(s, kid), charityId: ch.id, donationId: d.id });
  s.donations.push(d); return d;
}
/** The numbers for a donation that is waiting, live: a held request keeps its split, the match is worked out now. */
export function donationPlanFor(s, d) {
  if (!d.held) return donationPlan(s, { kid: d.kid, cents: d.cents });
  const matchCents = matchEstimate(s, d.kid, d.kidCents);
  return { cents: d.cents, kidCents: d.kidCents, parentGiveCents: d.parentGiveCents, matchCents, total: d.cents + matchCents, giveTotal: giveSplit(s, d.kid).total };
}
export function decideDonate(s, did, donate, by) {
  const d = (s.donations || []).find(x => x.id === did); if (!d || d.status !== 'pending') err('That donation was already handled.');
  if (!donate) {
    d.status = 'cancelled'; d.donatedDay = s.today; d.donatedBy = by; d.matchCents = 0;
    if (d.held) addTx(s, { kid: d.kid, bucket: 'give', cat: 'donate-return', type: 'donate-return', cents: d.cents, kidCents: d.kidCents, parentGiveCents: d.parentGiveCents, label: 'Returned to Give', emoji: '↩️', note: d.charityName + ' · returned by ' + by, by, charityId: d.charityId, donationId: d.id });
    return d;
  }
  if (d.held) {
    const plan = donationPlanFor(s, d);
    d.matchCents = plan.matchCents; d.status = 'donated'; d.donatedDay = s.today; d.donatedBy = by;
    return d;
  }
  const plan = donationPlan(s, { kid: d.kid, cents: d.cents });
  if (d.cents > plan.giveTotal) err('Not enough in Give anymore (' + fmt(plan.giveTotal) + ').');
  d.kidCents = plan.kidCents; d.parentGiveCents = plan.parentGiveCents; d.matchCents = plan.matchCents;
  d.status = 'donated'; d.donatedDay = s.today; d.donatedBy = by;
  addTx(s, { kid: d.kid, bucket: 'give', cat: 'donate', type: 'donate', cents: -d.cents, kidCents: d.kidCents, parentGiveCents: d.parentGiveCents, matchCents: d.matchCents, label: d.charityName, emoji: d.charityEmoji || '💛', note: donationCaption(d, { audience: 'coparent', kidName: kidName(s, d.kid), matcher: by }), by, charityId: d.charityId, donationId: d.id });
  return d;
}
/** A kid takes their own request back before a parent answers: the money returns to Give. */
export function cancelDonate(s, did, kid, by) {
  const d = (s.donations || []).find(x => x.id === did);
  if (!d || d.kid !== kid) err('That donation was not found.');
  return decideDonate(s, did, false, by);
}
export const MILESTONES = [1000, 2500, 5000, 10000, 25000, 50000, 100000];
/** Everything a kid has given: lifetime totals (their part and the parent match kept apart), per charity, timeline, milestones. */
export function givingSummary(s, kid) {
  const all = (s.donations || []).filter(d => d.kid === kid).sort((a, b) => b.id - a.id);
  const done = all.filter(d => d.status === 'donated');
  const gave = done.reduce((a, d) => a + d.cents, 0), matched = done.reduce((a, d) => a + (d.matchCents || 0), 0);
  const waiting = all.filter(d => d.status === 'pending').reduce((a, d) => a + d.cents, 0);
  const by = new Map();
  for (const d of done) { const r = by.get(d.charityId) || { charityId: d.charityId, name: d.charityName, emoji: d.charityEmoji, gave: 0, matched: 0, total: 0, count: 0 }; r.gave += d.cents; r.matched += d.matchCents || 0; r.total += d.cents + (d.matchCents || 0); r.count++; by.set(d.charityId, r); }
  const total = gave + matched;
  const reached = MILESTONES.filter(m => total >= m), next = MILESTONES.find(m => total < m) || null;
  const status = d => d.status === 'pending' ? 'waiting' : d.status === 'donated' ? 'donated' : 'returned';
  return { gave, matched, total, waiting, count: done.length, charities: [...by.values()].sort((a, b) => b.total - a.total), reached, next, nextLeft: next ? next - total : 0,
    timeline: all.map(d => ({ id: d.id, charityId: d.charityId, name: d.charityName, emoji: d.charityEmoji, cents: d.cents, matchCents: d.status === 'donated' ? d.matchCents || 0 : 0, status: status(d), day: d.donatedDay != null && d.status !== 'pending' ? d.donatedDay : d.day, by: d.donatedBy })) };
}
// ---- Charity payouts: the parent pays on the charity's own site, then marks it paid ----
// Where a parent pays. Every.org lets us prefill the amount (https://docs.every.org/docs/donate-link):
//   https://www.every.org/<slug-or-EIN>?amount=12.5&frequency=ONCE#/donate
// Charities we added ourselves fall back to their own website.
export const EVERY_ORG = { 'best-friends': 'bestfriends', 'st-jude': 'stjude', donorschoose: 'donorschoose', 'feeding-america': 'feedingamerica', 'national-park-foundation': 'nationalparks' };
export const OWN_DONATE = { 'alexs-lemonade': 'https://www.alexslemonade.org/contribute/7' };
export function donateUrl(charity, cents) {
  const amt = String(+((cents || 0) / 100).toFixed(2));
  const slug = charity && EVERY_ORG[charity.id];
  if (slug) return 'https://www.every.org/' + encodeURIComponent(slug) + '?amount=' + amt + '&frequency=ONCE#/donate';
  return (charity && (OWN_DONATE[charity.id] || charity.url)) || 'https://www.every.org/';
}
export const donationTotal = d => (d.cents || 0) + (d.matchCents || 0);
export const readyDonations = (s, charityId) => (s.donations || []).filter(d => d.status === 'donated' && !d.payoutId && (charityId == null || String(d.charityId) === String(charityId)));
export function readyToDonate(s) {
  const by = new Map();
  for (const d of readyDonations(s)) {
    const r = by.get(d.charityId) || { charityId: d.charityId, name: d.charityName, emoji: d.charityEmoji, cents: 0, count: 0, kids: {} };
    r.cents += donationTotal(d); r.count++; r.kids[d.kid] = (r.kids[d.kid] || 0) + donationTotal(d); by.set(d.charityId, r);
  }
  return [...by.values()].sort((a, b) => b.cents - a.cents);
}
export function markPaid(s, { charityId, cents, by }) {
  const list = readyDonations(s, charityId);
  if (!list.length) err('Nothing is waiting to be paid to that charity.');
  const total = list.reduce((a, d) => a + donationTotal(d), 0);
  if (cents !== total) err('The amount changed to ' + fmt(total) + '. Refresh and try again.');
  const p = { id: id(s), charityId, charityName: list[0].charityName, charityEmoji: list[0].charityEmoji, cents: total, day: s.today, by, donationIds: list.map(d => d.id) };
  (s.payouts = s.payouts || []).push(p);
  for (const d of list) { d.payoutId = p.id; d.paidDay = s.today; }
  return p;
}
export function upsertCharity(s, { id, name, emoji, blurb, url, cause }) {
  name = String(name || '').trim(); blurb = String(blurb || '').trim();
  if (!name) err('Give this a name.'); if (!blurb) err('Add a short, kid-friendly description.');
  if (s.settings && s.settings.charityExampleOnly && !/^example\b/i.test(name)) err('For now, names should start with “Example” — real charities come later.');
  emoji = String(emoji || '💛').trim() || '💛';
  const flag = /^example\b/i.test(name);
  const extra = {};
  if (url) extra.url = String(url).trim();
  if (cause) extra.cause = String(cause).trim();
  if (id) {
    const c = s.charities.find(x => String(x.id) === String(id)); if (!c) err('That card is gone.');
    Object.assign(c, { name, emoji, blurb, example: flag, ...extra }); return c;
  }
  const c = { id: 'c' + id(s), name, emoji, blurb, example: flag, ...extra }; s.charities.push(c); return c;
}
export function removeCharity(s, cid) {
  if ((s.donations || []).some(d => String(d.charityId) === String(cid) && d.status === 'pending')) err('A donation is still waiting for this one.');
  s.charities = s.charities.filter(c => String(c.id) !== String(cid));
}

// Hydrate older saved demos
const OLD_CHARITY = { park: 'national-park-foundation', animals: 'best-friends', books: 'donorschoose' };

// ---- Chores (v16; open, claimable and shared chores in v17) -----------------
// A parent defines a chore (amount in cents, which jar, a schedule) that is either ASSIGNED to chosen kids
// or OPEN for anyone. Each period gets one *item* per kid (assigned) or ONE item for the whole family (open);
// the id is deterministic, so a period can never be paid twice. Open items start unclaimed: the first kid to
// claim locks it, other kids can join (do it together). A kid checks it off (todo -> pending); a parent
// approves (pending -> approved: one ledger deposit per kid) or says "not quite".
export const CHORE_BUCKETS = ['spend', 'save', 'give'];
export const CHORE_KINDS = ['once', 'daily', 'weekdays', 'days', 'weekly', 'anytime'];
/** The three plain choices the v18 chore form offers (older kinds keep working for chores made before). */
export const CHORE_SIMPLE_KINDS = ['anytime', 'weekly', 'daily'];
export const CHORE_ASSIGNMENTS = ['assigned', 'open'];
export const CHORE_DEFAULT_CENTS = 25; // v18: new tasks default to $0.25
export const CHORE_LIMITS = { maxCents: 50000, maxActive: 40, titleMax: 60, notesMax: 300, noteMax: 140 };
/** Quick-add ideas for the parent form. `kind` is a suggested schedule (the parent can change anything). */
export const CHORE_SUGGESTIONS = [
  { title: 'Take out the garbage', kind: 'weekly' },
  { title: 'Clean up after the dog', kind: 'anytime' },
  { title: 'Do the dishes', kind: 'anytime' },
  { title: 'Make your bed', kind: 'daily' },
];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
export const choreItemId = (choreId, kid, day) => 'c' + choreId + '-' + kid + '-' + day;
export const choreWeekStart = d => d - dow(d); // weeks run Sunday to Saturday
export const choreScheduledOn = (c, day) => c.kind === 'daily' || c.kind === 'anytime' ? true : c.kind === 'weekdays' ? dow(day) >= 1 && dow(day) <= 5 : c.kind === 'days' ? (c.days || []).includes(dow(day)) : c.kind === 'weekly' ? dow(day) === 0 : c.kind === 'once' ? day === c.onceDay : false;
export const ymdOfDay = d => { const o = toYMD(d); return o.y + '-' + String(o.m).padStart(2, '0') + '-' + String(o.d).padStart(2, '0'); };
export const choreNextDay = (c, from) => { if (c.status !== 'active') return null; if (c.kind === 'once') return c.onceDay >= from ? c.onceDay : null; for (let d = Math.max(from, c.startDay || from), n = 0; n < 8; d++, n++) if (choreScheduledOn(c, d)) return d; return null; };
/** The day an item for the period containing `today` is keyed on (null = nothing to offer today). */
const choreItemDay = (c, today) => c.kind === 'anytime' ? (today < (c.startDay || 0) ? null : today) : c.kind === 'once' ? (today >= c.onceDay ? c.onceDay : null) : today < (c.startDay || 0) ? null : c.kind === 'weekly' ? choreWeekStart(today) : choreScheduledOn(c, today) ? today : null;
/** An unfinished item is stale once its period is over (a week for weekly chores, a day otherwise). Once- and anytime chores never go stale. */
const choreItemStale = (c, it, today) => c && (c.kind === 'once' || c.kind === 'anytime') ? false : c && c.kind === 'weekly' ? it.day + 6 < today : it.day < today;
function cleanChore(s, a, base) {
  const o = { ...(base || {}) };
  if (!base || a.title !== undefined) { const v = String(a.title ?? '').trim(); if (!v) err('Give the task a name.'); if (v.length > CHORE_LIMITS.titleMax) err('Use a shorter task name (' + CHORE_LIMITS.titleMax + ' letters or fewer).'); o.title = v; }
  if (!base || a.notes !== undefined) { const v = String(a.notes ?? '').trim(); if (v.length > CHORE_LIMITS.notesMax) err('Notes can be up to ' + CHORE_LIMITS.notesMax + ' letters.'); o.notes = v; }
  if (!base || a.cents !== undefined) { const v = !base && (a.cents === undefined || a.cents === null || a.cents === '') ? (Number.isInteger(s.settings.choreDefaultCents) ? s.settings.choreDefaultCents : CHORE_DEFAULT_CENTS) : a.cents; if (!Number.isInteger(v) || v <= 0) err('Enter a payout bigger than $0.'); if (v > CHORE_LIMITS.maxCents) err('A task can pay up to ' + fmt(CHORE_LIMITS.maxCents) + '.'); o.cents = v; }
  if (!base || a.bucket !== undefined) { const v = a.bucket === undefined ? 'spend' : a.bucket; if (!CHORE_BUCKETS.includes(v)) err('Pick Spend, Save or Give.'); if (v === 'give' && s.settings.giveOn === false) err('The Give jar is turned off.'); o.bucket = v; }
  if (!base || a.kids !== undefined || a.assignment !== undefined) {
    const emptyKids = Array.isArray(a.kids) && a.kids.length === 0;
    const asg = a.assignment !== undefined ? a.assignment : emptyKids ? 'open' : (base ? base.assignment || 'assigned' : 'assigned');
    if (!CHORE_ASSIGNMENTS.includes(asg)) err('Pick Assigned or Open for anyone.');
    o.assignment = asg;
    if (asg === 'open') o.kids = [];
    else { const src = a.kids !== undefined ? a.kids : (base ? base.kids : []); const v = Array.isArray(src) ? [...new Set(src.map(String))] : []; if (!v.length) err('Pick at least one kid.'); if (v.some(k => !s.kids[k])) err('Unknown kid.'); o.kids = v.filter(k => s.kidOrder.includes(k)); }
  }
  if (!base || a.dueTime !== undefined) { const v = a.dueTime == null || a.dueTime === '' ? null : String(a.dueTime); if (v !== null && !HHMM.test(v)) err('Due time should look like 17:30.'); o.dueTime = v; }
  if (!base || a.schedule !== undefined) {
    const sc = a.schedule || { kind: 'once' }; const kind = sc.kind === undefined ? 'once' : sc.kind;
    if (!CHORE_KINDS.includes(kind)) err('Pick Anytime, Once a week or Once a day.');
    o.kind = kind; o.days = []; o.onceDay = null;
    if (kind === 'days') { const d = Array.isArray(sc.days) ? [...new Set(sc.days)] : []; if (!d.length || d.some(x => !Number.isInteger(x) || x < 0 || x > 6)) err('Pick at least one day of the week.'); o.days = d.sort((x, y) => x - y); }
    if (kind === 'once') {
      let day = s.today;
      if (sc.date !== undefined && sc.date !== null && sc.date !== '') { const m = YMD.exec(String(sc.date)); if (!m) err('The date should look like 2026-12-24.'); day = fromYMD(+m[1], +m[2], +m[3]); if (ymdOfDay(day) !== sc.date) err('That date does not exist.'); }
      if (day < s.today && !base) err('Pick today or a day coming up.'); if (day > s.today + 366) err('Pick a date within the next year.');
      o.onceDay = day;
    }
  }
  return o;
}
export function createChore(s, a, by) {
  needChores(s);
  s.chores = s.chores || []; s.choreItems = s.choreItems || []; s.stars = s.stars || [];
  if (s.chores.filter(c => c.status === 'active').length >= CHORE_LIMITS.maxActive) err('That is a lot of tasks! Remove one first (up to ' + CHORE_LIMITS.maxActive + ').');
  const o = cleanChore(s, a, null);
  const c = { id: id(s), status: 'active', startDay: s.today, createdBy: by || '', createdDay: s.today, ...o };
  s.chores.push(c); spawnChores(s); return c;
}
export function updateChore(s, choreId, a) {
  needChores(s);
  const c = (s.chores || []).find(x => x.id === choreId); if (!c) err('Unknown task.'); if (c.status !== 'active') err('That task was removed.');
  Object.assign(c, cleanChore(s, a, c));
  const open = c.assignment === 'open';
  for (const it of s.choreItems) {
    if (it.choreId !== c.id || it.status !== 'todo') continue;
    if (!!it.open !== open || (!open && !c.kids.includes(it.kid)) || (c.kind === 'once' ? it.day !== c.onceDay : !choreScheduledOn(c, it.day))) { it.status = 'cancelled'; continue; }
    Object.assign(it, { kind: c.kind, title: c.title, notes: c.notes, cents: c.cents, bucket: c.bucket, dueTime: c.dueTime });
  }
  spawnChores(s); return c;
}
export function retireChore(s, choreId) {
  needChores(s);
  const c = (s.chores || []).find(x => x.id === choreId); if (!c) err('Unknown task.');
  c.status = 'retired'; for (const it of s.choreItems) if (it.choreId === c.id && it.status === 'todo') it.status = 'cancelled'; return c;
}
export function spawnChores(s) {
  if (!choresOn(s)) return; // chores are off: nothing is generated, existing chores are kept untouched
  s.chores = s.chores || []; s.choreItems = s.choreItems || [];
  const have = new Set(s.choreItems.map(i => i.id)), byId = {}; for (const c of s.chores) byId[c.id] = c;
  // Stale unfinished items just go away quietly when their day/week is over (v18: chores are never marked "missed").
  for (const it of s.choreItems) if (it.status === 'todo' && (byId[it.choreId] ? choreItemStale(byId[it.choreId], it, s.today) : it.day < s.today)) it.status = 'cancelled';
  for (const c of s.chores) {
    if (c.status !== 'active') continue;
    const day = choreItemDay(c, s.today); if (day === null) continue;
    const mk = (iid, kid, extra) => ({ id: iid, choreId: c.id, kind: c.kind, kid, day, title: c.title, notes: c.notes, cents: c.cents, bucket: c.bucket, dueTime: c.dueTime, status: 'todo', rejects: 0, ...extra });
    if (c.kind === 'anytime') {
      // Anytime: always ONE item on offer (per kid, or one for the family when open). Once it is done and paid, a fresh one
      // opens so they can help again; while one waits for a parent, no second copy is offered.
      const keys = c.assignment === 'open' ? [''] : c.kids.filter(k => s.kids[k]);
      for (const kid of keys) {
        const live = s.choreItems.some(i => i.choreId === c.id && (i.status === 'todo' || i.status === 'pending') && (kid ? !i.open && i.kid === kid : !!i.open));
        if (live) continue;
        let n = 1, iid; do { iid = 'c' + c.id + '-' + (kid || 'open') + '-' + day + '-a' + n++; } while (have.has(iid));
        have.add(iid); s.choreItems.push(kid ? mk(iid, kid) : mk(iid, '', { open: true, claimers: [], together: false }));
      }
      continue;
    }
    if (c.assignment === 'open') {
      const iid = 'c' + c.id + '-open-' + day; if (have.has(iid)) continue;
      have.add(iid); s.choreItems.push(mk(iid, '', { open: true, claimers: [], together: false })); continue;
    }
    for (const kid of c.kids) {
      if (!s.kids[kid]) continue;
      const iid = choreItemId(c.id, kid, day); if (have.has(iid)) continue;
      have.add(iid); s.choreItems.push(mk(iid, kid));
    }
  }
}
const choreItem = (s, itemId) => (s.choreItems || []).find(i => i.id === itemId) || err('Unknown task.');
const choreMembers = it => it.open ? (it.claimers || []) : [it.kid];
const isMember = (it, kid) => choreMembers(it).includes(kid);
/** What a chore pays when `n` kids do it together: the chore amount plus the teamwork bonus (if on), split evenly.
 *  Odd cents go one each to the first kids in claim order, so the shares always add up to `total`. */
export function chorePayout(s, cents, n = 1) {
  n = Math.max(1, n | 0);
  const on = n >= 2 && s.settings.teamBonusOn !== false;
  const pct = on ? Math.max(0, Math.min(100, Number.isInteger(s.settings.teamBonusPct) ? s.settings.teamBonusPct : 50)) : 0;
  const bonus = Math.round(cents * pct / 100), total = cents + bonus, base = Math.floor(total / n), rem = total - base * n;
  return { n, pct, bonusCents: bonus, total, shares: Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0)) };
}
export function claimChore(s, itemId, kid, { together = false } = {}) {
  needChores(s);
  const it = choreItem(s, itemId); if (!it.open) err('That task is already assigned.');
  if (!s.kids[kid]) err('Unknown kid.');
  if (it.status !== 'todo') err(it.status === 'approved' ? 'This one is already done and paid.' : 'This one is not open any more.');
  if ((it.claimers || []).includes(kid)) return it; // double tap is fine
  if ((it.claimers || []).length) err(kidName(s, it.claimers[0]) + ' already took this one. Tap “Join” to do it together.');
  it.claimers = [kid]; it.kid = kid; it.together = !!together; delete it.note; return it;
}
export function joinChore(s, itemId, kid) {
  needChores(s);
  const it = choreItem(s, itemId); if (!it.open) err('Only open tasks can be shared.');
  if (!s.kids[kid]) err('Unknown kid.');
  if ((it.claimers || []).includes(kid)) return it; // already on the team (double tap is fine)
  if (it.status !== 'todo') err('Too late to join, this one was already checked off.');
  if (!(it.claimers || []).length) err('Nobody has started this one yet. Tap “I’ll do it” first.');
  it.claimers.push(kid); it.together = true; return it;
}
/** A kid backs out of an open chore they claimed (before it is checked off). */
export function leaveChore(s, itemId, kid) {
  needChores(s);
  const it = choreItem(s, itemId); if (!it.open) err('That task is not open for anyone.');
  if (it.status !== 'todo') err('Only a task that has not been checked off can be dropped.');
  if (!(it.claimers || []).includes(kid)) err('You have not taken this one.');
  it.claimers = it.claimers.filter(k => k !== kid); it.kid = it.claimers[0] || ''; if (!it.claimers.length) it.together = false; return it;
}
/** A parent clears a claim (even after it was checked off) so the chore is up for grabs again. No pay, no penalty. */
export function releaseChore(s, itemId, by) {
  needChores(s);
  const it = choreItem(s, itemId); if (!it.open) err('Only an open task can be released.');
  if (it.status !== 'todo' && it.status !== 'pending') err('Only an unpaid task can be released.');
  it.claimers = []; it.kid = ''; it.together = false; it.status = 'todo'; it.note = ''; delete it.doneDay; it.decidedBy = by; it.decidedDay = s.today; return it;
}
export function completeChore(s, itemId, kid) {
  needChores(s);
  const it = choreItem(s, itemId);
  if (it.open && !(it.claimers || []).length) {
    // v18 one-tap: an open ("either kid") chore needs no claim step. The kid who taps Done gets it.
    if (kid === undefined || kid === null || kid === '') err('Pick who did it.');
    if (!s.kids[kid]) err('Unknown kid.');
    if (it.status !== 'todo') err(it.status === 'approved' ? 'This one is already done and paid.' : 'This task is not open any more.');
    it.claimers = [kid]; it.kid = kid; it.together = false;
  }
  if (kid !== undefined && !isMember(it, kid)) err(it.open ? kidName(s, (it.claimers || [])[0]) + ' already did this one.' : 'That task is not yours.');
  if (it.status === 'pending') return it; // double tap is fine
  if (it.status === 'approved') err('This one is already paid.'); if (it.status !== 'todo') err('This task is not open any more.');
  if (it.day > s.today) err('That task is not due yet.');
  it.status = 'pending'; it.doneDay = s.today; it.doneAt = Date.now(); it.note = ''; return it;
}
/** v18 kiosk "We both did it": every named kid did this open task together. One call records all of them as claimers and checks it off. */
export function completeChoreTogether(s, itemId, kids) {
  needChores(s);
  const it = choreItem(s, itemId);
  const ids = [...new Set((Array.isArray(kids) ? kids : []).map(String))];
  if (ids.length < 2) err('Pick at least two kids, or pick who did it.');
  for (const k of ids) if (!s.kids[k]) err('Unknown kid.');
  if (!it.open) err('That task is for one kid only.');
  if (it.status === 'approved') err('This one is already done and paid.');
  if (it.status !== 'todo') err('This task is not open any more.');
  it.claimers = ids; it.kid = ids[0]; it.together = true; delete it.note;
  return completeChore(s, itemId, ids[0]);
}
export function uncompleteChore(s, itemId, kid) {
  needChores(s);
  const it = choreItem(s, itemId); if (kid !== undefined && !isMember(it, kid)) err('That task is not yours.');
  if (it.status !== 'pending') err('Only a task waiting for a parent can be unchecked.');
  it.status = 'todo'; delete it.doneDay; delete it.doneAt;
  if (it.open && ((it.claimers || []).length <= 1 || it.together)) { it.claimers = []; it.kid = ''; it.together = false; } // undo puts an either-kid chore (also a "we both did it" one) back for anyone
  return it;
}
/** v18: change who did a task while it is still waiting for a parent (never after it is paid).
 *  kids = one kid id, or two or more for "we both did it" (open tasks only). Keeps the original check-off time. */
export function reassignChore(s, itemId, kids) {
  needChores(s);
  const it = choreItem(s, itemId);
  if (it.status === 'approved') err('This one is already paid.');
  if (it.status !== 'pending') err('Only a task waiting for a parent can be changed.');
  const ids = [...new Set((Array.isArray(kids) ? kids : [kids]).filter(k => k !== undefined && k !== null && k !== '').map(String))];
  if (!ids.length) err('Pick who did it.');
  for (const k of ids) if (!s.kids[k]) err('Unknown kid.');
  if (!it.open) {
    if (ids.length !== 1 || ids[0] !== it.kid) err('This task is for one kid only.');
    return it;
  }
  it.claimers = ids; it.kid = ids[0]; it.together = ids.length >= 2;
  return it;
}
export function approveChore(s, itemId, by, cents) {
  needChores(s);
  const it = choreItem(s, itemId);
  if (it.status === 'approved') err('This one is already paid.');
  if (it.status !== 'pending') err('That task has not been checked off yet.');
  if (cents !== undefined && cents !== null && cents !== it.cents) err('The amount changed to ' + fmt(it.cents) + '. Refresh and try again.');
  posCents(it.cents);
  if (it.bucket === 'give' && s.settings.giveOn === false) err('The Give jar is turned off.');
  const members = choreMembers(it).filter(Boolean); if (!members.length) err('Nobody has claimed this task.');
  const p = chorePayout(s, it.cents, members.length), team = members.length > 1;
  const memo = 'Task #' + it.choreId + ': ' + it.title + (team ? ' (together, ' + members.length + ' kids' + (p.bonusCents ? ', +' + p.pct + '% bonus' : '') + ')' : '');
  const txs = [];
  members.forEach((kid, i) => {
    const c = p.shares[i]; if (c <= 0) return;
    // One row per kid, idempotent per item + kid (assigned items keep their original per-item key).
    const base = { kid, bucket: it.bucket, source: 'chore', choreId: it.choreId, itemId: it.id, idemKey: 'chore:' + it.id + (it.open ? ':' + kid : ''), cents: c, by, note: memo };
    txs.push(it.bucket === 'give'
      ? addTx(s, { ...base, cat: 'give-in', type: 'give', label: 'Task: ' + it.title, emoji: '🧹' })
      : addTx(s, { ...base, cat: 'deposit', type: 'chores', label: 'Task: ' + it.title, emoji: '🧹' }));
  });
  it.status = 'approved'; it.decidedBy = by; it.decidedDay = s.today; it.decidedAt = Date.now(); it.txId = txs[0] ? txs[0].id : undefined;
  it.paid = members.map((kid, i) => ({ kid, cents: p.shares[i] })); it.paidTotal = p.total; it.bonusCents = p.bonusCents;
  spawnChores(s); // an anytime chore is on offer again right away
  return { item: it, tx: txs[0], txs };
}
export function rejectChore(s, itemId, by, note = '') {
  needChores(s);
  const it = choreItem(s, itemId); if (it.status !== 'pending') err('That task is not waiting for a parent.');
  note = String(note || '').trim(); if (note.length > CHORE_LIMITS.noteMax) err('Keep the note under ' + CHORE_LIMITS.noteMax + ' letters.');
  it.status = 'todo'; it.note = note; it.rejects = (it.rejects || 0) + 1; it.decidedBy = by; it.decidedDay = s.today; it.decidedAt = Date.now(); delete it.doneDay; delete it.doneAt; return it;
}
export function skipChore(s, itemId, by) {
  needChores(s);
  const it = choreItem(s, itemId); if (it.status !== 'todo' && it.status !== 'pending') err('Only an open task can be skipped.');
  it.status = 'skipped'; it.decidedBy = by; it.decidedDay = s.today; return it;
}
const OPEN_CHORE = i => i.status === 'todo' || i.status === 'pending';
/** What `kid` actually received from an approved item (their share if it was shared). */
const paidTo = (i, kid) => i.paid ? ((i.paid.find(p => p.kid === kid) || {}).cents || 0) : (i.kid === kid ? i.cents : 0);
/**
 * Everything the family board needs, in one plain object (same shape on the server and in demo mode).
 * The board is about EARNING: it never carries a kid's balances. Money shown = what chores pay and what was earned.
 */
export function choreBoard(s) {
  spawnChores(s);
  const wk = choreWeekStart(s.today), awk = allowanceWeekStart(s), bonusOn = s.settings.teamBonusOn !== false;
  const pct = bonusOn ? (Number.isInteger(s.settings.teamBonusPct) ? s.settings.teamBonusPct : 50) : 0;
  const all = s.choreItems || [];
  const items = all.filter(i => OPEN_CHORE(i) || i.day === s.today || (i.status === 'approved' && i.decidedDay === s.today));
  const names = i => choreMembers(i).filter(Boolean).map(k => kidName(s, k));
  const dec = i => { const m = choreMembers(i).filter(Boolean); const p = chorePayout(s, i.cents, Math.max(1, m.length)); return { ...i, kidName: names(i).join(' & '), claimerNames: names(i), payout: { total: i.paidTotal ?? p.total, bonusCents: i.bonusCents ?? p.bonusCents, shares: i.paid || m.map((kid, j) => ({ kid, cents: p.shares[j] })) } }; };
  const byTitle = (a, b) => (a.dueTime || '99') < (b.dueTime || '99') ? -1 : (a.dueTime || '99') > (b.dueTime || '99') ? 1 : a.title < b.title ? -1 : 1;
  const mineOf = kid => items.filter(i => isMember(i, kid)).sort(byTitle).map(dec);
  const earned = (kid, from) => all.filter(i => i.status === 'approved' && i.decidedDay >= from).reduce((a, i) => a + paidTo(i, kid), 0);
  const kids = s.kidOrder.map(kid => {
    const k = s.kids[kid], mine = mineOf(kid);
    return { id: kid, name: k.name, emoji: k.emoji, color: k.color, chores: mine,
      counts: { todo: mine.filter(i => i.status === 'todo').length, pending: mine.filter(i => i.status === 'pending').length, done: mine.filter(i => i.status === 'approved').length, total: mine.filter(i => i.status !== 'skipped' && i.status !== 'cancelled').length },
      earnedTodayCents: earned(kid, s.today), earnedWeekCents: earned(kid, wk), earnedAllowWeekCents: earned(kid, awk), starsWeek: starWeek(s, kid).count };
  });
  const openChores = items.filter(i => i.open && i.status !== 'skipped' && i.status !== 'cancelled').sort(byTitle).map(dec);
  const upForGrabs = openChores.filter(i => i.status === 'todo' && !i.claimers.length);
  const approvals = items.filter(i => i.status === 'pending').map(dec);
  const sum = f => s.kidOrder.reduce((a, k) => a + f(k), 0);
  return { today: s.today, todayDate: ymdOfDay(s.today), dow: dow(s.today), weekStartDay: wk, showTotals: false,
    teamBonus: { on: bonusOn, pct }, kids, upForGrabs, openChores, pendingCount: approvals.length, approvals,
    earnedTodayCents: sum(k => earned(k, s.today)), earnedWeekCents: sum(k => earned(k, wk)), suggestions: CHORE_SUGGESTIONS, kioskShowStars: !(s.settings && s.settings.kioskShowStars === false), starWeekCap: starPaidCap(s) };
}

// ---- Spot reward stars (v18) -----------------------------------------------------
// A parent gives a kid a star for doing something great. Stars belong to the allowance week they were given in
// (allowanceDow, Sunday if unset). The first paid stars per kid per week (starWeekCap, default 5) count toward dollars; later ones
// are bonus recognition (shown, no dollars). The week's star dollars are paid on the next allowance day, into Spend.
export const STARS_PAID_PER_WEEK = 5;
export const STAR_PRESETS = ['Being kind to your sister', 'Avoiding a fight', 'Being super helpful'];
export const starWeekCents = s => { const v = s.settings && s.settings.starWeekCents; return Number.isInteger(v) && v >= 100 && v <= 500 ? v : 500; };
/** Paid stars per kid per allowance week. Families that never set it keep the legacy 5. */
export const starPaidCap = s => { const v = s.settings && s.settings.starWeekCap; return Number.isInteger(v) && v >= 1 && v <= 10 ? v : STARS_PAID_PER_WEEK; };
/** Amount each paid star is worth. Unset: the legacy weekly star value split evenly over 5. */
export const starUnitCents = s => { const v = s.settings && s.settings.starUnitCents; return Number.isInteger(v) && v >= 25 && v <= 500 ? v : Math.round(starWeekCents(s) / STARS_PAID_PER_WEEK); };
/** Most a kid can earn from stars in one allowance week. */
export const starWeekMaxCents = s => starPaidCap(s) * starUnitCents(s);
const starWeekOf = (s, day) => { const a = s.settings && Number.isInteger(s.settings.allowanceDow) ? s.settings.allowanceDow : 0; return day - ((dow(day) - a + 7) % 7); };
const liveStars = (s, kid, wk) => (s.stars || []).filter(x => x.kid === kid && x.weekStart === wk && !x.undone).sort((a, b) => (a.at - b.at) || String(a.id).localeCompare(String(b.id)));
const newStarId = s => { s.starSeq = (s.starSeq || 0) + 1; return 'star-' + Date.now().toString(36) + '-' + s.starSeq + '-' + Math.random().toString(36).slice(2, 8); };
/** Give one star. by = parent name. */
export function grantStar(s, { kid, reason, by, source } = {}) {
  if (!s.kids[kid]) err('Pick a kid.');
  const r = String(reason ?? '').trim().replace(/\s+/g, ' ');
  if (!r) err('Write why, or pick one of the ideas.');
  if (r.length > 160) err('Keep the reason short (160 letters or fewer).');
  s.stars = s.stars || [];
  const wk = allowanceWeekStart(s), before = liveStars(s, kid, wk).length;
  const st = { id: newStarId(s), kid, reason: r, by: by || '', day: s.today, at: Date.now(), weekStart: wk, source: source === 'kiosk' ? 'kiosk' : 'parent', undone: false, settled: false, paidCents: 0 };
  s.stars.push(st);
  return { star: st, bonus: before >= starPaidCap(s), weekCount: before + 1 };
}
/** Undo a star given by mistake. Before the week is paid it simply stops counting; after payout the paid dollars are taken back. The ledger keeps the row, marked undone. */
export function undoStar(s, starId, by) {
  const st = (s.stars || []).find(x => x.id === String(starId));
  if (!st) err('Unknown star.');
  if (st.undone) err('This star was already undone.');
  st.undone = true; st.undoneBy = by || ''; st.undoneDay = s.today;
  let reversed = 0;
  if (st.settled && st.paidCents > 0) {
    // Re-settle the week: the next bonus star (if any) takes its place.
    // Use the per-star amount that was actually paid for this week, not today's weekly value (which a parent may have changed since).
    const week = (s.stars || []).filter(x => x.kid === st.kid && x.weekStart === st.weekStart && x.settled);
    const paidBefore = week.reduce((a, x) => a + (x.paidCents || 0), 0);
    const stored = week.map(x => x.unitCents).find(u => Number.isInteger(u) && u > 0);
    const fromPaid = week.map(x => x.paidCents || 0).find(c => c > 0);
    const unit = stored ?? fromPaid ?? starUnitCents(s); // legacy stars without a stored amount: today's weekly value / 5
    for (const x of week) x.paidCents = 0;
    const live = liveStars(s, st.kid, st.weekStart);
    live.forEach((x, i) => { x.paidCents = i < starPaidCap(s) ? unit : 0; x.unitCents = unit; });
    const paidAfter = live.reduce((a, x) => a + x.paidCents, 0);
    reversed = paidBefore - paidAfter;
    if (reversed > 0) addTx(s, { kid: st.kid, bucket: 'spend', cat: 'withdraw', type: 'stars', cents: -reversed, label: 'Star taken back', emoji: '⭐', note: st.reason, by: by || 'Bank', idemKey: 'star-undo:' + st.id });
  }
  return { star: st, reversed };
}
/** Pay star dollars for every allowance week that has ended (weekStart + 7 <= today). Idempotent: settled stars are skipped. */
export function settleStars(s, holdToday = false) {
  const ev = [];
  // holdToday: on allowance day before the allowance hour the week has not closed yet.
  const limit = holdToday ? s.today - 1 : s.today;
  for (const kid of s.kidOrder) {
    const weeks = [...new Set((s.stars || []).filter(x => x.kid === kid && !x.settled && x.weekStart + 7 <= limit).map(x => x.weekStart))];
    for (const wk of weeks) {
      const unit = starUnitCents(s);
      const all = (s.stars || []).filter(x => x.kid === kid && x.weekStart === wk && !x.settled);
      const live = liveStars(s, kid, wk);
      live.forEach((x, i) => { x.paidCents = i < starPaidCap(s) ? unit : 0; });
      for (const x of all) x.unitCents = unit;
      for (const x of all) { x.settled = true; x.paidDay = s.today; if (x.undone) x.paidCents = 0; }
      const n = Math.min(starPaidCap(s), live.length), cents = n * unit;
      if (cents > 0) addTx(s, { kid, bucket: 'spend', cat: 'deposit', type: 'stars', cents, label: 'Stars: ' + n + (n === 1 ? ' star' : ' stars'), emoji: '⭐', note: 'Star rewards for the week', by: 'Bank', idemKey: 'stars:' + kid + ':' + wk });
      ev.push({ day: s.today, kind: 'stars', kid, cents, stars: live.length });
    }
  }
  return ev;
}
/** This week's stars for one kid. */
export function starWeek(s, kid) {
  const wk = allowanceWeekStart(s), live = liveStars(s, kid, wk), unit = starUnitCents(s);
  const counting = Math.min(starPaidCap(s), live.length);
  return { weekStart: wk, count: live.length, counting, bonus: Math.max(0, live.length - starPaidCap(s)), unitCents: unit, weekCents: starWeekMaxCents(s), pendingCents: counting * unit, max: starPaidCap(s) };
}
/** Star ledger rows, newest first. kid null = every kid. Each row says whether it counts for dollars or is bonus recognition. */
export function starLedger(s, kid = null) {
  const out = [], rank = new Map();
  const sorted = [...(s.stars || [])].sort((a, b) => (a.at - b.at) || String(a.id).localeCompare(String(b.id)));
  for (const x of sorted) {
    let n = 0;
    if (!x.undone) { const k = x.kid + ':' + x.weekStart; n = (rank.get(k) || 0) + 1; rank.set(k, n); }
    const bonus = !x.undone && n > starPaidCap(s);
    const unit = x.settled && x.unitCents ? x.unitCents : starUnitCents(s);
    out.push({ ...x, nth: n, bonus, cents: x.undone || bonus ? 0 : (x.settled ? x.paidCents : unit) });
  }
  return out.filter(x => !kid || x.kid === kid).sort((a, b) => (b.at - a.at));
}

export function migrate(s) {
  if (!s || typeof s !== 'object') return s;
  s.settings = { ...defaultSettings(), ...(s.settings || {}) };
  s.envelopes = s.envelopes || []; s.sibReqs = s.sibReqs || []; s.donations = s.donations || []; s.payouts = s.payouts || []; s.chores = s.chores || []; s.choreItems = s.choreItems || [];
  for (const c of s.chores) if (!c.assignment) c.assignment = 'assigned';
  const listed = Array.isArray(s.charities) ? s.charities : [];
  const needsSwap = !listed.length || listed.some(c => OLD_CHARITY[c.id] || (c.example && ['park', 'animals', 'books'].includes(c.id)));
  if (needsSwap) {
    s.charities = defaultCharities();
    const patch = (id, setName) => {
      const nid = OLD_CHARITY[id] || id;
      const ch = s.charities.find(c => c.id === nid);
      if (setName && ch) setName(ch);
      return nid;
    };
    (s.donations || []).forEach(d => {
      if (OLD_CHARITY[d.charityId]) {
        d.charityId = patch(d.charityId, ch => { d.charityName = ch.name; d.charityEmoji = ch.emoji; });
      }
    });
    (s.txs || []).forEach(t => {
      if (t.charityId && OLD_CHARITY[t.charityId]) {
        const ch = s.charities.find(c => c.id === OLD_CHARITY[t.charityId]);
        t.charityId = OLD_CHARITY[t.charityId];
        if (ch && t.cat === 'donate') { t.label = ch.name; t.emoji = ch.emoji; }
      }
    });
  }
  const have = new Set((s.charities || []).map(c => c.id));
  const missing = defaultCharities().filter(d => !have.has(d.id));
  if (missing.length) {
    const byId = new Map((s.charities || []).map(c => [c.id, c]));
    const extras = (s.charities || []).filter(c => !defaultCharities().some(d => d.id === c.id));
    s.charities = defaultCharities().map(d => byId.get(d.id) || d).concat(extras);
  }
  s.charities = (s.charities || defaultCharities()).map(enrichCharity);
  s.settings.charityExampleOnly = false;
  settleLegacySpend(s);
  if ((s.v || 0) < 5 && s.settings.spendAprBps === 1000) s.settings.spendAprBps = 200; // v18: Spend default 10% -> 2% a year
  if (s.settings.kidPhotosOn === undefined) s.settings.kidPhotosOn = true;
  if ((s.v || 0) < 6) { if (s.settings.choresOn === undefined) s.settings.choresOn = false; if (s.settings.giftsOn === undefined) s.settings.giftsOn = false; }
  s.v = 6; return s;
}
