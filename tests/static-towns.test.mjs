import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';
import { siteDescription, pages, normalizePageUrl, origin } from '../site.js';
import { places } from '../places.js';
import { escape, renderTown, placeUrl, bySlug, publicSlug, townId } from '../town-page.js';
import { interviewArticle, interviewPath } from '../collection.js';
import { renderArticle } from '../article.js';

function checkStory(html, place) {
  const story = html.match(/<div class="detail-story">([\s\S]*?)<\/div>/)[1];
  const paragraphs = [...story.matchAll(/<p>([^<]+)<\/p>/g)].map(match => match[1]);
  if (place.slug === 'amoretown') assert.equal(paragraphs.length, 3);
  else assert.ok(paragraphs.length >= 2 && paragraphs.length <= 3, place.name);
  assert.deepEqual(paragraphs, place.detail.split('\n\n').map(escape));
  // Keep the text intact when paragraph boundaries are stripped for copying.
  assert.equal(story.replace(/<\/?p>/g, ''), escape(place.detail.replaceAll('\n\n', ' ')));
}

test('towns and both interview URLs are static documents, and only home shows the countdown', async () => {
  execFileSync(process.execPath, ['scripts/build.mjs']);
  const read = path => readFile('dist/' + path + '.html', 'utf8');
  const home = await read('index'), guide = await read('travel'), transit = await read('travel/transit');
  const bundle = guide.match(/src="(\/assets\/site-[0-9a-f]{16})\/app\.js"/)?.[1];
  assert.ok(bundle, 'map code and styles need a shared build version');
  for (const file of ['app.js', 'place-cards.js', 'town-page.js', 'places.js', 'styles.css']) {
    assert.equal(await readFile(`dist${bundle}/${file}`, 'utf8'), await readFile(file, 'utf8'));
  }
  const printed = await read('travel/labelled-map');
  assert.match(printed, /<text x="47" y="488"[^>]*>Flowertown<\/text>/);
  assert.match(printed, /<text x="115" y="936"[^>]*>Amoretown<\/text>/);
  assert.equal(await read('home'), home);
  assert.ok(pages.get('/')?.home);
  assert.ok(home.includes('href="/" aria-current="page">home</a>'));
  assert.ok(home.includes('href="https://desertformal.com/"'));
  assert.ok(home.includes('href="https://www.strikeout.us/"'));
  assert.match(transit, /data-artwork="transit"/);
  assert.match(transit, /data-view="transit" href="\/travel\/transit" aria-current="page"/);
  assert.match(transit, /class="map-layer transit-layer">/);
  assert.match(guide, /href="\/travel\/transit"/);
  assert.equal(places.length + 5, pages.size);
  assert.ok(pages.has('/travel/amore-point'));
  const sitemap = await readFile('dist/sitemap.xml', 'utf8');
  assert.equal(sitemap.match(/<loc>/g).length, pages.size - 1);
  assert.ok(!sitemap.includes('/visit/conamore'));
  assert.ok(!sitemap.includes('/home'));
  for (const [path, page] of pages) {
    const html = await read(path.slice(1) || 'index');
    assert.ok(html.includes(`href="${bundle}/styles.css"`) && html.includes(`src="${bundle}/app.js"`), path);
    assert.doesNotMatch(html, /href="[^"]*\/home"/);
    assert.ok(html.includes('<title>' + escape(page.title) + '</title>'));
    if (path === '/') assert.equal(page.title, 'CONAMORE');
    else assert.match(page.title, / - CONAMORE$/);
    const canonical = origin + (page.canonical || path);
    assert.ok(sitemap.includes('<loc>' + canonical + '</loc>'));
    assert.ok(html.includes('rel="canonical" href="' + canonical + '"'));
    assert.ok(html.includes('property="og:url" content="' + canonical + '"'));
    assert.ok(html.includes('property="og:image" content="' + origin + '/assets/share-flower.png"'));
    assert.ok(html.includes('name="robots" content="index, follow"'));
    assert.doesNotMatch(html, /noindex|nofollow|href="\/(travel-guide|visit-conamore)/);
    const description = escape(page.description || siteDescription);
    for (const field of ['og:description', 'twitter:description', 'description']) {
      assert.ok(html.includes('"' + field + '" content="' + description + '"'));
    }
  }
  assert.ok((await readFile('dist/robots.txt', 'utf8')).includes(origin + '/sitemap.xml'));
  assert.ok((await read('travel/orangepoint')).includes('content="' + siteDescription + '"'));
  const menu = guide.match(/<nav class="map-modes"[^>]*>(.*?)<\/nav>/s)[1];
  assert.deepEqual([...menu.matchAll(/>([^<]+)<\/a>/g)].map(match => match[1]), ['driving', 'transit']);
  assert.match(menu, /data-view="road"[^>]*aria-current="page"/);
  assert.match(guide, /class="trip-sheet"/);
  assert.doesNotMatch(guide + home, /territory-preview|territory-key|data-view="political"/);
  assert.match(home, /class="site-countdown"/);
  for (const html of [home, guide]) {
    assert.match(html, /class="map-canvas"/);
    assert.equal((html.match(/class="map-image"/g) || []).length, 2);
  }
  assert.match(home, /data-artwork="home"/);
  assert.match(home, /class="map-layer road-layer" hidden>/);
  assert.match(home, /class="map-layer transit-layer">/);
  assert.match(home, /src="\/assets\/conamore-transit-terrain\.webp"[^>]*fetchpriority="high"/);
  const dotLayer = home.match(/<svg class="home-dots"[^>]*>(.*?)<\/svg>/s)[1];
  for (const slug of ['freetown-formal', 'island-formal']) {
    await assert.rejects(read('travel/' + slug), { code: 'ENOENT' });
  }
  assert.equal((dotLayer.match(/<circle /g) || []).length, places.length);
  assert.doesNotMatch(dotLayer, /<(?:polyline|line|path|text)\b/);
  for (const { x, y } of places) assert.ok(dotLayer.includes(`cx="${x}" cy="${y}"`));
  assert.match(guide, /data-artwork="road"/);
  assert.match(guide, /class="map-layer road-layer">/);
  assert.match(guide, /class="map-layer transit-layer" hidden>/);
  assert.match(guide, /src="\/assets\/conamore-map\.png"[^>]*fetchpriority="high"/);
  assert.doesNotMatch(home, /class="hotspot"|class="trip-sheet"/);
  assert.match(guide, /class="guide-background"/);
  for (const place of places) {
    const html = await read(placeUrl(place).slice(1));
    assert.ok(Number.isInteger(place.population) && place.population > 0);
    const area = place.populationArea ? ' (' + escape(place.populationArea) + ')' : '';
    const heading = html.match(/<header class="detail-heading">([\s\S]*?)<\/header>/)[1];
    const slug = publicSlug(place.slug);
    assert.equal(townId(slug), place.slug);
    assert.ok(guide.includes(`data-place="${place.slug}"`) && transit.includes(`data-place="${place.slug}"`));
    assert.deepEqual(heading.trim().split(/\s*\n\s*/), [
      `<h1><a href="/travel?place=${slug}" title="Show on map">${escape(place.name)}</a></h1>`,
      `<p class="population">Population ${place.population.toLocaleString('en-US')}${slug === 'amoreport' ? '*' : ''}${area}</p>`,
      `<p>${escape(place.region)}</p>`,
    ]);
    checkStory(html, place);
    assert.ok(html.includes('name="description" content="' + escape(place.intro === '404' ? siteDescription : place.intro) + '"'));
    assert.doesNotMatch(html, /<img\b|<picture\b|map-crop/);
    assert.doesNotMatch(html, /detail-directions|travel-guide\?to=|>Directions</i);
    assert.match(html, /<nav class="nearby" aria-label="Keep exploring">/);
    assert.doesNotMatch(html, /class="site-countdown"|Enable JavaScript/);
    for (const nearby of place.nearby) assert.ok(html.includes('href="' + placeUrl(bySlug.get(nearby)) + '"'));
  }
  assert.doesNotMatch(guide, /class="site-countdown"/);
  const interview = renderArticle(interviewArticle, { highlightQuestions: false });
  for (const slug of ['visit', interviewPath.slice(1)]) {
    const html = await read(slug);
    const header = html.match(/<header class="interview-header">([\s\S]*?)<\/header>/);
    assert.ok(header && header.index < html.indexOf(interview));
    const deck = header[1].match(/<h1 class="collection-wordmark">[\s\S]*?<p class="interview-deck">([\s\S]*?)<\/p>/);
    assert.ok(deck);
    assert.equal(deck[1].replace(/<[^>]+>/g, ''), 'In anticipation of CONAMORE, Desert FORMAL caught up with its architect, Matteo Alessandro Salvadei, at his apartment in Rome to talk about love, FORMAL, and the extraordinary nature of ordinary things.');
    assert.match(header[1], /<\/p>\s*<time class="interview-date" datetime="2026-10-14">October 14, 2026<\/time>/);
    assert.equal((header[1].match(/<time\b/g) || []).length, 1);
    assert.ok(html.includes(interview));
    assert.equal((html.match(/class="article-exchange"/g) || []).length, 11);
    assert.doesNotMatch(html, /class="site-countdown"|collection-introduction|interview-invitation|interview-return|Enable JavaScript/);
  }
});

test('the revised guide separates town stories from map travel notices', async () => {
  const { stationInfo } = await import('../directions-view.js');
  const revised = places.filter(place => place.notes);
  assert.equal(revised.length, 20);
  for (const place of revised) {
    const town = renderTown(place);
    const card = stationInfo(place.slug, { minute: 480, day: 'Tue' });
    checkStory(town, place);
    assert.doesNotMatch(town, /<img\b|<picture\b|map-crop/);
    assert.ok(!town.includes(escape(place.notes)));
    assert.ok(card.includes(escape(place.notes)));
  }
  const stories = new Map(places.map(p => [p.slug, p.detail]));
  assert.match(stories.get('freetown'), /Time stops and the only thing that moves are the crashing waves\.$/);
  assert.match(stories.get('sfida'), /they probably left the house yesterday/);
  assert.equal(places.find(p => p.slug === 'punto-damore').name, 'Amore Point');
  assert.equal(places.find(p => p.slug === 'freetown').population, 902220);
  assert.equal(places.find(p => p.slug === 'us-city').population, 18216347);
  assert.match(renderTown(bySlug.get('amoreport')), /Population 698,732\* \(in US City metro\)/);
  assert.match(stories.get('santamore'), /^East of the Santamore Mountains,/);
  assert.match(stories.get('freeport'), /Established in 1977/);
  assert.match(stories.get('amoretown'), /Article 13 .*northern border of Centroamore to Open City/);
  assert.match(stories.get('amoretown'), /Amore Accords/);
  assert.match(stories.get('flowertown'), /Capo Nostra/);
  assert.match(renderTown(bySlug.get('amoretown')), /Population 444,317\s*\(metro\)/);
  assert.equal(bySlug.get('flowertown').population, 12426);
  assert.equal(bySlug.get('flowertown').region, 'Capitol District');
  assert.equal(bySlug.get('amoretown').region, 'Centroamore');
  assert.match(stories.get('laketown'), /southern shore of Lake FORMAL/);
  assert.match(stories.get('formal-city'), /Duce Conamore/);
  assert.equal(places.find(p => p.slug === 'orangepoint').intro, '404');
  assert.match(stories.get('orangepoint'), /declined to submit a statement/);
  assert.match(stories.get('hollywood'), /VENEZIA/);
  assert.match(stories.get('santamore'), /Baia dei Santi/);
  assert.match(stories.get('sunset-cliffs'), /You can see the sun anytime\.$/);
});

test('old homepage links retain their query and anchor at the domain root', () => {
  for (const path of ['/', '/home', '/home/', '/home.html', '/index.html']) {
    const url = new URL(path + '?utm_source=link#main', origin);
    normalizePageUrl(url);
    assert.equal(url.href, origin + '/?utm_source=link#main');
  }
});

test('legacy direction parameters retain endpoints, closures and anchors', () => {
  const url = new URL('/travel?mode=transit&from=punto-damore&to=freeport&closed=test#main', origin);
  normalizePageUrl(url);
  assert.equal(url.href, origin + '/travel/transit?from=amore-point&to=freeport&closed=test#main');
});
