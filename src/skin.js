// Curved hulls and wings described as surfaces, then covered in separately fitted armour plates.
import * as THREE from 'three';
const V = THREE.Vector3, clamp = THREE.MathUtils.clamp, c0 = new THREE.Color();
const cr = (a, b, c, d, t) => .5 * (2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-a-3*c+d)*t*t*t);
// Hull: stations of [z, width, height, x, y, squareness], front to back. u runs nose to tail, v around (0 = right side, .25 = top).
export function hull(st) { const n = st.length - 1; const s = (u, v) => { const f = clamp(u, 0, 1) * n, i = Math.min(n - 1, f | 0), t = f - i, g = k => cr((st[i-1] || st[i])[k] ?? 0, st[i][k] ?? 0, st[i+1][k] ?? 0, (st[i+2] || st[i+1])[k] ?? 0, t);
    const e = 2 / ((st[i][5] ?? 2.6) + ((st[i+1][5] ?? 2.6) - (st[i][5] ?? 2.6)) * t), a = v * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); return new V(g(3) + Math.max(.02, g(1)) / 2 * Math.sign(c) * Math.abs(c) ** e, g(4) + Math.max(.02, g(2)) / 2 * Math.sign(q) * Math.abs(q) ** e, g(0)); };
  s.mid = u => s(u, 0).add(s(u, .5)).multiplyScalar(.5); return s; }
// Wing: sections of [x, y, leading z, trailing z, thickness], root to tip. u runs root to tip, v leading to trailing edge.
export function wing(sec, top = 1) { const n = sec.length - 1; const at = u => { const f = clamp(u, 0, 1) * n, i = Math.min(n - 1, f | 0), t = f - i; return sec[i].map((a, k) => a + (sec[i+1][k] - a) * t); };
  const dir = u => { const f = Math.min(n - 1, clamp(u, 0, .9999) * n | 0), a = sec[f], b = sec[f+1]; return new V(-(b[1]-a[1]), b[0]-a[0], 0).normalize().multiplyScalar(Math.sign(b[0]-a[0]) || 1); };
  const s = (u, v) => { const [x, y, a, b, t] = at(u), q = clamp(v, 0, 1); return new V(x, y, a + (b - a) * q).addScaledVector(dir(u), top * t / 2 * (.05 + .95 * 2.598 * Math.sqrt(q) * (1 - q))); };
  s.mid = (u, v) => { const [x, y, a, b] = at(u); return new V(x, y, a + (b - a) * v); }; s.up = u => dir(u).multiplyScalar(top); return s; }
