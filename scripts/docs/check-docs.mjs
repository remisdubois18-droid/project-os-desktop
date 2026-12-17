// Contrôle des documents de référence (D-381, constat ARCH-N04 de l'audit du 2026-12-16) :
// 1. aucun fichier .md de docs/ au-delà de 150 Ko (sauf exceptions listées, qui ne doivent pas grossir) ;
// 2. aucune ligne de plus de 1 000 caractères dans l'index des décisions (docs/DECISIONS.md) : une décision longue va dans
//    docs/decisions/ (node scripts/docs/decouper-decisions.mjs) ;
// 3. aucun renvoi mort dans README.md, CLAUDE.md, AGENTS.md et docs/ : lien Markdown relatif ou chemin cité entre
//    accents graves (`docs/…`, `src/…`, `tests/…`, `scripts/…`, `resources/…`, `.github/…`) qui ne mène à rien.
//    Les textes recopiés tels quels (docs/archive/, docs/decisions/, docs/contrats/) ne sont pas contrôlés : ils gardent
//    leurs renvois d'époque. Les chemins sous resources/ sont produits par les scripts de préparation et ne sont pas
//    contrôlés.
// Usage : node scripts/docs/check-docs.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAX = 150 * 1024;
/** Fichiers tolérés au-delà de 150 Ko, avec leur taille d'aujourd'hui (ils ne doivent pas grossir). */
const EXCEPTIONS = { 'docs/guide/04-projets-vues.md': 240 * 1024 };
const HISTORIQUES = ['docs/archive/', 'docs/decisions/', 'docs/contrats/', 'docs/guide/archive/'];
const erreurs = [];

function fichiers(dossier) {
  const out = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) out.push(...fichiers(chemin));
    else if (nom.endsWith('.md')) out.push(chemin);
  }
  return out;
}

const docs = fichiers(join(racine, 'docs'));
for (const f of docs) {
  const rel = relative(racine, f).replaceAll('\\', '/');
  const taille = statSync(f).size;
  const plafond = EXCEPTIONS[rel] ?? MAX;
  if (taille > plafond) erreurs.push(`${rel} : ${Math.round(taille / 1024)} Ko, au-delà de ${Math.round(plafond / 1024)} Ko`);
}

readFileSync(join(racine, 'docs', 'DECISIONS.md'), 'utf8')
  .split('\n')
  .forEach((l, i) => {
    if (l.length > 1000) erreurs.push(`docs/DECISIONS.md:${i + 1} : ligne de ${l.length} caractères ; lancer node scripts/docs/decouper-decisions.mjs`);
  });

const controles = [...['README.md', 'CLAUDE.md', 'AGENTS.md'].map((n) => join(racine, n)).filter(existsSync), ...docs.filter((f) => !HISTORIQUES.some((h) => relative(racine, f).replaceAll('\\', '/').startsWith(h)))];
let renvois = 0;
for (const f of controles) {
  const rel = relative(racine, f).replaceAll('\\', '/');
  const texte = readFileSync(f, 'utf8');
  const lignes = texte.split('\n');
  lignes.forEach((ligne, i) => {
    for (const m of ligne.matchAll(/\]\(([^)\s]+)\)/g)) {
      const cible = m[1].split('#')[0];
      if (!cible || /^[a-z]+:/i.test(cible)) continue;
      renvois += 1;
      if (!existsSync(resolve(dirname(f), decodeURIComponent(cible)))) erreurs.push(`${rel}:${i + 1} : lien mort « ${m[1]} »`);
    }
    for (const m of ligne.matchAll(/`((?:docs|src|tests|scripts|resources|\.github)\/[^`\s*?<>{}]+)`/g)) {
      const cible = m[1].replace(/[:#].*$/, '').replace(/[.,;)]+$/, '');
      if (/[$*…]/.test(cible) || cible.startsWith('resources/')) continue;
      renvois += 1;
      if (!existsSync(join(racine, cible))) erreurs.push(`${rel}:${i + 1} : chemin cité absent « ${m[1]} »`);
    }
  });
}

if (erreurs.length) {
  console.error(erreurs.join('\n'));
  console.error(`\n${erreurs.length} problème(s) dans les documents (${renvois} renvois lus).`);
  process.exit(1);
}
console.log(`Documents : tailles et index conformes, ${renvois} renvois valides dans ${controles.length} fichiers.`);
