import { segments, segmentId } from './road-network.js';

// Rail alignments use the same 1024 × 1536 coordinate system as the painted map.
export const mainlandRail = 'US Rail';
export const underground = 'Freetown Underground';
const rail = (from, to, geometry, status = 'running', operator = mainlandRail) => ({
  id: from + '~' + to, from, to, mode: 'train', geometry, status, operator,
});
export const lines = [
  rail('amoreport', 'us-city', '168,498 178,503 194,510 203,538 204,558 193,580 180,606'),
  rail('us-city', 'flowertown', '180,606 195,635 222,654 242,688 246,723 257,758 256,794 266,829 269,862 258,898 245,929'),
  rail('flowertown', 'hollywood', '245,929 262,958 277,972 294,1000 303,1036 321,1060 333,1071 337,1110 351,1143 350,1174 361,1202 355,1224'),
  rail('hollywood', 'santamore', '355,1224 373,1244 397,1255 421,1261 444,1281 460,1302 481,1315 516,1328 549,1333 577,1326 600,1325 628,1314 650,1314 665,1310', 'in-progress'),
  rail('santamore', 'formal-city', '665,1310 658,1295 667,1268 667,1231 660,1201 647,1180 644,1159 632,1137 630,1114 628,1084', 'in-progress'),
  rail('freeport', 'freetown', '727,601 734,612 740,626 742,640 746,653 752,667 753,677 750,688 745,698 738,707', 'running', underground),
  rail('formal-city', 'hollywood', '628,1084 594,1095 565,1106 538,1105 513,1113 489,1132 463,1138 436,1158 414,1168 392,1186 373,1198 355,1224', 'in-progress'),
  rail('formal-city', 'sfida', '628,1084 640,1073 653,1061 666,1052 680,1045 693,1038 705,1029 718,1018 730,1008 742,1002 756,999 770,996 784,990 796,984 809,978 821,973', 'in-progress'),
  rail('flowertown', 'formal-city', '245,929 278,946 306,958 332,983 364,1000 390,1028 416,1041 448,1044 477,1058 520,1068 552,1067 588,1080 628,1084', 'in-progress'),
  rail('amoreport', 'camporella', '168,498 170,477 176,458 184,440 193,422 202,402 211,384 221,366 233,350 247,336 263,325 280,316 300,306 320,298 339,290 355,283 371,275 385,266 397,259 407,254 418,252 429,255 441,261 453,270 467,280 481,289 497,298 516,305 536,312 560,319 587,326', 'in-progress'),
  ...segments.filter(row => row[2] === 'ferry').map(([from, to, mode, variant, geometry]) => ({
    id: segmentId(from, to, variant), from, to, mode, geometry, status: 'running',
  })),
];

// Express trains bypass the coastal platforms. The national map shows a single
// western corridor, so only a selected express itinerary draws this alignment.
const express = rail('us-city', 'hollywood',
  '180,606 195,635 222,654 242,688 246,723 257,758 256,794 266,829 269,862 270,902 271,935 281,974 294,1000 303,1036 321,1060 333,1071 337,1110 351,1143 350,1174 361,1202 355,1224');
const links = new Map();
for (const edge of [...lines, express].filter(edge => edge.status === 'running')) {
  links.set(edge.mode + '/' + edge.from + '/' + edge.to, edge);
  links.set(edge.mode + '/' + edge.to + '/' + edge.from, edge);
}

export const dayMinutes = 24 * 60;
function every(first, end, interval) {
  const times = [];
  for (let t = first; t < end; t += interval) times.push(t);
  return times;
}
const both = times => [times, times];
// Boundaries are exclusive at the end. The next period owns that departure.
function bayTimes(peak, day, night) {
  return [...every(0, 300, night), ...every(300, 360, day), ...every(360, 540, peak),
    ...every(540, 960, day), ...every(960, 1140, peak), ...every(1140, dayMinutes, day)];
}
// The 08:20 meets the Camporella ship. The extra 01:10 meets the late Sfida ferry.
const fromFreeport = every(260, dayMinutes, 30);
const fromFreetown = [70, ...every(250, dayMinutes, 30)];
const west = ['amoreport', 'us-city', 'flowertown', 'hollywood'];
const bay = ['amoreport', 'us-city'];
const islandCrossing = ['goldpoint', 'greenpoint'];
const hourly = both(every(330, 900, 60)); // 05:30 through 14:30

