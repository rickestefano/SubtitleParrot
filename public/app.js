(() => {
  'use strict';
  const I = window.__I18N || {}, LANGS = window.__LANGS || [], PRESET = window.__PRESET || {}, CFG = window.__CFG || {};
  const $ = (id) => document.getElementById(id);
  const tt = (k, v = {}) => String(I[k] || k).replace(/\{(\w+)\}/g, (_, x) => (v[x] ?? ''));

  // ---------- analytics (no-op unless the GA4 snippet defined gtag) ----------
  const track = (name, params) => { if (typeof gtag === 'function') gtag('event', name, params); };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-ga-event], a');
    if (!t) return;
    if (t.getAttribute('data-ga-event') === 'click_pricing') return track('click_pricing');
    const href = t.getAttribute('href') || '';
    if (/#pricing$/.test(href) || /(?:^|\/)pricing\/?$/.test(href)) track('click_pricing');
  });

  // ---------- theme toggle (all pages) ----------
  const themeBtn = $('themeBtn');
  if (themeBtn) themeBtn.onclick = () => {
    const root = document.documentElement;
    const cur = root.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    const next = cur === 'light' ? 'dark' : 'light'; root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch {}
  };

  // ---------- hero demo animation ----------
  (function demo() {
    const sub = $('demoSub'); if (!sub) return;
    const L = [['EN', 'English'], ['ES', 'Español'], ['PT', 'Português'], ['FR', 'Français'], ['JA', '日本語'], ['HI', 'हिन्दी'], ['DE', 'Deutsch'], ['AR', 'العربية']];
    const PH = [
      ['Welcome back to the channel!', '¡Bienvenidos de nuevo al canal!', 'Bem-vindos de volta ao canal!', 'Bon retour sur la chaîne !', 'チャンネルへおかえりなさい！', 'चैनल पर फिर से स्वागत है!', 'Willkommen zurück auf dem Kanal!', 'مرحبًا بعودتكم إلى القناة!'],
      ["Let's take this video to any language.", 'Llevemos este video a cualquier idioma.', 'Vamos levar este vídeo para qualquer idioma.', "Traduisons cette vidéo dans toutes les langues.", 'この動画をどんな言語にも。', 'आइए इस वीडियो को किसी भी भाषा में ले चलें।', 'Bringen wir dieses Video in jede Sprache.', 'لننقل هذا الفيديو إلى أي لغة.'],
    ];
    const chips = document.querySelectorAll('.demo-chips span'); const tag = $('demoLang'), tagN = $('demoLangName'), srt = $('demoSrt'), nxt = $('demoNext');
    let li = 0, pi = 0, visible = true, timer = 0;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function render() {
      const text = PH[pi][li]; const rtl = L[li][0] === 'AR';
      sub.dir = rtl ? 'rtl' : 'ltr'; sub.textContent = '';
      const words = /^(JA)$/.test(L[li][0]) ? [text] : text.split(' ');
      words.forEach((w, i) => { const s = document.createElement('span'); s.className = 'w'; s.style.animationDelay = (reduce ? 0 : i * 70) + 'ms'; s.textContent = w + (i < words.length - 1 ? ' ' : ''); sub.append(s); });
      tag.textContent = L[li][0]; tagN.textContent = L[li][1]; srt.textContent = text; srt.dir = sub.dir;
      nxt.textContent = L[(li + 1) % L.length][0];
      chips.forEach((c, i) => c.classList.toggle('on', i === li));
    }
    function step() { li = (li + 1) % L.length; if (!li) pi = (pi + 1) % PH.length; render(); }
    render();
    if (reduce) return;
    const loop = () => { clearTimeout(timer); timer = setTimeout(() => { if (visible && !document.hidden) step(); loop(); }, 2300); };
    if ('IntersectionObserver' in window) new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(sub);
    loop();
  })();


  // ---------- paid plans: buy buttons, account page, checkout return (all pages) ----------
  const LOCALE = (document.documentElement.lang || 'en').slice(0, 2);
  const LP = LOCALE === 'pt' ? '/pt' : LOCALE === 'es' ? '/es' : '';
  const jfetch = async (url, body) => { const r = await fetch(url, body === undefined ? { cache: 'no-store', credentials: 'same-origin' } : { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, body: j }; };
  const ME = jfetch('/api/me').then((r) => r.body).catch(() => ({}));
  window.__ME = ME;
  const fdate = (t) => { try { return new Date(t).toLocaleDateString(document.documentElement.lang || 'en', { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; } };
  const buyLabel = (k) => (k === 'pro' || k === 'annual' ? tt('subscribeBtn') : k === 'single' ? tt('buyBtn') : tt('buyPackBtn', { n: k.replace('pack', '') }));
  function upgradeBuyButtons() {
    document.querySelectorAll('span.soon[data-buy]').forEach((ph) => {
      const keys = ph.dataset.buy.split(',').filter(Boolean); if (!keys.length) return;
      const sm = ph.classList.contains('sm'); const wrap = document.createElement('span'); wrap.className = 'buy-row'; wrap.dataset.buy = ph.dataset.buy;
      for (const k of keys) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn primary ' + (sm ? 'sm' : 'block'); b.dataset.plan = k; b.textContent = buyLabel(k); wrap.append(b); }
      ph.replaceWith(wrap);
    });
  }
  ME.then((me) => { if (me && me.canBuy) upgradeBuyButtons(); });
  function askEmail(o = {}) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog'); d.className = 'upsell buy-email';
      d.innerHTML = '<form method="dialog" class="up-x"><button class="icon-btn" value="close" aria-label="close">×</button></form><h2></h2><p class="muted small"></p><form class="email-gate bd-form" novalidate><div class="eg-row"><input type="email" inputmode="email" autocomplete="email" required><button class="btn primary" type="submit"></button></div><p class="notice err" hidden></p></form>';
      d.querySelector('h2').textContent = tt(o.title || 'buyEmailTitle'); d.querySelector('p.muted').textContent = tt(o.sub || 'buyEmailSub');
      const inp = d.querySelector('input'); inp.placeholder = tt('emailPlaceholder'); d.querySelector('.bd-form button').textContent = tt(o.btn || 'buyContinue');
      const err = d.querySelector('.notice');
      d.querySelector('.bd-form').onsubmit = async (e) => {
        e.preventDefault(); const v = inp.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { err.textContent = tt('emailInvalid'); err.hidden = false; return; }
        const r = await jfetch('/api/account', { email: v }).catch(() => ({ status: 0, body: {} }));
        if (r.status !== 200) { err.textContent = r.body.error === 'email_invalid' ? tt('emailInvalid') : tt('genericError'); err.hidden = false; return; }
        track('sign_up', { method: 'email', source: o.source || 'checkout' }); d.close(); resolve(r.body);
      };
      d.addEventListener('close', () => { setTimeout(() => d.remove(), 0); resolve(null); });
      document.body.append(d); d.showModal(); inp.focus();
    });
  }
  async function buy(plan, btn) {
    let me = await ME;
    if (!me || !me.email) { try { const f = (await jfetch('/api/me')).body; if (f && f.email) me = f; } catch {} } // email given after page load (download/gate)
    if (!me || !me.email) { const r = await askEmail(); if (!r) return; me = Object.assign(me || {}, r); }
    const old = btn.textContent; btn.disabled = true; btn.textContent = tt('buyRedirecting');
    track('begin_checkout', { plan });
    const r = await jfetch('/api/checkout', { plan, locale: LOCALE }).catch(() => ({ status: 0, body: {} }));
    if (r.status === 200 && r.body.url) {
      // checkout_opened: the Dodo checkout URL exists and we're leaving for it (beacon + short wait so the hit isn't lost).
      let gone = false; const go = () => { if (!gone) { gone = true; location.href = r.body.url; } };
      if (typeof gtag === 'function') { track('checkout_opened', { plan, event_callback: go }); setTimeout(go, 800); } else go();
      return;
    }
    btn.disabled = false; btn.textContent = old; alert(tt('buyError'));
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('button[data-plan]'); if (b) { e.preventDefault(); buy(b.dataset.plan, b); } });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-listing-pack]');
    if (!b) return;
    e.preventDefault();
    const pack = b.getAttribute('data-listing-pack');
    const goBuy = async () => {
      const old = b.textContent; b.disabled = true; b.textContent = tt('buyRedirecting');
      const r = await jfetch('/api/listing-checkout', { pack, locale: LOCALE }).catch(() => ({ status: 0, body: {} }));
      if (r.status === 200 && r.body.url) {
        let gone = false; const go = () => { if (!gone) { gone = true; location.href = r.body.url; } };
        if (typeof gtag === 'function') { track('checkout_opened', { plan: 'listing-' + pack, event_callback: go }); setTimeout(go, 800); } else go();
        return;
      }
      b.disabled = false; b.textContent = old; alert(tt('buyError'));
    };
    goBuy();
  });
  const llForm = document.getElementById('llForm');
  if (llForm) {
    const pack = new URLSearchParams(location.search).get('pack');
    if (pack && llForm.pack && ['basic', 'standard', 'premium'].includes(pack)) llForm.pack.value = pack;
    const err = document.getElementById('llErr');
    const ok = document.getElementById('llOk');
    llForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ok) ok.hidden = true;
      if (err) { err.hidden = true; err.textContent = ''; }
      const fd = new FormData(llForm);
      const body = Object.fromEntries(fd.entries());
      if (!body.email || !body.country || !(body.listings || '').trim()) {
        if (err) { err.textContent = llForm.dataset.need || ''; err.hidden = false; }
        return;
      }
      const btn = llForm.querySelector('button[type="submit"]');
      const old = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = llForm.dataset.sending || old; }
      const r = await jfetch('/api/listing-intake', body).catch(() => ({ status: 0, body: {} }));
      if (btn) { btn.disabled = false; btn.textContent = old; }
      if (r.status === 200 && r.body.ok) {
        if (ok) { ok.textContent = llForm.dataset.ok || ''; ok.hidden = false; }
        llForm.querySelectorAll('input,textarea,select,button').forEach((el) => { if (el.type !== 'hidden') el.disabled = true; });
        return;
      }
      if (err) { err.textContent = llForm.dataset.err || ''; err.hidden = false; }
    });
  }

  function balanceText(ent) {
    const parts = [];
    if (ent.planActive && ent.planMinutes >= 0) parts.push(tt('acctPlanMin', { n: ent.planMinutes, d: ent.nextReset ? fdate(ent.nextReset) : '—' }));
    if (ent.packMinutes > 0) parts.push(tt('acctPackMin', { n: ent.packMinutes }));
    return parts.join(' · ') || tt('acctNoMin');
  }
  const acctPage = $('acctPage');
  if (acctPage) {
    const render = (me) => {
      const signed = !!(me && me.email); $('acctEmailForm').hidden = signed; $('acctBox').hidden = !signed; if (!signed) return;
      const ent = me.ent || {};
      $('acctWho').textContent = tt('acctSignedAs', { email: me.email });
      let plan = ent.planActive ? (ent.plan === 'annual' ? tt('annualName') : tt('proName')) : tt('acctFree');
      if (ent.planActive && ent.periodEnd) plan += ' · ' + tt(ent.subStatus === 'cancelled' || ent.cancelAtPeriodEnd ? 'acctEnds' : 'acctRenews', { d: fdate(ent.periodEnd) });
      $('acctPlan').textContent = plan; $('acctMinutes').textContent = balanceText(ent); $('acctCredits').textContent = String(ent.singleCredits || 0);
      const pb = $('acctPortal'); pb.hidden = !ent.hasPortal;
      pb.onclick = async () => { pb.disabled = true; const r = await jfetch('/api/portal?locale=' + LOCALE, {}); pb.disabled = false; if (r.body.url) location.href = r.body.url; else alert(tt('genericError')); };
    };
    ME.then(render);
    $('acctEmailForm').onsubmit = async (e) => { e.preventDefault(); const r = await jfetch('/api/account', { email: $('acctEmail').value.trim() }); if (r.status === 200) render((await jfetch('/api/me')).body); else alert(tt('emailInvalid')); };
  }
  const sPage = $('successPage');
  if (sPage) (async () => {
    const me = await ME; const txt = $('sText'), act = $('sAct'), bar = $('sBar');
    const end = (msg) => { txt.textContent = msg; bar.hidden = true; act.hidden = false; };
    if (!me || !me.email) return end(tt('successSignIn'));
    if (new URLSearchParams(location.search).get('status') === 'failed') return end(tt('successFailed'));
    for (let i = 0; i < 45; i++) {
      const qs = new URLSearchParams(location.search); const hint = new URLSearchParams(); for (const k of ['payment_id', 'subscription_id']) if (qs.get(k)) hint.set(k, qs.get(k));
      const r = await jfetch('/api/checkout/status?' + hint).catch(() => ({ body: {} }));
      if (r.body.state === 'paid') {
        // purchase: once per transaction (reloads / revisits of this page don't count again; GA4 also de-dupes on transaction_id).
        const txn = r.body.txn; let seen = true; try { seen = !!localStorage.getItem('sp_tx_' + txn); } catch { seen = false; }
        if (txn && !seen) { try { localStorage.setItem('sp_tx_' + txn, '1'); } catch {} track('purchase', { transaction_id: txn, value: r.body.value || 0, currency: r.body.currency || 'USD', plan: r.body.plan || '', items: [{ item_id: r.body.plan || 'unknown', item_name: r.body.plan || 'unknown', price: r.body.value || 0, quantity: 1 }] }); }
        return end(tt('successDone') + ' ' + balanceText(r.body.ent || {}));
      }
      if (r.body.state === 'failed') return end(tt('successFailed'));
      await new Promise((ok) => setTimeout(ok, i < 10 ? 2000 : 4000));
    }
    end(tt('successSlow'));
  })();

  if (!$('tool')) return;

  const el = { drop: $('drop'), file: $('file'), setup: $('setup'), progress: $('progress'), bar: $('barFill'), ptext: $('progressText'), notice: $('notice'), result: $('result'),
    player: $('player'), aplayer: $('aplayer'), overlay: $('overlay'), editor: $('editor'), src: $('srcLang'), tgt: $('tgtLang'), view: $('viewMode'), bil: $('bilingual') };
  const S = { file: null, url: null, isVideo: false, segs: [], srcCode: '', tgtCode: '', busy: false, t0: 0, me: null, previewId: null, paid: false };
  const PREVIEW = CFG.previewSeconds || 120;

  // ---------- free-preview account (email + httpOnly session cookie) ----------
  function renderAccount() {
    const gate = $('emailGate'), who = $('signedAs');
    const signed = !!(S.me && S.me.email);
    if (gate) gate.hidden = signed || !S.needEmail; // result first: email only if the server requires it (guest cap) or at download
    if (who) { who.hidden = !signed; if (signed) who.querySelector('span').textContent = tt('signedAs', { email: S.me.email }); }
  }
  ME.then((j) => { S.me = j; renderAccount(); });
  const gateForm = $('emailGate');
  if (gateForm) gateForm.onsubmit = async (e) => {
    e.preventDefault(); notice('');
    const v = $('emailInput').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { notice(tt('emailInvalid'), 'err'); $('emailInput').focus(); return; }
    const b = $('emailBtn'); b.disabled = true;
    try {
      const r = await fetch('/api/account', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ email: v }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { notice(j.error === 'email_invalid' ? tt('emailInvalid') : errMsg(r.status, j), 'err'); return; }
      S.me = (await jfetch('/api/me')).body; renderAccount(); track('sign_up', { method: 'email' }); if (S.me.canBuy) upgradeBuyButtons();
      if (j.previewsLeft === 0) notice(tt('previewUsed'));
    } catch { notice(tt('genericError'), 'err'); } finally { b.disabled = false; }
  };
  const so = $('signOutBtn');
  if (so) so.onclick = async () => { try { await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }); } catch {} S.me = { email: null }; renderAccount(); setTimeout(() => $('emailInput') && $('emailInput').focus(), 50); };

  // ---------- upsell modal (downloads are paid) ----------
  const upsell = $('upsell');
  function openUpsell(source) {
    track('upsell_open', { source });
    if (upsell && upsell.showModal) { if (!upsell.open) upsell.showModal(); } else location.href = (document.documentElement.lang.startsWith('pt') ? '/pt' : document.documentElement.lang.startsWith('es') ? '/es' : '') + '/pricing';
  }
  if (upsell) upsell.addEventListener('click', (e) => { if (e.target === upsell) upsell.close(); });
  document.querySelectorAll('[data-upsell]').forEach((b) => (b.onclick = () => openUpsell(b.dataset.upsell)));

  // ---------- selects ----------
  const opt = (v, label) => { const o = document.createElement('option'); o.value = v; o.textContent = label; return o; };
  el.src.append(opt('auto', I.autoDetect || 'Auto-detect'));
  for (const [c, en, nat] of LANGS) { el.src.append(opt(c, en === nat ? en : `${en} — ${nat}`)); el.tgt.append(opt(c, en === nat ? en : `${en} — ${nat}`)); }
  el.src.value = PRESET.src || 'auto';
  const pageLang = (document.documentElement.lang || 'en').slice(0, 2);
  el.tgt.value = PRESET.tgt || localStorage.getItem('tgt') || (pageLang === 'en' ? 'es' : 'en');
  if (PRESET.bil) el.bil.checked = true;

  // ---------- helpers ----------
  const show = (n, on) => { n.hidden = !on; };
  function notice(msg, kind = 'warn') { el.notice.textContent = msg; el.notice.className = 'notice ' + kind; show(el.notice, !!msg); }
  function progress(text, frac) { show(el.progress, true); el.ptext.textContent = text; el.bar.style.width = Math.round((frac ?? 0) * 100) + '%'; el.bar.parentElement.classList.toggle('indet', frac == null); const done = frac === 1; el.progress.classList.toggle('complete', done); const pt = $('procTitle'); if (pt) pt.textContent = done ? pt.dataset.done : pt.dataset.busy; }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fmt = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
  const parseT = (str) => { const p = String(str).trim().replace(',', '.').split(':').map(Number); if (p.some(isNaN)) return NaN; return p.reduce((a, x) => a * 60 + x, 0); };
  const ts = (t, sep) => { const ms = Math.round(Math.max(0, t) * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(r).padStart(3, '0')}`; };
  function wrap(text, max = 42) {
    return text.split('\n').map((line) => {
      if (line.length <= max) return line;
      const words = line.split(' '); let best = line, bestD = Infinity, acc = '';
      for (let i = 0; i < words.length - 1; i++) { acc += (i ? ' ' : '') + words[i]; const d = Math.abs(acc.length - (line.length - acc.length - 1)); if (d < bestD) { bestD = d; best = acc + '\n' + words.slice(i + 1).join(' '); } }
      return best;
    }).join('\n');
  }
  const cueText = (s, mode) => mode === 'tr' ? (s.tr || s.text) : mode === 'both' ? (s.tr ? wrap(s.text, 52) + '\n' + wrap(s.tr, 52) : wrap(s.text)) : wrap(s.text);

  // ---------- file selection ----------
  $('chooseBtn').onclick = () => el.file.click();
  el.drop.onclick = (e) => { if (e.target === el.drop || e.target.closest('.drop-ic,h2,p')) el.file.click(); };
  el.drop.onkeydown = (e) => { if (e.target !== el.drop) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.file.click(); } };
  ['dragenter', 'dragover'].forEach((ev) => el.drop.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => el.drop.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.remove('over'); }));
  el.drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) pick(f); });
  el.file.onchange = () => { const f = el.file.files[0]; if (f) pick(f); };

  // Uploaded subtitle file (.srt/.vtt): read as text here, parsed again on the server.
  function subsDuration(txt) {
    let max = 0; const re = /-->\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/g; let m;
    while ((m = re.exec(txt))) { const t = Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number((m[4] + '00').slice(0, 3)) / 1000; if (t > max) max = t; }
    return max;
  }
  const srcLabel = el.src.previousElementSibling; const srcLabelText = srcLabel ? srcLabel.textContent : '';
  function setSubsMode(on) { if (srcLabel) srcLabel.textContent = on ? (I.subsLang || srcLabelText) : srcLabelText; const pp = el.player.closest('.player-panel'); if (pp) pp.hidden = on; }
  function pickSubs(f) {
    if (f.size > 1024 * 1024) return notice(tt('subsTooBig'), 'err');
    ytClear(); if (S.url) { URL.revokeObjectURL(S.url); S.url = null; }
    S.file = f; S.isVideo = false;
    const ext = (f.name.match(/\.(srt|vtt)$/i) || ['', 'srt'])[1].toUpperCase();
    S.subs = { p: f.text().then((text) => ({ text, duration: subsDuration(text) })) };
    S.subs.p.then((r) => {
      if (!r.duration) return notice(tt('subsInvalid'), 'err');
      $('fileDur').textContent = fmt(r.duration) + ' · ' + ext;
      if (r.duration > PREVIEW + 0.5 && !(S.me && S.me.ent && S.me.ent.paid)) notice(tt('subsTooLong'));
    }).catch(() => notice(tt('subsInvalid'), 'err'));
    track('upload_file', { media_type: 'subtitles' });
    $('fileName').textContent = f.name; $('fileDur').textContent = '';
    setSubsMode(true);
    show(el.drop, false); show(el.setup, true); show(el.result, false); renderAccount();
    document.body.classList.add('working');
    requestAnimationFrame(() => $('tool').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  function pick(f) {
    notice('');
    if (/\.(srt|vtt)$/i.test(f.name)) return pickSubs(f);
    S.subs = null; setSubsMode(false);
    if (f.size > 1024 * 1024 * 1024) return notice(tt('decodeFail'), 'err');
    ytClear(); S.file = f; if (S.url) URL.revokeObjectURL(S.url); S.url = URL.createObjectURL(f);
    S.isVideo = /^video\//.test(f.type) || /\.(mp4|mov|webm|mkv|m4v|avi)$/i.test(f.name);
    track('upload_file', { media_type: S.isVideo ? 'video' : 'audio' });
    $('fileName').textContent = f.name; $('fileDur').textContent = '';
    const m = document.createElement(S.isVideo ? 'video' : 'audio'); m.preload = 'metadata'; m.src = S.url;
    m.onloadedmetadata = () => { if (isFinite(m.duration)) { $('fileDur').textContent = fmt(m.duration); S.fileDur = m.duration; if (m.duration > PREVIEW + 0.5 && !(S.me && S.me.ent && S.me.ent.paid)) notice(tt('tooLong')); } };
    show(el.drop, false); show(el.setup, true); show(el.result, false); renderAccount();
    document.body.classList.add('working');
    requestAnimationFrame(() => $('tool').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  function reset() { ytClear(); S.subs = null; setSubsMode(false); S.segs = []; show(el.result, false); show(el.setup, false); show(el.progress, false); notice(''); show(el.drop, true); document.body.classList.remove('working'); el.file.value = ''; el.player.removeAttribute('src'); el.aplayer.removeAttribute('src'); el.player.load(); const box = $('rightsOk'); if (box) { box.checked = false; box.closest('.rights-confirm')?.classList.remove('is-missing'); } }
  $('resetBtn1').onclick = reset; $('resetBtn2').onclick = reset;

  // ---------- YouTube link source ----------
  let ytApi = null;
  function loadYtApi() {
    if (ytApi) return ytApi;
    ytApi = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) return resolve(window.YT);
      const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { prev && prev(); resolve(window.YT); };
      const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.async = true; sc.onerror = () => { ytApi = null; reject(new Error('yt_api')); }; document.head.append(sc);
      setTimeout(() => reject(new Error('yt_timeout')), 20000);
    });
    return ytApi;
  }
  function ytIdFrom(raw) {
    let u; try { u = new URL(String(raw || '').trim()); } catch { return null; }
    const h = u.hostname.toLowerCase().replace(/^(www|m|music)\./, ''); let id = null;
    if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com') { if (u.pathname === '/watch') id = u.searchParams.get('v'); else { const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([\w-]{11})/); if (m) id = m[2]; } }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  }
  function ytClear() {
    if (S.ytPlayer) { try { S.ytPlayer.destroy(); } catch {} }
    S.ytPlayer = null; S.yt = null;
    const box = $('ytBox'); if (box) { box.hidden = true; box.innerHTML = '<div id="ytPlayer"></div>'; }
  }
  const ytForm = $('ytForm');
  if (ytForm) ytForm.onsubmit = async (e) => {
    e.preventDefault(); if (S.busy) return; notice('');
    const raw = $('ytUrl').value; const id = ytIdFrom(raw);
    if (!id) return notice(tt('ytInvalid'), 'err');
    const btn = $('ytBtn'); btn.disabled = true; S.busy = true;
    try {
      progress(tt('ytLoading'), null);
      const YT = await loadYtApi();
      ytClear(); if (S.url) { URL.revokeObjectURL(S.url); S.url = null; }
      const box = $('ytBox');
      const info = await new Promise((resolve, reject) => {
        const to = setTimeout(() => reject(new Error('yt_unavailable')), 20000);
        S.ytPlayer = new YT.Player('ytPlayer', { videoId: id, width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 0, iv_load_policy: 3, origin: location.origin },
          events: {
            onReady: (ev) => { const d = ev.target.getDuration(); const data = ev.target.getVideoData ? ev.target.getVideoData() : {}; if (d > 0) { clearTimeout(to); resolve({ duration: d, title: data.title || id }); } else { setTimeout(() => { const d2 = ev.target.getDuration(); clearTimeout(to); d2 > 0 ? resolve({ duration: d2, title: (ev.target.getVideoData() || {}).title || id }) : reject(new Error('yt_unavailable')); }, 1500); } },
            onError: () => { clearTimeout(to); reject(new Error('yt_unavailable')); },
          } });
      });
      S.subs = null; setSubsMode(false);
      S.yt = { id, url: 'https://www.youtube.com/watch?v=' + id, duration: info.duration, title: info.title };
      S.file = { name: info.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || id }; S.isVideo = true;
      $('fileName').textContent = info.title; $('fileDur').textContent = fmt(info.duration) + ' · YouTube';
      show(el.progress, false);
      if (info.duration > PREVIEW + 0.5 && !(S.me && S.me.ent && S.me.ent.paid)) notice(tt('ytTruncated', { m: Math.round(PREVIEW / 60) }));
      show(el.drop, false); show(el.setup, true); show(el.result, false); renderAccount();
      document.body.classList.add('working');
      track('submit_link', { source: 'youtube' });
      requestAnimationFrame(() => $('tool').scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (err) { console.error(err); ytClear(); show(el.progress, false); notice(tt('ytUnavailable'), 'err'); }
    finally { S.busy = false; btn.disabled = false; }
  };

  // Sample clip for visitors without a file: fetch our own video and hand it to the file-upload path.
  const sampleBtn = $('sampleBtn');
  const setRights = (on) => { const box = $('rightsOk'); if (box) { box.checked = !!on; box.closest('.rights-confirm')?.classList.remove('is-missing'); } };
  if (sampleBtn) sampleBtn.onclick = async (e) => {
    e.stopPropagation(); if (S.busy) return;
    setRights(true);
    track('sample_video_clicked');
    const src = sampleBtn.dataset.src || '/static/sample-clip.mp4';
    sampleBtn.disabled = true; S.busy = true;
    try {
      const r = await fetch(src);
      if (!r.ok) throw new Error('sample_fetch');
      const blob = await r.blob();
      pick(new File([blob], 'sample-clip.mp4', { type: blob.type || 'video/mp4' }));
    } catch (err) {
      console.error(err);
      notice(tt('decodeFail'), 'err');
    } finally {
      S.busy = false; sampleBtn.disabled = false;
    }
  };

  // ---------- audio extraction (client side) ----------
  async function decodeFile(file) {
    const ab = await file.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC();
    try { return await new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); }
    finally { ctx.close && ctx.close(); }
  }
  // Paid: full audio at 16 kHz mono, cut into <=10 min WAV parts (uploaded one by one).
  async function extractParts(decoded, partSec) {
    const rate = 16000; const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
    const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start(0);
    const data = (await off.startRendering()).getChannelData(0);
    let peak = 0; for (let i = 0; i < data.length; i++) { const a = Math.abs(data[i]); if (a > peak) peak = a; }
    const gain = peak > 0 && peak < 0.5 ? 0.9 / peak : 1;
    const parts = []; const step = partSec * rate;
    for (let o = 0; o < data.length; o += step) parts.push({ offset: o / rate, blob: wavBlob(data.subarray(o, Math.min(data.length, o + step)), rate, gain), duration: Math.min(step, data.length - o) / rate });
    return parts;
  }
  function wavBlob(data, rate, gain) {
    const n = data.length; const buf = new ArrayBuffer(44 + n * 2); const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, data[i] * gain)); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    return new Blob([buf], { type: 'audio/wav' });
  }
  async function extractWav(file, decodedIn) {
    const decoded = decodedIn || await decodeFile(file);
    const dur = Math.min(decoded.duration, PREVIEW); // free preview: only the first 2 min are sent (server trims too)
    const rate = 16000; const off = new OfflineAudioContext(1, Math.ceil(dur * rate), rate);
    const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start(0);
    const rendered = await off.startRendering();
    const data = rendered.getChannelData(0); const n = data.length;
    const buf = new ArrayBuffer(44 + n * 2); const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    let peak = 0; for (let i = 0; i < n; i++) { const a = Math.abs(data[i]); if (a > peak) peak = a; }
    const gain = peak > 0 && peak < 0.5 ? 0.9 / peak : 1; // light normalization for quiet recordings
    for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, data[i] * gain)); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return { blob: new Blob([buf], { type: 'audio/wav' }), duration: dur, truncated: decoded.duration > PREVIEW + 0.5 };
  }

  function upload(url, body, type, onProg) {
    return new Promise((resolve) => {
      const x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('content-type', type);
      x.upload.onprogress = (e) => e.lengthComputable && onProg && onProg(e.loaded / e.total);
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} resolve({ status: x.status, body: j }); };
      x.onerror = () => resolve({ status: 0, body: {} });
      x.send(body);
    });
  }
  function errMsg(status, body) {
    if (body.error === 'capacity') return tt('aiCapacity');
    if (status === 503 || body.error === 'busy' || status === 0) return tt('busy');
    if (body.error === 'preview_used') return tt('previewUsed');
    if (body.error === 'auth') return tt('authNeeded');
    if (body.error === 'limit') return tt('limit');
    if (body.error === 'rate') return tt('busy');
    if (body.error === 'too_long') return tt('tooLong');
    if (body.error === 'yt_invalid') return tt('ytInvalid');
    if (body.error === 'yt_unavailable') return tt('ytUnavailable');
    if (body.error === 'subs_invalid' || body.error === 'type') return tt('subsInvalid');
    if (body.error === 'subs_none_in_preview') return tt('subsNone');
    if (body.error === 'too_many_cues') return tt('subsTooMany');
    if (status === 413) return tt('subsTooBig');
    return tt('genericError');
  }
  async function poll(id, onUpdate) {
    for (let i = 0; i < 1200; i++) {
      await sleep(i < 5 ? 1000 : 1500);
      let r; try { r = await fetch('/api/job/' + id, { cache: 'no-store' }); } catch { continue; }
      if (r.status === 429) { await sleep(3000); continue; }
      const j = await r.json();
      if (j.state === 'done') return j.result;
      if (j.state === 'error' || r.status === 404) throw Object.assign(new Error(j.error || 'failed'), { code: j.error });
      onUpdate && onUpdate(j);
    }
    throw new Error('timeout');
  }

  // ---------- transcription ----------
  $('startBtn').onclick = async () => {
    if (S.busy || !S.file) return;
    const rights = $('rightsOk');
    if (rights && !rights.checked) { notice(tt('rightsNeeded'), 'err'); rights.closest('.rights-confirm')?.classList.add('is-missing'); rights.focus(); return; }
    if (rights) rights.closest('.rights-confirm')?.classList.remove('is-missing');
    if (S.needEmail && (!S.me || !S.me.email)) { renderAccount(); notice(tt('authNeeded')); const ei = $('emailInput'); if (ei) ei.focus(); return; }
    S.busy = true; notice(''); show(el.setup, false); S.t0 = performance.now(); S.paid = false;
    try {
      // Paid balance? Offer full-length processing (charged up front, unprocessed minutes are refunded on failure).
      let usage = null, decoded = null;
      try { const fresh = (await jfetch('/api/me')).body; if (fresh && fresh.email) S.me = fresh; } catch {}
      const ent = (S.me && S.me.ent) || {};
      if (S.subs) {
        const sub = await S.subs.p;
        if (!sub.duration) throw Object.assign(new Error('subs'), { msg: tt('subsInvalid') });
        let usage = null; const dur = Math.max(1, sub.duration);
        if (ent.paid) {
          const need = Math.ceil(dur / 60); const m = need;
          const creditOk = ent.singleCredits > 0 && dur <= (ent.singleMaxSeconds || 1800) + 5;
          const minutesOk = ent.minutes >= need;
          const msg = creditOk ? tt('paidConfirmSubsCredit', { m }) : minutesOk ? tt('paidConfirmSubsMinutes', { m, n: need, left: ent.minutes }) : '';
          if (!msg) notice(tt('paidNoBalance', { need, left: ent.minutes || 0 }));
          else if (confirm(msg)) {
            const r = await jfetch('/api/usage/start', { kind: 'subs', seconds: Math.ceil(dur) });
            if (r.status !== 200) throw Object.assign(new Error('http'), { msg: r.body.error === 'no_balance' ? tt('paidNoBalance', { need, left: r.body.minutes || 0 }) : r.body.error === 'too_long' ? tt('tooLong') : errMsg(r.status, r.body) });
            usage = r.body; S.me.ent = r.body.ent; track('paid_process', { method: usage.method, minutes: usage.minutesCharged, source: 'subtitles' });
          }
        }
        progress(tt('stepSubs'), null);
        if (!usage) track('preview_started', { source: 'subtitles' });
        const lang = el.src.value === 'auto' ? '' : el.src.value;
        const qs = new URLSearchParams(); if (usage) qs.set('usage', usage.id); if (lang) qs.set('lang', lang);
        const r = await upload('/api/subtitles?' + qs, sub.text, 'text/plain; charset=utf-8');
        if (r.status === 401) { S.me = { email: null }; S.needEmail = true; renderAccount(); }
        if (r.status !== 200) { if (usage) jfetch('/api/usage/close', { usage: usage.id }).catch(() => {}); throw Object.assign(new Error('http'), { msg: errMsg(r.status, r.body) }); }
        S.previewId = r.body.previewId; S.segs = r.body.segments.map((x) => ({ ...x })); S.srcCode = lang || r.body.language || ''; S.translated = false; S.paid = !!usage;
        progress(tt('done', { s: ((performance.now() - S.t0) / 1000).toFixed(0) }), 1);
        track('generate_subtitles', { language: S.srcCode || 'auto', source: 'subtitles', paid: !!usage });
        if (!usage) track('preview_completed', { source: 'subtitles', lines: S.segs.length });
        openResult(); if (r.body.truncated) notice(tt('subsTooLong'));
        return;
      }
      if (ent.paid) {
        let dur = S.yt ? S.yt.duration : 0;
        if (!S.yt) { progress(tt('stepExtract'), null); try { decoded = await decodeFile(S.file); dur = decoded.duration; } catch (e) { console.error(e); throw Object.assign(new Error('decode'), { msg: tt('decodeFail') }); } }
        {
          const need = Math.ceil(dur / 60); const m = need;
          const creditOk = ent.singleCredits > 0 && dur <= (ent.singleMaxSeconds || 1800) + 5;
          const minutesOk = ent.minutes >= need;
          const msg = creditOk ? tt('paidConfirmCredit', { m }) : minutesOk ? tt('paidConfirmMinutes', { m, n: need, left: ent.minutes }) : '';
          if (!msg) notice(tt('paidNoBalance', { need, left: ent.minutes || 0 }));
          else if (confirm(msg)) {
            const r = await jfetch('/api/usage/start', { kind: S.yt ? 'youtube' : 'file', seconds: Math.ceil(dur) });
            if (r.status !== 200) throw Object.assign(new Error('http'), { msg: r.body.error === 'no_balance' ? tt('paidNoBalance', { need, left: r.body.minutes || 0 }) : r.body.error === 'too_long' ? tt('tooLong') : errMsg(r.status, r.body) });
            usage = r.body; S.me.ent = r.body.ent; track('paid_process', { method: usage.method, minutes: usage.minutesCharged, source: S.yt ? 'youtube' : 'file' });
          }
        }
      }
      if (usage && S.yt) {
        progress(tt('stepYt', { i: 1, n: 1 }), 0.05);
        const lang0 = el.src.value === 'auto' ? '' : el.src.value;
        const r0 = await upload('/api/transcribe-youtube', JSON.stringify({ url: S.yt.url, duration: S.yt.duration, lang: lang0, usage: usage.id }), 'application/json');
        if (r0.status !== 202) { jfetch('/api/usage/close', { usage: usage.id }).catch(() => {}); throw Object.assign(new Error('http'), { msg: errMsg(r0.status, r0.body) }); }
        S.previewId = r0.body.previewId;
        const res0 = await poll(r0.body.id, (j) => {
          if (j.state === 'queued') progress(tt('stepQueue', { n: j.position }), 0.1);
          else progress(tt('stepYt', { i: j.part || 1, n: j.total || 1 }), 0.1 + 0.9 * ((j.part || 1) - 1) / (j.total || 1));
        });
        S.segs = res0.segments.map((x) => ({ ...x })); S.srcCode = res0.language || lang0 || ''; S.translated = false; S.paid = true;
        progress(tt('done', { s: ((performance.now() - S.t0) / 1000).toFixed(0) }), 1);
        track('generate_subtitles', { language: S.srcCode || 'auto', source: 'youtube', paid: true });
        openResult(); return;
      }
      if (usage) {
        progress(tt('stepExtract'), null);
        let parts; try { parts = await extractParts(decoded, 600); } catch (e) { console.error(e); jfetch('/api/usage/close', { usage: usage.id }).catch(() => {}); throw Object.assign(new Error('decode'), { msg: tt('decodeFail') }); }
        decoded = null;
        const lang = el.src.value === 'auto' ? '' : el.src.value; const all = []; let srcLang = '';
        try {
          for (let i = 0; i < parts.length; i++) {
            const base = i / parts.length; const span = 1 / parts.length; const p = parts[i];
            let res = null;
            for (let attempt = 0; attempt < 3 && !res; attempt++) {
              if (attempt) await sleep(4000 * attempt);
              const q = `?usage=${encodeURIComponent(usage.id)}&offset=${p.offset.toFixed(2)}` + (lang ? '&lang=' + encodeURIComponent(lang) : '');
              const r = await upload('/api/transcribe' + q, p.blob, 'audio/wav', (f) => progress(tt('stepUpload') + ` (${i + 1}/${parts.length})`, base + span * 0.15 * f));
              if (r.status === 402 || r.status === 403 || r.status === 401) throw Object.assign(new Error('http'), { msg: errMsg(r.status, r.body) });
              if (r.status !== 202) { if (attempt === 2) throw Object.assign(new Error('http'), { msg: errMsg(r.status, r.body) }); continue; }
              S.previewId = r.body.previewId;
              try {
                res = await poll(r.body.id, (j) => {
                  if (j.state === 'queued') progress(tt('stepQueue', { n: j.position }), base + span * 0.15);
                  else progress(tt('stepTranscribe', { i: (j.part || 1) + i * 5, n: Math.ceil(usage.seconds / 120) }), base + span * (0.15 + 0.85 * ((j.part || 1) - 1) / (j.total || 1)));
                });
              } catch (e) { if (attempt === 2 || e.code === 'capacity') throw e; } // capacity: stop, the rest is refunded
            }
            if (!srcLang && res.language) srcLang = res.language;
            all.push(...res.segments); p.blob = null;
          }
        } catch (e) { jfetch('/api/usage/close', { usage: usage.id }).catch(() => {}); throw e; }
        all.sort((a, b) => a.start - b.start);
        for (let i = 0; i < all.length - 1; i++) if (all[i].end > all[i + 1].start) all[i].end = Math.max(all[i].start + 0.2, all[i + 1].start);
        S.segs = all.map((x) => ({ ...x })); S.srcCode = srcLang || lang || ''; S.translated = false; S.paid = true;
        progress(tt('done', { s: ((performance.now() - S.t0) / 1000).toFixed(0) }), 1);
        track('generate_subtitles', { language: S.srcCode || 'auto', source: 'file', paid: true });
        openResult(); return;
      }
      if (S.yt) {
        progress(tt('stepYt', { i: 1, n: 1 }), 0.05);
        const lang0 = el.src.value === 'auto' ? '' : el.src.value;
        track('preview_started', { source: 'youtube' });
        const r0 = await upload('/api/transcribe-youtube', JSON.stringify({ url: S.yt.url, duration: S.yt.duration, lang: lang0 }), 'application/json');
        if (r0.status === 401) { S.me = { email: null }; S.needEmail = true; renderAccount(); }
        if (r0.status !== 202) throw Object.assign(new Error('http'), { msg: errMsg(r0.status, r0.body) });
        S.previewId = r0.body.previewId;
        if (r0.body.truncated) notice(tt('ytTruncated', { m: Math.max(1, Math.round(r0.body.duration / 60)) }));
        const res0 = await poll(r0.body.id, (j) => {
          if (j.state === 'queued') progress(tt('stepQueue', { n: j.position }), 0.1);
          else progress(tt('stepYt', { i: j.part || 1, n: j.total || 1 }), 0.1 + 0.9 * ((j.part || 1) - 1) / (j.total || 1));
        });
        S.segs = res0.segments.map((x) => ({ ...x })); S.srcCode = res0.language || lang0 || ''; S.translated = false;
        progress(tt('done', { s: ((performance.now() - S.t0) / 1000).toFixed(0) }), 1);
        track('generate_subtitles', { language: S.srcCode || 'auto', source: 'youtube' });
        track('preview_completed', { source: 'youtube', lines: S.segs.length });
        openResult(); return;
      }
      progress(tt('stepExtract'), null);
      let wav; try { wav = await extractWav(S.file, decoded); } catch (e) { console.error(e); throw Object.assign(new Error('decode'), { msg: tt('decodeFail') }); }
      const truncNote = wav.truncated ? tt('tooLong') : '';
      progress(tt('stepUpload'), 0);
      track('preview_started', { source: 'file' });
      const lang = el.src.value === 'auto' ? '' : el.src.value;
      const r = await upload('/api/transcribe' + (lang ? '?lang=' + encodeURIComponent(lang) : ''), wav.blob, 'audio/wav', (f) => progress(tt('stepUpload'), f * 0.15));
      if (r.status === 401) { S.me = { email: null }; S.needEmail = true; renderAccount(); }
      if (r.status !== 202) throw Object.assign(new Error('http'), { msg: errMsg(r.status, r.body) });
      S.previewId = r.body.previewId;
      const res = await poll(r.body.id, (j) => {
        if (j.state === 'queued') progress(tt('stepQueue', { n: j.position }), 0.15);
        else progress(tt('stepTranscribe', { i: j.part || 1, n: j.total || 1 }), 0.15 + 0.85 * ((j.part || 1) - 1) / (j.total || 1));
      });
      S.segs = res.segments.map((s) => ({ ...s })); S.srcCode = res.language || lang || '';
      S.translated = false;
      progress(tt('done', { s: ((performance.now() - S.t0) / 1000).toFixed(0) }), 1);
      track('generate_subtitles', { language: S.srcCode || 'auto', source: 'file' });
      track('preview_completed', { source: 'file', lines: S.segs.length });
      openResult(); if (truncNote) notice(truncNote);
    } catch (e) {
      show(el.progress, false); show(el.setup, true);
      notice(e.msg || (e.code === 'capacity' ? tt('aiCapacity') : e.code === 'busy' ? tt('busy') : e.code === 'yt_unavailable' ? tt('ytUnavailable') : tt('genericError')), 'err');
    } finally { S.busy = false; }
  };

  function openResult() {
    show(el.result, true);
    const yt = !!S.yt; const box = $('ytBox'); const subs = !!S.subs;
    show(el.player, S.isVideo && !yt && !subs); show(el.aplayer, !S.isVideo && !subs); show(el.overlay, !subs); if (box) box.hidden = !yt;
    el.player.parentElement.classList.toggle('audio', !S.isVideo);
    el.player.parentElement.classList.toggle('is-yt', yt);
    if (!yt && !subs) (S.isVideo ? el.player : el.aplayer).src = S.url;
    $('exportBtn').disabled = S.paid ? (yt || !S.isVideo || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) : false;
    $('exportBtn').classList.toggle('locked', !S.paid); document.querySelectorAll('[data-dl]').forEach((b) => b.classList.toggle('locked', !S.paid && b.dataset.dl === 'txt'));
    const fdn = $('freeDlNote'); if (fdn) fdn.hidden = S.paid;
    const pb = $('previewBanner'); if (pb) pb.hidden = S.paid;
    const eh = $('exportHint'); if (eh) { eh.dataset.orig = eh.dataset.orig || eh.textContent; eh.textContent = yt ? eh.dataset.yt : subs ? (I.subsNoExport || eh.dataset.orig) : eh.dataset.orig; }
    setViewOptions(); renderEditor(); el.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- editor ----------
  function renderEditor() {
    el.editor.textContent = '';
    const frag = document.createDocumentFragment();
    S.segs.forEach((s, i) => {
      const row = document.createElement('div'); row.className = 'cue'; row.dataset.i = i;
      row.innerHTML = `<span class="n">${i + 1}</span><div class="times"><input class="t" aria-label="start" value="${fmt(s.start)}"><span class="arr">→</span><input class="t" aria-label="end" value="${fmt(s.end)}"></div><textarea rows="1" class="tx"></textarea>${S.translated ? '<textarea rows="1" class="tx tr"></textarea>' : ''}<button class="x" title="${I.deleteLine || 'Delete'}" type="button">×</button>`;
      const [a, b] = row.querySelectorAll('input'); const [tx, tr] = row.querySelectorAll('textarea');
      tx.value = s.text; if (tr) tr.value = s.tr || '';
      a.onchange = () => { const v = parseT(a.value); if (!isNaN(v)) s.start = v; a.value = fmt(s.start); };
      b.onchange = () => { const v = parseT(b.value); if (!isNaN(v)) s.end = Math.max(v, s.start + 0.1); b.value = fmt(s.end); };
      tx.oninput = () => { s.text = tx.value; };
      if (tr) tr.oninput = () => { s.tr = tr.value; };
      row.querySelector('.x').onclick = () => { S.segs.splice(i, 1); renderEditor(); };
      row.addEventListener('focusin', () => { const m = media(); if (m && Math.abs(m.currentTime - s.start) > 0.3) m.currentTime = s.start + 0.01; });
      frag.append(row);
    });
    el.editor.append(frag);
    const lc = $('lineCount'); if (lc) lc.textContent = `${S.segs.length} ${lc.dataset.label || ''}`;
  }
  $('addLineBtn').onclick = () => { const last = S.segs[S.segs.length - 1]; const st = last ? last.end + 0.1 : 0; S.segs.push({ start: st, end: st + 2, text: '', tr: S.translated ? '' : undefined }); renderEditor(); el.editor.lastChild.querySelector('textarea').focus(); };
  const ytMedia = {
    get currentTime() { try { return S.ytPlayer.getCurrentTime() || 0; } catch { return 0; } },
    set currentTime(v) { try { S.ytPlayer.seekTo(v, true); } catch {} },
    get paused() { try { return S.ytPlayer.getPlayerState() !== 1; } catch { return true; } },
  };
  const media = () => (S.yt ? (S.ytPlayer && S.ytPlayer.getCurrentTime ? ytMedia : null) : S.isVideo ? el.player : el.aplayer);

  // live overlay + active row
  let lastIdx = -1;
  function tick() {
    const m = media();
    if (m && !el.result.hidden) {
      const t = m.currentTime; let idx = -1;
      for (let i = 0; i < S.segs.length; i++) { if (t >= S.segs[i].start && t <= S.segs[i].end) { idx = i; break; } }
      const txt = idx >= 0 ? cueText(S.segs[idx], el.view.value) : '';
      if (el.overlay.textContent !== txt) el.overlay.textContent = txt;
      el.overlay.style.visibility = txt ? 'visible' : 'hidden';
      if (idx !== lastIdx) { el.editor.querySelector('.cue.on')?.classList.remove('on'); if (idx >= 0) { const r = el.editor.children[idx]; r?.classList.add('on'); if (!m.paused && r && !el.editor.contains(document.activeElement)) r.scrollIntoView({ block: 'nearest' }); } lastIdx = idx; }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function setViewOptions() {
    el.view.querySelector('[value=tr]').disabled = !S.translated; el.view.querySelector('[value=both]').disabled = !S.translated;
    if (!S.translated) el.view.value = 'orig';
  }

  // ---------- translation ----------
  $('translateBtn').onclick = async () => {
    if (S.busy || !S.segs.length) return; S.busy = true; notice('');
    track('translate_clicked', { target_language: el.tgt.value, paid: !!S.paid });
    const btn = $('translateBtn'); btn.disabled = true;
    try {
      localStorage.setItem('tgt', el.tgt.value);
      progress(tt('stepTranslate'), null);
      const r = await upload('/api/translate', JSON.stringify({ lines: S.segs.map((s) => s.text), target: el.tgt.value, source: S.srcCode, previewId: S.previewId }), 'application/json');
      if (r.status !== 202) throw Object.assign(new Error('http'), { msg: errMsg(r.status, r.body) });
      const res = await poll(r.body.id, (j) => progress(j.state === 'queued' ? tt('stepQueue', { n: j.position }) : tt('stepTranslate'), null));
      res.lines.forEach((l, i) => { if (S.segs[i]) S.segs[i].tr = l; });
      S.translated = true; S.tgtCode = res.target;
      setViewOptions(); el.view.value = el.bil.checked ? 'both' : 'tr';
      show(el.progress, false); renderEditor();
    } catch (e) { show(el.progress, false); notice(e.msg || (e.code === 'capacity' ? tt('aiCapacity') : e.code === 'busy' ? tt('busy') : tt('genericError')), 'err'); }
    finally { S.busy = false; btn.disabled = false; }
  };
  el.bil.onchange = () => { if (S.translated) el.view.value = el.bil.checked ? 'both' : 'tr'; };

  // ---------- downloads ----------
  // limit (seconds): free preview file = only cues that start before it, last one cut at it.
  function build(kind, limit) {
    const mode = el.view.value; let segs = S.segs.filter((s) => (s.text || '').trim());
    if (limit) segs = segs.filter((s) => s.start < limit).map((s) => ({ ...s, end: Math.min(s.end, limit) }));
    if (kind === 'txt') return segs.map((s) => mode === 'tr' ? (s.tr || s.text) : mode === 'both' ? s.text + '\n' + (s.tr || '') : s.text).join('\n');
    if (kind === 'vtt') return 'WEBVTT\n\n' + segs.map((s, i) => `${i + 1}\n${ts(s.start, '.')} --> ${ts(s.end, '.')}\n${cueText(s, mode)}\n`).join('\n');
    return segs.map((s, i) => `${i + 1}\n${ts(s.start, ',')} --> ${ts(s.end, ',')}\n${cueText(s, mode)}\n`).join('\n');
  }
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
  function baseName() { const b = (S.file?.name || 'subtitles').replace(/\.[^.]+$/, ''); const m = el.view.value; return b + (m === 'tr' ? '.' + S.tgtCode : m === 'both' ? `.${S.srcCode || 'orig'}-${S.tgtCode}` : S.srcCode ? '.' + S.srcCode : ''); }
  const FREE_DL = CFG.freeDlSeconds || 60;
  const dlType = (k) => (k === 'vtt' ? 'text/vtt' : k === 'srt' ? 'application/x-subrip' : 'text/plain');
  // Free preview: SRT/VTT of the first FREE_DL seconds (email asked here, not before the result). TXT, full files and burn-in stay paid.
  async function freeDownload(k) {
    if (!S.segs.some((s) => (s.text || '').trim() && s.start < FREE_DL)) return notice(tt('freeDlNone'));
    if (!S.me || !S.me.email) {
      const r = await askEmail({ title: 'dlEmailTitle', sub: 'dlEmailSub', btn: 'dlEmailBtn', source: 'free_download' }); if (!r) return;
      S.me = (await jfetch('/api/me')).body; renderAccount(); if (S.me.canBuy) upgradeBuyButtons();
    }
    save(new Blob([build(k, FREE_DL)], { type: dlType(k) }), `${baseName()}.first${FREE_DL}s.${k}`);
    track('free_srt_downloaded', { format: k, view: el.view.value, translated: !!S.translated });
    notice(tt('freeDlDone'));
  }
  document.querySelectorAll('[data-dl]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.dl;
    if (!S.paid) { if (k === 'srt' || k === 'vtt') return freeDownload(k); track('download_gated', { format: k }); return openUpsell('download_' + k); }
    track('download_subtitles', { format: k }); save(new Blob([build(k)], { type: dlType(k) }), `${baseName()}.${k}`);
  }));

  // ---------- burn-in export (canvas + MediaRecorder, real time, on device) ----------
  $('exportBtn').onclick = async () => {
    if (!S.paid) { track('download_gated', { format: 'burned_in' }); return openUpsell('export_video'); }
    if (S.busy || !S.isVideo || S.yt || S.subs) return; S.busy = true; notice('');
    const btn = $('exportBtn'); btn.disabled = true;
    const v = document.createElement('video'); v.src = S.url; v.playsInline = true; v.crossOrigin = 'anonymous'; v.preload = 'auto';
    try {
      await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = j; });
      const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
      const W = Math.round(v.videoWidth * scale / 2) * 2, H = Math.round(v.videoHeight * scale / 2) * 2;
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      const stream = c.captureStream(30);
      try { const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); const srcNode = ac.createMediaElementSource(v); const dest = ac.createMediaStreamDestination(); srcNode.connect(dest); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); v._ac = ac; } catch (e) { console.warn('no audio', e); }
      const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
      const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 4_000_000 } : undefined);
      const parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
      const mode = el.view.value; const fs = Math.round(H * (H > W ? 0.045 : 0.055));
      const draw = () => {
        g.drawImage(v, 0, 0, W, H);
        const t = v.currentTime; const s = S.segs.find((x) => t >= x.start && t <= x.end);
        if (s) {
          const lines = cueText(s, mode).split('\n'); g.font = `600 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          const lh = fs * 1.25; let y = H - H * 0.08 - (lines.length - 1) * lh;
          for (const line of lines) { const mw = g.measureText(line).width; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(W / 2 - mw / 2 - fs * 0.35, y - lh / 2, mw + fs * 0.7, lh); g.fillStyle = '#fff'; g.fillText(line, W / 2, y); y += lh; }
        }
        progress(tt('exporting', { p: Math.round((t / v.duration) * 100) }), t / v.duration);
        if (!v.ended) (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(draw) : requestAnimationFrame(draw));
      };
      const done = new Promise((r) => (rec.onstop = r));
      v.onended = () => setTimeout(() => rec.state !== 'inactive' && rec.stop(), 200);
      await v.play(); rec.start(1000); draw();
      await done;
      const blob = new Blob(parts, { type: mime || 'video/webm' });
      save(blob, `${baseName()}.captioned.${(mime || 'webm').includes('mp4') ? 'mp4' : 'webm'}`);
      progress(tt('done', { s: Math.round(v.duration) }), 1);
    } catch (e) { console.error(e); show(el.progress, false); notice(tt('genericError'), 'err'); }
    finally { v.pause(); v._ac && v._ac.close(); S.busy = false; btn.disabled = false; }
  };
})();
