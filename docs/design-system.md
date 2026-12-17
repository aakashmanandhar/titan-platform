# Titan design system

One design system, two platforms. The web app (≥ 1024 px, tablet 768–1023 px) and the mobile PWA (< 768 px)
share every token, component, data source and piece of logic; they differ in layout, navigation and interaction.
Source of truth for values: `web/src/design/tokens.css`. This document explains them.

## Concept: anodized titanium

Titanium turns blue, violet and gold when it is anodized. Titan's palette is that: a calm graphite base, an
anodized periwinkle for the brand and focus, and anodized gold for energy and streaks. Metrics are set in a
condensed grotesk like the dial of a sports watch, and progress rings carry a bezel of ticks. The mood is calm,
premium and precise, not gym neon.

## Audit of the previous UI (what this replaces)

| Area | Before | Problem |
|---|---|---|
| Shell | One phone-style layout at every width | Desktop was a stretched phone; no sidebar, no keyboard navigation |
| Navigation | 6 tabs, state in memory | No URLs, no back button, no deep links, nothing shareable |
| Storage | `localStorage`, profile only | No history: no weight log, workouts or meals, so no dashboard was possible |
| Type | Two display families, mixed numerals | Numbers jumped width as they changed |
| Colour | Hard-coded values in 350 lines of CSS | No semantic or macro colours; meaning carried by colour alone in places |
| Motion | `motion` library for a few transitions | 40 KB for effects CSS can do; no reduced-motion path for some |
| Data | Foods all "Uncategorised" and all "animal" | Vegan plans were wrong (fixed in the pipeline: food groups from USDA names) |
| PWA | Manifest only | No service worker, no offline shell, no maskable icon, no install flow |

## Colour

Dark is the default design. Light mode follows the system setting until the visitor chooses; the choice is
remembered. Every text pair below is AA on background, surface and raised cards (ratio shown on surface).

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#0D1015` | `#F4F5F8` | Page |
| `--surface` | `#141820` | `#FFFFFF` | Cards, sidebar, sheets |
| `--raised` | `#1C2129` | `#EEF0F4` | Hover, inputs, nested tiles |
| `--line` | `#2C323C` | `#DFE3EA` | Borders, dividers, grid lines |
| `--text` | `#EEF0F4` (15.6) | `#12161D` (18.1) | Primary text |
| `--muted` | `#9CA4B2` (7.1) | `#59616F` (6.2) | Secondary text, labels, axes |
| `--brand` | `#A3A6FF` (8.0) | `#4B4ED6` (6.3) | Focus, active nav, primary buttons, info |
| `--on-brand` | `#0D1015` (8.6) | `#FFFFFF` (6.3) | Text on brand fills |
| `--energy` | `#F0B95A` (10.0) | `#8F5B00` (5.7) | Calorie ring, streaks, highlights |
| `--good` | `#4FD69A` (9.7) | `#11733F` (5.9) | On track, recommended, certified |
| `--caution` | `#F2A65A` (8.8) | `#9E4F00` (5.9) | Watch this, label claim only |
| `--risk` | `#FF7A7F` (7.1) | `#BE2A31` (5.9) | Below safe floor, flags, errors |
| `--protein` | `#FF9478` (8.3) | `#B83D1A` (5.6) | Protein, always |
| `--carbs` | `#F2C14E` (10.6) | `#8A5C00` (5.8) | Carbohydrate, always |
| `--fat` | `#52C7E0` (9.0) | `#0D6E86` (5.9) | Fat, always |

Rules: status is never colour alone; every good/caution/risk state has an icon and a word. Macro colours are
fixed across the app so protein is the same coral in a ring, a bar, a chip and a chart. Graphite neutrals carry
a slight blue-violet tint to sit with the brand.

## Type

One family, **Archivo** (variable: weight 100–900, width 62–125), self-hosted, `font-display: swap`.

| Role | Width | Weight | Size (fluid) | Notes |
|---|---|---|---|---|
| Metric XL | 75 | 600 | 40 → 64 px | Tabular, tight tracking; ring centres, hero numbers |
| Metric | 75 | 600 | 24 → 32 px | Tiles |
| Display | 100 | 700 | 28 → 40 px | Page titles (web), large titles (mobile) |
| Title | 100 | 650 | 18 → 22 px | Card titles |
| Body | 100 | 400 | 15 → 16 px | Line height 1.55, max 65ch |
| Label | 100 | 550 | 12.5 → 13 px | Sentence case; never tracked capitals |
| Mono numerals | — | — | — | `font-variant-numeric: tabular-nums` on every metric, table cell and timer |

