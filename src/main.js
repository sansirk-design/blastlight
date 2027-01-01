import * as THREE from 'three';
import { Track, Race, TUNE, TRACKS } from './sim.js';
import { buildStage, buildWorld, sharpOnly } from './world.js';
import { buildShip, LIVERY, CLASSES } from './ships.js';
import { Berth } from './menu.js';
import { Post } from './post.js';
import { Sound } from './audio.js';
import { Quality } from './quality.js';
import { Jukebox } from './jukebox.js';
const $ = q => document.querySelector(q), clamp = THREE.MathUtils.clamp, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const params = new URLSearchParams(location.search);

await document.fonts.load('40px Blastlight').catch(() => {}); // the race numbers on the menu are drawn with it
const renderer = new THREE.WebGLRenderer({ canvas: $('canvas'), powerPreference: 'high-performance', antialias: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(72, 1, .8, 42000), post = new Post(renderer), sound = new Sound();
const tracks = TRACKS.map(d => new Track(d)), stage = buildStage(renderer, scene), worlds = []; // a world is built the first time its track is needed
let picked = Math.min(TRACKS.length - 1, +localStorage.getItem('scraplight.track') || 0), current, track, race, world;
function load(i) { current = i; track = tracks[i]; race = new Race(track); world = worlds[i] ||= buildWorld(stage, track, race); stage.show(world); }
load(picked);
// Eight hulls, eight racers. Taking someone else's ship swaps it with yours: crew[racer] = hull, and the same table reads backwards.
const crew = LIVERY.map((_, i) => i), hulls = LIVERY.map((_, i) => { const s = buildShip(i); s.traverse(o => { if (o.castShadow) sharpOnly(o); }); scene.add(s); return s; }), ships = [...hulls], paintOf = r => LIVERY[crew[r.id]].paint;
function assign(hull) { crew.forEach((_, i) => crew[i] = i); crew[0] = hull; crew[hull] = 0; crew.forEach((h, i) => ships[i] = hulls[h]); }

// ---- engine trails, sparks and drifting dust
const soft = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 1; const x = c.getContext('2d'), g = x.createLinearGradient(0,0,64,0); g.addColorStop(0, '#000'); g.addColorStop(.5, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0,0,64,1); return new THREE.CanvasTexture(c); })();
const TN = 12, trails = hulls.map(s => { const g = new THREE.BufferGeometry(), a = new Float32Array(TN*6), c = new Float32Array(TN*6), ix = []; for (let i = 0; i < TN; i++) { const f = (1 - i/(TN-1))**2 * .7 * Math.min(1, i/3); for (let k = 0; k < 2; k++) c.set([s.flame.x*f, s.flame.y*f, s.flame.z*f], (i*2+k)*3); if (i < TN-1) ix.push(i*2, i*2+1, i*2+2, i*2+1, i*2+3, i*2+2); }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: TN }, () => [0,.5,1,.5]).flat(), 2)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: soft, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; scene.add(m); return { m, pts: [], left: 0 }; });
const SN = 360, sp = { p: new Float32Array(SN*3), c: new Float32Array(SN*3), v: Array.from({ length: SN }, () => new THREE.Vector3()), life: new Float32Array(SN), i: 0 };
const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp.p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sp.c, 3));
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16,16,0,16,16,16); g.addColorStop(0, '#fff'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0,0,32,32); return new THREE.CanvasTexture(c); })();
const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ size: .8, map: dot, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sparks.frustumCulled = false; scene.add(sparks);
const DN = 900, dp = new Float32Array(DN*3).map(() => (Math.random() - .5) * 320), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: .5, map: dot, color: new THREE.Color(1.5, 1.35, 1.1), transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); dust.frustumCulled = false; scene.add(dust);
const tmp = new THREE.Vector3(), t2 = new THREE.Vector3(), side = new THREE.Vector3();
function spray(at, vel, n, color, spread) { for (let k = 0; k < n; k++) { const i = sp.i = (sp.i + 1) % SN; at.toArray(sp.p, i*3); sp.v[i].randomDirection().multiplyScalar(spread * (.3 + Math.random())).addScaledVector(vel, .75 + Math.random() * .25); sp.life[i] = .35 + Math.random() * .6; sp.v[i].col = color; } }

