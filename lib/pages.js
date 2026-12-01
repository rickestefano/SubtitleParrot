import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { LANGS } from './languages.js';
import { SUBTITLE_IN, TRANSLATE_SRT, NAME, CODE } from './seo-data.js';
import { ARTICLES } from './articles.js';
import { policyMeta, termsHtml, privacyHtml, refundHtml, copyrightHtml, pricingIntro, updatedOn } from './legal-copy.js';
import { listingCopy, PACKS as LL_PACKS, COUNTRIES as LL_COUNTRIES, LANG_OPTS as LL_LANGS, LISTING_SLUG } from './listing-copy.js';
const listingBuyLive = () => !!(config.paymentsLive && process.env.DODO_API_KEY && ['basic', 'standard', 'premium'].every((k) => (config.dodo.listingProducts?.[config.dodo.env] || {})[k]));

const LOCALES = ['en', 'es', 'pt'];
const T = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(fs.readFileSync(new URL(`../i18n/${l}.json`, import.meta.url)))]));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fill = (s) => String(s).replaceAll('{brand}', config.brand);
const ASSET_V = Date.now().toString(36);
const localePath = (l) => (l === 'en' ? '/' : `/${l}/`);

const legalPath = (locale, kind) => (locale === 'en' ? `/${kind}` : `/${locale}/${kind}`);
const money = (locale, n) => (locale === 'en' ? '$' : 'US$') + n;
const tpl = (s, vars) => Object.entries(vars).reduce((out, [k, v]) => out.replaceAll('{' + k + '}', String(v)), s);
const operatorLine = (locale) => tpl(T[locale].operatorLine, { brand: config.brand });
const savePct = () => { const { pro, annual } = config.plans; return Math.round((1 - annual.priceUsd / (pro.priceUsd * 12)) * 100); };
const priceVars = (locale) => { const { single, pro, annual, packs } = config.plans; return { single: money(locale, single.priceUsd), pro: money(locale, pro.priceUsd), annual: money(locale, annual.priceUsd), pack: money(locale, packs[0].priceUsd) }; };
function planFeats(t, locale) {
  const { free, single, pro, annual, packs } = config.plans;
  return {
    free: [tpl(t.featFreePreview, { n: free.previewMinutes }), tpl(t.featFreeDaily, { n: free.previewsPerDay }), t.featFreeEditor, t.featFreeDl, t.featFreeNoDl],
    single: [tpl(t.featSingleLen, { n: single.maxMinutes }), t.featSingleDl, t.featSingleTr, t.featSingleOnce],
    pro: [tpl(t.featProMinutes, { n: pro.minutes }), t.featProTr, t.featProDl, t.featProPriority],
    annual: [tpl(t.featAnnualMonthly, { price: money(locale, annual.monthlyUsd) }), tpl(t.featAnnualMinutes, { n: annual.minutes }), t.featAnnualSame],
    pack: [t.featPackNever, t.featPackPayOnce, ...packs.map((p) => tpl(t.packItem, { price: money(locale, p.priceUsd), n: p.minutes }))],
  };
}
function planDescs(t, locale) {
  const { free, single, pro, annual, packs } = config.plans;
  const list = packs.map((p) => tpl(t.packItem, { price: money(locale, p.priceUsd), n: p.minutes }));
  const last = list[list.length - 1];
  const head = list.slice(0, -1).join(', ');
  const packsTxt = list.length > 1 ? `${head} ${t.andWord} ${last}` : list[0];
  return {
    free: tpl(t.freeDesc, { n: free.previewMinutes }),
    single: tpl(t.singleDesc, { n: single.maxMinutes }),
    pro: tpl(t.proDesc, { n: pro.minutes }),
    annual: tpl(t.annualDesc, { price: money(locale, annual.monthlyUsd) }),
    pack: tpl(t.packDesc, { packs: packsTxt }),
    packPrice: `${money(locale, packs[0].priceUsd)}–${packs[packs.length - 1].priceUsd}`,
    singlePrice: money(locale, single.priceUsd),
    proPrice: money(locale, pro.priceUsd),
    annualPrice: money(locale, annual.priceUsd),
    freePrice: money(locale, free.priceUsd),
  };
}
function policyCtx(locale) {
  const email = config.contactEmail;
  const contact = email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : '';
  const { free, single, pro, annual, packs } = config.plans;
  return {
    brand: esc(config.brand),
    contact,
    email,
    operatorLine: esc(operatorLine(locale)),
    previewMin: free.previewMinutes,
    previewsPerDay: free.previewsPerDay,
    singlePrice: money(locale, single.priceUsd),
    singleMax: single.maxMinutes,
    proPrice: money(locale, pro.priceUsd),
    proMin: pro.minutes,
    annualPrice: money(locale, annual.priceUsd),
    annualMonthly: money(locale, annual.monthlyUsd),
    packs,
    money: (n) => money(locale, n),
    pricingHref: legalPath(locale, 'pricing'),
    refundHref: legalPath(locale, 'refund'),
    privacyHref: legalPath(locale, 'privacy'),
    termsHref: legalPath(locale, 'terms'),
    copyrightHref: legalPath(locale, 'copyright'),
  };
}
// Buy CTAs: real buttons only when config.paymentsLive; otherwise a "Coming soon" placeholder that app.js
// upgrades to buttons for allowlisted test accounts (PAYTEST_EMAILS). data-buy lists the plan keys.
const buyLabel = (t, k) => (k === 'pro' || k === 'annual' ? t.subscribeBtn : k === 'single' ? t.buyBtn : tpl(t.buyPackBtn, { n: k.replace('pack', '') }));
const buyButtons = (t, keys, cls) => keys.map((k) => `<button type="button" class="btn ${cls}" data-plan="${k}">${esc(buyLabel(t, k))}</button>`).join('');
const soonBtn = (t, keys = [], cls = 'block') => config.paymentsLive
  ? `<span class="buy-row" data-buy="${keys.join(',')}">${buyButtons(t, keys, cls + ' primary')}</span>`
  : `<span class="btn ${cls} soon" aria-disabled="true" data-buy="${keys.join(',')}" data-ga-event="click_pricing">${t.comingSoon}</span>`;
