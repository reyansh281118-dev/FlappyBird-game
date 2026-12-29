#!/usr/bin/env python3
"""Draws the two seamless weather textures (assets/images/weather_rain.png, weather_snow.png). The game scrolls them
instead of simulating thousands of particles. Run tools/build_assets.py afterwards."""
import os, random
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'images')
N, SS = 256, 4
random.seed(7)

def wrap(draw_fn, img_big, x, y, r):
    for ox in (-N * SS, 0, N * SS):
        for oy in (-N * SS, 0, N * SS):
            draw_fn(x + ox, y + oy)

def rain():
    big = Image.new('RGBA', (N * SS, N * SS), (0, 0, 0, 0)); d = ImageDraw.Draw(big)
    for _ in range(95):
        x, y = random.randrange(N * SS), random.randrange(N * SS); L = random.randint(14, 34) * SS; a = random.randint(110, 200)
        def f(px, py, L=L, a=a): d.line([(px, py), (px + 0.12 * L, py - L)], fill=(206, 226, 255, a), width=int(1.6 * SS))
        wrap(f, big, x, y, L)
    return big.resize((N, N), Image.LANCZOS)

def snow():
    big = Image.new('RGBA', (N * SS, N * SS), (0, 0, 0, 0)); d = ImageDraw.Draw(big)
    for i in range(70):
        x, y = random.randrange(N * SS), random.randrange(N * SS); r = random.choice([1.2, 1.6, 2.0, 2.6, 3.4]) * SS
        def f(px, py, r=r): d.ellipse([px - r, py - r, px + r, py + r], fill=(255, 255, 255, random.randint(190, 255)))
        wrap(f, big, x, y, r)
    soft = big.filter(ImageFilter.GaussianBlur(SS * 0.7))
    return soft.resize((N, N), Image.LANCZOS)

rain().save(os.path.join(OUT, 'weather_rain.png'), optimize=True)
snow().save(os.path.join(OUT, 'weather_snow.png'), optimize=True)
print('ok')