// ---- input: keyboard, gamepad, touch
let dashReq = 0; const keys = new Set(), touch = { id: null, x: 0, y: 0, dx: 0, dy: 0, boost: false }; let state = 'title', paused = false;
const TAKE = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
addEventListener('keydown', e => { if (TAKE.includes(e.code) && state !== 'title' && !paused && state !== 'end') e.preventDefault(); if (e.repeat || document.querySelector('dialog[open]')) return; if (intro) { if (!/^(Escape|Meta|Alt|Control|Shift|Tab)/.test(e.code)) { e.preventDefault(); wake(); } return; } keys.add(e.code); if (state === 'title' && berth.step_ !== 'home' && !(e.target.type === 'radio' && e.code.startsWith('Arrow'))) { const d = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'); if (d && /^(Key[AD]|Arrow(Left|Right))$/.test(e.code)) berth.step_ === 'ship' ? berth.step(d) : berth.stepTrack(d); } if (e.code === 'KeyQ' || e.code === 'KeyE') dashReq = e.code === 'KeyQ' ? -1 : 1;
  if (e.code === 'KeyM') mute();
  if (state === 'title') { if (e.code === 'Escape' || e.code === 'Backspace') return back(); if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); return next(); } const v = down('ArrowDown', 'KeyS') - down('ArrowUp', 'KeyW'); if (juke.open) { const d = down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA'); if (d && e.target.type !== 'range') juke.seek(juke.el.currentTime + d * 5); if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); juke.toggle(); } }
    if (v && berth.step_ === 'home') { if (juke.open) e.preventDefault(); const b = juke.open ? juke.rows : [...document.querySelectorAll('#home-step nav button')]; b[(b.indexOf(document.activeElement) + v + b.length) % b.length].focus(); sound.ui('hover'); } }
  if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') { if (state !== 'race') begin(); else if (paused) pause(false); } if (e.code === 'KeyR' && state === 'race') begin(); if ((e.code === 'Escape' || e.code === 'KeyP') && state === 'race') pause(!paused); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (state === 'race' && !params.has('test')) pause(true); });
const cv = renderer.domElement; cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; if (touch.id == null) Object.assign(touch, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); else touch.boost = true; });
addEventListener('pointermove', e => { if (e.pointerId === touch.id) { touch.dx = clamp((e.clientX - touch.x) / 60, -1, 1); touch.dy = clamp((touch.y - e.clientY) / 60, -1, 1); } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerId === touch.id) Object.assign(touch, { id: null, dx: 0, dy: 0 }); else if (e.pointerType !== 'mouse') touch.boost = false; });
const down = (...k) => k.some(q => keys.has(q)) ? 1 : 0, stick = { x: 0, y: 0 }; let padNav = 0, padStart = false, padDash = false;
function read(dt) { let x = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'), y = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown'), boost = down('Space') > 0, brake = down('ShiftLeft', 'ShiftRight') > 0; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  const g = navigator.getGamepads?.().find(Boolean); if (g) { const dz = v => Math.abs(v) < .14 ? 0 : v; x += dz(g.axes[0]); y -= dz(g.axes[1]); boost ||= g.buttons[0].pressed || g.buttons[7]?.value > .3; brake ||= g.buttons[1].pressed || g.buttons[6]?.value > .3; const db = (g.buttons[5]?.pressed ? 1 : 0) - (g.buttons[4]?.pressed ? 1 : 0); if (db && !padDash) dashReq = db; padDash = !!db; const s = g.buttons[9]?.pressed; if (s && !padStart) state === 'race' ? pause(!paused) : state === 'title' ? next() : begin(); padStart = s;
    const p = i => g.buttons[i]?.pressed ? 1 : 0, nav = p(0) ? 'next' : p(1) ? 'back' : p(15) - p(14); if (state === 'title' && nav && !padNav) { if (nav === 'next') next(); else if (nav === 'back') back(); else if (juke.open) juke.skip(nav); else if (berth.step_ === 'ship') berth.step(nav); else if (berth.step_ === 'track') berth.stepTrack(nav); } padNav = nav; }
  x = clamp(x + touch.dx, -1, 1); y = clamp(y + touch.dy, -1, 1); stick.x = damp(stick.x, x, 11, dt); stick.y = damp(stick.y, y, 11, dt); const dash = dashReq; dashReq = 0; return { x: stick.x, y: stick.y, boost: boost || touch.boost, brake, dash }; }

