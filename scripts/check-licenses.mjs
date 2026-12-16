// Inventaire des licences. Échoue si un composant embarqué dans le logiciel distribué, ou une de ses dépendances, n'a
// pas une licence permissive connue (docs/DEPENDENCIES.md). Les outils de développement sont listés à part. Règles
// communes (liste `SHIPPED`, fermeture, expression SPDX) : `scripts/licences-lib.mjs`. Le contrôle après regroupement
// (`scripts/build.mjs`) refuse en plus tout paquet regroupé hors de cette fermeture.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isPermissive, licenceAcceptee, shippedClosure } from './licences-lib.mjs';
import { inspectAccessComponent, inspectJavaComponent, inspectOdbComponent, inspectSheetjsComponent } from './check-package.mjs';
import { prepareSheetjs } from './sheetjs/prepare.mjs';
import { oneManifestPins } from './one-manifest-pins.mjs';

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

let failed = false;
try {
  const pins = await oneManifestPins();
  console.log(Object.keys(pins).length ? `ONE : exception MPL ciblée, sources et notices vérifiées (${Object.keys(pins).join(', ')}).` : 'ONE facultatif non préparé ; aucun composant MPL distribué.');
} catch (error) { failed = true; console.error(error instanceof Error ? error.message : 'ONE : contrôle de licence impossible.'); }
const accessProblems = inspectAccessComponent('build/access');
if (accessProblems.length) { failed = true; console.error(accessProblems.join('\n')); }
else console.log(existsSync('build/access') ? 'Lecteur Access préparé : Jackcess 5.0.3, Apache-2.0 ; avis et empreintes vérifiés.' : 'Lecteur Access facultatif non préparé ; aucune bibliothèque Access distribuée.');
// Runtime Java livré (D-341) : Temurin, GPLv2 avec l'exception « Classpath » (redistribution permise, textes gardés
// dans legal/ par jlink).
for (const target of ['win32-x64', 'linux-x64']) {
  const dir = join('build', 'java', target);
  const javaProblems = inspectJavaComponent(dir, { win: target === 'win32-x64' });
  if (javaProblems.length) { failed = true; console.error(javaProblems.join('\n')); }
  else if (existsSync(dir)) console.log(`Runtime Java ${target} préparé : Temurin 21.0.13+9, GPL-2.0 avec exception Classpath ; textes de licence présents.`);
}
const odbProblems = inspectOdbComponent('resources/odb', { source: true });
if (odbProblems.length) { failed = true; console.error(odbProblems.join('\n')); }
else console.log(existsSync('resources/odb')
  ? 'Composant ODB : passerelle Python Project OS et deux sondes synthétiques propres au produit, empreintes vérifiées ; aucun runtime tiers distribué. LibreOffice/UNO, Java et bwrap sont installés séparément. Sources Project OS : licence du projet (UNLICENSED).'
  : 'Lecteur ODB facultatif absent ; aucun runtime ODB tiers distribué.');
// SheetJS CE (export XLSB) : toujours embarqué (`npm run build` le prépare, le contrôle du paquet l'exige). Préparé ici
// hors ligne depuis la source épinglée, puis inspecté comme dans le paquet : licence Apache-2.0, avis et empreintes
// (revue du 2026-10-14, zone 4 : la licence SheetJS n'était pas couverte par cet inventaire).
{
  const dir = mkdtempSync(join(tmpdir(), 'pos-licences-sheetjs-'));
  try {
    prepareSheetjs(join(dir, 'sheetjs'));
    const problems = inspectSheetjsComponent(join(dir, 'sheetjs'), true);
    if (problems.length) { failed = true; console.error(problems.join('\n')); }
    else console.log('SheetJS Community Edition 0.20.3 (export XLSB) : Apache-2.0 ; licence, avis, provenance et empreintes vérifiés.');
  } catch (error) { failed = true; console.error(error instanceof Error ? error.message : 'SheetJS : contrôle de licence impossible.'); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log('Composants embarqués dans le logiciel distribué :');
const shown = new Set();
for (const e of shippedClosure()) {
  const [, p] = e;
  const key = `${p.name}@${p.version}`;
  const ok = p.dir !== null && licenceAcceptee(p.name, p.license);
  if (!ok) failed = true;
  if (shown.has(key) && ok) continue;
  shown.add(key);
  console.log(`  ${ok ? 'OK ' : 'KO '} ${key}${p.name === p.via ? '' : ` (par ${p.via})`} — ${p.license}`);
}
const all = pkgs('node_modules');
const byLicense = new Map();
for (const [name, p] of all) byLicense.set(p.license, [...(byLicense.get(p.license) ?? []), name]);
console.log(`\nOutils de développement (${all.size} paquets, non distribués) par licence :`);
for (const [lic, names] of [...byLicense].sort((a, b) => b[1].length - a[1].length)) {
  const ok = isPermissive(lic);
  console.log(`  ${lic} : ${names.length}${ok ? '' : '  ← à examiner si ce paquet devenait distribué'}${ok ? '' : ` (${names.slice(0, 8).join(', ')})`}`);
}
if (failed) {
  console.error('\nÉchec : un composant distribué n’a pas de licence permissive reconnue.');
  process.exit(1);
}
