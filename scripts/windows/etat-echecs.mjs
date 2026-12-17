// Recette Windows (D-453) : état de l'écran des parcours en échec, relevé juste après une passe (la passe suivante vide
// `test-results/artifacts`). Imprime, borné, le début de chaque `error-context.md` de Playwright (arbre de l'écran au
// moment de l'échec : accueil encore affiché, message d'erreur, fenêtre ouverte…) et copie les captures d'écran prises à
// l'échec (POS_E2E_CAPTURE_FERMETURE, tests/e2e/app.ts) dans `<dossier de destination>/<passe>/` pour l'artefact de la recette. Lisible depuis le journal de la tâche,
// sans télécharger l'artefact (hôte de stockage refusé depuis une session Cloud).
//   node scripts/windows/etat-echecs.mjs <passe> <dossier de destination>
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [passe = 'passe', destination = 'captures-echecs'] = process.argv.slice(2);
const racine = join('test-results', 'artifacts');
const MAX_PARCOURS = 25;
const MAX_LIGNES = 60;

if (!existsSync(racine)) {
  console.log(`[etat-echecs] ${passe} : aucun dossier ${racine}`);
  process.exit(0);
}
const dossiers = readdirSync(racine, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(racine, e.name)).sort();
let vus = 0;
let captures = 0;
for (const dossier of dossiers) {
  const fichiers = readdirSync(dossier);
  const contexte = fichiers.includes('error-context.md') ? join(dossier, 'error-context.md') : null;
  // Parcours en échec seulement (Playwright écrit error-context.md à l'échec) : les captures prises à la fermeture d'un
  // parcours réussi (POS_E2E_CAPTURE_FERMETURE) sont laissées de côté.
  if (!contexte) continue;
  const images = fichiers.filter((f) => f.endsWith('.png'));
  vus += 1;
  if (vus > MAX_PARCOURS) continue;
  console.log(`===== ${passe} : ${basename(dossier)} =====`);
  // Arbre de l'écran au moment de l'échec (bloc yaml), sans les consignes génériques de Playwright en tête du fichier.
  const lignes = readFileSync(contexte, 'utf8').split(/\r?\n/);
  const nom = lignes.find((l) => l.startsWith('- Name:'));
  if (nom) console.log(nom);
  const debut = lignes.findIndex((l) => l.startsWith('```yaml'));
  const suite = debut >= 0 ? lignes.slice(debut + 1) : lignes;
  const fin = suite.indexOf('```');
  const ecran = fin >= 0 ? suite.slice(0, fin) : suite;
  for (const l of ecran.slice(0, MAX_LIGNES)) console.log(l.slice(0, 240));
  if (ecran.length > MAX_LIGNES) console.log(`… (${ecran.length - MAX_LIGNES} ligne(s) de plus)`);
  if (images.length > 0) {
    const cible = join(destination, passe, basename(dossier));
    mkdirSync(cible, { recursive: true });
    for (const image of images) {
      copyFileSync(join(dossier, image), join(cible, image));
      captures += 1;
    }
  }
}
console.log(`[etat-echecs] ${passe} : ${vus} parcours relevé(s)${vus > MAX_PARCOURS ? ` (${MAX_PARCOURS} imprimés)` : ''}, ${captures} capture(s) copiée(s) dans ${join(destination, passe)}`);