function plansGrid(t, locale, lp) {
  const feats = planFeats(t, locale);
  const d = planDescs(t, locale);
  const { annual, packs } = config.plans;
  const usd = (p) => (/US/.test(p) ? p : `${p}<span class="cur">USD</span>`);
  const plan = (cls, name, price, per, desc, featList, cta, aud, extra = '') => `<div class="plan ${cls}"><h3>${name}</h3>${aud ? `<p class="aud">${esc(aud)}</p>` : ''}<p class="price">${usd(price)}${per ? `<small>${per}</small>` : ''}</p><p class="pdesc">${esc(desc)}</p><ul>${featList.map((f) => f === t.featFreeNoDl ? `<li class="no">${ic('x')}${esc(f)}</li>` : `<li>${ic('check')}${esc(f)}</li>`).join('')}</ul>${cta}${extra}</div>`;
  const annualAlt = `<div class="annual-alt"><span>${esc(tpl(t.orAnnual, { price: money(locale, annual.priceUsd), monthly: money(locale, annual.monthlyUsd), p: savePct() }))}</span>${soonBtn(t, ['annual'], 'sm annual-btn')}</div>`;
  const packItems = packs.map((p) => tpl(t.packItem, { price: money(locale, p.priceUsd), n: p.minutes })).join(' · ');
  return `<div class="plans three">
    ${plan('free', t.freeName, d.freePrice, '', d.free, feats.free, `<a class="btn block" href="${lp}#tool" data-ga-event="click_pricing">${t.freeCta}</a>`)}
    ${plan('hl', t.singleName, d.singlePrice, t.perVideo, d.single, feats.single, soonBtn(t, ['single']), t.audSingle)}
    ${plan('hl', t.proName, d.proPrice, t.perMonth, d.pro, feats.pro, soonBtn(t, ['pro']), t.audPro, annualAlt)}
  </div>
  <div class="packs-row"><div class="pr-txt"><b>${esc(t.packName)}</b> <span>${esc(packItems)}</span><span class="muted small">${esc(t.packsRowSub)}. ${esc(packsVsSingle(t))}</span></div>${soonBtn(t, packs.map((pk) => 'pack' + pk.minutes), 'sm')}</div>`;
}
const packsVsSingle = (t) => tpl(t.packsVsSingle, { n: config.plans.single.maxMinutes, t: config.paidTranslationsPerVideo });
function upsellModal(t, locale) {
  const d = planDescs(t, locale); const { single, pro, annual, packs } = config.plans;
  const row = (name, price, per, note, keys) => `<li><div><b>${esc(name)}</b><span class="muted small">${esc(note)}</span></div><div class="up-price">${price}<small>${per}</small></div>${soonBtn(t, keys, 'sm')}</li>`;
  const packsNote = packs.map((p) => tpl(t.packItem, { price: money(locale, p.priceUsd), n: p.minutes })).join(' · ') + ' · ' + t.featPackNever;
  return `<dialog id="upsell" class="upsell" aria-labelledby="upTitle">
  <form method="dialog" class="up-x"><button class="icon-btn" value="close" aria-label="${esc(t.upClose)}">×</button></form>
  <span class="eyebrow sm">${ic('download')}${esc(t.download)}</span>
  <h2 id="upTitle">${esc(t.upTitle)}</h2>
  <p class="muted">${esc(t.upSub)}</p>
  <ul class="up-list">
    ${row(t.singleName, d.singlePrice, t.perVideo, tpl(t.featSingleLen, { n: single.maxMinutes }) + ' · ' + t.featSingleDl, ['single'])}
    ${row(t.proName, d.proPrice, t.perMonth, tpl(t.featProMinutes, { n: pro.minutes }) + ' · ' + t.featProTr, ['pro'])}
    ${row(t.annualName, d.annualPrice, t.perYear, tpl(t.featAnnualMonthly, { price: money(locale, annual.monthlyUsd) }) + ' · ' + tpl(t.saveBadge, { p: savePct() }), ['annual'])}
    ${row(t.packName, d.packPrice, '', packsNote, packs.map((pk) => 'pack' + pk.minutes))}
  </ul>
  <p class="small muted up-note">${esc(packsVsSingle(t))}</p>
  <p class="small up-foot"><span>${ic('check')}${esc(t.upFull)}</span><a href="${legalPath(locale, 'pricing')}" data-ga-event="click_pricing">${esc(t.upSeeAll)} →</a></p>
</dialog>`;
}

