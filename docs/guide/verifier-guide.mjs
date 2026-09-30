// Contrôle du guide utilisateur (chantier S) : liens relatifs et images.
// Usage : node docs/guide/verifier-guide.mjs
// - chaque lien ou image relatif d'un fichier .md de docs/guide existe ;
// - chaque image de docs/guide/images est citée au moins une fois ;
// - chaque capture citée existe aussi dans test-results/screens (en .png) si ce dossier est présent (captures à jour) ;
// - le poids total des images reste sous 3 Mo (condition d'intégration MC10-S-3).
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

if (erreurs.length) {
  console.error(erreurs.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Guide : liens et images valides (${citees.size} images citées, ${(poids / 1024 / 1024).toFixed(2)} Mo).`);
}
