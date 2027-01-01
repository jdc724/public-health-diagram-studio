// Writes every generated file: templates/*.html, templates/*.svg, guide/index.html, sitemap.xml, 404.html,
// and the marked blocks in index.html.
// Run "npm run build" after editing content. "npm run build -- --check" fails if output is out of date.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Diagram, GROUPS, TEMPLATES } from './content.mjs';
import { GUIDE } from './guide.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const {
  site: SITE,
  updated: UPDATED,
  googleSiteVerification: GOOGLE,
  connect: CONNECT,
  repository,
} = JSON.parse(readFileSync(join(ROOT, 'site.json'), 'utf8'));
const checking = process.argv.includes('--check');
const NAME = 'Public Health Diagram Studio';

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const list = (items, render) => items.map(render).join('\n');
const jsonLd = (data) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`;
const groups = Object.entries(GROUPS).map(([id, name]) => [
  id,
  name,
  TEMPLATES.filter((t) => t.diagram.kind === id),
]);

/* ---------- shared pieces ---------- */
const seo = ({ title, description, path, base, data }) => `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta name="theme-color" content="#0c3a34">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}assets/img/social-card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A flowchart beside the words Public Health Diagram Studio">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}assets/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${base}assets/img/apple-touch-icon.png">
${jsonLd(data)}`;

const browse = (base) => `<div class="browse"><div>
${list(
  groups,
  ([id, name, items]) => `<nav aria-labelledby="browse-${id}"><h2 id="browse-${id}">${esc(name)}</h2><ul>
${list(items, (t) => `<li><a href="${base}templates/${t.slug}.html">${esc(t.name)}</a></li>`)}
</ul></nav>`,
)}
</div></div>`;

// Floating invitation. It stays hidden unless connect.js runs, so it can always be closed.
const connect = (base) =>
  CONNECT
    ? `
<aside class="connect" id="connect" aria-label="Connect with ${esc(CONNECT.name)}" hidden>
<img src="${base}${CONNECT.photo}" alt="${esc(CONNECT.name)}" width="72" height="72">
<div><p><strong>${esc(CONNECT.message)}</strong></p>
<p>${esc(CONNECT.invitation)}</p>
<a href="${esc(CONNECT.url)}" target="_blank" rel="noopener"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M19 8v6M16 11h6"/></svg>${esc(CONNECT.button)}<span class="vh"> with ${esc(CONNECT.name)} on LinkedIn (opens in a new tab)</span></a></div>
<button type="button" id="connect-close"><span class="vh">Close this message</span><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13"/></svg></button>
</aside>
<script src="${base}assets/js/connect.js" defer></script>`
    : '';

const footer = (base, app) => `<footer>
${app ? '<p>Your diagrams stay in this browser. Nothing you write is sent anywhere. Leave out client information.</p>\n' : ''}<p>The templates are a starting point, not legal or medical advice. Your state’s laws, licensing rules and local protocols come first.</p>
<p>Updated <time datetime="${UPDATED}">${new Date(UPDATED + 'T12:00:00Z').toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</time>. Templates are free to reuse with credit under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
<nav aria-label="Footer"><ul><li><a href="${base || './'}">Diagram Studio</a></li><li><a href="${repository}">Source code on GitHub</a></li><li><a href="${repository}/issues/new/choose">Report a problem</a></li></ul></nav>
</footer>${connect(base)}`;

function page({
  title,
  description,
  path,
  heading,
  lead,
  cta,
  main,
  crumbs,
  type = 'WebPage',
  extra = {},
  section,
}) {
  const base = '../';
  const trail = [['Home', '', base], ...crumbs];
  const data = {
    '@graph': [
      {
        '@type': type,
        name: heading,
        description,
        url: SITE + path,
        inLanguage: 'en',
        dateModified: UPDATED,
        isPartOf: { '@type': 'WebSite', name: NAME, url: SITE },
        license: 'https://creativecommons.org/licenses/by/4.0/',
        ...extra,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map(([name, to], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          item: SITE + to,
        })),
      },
    ],
  };
  const current = (s) => (s === section ? ` aria-current="${path.endsWith('/') ? 'page' : 'true'}"` : '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${seo({ title, description, path, base, data })}
<link rel="stylesheet" href="${base}assets/css/app.css">
<link rel="stylesheet" href="${base}assets/css/pages.css">
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>
<header>
<a class="brand" href="${base}">${NAME}</a>
<nav aria-label="Main"><ul><li><a href="${base}#start">My diagrams</a></li><li><a href="${base}templates/"${current('templates')}>Templates</a></li><li><a href="${base}guide/"${current('guide')}>Guide</a></li></ul></nav>
</header>
<main id="main" tabindex="-1">
<div class="hero">
<nav class="crumbs" aria-label="Breadcrumb"><ol>${trail.map(([name, , href], i) => (i === trail.length - 1 ? `<li aria-current="page">${esc(name)}</li>` : `<li><a href="${href}">${esc(name)}</a></li>`)).join('')}</ol></nav>
<h1>${esc(heading)}</h1>
<p>${esc(lead)}</p>
${cta}
</div>
<div class="doc">
${main}
</div>
</main>
${browse(base)}
${footer(base)}
</body>
</html>
`;
}

