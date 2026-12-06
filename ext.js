// Centsible Kids: owner admin page + in-app feedback. Self-contained so app.js only needs a few hook lines.
// app.js calls installExt(ctx) once; it adds actions (data-act) and forms (data-form) and returns small view helpers.
const TZ = 'America/Los_Angeles';
const CSS = `
.fb-kinds{display:flex;gap:8px;margin:6px 0 10px}.fb-kinds .chip-btn{flex:1;text-align:center}.fb-kinds .chip-btn.on{background:var(--pink);color:#fff}
.fb-msg{width:100%;min-height:120px;resize:vertical;border:2px solid var(--line);border-radius:14px;padding:10px 12px;font:inherit;background:var(--input-bg,var(--card));color:var(--ink)}
.fb-shot{display:flex;align-items:center;gap:10px;margin:10px 0}.fb-shot img{width:64px;height:64px;object-fit:cover;border-radius:10px;border:2px solid var(--line)}
.fb-file{display:none}.fb-auto{font-size:.78rem;color:var(--muted);margin:8px 0}
.adm{padding:0 14px calc(36px + env(safe-area-inset-bottom))}.adm .h2{margin:1.1rem 2px .4rem}
.adm-top{display:flex;align-items:center;gap:10px;padding:2px 46px 8px 0}.adm-top b{flex:1;font-size:1.2rem}
.adm-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.adm-tile{background:var(--card);border-radius:16px;padding:10px 6px;text-align:center;box-shadow:var(--sh)}.adm-tile b{display:block;font-size:1.6rem;letter-spacing:-.02em;color:var(--pink-d)}.adm-tile small{color:var(--muted);font-size:.72rem}
.adm-chart{width:100%;height:auto;display:block}.adm-chart .ax{fill:var(--muted);font-size:9px}.adm-leg{display:flex;gap:12px;font-size:.75rem;color:var(--muted);margin-top:4px}.adm-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}
.adm-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}.adm-table{width:100%;border-collapse:collapse;font-size:.85rem}.adm-table th{text-align:left;color:var(--muted);font-weight:700;font-size:.72rem;padding:4px 6px;border-bottom:2px solid var(--line);white-space:nowrap}.adm-table td:nth-child(2){white-space:nowrap}.adm-table td{padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}.adm-table small{color:var(--muted);display:block}
.adm-tag{display:inline-block;background:var(--save-l);color:var(--save);border-radius:99px;padding:1px 8px;font-size:.7rem;font-weight:800;margin:0 4px 2px 0}
.adm-ev{list-style:none;margin:0;padding:0}.adm-ev li{display:flex;gap:8px;padding:7px 0;border-bottom:1px solid var(--line);font-size:.85rem}.adm-ev .ic{flex:none;width:22px;text-align:center}.adm-ev small{color:var(--muted);display:block}
.adm-fb{background:var(--card);border-radius:16px;padding:12px;margin:8px 0;box-shadow:var(--sh)}.adm-fb p{margin:6px 0;white-space:pre-wrap;word-break:break-word}.adm-fb .meta{color:var(--muted);font-size:.78rem}
.adm-kind{display:inline-block;border-radius:99px;padding:2px 10px;font-size:.72rem;font-weight:800;background:var(--chip-bg);color:var(--chip-ink)}.adm-kind.Bug{background:var(--danger-bg,#fbe4e0);color:var(--bad)}.adm-kind.Idea{background:var(--save-l);color:var(--save)}
.adm-st{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.adm-st .chip-btn{padding:6px 12px;font-size:.82rem}.adm-st .chip-btn.on{background:var(--pink);color:#fff}
.adm-fb img.shot{max-width:100%;border-radius:10px;border:2px solid var(--line);margin-top:8px}
.adm-filter{display:flex;gap:6px;margin:4px 0}.adm-filter .chip-btn.on{background:var(--pink);color:#fff}
.adm-det summary{cursor:pointer;color:var(--muted);font-size:.78rem}
@media(min-width:700px){.adm{padding:0 22px 40px}.adm-tile b{font-size:2rem}.adm-table{font-size:.92rem}}
`;
const when = iso => { if (!iso) return '–'; try { return new Date(iso).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return String(iso); } };
const ago = iso => { if (!iso) return 'never'; const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); if (m < 2) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 36) return h + ' h ago'; const d = Math.round(h / 24); return d + ' days ago'; };
const dayShort = ymd => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }); };

