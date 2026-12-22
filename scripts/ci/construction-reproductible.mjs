// EFC-01 (audit du 21/12/2026) : construction reproductible. Construit l'application plusieurs fois de suite (défaut : 3)
// et compare l'empreinte SHA-256 de chaque fichier de dist/ (cartes des sources comprises). Le moindre écart (fichier en
// plus, en moins ou différent) fait échouer, avec la liste des fichiers en cause.
//
//   node scripts/ci/construction-reproductible.mjs [--fois N]
//
// Copie de travail propre : la date inscrite est celle du commit (scripts/build-stamp.mjs), rien à régler. Copie modifiée :
// SOURCE_DATE_EPOCH est fixé pour l'essai (sinon l'heure de chaque construction changerait dist/main/main.js), et c'est dit.
// Laisse dist/ dans l'état de la dernière construction, ordinaire.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildStamp } from '../build-stamp.mjs';

/** Empreintes des fichiers d'un dossier, par chemin relatif (séparateur « / »), triées. */
export function empreintes(dir) {
  const out = new Map();
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.set(relative(dir, p).split(sep).join('/'), createHash('sha256').update(readFileSync(p)).digest('hex'));
    }
  };
  walk(dir);
  return out;
}

/** Écarts entre deux relevés : fichiers absents d'un côté, ou d'empreinte différente. */
export function ecarts(a, b) {
  const out = [];
  for (const [f, h] of a) if (!b.has(f)) out.push(`${f} : absent de la construction suivante`);
  else if (b.get(f) !== h) out.push(`${f} : contenu différent`);
  for (const f of b.keys()) if (!a.has(f)) out.push(`${f} : apparu dans la construction suivante`);
  return out;
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const i = process.argv.indexOf('--fois');
  const fois = i > 0 ? Number(process.argv[i + 1]) : 3;
  if (!Number.isInteger(fois) || fois < 2) throw new Error('--fois : nombre entier d’au moins 2 attendu.');
  const env = { ...process.env };
  if (buildStamp().dirty && !env.SOURCE_DATE_EPOCH) {
    env.SOURCE_DATE_EPOCH = '1798761600';
    console.log('Copie de travail modifiée : SOURCE_DATE_EPOCH fixé pour l’essai (la date d’une telle construction serait sinon l’heure).');
  }
  let premier = null;
  for (let n = 1; n <= fois; n++) {
    const r = spawnSync(process.execPath, ['scripts/build.mjs'], { stdio: ['ignore', 'ignore', 'inherit'], env });
    if (r.status !== 0) {
      console.error(`Construction ${n}/${fois} en échec (code ${r.status}).`);
      process.exit(1);
    }
    const releve = empreintes('dist');
    if (!premier) {
      premier = releve;
      console.log(`Construction 1/${fois} : ${releve.size} fichiers.`);
      continue;
    }
    const diff = ecarts(premier, releve);
    if (diff.length) {
      console.error(`Construction ${n}/${fois} différente de la première (${diff.length} écart(s)) :\n- ${diff.slice(0, 50).join('\n- ')}`);
      process.exit(1);
    }
    console.log(`Construction ${n}/${fois} : identique à la première.`);
  }
  console.log(`Construction reproductible : ${fois} constructions identiques (${premier.size} fichiers).`);
}
