// Makes dist/: the same game, much smaller to download. Drops the parts of three.js that Blastlight never uses, comments and spare whitespace.
// Run: npm run build   (it uses the JavaScript parser inside Node, so there is nothing to install)
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const req = createRequire(import.meta.url), acorn = req('internal/deps/acorn/acorn/dist/acorn');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'dist'), V = path.join(root, 'vendor/three');
const find = (spec, from) => spec === 'three' ? path.join(V, 'build/three.module.js') : spec.startsWith('three/addons/') ? path.join(V, 'examples/jsm', spec.slice(13)) : path.resolve(path.dirname(from), spec);
const kids = n => { const a = []; for (const k in n) { const v = n[k]; if (k === 'loc' || !v || typeof v !== 'object') continue; if (Array.isArray(v)) { for (const x of v) if (x?.type) a.push(x); } else if (v.type) a.push(v); } return a; };
const names = p => !p ? [] : p.type === 'Identifier' ? [p.name] : p.type === 'ObjectPattern' ? p.properties.flatMap(q => names(q.value || q.argument)) : p.type === 'ArrayPattern' ? p.elements.flatMap(names) : names(p.left || p.argument);
// Every identifier a statement could be reading. Property names after a dot do not count.
const reads = (n, set = new Set()) => { if (n.type === 'Identifier') set.add(n.name); else if (n.type === 'MemberExpression' && !n.computed) reads(n.object, set); else if ((n.type === 'Property' || n.type === 'MethodDefinition' || n.type === 'PropertyDefinition') && !n.computed) { if (n.value) reads(n.value, set); } else for (const k of kids(n)) reads(k, set); return set; };

