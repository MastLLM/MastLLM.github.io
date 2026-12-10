"""Transforma um replay do simulador do PilotMast no arquivo leve que o site mostra.
uso: python3 gerar_combate.py <replay.json> <pasta mast/pilotmast> <saida.json>"""
import json, sys
import numpy as np

replay, sim, saida = sys.argv[1:4]
sys.path.insert(0, sim)
from sim.terreno import altura_trailer

j = json.load(open(replay))
Q = j['quadros'][::3]                                   # 30 Hz -> 10 Hz
av = [[[round(v) for v in q[1][s][:3]] + [round(v * 1000) for v in q[1][s][3:7]] + [round(q[1][s][8] * 10)] for q in Q] for s in (0, 1)]
mis = {}
for k, q in enumerate(Q):
    for m in (q[2] if len(q) > 2 else []):
        mis.setdefault(m[0], []).append([k] + [round(v) for v in m[1:4]])
P = np.array([[a[:2] for a in s] for s in av]).reshape(-1, 2)
c, L, N = (P.min(0) + P.max(0)) / 2, 7000.0, 141
eixo = np.linspace(-L, L, N)
X, Y = np.meshgrid(c[0] + eixo, c[1] + eixo)
t = j['terreno']
h = np.maximum(0, altura_trailer(X / t['escala_h'] + t['dx'], Y / t['escala_h'] + t['dy']) * t['escala_v'] - t['rebaixo'])
assert h.max() < 3000 and all(len(a) == 8 for a in av[0])
json.dump(dict(hz=10, av=av, misseis=list(mis.values()), chao=dict(n=N, x0=round(c[0] - L), y0=round(c[1] - L), lado=round(2 * L), h=[int(v) for v in h.round().ravel()])),
          open(saida, 'w'), separators=(',', ':'))
print(len(Q), 'quadros,', len(mis), 'mísseis, relevo até', round(h.max()), 'm')
