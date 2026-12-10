// Três instrumentos da página Mast 1, calculados no navegador.
const lang = document.documentElement.lang, nf = (v, c = 0) => v.toLocaleString(lang, { maximumFractionDigits: c, minimumFractionDigits: c });
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ligar = (nome, f) => { const r = document.querySelector(`[data-aparelho=${nome}]`); if (!r) return; const i = k => +r.querySelector(`[data-i=${k}]`).value, o = (k, v) => r.querySelector(`[data-o=${k}]`).textContent = v; const rodar = f(r, i, o); r.addEventListener("input", rodar); rodar(); };

// bocal de sino: saída pela razão de áreas; comprimento de 80% do cone de 15 graus
ligar("bocal", (r, i, o) => () => {
  const rt = i("dt") / 2, e = i("e"), re = rt * Math.sqrt(e), L = .8 * (re - rt) / Math.tan(Math.PI / 12), rc = rt * 1.8, Lc = rt * 3, Lv = rt * 1.6, par = rt * .14;
  const k = Math.min(520 / (Lc + Lv + L), 300 / (2 * re)), x0 = 320 - k * (Lc + Lv + L) / 2, X = x => (x0 + x * k).toFixed(1), xt = Lc + Lv;
  const tn = Math.tan(.56), te = Math.tan(.16), qx = (re - rt - te * L) / (tn - te), qy = rt + tn * qx;
  const perfil = (s, m) => { const Y = y => (200 + s * (y + m) * k).toFixed(1); return `M${X(0)} ${Y(rc)}H${X(Lc)}C${X(Lc + Lv * .5)} ${Y(rc)} ${X(xt - Lv * .4)} ${Y(rt)} ${X(xt)} ${Y(rt)}Q${X(xt + qx)} ${Y(qy)} ${X(xt + L)} ${Y(re)}`; };
  const yt = 200 - rt * k, cor = `stroke="var(--lima)" fill="none" stroke-width="2"`;
  r.querySelector("svg").innerHTML = `<path d="M20 200H620" stroke="currentColor" opacity=".5" stroke-dasharray="14 5 3 5"/>` +
    [1, -1].map(s => `<path ${cor} d="${perfil(s, 0)}"/><path d="${perfil(s, par)}" stroke="currentColor" opacity=".6" fill="none"/>`).join("") +
    `<path d="M${X(0)} ${200 - rc * k}V${200 + rc * k}M${X(xt)} ${yt}V${400 - yt}M${X(xt + L)} ${200 - re * k}V${200 + re * k}" stroke="currentColor" opacity=".5"/>` +
    `<text x="${+X(xt) + 8}" y="${Math.max(190, 0)}">Ø ${nf(rt * 2)}</text><text x="${+X(xt + L) - 8}" y="190" text-anchor="end">Ø ${nf(re * 2, 1)}</text>`;
  o("dt", nf(rt * 2) + " mm"); o("e", nf(e)); o("de", nf(re * 2, 1) + " mm"); o("l", nf(L, 1) + " mm");
});

// transferência de Hohmann a partir de 300 km
ligar("orbita", (r, i, o) => () => {
  const mu = 398600.4418, Re = 6378.137, h = i("h"), a = Re + 300, b = Re + h, s = (a + b) / 2, v = x => Math.sqrt(mu / x);
  const v1 = Math.abs(Math.sqrt(mu * (2 / a - 1 / s)) - v(a)), v2 = Math.abs(v(b) - Math.sqrt(mu * (2 / b - 1 / s))), T = Math.PI * Math.sqrt(s ** 3 / mu) / 3600;
  const k = 178 / b, c = 320, rx = s * k, ry = Math.sqrt(a * b) * k, g = `stroke="currentColor" fill="none"`;
  r.querySelector("svg").innerHTML = `<circle cx="${c}" cy="200" r="${b * k}" ${g} opacity=".55"/><circle cx="${c}" cy="200" r="${a * k}" ${g} opacity=".8"/><circle cx="${c}" cy="200" r="${Re * k}" fill="currentColor" opacity=".28"/>` +
    `<path d="M${c + a * k} 200A${rx} ${ry} 0 0 0 ${c - b * k} 200" stroke="var(--orbita)" stroke-width="4" fill="none"/><circle cx="${c + a * k}" cy="200" r="5" fill="currentColor"/><circle cx="${c - b * k}" cy="200" r="5" fill="currentColor"/>` +
    `<text x="${c + a * k + 12}" y="205">300 km</text><text x="${c - b * k - 12}" y="205" text-anchor="end">${nf(h)} km</text>`;
  o("h", nf(h) + " km"); o("v1", nf(v1, 2) + " km/s"); o("v2", nf(v2, 2) + " km/s"); o("t", T < 1 ? nf(T * 60) + " min" : nf(T, 1) + " h");
});

