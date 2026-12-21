import test from 'node:test';
import assert from 'node:assert/strict';
import { planTrip, names, roads, towns } from '../routes.js';
import { places } from '../places.js';
import { normalizePageUrl, pages } from '../site.js';

const findRoute = (from, to, closed) => planTrip(from, to, 'road', 360, closed).legs ?? null;

test('the northern island road is shorter than the road from Freetown to Goldpoint', () => {
  for (const [from, to, minutes] of [['freeport', 'freetown', 135], ['freetown', 'goldpoint', 235]]) {
    assert.equal(planTrip(from, to, 'road', 360).driving, minutes);
    assert.equal(planTrip(to, from, 'road', 360).driving, minutes);
  }
});

test('the renamed towns and every regional link resolve on the revised atlas', () => {
  const expected = { goldpoint:[886,814], greenpoint:[947,946], sfida:[821,973], orangepoint:[957,1076], flowertown:[46,501], amoretown:[245,929] };
  for (const [slug, point] of Object.entries(expected)) {
    const place = towns.find(p => p.slug === slug);
    assert.deepEqual([place.x, place.y], point);
  }
  assert.equal(towns.length, 20);
  assert.equal(places.find(p => p.slug === 'freetown').region, 'Freetown FORMAL');
  assert.equal(places.find(p => p.slug === 'greenpoint').region, 'Island FORMAL');
  assert.ok(towns.every(p => p.x !== 874 || p.y !== 1174));
  for (const p of places) for (const slug of p.nearby) assert.ok(places.some(other => other.slug === slug));
});

test('the bay road reaches Flowertown and the Intercity serves Amoretown', () => {
  const bay = planTrip('us-city', 'flowertown', 'road', 360);
  assert.equal(bay.driving, 180);
  assert.equal(bay.drivingMiles, 110);
  assert.equal(planTrip('us-city', 'flowertown', 'transit', 360).status, 'unconnected');
  assert.equal(planTrip('us-city', 'amoretown', 'transit', 360).status, 'ok');
});

test('every town pair connects in both directions on the surveyed network', () => {
  for (const a of towns) for (const b of towns) {
    const route = findRoute(a.slug, b.slug);
    let node = a.slug;
    for (const step of route) {
      assert.equal(step.from, node);
      assert.ok(names.has(step.to));
      node = step.to;
    }
    assert.equal(node, b.slug);
  }
  assert.equal(findRoute('island-formal', 'hollywood'), null);
  assert.equal(new Set(roads.map(r => r.id)).size, roads.length);
  for (const edge of roads) {
    for (const [id, index] of [[edge.from,0],[edge.to,-1]]) {
      const town = towns.find(p => p.slug === id);
      if (town) assert.deepEqual(edge.geometry.split(' ').at(index).split(',').map(Number), [town.x,town.y]);
    }
  }
});

test('Mountainhead has one canonical page and old town and direction links still work', () => {
  const town = new URL('https://www.visitconamore.com/travel/mountaintop');
  normalizePageUrl(town);
  assert.equal(town.pathname, '/travel/mountainhead');
  assert.equal(pages.get(town.pathname).place.name, 'Mountainhead');
  assert.equal(pages.has('/travel/mountaintop'), false);
  for (const field of ['place', 'from', 'to']) {
    const link = new URL('/travel?mode=transit&' + field + '=mountaintop&closed=mountaintop~laketown~east-shore', town);
    normalizePageUrl(link);
    assert.equal(link.pathname, '/travel/transit');
    assert.equal(link.searchParams.get(field), 'mountainhead');
    assert.ok(roads.some(road => road.id === link.searchParams.get('closed')));
  }
});

test('a closed lake road sends directions around the other shore', () => {
  const [usual] = findRoute('mountainhead','laketown');
  const detour = findRoute('mountainhead','laketown',new Set([usual.edge.id]));
  assert.equal(detour.length, 1);
  assert.notEqual(detour[0].edge.variant, usual.edge.variant);
});

test('ferry closures reroute or disconnect islands and reopening restores the crossing', () => {
  const crossing = findRoute('freetown','clifftown')[0].edge;
  assert.equal(crossing.mode, 'ferry');
  const detour = findRoute('freetown','clifftown',new Set([crossing.id]));
  assert.ok(detour.length > 1);
  assert.ok(detour.every(leg => leg.edge.id !== crossing.id));
  const island = findRoute('goldpoint','greenpoint')[0].edge;
  assert.equal(findRoute('orangepoint','freetown',new Set([island.id])), null);
  assert.ok(findRoute('orangepoint','freetown').some(leg => leg.edge.id === island.id));
  assert.deepEqual(findRoute('orangepoint','orangepoint'), []);
});
