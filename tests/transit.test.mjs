import assert from 'node:assert/strict';
import test from 'node:test';
import { planTrip, itinerary, roads, towns } from '../routes.js';
import { renderAtlas, townTarget } from '../atlas.js';
import { bayFerryId, postedClosures } from '../road-network.js';
import { clockTime, lines, nextTrip, serviceTime, stationDepartures } from '../transit.js';
import { mapOverlay, routeResult, stationInfo } from '../directions-view.js';
import { directionsControls, setupMapArtwork } from '../directions.js';

const visibleText = html => html.replace(/<[^>]+>/g, '');

test('Flowertown to Hollywood is direct in both directions and through trains stay together', () => {
  for (const [from, to] of [['hollywood', 'flowertown'], ['flowertown', 'hollywood']]) {
    const r = planTrip(from, to, 'transit', 320);
    assert.deepEqual(r.legs.map(leg => leg.to), [to]);
    assert.equal(r.riding, 255);
  }
  const r = planTrip('amoreport', 'hollywood', 'transit', 330);
  assert.deepEqual(r.legs.map(leg => leg.to), ['us-city', 'flowertown', 'hollywood']);
  assert.equal(itinerary(r.legs).length, 1);
  assert.equal(r.riding, 55 + 225 + 255 + 16);
  assert.equal(r.waiting, 0);
  assert.equal(r.total, r.driving + r.riding + r.waiting);
  assert.deepEqual(stationDepartures('open-city', 0), []);
  assert.equal(planTrip('amoreport', 'us-city', 'transit', 330, [bayFerryId]).status, 'ok');
});

test('bay ferries and regional rail run around the clock with separate vehicle departures', () => {
  for (const [from, to] of [['amoreport', 'us-city'], ['us-city', 'amoreport']]) {
    const board = stationDepartures(from, 0).filter(trip => trip.to === to);
    const times = name => board.filter(trip => trip.name === name).map(trip => trip.departure);
    const passenger = times('Passenger ferry'), vehicle = times('Vehicle ferry'), regional = times('Regional train');
    for (const [start, end, a, b, c] of [
      [0, 300, 20, 120, 30], [300, 360, 10, 60, 15], [360, 540, 5, 30, 10],
      [540, 960, 10, 60, 15], [960, 1140, 5, 30, 10], [1140, 1440, 10, 60, 15],
    ]) {
      for (const [series, interval] of [[passenger, a], [vehicle, b], [regional, c]]) {
        const expected = [];
        for (let t = start; t < end; t += interval) expected.push(t);
        assert.deepEqual(series.filter(t => t >= start && t < end), expected);
      }
    }
    assert.ok(board.filter(t => t.edge.mode === 'ferry').every(t => t.arrival - t.departure === 45));
    assert.ok(board.filter(t => t.name === 'Regional train').every(t => t.arrival - t.departure === 85));
    const ferry = planTrip(from, to, 'transit', 421);
    const car = planTrip(from, to, 'road', 421);
    assert.deepEqual([ferry.legs[0].name, ferry.total], ['Passenger ferry', 49]);
    assert.deepEqual([car.legs[0].name, car.total], ['Vehicle ferry', 74]);
    const canceled = [ferry.legs[0].edge.id];
    const train = planTrip(from, to, 'transit', 420, canceled);
    assert.equal(train.legs[0].edge.mode, 'train');
    assert.notEqual(ferry.legs[0].edge.id, train.legs[0].edge.id);
    assert.notEqual(ferry.legs[0].edge.geometry, train.legs[0].edge.geometry);
    assert.equal(planTrip(from, to, 'road', 420, canceled).driving, 205);
    const panel = stationInfo(from, {minute: 0, day: 'Thu'});
    assert.match(panel, /Passenger ferry to .*? · 45 min/);
    assert.match(panel, /Vehicle ferry to .*? · 45 min/);
    assert.match(panel, /Every 5–10 min/);
    assert.ok(panel.length < 2300);
    for (const mode of ['road','transit']) assert.equal(planTrip(from,to,mode,1439).arrival, 1485);
  }
});

