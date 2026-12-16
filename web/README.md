# Titan web app

React + TypeScript (Vite), built as an installable, app-like PWA served at `/titan/`.

- **App shell**: bottom tab bar with safe-area insets on phones and tablets, side rail on desktop,
  bottom sheets that become dialogs on large screens, 44 px+ touch targets, no horizontal scroll
  from 320 px up, light and dark themes, reduced-motion support.
- **Design**: the palette comes from a DXA body-composition scan (lean tissue green, fat amber, on a
  cool clinical white); cobalt is reserved for actions. Bricolage Grotesque for numbers and headings,
  Instrument Sans for text, both self-hosted (no third-party font requests).
- **Signature element**: a parametric body figure drawn like a DXA scan, animated week by week from
  the energy-balance projection.
- **Privacy**: measurements live in `localStorage` only; the projection model runs in the browser
  (`src/lib/energyBalance.ts`, parity-tested against the Python model).
- **Data**: static JSON snapshots in `public/data/` produced by the pipeline (not committed).

```bash
npm ci
npm run dev        # http://localhost:5173/titan/ (API proxied to :8000)
npm test           # vitest
npm run build      # -> dist/
```