// ---- race flow and HUD
const fmt = t => t == null ? '–' : `${Math.floor(t/60)}:${(t%60).toFixed(2).padStart(5, '0')}`, ord = n => ['1st', '2nd', '3rd'][n-1] || n + 'th';
const bestOf = i => +localStorage.getItem(TRACKS[i].best) || null; let msgT = 0, gateState = [], hit = 0, rush = 0, clock = 0, count = 9, endWait = 0;
const say = (a, b = '', t = 1.4) => { $('#msg b').textContent = a; $('#msg span').textContent = b; $('#msg').classList.add('on'); msgT = t; };
function show(n) { document.body.dataset.state = n; }
function setup() { race = new Race(track); gateState = race.gates.map(() => 0); trails.forEach(t => t.pts.length = 0); count = 9; stick.x = stick.y = 0; camS.init = false; post.reset = true; hit = 0; }
function begin() { sound.start(); sound.ui('start'); sound.restart(); wake(true); wipe(); berth.leave(); setup(); state = 'race'; paused = false; endWait = 0; $('#msg').classList.remove('on'); show('race'); document.activeElement?.blur(); }
function pause(p) { if (p !== paused) sound.ui(p ? 'pause' : 'resume'); paused = p; show(p ? 'pause' : 'race'); if (p) $('#resume').focus({ preventScroll: true }); sound.update(0, false, !p); }
const best = () => { const t = bestOf(picked); berth.best(t ? fmt(t) : 'None yet'); };
function pickTrack(i) { picked = i; localStorage.setItem('scraplight.track', i); best(); }
function mute() { sound.start(); sound.mute(); if (!sound.muted) sound.ui('on'); $('#mute').textContent = sound.muted ? 'Off' : 'On'; $('#mute').setAttribute('aria-pressed', !sound.muted); }
// The main menu plays over a live race flown by the computer. It joins a few seconds in, already at speed.
let busy = false, intro = false;
// Browsers keep a page silent until the first click or key press. Where that applies, an opening screen asks for one, so the music and the menu arrive together.
function wake(quiet) { if (!intro) return; intro = false; document.body.classList.remove('intro'); if (quiet) return; sound.start(); sound.ui('start'); wipe(); $('#play').focus({ preventScroll: true }); }
addEventListener('click', e => { if (intro) { e.stopPropagation(); e.preventDefault(); wake(); } }, true);
// A dark slab with lit edges sweeps off to the right. What is underneath is already live, so nothing waits for it.
function wipe() { const w = $('#wipe'); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); }
// Draws one copy of everything once while the loading text is up, so nothing has to be prepared the first time it comes into view mid-race.
function warm() { const was = []; for (const top of [world.root, ...hulls]) top.traverse(o => { was.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh) o.count = Math.min(1, o.count); });
  stage.wide.shadow.needsUpdate = true; renderer.setRenderTarget(post.scene); renderer.render(scene, cam); renderer.setRenderTarget(null); for (const [o, v, f, c] of was) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; } }
function demo() { setup(); berth.leave(); race.t = 0; race.racers[0].auto = true; for (let i = 0; i < 700; i++) race.step(.01); race.events.length = 0; }
function go(step, on = true) { sound.start(); if (!busy) sound.ui(on ? 'next' : 'back'); if (!busy && (step === 'home' || berth.step_ === 'home')) wipe();
  if (step === 'ship') sound.preload(TRACKS[picked].id);
  const move = () => { if (step === 'home') demo(); post.reset = true; berth.go(step); };
  if (picked === current || step === 'track') return move();
  if (worlds[picked]) { load(picked); return move(); }
  // First visit: building takes a moment, so say so before the page goes busy.
  if (busy) return; busy = true; $('#load').textContent = `Building ${TRACKS[picked].name}…`; document.body.classList.remove('ready');
  setTimeout(() => { load(picked); warm(); busy = false; move(); tick(1 / 60); document.body.classList.add('ready'); }, 60); }