/* ---------- pages ---------- */
const out = new Map();
const drawn = new Map(TEMPLATES.map((t) => [t, Diagram.normalize(t.diagram)]));
const tall = (t) => {
  const [, , w, h] = Diagram.scene(drawn.get(t)).view;
  return h > w * 1.1;
};
const thumbs = (items, toPage, toApp) => `<ul class="thumbs">
${list(items, (t) => `<li><img src="${toPage}${t.slug}.svg" alt=""${tall(t) ? ' class="tall"' : ''} width="300" height="190" loading="lazy"><div class="about"><b>${esc(t.name)}</b><span>${esc(t.summary)}</span></div><div class="row"><a href="${toPage}${t.slug}.html">Preview<span class="vh"> ${esc(t.name)}</span></a><a class="cta" href="${toApp}?use=${t.slug}">Use<span class="vh"> ${esc(t.name)} template</span></a></div></li>`)}
</ul>`;
for (const t of TEMPLATES) {
  const d = drawn.get(t);
  const kind = d.kind === 'org' ? 'organizational chart' : 'flowchart';
  out.set(`templates/${t.slug}.svg`, Diagram.svg(d) + '\n');
  out.set(
    `templates/${t.slug}.html`,
    page({
      title: `${t.name} ${d.kind === 'org' ? 'Org Chart' : 'Flowchart'} Template`,
      description: `Free ${kind} template for health departments. ${t.summary} Edit it online, then download a picture or accessible PDF.`,
      path: `templates/${t.slug}.html`,
      section: 'templates',
      heading: `${t.name} ${kind}`,
      lead: t.summary,
      crumbs: [
        ['Templates', 'templates/', './'],
        [t.name, `templates/${t.slug}.html`],
      ],
      cta: `<a class="cta" href="../?use=${t.slug}">Use this template</a>`,
      extra: { image: `${SITE}templates/${t.slug}.svg` },
      main: `<div class="figure">${Diagram.svg(d)}</div>
<p>This is a starting point. Check it against your state’s laws and local protocols, and change anything that works differently where you are.</p>
<h2>In words</h2>
<div class="words">${Diagram.toHtml(d)}</div>${
        t.refs.length
          ? `
<h2>Learn more</h2>
<ul class="ticks">${t.refs.map(([name, url]) => `<li><a href="${esc(url)}">${esc(name)}</a></li>`).join('')}</ul>`
          : ''
      }`,
    }),
  );
}
out.set(
  'templates/index.html',
  page({
    title: 'Flowchart and Org Chart Templates for Health Departments',
    description: `${TEMPLATES.length} free flowchart and organizational chart templates for local health departments. Edit them online and download pictures or accessible PDFs.`,
    path: 'templates/',
    section: 'templates',
    heading: 'Diagram templates for health departments',
    lead: `${TEMPLATES.length} diagrams to adapt, from outbreak investigations to incident command.`,
    crumbs: [['Templates', 'templates/']],
    cta: '<a class="cta" href="../">Open Diagram Studio</a>',
    type: 'CollectionPage',
    main: list(groups, ([, name, items]) => `<h2>${esc(name)}</h2>\n${thumbs(items, '', '../')}`),
  }),
);
out.set(
  'guide/index.html',
  page({
    title: 'How to Make Flowcharts and Org Charts People Understand',
    description:
      'A short guide to clear, accessible flowcharts and organizational charts: shapes, decisions, lanes, color, alt text and keeping charts current.',
    path: 'guide/',
    section: 'guide',
    heading: 'How to draw diagrams people understand',
    lead: 'A short guide to flowcharts and organizational charts for health departments.',
    crumbs: [['Guide', 'guide/']],
    cta: '<a class="cta" href="../">Open Diagram Studio</a>',
    main: `<nav aria-label="On this page"><ul class="toc">
${list(GUIDE, ([id, h]) => `<li><a href="#${id}">${esc(h)}</a></li>`)}
</ul></nav>
<div class="guide">
${list(GUIDE, ([id, h, html]) => `<h2 id="${id}">${esc(h)}</h2>\n${html}`)}
</div>`,
  }),
);