// Local time at the originating terminal, in minutes after midnight.
// Vehicle ferries use the same crossing but have separate loading slots.
const services = [
  { name: 'Express', mode: 'train', stops: ['amoreport', 'us-city', 'hollywood'],
    rides: [55, 400], dwell: 5, starts: both([300, 780]) },
  { name: 'Intercity', mode: 'train', stops: west, rides: [55, 225, 255], dwell: 8, starts: hourly },
  { name: 'Intercity', mode: 'train', stops: ['us-city', 'flowertown'],
    rides: [225], starts: [every(993, 1200, 60), []] },
  { name: 'Intercity', mode: 'train', stops: ['hollywood', 'flowertown'],
    rides: [255], starts: [every(930, 1170, 60), []] },
  { name: 'Regional train', mode: 'train', stops: bay, rides: [85],
    starts: both(bayTimes(10, 15, 30)), frequency: 'Every 10–15 min · 30 min overnight' },
  { name: underground, mode: 'train', stops: ['freeport', 'freetown'], rides: [45],
    starts: [fromFreeport, fromFreetown] },
  { name: 'Overnight ferry', mode: 'ferry', stops: ['camporella', 'freeport'], rides: [780], starts: both([1140]) },
  { name: 'Ferry', mode: 'ferry', stops: ['freetown', 'clifftown'], rides: [270],
    starts: [[345, 705, 1065], [370, 730, 1090]] },
  { name: 'Ferry', mode: 'ferry', stops: ['freetown', 'sfida'], rides: [510],
    starts: [[380, 920], [420, 960]] },
  // The final passenger sailing is midnight on the next calendar day's board.
  { name: 'Passenger ferry', mode: 'ferry', stops: islandCrossing, rides: [90],
    starts: both([0, ...every(300, dayMinutes, 60)]), frequency: 'Hourly from 5 AM to midnight', footOnly: true },
  { name: 'Vehicle ferry', mode: 'ferry', stops: islandCrossing, rides: [150],
    starts: both(every(300, dayMinutes, 180)), frequency: 'Every 3 hr from 5 AM to 11 PM', carsOnly: true },
  { name: 'Passenger ferry', mode: 'ferry', stops: bay, rides: [45],
    starts: both(bayTimes(5, 10, 20)), frequency: 'Every 5–10 min · 20 min overnight', footOnly: true },
  { name: 'Vehicle ferry', mode: 'ferry', stops: bay, rides: [45],
    starts: both(bayTimes(30, 60, 120)), frequency: 'Every 30–60 min · 2 hr overnight', carsOnly: true },
];