// ---------- inline icons (stroke, 24x24) ----------
const P = {
  wave: '<path d="M3 12h1M7 8v8M11 4v16M15 7v10M19 10v4M21 12h0"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  captions: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 12h4M13 12h4M7 15.5h7M16 15.5h1"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  yt: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10.5 9.5l4 2.5-4 2.5z" fill="currentColor"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  x: '<path d="M7 7l10 10M17 7L7 17"/>',
};
const ic = (n, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const logoMark = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg" gradientUnits="userSpaceOnUse" x1="4" y1="2" x2="60" y2="62"><stop offset="0" stop-color="#8b5cf6"/><stop offset=".55" stop-color="#ec4899"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#lg)"/><path d="M22.5 19.6C16.5 18.6 12.2 14.6 11 8.6 16.6 11.4 22 12.6 28.6 18.2zM17.4 24C13 22.6 10.4 19.6 9.6 15.8 13.6 17.6 17.4 18.4 21.6 20.6z" fill="#fff"/><circle cx="27" cy="31" r="13" fill="#fff"/><path d="M35.6 21C45 19.8 50.6 26 49 35.2 47.6 32.2 44.6 30.6 40 31.1z" fill="#1e1338"/><path d="M39.6 32.2c3.4 0 5.4 1.5 5.4 3.4-2.5 1.3-5 .6-6.4-.9z" fill="#3d2a63"/><circle cx="32" cy="26" r="3" fill="#1e1338"/><circle cx="33" cy="25" r="1" fill="#fff"/><circle cx="22" cy="34" r="3.6" fill="#f9a8d4"/><rect x="15" y="48" width="34" height="5" rx="2.5" fill="#fff"/><rect x="22" y="55.5" width="20" height="4" rx="2" fill="#fff" opacity=".7"/></svg>`;
// Wordmark: highlight the last CamelCase word, e.g. Subtitle<span>Parrot</span> (rename via BRAND_NAME)
const wordmark = () => { const b = esc(config.brand); const m = b.match(/^(.+?)([A-Z][a-z]+)$/); return m ? `${m[1]}<span>${m[2]}</span>` : b; };

// GA4 with Google Consent Mode v2, "basic" setup: nothing is requested from Google until the visitor
// clicks Accept (analytics_storage granted). ad_storage / ad_user_data / ad_personalization stay denied.
// gtag() is always defined, so funnel events queue in dataLayer and are sent only after consent.
function gaSnippet() {
  const id = config.gaMeasurementId;
  if (!id) return '';
  const safe = JSON.stringify(esc(id));
  return `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
(function(){var K='sp_consent',ID=${safe},c=null,loaded=false;try{c=localStorage.getItem(K)}catch(e){}
gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
gtag('set','ads_data_redaction',true);
function load(){if(loaded)return;loaded=true;var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+ID;document.head.appendChild(s);}
function grant(){gtag('consent','update',{analytics_storage:'granted'});load();}
if(c==='granted')grant();
gtag('js',new Date());gtag('config',ID,{anonymize_ip:true,allow_google_signals:false,allow_ad_personalization_signals:false});
window.spConsentState=c;
window.spConsent=function(v){try{localStorage.setItem(K,v)}catch(e){}window.spConsentState=v;
if(v==='granted')grant();else{gtag('consent','update',{analytics_storage:'denied'});
document.cookie.split(';').forEach(function(x){var n=x.split('=')[0].trim();if(/^_ga/.test(n)){['','.'+location.hostname,location.hostname].forEach(function(d){document.cookie=n+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'+(d?';domain='+d:'')})}})}
var b=document.getElementById('ck');if(b)b.hidden=true;};})();</script>
`;
}
const CK = {
  en: { text: 'We use Google Analytics cookies only if you accept, to see which pages and features are used. No ads, no selling of data.', accept: 'Accept', reject: 'Reject', more: 'Privacy', settings: 'Cookie settings', label: 'Cookie consent' },
  es: { text: 'Usamos cookies de Google Analytics solo si aceptas, para ver qué páginas y funciones se usan. Sin anuncios y sin vender datos.', accept: 'Aceptar', reject: 'Rechazar', more: 'Privacidad', settings: 'Configurar cookies', label: 'Consentimiento de cookies' },
  pt: { text: 'Usamos cookies do Google Analytics só se você aceitar, para ver quais páginas e recursos são usados. Sem anúncios e sem venda de dados.', accept: 'Aceitar', reject: 'Recusar', more: 'Privacidade', settings: 'Configurar cookies', label: 'Consentimento de cookies' },
};
function consentBanner(locale) {
  if (!config.gaMeasurementId) return '';
  const c = CK[locale] || CK.en;
  return `<div id="ck" class="ck" role="region" aria-label="${esc(c.label)}" hidden><p>${esc(c.text)} <a href="${legalPath(locale, 'privacy')}">${esc(c.more)}</a></p><div class="ck-b"><button type="button" class="btn ghost sm" data-ck="denied">${esc(c.reject)}</button><button type="button" class="btn primary sm" data-ck="granted">${esc(c.accept)}</button></div></div>
<script>(function(){var b=document.getElementById('ck');if(!b)return;if(!window.spConsentState)b.hidden=false;document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-ck]');if(t&&window.spConsent)return window.spConsent(t.getAttribute('data-ck'));if(e.target.closest&&e.target.closest('[data-ck-open]')){e.preventDefault();b.hidden=false;}});})();</script>
`;
}
const consentLink = (locale) => (config.gaMeasurementId ? `<a href="#" data-ck-open>${esc((CK[locale] || CK.en).settings)}</a>` : '');

function layout({ locale = 'en', title, desc, path, body, jsonld, alternates, preset, pageKey, noindex }) {
  const t = T[locale];
  const url = config.baseUrl + path;
  const alt = alternates ? alternates.map((a) => `<link rel="alternate" hreflang="${a.hreflang}" href="${config.baseUrl}${a.path}">`).join('\n') : '';
  const strings = { ...t, faq: undefined, facts: undefined };
  const lp = localePath(locale);
  const locHref = (l) => (pageKey ? legalPath(l, pageKey) : localePath(l));
  const pricingHref = pageKey ? legalPath(locale, 'pricing') : `${lp}#pricing`;
  const mail = config.contactEmail;
  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">${noindex ? '\n<meta name="robots" content="noindex">' : ''}
${alt}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(config.brand)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${config.baseUrl}/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#08080c" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#fbfaff" media="(prefers-color-scheme: light)">
<meta name="color-scheme" content="dark light">
<script>try{var m=localStorage.getItem('theme');if(m)document.documentElement.dataset.theme=m}catch(e){}</script>
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/favicon-16.png" type="image/png" sizes="16x16">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/inter-latin.woff2?v=1" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css?v=${ASSET_V}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
${gaSnippet()}</head>
<body>
<header class="top"><div class="wrap top-row">
  <a class="logo" href="${lp}" aria-label="${esc(config.brand)}">${logoMark}<b>${wordmark()}</b></a>
  <nav class="nav"><a href="${lp}#features">${t.navFeatures}</a><a href="${lp}#how">${t.navHow}</a><a href="${pricingHref}">${t.navPricing}</a><a href="${lp}#faq">${t.navFaq}</a></nav>
  <div class="top-act">
    <span class="loc">${LOCALES.map((l) => `<a href="${locHref(l)}" hreflang="${T[l].htmlLang}"${l === locale ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`).join('')}</span>
    <button class="icon-btn" id="themeBtn" type="button" aria-label="${esc(t.themeToggle)}" title="${esc(t.themeToggle)}">${ic('sun', 'ic i-sun')}${ic('moon', 'ic i-moon')}</button>
    <a class="btn primary sm cta-top" href="${lp}#tool">${t.navCta}</a>
  </div>
</div></header>
<main>${body}</main>
<footer class="foot"><div class="wrap">
  <div class="foot-grid">
    <div class="foot-brand"><a class="logo" href="${lp}">${logoMark}<b>${wordmark()}</b></a><p>${esc(t.footTagline)}</p><p class="muted small">${esc(t.footerNote)}</p>${mail ? `<p class="small"><a class="foot-mail" href="mailto:${esc(mail)}">${esc(mail)}</a></p>` : ''}<p class="muted small who">${esc(operatorLine(locale))}</p></div>
    <div><h4>${t.footProduct}</h4><a href="${lp}#tool">${t.navTool}</a><a href="${lp}#features">${t.navFeatures}</a><a href="${legalPath(locale, 'pricing')}">${t.navPricing}</a><a href="${lp}#faq">${t.navFaq}</a><a href="${legalPath(locale, LISTING_SLUG)}">${esc(listingCopy(locale).footer)}</a>${config.paymentsLive ? `<a href="${legalPath(locale, 'account')}">${t.navAccount}</a>` : ''}</div>
    <div><h4>${esc(GUIDES_TITLE[locale])}</h4>${FEATURED[locale].slice(0, 5).map((sl) => linkFor(sl)).filter(Boolean).map((x) => `<a href="${x.slug}">${esc(x.link)}</a>`).join('')}</div>
    <div><h4>${t.footLegal}</h4><a href="${legalPath(locale, 'terms')}">${t.footerTerms}</a><a href="${legalPath(locale, 'privacy')}">${t.footerPrivacy}</a><a href="${legalPath(locale, 'refund')}">${t.footerRefund}</a><a href="${legalPath(locale, 'copyright')}">${t.footerCopyright}</a>${consentLink(locale)}</div>
    <div><h4>${t.footLanguages}</h4><a href="/" hreflang="en">English</a><a href="/es/" hreflang="es">Español</a><a href="/pt/" hreflang="pt-BR">Português</a></div>
  </div>
  <details class="seo-box"><summary>${esc(ALL_GUIDES[locale])}</summary><p class="seo-links">${seoLinks(locale)}</p></details>
<nav class="sp-featured" aria-label="Featured on">
    <p class="sp-featured__label">Featured on</p>
    <ul class="sp-featured__list">
      <li><a href="https://fazier.com/launches/subtitleparrot" target="_blank" rel="noopener"><img class="fo-d" src="https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&amp;theme=dark" alt="Fazier" width="85" height="20" loading="lazy"><img class="fo-l" src="https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&amp;theme=light" alt="Fazier" width="85" height="20" loading="lazy"></a></li>
      <li><a href="https://dang.ai" target="_blank" rel="noopener">Dang.ai</a></li>
      <li><a href="https://www.indiehackers.com/product/subtitleparrot" target="_blank" rel="noopener">Indie Hackers</a></li>
      <li><a href="https://www.toolpilot.ai" target="_blank" rel="noopener"><img class="fo-d" src="/images/featured-on-toolpilot.png" alt="ToolPilot" width="91" height="20" loading="lazy"><img class="fo-l" src="/images/featured-on-toolpilot-light.png" alt="ToolPilot" width="91" height="20" loading="lazy"></a></li>
      <!-- PENDING: uncomment after the listing is published, using the live listing URL -->
      <!-- <li><a href="LISTING_URL" target="_blank" rel="noopener">Future Tools</a></li> -->
      <!-- <li><a href="LISTING_URL" target="_blank" rel="noopener">Find AI Tools</a></li> -->
      <!-- <li><a href="LISTING_URL" target="_blank" rel="noopener">Insidr</a></li> -->
      <!-- <li><a href="LISTING_URL" target="_blank" rel="noopener">Launching Next</a></li> -->
      <!-- <li><a href="LISTING_URL" target="_blank" rel="noopener">AI Tools Directory</a></li> -->
      <!-- <li>SaaSHub: official badge from the product page</li> -->
      <!-- <li>AlternativeTo: official code from https://alternativeto.net/badges/</li> -->
      <!-- <li><a href="LISTING_URL" target="_blank" rel="noopener">AI Tool Net</a></li> -->
      <!-- <li>Uneed: official badge after launch (not "Launching Soon")</li> -->
      <!-- <li><a href="LISTING_URL" target="_blank" rel="noopener">Startup Stash</a></li> -->
      <!-- <li>Peerlist: official embed from the Launch Dashboard</li> -->
      <!-- <li>Product Hunt: official Embed code after the post exists</li> -->
    </ul>
  </nav>
  <p class="muted small copy">© ${new Date().getFullYear()} ${esc(config.brand)}</p>
</div></footer>
<script>window.__I18N=${JSON.stringify(strings)};window.__LANGS=${JSON.stringify(LANGS)};window.__PRESET=${JSON.stringify(preset || {})};window.__CFG=${JSON.stringify({ previewSeconds: config.previewSeconds, freeDlSeconds: config.freeDownloadSeconds, brand: config.brand })};</script>
<script src="/app.js?v=${ASSET_V}" defer></script>
${consentBanner(locale)}</body></html>`;
}

// ---------- internal linking (footer, home, related blocks) ----------
const GUIDES_TITLE = { en: 'Translate', es: 'Traducir', pt: 'Traduzir' };
const ALL_GUIDES = { en: 'All guides', es: 'Todas las guías', pt: 'Todos os guias' };
const HOME_GUIDES = {
  en: ['Guides', 'Subtitle and translate your videos', 'Step-by-step guides for translating subtitles, SRT files and YouTube videos, with tips for each language.'],
  es: ['Guías', 'Subtitula y traduce tus videos', 'Guías paso a paso para traducir subtítulos, archivos SRT y videos de YouTube.'],
  pt: ['Guias', 'Legende e traduza seus vídeos', 'Guias passo a passo para traduzir legendas, arquivos SRT e vídeos do YouTube.'],
};
const FEATURED = {
  en: ['/translate-video-subtitles', '/translate-srt-file-online', '/translate-youtube-video-subtitles', '/bilingual-subtitles-generator', '/add-translated-subtitles-to-video', '/translate-srt-english-to-spanish', '/translate-youtube-subtitles-english-to-portuguese', '/translate-srt-english-to-french', '/translate-english-subtitles-to-german', '/translate-english-subtitles-to-japanese', '/translate-english-subtitles-to-hindi', '/translate-english-subtitles-to-arabic'],
  es: ['/es/traducir-subtitulos-de-video', '/es/traducir-video-de-youtube', '/es/traducir-srt-ingles-espanol', '/es/subtitulos-bilingues-ingles-espanol', '/es/incrustar-subtitulos-video', '/es/subtitulos-espanol-youtube'],
  pt: ['/pt/traduzir-legendas-de-video', '/pt/traduzir-video-do-youtube', '/pt/traduzir-legenda-ingles-portugues', '/pt/traduzir-srt-portugues-espanhol', '/pt/gravar-legenda-no-video', '/pt/legendas-portugues-youtube'],
};
const SYN = { traducir: 'translate', traduzir: 'translate', translation: 'translate', subtitulos: 'sub', subtitles: 'sub', subtitle: 'sub', subtitular: 'sub', legendas: 'sub', legenda: 'sub', legendar: 'sub', captions: 'sub', caption: 'sub',
  bilingues: 'bilingual', bilingue: 'bilingual', espanol: 'spanish', espanhol: 'spanish', portugues: 'portuguese', ingles: 'english', incrustar: 'burn', gravar: 'burn', burned: 'burn', video: 'video', videos: 'video', cursos: 'course', curso: 'course', courses: 'course', clips: 'clip', tiktok: 'social', reels: 'social', instagram: 'social', shorts: 'social', vtt: 'srt', transcrever: 'transcribe', audio: 'audio' };
const STOP = new Set(['to', 'in', 'a', 'an', 'the', 'for', 'de', 'do', 'da', 'en', 'no', 'para', 'into', 'em', 'online', 'add', 'sub', 'video', 'vs', 'el', 'al', 'un', 'o', 'e', 'y', 'with', 'one', 'file', 'poner', 'colocar', 'como', 'your']);
const tokens = (s) => new Set(String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean).map((w) => SYN[w] || w).filter((w) => !STOP.has(w)));
let LINKS;
function allLinks() {
  if (LINKS) return LINKS;
  const a = Object.entries(SUBTITLE_IN).map(([slug, d]) => ({ slug: `/subtitle-video-in-${slug}`, locale: 'en', link: `Subtitle video in ${d.name}`, kw: `subtitle video in ${d.name} transcribe` }));
  const b = TRANSLATE_SRT.map(([f, to]) => ({ slug: `/translate-srt-${f}-to-${to}`, locale: 'en', link: `Translate SRT ${NAME[f]} to ${NAME[to]}`, kw: `translate srt subtitles ${f} ${to}` }));
  const c = ARTICLES.map((x) => ({ slug: x.slug, locale: x.locale, link: x.link, kw: `${x.slug} ${x.keyword || ''}` }));
  LINKS = [...a, ...b, ...c].map((x) => ({ ...x, tok: tokens(x.kw) }));
  return LINKS;
}
const linkFor = (slug) => allLinks().find((x) => x.slug === slug);
// Most relevant other pages: shared topic words, same language first; always includes a few translation guides.
function relatedFor(slug, locale, n = 6) {
  const all = allLinks(); const me = all.find((x) => x.slug === slug); const mt = me ? me.tok : new Set();
  const score = (x) => [...x.tok].filter((w) => mt.has(w)).length * 2 + (x.locale === locale ? 3 : 0) + (FEATURED[locale].includes(x.slug) ? 1 : 0);
  const ranked = all.filter((x) => x.slug !== slug).map((x) => [score(x), x]).sort((p, q) => q[0] - p[0] || p[1].slug.localeCompare(q[1].slug)).map((p) => p[1]);
  const pick = ranked.filter((x) => x.locale === locale).slice(0, n);
  return pick.length >= n ? pick : [...pick, ...ranked.filter((x) => !pick.includes(x))].slice(0, n);
}
const RELATED_TITLE = { en: 'Related guides', es: 'Guías relacionadas', pt: 'Guias relacionados' };
function relatedNav(slug, locale) {
  return `<nav class="related" aria-label="${esc(RELATED_TITLE[locale])}"><h2>${esc(RELATED_TITLE[locale])}</h2><ul>${relatedFor(slug, locale).map((x) => `<li><a href="${x.slug}" hreflang="${T[x.locale].htmlLang}">${esc(x.link)}</a></li>`).join('')}</ul></nav>`;
}
function guidesSection(locale) {
  const [eb, h, p] = HOME_GUIDES[locale];
  return `<section id="guides" class="sec wrap guides"><div class="sec-head"><span class="eyebrow sm">${esc(eb)}</span><h2>${esc(h)}</h2><p>${esc(p)}</p></div>
  <ul class="guide-list">${FEATURED[locale].map(linkFor).filter(Boolean).map((x) => `<li><a href="${x.slug}">${esc(x.link)}</a></li>`).join('')}</ul></section>`;
}
function seoLinks(locale = 'en') {
  const all = allLinks();
  return [...all.filter((x) => x.locale === locale), ...all.filter((x) => x.locale !== locale)].map((x) => `<a href="${x.slug}" hreflang="${T[x.locale].htmlLang}">${esc(x.link)}</a>`).join('');
}

// Own sample clip for visitors without a file (public/static/sample-clip.mp4).
const SAMPLE_CLIP = fs.existsSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'static', 'sample-clip.mp4'));
// Demo slot: drop a video at public/static/demo.mp4 (restart the service) and it replaces the illustration.
const DEMO_VIDEO = fs.existsSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'static', 'demo.mp4'));
function toolSection(t) {
  const locale = Object.keys(T).find((l) => T[l] === t) || 'en';
  return `<section id="tool" class="tool">
  <div id="drop" class="drop" tabindex="0" role="button" aria-label="${esc(t.dropTitle)}">
    <input id="file" type="file" accept="video/*,audio/*,.mkv,.mov,.m4a,.mp3,.wav,.ogg,.webm,.flac,.aac,.srt,.vtt" hidden>
    <div class="drop-ic">${ic('upload')}</div>
    <h2>${t.dropTitle}</h2>
    <p class="muted">${t.dropSub}</p>
    <div class="drop-btns"><button class="btn primary" id="chooseBtn" type="button">${t.choose}</button>${SAMPLE_CLIP ? `<button class="btn sample-btn" id="sampleBtn" type="button" data-src="/static/sample-clip.mp4">${ic('film')}${esc(t.sampleBtn)}</button>` : ''}</div>
  </div>
  <form class="yt" id="ytForm" novalidate>
    <div class="yt-or"><span>${t.ytOr}</span></div>
    <div class="yt-row"><span class="yt-ic">${ic('yt')}</span><input id="ytUrl" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="${esc(t.ytPlaceholder)}" aria-label="${esc(t.ytOr)}"><button class="btn" id="ytBtn" type="submit">${t.ytBtn}</button></div>
    <p class="muted small yt-note">${t.ytNote}</p>
  </form>
  <p class="rights-confirm"><label><input type="checkbox" id="rightsOk" name="rightsOk"> <span>${esc(t.rightsConfirm)}</span></label></p>
  <p class="trust priv">${ic('shield')}<span>${esc(t.privacyLine)} <a href="${legalPath(locale, 'privacy')}">${esc(t.privacyLink)}</a></span></p>
  <div id="setup" class="setup panel" hidden>
    <div class="fileinfo"><span class="file-ic">${ic('film')}</span><div><b id="fileName"></b><span id="fileDur" class="muted"></span></div></div>
    <label class="field"><span>${t.spokenLang}</span><select id="srcLang"></select></label>
    <form id="emailGate" class="email-gate" novalidate hidden>
      <b>${esc(t.emailTitle)}</b><p class="muted small">${esc(t.emailSub)}</p>
      <div class="eg-row"><input id="emailInput" type="email" inputmode="email" autocomplete="email" required placeholder="${esc(t.emailPlaceholder)}" aria-label="${esc(t.emailPlaceholder)}"><button class="btn primary" id="emailBtn" type="submit">${esc(t.emailBtn)}</button></div>
    </form>
    <p id="signedAs" class="muted small signed" hidden><span></span> <button type="button" class="linkish" id="signOutBtn">${esc(t.signOut)}</button></p>
    <div class="actions"><button class="btn primary lg" id="startBtn" type="button">${ic('spark')}${t.start}</button><button class="btn ghost" id="resetBtn1" type="button">${t.newFile}</button></div>
  </div>
  <div id="progress" class="progress panel" hidden>
    <div class="proc-head"><div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><span class="ok-ic">${ic('check')}</span>
      <div><b id="procTitle" data-busy="${esc(t.procTitle)}" data-done="${esc(t.readyBadge)}">${t.procTitle}</b><p id="progressText" aria-live="polite"></p></div></div>
    <div class="bar"><i id="barFill"></i></div>
    <p class="muted small proc-hint">${t.procHint}</p>
  </div>
  <div id="notice" class="notice" hidden></div>
  <div id="result" class="result" hidden>
    <div class="preview-banner" id="previewBanner">${ic('spark')}<span>${esc(tpl(t.previewBanner, { m: config.plans.free.previewMinutes }))}</span><button type="button" class="btn sm primary" data-upsell="banner">${esc(t.previewUpgrade)}</button></div>
    <div class="res-grid">
      <div class="res-left">
        <div class="panel player-panel">
          <div class="panel-head"><span class="ph">${ic('film')}${t.panelPreview}</span><span class="pill ok">${ic('check')}${t.readyBadge}</span></div>
          <div class="player-wrap"><div id="ytBox" class="yt-box" hidden><div id="ytPlayer"></div></div><video id="player" controls playsinline></video><audio id="aplayer" controls hidden></audio><div id="overlay" class="overlay"></div></div>
        </div>
        <div class="panel">
          <div class="panel-head"><span class="ph">${ic('globe')}${t.panelTranslate}</span></div>
          <div class="toolbar"><label class="field grow"><span>${t.translateTo}</span><select id="tgtLang"></select></label><button class="btn primary" id="translateBtn" type="button">${t.translate}</button></div>
          <label class="chk"><input type="checkbox" id="bilingual"><span class="sw"></span>${t.bilingual}</label>
        </div>
        <div class="panel">
          <div class="panel-head"><span class="ph">${ic('download')}${t.panelExport}</span><button class="btn ghost sm" id="resetBtn2" type="button">${ic('plus')}${t.newFile}</button></div>
          <div class="toolbar"><label class="field grow"><span>${t.show}</span><select id="viewMode"><option value="orig">${t.original}</option><option value="tr" disabled>${t.translated}</option><option value="both" disabled>${t.both}</option></select></label></div>
          <div class="dl"><span class="dl-l">${t.download}</span><button class="btn sm fmt" data-dl="srt">SRT</button><button class="btn sm fmt" data-dl="vtt">VTT</button><button class="btn sm fmt" data-dl="txt">TXT</button></div>
          <p class="muted small free-dl" id="freeDlNote" hidden>${ic('download')}<span>${esc(t.freeDlLabel)}</span></p>
          <div class="export"><button class="btn sm" id="exportBtn" type="button">${ic('film')}${t.exportVideo}</button><p class="muted small" id="exportHint" data-yt="${esc(t.ytNoExport)}">${t.exportHint}</p></div>
        </div>
      </div>
      <div class="panel editor-panel">
        <div class="panel-head"><div><h3>${t.editorTitle}</h3><p class="muted small">${t.editorHint}</p></div><span class="pill" id="lineCount" data-label="${esc(t.panelLines)}"></span></div>
        <div id="editor" class="editor"></div>
        <button class="btn ghost sm add" id="addLineBtn" type="button">${ic('plus')}${t.addLine}</button>
      </div>
    </div>
  </div>
  ${upsellModal(t, locale)}
</section>`;
}

function demo(t) {
  const bars = Array.from({ length: 48 }, (_, i) => `<i style="--h:${(18 + Math.round(70 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45)))) }%"></i>`).join('');
  const chips = ['EN', 'ES', 'PT', 'FR', 'JA', 'HI', 'DE', 'AR'].map((c, i) => `<span data-i="${i}"${i ? '' : ' class="on"'}>${c}</span>`).join('');
  if (DEMO_VIDEO) return `<div class="hero-demo demo-slot has-video"><div class="demo-glow"></div><video class="demo-video" src="/static/demo.mp4" autoplay muted loop playsinline preload="metadata" aria-label="${esc(t.demoLive)}"></video></div>`;
  return `<div class="hero-demo demo-slot" aria-hidden="true">
  <div class="demo-glow"></div>
  <div class="demo-win">
    <div class="demo-bar"><span class="dots"><i></i><i></i><i></i></span><span class="fname">${ic('film')}interview.mp4</span><span class="live"><b></b>${t.demoLive}</span></div>
    <div class="demo-stage">
      <svg class="scene" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1b5e"/><stop offset=".6" stop-color="#b24a7d"/><stop offset="1" stop-color="#f4a261"/></linearGradient><radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe2a8"/><stop offset="1" stop-color="#ffb36b" stop-opacity="0"/></radialGradient></defs><rect width="640" height="360" fill="url(#sky)"/><circle cx="470" cy="210" r="120" fill="url(#sun)"/><circle cx="470" cy="210" r="46" fill="#ffd7a0"/><path d="M0 260 L110 190 L190 240 L300 160 L420 250 L520 200 L640 250 V360 H0Z" fill="#3b1f4f" opacity=".85"/><path d="M0 300 L140 240 L260 290 L380 230 L520 290 L640 260 V360 H0Z" fill="#1d1233"/><g fill="#0d0a18"><circle cx="190" cy="178" r="38"/><path d="M105 360c0-70 38-118 85-118s85 48 85 118z"/></g></svg>
      <div class="demo-tag"><span id="demoLang">EN</span><span id="demoLangName">English</span></div>
      <div class="demo-sub"><span id="demoSub">Welcome back to the channel!</span></div>
    </div>
    <div class="demo-time"><div class="wave">${bars}</div><div class="playhead"></div></div>
    <div class="demo-chips">${chips}</div>
  </div>
  <div class="demo-card srt"><div class="dc-h">${ic('captions')}${t.demoTranscript} · SRT</div><code>1<br>00:00:01,200 --&gt; 00:00:03,800<br><span id="demoSrt">Welcome back to the channel!</span></code></div>
  <div class="demo-card trn"><span class="spin"></span>${t.demoTranslating} <b id="demoNext">ES</b></div>
</div>`;
}

const WORKS = ['YouTube', 'Vimeo', 'Premiere Pro', 'DaVinci Resolve', 'Final Cut Pro', 'CapCut', 'LinkedIn', 'VLC'];
function marketing(t, lp = '/') {
  const featItems = [['globe', 2], ['wave', 1], ['captions', 3], ['edit', 4], ['shield', 5], ['film', 6]];
  const stepIc = ['upload', 'wave', 'globe', 'download'];
  const locale = Object.keys(T).find((l) => T[l] === t) || 'en';
  return `<section class="works wrap"><p>${t.worksWith}</p><div class="marquee"><div>${[...WORKS, ...WORKS].map((w) => `<span>${w}</span>`).join('')}</div></div></section>
<section class="facts wrap">${t.facts.map(([n, l]) => `<div><b>${esc(tpl(n, priceVars(locale)))}</b><span>${esc(l)}</span></div>`).join('')}</section>
<section id="features" class="sec wrap">
  <div class="sec-head"><span class="eyebrow sm">${t.featEyebrow}</span><h2>${t.featTitle}</h2><p>${t.featSub}</p></div>
  <div class="feat-grid">${featItems.map(([icn, i]) => `<article class="feat f${i}"><div class="feat-ic">${ic(icn)}</div><h3>${t['f' + i + 't']}</h3><p>${t['f' + i]}</p></article>`).join('')}</div>
</section>
<section id="how" class="sec wrap">
  <div class="sec-head"><span class="eyebrow sm">${t.howEyebrow}</span><h2>${t.howTitle}</h2><p>${t.howSub}</p></div>
  <ol class="steps">${[1, 2, 3, 4].map((i) => `<li><div class="step-ic">${ic(stepIc[i - 1])}<b>${i}</b></div><h3>${t['how' + i + 't']}</h3><p>${t['how' + i]}</p></li>`).join('')}</ol>
</section>
<section id="pricing" class="sec wrap">
  <div class="sec-head"><span class="eyebrow sm">${t.pricingEyebrow}</span><h2>${t.pricingTitle}</h2><p>${t.pricingSub}</p></div>
  ${plansGrid(t, locale, lp)}
  <p class="pricing-note muted">${esc(t.pricingMorNote)}</p>
</section>`;
}

function faqSection(t, extra = []) {
  const locale = Object.keys(T).find((l) => T[l] === t) || 'en';
  const items = [...extra, ...t.faq].map(([q, a]) => [tpl(q, priceVars(locale)), tpl(a, priceVars(locale))]);
  return { html: `<section id="faq" class="sec wrap faq"><div class="sec-head left"><span class="eyebrow sm">${t.faqEyebrow}</span><h2>${t.faqTitle}</h2><p>${t.faqSub}</p></div>
  <div class="faq-list">${items.map(([q, a]) => `<details><summary>${esc(q)}<span class="pm">${ic('plus')}</span></summary><p>${esc(a)}</p></details>`).join('')}</div></section>`, items };
}
const ctaBand = (t, lp = '/') => `<section class="wrap"><div class="cta-band"><h2>${t.ctaTitle}</h2><p>${t.ctaSub}</p><a class="btn primary lg" href="${lp}#tool">${ic('spark')}${t.ctaBtn}</a></div></section>`;
const faqLd = (items) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const appLd = () => ({ '@context': 'https://schema.org', '@type': 'WebApplication', name: config.brand, url: config.baseUrl, applicationCategory: 'MultimediaApplication', operatingSystem: 'Any (web browser)', offers: appOffers() });
function appOffers() {
  const { free, single, pro, annual, packs } = config.plans;
  const o = (name, price, extra = {}) => ({ '@type': 'Offer', name, price: String(price), priceCurrency: 'USD', ...extra });
  return [
    o('Free preview (first 2 minutes)', free.priceUsd),
    o(`Single video (up to ${single.maxMinutes} min)`, single.priceUsd),
    o(`Pro monthly (${pro.minutes} min/month)`, pro.priceUsd, { priceSpecification: { '@type': 'UnitPriceSpecification', price: String(pro.priceUsd), priceCurrency: 'USD', unitCode: 'MON', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' } } }),
    o(`Pro annual (${annual.minutes} min/month)`, annual.priceUsd, { priceSpecification: { '@type': 'UnitPriceSpecification', price: String(annual.priceUsd), priceCurrency: 'USD', unitCode: 'ANN', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'ANN' } } }),
    ...packs.map((p) => o(`Credit pack ${p.minutes} min (never expires)`, p.priceUsd)),
  ];
}

function hero(t, h1a, h1b, sub) {
  return `<section class="hero"><div class="hero-bg" aria-hidden="true"></div>
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <span class="eyebrow"><span class="pulse"></span>${esc(t.eyebrow)}</span>
      <h1${h1b ? '' : ' class="h1-article"'}>${esc(h1a)}${h1b ? ` <span class="grad">${esc(h1b)}</span>` : ''}</h1>
      <p class="lead">${esc(sub)}</p>
      ${toolSection(t)}
    </div>
    ${demo(t)}
  </div></section>`;
}

const ALTS = LOCALES.map((l) => ({ hreflang: T[l].htmlLang, path: localePath(l) })).concat([{ hreflang: 'x-default', path: '/' }]);

function home(locale) {
  const t = T[locale]; const lp = localePath(locale);
  const f = faqSection(t);
  return layout({ locale, title: fill(t.metaTitle), desc: t.metaDesc, path: lp, alternates: ALTS, jsonld: [appLd(), faqLd(f.items)],
    body: hero(t, t.heroTitleA, t.heroTitleB, t.heroSub) + marketing(t, lp) + guidesSection(locale) + f.html + ctaBand(t, lp) });
}

function subtitleIn(slug, d) {
  const t = T.en; const n = d.name;
  const extra = [[`Can I subtitle a ${n} video for free?`, `Yes. Upload your ${n} video, choose ${n} as the spoken language (or leave auto-detect) and preview the first 2 minutes of ${n} subtitles for free (1 preview per day, no sign-up), including a free SRT/VTT of the first 60 seconds. Full-length SRT or VTT downloads are part of the paid plans, from ${money('en', config.plans.single.priceUsd)} per video.`],
    [`Can I translate ${n} subtitles to English?`, `Yes. After transcription, pick English (or any of 40+ languages) and click Translate. You can also make bilingual ${n} + English captions.`]];
  const f = faqSection(t, extra);
  const body = hero(t, `Subtitle video in ${n}:`, `AI ${n} captions`, `Upload a ${n} video or audio file and get accurate, timed ${n} subtitles in minutes. Edit them, translate them and download SRT or VTT. Free 2-minute preview.`)
    + `<section class="wrap prose"><h2>How to add ${n} subtitles to a video</h2><ol><li>Drop your video or audio file above. Only the audio is extracted and uploaded.</li><li>Select <strong>${n}</strong> as the spoken language, or keep auto-detect.</li><li>Click <em>Generate subtitles</em> and review each line in the editor.</li><li>Download <strong>${n} SRT</strong> or VTT and upload it to YouTube, TikTok, Vimeo or your editor.</li></ol><p>${esc(d.note)}</p><p>Tip: keep each subtitle line short (around 40 characters) so viewers can read comfortably, and check names and brand terms before publishing.</p>${relatedNav(`/subtitle-video-in-${slug}`, 'en')}</section>`
    + marketing(t) + f.html + ctaBand(t);
  return layout({ title: `Subtitle Video in ${n} – AI ${n} Subtitles (SRT/VTT) | ${config.brand}`, desc: `Online tool to subtitle videos in ${n}. AI transcription, editor, translation to 40+ languages and SRT/VTT download. Free 2-minute preview, video stays on your device.`,
    path: `/subtitle-video-in-${slug}`, jsonld: [appLd(), faqLd(f.items)], preset: { src: d.code }, body });
}

function translateSrt(from, to) {
  const t = T.en; const a = NAME[from], b = NAME[to];
  const extra = [[`How do I translate an SRT file from ${a} to ${b}?`, `Drop your ${a} .srt or .vtt file into the tool above (or a video or audio file if you don't have subtitles yet), choose ${b} and click Translate. Timings stay exactly the same, and on paid plans you can download the ${b} SRT. The free preview loads the subtitles from the first 2 minutes of the file.`],
    [`Can I keep both ${a} and ${b} on screen?`, `Yes. Tick "Bilingual" to export captions with the ${a} line and the ${b} line together.`]];
  const f = faqSection(t, extra);
  const body = hero(t, 'Translate subtitles', `from ${a} to ${b}`, `Upload your ${a} SRT or VTT file (or create ${a} subtitles from any video), translate them to ${b} with AI while keeping every timestamp, and download SRT or VTT. Bilingual ${a}–${b} captions included.`)
    + `<section class="wrap prose"><h2>${a} to ${b} subtitle translation, step by step</h2><ol><li>Drop your ${a} <strong>.srt or .vtt</strong> file above. No subtitles yet? Drop the ${a} video or audio instead (only the audio is uploaded).</li><li>Load or generate the ${a} subtitles and fix any word in the editor.</li><li>Choose <strong>${b}</strong> and click <em>Translate</em>. The timing of each line is preserved.</li><li>Download the ${b} SRT, or tick <em>Bilingual</em> for ${a} + ${b} captions.</li></ol><p>Machine translation is a fast first draft. For important content, ask a fluent ${b} speaker to review idioms, jokes and names.</p>${relatedNav(`/translate-srt-${from}-to-${to}`, 'en')}</section>`
    + marketing(t) + f.html + ctaBand(t);
  return layout({ title: `Translate SRT ${a} to ${b} – AI Subtitle Translator | ${config.brand}`, desc: `Translate an SRT or VTT file from ${a} to ${b} online. Keep timings, edit lines, make bilingual captions and download SRT/VTT. Free 2-minute preview.`,
    path: `/translate-srt-${from}-to-${to}`, jsonld: [appLd(), faqLd(f.items)], preset: { src: CODE[from], tgt: CODE[to] }, body });
}

// Hand-written SEO articles (content/seo/*.md). No prices on these pages (copy or JSON-LD).
const appLdNoOffers = () => ({ '@context': 'https://schema.org', '@type': 'WebApplication', name: config.brand, url: config.baseUrl, applicationCategory: 'MultimediaApplication', operatingSystem: 'Any (web browser)' });
function articlePage(a) {
  const t = T[a.locale]; const lp = localePath(a.locale);
  const faqHtml = a.faq.length ? `<section id="faq" class="sec wrap faq"><div class="sec-head left"><span class="eyebrow sm">${t.faqEyebrow}</span><h2>${esc(a.faqTitle || t.faqTitle)}</h2></div>
  <div class="faq-list">${a.faq.map(([q, ans]) => `<details><summary>${esc(q)}<span class="pm">${ic('plus')}</span></summary><p>${esc(ans)}</p></details>`).join('')}</div></section>` : '';
  const body = hero(t, a.h1, '', a.lead)
    + `<article class="wrap prose article">${a.html}
  ${relatedNav(a.slug, a.locale)}</article>`
    + faqHtml + ctaBand(t, lp);
  // hreflang: articles sharing hreflang_group are translations of each other (x-default = English version)
  const grp = a.group ? ARTICLES.filter((x) => x.group === a.group) : [];
  const alternates = grp.length > 1 ? grp.map((x) => ({ hreflang: T[x.locale].htmlLang, path: x.slug })).concat((grp.find((x) => x.locale === 'en') ? [{ hreflang: 'x-default', path: grp.find((x) => x.locale === 'en').slug }] : [])) : undefined;
  return layout({ locale: a.locale, title: a.title, desc: a.desc, path: a.slug, alternates, jsonld: [appLdNoOffers(), ...(a.faq.length ? [faqLd(a.faq)] : [])], preset: a.preset, body });
}

function legalLinks(locale, current) {
  const t = T[locale];
  const items = [
    ['terms', t.footerTerms],
    ['privacy', t.footerPrivacy],
    ['refund', t.footerRefund],
    ['copyright', t.footerCopyright],
    ['pricing', t.navPricing],
  ];
  return `<nav class="legal-links">${items.map(([k, label]) => k === current ? `<span aria-current="page">${esc(label)}</span>` : `<a href="${legalPath(locale, k)}">${esc(label)}</a>`).join('')}</nav>`;
}

function legalAlts(kind) {
  return LOCALES.map((l) => ({ hreflang: T[l].htmlLang, path: legalPath(l, kind) })).concat([{ hreflang: 'x-default', path: `/${kind}` }]);
}

function policyPage(kind, locale) {
  const ctx = policyCtx(locale);
  const meta = policyMeta(kind, locale, config.brand);
  const updated = updatedOn(locale);
  const last = locale === 'es' ? 'Última actualización' : locale === 'pt' ? 'Última atualização' : 'Last updated';
  const bodyInner = kind === 'terms' ? termsHtml(locale, ctx)
    : kind === 'refund' ? refundHtml(locale, ctx)
    : kind === 'copyright' ? copyrightHtml(locale, ctx)
    : privacyHtml(locale, ctx);
  const h1 = kind === 'privacy' ? `<h1>${esc(meta.h1)}</h1>` : `<h1>${esc(meta.h1)}</h1>`;
  return layout({
    locale, title: meta.title, desc: meta.desc, path: legalPath(locale, kind),
    alternates: legalAlts(kind), pageKey: kind,
    body: `<section class="wrap prose legal">${h1}<p class="muted">${esc(last)}: ${esc(updated)}</p>${bodyInner}${legalLinks(locale, kind)}</section>`,
  });
}

function pricingPage(locale) {
  const t = T[locale];
  const lp = localePath(locale);
  const ctx = policyCtx(locale);
  const meta = policyMeta('pricing', locale, config.brand);
  const intro = pricingIntro(locale, ctx);
  const packRows = config.plans.packs.map((pk) => `<tr><td>${esc(money(locale, pk.priceUsd))}</td><td>${pk.minutes}</td></tr>`).join('');
  const body = `<section class="wrap prose legal">
  <h1>${esc(meta.h1)}</h1>
  <p class="muted">${esc(intro.last)}: ${esc(updatedOn(locale))}</p>
  <p>${esc(intro.lead)}</p>
  <p>${esc(intro.mor)}</p>
</section>
<section class="wrap pricing-page">
  ${plansGrid(t, locale, lp)}
</section>
<section class="wrap prose legal pack-block">
  <h2>${esc(intro.packsTitle)}</h2>
  <p>${esc(intro.packsSub)}</p>
  <table class="pack-table"><thead><tr><th>${esc(intro.colPrice)}</th><th>${esc(intro.colMinutes)}</th></tr></thead><tbody>${packRows}</tbody></table>
  ${intro.notes}
  ${legalLinks(locale, 'pricing')}
</section>`;
  return layout({
    locale, title: meta.title, desc: meta.desc, path: legalPath(locale, 'pricing'),
    alternates: legalAlts('pricing'), pageKey: 'pricing', body,
  });
}

function accountPage(locale) {
  const t = T[locale];
  const body = `<section class="wrap prose legal acct" id="acctPage" data-pricing="${legalPath(locale, 'pricing')}" data-home="${localePath(locale)}">
  <h1>${esc(t.acctTitle)}</h1>
  <form id="acctEmailForm" class="email-gate" novalidate hidden>
    <b>${esc(t.acctSignedOut)}</b>
    <div class="eg-row"><input id="acctEmail" type="email" inputmode="email" autocomplete="email" required placeholder="${esc(t.emailPlaceholder)}" aria-label="${esc(t.emailPlaceholder)}"><button class="btn primary" type="submit">${esc(t.emailBtn)}</button></div>
  </form>
  <div id="acctBox" hidden>
    <p class="muted" id="acctWho"></p>
    <table class="pack-table acct-table"><tbody>
      <tr><th>${esc(t.acctPlan)}</th><td id="acctPlan"></td></tr>
      <tr><th>${esc(t.acctMinutes)}</th><td id="acctMinutes"></td></tr>
      <tr><th>${esc(t.acctCredits)}</th><td id="acctCredits"></td></tr>
    </tbody></table>
    <p class="acct-act"><a class="btn primary" href="${localePath(locale)}#tool">${esc(t.successCta)}</a> <a class="btn" href="${legalPath(locale, 'pricing')}">${esc(t.acctBuyMore)}</a> <button class="btn ghost" type="button" id="acctPortal" hidden>${esc(t.acctManage)}</button></p>
  </div>
</section>`;
  return layout({ locale, title: `${t.acctTitle} · ${config.brand}`, desc: t.acctTitle, path: legalPath(locale, 'account'), pageKey: 'account', body, noindex: true });
}
function successPage(locale) {
  const t = T[locale];
  const body = `<section class="wrap prose legal acct" id="successPage" data-account="${legalPath(locale, 'account')}">
  <h1 id="sTitle">${esc(t.successTitle)}</h1>
  <p id="sText" aria-live="polite">${esc(t.successWaiting)}</p>
  <div class="bar indet" id="sBar"><i></i></div>
  <p class="acct-act" id="sAct" hidden><a class="btn primary" href="${localePath(locale)}#tool">${esc(t.successCta)}</a> <a class="btn" href="${legalPath(locale, 'account')}">${esc(t.acctTitle)}</a></p>
</section>`;
  return layout({ locale, title: `${t.successTitle} · ${config.brand}`, desc: t.successTitle, path: legalPath(locale, 'checkout/success'), pageKey: 'checkout/success', body, noindex: true });
}

function listingPackGrid(locale) {
  const c = listingCopy(locale);
  const usd = (n) => (locale === 'en' ? `$${n}` : `US$${n}`) + '<span class="cur">USD</span>';
  const live = listingBuyLive();
  const mail = config.contactEmail;
  const feat = (pack) => {
    const p = LL_PACKS[pack];
    return [
      p.listings === 1 ? c.featListings1 : c.featListingsN.replace('{n}', String(p.listings)),
      p.languages === 1 ? c.featLang1 : c.featLang2,
      c.featDays.replace('{n}', String(p.days)),
      c.featReview,
      c.featPaste,
    ];
  };
  const cta = (pack) => live
    ? `<button type="button" class="btn primary block" data-listing-pack="${pack}">${esc(c.buy)}</button>`
    : (mail ? `<a class="btn block" href="mailto:${esc(mail)}?subject=${encodeURIComponent('Listing localization: ' + pack)}">${esc(c.contact)}</a>` : '');
  const card = (pack, cls) => {
    const p = LL_PACKS[pack];
    return `<div class="plan ${cls}"><h3>${esc(c.packNames[pack])}</h3><p class="price">${usd(p.priceUsd)}<small>${esc(c.perOrder)}</small></p><p class="pdesc">${esc(c.packDesc[pack])}</p><ul>${feat(pack).map((f) => `<li>${ic('check')}${esc(f)}</li>`).join('')}</ul>${cta(pack)}</div>`;
  };
  return `<div class="plans three">${card('basic', '')}${card('standard', 'hl')}${card('premium', '')}</div>`;
}
function listingIntakeForm(locale, thanks) {
  const c = listingCopy(locale);
  const mail = config.contactEmail || '';
  const opts = (rows, empty) => (empty ? `<option value="">${esc(empty)}</option>` : '') + rows.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  const packOpts = ['basic', 'standard', 'premium'].map((k) => `<option value="${k}">${esc(c.packNames[k])} · ${locale === 'en' ? '$' : 'US$'}${LL_PACKS[k].priceUsd}</option>`).join('');
  return `<form id="llForm" class="ll-form email-gate" novalidate data-ok="${esc(c.formOk)}" data-err="${esc(c.formErr.replace('{email}', mail))}" data-need="${esc(c.formNeed)}" data-sending="${esc(c.sending)}">
  <b>${esc(c.formTitle)}</b>
  <label class="field">${esc(c.labelEmail)}<input name="email" type="email" inputmode="email" autocomplete="email" required placeholder="${esc((T[locale] || T.en).emailPlaceholder)}"></label>
  <label class="field">${esc(c.labelPack)}<select name="pack" required>${packOpts}</select></label>
  <label class="field">${esc(c.labelCountry)}<select name="country" required><option value="" disabled selected></option>${opts(LL_COUNTRIES[locale] || LL_COUNTRIES.en)}</select></label>
  <label class="field">${esc(c.labelLang)}<select name="language" required>${opts(LL_LANGS[locale] || LL_LANGS.en)}</select></label>
  <label class="field">${esc(c.labelLang2)}<select name="language2"><option value="">${esc(c.lang2None)}</option>${opts(LL_LANGS[locale] || LL_LANGS.en)}</select></label>
  <label class="field">${esc(c.labelListings)}<textarea name="listings" required rows="8" placeholder="${esc(c.listingsPh)}" maxlength="50000"></textarea></label>
  <label class="field">${esc(c.labelKeywords)}<input name="keywords" type="text" maxlength="500" placeholder="${esc(c.keywordsPh)}"></label>
  <div class="ll-hp" aria-hidden="true"><input name="company" type="text" tabindex="-1" autocomplete="off"></div>
  <p class="notice err" id="llErr" hidden></p>
  <p class="notice ok" id="llOk" hidden></p>
  <button class="btn primary" type="submit">${esc(c.submit)}</button>
</form>`;
}
function listingPage(locale) {
  const c = listingCopy(locale);
  const mail = config.contactEmail || '';
  const fillMail = (s) => s.replaceAll('{email}', mail);
  const faqHtml = c.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('');
  const body = `<section class="wrap prose legal ll-page">
  <h1>${esc(c.h1)}</h1>
  <p class="lead">${esc(c.lead)}</p>
  <p>${esc(c.markets)}</p>
</section>
<section class="wrap ll-packs" id="packages">
  <div class="sec-head left"><h2>${esc(c.packsTitle)}</h2></div>
  ${listingPackGrid(locale)}
  <p class="muted small ll-mor">${esc(c.morNote)}</p>
</section>
<section class="wrap prose legal">
  <h2>${esc(c.sendTitle)}</h2>
  <p>${esc(fillMail(c.sendBody))}</p>
  <h2>${esc(c.getTitle)}</h2>
  <p>${esc(c.getBody)}</p>
  <h2>${esc(c.faqTitle)}</h2>
  ${faqHtml}
  <p class="ll-sign">${esc(c.sign)}</p>
</section>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'Service', name: c.h1, description: c.desc, provider: { '@type': 'Organization', name: config.brand, email: mail || undefined, url: config.baseUrl }, areaServed: ['US', 'GB', 'ES', 'MX', 'BR'], offers: Object.entries(LL_PACKS).map(([k, p]) => ({ '@type': 'Offer', name: c.packNames[k], price: String(p.priceUsd), priceCurrency: 'USD' })) },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: c.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  return layout({
    locale, title: c.title, desc: c.desc, path: legalPath(locale, LISTING_SLUG),
    alternates: legalAlts(LISTING_SLUG), pageKey: LISTING_SLUG, body, jsonld,
  });
}
function listingThanksPage(locale) {
  const c = listingCopy(locale);
  const mail = config.contactEmail || '';
  const body = `<section class="wrap prose legal ll-page" id="llThanks">
  <h1>${esc(c.thanksH1)}</h1>
  <p>${esc(c.thanksLead.replaceAll('{email}', mail))}${mail ? ` <a href="mailto:${esc(mail)}">${esc(mail)}</a>.` : ''}</p>
  ${listingIntakeForm(locale, true)}
  <p class="ll-sign">${esc(c.sign)}</p>
</section>`;
  return layout({
    locale, title: c.thanksTitle, desc: c.thanksH1, path: legalPath(locale, LISTING_SLUG + '/thanks'),
    alternates: legalAlts(LISTING_SLUG + '/thanks'), pageKey: LISTING_SLUG + '/thanks', body, noindex: true,
  });
}

export function buildPages() {
  const pages = new Map();
  for (const l of LOCALES) pages.set(localePath(l), home(l));
  for (const [slug, d] of Object.entries(SUBTITLE_IN)) pages.set(`/subtitle-video-in-${slug}`, subtitleIn(slug, d));
  for (const [f, to] of TRANSLATE_SRT) pages.set(`/translate-srt-${f}-to-${to}`, translateSrt(f, to));
  for (const a of ARTICLES) { if (pages.has(a.slug)) throw new Error('duplicate page ' + a.slug); pages.set(a.slug, articlePage(a)); }
  for (const kind of ['terms', 'privacy', 'refund', 'copyright']) {
    for (const l of LOCALES) pages.set(legalPath(l, kind), policyPage(kind, l));
  }
  for (const l of LOCALES) pages.set(legalPath(l, 'pricing'), pricingPage(l));
  const hidden = new Set();
  for (const l of LOCALES) pages.set(legalPath(l, LISTING_SLUG), listingPage(l));
  for (const l of LOCALES) { for (const [k, f] of [['account', accountPage], ['checkout/success', successPage], [LISTING_SLUG + '/thanks', listingThanksPage]]) { pages.set(legalPath(l, k), f(l)); hidden.add(legalPath(l, k)); } }
  const today = new Date().toISOString().slice(0, 10);
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...pages.keys()].filter((p) => !hidden.has(p)).map((p) => `<url><loc>${config.baseUrl}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  const robots = `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${config.baseUrl}/sitemap.xml\n`;
  return { pages, sitemap, robots };
}
