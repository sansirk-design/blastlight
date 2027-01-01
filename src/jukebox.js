// The Jukebox: plays the full songs, endings included (races use the trimmed, looping copies in music/). Runs over the live race of the main menu.
const $ = q => document.querySelector(q), mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const GENRE = { menu: 'Electro house', yard: 'Industrial breakbeat', meridian: 'Progressive trance', hoarfrost: 'Liquid drum and bass', ninth: 'Dark synthwave', helion: 'Cinematic techno' };
const SECONDS = { menu: 63, yard: 115, meridian: 157, hoarfrost: 88, ninth: 142, helion: 135 }, calm = matchMedia('(prefers-reduced-motion: reduce)');
export class Jukebox {
  constructor(sound, tracks, unmute) { this.sound = sound; this.unmute = unmute; this.songs = [{ id: 'menu', name: 'Blasting With Light', from: 'Plays on the main menu' }, ...tracks.map(t => ({ id: t.id, name: t.name, from: `Plays on ${t.name}` }))]; this.i = 0; this.open = false; this.urls = {}; this.ask = 0; this.bars = new Float32Array(56);
    const el = this.el = new Audio(); el.addEventListener('ended', () => this.play(this.i + 1)); for (const n of ['play', 'pause', 'loadedmetadata']) el.addEventListener(n, () => this.show());
    $('#songs').innerHTML = this.songs.map((s, i) => `<li><button data-i="${i}"><i aria-hidden="true">${i + 1}</i><b>${s.name}</b><span>${mmss(SECONDS[s.id])}</span></button></li>`).join(''); this.rows = [...document.querySelectorAll('#songs button')]; this.rows.forEach((b, i) => b.onclick = () => this.choose(i));
    $('#j-prev').onclick = () => this.skip(-1); $('#j-next').onclick = () => this.skip(1); $('#j-play').onclick = () => this.toggle(); $('#seek').oninput = e => this.seek(e.target.value / 1000 * this.length);
    const m = navigator.mediaSession; if (m) for (const [k, f] of [['play', () => this.toggle()], ['pause', () => this.toggle()], ['previoustrack', () => this.skip(-1)], ['nexttrack', () => this.skip(1)]]) this['m_' + k] = () => m.setActionHandler(k, this.open ? f : null); }
  get length() { return this.el.duration || SECONDS[this.songs[this.i].id]; }
  get playing() { return this.open && !this.el.paused; }
  // Opening it carries the menu theme on from where it is.
  enter() { this.open = true; const at = this.sound.playing === 'menu' ? this.sound.position() : 0; this.keys(); this.sound.muted ? (this.i = 0, this.load(0, 0, false)) : this.play(0, at); }
  leave() { if (!this.open) return; this.open = false; this.ask++; this.el.pause(); this.keys(); if (navigator.mediaSession) navigator.mediaSession.metadata = null; }
  keys() { for (const k of ['play', 'pause', 'previoustrack', 'nexttrack']) this['m_' + k]?.(); }
  choose(i) { this.sound.ui('pick', i); this.play(i); }
  skip(d) { this.choose((this.i + d + this.songs.length) % this.songs.length); }
  toggle() { if (this.el.paused || this.sound.muted) { if (this.sound.muted) this.unmute(); this.el.src && !this.failed ? this.el.play() : this.play(this.i); } else this.el.pause(); }
  seek(t) { if (this.el.duration) this.el.currentTime = Math.min(this.el.duration - .1, Math.max(0, t)); this.update(0); }
  play(i, at = 0) { if (this.sound.muted) this.unmute(); return this.load((i + this.songs.length) % this.songs.length, at, true); }
  async load(i, at, go) { const n = ++this.ask, s = this.songs[i], el = this.el; this.i = i; this.failed = false; this.wait = true; el.pause(); this.show();
    try { this.urls[s.id] ||= URL.createObjectURL(await fetch(`music/full/${s.id}.mp3`).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); })); if (n !== this.ask) return; if (!this.node) { const c = this.sound.c; this.node = c.createMediaElementSource(el); this.node.connect(this.sound.mus); this.an = c.createAnalyser(); this.an.fftSize = 2048; this.an.smoothingTimeConstant = .72; this.node.connect(this.an); this.data = new Uint8Array(1024); }
      el.src = this.urls[s.id]; if (at) el.currentTime = at; this.wait = false; if (go) await el.play(); } catch (e) { if (n !== this.ask || e.name === 'AbortError') return; this.wait = false; this.failed = e.name !== 'NotAllowedError'; }
    if (n === this.ask) this.show(); }
  show() { const s = this.songs[this.i], on = !this.el.paused; this.rows.forEach((b, i) => { b.setAttribute('aria-current', i === this.i); b.classList.toggle('on', i === this.i && on); }); $('#j-name').textContent = s.name; $('#j-genre').textContent = GENRE[s.id]; $('#j-from').textContent = this.failed ? 'This song could not load. Press play to try again.' : this.wait ? 'Loading…' : s.from; $('#j-art').style.backgroundImage = s.id === 'menu' ? '' : `url(pics/${s.id}.webp)`; $('#j-art').classList.toggle('logo-art', s.id === 'menu');
    $('#j-play use').setAttribute('href', on ? '#i-pause' : '#i-play'); $('#j-play').setAttribute('aria-label', on ? 'Pause' : 'Play'); if (this.open && navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: 'Blastlight' }); this.update(0); }
  // Every frame: time, position and the level bars.
  update(dt) { const t = this.wait ? 0 : this.el.currentTime, seek = $('#seek'), v = Math.round(t / this.length * 1000), sec = Math.floor(t); if (v !== this.v) { this.v = v; seek.value = v; seek.style.setProperty('--v', v / 10 + '%'); } if (sec !== this.sec || this.len !== this.length) { this.sec = sec; this.len = this.length; $('#j-now').textContent = mmss(t); $('#j-len').textContent = mmss(Math.round(this.length)); seek.setAttribute('aria-valuetext', `${mmss(t)} of ${mmss(Math.round(this.length))}`); }
    if (!dt || !this.an) return; const c = this.cv ||= $('#levels'), N = this.bars.length, x = this.x ||= c.getContext('2d'); if (this.w !== innerWidth || this.h !== innerHeight) { this.w = innerWidth; this.h = innerHeight; c.width = Math.min(900, c.clientWidth); c.height = c.clientHeight; this.lit = this.strip(c.width / N, c.height); }
    const w = c.width, h = c.height, step = w / N, rows = Math.floor(h / 7); this.an.getByteFrequencyData(this.data); x.clearRect(0, 0, w, h);
    for (let i = 0; i < N; i++) { const a = 2 * 300 ** (i / N), b = Math.max(a + 1, 2 * 300 ** ((i + 1) / N)); let m = 0; for (let k = a | 0; k < b; k++) m = Math.max(m, this.data[k]); const goal = calm.matches ? .25 : Math.min(1, Math.max(0, m / 255 * (1 + i / N * .45) - .42) / .78) ** 1.3; this.bars[i] += (goal - this.bars[i]) * (1 - Math.exp(-dt * (goal > this.bars[i] ? 30 : 9))); const n = Math.max(1, Math.ceil(this.bars[i] * rows)) * 7; x.drawImage(this.lit, 0, h - n, step, n, i * step, h - n, step, n); } }
  // One fully lit bar, drawn once; each frame copies as much of it as the level calls for.
  strip(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = h; const x = c.getContext('2d'); for (let y = h, k = 0; y > 0; y -= 7, k++) { x.fillStyle = y < h * .28 ? '#fff0d0' : y < h * .6 ? '#ffb02e' : '#ff8a00'; x.fillRect(0, y - 5, w - 3, 5); } return c; }
}
