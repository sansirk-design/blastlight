// Race rules and flight. No rendering here, so it can be tested in node.
// Every ship lives in track space: s = distance along the course, x/y = offset from its centre line.
export const TUNE = {
  laps: 3, cruise: 230, boost: 345, brake: 145, steer: 175, damp: 2.7, drift: 0.3,
  gateR: 11.5, gateCharge: 0.11, drain: 0.34, shipR: 2.4, wingR: 4.4,
  heatUp: 0.42, cool: 0.27, coolBrake: 0.42, vent: 0.8, cutTime: 2, cutSpeed: 175, kick: 30, // let go between vent and 1 for a kick; reach 1 and the engine cuts out
  crashHurt: 0.28, scrapeHurt: 0.06, slowdown: 0.17, laneR: 5.5, repair: 0.45, // slowdown = top speed lost with a wrecked hull
  dashTime: 0.24, dashSpeed: 60, dashWait: 1.6,
  // One feature per track (`twist` in TRACKS)
  magnet: 105, magnetReach: 95, gust: 88, streamR: 5.2, streamSpeed: 42, streamCharge: .09, plumeR: 6.5, plumeLift: 40, plumeCool: .4, sunHeat: 1.25, sunCool: .35, shadeR: 9, shadeCool: .55,
};

export function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const YARD = [
  [0,0,0],[0,20,-700],[180,90,-1350],[720,150,-1720],[1330,60,-1560],[1720,-90,-1050],[1640,-170,-420],
  [1980,-120,180],[2480,40,520],[2560,190,1120],[2080,240,1580],[1420,120,1560],[960,-40,1160],[480,-130,1290],
  [60,-150,1750],[-480,-60,2050],[-1080,60,1900],[-1350,130,1300],[-1000,90,720],[-440,40,480],
];
const YARD_SECTIONS = [ // fractions of a lap
  { name: 'The Slipway', a: 0.0, b: 0.11, radius: 34 },
  { name: 'Hull of the Marrow', a: 0.11, b: 0.23, radius: 23, hull: true, trail: 4.8, tint: '#f7b733' },
  { name: 'The Breakers', a: 0.23, b: 0.47, radius: 36, rocks: true },
  { name: 'The Long Ribs', a: 0.47, b: 0.575, radius: 23, hull: true, trail: 4.8, tint: '#f7b733' },
  { name: 'Scrapfall', a: 0.575, b: 0.73, radius: 36, rocks: true },
  { name: 'The Smelter', a: 0.73, b: 0.85, radius: 26, smelt: true, trail: 2.4, tint: '#ff7a52' },
  { name: 'Homeward', a: 0.85, b: 1.0, radius: 36, rocks: true },
];

