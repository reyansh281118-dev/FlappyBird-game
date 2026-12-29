#!/usr/bin/env python3
"""Draws the extra bird species (assets/images/<name>bird-{upflap,midflap,downflap}.png), 34x24 like the originals.
Pixel art on a 15x10 grid + 1px outline, scaled 2x. Run tools/build_assets.py afterwards."""
import os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "images")
OUTLINE = (84, 56, 71, 255)
def C(h): h = h.lstrip('#'); return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
W_, H_ = 15, 10

class Canvas:
    def __init__(s): s.p = {}
    def put(s, x, y, c):
        if 0 <= x < W_ and 0 <= y < H_: s.p[(x, y)] = C(c) if isinstance(c, str) else c
    def rect(s, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): s.put(x, y, c)
    def blob(s, cx, cy, rx, ry, c, where=None):
        for y in range(H_):
            for x in range(W_):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0 and (where is None or where(x, y)): s.put(x, y, c)

def body(c, col, belly=None, size=1.0):
    c.blob(6.5, 5, 6.7 * size, 4.6 * size, col)
    if belly: c.blob(6.5, 5, 6.7 * size, 4.6 * size, belly, lambda x, y: y >= 7 and x >= 3)

def eye(c, x=10, y=3, big=False, col='#ffffff', pupil='#000000'):
    if big:
        c.rect(x - 1, y - 1, x + 1, y + 1, col); c.put(x, y, pupil)
    else:
        c.rect(x, y - 1, x + 1, y, col); c.put(x + 1, y, pupil)

def wing(c, frame, col, tip=None, shape=0):
    dy = {0: -3, 1: 0, 2: 1}[frame]
    cells = [(3, 5), (4, 5), (5, 5), (6, 5), (3, 6), (4, 6), (5, 6), (6, 6), (4, 7), (5, 7)]
    if shape == 1: cells += [(2, 6), (2, 7), (3, 7)]
    for x, y in cells:
        c.put(x, y + dy, col)
    if tip: c.put(3, 6 + dy, tip); c.put(2, 6 + dy, tip)

def dove(f):
    c = Canvas(); c.rect(0, 5, 2, 6, '#e8e8f0'); c.put(0, 4, '#e8e8f0'); body(c, '#f6f6fb', '#dcdce8')
    c.rect(12, 5, 13, 5, '#f4a8a0'); c.put(14, 5, '#f4a8a0'); c.put(12, 6, '#f4a8a0'); c.put(13, 6, '#d98880'); eye(c); wing(c, f, '#c3c7dc', '#aab0cc'); return c
def duck(f):
    c = Canvas(); c.rect(0, 4, 1, 5, '#6b5230'); body(c, '#9a7b4f', '#d7c9a8')
    c.blob(10, 3, 3.2, 3.0, '#1f8a4c'); c.rect(8, 6, 12, 6, '#ffffff')
    c.rect(12, 4, 14, 4, '#ffc02e'); c.rect(12, 5, 14, 5, '#f09a1c'); c.put(14, 4, '#f09a1c'); eye(c, 9, 2); wing(c, f, '#6f5a3a', '#4d3e28'); return c
def owl(f):
    c = Canvas(); c.rect(0, 5, 2, 6, '#6e4a2b'); body(c, '#8a5f3a', '#d9c3a0')
    c.put(7, 0, '#6e4a2b'); c.put(8, 0, '#6e4a2b'); c.put(11, 0, '#6e4a2b'); c.put(12, 0, '#6e4a2b'); c.rect(7, 1, 12, 1, '#6e4a2b')
    c.blob(9.5, 3.5, 3.6, 2.6, '#f1e3c4')
    eye(c, 8, 3, True, '#ffd23f'); eye(c, 11, 3, True, '#ffd23f')
    c.put(10, 5, '#f09a1c'); c.put(10, 6, '#f09a1c'); c.put(11, 5, '#f09a1c'); wing(c, f, '#5e3d22', '#3d2614'); return c
def penguin(f):
    c = Canvas(); body(c, '#2b2f3a', '#f4f4f4', 0.97)
    c.blob(7.5, 6.5, 4.6, 3.6, '#f4f4f4', lambda x, y: x >= 4 and y >= 4)
    c.rect(12, 5, 14, 5, '#ff9e2c'); c.rect(12, 6, 13, 6, '#e07a10'); eye(c, 10, 3); c.rect(5, 9, 6, 9, '#ff9e2c'); c.rect(9, 9, 10, 9, '#ff9e2c')
    wing(c, f, '#1b1e27', '#1b1e27'); return c
def eagle(f):
    c = Canvas(); c.rect(0, 4, 2, 6, '#f4f4f4'); body(c, '#6b4423', '#8a5a2e')
    c.blob(10, 3, 3.3, 3.1, '#f6f2e8'); c.rect(12, 5, 14, 5, '#ffc02e'); c.rect(12, 6, 14, 6, '#ffc02e'); c.put(14, 7, '#e0a010'); c.put(13, 7, '#e0a010')
    eye(c, 10, 3, False, '#ffe38a'); c.rect(9, 1, 11, 1, '#6b4423'); wing(c, f, '#4a2e15', '#2e1b0b', 1); return c
def humming(f):
    c = Canvas(); c.rect(0, 5, 2, 5, '#1f7a4a'); body(c, '#2fb36b', '#bfe8c8', 0.92)
    c.blob(10, 3, 2.8, 2.6, '#1f7a4a'); c.rect(9, 5, 11, 5, '#e63946')
    c.rect(12, 4, 14, 4, '#3a3a3a'); eye(c, 10, 3, False); wing(c, f, '#9be8c4', '#6fcf9d', 1); return c
