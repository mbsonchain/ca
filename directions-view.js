import { names, roads, towns, itinerary } from './routes.js';
import { postedClosures, bayFerryId } from './road-network.js';
import { lines, stationDepartures, nextStationDeparture, clockTime, duration } from './transit.js';
import { bySlug, directionName } from './town-page.js';

const title = slug => directionName(names.get(slug));
const serviceName = step => step.name || 'Drive';
const construction = lines.filter(edge => edge.status === 'in-progress');
// These are public planning estimates, never departures. The northern
// extension has no agreed journey time and remains outside the timetable.
const targets = new Map([
  ['flowertown~formal-city', '3 hr 10 min · hourly'],
  ['formal-city~hollywood', '3 hr 20 min · every 30 min'],
  ['santamore~formal-city', '2 hr 5 min · hourly'],
  ['formal-city~sfida', '4 hr 10 min · every 2 hr'],
  ['hollywood~santamore', '2 hr 15 min · hourly'],
]);
const plannedTime = edge => targets.has(edge.id) ? ' · planned ' + targets.get(edge.id) : '';
const pair = (a, b, from, to) => (a === from && b === to) || (a === to && b === from);
const hasStation = slug => lines.some(edge => edge.status === 'running' && [edge.from, edge.to].includes(slug));
// The other ferry dashes are printed on the road artwork. Stop these just outside its two marker rings.
const bayCrossing = lines.find(edge => edge.id === bayFerryId).geometry.split(' ').slice(1, -1).join(' ');

function destination(trip) {
  const via = trip.to === trip.terminus ? '' : ' via ' + title(trip.to);
  return title(trip.terminus) + via;
}

function departureGroups(upcoming) {
  const groups = new Map();
  for (const trip of upcoming) {
    const heading = trip.name + ' to ' + destination(trip) + ' · ' + duration(trip.terminusArrival - trip.departure);
    if (!groups.has(heading)) groups.set(heading, []);
    groups.get(heading).push(trip);
  }
  return [...groups].map(([heading, trips]) => {
    const first = trips[0], last = trips.at(-1);
    let timing;
    if (first.frequency) {
      timing = 'Next ' + clockTime(first.departure) + ' · ' + first.frequency;
    } else if (first.name === 'Island train' && trips.length > 2) {
      const extra = first.departure === 70;
      timing = (extra ? '1:10 AM · ' : '') + clockTime(trips[extra ? 1 : 0].departure)
        + ' – ' + clockTime(last.departure) + ' · every 30 min';
    } else if (trips.length > 2 && trips.every((t, i) => t.departure === first.departure + 60 * i)) {
      timing = clockTime(first.departure) + ' – ' + clockTime(last.departure) + ' · hourly';
    } else {
      timing = trips.map(t => clockTime(t.departure)).join(' · ');
    }
    return `<p class="departure-group"><strong>${heading}</strong><br>${timing}</p>`;
  }).join('');
}

const connections = {
  amoreport: 'Passenger ferries and regional trains run all night. Vehicles use a separate ferry.',
  'us-city': 'Passenger ferries and regional trains run all night. Vehicles use a separate ferry.',
  camporella: 'The overnight ship to Freeport is the only way out of the Northern Territory. It sails at 7:00 PM and docks at 8:00 AM.',
  freeport: 'Allow 30 minutes between ship and train. The last train from Freetown for the overnight ship leaves at 5:10 PM.',
  freetown: 'Allow 30 minutes between ship and train. The 1:10 AM train to Freeport meets the late ferry from Sfida.',
  clifftown: 'The last ferry to Freetown leaves at 6:10 PM and arrives at 10:40 PM.',
};

export function stationInfo(slug, now) {
  const upcoming = stationDepartures(slug, now.minute);
  const next = upcoming[0] ?? nextStationDeparture(slug, now.minute);
  let board = '';
  if (next) {
    const summary = `Next ${next.name.toLowerCase()} · ${clockTime(next.departure)} to ${destination(next)} · arrives ${clockTime(next.terminusArrival)}`;
    board = `<details class="departures" data-keep="departures"><summary>Today’s departures</summary>
      <p class="service-day">${now.day} · Pacific time</p>
      ${departureGroups(upcoming) || '<p>Service finished for today.</p>'}
      </details><p class="station-next">${summary}</p>`;
  }
  const unfinished = construction.filter(line => [line.from, line.to].includes(slug)).map(line =>
    `<li>Train to ${title(line.from === slug ? line.to : line.from)} · In progress${plannedTime(line)}</li>`).join('');
  const closures = [...postedClosures.values()].filter(c => c.towns.includes(slug)).map(c =>
    `<li>${c.title} · ${c.note}</li>`).join('');
  const notices = (connections[slug] ? `<li>${connections[slug]}</li>` : '') + unfinished + closures;
  return board + (notices ? `<details class="station-notices" data-keep="notices"><summary>Travel notices</summary><ul>${notices}</ul></details>` : '');
}

export function roadNotices(extra) {
  const notices = [...postedClosures.values()].map(c => `<li><strong>${c.title}</strong><span>${c.note}</span></li>`);
  for (const id of extra) {
    const road = roads.find(edge => edge.id === id);
    if (road) notices.push(`<li>${title(road.from)} – ${title(road.to)} · closed for this trip</li>`);
  }
  return `<details class="route-notices" data-keep="roads"><summary>Road closures (${notices.length})</summary><ul>${notices.join('')}</ul></details>`;
}

