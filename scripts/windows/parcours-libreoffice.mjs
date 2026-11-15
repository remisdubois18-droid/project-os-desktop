// Recette Windows (D-227, point 3) : seconde passe des parcours de bout en bout, après l'installation de LibreOffice
// (plan et motifs : scripts/windows/parcours-libreoffice-plan.mjs). Lancée depuis la racine du dépôt :
//   node scripts/windows/parcours-libreoffice.mjs --global-timeout=<ms>   joue la passe (scripts/run-e2e.mjs, tel quel)
//   node scripts/windows/parcours-libreoffice.mjs --plan                  écrit le plan seulement (aucun parcours lancé)
// Aucune garde « module principal » (jamais importé). Plan invalide (exclusion introuvable ou en double, fichier qui ne
// se charge pas, rien à jouer) : code 1, rien n'est lancé. Les emplacements « fichier:ligne » transmis à run-e2e.mjs
// (qui passe par un interpréteur de commandes sous Windows) ne contiennent que [A-Za-z0-9._/-:], contrôlés par le plan.
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fichiersLibreOffice, planParcours } from './parcours-libreoffice-plan.mjs';

const racine = resolve('.');
const args = process.argv.slice(2);
const seulementPlan = args.length === 1 && args[0] === '--plan';
const delai = /^--global-timeout=([1-9][0-9]{4,7})$/.exec(args.length === 1 ? args[0] : '')?.[1];
if (!seulementPlan && !delai) {
  console.error('[parcours-libreoffice] usage : parcours-libreoffice.mjs --global-timeout=<ms> | --plan');
  process.exit(2);
}

const fichiers = fichiersLibreOffice(racine);
console.log(`[parcours-libreoffice] fichiers qui exigent LibreOffice : ${fichiers.join(' ') || '(aucun)'}`);
const liste = spawnSync(process.execPath, [join(racine, 'node_modules/@playwright/test/cli.js'), 'test', ...fichiers, '--list', '--reporter=json'],
  { cwd: racine, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 300_000 });
let plan;
try {
  if (fichiers.length === 0) throw new Error('aucun fichier');
  plan = planParcours(JSON.parse(liste.stdout));
} catch (e) {
  console.error(`[parcours-libreoffice] REFUSÉ : liste des parcours illisible (code ${liste.status}) : ${String(e?.message ?? e).slice(0, 200)}`);
  if (liste.stderr) console.error(liste.stderr.slice(-2000));
  process.exit(1);
}
for (const e of plan.exclus) console.log(`[parcours-libreoffice] exclu ${e.location} « ${e.titre} » : ${e.motif}`);
for (const location of plan.jouer) console.log(`[parcours-libreoffice] à jouer avec LibreOffice : ${location}`);
if (plan.manquants.length || plan.anomalies.length) {
  for (const m of plan.manquants) console.error(`[parcours-libreoffice] REFUSÉ : exclusion introuvable ou en double (liste périmée) : ${m}`);
  for (const a of plan.anomalies) console.error(`[parcours-libreoffice] REFUSÉ : ${a}`);
  process.exit(1);
}
console.log(`[parcours-libreoffice] plan : ${plan.jouer.length} parcours à jouer, ${plan.exclus.length} exclus avec motif`);
if (seulementPlan) process.exit(0);

const r = spawnSync(process.execPath, [join(racine, 'scripts/run-e2e.mjs'), ...plan.jouer, `--global-timeout=${delai}`], { cwd: racine, stdio: 'inherit' });
console.log(`[parcours-libreoffice] exit=${r.status ?? 1}`);
process.exit(r.status ?? 1);
