// HDR scene → ambient occlusion → motion blur (camera reprojection from depth) → bloom → film grade.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
const VS = `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,1.,1.); }`;
export class Post {
  constructor(renderer) { this.r = renderer; const o = { type: THREE.HalfFloatType };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...o, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); this.mb = new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .561, .7, 1.0); this.prev = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.reset = true;
    this.aoA = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.aoB = this.aoA.clone(); this.aoStrength = 1.1;
    const DEPTH = `varying vec2 v; uniform sampler2D d; uniform vec2 nf,px; float lin(float z){ return nf.x*nf.y/(nf.y-z*(nf.y-nf.x)); }`;
    this.ao = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { d: { value: null }, nf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, tanv: { value: new THREE.Vector2() } }, vertexShader: VS,
      fragmentShader: DEPTH + `uniform vec2 tanv; vec3 pos(vec2 u){ float z=lin(texture2D(d,u).x); return vec3((u*2.-1.)*tanv*z,-z); }
        void main(){ vec3 p=pos(v); float dist=-p.z; if(dist>600.){ gl_FragColor=vec4(1.); return; }
          vec3 r=pos(v+vec2(px.x,0.))-p, l=p-pos(v-vec2(px.x,0.)), t=pos(v+vec2(0.,px.y))-p, b=p-pos(v-vec2(0.,px.y));
          vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b));
          float R=clamp(dist*.075,.9,7.), a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, o=0.; vec2 sr=R/(2.*tanv*dist);
          for(int i=0;i<14;i++){ float k=(float(i)+.5)/14.; vec2 q=vec2(cos(a),sin(a))*sr*k; a+=2.39996; vec3 w=pos(v+q)-p; float m=length(w); o+=max(0.,dot(n,w)/max(m,1e-4)-.12)*smoothstep(R*1.6,R*.4,m); }
          float f=1.-clamp(o/14.*2.7,0.,1.); gl_FragColor=vec4(mix(f,1.,smoothstep(250.,600.,dist))); }` }));
    this.aoBlur = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { d: { value: null }, a: { value: null }, nf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } }, vertexShader: VS,
      fragmentShader: DEPTH + `uniform sampler2D a; void main(){ float c=lin(texture2D(d,v).x), s=0., n=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 u=v+vec2(x,y)*px; float w=exp(-abs(lin(texture2D(d,u).x)-c)/(c*.02+.05)); s+=texture2D(a,u).r*w; n+=w; } gl_FragColor=vec4(s/n); }` }));
    this.blur = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c: { value: null }, d: { value: null }, inv: { value: new THREE.Matrix4() }, prev: { value: this.prev }, nf: { value: new THREE.Vector2() }, amt: { value: 1 }, t: { value: 0 }, ao: { value: null }, aos: { value: 1 }, taps: { value: 12 } }, vertexShader: VS,
      fragmentShader: `varying vec2 v; uniform sampler2D c,d,ao; uniform mat4 inv,prev; uniform vec2 nf; uniform float amt,t,aos,taps;
        vec4 shade(vec2 u){ vec4 x=texture2D(c,u); float o=max(0.,mix(1.,texture2D(ao,u).r,aos*(1.-smoothstep(.7,2.2,max(x.r,max(x.g,x.b)))))); return vec4(x.rgb*o,1.); } // lamps and flames stay bright
        float lin(float z){ return nf.x*nf.y/(nf.y-z*(nf.y-nf.x)); }
        void main(){ float z=texture2D(d,v).x, dist=lin(z); vec4 w=inv*vec4(v*2.-1.,z*2.-1.,1.); w/=w.w; vec4 p=prev*w; vec2 vel=p.w>0.?(v-(p.xy/p.w*.5+.5))*amt:vec2(0.);
          float keep=smoothstep(24.,48.,dist); vel*=keep; float l=length(vel); vel*=min(1.,.055/max(l,1e-5));
          float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+t)*43758.5453)-.5; vec4 s=shade(v); float n=1.;
          if(l>.0004) for(int i=0;i<12;i++){ if(float(i)>=taps) break; vec2 u=v+vel*((float(i)+.5+j)/taps-.5); float k=smoothstep(20.,40.,lin(texture2D(d,u).x)); s+=shade(u)*k; n+=k; }
          gl_FragColor=min(s/n,vec4(60.)); }` }));
    this.grade = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c: { value: null }, t: { value: 0 }, rush: { value: 0 }, hit: { value: 0 }, asp: { value: 1 } }, vertexShader: VS,
      fragmentShader: `varying vec2 v; uniform sampler2D c; uniform float t,rush,hit,asp;
        vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
        void main(){ vec2 q=v-.5; float r2=dot(q*vec2(min(asp,1.6),1.),q*vec2(min(asp,1.6),1.)); vec2 ca=q*r2*(.020+.016*rush+.04*hit);
          vec3 x=vec3(0.),wt=vec3(0.); float jit=fract(sin(dot(gl_FragCoord.xy,vec2(39.3,11.1)))*4375.5)-.5;
          for(int i=0;i<9;i++){ float k=(float(i)+jit*.8)/4.-1.; vec3 w=vec3(smoothstep(-.1,1.,k),max(0.,1.-abs(k)*1.6),smoothstep(-.1,1.,-k)); x+=texture2D(c,clamp(v+ca*k,0.,1.)).rgb*w; wt+=w; } x=x/wt*1.08; // smooth lens fringe, clean in the centre x*=1.-smoothstep(.12,1.05,r2)*.75;
          x=aces(x); float l=dot(x,vec3(.2126,.7152,.0722)); x+=(vec3(-.012,.012,.022)*(1.-smoothstep(0.,.45,l))+vec3(.030,.010,-.030)*smoothstep(.4,1.,l)); x=mix(vec3(l),x,1.10); x=mix(x,x*x*(3.-2.*x),.28);
          x=mix(x,vec3(.75,.12,.05),hit*.22*smoothstep(.05,.5,r2)); x=max(x,0.); x=mix(x*12.92,1.055*pow(x,vec3(1./2.4))-.055,step(.0031308,x));
          x+=(fract(sin(dot(gl_FragCoord.xy+fract(t)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.032; gl_FragColor=vec4(x,1.); }` })); }
  quality(q) { this.aoOn = q.ao; this.blur.material.uniforms.taps.value = q.blur; if (this.scene.samples !== q.msaa) { this.scene.samples = q.msaa; this.scene.dispose(); } }
  size(w, h) { const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); this.aoA.setSize(hw, hh); this.aoB.setSize(hw, hh); this.ao.material.uniforms.px.value.set(1 / hw, 1 / hh); this.aoBlur.material.uniforms.px.value.set(1 / hw, 1 / hh); this.scene.setSize(w, h); this.mb.setSize(w, h); this.bloom.setSize(w, h); this.grade.material.uniforms.asp.value = w / h; }
  render(scene, cam, dt, t, rush, hit) { const { r, blur, grade } = this; r.setRenderTarget(this.scene); r.render(scene, cam);
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.reset) { this.prev.copy(this.vp); this.reset = false; }
    const o = this.ao.material.uniforms, q = this.aoBlur.material.uniforms, th = Math.tan(cam.fov * Math.PI / 360); o.d.value = q.d.value = this.scene.depthTexture; o.nf.value.set(cam.near, cam.far); q.nf.value.copy(o.nf.value); o.tanv.value.set(th * cam.aspect, th); q.a.value = this.aoA.texture;
    if (this.aoOn) { r.setRenderTarget(this.aoA); this.ao.render(r); r.setRenderTarget(this.aoB); this.aoBlur.render(r); }
    const u = blur.material.uniforms; u.ao.value = this.aoB.texture; u.aos.value = this.aoOn ? this.aoStrength : 0; u.c.value = this.scene.texture; u.d.value = this.scene.depthTexture; u.inv.value.copy(this.vp).invert(); u.nf.value.set(cam.near, cam.far); u.amt.value = Math.min(2, .6 / 60 / Math.max(dt, .001)); u.t.value = t % 10;
    r.setRenderTarget(this.mb); blur.render(r); this.prev.copy(this.vp); this.bloom.render(r, null, this.mb, dt, false);
    const g = grade.material.uniforms; g.c.value = this.mb.texture; g.t.value = t; g.rush.value = rush; g.hit.value = hit; r.setRenderTarget(null); grade.render(r); }
}
