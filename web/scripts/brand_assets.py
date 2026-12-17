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


GLYPH = """<circle cx="12" cy="12" r="9.6" fill="none" stroke="C" stroke-width="1.5"/>
<path fill="C" d="M5.9 6.4h12.2l-1.2 1.6H7.1z"/><path fill="C" opacity=".72" d="M9.7 8.6h1.9v7.4H9.4z"/>
<path fill="C" d="M12.4 8.6h1.9l.3 7.4h-2.2z"/><path fill="C" d="M7 16.6h10c-.4 1.2-1.3 1.8-2.6 1.8H9.6c-1.3 0-2.2-.6-2.6-1.8z"/>"""
GRAD = ("#A3A6FF", "#7E6FE0")


def mark(color: str = BRAND) -> str:
    """The bare mark on a 24x24 grid (circle, column, base) in one colour."""
    return GLYPH.replace('"C"', f'"{color}"')


def tile_svg(rx: float = 9, full_bleed: bool = False, inset: float = 4) -> str:
    """White mark on the brand gradient, on a 32x32 grid like the Odyssey mark."""
    scale = (32 - 2 * inset) / 24
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
            f'<stop offset="0" stop-color="{GRAD[0]}"/><stop offset="1" stop-color="{GRAD[1]}"/></linearGradient></defs>'
            f'<rect width="32" height="32" rx="{0 if full_bleed else rx}" fill="url(#g)"/>'
            f'<g transform="translate({inset} {inset}) scale({scale:.4f})">{mark("#fff")}</g></svg>')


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
    img = img.convert("RGBA" if transparent else "RGB")
    if colors:  # palette PNGs for flat artwork; gradients keep full colour (colors=0) to avoid banding
        img = img.quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
    img.save(out)
    tmp.unlink()


def main() -> None:
    (PUBLIC / "icon.svg").write_text(tile_svg() + "\n")
    with sync_playwright() as p:
        page = p.chromium.launch().new_page()
        icon = lambda size, svg: f'<div style="width:{size}px;height:{size}px">{svg.replace("<svg ", f"<svg width={size} height={size} ")}</div>'
        # "any" icons: rounded tile with transparent corners; iOS and maskable icons are full squares (the OS shapes them)
        render(page, icon(192, tile_svg()), 192, 192, PUBLIC / "icon-192.png", transparent=True, colors=0)
        render(page, icon(512, tile_svg()), 512, 512, PUBLIC / "icon-512.png", transparent=True, colors=0)
        render(page, icon(180, tile_svg(full_bleed=True)), 180, 180, PUBLIC / "apple-touch-icon.png", colors=0)
        # maskable: full-bleed background, mark inside the 80% safe zone
        render(page, icon(512, tile_svg(full_bleed=True, inset=7)), 512, 512, PUBLIC / "icon-maskable-512.png", colors=0)
        for w, h in [(1179, 2556), (1170, 2532), (1290, 2796), (750, 1334)]:
            m = round(w * 0.26)
            html = (f'<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:{round(w*0.05)}px">'
                    f'<svg viewBox="0 0 24 24" width="{m}" height="{m}">{mark()}</svg>'
                    f'<div style="font-family:A;font-weight:750;font-size:{round(w*0.075)}px;letter-spacing:-.02em;color:{BRAND};font-variation-settings:\'wdth\' 110">Titan</div></div>')
            render(page, html, w, h, PUBLIC / "splash" / f"splash-{w}x{h}.png", colors=64)
        og = f"""<div style="width:1200px;height:630px;display:grid;grid-template-columns:1fr 400px;padding:72px 80px;box-sizing:border-box;font-family:A;color:{TEXT}">
  <div style="display:flex;flex-direction:column;justify-content:space-between">
    <div style="display:flex;align-items:center;gap:16px;font-size:40px;font-weight:750;font-variation-settings:'wdth' 110;color:{BRAND}">
      <div style="width:56px;height:56px">{tile_svg().replace("<svg ", "<svg width=56 height=56 ")}</div>Titan</div>
    <h1 style="font-size:68px;line-height:1.02;font-weight:750;letter-spacing:-.025em;max-width:13ch">Know what works for your body.</h1>
    <p style="font-size:26px;color:{MUTED};max-width:30ch;line-height:1.35">Ranked protein powders, a 16-week plan and a coach with sources. Your data stays on your device.</p>
  </div>
  <div style="display:grid;place-items:center"><svg viewBox="0 0 24 24" width="320" height="320">{mark()}</svg></div></div>"""
        render(page, og, 1200, 630, PUBLIC / "og.png", colors=0)
    print("brand assets written to", PUBLIC)


if __name__ == "__main__":
    main()
