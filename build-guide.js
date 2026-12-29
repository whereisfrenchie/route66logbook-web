/**
 * Build the Route 66 guides: /guides/ and one page per article.
 *
 * Called by build.js — run `node build.js`, not this file.
 *
 * Reads  _guides/NN-slug.md          one article each (front matter + body)
 *        _guides/fr/NN-slug.md      its French translation (optional, per article)
 *        _guides/es/NN-slug.md      its Spanish translation (optional, per article)
 *        _guides/sources.md          the list at the bottom of /guides/
 *        guides-ui.{en,fr,es}.json  every interface string the pages add around
 *                                   the articles (same rules as strings.*.json:
 *                                   identical keys, none unused)
 *        guide.template.html        the /guides/ page
 *        guide-article.template.html
 * Writes guides/index.html and guides/<slug>/index.html, and the same under
 * fr/ and es/ for each language that has translated articles.
 *
 * TRANSLATIONS
 * A translated article is a file of the same name in _guides/fr/ or _guides/es/
 * with the same slug, group and order as the English one (the build stops if
 * they differ) and a `lang: fr` / `lang: es` line. The English article list is
 * the master: an article without a translation is reported loudly and simply
 * absent from that language's /guides/ and from its hreflang alternates. Slugs
 * stay English in every language.
 *
 * The folder is _guide, not guide, because GitHub Pages runs Jekyll, and
 * Jekyll publishes nothing whose name starts with an underscore. The raw
 * .md files never become pages of their own.
 *
 * ADDING AN ARTICLE
 * Copy any _guides/*.md, change the front matter and the text, run
 * `node build.js`. It appears on /guides/ in its group, gets its own page and
 * joins the sitemap. Its photo goes in images/guides/<slug>.jpg (16:10, about
 * 1600 × 1000); until that file exists the slot shows the name it expects.
 *
 * THE BODY FORMAT is a small, strict subset of Markdown — enough for these
 * articles and nothing that can be half-understood:
 *   ## Heading          section heading
 *   ### Heading         sub-heading
 *   - item              bullet list
 *   {{cta}}             the "Explore Route 66 Logbook" button
 *   ![description](/images/file.jpg "Caption")
 *                       a photo inside the article, on a line of its own.
 *                       The file must exist; the caption is optional and
 *                       may contain a [link](url). Upright photos are shown
 *                       narrower than landscape ones. Add {screen} after the
 *                       closing ) for an app screenshot: phone-width, with a
 *                       shadow.
 *   > text              a pull quote
 *   [[state Illinois | /images/guides/badges/illinois.png]]
 *                       a state section heading with its badge; it gets an
 *                       id (#illinois) and an "All states" link back up
 *   [[states]]          the "Jump to a state" menu, built from every
 *                       [[state]] line in the article
 *   [[download Button label | /downloads/file.pdf | /images/preview.jpg | description]]
 *                       a downloadable file: its preview image with a small
 *                       shadow and a teal button. Both files must exist; the
 *                       button shows the file's size.
 *   >> figure | text    a fact call-out: a big figure ("2,400 miles") and a
 *                       line explaining it
 *   ::# Label | value   a detour card, one line per field; consecutive ::
 *   :: Label | value    lines make one card. ::# fields are the big figures
 *                       across the top ("Drive | 20 min · 12 miles each way":
 *                       the part before · is large, the rest a note under
 *                       it); :: fields are the label/value rows below
 *   ::! Card title      optional, replaces "Detour at a glance"
 *   ::@ History, Nature optional category pills, coloured like the app's
 *                       map pins. Only the app's own categories are accepted
 *                       (CATEGORIES below, copied from src/lib/theme.ts).
 *                       On its own, outside a card, it is just the pills —
 *                       put it straight under a stop's ### heading
 *   ::* Why it matters  optional: marks the card "Carole's pick" (coral
 *                       badge and border) with this line in her voice
 *   **bold** *italic* [text](url)   inside any paragraph, heading or item
 * Anything else is a paragraph. Raw HTML is escaped, never passed through.
 *
 * FRONT MATTER
 *   title, slug, group (plan | places | road), order, standfirst, description
 *   updated    optional, shown in the byline ("September 2026")
 *   published  optional ISO date (2026-09-26); becomes datePublished
 *   accent     optional words of the title to show in coral in the page's
 *              heading only ("How to Plan and Navigate"); they must appear
 *              in the title exactly
 *   lang       fr or es in a translation (required there, must match the
 *              folder); optional in English
 *   photoalt   optional description of the photo for screen readers and
 *              search; without it the photo is described by the title
 */
