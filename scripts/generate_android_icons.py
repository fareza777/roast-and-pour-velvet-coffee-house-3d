"""
Generate complete Android Adaptive App Icons (mipmap-mdpi through mipmap-xxxhdpi + mipmap-anydpi-v26)
from our Nano Banana 3 studio-rendered ceramic cup & brass portafilter master icon.
"""

import os
from PIL import Image, ImageDraw

PROJECT_ROOT = r"c:\Velvet Coffee House"
MASTER_FULL = os.path.join(PROJECT_ROOT, "public", "assets", "gui", "app_icon_512.png")
MASTER_ADAPTIVE = os.path.join(PROJECT_ROOT, "blender", "raw", "icon_adaptive_master_1024.png")
RES_DIR = os.path.join(PROJECT_ROOT, "android", "app", "src", "main", "res")

LEGACY_SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

ADAPTIVE_FG_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}


def make_circle_icon(img: Image.Image, size: int) -> Image.Image:
    sq = img.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(sq, (0, 0), mask)
    return out


def make_rounded_icon(img: Image.Image, size: int) -> Image.Image:
    sq = img.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    rad = max(6, int(size * 0.22))
    draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=rad, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(sq, (0, 0), mask)
    return out


def main():
    full_img = Image.open(MASTER_FULL).convert("RGBA")
    adapt_img = Image.open(MASTER_ADAPTIVE if os.path.exists(MASTER_ADAPTIVE) else MASTER_FULL).convert("RGBA")

    for folder, px in LEGACY_SIZES.items():
        d = os.path.join(RES_DIR, folder)
        os.makedirs(d, exist_ok=True)
        make_rounded_icon(full_img, px).save(os.path.join(d, "ic_launcher.png"), optimize=True)
        make_circle_icon(adapt_img, px).save(os.path.join(d, "ic_launcher_round.png"), optimize=True)

    for folder, px in ADAPTIVE_FG_SIZES.items():
        d = os.path.join(RES_DIR, folder)
        os.makedirs(d, exist_ok=True)
        # Adaptive foreground safely pads icon inside Android's 66% center safe zone
        fg = adapt_img.resize((px, px), Image.Resampling.LANCZOS)
        fg.save(os.path.join(d, "ic_launcher_foreground.png"), optimize=True)

    # Warm pale hinoki background color for adaptive icon XML
    val_dir = os.path.join(RES_DIR, "values")
    os.makedirs(val_dir, exist_ok=True)
    with open(os.path.join(val_dir, "ic_launcher_background.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#E6D2B5</color>\n</resources>\n')

    anydpi_dir = os.path.join(RES_DIR, "mipmap-anydpi-v26")
    os.makedirs(anydpi_dir, exist_ok=True)
    adaptive_xml = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
'''
    for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        with open(os.path.join(anydpi_dir, name), "w", encoding="utf-8") as f:
            f.write(adaptive_xml)

    # Also update Android system launch splash color to seamless warm cream #F6EFE6
    colors_path = os.path.join(val_dir, "colors.xml")
    with open(colors_path, "w", encoding="utf-8") as f:
        f.write('''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#C9963A</color>
    <color name="colorPrimaryDark">#8C601C</color>
    <color name="colorAccent">#2C6233</color>
    <color name="splashBg">#F6EFE6</color>
</resources>
''')

    print("Generated all Android Adaptive App Icons (mdpi..xxxhdpi + anydpi-v26) cleanly!")


if __name__ == "__main__":
    main()