def parrot(f):
    c = Canvas(); c.rect(0, 4, 3, 6, '#2f6fe0'); c.rect(0, 5, 1, 5, '#ffd23f'); body(c, '#e63b2e', '#ef6a54')
    c.blob(10, 3, 3, 2.8, '#e63b2e'); c.rect(8, 3, 10, 4, '#f6f2e8'); eye(c, 9, 3, False)
    c.rect(11, 3, 13, 5, '#f4efe0'); c.put(14, 4, '#f4efe0'); c.put(14, 5, '#bdb7a0'); c.put(13, 6, '#bdb7a0'); c.put(12, 6, '#bdb7a0')
    wing(c, f, '#2f6fe0', '#ffd23f', 1); return c
def crow(f):
    c = Canvas(); c.rect(0, 4, 2, 6, '#1f1b2e'); body(c, '#2a2540', '#3a3458')
    c.rect(4, 3, 6, 3, '#4b4570'); c.rect(12, 4, 14, 5, '#8a8f98'); c.put(14, 5, '#6a6f78'); eye(c, 10, 3, False, '#e8e8ff'); wing(c, f, '#171428', '#0c0a18', 1); return c
def toucan(f):
    c = Canvas(); c.rect(0, 5, 2, 6, '#17171c'); body(c, '#1c1c22', '#1c1c22')
    c.blob(9.5, 5.5, 3, 3, '#f6f2e8', lambda x, y: x >= 8 and y <= 6)
    c.rect(11, 3, 14, 6, '#ffa31a'); c.rect(11, 3, 14, 3, '#ffd23f'); c.rect(13, 4, 14, 6, '#ff7a1a'); c.rect(14, 3, 14, 4, '#e63946'); c.put(14, 5, '#e63946')
    eye(c, 9, 2, False); c.rect(4, 8, 6, 8, '#e63946'); wing(c, f, '#0e0e12', '#0e0e12', 1); return c
def phoenix(f):
    c = Canvas(); c.rect(0, 3, 3, 7, '#ff5a1f'); c.rect(0, 5, 2, 5, '#ffd23f'); c.put(0, 3, '#ffd23f'); c.put(0, 7, '#ffd23f')
    body(c, '#ff4d2e', '#ffb02e'); c.put(8, 0, '#ffd23f'); c.put(9, 0, '#ff9a2e'); c.put(10, 0, '#ffd23f'); c.rect(8, 1, 10, 1, '#ff7a2e')
    c.rect(12, 5, 14, 5, '#ffd23f'); c.rect(12, 6, 13, 6, '#e0a010'); eye(c, 10, 3, False, '#fff3b0'); wing(c, f, '#ffd23f', '#ff9a2e', 1); return c

def flamingo(f):
    c = Canvas(); c.rect(0, 4, 2, 6, '#ff9ec0'); body(c, '#ff7aa8', '#ffb3cc')
    c.blob(10, 3, 2.9, 2.8, '#ff9ec0'); c.rect(12, 4, 14, 4, '#2b2b2b'); c.rect(12, 3, 13, 3, '#ffd23f'); eye(c, 10, 3, False)
    c.rect(5, 9, 5, 9, '#ff5a8a'); c.rect(8, 9, 8, 9, '#ff5a8a'); wing(c, f, '#ff4f87', '#c93a6a', 1); return c
def bat(f):
    c = Canvas(); c.rect(0, 5, 2, 6, '#241a3a'); body(c, '#3a2a55', '#4a3a6a', 0.95)
    c.put(8, 0, '#241a3a'); c.put(10, 0, '#241a3a'); c.rect(8, 1, 10, 1, '#3a2a55'); c.rect(12, 4, 13, 4, '#241a3a')
    eye(c, 10, 3, False, '#ff4d4d', '#ffffff'); c.put(11, 5, '#ffffff'); wing(c, f, '#241a3a', '#7a5ab5', 1); return c
SPECIES = [('dove', dove), ('duck', duck), ('owl', owl), ('penguin', penguin), ('eagle', eagle),
           ('hummingbird', humming), ('parrot', parrot), ('crow', crow), ('toucan', toucan), ('phoenix', phoenix), ('flamingo', flamingo), ('bat', bat)]
FRAMES = ['upflap', 'midflap', 'downflap']

def render(c):
    full = {(x + 1, y + 1): col for (x, y), col in c.p.items()}
    img = Image.new('RGBA', (17, 12), (0, 0, 0, 0))
    for (x, y), col in full.items(): img.putpixel((x, y), col)
    for y in range(12):
        for x in range(17):
            if (x, y) in full: continue
            if any((x + dx, y + dy) in full for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))): img.putpixel((x, y), OUTLINE)
    return img.resize((34, 24), Image.NEAREST)

if __name__ == '__main__':
    sheet = Image.new('RGBA', (len(SPECIES) * 40, 3 * 30 + 6), (99, 210, 224, 255))
    for i, (name, fn) in enumerate(SPECIES):
        for j, fr in enumerate(FRAMES):
            im = render(fn(j)); im.save(os.path.join(OUT, '%sbird-%s.png' % (name, fr)))
            sheet.alpha_composite(im, (i * 40 + 3, j * 30 + 3))
    sheet.resize((sheet.width * 3, sheet.height * 3), Image.NEAREST).save(os.path.join(os.environ.get('SHEET', '/tmp'), 'species_sheet.png'))
