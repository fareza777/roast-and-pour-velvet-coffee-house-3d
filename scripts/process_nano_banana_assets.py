"""
Process Nano Banana 3 generated UI sheets, custom badges, splash art, Adaptive App Icon,
and 55+ custom painted drink / gear / venue icon grids into crisp transparent PNGs
with edge-safe flood-fill alpha extraction (preserving interior matte-white ceramics!).
"""

import glob
import os
import shutil
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

BRAIN_ROOT = r"C:\Users\ASUS\.gemini\antigravity\brain"
PROJECT_ROOT = r"c:\Velvet Coffee House"
GUI_OUT = os.path.join(PROJECT_ROOT, "public", "assets", "gui")
ICONS_OUT = os.path.join(PROJECT_ROOT, "public", "assets", "icons")
RAW_OUT = os.path.join(PROJECT_ROOT, "blender", "raw")
os.makedirs(GUI_OUT, exist_ok=True)
os.makedirs(ICONS_OUT, exist_ok=True)
os.makedirs(RAW_OUT, exist_ok=True)


def find_latest_artifact(prefix):
    """Search conversation artifact folders for newest generated image matching prefix."""
    matches = glob.glob(os.path.join(BRAIN_ROOT, "**", f"{prefix}_*.jpg"), recursive=True)
    matches += glob.glob(os.path.join(BRAIN_ROOT, "**", f"{prefix}_*.png"), recursive=True)
    if not matches:
        return None
    matches.sort(key=os.path.getmtime, reverse=True)
    return matches[0]


