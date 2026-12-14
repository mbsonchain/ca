import { places } from './places.js';
import { segments, segmentId, postedClosures } from './road-network.js';
import { lines, nextTrip, ridesFrom } from './transit.js';

export const towns = places.filter(place => !place.area);
export const names = new Map(towns.map(place => [place.slug, place.name]));
for (const [id, name] of Object.entries({
  'north-fork': 'North coast fork', 'amoreport-fork': 'Amoreport fork',
  'east-fork': 'East desert fork', 'west-fork': 'West desert fork',
})) names.set(id, name);

export const roads = segments.map(([from, to, mode, variant, geometry, minutes, miles]) => ({
  from, to, mode, variant, geometry, minutes, miles,
  id: segmentId(from, to, variant),
}));
const networks = new Map();
for (const [mode, edges] of [['road', roads], ['transit', lines.filter(edge => edge.status === 'running')]]) {
  const graph = new Map();
  for (const edge of edges) {
    for (const [from, to] of [[edge.from, edge.to], [edge.to, edge.from]]) {
      if (!graph.has(from)) graph.set(from, []);
      graph.get(from).push({ from, to, edge });
    }
  }
  networks.set(mode, graph);
}

// A transfer only applies when boarding a new service. All later stops on
// the same train are offered together, including dwell at intermediate stops.
function* options(graph, node, at, arrivingMode, closed) {
  if (graph === networks.get('transit')) {
    // At Freeport, allow 20 minutes from ship to train, 30 to board the ship.
    const change = node === 'freeport' && arrivingMode === 'ferry' ? 20
      : node === 'freetown' || node === 'freeport' ? 30 : 15;
    for (const legs of ridesFrom(node, at + (arrivingMode ? change : 0))) {
      if (!legs.some(leg => leg.edge.mode === 'ferry' && closed.has(leg.edge.id))) yield legs;
    }
    return;
  }
  for (const connection of graph.get(node)) {
    const { edge, to } = connection;
    if (closed.has(edge.id)) continue;
    if (edge.mode === 'road') {
      yield [{ ...connection, departure: at, arrival: at + edge.minutes }];
    } else {
      const trip = nextTrip(node, to, at, true, 'vehicle');
      if (trip) yield [{ ...trip, edge }];
    }
  }
}

function search(graph, from, to, at, closed) {
  const pending = new Set(graph.keys());
  const times = new Map([[from, at]]);
  const paths = new Map([[from, []]]);
  while (pending.size) {
    let node, earliest = Infinity;
    for (const id of pending) {
      if (times.get(id) < earliest) { earliest = times.get(id); node = id; }
    }
    if (node === undefined) break;
    if (node === to) return paths.get(node);
    pending.delete(node);
    const arrivingMode = paths.get(node).at(-1)?.edge.mode;
    for (const legs of options(graph, node, earliest, arrivingMode, closed)) {
      const { to: next, arrival } = legs.at(-1);
      if (!pending.has(next) || arrival >= (times.get(next) ?? Infinity)) continue;
      times.set(next, arrival);
      paths.set(next, [...paths.get(node), ...legs]);
    }
  }
  return null;
}

export function planTrip(from, to, mode, minute, extraClosed = []) {
  const graph = networks.get(mode);
  if (!names.has(from) || !names.has(to) || !graph) return { status: 'invalid' };
  if (from === to) return { status: 'here', legs: [] };
  if (!graph.has(from) || !graph.has(to)) return { status: 'unconnected' };
  const closed = new Set([...postedClosures.keys(), ...extraClosed]);
  const legs = search(graph, from, to, minute, closed);
  if (!legs) return { status: 'unconnected' };
  let driving = 0, riding = 0, waiting = 0, time = minute;
  let lastRun;
  let drivingMiles = 0;
  for (const leg of legs) {
    const dwell = leg.departure - time;
    if (leg.run && leg.run === lastRun) riding += dwell;
    else waiting += dwell;
    if (leg.edge.mode === 'road') {
      driving += leg.arrival - leg.departure;
      drivingMiles = drivingMiles !== null && Number.isFinite(leg.edge.miles) ? drivingMiles + leg.edge.miles : null;
    } else riding += leg.arrival - leg.departure;
    time = leg.arrival;
    lastRun = leg.run;
  }
  return { status: 'ok', legs, driving, drivingMiles, riding, waiting, arrival: time, total: time - minute };
}


export function itinerary(legs) {
  const steps = [];
  for (const leg of legs) {
    const previous = steps.at(-1);
    const sameDrive = previous?.mode === 'road' && leg.edge.mode === 'road';
    if (sameDrive || (leg.run && leg.run === previous?.run)) {
      previous.stops.push(leg.to);
      previous.arrival = leg.arrival;
    } else {
      steps.push({ mode: leg.edge.mode, operator: leg.edge.operator, name: leg.name, run: leg.run, stops: [leg.from, leg.to], departure: leg.departure, arrival: leg.arrival });
    }
  }
  return steps;
}