test('the Underground serves only the island and US Rail projects have no departures', () => {
  for (const edge of lines.filter(edge => edge.mode === 'train')) {
    assert.equal(edge.operator, edge.id === 'freeport~freetown' ? 'Freetown Underground' : 'US Rail');
  }
  const unfinished = lines.filter(e => e.status === 'in-progress');
  assert.deepEqual(unfinished.map(e => e.id).sort(), ['amoreport~camporella', 'flowertown~formal-city', 'formal-city~hollywood', 'formal-city~sfida', 'hollywood~santamore', 'santamore~formal-city']);
  for (const edge of unfinished) {
    assert.equal(nextTrip(edge.from, edge.to, 0), undefined);
    assert.equal(nextTrip(edge.to, edge.from, 0), undefined);
  }
  for (const [from, to] of [['formal-city', 'hollywood'], ['flowertown', 'formal-city'], ['hollywood', 'santamore'], ['santamore', 'formal-city']]) {
    assert.equal(planTrip(from, to, 'transit', 335).status, 'unconnected');
    assert.equal(planTrip(to, from, 'transit', 335).status, 'unconnected');
    assert.equal(planTrip(from, to, 'road', 335).status, 'ok');
  }
  assert.equal(planTrip('amoreport', 'camporella', 'transit', 335).status, 'unconnected');
  for (const stop of ['goldpoint', 'greenpoint', 'orangepoint', 'camporella', 'punto-damore']) {
    assert.ok(stationDepartures(stop, 0).every(d => d.edge.mode === 'ferry'));
  }
});

test('boards show only departures within the current day, including overnight trains', () => {
  for (const edge of lines.filter(e => e.status === 'running')) {
    for (const [a, b] of [[edge.from, edge.to], [edge.to, edge.from]]) {
      const runs = stationDepartures(a, 0).filter(row => row.to === b && row.name !== 'Vehicle ferry');
      assert.ok(runs.length >= 1);
      const first = runs[0], last = runs.at(-1);
      assert.deepEqual(nextTrip(a, b, first.departure), first);
      assert.notEqual(nextTrip(a, b, first.departure + 1)?.run, first.run);
      assert.equal(nextTrip(a, b, last.departure + 1), undefined);
      assert.ok(runs.every(trip => trip.departure >= 0 && trip.departure < 1440 && trip.arrival > trip.departure));
    }
  }
  assert.equal(planTrip('hollywood', 'freetown', 'transit', 600).status, 'unconnected');
  assert.equal(planTrip('open-city', 'hollywood', 'road', 1439).status, 'ok');
  assert.match(clockTime(planTrip('open-city', 'hollywood', 'road', 1439).arrival), /\(\+1 day\)/);
});

test('Goldpoint and Greenpoint offer hourly passenger ferries and separate vehicle sailings', () => {
  for (const [from, to] of [['goldpoint', 'greenpoint'], ['greenpoint', 'goldpoint']]) {
    const board = stationDepartures(from, 0).filter(trip => trip.to === to);
    for (const [mode, name, minutes, hours, overnight] of [
      ['transit', 'Passenger ferry', 40, [0, ...Array.from({ length: 19 }, (_, i) => i + 5)], 1440],
      ['road', 'Vehicle ferry', 150, [5, 8, 11, 14, 17, 20, 23], 1740],
    ]) {
      const trips = board.filter(trip => trip.name === name);
      assert.deepEqual(trips.map(t => t.departure), hours.map(h => h * 60));
      assert.ok(trips.every(t => t.arrival - t.departure === minutes));
      for (const [at, departure] of [[0, hours[0] * 60], [1, 300], [1380, 1380], [1381, overnight]]) {
        const route = planTrip(from, to, mode, at);
        assert.deepEqual([route.legs[0].name, route.waiting, route.riding, route.arrival],
          [name, departure - at, minutes, departure + minutes]);
      }
    }
    const panel = stationInfo(from, { minute: 1, day: 'Tue' });
    assert.match(panel, /Passenger ferry to .*? · 40 min/);
    assert.match(panel, /Vehicle ferry to .*? · 2 hr 30 min/);
    assert.match(stationInfo(from, { minute: 1381, day: 'Tue' }), /Next passenger ferry · 12:00 AM \(\+1 day\)/);
  }
});