const departures = new Map();
const stations = new Map();
const patterns = new Map();
function append(index, key, value) {
  if (!index.has(key)) index.set(key, []);
  index.get(key).push(value);
}
for (const [service, definition] of services.entries()) {
  for (const direction of [0, 1]) {
    const starts = definition.starts[direction];
    if (!starts.length) continue;
    const stops = [...definition.stops], rides = [...definition.rides];
    if (direction) { stops.reverse(); rides.reverse(); }
    const dwell = definition.dwell || 0;
    const total = rides.reduce((sum, ride) => sum + ride, 0) + (rides.length - 1) * dwell;
    // Each pattern has identical running times and calling points. A faster
    // train may overtake a local, even when they leave the same station.
    const boards = rides.map(() => []);
    for (const start of starts) {
      const runKey = [service, direction, start].join('-');
      const run = [];
      let departure = start;
      for (const [i, minutes] of rides.entries()) {
        const from = stops[i], to = stops[i + 1];
        const key = from + '/' + to;
        const serviceKey = definition.mode + '/' + key;
        const edge = links.get(serviceKey);
        if (!edge) throw new Error('Missing transit line for ' + serviceKey);
        const offset = Math.floor(departure / dayMinutes) * dayMinutes;
        const trip = { from, to, edge, name: definition.name, frequency: definition.frequency,
          departure: departure - offset, arrival: departure + minutes - offset,
          terminus: stops.at(-1), terminusArrival: start + total - offset, runKey, offset };
        run.push(trip);
        boards[i].push({ trip, run, index: i });
        if (!definition.carsOnly) {
          append(departures, key, trip);
          append(departures, serviceKey, trip);
        }
        if (definition.mode === 'ferry' && !definition.footOnly) append(departures, 'vehicle/' + key, trip);
        append(stations, from, trip);
        departure += minutes + dwell;
      }
    }
    if (!definition.carsOnly) {
      for (const [i, events] of boards.entries()) {
        events.sort((a, b) => a.trip.departure - b.trip.departure);
        append(patterns, stops[i], events);
      }
    }
  }
}
for (const events of [...departures.values(), ...stations.values()]) events.sort((a, b) => a.departure - b.departure);

function occurrence(trip, day) {
  const offset = day * dayMinutes;
  return { from: trip.from, to: trip.to, edge: trip.edge, name: trip.name, frequency: trip.frequency,
    terminus: trip.terminus, departure: trip.departure + offset, arrival: trip.arrival + offset,
    terminusArrival: trip.terminusArrival + offset, run: trip.runKey + '@' + (day - trip.offset / dayMinutes) };
}

// Offer every one-seat destination on the next run of each service. This
// preserves through trains even if a ferry reaches an intermediate stop first.
export function* ridesFrom(slug, at) {
  for (const events of patterns.get(slug) || []) {
    const today = events.find(e => e.trip.departure >= at % dayMinutes);
    const { trip, run, index } = today || events[0];
    const origin = Math.floor(at / dayMinutes) + (today ? 0 : 1) - trip.offset / dayMinutes;
    const legs = [];
    for (const segment of run.slice(index)) {
      legs.push(occurrence(segment, origin + segment.offset / dayMinutes));
      yield legs.slice();
    }
  }
}

function nextOccurrence(trips, at, allowLaterDays) {
  if (!trips?.length || (!allowLaterDays && at >= dayMinutes)) return;
  const day = Math.floor(at / dayMinutes);
  const next = trips.find(trip => trip.departure >= at % dayMinutes);
  if (next) return occurrence(next, day);
  if (allowLaterDays) return occurrence(trips[0], day + 1);
}

export function nextTrip(from, to, at, allowLaterDays = false, mode) {
  // Boards can mix departures. A route must take the service for its actual line.
  const key = (mode ? mode + '/' : '') + from + '/' + to;
  return nextOccurrence(departures.get(key), at, allowLaterDays);
}

export function nextStationDeparture(slug, at) {
  return nextOccurrence(stations.get(slug), at, true);
}

export function stationDepartures(slug, at) {
  return (stations.get(slug) || []).filter(trip => trip.departure >= at).map(trip => occurrence(trip, 0));
}

const pacificClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const pacificDay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', weekday: 'short', month: 'short', day: 'numeric',
});
export function serviceTime(date = new Date()) {
  const [hours, minutes] = pacificClock.format(date).split(':').map(Number);
  return { minute: hours * 60 + minutes, day: pacificDay.format(date) };
}

export function clockTime(minute) {
  const hour = Math.floor(minute / 60) % 24;
  const label = (hour % 12 || 12) + ':' + String(minute % 60).padStart(2, '0') + (hour < 12 ? ' AM' : ' PM');
  const days = Math.floor(minute / dayMinutes);
  return days ? label + ' (+' + days + (days === 1 ? ' day)' : ' days)') : label;
}
export function duration(minutes) {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  if (!hours) return rest + ' min';
  return hours + ' hr' + (rest ? ' ' + rest + ' min' : '');
}
