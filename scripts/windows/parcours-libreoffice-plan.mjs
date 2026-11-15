// Recette Windows (D-227, point 3) : plan de la seconde passe des parcours de bout en bout, jouée APRÈS l'installation de
// LibreOffice (la passe principale tourne sans lui). Bibliothèque sans effet à l'import ; la ligne de commande est
// scripts/windows/parcours-libreoffice.mjs.
//
// Pourquoi deux passes : sur l'application installée, PROJECT_OS_CONVERTER est ignoré (converter.ts, appIsPackaged) ;
// une fois LibreOffice installé, le produit le trouve toujours, et les parcours « sans LibreOffice » ne peuvent plus voir
// son absence. Ils sont donc joués par la passe principale, LibreOffice absent, comme au run 43643654092 ; les parcours
// qui exigent LibreOffice (test.skip(!hasSoffice()) ou branches if (hasSoffice())) le sont ici, avec lui.
//
// Fichiers retenus : ceux de tests/e2e dont le texte appelle hasSoffice() (repérés à chaque passe : un parcours ajouté y
// entre sans retouche). Parcours exclus : liste fermée ci-dessous, chacun avec son motif écrit au journal ; chaque titre
// doit exister exactement une fois, sinon la passe est refusée (liste périmée), jamais réduite en silence.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ABSENCE = 'exige l’ABSENCE de LibreOffice (PROJECT_OS_CONVERTER=none, ignoré par l’application installée) : joué sans LibreOffice par la passe principale de cette tâche';

export const EXCLUS = Object.freeze([
  { titre: 'sans LibreOffice : présentation, Word et Excel disent quoi faire ; le PDF et l’image s’affichent quand même', motif: ABSENCE },
  { titre: 'sans LibreOffice : le Word généré dit quoi faire ; le PDF et l’image s’affichent quand même', motif: ABSENCE },
  { titre: 'diapositives : sans convertisseur, message clair et « Ouvrir le .pptx »', motif: ABSENCE },
  {
    titre: 'LibreOffice installé pendant que l’application tourne : « Vérifier de nouveau » et la visionneuse reprend, sans redémarrer',
    motif: 'NON ADAPTÉ À WINDOWS, non joué, jamais compté comme réussi : lit le vrai chemin par `sh -c \'command -v soffice\'` (chemin MSYS, ou sh absent) et part d’un PROJECT_OS_CONVERTER que l’application installée ignore ; à adapter par une tranche d’essais',
  },
]);

const LOCATION = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\.spec\.ts:[1-9][0-9]*$/;

/** Fichiers de tests/e2e (noms relatifs, triés) qui appellent hasSoffice(). */
export function fichiersLibreOffice(racine) {
  const dossier = join(racine, 'tests/e2e');
  return readdirSync(dossier).filter((nom) => nom.endsWith('.spec.ts') && /\bhasSoffice\(\)/.test(readFileSync(join(dossier, nom), 'utf8'))).sort();
}

/**
 * Plan à partir de la liste JSON de Playwright (`playwright test <fichiers> --list --reporter=json`) : emplacements
 * `fichier:ligne` à jouer, exclus trouvés, exclus introuvables ou en double, anomalies. Le plan n'est valide que si
 * `manquants` et `anomalies` sont vides et `jouer` ne l'est pas.
 */
export function planParcours(liste, exclus = EXCLUS) {
  const specs = [];
  const parcourir = (suite) => { for (const spec of suite?.specs ?? []) specs.push(spec); for (const s of suite?.suites ?? []) parcourir(s); };
  for (const suite of liste?.suites ?? []) parcourir(suite);
  const anomalies = (liste?.errors ?? []).map((e) => `erreur de chargement : ${String(e?.message ?? e).split('\n')[0].slice(0, 200)}`);
  const jouer = [], trouves = [], manquants = [];
  for (const { titre } of exclus) {
    const n = specs.filter((s) => s.title === titre).length;
    if (n !== 1) manquants.push(`${titre} (${n} trouvé(s), 1 attendu)`);
  }
  for (const spec of specs) {
    const location = `${String(spec.file).replace(/\\/g, '/')}:${spec.line}`;
    const exclu = exclus.find((e) => e.titre === spec.title);
    if (exclu) { trouves.push({ location, titre: spec.title, motif: exclu.motif }); continue; }
    if (!LOCATION.test(location)) { anomalies.push(`emplacement inattendu : ${location.slice(0, 200)}`); continue; }
    jouer.push(location);
  }
  if (jouer.length === 0) anomalies.push('aucun parcours à jouer');
  return { jouer, exclus: trouves, manquants, anomalies };
}
