---
name: AFP Security
description: Compact read-only security evidence in the approved AFP visual system
colors:
  ground: "#031910"
  panel: "#092b20"
  ink: "#f0fff7"
  secondary: "#b1cebf"
  rule: "#3d6957"
  primary: "#39eea1"
  hover: "#c5ffe1"
  button-ink: "#002419"
  warning: "#ffcf83"
  warning-ground: "#302615"
  danger: "#ffb7b7"
  danger-ground: "#391e23"
  scrollbar: "#45856c"
  warning-rule: "#947345"
  selected: "#10432f"
  track: "#234b39"
  critical-series: "#ff8e9d"
  low-series: "#badfca"
  info-series: "#8db1bc"
  low-ground: "#193e31"
  info-ink: "#c3e0ec"
  info-ground: "#18323a"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-.025em"
  heading:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 800
    lineHeight: 1.15
  body:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
  qualifier:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  control:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 700
  row:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 700
  compact:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  score:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
  coverage:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
  mobile-display:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 800
  mobile-brand:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "28px"
    fontWeight: 800
  mobile-score:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
  mobile-heading:
    fontFamily: "Barlow Condensed, Barlow, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
  narrow-metric:
    fontFamily: "Barlow, Arial, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
rounded:
  square: "0"
spacing:
  tight: "8px"
  control: "12px"
  panel: "20px"
  section: "28px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.button-ink}"
    rounded: "{rounded.square}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.hover}"
  field:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.square}"
    padding: "9px 12px"
---

# Design System: AFP Security

## Overview
**Creative North Star: "AFP evidence-first operations"**

Inherit the approved AFP homepage, usage dashboard and architecture graphs. Compact forest surfaces, emerald navigation, Barlow reading text and condensed headings place the evidence ahead of decoration. This is a public read-only working screen, not an assurance badge or a game screen.

**Key Characteristics:**
- Rule-based worklists and square native controls.
- Measurements travel with scope, freshness and uncertainty.
- Progressive native disclosures preserve detailed evidence.

## Colors
Forest ground and panels establish the AFP family; pale primary and green-tinted secondary ink carry content. Emerald identifies navigation, selection and measured series. Red and amber remain semantic: severe findings, failed sources, unavailable evidence and scheduler uncertainty. Text and counts accompany every colored chart.

## Typography
Self-hosted Barlow 400/700 is the reading, control and data face. Barlow Condensed 800 italic uppercase is limited to the page heading and brand mark; upright condensed organizes sections. Assessment and coverage labels stay ordinary Barlow, avoiding display typography in data. Tabular numerals support comparisons. Qualifiers are 13px, with a 12px floor for narrow-phone labels and severity badges. Code and hashes alone use monospace. At 760px, the page heading is 2.125rem and section headings 1.5rem.

## Layout
Maximum content width is 1440px with 32px desktop gutters, 16px phone gutters and 12px below 360px. A compact masthead and page title precede sticky native section links, then the scheduler notice. A single bordered evidence field contains assessment, three metrics and clearly scoped coverage. Desktop uses adjacent regions; below 1150px coverage becomes a compact full-width row; below 760px regions stack with reduced padding rather than oversized score tiles. Coverage is never a disclosure-only metric.

Incident heading, severity drilldowns, table alternative, native filters and report rows follow directly. Source completion, source rows, quality and method retain their full original content. Phone report rows keep severity, status, title and component visible. Long hashes and run IDs wrap within metadata columns. Only actual tables scroll horizontally inside their own wrappers.

## Elevation & Depth
No shadows. Single-pixel rules and tonal panels distinguish working regions. Native date-filter disclosure opens a bordered panel above adjacent content; sticky section links are opaque. There are no decorative cards, glass, gradients or artwork.

## Shapes
Square controls and panels. Native disclosure affordances use small CSS chevrons. Badges remain compact, rectangular semantic labels, not interactive pills.

## Components
Primary Refresh uses emerald fill with dark ink; disabled state is muted and preserves a waiting cursor. Secondary controls, Home and fields use a single-pixel border and 44px minimum height. Inline score explanation, commit links and chart table summaries also retain 44px targets. Pale 3px focus rings remain visible; selection uses emerald with dark text.

Severity and source chart buttons preserve native pressed state and label/count information. Report and source rows use native details/summary with a 64px row floor. Section links stay visible as three equal phone columns. Reduced motion removes transitions; forced colors preserves outlines and borders. No entrance animation delays evidence. No-JavaScript copy explains the unavailable assessment and retains a native Home exit.

## Do's and Don'ts
- Do keep uncertainty, missing evidence, accepted risk and coverage scope adjacent to their measurements.
- Do preserve native filters, disclosures, table alternatives and the absolute Home link.
- Don't introduce security achievements, trend data, controls or claims the API does not provide.
- Don't replace semantic red/amber with brand green.
- Don't hide qualifiers or report components to achieve density.

No-script behavior hides loading and Refresh through same-origin stylesheet rules (not inline styling), retaining the no-JavaScript explanation and native Home exit. The skip link targets the incident section, which is programmatically focusable. Clearing native filters schedules the report refresh after the browser reset action; filter and scoring semantics remain unchanged. Successful /security/ HTML responses permit same-origin fonts; other response policies are unchanged. These are implementation notes, not visual tokens. Guarded publication and live verification are recorded separately in the release evidence.
