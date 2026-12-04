# AccessWay SG

A static Leaflet web-app prototype for wheelchair-first route planning in Singapore.

## Run

Open `accessway-sg.html` in a browser. An internet connection is required for Leaflet, OneMap tiles, fonts, geocoding, and live pedestrian routing.

## Product scope

- Leaflet is the primary interface, not a decorative map.
- The route planner prioritises accessibility confidence and flags mapped stairs/escalators.
- The included Redhill–Enabling Village route and facility markers are explicitly illustrative UX data.
- Live routes use a public Valhalla pedestrian service and are **not certified wheelchair-accessible**.
- Production deployment should proxy and authenticate the approved OneMap Barrier-Free Access API, validate BFA coverage, ingest lift outages, and persist moderated barrier reports.

## Primary audience

Wheelchair and personal-mobility-aid users in Singapore planning unfamiliar first/last-mile journeys.
