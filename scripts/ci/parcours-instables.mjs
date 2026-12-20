// Parcours d'écran instables (ESS-02, audit du 2026-12-18, chantier S5).
//
// Sur GitHub, un parcours rouge est relancé une fois, et une seule (`--retries=1`, workflow « Parcours d'écran »). Vert à la
// relance, Playwright le classe « flaky » et le passage reste vert : ce script le dit, pour qu'un aléa ne passe pas inaperçu et
// ne soit pas confondu avec un défaut (rouge aux deux essais : le passage reste rouge). Il lit le relevé JSON de Playwright et
// écrit, pour chaque parcours instable, un avertissement dans le journal et une ligne dans le résumé du passage. Il n'échoue
// jamais : il informe seulement (un relevé absent ou illisible est dit, sans masquer l'état des parcours).
//
// Usage : node scripts/ci/parcours-instables.mjs <relevé.json> [dossier des parcours, par défaut tests/e2e]
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Codes de couleur du terminal dans les messages d'erreur de Playwright.
const COULEURS = /\u001b\[[0-9;]*m/g;

/** Première ligne non vide du message, sans codes de couleur ; bornée à 300 signes. */
function premiereLigne(message) {
  const ligne = String(message ?? '')
    .replace(COULEURS, '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l !== '');
  if (!ligne) return '(message absent)';
  return ligne.length > 300 ? `${ligne.slice(0, 299)}…` : ligne;
}

/**
 * Parcours instables du relevé JSON de Playwright : rouges puis verts à la relance (`status: "flaky"`).
 * `dossier` : préfixe des chemins (le relevé les donne relatifs au dossier des parcours).
 * @returns {{ lieu: string, titre: string, erreur: string }[]}
 */
export function instables(releve, dossier = 'tests/e2e') {
  const out = [];
  const parcourir = (suite, titres) => {
    // Le premier niveau est le fichier : son titre n'est pas repris dans le nom du parcours.
    const ici = suite.file && suite.title === suite.file ? titres : [...titres, suite.title];
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        if (t.status !== 'flaky') continue;
        const rouge = (t.results ?? []).find((r) => r.status !== 'passed' && r.status !== 'skipped');
        out.push({
          lieu: `${dossier}/${spec.file}:${spec.line}`,
          titre: [...ici, spec.title].filter(Boolean).join(' › '),
          erreur: premiereLigne(rouge?.error?.message ?? rouge?.errors?.[0]?.message),
        });
      }
    }
    for (const s of suite.suites ?? []) parcourir(s, ici);
  };
  for (const s of releve?.suites ?? []) parcourir(s, []);
  return out;
}

/** Une donnée de commande GitHub (`::warning ...::message`) : `%`, retours à la ligne, `:` et `,` des propriétés encodés. */
const donnee = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const propriete = (s) => donnee(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

/** Lignes à écrire : avertissements du journal et résumé du passage (Markdown). */
export function rapport(liste) {
  if (liste.length === 0) return { journal: ['Parcours instables : aucun (aucun parcours rouge puis vert à la relance).'], resume: '' };
  const journal = liste.map(
    (p) => `::warning file=${propriete(p.lieu.replace(/:\d+$/, ''))},line=${p.lieu.match(/:(\d+)$/)?.[1] ?? 1},title=${propriete('Parcours instable')}::${donnee(`${p.titre} — rouge au premier essai, vert à la relance. Premier essai : ${p.erreur}`)}`,
  );
  const resume = [
    `### Parcours instables : ${liste.length}`,
    '',
    'Rouges au premier essai, verts à la relance : un aléa probable, pas un défaut avéré. À rendre stables (ESS-02) ; ne pas prendre l’habitude de les ignorer.',
    '',
    ...liste.map((p) => `- \`${p.lieu}\` ${p.titre.replace(/[<>]/g, '')} — premier essai : ${p.erreur.replace(/[<>`]/g, '')}`),
    '',
  ].join('\n');
  return { journal, resume };
}

function principal() {
  const fichier = process.argv[2];
  const dossier = process.argv[3] ?? 'tests/e2e';
  if (!fichier || !existsSync(fichier)) {
    console.log(`Parcours instables : relevé absent (${fichier ?? 'aucun chemin donné'}) ; rien à dire.`);
    return;
  }
  let releve;
  try {
    releve = JSON.parse(readFileSync(fichier, 'utf8'));
  } catch (e) {
    console.log(`Parcours instables : relevé illisible (${e instanceof Error ? e.message : String(e)}).`);
    return;
  }
  const { journal, resume } = rapport(instables(releve, dossier));
  for (const l of journal) console.log(l);
  if (resume && process.env.GITHUB_STEP_SUMMARY) {
    try {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, resume);
    } catch (e) {
      console.log(`Parcours instables : résumé du passage non écrit (${e instanceof Error ? e.message : String(e)}).`);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) principal();
