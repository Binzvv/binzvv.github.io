#!/usr/bin/env python3
"""Build one self-contained, downloadable BLANKO® website file.

Inlines everything index.html loads from elsewhere:
  - field-notes.html (the original Field Notes, embedded byte-for-byte)
  - assets/field-notes-folded.webp (the folded paper artefact)
  - assets/inter-latin.woff2 (Inter 400/500, replacing the Google Fonts link)

Usage:  python3 build-standalone.py        ->  blanko-standalone.html
"""
import base64
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / 'blanko-standalone.html'


def b64(path):
    return base64.b64encode((HERE / path).read_bytes()).decode('ascii')


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise SystemExit(f'build: expected exactly one occurrence of {old[:60]!r}')
    return text.replace(old, new)


html = (HERE / 'index.html').read_text(encoding='utf-8')

# 1. Font: the same Inter file Google Fonts serves, embedded.
html = replace_once(html, '''<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap" rel="stylesheet">''',
    '<style>@font-face{font-family:"Inter";font-style:normal;font-weight:400 500;font-display:swap;'
    f'src:url(data:font/woff2;base64,{b64("assets/inter-latin.woff2")}) format("woff2")}}</style>')

# 2. Artefact image.
html = replace_once(html, 'src="assets/field-notes-folded.webp"',
                    f'src="data:image/webp;base64,{b64("assets/field-notes-folded.webp")}"')

# 3. Field Notes, embedded as data (base64 keeps its own </script> tags inert).
html = replace_once(html, '\n<script>\n/* =========================================================\n   A — BEHAVIOURAL CONFIGURATION',
    f'\n<script type="application/octet-stream" id="field-notes-doc">{b64("field-notes.html")}</script>'
    '\n<script>\n/* =========================================================\n   A — BEHAVIOURAL CONFIGURATION')

for ref in ('assets/', 'field-notes.html\'', 'fonts.googleapis', 'fonts.gstatic'):
    rest = html.replace("frame.src = 'field-notes.html'", '')
    if ref in rest:
        raise SystemExit(f'build: external reference left: {ref}')

OUT.write_text(html, encoding='utf-8')
print(f'{OUT.name}: {OUT.stat().st_size:,} bytes')