export function routeResult(from, to, mode, route, now, extra) {
  let notice = '';
  const planned = construction.find(edge => pair(edge.from, edge.to, from, to));
  if (mode === 'transit' && planned) {
    notice = `<p class="travel-notice">Direct train · In progress${plannedTime(planned)}</p>`;
  } else if (mode === 'road') {
    const closure = [...postedClosures.values()].find(c => pair(...c.towns, from, to));
    if (closure) notice = `<p class="travel-notice">${closure.note}</p>`;
  }
  let content = '';
  if (route?.status === 'ok') {
    const steps = itinerary(route.legs);
    const next = steps.find(step => step.mode !== 'road');
    const parts = [];
    if (route.driving) {
      const mileage = route.drivingMiles == null ? '' : ` (~${route.drivingMiles.toLocaleString('en-US')} road mi)`;
      parts.push(duration(route.driving) + ' driving' + mileage);
    }
    if (route.riding) parts.push(duration(route.riding) + (mode === 'road' ? ' on the ferry' : ' on board'));
    if (route.waiting) parts.push(duration(route.waiting) + ' waiting');
    const list = steps.map(step => {
      const stops = step.stops.filter(id => bySlug.has(id));
      const places = stops.map(title).join(' → ');
      const timing = clockTime(step.departure) + ' – ' + clockTime(step.arrival);
      return `<li><strong>${serviceName(step)}</strong> ${places}<small>${timing}</small></li>`;
    }).join('');
    content = `<div class="journey-time"><strong>${duration(route.total)}</strong><span>Arrive ${clockTime(route.arrival)} PT</span></div>
      <p>${parts.join(' · ')}</p>
      ${next ? `<p class="next-boarding">${serviceName(next)} from ${title(next.stops[0])} at ${clockTime(next.departure)}</p>` : ''}
      <details data-keep="steps"><summary>Trip details</summary><ol class="journey-steps">${list}</ol></details>`;
  } else if (route?.status === 'here') content = '<p>You’re already at your destination.</p>';
  else if (route?.status === 'unconnected') {
    content = mode === 'transit' ? '<p>No rail or ferry connection between these towns. Try driving.</p>' : '<p>No open road or ferry route between these towns.</p>';
  }
  if (mode === 'transit') content += `<p class="service-day">${now.day} · Pacific time</p>`;
  return notice + content + (mode === 'road' ? roadNotices(extra) : '');
}

export function mapOverlay(mode, from, to, legs, extra) {
  const markup = [];
  if (mode === 'road') {
    markup.push(`<polyline class="bay-crossing" stroke="white" stroke-width="6" points="${bayCrossing}"/><polyline class="bay-crossing" stroke="#ff0000" stroke-width="3" stroke-dasharray="4 6" points="${bayCrossing}"/>`);
  }
  if (mode === 'transit') {
    const ink = lines.map(edge => {
      const style = edge.status === 'in-progress' ? edge.status : edge.mode;
      return `<polyline class="network-casing ${style}" points="${edge.geometry}"/><polyline class="network ${style}" points="${edge.geometry}"/>`;
    }).join('');
    markup.push(`<g class="network-layer${legs?.length ? ' has-route' : ''}">${ink}</g>`);
  }
  for (const leg of legs || []) {
    markup.push(`<polyline class="route-halo" points="${leg.edge.geometry}"/><polyline class="route-line ${leg.edge.mode}" points="${leg.edge.geometry}"/>`);
  }
  if (mode === 'road') {
    const marks = [...postedClosures.values()].map(c => c.point);
    for (const id of extra) {
      const road = roads.find(edge => edge.id === id);
      if (!road) continue;
      const points = road.geometry.split(' ');
      marks.push(points[Math.floor(points.length / 2)].split(',').map(Number));
    }
    for (const [x, y] of marks) markup.push(`<g class="closed-mark" transform="translate(${x} ${y})"><circle r="10"/><path d="m-4 -4 8 8 m-8 0 8 -8"/></g>`);
  }
  if (mode === 'transit') {
    for (const town of towns) {
      const served = hasStation(town.slug);
      const capital = town.slug === 'us-city';
      const radius = capital ? 13 : 7;
      const dot = `<circle class="transit-town${served ? ' station' : ''}" r="${radius}"/>`;
      const star = capital ? '<path fill="white" d="m0 -9 2.5 6.1 6.6.5-5 4.4 1.6 6.4L0 4-5.7 7.4-4.1 1-9.1-3.4l6.6-.5Z"/>' : '';
      markup.push(`<g transform="translate(${town.x} ${town.y})">${dot}${star}</g>`);
    }
  }
  for (const id of new Set([from, to])) {
    const place = bySlug.get(id);
    if (place) markup.push(`<circle class="route-pin" cx="${place.x}" cy="${place.y}" r="14"/>`);
  }
  return markup.join('');
}

// Keep a timetable or itinerary open through the next minute tick.
export function updateMarkup(element, html) {
  if (element._rendered === html) return;
  const open = [...element.querySelectorAll('details[open]')].map(d => d.dataset.keep);
  const focused = element.ownerDocument.activeElement?.closest('summary')?.parentElement;
  element.innerHTML = html;
  element._rendered = html;
  for (const details of element.querySelectorAll('details')) {
    details.open = open.includes(details.dataset.keep);
    if (focused && focused.dataset.keep === details.dataset.keep) details.querySelector('summary').focus({ preventScroll: true });
  }
}
