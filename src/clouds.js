// A sea of cloud seen from above. Its shape is painted once into a tiling height map (round heads on top of round heads, hollows between them) together with
// the moon's shadows across it. A mesh that follows the camera lies just over that shape, and each pixel then steps a short way down into the cloud, so edges are soft and have depth.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const TILE = 2300, TALL = 152, LOW = -32; // metres across one tile, from hollow to crown, and where the hollows lie against the base height
const LIB = `varying vec2 v; vec2 h2(vec2 p,float w,float k){ p=mod(p,w)+k; vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
  float vn(vec2 p,float w,float k){ p*=w; vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i,w,k).x,h2(i+vec2(1,0),w,k).x,f.x),mix(h2(i+vec2(0,1),w,k).x,h2(i+vec2(1,1),w,k).x,f.x),f.y); }
  float dome(vec2 p,float w,float k){ p*=w; vec2 i=floor(p),f=fract(p); float s=0.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y), c=h2(i+g,w,k), d=g+c-f; float r=.72+.5*h2(i+g,w,k+9.).x, q=max(1.-dot(d,d)/(r*r),0.); s+=exp(9.*q*(.55+.45*c.y)); } return log(s)/9.-.18; }
  float shape(vec2 p){ vec2 a=p+(vec2(vn(p,9.,3.),vn(p,9.,5.))-.5)*.085+(vec2(vn(p,31.,7.),vn(p,31.,8.))-.5)*.020; float big=vn(p,3.,1.)*.6+vn(p,6.,2.)*.4, m=smoothstep(.22,.70,big);
    float d1=dome(a,7.,11.), d2=dome(a+.13,17.,12.), d3=dome(a+.37,41.,13.), d4=dome(a+.71,97.,14.), d5=dome(a+.19,211.,15.); float s=d1*(.35+.65*m)*.62+m*.10; float puff=smoothstep(.05,.45,s); s+=d2*.25*(.25+.75*puff); s+=d3*.115*(.3+.7*puff); s+=d4*.050*(.4+.6*puff); s+=d5*.021; return clamp(s-.06,0.,1.1); }`;
let made;
function paint(renderer, sun) { if (made) return made; const old = renderer.getRenderTarget(), size = 1024;
  const pass = (type, body, uniforms = {}) => { const rt = new THREE.WebGLRenderTarget(size, size, { type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
    const q = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: LIB + body })); renderer.setRenderTarget(rt); q.render(renderer); q.material.dispose(); q.dispose(); return rt.texture; };
  const high = pass(THREE.HalfFloatType, 'void main(){ gl_FragColor=vec4(shape(v),0.,0.,1.); }');
  // r: moonlight that arrives (soft-edged), g: how open to the sky, b and a: wisps
  const light = pass(THREE.UnsignedByteType, `uniform sampler2D m; uniform vec3 sun; float H(vec2 p,float l){ return textureLod(m,p,l).r*${TALL}.; } void main(){ float h=H(v,0.), s=1.; vec2 d=sun.xz/length(sun.xz); float up=sun.y/length(sun.xz); for(int i=1;i<48;i++){ float t=3.+float(i*i)*.20+float(i)*1.6; float o=H(v+d*t/${TILE}.,min(3.,t*.02))-(h+t*up); s=min(s,1.-smoothstep(-.10*t-1.,.06*t+1.,o)); }
    float a=0.; for(int i=0;i<36;i++){ float q=float(i)*2.39996, r=5.*pow(1.105,float(i)); float o=H(v+vec2(cos(q),sin(q))*r/${TILE}.,log2(1.+r*.09))-h; a+=clamp(o/r,0.,1.); } gl_FragColor=vec4(s,clamp(1.-a/36.*2.1,0.,1.),vn(v,64.,21.)*.5+vn(v,140.,22.)*.3+vn(v,300.,23.)*.2,vn(v,24.,24.)*.6+vn(v,70.,25.)*.4); }`, { m: { value: high }, sun: { value: sun } });
  renderer.setRenderTarget(old); return made = { high, light }; }

