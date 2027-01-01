// Keeps the game at 60 frames a second or better. It watches real frame times, gives up the least visible detail first, and takes it back once there is room.
const LEVELS = [ // size: share of full resolution, msaa: edge smoothing, blur: motion blur samples, ao: contact shading, reach: how far detailed rocks go, wide: frames between far shadow updates
  { size: 1, msaa: 4, blur: 12, ao: 1, reach: 1, wide: 3 },
  { size: .85, msaa: 4, blur: 12, ao: 1, reach: 1, wide: 3 },
  { size: .72, msaa: 4, blur: 10, ao: 1, reach: .7, wide: 4 },
  { size: .72, msaa: 2, blur: 8, ao: 1, reach: .5, wide: 6 },
  { size: .6, msaa: 2, blur: 8, ao: 0, reach: .4, wide: 6 },
  { size: .5, msaa: 2, blur: 6, ao: 0, reach: .25, wide: 10 },
  { size: .42, msaa: 0, blur: 5, ao: 0, reach: .15, wide: 16 } ];
export class Quality {
  constructor(apply, start = 0) { this.apply = apply; this.i = Math.min(LEVELS.length - 1, Math.max(0, start | 0)); this.wait = 6; this.clean = 0; this.bad = 0; this.sinceUp = 99; this.skip = .5; this.clear(); }
  get level() { return LEVELS[this.i]; }
  clear() { this.t = 0; this.n = 0; this.late = 0; this.probes = 0; this.heavy = 0; }
  set(i) { this.i = Math.min(LEVELS.length - 1, Math.max(0, i)); this.clear(); this.bad = 0; this.clean = 0; this.skip = .35; this.apply(this.level, this.i); }
  // Was this machine still working on the frame 15 ms after starting it? If not, late frames come from somewhere else
  // (a browser saving power, a 30 or 50 Hz limit), and a poorer picture would not help.
  probe(gl, start) { if (this.n % 2) return; const spent = performance.now() - start; if (spent > 14) { this.probes++; this.heavy++; return; }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); setTimeout(() => { const done = !sync || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED; if (sync) gl.deleteSync(sync); if (done && performance.now() - start > 17.5) return; this.probes++; if (!done) this.heavy++; }, 15 - spent); }
  // dt: seconds since the last frame
  frame(dt) {
    if (dt > .5) return; if (this.skip > 0) { this.skip -= dt; return; } // a change, a pause or a hidden tab upsets the next few frames
    this.t += dt; this.n++; if (dt > .0205) this.late++; this.sinceUp += dt; if (this.t < .5) return;
    const ms = this.t / this.n * 1000, any = this.late > 0, slow = (ms > 17.6 || this.late / this.n > .06) && this.heavy > this.probes * .3; this.clear();
    if (!slow) { this.bad = Math.max(0, this.bad - .34); this.clean = any ? 0 : this.clean + .5; if (this.i && this.clean >= this.wait) { this.sinceUp = 0; this.set(this.i - 1); } return; }
    this.clean = 0; if (++this.bad < 2 && ms < 28) return;
    if (this.sinceUp < 12) this.wait = Math.min(240, this.wait * 2); this.sinceUp = 99; // that step up was too much: wait longer before the next try
    if (this.i < LEVELS.length - 1) this.set(this.i + (ms > 28 ? 2 : 1));
  }
}