function normal(s, u, v) { const e = .004, u0 = clamp(u, e, 1 - e), v0 = s.up ? clamp(v, .012, .985) : v, a = s(u0 + e, v0).sub(s(u0 - e, v0)), b = s(u0, v0 + e).sub(s(u0, v0 - e)), n = a.cross(b).normalize(), out = s.up ? s.up(u0) : s(u0, v0).sub(s.mid(u0)); return n.dot(out) < 0 ? n.negate() : n; }
export class Skin { // collects triangles with position, normal, colour and uv
  constructor(uv = 3.2) { this.p = []; this.n = []; this.c = []; this.t = []; this.uv = uv; }
  tri(a, b, c, na, nb, nc, col, uvs) { const f = b.clone().sub(a).cross(c.clone().sub(a)), m = na.clone().add(nb).add(nc); const L = f.dot(m) < 0 ? [[a, na, 0], [c, nc, 2], [b, nb, 1]] : [[a, na, 0], [b, nb, 1], [c, nc, 2]]; const ax = Math.abs(m.x), ay = Math.abs(m.y), az = Math.abs(m.z);
    for (const [q, n, i] of L) { this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.c.push(col.r, col.g, col.b); if (uvs) this.t.push(...uvs[i]); else { const w = ax > ay && ax > az ? [q.z, q.y] : ay > az ? [q.x, q.z] : [q.x, q.y]; this.t.push(w[0] / this.uv, w[1] / this.uv); } } }
  patch(s, u0, u1, v0, v1, nu, nv, lift, color, edge, decal) { const col = new THREE.Color(color), P = [], N = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = u0 + (u1-u0)*i/nu, v = v0 + (v1-v0)*j/nv, n = normal(s, u, v); N.push(n); P.push(s(u, v).addScaledVector(n, lift)); }
    const id = (i, j) => i*(nv+1)+j, uvOf = (i, j) => decal ? decal(i/nu, j/nv) : null;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = id(i,j), b = id(i+1,j), c = id(i+1,j+1), d = id(i,j+1), q = decal && [uvOf(i,j), uvOf(i+1,j), uvOf(i+1,j+1), uvOf(i,j+1)]; this.tri(P[a], P[b], P[c], N[a], N[b], N[c], col, q && [q[0],q[1],q[2]]); this.tri(P[a], P[c], P[d], N[a], N[c], N[d], col, q && [q[0],q[2],q[3]]); }
    if (!edge) return; const ec = new THREE.Color(edge), mid = P[id(nu>>1, nv>>1)], rim = []; for (let i = 0; i < nu; i++) rim.push([id(i,0), id(i+1,0)], [id(i,nv), id(i+1,nv)]); for (let j = 0; j < nv; j++) rim.push([id(0,j), id(0,j+1)], [id(nu,j), id(nu,j+1)]);
    for (const [a, b] of rim) { const A = P[a].clone().addScaledVector(N[a], -lift * 1.4), B = P[b].clone().addScaledVector(N[b], -lift * 1.4), o = P[a].clone().add(P[b]).multiplyScalar(.5).sub(mid).addScaledVector(N[a], .15 * mid.distanceTo(P[a])).normalize(); this.tri(P[a], P[b], B, o, o, o, ec); this.tri(P[a], B, A, o, o, o, ec); } }
  // Splits an area into fitted plates with dark gaps. paint(u, v) picks the colour, or returns null to leave a hatch open.
  plates(s, r, area, size, paint, lift = .035, cutsU = [], cutsV = []) { const gap = .022, go = (u0, u1, v0, v1, d) => { const um = (u0+u1)/2, vm = (v0+v1)/2, W = s(u0,vm).distanceTo(s(um,vm)) + s(um,vm).distanceTo(s(u1,vm)), H = s(um,v0).distanceTo(s(um,vm)) + s(um,vm).distanceTo(s(um,v1)); if (W < .06 || H < .06) return;
      const cu = cutsU.find(c => c > u0 + .004 && c < u1 - .004), cv = cutsV.find(c => c > v0 + .004 && c < v1 - .004); if (cu) { go(u0, cu, v0, v1, d); go(cu, u1, v0, v1, d); return; } if (cv) { go(u0, u1, v0, cv, d); go(u0, u1, cv, v1, d); return; }
      if (d < 7 && Math.max(W, H) > size * (.75 + r() * .8)) { const k = .36 + r() * .28; if (W > H) { go(u0, u0+(u1-u0)*k, v0, v1, d+1); go(u0+(u1-u0)*k, u1, v0, v1, d+1); } else { go(u0, u1, v0, v0+(v1-v0)*k, d+1); go(u0, u1, v0+(v1-v0)*k, v1, d+1); } return; }
      const color = paint(um, vm); if (!color) return; c0.set(color); const j = .93 + r() * .12; c0.multiplyScalar(j); const gu = gap / W * (u1-u0), gv = gap / H * (v1-v0); this.patch(s, u0+gu, u1-gu, v0+gv, v1-gv, Math.max(1, Math.ceil(W / .45)), Math.max(1, Math.ceil(H / .3)), lift * (.8 + r() * .6), c0.clone(), c0.clone().lerp(new THREE.Color('#b9b4a8'), .55)); };
    go(...area, 0); }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}