function next() { if (intro) return wake(); if (juke.open) return juke.toggle(); if (busy) return; berth.step_ === 'home' ? go('track') : berth.step_ === 'track' ? go('ship') : begin(); }
function back() { if (juke.open) return jukebox(false); if (berth.step_ !== 'home') go(berth.step_ === 'ship' ? 'track' : 'home', false); }
// The Jukebox sits over the same live race as the main menu, so only the page changes.
function jukebox(on) { if (busy || on === juke.open) return; sound.start(); sound.ui(on ? 'next' : 'back'); wipe(); on ? juke.enter() : juke.leave(); document.body.dataset.step = on ? 'jukebox' : 'home'; (on ? juke.rows[juke.i] : $('#jukebox')).focus({ preventScroll: true }); }
function title(step = 'home') { juke.leave(); step === 'home' ? demo() : setup(); berth.enter(step); document.querySelector('dialog[open]')?.close(); state = 'title'; paused = false; show('title'); best(); }
function results() { state = 'end'; const o = race.order(), me = race.racers[0], pos = o.indexOf(me) + 1, old = bestOf(current), rec = !old || me.finish < old; if (rec) localStorage.setItem(TRACKS[current].best, me.finish);
  $('#place').textContent = pos === o.length ? 'Last one home' : [track.def.id === 'yard' ? 'First out of the yard' : 'First home', 'Second by a rivet', 'Third across'][pos-1] || `${ord(pos)} of ${o.length}`; $('#table').innerHTML = o.map((r, i) => `<li class="${r.id ? '' : 'me'}" style="--c:${paintOf(r)}"><i>${i+1}</i><b>${r.id ? r.name : 'You'}</b><span>${r.finish ? fmt(r.finish) : `${Math.round((track.length * TUNE.laps - r.s))} m back`}</span></li>`).join('');
  $('#stats').textContent = `${rec ? 'New best time. ' : ''}Best lap ${fmt(me.bestLap)}. Longest gate streak ${me.best}. ${me.hits === 1 ? '1 crash' : me.hits + ' crashes'}.`; show('end'); $('#again').focus({ preventScroll: true }); }
