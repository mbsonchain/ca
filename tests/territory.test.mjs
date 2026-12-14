import assert from 'node:assert/strict';
import test from 'node:test';
import { planTrip } from '../routes.js';

const day = 24 * 60;
const at = (hour, minute = 0) => hour * 60 + minute;

function journey(from, to, mode, start) {
  const route = planTrip(from, to, mode, start);
  assert.equal(route.status, 'ok', `${from} to ${to} by ${mode}`);
  let stop = from, time = start;
  for (const leg of route.legs) {
    assert.equal(leg.from, stop);
    assert.ok(leg.departure >= time && leg.arrival > leg.departure);
    stop = leg.to;
    time = leg.arrival;
  }
  assert.equal(stop, to);
  assert.equal(route.arrival, time);
  assert.equal(route.total, time - start);
  assert.equal(route.total, route.waiting + route.riding + route.driving);
  return route;
}

test('closing the northern ferry isolates Camporella for that trip only', () => {
  const crossing = 'camporella~freeport';
  for (const mode of ['road', 'transit']) {
    for (const [from, to] of [['sfida', 'camporella'], ['camporella', 'sfida']]) {
      assert.equal(planTrip(from, to, mode, at(7), [crossing]).status, 'unconnected');
      const route = journey(from, to, mode, at(7));
      assert.equal(route.legs.filter(leg => leg.edge.id === crossing).length, 1);
    }
  }
});

test('the morning sailing from Sfida connects to the overnight ship via both island ports', () => {
  const route = journey('sfida', 'camporella', 'transit', at(7));
  assert.deepEqual(route.legs.map(leg => [leg.edge.mode, leg.to, leg.departure, leg.arrival]), [
    ['ferry', 'freetown', at(7), at(15, 30)],
    ['train', 'freeport', at(16, 10), at(16, 55)],
    ['ferry', 'camporella', at(19), day + at(8)],
  ]);
  assert.equal(route.waiting, 40 + 125);
});

test('the 17:40 Underground is the last departure in time for the 19:00 sailing', () => {
  const early = journey('freetown', 'camporella', 'transit', at(17, 40));
  const late = journey('freetown', 'camporella', 'transit', at(17, 41));
  assert.equal(early.legs[0].arrival, at(18, 25));
  assert.equal(early.legs[1].departure, at(19));
  assert.equal(early.arrival, day + at(8));
  assert.equal(late.legs[0].departure, at(18, 10));
  assert.equal(late.legs[0].arrival, at(18, 55));
  assert.equal(late.legs[1].departure, day + at(19));
  assert.equal(late.arrival, 2 * day + at(8));
});

test('the evening ferry from Sfida meets the extra train after midnight', () => {
  const route = journey('sfida', 'freeport', 'transit', at(16));
  assert.deepEqual(route.legs.map(leg => [leg.edge.mode, leg.departure, leg.arrival]), [
    ['ferry', at(16), day + at(0, 30)],
    ['train', day + at(1, 10), day + at(1, 55)],
  ]);
  assert.equal(route.waiting, 40);
});

test('the afternoon express beats the earlier all-stops train to Hollywood', () => {
  const route = journey('amoreport', 'hollywood', 'transit', at(12, 30));
  assert.equal(route.arrival, at(20, 40));
});

test('a day in Clifftown leaves 7 hours and 55 minutes ashore', () => {
  const out = journey('freetown', 'clifftown', 'transit', at(5, 45));
  const back = journey('clifftown', 'freetown', 'transit', at(18, 10));
  assert.equal(out.arrival, at(10, 15));
  assert.equal(back.legs[0].departure - out.arrival, at(7, 55));
  assert.equal(back.arrival, at(22, 40));
  assert.equal(journey('clifftown', 'freeport', 'transit', at(18, 10)).legs[1].departure, at(23, 10));
});
