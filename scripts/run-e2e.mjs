// Lance les tests de bout en bout ; sous Linux sans affichage, utilise un serveur X virtuel (xvfb-run).
// Dossier temporaire propre au passage (TMPDIR, TMP, TEMP) : profils, espaces et harnais de test y sont créés,
// puis retirés à la fin, réussite ou échec (EC-48). `POS_E2E_KEEP_TMP=1` le conserve pour examen.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assurerElectron } from './ensure-electron.mjs';

// Binaire d'Electron préparé avant tout (une fois par passage) : sinon le premier essai le télécharge en plein test.
const codeElectron = assurerElectron();
if (codeElectron !== 0) process.exit(codeElectron);

const runTmp = mkdtempSync(join(tmpdir(), 'pos-e2e-run-'));
// Droits de /tmp (inscriptible par tous, suppression réservée au propriétaire) : le parcours non root
// (`POS_E2E_SANDBOX_USER`) et son `xvfb-run` y créent leurs propres fichiers.
chmodSync(runTmp, 0o1777);
// D-396 (SEC-N10) : sous Linux sans trousseau, l'application refuse « Se souvenir sur ce poste » (clé non protégée). Les
// parcours, écrits pour un poste Windows, cochent cette case : l'aiguillage d'essai la permet encore (ignoré en empaqueté).
// Un parcours peut le retirer (`PROJECT_OS_REMEMBER_UNPROTECTED: '0'`) pour vérifier le refus.
const env = { ...process.env, TMPDIR: runTmp, TMP: runTmp, TEMP: runTmp, PROJECT_OS_REMEMBER_UNPROTECTED: process.env.PROJECT_OS_REMEMBER_UNPROTECTED ?? '1' };

const args = ['playwright', 'test', ...process.argv.slice(2)];
const needsXvfb = process.platform === 'linux' && !process.env.DISPLAY;
const cmd = needsXvfb ? 'xvfb-run' : 'npx';
const cmdArgs = needsXvfb ? ['-a', '--server-args=-screen 0 1440x900x24', 'npx', ...args] : args;
const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', env, shell: process.platform === 'win32' });

if (process.env.POS_E2E_KEEP_TMP) {
  console.log(`Dossier temporaire du passage conservé : ${runTmp}`);
} else {
  try {
    rmSync(runTmp, { recursive: true, force: true, maxRetries: 3 });
  } catch (e) {
    console.error(`Dossier temporaire du passage non retiré (${runTmp}) : ${e instanceof Error ? e.message : String(e)}`);
  }
}
process.exit(r.status ?? 1);