document.querySelectorAll('.dash button').forEach((b, i) => b.addEventListener('pointerdown', e => { e.preventDefault(); dashReq = i ? 1 : -1; }));
for (const [b, d] of [['#help', '#guide'], ['#set', '#settings']]) { $(b).onclick = () => { sound.start(); sound.ui('open'); $(d).showModal(); }; $(d).addEventListener('close', () => sound.ui('close')); $(d).addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); }); }
$('#jukebox').onclick = () => jukebox(true);
document.querySelectorAll('.arrow').forEach((b, i) => b.onclick = () => berth.stepTrack(i ? 1 : -1));
// Settings: two volumes, sound on or off, full screen.
for (const k of ['music', 'fx']) { const r = $('#vol-' + k), put = () => { r.style.setProperty('--v', r.value + '%'); $(`[for=vol-${k}] b`).textContent = r.value; }; r.value = Math.round(sound.vol[k] * 100); put(); r.oninput = () => { sound.volume(k, r.value / 100); put(); }; r.onchange = () => { if (k === 'fx') sound.ui('pick', 3); }; }
const full = $('#full'); $('#full-row').hidden = !document.fullscreenEnabled; full.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement ? 'On' : 'Off'; full.setAttribute('aria-pressed', !!document.fullscreenElement); });
// The browser allows sound from the first click or key press. Pointing at anything you can press ticks.
for (const n of ['pointerup', 'keydown']) addEventListener(n, () => { if (sound.c?.state !== 'running') sound.start(); });
addEventListener('pointerover', e => { const q = e.pointerType === 'mouse' && e.target.closest?.('button,.tile'); if (q && !q.contains(e.relatedTarget) && !q.querySelector(':checked')) sound.ui('hover'); });
document.addEventListener('visibilitychange', () => { if (!juke.playing) sound.c?.[document.hidden ? 'suspend' : 'resume'](); }); // the Jukebox plays on in the background
$('#start').onclick = next; $('#again').onclick = $('#restart').onclick = begin; $('#resume').onclick = () => pause(false); $('#quit').onclick = $('#home').onclick = () => { sound.ui('back'); title(); }; $('#swap').onclick = () => { sound.ui('next'); title('ship'); }; $('#mute').onclick = mute; $('#mute').textContent = sound.muted ? 'Off' : 'On'; $('#mute').setAttribute('aria-pressed', !sound.muted); $('#play').onclick = $('#to-ship').onclick = next; document.querySelectorAll('.back').forEach(b => b.onclick = back);
$('#rivals').innerHTML = '<li></li>'.repeat(LIVERY.length); const rows = [...document.querySelectorAll('#rivals li')]; let hudT = 0;
const FEEL = { magnet: 'Magnet pull', gust: 'Crosswind', stream: 'Riding the current', plume: 'Geyser, engine cooled', shade: 'Shade, engine cooling', sun: 'Sunlight, engine runs hot' };
function hud(dt) { const me = race.racers[0]; $('#charge i').style.transform = `scaleX(${me.charge.toFixed(3)})`; $('#charge').classList.toggle('hot', me.boosting); $('#heat i').style.transform = `scaleX(${me.heat.toFixed(3)})`; $('#heat').className = 'bar ' + (me.cut ? 'cut' : me.heat >= TUNE.vent ? 'vent' : ''); $('#hull i').style.transform = `scaleX(${me.hull.toFixed(3)})`; $('#hull').className = 'bar ' + (me.mending ? 'mend' : me.hull < .4 ? 'low' : ''); $('#dash i').style.transform = `scaleX(${(1 - me.dashCool / TUNE.dashWait).toFixed(3)})`; if ((msgT -= dt) < 0) $('#msg').classList.remove('on');
  if ((hudT -= dt) > 0) return; hudT = .08; const o = race.order(), pos = o.indexOf(me) + 1; $('#pos').textContent = pos; $('#lap').textContent = `Lap ${race.lap(me)} of ${TUNE.laps}`; $('#time').textContent = fmt(Math.max(0, me.finish ?? race.t)); $('#speed').textContent = Math.round(me.v * 3.6); $('#streak').textContent = me.cut ? 'Overheated' : me.kick ? 'Perfect release' : me.mending ? 'Repairing' : FEEL[me.tossed ? 'plume' : me.zone] && !(me.boosting && me.heat >= TUNE.vent) ? FEEL[me.tossed ? 'plume' : me.zone] : me.boosting && me.heat >= TUNE.vent ? 'Let go now' : me.streak > 1 ? `${me.streak} gates in a row` : ''; $('#streak').className = me.cut ? 'bad' : ''; $('#place-name').textContent = track.section(me.s).name; $('#progress i').style.transform = `scaleX(${clamp(me.s / track.length / TUNE.laps, 0, 1)})`;
  o.forEach((r, i) => { const d = (r.s - me.s) / Math.max(me.v, 120); rows[i].className = r.id ? '' : 'me'; rows[i].style.setProperty('--c', paintOf(r)); rows[i].textContent = r.id ? `${r.name} ${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}` : 'You'; }); }
function events() { for (const e of race.events) { const r = race.racers[e.id], s = ships[e.id], vel = t2.set(...track.sample(r.s).T).multiplyScalar(r.v), near = r.id === 0 || cam.position.distanceTo(s.position) < 200;
    if (near && e.type === 'crash') spray(s.position, vel, 70, [6, 3, 1], 34); if (near && e.type === 'overheat') spray(s.position, vel, 30, [2.4, 1.0, .3], 14); if (near && e.type === 'kick') spray(s.position, vel, 16, [s.flame.x * 3, s.flame.y * 3, s.flame.z * 3], 12);
    if (near && (e.type === 'scrape' || e.type === 'bump')) spray(s.position, vel, 9, [2.6, 1.3, .4], 20);
    if (r.id) continue; if (state === 'race') sound.event(e, r); if (e.type === 'gate') { gateState[e.gate] = 1; } if (e.type === 'miss') gateState[e.gate] = -1; if (e.type === 'crash') hit = 1; if (e.type === 'zone' && e.zone === 'plume') hit = Math.max(hit, .5); if (e.type === 'scrape' || e.type === 'bump') hit = Math.max(hit, .4);
    if (state !== 'race') continue; if (e.type === 'go') say('GO', '', .9); if (e.type === 'lap') { gateState.fill(0); say(e.lap === TUNE.laps ? 'Final lap' : `Lap ${e.lap}`, fmt(e.time), 2); } if (e.type === 'finish') { say(ord(race.order().indexOf(r) + 1), fmt(r.finish), 3); endWait = 3; } } race.events.length = 0; }

