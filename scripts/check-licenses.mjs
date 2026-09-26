// Inventaire des licences. Échoue si un composant embarqué dans le logiciel distribué n'a pas
// une licence permissive connue (docs/DEPENDENCIES.md). Les outils de développement sont listés à part.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PERMISSIVE = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense', 'Python-2.0', 'CC-BY-4.0']);
// Code réellement embarqué dans l'application construite (bundles main/preload/renderer + runtime).
const SHIPPED = ['electron', 'react', 'react-dom', 'scheduler', 'zod'];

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

const all = pkgs('node_modules');
const permissive = (lic) => lic.replace(/[()]/g, '').split(/\s+(?:OR|AND)\s+/).some((l) => PERMISSIVE.has(l.trim()));
let failed = false;
console.log('Composants embarqués dans le logiciel distribué :');
for (const name of SHIPPED) {
  const p = all.get(name);
  const ok = p && permissive(p.license);
  if (!ok) failed = true;
  console.log(`  ${ok ? 'OK ' : 'KO '} ${name}@${p?.version ?? '?'} — ${p?.license ?? 'absent'}`);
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
