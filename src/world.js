// The stage every track shares (lights, sky, gates). Scenery: Breaker's Yard is in yard.js, Meridian in ark.js.
import * as THREE from 'three';
import { mergeGeometries, box, tube, loft, greebles, M, rng } from './kit.js';
import { TUNE } from './sim.js';
import { buildArk } from './ark.js';
import { buildYard } from './yard.js';
import { buildFrost } from './frost.js';
import { buildCity } from './city.js';
import { buildHelion } from './helion.js';
import { buildTwists } from './twists.js';
export const SUN = new THREE.Vector3(.62, .46, -.64).normalize();
export const GL_NOISE = `float h(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
  float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}`;

// The nebula is ray-marched through a 3D density field once, into a cube map that is both the sky and the light source.
export function sky(renderer, look = {}) {
  const c3 = a => ({ value: new THREE.Vector3(...a) }), cool = look.cool || [.03,.26,.27], warm = look.warm || [.80,.30,.10], seed = look.seed || [3.7,1.2,8.4];
  const s = new THREE.Scene(), mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN }, cool: c3(cool), warm: c3(warm), seed: c3(seed) },
    vertexShader: `varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 d; uniform vec3 sun,cool,warm,seed; ${GL_NOISE}
      void main(){ vec3 r=normalize(d); float sd=max(dot(r,sun),0.); vec3 c=vec3(.004,.010,.016); float T=1.; vec3 acc=vec3(0.);
        for(int i=0;i<36;i++){ float t=.6+float(i)*.085; vec3 p=r*t*2.1+seed; vec3 w=p+1.5*vec3(n(p*1.3),n(p*1.3+9.),n(p*1.3+17.));
          float a=fbm(w*1.15); float band=exp(-pow(r.y*1.5+r.x*.45-.12,2.)*2.2); float q=smoothstep(.52,.86,a+band*.15)*1.5; if(q>.001){
            float lit=clamp(fbm(w*1.15+sun*.35)*-1.6+1.25,0.,1.); float hue=n(p*.9+30.);
            vec3 e=mix(cool,warm,smoothstep(.38,.68,hue)); e=mix(e,vec3(.85,.72,.48),pow(sd,3.)*.7); 
            float k=1.-exp(-q*.17); acc+=T*k*e*(.09+lit*lit*.85)*(.70+.6*pow(sd,3.)); T*=1.-k*.9; } }
        c+=acc; c+=vec3(1.,.72,.42)*(pow(sd,14.)*.10+pow(sd,160.)*.55); gl_FragColor=vec4(c,1.); }` });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), mat));
  const rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(.1, 50, rt).update(renderer, s);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(rt.texture).texture;
  const r = rng(5), n = 4200, p = new Float32Array(n*3), c = new Float32Array(n*3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.set(r()*2-1, r()*2-1, r()*2-1); if (v.length() > 1) { i--; continue; } v.setLength(26000).toArray(p, i*3); const b = .25 + 3.2 * r()**9, w = r(); c.set([b*(.75+w*.4), b*.9, b*(1.2-w*.4)], i*3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false })); stars.frustumCulled = false;
  const sun = new THREE.Mesh(new THREE.CircleGeometry(700, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(26, 20, 13), fog: false })); sun.position.copy(SUN).multiplyScalar(24000);
  const far = new THREE.Group(); far.add(stars, sun); sun.lookAt(0, 0, 0); return { far, background: rt.texture, env };
}
// The sun has two shadow maps. Light 0 is sharp and follows the player; light 1 gives no light, only a wide map for everything further out.
const SHADE = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
if (!THREE.ShaderChunk.lights_fragment_begin.includes(SHADE)) console.error('three.js shadow code changed: wide shadows are off');
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(SHADE, `
  #if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
  if ( receiveShadow ) { vec2 e0 = abs( vDirectionalShadowCoord[ 0 ].xy - .5 ), e1 = abs( vDirectionalShadowCoord[ 1 ].xy - .5 ); float k0 = 1. - smoothstep( .43, .49, max( e0.x, e0.y ) ), k1 = 1. - smoothstep( .40, .49, max( e1.x, e1.y ) ), sh = 1.;
    if ( k1 > 0. ) sh = mix( 1., getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1., directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), k1 );
    if ( k0 > 0. ) sh = min( sh, mix( 1., getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, 1., directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] ), k0 ) );
    directLight.color *= sh; }
  #endif`);
const axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), upY = new THREE.Vector3(0, 1, 0), upZ = new THREE.Vector3(0, 0, 1), snapT = new THREE.Vector3();
function sunLight(half, size, normalBias, bias, radius, intensity) { const l = new THREE.DirectionalLight('#ffe2b8', intensity); l.castShadow = true; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 5, far: 760 }); Object.assign(l.shadow, { normalBias, bias, radius }); const texel = half * 2 / size;
  l.aim = (p, dir = SUN) => { axisX.crossVectors(Math.abs(dir.y) > .9 ? upZ : upY, dir).normalize(); axisY.crossVectors(dir, axisX); const x = p.dot(axisX), y = p.dot(axisY); l.target.position.copy(p).addScaledVector(axisX, Math.round(x / texel) * texel - x).addScaledVector(axisY, Math.round(y / texel) * texel - y); l.position.copy(l.target.position).addScaledVector(dir, 380); }; return l; } // whole-texel steps stop shadow edges from crawling

// Drifting debris is only drawn into the wide map; ships only into the sharp one (the wide map refreshes every third frame, so their shadows would lag).
let wideCam = null;
export const wideOnly = q => { const n = q.count; q.onBeforeShadow = (r, o, c, sc) => { if (sc !== wideCam) q.count = 0; }; q.onAfterShadow = () => { q.count = n; }; };
export const sharpOnly = m => { m.onBeforeShadow = (r, o, c, sc, g) => { if (sc === wideCam) g.setDrawRange(0, 0); }; m.onAfterShadow = (r, o, c, sc, g) => g.setDrawRange(0, Infinity); };

// Lights and fog are made once. Whichever track is being shown drives them.
export function buildStage(renderer, scene) {
  const sun = sunLight(36, 2048, .05, -.00012, 1.6, 5.2), wide = sunLight(190, 2048, .3, -.0005, 1.5, 0); wideCam = wide.shadow.camera; wide.shadow.autoUpdate = false; scene.add(sun, sun.target, wide, wide.target); const fill = new THREE.DirectionalLight('#8fd0d6', .55), glow = new THREE.PointLight('#ff6a1c', 0, 170, 1.1); scene.add(fill, fill.target, glow); scene.fog = new THREE.FogExp2('#0d2a30', .00075);
  const S = { renderer, scene, sun, wide, fill, glow, reach: 1, wideEvery: 3, worlds: [], show(w) { for (const q of S.worlds) q.root.visible = q === w; scene.background = w.background; scene.environment = w.env; w.enter(); } }; return S;
}
const BUILD = { yard: buildYard, meridian: buildArk, hoarfrost: buildFrost, ninth: buildCity, helion: buildHelion };
export function buildWorld(S, track, race) { const root = new THREE.Group(); root.visible = false; S.scene.add(root); const w = BUILD[track.def.id](S, root, track, race), twists = buildTwists(root, w.frame, track, race), update = w.update; Object.assign(w, { root, track, update(s, eye, dt, detail, cam, now = race) { update.call(w, s, eye, dt, detail, cam, now); twists(s, dt, now); } }); S.worlds.push(w); return w; }

// Hexagonal collars with work lights, and the green rings of the repair lanes.
export function buildGates(I, mat, frame, race, [A, B, DK, ACCENT]) {
  // Gates: hexagonal crane collars with work lights.
  const R = TUNE.gateR + 1.6, hex = [], strips = [], q = rng(4);
  for (let k = 0; k < 6; k++) { const t = k / 6 * Math.PI * 2, m = M(Math.cos(t)*R, Math.sin(t)*R, 0, 0, 0, t - Math.PI/2);
    hex.push(loft([[1.5, 14.4, 1.5], [.9, 15.2, 2.3], [-.9, 15.2, 2.3], [-1.5, 14.4, 1.5]], k % 3 ? A : ACCENT, .22, 8, m), ...greebles(q, 12, 2, 12, 1.2, [DK, A, B, ACCENT], m.clone().multiply(M(0, 1.1, 0))));
    const j = t + Math.PI/6, jr = R / Math.cos(Math.PI/6); hex.push(tube(1.5, 1.5, 3.6, DK, M(Math.cos(j)*jr, Math.sin(j)*jr, 0), 12));
    for (const x of [-4, 0, 4]) strips.push(new THREE.BoxGeometry(3.1, .3, .5).translate(x, -1.25, 1.0).applyMatrix4(m)); }
  for (const s of [1, -1]) hex.push(box(1.6, 22, 1.2, DK, M(s*7, 25, 0, 0, 0, s*.12), 8));
  const gm = race.gates.map(g => frame(g.s, g.x, g.y)); I(mergeGeometries(hex), mat.plate, gm);
  const gateLights = I(mergeGeometries(strips), new THREE.MeshBasicMaterial({ fog: false }), gm, false); gm.forEach((_, i) => gateLights.setColorAt(i, new THREE.Color(1, 1, 1)));

  // Repair lanes: green rings hugging the wall.
  const rings = []; for (const l of race.lanes) for (let s = l.a; s <= l.b; s += 34) rings.push(frame(s, l.x, l.y));
  I(new THREE.TorusGeometry(TUNE.laneR + .4, .16, 6, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(.10, 1.35, .30), fog: false }), rings, false);

  return gateLights;
}