'use strict';
const fs   = require('fs');
const path = require('path');

// Group ids; their names and headings are in guides-ui.*.json (group.<id>.name/title).
const GROUPS = { plan: true, places: true, road: true };
const LANGS = ['en', 'fr', 'es'];
const PREFIX = { en: '', fr: '/fr', es: '/es' };
// The three guides tiled at the end of /history/ and /prepare/. Prepare gets
// the planning guides that have the fewest links from other articles.
const KEEP_READING = {
  'history/index.html': ['route-66-history', 'route-66-centennial-2026', 'route-66-ghost-towns'],
  'prepare/index.html': ['how-many-days-route-66', 'route-66-on-a-budget', 'route-66-packing-list'],
};
const REQUIRED = ['title', 'slug', 'group', 'order', 'standfirst', 'description'];
const WORDS_PER_MINUTE = 230;

const DOWNLOAD = `  <!-- DOWNLOAD BAND (matches the home page) -->
  <section class="download" id="download">
    <div class="download-inner">
      <h2 class="download-title reveal">{{ui.dl.title}}</h2>
      <p class="download-sub reveal">{{ui.dl.sub}}</p>
      <div class="download-badges reveal">
        <a href="https://apps.apple.com/app/route-66-logbook/id6774524322" class="badge-btn" target="_blank" rel="noopener">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="white"><path d="APPLE_PATH"/></svg>
          <div>
            <span class="badge-btn-label">{{ui.dl.ios1}}</span>
            <span class="badge-btn-store">App Store</span>
          </div>
        </a>
        <a href="https://play.google.com/store/apps/details?id=com.route66logbook.app" class="badge-btn badge-btn-android" target="_blank" rel="noopener">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="white"><path d="ANDROID_PATH"/></svg>
          <div>
            <span class="badge-btn-label">{{ui.dl.and1}}</span>
            <span class="badge-btn-store">Google Play</span>
          </div>
        </a>
      </div>
    </div>
  </section>`;

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, href) => {
      const external = /^https?:/.test(href) && !href.startsWith('https://route66logbook.com');
      return `<a href="${href}"${external ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
    });
}

/** Width and height of a JPEG, read from its header — enough to reserve the
 *  photo's space before it loads, and to tell upright from landscape. */
function jpegSize(file) {
  const b = fs.readFileSync(file);
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) { i++; continue; }
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    }
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

/** Width and height of a PNG, from its IHDR chunk. */
function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
const slugify = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// The app's stop categories, in its own order (src/lib/theme.ts, CAT_COLORS in
// the app repo). Their colours are in styles/guide.css as .cat-<slug>.
const CATEGORIES = [
  'Kitsch', 'Food', 'History', 'Neon', 'Nature', 'Motel',
  'Gas Station', 'Ghost Town/Ruins', 'Mural', 'Original Route', 'Shop', 'Off-route',
];
const STATE_LINE =/^\[\[state (.+?) \| (\/images\/[^\s|]+\.png)\]\]$/;

const IMAGE_LINE = /^!\[([^\]]*)\]\((\/images\/[^)\s]+\.jpe?g)(?:\s+"([^"]*)")?\)(?:\s+\{(screen)\})?$/i;

/** The body format described at the top. Returns [html, wordCount]. */
function renderBody(src, label, die, root, T) {
  const out = [];
  let list = null;
  let words = 0;
  const closeList = () => { if (list) { out.push('      <ul>\n' + list.join('\n') + '\n      </ul>'); list = null; } };
  let card = null;
  const closeCard = () => {
    if (!card) return;
    const stats = card.filter((f) => f.kind === '#');
    const rows = card.filter((f) => f.kind === '');
    const title = card.find((f) => f.kind === '!');
    const cats = card.find((f) => f.kind === '@');
    const pick = card.find((f) => f.kind === '*');
    // A ::@ line on its own is just the pills, under a stop's heading.
    if (cats && card.length === 1) {
      out.push(`      <ul class="detour-cats cat-row" aria-label="${T('cats.aria')}">\n` +
        cats.value.map((c) => `        <li class="cat cat-${slugify(c)}">${esc(c)}</li>`).join('\n') +
        `\n      </ul>`);
      card = null;
      return;
    }
    out.push(`      <aside class="detour${pick ? ' pick' : ''} reveal">\n` +
      (pick ? `        <p class="pick-badge"><span aria-hidden="true">★</span> ${T('pick.badge')}</p>\n` : '') +
      `        <div class="detour-head">\n` +
      `          <p class="detour-label">${inline(title ? title.value : T('detour.title'))}</p>\n` +
      (cats ? `          <ul class="detour-cats" aria-label="${T('cats.aria')}">\n` +
        cats.value.map((c) => `            <li class="cat cat-${slugify(c)}">${esc(c)}</li>`).join('\n') +
        `\n          </ul>\n` : '') +
      `        </div>\n` +
      (pick ? `        <p class="pick-note">${inline(pick.value)}</p>\n` : '') +
      (stats.length ? `        <div class="detour-stats">\n` + stats.map((f) => {
        const [big, ...note] = f.value.split(' · ');
        return `          <div class="detour-stat">\n` +
          `            <p class="detour-stat-label">${inline(f.label)}</p>\n` +
          `            <p class="detour-stat-value">${inline(big)}</p>\n` +
          (note.length ? `            <p class="detour-stat-note">${inline(note.join(' · '))}</p>\n` : '') +
          `          </div>`;
      }).join('\n') + `\n        </div>\n` : '') +
      (rows.length ? `        <dl class="detour-rows">\n` + rows.map((f) =>
        `          <div><dt>${inline(f.label)}</dt><dd>${inline(f.value)}</dd></div>`).join('\n') + `\n        </dl>\n` : '') +
      `      </aside>`);
    card = null;
  };

  // States are collected first so that [[states]] can list them wherever it sits.
  const states = [];
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('[[state ')) continue;
    const m = line.match(STATE_LINE);
    if (!m) die(`${label}: cannot read "${line.slice(0, 70)}" — expected [[state Name | /images/badge.png]]`);
    const file = path.join(root, m[2]);
    if (!fs.existsSync(file)) die(`${label}: the badge ${m[2]} does not exist`);
    const size = pngSize(file);
    if (!size) die(`${label}: ${m[2]} is not a PNG`);
    states.push({ name: m[1], badge: m[2], id: slugify(m[1]), size });
  }

  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('::')) {
      closeList();
      card = card || [];
      const special = line.match(/^::([!@*]) (.+)$/);
      if (special) {
        const value = special[1] === '@' ? special[2].split(',').map((c) => c.trim()) : special[2];
        if (special[1] === '@') {
          for (const c of value) if (!CATEGORIES.includes(c)) die(`${label}: "${c}" is not an app category — use one of ${CATEGORIES.join(', ')}`);
        }
        card.push({ kind: special[1], value });
        continue;
      }
      const m = line.match(/^::(#?) (.+?) \| (.+)$/);
      if (!m) die(`${label}: cannot read the detour line "${line.slice(0, 70)}" — expected ":: Label | value", "::# Label | value", "::! Title" or "::@ Category, Category"`);
      card.push({ kind: m[1], label: m[2], value: m[3] });
      words += line.split(/\s+/).length;
      continue;
    }
    closeCard();
    if (!line) { closeList(); continue; }
    if (line === '[[states]]') {
      if (!states.length) die(`${label}: [[states]] needs at least one [[state]] line`);
      closeList();
      out.push(`      <nav class="state-nav reveal" id="states" aria-label="${T('states.label')}">\n` +
        `        <p class="state-nav-label">${T('states.label')}</p>\n` +
        `        <ul>\n` +
        states.map((st) => `          <li><a href="#${st.id}"><img src="${st.badge}" alt="" width="${st.size.w}" height="${st.size.h}">${esc(st.name)}</a></li>`).join('\n') +
        `\n        </ul>\n      </nav>`);
      continue;
    }
    if (line.startsWith('[[state ')) {
      const st = states.find((x) => line.includes(`[[state ${x.name} |`));
      closeList();
      out.push(`      <div class="state-head reveal" id="${st.id}">\n` +
        `        <img class="state-badge" src="${st.badge}" alt="${esc(T('state.badgeAlt', { name: st.name }))}" width="${st.size.w}" height="${st.size.h}" loading="lazy">\n` +
        `        <div>\n` +
        `          <h2>${esc(st.name)}</h2>\n` +
        `          <a class="state-top" href="#states">${T('states.top')}</a>\n` +
        `        </div>\n` +
        `      </div>`);
      words += 1;
      continue;
    }
    if (/<[a-z/!]/i.test(line)) die(`${label}: raw HTML is not allowed — "${line.slice(0, 60)}"`);

    if (line.startsWith('![')) {
      const m = line.match(IMAGE_LINE);
      if (!m) die(`${label}: cannot read the photo line "${line.slice(0, 70)}" — expected ![description](/images/file.jpg "Caption")`);
      const [, alt, src, caption, variant] = m;
      if (!alt) die(`${label}: the photo ${src} needs a description between the [ ]`);
      const file = path.join(root, src);
      if (!fs.existsSync(file)) die(`${label}: the photo ${src} does not exist`);
      const size = jpegSize(file);
      if (!size) die(`${label}: cannot read the size of ${src} — is it really a JPEG?`);
      closeList();
      const cls = variant === 'screen' ? ' screen' : size.h > size.w ? ' upright' : '';
      out.push(`      <figure class="figure${cls} reveal">\n` +
        `        <img src="${src}" alt="${esc(alt)}" width="${size.w}" height="${size.h}" loading="lazy">\n` +
        (caption ? `        <figcaption>${inline(caption)}</figcaption>\n` : '') +
        `      </figure>`);
      continue;
    }
    if (line.startsWith('[[download ')) {
      const m = line.match(/^\[\[download (.+?) \| (\/downloads\/[^|\s]+) \| (\/images\/[^|\s]+\.jpe?g) \| (.+)\]\]$/);
      if (!m) die(`${label}: cannot read "${line.slice(0, 70)}" — expected [[download Label | /downloads/file.pdf | /images/preview.jpg | description]]`);
      const [, text, file, preview, alt] = m;
      for (const f of [file, preview]) if (!fs.existsSync(path.join(root, f))) die(`${label}: ${f} does not exist`);
      const size = jpegSize(path.join(root, preview));
      if (!size) die(`${label}: cannot read the size of ${preview}`);
      const bytes = fs.statSync(path.join(root, file)).size;
      const human = bytes >= 1e6 ? (bytes / 1e6).toFixed(1) + ' MB' : Math.round(bytes / 1e3) + ' KB';
      const ext = path.extname(file).slice(1).toUpperCase();
      closeList();
      out.push(`      <figure class="download-card reveal">\n` +
        `        <a href="${file}" download><img src="${preview}" alt="${esc(alt)}" width="${size.w}" height="${size.h}" loading="lazy"></a>\n` +
        `        <a class="btn-teal" href="${file}" download>\n` +
        `          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>\n` +
        `          ${esc(text)} <span class="btn-meta">${ext} · ${human}</span>\n` +
        `        </a>\n` +
        `      </figure>`);
      continue;
    }
    if (line.startsWith('>> ')) {
      const [figure, text] = line.slice(3).split(' | ');
      if (!figure || !text) die(`${label}: a fact call-out needs ">> figure | text" — got "${line.slice(0, 60)}"`);
      closeList();
      words += line.split(/\s+/).length;
      out.push(`      <aside class="fact reveal">\n` +
        `        <p class="fact-figure">${inline(figure.trim())}</p>\n` +
        `        <p class="fact-text">${inline(text.trim())}</p>\n` +
        `      </aside>`);
      continue;
    }
    if (line.startsWith('> ')) {
      closeList();
      words += line.split(/\s+/).length;
      out.push(`      <blockquote class="pullout reveal"><p>${inline(line.slice(2))}</p></blockquote>`);
      continue;
    }
    words += line.replace(/^(#+|-)\s/, '').split(/\s+/).length;

    if (line.startsWith('- ')) {
      (list = list || []).push(`        <li>${inline(line.slice(2))}</li>`);
      continue;
    }
    closeList();
    if (line === '{{cta}}') {
      out.push(`      <p class="cta-row"><a class="btn-coral" href="#download">${T('cta.explore')} <span aria-hidden="true">→</span></a></p>`);
    } else if (line.startsWith('### ')) {
      out.push(`      <h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      out.push(`      <h2>${inline(line.slice(3))}</h2>`);
    } else if (line.startsWith('#')) {
      die(`${label}: only ## and ### headings are allowed — the title comes from the front matter`);
    } else if (line.includes('{{')) {
      die(`${label}: unknown placeholder in "${line.slice(0, 60)}"`);
    } else {
      out.push(`      <p>${inline(line)}</p>`);
    }
  }
  closeList();
  closeCard();
  return [out.join('\n'), words];
}

