#!/usr/bin/env python3
"""
Pure-Python Sample Papagayo Lip-Sync PNG Generator (Zero External Dependencies)
Generates 10 transparent RGBA viseme PNGs (AI, E, O, U, WQ, FV, L, MBP, etc, rest)
plus base head & blink overlay layers for Lip Sync Studio v2.2.

Output directory: public/assets/sample-mouths/
Usage: python3 generate_sample_mouths.py [output_dir]
"""

import json
import math
import os
import struct
import sys
import zlib


def write_png_rgba(path: str, width: int, height: int, rgba: bytes) -> None:
    """Write raw RGBA8 bytes to a valid PNG file using stdlib zlib/struct."""
    def chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)  # Filter type 0 (None)
        raw_rows.extend(rgba[y * stride:(y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=6)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge0 == edge1:
        return 0.0 if x < edge0 else 1.0
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def sdf_ellipse(x: float, y: float, cx: float, cy: float, rx: float, ry: float) -> float:
    nx = (x - cx) / max(rx, 1e-4)
    ny = (y - cy) / max(ry, 1e-4)
    k0 = math.hypot(nx, ny)
    if k0 < 1e-6:
        return -min(rx, ry)
    k1 = math.hypot(nx / max(rx, 1e-4), ny / max(ry, 1e-4))
    return k0 * (k0 - 1.0) / max(k1, 1e-6)


def sdf_rounded_box(x: float, y: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    qx = abs(x - cx) - hw + r
    qy = abs(y - cy) - hh + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def blend_over(dst, sr, sg, sb, sa):
    """Porter-Duff source-over alpha blend on [r, g, b, a] floats in 0..1."""
    if sa <= 0.0:
        return dst
    da = dst[3]
    out_a = sa + da * (1.0 - sa)
    if out_a <= 1e-6:
        return [0.0, 0.0, 0.0, 0.0]
    inv = 1.0 / out_a
    dst[0] = (sr * sa + dst[0] * da * (1.0 - sa)) * inv
    dst[1] = (sg * sa + dst[1] * da * (1.0 - sa)) * inv
    dst[2] = (sb * sa + dst[2] * da * (1.0 - sa)) * inv
    dst[3] = out_a
    return dst


def cov(dist: float, aa: float = 1.4) -> float:
    """Convert signed distance to smooth anti-aliased alpha coverage."""
    return clamp(0.5 - dist / aa)


def hex_rgb(h: str):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def render_mouth_png(path: str, viseme: str, size: int = 256) -> None:
    """Render a crisp, stylized 2D animation mouth PNG with transparent background."""
    cx, cy = size * 0.5, size * 0.5
    s = size / 256.0
    buf = bytearray(size * size * 4)

    outline = hex_rgb("#241518")
    cavity_dark = hex_rgb("#4a1521")
    cavity_deep = hex_rgb("#2c0b12")
    lip_upper = hex_rgb("#c86b68")
    lip_lower = hex_rgb("#da847d")
    lip_hi = hex_rgb("#f0b5ad")
    tooth_top = hex_rgb("#f9f6ee")
    tooth_bot = hex_rgb("#e7e1d5")
    tongue_col = hex_rgb("#d95d68")
    tongue_hi = hex_rgb("#ec838c")
    crease_col = hex_rgb("#7a3234")

    for py in range(size):
        for px in range(size):
            x = px + 0.5
            y = py + 0.5
            d = [0.0, 0.0, 0.0, 0.0]

            # Subtle mouth geometry per Preston Blair / Papagayo viseme
            if viseme == "rest":
                # Relaxed gentle closed smile curve
                dx = (x - cx) / (58.0 * s)
                curve_y = cy + 6.0 * s * (dx * dx - 0.35)
                dist_line = abs(y - curve_y) - 2.6 * s
                if abs(dx) > 1.0:
                    dist_line = max(dist_line, (abs(dx) - 1.0) * 58.0 * s)
                # Soft lower lip fullness under closed line
                lip_d = sdf_ellipse(x, y, cx, cy + 12.0 * s, 38.0 * s, 8.5 * s)
                blend_over(d, lip_lower[0], lip_lower[1], lip_lower[2], cov(lip_d, 2.2) * 0.42)
                # Upper lip hint
                ul_d = sdf_ellipse(x, y, cx, cy - 5.0 * s, 42.0 * s, 7.0 * s)
                blend_over(d, lip_upper[0], lip_upper[1], lip_upper[2], cov(ul_d, 2.2) * 0.32)
                # Mouth line
                blend_over(d, outline[0], outline[1], outline[2], cov(dist_line, 1.5))
                # Dimples
                for side in (-1, 1):
                    cd = sdf_ellipse(x, y, cx + side * 59.0 * s, cy + 3.0 * s, 4.0 * s, 6.0 * s)
                    blend_over(d, crease_col[0], crease_col[1], crease_col[2], cov(cd, 1.8) * 0.35)

            elif viseme == "MBP":
                # Firmly pressed lips (bilabial stop)
                dx = (x - cx) / (56.0 * s)
                curve_y = cy + 1.5 * s * (dx * dx)
                dist_lip_band = sdf_rounded_box(x, y, cx, cy + 0.5 * s, 54.0 * s, 11.0 * s, 10.0 * s)
                dist_upper = sdf_rounded_box(x, y, cx, cy - 5.5 * s, 50.0 * s, 7.5 * s, 7.0 * s)
                dist_lower = sdf_rounded_box(x, y, cx, cy + 6.5 * s, 46.0 * s, 8.5 * s, 8.0 * s)
                blend_over(d, lip_upper[0], lip_upper[1], lip_upper[2], cov(dist_upper, 1.6))
                blend_over(d, lip_lower[0], lip_lower[1], lip_lower[2], cov(dist_lower, 1.6))
                # Highlight on lower lip
                hi_d = sdf_ellipse(x, y, cx, cy + 8.5 * s, 26.0 * s, 3.0 * s)
                blend_over(d, lip_hi[0], lip_hi[1], lip_hi[2], cov(hi_d, 2.0) * 0.65)
                # Firm pressed crease
                dist_line = abs(y - curve_y) - 2.8 * s
                if abs(dx) > 1.0:
                    dist_line = max(dist_line, (abs(dx) - 1.0) * 56.0 * s)
                blend_over(d, outline[0], outline[1], outline[2], cov(dist_line, 1.3))
                # Outer subtle outline
                ring = abs(dist_lip_band) - 1.6 * s
                blend_over(d, outline[0], outline[1], outline[2], cov(ring, 1.5) * 0.55)
                # Corner pressure marks
                for side in (-1, 1):
                    cm = sdf_ellipse(x, y, cx + side * 56.0 * s, cy + 1.0 * s, 3.5 * s, 9.0 * s)
                    blend_over(d, crease_col[0], crease_col[1], crease_col[2], cov(cm, 1.6) * 0.6)

            else:
                # Open / semi-open shapes with inner cavity, teeth, tongue & lips
                show_top_teeth = False
                show_bot_teeth = False
                top_teeth_h = 14.0 * s
                bot_teeth_h = 10.0 * s
                tongue_cfg = None  # (tx, ty, rx, ry)
                lip_pad = 9.0 * s
                upper_lip_arch = 0.0

                if viseme == "AI":
                    cav = sdf_ellipse(x, y, cx, cy + 6.0 * s, 54.0 * s, 46.0 * s)
                    # Flatten top slightly for smile arch
                    top_cut = (cy - 34.0 * s) - y + 0.004 * (x - cx) ** 2
                    cav = max(cav, top_cut)
                    show_top_teeth = True
                    top_teeth_h = 16.0 * s
                    show_bot_teeth = True
                    bot_teeth_h = 8.0 * s
                    tongue_cfg = (cx, cy + 38.0 * s, 38.0 * s, 26.0 * s)
                    lip_pad = 10.5 * s
                elif viseme == "E":
                    cav = sdf_rounded_box(x, y, cx, cy + 1.0 * s, 64.0 * s, 20.0 * s, 16.0 * s)
                    show_top_teeth = True
                    top_teeth_h = 13.0 * s
                    show_bot_teeth = True
                    bot_teeth_h = 10.0 * s
                    tongue_cfg = (cx, cy + 16.0 * s, 44.0 * s, 14.0 * s)
                    lip_pad = 8.5 * s
                elif viseme == "O":
                    cav = sdf_ellipse(x, y, cx, cy + 3.0 * s, 34.0 * s, 40.0 * s)
                    show_top_teeth = True
                    top_teeth_h = 11.0 * s
                    tongue_cfg = (cx, cy + 30.0 * s, 22.0 * s, 18.0 * s)
                    lip_pad = 11.0 * s
                elif viseme == "U":
                    cav = sdf_ellipse(x, y, cx, cy + 2.0 * s, 20.0 * s, 24.0 * s)
                    tongue_cfg = (cx, cy + 20.0 * s, 14.0 * s, 10.0 * s)
                    lip_pad = 11.5 * s
                elif viseme == "WQ":
                    cav = sdf_ellipse(x, y, cx, cy + 2.0 * s, 13.5 * s, 15.0 * s)
                    lip_pad = 13.0 * s
                elif viseme == "FV":
                    cav = sdf_rounded_box(x, y, cx, cy - 3.0 * s, 50.0 * s, 14.0 * s, 11.0 * s)
                    show_top_teeth = True
                    top_teeth_h = 20.0 * s
                    lip_pad = 10.0 * s
                elif viseme == "L":
                    cav = sdf_rounded_box(x, y, cx, cy + 2.0 * s, 52.0 * s, 27.0 * s, 22.0 * s)
                    show_top_teeth = True
                    top_teeth_h = 13.0 * s
                    tongue_cfg = (cx, cy + 6.0 * s, 25.0 * s, 26.0 * s)
                    lip_pad = 9.0 * s
                else:  # "etc"
                    cav = sdf_rounded_box(x, y, cx, cy + 1.0 * s, 52.0 * s, 15.0 * s, 12.0 * s)
                    show_top_teeth = True
                    top_teeth_h = 13.0 * s
                    show_bot_teeth = True
                    bot_teeth_h = 9.0 * s
                    lip_pad = 8.5 * s

                # Outer lip silhouette
                outer_d = cav - lip_pad
                lip_cov = cov(outer_d, 1.8)
                if lip_cov > 0.0:
                    # Slight vertical shading between upper and lower lip
                    v_mix = smoothstep(cy - 10.0 * s, cy + 16.0 * s, y)
                    lr = lip_upper[0] * (1.0 - v_mix) + lip_lower[0] * v_mix
                    lg = lip_upper[1] * (1.0 - v_mix) + lip_lower[1] * v_mix
                    lb = lip_upper[2] * (1.0 - v_mix) + lip_lower[2] * v_mix
                    blend_over(d, lr, lg, lb, lip_cov)
                    # Specular highlight on lower lip
                    hi_y = cy + (26.0 if viseme in ("AI", "O", "L") else 15.0) * s
                    hi_w = 18.0 * s if viseme in ("U", "WQ") else 28.0 * s
                    hi_d = sdf_ellipse(x, y, cx, hi_y, hi_w, 4.0 * s)
                    blend_over(d, lip_hi[0], lip_hi[1], lip_hi[2], cov(hi_d, 2.0) * 0.52 * lip_cov)

                # Inner mouth cavity clipped cleanly
                cav_cov = cov(cav, 1.5)
                if cav_cov > 0.0:
                    depth = smoothstep(cy - 20.0 * s, cy + 28.0 * s, y)
                    cr = cavity_deep[0] * (1.0 - depth) + cavity_dark[0] * depth
                    cg = cavity_deep[1] * (1.0 - depth) + cavity_dark[1] * depth
                    cb = cavity_deep[2] * (1.0 - depth) + cavity_dark[2] * depth
                    blend_over(d, cr, cg, cb, cav_cov)

                    # Tongue inside cavity
                    if tongue_cfg is not None:
                        tx, ty, trx, try_ = tongue_cfg
                        td = sdf_ellipse(x, y, tx, ty, trx, try_)
                        t_cov = cov(td, 1.6) * cav_cov
                        if t_cov > 0.0:
                            blend_over(d, tongue_col[0], tongue_col[1], tongue_col[2], t_cov)
                            # Tongue sheen
                            th_d = sdf_ellipse(x, y, tx, ty - try_ * 0.35, trx * 0.55, try_ * 0.32)
                            blend_over(d, tongue_hi[0], tongue_hi[1], tongue_hi[2], cov(th_d, 2.0) * t_cov * 0.55)
                            # Raised tongue groove for L
                            if viseme == "L":
                                groove = abs(x - cx) - 1.6 * s
                                if y < ty - 4.0 * s or y > ty + 18.0 * s:
                                    groove = 10.0
                                blend_over(d, cavity_dark[0], cavity_dark[1], cavity_dark[2], cov(groove, 1.4) * t_cov * 0.45)

                    # Lower teeth (flush at bottom curve, drawn before tongue overlay? Keep crisp below tongue lip)
                    if show_bot_teeth:
                        by = cy + (34.0 if viseme == "AI" else 17.0) * s
                        bw = 38.0 * s if viseme == "AI" else 48.0 * s
                        bh = 6.5 * s if viseme == "AI" else bot_teeth_h * 0.6
                        bt_d = sdf_rounded_box(x, y, cx, by + bh * 0.4, bw, bh, 3.5 * s)
                        bt_cov = cov(bt_d, 1.3) * cav_cov
                        blend_over(d, tooth_bot[0], tooth_bot[1], tooth_bot[2], bt_cov)

                    # Upper teeth
                    if show_top_teeth:
                        ty_top = cy - (34.0 if viseme == "AI" else (30.0 if viseme == "O" else (22.0 if viseme == "L" else 16.0))) * s
                        tw = 24.0 * s if viseme == "O" else (42.0 * s if viseme == "FV" else 52.0 * s)
                        tt_d = sdf_rounded_box(x, y, cx, ty_top + top_teeth_h * 0.5, tw, top_teeth_h * 0.6, 4.0 * s)
                        tt_cov = cov(tt_d, 1.3) * cav_cov
                        blend_over(d, tooth_top[0], tooth_top[1], tooth_top[2], tt_cov)
                        # Subtle tooth edge line
                        if viseme == "FV":
                            for tx_div in (-21, -7, 7, 21):
                                sep = abs(x - (cx + tx_div * s)) - 0.9 * s
                                blend_over(d, crease_col[0], crease_col[1], crease_col[2], cov(sep, 1.0) * tt_cov * 0.35)

                    # Special tucked lower lip bite on FV
                    if viseme == "FV":
                        bite_d = sdf_rounded_box(x, y, cx, cy + 12.0 * s, 44.0 * s, 9.0 * s, 8.0 * s)
                        blend_over(d, lip_lower[0], lip_lower[1], lip_lower[2], cov(bite_d, 1.5))

                # Inner & outer crisp ink outlines
                inner_ring = abs(cav) - 1.9 * s
                blend_over(d, outline[0], outline[1], outline[2], cov(inner_ring, 1.4))
                outer_ring = abs(outer_d) - 1.6 * s
                blend_over(d, outline[0], outline[1], outline[2], cov(outer_ring, 1.5) * 0.72)

                # Cheek creases on tight pucker (WQ / U)
                if viseme in ("WQ", "U"):
                    for side in (-1, 1):
                        px_c = cx + side * (29.0 if viseme == "WQ" else 34.0) * s
                        pd = sdf_ellipse(x, y, px_c, cy + 2.0 * s, 2.5 * s, 10.0 * s)
                        blend_over(d, crease_col[0], crease_col[1], crease_col[2], cov(pd, 1.5) * 0.5)

            idx = (py * size + px) * 4
            buf[idx] = int(round(clamp(d[0]) * 255))
            buf[idx + 1] = int(round(clamp(d[1]) * 255))
            buf[idx + 2] = int(round(clamp(d[2]) * 255))
            buf[idx + 3] = int(round(clamp(d[3]) * 255))

    write_png_rgba(path, size, size, bytes(buf))


def render_head_png(path: str, skin_hex: str, hair_hex: str, shirt_hex: str, size: int = 384) -> None:
    """Render a stylized flat-shaded 2D cartoon head base layer (without mouth)."""
    cx, cy = size * 0.5, size * 0.46
    s = size / 384.0
    buf = bytearray(size * size * 4)

    skin = hex_rgb(skin_hex)
    skin_shade = (skin[0] * 0.88, skin[1] * 0.84, skin[2] * 0.82)
    cheek = hex_rgb("#e07c74")
    hair = hex_rgb(hair_hex)
    hair_hi = (clamp(hair[0] * 1.25), clamp(hair[1] * 1.22), clamp(hair[2] * 1.18))
    shirt = hex_rgb(shirt_hex)
    outline = hex_rgb("#1c1d24")
    eye_white = hex_rgb("#f7f6f2")
    iris = hex_rgb("#2c3a4c")

    for py in range(size):
        for px in range(size):
            x, y = px + 0.5, py + 0.5
            d = [0.0, 0.0, 0.0, 0.0]

            # Shoulders / collar
            sh_d = sdf_ellipse(x, y, cx, size * 0.96, 130.0 * s, 72.0 * s)
            blend_over(d, shirt[0], shirt[1], shirt[2], cov(sh_d, 1.8))
            blend_over(d, outline[0], outline[1], outline[2], cov(abs(sh_d) - 2.2 * s, 1.5) * 0.7)

            # Neck
            nk_d = sdf_rounded_box(x, y, cx, size * 0.81, 30.0 * s, 36.0 * s, 10.0 * s)
            blend_over(d, skin_shade[0], skin_shade[1], skin_shade[2], cov(nk_d, 1.8))
            blend_over(d, outline[0], outline[1], outline[2], cov(abs(nk_d) - 2.0 * s, 1.5) * 0.65)

            # Ears
            for side in (-1, 1):
                ed = sdf_ellipse(x, y, cx + side * 112.0 * s, cy + 8.0 * s, 22.0 * s, 30.0 * s)
                blend_over(d, skin_shade[0], skin_shade[1], skin_shade[2], cov(ed, 1.8))
                blend_over(d, outline[0], outline[1], outline[2], cov(abs(ed) - 2.0 * s, 1.5) * 0.7)

            # Back hair volume
            bh_d = sdf_ellipse(x, y, cx, cy - 28.0 * s, 126.0 * s, 118.0 * s)
            blend_over(d, hair[0], hair[1], hair[2], cov(bh_d, 2.0))

            # Face oval
            face_d = sdf_ellipse(x, y, cx, cy + 12.0 * s, 108.0 * s, 124.0 * s)
            f_cov = cov(face_d, 1.8)
            if f_cov > 0.0:
                blend_over(d, skin[0], skin[1], skin[2], f_cov)
                # Warm cheek blush
                for side in (-1, 1):
                    cd = sdf_ellipse(x, y, cx + side * 58.0 * s, cy + 28.0 * s, 22.0 * s, 13.0 * s)
                    blend_over(d, cheek[0], cheek[1], cheek[2], cov(cd, 4.0) * 0.22 * f_cov)
                # Subtle jaw shadow
                jaw = smoothstep(cy + 78.0 * s, cy + 132.0 * s, y)
                blend_over(d, skin_shade[0], skin_shade[1], skin_shade[2], jaw * 0.22 * f_cov)

            blend_over(d, outline[0], outline[1], outline[2], cov(abs(face_d) - 2.4 * s, 1.5) * 0.75)

            # Nose (soft shaded bridge + tip)
            nd = sdf_ellipse(x, y, cx, cy + 18.0 * s, 11.0 * s, 15.0 * s)
            blend_over(d, skin_shade[0], skin_shade[1], skin_shade[2], cov(nd, 2.2) * 0.65)
            nline = sdf_ellipse(x, y, cx, cy + 24.0 * s, 11.0 * s, 6.0 * s)
            if y > cy + 23.0 * s:
                blend_over(d, outline[0], outline[1], outline[2], cov(abs(nline) - 1.5 * s, 1.4) * 0.45)

            # Open eyes
            for side in (-1, 1):
                ex = cx + side * 42.0 * s
                ey = cy - 16.0 * s
                ew_d = sdf_ellipse(x, y, ex, ey, 19.0 * s, 15.0 * s)
                blend_over(d, eye_white[0], eye_white[1], eye_white[2], cov(ew_d, 1.4))
                ir_d = sdf_ellipse(x, y, ex + side * 1.0 * s, ey + 1.0 * s, 9.5 * s, 10.5 * s)
                blend_over(d, iris[0], iris[1], iris[2], cov(ir_d, 1.3) * cov(ew_d, 1.4))
                pu_d = sdf_ellipse(x, y, ex + side * 1.0 * s, ey + 1.0 * s, 4.8 * s, 5.2 * s)
                blend_over(d, 0.05, 0.05, 0.07, cov(pu_d, 1.2) * cov(ew_d, 1.4))
                gl_d = sdf_ellipse(x, y, ex - 3.0 * s, ey - 3.5 * s, 3.0 * s, 3.0 * s)
                blend_over(d, 1.0, 1.0, 1.0, cov(gl_d, 1.1) * cov(ew_d, 1.4))
                blend_over(d, outline[0], outline[1], outline[2], cov(abs(ew_d) - 1.8 * s, 1.3) * 0.8)
                # Eyebrows
                by = ey - 28.0 * s - 2.0 * s * math.cos((x - ex) / (24.0 * s))
                bd = abs(y - by) - 3.4 * s
                if abs(x - ex) > 22.0 * s:
                    bd = max(bd, abs(x - ex) - 22.0 * s)
                blend_over(d, hair[0], hair[1], hair[2], cov(bd, 1.6))

            # Hair fringe / cap
            fringe_d = sdf_ellipse(x, y, cx - 10.0 * s, cy - 118.0 * s, 114.0 * s, 54.0 * s)
            fringe2_d = sdf_ellipse(x, y, cx + 62.0 * s, cy - 98.0 * s, 56.0 * s, 38.0 * s)
            h_d = min(fringe_d, fringe2_d)
            h_cov = cov(h_d, 1.8)
            if h_cov > 0.0:
                blend_over(d, hair[0], hair[1], hair[2], h_cov)
                hh = sdf_ellipse(x, y, cx - 22.0 * s, cy - 132.0 * s, 54.0 * s, 14.0 * s)
                blend_over(d, hair_hi[0], hair_hi[1], hair_hi[2], cov(hh, 3.0) * 0.55 * h_cov)
            blend_over(d, outline[0], outline[1], outline[2], cov(abs(h_d) - 2.2 * s, 1.5) * 0.65)

            idx = (py * size + px) * 4
            buf[idx] = int(round(clamp(d[0]) * 255))
            buf[idx + 1] = int(round(clamp(d[1]) * 255))
            buf[idx + 2] = int(round(clamp(d[2]) * 255))
            buf[idx + 3] = int(round(clamp(d[3]) * 255))

    write_png_rgba(path, size, size, bytes(buf))


def render_blink_png(path: str, skin_hex: str, size: int = 384) -> None:
    """Render transparent closed-eyelid blink overlay matching render_head_png."""
    cx, cy = size * 0.5, size * 0.46
    s = size / 384.0
    buf = bytearray(size * size * 4)
    skin = hex_rgb(skin_hex)
    outline = hex_rgb("#1c1d24")

    for py in range(size):
        for px in range(size):
            x, y = px + 0.5, py + 0.5
            d = [0.0, 0.0, 0.0, 0.0]
            for side in (-1, 1):
                ex = cx + side * 42.0 * s
                ey = cy - 16.0 * s
                lid = sdf_ellipse(x, y, ex, ey, 22.0 * s, 18.0 * s)
                blend_over(d, skin[0], skin[1], skin[2], cov(lid, 1.5))
                curve_y = ey + 3.0 * s + 4.0 * s * (1.0 - ((x - ex) / (19.0 * s)) ** 2)
                lash = abs(y - curve_y) - 2.3 * s
                if abs(x - ex) > 19.0 * s:
                    lash = max(lash, abs(x - ex) - 19.0 * s)
                blend_over(d, outline[0], outline[1], outline[2], cov(lash, 1.3))
            idx = (py * size + px) * 4
            buf[idx] = int(round(clamp(d[0]) * 255))
            buf[idx + 1] = int(round(clamp(d[1]) * 255))
            buf[idx + 2] = int(round(clamp(d[2]) * 255))
            buf[idx + 3] = int(round(clamp(d[3]) * 255))

    write_png_rgba(path, size, size, bytes(buf))


def main() -> None:
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join("public", "assets", "sample-mouths")
    os.makedirs(out_dir, exist_ok=True)
    visemes = ["AI", "E", "O", "U", "WQ", "FV", "L", "MBP", "etc", "rest"]
    for v in visemes:
        target = os.path.join(out_dir, f"{v}.png")
        render_mouth_png(target, v, size=256)
        print(f"Generated {target}")

    render_head_png(os.path.join(out_dir, "head_alex.png"), "#e8be9e", "#2f241f", "#34526b", size=384)
    render_blink_png(os.path.join(out_dir, "blink_alex.png"), "#e8be9e", size=384)
    render_head_png(os.path.join(out_dir, "head_maya.png"), "#c58d68", "#1f191a", "#7f3f39", size=384)
    render_blink_png(os.path.join(out_dir, "blink_maya.png"), "#c58d68", size=384)

    manifest = {
        "name": "Sample Papagayo Lip-Sync Pack",
        "version": "1.0",
        "visemeSize": 256,
        "headSize": 384,
        "visemes": {v: f"{v}.png" for v in visemes},
        "characters": {
            "alex": {"head": "head_alex.png", "blink": "blink_alex.png"},
            "maya": {"head": "head_maya.png", "blink": "blink_maya.png"}
        }
    }
    manifest_path = os.path.join(out_dir, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"Generated {manifest_path}")


if __name__ == "__main__":
    main()