/* ---------- home page blocks ---------- */
const HOME = {
  title: 'Public Health Diagram Studio: Free Flowcharts and Org Charts',
  description: `Make flowcharts and organizational charts for public health. Start from ${TEMPLATES.length} templates or a pasted list. Free, private and accessible.`,
};
const fill = (html, name, content) => {
  const mark = new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!mark.test(html)) throw new Error(`index.html is missing the ${name} markers`);
  return html.replace(mark, (_, a, b) => `${a}\n${content}\n${b}`);
};
let home = readFileSync(join(ROOT, 'index.html'), 'utf8');
home = fill(
  home,
  'seo',
  seo({
    ...HOME,
    path: '',
    base: '',
    data: {
      '@graph': [
        { '@type': 'WebSite', name: NAME, url: SITE, inLanguage: 'en' },
        {
          '@type': 'WebApplication',
          name: NAME,
          url: SITE,
          description: HOME.description,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Any',
          browserRequirements: 'Requires JavaScript',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          image: `${SITE}assets/img/social-card.png`,
          dateModified: UPDATED,
          audience: { '@type': 'Audience', audienceType: 'Local health department staff' },
        },
      ],
    },
  }) + (GOOGLE ? `\n<meta name="google-site-verification" content="${esc(GOOGLE)}">` : ''),
);
home = fill(
  home,
  'templates',
  list(
    groups,
    ([, name, items]) => `<h3>${esc(name)}</h3>
${thumbs(items, 'templates/', './')}`,
  ),
);
home = fill(home, 'footer', footer('', true));
out.set('index.html', home);

/* ---------- 404 and sitemap ---------- */
out.set(
  '404.html',
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page not found | ${NAME}</title>
<meta name="robots" content="noindex">
<link rel="icon" href="${SITE}assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${SITE}assets/css/app.css">
<link rel="stylesheet" href="${SITE}assets/css/pages.css">
</head>
<body>
<main>
<div class="hero"><h1>Page not found</h1><p>The page may have moved. Diagram Studio links to everything.</p><a class="cta" href="${SITE}">Open Diagram Studio</a></div>
</main>
</body>
</html>
`,
);
const paths = [...out.keys()]
  .filter((p) => p.endsWith('.html') && p !== '404.html')
  .map((p) => p.replace(/index\.html$/, ''))
  .sort();
out.set(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${list(paths, (p) => `<url><loc>${SITE}${p}</loc><lastmod>${UPDATED}</lastmod></url>`)}
</urlset>
`,
);

/* ---------- write or compare ---------- */
const stale = [];
for (const [path, raw] of out) {
  const text = raw.replace(/\n{2,}/g, '\n');
  const file = join(ROOT, path);
  if (existsSync(file) && readFileSync(file, 'utf8') === text) continue;
  stale.push(path);
  if (!checking) {
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
}
for (const dir of ['templates', 'guide']) {
  for (const f of existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)) : [])
    if (!out.has(`${dir}/${f}`)) stale.push(`${dir}/${f} (no longer generated: delete it)`);
}
if (checking && stale.length) {
  console.error(`Out of date. Run "npm run build" and commit:\n  ${stale.join('\n  ')}`);
  process.exit(1);
}
console.log(
  checking ? `${out.size} generated files are up to date.` : `Wrote ${stale.length} of ${out.size} files.`,
);
