// Shared building tools: noise, panel textures, lofted hull shapes, greebles.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './sim.js';
export { mergeGeometries, rng };

const P = new Uint8Array(512); { const r = rng(91), a = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const lerp = (a, b, t) => a + (b - a) * t, fade = t => t * t * (3 - 2 * t);
export function noise(x, y, z, w = 256) { // value noise, repeats every w units
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = fade(x - X), v = fade(y - Y), s = fade(z - Z), m = q => ((q % w) + w) % w;
  const h = (a, b, c) => P[P[P[m(a) & 255] + (m(b) & 255)] + (m(c) & 255)] / 255;
  return lerp(lerp(lerp(h(X,Y,Z), h(X+1,Y,Z), u), lerp(h(X,Y+1,Z), h(X+1,Y+1,Z), u), v), lerp(lerp(h(X,Y,Z+1), h(X+1,Y,Z+1), u), lerp(h(X,Y+1,Z+1), h(X+1,Y+1,Z+1), u), v), s); }
export function fbm(x, y, z, o = 4, w = 256) { let a = .5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z + i * 7, w); n += a; a *= .5; x *= 2; y *= 2; z *= 2; w *= 2; } return s / n; }

// fbm over a whole size × size picture that is w cells across, z a whole number. Same values as calling fbm for every pixel, about ten times faster.
function field(size, w, z, o) { const out = new Float64Array(size * size); let a = .5, n = 0;
  for (let i = 0; i < o; i++, a *= .5, z *= 2, w *= 2) { n += a; const c = P, at = (X, Y) => c[c[c[X % w & 255] + (Y % w & 255)] + ((((z + i * 7) % w) + w) % w & 255)] / 255, cell = new Uint32Array(size), u = new Float64Array(size), row = new Float64Array(w + 1);
    for (let x = 0; x < size; x++) { const q = x / size * w; cell[x] = Math.floor(q); u[x] = fade(q - cell[x]); }
    for (let y = 0, k = 0; y < size; y++) { const q = y / size * w, Y = Math.floor(q), v = fade(q - Y); for (let X = 0; X <= w; X++) row[X] = lerp(at(X, Y), at(X, Y + 1), v); for (let x = 0; x < size; x++, k++) { const X = cell[x], b = row[X]; out[k] += a * (b + (row[X + 1] - b) * u[x]); } } }
  for (let k = 0; k < out.length; k++) out[k] /= n; return out; }

function finish(size, height, shade, rough, metal, strength) {
  const mk = fn => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size), d = im.data;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x; fn(d, i * 4, i, x, y); d[i*4+3] = 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const map = mk((d, o, i) => { d[o] = d[o+1] = d[o+2] = shade[i] * 255; }); map.colorSpace = THREE.SRGBColorSpace;
  const orm = mk((d, o, i) => { d[o] = 255; d[o+1] = rough[i] * 255; d[o+2] = metal[i] * 255; }), q = size - 1;
  const nrm = mk((d, o, i, x, y) => { const dx = (height[y*size+((x-1)&q)] - height[y*size+((x+1)&q)]) * strength, dy = (height[((y+1)&q)*size+x] - height[((y-1)&q)*size+x]) * strength, l = Math.sqrt(dx*dx + dy*dy + 1);
    d[o] = (dx/l*.5+.5)*255; d[o+1] = (dy/l*.5+.5)*255; d[o+2] = (1/l*.5+.5)*255; });
  return { map, roughnessMap: orm, metalnessMap: orm, normalMap: nrm };
}
// Race paint: satin, with fine scratches, small chips down to metal and faint grime. No drawn-on panels; ships have real ones.
export function wearMaps(size = 1024) { const N = size*size, h = new Float32Array(N).fill(.5), s = new Float32Array(N), ro = new Float32Array(N), m = new Float32Array(N), scr = new Float32Array(N), r = rng(8), q = size - 1;
  for (let i = 0; i < 420; i++) { let x = r()*size, y = r()*size; const a = r() < .7 ? 1.57 + (r()-.5)*.5 : r()*6.28, len = 20 + r()*130, d = .25 + r()*.6; for (let k = 0; k < len; k++) scr[((y + Math.sin(a)*k)&q)*size + ((x + Math.cos(a)*k)&q)] = d; }
  const chipA = field(size, 44, 1, 3), chipB = field(size, 5, 3, 2), dirts = field(size, 5, 6, 5), fines = field(size, 256, 2, 1);
  for (let k = 0; k < N; k++) { const chip = chipA[k] * .7 + chipB[k] * .3, dirt = dirts[k], fine = fines[k], bare = chip > .672 ? 1 : 0;
    s[k] = Math.min(1, (bare ? .55 : .84 + dirt*.2 + (fine-.5)*.03) * (1 - Math.max(0, dirt-.56)*1.4) * (1 - scr[k]*.22)); ro[k] = bare ? .32 : .34 + dirt*.26 + scr[k]*.15; m[k] = bare ? 1 : .12 + scr[k]*.3; h[k] -= bare*.12 + scr[k]*.05; }
  return finish(size, h, s, ro, m, 1.6); }

