// Telemetria da beta do PilotMast: cada partida vira uma linha no D1. Só grava; quem lê é jogo/telemetria.py, no PC.
const MODOS = ['dogfight', 'dogfight_misseis', 'missil_longe', 'defesa', 'interceptar', 'bombardeio'];
const MAX = 1_800_000, MAX_DIA = 5000;      // o D1 aceita 2 MB por linha; o teto por dia segura abuso
const num = (x, a, b) => Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : null;
const txt = (x, n) => typeof x === 'string' && /^[\w/.-]*$/.test(x) ? x.slice(0, n) : null;

async function partida(req, env) {
  const nao = (s) => new Response(null, { status: s });
  if (req.method !== 'POST') return nao(405);
  if (!['https://mastllm.com', 'https://www.mastllm.com'].includes(req.headers.get('Origin'))) return nao(403);
  if (Number(req.headers.get('Content-Length')) > MAX) return nao(413);
  const { success } = await env.LIMITE.limit({ key: req.headers.get('CF-Connecting-IP') || '?' });
  if (!success) return nao(429);
  let m;
  try { m = JSON.parse(req.headers.get('X-Partida')); } catch { return nao(400); }
  if (!m || !MODOS.includes(m.modo)) return nao(400);
  const dados = new Uint8Array(await req.arrayBuffer());
  if (dados.length > MAX) return nao(413);
  if (dados.length < 100 || dados[0] !== 0x50 || dados[1] !== 0x4b) return nao(400);   // .npz é um zip
  const hoje = await env.DB.prepare("SELECT count(*) n FROM partidas WHERE criado >= strftime('%Y-%m-%d','now')").first('n');
  if (hoje >= MAX_DIA) return nao(429);
  await env.DB.prepare('INSERT INTO partidas (id, visita, versao, modo, idioma, pais, duracao, resultado, acabou, motivo, dano_causado, dano_sofrido, tamanho, dados) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), txt(m.visita, 36), txt(m.versao, 12), m.modo, txt(m.idioma, 5), req.cf?.country ?? null, num(m.duracao, 0, 86400), num(m.resultado, -1, 1),
      m.acabou ? 1 : 0, txt(m.motivo, 24), num(m.dano_causado, 0, 1), num(m.dano_sofrido, 0, 1), dados.length, dados.buffer).run();
  return nao(204);
}

// O Cloudflare não atende pedidos Range em arquivo estático, e o Safari só toca vídeo com Range.
export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname === '/api/partida') return partida(req, env);
    const r = await env.ASSETS.fetch(req);
    if (r.status !== 200) return r;
    const h = new Headers(r.headers);
    h.set('Accept-Ranges', 'bytes');
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('Range') || '');
    const se = req.headers.get('If-Range');
    if (req.method !== 'GET' || !m || !(m[1] || m[2]) || (se && se !== h.get('ETag')))
      return new Response(r.body, { headers: h });
    const b = await r.arrayBuffer(), n = b.byteLength;
    const ini = m[1] ? +m[1] : Math.max(0, n - m[2]);
    const fim = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
    h.delete('Content-Length');
    if (ini > fim) {
      h.set('Content-Range', `bytes */${n}`);
      return new Response(null, { status: 416, headers: h });
    }
    h.set('Content-Range', `bytes ${ini}-${fim}/${n}`);
    return new Response(b.slice(ini, fim + 1), { status: 206, headers: h });
  },
};
