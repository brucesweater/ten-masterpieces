#!/usr/bin/env python3
"""Assemble src/ + img/ into one self-contained page.
index.html  = full document, opens by double-click.
publish.html = body-only copy for publishing as an Artifact."""
import base64, json, pathlib

root = pathlib.Path(__file__).resolve().parent
src = root / 'src'
order = ['data.js', 'shaders.js', 'engine.js', 'audio.js', 'film.js', 'app.js']

imgs = {}
for p in sorted((root / 'img').glob('*.jpg')):
    imgs[p.name] = 'data:image/jpeg;base64,' + base64.b64encode(p.read_bytes()).decode('ascii')

page = (src / 'page.html').read_text(encoding='utf-8')
page = page.replace('{{CSS}}', (src / 'style.css').read_text(encoding='utf-8'))
page = page.replace('{{IMG}}', 'window.TEN_IMG = ' + json.dumps(imgs) + ';')
page = page.replace('{{JS}}', '\n'.join((src / f).read_text(encoding='utf-8') for f in order))

(root / 'publish.html').write_text(page, encoding='utf-8')
full = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        '<style>body{margin:0}[hidden]{display:none!important}</style>\n</head>\n<body>\n' + page + '\n</body>\n</html>\n')
(root / 'index.html').write_text(full, encoding='utf-8')
print('index.html %.2f MB' % (len(full.encode('utf-8')) / 1e6))