const col = new THREE.Color();
// Gives a geometry one colour, box-projected UVs, and a layout that always merges.
export function dress(g, color, uv = 7, m) {
  if (m) g.applyMatrix4(m); if (g.index) g = g.toNonIndexed(); g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, U = new Float32Array(p.count * 2), C = new Float32Array(p.count * 3); col.set(color);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const q = ax > ay && ax > az ? [z, y] : ay > az ? [x, z] : [x, y]; U[i*2] = q[0] / uv; U[i*2+1] = q[1] / uv; C.set([col.r, col.g, col.b], i * 3); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', p.clone()); o.setAttribute('normal', n.clone()); o.setAttribute('uv', new THREE.BufferAttribute(U, 2)); o.setAttribute('color', new THREE.BufferAttribute(C, 3)); return o;
}
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
export const box = (w, h, d, color, m, uv) => dress(new THREE.BoxGeometry(w, h, d), color, uv, m);
export const tube = (r0, r1, len, color, m, seg = 20, uv) => dress(new THREE.CylinderGeometry(r0, r1, len, seg).rotateX(Math.PI / 2), color, uv, m);
// Chamfered cross-sections joined along z. Each station: [z, width, height, x, y].
export function loft(st, color, ch = .28, uv, m) {
  const ring = ([z, w, h, x = 0, y = 0]) => { const a = w/2, b = h/2, c = Math.min(w, h) * ch; return [[a, b-c], [a-c, b], [-a+c, b], [-a, b-c], [-a, -b+c], [-a+c, -b], [a-c, -b], [a, -b+c]].map(q => [q[0]+x, q[1]+y, z]); };
  const R = st.map(ring), v = []; const tri = (a, b, c) => v.push(...a, ...b, ...c);
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 8; j++) { const k = (j+1) % 8, [a, b, c, d] = [R[i][j], R[i][k], R[i+1][k], R[i+1][j]]; tri(a, c, b); tri(a, d, c); }
  for (let j = 1; j < 7; j++) { tri(R[0][0], R[0][j], R[0][j+1]); const e = R.at(-1); tri(e[0], e[j+1], e[j]); }
  // Stations run from +z to -z or the reverse; keep faces outward either way.
  const flip = st[0][0] < st.at(-1)[0];
  const g = new THREE.BufferGeometry(); if (flip) for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) [v[i+3+k], v[i+6+k]] = [v[i+6+k], v[i+3+k]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return dress(g, color, uv, m);
}
// Small machinery scattered over a rectangle in the xz plane, standing up along +y.
export function greebles(r, w, d, n, scale, colors, m) { const out = [];
  for (let i = 0; i < n; i++) { const a = scale * (.3 + r() * 1.1), b = scale * (.3 + r() * 1.4), h = scale * (.12 + r() * .45), x = (r()-.5) * (w-a), z = (r()-.5) * (d-b), c = colors[r() * colors.length | 0];
    const q = M(x, h/2, z); if (m) q.premultiply(m);
    out.push(r() < .2 ? tube(a*.22, a*.22, b*1.6, c, q, 8) : box(a, h, b, c, q)); if (r() < .3) { const q2 = M(x, h*1.2, z); if (m) q2.premultiply(m); out.push(box(a*.55, h*.8, b*.5, c, q2)); } } return out; }