test('the Sunday market trip leaves time for breakfast and gets back at 10:40', () => {
  const outbound = planTrip('goldpoint', 'greenpoint', 'transit', 7 * 60);
  const inbound = planTrip('greenpoint', 'goldpoint', 'transit', 10 * 60);
  assert.equal(clockTime(outbound.arrival), '7:40 AM');
  assert.equal(clockTime(inbound.arrival), '10:40 AM');
  const notice = stationInfo('greenpoint', { minute: 7 * 60, day: 'Sun' });
  assert.match(notice, /arrive at 7:40 for breakfast/);
  assert.match(notice, /10 AM boat gets you home by 10:40/);
});

test('a drive arriving at Goldpoint at 8:01 waits for the 11:00 vehicle ferry', () => {
  const route = planTrip('freetown', 'orangepoint', 'road', 246);
  assert.deepEqual(route.legs.map(leg => [leg.to, leg.departure, leg.arrival]),
    [['goldpoint', 246, 481], ['greenpoint', 660, 810], ['orangepoint', 810, 960]]);
  assert.equal(route.legs[1].name, 'Vehicle ferry');
});

test('the nightly crossing runs both ways and still plans a missed departure', () => {
  for (const [from, to] of [['camporella', 'freeport'], ['freeport', 'camporella']]) {
    const crossings = stationDepartures(from, 0).filter(trip => trip.to === to);
    assert.deepEqual(crossings.map(trip => [trip.departure, trip.arrival]), [[1140, 1920]]);
    for (const mode of ['road', 'transit']) {
      const tonight = planTrip(from, to, mode, 1140), tomorrow = planTrip(from, to, mode, 1141);
      assert.equal(tonight.total, 780);
      assert.equal(tonight.waiting, 0);
      assert.equal(tomorrow.waiting, 1439);
      assert.equal(clockTime(tomorrow.arrival), '8:00 AM (+2 days)');
    }
  }
  const transfer = planTrip('camporella', 'freetown', 'transit', 1140);
  assert.deepEqual(transfer.legs.map(leg => [leg.to, leg.departure, leg.arrival]),
    [['freeport', 1140, 1920], ['freetown', 1940, 1985]]);
  assert.equal(transfer.waiting, 20);
  assert.equal(transfer.legs[1].name, 'Freetown Underground');
  assert.equal(clockTime(transfer.arrival), '9:05 AM (+1 day)');
  const steps = routeResult('camporella', 'freetown', 'transit', transfer, { minute: 1140, day: 'Tue' }, []);
  assert.match(steps, /Overnight ferry.*Freetown Underground.*8:20 AM \(\+1 day\) – 9:05 AM \(\+1 day\)/s);
  assert.doesNotMatch(steps, /US Rail/);
  assert.match(stationInfo('camporella', { minute: 1141, day: 'Tue' }), /7:00 PM \(\+1 day\) to Freeport · arrives 8:00 AM \(\+2 days\)/);
});

test('the Pacific service day rolls over at local midnight and respects seasonal offsets', () => {
  for (const [iso, minute] of [
    ['2026-11-26T07:59:00Z', 1439], ['2026-11-26T08:00:00Z', 0],
    ['2027-06-10T07:00:00Z', 0], ['2027-03-14T10:00:00Z', 180],
  ]) assert.equal(serviceTime(new Date(iso)).minute, minute);
  assert.match(serviceTime(new Date('2026-11-26T07:30:00Z')).day, /Nov 25/);
  assert.match(serviceTime(new Date('2026-11-26T08:30:00Z')).day, /Nov 26/);
});

test('both posted breaks match the atlas and force real detours while roads stay drawn', () => {
  for (const [id, closure] of postedClosures) {
    const edge = roads.find(e => e.id === id);
    assert.ok(edge.geometry.split(' ').includes(closure.point.join(',')));
    for (const [from, to] of [closure.towns, [...closure.towns].reverse()]) {
      const r = planTrip(from, to, 'road', 520);
      assert.equal(r.status, 'ok');
      assert.ok(r.legs.every(leg => !postedClosures.has(leg.edge.id)));
      assert.match(routeResult(from, to, 'road', r, { day: 'Wed' }, []), new RegExp(closure.note));
      if (from === 'camporella' || to === 'camporella') assert.ok(r.legs.some(leg => leg.edge.id === 'camporella~freeport'));
    }
  }
  const lakeTrip = planTrip('laketown', 'clifftown', 'road', 520);
  assert.ok(lakeTrip.legs.find(leg => leg.to === 'formal-city'));
  const crossing = planTrip('freetown', 'clifftown', 'road', 340);
  assert.equal(crossing.driving, 0);
  assert.equal(crossing.waiting, 5);
  assert.equal(crossing.riding, 270);
});

