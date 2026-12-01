"""Składa index.html z src/index.src.html + style.css + app.js (bez bundlera – jeden plik JS, zero zależności)."""
import pathlib, re
r = pathlib.Path(__file__).resolve().parent
ver = (r/'VERSION').read_text().strip()
html = (r/'src/index.src.html').read_text(encoding='utf-8')
html = html.replace('/*CSS*/', (r/'src/style.css').read_text(encoding='utf-8')) \
           .replace('/*VER*/', ver) \
           .replace('/*JS*/', (r/'src/app.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
(r/'index.html').write_text(html, encoding='utf-8')
print('OK 08_LegalSite_Audit index.html', len(html)//1024, 'KB')
