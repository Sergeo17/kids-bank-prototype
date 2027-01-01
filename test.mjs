import * as E from './engine.js';
import assert from 'node:assert/strict';
const on = s => { s.settings.choresOn = true; s.settings.giftsOn = true; return s; }; // chores/gifts are off by default (v18); the old tests need them
const NS = (...a) => on(E.newState(...a)), SD = (...a) => { const s = E.seed(...a); return on(s); };
const today = E.fromYMD(2026, 12, 4);
const s = SD(today);
assert.equal(s.today, today);
for (const kid of s.kidOrder) {
  for (const key of E.statementMonths(s, kid)) {
    const st = E.statement(s, kid, key);
    for (const b of ['spend', 'save', 'give', 'gift']) { const r = st[b]; assert.equal(r.opening + r.deposits + r.spending + r.interest + r.moved + r.toGive + r.sibling + r.giftIn + r.giftOut + r.donated, r.closing); }
  }
  const last = E.statementMonths(s, kid)[0]; const st = E.statement(s, kid, last);
  assert.equal(st.spend.closing, E.balance(s, kid, 'spend')); assert.equal(st.save.closing, E.balance(s, kid, 'save')); assert.equal(st.give.closing, E.giveBalance(s, kid)); assert.equal(st.gift.closing, E.giftBalance(s, kid));
  assert(E.balance(s, kid, 'spend') >= 0 && E.balance(s, kid, 'save') >= 0);
  console.log(kid, 'spend', E.fmt(E.balance(s, kid, 'spend')), 'save', E.fmt(E.balance(s, kid, 'save')), 'interest', E.fmt(E.interestEarned(s, kid)), 'moves', s.moves.filter(m=>m.kid===kid).map(m=>m.status+':'+E.moveDaysLeft(s,m)).join(','));
}
// interest math
assert.equal(E.roundDiv(10000 * 1000, 120000), 83); // $100 @10% APR => 0.8333 -> $0.83
assert.equal(E.spendInterestFor(s, 10000), 17); // default Spend is 2% a year
assert.equal(E.monthlyBpsFromYearly(E.parseBps('12')), 100); assert.equal(E.fmtPct(E.yearlyBps(100)), '12%');
assert.equal(E.parseCents('12.5'), 1250); assert.equal(E.parseCents('$0.07'), 7); assert.equal(E.parseCents('1.234'), null); assert.equal(E.parseCents('abc'), null);
assert.equal(E.parseBps('0.8'), 80); assert.equal(E.fmtPct(500), '5%'); assert.equal(E.fmtPct(83), '0.83%');
// fast-forward month posts interest on the 1st exactly once
const t = structuredClone(s); const before = E.balance(t, 'cora', 'save'); const ev = E.advanceMonth(t);
assert.equal(ev.filter(e => e.kind === 'interest' && e.kid === 'cora' && e.bucket === 'save').length, 1);
assert(E.balance(t, 'cora', 'save') > before);
// teaser ends at threshold
const u = NS(E.fromYMD(2026, 1, 31)); E.deposit(u, { kid: 'cora', bucket: 'save', type: 'gift', cents: 1000000, by: 'Sergio' });
let e = E.advanceDays(u, 1); // Feb 1
assert(e.some(x => x.kind === 'teaserEnded')); assert.equal(E.saveRateBps(u, 'cora'), 100);
assert.equal(E.interestEarned(u, 'cora', 'save'), 50000);
// cooling off
const w = NS(E.fromYMD(2026, 3, 1)); E.deposit(w, { kid: 'cora', bucket: 'save', type: 'gift', cents: 2000, by: 'Ashley' });
const m = E.requestMove(w, { kid: 'cora', cents: 1500 }); assert.throws(() => E.requestMove(w, { kid: 'cora', cents: 600 }));
E.advanceDays(w, 13); assert.throws(() => E.confirmMove(w, m.id)); E.advanceDays(w, 1); E.confirmMove(w, m.id);
assert.equal(E.balance(w, 'cora', 'spend'), 1500 + 2 * 500);
console.log('all engine tests passed');

// sources + series identity
for (const kid of s.kidOrder) {
  const src = E.moneySources(s, kid);
  assert.equal(src.totalIn - src.spent - src.toSis - src.toGive, E.totalBalance(s, kid));
  const ser = E.balanceSeries(s, kid);
  const last = ser[ser.length - 1];
  assert.equal(last.day, s.today);
  assert.equal(last.spend, E.balance(s, kid, 'spend'));
  assert.equal(last.save, E.balance(s, kid, 'save'));
  const months = E.interestByMonth(s, kid);
  assert.equal(months.reduce((a, m) => a + m.cents, 0), E.interestEarned(s, kid));
}

// project matches a real time skip (no new deposits)
for (const kid of s.kidOrder) {
  const t = structuredClone(s); t.settings.allowanceCents = 0;
  const days = E.addMonths(t.today, 3) - t.today;
  E.advanceDays(t, days);
  const p = E.project(s, kid, { months: 3, contribute: false });
  assert.equal(p.horizons[3].spend, E.balance(t, kid, 'spend'));
  assert.equal(p.horizons[3].save, E.balance(t, kid, 'save'));
  assert.equal(p.horizons[3].added, 0);
  assert(Number.isInteger(p.horizons[3].total));
}
// contribute matches a real skip with allowance
{
  const t = structuredClone(s);
  const days = E.addMonths(t.today, 6) - t.today;
  E.advanceDays(t, days);
  const p = E.project(s, 'cora', { months: 6, contribute: true });
  assert.equal(p.horizons[6].spend, E.balance(t, 'cora', 'spend'));
  assert.equal(p.horizons[6].save, E.balance(t, 'cora', 'save'));
  assert(p.horizons[6].added > 0);
  assert(p.horizons[12] === undefined);
  const p12 = E.project(s, 'cora', { months: 12, contribute: true });
  assert(p12.horizons[12].total > p.horizons[6].total);
  const pStop = E.project(s, 'cora', { months: 12, contribute: false });
  assert(p12.horizons[12].total > pStop.horizons[12].total);
}
// teaser rate drops after $500 lifetime in a projection
{
  const u = NS(E.fromYMD(2026, 1, 15));
  E.deposit(u, { kid: 'cora', bucket: 'save', type: 'gift', cents: 900000, by: 'Sergio' });
  const p = E.project(u, 'cora', { months: 12, contribute: false });
  // first month 5% of $9000 = $450, still under $500; second month 5% of 9450 = $472.50 -> lifetime crosses $500, paid at teaser; later months 1%
  assert(p.horizons[3].interest > 50000);
  const first = p.series[1]; // first 1st
  assert.equal(first.interest, E.roundDiv(900000 * 500, 10000));
}
console.log('chart/projection tests passed');

// sibling send + request
{
  const a = SD(today);
  const c0 = E.balance(a, 'cora', 'spend'), m0 = E.balance(a, 'amelia', 'spend');
  E.siblingSend(a, { from: 'cora', to: 'amelia', cents: 400, note: 'for a snack' });
  assert.equal(E.balance(a, 'cora', 'spend'), c0 - 400);
  assert.equal(E.balance(a, 'amelia', 'spend'), m0 + 400);
  const req = E.requestSibling(a, { from: 'amelia', to: 'cora', cents: 200, what: 'You owe me for ice cream' });
  E.decideSibling(a, req.id, true);
  assert.equal(E.balance(a, 'cora', 'spend'), c0 - 400 - 200);
  assert.equal(E.balance(a, 'amelia', 'spend'), m0 + 400 + 200);
  const r2 = E.requestSibling(a, { from: 'cora', to: 'amelia', cents: 100, what: 'stickers' });
  E.decideSibling(a, r2.id, false);
  assert.equal(E.balance(a, 'cora', 'spend'), c0 - 600);
}

// gift envelope: hidden from recipient, spend needs parent, not in interest base
{
  const a = NS(today);
  E.deposit(a, { kid: 'cora', bucket: 'spend', type: 'chores', cents: 1000, by: 'Sergio' });
  const env = E.addGiftEnvelope(a, { kid: 'cora', forKid: 'amelia', occasion: "Amelia's birthday", cents: 2000, by: 'Sergio' });
  assert.equal(E.envBalance(a, env.id), 2000);
  assert.equal(E.giftEnvelopes(a, 'cora').length, 1);
  assert.equal(E.visibleEnvelopes(a, 'amelia').length, 0);
  assert.equal(E.visibleEnvelopes(a, 'cora').some(e => e.forKid === 'amelia'), true);
  assert.equal(E.totalBalance(a, 'cora'), 1000); // gift is not Spend/Save
  assert.equal(E.owedTotal(a, 'cora'), 3000);
  const gr = E.requestGiftSpend(a, { kid: 'cora', envId: env.id, cents: 1200, what: 'A dinosaur book' });
  E.decideRequest(a, gr.id, true, 'Ashley');
  assert.equal(E.envBalance(a, env.id), 800);
  assert.throws(() => E.requestGiftSpend(a, { kid: 'cora', envId: env.id, cents: 900, what: 'Too much' }));
}