// Out through the ship on one side, around the reactor at the stern, home along the outside.
const MERIDIAN = [
  [0,0,0],[0,0,-650],[80,50,-1080],[320,110,-1420],[370,10,-1860],[130,-100,-2180],[-70,-80,-2560],[0,-100,-2950],
  [150,-150,-3420],[-90,-205,-3960],[-205,-20,-4480],[-40,-70,-4960],[0,-30,-5290],[25,10,-5680],[160,50,-5945],[450,95,-6050],[745,150,-5940],[885,220,-5650],
  [900,325,-5230],[870,425,-4750],[1010,438,-4200],[820,428,-3620],[970,440,-3040],[860,425,-2480],[900,290,-2030],
  [1010,130,-1560],[880,60,-1050],[985,20,-520],[900,0,40],[640,0,440],[260,0,480],[40,0,270],
];
// `from` is the control point a section starts at.
const MERIDIAN_SECTIONS = [
  { name: 'Launch Bay', from: 0, radius: 34, bay: true, trail: 2.4 },
  { name: 'Coolant Main', from: 2, radius: 23, pipe: true, trail: 3.2, tint: '#5db4ff' },
  { name: 'The Gardens', from: 7, radius: 36, drum: true, trail: 2.6, tint: '#7fe08a' },
  { name: 'Reactor Ring', from: 12, radius: 32, core: true, trail: 2.4, tint: '#c79bff' },
  { name: 'Outer Hull', from: 18, radius: 34, deck: true, trail: 1.4, traffic: 9 },
  { name: 'Cargo Spine', from: 24, radius: 31, cargo: true, trail: 2.8, tint: '#ff7a52', traffic: 20 },
  { name: 'Flight Deck', from: 29, radius: 34, bay: true, trail: 2.4 },
];
// An ice moon: across the landing field, down a crevasse, through bored ice, over the geysers, through a cave and back past the drills.
const FROST = [
  [0,0,0],[0,0,-600],[60,-10,-1150],[300,-60,-1620],[780,-110,-1850],[1250,-95,-1690],[1500,-120,-1230],[1920,-160,-960],[2430,-230,-980],[2830,-250,-650],[2880,-170,-130],
  [2660,-60,330],[2330,-35,760],[2340,-40,1210],[2030,-55,1650],[1520,-80,1790],[1060,-140,1640],[640,-165,1900],[150,-150,2040],[-270,-90,1760],[-440,-20,1330],[-330,0,960],[-120,5,660],[-10,3,330],
];
const FROST_SECTIONS = [
  { name: 'Landing Field', from: 0, radius: 35, field: true, trail: 1.3, traffic: 5 },
  { name: 'The Crevasse', from: 3, radius: 32, canyon: true, trail: 1.8, tint: '#7fb8ff' },
  { name: 'Borehole', from: 7, radius: 23, bore: true, trail: 3.2, tint: '#ffb45e' },
  { name: 'Geyser Flats', from: 10, radius: 36, geyser: true, trail: 1.3, traffic: 12 },
  { name: 'The Blue Vault', from: 15, radius: 33, cave: true, trail: 2.4, tint: '#4fa8ff' },
  { name: 'Drill Works', from: 19, radius: 34, works: true, trail: 1.5, tint: '#ffb45e', traffic: 9 },
];
// A megacity at night: the skyport, a street of signs, an underpass, stacked homes, then up through the cloud and back down.
const CITY = [
  [0,0,0],[0,0,-650],[-40,-30,-1200],[-310,-70,-1640],[-850,-90,-1800],[-1340,-70,-1590],[-1550,-130,-1100],[-1520,-220,-560],[-1760,-240,-60],[-2210,-200,190],[-2660,-120,30],
  [-2990,-20,-370],[-2950,80,-900],[-3090,190,-1450],[-2850,340,-1950],[-2300,470,-2290],[-1650,520,-2440],[-1000,500,-2350],[-350,470,-2490],[290,410,-2290],[690,250,-1850],[760,90,-1250],[650,10,-650],[880,-10,-100],[740,0,430],[330,0,610],[40,0,420],
];
const CITY_SECTIONS = [
  { name: 'Skyport', from: 0, radius: 34, port: true, trail: 1.6, traffic: 4 },
  { name: 'Signal Street', from: 2, radius: 33, street: true, trail: 1.8, tint: '#ff5fb0', traffic: 9 },
  { name: 'The Underpass', from: 6, radius: 23, under: true, trail: 3, tint: '#ffb45e' },
  { name: 'The Stacks', from: 9, radius: 34, stacks: true, trail: 1.8, tint: '#7fe0c0', traffic: 10 },
  { name: 'Above the Weather', from: 14, radius: 36, sky: true, trail: 1.4, tint: '#a9b8ff' },
  { name: 'The Drop', from: 19, radius: 34, street: true, trail: 1.8, tint: '#ff5fb0', traffic: 8 },
  { name: 'Terminal Approach', from: 22, radius: 34, port: true, trail: 1.6, traffic: 5 },
];
// A power station skimming a star: docks, a sea of mirrors, behind the heat shield, along a captured flare, through the collector.
const HELION = [
  [0,0,0],[0,20,-700],[-150,60,-1300],[-100,0,-1950],[250,-60,-2450],[800,-40,-2650],[1340,60,-2480],[1700,120,-2030],[1760,60,-1500],[2110,0,-1060],[2660,60,-900],[3040,200,-490],[2990,320,50],
  [2600,300,490],[2100,200,790],[1600,160,720],[1150,120,960],[940,40,1450],[500,-40,1700],[50,-60,1470],[-160,-30,950],[-60,0,450],
];
const HELION_SECTIONS = [
  { name: 'Terminator Dock', from: 0, radius: 34, dock: true, trail: 1.6, traffic: 4 },
  { name: 'Mirror Sea', from: 2, radius: 35, mirrors: true, trail: 1.2, tint: '#ffd27a', traffic: 9 },
  { name: 'Behind the Shield', from: 6, radius: 23, shield: true, trail: 3, tint: '#ff7a52' },
  { name: 'The Captured Flare', from: 9, radius: 33, flare: true, trail: 1.6, tint: '#ff5a3c' },
  { name: 'The Collector', from: 13, radius: 32, core: true, trail: 2.4, tint: '#8fd0ff' },
  { name: 'Long Shadow', from: 16, radius: 35, dock: true, trail: 1.6, traffic: 12 },
];
export const TRACKS = [
  { id: 'yard', name: 'Breaker’s Yard', about: 'Dead freighters, loose scrap and a live smelter. Salvage magnets drag you off your line.', best: 'scraplight.best2', cp: YARD, sections: YARD_SECTIONS, gates: 35, lanes: [.30, .50, .655, .90], twist: { magnets: [.055, .088, .775, .822, .968] } },
  { id: 'meridian', name: 'Meridian', about: 'Through a city-ship and out along its hull. Ride the fast currents in the pipes and the reactor.', best: 'scraplight.best.meridian', cp: MERIDIAN, sections: MERIDIAN_SECTIONS, gates: 41, lanes: [.25, .44, .62, .86], twist: { streams: ['pipe', 'core'] } },
  { id: 'hoarfrost', name: 'Hoarfrost', about: 'An ice moon worked for water. Geysers burst through the course: they toss you up but cool your engine.', best: 'scraplight.best.hoarfrost', cp: FROST, sections: FROST_SECTIONS, gates: 32, lanes: [.17, .42, .60, .88], twist: { plumes: 'geyser', count: 9 } },
  { id: 'ninth', name: 'Ninth City', about: 'Night rain between the towers, then up through the cloud, where crosswinds shove you about.', best: 'scraplight.best.ninth', cp: CITY, sections: CITY_SECTIONS, gates: 38, lanes: [.16, .42, .62, .88], twist: { gusts: 'sky', count: 5 } },
  { id: 'helion', name: 'Helion', about: 'A power station skimming a star. Sunlight heats your engine, so cool it in the blue shade.', best: 'scraplight.best.helion', cp: HELION, sections: HELION_SECTIONS, gates: 34, lanes: [.17, .45, .66, .88], twist: { sun: ['mirrors', 'flare'] } },
];

