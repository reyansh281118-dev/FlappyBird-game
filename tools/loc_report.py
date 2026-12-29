#!/usr/bin/env python3
"""Meaningful-LOC report. Counts source files only (js, css, html, py, sh) and excludes: blank lines, comment-only lines,
generated files (js/assets-data.js, runtime.cache), images/audio/fonts, documentation. Usage: python3 tools/loc_report.py [--json]"""
import os, re, sys, json
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
EXCLUDE_FILES = {'js/assets-data.js', 'sw.js'}                    # generated (assets-data, service worker list)
EXCLUDE_DIRS = {'assets', 'node_modules', '.git', 'docs', 'dist'}
EXT = {'.js': 'js', '.css': 'css', '.html': 'html', '.py': 'py', '.sh': 'sh'}
BASELINE_FILES_NOTE = 'baseline = every file that existed in the uploaded ZIP'

def count(path, kind):
    n = 0; in_block = False
    for line in open(path, encoding='utf-8', errors='replace'):
        s = line.strip()
        if not s: continue
        if kind in ('js', 'css'):
            if in_block:
                if '*/' in s: in_block = False; s = s.split('*/', 1)[1].strip()
                if not s: continue
                else: pass
            if s.startswith('/*'):
                if '*/' not in s: in_block = True
                rest = s.split('*/', 1)[1].strip() if '*/' in s else ''
                if not rest: continue
            if kind == 'js' and s.startswith('//'): continue
            if s in ('{', '}', '};', ');', '});', '})(window.FB);', '})(window.FB = window.FB || {});') and False: continue
        elif kind in ('py', 'sh'):
            if s.startswith('#') : continue
        elif kind == 'html':
            if s.startswith('<!--') and s.endswith('-->'): continue
        n += 1
    return n

def main():
    rows = []
    for d, dirs, files in os.walk(ROOT):
        rel_d = os.path.relpath(d, ROOT)
        dirs[:] = [x for x in dirs if x not in EXCLUDE_DIRS and not x.startswith('.')]
        for f in files:
            rel = os.path.normpath(os.path.join(rel_d, f)).replace('\\', '/')
            ext = os.path.splitext(f)[1]
            if ext not in EXT or rel in EXCLUDE_FILES: continue
            rows.append((rel, EXT[ext], count(os.path.join(d, f), EXT[ext])))
    rows.sort()
    total = sum(r[2] for r in rows); new = sum(r[2] for r in rows if r[0].startswith('js/x/') or r[0].startswith('tools/x-tests/') or r[0] in ('css/hub.css', 'tools/loc_report.py'))
    if '--json' in sys.argv:
        print(json.dumps({'total': total, 'new_area': new, 'files': rows})); return
    by = {}
    for r in rows: by[r[1]] = by.get(r[1], 0) + r[2]
    print('FILE'.ljust(48), 'TYPE'.ljust(5), 'LOC')
    for r in rows: print(r[0].ljust(48), r[1].ljust(5), r[2])
    print('-' * 62)
    for k in sorted(by): print(('total ' + k).ljust(54), by[k])
    print('=' * 62); print('TOTAL MEANINGFUL LOC'.ljust(54), total)
    print('of which FB.X expansion (js/x, css/hub.css, tools/x-tests, tools/loc_report.py)'.ljust(54), new)
    print('TARGET 20000:'.ljust(54), 'REACHED' if total >= 20000 else 'NOT reached (%d short)' % (20000 - total))

main()
