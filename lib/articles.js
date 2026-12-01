// Hand-written SEO articles: content/seo/*.md (front matter + Markdown) -> page data.
// Small, dependency-free Markdown subset: ## / ### headings, paragraphs, - and 1. lists,
// > quotes, ``` fences, | tables, **bold**, *italic*, [links](url). "## FAQ"-style section
// (bold question line + answer) becomes FAQ items; anything after the final "---" is dropped
// (the page renders its own CTA band).
import fs from 'node:fs';
import path from 'node:path';

const DIR = new URL('../content/seo/', import.meta.url);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SITE = /^https:\/\/subtitleparrot\.com(?=\/|$)/;

function inline(s) {
  let out = esc(s);
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => { const href = u.replace(/&amp;/g, '&').replace(SITE, '') || '/'; const ext = /^https?:/.test(href); return `<a href="${esc(href)}"${ext ? ' rel="noopener"' : ''}>${t}</a>`; });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
  return out;
}
const plain = (s) => String(s).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').trim();

function blocks(md) {
  const lines = md.split('\n'); const out = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (l.startsWith('```')) { const buf = []; i++; while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]); i++; out.push({ t: 'pre', v: buf.join('\n') }); continue; }
    let m;
    if ((m = l.match(/^(#{1,3})\s+(.*)$/))) { out.push({ t: 'h' + m[1].length, v: m[2].trim() }); i++; continue; }
    if (/^---+\s*$/.test(l)) { out.push({ t: 'hr' }); i++; continue; }
    if (l.startsWith('|')) { const rows = []; while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]); out.push({ t: 'table', v: rows.filter((r) => !/^\|[\s:|-]+\|?\s*$/.test(r)).map((r) => r.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim())) }); continue; }
    if (l.startsWith('>')) { const buf = []; while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, '')); out.push({ t: 'quote', v: buf.join(' ') }); continue; }
    if (/^\d+\.\s/.test(l)) { const items = []; while (i < lines.length && /^\d+\.\s/.test(lines[i])) items.push(lines[i++].replace(/^\d+\.\s+/, '')); out.push({ t: 'ol', v: items }); continue; }
    if (/^[-*]\s/.test(l)) { const items = []; while (i < lines.length && /^[-*]\s/.test(lines[i])) items.push(lines[i++].replace(/^[-*]\s+/, '')); out.push({ t: 'ul', v: items }); continue; }
    const buf = []; while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|>|\||[-*]\s|\d+\.\s|---+\s*$)/.test(lines[i])) buf.push(lines[i++]);
    out.push({ t: 'p', v: buf });
  }
  return out;
}
function render(b) {
  switch (b.t) {
    case 'h2': return `<h2>${inline(b.v)}</h2>`;
    case 'h3': return `<h3>${inline(b.v)}</h3>`;
    case 'pre': return `<pre class="srt-sample"><code>${esc(b.v)}</code></pre>`;
    case 'table': { const [head, ...rows] = b.v; return `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, j) => j ? `<td>${inline(c)}</td>` : `<th scope="row">${inline(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
    case 'quote': return `<blockquote><p>${inline(b.v)}</p></blockquote>`;
    case 'ol': return `<ol>${b.v.map((x) => `<li>${inline(x)}</li>`).join('')}</ol>`;
    case 'ul': return `<ul>${b.v.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`;
    case 'p': return `<p>${inline(b.v.join(' '))}</p>`;
    default: return '';
  }
}

function parse(file) {
  const raw = fs.readFileSync(new URL(file, DIR), 'utf8').replace(/\r\n/g, '\n');
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n/); if (!fm) throw new Error('no front matter: ' + file);
  const meta = Object.fromEntries(fm[1].split('\n').map((l) => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map(([, k, v]) => [k, v.replace(/^"(.*)"$/, '$1').trim()]));
  let bs = blocks(raw.slice(fm[0].length));
  const lastHr = bs.map((b) => b.t).lastIndexOf('hr'); if (lastHr >= 0) bs = bs.slice(0, lastHr); // drop closing CTA
  const h1 = bs.find((b) => b.t === 'h1'); bs = bs.filter((b) => b.t !== 'h1');
  const lead = bs[0] && bs[0].t === 'p' ? plain(bs.shift().v.join(' ')) : '';
  const fi = bs.findIndex((b) => b.t === 'h2' && /^(FAQ|Perguntas frequentes|Preguntas frecuentes)$/i.test(b.v));
  const faq = []; let faqTitle = '';
  if (fi >= 0) {
    faqTitle = bs[fi].v;
    for (const b of bs.slice(fi + 1)) {
      if (b.t !== 'p') break;
      const q = b.v[0].match(/^\*\*(.+)\*\*$/); if (!q) continue;
      faq.push([plain(q[1]), plain(b.v.slice(1).join(' '))]);
    }
    bs = bs.slice(0, fi);
  }
  const locale = meta.language === 'ES' ? 'es' : /^PT/.test(meta.language) ? 'pt' : 'en';
  const preset = {}; if (meta.preset_src) preset.src = meta.preset_src; if (meta.preset_tgt) preset.tgt = meta.preset_tgt; if (meta.preset_bilingual === 'true') preset.bil = 1;
  return { slug: meta.slug, locale, title: meta.title_tag, desc: meta.meta_description, keyword: meta.target_keyword, link: meta.link_text || (h1 ? plain(h1.v) : meta.title_tag), h1: h1 ? plain(h1.v) : meta.title_tag, lead, html: bs.map(render).join('\n'), faq, faqTitle, preset, group: meta.hreflang_group || '' };
}

export const ARTICLES = fs.readdirSync(DIR).filter((f) => f.endsWith('.md')).sort().map(parse);
for (const a of ARTICLES) if (!/^\/([a-z]{2}\/)?[a-z0-9-]+$/.test(a.slug || '') || !a.title || !a.desc) throw new Error('bad article: ' + JSON.stringify(a.slug));