export class Track {
  constructor(def = TRACKS[0], n = 3000) { this.def = def; const CP = def.cp;
    // Centripetal-like tangents on a closed Catmull-Rom, then resampled to even spacing.
    const raw = [], m = CP.length, sub = 400;
    for (let i = 0; i < m; i++) {
      const [p0, p1, p2, p3] = [CP[(i + m - 1) % m], CP[i], CP[(i + 1) % m], CP[(i + 2) % m]];
      for (let j = 0; j < sub; j++) { const t = j / sub;
        raw.push([0, 1, 2].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3))); }
    }
    const cum = [0]; raw.push(raw[0]);
    for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(...raw[i].map((v, k) => v - raw[i - 1][k])));
    this.length = cum.at(-1); this.n = n; this.step = this.length / n;
    this.sections = def.sections.map((q, i, all) => q.from == null ? q : { ...q, a: cum[q.from * sub] / this.length, b: all[i + 1] ? cum[all[i + 1].from * sub] / this.length : 1 });
    this.pos = []; let j = 0;
    for (let i = 0; i < n; i++) { const d = i * this.step; while (cum[j + 1] < d) j++;
      const f = (d - cum[j]) / (cum[j + 1] - cum[j]); this.pos.push(raw[j].map((v, k) => v + (raw[j + 1][k] - v) * f)); }
    const norm = v => { const l = Math.hypot(...v); return v.map(a => a / l); };
    const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const at = (arr, i) => arr[(i + n) % n];
    this.T = this.pos.map((_, i) => norm(at(this.pos, i + 1).map((v, k) => v - at(this.pos, i - 1)[k])));
    this.R = this.T.map(t => norm(cross(t, [0, 1, 0]))); this.U = this.T.map((t, i) => cross(this.R[i], t));
    const w = 12;
    const curv = this.T.map((_, i) => at(this.T, i + w).map((v, k) => (v - at(this.T, i - w)[k]) / (2 * w * this.step)));
    this.kx = curv.map((c, i) => dot(c, this.R[i])); this.ky = curv.map((c, i) => dot(c, this.U[i]));
  }
  wrap(s) { return ((s % this.length) + this.length) % this.length; }
  delta(a, b) { let d = this.wrap(a - b); return d > this.length / 2 ? d - this.length : d; }
  sample(s, out = {}) {
    const f = this.wrap(s) / this.step, i = Math.floor(f) % this.n, j = (i + 1) % this.n, t = f - Math.floor(f);
    for (const k of ['pos', 'T', 'R', 'U']) { const a = this[k][i], b = this[k][j], o = out[k] ||= [0, 0, 0];
      for (let q = 0; q < 3; q++) o[q] = a[q] + (b[q] - a[q]) * t; }
    out.kx = this.kx[i] + (this.kx[j] - this.kx[i]) * t; out.ky = this.ky[i] + (this.ky[j] - this.ky[i]) * t;
    return out;
  }
  section(s) { const f = this.wrap(s) / this.length; return this.sections.find(q => f >= q.a && f < q.b) || this.sections.at(-1); }
  radius(s) { const f = this.wrap(s) / this.length, c = this.section(s);
    const all = this.sections, i = all.indexOf(c), nx = all[(i + 1) % all.length], pv = all.at(i - 1); let r = c.radius; // the lane narrows before a tight part begins and widens only once it is behind you
    if (pv.radius < r) r = pv.radius + (r - pv.radius) * smooth(c.a + .003, c.a + .016, f); if (nx.radius < c.radius) r += (nx.radius - c.radius) * smooth(c.b - .016, c.b - .003, f); return r; }
}