def flood_fill_remove_bg(img_rgb: Image.Image, target_bg="black", tol=28, feather=1.0) -> Image.Image:
    """
    Remove uniform outer background via BFS flood-fill starting from all border pixels.
    Keeps interior highlights (like white ceramic cups on white bg, or dark coffee on black bg)
    100% opaque and crisp!
    """
    arr = np.array(img_rgb.convert("RGB"), dtype=np.int16)
    h, w, _ = arr.shape
    visited = np.zeros((h, w), dtype=bool)
    bg_mask = np.zeros((h, w), dtype=bool)

    if target_bg == "black":
        # Measure luminance near black
        dist = np.max(arr, axis=2)
        is_bg_like = dist <= tol
    else:
        # Pure white background: distance from (255,255,255)
        dist = np.max(255 - arr, axis=2)
        is_bg_like = dist <= tol

    q = deque()
    for x in range(w):
        if is_bg_like[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_like[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_like[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_like[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        bg_mask[cy, cx] = True
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_like[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(bg_mask, 0, 255).astype(np.uint8)
    alpha_img = Image.fromarray(alpha, mode="L")
    if feather > 0:
        # Erode 1px lightly & blur slightly for silky anti-aliased edge
        alpha_img = alpha_img.filter(ImageFilter.GaussianBlur(radius=feather))
        # Clamp near-zero & near-opaque softly
        a_arr = np.array(alpha_img, dtype=np.float32)
        a_arr = np.clip((a_arr - 28.0) * (255.0 / 210.0), 0, 255).astype(np.uint8)
        alpha_img = Image.fromarray(a_arr, mode="L")

    rgba = img_rgb.convert("RGBA")
    rgba.putalpha(alpha_img)
    return rgba


def trim_and_pad(rgba: Image.Image, pad=4, target_size=None) -> Image.Image:
    bbox = rgba.getbbox()
    if not bbox:
        return rgba
    cropped = rgba.crop(bbox)
    if target_size:
        tw, th = target_size
        # Fit cleanly inside square with padding
        inner_w, inner_h = tw - pad * 2, th - pad * 2
        cw, ch = cropped.size
        scale = min(inner_w / max(1, cw), inner_h / max(1, ch))
        nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
        resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        canvas.paste(resized, ((tw - nw) // 2, (th - nh) // 2), resized)
        return canvas
    else:
        cw, ch = cropped.size
        canvas = Image.new("RGBA", (cw + pad * 2, ch + pad * 2), (0, 0, 0, 0))
        canvas.paste(cropped, (pad, pad), cropped)
        return canvas


def process_gui_frames():
    path = find_latest_artifact("gui_frames_pack")
    if not path:
        print("WARN: gui_frames_pack not found")
        return
    shutil.copy2(path, os.path.join(RAW_OUT, "gui_frames_pack.jpg"))
    img = Image.open(path).convert("RGB")
    w, h = img.size
    hw, hh = w // 2, h // 2
    quads = {
        "panel_ceramic.png": (0, 0, hw, hh),
        "plaque_kraft.png": (hw, 0, w, hh),
        "gauge_brass.png": (0, hh, hw, h),
        "ticket_order.png": (hw, hh, w, h),
    }
    for fname, box in quads.items():
        sub = img.crop(box)
        rgba = flood_fill_remove_bg(sub, target_bg="black", tol=26, feather=0.8)
        out = trim_and_pad(rgba, pad=6)
        out.save(os.path.join(GUI_OUT, fname), optimize=True)
        print(f"Saved GUI frame -> {fname} ({out.size})")


def process_gui_buttons_and_badges():
    path = find_latest_artifact("gui_buttons_and_badges")
    if not path:
        print("WARN: gui_buttons_and_badges not found")
        return
    shutil.copy2(path, os.path.join(RAW_OUT, "gui_buttons_and_badges.jpg"))
    img = Image.open(path).convert("RGB")
    w, h = img.size

    # Top half: 3 stacked horizontal buttons (inspect vertical bands accurately)
    # Using luminance row projection on top 56% to find exact 3 button bands!
    arr = np.array(img, dtype=np.int16)
    row_max = np.max(arr, axis=(1, 2))
    top_limit = int(h * 0.56)

    # Find contiguous non-black horizontal bands in top region
    bands = []
    in_band = False
    start = 0
    for y in range(top_limit):
        if row_max[y] > 28 and not in_band:
            in_band = True
            start = y
        elif row_max[y] <= 28 and in_band:
            if y - start > 30:
                bands.append((max(0, start - 6), min(h, y + 6)))
            in_band = False
    if in_band and top_limit - start > 30:
        bands.append((max(0, start - 6), top_limit))

    btn_names = ["btn_brass.png", "btn_ceramic.png", "btn_matcha.png"]
    for idx, name in enumerate(btn_names):
        if idx < len(bands):
            y0, y1 = bands[idx]
            sub = img.crop((0, y0, w, y1))
            rgba = flood_fill_remove_bg(sub, target_bg="black", tol=26, feather=0.8)
            out = trim_and_pad(rgba, pad=4)
            out.save(os.path.join(GUI_OUT, name), optimize=True)
            print(f"Saved GUI button -> {name} ({out.size})")

    # Bottom half: 2x2 grid of 4 bespoke café lettering badges
    y_bot_start = bands[-1][1] if bands else int(h * 0.54)
    bot_img = img.crop((0, y_bot_start, w, h))
    bw, bh = bot_img.size
    bhw, bhh = bw // 2, bh // 2
    badges = {
        "badge_velvet_crema.png": (0, 0, bhw, bhh),
        "badge_perfect_pour.png": (bhw, 0, bw, bhh),
        "badge_golden_flow.png": (0, bhh, bhw, bh),
        "badge_vip_rush.png": (bhw, bhh, bw, bh),
    }
    for fname, box in badges.items():
        sub = bot_img.crop(box)
        rgba = flood_fill_remove_bg(sub, target_bg="black", tol=28, feather=0.8)
        out = trim_and_pad(rgba, pad=6)
        out.save(os.path.join(GUI_OUT, fname), optimize=True)
        print(f"Saved GUI badge -> {fname} ({out.size})")


def slice_icon_grid(prefix, cols, rows, output_names, icon_px=192):
    path = find_latest_artifact(prefix)
    if not path:
        print(f"WARN: {prefix} not found yet")
        return 0
    shutil.copy2(path, os.path.join(RAW_OUT, f"{prefix}.jpg"))
    img = Image.open(path).convert("RGB")
    w, h = img.size
    cw, ch = w / cols, h / rows
    count = 0
    for idx, fname in enumerate(output_names):
        r = idx // cols
        c = idx % cols
        x0, y0 = int(round(c * cw)), int(round(r * ch))
        x1, y1 = int(round((c + 1) * cw)), int(round((r + 1) * ch))
        cell = img.crop((x0, y0, x1, y1))
        rgba = flood_fill_remove_bg(cell, target_bg="white", tol=24, feather=0.7)
        out = trim_and_pad(rgba, pad=10, target_size=(icon_px, icon_px))
        out.save(os.path.join(ICONS_OUT, fname), optimize=True)
        count += 1
    print(f"Sliced {count} icons from {prefix}")
    return count


def process_splash_and_app_icon():
    splash_src = find_latest_artifact("splash_velvet_coffee")
    if splash_src:
        shutil.copy2(splash_src, os.path.join(RAW_OUT, "splash_velvet_coffee.jpg"))
        sp = Image.open(splash_src).convert("RGB")
        # Save sharp mobile-friendly 9:16 JPEG (1080px tall or full resolution)
        sp.thumbnail((1080, 1920), Image.Resampling.LANCZOS)
        sp.save(os.path.join(GUI_OUT, "splash_velvet_coffee.jpg"), quality=90, optimize=True)
        print(f"Saved splash hero -> splash_velvet_coffee.jpg ({sp.size})")

    icon_src = find_latest_artifact("icon_app_master")
    if icon_src:
        shutil.copy2(icon_src, os.path.join(RAW_OUT, "icon_app_master.jpg"))
        ic = Image.open(icon_src).convert("RGB")
        # Full 512x512 master Play Store icon (plus safe-padded adaptive foreground)
        ic_512 = ic.resize((512, 512), Image.Resampling.LANCZOS)
        ic_512.save(os.path.join(GUI_OUT, "app_icon_512.png"), optimize=True)

        # Create safe-padded 1024x1024 adaptive icon master by seamlessly extending warm hinoki edge
        # so Android circular/squircle mask never clips the brass portafilter handle!
        s = ic.size[0]
        pad_scale = 0.80
        inner = int(s * pad_scale)
        # Edge-extended soft hinoki wood backdrop
        bg_canvas = ic.resize((s, s), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(radius=32))
        resized_hero = ic.resize((inner, inner), Image.Resampling.LANCZOS)
        # Soft radial vignette mask on hero edges so seam blends invisibly into warm wood backdrop
        mask = Image.new("L", (inner, inner), 255)
        m_arr = np.ones((inner, inner), dtype=np.float32)
        fade = int(inner * 0.12)
        for k in range(fade):
            f = k / float(fade)
            m_arr[k, :] = np.minimum(m_arr[k, :], f)
            m_arr[inner - 1 - k, :] = np.minimum(m_arr[inner - 1 - k, :], f)
            m_arr[:, k] = np.minimum(m_arr[:, k], f)
            m_arr[:, inner - 1 - k] = np.minimum(m_arr[:, inner - 1 - k], f)
        mask = Image.fromarray((m_arr * 255).astype(np.uint8), mode="L")
        offset = (s - inner) // 2
        bg_canvas.paste(resized_hero, (offset, offset), mask)
        bg_canvas.resize((1024, 1024), Image.Resampling.LANCZOS).save(
            os.path.join(RAW_OUT, "icon_adaptive_master_1024.png"), optimize=True
        )
        bg_canvas.resize((512, 512), Image.Resampling.LANCZOS).save(
            os.path.join(GUI_OUT, "app_icon_adaptive_512.png"), optimize=True
        )
        print("Saved Adaptive App Icon masters (512px & 1024px)")


def main():
    process_gui_frames()
    process_gui_buttons_and_badges()
    process_splash_and_app_icon()

    total = 0
    total += slice_icon_grid("icons_grid_1_espresso", 4, 4, [f"drink_{i:02d}.png" for i in range(1, 17)])
    total += slice_icon_grid("icons_grid_2_tea_matcha", 4, 4, [f"drink_{i:02d}.png" for i in range(17, 33)])
    if find_latest_artifact("specialty_coffee_drink_icons_4x4"):
        total += slice_icon_grid("specialty_coffee_drink_icons_4x4", 4, 4, [f"drink_{i:02d}.png" for i in range(33, 49)])
    else:
        total += slice_icon_grid("icons_grid_3_coldbrew_sig", 4, 4, [f"drink_{i:02d}.png" for i in range(33, 49)])
    if find_latest_artifact("velvet_coffee_hud_icons_4x4"):
        total += slice_icon_grid("velvet_coffee_hud_icons_4x4", 4, 4, [f"gear_{i:02d}.png" for i in range(1, 17)])
    else:
        total += slice_icon_grid("icons_grid_4_gear_ingred", 4, 4, [f"gear_{i:02d}.png" for i in range(1, 17)])
    grid5_prefix = "velvet_coffee_3x3_spritesheet" if find_latest_artifact("velvet_coffee_3x3_spritesheet") else "icons_grid_5_extra_venues"
    total += slice_icon_grid(grid5_prefix, 3, 3, [
        "drink_49.png", "drink_50.png", "drink_51.png", "drink_52.png",
        "venue_01.png", "venue_02.png", "venue_03.png", "venue_04.png", "venue_05.png"
    ])
    print(f"=== TOTAL SLICED NANO BANANA ICONS: {total} ===")


if __name__ == "__main__":
    main()