## Space, radius, elevation, layers

- Spacing (4 px base): 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80. Page gutter `clamp(16px, 3vw, 32px)`.
- Radius: 6 (chips), 10 (inputs, buttons), 16 (cards), 24 (sheets, hero card), full (pills, rings).
- Elevation: e0 flat, e1 cards (hairline + soft shadow in light), e2 popovers, e3 sheets/dialogs.
- Z-index: base 0, sticky 10, nav 20, overlay 30, sheet 40, toast 50, palette 60.
- Breakpoints: mobile < 768, tablet 768–1023, desktop 1024–1439, wide 1440–1919, ultra ≥ 1920.

## Grid

- Web: 12 columns, max content width 1440 px, gutter 24 px; wide screens (≥ 1920) add a third dashboard column
  instead of stretching cards. Tablet: 8 columns with an icon rail.
- Mobile: single column with 16 px gutters, safe-area padding via `env(safe-area-inset-*)`, `dvh` for full-height.

## Motion

| Token | Value | Use |
|---|---|---|
| `--dur-1` | 120 ms | Press, hover, toggles |
| `--dur-2` | 200 ms | Tooltips, tab indicator (web) |
| `--dur-3` | 320 ms | Sheets, page push/pop |
| `--dur-4` | 600 ms | Ring fills, count-ups, dashboard entrance |
| `--ease` | `cubic-bezier(.22,1,.36,1)` | Default out |
| `--spring` | `cubic-bezier(.34,1.4,.64,1)` | Mobile tab indicator, completion bounce |

Only transform and opacity animate. Rings fill with a stroke-dashoffset set once (no per-frame layout).
Everything off screen pauses; `prefers-reduced-motion` makes every transition instant and replaces the body
morph with a crossfade. Web motion is quicker and hover-led; mobile motion follows the finger.

## Icons and illustration

- Icons: Lucide only, stroke 1.75, 20 px (web) / 22 px (mobile tab bar).
- Illustrations: one line-art style on a 24 px grid with the same 1.75 stroke, tinted with semantic colours.
  Muscle map (front/back body with highlighted groups) for exercises; ten food-group glyphs; empty states;
  the body silhouette. Product photos are the only photographs (Open Food Facts), always framed on a neutral
  tile with a branded monogram fallback.

## Components

Each component lives in `web/src/ui/` and reads tokens only.

| Component | Web | Mobile |
|---|---|---|
| Button | Primary/secondary/ghost/danger, 40 px, hover lift, `Enter`/`Space` | 48 px, full-width in forms, press scale |
| Card | Grid item, equal row heights, hover border on interactive cards | Full-bleed list cards, tap feedback |
| MetricTile | Label, metric, delta with icon and word | Swipeable row of tiles |
| ProgressRing | Bezel ticks, centre metric, legend beside | Hero card ring, larger stroke |
| Chart | Line/area/bar, hover crosshair + tooltip, 5–7 ticks | Tap to inspect, 3 ticks, legend under |
| ListRow | Hover background, trailing chevron/value | 56 px rows, swipe actions, long-press menu |
| Sheet / Dialog | Centered dialog for confirmations, side panel for detail | Bottom sheet with drag handle and snap points |
| Tabs | Underline tabs | Segmented pill tabs |
| SegmentedControl | Inline | Full width, thumb-sized |
| Slider | Pointer + arrow keys | Thumb-sized handle, value bubble |
| Input / NumberField | Label above, unit suffix, validation text | `inputmode="decimal"`, steppers, numeric keyboard |
| Toast | Bottom-right, stacked | Above the tab bar, swipe to dismiss |
| EmptyState | Illustration, sentence, action | Same, centred |
| Skeleton | Shimmer (transform only) matching final layout | Same |
| ChatBubble | Max 70ch, citations as numbered chips | Full width minus 48 px, citations open a sheet |

## Accessibility and trust

- AA contrast in both themes (table above), visible 2 px focus ring in `--brand`, 44 px minimum touch targets.
- Status and macros are never colour only (icon + word, or legend label).
- Health disclaimer on calculator, programs, projection and coach. Guardrails: no goal below a healthy BMI,
  intake never below the sex-specific floor, weekly loss capped at 1% of body weight; neutral, non-shaming copy.
- Local-first: personal data lives in IndexedDB on the device. A badge says so; Settings exports and deletes it.
