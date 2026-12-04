"""Składa index.html z src/index.src.html + style.css + app.js (bez bundlera – jeden plik JS, zero zależności)."""
import pathlib, re, datetime
r = pathlib.Path(__file__).resolve().parent
ver = (r/'VERSION').read_text().strip()
rules = re.search(r"RULES_VERSION\s*=\s*'([^']+)'", (r/'api/rules.mjs').read_text(encoding='utf-8')).group(1)
build = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
html = (r/'src/index.src.html').read_text(encoding='utf-8')
html = html.replace('/*CSS*/', (r/'src/style.css').read_text(encoding='utf-8')) \
           .replace('/*VER*/', ver).replace('/*RULES*/', rules).replace('/*BUILD*/', build) \
           .replace('/*JS*/', (r/'src/app.js').read_text(encoding='utf-8').replace('</script', '<\\/script'))
(r/'index.html').write_text(html, encoding='utf-8')
print('OK 08_LegalSite_Audit index.html', len(html)//1024, 'KB')