// give + match (kid money matched; parent Give funds not matched); cap; match not from kid balance
{
  const a = NS(E.fromYMD(2026, 3, 1));
  a.settings.matchBps = 10000; a.settings.matchCapCents = 1500; // 1x, cap $15
  E.deposit(a, { kid: 'cora', bucket: 'spend', type: 'chores', cents: 3000, by: 'Sergio' });
  E.addToGive(a, { kid: 'cora', cents: 2000, by: 'Ashley' });
  E.moveToGive(a, { kid: 'cora', fromBucket: 'spend', cents: 2000 });
  let sp = E.giveSplit(a, 'cora');
  assert.equal(sp.fromKid, 2000); assert.equal(sp.fromParent, 2000);
  const d1 = E.requestDonate(a, { kid: 'cora', charityId: 'national-park-foundation', cents: 2000 }); // $10 kid first + $10 parent give? wait 2000 cents = $20, kid first $20? fromKid is $20 so all kid, match would be $20 but cap $15
  assert.equal(d1.kidCents, 2000);
  assert.equal(d1.parentGiveCents, 0);
  assert.equal(d1.matchCents, 1500);
  const spendBefore = E.balance(a, 'cora', 'spend');
  const giveBefore = E.giveBalance(a, 'cora');
  E.decideDonate(a, d1.id, true, 'Sergio');
  assert.equal(E.balance(a, 'cora', 'spend'), spendBefore);
  assert.equal(E.giveBalance(a, 'cora'), giveBefore); // held when requested
  assert.equal(d1.matchCents, 1500);
  assert.match(E.donationCaption(d1, 'Sergio'), /You gave \$20\.00 \+ Sergio matched \$15\.00 = \$35\.00 to National Park Foundation/);
  // second donate uses remaining parent give, no kid money left → match 0
  const d2 = E.requestDonate(a, { kid: 'cora', charityId: 'donorschoose', cents: 1000 });
  assert.equal(d2.kidCents, 0); assert.equal(d2.parentGiveCents, 1000); assert.equal(d2.matchCents, 0);
  E.decideDonate(a, d2.id, true, 'Ashley');
  // statement identity including envelopes
  const st = E.statement(a, 'cora', '2026-03');
  for (const b of ['spend', 'save', 'give', 'gift']) {
    const r = st[b];
    assert.equal(r.opening + r.deposits + r.spending + r.interest + r.moved + r.toGive + r.sibling + r.giftIn + r.giftOut + r.donated, r.closing);
  }
  assert.equal(st.give.closing, E.giveBalance(a, 'cora'));
  assert.equal(st.match, 1500);
}

// seed still balances + surprise isolation + pending demo items
{
  const a = SD(today);
  for (const kid of a.kidOrder) {
    for (const key of E.statementMonths(a, kid)) {
      const st = E.statement(a, kid, key);
      for (const b of ['spend', 'save', 'give', 'gift']) {
        const r = st[b];
        assert.equal(r.opening + r.deposits + r.spending + r.interest + r.moved + r.toGive + r.sibling + r.giftIn + r.giftOut + r.donated, r.closing);
      }
    }
    const last = E.statementMonths(a, kid)[0];
    const st = E.statement(a, kid, last);
    assert.equal(st.spend.closing, E.balance(a, kid, 'spend'));
    assert.equal(st.save.closing, E.balance(a, kid, 'save'));
    assert.equal(st.give.closing, E.giveBalance(a, kid));
    assert.equal(st.gift.closing, E.giftBalance(a, kid));
  }
  // Amelia must not see Cora's surprise gift
  assert(E.giftEnvelopes(a, 'cora').some(e => e.forKid === 'amelia' && E.envBalance(a, e.id) === 2000));
  assert.equal(E.visibleEnvelopes(a, 'amelia').filter(e => e.kind === 'gift').length, 0);
  assert.equal(E.giftBalance(a, 'amelia'), 0);
  assert(a.sibReqs.some(r => r.status === 'pending' && r.from === 'cora' && r.to === 'amelia'));
  assert(a.donations.some(d => d.status === 'pending' && d.kid === 'amelia' && d.kidCents === 500 && d.matchCents === 500));
  assert(a.donations.some(d => d.status === 'donated' && d.kid === 'amelia' && d.matchCents === 1000));
  console.log('sibling/gift/give/match tests passed');
}

{
  const s = NS(E.fromYMD(2026, 12, 4));
  E.setKidEmoji(s, 'cora', '🐼');
  if (s.kids.cora.emoji !== '🐼') throw new Error('emoji not saved');
  let bad = false; try { E.setKidEmoji(s, 'cora', 'not-an-emoji'); } catch (e) { bad = true; }
  if (!bad) throw new Error('expected invalid emoji to fail');
  console.log('emoji picker tests passed');
}

{
  const s = SD(E.fromYMD(2026, 12, 4));
  const names = s.charities.map(c => c.id);
  if (!names.includes('best-friends') || !names.includes('st-jude') || names.length < 6 || names.includes('park')) throw new Error('real charities not seeded');
  const before = E.balance(s, 'cora', 'save');
  const waiting = E.waitingMoves(s, 'cora').reduce((a, m) => a + m.cents, 0);
  if (before - waiting < 400) throw new Error('need enough movable Save for test');
  const d = E.requestDonate(s, { kid: 'cora', charityId: 'feeding-america', cents: 400, fromBucket: 'save' });
  if (E.balance(s, 'cora', 'save') !== before - 400) throw new Error('Save should drop instantly, no cooldown');
  if (E.giveSplit(s, 'cora').fromKid < 400) throw new Error('kid Give should include the Save money');
  if (d.matchCents !== 400) throw new Error('match should apply to money given from Save');
  if (s.moves.some(m => m.status === 'waiting' && m.cents === 400 && m.kid === 'cora' && m.startDay === s.today)) throw new Error('giving from Save must not start a 14-day wait');
  console.log('give-from-save tests passed');
}

