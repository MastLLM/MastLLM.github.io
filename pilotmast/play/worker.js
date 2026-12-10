// A física do jogo no navegador: Python (Pyodide + NumPy) com o simulador do treino, a 50 Hz.
import { loadPyodide } from './pyodide/pyodide.mjs';
const PASSO = 20;
let g = 0, roda = false, prox = 0, controles = null, nova, passos;
const pronto = (async () => {
  const py = await loadPyodide({ indexURL: new URL('./pyodide/', import.meta.url).href });
  await py.loadPackage('numpy');
  const r = await fetch(new URL('./app.zip' + new URL(import.meta.url).search, import.meta.url));
  if (!r.ok) throw new Error('app.zip: ' + r.status);
  py.unpackArchive(await r.arrayBuffer(), 'zip', { extractDir: '/app' });
  py.runPython("import sys; sys.path.insert(0, '/app/web'); import ponte");
  const m = py.pyimport('ponte');
  nova = m.nova; passos = m.passos;
})();
pronto.then(() => postMessage({ tipo: 'pronto' }), e => postMessage({ tipo: 'erro', g: null, msg: String(e.message || e) }));
function laco() {
  if (!roda) return;
  const agora = performance.now(), n = Math.min(4, Math.floor((agora - prox) / PASSO) + 1);
  if (n > 0) {
    prox += n * PASSO;
    if (agora - prox > 100) prox = agora;      // máquina lenta: o jogo fica mais lento, sem rajada
    try {
      const e = JSON.parse(passos(n, controles));
      controles = null;
      if (e.fim) roda = false;
      postMessage({ tipo: 'estado', g, e });
    } catch (e) { roda = false; postMessage({ tipo: 'erro', g, msg: String(e.message || e) }); return; }
  }
  setTimeout(laco, Math.max(0, prox - performance.now()));
}
onmessage = async ({ data: d }) => {
  if (d.tipo === 'ctrl') controles = JSON.stringify(d.c);
  else if (d.tipo === 'para') roda = false;
  else if (d.tipo === 'vai') { if (d.g === g && !roda) { roda = true; prox = performance.now(); laco(); } }
  else if (d.tipo === 'nova') {
    roda = false; g = d.g;
    try {
      await pronto;
      if (d.g !== g) return;
      controles = null;
      postMessage({ tipo: 'info', g, info: JSON.parse(nova(d.modo)) });
    } catch (e) { postMessage({ tipo: 'erro', g: d.g, msg: String(e.message || e) }); }
  }
};
