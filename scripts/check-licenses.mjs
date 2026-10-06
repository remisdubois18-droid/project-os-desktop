// Inventaire des licences. Échoue si un composant embarqué dans le logiciel distribué n'a pas
// une licence permissive connue (docs/DEPENDENCIES.md). Les outils de développement sont listés à part.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PERMISSIVE = new Set(['MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense', 'Python-2.0', 'CC-BY-4.0']);
// Code réellement embarqué dans l'application construite (bundles main/preload/renderer + runtime). Les dépendances
// de ces paquets sont embarquées avec eux et contrôlées de même, sauf celles d'`electron` (téléchargement du binaire,
// non distribuées). Bibliothèques reprises sur décision Q-23 du propriétaire (2026-10-06, revue dans
// docs/DEPENDENCIES.md) : lucide-react, node-diff3, imapflow, nodemailer.
const SHIPPED = ['electron', 'react', 'react-dom', 'scheduler', 'zod', 'lucide-react', 'node-diff3', 'imapflow', 'nodemailer'];
const RUNTIME_ONLY = new Set(['electron']);

function pkgs(dir, out = new Map()) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    if (name.startsWith('@')) {
      pkgs(join(dir, name), out);
      continue;
    }
    const pj = join(dir, name, 'package.json');
    if (!existsSync(pj)) continue;
    const p = JSON.parse(readFileSync(pj, 'utf8'));
    const lic = typeof p.license === 'string' ? p.license : Array.isArray(p.licenses) ? p.licenses.map((l) => l.type).join(' OR ') : 'INCONNUE';
    out.set(p.name, { version: p.version, license: lic });
    pkgs(join(dir, name, 'node_modules'), out);
  }
  return out;
}

// Paquet trouvé comme Node le résout depuis `from` (dossier node_modules le plus proche, puis les parents).
function resolvePkg(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const pj = join(dir, 'node_modules', name, 'package.json');
    if (existsSync(pj)) return { dir: dirname(pj), p: JSON.parse(readFileSync(pj, 'utf8')) };
    if (dirname(dir) === dir) return null;
  }
}
// Fermeture des dépendances de production d'un paquet distribué (chaque version une fois).
function closure(name, from, out) {
  const r = resolvePkg(name, from);
  if (!r) return out.set(`${name}@?`, { name, version: '?', license: 'absent' });
  const key = `${r.p.name}@${r.p.version}`;
  if (out.has(key)) return out;
  const license = typeof r.p.license === 'string' ? r.p.license : Array.isArray(r.p.licenses) ? r.p.licenses.map((l) => l.type).join(' OR ') : 'INCONNUE';
  out.set(key, { name: r.p.name, version: r.p.version, license });
  if (!RUNTIME_ONLY.has(r.p.name)) for (const d of Object.keys(r.p.dependencies ?? {})) closure(d, r.dir, out);
  return out;
}

const all = pkgs('node_modules');
// Expression SPDX simple : permissive si l'une des branches OR l'est entièrement (toutes ses parties AND).
const permissive = (lic) => lic.replace(/[()]/g, '').split(/\s+OR\s+/).some((alt) => alt.split(/\s+AND\s+/).every((l) => PERMISSIVE.has(l.trim())));
let failed = false;
console.log('Composants embarqués dans le logiciel distribué :');
const shipped = new Map();
for (const name of SHIPPED) {
  const seen = new Set(shipped.keys());
  for (const [key, p] of closure(name, process.cwd(), shipped)) {
    if (seen.has(key)) continue;
    const ok = p.version !== '?' && permissive(p.license);
    if (!ok) failed = true;
    console.log(`  ${ok ? 'OK ' : 'KO '} ${key}${p.name === name ? '' : ` (par ${name})`} — ${p.license}`);
  }
}
const byLicense = new Map();
for (const [name, p] of all) byLicense.set(p.license, [...(byLicense.get(p.license) ?? []), name]);
console.log(`\nOutils de développement (${all.size} paquets, non distribués) par licence :`);
for (const [lic, names] of [...byLicense].sort((a, b) => b[1].length - a[1].length)) {
  const flag = permissive(lic) ? '' : '  ← à examiner si ce paquet devenait distribué';
  console.log(`  ${lic} : ${names.length}${flag}${permissive(lic) ? '' : ` (${names.slice(0, 8).join(', ')})`}`);
}
if (failed) {
  console.error('\nÉchec : un composant distribué n’a pas de licence permissive reconnue.');
  process.exit(1);
}
