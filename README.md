![Blastlight: a teal and yellow racing ship blasting past molten rings](art/thumbnail.jpg)

# Blastlight
A browser space racer: three laps against seven rivals, on five tracks: Breaker's Yard (an orbital shipbreaking yard), Meridian (through and along a city-ship), Hoarfrost (an ice moon), Ninth City (a city at night, in rain and above the cloud) and Helion (a power station skimming a star).

Made by Smixy.

**[Play it in your browser](https://sansirk-design.github.io/blastlight/)** on a computer with a keyboard.

**Flashing lights:** the game has bright, fast-moving lights. Lights and light rings rush past quickly on every track, most of all in Meridian's core tunnel.

**To run it on your computer:** download this repo, run `python3 -m http.server 8125` inside it, then open http://localhost:8125. Nothing needs installing.

**Controls:** see How to play on the main menu.

## How it's made

- `src/sim.js`: courses, flight, rivals and rules. Each course is an entry in `TRACKS`: control points, sections, gates, repair lanes and the key its best time is saved under. A section's flag (`pipe`, `drum`, `core`...) picks its scenery. Tuning numbers are in `TUNE`; rival strength is `SKILL`.
  Heat, hull damage, repair lanes and the side dash live here too, so rivals follow the same rules.
- `src/ships.js`: three ship classes (Kestrel, Pike, Hauler), liveries, race numbers, engines and flames
- `src/skin.js`: curved hulls and wings, covered in separately fitted armour plates
- `src/world.js`: the shared stage (lights, sky, gates, two sun shadow maps: one sharp near the player, one wide)
- `src/yard.js`: Breaker's Yard. Hull tunnels, cranes, smelter, freighters, scrap, the ringed planet, and rocks in three levels of detail
- `src/ark.js`: Meridian. `ZONES` sets the light, haze and reflections of each part of the ship; only the sections around the player are drawn
- `src/twists.js`: shows the one feature that sets each track apart (magnets, currents, geysers, crosswinds, shade). Which track has what is `twist` in `TRACKS`, strengths are in `TUNE`, rules are `twists()` and `feel()` in `src/sim.js`
- `src/common.js`: what the three newer tracks share. Placing things along the course, drawing only what is near, lamps, hazards, drifting motes, and light that changes from section to section (each track's `ZONES`)
- `src/frost.js`: Hoarfrost. The ground is one height field shaped around the course; the Blue Vault is a cave with openings to the sky
- `src/city.js`: Ninth City. Towers light their own windows in the shader; `CLOUD` is the height of the cloud the course climbs through
- `src/clouds.js`: the sea of cloud above Ninth City. Its shape and moon shadows are painted once at load, and it opens around the course where the ship passes through
- `src/helion.js`: Helion. The star, the mirrors, the heat shield, the captured flare and the collector
- `src/surfaces.js`: detailed surfaces for every track (clean and wrecked plating, ice, concrete, solar cells, asteroid rock, deck, containers, building fronts, town map), painted on the graphics card at load, plus how lamps light them and the soft shadows under objects
- `src/quality.js`: keeps the game at 60 frames a second. If the graphics card falls behind it lowers resolution, edge smoothing, motion blur and far detail step by step, and raises them again when there is room
- `src/kit.js`: noise, textures (including ship paint wear), simple parts, greebles, trusses and cables
- `src/menu.js`: main menu, track select (hologram) and ship select. The main menu plays over a live race (`demo()` in `src/main.js`). `SHOTS` sets the camera for the other two
- `tools/font.mjs`: draws the Blastlight typeface and writes `fonts/blastlight.ttf`
- `src/main.js`: controls, HUD, camera (tilt amounts are in `TILT`, field of view and distance in `LENS`)
- `src/post.js`: ambient occlusion (`aoStrength`), motion blur, bloom, film grade
- `src/audio.js`: synthesised sound effects, menu sounds (`ui()`), songs and the built-in tunes used where a song is missing
- `music/`: songs, named `menu.mp3`, `yard.mp3`, `meridian.mp3`, `hoarfrost.mp3`, `ninth.mp3`, `helion.mp3`. Made in Suno, then cut and mixed (128 kbps) so they repeat on the beat; the repeat points are `LOOP` in `src/audio.js`, and a replacement file of another length repeats as a whole. Drop one in and it plays; run the build again to include it in `dist/`
- `node test/race.mjs`: simulates full races on every track at several skill levels (add a track's id to run only that one)

A track's scenery is built the first time it is chosen, so the first visit takes a second or two.

All models, textures and sounds are generated in code. Three.js is in `vendor/` (MIT).
URL options: `?go` skips the title, `?scale=1` fixes the render resolution.

## Putting it online

Run `npm run build`. It writes `dist/`, a small version of the game (about 250 KB to download on a host that compresses files, as most do). Upload that folder. Nothing needs installing. Run it again after every change to the source.

Menus: layout and style live in `index.html` (sized in `rem`, 1/100 of a 16:9 screen's width); the 3D parts are in `src/menu.js`. `pics/` holds one in-game picture per track for the track cards, loaded after the game is up. Browsers that block sound until a key press show the "Press any key" opening screen; others go straight to the menu with music.

Jukebox: `src/jukebox.js` plays the full songs in `music/full/` (each fetched when it is first played). The list and lengths are at the top of that file.

Logo: `pics/logo.webp` (transparent, cut from the artwork Smixy supplied), used on the main menu and the opening screen.
