"""Monta o site em inglês (/) e português (/pt/) a partir de _fonte/. Uso: python3 _fonte/montar.py
No texto, [[inglês||português]]; {{l:pagina}} vira o link da página; {{> parte}} inclui _fonte/parte.html.
As duas primeiras linhas de cada página são o título e a descrição."""
import re
from pathlib import Path

F = Path(__file__).parent
RAIZ = F.parent
LUGAR = dict(inicio=('', ''), mast1=('mast-1/', 'mast-1/'), pilotmast=('pilotmast/', 'pilotmast/'),
             empresa=('company/', 'empresa/'))


def url(pag, i):
    return ('/', '/pt/')[i] + LUGAR[pag][i]


def montar(pag, i):
    titulo, desc, corpo = (F / 'paginas' / f'{pag}.html').read_text().split('\n', 2)
    h = (F / 'base.html').read_text().replace('{{corpo}}', corpo).replace('{{titulo}}', titulo).replace('{{desc}}', desc)
    h = re.sub(r'\{\{> (\w+)\}\}', lambda m: (F / f'{m[1]}.html').read_text(), h)
    h = re.sub(r'\[\[(.*?)\|\|(.*?)\]\]', lambda m: m[i + 1], h, flags=re.S)
    h = h.replace('{{lang}}', ('en', 'pt-BR')[i]).replace('{{aqui}}', url(pag, i))
    h = h.replace('{{en}}', url(pag, 0)).replace('{{pt}}', url(pag, 1)).replace('{{outra}}', url(pag, 1 - i))
    h = re.sub(r'<a href="\{\{l:(\w+)\}\}" nav', lambda m: f'<a href="{url(m[1], i)}"' + (' aria-current="page"' if m[1] == pag else ''), h)
    h = re.sub(r'\{\{l:(\w+)\}\}', lambda m: url(m[1], i), h)
    sobra = re.findall(r'\{\{.*?\}\}|\[\[|\|\||open ?tars', h, flags=re.I)
    assert not sobra, (pag, sobra)
    sai = RAIZ / url(pag, i).lstrip('/') / 'index.html'
    sai.parent.mkdir(parents=True, exist_ok=True)
    sai.write_text(h)


for p in LUGAR:
    for i in (0, 1):
        montar(p, i)
(RAIZ / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + ''.join(f'<url><loc>https://mastllm.com{u}</loc></url>\n' for u in
              [url(p, i) for p in LUGAR for i in (0, 1)] + ['/pilotmast/play/', '/pt/pilotmast/jogar/']) + '</urlset>\n')
print(2 * len(LUGAR), 'páginas montadas')
