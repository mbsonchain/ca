import { places } from './places.js';

export const bySlug = new Map(places.map(place => [place.slug, place]));
export const mapImage = '/assets/conamore-map.png';
// The route planner and road IDs keep their original keys.
export const publicSlug = slug => slug === 'punto-damore' ? 'amore-point' : slug;
export const townId = slug => slug === 'amore-point' ? 'punto-damore' : slug;
export const placeUrl = place => '/travel/' + publicSlug(place.slug);
export const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);

// Guide controls use lowercase type, while the initials in US City stay uppercase.
export const directionName = value => value === 'US City' ? '<span class="place-initials">US</span> City' : escape(value);

export function bar({ home = false } = {}) {
  return `<header class="page-bar"><nav aria-label="Site navigation"><a href="/"${home ? ' aria-current="page"' : ''}>home</a><a href="https://desertformal.com/">FORMAL</a><a href="https://www.strikeout.us/">strikeout</a></nav></header>`;
}

export function renderTown(place) {
  const population = place.population.toLocaleString('en-US');
  const marker = place.slug === 'amoreport' ? '*' : '';
  const area = place.populationArea ? ` (${escape(place.populationArea)})` : '';
  const story = place.detail.split('\n\n').map(paragraph => `<p>${escape(paragraph)}</p>`).join(' ');
  const nearby = place.nearby.map(slug => bySlug.get(slug)).map(other =>
    `<a href="${placeUrl(other)}">${escape(other.name)} →</a>`).join('');
  return `${bar()}<a class="map-back" href="/travel">← travel guide</a>
    <article class="detail">
      <div class="detail-copy">
        <header class="detail-heading">
          <h1><a href="/travel?place=${encodeURIComponent(publicSlug(place.slug))}" title="Show on map">${escape(place.name)}</a></h1>
          <p class="population">Population ${population}${marker}${area}</p>
          <p>${escape(place.region)}</p>
        </header>
        <div class="detail-story">${story}</div>
        <nav class="nearby" aria-label="Keep exploring"><h2>keep exploring</h2>${nearby}</nav>
      </div>
    </article>`;
}