function parseArticle(file, text, die, root, T, lang) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) die(`${file}: must start with front matter between --- lines`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([a-z]+):\s*(.*)$/);
    if (!kv) die(`${file}: cannot read front matter line "${line}"`);
    meta[kv[1]] = kv[2].trim();
  }
  for (const k of REQUIRED) if (!meta[k]) die(`${file}: front matter is missing "${k}"`);
  if (lang !== 'en' && meta.lang !== lang) die(`${file}: front matter needs "lang: ${lang}" (found ${meta.lang ? `"lang: ${meta.lang}"` : 'none'})`);
  if (lang === 'en' && meta.lang && meta.lang !== 'en') die(`${file}: this is the English folder but the front matter says "lang: ${meta.lang}"`);
  if (!GROUPS[meta.group]) die(`${file}: group must be one of ${Object.keys(GROUPS).join(', ')}`);
  if (!/^[a-z0-9-]+$/.test(meta.slug)) die(`${file}: slug may only use a-z, 0-9 and -`);
  if (meta.published && !/^\d{4}-\d{2}-\d{2}$/.test(meta.published)) die(`${file}: published must be YYYY-MM-DD`);
  if (meta.accent && !meta.title.includes(meta.accent)) die(`${file}: accent "${meta.accent}" is not part of the title`);
  meta.order = Number(meta.order);
  if (!Number.isInteger(meta.order)) die(`${file}: order must be a whole number`);
  const [body, words] = renderBody(m[2], file, die, root, T);
  const blocks = m[2].split('\n').filter((l) => l.trim()).length;
  return Object.assign(meta, { file, body, blocks, md: m[2], readTime: Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)) });
}

