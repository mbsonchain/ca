# Visit Conamore

Map-based site for visitconamore.com. Static HTML, CSS and JavaScript; no dependencies or backend.

- `/` serves the homepage. Older `/home` links open the same map and update to `/` in place. The supplied blank map appears on pure white, CONAMORE in Articulat Heavy CF at weight 900 with tight spacing, and Courier navigation. Both the map and title link to the guide. The shared header highlights home in pink; the map sits slightly lower, centered in the space between header and footer.
- `/travel` shows 20 towns. Click a town for Directions, Explore and its local departures. White space toggles the town names. Road directions include driving estimates, scheduled ferry crossings and posted closures. Rail and ferry directions use the Pacific timetable and include the next day's service when needed. Lines marked In progress appear on the map and in station notices.
- Driving (`/travel`) and transit (`/travel/transit`) both show territory outlines. The former `/travel-guide/territories` address opens the travel guide.
- `/travel/<place>` serves an Explore page with a centered name, population and region, the full story and centered links to nearby places. Directions remain available on the map.
- `/visit` opens the complete interview beneath the CONAMORE wordmark. All eleven DF/MS exchanges are readable in the initial HTML and scroll naturally.
- `/visit/conamore` serves the same interview with `/visit` as its canonical address.
- `/mobile-preview` opens a 390 × 844 preview frame. Add `?page=travel/freetown` or another town's path to preview a location. The guide and interview paths also work.
- `/desktop-preview`: interactive 1440 × 900 desktop preview scaled to fit the browser panel, with the same optional `page` query parameter.

Desktop flowers: four copies of the primary FORMAL paper-flower logo sit in the guide's side margins at widths of 900px and above, with the existing varied sizes and spacing. `assets/formal-primary-paper-flower.svg` is the original site-color SVG from FORMAL-logo-pack.zip, identical to the primary logo in the FORMAL repository. It retains its pink/yellow colors and black outline without a display filter. A desktop-only picture source selects the new mark; the original mobile image fallback and mobile styles are unchanged. On desktop, each flower switches between the driving and transit maps, with a matching accessible label and hover title. Native links preserve trip parameters and browser history, and keyboard focus returns to the activated flower. The surrounding white space still toggles map names; switching with a flower also works while a location card is open. The map's size and center are unchanged. At the same desktop breakpoint, the driving/transit toggle is hidden. Both views have a centered key in the former toggle row, aligned with the homepage countdown. Driving shows road, ferry and closure. Transit shows train, ferry and in progress. For trips with a train, the description below the travel time names the operator with “via US Rail” or “via Freetown Underground”. Below 900px, the original toggle remains above both keys. The active artwork determines which key appears. The text column is independent of the guide, up to 1000px wide on desktop and with 20px side margins on mobile.

Home and travel guide use the same available map area and aspect ratio at every breakpoint, so navigation does not change the map's scale or center. The mobile homepage wordmark is centered vertically over that map area. Every entry to the guide starts with names hidden. Above 640px wide, Freetown's label sits 9px higher and Sfida's 9px lower; their dots and mobile label positions are unchanged.

Tapped location cards stay open after finger lift or focus changes until explicitly dismissed. Hover auto-close applies to mouse interactions. Clicking outside an open card dismisses it when the tap completes, without changing name visibility; a subsequent white-space click toggles names normally. The dismissal guard covers mouse, touch, pen and keyboard activation, while preserving card controls, marker selection and navigation. Regression checks exercise the actual card lifecycle, including unfocused touch buttons and delayed dismissal taps.

Old travel and interview URLs redirect to their new equivalents. `site.js` supplies shared metadata for static documents and in-app navigation. The build emits `robots.txt` and `sitemap.xml` for the public URLs on www.visitconamore.com.

## Run

`npm run check` validates syntax. `npm test` checks white-space toggling, pixel coordinate mapping, label bounds and cleanup. `npm run build` creates `dist/`. `npm run dev` serves the built site at http://127.0.0.1:4175.

## Content and provenance

`places.js` holds the names, image coordinates, populations, descriptions and links. Population Atlas 06 supplies local counts where available. The population line identifies metro or port area counts. Amoretown displays the updated Greater Amoretown figure of 444,317, which includes the 138,642 residents of the town proper. Amore Point uses `/travel/amore-point` and keeps the original `punto-damore` ID internally. Each short description appears on the map card, the full story on the town page, and practical notes under Travel notices. Orangepoint’s “404” is its short description. Its Explore page is a regular town URL.

