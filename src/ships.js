// Salvage racers. Three classes share one kit of parts:
//   0 Kestrel: forward-swept wings around one huge engine.  1 Pike: needle nose, stacked engines, drooped delta.  2 Hauler: box wing, twin engines, dorsal sail.
import * as THREE from 'three';
import { mergeGeometries, box, tube, greebles, wearMaps, M, rng } from './kit.js';
import { Skin, hull, wing } from './skin.js';
export const CLASSES = [{ name: 'Kestrel', about: 'Forward-swept wings around one huge engine.' }, { name: 'Pike', about: 'A long needle nose with two engines stacked behind it.' }, { name: 'Hauler', about: 'A broad box wing carrying twin engines side by side.' }];
export const LIVERY = [
  { name: 'YOU', no: '07', paint: '#ece0c4', trim: '#1d49c8', stripe: '#ff6a3d', flame: [1.0, .34, .2] },
  { name: 'Odile', no: '21', paint: '#6f9a2e', trim: '#f0e6cf', stripe: '#1e2a22', flame: [.45, 1.0, .25] },
  { name: 'Tamsin', no: '34', paint: '#1f7f90', trim: '#f4b52c', stripe: '#f0e6cf', flame: [.2, .8, 1.0] },
  { name: 'Brack', no: '88', paint: '#d2701a', trim: '#24211f', stripe: '#f0e6cf', flame: [1.0, .72, .15] },
  { name: 'Juno', no: '13', paint: '#b5322c', trim: '#efe3cb', stripe: '#22262b', flame: [1.0, .22, .45] },
  { name: 'Sorrel', no: '52', paint: '#e0b42c', trim: '#22343c', stripe: '#f0e6cf', flame: [.55, .55, 1.0] },
  { name: 'Vik', no: '66', paint: '#565a94', trim: '#ee8640', stripe: '#f0e6cf', flame: [.75, .35, 1.0] },
  { name: 'Marrok', no: '90', paint: '#93a09b', trim: '#a92c24', stripe: '#24282a', flame: [.25, 1.0, .7] },
];
const DARK = '#2b2d31', STEEL = '#8b8d8e', SOOT = '#1d1e21', COPPER = '#a5673f';
let paintMat, glassMat; const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg).rotateX(Math.PI / 2); // profile [radius, z]
function solid(g, color, m, uv = 3) { if (m) g.applyMatrix4(m); if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal, C = [], U = [], c = new THREE.Color(color); for (let i = 0; i < p.count; i++) { C.push(c.r, c.g, c.b); const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); U.push((ax > ay ? p.getY(i) : p.getX(i)) / uv, p.getZ(i) / uv); } const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setAttribute('normal', n); o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return o; }

// Engine: shroud, collar, overlapping nozzle petals and a deep glowing bell. z = 0 is the nozzle lip.
function engine(g, bells, x, y, z, k, L, len = 3.2) { const at = (m = M()) => M(x, y, z).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(m), l = -len;
  g.push(solid(lathe([[.55, l-.35], [.86, l-.15], [1.0, l+.2], [1.06, l+.9]]), DARK, at()), solid(lathe([[1.1, l+.75], [1.2, l+.8], [1.24, l+1.0], [1.24, l+1.5], [1.2, l+1.55], [1.1, l+1.55]]), L.paint, at()), solid(lathe([[1.13, l+1.6], [1.2, l+1.62], [1.2, l+1.78], [1.13, l+1.8]]), L.stripe, at()));
  g.push(solid(lathe([[1.04, l+1.5], [1.1, l+1.9], [1.12, -.95], [1.2, -.9], [1.2, -.72], [1.08, -.68]]), STEEL, at()), solid(lathe([[1.06, -.7], [.70, .35], [.65, .35], [.62, .27]]), SOOT, at()));
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; const petal = new THREE.BoxGeometry(.34, .05, 1.11), p = petal.attributes.position; for (let j = 0; j < p.count; j++) if (p.getZ(j) > 0) p.setX(j, p.getX(j) * .68); // petals narrow towards the lip
    g.push(solid(petal, i % 2 ? '#55524e' : '#6f6a62', at(M(Math.cos(a)*.905, Math.sin(a)*.905, -.17, 0, 0, a - Math.PI/2).multiply(M(0, 0, 0, .33))), 2)); }
  for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * Math.PI * 2; g.push(box(.09, .16, len - 2.75 + .5, DARK, at(M(Math.cos(a)*1.14, Math.sin(a)*1.14, (l + 1.85 - .95) / 2, 0, 0, a - Math.PI/2)), 2)); if (i % 3 === 0) g.push(tube(.045, .045, len - 2, COPPER, at(M(Math.cos(a+.2)*1.2, Math.sin(a+.2)*1.2, (l + 1.2 - .8) / 2)), 8)); }
  const bell = lathe([[.01, -.9], [.24, -.88], [.35, -.72], [.44, -.42], [.54, 0], [.64, .33]], 48); bell.applyMatrix4(at()); bells.push(bell); }
