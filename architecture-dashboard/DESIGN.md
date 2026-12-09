---
name: AFP architecture graphs
description: A source-backed diagram workspace in the approved AFP identity
colors:
  forest-black: "#031910"
  panel: "#092b20"
  emerald: "#39eea1"
  white: "#f0fff7"
  muted: "#b1cebf"
  border: "#3d6957"
  hover: "#c5ffe1"
  button-ink: "#002419"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "clamp(2.25rem, 3.4vw, 3rem)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  heading:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "25px"
    fontWeight: 800
    lineHeight: 1.15
  body:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  square: "0"
spacing:
  compact: "8px"
  regular: "16px"
  separated: "28px"
components:
  button-primary:
    backgroundColor: "{colors.emerald}"
    textColor: "{colors.button-ink}"
    rounded: "{rounded.square}"
    height: "44px"
---

# Design System: AFP architecture graphs

## Overview
The user-pinned AFP identity becomes a compact working surface, not a marketing hero or a runtime monitor. This replaces the former light sidebar composition on /graphs and extends the approved identity to /graphs/infrastructure, separately authorized afterward. Homepage authority: /home/mathis/.openclaw/workspace/afp-hub/DESIGN.md and hub-assets/hub.css. Surface strategy, scope and acceptance live in GRAPHS-BRIEF.md. The infrastructure scope is recorded in INFRASTRUCTURE-BRIEF.md. Security and game remain unchanged; usage is a separately isolated redesign.

## Colors
Exact homepage forest-black ground, green panel, emerald selection/action, pale foreground, tinted secondary text and green borders. The unchanged Graphviz image sits on a clearly bounded #f0fff7 canvas with light native scrollbars. Never filter, recolor or alter generated diagrams to match the dark shell. Emerald indicates navigation and actions, never invented operational health. Error and parse-warning colors are warm, high-contrast exceptions for actual failures.

## Typography
Existing same-origin /hub-assets/barlow-400.ttf, barlow-700.ttf and barlow-condensed-800.ttf provide the entire interface. Barlow Condensed 800 italic uppercase leads with a compact 36–48px view title and 31px AFP mark. Section headings are 25px condensed; Barlow 400/700 handles readable content, controls and evidence. Source paths alone use a 12–13px system monospace. No font CDN or new asset endpoint.

## Layout
1600px maximum shell, fluid 16–40px side padding. An 84px masthead contains AFP/architecture, actual source-sync text and the exact shared Home link. Three native hash links sit in horizontal navigation; the infrastructure destination remains a separate map surface. View heading/summary lead directly into the working area.

Above 1100px, the diagram takes all width except a 292px evidence column and 28px gap (310px/32px at 1440px). This reclaims the old persistent sidebar and enlarges the actual map. The wrapping toolbar holds regeneration, a labeled native scale selector and both per-view exports. Fit canvas follows image height within 260–620px; scaled canvases retain bounded scrolling.

At 1100px evidence follows the full-width map in two columns; at 760px it becomes one column. Phone masthead places sync on its own row; all three view links remain visible in a three-column wrapping navigation, not an offscreen carousel. Phone Fit width actually fits the image, with a 220–500px drawing surface. 100%/125% deliberately permit local scrolling for close inspection. No page-level clipping is used to hide overflow.

A native, initially collapsed source-inventory disclosure keeps the full file list out of the map task. Its summary explicitly names search and imports and retains real coverage metadata. Opening it reveals labeled search, allowlist/parse notices, and the existing individual file disclosures. No JavaScript changes are needed, and polling does not replace the outer disclosure or search control.

## Elevation & Depth
Flat tonal surfaces and single 1px borders; no shadows, glow or decorative texture.

## Shapes
Square corners follow the approved AFP homepage. Native controls retain their familiar affordances, with at least 44px hit height.

## Components
- Navigation: normal anchors with unchanged data-view/hash values and app-managed aria-current. Emerald bottom edge and tinted background identify selection.
- Diagram: unchanged image source, zoom values and app-managed classes; keyboard-focusable scroll area with a text caption.
- Evidence: original app-generated component descriptions and metadata links, readable source paths and 44px link hit height.
- Inventory: native summary controls with explicit focus; file metadata links remain ordinary keyboard-accessible links.
- Source status: existing live text, no fabricated dot, count or health claim.
- Exports: original download attributes and paths; all-views export remains available in the footer alongside independent-products/privacy context.
- Accessibility: visible 3px focus outlines, skip link targeting tabindex=-1 main, themed caret/selection/scrollbars, tabular status/rule numerals. Control-color feedback only on fine pointers with no reduced-motion preference; no entrance animation. Forced colors restores explicit control borders.

## Do's and Don'ts
Preserve extracted versus inferred wording, repository-containment versus runtime-connection boundaries, metadata-only source access, no telemetry, local offline export and generated-file replacement caveats. Keep app.js/scanner/render/export behavior unchanged. Preserve the exact Home href, aria-label and text.

Verification: the integrated architecture/infrastructure suite passes 40/40; graph browser matrix 19/19 and infrastructure browser matrix 9/9, including five widths. Both original app.js files, scanner/render/export code, topology data and interaction/label-packing modules remain unchanged. The mechanical detector reported a false flat-hierarchy warning because it cannot resolve the server-rendered {{BASE_PATH}} stylesheet link; the actual stylesheet defines 36–48px h1, 25px h2 and 16px body. Main completed rendered checks, keyboard/search/export behavior, real 3D interaction and fallback tests. Same-origin fonts are allowed only on the four explicit architecture/infrastructure HTML aliases, not API or other asset responses. No new raster assets were shipped.

## Infrastructure extension
The existing twelve sculptures and October 27 verified topology remain intact. The shell uses the same identity, a 48–76px condensed italic heading, 16px body, 12–14px utility copy and 11px mobile/12px desktop canvas labels with 44px hit boxes. Semantic change-path gold #e1a874 stays distinct from visitor-path emerald. Scene-environment lighting/grid/floor/zone and visitor edges receive palette-only changes; cameras, geometry and behavior do not.

The phone map spans the viewport so all twelve default labels remain visible even at 320px, without collisions. Search, all components, connection traversal, close/toggle/Escape focus restoration, drag/reset and no-WebGL/context-loss fallbacks were tested. Detail bubbles may intentionally suppress colliding labels; their count remains explicit and the complete list remains usable. Native requirements placeholders remain hidden. No automatic animation, external assets, private host paths or new health assertions are introduced.
