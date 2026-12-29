#!/usr/bin/env python3
"""Draws every UI button, icon, indicator and panel into assets/ui/** (PNG, transparent background, 2x resolution
so they stay sharp on phones). Original art, drawn with code: one consistent style (dark outline #543847, rounded
corners, two-tone bevel, FlappyFont labels). Hover / pressed / disabled / selected states are done in css/menu.css.
Run:  python3 tools/make_ui.py"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UI = os.path.join(ROOT, 'assets', 'ui')
FONT = os.path.join(ROOT, 'assets', 'fonts', 'flappy_bold.otf')
SS = 4
DARK = (84, 56, 71)
WHITE = '#FFFFFF'; GOLD = '#FFD23F'; ORANGE = '#F59A2B'; SKYB = '#8ED8F2'

def rgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def mix(c, t, k):
    c = rgb(c) if isinstance(c, str) else c
    return tuple(int(c[i] + (t[i] - c[i]) * k) for i in range(3))
def light(c, k=0.32): return mix(c, (255, 255, 255), k)
def dark(c, k=0.28): return mix(c, (0, 0, 0), k)

class Pen:
    """draws in a 0..100 box onto its own mask"""
    def __init__(s, size, color, erase=False, mask=None):
        s.n = size; s.k = size / 100.0; s.color = color
        s.mask = mask or Image.new('L', (size, size), 0); s.d = ImageDraw.Draw(s.mask); s.f = 0 if erase else 255
    def cut(s): return Pen(s.n, s.color, True, s.mask)
    def P(s, pts): return [(x * s.k, y * s.k) for x, y in pts]
    def poly(s, pts): s.d.polygon(s.P(pts), fill=s.f); return s
    def circ(s, cx, cy, r): s.d.ellipse([(cx - r) * s.k, (cy - r) * s.k, (cx + r) * s.k, (cy + r) * s.k], fill=s.f); return s
    def ell(s, cx, cy, rx, ry): s.d.ellipse([(cx - rx) * s.k, (cy - ry) * s.k, (cx + rx) * s.k, (cy + ry) * s.k], fill=s.f); return s
    def rect(s, x0, y0, x1, y1, r=0):
        s.d.rounded_rectangle([x0 * s.k, y0 * s.k, x1 * s.k, y1 * s.k], radius=r * s.k, fill=s.f); return s
    def line(s, pts, w):
        p = s.P(pts); s.d.line(p, fill=s.f, width=max(1, int(w * s.k)), joint='curve')
        for x, y in (p[0], p[-1]): s.d.ellipse([x - w * s.k / 2, y - w * s.k / 2, x + w * s.k / 2, y + w * s.k / 2], fill=s.f)
        return s
    def ring(s, cx, cy, r, w):
        s.d.ellipse([(cx - r) * s.k, (cy - r) * s.k, (cx + r) * s.k, (cy + r) * s.k], outline=s.f, width=max(1, int(w * s.k))); return s
    def arc(s, cx, cy, r, a0, a1, w):
        s.d.arc([(cx - r) * s.k, (cy - r) * s.k, (cx + r) * s.k, (cy + r) * s.k], a0, a1, fill=s.f, width=max(1, int(w * s.k))); return s

def arrow_head(p, cx, cy, r, a, size=15, ccw=False):
    x = cx + r * math.cos(math.radians(a)); y = cy + r * math.sin(math.radians(a))
    tx, ty = (math.sin(math.radians(a)), -math.cos(math.radians(a))) if ccw else (-math.sin(math.radians(a)), math.cos(math.radians(a)))
    nx, ny = -ty, tx
    p.poly([(x + tx * size, y + ty * size), (x + nx * size * 0.9, y + ny * size * 0.9), (x - nx * size * 0.9, y - ny * size * 0.9)])

def cloud(p, ox=0, oy=0, k=1.0):
    p.circ(36 * k + ox, 46 * k + oy, 15 * k); p.circ(54 * k + ox, 38 * k + oy, 19 * k); p.circ(70 * k + ox, 48 * k + oy, 14 * k)
    p.rect(24 * k + ox, 46 * k + oy, 80 * k + ox, 62 * k + oy, 8 * k)

def sun(L, cx, cy, r, rays=8, col=GOLD, inner=8, outer=14, w=7):
    p = L(col); p.circ(cx, cy, r)
    for i in range(rays):
        a = math.radians(i * 360 / rays); p.line([(cx + math.cos(a) * (r + inner), cy + math.sin(a) * (r + inner)), (cx + math.cos(a) * (r + outer), cy + math.sin(a) * (r + outer))], w)

def star_pts(cx, cy, R, r):
    return [(cx + (R if i % 2 == 0 else r) * math.cos(math.radians(-90 + i * 36)), cy + (R if i % 2 == 0 else r) * math.sin(math.radians(-90 + i * 36))) for i in range(10)]

def g_play(L, acc): L(WHITE).poly([(30, 16), (30, 84), (84, 50)])
def g_pause(L, acc): p = L(WHITE); p.rect(26, 18, 44, 82, 4); p.rect(56, 18, 74, 82, 4)
def g_back(L, acc): L(WHITE).poly([(60, 16), (20, 50), (60, 84), (60, 66), (82, 66), (82, 34), (60, 34)])
def g_next(L, acc): L(WHITE).poly([(40, 16), (80, 50), (40, 84), (40, 66), (18, 66), (18, 34), (40, 34)])
def g_home(L, acc):
    p = L(WHITE); p.poly([(50, 12), (10, 48), (22, 48), (22, 84), (78, 84), (78, 48), (90, 48)]); L(acc).rect(42, 58, 58, 84, 3)
def g_restart(L, acc, flip=False):
    p = L(WHITE); p.arc(50, 50, 27, 40, 330, 12); arrow_head(p, 50, 50, 27, 330, 17)
def g_retry(L, acc):
    p = L(WHITE); p.arc(50, 50, 27, 210, 500, 12); arrow_head(p, 50, 50, 27, 210, 17, True)
def g_exit(L, acc):
    p = L(WHITE); p.rect(14, 14, 50, 86, 4); L(acc).rect(22, 22, 42, 78, 2)
    L(WHITE).poly([(44, 42), (64, 42), (64, 28), (90, 50), (64, 72), (64, 58), (44, 58)])
def g_continue(L, acc):
    p = L(WHITE); p.poly([(18, 18), (46, 50), (18, 82), (18, 64), (30, 50), (18, 36)]); p.poly([(50, 18), (82, 50), (50, 82), (50, 64), (62, 50), (50, 36)])
def g_gear(L, acc):
    p = L(WHITE); p.circ(50, 50, 27)
    for i in range(8):
        a = math.radians(i * 45)
        c, s_ = math.cos(a), math.sin(a)
        pts = [(50 + c * 22 - s_ * 9, 50 + s_ * 22 + c * 9), (50 + c * 40 - s_ * 8, 50 + s_ * 40 + c * 8), (50 + c * 40 + s_ * 8, 50 + s_ * 40 - c * 8), (50 + c * 22 + s_ * 9, 50 + s_ * 22 - c * 9)]
        p.poly(pts)
    L(acc).circ(50, 50, 11)
def bird(L, acc, cx=50, cy=52, k=1.0):
    L('#FFD23F').ell(cx, cy, 33 * k, 26 * k)
    L(WHITE).ell(cx - 8 * k, cy + 4 * k, 15 * k, 10 * k)
    L('#F2762E').poly([(cx + 26 * k, cy - 2 * k), (cx + 46 * k, cy + 6 * k), (cx + 26 * k, cy + 14 * k)])
    L(WHITE).circ(cx + 14 * k, cy - 10 * k, 9 * k); L('#2B2B2B').circ(cx + 17 * k, cy - 10 * k, 4 * k)
def g_bird(L, acc): bird(L, acc)
def g_globe(L, acc):
    p = L(WHITE); p.ring(50, 50, 36, 9); p.ell(50, 50, 15, 36).cut().ell(50, 50, 8, 31)
    L(WHITE).rect(14, 46, 86, 54, 2)
    L(WHITE).line([(50, 14), (50, 86)], 6)
def g_bars(L, acc): p = L(WHITE); p.rect(14, 52, 34, 86, 3); p.rect(40, 32, 60, 86, 3); p.rect(66, 14, 86, 86, 3)
def g_trophy(L, acc):
    p = L(GOLD); p.poly([(28, 14), (72, 14), (68, 46), (58, 60), (42, 60), (32, 46)]); p.ring(24, 30, 11, 7); p.ring(76, 30, 11, 7)
    p.rect(45, 58, 55, 72); p.rect(30, 72, 70, 86, 4)
    L(WHITE).rect(36, 20, 42, 42, 2)
def g_replay(L, acc):
    p = L(WHITE); p.arc(50, 52, 33, 300, 210, 10)
    L(WHITE).poly([(8, 46), (34, 44), (22, 68)])
    L(WHITE).poly([(42, 36), (66, 52), (42, 68)])
def g_medal(L, acc):
    L('#E8503A').poly([(26, 6), (44, 6), (56, 40), (40, 46)]); L('#3A7BE8').poly([(74, 6), (56, 6), (44, 40), (60, 46)])
    p = L(GOLD); p.circ(50, 64, 26); L('#F2A818').ring(50, 64, 17, 6)
def g_lock(L, acc, open_=False):
    p = L(WHITE)
    if open_: p.arc(68, 40, 17, 180, 340, 11)
    else: p.arc(50, 40, 17, 180, 360, 11); p.rect(33, 38, 39, 50)
    if not open_: p.rect(61, 38, 67, 50)
    L(WHITE).rect(22, 46, 78, 88, 8); L(acc).circ(50, 64, 7); L(acc).rect(47, 64, 53, 78)
def g_unlock(L, acc): g_lock(L, acc, True)
def g_check(L, acc): L(WHITE).line([(20, 54), (42, 74), (80, 28)], 15)
def g_equip(L, acc):
    p = L(WHITE); p.poly([(40, 10), (60, 10), (60, 38), (76, 38), (50, 66), (24, 38), (40, 38)]); p.rect(18, 74, 82, 88, 4)
def g_select(L, acc): L(WHITE).ring(50, 50, 33, 10); L(WHITE).circ(50, 50, 11)
def g_close(L, acc): p = L(WHITE); p.line([(24, 24), (76, 76)], 15); p.line([(76, 24), (24, 76)], 15)
def g_day(L, acc): sun(L, 50, 50, 20)
def g_sunset(L, acc):
    p = L('#FFA73D'); p.circ(50, 66, 22); L(acc).rect(0, 66, 100, 100)
    for a in (-90, -45, -135, 0, 180): 
        r = math.radians(a); L('#FFA73D').line([(50 + math.cos(r) * 31, 66 + math.sin(r) * 31), (50 + math.cos(r) * 42, 66 + math.sin(r) * 42)], 7)
    L(WHITE).rect(10, 72, 90, 80, 3)
def g_sunrise(L, acc):
    g_sunset(L, acc); L(WHITE).poly([(50, 4), (62, 18), (38, 18)])
def g_night(L, acc):
    p = L(GOLD); p.circ(46, 52, 32); p.cut().circ(62, 40, 27)
    L(WHITE).poly([(74, 62), (77, 70), (86, 72), (77, 75), (74, 83), (71, 75), (62, 72), (71, 70)])
def drops(L, col='#7FD0FF'):
    p = L(col)
    for x in (34, 52, 70): p.line([(x, 70), (x - 7, 88)], 7)
def g_rain(L, acc): cloud(L(WHITE), 0, -10); drops(L)
def g_snow(L, acc):
    cloud(L(WHITE), 0, -12, 1.0); p = L('#CFEFFF')
    for x, y in ((34, 74), (52, 80), (70, 74), (43, 90), (61, 90)): p.circ(x, y, 5)
def g_storm(L, acc):
    cloud(L('#C9D2E3'), 0, -10); L(GOLD).poly([(56, 56), (36, 76), (50, 76), (44, 96), (72, 68), (56, 68), (64, 56)])
def g_cloudy(L, acc): cloud(L('#DCE3F0'), -8, -14, 0.9); cloud(L(WHITE), 8, 6, 0.9)
def g_cycle(L, acc):
    p = L(WHITE); p.arc(50, 50, 31, 200, 340, 11); arrow_head(p, 50, 50, 31, 340, 15); p.arc(50, 50, 31, 20, 160, 11); arrow_head(p, 50, 50, 31, 160, 15)
    L(GOLD).circ(50, 50, 12)
def g_clear(L, acc): sun(L, 50, 50, 17, 8, GOLD, 9, 17, 7)
def g_clock(L, acc): L(WHITE).ring(50, 50, 36, 10); p = L(WHITE); p.line([(50, 50), (50, 26)], 8); p.line([(50, 50), (68, 58)], 8)
def g_list(L, acc):
    p = L(WHITE)
    for y in (22, 46, 70): p.circ(20, y + 5, 6); p.rect(34, y, 86, y + 10, 4)
def g_chart(L, acc):
    p = L(WHITE); p.line([(14, 14), (14, 86), (88, 86)], 8); q = L(GOLD); q.line([(26, 70), (44, 46), (58, 58), (82, 24)], 9)
    for x, y in ((26, 70), (44, 46), (58, 58), (82, 24)): q.circ(x, y, 7)
def g_star(L, acc): L(GOLD).poly(star_pts(50, 54, 44, 19))
def g_reset(L, acc): g_retry(L, acc)
def g_resetcat(L, acc):
    p = L(WHITE); p.arc(40, 50, 25, 210, 500, 11); arrow_head(p, 40, 50, 25, 210, 15, True); 
    for y in (30, 50, 70): p.rect(72, y, 92, y + 8, 3)
def g_resetall(L, acc):
    p = L(WHITE); p.arc(50, 50, 29, 210, 500, 11); arrow_head(p, 50, 50, 29, 210, 15, True); L('#FFD23F').rect(45, 36, 55, 56, 3); L('#FFD23F').circ(50, 66, 6)
def g_save(L, acc):
    p = L(WHITE); p.rect(14, 14, 86, 86, 8); L(acc).rect(30, 14, 70, 40, 2); L(acc).rect(28, 58, 72, 86, 3)
    L(WHITE).rect(54, 18, 64, 36, 2)
def tray(L, acc, up):
    p = L(WHITE); p.rect(14, 74, 86, 88, 4)
    if up: p.poly([(50, 10), (76, 38), (58, 38), (58, 62), (42, 62), (42, 38), (24, 38)])
    else: p.poly([(42, 10), (58, 10), (58, 34), (76, 34), (50, 62), (24, 34), (42, 34)])
def g_import(L, acc): tray(L, acc, False)
def g_export(L, acc): tray(L, acc, True)
def g_search(L, acc): p = L(WHITE); p.ring(42, 42, 25, 11); p.line([(61, 61), (84, 84)], 14)
def g_expand(L, acc): L(WHITE).line([(20, 34), (50, 66), (80, 34)], 15)
def g_collapse(L, acc): L(WHITE).line([(20, 66), (50, 34), (80, 66)], 15)
def g_eye(L, acc): L(WHITE).ell(50, 50, 42, 26); L(acc).circ(50, 50, 17); L(WHITE).circ(50, 50, 8)
def g_gift(L, acc):
    p = L(WHITE); p.rect(16, 42, 84, 88, 5); p.rect(12, 30, 88, 48, 4)
    L('#E8503A').rect(44, 30, 56, 88); L('#E8503A').ring(36, 22, 10, 7); L('#E8503A').ring(64, 22, 10, 7)
def g_info(L, acc): L(WHITE).ring(50, 50, 38, 10); L(WHITE).circ(50, 30, 7); L(WHITE).rect(44, 42, 56, 74, 3)
def g_sound(L, acc):
    p = L(WHITE); p.poly([(14, 38), (32, 38), (54, 18), (54, 82), (32, 62), (14, 62)]); p.arc(52, 50, 20, -50, 50, 8); p.arc(52, 50, 33, -50, 50, 8)
def g_mute(L, acc):
    p = L(WHITE); p.poly([(10, 38), (28, 38), (50, 18), (50, 82), (28, 62), (10, 62)]); p.line([(62, 36), (88, 64)], 9); p.line([(88, 36), (62, 64)], 9)
def g_planet(L, acc):
    p = L(WHITE); p.ell(50, 50, 44, 15); p.cut().ell(50, 50, 37, 9); L('#FFD23F').circ(50, 50, 25); L('#F2A818').circ(42, 44, 6)
def g_skull(L, acc):
    p = L(WHITE); p.circ(50, 42, 30); p.rect(33, 58, 67, 84, 7); L(acc).circ(38, 44, 8); L(acc).circ(62, 44, 8); L(acc).poly([(50, 54), (45, 63), (55, 63)])
    L(acc).rect(42, 72, 45, 84); L(acc).rect(55, 72, 58, 84)
def g_ghost(L, acc):
    p = L(WHITE); p.circ(50, 42, 30); p.rect(20, 42, 80, 86); 
    for x in (31, 50, 69): p.cut().circ(x, 90, 9)
    L(acc).circ(38, 42, 7); L(acc).circ(62, 42, 7); L(acc).ell(50, 60, 6, 8)
def g_heart(L, acc):
    p = L('#FF5A6A'); p.circ(35, 38, 20); p.circ(65, 38, 20); p.poly([(16, 48), (84, 48), (50, 88)]); L('#FFB3BA').circ(30, 32, 6)
def g_stopwatch(L, acc):
    p = L(WHITE); p.ring(50, 56, 31, 10); p.rect(43, 10, 57, 22, 3); p.line([(50, 56), (50, 36)], 8); p.line([(72, 22), (80, 30)], 8)
def g_updown(L, acc):
    p = L(WHITE); p.poly([(30, 8), (54, 36), (39, 36), (39, 92), (21, 92), (21, 36), (6, 36)]); p.poly([(70, 92), (46, 64), (61, 64), (61, 8), (79, 8), (79, 64), (94, 64)])
def g_target(L, acc):
    p = L(WHITE); p.ring(50, 50, 38, 9); p.ring(50, 50, 21, 8); L('#E2524A').circ(50, 50, 9)
def g_crown(L, acc):
    p = L(GOLD); p.poly([(10, 74), (16, 26), (35, 50), (50, 20), (65, 50), (84, 26), (90, 74)]); p.rect(10, 72, 90, 88, 5)
    L('#E2524A').circ(50, 60, 6); L('#4FB5E8').circ(28, 62, 5); L('#4FB5E8').circ(72, 62, 5)
def g_follow(L, acc):
    L(WHITE).rect(10, 8, 34, 42, 3); L(WHITE).rect(10, 62, 34, 92, 3); L(WHITE).rect(66, 8, 90, 28, 3); L(WHITE).rect(66, 48, 90, 92, 3)
    L(acc).circ(50, 46, 11); L(WHITE).line([(40, 76), (60, 76)], 6)
def g_robot(L, acc):
    p = L(WHITE); p.rect(18, 30, 82, 78, 10); p.rect(46, 14, 54, 30); p.circ(50, 12, 6); p.rect(8, 44, 18, 64); p.rect(82, 44, 92, 64)
    L('#2b3a5c').circ(36, 52, 8); L('#2b3a5c').circ(64, 52, 8); L('#2b3a5c').rect(34, 66, 66, 72)
def g_musicoff(L, acc): g_music(L, acc); L('#E2524A').line([(12, 88), (88, 12)], 10)
def g_help(L, acc): p = L(WHITE); p.arc(50, 36, 19, 150, 400, 12); p.line([(50, 55), (50, 66)], 12); p.circ(50, 82, 7)
def g_share(L, acc): p = L(WHITE); p.line([(26, 50), (74, 26)], 8); p.line([(26, 50), (74, 74)], 8); p.circ(26, 50, 14); p.circ(74, 26, 14); p.circ(74, 74, 14)
def g_music(L, acc): p = L(WHITE); p.circ(32, 74, 13); p.circ(72, 66, 13); p.rect(40, 18, 50, 74); p.rect(80, 10, 90, 66); p.poly([(40, 18), (90, 8), (90, 28), (40, 38)])
def g_haptics(L, acc):
    p = L(WHITE); p.rect(34, 14, 66, 86, 8); L(acc).rect(40, 22, 60, 70, 2); p.arc(22, 50, 14, 130, 230, 7); p.arc(78, 50, 14, -50, 50, 7)
def g_weather(L, acc): sun(L, 36, 36, 13, 8, GOLD, 6, 12, 6); cloud(L(WHITE), 6, 10, 0.95)
def g_graphics(L, acc): p = L(WHITE); p.rect(12, 18, 88, 82, 8); L(acc).rect(20, 26, 80, 74, 3); L('#7BD389').poly([(20, 74), (42, 44), (58, 62), (66, 52), (80, 74)]); L(GOLD).circ(66, 36, 7)
def g_pad(L, acc):
    p = L(WHITE); p.rect(8, 28, 92, 74, 22); L(acc).rect(24, 46, 44, 54, 2); L(acc).rect(30, 40, 38, 60, 2); L(acc).circ(66, 44, 5); L(acc).circ(76, 54, 5)
def g_person(L, acc): p = L(WHITE); p.circ(50, 18, 10); p.line([(18, 38), (82, 38)], 10); p.line([(50, 40), (50, 62)], 12); p.line([(50, 60), (32, 90)], 10); p.line([(50, 60), (68, 90)], 10)
def g_monitor(L, acc): p = L(WHITE); p.rect(10, 16, 90, 70, 8); L(acc).rect(18, 24, 82, 62, 3); p.rect(42, 70, 58, 80); p.rect(28, 80, 72, 90, 4)
def g_speed(L, acc): p = L(WHITE); p.arc(50, 58, 36, 180, 360, 11); p.line([(50, 58), (70, 34)], 9); p.circ(50, 58, 8)
def g_coin(L, acc): p = L(GOLD); p.circ(50, 50, 38); L('#F2A818').ring(50, 50, 27, 6); L('#F2A818').rect(46, 32, 54, 68, 2)
def g_progress(L, acc): p = L(WHITE); p.rect(8, 36, 92, 64, 14); L(acc).rect(15, 43, 85, 57, 7); L(GOLD).rect(15, 43, 58, 57, 7)

GLYPHS = {k[2:]: v for k, v in list(globals().items()) if k.startswith('g_')}

def render_glyph(name, px, acc=DARK, color_override=None):
    n = px * SS
    layers = []
    def L(color):
        pen = Pen(n, color); layers.append(pen); return pen
    GLYPHS[name](L, acc)
    union = Image.new('L', (n, n), 0)
    for pen in layers:
        if pen.color == acc and isinstance(acc, tuple) and False: continue
        union = ImageChops.lighter(union, pen.mask)
    ks = max(3, int(n * 0.045)) | 1
    outline = union.filter(ImageFilter.MaxFilter(ks))
    out = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    sh = Image.new('RGBA', (n, n), DARK + (255,)); out.paste(sh, (0, int(n * 0.025)), outline)
    out.paste(Image.new('RGBA', (n, n), DARK + (255,)), (0, 0), outline)
    for pen in layers:
        col = pen.color
        c = rgb(col) if isinstance(col, str) else col
        out.paste(Image.new('RGBA', (n, n), c + (255,)), (0, 0), pen.mask)
    return out.resize((px, px), Image.LANCZOS)

_fonts = {}
def font(sz):
    if sz not in _fonts: _fonts[sz] = ImageFont.truetype(FONT, sz)
    return _fonts[sz]

def fit_text(draw, text, maxw, size):
    while size > 10 and max(draw.textlength(t, font=font(size)) for t in text.split('\n')) > maxw: size -= 1
    return size

def body(w, h, color, radius, border=6):
    W, H = w * SS, h * SS
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    b = border * SS; r = radius * SS
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=r, fill=DARK + (255,))
    inner = [b, b, W - 1 - b, H - 1 - b - int(H * 0.04)]
    d.rounded_rectangle([b, b, W - 1 - b, H - 1 - b], radius=max(2, r - b), fill=dark(color, 0.22) + (255,))
    d.rounded_rectangle(inner, radius=max(2, r - b), fill=tuple(color) + (255,))
    hl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); hd = ImageDraw.Draw(hl)
    hd.rounded_rectangle([b + 3 * SS, b + 3 * SS, W - 1 - b - 3 * SS, b + int(H * 0.30)], radius=max(2, r - b - 3 * SS), fill=light(color, 0.38) + (110,))
    im.alpha_composite(hl)
    return im

def downscale(im, w, h): return im.resize((w, h), Image.LANCZOS)

def make_button(kind, color, glyph, label=None, w=None, h=None):
    col = rgb(color)
    if kind == 'sq': w = h = 128; rad = 30
    elif kind == 'pill': w, h, rad = 360, 112, 30
    elif kind == 'tile': w, h, rad = 176, 168, 30
    elif kind == 'play': w, h, rad = 560, 168, 42
    im = body(w, h, col, rad)
    acc = dark(col, 0.28)
    d = ImageDraw.Draw(im)
    def put_glyph(px, cx, cy):
        g = render_glyph(glyph, px * 2, acc).resize((px * SS, px * SS), Image.LANCZOS)
        im.alpha_composite(g, (int(cx * SS - px * SS / 2), int(cy * SS - px * SS / 2)))
    def put_text(text, cx, cy, size, maxw):
        size = fit_text(d, text, maxw, size)
        f = font(size * SS)
        d.multiline_text((cx * SS, cy * SS), text, font=f, fill=(255, 255, 255, 255), anchor='mm', align='center',
                         stroke_width=max(2, int(size * 0.14 * SS)), stroke_fill=DARK + (255,), spacing=2 * SS)
    if kind == 'sq': put_glyph(76, w / 2, h / 2 - 2)
    elif kind == 'pill':
        put_glyph(68, 56, h / 2 - 3)
        put_text(label.upper(), 56 + 36 + (w - 56 - 36 - 22) / 2, h / 2 - 3, 40, w - 56 - 36 - 36)
    elif kind == 'tile':
        put_glyph(78, w / 2, 58)
        put_text(label.upper(), w / 2, 130, 26, w - 26)
    elif kind == 'play':
        put_glyph(96, 112, h / 2 - 4)
        put_text(label.upper(), 112 + 48 + (w - 112 - 48 - 30) / 2, h / 2 - 4, 76, w - 112 - 48 - 60)
    return downscale(im, w, h)

def make_badge(color, glyph, px=96):
    W = px * SS; im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse([0, 0, W - 1, W - 1], fill=DARK + (255,)); b = 6 * SS
    d.ellipse([b, b, W - 1 - b, W - 1 - b], fill=dark(color, .22) + (255,))
    d.ellipse([b, b, W - 1 - b, W - 1 - b - 4 * SS], fill=rgb(color) + (255,))
    g = render_glyph(glyph, 56 * 2, dark(color, .28)).resize((56 * SS, 56 * SS), Image.LANCZOS)
    im.alpha_composite(g, ((W - 56 * SS) // 2, (W - 56 * SS) // 2 - SS))
    return downscale(im, px, px)

def make_banner():
    w, h = 640, 120; W, H = w * SS, h * SS
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, W - 1, H - 1], radius=36 * SS, fill=DARK + (255,))
    c = rgb('#FC7858'); b = 6 * SS
    d.rounded_rectangle([b, b, W - 1 - b, H - 1 - b], radius=30 * SS, fill=dark(c, .22) + (255,))
    d.rounded_rectangle([b, b, W - 1 - b, H - 1 - b - 6 * SS], radius=30 * SS, fill=c + (255,))
    hl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(hl).rounded_rectangle([b + 4 * SS, b + 4 * SS, W - 1 - b - 4 * SS, 50 * SS], radius=22 * SS, fill=light(c, .4) + (110,))
    im.alpha_composite(hl)
    return downscale(im, w, h)

def save(im, sub, name):
    p = os.path.join(UI, sub); os.makedirs(p, exist_ok=True)
    im.save(os.path.join(p, name), optimize=True)

GREEN, BLUE, ORNG, RED, PURP, YEL, TEAL, SLATE, SKY, PINK, GRAYC = '#5DBE3A', '#3F9BE0', '#EE8A3A', '#E2524A', '#8B6BD6', '#E9A82E', '#2FB8A4', '#5E6E90', '#4FB5E8', '#E56FA2', '#8892A6'
BUTTONS = [
 # (folder, file, kind, color, glyph, label)
 ('navigation', 'play_button', 'play', GREEN, 'play', 'Play'),
 ('navigation', 'collection_button', 'tile', PURP, 'bird', 'Birds'),
 ('navigation', 'environment_button', 'tile', SKY, 'globe', 'Sky'),
 ('navigation', 'worlds_button', 'tile', TEAL, 'planet', 'Worlds'),
 ('navigation', 'statistics_button', 'tile', YEL, 'bars', 'Stats'),
 ('navigation', 'achievements_button', 'tile', ORNG, 'trophy', 'Medals'),
('navigation', 'replays_button', 'tile', BLUE, 'replay', 'Replays'),
 ('navigation', 'settings_button', 'tile', SLATE, 'gear', 'Settings'),
 ('navigation', 'home_button', 'sq', TEAL, 'home', None),
 ('navigation', 'back_button', 'sq', ORNG, 'back', None),
 ('navigation', 'music_button', 'sq', PURP, 'music', None),
 ('navigation', 'music_off_button', 'sq', GRAYC, 'musicoff', None),
 ('navigation', 'help_button', 'sq', BLUE, 'help', None),
 ('navigation', 'bot_button', 'sq', TEAL, 'robot', None),
 ('navigation', 'followbot_button', 'sq', GREEN, 'follow', None),
 ('gameplay', 'bot_pause_button', 'pill', TEAL, 'robot', 'Bot'),
 ('gameplay', 'bot_stop_button', 'pill', RED, 'robot', 'Stop bot'),
 ('gameplay', 'share_button', 'sq', GREEN, 'share', None),
 ('settings', 'install_button', 'pill', GREEN, 'import', 'Install'),
 ('navigation', 'settings_shortcut_button', 'sq', SLATE, 'gear', None),
 ('navigation', 'sound_button', 'sq', TEAL, 'sound', None),
 ('navigation', 'sound_off_button', 'sq', GRAYC, 'mute', None),
 ('gameplay', 'stats_shortcut_button', 'pill', YEL, 'bars', 'Stats'),
 ('gameplay', 'pause_button', 'sq', SLATE, 'pause', None),
 ('gameplay', 'resume_button', 'pill', GREEN, 'play', 'Resume'),
 ('gameplay', 'restart_button', 'pill', ORNG, 'restart', 'Restart'),
 ('gameplay', 'exit_to_menu_button', 'pill', RED, 'exit', 'Menu'),
 ('gameplay', 'continue_button', 'pill', GREEN, 'continue', 'Continue'),
 ('gameplay', 'retry_button', 'pill', ORNG, 'retry', 'Retry'),
 ('collection', 'select_bird_button', 'pill', BLUE, 'select', 'Select'),
 ('collection', 'equip_button', 'pill', GREEN, 'equip', 'Equip'),
 ('collection', 'equipped_button', 'pill', TEAL, 'check', 'Equipped'),
 ('collection', 'locked_button', 'pill', GRAYC, 'lock', 'Locked'),
 ('collection', 'unlock_button', 'pill', YEL, 'unlock', 'Unlock'),
 ('collection', 'previous_bird_button', 'sq', PURP, 'back', None),
 ('collection', 'next_bird_button', 'sq', PURP, 'next', None),
 ('collection', 'close_preview_button', 'sq', RED, 'close', None),
 ('environment', 'day_button', 'tile', SKY, 'day', 'Day'),
 ('environment', 'sunset_button', 'tile', ORNG, 'sunset', 'Sunset'),
 ('environment', 'night_button', 'tile', '#4A4FA8', 'night', 'Night'),
 ('environment', 'sunrise_button', 'tile', PINK, 'sunrise', 'Sunrise'),
 ('environment', 'rain_button', 'tile', BLUE, 'rain', 'Rain'),
 ('environment', 'snow_button', 'tile', '#5FB7D6', 'snow', 'Snow'),
 ('environment', 'storm_button', 'tile', '#5A5F86', 'storm', 'Storm'),
 ('environment', 'cloudy_button', 'tile', GRAYC, 'cloudy', 'Cloudy'),
 ('environment', 'cycle_button', 'tile', TEAL, 'cycle', 'Cycle'),
 ('environment', 'clear_button', 'tile', YEL, 'clear', 'Clear'),
 ('environment', 'select_environment_button', 'pill', BLUE, 'select', 'Select'),
 ('environment', 'apply_environment_button', 'pill', GREEN, 'check', 'Apply'),
 ('worlds', 'classic_world_button', 'tile', BLUE, 'bird', 'Classic'),
 ('worlds', 'hard_world_button', 'tile', RED, 'skull', 'Hard'),
 ('worlds', 'nightmare_world_button', 'tile', '#4A4FA8', 'ghost', 'Nightmare'),
 ('worlds', 'survival_world_button', 'tile', PINK, 'heart', 'Survival'),
 ('worlds', 'timeattack_world_button', 'tile', YEL, 'stopwatch', 'Time'),
 ('worlds', 'reverse_world_button', 'tile', PURP, 'updown', 'Reverse'),
 ('worlds', 'precision_world_button', 'tile', TEAL, 'target', 'Precision'),
 ('worlds', 'boss_world_button', 'tile', ORNG, 'crown', 'Boss'),
 ('worlds', 'zen_world_button', 'tile', ORNG, 'sunset', 'Sunset'),
 ('worlds', 'ice_world_button', 'tile', BLUE, 'snow', 'Frozen'),
 ('worlds', 'speed_world_button', 'tile', RED, 'speed', 'Speed'),
 ('worlds', 'float_world_button', 'tile', TEAL, 'cloudy', 'Float'),
 ('worlds', 'daily_world_button', 'tile', YEL, 'day', 'Daily'),
 ('worlds', 'sea_world_button', 'tile', BLUE, 'planet', 'Deep Sea'),
 ('worlds', 'wind_world_button', 'tile', PURP, 'speed', 'Wind'),
 ('gameplay', 'ability_button', 'sq', ORNG, 'star', None),
 ('gameplay', 'ghost_on_button', 'pill', PURP, 'ghost', 'Ghost on'),
 ('gameplay', 'ghost_off_button', 'pill', RED, 'ghost', 'Ghost off'),
 ('gameplay', 'card_button', 'sq', TEAL, 'save', None),
 ('worlds', 'select_world_button', 'pill', BLUE, 'select', 'Select'),
 ('worlds', 'selected_world_button', 'pill', TEAL, 'check', 'Selected'),
 ('statistics', 'game_history_button', 'pill', BLUE, 'list', 'History'),
 ('statistics', 'score_history_button', 'pill', PURP, 'chart', 'Graphs'),
 ('statistics', 'personal_records_button', 'pill', YEL, 'star', 'Records'),
 ('statistics', 'reset_statistics_button', 'pill', RED, 'reset', 'Reset'),
 ('statistics', 'previous_page_button', 'sq', BLUE, 'back', None),
 ('statistics', 'next_page_button', 'sq', BLUE, 'next', None),
 ('settings', 'reset_setting_button', 'pill', ORNG, 'reset', 'Reset'),
 ('settings', 'reset_category_button', 'pill', ORNG, 'resetcat', 'Category'),
 ('settings', 'reset_all_button', 'pill', RED, 'resetall', 'Reset all'),
 ('settings', 'save_settings_button', 'pill', GREEN, 'save', 'Save'),
 ('settings', 'import_settings_button', 'pill', BLUE, 'import', 'Import'),
 ('settings', 'export_settings_button', 'pill', PURP, 'export', 'Export'),
 ('settings', 'search_button', 'sq', SLATE, 'search', None),
 ('settings', 'close_button', 'sq', RED, 'close', None),
 ('settings', 'expand_button', 'sq', SLATE, 'expand', None),
 ('settings', 'collapse_button', 'sq', SLATE, 'collapse', None),
 ('achievements', 'view_achievement_button', 'pill', BLUE, 'eye', 'View'),
 ('achievements', 'claim_reward_button', 'pill', GREEN, 'gift', 'Claim'),
 ('achievements', 'achievement_details_button', 'pill', SLATE, 'info', 'Details'),
]
ICONS = ['sound', 'music', 'haptics', 'weather', 'graphics', 'controls:pad', 'gameplay:bird', 'accessibility:person', 'display:monitor',
         'performance:speed', 'trophy', 'medal', 'record:star', 'clock', 'score:coin', 'progress']

def main():
    n = 0
    for folder, name, kind, color, glyph, label in BUTTONS:
        save(make_button(kind, color, glyph, label), 'buttons/' + folder, name + '.png'); n += 1
    for spec in ICONS:
        name, _, g = spec.partition(':'); g = g or name
        save(render_glyph(g, 128), 'icons', name + '_icon.png'); n += 1
    save(make_badge(GRAYC, 'lock'), 'buttons/achievements', 'locked_achievement_button.png')
    save(make_badge(GOLD, 'check'), 'buttons/achievements', 'unlocked_achievement_button.png')
    save(make_badge(GRAYC, 'lock'), 'indicators', 'locked_badge.png')
    save(make_badge('#E9A82E', 'medal'), 'indicators', 'unlocked_badge.png')
    save(make_badge(GREEN, 'check'), 'indicators', 'equipped_badge.png')
    save(make_badge(RED, 'star'), 'indicators', 'record_badge.png')
    save(make_banner(), 'panels', 'title_banner.png')
    print('wrote', n + 7, 'images')

if __name__ == '__main__':
    main()
