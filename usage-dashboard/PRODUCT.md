# AFP usage dashboard

## Platform
web

## Purpose and approved scope
Public read-only AI usage and attribution dashboard at /usage with internal Models, Agents, Skills, Activity and existing embedded Graft views. On 2026-12-01 the user approved the redesigned AFP homepage and explicitly authorized this usage dashboard as the next site. Do not redesign /graphs/, /graphs/infrastructure, /security/, the homepage or game. Wait for review before advancing to /graphs/.

## User-pinned visual direction
Inherit the approved homepage and game: forest-black/emerald palette, local Barlow type, square borders and angular action vocabulary. Apply it to an information-dense dashboard, not a game screen. No fighter art, fake activity, decorative metrics, new framework or paid service.

## Data and behavior constraints
Preserve all public IDs required by app.js, current routes, query filters, navigation/Back/Forward, chart interactions/tables, disclosure states, refresh/polling, and explicit coverage/availability language. No accounting, collection, auth, API projection, telemetry or backend changes. Installation headline totals remain separate from attributed model/agent details; running agents are status observations, not token attribution. Null is unavailable, never zero. Keep dated EGM setup information, but lower its visual priority below primary data. Retain every privacy and provenance qualification.

## Existing stack
Static HTML/CSS/JavaScript, existing native SVG charts, Node standard-library server. No new runtime packages. Same-origin shared Barlow fonts are already served at /hub-assets/barlow-400.ttf, barlow-700.ttf and barlow-condensed-800.ttf with OFL licenses on the public site.
