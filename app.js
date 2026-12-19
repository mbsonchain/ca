import { fitTownTargets, mountAtlas } from './atlas.js';
import { pages, notFound, metadata, normalizePageUrl } from './site.js';
import { renderInterviewPage } from './collection.js';
import { setupMapLabels } from './map-labels.js';
import { setupCards } from './place-cards.js';
import { homeClock, startCountdown } from './countdown.js';
import { bar, bySlug, placeUrl, renderTown, townId } from './town-page.js';
import { setupDirections, setupMapArtwork } from './directions.js';
import { lockMapGestures } from './map-gestures.js';

const main = document.querySelector('#main');
let cleanup = () => {};
let artwork;
let guideLabelsVisible = false;

function connectArtwork(atlas) {
  const notice = atlas.querySelector('.map-status');
  const message = notice.querySelector('span');
  const retry = notice.querySelector('button');
  let timer;
  const images = setupMapArtwork(atlas, (state, mode) => {
    clearTimeout(timer);
    if (state) atlas.dataset.mapState = state;
    else delete atlas.dataset.mapState;
    const name = mode === 'road' ? 'driving map' : mode === 'transit' ? 'transit map' : 'map';
    retry.hidden = state !== 'failed';
    notice.hidden = !state || (state === 'loading' && mode === 'home');
    message.textContent = !state ? '' : state === 'failed' ? 'couldn’t load the ' + name : 'loading ' + name + '…';
    if (state === 'loading') {
      timer = setTimeout(() => {
        notice.hidden = retry.hidden = false;
        message.textContent = 'still loading the ' + name;
      }, 15000);
    }
  });
  retry.addEventListener('click', images.retry);
  return { ...images, dispose() { clearTimeout(timer); images.dispose(); } };
}

// A pointer parked over the map at page load is not travel intent.
function warmMap(event) {
  if (!artwork || (event.type === 'pointermove' && !event.movementX && !event.movementY)) return;
  const link = event.target.closest('a[data-view], a[href="/travel"]');
  if (link) artwork.warm(link.dataset.view || 'road');
}
document.addEventListener('pointermove', warmMap);
document.addEventListener('pointerdown', warmMap);
document.addEventListener('focusin', warmMap);

function render({ focus = false } = {}) {
  cleanup();
  cleanup = () => {};
  const url = new URL(location.href);
  normalizePageUrl(url);
  if (url.href !== location.href) history.replaceState(history.state, '', url);
  const path = url.pathname;
  const page = pages.get(path) || notFound;
  const { home, mode, place, interview: isInterview } = page;
  const meta = metadata(page === notFound ? '/404' : path, page);
  document.title = meta.title;
  document.querySelector('link[rel="canonical"]').href = meta.url;
  for (const [name, value] of Object.entries(meta.names)) {
    document.querySelector(`meta[name="${name}"]`).content = value;
  }
  for (const [key, value] of Object.entries(meta.properties)) {
    document.querySelector(`meta[property="${key}"]`).content = value;
  }
  if (!mode) guideLabelsVisible = false;
  const atlas = home || mode ? mountAtlas(main, home, mode) : null;
  document.body.classList.toggle('fixed-map-page', Boolean(atlas));
  if (atlas && !artwork) artwork = connectArtwork(atlas);
  if (!atlas && artwork) { artwork.dispose(); artwork = null; }
  document.body.classList.toggle('collection-page', Boolean(isInterview));
  if (atlas) artwork.show(home ? 'home' : mode);
  let section = '';
  if (home) {
    const footer = document.querySelector('.site-footer');
    if (!footer.querySelector('.site-countdown')) footer.insertAdjacentHTML('afterbegin', homeClock);
    const clock = footer.querySelector('.site-countdown');
    const stopClock = startCountdown(clock);
    cleanup = () => { stopClock(); clock.remove(); };
  } else if (atlas) {
    section = 'guide';
    const cleanTargets = fitTownTargets(atlas);
    const cleanLabels = setupMapLabels(atlas, {
      visible: guideLabelsVisible,
      onChange: visible => { guideLabelsVisible = visible; },
    });
    const directions = setupDirections(atlas, artwork, mode);
    const cleanCards = setupCards(main, button => {
      const p = bySlug.get(button.dataset.place);
      return { title: p.name, intro: p.intro, eyebrow: p.region, url: placeUrl(p) };
    }, directions, {
      initialPlace: townId(url.searchParams.get('place')),
      onLeavePlace() {
        const current = new URL(location.href);
        current.searchParams.delete('place');
        history.replaceState(history.state, '', current);
      },
    });
    cleanup = () => { cleanCards(); cleanTargets(); cleanLabels(); directions.dispose(); };
  } else if (place) {
    section = 'guide';
    if (main.dataset.place !== place.slug) main.innerHTML = renderTown(place);
    if (history.state?.fromTransit) {
      main.querySelector('.detail-heading a').pathname = '/travel/transit';
      main.querySelector('.map-back').pathname = '/travel/transit';
    }
  } else if (isInterview) {
    section = 'collection';
    if (!main.querySelector('.interview-content')) main.innerHTML = renderInterviewPage();
  } else {
    main.innerHTML = `${bar()}<section class="not-found"><h1>off the map.</h1><p><a href="/travel">back to the travel guide →</a></p></section>`;
  }
  main.removeAttribute('data-place');
  document.querySelectorAll('[data-nav]').forEach(a => {
    if (a.dataset.nav === section) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (focus) (main.querySelector('.hotspot[aria-expanded="true"]') || main).focus({ preventScroll: true });
}

function navigate(url) {
  // Follow the original map view through Explore and subsequent nearby-town links.
  const fromTransit = pages.get(url.pathname)?.place &&
    (history.state?.fromTransit || pages.get(location.pathname)?.mode === 'transit');
  history.replaceState({ ...history.state, scroll: scrollY }, '', location.href);
  history.pushState(fromTransit ? { fromTransit } : {}, '', url);
  render({ focus: true });
  window.scrollTo(0, 0);
}
document.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || url.hash || /\.[a-z0-9]+$/i.test(url.pathname)) return;
  event.preventDefault();
  if (link.matches('.map-modes [aria-current="page"]')) return;
  const mapView = link.dataset.view;
  const flower = link.dataset.flower;
  navigate(url);
  if (mapView) {
    const control = flower ? `[data-flower="${flower}"]` : '.map-modes [aria-current]';
    main.querySelector(control)?.focus({ preventScroll: true });
  }
});
window.addEventListener('popstate', () => {
  render({ focus: true });
  window.scrollTo(0, history.state?.scroll || 0);
});
history.scrollRestoration = 'manual';
lockMapGestures(document);
render();