// ways: the stretches where the course passes through the cloud, each a list of points. The cloud opens around them.
export function cloudSea(renderer, { y, sun, time, fog, ways }) {
  const { high, light } = paint(renderer, sun), R = 200, A = 288, pos = new Float32Array((R + 1) * (A + 1) * 3), idx = [];
  for (let i = 0, k = 0; i <= R; i++) { const r = i ? 6 * (7600 / 6) ** ((i - 1) / (R - 1)) : 0; for (let j = 0; j <= A; j++) { const a = j / A * Math.PI * 2; pos[k++] = Math.cos(a) * r; pos[k++] = 0; pos[k++] = Math.sin(a) * r; } }
  for (let i = R - 1; i >= 0; i--) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } // far rings first, so soft near edges blend over what is behind them
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const COMMON = `uniform sampler2D high; uniform float t; float top(vec2 p,float l){ vec2 u=p/${TILE}.+vec2(t*.0011,t*.0004); return ${y + LOW}.+textureLod(high,u,l).r*${TALL}.+(textureLod(high,p/9100.+.31,4.).r-.35)*36.; } float under(float h,float c){ float k=max(26.-abs(h-c),0.)/26.; return min(h,c)-k*k*6.5; }`;
  const legs = ways.flatMap(w => w.slice(1).map((b, i) => [w[i], b])), vec = ps => ps.map(p => new THREE.Vector3(...p));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: { high: { value: high }, lit: { value: light }, t: time, la: { value: vec(legs.map(l => l[0])) }, lb: { value: vec(legs.map(l => l[1])) }, sun: { value: sun }, fogC: { value: new THREE.Color(...fog) } },
    vertexShader: `varying vec3 P; varying float cap; uniform vec3 la[${legs.length}],lb[${legs.length}]; ${COMMON} void main(){ vec3 p=vec3(position.x+cameraPosition.x,0.,position.z+cameraPosition.z); float r=length(position.xz), l=clamp(log2(1.+r*.010),0.,6.); cap=1e4; for(int i=0;i<${legs.length};i++){ vec2 a=la[i].xz, q=lb[i].xz-a; float k=clamp(dot(p.xz-a,q)/dot(q,q),0.,1.), c=mix(la[i].y,lb[i].y,k), o=max(length(p.xz-a-q*k)-46.,0.); cap=min(cap,c-40.-max(${y + 62}.-c,0.)*2.4+o*.55+o*o*.0016); } p.y=under(top(p.xz,l),cap)+5.+min(r*.006,16.); P=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec3 P; varying float cap; uniform sampler2D lit; uniform vec3 sun,fogC; ${COMMON}
      void main(){ vec3 e=P-cameraPosition; float d=length(e); vec3 v=e/d; float lod=max(log2(d*.0011/max(-v.y,.18)),1.25), ds=2.2+d*.0035, soft=4.5+d*.006, j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 p=P+v*(ds*j-mod(d,ds)); float T=1., w=0.; vec3 c=vec3(0.);
        for(int i=0;i<14;i++){ float h0=top(p.xz,lod), h=under(h0,cap), deep=h-p.y; vec2 u=p.xz/${TILE}.+vec2(t*.0011,t*.0004); if(deep>-soft){ vec4 m=textureLod(lit,u,lod); float wisp=textureLod(lit,p.xz/410.+vec2(t*.004,p.y*.004),max(lod-1.,0.)).b; float dens=clamp((deep+soft*(wisp*1.5-.75))/soft,0.,1.); if(dens>.01){ float a=1.-exp(-dens*ds*.24);
              float q=3.+d*.004; vec3 n=normalize(vec3(h0-top(p.xz+vec2(q,0.),lod),q,h0-top(p.xz+vec2(0.,q),lod))); float face=dot(n,sun), tall=clamp((p.y-${y + LOW}.)/${TALL}.,0.,1.);
              float moon=m.r*(smoothstep(-.35,.95,face)*.92+.08)*exp(-max(deep,0.)*.05); float ahead=max(dot(v,sun),0.);
              vec3 k=vec3(.47,.55,.74)*moon*(.62+.75*pow(ahead,5.)*(1.-dens*.6)); k+=vec3(.034,.054,.112)*(.10+1.15*m.g*m.g)*(.55+.45*n.y);
              vec3 city=mix(vec3(.95,.34,.30),vec3(.20,.52,.62),smoothstep(.35,.65,textureLod(high,p.xz/5200.+.6,5.).r)); k+=city*.26*pow(1.-tall,3.)*smoothstep(.50,.12,m.g*.35+tall)*(.5+wisp);
              c+=T*a*k; w+=T*a; T*=1.-a; if(T<.03) break; } }
          p+=v*(ds+max(-deep-soft*1.3,0.)*.8); ds*=1.09; }
        float al=1.-T; c=(c+vec3(.17,.21,.31)*.08)/(w+.08); al=mix(al,1.,smoothstep(50.,130.,d)*smoothstep(.0,-.012,v.y)); al*=smoothstep(${y - 125}.,${y - 72}.,P.y); if(al<.02) discard; // deep in an opening the streets show through
        c=mix(c,fogC,1.-exp(-d*.00019)); al*=smoothstep(4.,40.,d)*smoothstep(7500.,5000.,d); gl_FragColor=vec4(c,al); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 3; mesh.frustumCulled = false; return mesh; }
