"""Regenerates Titan's brand files in web/public from one mark definition.

Writes icon.svg (favicon), the PWA icons (any + maskable), the iOS touch icon, the iOS splash
screens and the social share image (og.png). Run from the web folder after changing the mark:

    python scripts/brand_assets.py

Needs Python with Playwright (Chromium) and Pillow. The in-app mark lives in src/ui/art.tsx and
uses the same geometry, coloured by the theme tokens.
"""
import base64
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

PUBLIC = Path(__file__).resolve().parent.parent / "public"
FONT = Path(__file__).resolve().parent.parent / "node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2"
BG, TILE, BRAND, GOLD, TEXT, MUTED = "#0D1015", "#1C2129", "#A3A6FF", "#F0B95A", "#EEF0F4", "#9CA4B2"


def mark(cut: str) -> str:
    """The mark on a 64x64 grid; `cut` is the colour behind it, used for the engraved lines."""
    return f"""
<circle cx="32" cy="15.5" r="10.5" fill="{GOLD}"/>
<path d="M21.6 15.5h20.8" stroke="{cut}" stroke-width="1.6"/>
<ellipse cx="32" cy="15.5" rx="4.4" ry="10.5" fill="none" stroke="{cut}" stroke-width="1.6"/>
<g fill="{BRAND}"><rect x="14" y="29.5" width="36" height="5" rx="1.8"/><path d="M24.9 34.5h14.2l1.3 16h-16.8z"/>
<rect x="19.5" y="51.5" width="25" height="3.4" rx="1.1"/><rect x="15" y="56" width="34" height="3.4" rx="1.1"/></g>
<path d="M29.4 37.5v10M34.6 37.5v10" stroke="{cut}" stroke-width="1.4" stroke-linecap="round"/>"""


def tile_svg(rx: float = 16, scale: float = 1.0, bg: str = BG) -> str:
    off = 32 * (1 - scale)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="{rx}" fill="{bg}"/>'
            f'<g transform="translate({off:.2f} {off:.2f}) scale({scale})">{mark(bg)}</g></svg>')


def render(page, html: str, w: int, h: int, out: Path, colors: int = 96, transparent: bool = False) -> None:
    page.set_viewport_size({"width": w, "height": h})
    font = "data:font/woff2;base64," + base64.b64encode(FONT.read_bytes()).decode()
    page.set_content(f"<!doctype html><style>@font-face{{font-family:A;src:url({font}) format('woff2');font-weight:100 900;font-stretch:62% 125%}}"
                     f"*{{margin:0}}html,body{{width:{w}px;height:{h}px;overflow:hidden;background:{'transparent' if transparent else BG}}}</style>{html}")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(250)
    tmp = out.with_suffix(".tmp.png")
    page.screenshot(path=str(tmp), omit_background=transparent)
    img = Image.open(tmp)
    img = img.convert("RGBA").quantize(colors=colors, method=Image.Quantize.FASTOCTREE) if transparent else img.convert("RGB").quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
    img.save(out)
    tmp.unlink()


def main() -> None:
    (PUBLIC / "icon.svg").write_text(tile_svg() + "\n")
    with sync_playwright() as p:
        page = p.chromium.launch().new_page()
        icon = lambda size, svg: f'<div style="width:{size}px;height:{size}px">{svg.replace("<svg ", f"<svg width={size} height={size} ")}</div>'
        # "any" icons: rounded tile with transparent corners; iOS and maskable icons are full squares (the OS shapes them)
        render(page, icon(192, tile_svg()), 192, 192, PUBLIC / "icon-192.png", transparent=True)
        render(page, icon(512, tile_svg()), 512, 512, PUBLIC / "icon-512.png", transparent=True)
        render(page, icon(180, tile_svg(rx=0)), 180, 180, PUBLIC / "apple-touch-icon.png")
        # maskable: full-bleed background, mark inside the 80% safe zone
        render(page, icon(512, tile_svg(rx=0, scale=0.72)), 512, 512, PUBLIC / "icon-maskable-512.png")
        for w, h in [(1179, 2556), (1170, 2532), (1290, 2796), (750, 1334)]:
            m = round(w * 0.26)
            html = (f'<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:{round(w*0.05)}px">'
                    f'<svg viewBox="0 0 64 64" width="{m}" height="{m}">{mark(BG)}</svg>'
                    f'<div style="font-family:A;font-weight:750;font-size:{round(w*0.075)}px;letter-spacing:-.02em;color:{BRAND};font-variation-settings:\'wdth\' 110">Titan</div></div>')
            render(page, html, w, h, PUBLIC / "splash" / f"splash-{w}x{h}.png", colors=64)
        og = f"""<div style="width:1200px;height:630px;display:grid;grid-template-columns:1fr 400px;padding:72px 80px;box-sizing:border-box;font-family:A;color:{TEXT}">
  <div style="display:flex;flex-direction:column;justify-content:space-between">
    <div style="display:flex;align-items:center;gap:16px;font-size:40px;font-weight:750;font-variation-settings:'wdth' 110;color:{BRAND}">
      <svg viewBox="0 0 64 64" width="56" height="56">{mark(BG)}</svg>Titan</div>
    <h1 style="font-size:68px;line-height:1.02;font-weight:750;letter-spacing:-.025em;max-width:13ch">Know what works for your body.</h1>
    <p style="font-size:26px;color:{MUTED};max-width:30ch;line-height:1.35">Ranked protein powders, a 16-week plan and a coach with sources. Your data stays on your device.</p>
  </div>
  <div style="display:grid;place-items:center"><svg viewBox="0 0 64 64" width="340" height="340">{mark(BG)}</svg></div></div>"""
        render(page, og, 1200, 630, PUBLIC / "og.png", colors=128)
    print("brand assets written to", PUBLIC)


if __name__ == "__main__":
    main()
