import { interviewPath } from './collection.js';
import { bySlug, placeUrl, publicSlug } from './town-page.js';

export const origin = 'https://www.visitconamore.com';
export const siteDescription = 'Visit Today! Sponsored by the CONAMORE Board of Tourism.';
const interview = {
  title: 'Interview - CONAMORE',
  canonical: '/visit',
  interview: true,
};

// One source for build-time HTML, the sitemap and navigation without a page reload.
export const pages = new Map([
  ['/', {
    title: 'CONAMORE',
    home: true,
  }],
  ['/travel', {
    title: 'Travel Guide - CONAMORE',
    mode: 'road',
  }],
  ['/travel/transit', {
    title: 'Transit - CONAMORE',
    mode: 'transit',
  }],
  ['/visit', interview],
  [interviewPath, interview],
  ...Array.from(bySlug.values(), place => [placeUrl(place), {
    title: place.name + ' - CONAMORE',
    description: place.intro === '404' ? siteDescription : place.intro,
    place,
  }]),
]);
export const notFound = { title: 'Not found - CONAMORE', description: 'off the map.' };

export function normalizePageUrl(url) {
  url.pathname = url.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  if (url.pathname === '/home' || url.pathname === '/index') url.pathname = '/';

  if (url.pathname === '/travel/mountaintop') url.pathname = '/travel/mountainhead';

  // Old directions links may still contain mode=transit after the server redirects.
  if (url.pathname !== '/travel' && url.pathname !== '/travel/transit') return;
  if (url.searchParams.get('mode') === 'transit') url.pathname = '/travel/transit';
  url.searchParams.delete('mode');
  for (const field of ['from', 'to', 'place']) {
    const value = url.searchParams.get(field);
    const slug = value === 'mountaintop' ? 'mountainhead' : publicSlug(value);
    if (value !== slug) url.searchParams.set(field, slug);
  }
  // Old shared routes can also name a town in a closed road segment.
  const closed = url.searchParams.get('closed');
  if (closed?.includes('mountaintop')) url.searchParams.set('closed', closed.replaceAll('mountaintop', 'mountainhead'));
}

export function metadata(path, page) {
  const title = page.title;
  const description = page.description || siteDescription;
  const url = origin + (page.canonical || path);
  return {
    title,
    url,
    names: {
      robots: page === notFound ? 'noindex, follow' : 'index, follow',
      description,
      'twitter:title': title,
      'twitter:description': description,
    },
    properties: {
      'og:title': title,
      'og:url': url,
      'og:type': page.interview ? 'article' : 'website',
      'og:description': description,
    },
  };
}