module.exports = function buildGuide({ ROOT, SITE, die, write, warn }) {
  const read = (f) => {
    try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
    catch (e) { die(`cannot read ${f} — ${e.message}`); }
  };
  const fmt = (str, vars, label) => str.replace(/\{([a-z]+)\}/g, (m, k) => {
    if (!vars || !(k in vars)) die(`${label}: {${k}} is not given a value`);
    return vars[k];
  });

  // ── interface strings: identical keys in every language, none unused ──
  const uiRaw = {};
  for (const lang of LANGS) {
    const f = `guides-ui.${lang}.json`;
    try { uiRaw[lang] = JSON.parse(read(f)); } catch (e) { die(`${f} is not valid JSON — ${e.message}`); }
  }
  const uiKeys = Object.keys(uiRaw.en).sort();
  for (const lang of LANGS) {
    const got = Object.keys(uiRaw[lang]).sort();
    const missing = uiKeys.filter((k) => !got.includes(k));
    const extra = got.filter((k) => !uiKeys.includes(k));
    if (missing.length) die(`guides-ui.${lang}.json is missing: ${missing.join(', ')}`);
    if (extra.length) die(`guides-ui.${lang}.json has keys no other language has: ${extra.join(', ')}`);
    for (const [k, v] of Object.entries(uiRaw[lang])) {
      if (typeof v !== 'string' || !v) die(`guides-ui.${lang}.json: "${k}" must be a non-empty string`);
    }
  }
  const uiUsed = new Set();
  const makeT = (lang) => (key, vars) => {
    const v = uiRaw[lang][key];
    if (v === undefined) die(`guides-ui.${lang}.json: the build needs "${key}", which is not defined`);
    uiUsed.add(key);
    return fmt(v, vars, `guides-ui.${lang}.json "${key}"`);
  };
  // "{n} guides" / "{n} guide": both keys are always read, one is chosen.
  const plural = (T, base, n) => { const one = T(base + '.one', { n }); const many = T(base, { n }); return n === 1 ? one : many; };

  // The store icons are copied from the home page's own template, so there is
  // one source for each and they cannot drift.
  const home = read('index.template.html');
  const icon = (marker) => {
    const hit = home.match(new RegExp(`<path d="(${marker}[^"]*)"`));
    if (!hit) die(`guide: cannot find the store icon starting "${marker}" in index.template.html`);
    return hit[1];
  };
  const applePath = icon('M18\\.71');
  const androidPath = icon('M17\\.6');

  // ── read every article in every language ──
  const loadDir = (lang) => {
    const rel = lang === 'en' ? '_guides' : '_guides/' + lang;
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return [];
    return fs.readdirSync(abs)
      .filter((f) => /^\d+-.+\.md$/.test(f))
      .map((f) => parseArticle(`${rel}/${f}`, read(`${rel}/${f}`), die, ROOT, makeT(lang), lang))
      .sort((a, b) => a.order - b.order);
  };
  const byLang = {};
  for (const lang of LANGS) {
    byLang[lang] = loadDir(lang);
    const seen = {};
    for (const a of byLang[lang]) {
      if (seen[a.slug]) die(`guide: ${a.file} and ${seen[a.slug]} share the slug "${a.slug}"`);
      seen[a.slug] = a.file;
    }
  }
  if (!byLang.en.length) die('guides: _guides/ has no articles');

  // A translation must be the same article: same file name, slug, group, order.
  const missingBy = { fr: [], es: [] };
  for (const lang of ['fr', 'es']) {
    for (const t of byLang[lang]) {
      const en = byLang.en.find((e) => path.basename(e.file) === path.basename(t.file));
      if (!en) die(`${t.file}: there is no English _guides/${path.basename(t.file)} to translate`);
      for (const k of ['slug', 'group', 'order']) {
        if (en[k] !== t[k]) die(`${t.file}: ${k} is "${t[k]}" but the English ${en.file} has "${en[k]}" — they must match`);
      }
      if (en.blocks !== t.blocks) warn(`${t.file}: ${t.blocks} lines of text against ${en.blocks} in ${en.file} — is something missing or merged?`);
      const bad = (t.md.match(/\]\(\/(?!fr\/|es\/|images\/|downloads\/)[^)\s]*\)/g) || []);
      if (bad.length) warn(`${t.file}: internal links without the /${lang}/ prefix: ${bad.join(' ')}`);
    }
    missingBy[lang] = byLang.en.filter((e) => !byLang[lang].some((t) => path.basename(t.file) === path.basename(e.file)));
    if (missingBy[lang].length) {
      warn(`${lang}: ${missingBy[lang].length} of ${byLang.en.length} guides have no translation yet: ${missingBy[lang].map((e) => e.slug).join(', ')}`);
    }
  }
  const has = (lang, slug) => byLang[lang].some((a) => a.slug === slug);

  const hasPhoto = (a) => fs.existsSync(path.join(ROOT, 'images', 'guides', a.slug + '.jpg'));
  const photo = (a, indent, alt) =>
    `${indent}<div class="photo-cell reveal">\n` +
    `${indent}  <div class="photo-placeholder">images/guides/${a.slug}.jpg<br>16:10 · approx 1600 × 1000 px</div>\n` +
    `${indent}  <img src="/images/guides/${a.slug}.jpg" alt="${esc(alt)}" loading="lazy" onerror="this.remove()">\n` +
    `${indent}</div>`;
  const jsonld = (obj) => '  <script type="application/ld+json">\n' +
    JSON.stringify(obj, null, 2).split('\n').map((l) => '  ' + l).join('\n') + '\n  </script>\n';

  // hreflang alternates, the same four-line shape the standalone pages carry:
  // the footer's language switcher reads these. Only languages that have the
  // page are listed; x-default is the English page.
  const alternatesFor = (suffix, exists) => {
    const present = LANGS.filter((l) => exists(l));
    if (present.length < 2) return '';
    return present.map((l) => `  <link rel="alternate" hreflang="${l}" href="${SITE}${PREFIX[l]}${suffix}">\n`).join('') +
      `  <link rel="alternate" hreflang="x-default" href="${SITE}${suffix}">\n`;
  };

  const pagesOut = [];
  const tileCtx = {};
  const counts = {};

  for (const lang of LANGS) {
    const articles = byLang[lang];
    if (!articles.length) {
      if (lang !== 'en') warn(`${lang}: no translated guides at all, so ${PREFIX[lang]}/guides/ is not built`);
      continue;
    }
    const T = makeT(lang);
    const prefix = PREFIX[lang];
    const outDir = lang === 'en' ? 'guides' : path.join(lang, 'guides');
    const groupName = (g) => T(`group.${g}.name`);

    const fill = (tpl, values, label) => {
      const html = tpl.replace(/\{\{([a-zA-Z0-9.]+)\}\}/g, (m, k) => {
        if (k.startsWith('ui.')) return T(k.slice(3));
        if (!(k in values)) die(`${label}: template needs {{${k}}}, which is not defined`);
        return values[k];
      });
      const left = html.match(/\{\{[^}]*\}\}/);
      if (left) die(`${label}: unresolved placeholder ${left[0]}`);
      const banner = `<!--\n  GENERATED FILE — DO NOT EDIT.\n  Built from ${label} by \`node build.js\`.\n  Any change made here is lost the next time the build runs.\n-->\n`;
      return html.replace(/^<!DOCTYPE html>\n/, `<!DOCTYPE html>\n${banner}`);
    };
    const download = fill(DOWNLOAD, {}, 'DOWNLOAD').replace('APPLE_PATH', applePath).replace('ANDROID_PATH', androidPath);
    const tile = (a) =>
      `        <a class="tile reveal" href="${prefix}/guides/${a.slug}/">\n` +
      `          <div class="tile-photo">\n` +
      `            <div class="tile-photo-label">images/guides/${a.slug}.jpg</div>\n` +
      `            <img src="/images/guides/${a.slug}.jpg" alt="" loading="lazy" onerror="this.remove()">\n` +
      `          </div>\n` +
      `          <div class="tile-body">\n` +
      `            <p class="tile-kicker">${T('tile.kicker', { group: groupName(a.group), n: a.readTime })}</p>\n` +
      `            <h3 class="tile-title">${esc(a.title)}</h3>\n` +
      `            <p class="tile-text">${esc(a.standfirst)}</p>\n` +
      `            <span class="tile-more">${T('tile.read')}</span>\n` +
      `          </div>\n` +
      `        </a>`;
    tileCtx[lang] = { tile, byLang: articles };
    const firstPage = pagesOut.length;

    // ── one page per article ──
    const articleTpl = read('guide-article.template.html');
    for (const a of articles) {
      const url = `${SITE}${prefix}/guides/${a.slug}/`;
      const ogImage = hasPhoto(a) ? `${SITE}/images/guides/${a.slug}.jpg` : `${SITE}/images/og-home.jpg`;

      // Keep reading: the next articles in the same group, wrapping round, then
      // the next ones overall if the group is too small to fill three.
      const same = articles.filter((b) => b.group === a.group);
      const i = same.indexOf(a);
      const related = same.slice(i + 1).concat(same.slice(0, i));
      for (const b of articles.slice(articles.indexOf(a) + 1).concat(articles)) {
        if (related.length >= 3) break;
        if (b !== a && !related.includes(b)) related.push(b);
      }

      const schema = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: a.title,
        description: a.description,
        image: ogImage,
        mainEntityOfPage: url,
        author: { '@type': 'Person', name: 'Carole Richard', url: `${SITE}${prefix}/about/` },
        publisher: {
          '@type': 'Organization', name: 'Route 66 Logbook',
          logo: { '@type': 'ImageObject', url: `${SITE}/images/route66logbook-logo-shield.png` },
        },
      };
      if (lang !== 'en') schema.inLanguage = lang;
      if (a.published) schema.datePublished = a.published;
      const crumbs = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: T('crumb.home'), item: `${SITE}${prefix}/` },
          { '@type': 'ListItem', position: 2, name: T('guides.name'), item: `${SITE}${prefix}/guides/` },
          { '@type': 'ListItem', position: 3, name: a.title, item: url },
        ],
      };

      const html = fill(articleTpl, {
        lang,
        prefix,
        title: esc(a.title),
        heading: a.accent
          ? esc(a.title).replace(esc(a.accent), `<em>${esc(a.accent)}</em>`)
          : esc(a.title),
        description: esc(a.description),
        standfirst: esc(a.standfirst),
        url, ogImage,
        alternates: alternatesFor(`/guides/${a.slug}/`, (l) => has(l, a.slug)),
        schema: jsonld(schema) + jsonld(crumbs),
        groupName: groupName(a.group),
        by: T('byline.by', { author: `<a href="${prefix}/about/">Carole Richard</a>` }),
        readTimeText: T('byline.read', { n: a.readTime }),
        updated: a.updated ? `<span>${T('byline.updated', { date: esc(a.updated) })}</span>` : '',
        heroPhoto: photo(a, '        ', a.photoalt || a.title),
        body: a.body,
        related: related.slice(0, 3).map(tile).join('\n'),
        download,
      }, `guide-article.template.html + ${a.file}`);
      write(path.join(outDir, a.slug, 'index.html'), html);
      pagesOut.push(`${prefix}/guides/${a.slug}/`);
    }

    // ── /guides/ ──
    const groups = Object.keys(GROUPS).map((g) => {
      const list = articles.filter((a) => a.group === g);
      if (!list.length) return '';
      return `    <!-- ${groupName(g).toUpperCase()} -->\n` +
        `    <section class="group shell wide">\n` +
        `      <div class="group-head reveal">\n` +
        `        <h2 class="group-title">${T(`group.${g}.title`)}</h2>\n` +
        `        <span class="group-count">${plural(T, 'group.count', list.length)}</span>\n` +
        `      </div>\n` +
        // The trip planner link sits under "Plan your trip" only. No .reveal: it
        // must show with JavaScript off.
        (g === 'plan' ? `      <p class="planner-link">${T('group.plan.planner')}</p>\n` : '') +
        `      <div class="tiles">\n${list.map(tile).join('\n')}\n      </div>\n` +
        `    </section>\n`;
    }).join('\n');

    const sources = read('_guides/sources.md').split('\n')
      .filter((l) => l.startsWith('- '))
      .map((l) => {
        const m = l.match(/^- \[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
        if (!m) die(`_guides/sources.md: expected "- [Name](https://…)", got "${l}"`);
        return `        <li><a href="${m[2]}" target="_blank" rel="noopener">${esc(m[1])}</a></li>`;
      }).join('\n');

    const list = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: T('guides.name'),
      itemListElement: articles.map((a, n) => ({
        '@type': 'ListItem', position: n + 1, url: `${SITE}${prefix}/guides/${a.slug}/`, name: a.title,
      })),
    };
    if (lang !== 'en') list.inLanguage = lang;

    // The index exists in a language as soon as that language has any article;
    // its alternates point only at indexes that exist.
    write(path.join(outDir, 'index.html'), fill(read('guide.template.html'), {
      lang,
      url: `${SITE}${prefix}/guides/`,
      alternates: alternatesFor('/guides/', (l) => byLang[l].length > 0),
      schema: jsonld(list),
      groups, sources, download,
    }, 'guide.template.html + _guides/'));
    pagesOut.splice(firstPage, 0, `${prefix}/guides/`);
    counts[lang] = articles.length;
  }

  // Every key must be used. English always builds, and the key sets are
  // identical, so a key English never reads is dead in all three languages.
  const unused = uiKeys.filter((k) => !uiUsed.has(k));
  if (unused.length) die(`guides-ui.*.json: these keys are never used: ${unused.join(', ')}`);

  // ── "Keep reading" on hand-written pages ──
  // These pages are edited by hand, so only the part between the markers is
  // rewritten. A page that has lost its markers stops the build rather than
  // silently going without. A fr/es page that does not exist yet is skipped
  // with a loud warning, never silently.
  for (const lang of LANGS) {
    const ctx = tileCtx[lang];
    for (const [file, slugs] of Object.entries(KEEP_READING)) {
      const rel = lang === 'en' ? file : path.join(lang, file);
      if (!fs.existsSync(path.join(ROOT, rel))) {
        if (lang === 'en') die(`${rel}: cannot read it`);
        warn(`${rel} does not exist yet, so its "Keep reading" tiles were not written`);
        continue;
      }
      if (!ctx) { warn(`${rel}: ${lang} has no translated guides, so its "Keep reading" tiles were NOT regenerated and may be stale`); continue; }
      const html = read(rel);
      const m = html.match(/(<!-- GUIDES:START[^>]*-->)[\s\S]*?(<!-- GUIDES:END -->)/);
      if (!m) die(`${rel}: cannot find the GUIDES:START / GUIDES:END markers`);
      const lacking = slugs.filter((s) => !has(lang, s));
      if (lacking.length) {
        for (const s of slugs) if (!byLang.en.some((x) => x.slug === s)) die(`build-guide.js: KEEP_READING for ${file} names "${s}", which is not an article`);
        warn(`${rel}: not regenerated — ${lang} has no translation of ${lacking.join(', ')}`);
        continue;
      }
      const tiles = slugs.map((s) => ctx.tile(ctx.byLang.find((x) => x.slug === s))).join('\n');
      write(rel, html.replace(m[0], m[1] + '\n' + tiles + '\n        ' + m[2]));
    }
  }

  return { pages: pagesOut.slice(), count: byLang.en.length, counts };
};
