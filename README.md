# Piggy Bank 🐷 — family piggy-bank prototype

A clickable **prototype** of a parent-run kids' bank. Pretend money only — it is a ledger, no real bank, no real accounts.
Static HTML/CSS/JS (no backend). Demo data is stored in your browser's localStorage.

**Demo logins:** Cora PIN `1111` · Amelia PIN `2222` · Grown-ups passcode `0000` (then pick Sergio or Ashley).

Use the **🧪 Demo** button (top right) to fast-forward 1 week / 1 month or reset the demo.

Rules modelled: $10/week allowance split by each kid · Spend earns 10% APR (paid monthly on the 1st, ÷12) · Save earns a 5%/month bonus until a kid has earned $500 in Save interest, then 1%/month (all editable) · Save→Spend takes 14 days, then the kid confirms or cancels · Spend→Save is instant · Spend requests need a parent · monthly statements · money is kept in integer cents.

`engine.js` = pure ledger logic (run `node test.mjs`). `app.js` = UI. Add to Home Screen on iPad/iPhone to install.
Round 2 also includes a Grow tab (charts and 3/6/12-month projections), Light/Dark/Auto theme, sister payments, surprise gift envelopes, a Give envelope with example charity cards, and a parent charity match (default 1x; match comes from the parent, only on the kid's own money).
