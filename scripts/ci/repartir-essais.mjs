// D-667 : fichiers joués par une part de la suite complète (`verifications.yml`, tâche « complet »).
//
//   node scripts/ci/repartir-essais.mjs 1/4   → un fichier par ligne
//
// - Les essais unitaires sont joués une fois, par « contrôles et tests unitaires » : la suite complète ne rejoue que ceux dont
//   le texte cite un composant préparé ici seulement, LibreOffice ou le Java livré (`COMPOSANT`). Sans lui, certains réussissent sans
//   rien jouer : une liste tenue à la main les oublierait sans que personne le voie.
// - Les autres fichiers sont répartis selon leur durée connue (`durees-essais.json`), du plus long au plus court, chacun dans la
//   part la moins chargée. Un fichier sans durée compte pour une durée ordinaire : il est toujours joué, dans une part et une seule.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DUREES = fileURLToPath(new URL('./durees-essais.json', import.meta.url));
/** Composants que seule la suite complète prépare, tels que les essais les citent. */
export const COMPOSANT = /libreoffice|soffice|build['"`, /]+java|REQUIRE_JAVA/i;
/** Joué en entier par la tâche « passerelle ODB », sur le seul système que ce lecteur accepte. */
export const AILLEURS = ['tests/integration/imports-odb.test.ts'];
/** Durée d'un fichier absent du relevé, en secondes. */
const ORDINAIRE = 5;

/** Fichiers de la suite complète, parmi tous ceux que Vitest connaît ; `lire` : texte d'un fichier d'essais. */
export const deLaSuite = (fichiers, lire = (f) => readFileSync(f, 'utf8')) => fichiers.filter((f) => !AILLEURS.includes(f) && (!/^tests\/unit(-web)?\//.test(f) || COMPOSANT.test(lire(f))));

/** Parts équilibrées : même entrée, mêmes parts, quel que soit l'ordre des fichiers. */
export function repartir(fichiers, durees, nombre) {
  const duree = (f) => (typeof durees[f] === 'number' ? durees[f] : ORDINAIRE);
  const parts = Array.from({ length: nombre }, () => ({ total: 0, fichiers: [] }));
  const ranges = [...new Set(fichiers)].sort((a, b) => duree(b) - duree(a) || (a < b ? -1 : 1));
  for (const f of ranges) {
    const part = parts.reduce((min, p) => (p.total < min.total ? p : min));
    part.total += duree(f);
    part.fichiers.push(f);
  }
  return parts;
}

/** Tous les fichiers d'essais, d'après Vitest lui-même : la configuration reste la seule règle. */
export function tousLesEssais(racine = process.cwd()) {
  const sortie = execFileSync(process.execPath, [resolve(racine, 'node_modules/vitest/vitest.mjs'), 'list', '--filesOnly', '--json'], { cwd: racine, encoding: 'utf8', maxBuffer: 1 << 26 });
  return JSON.parse(sortie.slice(sortie.indexOf('['))).map((e) => relative(racine, e.file).split(sep).join('/'));
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(process.argv[2] ?? '');
  if (!m || Number(m[1]) > Number(m[2])) throw new Error('Part attendue, par exemple « 1/4 ».');
  const part = repartir(deLaSuite(tousLesEssais()), JSON.parse(readFileSync(DUREES, 'utf8')), Number(m[2]))[Number(m[1]) - 1];
  if (part.fichiers.length === 0) throw new Error('Aucun essai dans cette part.');
  console.error(`Part ${process.argv[2]} : ${part.fichiers.length} fichiers.`);
  console.log(part.fichiers.join('\n'));
}
