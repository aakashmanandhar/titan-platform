# Titan screens: web vs mobile

Every screen has a URL under `/titan/`, so the back button, deep links and sharing work on both platforms.
"Web" means ≥ 1024 px (tablet 768–1023 px uses the icon rail and two-pane layouts); "mobile" means < 768 px.

## Shells

| | Web | Mobile |
|---|---|---|
| Navigation | Left sidebar (icons + labels, collapses to an icon rail, remembered) | Bottom tab bar: Today · Plan · Food · Train · Coach; "More" holds Proteins, Calculator, Projection, Under the hood, Settings |
| Header | Top bar: page title, date range, theme toggle, "Data stays on this device" badge, search (⌘K) | Large title that collapses to a compact bar on scroll; back button on pushed screens |
| Transitions | Instant route change, content fade | Push/pop slide (View Transitions API, CSS fallback), edge back-swipe affordance |
| Shortcuts | ⌘/Ctrl K palette, `g` + letter per section, `?` for help, `/` search | — |
| Feedback | Toasts bottom-right | Toasts above the tab bar, optional vibration on completions |

## Today `/`

- **Web:** 12-column dashboard. Row 1: energy, protein and training rings in one card (4 cols), weight trend chart
  (8 cols, follows the top-bar date range). Row 2: four metric tiles (weight, body fat, TDEE, streak). Row 3:
  today's meals (6 cols), today's workout (6 cols). Coach tip in its own card. Equal row heights; staggered entrance.
- **Mobile:** hero ring card, horizontally swipeable metric tiles, meals and workout as tappable rows (swipe to
  mark eaten/done), coach tip card. Pull to refresh re-reads data.
- **Empty first run:** a three-step "Set up Titan" card (profile → goal → first weight) instead of zeros.

## Calculator `/calculator`

- **Web:** inputs on the left (sex, age, height, weight, waist, activity); live results on the right: BMI with a
  banded scale, BMR, TDEE, body fat (ML estimate with interval, offline RFM fallback) and an explanation chart.
- **Mobile:** a wizard with one input per step (steppers, sliders, numeric keyboard), then a result card that
  animates in and can be saved to the profile.

## Programs `/programs`

- **Web:** master-detail. Goal and pace chooser at the top, a 12–16 week timeline across the top (weight and
  body-fat projection), selected week's details below (calories, protein, training days, checkpoints).
- **Mobile:** goal chooser as cards, week selector as a horizontal swipe strip, week details as cards.
- **Guardrails:** pace capped at 1%/week, intake floor enforced with an explanation, no goal under a healthy BMI.

## Diet `/diet`

- **Web:** day strip across the top, meal cards with macro bars (fixed macro colours) on the left, food library
  with search and group filters on the right; swap a food in a meal.
- **Mobile:** week strip, meals as cards with swipe-to-eat, food search as a full-screen sheet.

## Train `/train` and `/train/workout`

- **Web:** program days (left) and the selected day's exercises (right) with a muscle map; exercise library tab
  with search and filters.
- **Mobile:** week strip, day cards; workout mode is full screen with big set/rep controls, a rest timer and
  completion feedback; sessions are saved locally.

## Protein rankings `/proteins`, `/proteins/:code`, `/proteins/compare`

- **Web:** filter sidebar (protein type, certification, vegan, max cost, flags), dense sortable table with sticky
  header, right-aligned numbers, certification badges and flag icons; select up to 3 to compare side by side;
  product detail as a side panel.
- **Mobile:** card list with photo, score, badges and flags; filters and sort in a bottom sheet; detail as a pushed
  screen; compare as a swipeable carousel.

## Body projection `/projection`

- **Web:** large centred silhouette morphing between now and the selected week, scrubber beneath, projected
  numbers in a side panel; labelled as an estimate.
- **Mobile:** full-width silhouette, thumb-drag scrubber, numbers below.

## Coach `/coach`

- **Web:** conversation in the centre, citations panel on the right, suggested questions; history saved locally.
- **Mobile:** full-screen chat; the input stays docked above the virtual keyboard (visualViewport); citations open
  in a bottom sheet.

## Under the hood `/under-the-hood`

The recruiter showcase on both platforms: architecture diagram (sources → bronze → silver → gold → serving),
pipeline freshness and file counts, data-quality results (accepted, quarantined, repaired), model card (MAE vs
baseline, R², interval coverage, promotion gate), and the stack. Web lays it out on the grid; mobile stacks it.

## Settings `/settings`

Theme, install Titan, export my data (JSON), import, delete all my data (confirmation), sources and licences,
health disclaimer.