// ---- chores (v16)
{
  const s = NS(E.fromYMD(2026, 12, 7)); // a Monday
  assert.equal(E.dow(s.today), 1);
  const by = 'Sergio';
  const bad = [{}, { title: 'x', cents: 0, kids: ['cora'] }, { title: 'x', cents: 1.5, kids: ['cora'] }, { title: 'x', cents: 50001, kids: ['cora'] }, { title: 'x', cents: 100, assignment: 'assigned', kids: [] }, { title: 'x', cents: 100, kids: ['zed'] }, { title: 'x', cents: 100, kids: ['cora'], bucket: 'gift' }, { title: 'x', cents: 100, kids: ['cora'], dueTime: '25:00' }, { title: 'x', cents: 100, kids: ['cora'], schedule: { kind: 'days', days: [] } }, { title: 'x', cents: 100, kids: ['cora'], schedule: { kind: 'days', days: [7] } }, { title: 'x', cents: 100, kids: ['cora'], schedule: { kind: 'sometimes' } }, { title: 'x', cents: 100, kids: ['cora'], schedule: { kind: 'once', date: '2026-12-01' } }, { title: 'x'.repeat(61), cents: 100, kids: ['cora'] }];
  for (const b of bad) assert.throws(() => E.createChore(s, b, by), JSON.stringify(b));
  const c = E.createChore(s, { title: 'Make bed', cents: 100, kids: ['cora', 'amelia'], schedule: { kind: 'daily' }, dueTime: '08:30' }, by);
  assert.equal(s.choreItems.length, 2); assert.equal(c.bucket, 'spend');
  const it = s.choreItems.find(i => i.kid === 'cora');
  assert.throws(() => E.completeChore(s, it.id, 'amelia'), /not yours/);
  assert.throws(() => E.approveChore(s, it.id, by), /not been checked off/);
  E.completeChore(s, it.id, 'cora'); E.completeChore(s, it.id, 'cora'); assert.equal(it.status, 'pending'); assert.equal(E.balance(s, 'cora', 'spend'), 0);
  E.rejectChore(s, it.id, by, 'Under the pillows too'); assert.equal(it.status, 'todo'); assert.equal(it.note, 'Under the pillows too');
  E.completeChore(s, it.id, 'cora');
  assert.throws(() => E.approveChore(s, it.id, by, 99), /amount changed/);
  const r = E.approveChore(s, it.id, by, 100); assert.equal(r.tx.cents, 100); assert.equal(r.tx.source, 'chore'); assert.match(r.tx.note, /Task #\d+: Make bed/);
  assert.equal(E.balance(s, 'cora', 'spend'), 100);
  assert.throws(() => E.approveChore(s, it.id, by), /already paid/);
  assert.equal(E.balance(s, 'cora', 'spend'), 100);
  // spawning again the same day never duplicates or re-opens
  E.spawnChores(s); E.spawnChores(s); assert.equal(s.choreItems.length, 2); assert.equal(it.status, 'approved');
  // next day: new item, yesterday's open one for amelia is missed (recurring)
  E.advanceDay(s); assert.equal(s.choreItems.length, 4); assert.equal(s.choreItems.find(i => i.kid === "amelia" && i.day === s.today - 1).status, "cancelled"); // never "missed" (v18)
  // weekdays + chosen days + once with carry-over
  const w = E.createChore(s, { title: 'Dishes', cents: 200, kids: ['amelia'], bucket: 'save', schedule: { kind: 'weekdays' } }, by);
  assert.equal(E.choreScheduledOn(w, E.fromYMD(2026, 12, 12)), false); assert.equal(E.choreScheduledOn(w, E.fromYMD(2026, 12, 11)), true);
  const d = E.createChore(s, { title: 'Trash', cents: 50, kids: ['cora'], schedule: { kind: 'days', days: [2, 5] } }, by);
  assert.equal(E.choreScheduledOn(d, s.today), true); // Tuesday
  const o = E.createChore(s, { title: 'Rake', cents: 500, kids: ['cora'], bucket: 'give', schedule: { kind: 'once' } }, by);
  const oi = s.choreItems.find(i => i.choreId === o.id); E.completeChore(s, oi.id, 'cora'); E.approveChore(s, oi.id, by);
  assert.equal(E.giveSplit(s, 'cora').fromKid, 500); assert.equal(E.giveBalance(s, 'cora'), 500);
  // skip, edit propagates to open items, retire cancels open ones but keeps pending payable
  const ti = s.choreItems.find(i => i.choreId === d.id); E.updateChore(s, d.id, { cents: 75, title: 'Trash out' }); assert.equal(ti.cents, 75); assert.equal(ti.title, 'Trash out');
  E.skipChore(s, ti.id, by); assert.equal(ti.status, 'skipped'); assert.throws(() => E.completeChore(s, ti.id, 'cora'), /not open/);
  const wi = s.choreItems.find(i => i.choreId === w.id); E.completeChore(s, wi.id, 'amelia'); E.retireChore(s, w.id); assert.equal(wi.status, 'pending'); E.approveChore(s, wi.id, by); assert.equal(E.balance(s, 'amelia', 'save'), 200);
  const board = E.choreBoard(s, {}); assert.equal(board.kids.length, 2); assert.equal(board.kids[0].totals, undefined); assert.equal(board.showTotals, false); // the board never carries balances
  assert.throws(() => E.updateChore(s, w.id, { cents: 5 }), /removed/);
  console.log('chore tests passed');
}
{ // v18 simple chores: anytime / weekly / daily, either-kid one-tap Done, undo, never missed
  const s = on(E.seed(E.fromYMD(2026, 12, 8))), by = 'Sergio'; // Tuesday
  s.chores = []; s.choreItems = [];
  assert.deepEqual(E.CHORE_SIMPLE_KINDS, ['anytime', 'weekly', 'daily']);
  assert.ok(E.CHORE_SUGGESTIONS.every(x => E.CHORE_SIMPLE_KINDS.includes(x.kind)));
  const dog = E.createChore(s, { title: 'Clean up after the dog', cents: 100, assignment: 'open', schedule: { kind: 'anytime' } }, by);
  const trash = E.createChore(s, { title: 'Take out the garbage', cents: 200, assignment: 'open', schedule: { kind: 'weekly' } }, by);
  const bed = E.createChore(s, { title: 'Make your bed', cents: 50, kids: ['cora'], schedule: { kind: 'daily' } }, by);
  assert.equal(dog.bucket, 'spend'); assert.equal(dog.kind, 'anytime');
  const of = c => s.choreItems.filter(i => i.choreId === c.id);
  const live = c => of(c).filter(i => i.status === 'todo' || i.status === 'pending');
  assert.equal(of(dog).length, 1); assert.equal(of(dog)[0].kind, 'anytime'); assert.equal(of(trash)[0].day, E.choreWeekStart(s.today));
  // one tap: no claim step for an either-kid chore
  const d1 = of(dog)[0]; E.completeChore(s, d1.id, 'amelia'); assert.equal(d1.status, 'pending'); assert.deepEqual(d1.claimers, ['amelia']);
  assert.throws(() => E.completeChore(s, d1.id, 'cora'), /Amelia already did this one/);
  E.spawnChores(s); assert.equal(live(dog).length, 1, 'no second copy while one waits for a parent');
  // undo puts it back for either kid
  E.uncompleteChore(s, d1.id, 'amelia'); assert.equal(d1.status, 'todo'); assert.deepEqual(d1.claimers, []); assert.equal(d1.kid, '');
  E.completeChore(s, d1.id, 'cora'); const r = E.approveChore(s, d1.id, by, 100); assert.equal(r.tx.kid, 'cora'); assert.equal(r.tx.bucket, 'spend');
  assert.equal(E.balance(s, 'cora', 'spend') >= 100, true);
  const fresh = live(dog); assert.equal(fresh.length, 1, 'anytime chore is on offer again after it is paid'); assert.notEqual(fresh[0].id, d1.id); assert.equal(fresh[0].status, 'todo');
  E.completeChore(s, fresh[0].id, 'cora'); E.approveChore(s, fresh[0].id, by); assert.equal(of(dog).filter(i => i.status === 'approved').length, 2, 'same day, paid twice: two separate items');
  // weekly: one item all week, paid once, fresh next week, never missed
  const t1 = of(trash)[0]; E.completeChore(s, t1.id, 'amelia'); E.approveChore(s, t1.id, by);
  for (let i = 0; i < 4; i++) E.advanceDay(s); // Sat
  assert.equal(of(trash).length, 1, 'still the same week'); assert.equal(t1.status, 'approved');
  E.advanceDay(s); // Sunday: new week
  assert.equal(of(trash).length, 2); assert.equal(live(trash)[0].day, s.today);
  for (let i = 0; i < 7; i++) E.advanceDay(s); // nobody did it this week
  assert.equal(s.choreItems.some(i => i.status === 'missed'), false, 'nothing is ever marked missed');
  assert.equal(live(trash).length, 1); assert.equal(live(bed).length, 1); assert.equal(live(dog).length, 1);
  // anytime todo never goes stale (it just waits)
  assert.equal(live(dog)[0].day < s.today, true);
  // edit: price, cadence, who; remove
  E.updateChore(s, dog.id, { cents: 125, title: 'Dog duty' }); assert.equal(live(dog)[0].cents, 125); assert.equal(live(dog)[0].title, 'Dog duty');
  E.updateChore(s, dog.id, { schedule: { kind: 'daily' } }); assert.equal(live(dog).length, 1); assert.equal(live(dog)[0].day, s.today);
  E.updateChore(s, bed.id, { assignment: 'open' }); assert.equal(live(bed).length, 1); assert.equal(live(bed)[0].open, true);
  E.updateChore(s, bed.id, { kids: ['amelia'], assignment: 'assigned' }); assert.equal(live(bed)[0].kid, 'amelia');
  E.retireChore(s, trash.id); assert.equal(live(trash).length, 0);
  assert.throws(() => E.createChore(s, { title: 'x', assignment: 'open', schedule: { kind: 'hourly' } }, by), /Anytime, Once a week or Once a day/);
  console.log('simple chore tests passed');
}
{ // v18 cash withdrawals + default chore payout
  const s = NS(E.fromYMD(2026, 12, 5)); E.deposit(s, { kid: 'cora', bucket: 'spend', type: 'gift', cents: 2000, by: 'x' }); E.deposit(s, { kid: 'cora', bucket: 'save', type: 'gift', cents: 3000, by: 'x' });
  const w = E.withdrawCash(s, { kid: 'cora', cents: 750, what: 'Slime' });
  assert.equal(E.balance(s, 'cora', 'spend'), 1250); assert.equal(E.balance(s, 'cora', 'save'), 3000); assert.equal(w.receipt.balanceAfterCents, 1250);
  assert.throws(() => E.withdrawCash(s, { kid: 'cora', cents: 1251 }), /only have/);
  E.handOver(s, w.id, 'Sergio'); E.handOver(s, w.id, 'Sergio'); assert.equal(E.cashToHandOver(s).length, 0);
  E.undoWithdrawal(s, w.id, 'Sergio'); E.undoWithdrawal(s, w.id, 'Sergio'); assert.equal(E.balance(s, 'cora', 'spend'), 2000);
  E.updateSettings(s, { choreDefaultCents: 150 }); const c = E.createChore(s, { title: 'Dishes', kids: ['cora'], schedule: { kind: 'daily' } }, 'Sergio'); assert.equal(c.cents, 150);
  const s2 = NS(E.fromYMD(2026, 12, 5)); const d0 = E.createChore(s2, { title: 'Sweep', assignment: 'open', schedule: { kind: 'anytime' } }, 'Sergio'); assert.equal(d0.cents, 25, 'new tasks default to $0.25'); assert.equal(E.CHORE_DEFAULT_CENTS, 25);
  console.log('withdrawal tests passed');
}

// ---- feature toggles (v18): chores + gifts between sisters ----
{
  const d = E.seed(E.fromYMD(2026, 12, 5));
  assert.equal(E.choresOn(d), false); assert.equal(E.giftsOn(d), false); assert.ok(d.chores.length > 0, 'demo data is kept');
  const n = d.choreItems.length; E.advanceDay(d); assert.equal(d.choreItems.length, n, 'nothing generated while off');
  assert.throws(() => E.completeChore(d, d.choreItems[0].id, 'cora'), /turned off/);
  assert.throws(() => E.siblingSend(d, { from: 'cora', to: 'amelia', cents: 100 }), /turned off/);
  assert.throws(() => E.addGiftEnvelope(d, { kid: 'cora', forKid: 'amelia', occasion: 'x', cents: 100, by: 'S' }), /turned off/);
  E.updateSettings(d, { choresOn: true, giftsOn: true });
  E.advanceDay(d); assert.ok(d.choreItems.length >= n, 'chores come back when on');
  E.siblingSend(d, { from: 'cora', to: 'amelia', cents: 100 });
  const old = JSON.parse(JSON.stringify(E.seed(E.fromYMD(2026, 12, 5)))); delete old.settings.choresOn; delete old.settings.giftsOn; old.v = 5;
  assert.equal(E.migrate(old).settings.choresOn, false);
  console.log('feature toggle tests passed');
}

// ---- goal priorities + waterfall allocation (v18) ----
{
const G = (...c) => c.map((cents, i) => ({ id: i + 1, cents }));
const view = w => w.map(r => [r.rank, r.funded, r.left, r.pct, r.state]);
// $15 over three $10 goals: #1 ready, #2 half, #3 waiting
assert.deepEqual(view(E.waterfall(G(1000, 1000, 1000), 1500)), [[1, 1000, 0, 100, 'ready'], [2, 500, 500, 50, 'partial'], [3, 0, 1000, 0, 'waiting']]);
// the reported bug: five $10 goals and $10 saved is enough for ONE of them, not all five
assert.equal(E.waterfall(G(1000, 1000, 1000, 1000, 1000), 1000).filter(r => r.state === 'ready').length, 1);
// exact match
assert.deepEqual(view(E.waterfall(G(1000, 500), 1500)), [[1, 1000, 0, 100, 'ready'], [2, 500, 0, 100, 'ready']]);
// zero / negative / missing savings
assert.deepEqual(view(E.waterfall(G(1000, 200), 0)), [[1, 0, 1000, 0, 'waiting'], [2, 0, 200, 0, 'waiting']]);
assert.equal(E.waterfall(G(1000), -50)[0].funded, 0); assert.equal(E.waterfall(G(1000), undefined)[0].funded, 0);
// more than enough: nothing is over-funded
assert.deepEqual(E.waterfall(G(300, 200), 99999).map(r => r.funded), [300, 200]);
// percent floors (never shows 100% before it is really there)
assert.equal(E.waterfall(G(1000), 999)[0].pct, 99); assert.equal(E.waterfall(G(1000), 999)[0].state, 'partial');
// empty list
assert.deepEqual(E.waterfall([], 500), []);

// state-level: order, reorder, edit price, remove
const s = E.newState(E.fromYMD(2026, 12, 10));
E.deposit(s, { kid: 'cora', bucket: 'save', type: 'gift', cents: 1500, by: 'Test' });
const a = E.addGoal(s, { kid: 'cora', name: 'Lego', cents: 1000 }), b = E.addGoal(s, { kid: 'cora', name: 'Book', cents: 1000 }), c = E.addGoal(s, { kid: 'cora', name: 'Paint', cents: 1000 });
E.addGoal(s, { kid: 'amelia', name: 'Kite', cents: 100 });
const plan = () => E.goalPlan(s, 'cora').map(r => [r.goal.name, r.funded, r.state]);
assert.deepEqual(plan(), [['Lego', 1000, 'ready'], ['Book', 500, 'partial'], ['Paint', 0, 'waiting']]);
E.reorderGoals(s, 'cora', [c.id, b.id, a.id]); // reordered goals: funding follows the new order
assert.deepEqual(plan(), [['Paint', 1000, 'ready'], ['Book', 500, 'partial'], ['Lego', 0, 'waiting']]);
E.editGoal(s, { id: c.id, cents: 300 }); // edited price: the freed $7 flows down
assert.deepEqual(plan(), [['Paint', 300, 'ready'], ['Book', 1000, 'ready'], ['Lego', 200, 'partial']]);
E.editGoal(s, { id: b.id, name: 'Big book', emoji: '📚' }); assert.equal(s.goals.find(g => g.id === b.id).name, 'Big book'); assert.equal(s.goals.find(g => g.id === b.id).cents, 1000);
assert.throws(() => E.editGoal(s, { id: a.id, cents: 0 })); assert.throws(() => E.editGoal(s, { id: a.id, cents: 12.5 })); assert.throws(() => E.editGoal(s, { id: a.id, name: ' ' })); assert.throws(() => E.editGoal(s, { id: 999, cents: 100 }));
assert.throws(() => E.reorderGoals(s, 'cora', [a.id, b.id])); assert.throws(() => E.reorderGoals(s, 'amelia', [a.id]));
E.removeGoal(s, c.id); // removed goals leave the waterfall; nothing is counted twice
assert.deepEqual(plan(), [['Big book', 1000, 'ready'], ['Lego', 500, 'partial']]);
const d = E.addGoal(s, { kid: 'cora', name: 'Bike', cents: 5000 }); assert.equal(E.goalsFor(s, 'cora').at(-1).id, d.id); // new goals go last
// legacy goals with no order keep the order they were made in
const t = E.newState(E.fromYMD(2026, 12, 10)); t.goals.push({ id: 50, kid: 'cora', name: 'old2', cents: 1 }, { id: 40, kid: 'cora', name: 'old1', cents: 1 });
assert.deepEqual(E.goalsFor(t, 'cora').map(g => g.name), ['old1', 'old2']);
console.log('goal waterfall tests passed');
}

{ // v18 kid Earn tab: chores live in their own bottom tab; Kid Home stays focused on savings
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const home = app.slice(app.indexOf('function kidHome(k) {'), app.indexOf('\nfunction ', app.indexOf('function kidHome(k) {') + 10));
  assert.ok(!home.includes('kidChoresCard') && !home.includes('chores-card'), 'Kid Home has no chores card');
  assert.match(app, /\['chores', '🧹', 'Earn'\]/, 'kid tab labelled Earn');
  assert.match(app, /if \(!E\.choresOn\(S\)\) tabs\.splice\(tabs\.findIndex\(t => t\[0\] === 'chores'\), 1\);/, 'Earn tab only when chores are on');
  assert.match(app, /chores: kidChores/, 'Earn tab renders the kid chores screen');
  assert.match(app, /No tasks right now/, 'empty state');
  console.log('kid Earn tab tests passed');
}
{ // v18 kid nav clean: 5 tabs max (no Grow/Stmt), Grow inside Save, clean header, tour + statements in Kid Settings
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const t0 = app.indexOf('const tabs = ['); const tabs = app.slice(t0, app.indexOf('];', t0));
  assert.deepEqual([...tabs.matchAll(/'([a-z]+)', '[^']*', '([^']+)'/g)].map(m => m[2]), ['Home', 'Spend', 'Save', 'Give', 'Earn']);
  assert.ok(!app.includes('tabs.many') && !app.includes("' many'"), 'no cramped 7-tab style');
  assert.match(app, /id === 'save' && ui.tab === 'grow'/, 'Save stays highlighted inside Grow');
  const shell = app.slice(app.indexOf('function kidShell(inner) {'), app.indexOf('\n}\n', app.indexOf('function kidShell(inner) {')));
  assert.ok(!shell.includes('startTour') && !shell.includes('su-full') && !shell.includes('Switch user</span>'), 'kid header has no tour icon or Switch user pill');
  assert.match(shell, /data-act="kidSettings"/);
  const save = app.slice(app.indexOf('function kidSave(k) {'), app.indexOf('function kidGrow(k) {'));
  assert.ok(save.indexOf('goals-card') < save.indexOf('grow-entry') && save.indexOf('grow-entry') > 0, 'Grow entry sits under My goals');
  assert.match(app, /data-act="tab" data-t="save">‹ Save</, 'Grow has a back to Save button');
  const set = app.slice(app.indexOf('function kidSettingsSheet() {'), app.indexOf('function changePinSheet('));
  assert.match(set, /data-act="startTour" data-id="kid"/); assert.match(set, /data-act="kidStmts"/);
  assert.ok(!app.includes('❓ at the top'), 'tour copy no longer points at the removed icon');
  console.log('kid nav clean tests passed');
}


{ // v18 Earn / tasks: no user-facing "chore(s)", parent Add flow, no Who picker, 25 cent steps
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  for (const bad of ['Your chores', 'Chore name', 'Either kid', 'Log chore', 'Add a chore', 'Manage chores', 'New chore', 'Edit chore', 'Save chore', 'Add chore<', 'Chore saved', 'Chore added', 'Remove chore', 'Chore removed', 'Chore money', 'No chores', "'Chores'", '>Chores<', 'New chores pay', 'from chores', 'log chores', 'Did a chore', 'check off chores'])
    assert.ok(!app.includes(bad), 'user-facing copy still says: ' + bad);
  assert.match(app, /featRow\('choresOn', '🧹', 'Earn', 'Tasks kids can do to earn money/, 'Features toggle says Earn');
  assert.match(app, /\['chores', 'Earn'\]/, 'Money rules tab says Earn');
  assert.ok(app.includes("'🧹', 'Earn', `New tasks pay"), 'Money rules card says Earn');
  assert.ok(app.includes("<b>${ui.ptab === 'history' ? 'Task history' : 'Earn'}</b></div></div>${menuMini}`"), 'parent Earn header');
  assert.match(app, /: 'Tasks to earn'\)/, 'kid Earn card heading');
  assert.match(app, /Earned from tasks today: /, 'kid earned footer');
  assert.match(app, /<b>Tasks to earn<\/b><button class="pill" data-act="choreAdd">/, 'parent list heading');
  assert.match(app, /act\.length \? 'Manage tasks' : '\+ Add a task'/, 'parent home buttons');
  assert.match(app, /openChoreList\(\) \{[^}]*choreSheet\(null\)/, '+ Add a task opens the New task sheet when there are no tasks');
  const form = app.slice(app.indexOf('function choreForm(c'), app.indexOf('function choreSheet(c)'));
  assert.ok(!form.includes('name="who"') && !form.includes('Who'), 'no Who picker in the task form');
  assert.match(form, /<label>Task name<\/label>/); assert.match(form, /step="0\.25"/); assert.match(form, /data-act="payStep"/); assert.match(form, /data-act="paySet"/);
  assert.match(app, /const args = \{ title, cents, assignment: 'open', kids: \[\] \}/, 'every task is open to any kid');
  assert.equal(E.CHORE_DEFAULT_CENTS, 25);
  console.log('earn tasks tests passed');
}

{ // v18 kiosk mode: tasks first, "Who did this?", parent PIN for + Add task, no chores wording
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const view = app.slice(app.indexOf('const KIOSK_STATE'), app.indexOf('// ---------- tours')).split('// ---------- v18 spot reward stars')[0].replace(/bonus: r\.bonus/g, '').replace(/\(out\.bonus \? ' \(bonus star\)' : ''\)/g, ''); // star bonus labels are separate
  for (const bad of ['Tap your name to check off', 'Waiting for approval<', 'grab it']) assert.ok(!view.includes(bad), 'old board copy: ' + bad);
  for (const want of ['Family kiosk', 'Tasks to earn', '+ Add task', 'data-act="kioskDone"', 'data-act="kioskUndo"', 'Waiting for a parent', 'Open my bank', 'No tasks right now']) assert.ok(view.includes(want), 'kiosk view has: ' + want);
  assert.match(app, /Who did this\?/); assert.match(app, /data-act="kioskPick"/);
  assert.match(app, /kioskPinSheet/); assert.match(app, /data-act="kpKey"/); assert.ok(!/kioskPinSheet\(\) \{[^}]*<input/.test(app), 'PIN confirm has no text field');
  assert.match(app, /choreForm\(null, 'kioskTask'\)/); assert.match(app, /async kioskTask\(fd\)/);
  assert.match(app, /'kioskDone'/); assert.match(app, /Kiosk mode: this iPad opens the family kiosk first/);
  // demo engine path the kiosk uses: Done names the kid, Undo frees it, a parent approves
  const s = on(NS(E.fromYMD(2026, 12, 5))); const by = 'Sergio';
  s.chores = []; s.choreItems = [];
  const c = E.createChore(s, { title: 'Do the dishes', cents: 50, assignment: 'open', schedule: { kind: 'anytime' } }, by);
  const it = s.choreItems.find(i => i.choreId === c.id);
  E.completeChore(s, it.id, 'amelia'); assert.deepEqual(it.claimers, ['amelia']); assert.equal(it.status, 'pending');
  E.uncompleteChore(s, it.id, (it.claimers || [])[0] || it.kid); assert.equal(it.status, 'todo'); assert.deepEqual(it.claimers, []);
  const board = E.choreBoard(s); assert.ok(board.openChores.find(i => i.id === it.id));
  console.log('kiosk tests passed');
}

{ // v18 kiosk "We both did it": quiet button, together completion, undo frees it, bonus is parent-only
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const who = app.slice(app.indexOf('function kioskWhoSheet('), app.indexOf('// ---------- v18: Undo is tucked away'));
  assert.match(who, /We both did it/); assert.match(who, /We all did it/); assert.match(who, /data-act="kioskPickBoth"/);
  assert.doesNotMatch(who.replace(/\/\/[^\n]*/g, ''), /bonus/i, 'the picker never mentions a bonus');
  const view = app.slice(app.indexOf('const KIOSK_STATE'), app.indexOf('// ---------- tours')).split('// ---------- v18 spot reward stars')[0].replace(/bonus: r\.bonus/g, '').replace(/\(out\.bonus \? ' \(bonus star\)' : ''\)/g, ''); // star bonus labels are separate
  assert.doesNotMatch(view.replace(/\/\/[^\n]*/g, ''), /bonus/i, 'the kiosk board never mentions a bonus');
  assert.doesNotMatch(app, /together \+' \+ b\.teamBonus/, 'no bonus advertised on the old grab sheet');
  assert.match(app, /name="g"|'teamBonus'/, 'bonus setting exists');
  assert.match(app, /stepper\('teamBonus', 'We both did it bonus'/);
  assert.match(app, /\$ each'|\+ ' each'/);
  const s = on(NS(E.fromYMD(2026, 12, 5))); s.chores = []; s.choreItems = [];
  const c = E.createChore(s, { title: 'Do the dishes', cents: 150, assignment: 'open', schedule: { kind: 'anytime' } }, 'Sergio');
  const it = s.choreItems.find(i => i.choreId === c.id);
  assert.throws(() => E.completeChoreTogether(s, it.id, ['amelia']), /two kids/);
  E.completeChoreTogether(s, it.id, ['amelia', 'cora']);
  assert.equal(it.status, 'pending'); assert.deepEqual(it.claimers, ['amelia', 'cora']); assert.equal(it.together, true);
  E.uncompleteChore(s, it.id, 'amelia'); assert.equal(it.status, 'todo'); assert.deepEqual(it.claimers, []);
  E.completeChoreTogether(s, it.id, ['amelia', 'cora']);
  const r = E.approveChore(s, it.id, 'Sergio'); assert.equal(r.txs.length, 2); assert.equal(r.txs.reduce((a, t) => a + t.cents, 0), 225);
  assert.equal(E.chorePayout(s, 150, 2).shares.reduce((a, b) => a + b, 0), 225);
  E.updateSettings(s, { teamBonusPct: 0, teamBonusOn: false }); assert.deepEqual(E.chorePayout(s, 150, 2).shares, [75, 75]);
  console.log('kiosk together tests passed');
}

{ // v18 kid-safe kiosk: no Approve / Not yet on the kiosk in any mode; + Add task and leaving to the parent view need the parent PIN
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  const card = app.slice(app.indexOf('function kioskCard('), app.indexOf('function boardView('));
  const view = app.slice(app.indexOf('function boardView('), app.indexOf('// "Who did this?"'));
  assert.doesNotMatch(card, /approveBtns|choreApprove|choreNo|parentIn|can \?/, 'kiosk cards never render approval controls');
  assert.match(card, /i\.status === 'pending'\) right = .*Waiting for a parent/, 'pending kiosk card: Waiting for a parent'); assert.match(card, /kioskTaskEdit/, 'pending kiosk card opens the edit panel');
  assert.doesNotMatch(view, /approveBtns|choreApprove|choreNo|data-act="home"|parentLogin/, 'kiosk header has no approval or ungated parent exit');
  assert.match(view, /data-act="closeBoard">‹ Back/, 'kiosk Back goes to the family login screen (no PIN)');
  assert.match(view, /data-act="kioskParents">Parents/, 'Parents button is always shown');
  const add = app.slice(app.indexOf('  kioskAdd() {'), app.indexOf('  kioskParentSignIn()'));
  assert.doesNotMatch(add, /parentIn\(\)/, '+ Add task never skips the PIN because a parent is signed in');
  assert.match(add, /kioskPinSheet\('add'\)/);
  assert.match(app, /kioskParents\(\) \{ kioskPinSheet\('exit'\); return true; \}/, 'Parents asks for a parent PIN');
  assert.match(app, /if \(purpose === 'exit'\) \{[\s\S]*?startParentSession/, 'right PIN opens the parent view');
  assert.match(sw, /centsible-v18-(kiosk-safe|task-history|task-edit|kiosk-stay|parent-menu|stars|nav|polish|kbd-pin|star-cap|goal-delete|statements|statements2)/);
  console.log('kiosk safe tests passed');
}

{ // v18 task history: 6-hour recent window on kiosk + kid Earn, Task history screens for kid and parent
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const eng = fs.readFileSync(new URL('./engine.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  assert.match(app, /const RECENT_HOURS = 6;/);
  assert.match(app, /kioskTasks\(b\)\.filter\(i => i\.status !== 'approved' \|\| isRecentTask\(i\)\)/, 'kiosk paid items limited to the recent window');
  assert.match(app, /items\.filter\(i => i\.status !== 'approved' \|\| isRecentTask\(i\)\)/, 'kid Earn paid items limited to the recent window');
  assert.match(app, /data-act="taskHistory"[^>]*>See all ›/, 'kid Earn See all');
  assert.match(app, /data-act="taskHistory">🕘 Task history/, 'parent Earn Task history link');
  assert.match(app, /taskHistoryBack/); assert.match(app, /ui\.ptab === 'history'/);
  const hv = app.slice(app.indexOf('function taskHistoryView('), app.indexOf('// -- family board'));
  assert.match(hv, /together/); assert.match(hv, /'Waiting'/); assert.match(hv, /'Not yet'/); assert.match(hv, /'Paid ✓'/);
  assert.doesNotMatch(hv, /choreApprove|approveBtns/, 'history has no approval controls');
  assert.match(eng, /it\.doneAt = Date\.now\(\)/); assert.match(eng, /it\.decidedAt = Date\.now\(\)/);
  assert.match(sw, /centsible-v18-(task-history|task-edit|kiosk-stay|parent-menu|stars|nav|polish|kbd-pin|star-cap|goal-delete|statements|statements2)/);
  // engine: timestamps recorded
  const s = on(NS(E.fromYMD(2026, 12, 5))); s.settings.choresOn = true; s.chores = []; s.choreItems = [];
  const c = E.createChore(s, { title: 'Do the dishes', cents: 150, assignment: 'open', schedule: { kind: 'anytime' } }, 'Sergio');
  const it = s.choreItems.find(i => i.choreId === c.id);
  const t0 = Date.now(); E.completeChore(s, it.id, 'cora'); assert.ok(it.doneAt >= t0, 'doneAt stamped');
  E.approveChore(s, it.id, 'Sergio'); assert.ok(it.decidedAt >= t0, 'decidedAt stamped');
  console.log('task history tests passed');
}

{ // v18: Undo tucked away; tapping a waiting task opens a panel to change who did it or undo
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const eng = fs.readFileSync(new URL('./engine.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  const card = app.slice(app.indexOf('function kioskCard('), app.indexOf('function boardView('));
  assert.doesNotMatch(card, /kioskUndo|kt-undo|>Undo</, 'no inline Undo on kiosk cards');
  assert.match(card, /data-act="kioskTaskEdit"/, 'waiting kiosk card is tappable');
  const kidCard = app.slice(app.indexOf('function kidChoresCard('), app.indexOf('function kidChores('));
  assert.doesNotMatch(kidCard, /choreUndo|>Undo</, 'no inline Undo on kid Earn');
  assert.match(kidCard, /data-act="kidTaskEdit"/);
  assert.match(app, /Undo — not done yet/);
  assert.match(app, /'kioskReassign'/); assert.match(app, /kidReassignChore/);
  const kp = app.slice(app.indexOf('function kioskEditSheet('), app.indexOf('function kidEditSheet('));
  assert.doesNotMatch(kp, /choreApprove|choreNo/, 'kiosk edit panel never approves without a PIN'); assert.match(kp, /kioskApprove[^>]*data-d=[^>]*>Parent: Approve/, 'quiet Parent: Approve (PIN)');
  assert.match(kp, /We both did it/);
  assert.match(eng, /export function reassignChore/);
  assert.match(sw, /centsible-v18-(task-edit|kiosk-stay|parent-menu|stars|nav|polish|kbd-pin|star-cap|goal-delete|statements|statements2)/);
  // engine
  const s = on(NS(E.fromYMD(2026, 12, 5))); s.settings.choresOn = true; s.chores = []; s.choreItems = [];
  const c = E.createChore(s, { title: 'Do the dishes', cents: 100, assignment: 'open', schedule: { kind: 'anytime' } }, 'Sergio');
  const it = s.choreItems.find(i => i.choreId === c.id);
  assert.throws(() => E.reassignChore(s, it.id, ['cora']), /waiting/);
  E.completeChore(s, it.id, 'cora');
  E.reassignChore(s, it.id, ['amelia']); assert.deepEqual(it.claimers, ['amelia']);
  E.reassignChore(s, it.id, ['cora', 'amelia']); assert.equal(it.together, true); assert.deepEqual(it.claimers, ['cora', 'amelia']);
  E.reassignChore(s, it.id, ['cora']); assert.equal(it.together, false); assert.deepEqual(it.claimers, ['cora']);
  assert.throws(() => E.reassignChore(s, it.id, ['nobody']), /Unknown kid/);
  E.approveChore(s, it.id, 'Sergio');
  assert.throws(() => E.reassignChore(s, it.id, ['amelia']), /paid/);
  console.log('task edit panel tests passed');
}

{ // v18: kiosk entry lives on the family login screen; the kiosk never drops to "Who is using"; parent PIN picker; Earned this week
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const fn = (a, b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));
  // entry: family login screen only
  assert.equal((app.match(/data-act="openBoard"/g) || []).length, 1, 'one kiosk entry');
  assert.match(fn('function viewHome()', 'const appleOn'), /data-act="openBoard"><span class="ke-ic"[\s\S]*Family kiosk/, 'Family kiosk button on the family login screen');
  assert.doesNotMatch(app, /Open the family kiosk/, 'no kiosk link inside the parent app');
  assert.match(fn('  openBoard() {', '  closeBoard()'), /goKiosk\(\)/); assert.match(app, /closeBoard\(\) \{ leaveKiosk\(\)/, 'Back = family login, no PIN');
  // never "Who is using": every path that used to go home checks kioskSticky first
  assert.match(fn('function lockNow(', 'function checkAutoLock'), /kioskSticky\(\)\) \{ goKiosk\(\)[\s\S]*ui\.screen = 'home'/, 'auto-lock keeps the kiosk');
  assert.match(fn('function handleErr(', 'async function realLogin'), /code === 'session'[\s\S]*kioskSticky\(\)\) \{ goKiosk\(\); return; \}[\s\S]*ui\.screen = 'home'/, 'session expiry keeps the kiosk');
  assert.match(app, /A\.home = function[\s\S]*kioskSticky\(\)\) goKiosk\(\)/, 'home() returns to the kiosk');
  assert.match(app, /isReal\(\) && dev\.deviceToken && ui\.screen === 'home' && \(kioskFlag\(\) \|\| kitchenOn\(\)\)/, 'a relaunched kiosk comes back as a kiosk');
  assert.match(fn('async function loadBoard()', 'const parentIn'), /deviceToken: dev\.deviceToken/, 'the board reads on the device token');
  assert.match(app, /if \(!kioskSticky\(\)\) return;/, 'idle lock only returns to the kiosk');
  assert.match(app, /const kitchenOn = \(\) => kitchenSet\(\) &&/);
  // parent PIN: picker first, that parent's own PIN, one-shot approve
  const pin = fn('function kioskParentList()', '// ---------- tours');
  assert.match(pin, /Who’s the parent\?/); assert.match(pin, /Set up a PIN on this iPad from your parent settings/);
  assert.match(pin, /usable\.length === 1 \? 'pin'/, 'single parent with a PIN skips the picker'); assert.match(pin, /’s PIN<\/b>/); assert.match(pin, /Enter \$\{esc\(nm\)\}’s PIN/);
  assert.match(pin, /apiCall\('kioskApprove'/); assert.match(pin, /apiCall\('kioskParentLogin'/); assert.match(pin, /'Approved — ' \+ fmt\(out\.total\) \+ ' to '/);
  assert.doesNotMatch(pin, /resumeParent/, 'kiosk PINs no longer depend on the remembered-device token');
  assert.match(css, /\.who-pick\.kp-parent\.off/);
  // Earned this week
  assert.match(app, /earnWeekCard\(k\.id\) \+ kidChoresCard\(k, peek\)/); assert.match(app, /Earned this week/); assert.match(app, /Starts over on /);
  const s = on(NS(E.fromYMD(2026, 12, 11))); s.settings.choresOn = true; s.chores = []; s.choreItems = []; // Friday
  assert.equal(E.dow(s.today), 5);
  s.settings.allowanceDow = 0; assert.equal(E.allowanceWeekStart(s), s.today - 5, 'Sunday start');
  s.settings.allowanceDow = 5; assert.equal(E.allowanceWeekStart(s), s.today, 'allowance day itself starts a fresh week');
  s.settings.allowanceDow = 3; assert.equal(E.allowanceWeekStart(s), s.today - 2, 'Wednesday start');
  delete s.settings.allowanceDow; assert.equal(E.allowanceWeekStart(s), s.today - 5, 'unset: Sunday');
  s.settings.allowanceDow = 0;
  const mk = (title, cents) => { const c = E.createChore(s, { title, cents, assignment: 'open', schedule: { kind: 'anytime' } }, 'Sergio'); return s.choreItems.find(i => i.choreId === c.id && i.status === 'todo'); };
  const a = mk('A', 100), b = mk('B', 250), d = mk('D', 400), w = mk('W', 60);
  E.completeChore(s, a.id, 'cora'); E.approveChore(s, a.id, 'Sergio');
  E.completeChore(s, b.id, 'cora'); E.approveChore(s, b.id, 'Sergio'); b.decidedDay = s.today - 6; // paid last Saturday, before this allowance week
  E.completeChoreTogether(s, d.id, ['cora', 'amelia']); E.approveChore(s, d.id, 'Sergio');
  E.completeChore(s, w.id, 'cora');
  const share = d.paid.find(x => x.kid === 'cora').cents;
  assert.deepEqual(E.earnedThisWeek(s, 'cora'), { cents: 100 + share, waiting: 60, from: s.today - 5 }, 'paid this week (team share + bonus) and waiting');
  assert.equal(E.earnedThisWeek(s, 'amelia').cents, d.paid.find(x => x.kid === 'amelia').cents);
  assert.equal(E.choreBoard(s).kids.find(k => k.id === 'cora').earnedAllowWeekCents, 100 + share);
  s.today += 2; // Sunday: allowance day, everything resets
  assert.equal(E.earnedThisWeek(s, 'cora').cents, 0, 'resets at the start of allowance day');
  console.log('kiosk stays, parent picker and earned-this-week tests passed');
}

{ // v18: parent name menu (tap the name to lock)
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  const fn = (a, b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));
  assert.match(sw, /centsible-v18-(stars|nav|polish|kbd-pin|star-cap|goal-delete|statements|statements2)/);
  const shell = fn('function parentShell(', 'function parentOverview');
  assert.match(shell, /class="who-btn parent-who" data-act="parentMenu"[\s\S]*▾/, 'parent name is a button with a chevron');
  const menu = fn('function parentMenuSheet()', 'function rememberSheet()');
  assert.ok(menu.indexOf('parentOpenKiosk') < menu.indexOf('parentLock') && menu.indexOf('parentLock') < menu.indexOf('parentHandKid'), 'Open Family Kiosk, then Lock, then Hand to a kid');
  assert.match(menu, /real && !on \? '<button[^>]*data-act="rememberNow"/, 'Remember this device only when not remembered');
  assert.match(menu, /real \? '<button[^>]*data-act="signOutDeviceAsk"/, 'Sign out uses the existing confirm');
  const lock = fn('  parentLock() {', '  parentOpenKiosk() {');
  assert.match(lock, /lockNow\(''\)/, 'Lock ends the parent session via lockNow (server logout, saved session cleared)');
  assert.doesNotMatch(lock, /parentCode/, 'Lock never lands on the PIN unlock screen, even when remembered');
  assert.match(lock, /ui\.screen = 'home'/, 'Lock lands on Who is using Centsible');
  assert.match(menu, /const lockSub = 'Back to “Who’s using Centsible\?” with the Family kiosk\.';/, 'Lock subtitle matches the family login landing');
  assert.match(fn('function lockNow(', 'function checkAutoLock'), /apiCall\('logout'/, 'lockNow logs the session out on the server');
  assert.match(app, /data-act="lockNowBtn"/, 'Settings card keeps Lock now');
  console.log('parent name menu tests passed');
}
{ // v18: spot reward stars
  const fs = await import('node:fs');
  const css0 = fs.readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const E2 = await import('./engine.js');
  const fn = (a, b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));
  // kiosk: kid names with weekly star counts, and Give a star, without hiding tasks
  const foot = app.slice(app.indexOf('<footer class="kiosk-foot">'), app.indexOf('</footer>', app.indexOf('<footer class="kiosk-foot">')));
  assert.ok(foot.includes('showStars ? ' + String.fromCharCode(39) + String.fromCharCode(39) + ' : '), 'footer Give a star only renders when stars are hidden (otherwise it sits beside the stars)');
  assert.match(foot, /esc\(k\.name\)/, 'kiosk still shows kid names');
  // kiosk grant: form first, then the parent picker + PIN, one-shot kioskGrantStar, no parent session
  assert.match(fn('function starGrantSheet(', 'function parentStarsCard'), /kioskStarNext/, 'kiosk grant form goes on to the parent PIN');
  const kp = fn('async function kpSubmit()', 'const res = isReal()');
  assert.match(kp, /purpose === 'star'[\s\S]*apiCall\('kioskGrantStar'/, 'kiosk star uses the one-shot action');
  assert.ok(!/purpose === 'star'[\s\S]*kioskParentLogin/.test(kp.slice(kp.indexOf("purpose === 'star'"), kp.indexOf("purpose === 'approve'"))), 'kiosk star opens no parent session');
  // kid-safe: grant/undo buttons only act on the parent screen; kids get no undo in the ledger
  assert.match(app, /starGrant\(el\) \{ if \(ui\.screen !== 'parent'\) return true;/, 'grant only from the parent screen');
  assert.match(app, /async starUndo\(el\) \{ if \(ui\.screen !== 'parent'\) return true;/, 'undo only from the parent screen');
  assert.match(fn('function starLedgerList(', 'function starHistorySheet'), /parent && !x\.undone \? `<button[^`]*starUndoAsk/, 'undo only in the parent ledger');
  assert.deepEqual([...E2.STAR_PRESETS], ['Being kind to your sister', 'Avoiding a fight', 'Being super helpful'], 'presets');
  // engine: 5 count, 6th is bonus; weekly value $1-$5
  assert.equal(E2.STARS_PAID_PER_WEEK, 5);
  assert.deepEqual(E2.SETTING_LIMITS.starWeekCents, [100, 500], 'weekly star value $1-$5');
  assert.ok(!/chore/i.test(fn('// ---------- v18 spot reward stars', 'const A = {').replace(/kidChores|Chores|chore-list/g, '')), 'star copy never says chores');
  // stars v2: preset + details, kiosk visibility setting
  const form = fn('function starGrantSheet(', 'function parentStarsCard');
  assert.match(form, /name="preset"/, 'grant form keeps the preset separately from details');
  assert.match(form, /Add details \(optional\)/, 'details field is optional extra details');
  assert.ok(!/f\.elements\.reason\.value = el\.dataset\.t/.test(app), 'picking a preset never overwrites typed details');
  assert.match(app, /kioskShowStars: fd\.get\('kioskShowStars'\) === 'on'/, 'Money rules Stars saves Show stars on kiosk');
  assert.match(app, /Show stars on kiosk/, 'toggle label');
  // stars v3: stars strip above "Tasks to earn", no duplicate tiny star count in the footer
  assert.ok(!/star-ic|kioskStars\(k\)\}\s*<\/small>/.test(foot) && !foot.includes('${kioskStars(k)}'), 'footer no longer repeats the tiny star count');
  const strip = fn('function kioskStarsStrip(', '/** Kid Home / Earn: quiet stars card. */');
  assert.match(strip, /b\.kioskShowStars === false[\s\S]*return ''/, 'stars strip hidden when Show stars on kiosk is off');
  assert.match(strip, /class="ks' \+ \(i < filled \? ' on' : ''\)/, 'strip draws filled and unfilled stars');
  assert.match(strip, /ks-extra/, 'strip shows stars beyond the paid cap');
  assert.match(app, /<main class="board kiosk">\$\{kioskStarsStrip\(b\)\}\$\{top\}/, 'stars strip sits above the Tasks to earn heading');
  assert.match(app, /starWeekCap: cap, starUnitCents: unit/, 'Money rules Stars saves paid stars a week and amount per star');
  assert.match(app, /aren’t paid|aren't paid/, 'copy says extra stars are not paid');
  assert.match(foot, /showStars \? '' : '<button class="btn kiosk-star" data-act="kioskStar">/, 'Give a star stays in the footer when stars are hidden');
  assert.match(strip, /class="btn kiosk-star ks-give" data-act="kioskStar"/, 'Give a star sits in the stars section header when stars are shown');
  assert.match(css0, /\.kid-picks,\.kid-picks\.who-grid\{display:flex;flex-wrap:wrap;justify-content:center/, 'odd user tiles are centered');
  assert.match(app, /<polyline class="ins-line"/, 'balance by kid is drawn as one line per kid');
  assert.equal(E2.defaultSettings().kioskShowStars, true, 'kiosk stars shown by default');
  console.log('stars tests passed');
}

{ // v18 nav: find the kiosk, switch between kid and parent, parent menu on sub-screens
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  const fn = (a, b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));
  assert.match(sw, /centsible-v18-(nav|polish|kbd-pin|star-cap|goal-delete|statements|statements2)/);
  const menu = fn('function parentMenuSheet()', 'function rememberSheet()');
  assert.match(menu, /data-act="parentOpenKiosk"[\s\S]*<b>Open Family Kiosk<\/b><small>Lock parent view and open the family board\.<\/small>/, 'Open Family Kiosk with subtitle');
  assert.match(menu, /data-act="parentHandKid"[\s\S]*Hand to a kid/, 'Hand to a kid stays');
  assert.match(menu, /data-act="parentLock"[\s\S]*<b>Lock<\/b>/, 'Lock stays');
  assert.match(menu, /rememberNow/, 'Remember this device stays');
  assert.match(menu, /signOutDeviceAsk/, 'Sign out of this device stays');
  const lock = fn('  parentLock() {', '  parentOpenKiosk() {');
  assert.match(lock, /lockNow\(''\)/, 'Lock ends the parent session on the server and clears it on the device');
  assert.doesNotMatch(lock, /parentCode/, 'Lock always lands on Who is using Centsible, even when remembered');
  const open = fn('  parentOpenKiosk() {', '  kidParentLogin() {');
  assert.match(open, /sess\.role === 'parent'\) lockNow\(''\)/, 'Open Family Kiosk ends the parent session like Lock');
  assert.match(open, /A\.openBoard\(\)/, 'Open Family Kiosk lands on the kiosk board');
  assert.match(fn('  openBoard() {', '  closeBoard()'), /if \(sess\) \{ const t = sess\.token; apiCall\('logout'/, 'openBoard leaves no session behind');
  const pshell = fn('function parentShell(', 'function parentOverview');
  assert.equal((pshell.match(/\$\{menuMini\}/g) || []).length, 4, 'compact menu on Settings, Earn/Task history, kid admin, kid preview');
  assert.match(pshell, /parent-menu-mini" data-act="parentMenu"[\s\S]*aria-label="Open parent menu to lock, switch, or open kiosk"/);
  assert.match(css, /\.parent-menu-mini/);
  const kid = fn('function kidShell(', 'function kidHome');
  assert.match(kid, /class="who-btn" data-act="switchUser"/, 'kid name still opens the switcher');
  assert.match(kid, /kid-switch" data-act="switchUser"[\s\S]*Switch<\/button><button class="pill icon-btn" data-act="kidSettings"/, 'Switch pill next to Settings');
  assert.match(kid, /board \? '<button class="pill switch-user" data-act="home">Done<\/button>'/, 'Done stays when opened from the kiosk');
  const sws = fn('function switchUserSheet()', '/** v18: tapping the parent');
  assert.match(sws, /whoGrid\(true, false\)/, 'switcher lists kids');
  assert.match(sws, /fromKid \? `<div class="set-list sw-exits">[\s\S]*kidParentLogin[\s\S]*Parent login[\s\S]*kidOpenKiosk[\s\S]*Family Kiosk/, 'kid switcher offers Parent login and Family Kiosk');
  assert.match(sws, /: '';/, 'Hand to a kid from the parent view stays kid-only');
  const kk = fn('  kidOpenKiosk() {', '  pickWho(el) {');
  assert.match(kk, /A\.openBoard\(\)/, 'kid Family Kiosk opens the board and ends the kid session via openBoard');
  assert.match(fn('  openBoard() {', '  closeBoard()'), /sess = null; setJSON\(SESSION_KEY, null\)/, 'opening the kiosk clears the saved session');
  console.log('navigation tests passed');
}

{ // v18 keyboard PIN entry: physical keyboard works on the PIN screens and on the kiosk parent PIN sheet
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  assert.match(sw, /centsible-v18-(kbd-pin|star-cap|goal-delete|statements|statements2)/);
  const h = app.slice(app.lastIndexOf("document.addEventListener('keydown', e => { if (ui.tour)"));
  const body = h.slice(0, h.indexOf('\n});') + 4);
  assert.match(body, /typing\(e\.target\) \|\| typing\(document\.activeElement\)\) return/, 'never hijacks typing in an input/textarea/select');
  assert.match(body, /INPUT\|TEXTAREA\|SELECT/);
  assert.match(body, /e\.metaKey \|\| e\.ctrlKey \|\| e\.altKey\) return/);
  assert.match(body, /ui\.kp && ui\.kp\.stage === 'pin'[^\n]*\.kp \.keypad/, 'kiosk parent PIN sheet (Give a star etc.) takes keyboard digits');
  assert.match(body, /A\.kpKey\(\{ dataset: \{ v: digit \} \}\)/, 'sheet digits go through the same kpKey handler as taps');
  assert.match(body, /A\.kpKey\(\{ dataset: \{ v: 'back' \} \}\)/, 'sheet Backspace');
  assert.match(body, /A\.kpKey\(\{ dataset: \{ v: 'ok' \} \}\)/, 'sheet Enter submits when OK is shown');
  assert.match(body, /if \(sheetOpen\) return/, 'other open sheets are left alone');
  assert.match(body, /ui\.screen !== 'pin' && ui\.screen !== 'parentCode'\) return/, 'kid PIN and parent login PIN screens');
  assert.match(body, /pinEntry\(digit\)/); assert.match(body, /pinEntry\('back'\)/); assert.match(body, /pinEntry\('ok'\)/);
  assert.match(body, /e\.key === 'Escape'[^\n]*closeSheet\(\)/, 'Escape closes the kiosk PIN sheet');
  assert.ok((body.match(/e\.preventDefault\(\)/g) || []).length >= 6, 'keys are preventDefault-ed so a focused keypad button does not double-fire');
  console.log('keyboard PIN tests passed');
}

{ // v18 goal delete: "Delete this goal" is visible at the top of the edit sheet (kid and parent use the same sheet); confirm + toast say the money stays in Save
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  assert.match(sw, /centsible-v18-(goal-delete|statements|statements2)/);
  const start = app.indexOf('function goalSheet(g) {');
  const gs = app.slice(start, app.indexOf('gpPreview(f);', start));
  const del = gs.indexOf('data-act="delGoalAsk"'), pics = gs.indexOf('Pick a picture');
  assert.ok(del > 0 && del < pics, 'Delete this goal sits above the picture picker, so it shows without scrolling');
  assert.equal((app.match(/data-act="delGoalAsk"/g) || []).length, 1, 'one delete entry in the edit sheet');
  assert.match(gs, /Delete this goal/); assert.doesNotMatch(app, /Remove this goal/);
  assert.match(gs, /\$\{editing \? `<div class="gp-del-row">/, 'only when editing an existing goal');
  assert.match(app, /goalList\(k, \{ manage: true, who: 'parent' \}\)/, "parent's kid page lists goals with edit (and so delete)");
  assert.match(app, /<b>Delete \$\{esc\(g\.name\)\}\?<\/b>/);
  assert.match(app, /Your money stays in Save\. Only the goal goes away\./);
  assert.match(app, />Delete goal<\/button><button class="btn" data-act="closeSheet">Keep it<\/button>/);
  assert.match(app, /toast\('Goal deleted\. Your money is still in Save\.'\)/);
  // deleting a goal never moves money: Save balance and history unchanged, the next goal moves up the waterfall
  const s = E.newState(E.fromYMD(2026, 12, 10));
  E.deposit(s, { kid: 'amelia', bucket: 'save', type: 'gift', cents: 17344, by: 'Test' });
  const g1 = E.addGoal(s, { kid: 'amelia', name: 'Switch game', cents: 25000 }), g2 = E.addGoal(s, { kid: 'amelia', name: 'Art kit', cents: 3500 });
  const before = E.balance(s, 'amelia', 'save'), txs = s.txs.length;
  E.removeGoal(s, g1.id);
  assert.equal(E.balance(s, 'amelia', 'save'), before, 'Save balance unchanged by deleting a goal');
  assert.equal(s.txs.length, txs, 'no ledger entry from deleting a goal');
  assert.deepEqual(E.goalPlan(s, 'amelia').map(r => [r.goal.name, r.rank, r.funded]), [['Art kit', 1, 3500]]);
  E.removeGoal(s, g2.id);
  assert.equal(E.balance(s, 'amelia', 'save'), before); assert.equal(E.goalsFor(s, 'amelia').length, 0);
  console.log('goal delete tests passed');
}

{ // v18 monthly statements: summary breakdown math, zero-row hiding, v3 in-app statement + month picker, Parent Settings toggle + Send preview
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  assert.match(sw, /centsible-v18-statements2/);
  const s = E.newState(E.fromYMD(2026, 11, 20));
  s.settings.choresOn = true;
  E.deposit(s, { kid: 'cora', bucket: 'save', type: 'gift', cents: 10000, note: 'Init', by: 'Sergio' });
  s.today = E.fromYMD(2026, 12, 1);
  E.addTx(s, { kid: 'cora', bucket: 'save', cat: 'interest', type: 'interest', cents: 500, label: 'Super interest', emoji: '⭐', by: 'Bank' });
  s.today = E.fromYMD(2026, 12, 6);
  E.addTx(s, { kid: 'cora', bucket: 'save', cat: 'deposit', type: 'allowance', cents: 600, label: 'Weekly allowance', emoji: '💵', by: 'Bank' });
  E.addTx(s, { kid: 'cora', bucket: 'spend', cat: 'deposit', type: 'allowance', cents: 400, label: 'Weekly allowance', emoji: '💵', by: 'Bank' });
  E.deposit(s, { kid: 'cora', bucket: 'spend', type: 'chores', cents: 200, note: 'Dishes', by: 'Ashley' });
  for (let i = 0; i < 6; i++) E.grantStar(s, { kid: 'cora', reason: 'Kind ' + i, by: 'Sergio' });
  s.today = E.fromYMD(2026, 12, 14);
  E.settleStars(s, false);
  const st = E.statement(s, 'cora', '2026-12');
  assert.equal(st.summary.opening, 10000);
  assert.equal(st.summary.allowance, 1000);
  assert.equal(st.summary.allowanceSave, 600);
  assert.equal(st.summary.allowanceSpend, 400);
  assert.equal(st.summary.tasksCents, 200);
  assert.equal(st.summary.tasksCount, 1);
  assert.equal(st.summary.starsTotal, 6);
  assert.equal(st.summary.starsPaid, 5);
  assert.equal(st.summary.starsBonus, 1);
  assert.equal(st.summary.starsCents, 500);
  assert.equal(st.summary.interest, 500);
  assert.equal(st.summary.opening + st.summary.totalIn - st.summary.totalOut, st.summary.closing);
  assert.equal(E.defaultSettings().statementEmailsOn, true);
  E.updateSettings(s, { statementEmailsOn: false });
  assert.equal(s.settings.statementEmailsOn, false);
  assert.match(app, /data-act="toggleStatementEmails"/, 'Parent Settings has statement email toggle');
  assert.match(app, /data-act="sendStatementPreview"/, 'Parent Settings has Send preview button');
  assert.match(app, /data-act="pickStmtMonth"/, 'In-app statement has month picker');
  assert.match(app, /Interest earned! ✨/, 'In-app statement uses v3 visual style');
  assert.doesNotMatch(app, /free money/i, 'In-app statement never says Free money');
  const stmtSection = app.slice(app.indexOf('function viewStatement('), app.indexOf('// ---------- parent insights'));
  assert.doesNotMatch(stmtSection, /chore/i, 'Statement UI never says chores');
  console.log('v18 monthly statements tests passed');
}
