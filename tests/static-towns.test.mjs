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
  assert.equal(territories, guide);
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

test('the revised guide separates town stories from map travel notices', async () => {
  const { stationInfo } = await import('../directions-view.js');
  const { renderTown, escape } = await import('../town-page.js');
  const revised = places.filter(place => place.notes);
  assert.ok(revised.length >= 15);
  for (const place of revised) {
    const town = renderTown(place);
    const card = stationInfo(place.slug, { minute: 480, day: 'Tue' });
    assert.ok(town.includes(escape(place.detail)));
    assert.ok(!town.includes(escape(place.notes)));
    assert.ok(card.includes(escape(place.notes)));
  }
  const stories = new Map(places.map(p => [p.slug, p.detail]));
  assert.match(stories.get('freetown'), /8:20 AM.*Freetown Underground.*9:05.*five minutes late for work/);
  assert.match(stories.get('freeport'), /Freeport Main Station to Freetown Station in 45 minutes/);
  assert.match(stories.get('flowertown'), /Central Bay/);
  assert.match(stories.get('clifftown'), /CONAMORE Bay/);
  assert.match(stories.get('laketown'), /southern shore of Lake FORMAL/);
});