const NERVE = [.9, .72, .8, .88, .62, .84, .76, .66]; // how much heat each pilot dares to run
const NAMES = ['YOU', 'Odile', 'Tamsin', 'Brack', 'Juno', 'Sorrel', 'Vik', 'Marrok'], SKILL = [1, .895, .912, .933, .885, .922, .904, .88];
export class Race {
  constructor(track, seed = 7) {
    this.track = track; this.t = -3.6; this.events = []; this.done = false;
    const r = rng(seed), L = track.length;
    this.gates = []; const count = track.def.gates;
    for (let i = 0; i < count; i++) { const s = (i + 0.8) / count * L, k = track.sample(s), m = track.radius(s) - 14;
      // Gates lean to the inside of a bend, where a clean line would go.
      const x = clamp(k.kx * 4200 + (r() - .5) * m * .9, -m, m), y = clamp(k.ky * 4200 + (r() - .5) * m * .8, -m * .8, m * .8);
      this.gates.push({ s, x, y }); }
    this.rocks = [];
    for (const c of track.sections.filter(q => q.rocks)) for (let i = 0; i < (c.b - c.a) * L * .0145; i++) {
      const s = (c.a + .012 + r() * (c.b - c.a - .024)) * L, m = track.radius(s) - 3, a = r() * 6.283, q = Math.sqrt(r()) * m;
      const o = { s, x: Math.cos(a) * q, y: Math.sin(a) * q, r: 2.2 + r() * r() * 5.5 };
      if (o.s < 500 || o.s > L - 200) continue;
      // Keep the straight line between neighbouring gates open so there is always a fair route.
      if (Math.hypot(...this.lineAt(o.s).map((v, k) => v - [o.x, o.y][k])) > o.r + 6.5) this.rocks.push(o); }
    // Repair lanes hug the wall between two gates: healing costs you the clean line.
    this.lanes = track.def.lanes.map(f => { const i = this.gates.findIndex(g => g.s > f * L), a = this.gates[i], b = this.gates[(i + 1) % count];
      const ang = Math.atan2(a.y + b.y, a.x + b.x) + (r() - .5) * 1.6, d = track.radius(a.s + 150) - 6.5; return { a: a.s + 45, b: a.s + track.wrap(b.s - a.s) - 45, x: Math.cos(ang) * d, y: Math.sin(ang) * d }; });
    this.rocks = this.rocks.filter(o => !this.lanes.some(l => o.s > l.a - 60 && o.s < l.b + 20 && Math.hypot(o.x - l.x, o.y - l.y) < o.r + 9));
    // Traffic: pods and drones that sweep to and fro. Each keeps to its own side, so the line between the gates never closes.
    for (const c of track.sections) for (let i = 0, tries = 0; i < (c.traffic || 0) && tries < 4000; tries++) {
      const s = (c.a + (c.b - c.a) * (.06 + .88 * r())) * L, m = track.radius(s) - 5, size = c.cargo ? 3.6 + r() * 1.8 : 3 + r(), a = r() * 6.283, q = Math.sqrt(r()) * m, up = r() < .4, swing = 5 + r() * 12;
      const o = { s, cx: Math.cos(a) * q, cy: Math.sin(a) * q, ax: up ? 0 : swing, ay: up ? swing : 0, w: .7 + r() * .9, ph: r() * 6.283, r: size, x: 0, y: 0, pod: !!c.cargo };
      let ok = !this.lanes.some(l => s > l.a - 60 && s < l.b + 20) && !this.gates.some(g => Math.abs(g.s - s) < 45) && !this.rocks.some(p => Math.abs(p.s - s) < 34);
      for (let k = -1; k <= 1 && ok; k += .25) { const x = o.cx + o.ax * k, y = o.cy + o.ay * k; ok = Math.hypot(x, y) < m + 3 && [-30, 0, 30].every(d => { const p = this.lineAt(s + d); return Math.hypot(x - p[0], y - p[1]) > size + 6.5; }); }
      if (ok) { this.rocks.push(o); i++; } }
    this.moving = this.rocks.filter(o => o.w); this.twists(rng(seed + 90)); this.sweep();
    this.racers = NAMES.map((name, i) => ({ id: i, name, ai: i > 0, s: 40 + Math.ceil(i / 2) * 24, x: i ? (i % 2 ? -10 : 10) : 0, y: [0, 3, -2, 6, -5, 2, 5, -3][i],
      vx: 0, vy: 0, v: 0, charge: .35, boosting: false, ax: 0, ay: 0, streak: 0, best: 0, hits: 0, safe: 0, finish: null, lapStart: 0, bestLap: null,
      skill: SKILL[i], nerve: NERVE[i], heat: 0, cut: 0, held: false, kick: 0, hull: 1, dash: 0, dashDir: 0, dashCool: 0, mending: false, ph: r() * 9, input: { x: 0, y: 0, boost: false, brake: false, dash: 0 }, draft: 0 }));
  }
  // The feature that sets each track apart. Same rules for everyone in the race.
  twists(r) { const tr = this.track, L = tr.length, t = tr.def.twist || {}, G = this.gates, n = G.length;
    Object.assign(this, { magnets: [], streams: [], plumes: [], gusts: [], shades: [] });
    for (const [i, f] of (t.magnets || []).entries()) { const a = (i % 2 ? Math.PI : 0) + (r() - .5) * 1.3; this.magnets.push({ s: f * L, dx: Math.cos(a), dy: Math.sin(a), ph: r() * 6.283 }); }
    // A current runs from gate to gate, swinging wide in between.
    const pairs = kinds => G.map((g, i) => [g, G[i + 1], i]).filter(([g, h]) => h && kinds.some(k => tr.section(g.s)[k] && tr.section(h.s)[k]));
    for (const [g, h, i] of pairs(t.streams || [])) this.streams.push({ a: g.s, b: h.s, ang: i * 2.1 + r(), d: 8 + r() * 3 });
    for (const [g, h] of pairs(t.sun || [])) { const s = g.s + (h.s - g.s) * .5, p = this.lineAt(s), a = r() * 6.283, m = tr.radius(s) - 12; let x = p[0] + Math.cos(a) * 11, y = p[1] + Math.sin(a) * 11; const q = Math.hypot(x, y); if (q > m) { x *= m / q; y *= m / q; }
      this.shades.push({ a: s - 85, b: s + 85, x, y }); }
    const free = (s, pad) => !G.some(g => Math.abs(g.s - s) < pad) && !this.lanes.some(l => s > l.a - 40 && s < l.b + 40);
    for (const c of tr.sections.filter(q => q[t.plumes])) for (let k = 0; k < 900 && this.plumes.length < t.count; k++) { const s = (c.a + (c.b - c.a) * (.05 + .9 * r())) * L, x = (r() - .5) * 46; if (free(s, 60) && !this.rocks.some(o => Math.abs(o.s - s) < 30) && !this.plumes.some(o => Math.abs(o.s - s) < 90)) this.plumes.push({ s, x, w: 1.5 + r() * .7, ph: r() * 6.283 }); }
    for (const c of tr.sections.filter(q => q[t.gusts])) for (let k = 0; k < t.count; k++) { const w = (c.b - c.a) * L / t.count, a = c.a * L + w * (k + .22); this.gusts.push({ a, b: a + w * .6, dir: k % 2 ? 1 : -1, ph: r() * 6.283 }); } }
  pull(m) { return .25 + .75 * smooth(-.35, .35, Math.sin(this.t * 2.6 + m.ph)); } // magnets pulse
  blows(p, ahead = 0) { return smooth(-.25, .1, Math.sin((this.t + ahead) * p.w + p.ph)); } // 1 while a geyser is erupting
  streamAt(q, s) { const t = clamp((s - q.a) / (q.b - q.a), 0, 1), p = this.lineAt(clamp(s, q.a + .01, q.b - .01)), k = Math.sin(t * Math.PI) ** 2 * q.d, a = q.ang + t * 3; let x = p[0] + Math.cos(a) * k, y = p[1] + Math.sin(a) * k; const m = this.track.radius(s) - 9, l = Math.hypot(x, y); return l > m ? [x * m / l, y * m / l] : [x, y]; }
  feel(r, was, dt) { const tr = this.track, s = tr.wrap(r.s), sec = tr.section(s), sun = tr.def.twist?.sun; let zone = '';
    for (const m of this.magnets) { const d = Math.abs(tr.delta(m.s, s)); if (d > TUNE.magnetReach) continue; const f = TUNE.magnet * this.pull(m) * (1 - smooth(.45, 1, d / TUNE.magnetReach)); r.vx += m.dx * f * dt; r.vy += m.dy * f * dt; zone = 'magnet'; }
    for (const g of this.gusts) if (s > g.a && s < g.b) { const f = TUNE.gust * smooth(g.a, g.a + 60, s) * (1 - smooth(g.b - 60, g.b, s)) * (.8 + .2 * Math.sin(this.t * 5 + g.ph)); r.vx += g.dir * f * dt; zone = 'gust'; }
    for (const q of this.streams) if (s > q.a && s < q.b) { const p = this.streamAt(q, s); if (Math.hypot(r.x - p[0], r.y - p[1]) < TUNE.streamR) { zone = 'stream'; r.charge = Math.min(1, r.charge + TUNE.streamCharge * dt); } }
    for (const p of this.plumes) { const d = tr.delta(r.s, p.s); if (d < 0 || d >= r.s - was || Math.abs(r.x - p.x) > TUNE.plumeR || this.blows(p) < .5) continue; r.vy += TUNE.plumeLift; r.heat = Math.max(0, r.heat - TUNE.plumeCool); this.emit('zone', r, { zone: 'plume' }); r.tossed = .9; }
    if (sun?.some(k => sec[k])) zone = this.shades.some(q => s > q.a && s < q.b && Math.hypot(r.x - q.x, r.y - q.y) < TUNE.shadeR) ? 'shade' : 'sun';
    if (zone && zone !== r.zone && zone !== 'sun') this.emit('zone', r, { zone }); r.zone = zone; r.tossed = Math.max(0, (r.tossed || 0) - dt); }
  sweep() { for (const o of this.moving) { const k = Math.sin(this.t * o.w + o.ph); o.x = o.cx + o.ax * k; o.y = o.cy + o.ay * k; } }
  lineAt(s) { const g = this.gates, L = this.track.length; s = this.track.wrap(s);
    let i = g.findIndex(q => q.s > s); if (i < 0) i = 0; const b = g[i], a = g[(i + g.length - 1) % g.length];
    const span = this.track.wrap(b.s - a.s) || L, t = smooth(0, 1, this.track.wrap(s - a.s) / span);
    return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t]; }
  emit(type, r, extra) { this.events.push({ type, id: r.id, ...extra }); }
  lap(r) { return clamp(Math.floor(r.s / this.track.length) + 1, 1, TUNE.laps); }
  order() { return [...this.racers].sort((a, b) => (a.finish ?? 1e9) - (b.finish ?? 1e9) || b.s - a.s); }
  drive(r) { // rivals (also used by the attract mode and the tests)
    const look = 60 + r.v * .32, k = this.track.sample(r.s + 20); let [tx, ty] = this.lineAt(r.s + look);
    const w = (1 - r.skill) * 70; tx += Math.sin(this.t * .7 + r.ph) * w; ty += Math.cos(this.t * .53 + r.ph * 2) * w;
    r.input.dash = 0;
    if (r.hull < .6) { const w = this.track.wrap(r.s), l = this.lanes.find(q => w + look > q.a && w < q.b - 40); if (l) { tx = l.x; ty = l.y; } }
    const at = this.track.wrap(r.s + look), flow = this.streams.find(q => at > q.a && at < q.b); if (flow) [tx, ty] = this.streamAt(flow, at);
    for (const o of this.rocks) { const d = this.track.delta(o.s, r.s); if (d < 0 || d > 150) continue;
      if (d < 55 && d > 12 && Math.hypot(r.x - o.x, r.y - o.y) < o.r + 1.5) r.input.dash = r.x < o.x ? -1 : 1;
      const dx = r.x - o.x, dy = r.y - o.y, q = Math.hypot(dx, dy) || 1, need = o.r + 5;
      if (q < need) { tx += dx / q * (need - q) * 2.5; ty += dy / q * (need - q) * 2.5; } }
    const ff = TUNE.drift * r.v * r.v / TUNE.steer;
    r.input.x = clamp((tx - r.x) * .14 - r.vx * .035 + k.kx * ff, -1, 1); r.input.y = clamp((ty - r.y) * .14 - r.vy * .035 + k.ky * ff, -1, 1);
    r.input.boost = r.boosting ? r.charge > .03 && r.heat < r.nerve : r.heat < .3 && !r.cut && r.charge > .45 + .25 * Math.sin(r.ph) && Math.abs(k.kx) < .0022; r.input.brake = false;
  }
  step(dt) {
    const tr = this.track, L = tr.length; this.t += dt; this.sweep(); const live = this.t >= 0;
    if (live && this.t - dt < 0) this.emit('go', this.racers[0]);
    const me = this.racers[0];
    for (const r of this.racers) {
      if (r.ai || r.finish != null || r.auto) this.drive(r);
      if (!live) continue;
      const i = r.input, c = tr.sample(r.s), was = r.s;
      // Boost: one press, one burst. It ends when you let go, run dry or overheat, and you must let go before the next.
      if (!i.boost) { if (r.boosting && r.heat >= TUNE.vent) { r.v += TUNE.kick; r.kick = .8; this.emit('kick', r); } r.boosting = r.held = false; }
      else if (!r.held && !r.cut && !i.brake && r.charge > .08) { r.boosting = r.held = true; this.emit('boost', r); }
      if (i.brake || r.charge <= 0) r.boosting = false;
      r.heat = r.boosting ? r.heat + TUNE.heatUp * (r.zone === 'sun' ? TUNE.sunHeat : r.zone === 'shade' ? .5 : 1) * dt : Math.max(0, r.heat - (r.cut ? .4 : r.zone === 'shade' ? TUNE.shadeCool : (i.brake ? TUNE.coolBrake : TUNE.cool) * (r.zone === 'sun' ? TUNE.sunCool : 1)) * dt);
      if (r.heat >= 1) { r.heat = 1; r.boosting = false; r.cut = TUNE.cutTime; this.emit('overheat', r); }
      r.cut = Math.max(0, r.cut - dt); r.kick = Math.max(0, r.kick - dt);
      // Side dash
      r.dashCool = Math.max(0, r.dashCool - dt); if (i.dash && !r.dashCool) { r.dash = TUNE.dashTime; r.dashDir = Math.sign(i.dash); r.dashCool = TUNE.dashWait; this.emit('dash', r); }
      if (r.dash > 0) { r.x += r.dashDir * TUNE.dashSpeed * Math.min(dt, r.dash); r.dash = Math.max(0, r.dash - dt); if (!r.dash) r.vx += r.dashDir * 9; }
      // Repair lanes
      const ws = tr.wrap(r.s), lane = this.lanes.find(l => ws > l.a && ws < l.b && Math.hypot(r.x - l.x, r.y - l.y) < TUNE.laneR), mend = !!lane && r.hull < 1;
      if (mend) r.hull = Math.min(1, r.hull + TUNE.repair * dt); if (mend && !r.mending) this.emit('repair', r); r.mending = mend;
      if (r.boosting) r.charge = Math.max(0, r.charge - TUNE.drain * dt);
      let goal = r.boosting ? TUNE.boost : i.brake ? TUNE.brake : TUNE.cruise + Math.min(r.streak, 12) * 2;
      if (r.cut) goal = Math.min(goal, TUNE.cutSpeed); if (r.kick) goal += 45; if (r.zone === 'stream') goal += TUNE.streamSpeed; goal *= 1 - TUNE.slowdown * (1 - r.hull);
      if (r.ai) goal *= r.skill * (1 + clamp((me.s - r.s) / 9000, -.045, .045));
      // Slipstream
      r.draft = Math.max(0, r.draft - dt * 2);
      for (const q of this.racers) if (q !== r) { const d = q.s - r.s; if (d > 6 && d < 75 && Math.hypot(q.x - r.x, q.y - r.y) < 6) r.draft = Math.min(1, r.draft + dt * 4); }
      goal += r.draft * 16; r.charge = Math.min(1, r.charge + r.draft * .05 * dt);
      r.v += (goal - r.v) * (1 - Math.exp(-dt * (goal > r.v ? (r.boosting ? 2.4 : 1.1) : (i.brake ? 2.2 : .8))));
      const grip = i.brake ? 1.35 : 1;
      r.vx += (i.x * TUNE.steer * grip - c.kx * r.v * r.v * TUNE.drift - r.vx * TUNE.damp) * dt;
      r.vy += (i.y * TUNE.steer * grip - c.ky * r.v * r.v * TUNE.drift - r.vy * TUNE.damp) * dt;
      r.x += r.vx * dt; r.y += r.vy * dt; r.s += r.v * dt; r.safe = Math.max(0, r.safe - dt); this.feel(r, was, dt);
      const lim = tr.radius(r.s) - TUNE.wingR, q = Math.hypot(r.x, r.y);
      if (q > lim) { const nx = r.x / q, ny = r.y / q, out = r.vx * nx + r.vy * ny; r.x = nx * lim; r.y = ny * lim;
        if (out > 0) { r.vx -= nx * out * 1.45; r.vy -= ny * out * 1.45; }
        r.v *= Math.exp(-dt * .55); if (out > 14) { r.v *= .94; r.hull = Math.max(0, r.hull - TUNE.scrapeHurt); this.emit('scrape', r, { hard: out }); } }
      for (const o of this.rocks) { if (r.safe) break; const d = tr.delta(o.s, r.s); if (Math.abs(d) > o.r + 3 + r.v * dt) continue;
        const dx = r.x - o.x, dy = r.y - o.y, m = Math.hypot(dx, dy) || 1;
        if (m < o.r * .9 + TUNE.shipR * .7) { r.v *= .55; r.hull = Math.max(0, r.hull - TUNE.crashHurt); r.vx += dx / m * 55; r.vy += dy / m * 55; r.safe = 1.1; r.streak = 0; r.boosting = false; r.hits++; this.emit('crash', r); } }
      for (const [gi, g] of this.gates.entries()) { const lapS = Math.floor((was - g.s) / L) * L + L + g.s; if (r.s < lapS || was >= lapS) continue;
        if (Math.hypot(r.x - g.x, r.y - g.y) < TUNE.gateR) { r.streak++; r.best = Math.max(r.best, r.streak); r.charge = Math.min(1, r.charge + TUNE.gateCharge); r.v += 9; this.emit('gate', r, { gate: gi }); }
        else { r.streak = 0; r.v *= .95; this.emit('miss', r, { gate: gi }); } }
      const a = Math.floor(was / L), b = Math.floor(r.s / L);
      if (b > a && r.finish == null) { const lt = this.t - r.lapStart; r.lapStart = this.t; r.bestLap = Math.min(r.bestLap ?? 1e9, lt);
        if (b >= TUNE.laps) { r.finish = this.t; this.emit('finish', r); } else this.emit('lap', r, { lap: b + 1, time: lt }); }
    }
    const field = this.racers.length; if (live) for (let i = 0; i < field; i++) for (let j = i + 1; j < field; j++) { const a = this.racers[i], b = this.racers[j];
      if (Math.abs(a.s - b.s) > 7) continue; const dx = a.x - b.x || .01, dy = a.y - b.y, m = Math.hypot(dx, dy); if (m > 6.2) continue;
      const p = (6.2 - m) * 6, pa = b.dash ? p * 3.5 : p, pb = a.dash ? p * 3.5 : p; // a dash hits harder than it is hit
      a.vx += dx / m * pa; a.vy += dy / m * pa; b.vx -= dx / m * pb; b.vy -= dy / m * pb; if (i === 0 && m < 5 && this.t > (this.nextBump || 0)) { this.nextBump = this.t + .35; this.emit('bump', a); } }
    this.done = me.finish != null;
  }
}
