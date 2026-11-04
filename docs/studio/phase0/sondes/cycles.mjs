// Graphe d'imports relatifs de src/ (lecture seule) : cycles (Tarjan) et liens studio <-> methods <-> renderer.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const REPO = process.argv[2];
const ROOT = resolve(REPO, 'src');
function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}
const RE = /(?:^|[;{}])\s*(?:import|export)\b(\s+type\b)?[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/gm;
function resolveSpec(file, spec) {
  const base = resolve(dirname(file), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}
const files = walk(ROOT);
const graph = new Map(); // value edges only (type-only imports excluded: erased at runtime)
const graphAll = new Map();
for (const f of files) {
  const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const val = new Set();
  const all = new Set();
  for (const m of code.matchAll(RE)) {
    const spec = m[2] ?? m[3];
    if (!spec || !spec.startsWith('.')) continue;
    const t = resolveSpec(f, spec.replace(/\?raw$/, ''));
    if (!t) continue;
    all.add(t);
    if (!m[1]) val.add(t);
  }
  graph.set(f, val);
  graphAll.set(f, all);
}
function scc(g) {
  let index = 0;
  const idx = new Map(), low = new Map(), on = new Set(), st = [], out = [];
  function strong(v) {
    idx.set(v, index); low.set(v, index); index++; st.push(v); on.add(v);
    for (const w of g.get(v) ?? []) {
      if (!idx.has(w)) { strong(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (on.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const comp = [];
      let w;
      do { w = st.pop(); on.delete(w); comp.push(w); } while (w !== v);
      if (comp.length > 1) out.push(comp);
    }
  }
  for (const v of g.keys()) if (!idx.has(v)) strong(v);
  return out;
}
const rel = (f) => relative(REPO, f);
const focus = (c) => c.some((f) => /core\/(studio|methods|domain|packs|contracts)|features\/studio|modules\/(studio|core|packs)/.test(f));
for (const [name, g] of [['valeur (imports à l’exécution)', graph], ['tous (y compris import type)', graphAll]]) {
  const comps = scc(g);
  console.log(`\n== Cycles, graphe ${name} : ${comps.length} composante(s) fortement connexe(s) de taille > 1`);
  for (const c of comps.filter(focus)) console.log(` - [${c.length}] ${c.map(rel).sort().join(' | ')}`);
  const other = comps.filter((c) => !focus(c)).length;
  if (other) console.log(` (+ ${other} hors périmètre studio/méthodes)`);
}
// Liens entre zones
const zone = (f) => {
  const r = rel(f);
  if (r.startsWith('src/core/studio')) return 'core/studio';
  if (r.startsWith('src/core/methods')) return 'core/methods';
  if (r.startsWith('src/core/domain')) return 'core/domain';
  if (r.startsWith('src/core/packs')) return 'core/packs';
  if (r.startsWith('src/core/contracts')) return 'core/contracts';
  if (r.startsWith('src/renderer/features/studio')) return 'renderer/studio';
  if (r.startsWith('src/backend/modules/studio')) return 'backend/studio';
  if (r.startsWith('src/backend/modules/core')) return 'backend/core';
  return null;
};
const counts = new Map();
for (const [f, ts] of graphAll) {
  const a = zone(f);
  if (!a) continue;
  for (const t of ts) {
    const b = zone(t);
    if (!b || a === b) continue;
    const k = `${a} -> ${b}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
}
console.log('\n== Imports entre zones (nombre d’instructions d’import)');
for (const [k, n] of [...counts].sort()) console.log(` ${k} : ${n}`);
// Qui importe core/methods/builtin et library (données de méthode embarquées)
console.log('\n== Importeurs de core/methods (hors core/methods)');
for (const [f, ts] of graphAll) {
  if (rel(f).startsWith('src/core/methods')) continue;
  const hits = [...ts].filter((t) => rel(t).startsWith('src/core/methods'));
  if (hits.length) console.log(` ${rel(f)} -> ${hits.map(rel).join(', ')}`);
}
