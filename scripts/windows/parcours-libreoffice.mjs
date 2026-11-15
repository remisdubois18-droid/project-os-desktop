// Recette Windows (D-227, point 3 ; D-228) : seconde passe des parcours de bout en bout, après l'installation de
// LibreOffice (plan, motifs et contrôle du rapport : scripts/windows/parcours-libreoffice-plan.mjs). Lancée depuis la racine
// du dépôt :
//   node scripts/windows/parcours-libreoffice.mjs --global-timeout=<ms>   joue la passe (scripts/run-e2e.mjs, tel quel)
//   node scripts/windows/parcours-libreoffice.mjs --plan                  écrit le plan seulement (aucun parcours lancé)
// Aucune garde « module principal » (jamais importé). Plan invalide (exclusion introuvable ou en double, emplacement
// partagé avec un exclu, fichier qui ne se charge pas, rien à jouer) : code 1, rien n'est lancé. Les emplacements
// « fichier:ligne » transmis à run-e2e.mjs (qui passe par un interpréteur de commandes sous Windows) ne contiennent que
// [A-Za-z0-9._/-:], contrôlés par le plan ; `--add-reporter=json` non plus (aucune virgule).
//
// D-228 : la passe est jouée sous PROJECT_OS_REQUIRE_LIBREOFFICE=1 (les gardes hasSoffice() des parcours échouent au lieu
// de s'ignorer), et le rapport JSON de Playwright est écrit dans un fichier (PLAYWRIGHT_JSON_OUTPUT_FILE, dossier
// temporaire créé et retiré ici), puis relu : code 1 si Playwright échoue, si le rapport manque ou est illisible, si un
// parcours du plan s'est ignoré hors de la liste fermée AUTO_IGNORES, ou si le nombre joué diffère du plan. Les ignorés
// refusés sont écrits au journal (« [parcours-libreoffice] REFUSÉ : parcours ignoré … »). Revue de D-228 : un parcours à
// branche (A_BRANCHE) joué sans l'annotation « libreoffice » de hasSoffice() est aussi un refus ; le bilan compte les
// parcours joués qui la portent.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { controlerRapport, fichiersLibreOffice, planParcours } from './parcours-libreoffice-plan.mjs';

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

const installee = !!process.env.PROJECT_OS_E2E_EXECUTABLE;
const dossier = mkdtempSync(join(tmpdir(), 'pos-parcours-libreoffice-'));
const fichierRapport = join(dossier, 'rapport-playwright.json');
let code = 1;
try {
  const env = { ...process.env, PROJECT_OS_REQUIRE_LIBREOFFICE: '1', PLAYWRIGHT_JSON_OUTPUT_FILE: fichierRapport };
  console.log(`[parcours-libreoffice] PROJECT_OS_REQUIRE_LIBREOFFICE=1 (une garde hasSoffice() sans LibreOffice échoue) ; ${installee ? 'application installée' : 'sources'}`);
  const r = spawnSync(process.execPath, [join(racine, 'scripts/run-e2e.mjs'), ...plan.jouer, '--add-reporter=json', `--global-timeout=${delai}`], { cwd: racine, stdio: 'inherit', env });
  console.log(`[parcours-libreoffice] playwright exit=${r.status ?? 1}`);
  let rapport;
  try {
    rapport = JSON.parse(readFileSync(fichierRapport, 'utf8'));
  } catch (e) {
    console.error(`[parcours-libreoffice] REFUSÉ : rapport JSON de Playwright absent ou illisible (${String(e?.code ?? e?.message ?? e).slice(0, 120)}) : la passe ne prouve rien`);
    rapport = undefined;
  }
  if (rapport !== undefined) {
    const bilan = controlerRapport(rapport, plan, { installee });
    for (const a of bilan.admis) console.log(`[parcours-libreoffice] ignoré admis (liste fermée) ${a.location} « ${a.titre} » : ${a.motif}`);
    for (const refus of bilan.refus) console.error(`[parcours-libreoffice] REFUSÉ : ${refus}`);
    console.log(`[parcours-libreoffice] bilan : ${bilan.joues.length} joué(s), ${bilan.admis.length} ignoré(s) admis, ${bilan.ignores.length} ignoré(s) refusé(s), ${plan.attendus.length} au plan ; ${bilan.joues.filter((j) => j.libreoffice).length} joué(s) avec l’annotation « libreoffice » (LibreOffice trouvé par hasSoffice())`);
    code = r.status === 0 && bilan.refus.length === 0 ? 0 : 1;
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
console.log(`[parcours-libreoffice] exit=${code}`);
process.exit(code);
