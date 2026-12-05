# Centsible Kids — family bank (PWA)

A clickable **prototype** of a parent-run kids' bank. Pretend money only — it is a ledger, no real bank, no real accounts.
Static HTML/CSS/JS (no backend). Demo data is stored in your browser's localStorage.

**Demo logins:** Cora PIN `1111` · Amelia PIN `2222` · Parent passcode `0000` (then pick Sergio or Ashley).

Use the **🧪 Demo** button (top right) to fast-forward 1 week / 1 month or reset the demo.

Rules modelled: $10/week allowance split by each kid · Spend earns 10% APR (paid monthly on the 1st, ÷12) · Save earns a 5%/month bonus until a kid has earned $500 in Save interest, then 1%/month (all editable) · Save→Spend takes 14 days, then the kid confirms or cancels · Spend→Save is instant · Taking cash out of Spend is a withdrawal (instant, a parent hands over the cash) · monthly statements · money is kept in integer cents.

`engine.js` = pure ledger logic (run `node test.mjs`). `app.js` = UI. Add to Home Screen on iPad/iPhone to install.
Round 2 also includes a Grow tab (charts and 3/6/12-month projections), Light/Dark/Auto theme, sister payments, surprise gift envelopes, a Give envelope with example charity cards, and a parent charity match (default 1x; match comes from the parent, only on the kid's own money).

## Real mode (Google Sheets backend)

The same site has two modes, picked once per device:

- **Try the demo**: pretend money that lives only in this browser (unchanged).
- **Set up this device**: our real family bank. It needs the bank address (the Apps Script web app URL) and the family code. Both are stored only in this device's localStorage.

How the backend works:

- `backend/Code.gs` is a Google Apps Script web app bound to a private Google Sheet. The Sheet is the ledger: Kids, Parents, Settings, Transactions (append-only, integer cents), Requests, Goals, Envelopes, Charities, Statements and AuditLog.
- Balances are always derived from Transactions. The server enforces every rule:
  - rates
  - the 14-day wait
  - parent approvals
  - gift envelopes hidden from the recipient
  - give/match
  - sibling transfers
  - no negative balances
- Auth works like this:
  - A long family code is checked against a salted hash.
  - Kid PINs and parent passcodes (6+ digits) are salted hashes in the Sheet.
  - A successful login gets a short-lived session token.
  - 5 wrong tries lock that person out for 15–30 minutes.
- The browser POSTs JSON as `text/plain`, so there is no CORS preflight.
- Time-driven triggers run one idempotent `tick()`:
  - the weekly allowance (Sunday 8am Pacific by default)
  - monthly interest on the 1st, about 12:05am
  - monthly statement snapshots
- No secrets are in this repo.
