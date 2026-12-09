---
name: AFP project hub
description: A game-first project launchpad in the HSG campus arcade identity
colors:
  emerald: "#39eea1"
  forest-black: "#031910"
  panel: "#092b20"
  white: "#f0fff7"
  muted: "#b1cebf"
  border: "#3d6957"
  hover: "#c5ffe1"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "clamp(3rem, 5.5vw, 5.2rem)"
    fontWeight: 800
    lineHeight: 0.96
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  square: "0"
spacing:
  compact: "12px"
  regular: "20px"
  separated: "28px"
  wide: "32px"
components:
  button-primary:
    backgroundColor: "{colors.emerald}"
    textColor: "#002419"
    rounded: "{rounded.square}"
    height: "56px"
---

# Design System: AFP project hub

## Authority and scope
Inherits /home/mathis/hsg-battle-arena/game/DESIGN.md at the user's explicit request. This document describes the implemented homepage only; it does not authorize changes to the game or supporting dashboards. Keep the same token names/values available when each later page is separately approved.

## Structure
1500px maximum shell with 20–52px fluid side padding. Compact AFP header; a two-line italic display heading balanced with brief introductory copy; a 1.2:1 feature/directory split. The game is a single descriptive link, not nested controls. Four dashboard links use aligned icons, titles, explanatory text and consistent arrows, without artificial indices or status indicators. The repository strip contains the exact supplied logo, original eased eyes, actual server-rendered counts and bounded thin-line motif.

At 1050px, the feature/directory becomes equal-width and the decorative motif hides. At 760px, content follows a single column in the same DOM order; targets remain at least 44px high. The 380px adjustment protects narrow-phone typography and source details. No horizontal scroll is intended down to 320px.

## Material and typography
Forest-black page field; deeper green, single-border panels. Emerald is used for the primary action, emphasis and navigation accents, never fabricated health/status. Barlow Condensed 800, italic uppercase, carries display headings; Barlow 400/700 carries descriptions and labels. All fonts are local with their OFL licenses. The game feature reuses the current library-arena artwork and current game-character previews; images are not generated for this page. The logo is byte-identical on a pale-green square backing so its black silhouette stays visible.

## Interaction and accessibility
Ordinary links, a working skip link, semantic headings/nav/sections, descriptive accessible names, 3px pale focus outlines with 6px offset. Game artwork brightens on hover/focus and its square frame highlights; the angular primary-action label stays within an unclipped focusable parent. Text and navigation are visible immediately, including with JavaScript disabled. Reduced motion disables transitions/animations and resets pupils; coarse-pointer interaction is static. Forced colors restores an un-clipped primary-action border. Text selection and scrollbars inherit the game palette.

## Content integrity
Never invent repo counts or system health. Existing fresh/stale/unavailable GitHub states and fetch timestamps remain server-rendered. Keep all six destinations, restrictive CSP, GET/HEAD semantics and exact asset allowlisting. Keep private tools, local paths, provenance metadata and design documents off the HTTP allowlist.

## Asset provenance
See ASSETS.md and local sidecars. Source bytes are copied, not modified. No new runtime dependency, external stylesheet, analytics or icon library is loaded.
