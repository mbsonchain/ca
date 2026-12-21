import { mkdir, copyFile, cp, readFile, writeFile, rm, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { renderTown, escape, bySlug } from '../town-page.js';
import { renderAtlas } from '../atlas.js';
import { homeClock } from '../countdown.js';
import { renderInterviewPage } from '../collection.js';
import { origin, pages, notFound, metadata } from '../site.js';

// Rebuild generated output from scratch so removed pages and assets cannot ship.
await rm('dist', { recursive: true, force: true });
await mkdir('dist/travel', { recursive: true });
await mkdir('dist/visit', { recursive: true });
for (const file of ['measurement.js', 'mobile-preview.html', 'desktop-preview.html']) await copyFile(file, `dist/${file}`);
await cp('assets', 'dist/assets', { recursive: true });

// Keep the original artwork and mask only the three obsolete printed names.
await rename('dist/assets/conamore-map-labelled.png', 'dist/assets/printed-atlas.png');
await writeFile('dist/travel/labelled-map.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>CONAMORE</title>
<style>body{margin:0;display:grid;place-items:center;min-height:100vh;min-height:100dvh}svg{width:100%;max-width:1024px;max-height:100vh;max-height:100dvh}</style>
</head><body>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1536" role="img" aria-label="CONAMORE road map with town names">
  <defs><clipPath id="label">
    <rect x="464" y="593" width="136" height="24"/>
    <rect x="44" y="472" width="121" height="19"/>
    <rect x="112" y="919" width="122" height="21"/>
  </clipPath></defs>
  <image href="/assets/printed-atlas.png" width="1024" height="1536"/>
  <g clip-path="url(#label)">
    <rect width="1024" height="1536" fill="white"/>
    <image href="/assets/conamore-map.png" width="1024" height="1536"/>
  </g>
  <g font-family="DejaVu Serif,Georgia,serif" font-size="18" font-weight="bold"
    fill="#10133b" stroke="white" stroke-width="1.5" paint-order="stroke">
    <text x="466.5" y="610" textLength="147" lengthAdjust="spacingAndGlyphs">${escape(bySlug.get('mountainhead').name)}</text>
    <text x="47" y="488" textLength="116" lengthAdjust="spacingAndGlyphs">${escape(bySlug.get('flowertown').name)}</text>
    <text x="115" y="936" textLength="115" lengthAdjust="spacingAndGlyphs">${escape(bySlug.get('amoretown').name)}</text>
  </g>
</svg></body></html>`);

// Relative module imports inherit the directory, so the cards, town data and
// stylesheet all get new URLs together, including on entry through another page.
const files = [
  'app.js', 'site.js', 'atlas.js', 'places.js', 'collection.js', 'article.js',
  'map-labels.js', 'place-cards.js', 'countdown.js', 'road-network.js', 'routes.js',
  'transit.js', 'town-page.js', 'directions.js', 'directions-view.js', 'map-gestures.js', 'styles.css',
];
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(await readFile(file));
const bundle = '/assets/site-' + hash.digest('hex').slice(0, 16);
await mkdir(`dist${bundle}`, { recursive: true });
for (const file of files) {
  await copyFile(file, `dist${bundle}/${file}`);
  // Previously served HTML can still request the original root paths.
  await copyFile(file, `dist/${file}`);
}
const html = (await readFile('index.html', 'utf8'))
  .replace('href="/styles.css"', `href="${bundle}/styles.css"`)
  .replace('src="/app.js"', `src="${bundle}/app.js"`);

function head(path, page) {
  const meta = metadata(path, page);
  return [
    `<title>${escape(meta.title)}</title>`,
    `<link rel="canonical" href="${escape(meta.url)}">`,
    ...Object.entries(meta.names).map(([name, value]) => `<meta name="${name}" content="${escape(value)}">`),
    ...Object.entries(meta.properties).map(([name, value]) => `<meta property="${name}" content="${escape(value)}">`),
  ].join('\n  ');
}

for (const [path, page] of [...pages, ['/404', notFound]]) {
  let content = html.replace('<!-- page metadata -->', () => head(path, page));
  if (page.home || page.mode) {
    content = content.replace('<body>', '<body class="fixed-map-page">')
      .replace('<main id="main" tabindex="-1"></main>', () => `<main id="main" tabindex="-1">${renderAtlas(page.home, page.mode)}</main>`);
    if (page.home) content = content.replace('<footer class="site-footer">', '<footer class="site-footer">' + homeClock);
  } else if (page.place) {
    content = content.replace('<main id="main" tabindex="-1"></main>',
      () => `<main id="main" tabindex="-1" data-place="${page.place.slug}">${renderTown(page.place)}</main>`);
  } else if (page.interview) {
    content = content.replace('<body>', '<body class="collection-page">')
      .replace('<main id="main" tabindex="-1"></main>', () => `<main id="main" tabindex="-1">${renderInterviewPage()}</main>`)
      .replace('data-nav="collection"', 'data-nav="collection" aria-current="page"');
  }
  if (page.mode || page.place) content = content.replace('data-nav="guide"', 'data-nav="guide" aria-current="page"');
  if (page.place || page.interview) content = content.replace(/<noscript>[\s\S]*?<\/noscript>/, '');
  await writeFile(`dist${page.home ? '/index' : path}.html`, content);
  // A redirect back to / would loop for browsers caching the former / → /home redirect.
  if (page.home) await writeFile('dist/home.html', content);
}

const urls = new Set(Array.from(pages, ([path, page]) => metadata(path, page).url));
await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Array.from(urls, url => `  <url><loc>${escape(url)}</loc></url>`).join('\n')}
</urlset>
`);
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
console.log(`Built CONAMORE with ${pages.size} pages and ${urls.size} canonical URLs.`);