export function installExt(ctx) {
  const { A, forms, api, ui, esc, toast, sheet, closeSheet, render, getSess, isReal, handleErr, APP_VERSION } = ctx;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const adm = { admin: undefined, tok: null, data: null, fb: null, loading: false, err: '', filter: 'open', shots: {}, hashDone: false, nf: false };
  const sess = () => getSess();
  const tokKey = () => (sess() && sess().token) || null;
  let fbKind = 'Bug', fbShot = '';

  // ---------- admin visibility (server answers 404 to everyone else) ----------
  function checkAdmin() {
    const t = tokKey(); if (!t || !isReal() || sess().role !== 'parent') return;
    if (adm.tok === t && adm.admin !== undefined) return;
    if (adm.tok === t) return; adm.tok = t; adm.admin = undefined;
    api('adminMe').then(() => { adm.admin = true; }, () => { adm.admin = false; }).then(() => { if (adm.admin && ui.screen === 'parent' && ui.ptab === 'settings') render(); });
  }
  function settingsCard() {
    if (!isReal()) return '';
    checkAdmin();
    return `<section class="card" data-fb-card><div class="card-h"><b>Help us improve</b></div>
      <p class="muted">Found a bug, or have an idea? Tell us. It goes straight to the people building Centsible Kids.</p>
      <button class="btn wide" data-act="fbOpen">💬 Report a bug / Send feedback</button>
      ${adm.admin ? '<button class="btn wide" data-act="adminOpen">🛠️ Admin</button>' : ''}</section>`;
  }
  // Kid settings: a parent session gets the real form; a kid just sees how to tell a grown-up (kids never send feedback themselves).
  const kidRow = () => {
    if (!isReal() || !sess()) return '';
    const parent = sess().role === 'parent';
    return `<button type="button" class="set-row" data-act="${parent ? 'fbOpen' : 'fbKidInfo'}"><span class="set-ic" aria-hidden="true">${parent ? '💬' : '🐞'}</span><b>${parent ? 'Report a bug / Send feedback' : 'Something broken? Tell a grown-up'}</b><span class="chev" aria-hidden="true">›</span></button>`;
  };

  // ---------- feedback sheet ----------
  async function swVersion() { try { const ks = await caches.keys(); return ks.filter(k => /^centsible-|^piggy-/.test(k)).sort().pop() || 'none'; } catch (e) { return 'n/a'; } }
  function routeNow() { return ui.screen + (ui.screen === 'kid' ? '/' + ui.tab : ui.screen === 'parent' ? '/' + (ui.ptab || 'overview') + (ui.pKid ? '/kid' : '') : ''); }
  function fbSheet() {
    fbKind = 'Bug'; fbShot = '';
    sheet(`<div class="sheet-h"><b>💬 Report a bug / Send feedback</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div>
      <form data-form="feedback" class="form" id="fb-form">
        <label>What is it?</label>
        <div class="fb-kinds" role="radiogroup" aria-label="Type">${['Bug', 'Idea', 'Other'].map(k => `<button type="button" class="chip-btn${k === 'Bug' ? ' on' : ''}" data-act="fbKind" data-v="${k}" role="radio" aria-checked="${k === 'Bug'}">${k === 'Bug' ? '🐞 Bug' : k === 'Idea' ? '💡 Idea' : '💬 Other'}</button>`).join('')}</div>
        <label for="fb-message">Tell us what happened</label>
        <textarea id="fb-message" name="message" class="fb-msg" maxlength="4000" placeholder="What were you doing? What did you expect?" required></textarea>
        <div class="fb-shot" id="fb-shot"><button type="button" class="btn small" data-act="fbPick">📎 Add a screenshot</button><span class="muted" id="fb-shot-note">Optional</span></div>
        <input type="file" class="fb-file" id="fb-file" accept="image/*" data-fb-file>
        <p class="fb-auto">We attach the app version, your device, the screen you are on, and your family ID so we can find the problem. No money details.</p>
        <p class="form-err" role="alert"></p>
        <button class="btn primary wide" type="submit">Send</button>
      </form>`);
  }
  async function compress(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That picture would not open. Try another.')); i.src = url; });
      let max = 1280, q = 0.7, out = '';
      for (let n = 0; n < 5; n++) {
        const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', q);
        if (out.length < 420000) break; max = Math.round(max * 0.75); q = Math.max(0.45, q - 0.08);
      }
      if (out.length > 600000) throw new Error('That picture is too big. Try a smaller one.');
      return out;
    } finally { URL.revokeObjectURL(url); }
  }
  document.addEventListener('change', e => {
    const el = e.target; if (!(el && el.matches && el.matches('input[data-fb-file]'))) return;
    const f = el.files && el.files[0]; if (!f) return;
    const note = document.getElementById('fb-shot-note'); if (note) note.textContent = 'Preparing…';
    compress(f).then(d => { fbShot = d; paintShot(); }, err => { fbShot = ''; paintShot(); toast(err.message, true); });
    el.value = '';
  });
  function paintShot() {
    const box = document.getElementById('fb-shot'); if (!box) return;
    box.innerHTML = fbShot
      ? `<img src="${fbShot}" alt="Your screenshot"><div><button type="button" class="btn small" data-act="fbShotClear">Remove</button><div class="muted">Screenshot added (${Math.round(fbShot.length * 0.75 / 1024)} KB)</div></div>`
      : '<button type="button" class="btn small" data-act="fbPick">📎 Add a screenshot</button><span class="muted" id="fb-shot-note">Optional</span>';
  }
  A.fbKidInfo = () => { sheet(`<div class="sheet-h"><b>🐞 Something broken?</b><button class="x" data-act="closeSheet" aria-label="Close">×</button></div><p>Thanks for telling us! Ask a grown-up to open <b>Settings</b> and tap <b>Report a bug / Send feedback</b>. They can add a screenshot too.</p><button class="btn primary wide" data-act="closeSheet">OK</button>`); return true; };
  A.fbOpen = () => { fbSheet(); return true; };
  A.fbKind = el => { fbKind = el.dataset.v; el.parentNode.querySelectorAll('.chip-btn').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); return true; };
  A.fbPick = () => { const f = document.getElementById('fb-file'); if (f) f.click(); return true; };
  A.fbShotClear = () => { fbShot = ''; paintShot(); return true; };
  forms.feedback = async fd => {
    const message = String(fd.get('message') || '').trim();
    if (message.length < 3) throw new Error('Tell us a little more first.');
    const sw = await swVersion();
    await api('sendFeedback', { args: { kind: fbKind, message, screenshot: fbShot || undefined, route: routeNow(), appVersion: String(APP_VERSION), swVersion: sw, ua: navigator.userAgent.slice(0, 300) } });
    fbShot = ''; closeSheet(); toast('Thank you! We got your note.');
  };

  // ---------- admin page ----------
  const EV = { new_family: ['🏠', 'New family'], parent_joined: ['👋', 'Parent joined'], feedback: ['💬', 'Feedback'], error: ['⚠️', 'Error'] };
  function chart(series) {
    const W = 320, H = 120, pl = 22, pb = 16, pt = 8, n = series.length || 1, bw = (W - pl) / n;
    const tot = series.map(d => d.families + Math.max(0, d.parents - d.families));
    const max = Math.max(4, ...tot), ch = H - pb - pt;
    const bars = series.map((d, i) => {
      const f = d.families, j = Math.max(0, d.parents - d.families), x = pl + i * bw + 1, w = Math.max(2, bw - 2);
      const hf = f / max * ch, hj = j / max * ch;
      return `<rect x="${x.toFixed(1)}" y="${(H - pb - hf).toFixed(1)}" width="${w.toFixed(1)}" height="${hf.toFixed(1)}" rx="1.5" fill="var(--pink)"><title>${esc(dayShort(d.day))}: ${f} new ${f === 1 ? 'family' : 'families'}</title></rect>`
        + `<rect x="${x.toFixed(1)}" y="${(H - pb - hf - hj).toFixed(1)}" width="${w.toFixed(1)}" height="${hj.toFixed(1)}" rx="1.5" fill="#e8b95a"><title>${esc(dayShort(d.day))}: ${j} joined</title></rect>`;
    }).join('');
    const grid = [0, Math.ceil(max / 2), max].map(v => { const y = H - pb - v / max * ch; return `<line x1="${pl}" x2="${W}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--line)" stroke-width="1"/><text class="ax" x="${pl - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end">${v}</text>`; }).join('');
    const lab = [0, Math.floor(n / 2), n - 1].map((i, k) => series[i] ? `<text class="ax" x="${(pl + i * bw + (k === 0 ? 0 : k === 2 ? bw : bw / 2)).toFixed(1)}" y="${H - 3}" text-anchor="${k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}">${esc(dayShort(series[i].day))}</text>` : '').join('');
    return `<svg class="adm-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily sign-ups, last 30 days">${grid}${bars}${lab}</svg><div class="adm-leg"><span><i style="background:var(--pink)"></i>New families</span><span><i style="background:#e8b95a"></i>Parents who joined</span></div>`;
  }
  function famRows(fams) {
    if (!fams.length) return '<p class="muted">No families yet.</p>';
    return `<div class="adm-scroll"><table class="adm-table"><thead><tr><th>Family</th><th>👪</th><th>Last active</th><th>Features on</th></tr></thead><tbody>${fams.map(f => `<tr><td><b>${esc(f.name)}</b><small>Created ${esc(when(f.createdAt))}</small></td><td>${f.parents}P · ${f.kids}K</td><td>${esc(ago(f.lastActivity))}<small>${esc(when(f.lastActivity))}</small></td><td>${f.features.length ? f.features.map(x => `<span class="adm-tag">${esc(x)}</span>`).join('') : '<small>none</small>'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function fbCards() {
    const all = (adm.fb || []);
    const items = all.filter(x => adm.filter === 'all' ? true : adm.filter === 'open' ? x.status !== 'done' : x.status === adm.filter);
    const cnt = k => all.filter(x => k === 'all' ? true : k === 'open' ? x.status !== 'done' : x.status === k).length;
    const flt = `<div class="adm-filter" role="tablist">${[['open', 'Open'], ['new', 'New'], ['seen', 'Seen'], ['done', 'Done'], ['all', 'All']].map(([k, l]) => `<button type="button" class="chip-btn${adm.filter === k ? ' on' : ''}" data-act="admFilter" data-v="${k}">${l} ${cnt(k)}</button>`).join('')}</div>`;
    if (!items.length) return flt + '<p class="muted">Nothing here yet.</p>';
    return flt + items.map(x => `<article class="adm-fb" data-fb="${x.id}"><div><span class="adm-kind ${esc(x.kind)}">${esc(x.kind)}</span> <span class="meta">#${x.id} · ${esc(when(x.at))} · ${esc(x.family)} · ${esc(x.parent)}${x.email ? ' · ' + esc(x.email) : ''}</span></div>
      <p>${esc(x.message)}</p>
      ${x.hasShot ? (adm.shots[x.id] ? `<img class="shot" src="${adm.shots[x.id]}" alt="Screenshot from the report">` : `<button class="btn small" data-act="admShot" data-id="${x.id}">🖼️ View screenshot</button>`) : ''}
      <details class="adm-det"><summary>Details</summary><div class="meta">Screen: ${esc(x.route || '–')}<br>App v${esc(x.appVersion || '?')} · ${esc(x.swVersion || '?')}<br>Device: ${esc(x.ua || '–')}<br>Family id: ${esc(x.familyId || '–')}</div></details>
      <div class="adm-st" role="group" aria-label="Status">${['new', 'seen', 'done'].map(s => `<button type="button" class="chip-btn${x.status === s ? ' on' : ''}" data-act="admStatus" data-id="${x.id}" data-v="${s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div></article>`).join('');
  }
  async function loadAdmin() {
    if (adm.loading) return; adm.loading = true; adm.err = '';
    try {
      const [o, f] = await Promise.all([api('adminOverview'), api('adminFeedback')]);
      adm.data = o; adm.fb = f.items; adm.admin = true;
    } catch (e) {
      if (e.code === 'not_found') { adm.admin = false; adm.nf = true; } else adm.err = e.message || 'Could not load.';
    } finally { adm.loading = false; if (ui.screen === 'admin') render(); }
  }
  function adminView() {
    const top = '<div class="adm-top"><button class="pill" data-act="adminBack">‹ Settings</button><b>Admin</b><button class="pill" data-act="adminRefresh" aria-label="Refresh">⟳</button></div>';
    if (adm.nf) return `<div class="shell parent adm">${top}<section class="card"><h3>Page not found</h3><p class="muted">There is nothing here.</p></section></div>`;
    if (!adm.data) { if (!adm.loading && !adm.err) loadAdmin(); return `<div class="shell parent adm">${top}<p class="muted">${adm.err ? esc(adm.err) : 'Loading…'}</p></div>`; }
    const t = adm.data.totals;
    return `<div class="shell parent adm" data-admin-page>${top}
      <div class="adm-tiles"><div class="adm-tile"><b>${t.families}</b><small>Families</small></div><div class="adm-tile"><b>${t.parents}</b><small>Parents</small></div><div class="adm-tile"><b>${t.kids}</b><small>Kids</small></div><div class="adm-tile"><b>${t.active7}</b><small>Active 7 days</small></div></div>
      <h2 class="h2">Sign-ups, last 30 days</h2><section class="card">${chart(adm.data.signups)}</section>
      <h2 class="h2">Families</h2><section class="card">${famRows(adm.data.families)}</section>
      <h2 class="h2">Recent activity</h2><section class="card">${adm.data.events.length ? `<ul class="adm-ev">${adm.data.events.map(e => { const m = EV[e.kind] || ['•', e.kind]; return `<li><span class="ic">${m[0]}</span><div><b>${esc(m[1])}</b>${e.family ? ' · ' + esc(e.family) : ''}${e.detail ? ' · ' + esc(e.detail) : ''}<small>${esc(when(e.at))}</small></div></li>`; }).join('')}</ul>` : '<p class="muted">Nothing yet.</p>'}</section>
      <h2 class="h2">Feedback${t.feedbackNew ? ` <span class="adm-tag">${t.feedbackNew} new</span>` : ''}</h2>${fbCards()}
      <p class="fine">Counts and metadata only. No balances or ledger detail.</p></div>`;
  }
  A.adminOpen = () => { ui.screen = 'admin'; adm.data = null; adm.err = ''; scrollTo(0, 0); };
  A.adminBack = () => { ui.screen = 'parent'; ui.ptab = 'settings'; scrollTo(0, 0); if (location.hash === '#admin') history.replaceState(null, '', location.pathname + location.search); };
  A.adminRefresh = () => { adm.data = null; adm.err = ''; adm.shots = {}; };
  A.admFilter = el => { adm.filter = el.dataset.v; };
  A.admShot = async el => { try { adm.shots[el.dataset.id] = (await api('adminFeedbackShot', { args: { id: +el.dataset.id } })).image; } catch (e) { toast(e.message, true); } };
  A.admStatus = async el => {
    const id = +el.dataset.id, s = el.dataset.v;
    await api('adminFeedbackSet', { args: { id, status: s } });
    const it = (adm.fb || []).find(x => x.id === id); if (it) { const was = it.status; it.status = s; if (adm.data) adm.data.totals.feedbackNew = Math.max(0, adm.data.totals.feedbackNew + (s === 'new' ? 1 : 0) - (was === 'new' ? 1 : 0)); }
  };
  // Opening /#admin: only after sign-in, only for parents. Non-admins just see "Page not found".
  function onState() {
    checkAdmin();
    if (location.hash === '#admin' && !adm.hashDone && sess() && sess().role === 'parent' && isReal()) { adm.hashDone = true; ui.screen = 'admin'; adm.data = null; adm.nf = false; }
  }
  return { settingsCard, kidRow, adminView, onState };
}
