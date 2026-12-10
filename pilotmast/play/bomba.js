// A queda da bomba, igual a bomba() de sim/rapido.c: em NumPy, um avião por vez, ela levava mais de 1 s e congelava o jogo.
let T, n, meta, inv, NAV, AMAX, QREF, KA, KI, ESPOLETA, dt, G;
export function mapa(coef, n_, meta_, inv_, ...k) { T = coef; n = n_; meta = meta_; inv = inv_; [NAV, AMAX, QREF, KA, KI, ESPOLETA, dt, G] = k; }
const clip = (x, a, b) => Math.max(a, Math.min(b, x));
function chao(x, y) {
  const fx = clip((x + meta) * inv, 0, n - 1.000001), fy = clip((y + meta) * inv, 0, n - 1.000001);
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, c = (i * n + j) * 4;
  return T[c] + T[c + 1] * tx + (T[c + 2] + T[c + 3] * tx) * ty;
}
function densidade(h) {
  h = clip(h, -500, 20000);
  return h < 11000 ? 1.225 * (1 - 2.25577e-5 * h) ** 4.2559 : 0.36392 * Math.exp(-(h - 11000) / 6341.62);
}
export function cair(passos, x, y, z, vx, vy, vz, ax, ay, az) {
  for (let t = 0; t < passos; t++) {
    const V = Math.max(Math.sqrt(vx * vx + vy * vy + vz * vz), 1), ux = vx / V, uy = vy / V, uz = vz / V;
    let rx = ax - x, ry = ay - y, rz = az - z;
    const q = 0.5 * densidade(z) * V * V, d2 = Math.max(rx * rx + ry * ry + rz * rz, 1);
    const wx = (rz * vy - ry * vz) / d2, wy = (rx * vz - rz * vx) / d2, wz = (ry * vx - rx * vy) / d2;   // rel x (-vel)
    let bx = NAV * (wy * vz - wz * vy), by = NAV * (wz * vx - wx * vz), bz = NAV * (wx * vy - wy * vx) + G;
    const e = bx * ux + by * uy + bz * uz;
    bx -= e * ux; by -= e * uy; bz -= e * uz;
    const f = Math.min(1, AMAX * G * Math.min(1, q / QREF) / Math.max(Math.sqrt(bx * bx + by * by + bz * bz), 1e-9));
    bx *= f; by *= f; bz *= f;
    const ar = q * KA + KI * (bx * bx + by * by + bz * bz) / G;
    vx += (bx - ar * ux) * dt; vy += (by - ar * uy) * dt; vz += (bz - ar * uz - G) * dt;
    const sx = vx * dt, sy = vy * dt, sz = vz * dt;
    x += sx; y += sy; z += sz;
    const s = clip((rx * sx + ry * sy + rz * sz) / Math.max(sx * sx + sy * sy + sz * sz, 1e-9), 0, 1);
    rx -= sx * s; ry -= sy * s; rz -= sz * s;
    if (Math.sqrt(rx * rx + ry * ry + rz * rz) < ESPOLETA) return true;
    if (z <= chao(x, y)) return false;
  }
  return false;
}
