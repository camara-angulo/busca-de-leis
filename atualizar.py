#!/usr/bin/env python3
"""Atualiza a busca de leis com os dados públicos do SAPL da Câmara de Ângulo.

Roda toda noite no GitHub (.github/workflows/atualizar.yml). Só lê o SAPL.
Se algo vier incompleto, para sem gravar nada, e a busca continua com os dados anteriores.
"""
import datetime, html, json, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = os.environ.get('SAPL', 'https://sapl.angulo.pr.leg.br')
# Tipos incluídos: 1 Lei, 2 Lei Complementar, 3 Decreto Legislativo, 4 Resolução, 5 Portaria,
# 6 Lei Orgânica, 7 Emenda à Lei Orgânica.
TIPOS = {1, 2, 3, 4, 5, 6, 7}
# Normas que não entram, pelo id no SAPL (ex.: portaria com informação de saúde de servidor).
FORA = {1258}
VINCULOS = {1: 'A', 2: 'R', 4: 'R', 3: 'P'}  # altera, revoga, revoga por consolidação, revoga em parte
AQUI = os.path.dirname(os.path.abspath(__file__))


def ler(caminho):
    for t in range(5):
        try:
            r = urllib.request.Request(BASE + caminho, headers={
                'User-Agent': 'busca-de-leis (Camara Municipal de Angulo)', 'Accept': 'application/json'})
            with urllib.request.urlopen(r, timeout=60) as f:
                return json.load(f)
        except Exception as e:
            erro = e
            time.sleep(3 * (t + 1))
    raise RuntimeError(f'SAPL não respondeu em {caminho}: {erro}')


def lista(caminho):
    """Lê todas as páginas. A ordem do SAPL pode mudar entre páginas: repete até completar."""
    achados, total = {}, 0
    for _ in range(4):
        p = 1
        while True:
            d = ler(f"{caminho}{'&' if '?' in caminho else '?'}page_size=100&page={p}")
            for x in d['results']:
                achados[x['id']] = x
            total = d['pagination']['total_entries']
            if p >= d['pagination']['total_pages']:
                break
            p += 1
        if len(achados) >= total:
            return list(achados.values())
    raise RuntimeError(f'Leitura incompleta de {caminho}: {len(achados)} de {total}')


def pk(v):
    return v['id'] if isinstance(v, dict) else v


def limpo(h):
    h = re.sub(r'(?i)</(p|td|tr|li|div|th)>|<br\s*/?>', ' ', h or '')
    h = re.sub(r'(?is)<(script|style)\b.*?</\1>|<!--.*?-->', ' ', h)
    h = html.unescape(re.sub(r'<[a-zA-Z/!][^>]*>', '', h))
    return re.sub(r'\s+', ' ', h).strip()


def sem_documentos(t):
    """Omite CPF e RG."""
    t = re.sub(r'(?i)(\bC\.?P\.?F\b[^\d\[]{0,25})\d[\d.,\-/ ]{7,}\d', r'\1[CPF omitido]', t)
    t = re.sub(r'((?:\bR\.?\s?G\b|\b[Ii]dentidade\b|\bIDENTIDADE\b)[^\d\[]{0,30})\d[\d.,\- ]{3,}\d(-?[xX]\b)?',
               r'\1[omitido]', t)
    t = re.sub(r'\b\d{3}\.\d{3}\.\d{3}[ \-/.]{1,3}\d{2}\b(?!/)', '[CPF omitido]', t)
    if re.search(r'(?i)\bDOC[. ]*IDENT', t):  # listas de concurso com o número do documento em coluna
        t = re.sub(r'\b\d{1,2}[.,]\d{3}[.,]\d{3}(?:[\-.][\dxX])?(?!\d)', '[omitido]', t)
    return re.sub(r'\b\d{1,2}\.\d{3}\.\d{3}-[\dxX]\b', '[omitido]', t)