test('station boards and direction notices distinguish completed and planned service', () => {
  const now = { minute: 700, day: 'Thu, Nov 26' };
  assert.match(visibleText(stationInfo('formal-city', now)), /US Rail to Hollywood · In progress/);
  assert.match(visibleText(stationInfo('formal-city', now)), /US Rail to Sfida · In progress/);
  assert.match(visibleText(stationInfo('sfida', now)), /US Rail to Formal City · In progress · planned 4 hr 10 min/);
  assert.doesNotMatch(visibleText(stationInfo('camporella', now)), /planned|Next US Rail/);
  assert.match(visibleText(stationInfo('santamore', now)), /US Rail to Hollywood · In progress/);
  assert.match(visibleText(stationInfo('santamore', now)), /US Rail to Formal City · In progress/);
  assert.doesNotMatch(visibleText(stationInfo('formal-city', now)), /Next US Rail|Today’s departures/);
  assert.doesNotMatch(visibleText(stationInfo('santamore', now)), /Next US Rail|Today’s departures/);
  assert.match(visibleText(stationInfo('camporella', now)), /Next overnight ferry/);
  assert.match(stationInfo('camporella', { minute: 1439, day: 'Thu, Nov 26' }), /Service finished for today/);
  assert.match(visibleText(stationInfo('freetown', now)), /Freetown Underground to Freeport/);
  const r = planTrip('formal-city', 'hollywood', 'transit', 700);
  const view = visibleText(routeResult('formal-city', 'hollywood', 'transit', r, now, []));
  assert.match(view, /Direct US Rail train · In progress/);
  assert.match(view, /No rail or ferry connection/);
  for (const [from, to] of [['formal-city', 'sfida'], ['sfida', 'formal-city']]) {
    const route = planTrip(from, to, 'transit', now.minute);
    assert.equal(route.status, 'unconnected');
    assert.match(visibleText(routeResult(from, to, 'transit', route, now, [])), /Direct US Rail train · In progress/);
  }
});

test('the eastern ferry and the desert road give the atlas its long-distance times', () => {
  const mainland = planTrip('freetown', 'formal-city', 'road', 380);
  assert.deepEqual(mainland.legs.map(leg => leg.to), ['sfida', 'east-fork', 'formal-city']);
  assert.deepEqual([mainland.riding, mainland.driving, mainland.total], [510, 810, 1320]);
  const drive = planTrip('formal-city', 'hollywood', 'road', 1320);
  assert.equal(drive.driving, 11 * 60);
  assert.equal(clockTime(drive.arrival), '9:00 AM (+1 day)');
  const fullTrip = planTrip('freetown', 'hollywood', 'road', 380);
  assert.ok(fullTrip.legs.some(leg => leg.to === 'formal-city'));
  assert.deepEqual([fullTrip.driving, fullTrip.riding, fullTrip.total], [24 * 60 + 30, 510, 33 * 60]);
});

test('expresses skip Flowertown and through trains roll forward after the last service', () => {
  for (const [a, b] of [['amoreport', 'hollywood'], ['hollywood', 'amoreport']]) {
    const trains = stationDepartures(a, 0).filter(t => t.terminus === b);
    const express = trains.filter(t => t.name === 'Express');
    assert.deepEqual(express.map(t => t.departure), [300, 780]);
    assert.ok(express.every(t => t.terminusArrival - t.departure === 460));
    const local = trains.filter(t => t.name === 'Intercity');
    assert.deepEqual(local.map(t => t.departure), Array.from({length:10}, (_,i) => 330 + 60*i));
    assert.ok(local.every(t => t.terminusArrival - t.departure === 551));
    const tonight = planTrip(a, b, 'transit', 1290);
    assert.equal(tonight.waiting, 450);
    assert.equal(tonight.riding, 460);
    assert.equal(tonight.total, 910);
    assert.deepEqual(itinerary(tonight.legs).map(t => t.stops), [[a, 'us-city', b]]);
    assert.equal(new Set(tonight.legs.map(l => l.run)).size, 1);
    assert.match(routeResult(a,b,'transit',tonight,{day:'Mon'},[]), /Express/);
  }
  assert.equal(nextTrip('flowertown', 'hollywood', 1440), undefined);
  assert.equal(nextTrip('us-city','hollywood',360).arrival, 760);
  assert.ok(stationDepartures('flowertown',0).every(t=>t.name==='Intercity'));
});

