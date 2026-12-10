// O Cloudflare não atende pedidos Range em arquivo estático, e o Safari só toca vídeo com Range.
export default {
  async fetch(req, env) {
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