def dispositivos(ta):
    ds = [d for d in lista(f'/api/compilacao/dispositivo/?ta={ta}') if d['ta'] == ta]
    ds.sort(key=lambda d: d['ordem'])
    art, saida = '', []
    for d in ds:
        if d['fim_vigencia'] or d['dispositivo_de_revogacao']:
            continue
        tipo = d['tipo_dispositivo']
        rot = re.sub(r'[.\s–-]+$', '', limpo(d['rotulo']))
        if tipo == 119:
            art = rot
        elif 101 <= tipo <= 118 or tipo in (125, 126):
            art = ''
        txt = sem_documentos(limpo(d['texto']))
        if not txt or tipo == 2:
            continue
        nome = (rot or art) if tipo == 120 else ', '.join(x for x in (art, rot) if x) if 121 <= tipo <= 124 else rot
        saida.append([nome, txt])
    return saida


def abrir(nome, padrao):
    try:
        with open(os.path.join(AQUI, nome), encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return padrao


def gravar(nome, linhas):
    with open(os.path.join(AQUI, nome), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in linhas) + '\n]')


def main():
    palavras = abrir('palavras.json', {})
    brutas = lista('/api/norma/normajuridica/')
    tas = {a['object_id']: a['id'] for a in lista('/api/compilacao/textoarticulado/?content_type=68')
           if a['content_type'] == 68 and a['privacidade'] == 0}
    ids = {n['id'] for n in brutas}
    vinc = {}
    for r in lista('/api/norma/normarelacionada/'):
        k, de, para = VINCULOS.get(pk(r['tipo_vinculo'])), pk(r['norma_principal']), pk(r['norma_relacionada'])
        if k and de != para and de in ids and para in ids:
            vinc.setdefault(para, {}).setdefault(k, set()).add(de)

    normas, agora = [], datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3)))
    for n in sorted(brutas, key=lambda n: (n['data'], n['id']), reverse=True):
        if pk(n['tipo']) not in TIPOS or n['esfera_federacao'] == 'F' or n['id'] in FORA:
            continue
        ano = n['ano'] if 1990 <= n['ano'] <= agora.year + 1 else int(n['data'][:4])
        o = {'id': n['id'], 't': pk(n['tipo']), 'n': n['numero'], 'a': ano, 'd': n['data'],
             'e': sem_documentos(re.sub(r'\s+', ' ', html.unescape(n['ementa'] or '')).strip()),
             's': sorted(pk(a) for a in n['assuntos'] or []), 'ta': tas.get(n['id'], 0)}
        for k, v in sorted(vinc.get(n['id'], {}).items()):
            o[k] = sorted(v)
        if str(n['id']) in palavras:
            o['k'] = palavras[str(n['id'])]
        normas.append(o)

    com_ta = [n for n in normas if n['ta']]
    with ThreadPoolExecutor(3) as ex:
        textos = [[n['id'], t] for n, t in zip(com_ta, ex.map(lambda n: dispositivos(n['ta']), com_ta)) if t]

    # Trava: uma queda grande indica falha na leitura, não exclusão de leis.
    antes_t = abrir('textos-1.json', []) + abrir('textos-2.json', [])
    for nome, novo, velho in (('normas', len(normas), len(abrir('normas.json', []))), ('textos', len(textos), len(antes_t))):
        print(f'{nome}: {velho} -> {novo}')
        if novo < velho * 0.95:
            sys.exit(f'Queda grande em {nome}. Nada foi gravado.')

    meio, soma, corte = sum(len(json.dumps(t)) for t in textos) / 2, 0, len(textos)
    for i, t in enumerate(textos):
        soma += len(json.dumps(t))
        if soma > meio:
            corte = i + 1
            break
    gravar('normas.json', normas)
    gravar('textos-1.json', textos[:corte])
    gravar('textos-2.json', textos[corte:])
    with open(os.path.join(AQUI, 'info.json'), 'w', encoding='utf-8') as f:
        json.dump({'data': agora.strftime('%d/%m/%Y')}, f)


if __name__ == '__main__':
    main()
