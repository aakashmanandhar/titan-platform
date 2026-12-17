"""Regenerates Titan's brand files in web/public from one mark definition.

Writes icon.svg and favicon.svg, the PWA icons (any + maskable), the iOS touch icon, the iOS splash
screens and the social share image (og.png). Run from the web folder after changing the mark:

    python scripts/brand_assets.py

Needs Python with Playwright (Chromium) and Pillow. The in-app mark lives in src/ui/art.tsx and
uses the same geometry, coloured by the theme tokens.
"""

import base64
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parent.parent
PUBLIC = WEB / "public"
FONT = WEB / "node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2"
BG, BRAND, TEXT, MUTED = "#0D1015", "#A3A6FF", "#EEF0F4", "#9CA4B2"
GRAD = ("#A3A6FF", "#7E6FE0")

GLYPH = (
    '<circle cx="12" cy="12" r="9.6" fill="none" stroke="C" stroke-width="1.5"/>'
    '<path fill="C" d="M5.9 6.4h12.2l-1.2 1.6H7.1z"/>'
    '<path fill="C" opacity=".72" d="M9.7 8.6h1.9v7.4H9.4z"/>'
    '<path fill="C" d="M12.4 8.6h1.9l.3 7.4h-2.2z"/>'
    '<path fill="C" d="M7 16.6h10c-.4 1.2-1.3 1.8-2.6 1.8H9.6c-1.3 0-2.2-.6-2.6-1.8z"/>'
)

# Shared styles for the rendered pages (splash and share image)
CSS = f"""
*{{margin:0}}
.splash{{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center}}
.word{{font-family:A;font-weight:750;letter-spacing:-.02em;color:{BRAND};font-variation-settings:'wdth' 110}}
.og{{width:1200px;height:630px;display:grid;grid-template-columns:1fr 400px;padding:72px 80px;
  box-sizing:border-box;font-family:A;color:{TEXT}}}
.og-copy{{display:flex;flex-direction:column;justify-content:space-between}}
.og-brand{{display:flex;align-items:center;gap:16px;font-size:40px}}
.og h1{{font-size:68px;line-height:1.02;font-weight:750;letter-spacing:-.025em;max-width:13ch}}
.og p{{font-size:26px;color:{MUTED};max-width:30ch;line-height:1.35}}
.og-art{{display:grid;place-items:center}}
"""


def mark(color: str = BRAND) -> str:
    """The bare mark on a 24x24 grid (circle, column, base) in one colour."""
    return GLYPH.replace('"C"', f'"{color}"')


def tile_svg(rx: float = 9, full_bleed: bool = False, inset: float = 4) -> str:
    """White mark on the brand gradient, on a 32x32 grid like the Odyssey mark."""
    scale = (32 - 2 * inset) / 24
    gradient = (
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0" stop-color="{GRAD[0]}"/><stop offset="1" stop-color="{GRAD[1]}"/>'
        "</linearGradient></defs>"
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">{gradient}'
        f'<rect width="32" height="32" rx="{0 if full_bleed else rx}" fill="url(#g)"/>'
        f'<g transform="translate({inset} {inset}) scale({scale:.4f})">{mark("#fff")}</g></svg>'
    )


def sized(svg: str, size: int) -> str:
    """An SVG wrapped in a box of exactly `size` pixels."""
    inner = svg.replace("<svg ", f"<svg width={size} height={size} ", 1)
    return f'<div style="width:{size}px;height:{size}px">{inner}</div>'


def render(page, html: str, w: int, h: int, out: Path, colors: int = 96, transparent: bool = False) -> None:
    """Screenshot `html` at w x h into `out`; colors=0 keeps full colour (needed for gradients)."""
    font = "data:font/woff2;base64," + base64.b64encode(FONT.read_bytes()).decode()
    face = f"@font-face{{font-family:A;src:url({font}) format('woff2');font-weight:100 900;font-stretch:62% 125%}}"
    bg = "transparent" if transparent else BG
    page.set_viewport_size({"width": w, "height": h})
    page.set_content(
        f"<!doctype html><style>{face}{CSS}html,body{{width:{w}px;height:{h}px;overflow:hidden;background:{bg}}}"
        f"</style>{html}"
    )
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(250)
    tmp = out.with_suffix(".tmp.png")
    page.screenshot(path=str(tmp), omit_background=transparent)
    img = Image.open(tmp).convert("RGBA" if transparent else "RGB")
    if colors:  # palette PNGs for flat artwork; gradients keep full colour to avoid banding
        img = img.quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
    img.save(out)
    tmp.unlink()


def splash_html(w: int) -> str:
    m = round(w * 0.26)
    return (
        f'<div class="splash" style="gap:{round(w * 0.05)}px">'
        f'<svg viewBox="0 0 24 24" width="{m}" height="{m}">{mark()}</svg>'
        f'<div class="word" style="font-size:{round(w * 0.075)}px">Titan</div></div>'
    )


def og_html() -> str:
    return (
        '<div class="og"><div class="og-copy">'
        f'<div class="og-brand word">{sized(tile_svg(), 56)}Titan</div>'
        "<h1>Know what works for your body.</h1>"
        "<p>Ranked protein powders, a 16-week plan and a coach with sources. Your data stays on your device.</p>"
        f'</div><div class="og-art"><svg viewBox="0 0 24 24" width="320" height="320">{mark()}</svg></div></div>'
    )


def main(out: Path = PUBLIC) -> None:
    (out / "splash").mkdir(parents=True, exist_ok=True)
    (out / "icon.svg").write_text(tile_svg() + "\n")
    (out / "favicon.svg").write_text(tile_svg() + "\n")  # read by the portfolio's platform menu
    (out / "favicon.svg").write_text(tile_svg() + "\n")  # the portfolio nav loads <platform>/favicon.svg
    with sync_playwright() as p:
        page = p.chromium.launch().new_page()
        # "any" icons: rounded tile with transparent corners; iOS and maskable icons are full squares
        render(page, sized(tile_svg(), 192), 192, 192, out / "icon-192.png", colors=0, transparent=True)
        render(page, sized(tile_svg(), 512), 512, 512, out / "icon-512.png", colors=0, transparent=True)
        render(page, sized(tile_svg(full_bleed=True), 180), 180, 180, out / "apple-touch-icon.png", colors=0)
        # maskable: full-bleed background, mark inside the 80% safe zone
        maskable = tile_svg(full_bleed=True, inset=7)
        render(page, sized(maskable, 512), 512, 512, out / "icon-maskable-512.png", colors=0)
        for w, h in [(1179, 2556), (1170, 2532), (1290, 2796), (750, 1334)]:
            render(page, splash_html(w), w, h, out / "splash" / f"splash-{w}x{h}.png", colors=64)
        render(page, og_html(), 1200, 630, out / "og.png", colors=0)
    print("brand assets written to", out)


if __name__ == "__main__":
    main()