// ---- placing things each frame
const camS = { init: false, x: 0, y: 0, roll: 0, pitch: 0, yaw: 0, fov: 72, back: 17 }, LENS = { fov: 82, speed: 8, boost: 11, back: 11.5, height: 4.5 }, TILT = { roll: .42, pitch: .11, yaw: .07 }, L = new THREE.Matrix4(), E = new THREE.Euler(), up = new THREE.Vector3(), look = new THREE.Vector3(), cAmber = new THREE.Color(9, 4.6, 1.1), cNext = new THREE.Color(4.5, 1.9, .4), cDim = new THREE.Color(1.7, .9, .35), cOk = new THREE.Color(.4, 3.2, 3), cBad = new THREE.Color(3, .25, .1), cIce = new THREE.Color(1.1, 3.25, 3.5), cIce2 = new THREE.Color(0.4, 1.2, 1.3);
function pose(dt) { sparks.visible = true;
  race.racers.forEach((r, i) => { const s = ships[i]; if (!s.isShip) { s.isShip = true; s.tilt = { r: 0, p: 0, y: 0 }; } const T = s.tilt, inp = r.input; T.r = damp(T.r, -inp.x * .62 - r.vx * .006, 7, dt); T.p = damp(T.p, inp.y * .20 + r.vy * .003, 7, dt); T.y = damp(T.y, -inp.x * .12 - r.vx * .0035, 7, dt);
    const spin = r.safe > .3 ? Math.sin(r.safe * 24) * .22 * r.safe : 0; L.makeRotationFromEuler(E.set(T.p, T.y, T.r + spin, 'YXZ')); s.matrixAutoUpdate = true; world.frame(r.s, r.x, r.y, up.m ||= new THREE.Matrix4()).multiply(L).decompose(s.position, s.quaternion, s.scale); s.visible = i === 0 || cam.position.distanceTo(s.position) > 9;
    s.body.rotation.z = r.dash ? -r.dashDir * Math.PI * 2 * (x => x * x * (3 - 2 * x))(1 - r.dash / TUNE.dashTime) : 0; s.heat(r.heat, r.cut, clock + i); // a dash is one full barrel roll
    if (dt && r.hull < .5 && s.visible && cam.position.distanceTo(s.position) < 150 && Math.random() < (1 - r.hull) * dt * 26) spray(tmp.copy(s.position), t2.set(...track.sample(r.s).T).multiplyScalar(r.v), 2, [3, 1.2, .3], 9); // damaged ships shed sparks
    const pw = damp(s.pw || 0, r.cut ? .04 : r.kick ? 1.5 : race.t < 0 ? .12 + .1 * Math.sin(clock * 9 + i) : r.boosting ? 1.25 : r.input.brake ? .15 : .55 + r.v / 900, 8, dt); s.pw = pw; for (const j of s.jets) { j.material.uniforms.t.value = clock % 60; j.material.uniforms.power.value = pw; } });
  const me = race.racers[0], c = track.sample(me.s), idle = state === 'title'; if (!camS.init) { Object.assign(camS, { init: true, x: me.x * .8, y: me.y * .8, roll: 0, pitch: 0, yaw: 0, fov: 72, back: 17 }); }
  camS.x = damp(camS.x, me.x * .84, 7, dt); camS.y = damp(camS.y, me.y * .84, 7, dt); camS.back = damp(camS.back, me.boosting ? LENS.back + 2 : LENS.back, 3, dt); rush = damp(rush, me.boosting ? 1 : 0, 3.5, dt); hit = Math.max(0, hit - dt * 2.2); camS.roll = damp(camS.roll, -me.input.x * TILT.roll - c.kx * 34, 4.5, dt); camS.pitch = damp(camS.pitch, me.input.y * TILT.pitch, 4.5, dt); camS.yaw = damp(camS.yaw, -me.input.x * TILT.yaw, 4.5, dt);
  const cs = me.s - camS.back, sh = hit * .9 + rush * .05 + (me.boosting ? Math.max(0, me.heat - .6) * .3 : 0), jx = (Math.sin(clock * 71) + Math.sin(clock * 113)) * .5 * sh, jy = (Math.sin(clock * 83 + 2) + Math.sin(clock * 131)) * .5 * sh, k = track.sample(cs), hgt = LENS.height;
  if (idle) { const a = clock * .11, q = track.sample(me.s + Math.cos(a) * -22); cam.position.set(...q.pos).addScaledVector(tmp.set(...q.R), me.x + Math.sin(a) * 15).addScaledVector(tmp.set(...q.U), me.y + 4 + Math.sin(a * 1.7) * 3); up.set(...q.U); const a2 = track.sample(me.s + 6); look.set(...a2.pos).addScaledVector(tmp.set(...a2.R), me.x).addScaledVector(tmp.set(...a2.U), me.y + 1); cam.up.copy(up); cam.lookAt(look); if (cam.aspect < 1) cam.rotateX(-.12); else cam.rotateY(.2); } // turned so the ship clears the menu buttons
  else { cam.position.set(...k.pos).addScaledVector(tmp.set(...k.R), camS.x + jx).addScaledVector(tmp.set(...k.U), camS.y + hgt + jy); up.set(...k.U); const a = track.sample(me.s + 60); look.set(...a.pos).addScaledVector(tmp.set(...a.R), camS.x * .92).addScaledVector(tmp.set(...a.U), camS.y * .92 + 1); cam.up.copy(up); cam.lookAt(look); cam.rotateY(camS.yaw); cam.rotateX(camS.pitch); cam.rotateZ(camS.roll); }
  const portrait = cam.aspect < 1 ? (idle ? 14 : 5) : 0; camS.fov = damp(camS.fov, (idle ? 58 : LENS.fov + me.v / 345 * LENS.speed + rush * LENS.boost) + portrait, 4, dt); cam.fov = camS.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  world.update(me.s, cam.position, dt, true, cam, race);
  // gate lamps: next gate burns brightest, passed gates turn teal or red
  const gs = race.gates, ws = track.wrap(me.s); let nx = gs.findIndex(g => g.s > ws); if (nx < 0) nx = 0; gs.forEach((_, i) => { const st = gateState[i], ahead = (i - nx + gs.length) % gs.length, cool = track.section(gs[i].s).smelt, co = ahead === 0 ? (cool ? cIce : cAmber) : ahead < 4 ? (cool ? cIce2 : cNext) : ahead > gs.length - 4 && st ? (st > 0 ? cOk : cBad) : cDim; world.gateLights.setColorAt(i, co); }); world.gateLights.instanceColor.needsUpdate = true;
  // ribbons
  trails.forEach((t, hull) => { const i = crew[hull], s = ships[i], sec = track.section(race.racers[i].s), c = t.m.material.color; c.setScalar(damp(c.r, sec.trail || 1, 5, dt)); // trails burn brighter indoors, where there is less light behind them
    if (dt > 0) { t.left -= dt; tmp.set(0, .25, 4.4).applyMatrix4(s.matrixWorld.compose(s.position, s.quaternion, s.scale)); if (t.left <= 0) { t.left = .014; t.pts.unshift(tmp.clone()); if (t.pts.length > TN) t.pts.pop(); } else if (t.pts[0]) t.pts[0].copy(tmp); }
    const a = t.m.geometry.attributes.position, n = t.pts.length; t.m.visible = n > 2 && race.racers[i].v > 40; if (n) for (let j = 0; j < TN; j++) { const p = t.pts[Math.min(j, n-1)], q = t.pts[Math.min(j+1, n-1)], o = t.pts[Math.max(0, Math.min(j-1, n-1))]; side.subVectors(o, q).cross(t2.subVectors(cam.position, p)).normalize().multiplyScalar((race.racers[i].boosting ? .84 : .5) * (1 - j/TN)); a.setXYZ(j*2, p.x+side.x, p.y+side.y, p.z+side.z); a.setXYZ(j*2+1, p.x-side.x, p.y-side.y, p.z-side.z); } a.needsUpdate = true; });
  particles(dt);
}
function particles(dt) {
  for (let i = 0; i < SN; i++) { const l = sp.life[i] = Math.max(0, sp.life[i] - dt), v = sp.v[i]; sp.p[i*3] += v.x*dt; sp.p[i*3+1] += v.y*dt; sp.p[i*3+2] += v.z*dt; for (let q = 0; q < 3; q++) sp.c[i*3+q] = l ? v.col[q] * Math.min(1, l * 2) : 0; } sg.attributes.position.needsUpdate = sg.attributes.color.needsUpdate = true;
  const cp = cam.position.toArray(); for (let i = 0; i < DN*3; i++) { const q = cp[i%3]; let d = dp[i] - q; if (d > 160 || d < -160) { d = ((d + 160) % 320 + 320) % 320 - 160; dp[i] = q + d; } } dg.attributes.position.needsUpdate = true;
}