const bellMat = c => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: c } }, vertexShader: `varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec2 u; uniform vec3 c; void main(){ float r=u.y; float fins=.72+.28*smoothstep(-.2,.6,cos(u.x*6.28318*18.)); float hot=mix(1.3,.09,smoothstep(.0,.95,r)); float ring=1.-.45*smoothstep(.03,.0,abs(r-.42)); gl_FragColor=vec4(c*hot*mix(1.,fins,smoothstep(.15,.4,r))*ring,1.); }` });

function numberMat(L) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.font = 'italic 900 128px "Avenir Next Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(L.no, 128, 70); x.globalCompositeOperation = 'destination-out'; const r = rng(+L.no); for (let i = 0; i < 90; i++) x.fillRect(r()*256, r()*128, 1 + r()*7, 1 + r()*2.5);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; }

export function buildShip(i) {
  paintMat ||= new THREE.MeshStandardMaterial({ ...wearMaps(1024), vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.25 }); glassMat ||= new THREE.MeshPhysicalMaterial({ color: '#0a1c24', roughness: .04, metalness: .55, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 2.2 });
  const L = LIVERY[i], type = i % 3, r = rng(50 + i * 9), g = [], bells = [], sk = new Skin(), nums = new Skin(), glass = new Skin(), glows = [], mech = [DARK, STEEL, SOOT, '#6b4a34', '#4a4d52'];
  // --- fuselage
  const S = [ [[-7.2,.12,.1,0,-.25,2.2],[-6.1,.75,.42,0,-.18,2.4],[-4.4,1.45,.95,0,0,2.7],[-2.4,2.0,1.5,0,.15,3],[-.4,2.5,1.75,0,.2,3.2],[1.2,2.35,1.7,0,.2,3]],
    [[-8.4,.1,.1,0,-.1,2.2],[-6.8,.5,.4,0,-.05,2.4],[-4.6,1.0,.85,0,.1,2.6],[-2.2,1.5,1.5,0,.25,3],[-.2,1.75,2.3,0,.3,3.2],[1.2,1.7,2.4,0,.32,3]],
    [[-6.0,.7,.16,0,-.3,3.2],[-5.2,1.5,.6,0,-.2,3.4],[-3.6,2.0,1.15,0,0,3.4],[-1.8,2.5,1.45,0,.12,3.4],[.2,3.3,1.5,0,.12,3.6],[1.5,3.2,1.4,0,.12,3.4]] ][type], F = hull(S);
  sk.patch(F, 0, 1, 0, 1, 30, 36, 0, DARK);
  const livery = (u, v) => { const top = Math.abs(v - .25); if (u < .13) return L.trim; if (top < .035 && u > .13) return L.stripe; if (v > .56 && v < .94) return u > .3 && r() < .2 ? null : '#4b4e52'; return r() < .045 ? null : r() < .05 ? L.trim : L.paint; };
  sk.plates(F, r, [.01, .985, -.06, .56], .95, livery, .035, [.13], [.215, .285, .02, .48]); sk.plates(F, r, [.05, .97, .56, .94], .8, livery, .03);
  // cockpit: glass over a dark sill, with frame ribs
  const cz = [-3.9, -4.3, -3.55][type], cy = [.5, .48, .6][type], cl = [2.5, 2.9, 1.9][type], cw = [.95, .78, 1.25][type], C = hull([[cz-cl*.5,.12,.1,0,cy-.16,2.1],[cz-cl*.28,cw*.72,.5,0,cy-.02,2.2],[cz,cw,.86,0,cy+.1,2.3],[cz+cl*.3,cw*.88,.8,0,cy+.16,2.4],[cz+cl*.55,cw*.5,.4,0,cy+.22,2.5]]);
  glass.patch(C, 0, 1, 0, 1, 24, 24, 0, '#ffffff'); for (const u of [.3, .56, .8]) sk.patch(C, u, u + .035, -.02, .52, 1, 14, .03, L.trim, STEEL); for (const v of [-.03, .47]) sk.patch(C, .04, .96, v, v + .06, 16, 1, .03, DARK, STEEL);
  // spine: raised fairing from cockpit to engine, open machinery either side
  const spine = hull([[cz+cl*.4,.35,.3,0,cy+.18,3],[cz+cl*.4+1,.62,.5,0,[.98,1.3,.82][type],3],[.4,.7,.55,0,[1.1,1.55,.9][type],3.2],[1.7,.4,.35,0,[1.1,1.5,.85][type],3]]); sk.patch(spine, 0, 1, 0, 1, 14, 18, 0, SOOT); sk.plates(spine, r, [.02, .97, -.02, .52], .6, u => u > .82 ? L.trim : r() < .1 ? null : L.paint, .03);
  for (const s of [1, -1]) { for (const o of [0, .12]) g.push(tube(.05, .05, 2.7, o ? COPPER : STEEL, M(s*(.5 + o), [1.0, 1.36, .84][type] - o*.5, -.3), 8)); g.push(...greebles(r, .4, 2.6, 13, .34, mech, M(s*.72, [.92, 1.2, .78][type], -.2, 0, 0, -s*.25))); }
  // --- wings, port and starboard
  const W = [ [[1.0,.12,-1.9,2.5,.62],[2.7,-.02,-1.7,1.9,.42],[5.15,-.42,-4.0,-2.35,.14]],
    [[.7,.0,-2.6,2.3,.55],[2.4,-.15,-.5,2.6,.36],[4.5,-.95,1.7,3.3,.12]],
    [[1.4,-.42,-1.6,1.9,.42],[3.0,-.5,-1.2,1.9,.32],[4.6,-.5,-.6,1.8,.2]] ][type];
  const wingOn = (sec, plain) => { for (const s of [1, -1]) { const q = sec.map(([x, ...o]) => [x*s, ...o]); for (const top of [1, -1]) { const w = wing(q, top); sk.patch(w, 0, 1, 0, 1, 16, 10, 0, DARK);
      sk.plates(w, r, [.015, .99, .02, .97], .9, (u, v) => top < 0 ? (r() < .12 ? null : u > .76 ? L.trim : '#55585c') : u > .76 ? L.trim : u > .70 ? L.stripe : v > .84 ? '#3b3e43' : r() < .05 ? null : L.paint, .028, [.70, .76], [.84]); }
      const [x, y, a, b] = q.at(-1); if (!plain) glows.push([x, y, b + .05]); } };
  wingOn(W, type === 2);
  if (type === 0) for (const s of [1, -1]) { // canted winglets and wing-root intakes
    const w = [[s*5.1,-.45,-4.05,-2.3,.13],[s*5.45,.55,-3.3,-2.2,.07]]; for (const t of [1, -1]) { const q = wing(w, t); sk.patch(q, 0, 1, 0, 1, 4, 8, 0, DARK); sk.plates(q, r, [.02,.98,.03,.96], .6, u => u > .72 ? L.paint : L.stripe, .02, [.72]); } }
  if (type === 1) for (const s of [1, -1]) { const w = [[s*.4,.1,-6.0,-5.0,.14],[s*1.7,.3,-5.5,-4.9,.06]]; for (const t of [1, -1]) { const q = wing(w, t); sk.patch(q, 0, 1, 0, 1, 4, 6, 0, DARK); sk.plates(q, r, [.02,.98,.03,.96], .6, () => L.trim, .02); } }
  if (type === 2) { wingOn([[.9,1.05,-.4,1.9,.34],[2.8,1.35,-.1,1.9,.24],[4.6,1.3,.2,1.8,.16]], true); for (const s of [1, -1]) { const w = [[s*4.58,-.6,-1.0,1.9,.2],[s*4.78,.4,-.7,2.2,.24],[s*4.58,1.4,-.1,2.0,.18]]; for (const t of [1, -1]) { const q = wing(w, t); sk.patch(q, 0, 1, 0, 1, 10, 8, 0, DARK); sk.plates(q, r, [.01,.99,.02,.96], .8, u => Math.abs(u - .5) < .06 ? L.stripe : L.trim, .025, [.44, .56]); } glows.push([s*4.8, .4, 2.3]); } }
  // tail fin: one tall blade off the centre line on the Kestrel, twin blades on the Pike, a sail on the Hauler
  const fins = [[[1.15,.75,-.6,2.0,.26],[1.9,2.75,1.35,2.75,.09]], [[.45,1.2,-.4,1.9,.22],[1.25,2.6,1.5,2.7,.08]], [[0,.9,-1.7,1.9,.32],[0,3.3,.6,2.5,.1]]][type], fin = (sec, s) => { const q = sec.map(([x, ...o]) => [x*s + (x ? 0 : .001*s), ...o]); for (const t of [1, -1]) { const w = wing(q, t); sk.patch(w, 0, 1, 0, 1, 10, 8, 0, DARK); sk.plates(w, r, [.02,.99,.02,.96], .75, u => u > .8 ? L.stripe : u > .16 ? (type === 0 ? L.trim : L.paint) : L.trim, .025, [.16, .8]); nums.patch(w, .3, .72, .2, .86, 5, 5, .06, '#ffffff', null, (a, b) => [t * s > 0 ? b : 1 - b, a]); } glows.push([q[1][0], q[1][1], q[1][3] + .04]); };
  fin(fins, 1); if (type === 1) fin(fins, -1); if (type === 0) fin([[1.15,.72,.4,2.0,.2],[1.5,1.5,1.35,2.2,.08]], -1);
  { const w = wing(W.map(([x, ...o]) => [-x, ...o]), 1); nums.patch(w, .30, .62, .16, .80, 5, 6, .06, '#ffffff', null, (a, b) => [1 - a, 1 - b]); }
  // --- intakes, engines, machinery bay
  for (const s of [1, -1]) { const x = s * [1.55, 1.1, 1.75][type], y = [.55, .35, .5][type], N = hull([[-2.6,.95,.72,x,y,4],[-1.9,1.05,.82,x,y,4],[-.4,1.0,.78,x,y,3.6],[1.4,.6,.45,x*.95,y,3]]); sk.patch(N, 0, 1, 0, 1, 14, 20, 0, DARK); sk.plates(N, r, [.02,.98,-.05,.55], .7, u => u < .2 ? L.stripe : r() < .08 ? null : L.paint, .03, [.2]); sk.plates(N, r, [.05,.95,.55,.95], .8, () => '#4b4e52', .025);
    g.push(box(.74, .5, .3, SOOT, M(x, y, -2.52), 3)); for (let k = -2; k < 3; k++) g.push(box(.72, .03, .1, STEEL, M(x, y + k*.1, -2.66, .4), 3)); }
  const E = [ [[0,.25,3.9,1.08],[2.55,-.05,3.35,.46],[-2.55,-.05,3.35,.46]], [[0,1.05,3.7,.74],[0,-.52,3.7,.74],[2.1,-.25,3.55,.34],[-2.1,-.25,3.55,.34]], [[-1.12,.15,3.75,.80],[1.12,.15,3.75,.80]] ][type];
  for (const [x, y, z, k] of E) engine(g, bells, x, y, z, k, L, k < .6 ? 4.6 : 3.3);
  g.push(...greebles(r, 2.6, 1.0, 26, .36, mech, M(0, [.95, 1.3, .8][type], 1.35)), ...greebles(r, 2.2, 1.2, 20, .4, mech, M(0, [-.7, -.95, -.55][type], .7, Math.PI))); if (type === 2) for (let k = -2; k < 3; k++) g.push(tube(.05, .05, 1.6, k % 2 ? COPPER : STEEL, M(k*.09, .2 + k*.12, 2.4), 8));
  for (const s of [1, -1]) g.push(tube(.04, .02, 1.5, STEEL, M(s*[.42,.3,.8][type], -.22, [-6.6,-7.4,-6.2][type]), 8)); // nose probes

  const ship = new THREE.Group(), body = new THREE.Group(), add = (geo, mat, shadow) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = !!shadow; body.add(m); return m; }; ship.add(body);
  add(mergeGeometries([sk.geometry(), ...g]), paintMat, true); add(glass.geometry(), glassMat, true);
  add(nums.geometry(), new THREE.MeshStandardMaterial({ map: numberMat(L), transparent: true, color: type === 0 ? '#ffffff' : L.trim, roughness: .55, metalness: .1, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  const f = new THREE.Vector3(...L.flame), core = new THREE.Color();
  add(mergeGeometries(glows.map(p => new THREE.SphereGeometry(.075, 10, 8).scale(1, 1, 2.4).translate(...p))), new THREE.MeshBasicMaterial({ color: new THREE.Color(f.x*7 + .4, f.y*7 + .4, f.z*7 + .4) }));
  add(mergeGeometries(bells), bellMat(core));
  ship.jets = E.map(([x, y, z, k]) => { const s = k * .86, jet = new THREE.Mesh(JET, jetMat(f)); jet.position.set(x, y, z + .1 * k); jet.scale.set(s * .7, s * .7, s); jet.frustumCulled = false; jet.renderOrder = 5; body.add(jet); return jet; });
  ship.heat = (h, cut, t) => { const k = cut ? .06 + .25 * (Math.sin(t * 47) * Math.sin(t * 31) > .35) : 1, w = h * h; core.setRGB((.25 + f.x*1.7 + w*3.6) * k, (.18 + f.y*1.7 + w*2.0) * k, (.16 + f.z*1.7 + w*1.0) * k); }; ship.heat(0, 0, 0); // hotter engines burn towards white-orange
  ship.body = body; ship.flame = f; return ship;
}
const JET = new THREE.CylinderGeometry(1, 1, 1, 24, 24, true).rotateX(-Math.PI/2).translate(0, 0, .5); // z: 0 nozzle → 1 tip
// Plasma: a thin white-hot core, a coloured sheath, electric filaments winding around it and bright shock knots. PLUME sets its size.
export const PLUME = { width: .62, length: 3.5 };
const jetMat = f => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { t: { value: 0 }, power: { value: 0 }, tint: { value: f }, size: { value: new THREE.Vector2(PLUME.width, PLUME.length) } },
  vertexShader: `uniform float power,t; uniform vec2 size; varying float vz; varying vec3 vN,vV,q;
    void main(){ float z=position.z; vz=z; vec3 p=position; float pinch=1.+.16*(1.-z)*cos(z*34.-t*7.); p.xy*=size.x*mix(1.25,.06,pow(z,.6))*pinch; p.z*=size.y*(.3+power); q=vec3(position.xy,z);
      vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*vec3(position.xy,.05)); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float t,power; uniform vec3 tint; varying float vz; varying vec3 vN,vV,q;
    float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float arc(vec3 p){ return pow(1.-abs(2.*n(p)-1.),9.); }
    void main(){ float z=clamp(vz,0.,1.), f=abs(dot(normalize(vN),vV)), a=z*7.-t*11., c=cos(a), s=sin(a); vec2 w=mat2(c,-s,s,c)*q.xy;
      float fila=arc(vec3(w*1.7,z*5.-t*15.))+.7*arc(vec3(w*3.1+7.,z*9.-t*24.)), knots=pow(.5+.5*cos(z*34.-t*7.),5.)*(1.-z), fade=smoothstep(0.,.02,z)*pow(1.-z,1.5), rim=smoothstep(0.,.3,f);
      vec3 hue=tint*tint, edge=mix(hue,vec3(.30,.16,1.),.16); // every pilot keeps their colour, with a violet electric fringe
      vec3 col=edge*(.30*pow(f,1.4)+.42*(1.-f)*rim)+hue*(fila*2.6*rim+.9*f*f)+mix(tint,vec3(1.),.6)*pow(f,16.)*(.7+2.2*knots)+hue*knots*pow(f,3.)*1.4;
      gl_FragColor=vec4(col*fade*(.55+power)*(.9+.1*sin(t*90.)),1.); }` });