test('the northern closure detour shows departure and arrival clock times for ferries on later days', () => {
  const route = planTrip('amoreport', 'camporella', 'road', 520);
  assert.equal(route.status, 'ok');
  assert.equal(Math.floor(route.arrival / 1440), 3);
  assert.equal(route.total, route.waiting + route.driving + route.riding);
  const sailings = route.legs.filter(l => l.edge.mode === 'ferry');
  assert.deepEqual(sailings.map(l => [l.from, l.departure, l.arrival]), [
    ['amoreport', 540, 585],
    ['clifftown', 2 * 1440 + 370, 2 * 1440 + 640],
    ['freeport', 2 * 1440 + 1140, 3 * 1440 + 480],
  ]);
  const html = routeResult('amoreport', 'camporella', 'road', route, { day: 'Sun' }, []);
  assert.match(html, /\(\+2 days\)/);
  assert.ok(html.includes('6:10 AM (+2 days)'));
  assert.ok(html.includes('7:00 PM (+2 days) – 8:00 AM (+3 days)'));
  assert.deepEqual(stationDepartures('camporella', 1440), []);
});

test('the transit map draws only the rail and ferry network, its status and town symbols', () => {
  const transit = mapOverlay('transit', '', '', [], []);
  assert.equal((transit.match(/class="network train"/g) || []).length, 4);
  const island = planTrip('freeport', 'freetown', 'transit', 500);
  assert.match(mapOverlay('transit', 'freeport', 'freetown', island.legs, []), /class="route-line train"/);
  const mainland = planTrip('us-city', 'hollywood', 'transit', 360);
  assert.match(mapOverlay('transit', 'us-city', 'hollywood', mainland.legs, []), /class="route-line train"/);
  assert.equal((transit.match(/class="network ferry"/g) || []).length, 5);
  assert.equal((transit.match(/class="network in-progress"/g) || []).length, 6);
  assert.equal((transit.match(/class="transit-town/g) || []).length, 20);
  assert.equal((transit.match(/class="transit-town(?: station)?" r="7"/g) || []).length, 19);
  assert.equal((transit.match(/class="transit-town(?: station)?" r="13"/g) || []).length, 1);
  assert.doesNotMatch(transit, /closed-mark|route-line road/);
  const road = mapOverlay('road', '', '', [], []);
  assert.match(road, /class="bay-crossing"/);
  assert.match(road, /closed-mark/);
  assert.doesNotMatch(road, /class="network|transit-town/);
});

test('only the initial map image is fetched by the preload scanner', () => {
  const sources = html => [...html.matchAll(/<img class="map-image" src="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(sources(renderAtlas(true)), ['/assets/conamore-transit-terrain.webp']);
  assert.deepEqual(sources(renderAtlas(false, 'transit')), ['/assets/conamore-transit-terrain.webp']);
  assert.deepEqual(sources(renderAtlas(false, 'road')), ['/assets/conamore-map.png']);
});

test('each town owns its center and no target extends past a nearer town on short maps', () => {
  for (const width of [134, 181, 208, 380, 488]) {
    for (const town of towns) {
      const corners = townTarget(town, width, 15);
      assert.ok(corners.length >= 3);
      for (const [i, [x, y]] of corners.entries()) {
        const [nx, ny] = corners[(i + 1) % corners.length];
        assert.ok(x * ny - y * nx > 0, town.slug + ' owns its center');
        for (const other of towns) {
          const dx = (other.x - town.x) * width / 1024;
          const dy = (other.y - town.y) * width / 1024;
          if (Math.abs(dx) >= 30 || Math.abs(dy) >= 30) continue;
          assert.ok(Math.hypot(x, y) <= Math.hypot(x - dx, y - dy) + 1e-6);
        }
      }
    }
  }
});

test('warming the road map stays silent and a failed switch can be retried', async () => {
  const road = Object.assign(new EventTarget(), { dataset: { src: 'road.png' }, naturalWidth: 1024,
    removeAttribute(key) { delete this[key]; } });
  const transit = Object.assign(new EventTarget(), { src: 'terrain.webp' });
  const page = { dataset: { artwork: 'home' }, querySelector: selector =>
    ({ querySelector: () => selector === '.road-layer' ? road : transit }) };
  const notices = [];
  const atlas = setupMapArtwork(page, (state, mode) => notices.push([state, mode]));
  assert.equal(road.src, undefined);
  atlas.warm('road');
  assert.equal(road.src, 'road.png');
  assert.equal(notices.length, 0);
  atlas.show('road');
  road.dispatchEvent(new Event('error'));
  assert.deepEqual(notices.at(-1), ['failed', 'road']);
  atlas.retry();
  assert.deepEqual(notices.at(-1), ['loading', 'road']);
  road.dispatchEvent(new Event('load'));
  await Promise.resolve();
  assert.deepEqual(notices.at(-1), ['', 'road']);
  assert.equal(page.dataset.artwork, 'road');
  atlas.dispose();
});

test('the homepage stays road-free and pending decodes only reveal the requested guide map', async () => {
  function layer() {
    let finishDecode;
    const image = Object.assign(new EventTarget(), {
      naturalWidth: 1024, complete: false, dataset: { src: 'map.png' },
      decode: () => new Promise(resolve => { finishDecode = resolve; }),
    });
    return { querySelector: () => image, load: () => image.dispatchEvent(new Event('load')),
      decoded: () => finishDecode() };
  }
  const road = layer(), transit = layer();
  const page = { dataset: { artwork: 'home' }, querySelector: selector => selector === '.road-layer' ? road : transit };
  const atlas = setupMapArtwork(page);
  atlas.show('road');
  road.load();
  assert.equal(page.dataset.artwork, 'home');
  atlas.show('home');
  road.decoded();
  await Promise.resolve();
  assert.equal(page.dataset.artwork, 'home');
  assert.deepEqual([road.hidden, transit.hidden], [true, false]);
  atlas.show('road');
  assert.equal(page.dataset.artwork, 'road');
  assert.deepEqual([road.hidden, transit.hidden], [false, true]);
  atlas.show('transit');
  transit.load();
  assert.equal(page.dataset.artwork, 'road');
  atlas.show('road');
  transit.decoded();
  await Promise.resolve();
  assert.equal(page.dataset.artwork, 'road');
  atlas.show('transit');
  assert.equal(page.dataset.artwork, 'transit');
  assert.deepEqual([road.hidden, transit.hidden], [true, false]);
  atlas.show('home');
  assert.equal(page.dataset.artwork, 'home');
  atlas.show('road');
  assert.equal(page.dataset.artwork, 'road');
  atlas.dispose();
  atlas.show('transit');
  assert.equal(page.dataset.artwork, 'road');
});

test('the Seattle–San Diego distance belongs to the US City–Hollywood road and the through train serves Flowertown', () => {
  for (const [from, to] of [['us-city', 'hollywood'], ['hollywood', 'us-city']]) {
    const drive = planTrip(from, to, 'road', 360);
    assert.equal(drive.driving, 20 * 60);
    assert.equal(drive.drivingMiles, 1250);
    assert.match(routeResult(from, to, 'road', drive, { day: 'Tue' }, []), /1,250 road mi/);
    const rail = planTrip(from, to, 'transit', from === 'us-city' ? 393 : 330);
    assert.equal(rail.riding, 8 * 60 + 8);
    assert.deepEqual(itinerary(rail.legs).map(step => step.stops), [[from, 'flowertown', to]]);
  }
});

test('Freetown Underground takes 45 minutes on both half-hourly schedules', () => {
  for (const [from, to, first] of [['freeport', 'freetown', 260], ['freetown', 'freeport', 250]]) {
    const departures = stationDepartures(from, 0).filter(trip => trip.edge.mode === 'train');
    assert.ok(departures.every(trip => trip.name === 'Freetown Underground' && trip.to === to && trip.arrival - trip.departure === 45));
    assert.deepEqual(departures.map(trip => trip.departure), [...(from === 'freetown' ? [70] : []), ...Array.from({ length: 40 }, (_, i) => first + 30 * i)]);
    assert.equal(planTrip(from, to, 'transit', first).total, 45);
    assert.equal(planTrip(from, to, 'road', first).driving, 135);
  }
  assert.deepEqual(planTrip('camporella', 'sfida', 'transit', 360).legs.map(leg => leg.edge.mode), ['ferry', 'train', 'ferry']);
});

test('rail operators appear below the journey time, on station boards and in trip steps', () => {
  for (const [from, to, minute, service, closed] of [
    ['amoreport', 'hollywood', 300, 'US Rail Express', []],
    ['flowertown', 'hollywood', 626, 'US Rail Intercity', []],
    ['amoreport', 'us-city', 0, 'US Rail Regional', [bayFerryId]],
    ['freeport', 'freetown', 500, 'Freetown Underground', []],
    ['freetown', 'freeport', 70, 'Freetown Underground', []],
  ]) {
    const now = { minute, day: 'Tue' };
    const board = visibleText(stationInfo(from, now));
    assert.ok(board.includes(service + ' to '), board);
    const route = planTrip(from, to, 'transit', minute, closed);
    assert.equal(route.legs[0].departure, minute);
    const html = routeResult(from, to, 'transit', route, now, closed);
    const view = visibleText(html);
    const operator = service.startsWith('US Rail') ? 'US Rail' : 'Freetown Underground';
    assert.match(html, /class="journey-time">.*?<\/div>\s*<p class="route-via">via /);
    assert.ok(html.includes(`<p class="route-via">via ${operator}</p>`), html);
    assert.ok(!html.match(/<p class="next-boarding">.*?<\/p>/)[0].includes(operator));
    assert.ok(view.slice(view.indexOf('Trip details')).includes(service), view);
  }
});

test('the Freeport connection arrives at 9:05 and a missed train costs half an hour', () => {
  const now = { minute: 480, day: 'Tue' };
  const board = visibleText(stationInfo('freeport', now));
  assert.match(board, /Next Freetown Underground · 8:20 AM to Freetown · arrives 9:05 AM/);
  assert.match(board, /5:40 PM/);
  for (const [minute, departure] of [[480, 500], [500, 500], [501, 530], [1430, 1430], [1431, 1440 + 260]]) {
    const trip = planTrip('freeport', 'freetown', 'transit', minute);
    assert.deepEqual([trip.legs[0].departure, trip.riding, trip.arrival], [departure, 45, departure + 45]);
  }
});

test('both direction fields are noneditable dropdowns offering every town', () => {
  const html = directionsControls();
  assert.doesNotMatch(html, /<input|<textarea|contenteditable/i);
  assert.equal((html.match(/<button type="button" role="combobox"/g) || []).length, 2);
  assert.equal((html.match(/role="option"/g) || []).length, 40);
});

test('the driving and transit legends share the same map controls', () => {
  const html = directionsControls();
  assert.match(html, /network-key road-key.*?Road.*?stroke-dasharray.*?Ferry.*?closed-mark.*?Closure/s);
  assert.ok(html.includes('<div class="network-key transit-key"><span>Train</span><span>Ferry</span><span>In progress</span></div>'));
});

test('via names the services used on a mixed trip and skips journeys without trains', () => {
  const result = (from, to, mode, minute) => routeResult(from, to, mode, planTrip(from, to, mode, minute), { minute, day: 'Tue' }, []);
  assert.match(result('camporella', 'freetown', 'transit', 1140), /via ferry \+ Freetown Underground/);
  assert.match(result('freetown', 'camporella', 'transit', 1060), /via Freetown Underground \+ ferry/);
  assert.match(result('flowertown', 'amoreport', 'transit', 1140), /via US Rail<\/p>/);
  assert.doesNotMatch(result('freeport', 'freetown', 'road', 500), /route-via/);
  assert.doesNotMatch(result('camporella', 'freeport', 'transit', 1140), /route-via/);
  assert.doesNotMatch(result('formal-city', 'sfida', 'transit', 480), /route-via/);
});