// ---- loop with automatic quality (quality.js). A visit never starts below step 2: a lower one may only mean the game sat in the background.
let scale = 1; const fixed = +params.get('scale'), MAX = 3.2e6; // most pixels to draw
const quality = new Quality((q, i) => { localStorage.setItem('scraplight.quality', i); resize(); }, fixed ? 0 : Math.min(2, +localStorage.getItem('scraplight.quality')));
function resize() { const w = innerWidth, h = innerHeight, q = quality.level; scale = fixed || Math.max(.45, Math.min(devicePixelRatio, 1.5, Math.sqrt(MAX / (w * h))) * q.size); post.quality(q); stage.reach = q.reach; stage.wideEvery = q.wide; quality.skip = .35; renderer.setPixelRatio(1); renderer.setSize(Math.round(w * scale), Math.round(h * scale), false); post.size(Math.round(w * scale), Math.round(h * scale)); cam.aspect = w / h; }
addEventListener('resize', resize); resize();
const berth = new Berth({ renderer, scene, cam, tracks, world: () => world, picked, hulls, onPick: assign, onTrack: pickTrack, laps: TUNE.laps, blip: i => sound.ui('pick', i) });
const juke = new Jukebox(sound, TRACKS, () => { if (sound.muted) mute(); });
function tick(dt, draw = true) { if (juke.open) juke.update(dt); sound.scene(juke.open ? null : state === 'title' ? 'menu' : track.def.id, paused ? .35 : state === 'end' ? .7 : 1); if (state === 'title' && berth.step_ !== 'home') { clock += dt; const pad = read(dt).dash; if (pad) berth.step(pad); if (state === 'title' && berth.step_ !== 'home') { berth.update(dt, clock); sparks.visible = false; for (const t of trails) t.m.visible = false; particles(dt); sound.update(0, false, false, 0); if (draw) post.render(scene, cam, dt, clock, 0, 0); return; } }
  if (!paused) { clock += dt; const me = race.racers[0]; if (state === 'title') read(dt); if (state === 'race' && !me.auto) Object.assign(me.input, me.finish == null ? read(dt) : {}); const n = Math.max(1, Math.ceil(dt * 110)); for (let i = 0; i < n; i++) { race.step(dt / n); me.input.dash = 0; } events();
    if (state === 'race' && race.t < 0) { const q = Math.ceil(-race.t); if (q !== count && q <= 3) { count = q; say(String(q), q === 3 ? 'Let go of boost before the heat bar fills' : '', 1.1); sound.tone(330, .2, .16); } }
    if (state === 'title' && me.finish) demo(); if (endWait > 0 && (endWait -= dt) <= 0) results(); pose(dt); if (state !== 'title') hud(dt); sound.update(me.v, me.boosting, state === 'race', me.heat); } else read(dt);
  if (draw) post.render(scene, cam, paused ? 1 : dt, clock, rush, hit); }
let last = performance.now();
function frame(now) { requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (window.__game.hold || raw <= 0) return; const start = performance.now(); tick(Math.min(raw, .05));
  if (!fixed && !document.hidden) { quality.frame(raw); quality.probe(renderer.getContext(), start); } }
title(); warm(); if (params.has('go')) begin(); else if (!sound.muted) { intro = true; document.body.classList.add('intro'); }
window.__game = { sound, juke, tick, begin, title, results, quality, renderer, post, cam, stage, get world() { return world; }, berth, ships, hulls, get state() { return state; }, get track() { return track; }, load, pickTrack, scene, get race() { return race; }, get scale() { return scale; }, hold: false };
document.body.classList.add('ready'); requestAnimationFrame(frame); berth.pictures();
if (intro) { sound.start(); setTimeout(() => { if (sound.c.state === 'running') wake(true); }, 400); } // some browsers allow sound straight away: then there is nothing to ask for