export function rock(seed, detail, uv = 1.1, flat = .60) {
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, r = rng(seed), sx = .75 + r() * .5, sy = .7 + r() * .4, o = seed * 13.7, cr = [...Array(7)].map(() => { const v = new THREE.Vector3(r()-.5, r()-.5, r()-.5).normalize(); v.w = .25 + r() * .4; return v; }), v = new THREE.Vector3(), cut = [...Array(9)].map(() => { const c = new THREE.Vector3(r()-.5, r()-.5, r()-.5).normalize(); c.h = flat + r() * .24; return c; });
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let d = .62 + fbm(v.x*1.3+o+20, v.y*1.3+20, v.z*1.3+20, 3) * .75; d += (.5 - Math.abs(fbm(v.x*3+o+40, v.y*3+40, v.z*3+40, 4) - .5) * 2) * .22;
    for (const c of cr) { const q = v.distanceTo(c) / c.w; if (q < 1) d -= (1 - q*q) * .16 * c.w * 2; else if (q < 1.25) d += (1.25 - q) * .12 * c.w; } for (const c of cut) { const a = v.dot(c); if (a > .05 && d * a > c.h) d += (c.h / a - d) * .85; } p.setXYZ(i, v.x*d*sx, v.y*d*sy, v.z*d); }
  g.computeVertexNormals(); const n = g.attributes.normal, ng = g.toNonIndexed(), pp = ng.attributes.position, U = new Float32Array(pp.count*2), C = new Float32Array(pp.count*3);
  for (let i = 0; i < pp.count; i++) { const f = i - i % 3, x = Math.abs(pp.getX(f)), y = Math.abs(pp.getY(f)), z = Math.abs(pp.getZ(f)), a = pp.getX(i), b = pp.getY(i), c = pp.getZ(i); U.set((x>y&&x>z ? [c,b] : y>z ? [a,c] : [a,b]).map(q => q/uv), i*2);
    const t = .55 + fbm(a*2+o+9, b*2+9, c*2+9, 3) * .8; C.set([t, t*.93, t*.86], i*3); }
  ng.setAttribute('uv', new THREE.BufferAttribute(U, 2)); ng.setAttribute('color', new THREE.BufferAttribute(C, 3)); return ng;
}
// A cargo container for the 'crate' surface. kind: 0 plain, 1 with a sign panel, 2 doors, 3 refrigerated.
export const crate = (w, h, d, color, kind, m) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().applyMatrix4(m), u = g.attributes.uv, c = new THREE.Color(color), a = new Float32Array(u.count * 3); for (let i = 0; i < u.count; i++) { u.setXY(i, .004 + u.getX(i) * .492 + .5 * (kind % 2), .004 + u.getY(i) * .492 + .5 * (kind >> 1)); a.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const BOXES = ['#2c5796', '#b04a2c', '#c9ccca', '#c08a2a', '#2c7a7f', '#7a3040', '#8d969b', '#3c4a57'];

// ---- building parts shared by the tracks (B box, T round bar)
export const B = (w, h, d, c, m) => box(w, h, d, c, m, 9), T = (a, b, l, c, m, n = 14) => tube(a, b, l, c, m, n, 9), V3 = THREE.Vector3, Z = new V3(0, 0, 1);

export const strut = (a, b, t, c) => { const p = new V3(...a), q = new V3(...b), d = q.clone().sub(p), l = d.length(); return B(t, t, l, c, new THREE.Matrix4().compose(p.add(q).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(Z, d.divideScalar(l)), new V3(1, 1, 1))); };
// Lattice girder along z: four chords, braces on every side, gusset plates at the joints.
export function truss(w, h, len, t, c, m, c2 = c) { const n = Math.max(1, Math.round(len / Math.max(w, h))), g = [], X = w / 2, Y = h / 2; for (const x of [-X, X]) for (const y of [-Y, Y]) g.push(B(t * 1.6, t * 1.6, len, c, M(x, y, 0)));
  for (let k = 0; k < n; k++) { const a = -len / 2 + k * len / n, b = a + len / n, f = k % 2 ? 1 : -1; for (const y of [-Y, Y]) g.push(strut([-X * f, y, a], [X * f, y, b], t, c2), strut([-X, y, a], [X, y, a], t, c2)); for (const x of [-X, X]) g.push(strut([x, -Y * f, a], [x, Y * f, b], t, c2), strut([x, -Y, a], [x, Y, a], t, c2), B(t * .5, t * 4, t * 4, c, M(x * 1.02, -Y * f, a))); }
  const o = mergeGeometries(g); if (m) o.applyMatrix4(m); return o; }
export const cable = (pts, r, c, n = 14) => dress(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), n, r, 5), c, 9);
export const extrude = (shape, depth, c, m, seg = 8) => dress(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: seg }).translate(0, 0, -depth / 2), c, 9, m);
export const poly = pts => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return s; };
export const lathe = (pts, c, m, n = 28) => dress(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n), c, 9, m); // turned around y

