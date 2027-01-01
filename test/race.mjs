import assert from 'node:assert';
import { Track, Race, TUNE, TRACKS } from '../src/sim.js';
for (const def of TRACKS.filter(d => !process.argv[2] || d.id === process.argv[2])) { console.log('\n=== ' + def.name);
const tr = new Track(def); console.log('lap length', tr.length.toFixed(0), 'tightest bend radius', (1 / Math.max(...tr.kx.map(Math.abs))).toFixed(0), 'steepest', Math.max(...tr.T.map(t => Math.abs(t[1]))).toFixed(2));
// centre line must not pass through itself
let near = 1e9; for (let i = 0; i < tr.n; i += 10) for (let j = i + 150; j < tr.n; j += 10) if (tr.n - j + i > 150) near = Math.min(near, Math.hypot(...tr.pos[i].map((v, k) => v - tr.pos[j][k])));
console.log('closest two stretches', near.toFixed(0)); assert(near > 120);
const run = (skill, idle, hz = 120) => { const g = new Race(tr), me = g.racers[0]; me.auto = !idle; me.skill = skill; const n = {};
  for (let i = 0; i < hz * 280 && !g.racers.every(r => r.finish); i++) { g.step(1 / hz); for (const e of g.events) n[e.id + e.type] = (n[e.id + e.type] || 0) + 1; g.events.length = 0; }
  console.log(`skill ${skill}${idle ? ' hands off' : ''} @${hz}`, g.order().map(r => `${r.name} ${r.finish?.toFixed(1)} hits${r.hits} gates${n[r.id + 'gate'] || 0}/${(n[r.id + 'gate'] || 0) + (n[r.id + 'miss'] || 0)}`).join(' | '), 'rocks', g.rocks.length);
  for (const r of g.racers) assert(r.finish && Number.isFinite(r.x)); return g; };
const good = run(1); for (const s of [.92, .86, .8, .74]) run(s); const idle = run(1, true); run(1, false, 60);
assert(good.order()[0].id === 0, 'a clean run should win'); assert(idle.order().at(-1).id === 0, 'doing nothing should come last');

// rules, checked one at a time on a lone ship
const solo = () => { const g = new Race(tr); g.racers.length = 1; g.rocks = []; g.t = 0; const r = g.racers[0]; r.v = 230; r.charge = 1; g.seen = []; return [g, r]; };
const fly = (g, sec, f) => { for (let i = 0; i < sec * 120; i++) { f?.(g.racers[0]); g.step(1 / 120); g.seen.push(...g.events.map(e => e.type)); g.events.length = 0; } };
{ const [g, r] = solo(); fly(g, 6, r => { r.input.boost = true; r.charge = 1; }); assert(g.seen.filter(e => e === 'overheat').length === 1 && g.seen.filter(e => e === 'boost').length === 1, 'holding boost overheats once and never restarts'); }
{ const [g, r] = solo(); fly(g, 2.1, r => { r.input.boost = true; }); assert(r.heat > .8 && !r.cut); fly(g, .1, r => { r.input.boost = false; }); assert(g.seen.includes('kick')); }
{ const [g, r] = solo(); fly(g, 1, r => { r.input.boost = true; }); fly(g, .1, r => { r.input.boost = false; }); assert(!g.seen.includes('kick'), 'an early release earns nothing'); }
{ const [g, r] = solo(), [h, q] = solo(); fly(g, .3, r => { r.input.dash = 1; }); fly(h, .3); console.log('dash moves', (r.x - q.x).toFixed(1)); assert(r.x - q.x > 11 && r.x - q.x < 20); fly(g, 1, r => { r.input.dash = 1; }); assert(g.seen.filter(e => e === 'dash').length === 1); }
{ const [g, r] = solo(); g.rocks = [{ s: r.s + 60, x: r.x, y: r.y, r: 6 }]; fly(g, .5); assert(r.hits === 1 && r.hull < .75); const l = g.lanes[0]; r.s = l.a + 1; fly(g, 1, r => { r.x = l.x; r.y = l.y; r.vx = r.vy = 0; }); assert(g.seen.includes('repair') && r.hull === 1); }
// each track's own feature, flown with and without it
{ const g = new Race(tr); console.log('features', Object.fromEntries(['magnets', 'streams', 'plumes', 'gusts', 'shades'].map(k => [k, g[k].length]))); assert(g.magnets.length + g.streams.length + g.plumes.length + g.gusts.length + g.shades.length >= 5);
  const pass = (s, sec, setup, hold) => { const [h, r] = solo(); r.s = s; setup?.(h, r); fly(h, sec, hold && (r => hold(h, r))); return [h, r]; }, bare = h => { for (const k of ['magnets', 'streams', 'plumes', 'gusts', 'shades']) h[k] = []; };
  for (const [k, move] of [['magnets', m => m.s - 100], ['gusts', m => m.a]]) for (const m of g[k]) { const [, a] = pass(move(m), 1), [, b] = pass(move(m), 1, bare), d = Math.hypot(a.x - b.x, a.y - b.y); assert(d > 3 && d < 30, k + ' pull is felt but can be fought: ' + d); }
  for (const q of g.streams.slice(0, 3)) { const ride = (h, r) => { const s = tr.wrap(r.s); if (s < q.b) { [r.x, r.y] = g.streamAt(q, s); r.vx = r.vy = 0; } }, [, a] = pass(q.a + 1, 1.2, null, ride), [, b] = pass(q.a + 1, 1.2, bare, ride); assert(a.s > b.s + 8, 'a current is faster'); }
  for (const p of g.plumes) { const [h, r] = pass(p.s - 20, .2, (h, r) => { h.plumes = [{ ...p, w: 0, ph: 1.57 }]; r.x = p.x; r.heat = .8; }); assert(r.heat < .45 && h.seen.includes('zone'), 'a geyser cools the engine'); }
  for (const q of g.shades) { const hot = (x, y) => pass(q.a + 5, .5, (h, r) => { r.heat = .8; }, (h, r) => { r.x = x; r.y = y; r.vx = r.vy = 0; })[1].heat; assert(hot(q.x, q.y) < hot(-q.x - 14 * Math.sign(q.x || 1), -q.y) - .1, 'shade cools'); } }
if (def.id !== 'yard') { const g = new Race(tr); assert(g.moving.length === tr.sections.reduce((n, c) => n + (c.traffic || 0), 0), 'every pod found a fair place'); const x = g.moving.map(o => o.x + o.y); g.step(1); assert(g.moving.some((o, i) => Math.abs(o.x + o.y - x[i]) > 1)); }
}
console.log('ok');
