import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';
import { places } from '../places.js';
import { interviewArticle, interviewPath } from '../collection.js';
import { renderArticle } from '../article.js';

test('towns and both interview URLs are static documents, and only home shows the countdown', async () => {
  execFileSync(process.execPath, ['scripts/build.mjs']);
  const read = path => readFile('dist/' + path + '.html', 'utf8');
  const home = await read('index'), guide = await read('travel-guide');
  const territories = await read('travel-guide/territories');
  assert.match(territories, /class="atlas-page guide-page territory-preview"/);
  assert.match(territories, /class="territory-key"/);
  assert.match(territories, /data-artwork="political"/);
  assert.doesNotMatch(territories, /class="trip-sheet"/);
  for (const html of [guide, territories]) {
    const menu = html.match(/<nav class="map-modes"[^>]*>(.*?)<\/nav>/s)[1];
    assert.deepEqual([...menu.matchAll(/>([^<]+)<\/a>/g)].map(match => match[1]), ['driving', 'transit', 'political']);
    const current = html === guide ? 'road' : 'political';
    assert.match(menu, new RegExp('data-view="' + current + '"[^>]*aria-current="page"'));
  }
  assert.match(territories, /Island Formal/);
  assert.doesNotMatch(guide + home, /territory-preview|territory-key/);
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
  const towns = places.filter(p => !p.area);
  assert.equal((dotLayer.match(/<circle /g) || []).length, towns.length);
  assert.doesNotMatch(dotLayer, /<(?:polyline|line|path|text)\b/);
  for (const { x, y } of towns) assert.ok(dotLayer.includes(`cx="${x}" cy="${y}"`));
  assert.match(guide, /data-artwork="road"/);
  assert.match(guide, /class="map-layer road-layer">/);
  assert.match(guide, /class="map-layer transit-layer" hidden>/);
  assert.match(guide, /src="\/assets\/conamore-map\.png"[^>]*fetchpriority="high"/);
  assert.doesNotMatch(home, /class="hotspot"|class="trip-sheet"/);
  assert.match(guide, /class="guide-background"/);
  for (const place of towns) {
    const html = await read('travel-guide/' + place.slug);
    assert.ok(html.includes('<h1>' + place.name + '</h1>'));
    assert.ok(html.includes(place.detail));
    assert.ok(html.includes('href="/travel-guide?to=' + place.slug + '"'));
    assert.doesNotMatch(html, /class="site-countdown"|Enable JavaScript/);
    for (const nearby of place.nearby) assert.ok(html.includes('href="/travel-guide/' + nearby + '"'));
  }
  assert.doesNotMatch(guide, /class="site-countdown"/);
  const interview = renderArticle(interviewArticle, { highlightQuestions: false });
  for (const slug of ['visit-conamore', interviewPath.slice(1)]) {
    const html = await read(slug);
    assert.ok(html.includes(interview));
    assert.equal((html.match(/class="article-exchange"/g) || []).length, 11);
    assert.doesNotMatch(html, /class="site-countdown"|collection-introduction|interview-invitation|interview-return|Enable JavaScript/);
  }
});
