// Prépare les composants de formats livrés dans l'installateur (D-341, audit US-040 / INT-02), à lancer avant
// `npm run dist:win` : runtime Java réduit (Access, .mpp), lecteurs Access et .mpp compilés avec le JDK téléchargé par
// prepare-java (aucun Java à installer sur le poste de construction), et installateur officiel de LibreOffice. Le lecteur OneNote se prépare à part
// (`scripts/one/build.mjs`, chaîne Rust épinglée) ; le contrôle du paquet refuse un installateur Windows où l'un manque.
// Node doit utiliser le proxy configuré du poste (NODE_USE_ENV_PROXY=1).
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostJava } from './prepare-java.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const step = (script, env = {}) => {
  const r = spawnSync(process.execPath, [join(root, 'scripts', script)], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env }, windowsHide: true });
  if (r.status !== 0) { console.error(`${script} : échec (code ${r.status ?? r.signal}).`); process.exit(r.status || 1); }
};
step('prepare-java.mjs');
step('prepare-access.mjs', { PROJECT_OS_BUILD_JAVA: hostJava() });
step('prepare-mpp.mjs', { PROJECT_OS_BUILD_JAVA: hostJava() });
step('prepare-libreoffice.mjs');
console.log('Composants de formats préparés : runtime Java (build/java), lecteurs Access (build/access) et .mpp (build/mpp), LibreOffice (build/libreoffice).');
