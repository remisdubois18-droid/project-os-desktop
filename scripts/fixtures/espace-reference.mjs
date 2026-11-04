// SM-02 — fabrique l'espace de référence « avant Studio » (`tests/fixtures/espace-reference/`) avec le code de la tête
// actuelle : une sauvegarde réelle (`backup.create`, non chiffrée, .zip) et son `contenu.json`.
//
//   node scripts/fixtures/espace-reference.mjs [--forcer]
//
// L'archive n'est pas reproductible octet pour octet (identifiants et horodatages de l'espace) : le script REFUSE d'écraser
// une archive existante sans `--forcer`, pour ne pas la changer par mégarde. Il refuse aussi de fabriquer l'espace si la tête
// porte déjà une migration du Studio (`core.0014` ou suivante) : un espace « avant Studio » ne peut alors plus être fait ici.
// Aucun fichier hors de `tests/fixtures/espace-reference/` n'est écrit.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cible = join(racine, 'tests', 'fixtures', 'espace-reference');
const fichiers = ['espace-avant-studio.zip', 'contenu.json'];

if (existsSync(join(cible, fichiers[0])) && !process.argv.includes('--forcer')) {
  console.error('L’espace de référence existe déjà : relancez avec --forcer pour le refabriquer (il changera, identifiants compris).');
  process.exit(1);
}
const temporaire = mkdtempSync(join(tmpdir(), 'pos-sm02-espace-'));
let code = 0;
try {
  const r = spawnSync('npx', ['vitest', 'run', 'tests/integration/sm02-espace-reference.test.ts'], {
    cwd: racine,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, SM02_ESPACE_DANS: temporaire },
  });
  if (r.status !== 0) throw new Error('La fabrication de l’espace de référence a échoué (voir la sortie de vitest).');
  for (const f of fichiers) if (!existsSync(join(temporaire, f))) throw new Error(`Fichier non produit : ${f}`);
  mkdirSync(cible, { recursive: true });
  for (const f of fichiers) copyFileSync(join(temporaire, f), join(cible, f));
  console.log(`Espace de référence fabriqué : ${fichiers.join(', ')} dans tests/fixtures/espace-reference/.`);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  code = 1;
} finally {
  rmSync(temporaire, { recursive: true, force: true });
}
process.exit(code);
