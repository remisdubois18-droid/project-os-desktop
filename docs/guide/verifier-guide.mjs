// Contrôle du guide utilisateur (chantier S) : liens relatifs et images.
// Usage : node docs/guide/verifier-guide.mjs
// - chaque lien ou image relatif d'un fichier .md de docs/guide existe ;
// - chaque image de docs/guide/images est citée au moins une fois ;
// - chaque capture citée existe aussi dans test-results/screens (en .png) si ce dossier est présent (captures à jour) ;
// - le poids total des images reste sous 3 Mo (condition d'intégration MC10-S-3) ;
// - l'état de chaque UC recopié dans etats.md est identique à celui de docs/STATUS.md (MC13-S-1 : guide aligné).
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const guide = dirname(fileURLToPath(import.meta.url));
const racine = resolve(guide, '..', '..');
const ecrans = join(racine, 'test-results', 'screens');
const erreurs = [];
const citees = new Set();

for (const nom of readdirSync(guide).filter((f) => f.endsWith('.md'))) {
  const texte = readFileSync(join(guide, nom), 'utf8');
  for (const m of texte.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const cible = m[1].split('#')[0];
    if (!cible || /^[a-z]+:/i.test(cible)) continue;
    const chemin = resolve(guide, cible);
    if (!existsSync(chemin)) erreurs.push(`${nom} : lien introuvable « ${m[1]} »`);
    if (cible.startsWith('images/') && !cible.endsWith('/')) {
      citees.add(cible.slice('images/'.length));
      if (existsSync(ecrans) && !existsSync(join(ecrans, cible.slice('images/'.length).replace(/\.webp$/, '.png')))) {
        erreurs.push(`${nom} : « ${cible} » n'est plus produite par les e2e (absente de test-results/screens)`);
      }
    }
  }
}

const images = existsSync(join(guide, 'images')) ? readdirSync(join(guide, 'images')) : [];
for (const image of images) {
  if (!citees.has(image)) erreurs.push(`images/${image} : image jamais citée`);
}

const poids = images.reduce((t, f) => t + statSync(join(guide, 'images', f)).size, 0);
if (poids > 3 * 1024 * 1024) erreurs.push(`images : ${(poids / 1024 / 1024).toFixed(2)} Mo, au-delà de 3 Mo`);

// Tableau des UC : celui dont l'en-tête commence par `entete` ; colonne repérée par le titre `colonne` (MC14-S-1).
const cellules = (ligne) => ligne.replace(/\\\|/g, '\u0000').split('|').slice(1, -1).map((c) => c.trim().replace(/\u0000/g, '|'));
function etatsUc(fichier, entete, colonne) {
  const lignes = readFileSync(fichier, 'utf8').split('\n');
  const debut = lignes.findIndex((l) => l.startsWith(entete));
  if (debut < 0) {
    erreurs.push(`${fichier} : tableau « ${entete} » introuvable`);
    return new Map();
  }
  const titres = cellules(lignes[debut]);
  const rang = titres.indexOf(colonne);
  if (rang < 0) erreurs.push(`${fichier} : colonne « ${colonne} » introuvable dans « ${entete} »`);
  const etats = new Map();
  for (const ligne of lignes.slice(debut + 2)) {
    if (!ligne.startsWith('|')) break;
    const c = cellules(ligne);
    if (c.length !== titres.length) erreurs.push(`${fichier} : ligne « ${c[0]} » de ${c.length} colonnes au lieu de ${titres.length}`);
    if (etats.has(c[0])) erreurs.push(`${fichier} : ${c[0]} en double`);
    etats.set(c[0], c[rang]);
  }
  return etats;
}
const statut = etatsUc(join(racine, 'docs', 'STATUS.md'), '| UC | Intitulé court |', 'État');
const recopie = etatsUc(join(guide, 'etats.md'), '| UC | Intitulé |', 'État dans `STATUS.md`');
if (statut.size === 0) erreurs.push('STATUS.md : aucune ligne de cas d’usage reconnue');
// Nombre attendu : celui des lignes `| UC-nn |` de STATUS.md (MC15-S-3), quel que soit le tableau qui les porte.
const attendu = readFileSync(join(racine, 'docs', 'STATUS.md'), 'utf8').split('\n').filter((l) => /^\|\s*\**UC-\d+\**\s*\|/.test(l)).length;
if (statut.size !== attendu) erreurs.push(`STATUS.md : ${statut.size} lignes reconnues dans le tableau des cas d’usage, ${attendu} lignes UC dans le fichier`);
if (recopie.size !== statut.size) erreurs.push(`etats.md : ${recopie.size} lignes au lieu de ${statut.size} (STATUS.md)`);
for (const [uc, etat] of statut) {
  if (!recopie.has(uc)) erreurs.push(`etats.md : ${uc} absent`);
  else if (recopie.get(uc) !== etat) erreurs.push(`etats.md : ${uc} « ${recopie.get(uc)} » ≠ STATUS.md « ${etat} »`);
}
for (const uc of recopie.keys()) if (!statut.has(uc)) erreurs.push(`etats.md : ${uc} absent de STATUS.md`);

if (erreurs.length) {
  console.error(erreurs.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Guide : liens et images valides (${citees.size} images citées, ${(poids / 1024 / 1024).toFixed(2)} Mo ; ${statut.size} états identiques à STATUS.md).`);
}