`road-network.js` holds the traced centerlines and five ferry crossings. It records driving estimates and the affected segment, town names and map position for each posted closure. Legacy trip URLs can still supply additional closures. `transit.js` holds the daily train and ferry timetables and the rail alignments. The Amoreport–US City ferry takes 45 minutes. The bay has separate 24-hour foot passenger, regional rail and vehicle timetables. Peak hours run from 06:00 to 09:00 and 16:00 to 19:00 Pacific time. Overnight service runs from midnight to 05:00.

The planner evaluates each service separately, including every destination reachable on a single train. Express trains run twice a day each way from Amoreport and Hollywood via US City (7h40). Intercity trains stop at Amoretown too (9h11). Drivers use vehicle sailings. The Freetown Underground takes 45 minutes each way. The 08:00 arrival at Freeport connects with the 08:20 Underground to Freetown, arriving at 09:05. Allow 20 minutes to transfer from ship to train at Freeport, 30 minutes to board the ship there, 30 minutes at Freetown and 15 minutes elsewhere. Freeport is the only way out of the Northern Territory while the mountain road is closed. Its 13-hour ship departs at 19:00. The Clifftown crossing remains 4h30. Future railways and proposed coaches have no departures.

`collection.js` contains `interviewPath`, `interviewArticle`, and the shared interview page renderer. The interview follows Matteo’s December 8, 2026 revision, preserving the bold DF questions and MS answer paragraphs. Blocks support paragraphs (`type: 'paragraph', text`), questions with answers (`type: 'qa', question, answer`), and credited quotations (`type: 'quote', text, credit`). All content is plain text. `article.js` escapes it and renders the interview as unhighlighted questions beneath the CONAMORE page heading. Both interview URLs have a generated HTML entry. Browser history restores the reader’s scroll position.

Assets:
- `conamore-flower-sketch-1.svg` through `conamore-flower-sketch-5.svg`: original vector paths extracted from the supplied `Note Dec 25, 2025.pdf`, retaining the pink and yellow colors. The two page-one flowers, the colored flower and small lower-right flower on page two, and the page-three flower form the mirrored desktop columns. Crossed-out experiments are omitted.
- `conamore-map.png`: the supplied blank map with the retired southeast roads and town removed and Formal City drawn as a town.
- `conamore-map-labelled.png`: the revised atlas with the current town names for the no-JavaScript fallback.
- `conamore-collection-logo.png`: original standalone logo retained as an unused asset; the collection now uses the home wordmark.

The maps use a shared SVG display filter to lift the near-white paper texture to pure white without changing coordinates or resizing the source art. Dark and mid-tone channels remain unchanged. Both the blank and labelled versions use the same treatment. The original full-map archive page, captions and image are removed from the source and built output. Each build clears generated output before copying current assets, preventing stale pages or images from shipping.

All pages share home (left), FORMAL (center, desertformal.com), and strikeout (right, strikeout.us) navigation. The current page is pink instead of underlined, including home in the homepage header. Mobile includes compact navigation, a bounded map layout and safe-area-aware footer spacing. The interview uses document scrolling and a sticky header. The CONAMORE wordmark retains Articulat Heavy; interview questions and answers all use the same 14px Courier New/Courier size on desktop and mobile. Paragraphs, questions, exchanges, and the space below the logo have wider vertical spacing. CONAMORE is always uppercase in site copy, page titles, and navigation; URL slugs stay lowercase. Both former Sfiga URLs redirect to `/travel/orangepoint`.

The existing Adobe Fonts kit is used for the homepage title. The kit registers the real 900 face under the separate `articulat-heavy-cf` family. Footer and small interface text use Courier New/Courier, matching the current website interface. No font binaries are redistributed.

## Saved flower version

The desktop and mobile interview flower layouts are preserved at tag `saved/conamore-interview-flowers-2026-10-15` (commit `501b24e4003eaaa09274f7a10ad712dac620553e`). This snapshot includes the introduction’s flowers and the latest interview copy corrections. A local source archive is also saved at `backups/conamore-interview-flowers-2026-10-15.zip`; backups are excluded from deployments.

## Release and verification

The user authorized the first production release on 14 October 2026, including the heavier CONAMORE title. Production deploys from `main` through the existing Vercel integration. No Shopify data, credentials, theme backups or private store exports are included.

Syntax validation and static output/link checks pass. Initial browser QA was blocked because the browser could not verify its admin-enforced security policy. Visual appearance and touch interaction still need a browser review.

