import * as E from './engine.js';
import assert from 'node:assert/strict';
const today = E.fromYMD(2026, 12, 4);
const s = E.seed(today);
assert.equal(s.today, today);
for (const kid of s.kidOrder) {
  for (const key of E.statementMonths(s, kid)) {
    const st = E.statement(s, kid, key);
    for (const b of ['spend', 'save']) { const r = st[b]; assert.equal(r.opening + r.deposits + r.spending + r.interest + r.moved, r.closing); }
  }
  const last = E.statementMonths(s, kid)[0]; const st = E.statement(s, kid, last);
  assert.equal(st.spend.closing, E.balance(s, kid, 'spend')); assert.equal(st.save.closing, E.balance(s, kid, 'save'));
  assert(E.balance(s, kid, 'spend') >= 0 && E.balance(s, kid, 'save') >= 0);
  console.log(kid, 'spend', E.fmt(E.balance(s, kid, 'spend')), 'save', E.fmt(E.balance(s, kid, 'save')), 'interest', E.fmt(E.interestEarned(s, kid)), 'moves', s.moves.filter(m=>m.kid===kid).map(m=>m.status+':'+E.moveDaysLeft(s,m)).join(','));
}
// interest math
assert.equal(E.roundDiv(10000 * 1000, 120000), 83); // $100 @10% APR => 0.8333 -> $0.83
assert.equal(E.spendInterestFor(s, 10000), 83);
assert.equal(E.parseCents('12.5'), 1250); assert.equal(E.parseCents('$0.07'), 7); assert.equal(E.parseCents('1.234'), null); assert.equal(E.parseCents('abc'), null);
assert.equal(E.parseBps('0.8'), 80); assert.equal(E.fmtPct(500), '5%'); assert.equal(E.fmtPct(83), '0.83%');
// fast-forward month posts interest on the 1st exactly once
const t = structuredClone(s); const before = E.balance(t, 'cora', 'save'); const ev = E.advanceMonth(t);
assert.equal(ev.filter(e => e.kind === 'interest' && e.kid === 'cora' && e.bucket === 'save').length, 1);
assert(E.balance(t, 'cora', 'save') > before);
// teaser ends at threshold
const u = E.newState(E.fromYMD(2026, 1, 31)); E.deposit(u, { kid: 'cora', bucket: 'save', type: 'gift', cents: 1000000, by: 'Sergio' });
let e = E.advanceDays(u, 1); // Feb 1
assert(e.some(x => x.kind === 'teaserEnded')); assert.equal(E.saveRateBps(u, 'cora'), 100);
assert.equal(E.interestEarned(u, 'cora', 'save'), 50000);
// cooling off
const w = E.newState(E.fromYMD(2026, 3, 1)); E.deposit(w, { kid: 'cora', bucket: 'save', type: 'gift', cents: 2000, by: 'Ashley' });
const m = E.requestMove(w, { kid: 'cora', cents: 1500 }); assert.throws(() => E.requestMove(w, { kid: 'cora', cents: 600 }));
E.advanceDays(w, 13); assert.throws(() => E.confirmMove(w, m.id)); E.advanceDays(w, 1); E.confirmMove(w, m.id);
assert.equal(E.balance(w, 'cora', 'spend'), 1500 + 2 * 500);
console.log('all engine tests passed');