// 1. Read every file the game can reach, and split each into top-level statements.
const mods = new Map();
function read(file) { if (mods.has(file)) return; const src = fs.readFileSync(file, 'utf8'), comments = [], tokens = [], ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', onComment: comments, onToken: tokens }), m = { file, src, tokens, imports: new Map(), exports: new Map(), stars: [], parts: [], owner: new Map(), vendor: file.startsWith(V) }; mods.set(file, m);
  for (const n of ast.body) {
    if (n.type === 'ImportDeclaration') { const f = find(n.source.value, file); for (const s of n.specifiers) m.imports.set(s.local.name, { from: f, name: s.type === 'ImportNamespaceSpecifier' ? '*' : s.type === 'ImportDefaultSpecifier' ? 'default' : s.imported.name }); if (!n.specifiers.length) throw Error('bare import in ' + file); read(f); continue; }
    if (n.type === 'ExportAllDeclaration') { const f = find(n.source.value, file); m.stars.push(f); read(f); continue; }
    if (n.type === 'ExportDefaultDeclaration') throw Error('default export in ' + file);
    let d = n; if (n.type === 'ExportNamedDeclaration') { if (!n.declaration) { const f = n.source && find(n.source.value, file); if (f) read(f); for (const s of n.specifiers) m.exports.set(s.exported.name, f ? { from: f, name: s.local.name } : { local: s.local.name }); continue; } d = n.declaration; }
    const add = (node, a, b, own, lead = '') => { const p = { a, b, own, lead, uses: reads(node), live: false }; m.parts.push(p); for (const o of own) m.owner.set(o, p); return p; };
    if (d.type === 'VariableDeclaration') { for (const v of d.declarations) { const own = names(v.id), p = add(v, v.start, v.end, own, d.kind + ' '); if (!m.vendor) p.root = true; if (n !== d) for (const o of own) m.exports.set(o, { local: o }); } continue; }
    if (d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') { const p = add(d, d.start, d.end, [d.id.name]); if (!m.vendor && d.type === 'ClassDeclaration') p.root = true; if (n !== d) m.exports.set(d.id.name, { local: d.id.name }); continue; }
    const p = add(d, d.start, d.end, []); let t = d.type === 'ExpressionStatement' && d.expression.type === 'AssignmentExpression' ? d.expression.left : null; while (t?.type === 'MemberExpression') t = t.object;
    if (m.vendor && t?.type === 'Identifier') { p.uses = reads(d.expression.right); p.with = t.name; } else p.root = true; } }

// 2. Follow what is used, starting from the game itself.
const used = new Map(); // file → exported names somebody asked for
function want(file, name) { const m = mods.get(file); if (name === '*') return; const e = m.exports.get(name); if (!e) { for (const f of m.stars) if (mods.get(f).exports.has(name)) return want(f, name); throw Error(`${name} is not exported by ${file}`); }
  (used.get(file) || used.set(file, new Set()).get(file)).add(name); if (e.from) want(e.from, e.name); else touch(m, e.local); }
function touch(m, name) { const p = m.owner.get(name); if (p) return live(m, p); const i = m.imports.get(name); if (i) { (m.taken ||= new Set()).add(name); want(i.from, i.name); } }
function live(m, p) { if (p.live) return; p.live = true; for (const u of p.uses) touch(m, u); for (const q of m.parts) if (q.with && p.own.includes(q.with)) live(m, q); }
const entry = path.join(root, 'src/main.js'); read(entry);
for (const m of mods.values()) for (const [local, i] of m.imports) if (i.name === '*') { const seen = (n, up) => { if (n.type === 'Identifier' && n.name === local) { if (up.type === 'ImportNamespaceSpecifier') return; if (up.type !== 'MemberExpression' || up.object !== n || up.computed) throw Error(`${local} is used as a whole in ${m.file}`); want(i.from, up.property.name); return; } for (const k of kids(n)) seen(k, n); }; seen(acorn.parse(m.src, { ecmaVersion: 'latest', sourceType: 'module' }), {}); }
for (const m of mods.values()) for (const p of m.parts) if (p.root) live(m, p);

// 3. Write each file again, token by token. A line break is kept wherever the source had one between tokens, so nothing changes meaning.
const word = /[\w$\\\u0080-\uffff]/, glsl = s => /void main|gl_|uniform |varying |#(ifdef|ifndef|if|define|include)|vec[234]|float /.test(s) ? s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/[ \t]*\/\/[^\n]*\n/g, '\n').replace(/[ \t]*\n\s*/g, '\n') : s; // spaces next to a ${…} stay: they can matter
function code(m, a, b) { let s = '', end = a, lo = 0, hi = m.tokens.length; while (lo < hi) { const k = lo + hi >> 1; if (m.tokens[k].start < a) lo = k + 1; else hi = k; }
  for (let i = lo; i < m.tokens.length && m.tokens[i].start < b; i++) { const t = m.tokens[i]; if (t.end > b) break; const tpl = t.type.label === 'template', gap = m.src.slice(end, t.start), txt = m.src.slice(t.start, t.end);
    if (gap) { const x = s.at(-1) || '', y = txt[0] || ''; if (/\n/.test(gap)) { if (!/[{,;(\[=:?&|]/.test(x) || !s) s += s ? '\n' : ''; } else if ((word.test(x) && word.test(y)) || (x === '+' && y === '+') || (x === '-' && y === '-') || (x === '/' && y === '/') || (/\d/.test(x) && y === '.')) s += ' '; }
    s += tpl ? glsl(txt) : txt; end = t.end; } return s; }
const short = new Map([...mods.keys()].map(f => [f, path.basename(f)])), size = {}; if (new Set(short.values()).size !== short.size) throw Error('two files share a name');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'js'), { recursive: true }); fs.mkdirSync(path.join(out, 'fonts'));
for (const [f, m] of mods) { const by = new Map(), lines = []; for (const [l, i] of m.imports) { if (i.name !== '*' && !m.taken?.has(l)) continue; (by.get(i.from) || by.set(i.from, []).get(i.from)).push([l, i.name]); }
  for (const [from, list] of by) { const star = list.find(q => q[1] === '*'), some = list.filter(q => q[1] !== '*').map(([l, n]) => l === n ? l : `${n} as ${l}`); if (star) lines.push(`import*as ${star[0]} from'./${short.get(from)}'`); if (some.length) lines.push(`import{${some}}from'./${short.get(from)}'`); }
  for (const p of m.parts) if (p.live) lines.push(p.lead + code(m, p.a, p.b));
  const names = [...used.get(f) || []], own = names.filter(n => m.exports.get(n).local), pass = names.filter(n => m.exports.get(n).from); if (own.length) lines.push(`export{${own.map(n => m.exports.get(n).local === n ? n : `${m.exports.get(n).local} as ${n}`)}}`); for (const n of pass) { const e = m.exports.get(n); lines.push(`export{${e.name === n ? n : `${e.name} as ${n}`}}from'./${short.get(e.from)}'`); }
  const star = m.stars.length ? 1 : 0; if (star && !m.vendor) throw Error('export * in ' + f);
  const text = (m.vendor ? '/* three.js, MIT licence, see LICENSE-three.txt */\n' : '') + lines.join('\n') + '\n'; acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module' }); fs.writeFileSync(path.join(out, 'js', short.get(f)), text); size['js/' + short.get(f)] = text.length; }

// Songs are copied as they are. The game asks for each one only when it is needed, after it is playable.
const songs = fs.existsSync(path.join(root, 'music')) ? fs.readdirSync(path.join(root, 'music')).filter(f => f.endsWith('.mp3')) : []; if (songs.length) fs.mkdirSync(path.join(out, 'music')); if (fs.existsSync(path.join(root, 'music/full'))) fs.cpSync(path.join(root, 'music/full'), path.join(out, 'music/full'), { recursive: true }); // the Jukebox's full versions, each loaded when it is played
for (const f of songs) { fs.copyFileSync(path.join(root, 'music', f), path.join(out, 'music', f)); console.log(`song: ${f}, ${(fs.statSync(path.join(root, 'music', f)).size / 1048576).toFixed(1)} MB, loaded only when played`); }

// The five small track pictures on the track cards: also asked for after the game is up.
fs.cpSync(path.join(root, 'pics'), path.join(out, 'pics'), { recursive: true }); console.log(`pictures: ${(fs.readdirSync(path.join(root, 'pics')).reduce((a, f) => a + fs.statSync(path.join(root, 'pics', f)).size, 0) / 1024).toFixed(0)} KB, loaded after the game is up`);

// 4. The page: no import map needed, and every file is asked for at once instead of one after another.
fs.copyFileSync(path.join(V, 'LICENSE'), path.join(out, 'LICENSE-three.txt')); fs.copyFileSync(path.join(root, 'fonts/blastlight.ttf'), path.join(out, 'fonts/blastlight.ttf')); size['fonts/blastlight.ttf'] = fs.statSync(path.join(out, 'fonts/blastlight.ttf')).size;
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'); const total = Object.values(size).reduce((a, b) => a + b, 0), swap = (a, b) => { if (html.split(a).length !== 2) throw Error('index.html changed near ' + a); html = html.replace(a, () => b); };
swap(html.match(/<script type="importmap">.*?<\/script>/)[0], '<link rel="preload" as="font" type="font/ttf" href="fonts/blastlight.ttf" crossorigin>' + Object.keys(size).filter(f => f.startsWith('js/')).map(f => `<link rel="modulepreload" href="${f}">`).join(''));
swap('src="./src/main.js"', 'src="js/main.js"'); swap('/*sizes*/{}', JSON.stringify(size)); fs.writeFileSync(path.join(out, 'index.html'), html); size['index.html'] = html.length;
const gz = f => zlib.gzipSync(fs.readFileSync(path.join(out, f)), { level: 9 }).length; let sum = 0; for (const f in size) { const z = gz(f); sum += z; console.log(`${(size[f] / 1024).toFixed(0).padStart(6)} KB  ${(z / 1024).toFixed(1).padStart(6)} KB compressed  ${f}`); } console.log(`dist/ is ${(sum / 1024).toFixed(0)} KB to download, compressed (${((total + html.length) / 1024).toFixed(0)} KB before compression)`);
