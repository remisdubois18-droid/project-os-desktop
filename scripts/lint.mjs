// Analyse du code (ARCH-N01, audit du 2026-12-16, D-426) : jeu de règles court lancé par `npm run lint`, `npm run check`
// et les vérifications GitHub. Outil : oxlint (licence MIT, dépendance de développement seulement), configuration
// `.oxlintrc.json` :
// - partout : règles de justesse d'oxlint (catégorie « correctness », RCI-08), code inatteignable, `finally` dangereux,
//   bloc d'erreur vide, imports en cercle ; chaque exception est nommée et justifiée dans `.oxlintrc.json` ;
// - interface (`src/renderer`) : règles des hooks React (`rules-of-hooks` en erreur, `exhaustive-deps` en avertissement) ;
// - un commentaire `eslint-disable` / `oxlint-disable` qui ne désactive plus rien est une erreur.
// Aucune règle de style ni de mise en forme. ESLint n'est pas retenu : typescript-eslint 8 ne lit pas TypeScript 7 (pas
// d'interface de programmation JavaScript), voir D-426.
// Zéro erreur exigée ; les avertissements existants sont comptés et ne peuvent pas augmenter (plafond ci-dessous, à
// abaisser quand un effet est corrigé). `node scripts/lint.mjs <chemins…>` analyse d'autres chemins (essais du script).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Avertissements tolérés : effets React aux dépendances incomplètes, à relire écran par écran (57 le 2026-12-17). */
export const PLAFOND_AVERTISSEMENTS = 41;

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Lancé par node, sans interpréteur de commandes : un dossier dont le chemin contient une espace (« projet OS test »)
// était coupé par cmd.exe avec `oxlint.cmd` (recette Windows du 18/12/2026).
const binaire = join(racine, 'node_modules', 'oxlint', 'bin', 'oxlint');
if (!existsSync(binaire)) {
  console.error('Analyse du code : oxlint absent (lancer npm ci).');
  process.exit(2);
}
const chemins = process.argv.slice(2);
const r = spawnSync(process.execPath, [binaire, '-c', join(racine, '.oxlintrc.json'), '-f', 'json', '--report-unused-disable-directives-severity=error', ...(chemins.length > 0 ? chemins : ['src', 'tests', 'scripts'])], {
  cwd: racine,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
let rapport;
try {
  rapport = JSON.parse(r.stdout);
} catch {
  console.error(`Analyse du code : sortie d'oxlint illisible (code ${r.status}).\n${r.stdout}${r.stderr}`);
  process.exit(2);
}
const diag = rapport.diagnostics ?? [];
const ligne = (d) => {
  const at = d.labels?.[0]?.span;
  const regle = d.code ? `${d.code} ` : '';
  return `${d.filename}${at ? `:${at.line}:${at.column}` : ''} ${d.severity === 'error' ? 'erreur' : 'avertissement'} ${regle}: ${d.message}`;
};
const erreurs = diag.filter((d) => d.severity === 'error');
const avertissements = diag.filter((d) => d.severity !== 'error');
for (const d of [...erreurs, ...avertissements]) console.log(ligne(d));
const plafond = chemins.length > 0 ? Number.POSITIVE_INFINITY : PLAFOND_AVERTISSEMENTS;
console.log(`Analyse du code : ${rapport.number_of_files} fichiers, ${erreurs.length} erreur(s), ${avertissements.length} avertissement(s)${Number.isFinite(plafond) ? ` (plafond ${plafond})` : ''}.`);
if (erreurs.length > 0) process.exit(1);
if (avertissements.length > plafond) {
  console.error(`Analyse du code : ${avertissements.length} avertissements, plus que les ${plafond} tolérés : corriger le nouvel avertissement (dépendances d'un effet React).`);
  process.exit(1);
}
if (avertissements.length < plafond && Number.isFinite(plafond)) {
  console.error(`Analyse du code : ${avertissements.length} avertissements, moins que le plafond de ${plafond} : abaisser PLAFOND_AVERTISSEMENTS dans scripts/lint.mjs.`);
  process.exit(1);
}