// escoamento potencial em volta de um perfil de Joukowski (teorema do círculo + condição de Kutta)
ligar("asa", (raiz, i, o) => {
  const cv = raiz.querySelector("canvas"), g = cv.getContext("2d"), MX = -.1, MY = .08, R = Math.hypot(1 - MX, MY), R2 = R * R, BETA = Math.atan2(MY, 1 - MX), foil = [];
  for (let k = 0; k < 160; k++) { const t = k / 80 * Math.PI, x = MX + R * Math.cos(t), y = MY + R * Math.sin(t), q = x * x + y * y; foil.push([x + x / q, y - y / q]); }
  const xs = foil.map(p => p[0]), XL = Math.min(...xs), XT = Math.max(...xs), CORDA = XT - XL, XC = (XL + XT) / 2;
  let al = 0, ca = 1, sa = 0, gam = 0, W = 0, H = 0, S = 1, P = [], vis = false, ped = 0, ant = 0;
  function vel(x, y) {
    const zx = XC + x * ca - y * sa, zy = x * sa + y * ca, dx = zx * zx - zy * zy - 4, dy = 2 * zx * zy, m = Math.hypot(dx, dy);
    let sx = Math.sqrt((m + dx) / 2), sy = Math.sqrt(Math.max(0, (m - dx) / 2)); if (dy < 0) sy = -sy;
    let px = (zx + sx) / 2, py = (zy + sy) / 2, qx = zx - px, qy = zy - py;
    if ((qx - MX) ** 2 + (qy - MY) ** 2 > (px - MX) ** 2 + (py - MY) ** 2) { px = qx; py = qy; }
    const ex = px - MX, ey = py - MY, e2 = ex * ex + ey * ey; if (e2 < R2 * 1.0005) return null;
    const ix = ex / e2, iy = -ey / e2, jx = ix * ix - iy * iy, jy = 2 * ix * iy, c = gam / (2 * Math.PI);
    const wx = ca - R2 * (ca * jx - sa * jy) - c * iy, wy = -sa - R2 * (ca * jy + sa * jx) + c * ix, p2 = (px * px + py * py) ** 2, kx = 1 - (px * px - py * py) / p2, ky = 2 * px * py / p2, k2 = kx * kx + ky * ky;
    if (k2 < 1e-9) return [1, 0];
    const ux = (wx * kx + wy * ky) / k2, uy = -(wy * kx - wx * ky) / k2;
    return [ux * ca + uy * sa, -ux * sa + uy * ca];
  }
  const nasce = (p, solto) => { p.x = solto ? (Math.random() - .5) * W / S : -W / 2 / S - Math.random() * .3; p.y = (Math.random() - .5) * H / S; p.n = 0; };
  function medir() { const dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); S = W * .52 / CORDA; P = Array.from({ length: Math.round(Math.min(900, W * H / 300)) }, () => { const p = {}; nasce(p, true); return p; }); g.fillStyle = "#07140E"; g.fillRect(0, 0, W, H); }
  const X = x => W / 2 + x * S, Y = y => H / 2 - y * S;
  function passo(dt) {
    g.fillStyle = "rgba(7,20,14,.09)"; g.fillRect(0, 0, W, H);
    const lento = new Path2D, rapido = new Path2D;
    for (const p of P) {
      const v = vel(p.x, p.y); if (!v || ++p.n > 420) { nasce(p, !v); continue; }
      const q = Math.hypot(...v), f = Math.min(1, 2.6 / q), x = p.x + v[0] * dt * f, y = p.y + v[1] * dt * f, t = q > 1.15 ? rapido : lento;
      t.moveTo(X(p.x), Y(p.y)); t.lineTo(X(x), Y(y)); p.x = x; p.y = y; if (x > W / 2 / S) nasce(p);
    }
    g.lineWidth = 1; g.strokeStyle = "rgba(231,240,233,.5)"; g.stroke(lento); g.strokeStyle = "#B6E33C"; g.stroke(rapido);
    g.save(); g.translate(W / 2, H / 2); g.rotate(al); g.scale(S, -S); g.translate(-XC, 0); g.beginPath(); foil.forEach((p, k) => k ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.restore();
    g.fillStyle = "#0F2A1E"; g.fill(); g.strokeStyle = "#E7F0E9"; g.lineWidth = 1.5; g.stroke();
  }
  const quadro = a => { ped = 0; if (!vis) return; passo(Math.min(.03, (a - ant) / 1000 || .016) * 1.3); ant = a; ped = requestAnimationFrame(quadro); };
  medir(); new ResizeObserver(() => { if (cv.clientWidth !== W) { medir(); parado(); } }).observe(cv);
  const parado = () => { if (calmo) for (let k = 0; k < 160; k++) passo(.016); };
  new IntersectionObserver(([e]) => { vis = e.isIntersecting && !calmo; if (vis && !ped) ped = requestAnimationFrame(quadro); }).observe(cv);
  return () => { al = i("a") * Math.PI / 180; ca = Math.cos(al); sa = Math.sin(al); gam = 4 * Math.PI * R * Math.sin(al + BETA); o("a", nf(i("a"), 1) + "°"); o("cl", nf(8 * Math.PI * R * Math.sin(al + BETA) / CORDA, 2)); parado(); };
});
