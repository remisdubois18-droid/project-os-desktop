/**
 * Recette Excel/XLSB (FMT.recette-excel-vm) : attestation des sources et publication des exports préparés. Outil de
 * qualification seulement : aucun exportateur, aucun téléchargement de dépendance, aucun lecteur de classeur.
 */
import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, lstatSync, mkdirSync, readdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { digest, readEvidence, validateManifest } from './excel-contract.mjs';
const invalid = () => { throw new Error('FORMAT_EXPORT_PUBLICATION_INVALID'); };
/** Chemin absolu dont aucun élément n'est un lien ; le dernier est un fichier (`expectFile`) ou un dossier. */
export function assertOrdinaryAncestors(path, expectFile) {
  const resolved = resolve(path);
  let item = resolved;
  for (;;) {
    const stat = lstatSync(item);
    if (stat.isSymbolicLink() || (item === resolved && expectFile ? !stat.isFile() : !stat.isDirectory())) invalid();
    const parent = dirname(item); if (parent === item) break; item = parent;
  }
  return resolved;
}
/**
 * Atteste que `root` est un dépôt propre exactement au commit `expected` pour les entrées du producteur (`src`,
 * `scripts`, `package.json`, `package-lock.json`). N'atteste PAS `node_modules` : esbuild et les dépendances intégrées
 * au producteur doivent venir de l'installation verrouillée autorisée.
 */
export function attestSource(root, expected) {
  if (!/^[0-9a-f]{40}$/.test(expected)) invalid();
  // Les variables GIT_* héritées (GIT_DIR, GIT_WORK_TREE…) ne doivent pas désigner un autre dépôt.
  const environment = { ...process.env };
  for (const key of Object.keys(environment)) if (key.startsWith('GIT_')) delete environment[key];
  const run = args => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: environment, timeout: 8000,
    maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  // `realpathSync.native` des deux côtés : sous Windows, Git rend la racine en noms longs, alors qu'un chemin reçu peut
  // porter des noms courts 8.3 (`RUNNER~1`) que `realpathSync` (JavaScript) garde tels quels (hypothèse lue, non exécutée).
  if (realpathSync.native(run(['rev-parse', '--show-toplevel']).trim()) !== realpathSync.native(root)) invalid();
  // Ni lien symbolique (120000) ni sous-module (160000) parmi les entrées suivies.
  const stage = run(['ls-files', '--stage', '-z', '--', 'src', 'scripts', 'package.json', 'package-lock.json']);
  if (stage.split('\0').filter(Boolean).some(record => record.startsWith('120000 ') || record.startsWith('160000 '))) invalid();
  const head = run(['rev-parse', 'HEAD']).trim();
  if (head !== expected || run(['status', '--porcelain', '--untracked-files=no']).trim()) invalid();
  // Un fichier .js non suivi OU ignoré peut masquer un import TypeScript suivi : refusé lui aussi.
  if (run(['ls-files', '--others', '-z', '--', 'src', 'scripts', 'package.json', 'package-lock.json'])) invalid();
  const lockPath = join(root, 'package-lock.json'); assertOrdinaryAncestors(lockPath, true);
  const lockSha256 = digest(readEvidence(lockPath, 8 * 1024 * 1024));
  const tree = run(['rev-parse', 'HEAD^{tree}']).trim();
  if (!/^[0-9a-f]{40}$/.test(tree)) invalid();
  return { sourceSha: head, tree, lockSha256 };
}
/** Destination hors du dépôt, dans un dossier parent ordinaire (sans lien). */
export function outsideOutput(root, requested) {
  const output = resolve(requested), parent = assertOrdinaryAncestors(dirname(output), false);
  // Les deux côtés sous leur forme réelle (noms longs, liens résolus) : un alias du dépôt n'en sort pas.
  const rel = relative(realpathSync.native(root), join(realpathSync.native(parent), basename(output)));
  if (!rel || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')))) invalid();
  if (parent !== dirname(output)) invalid();
  return output;
}
/**
 * Le manifeste vaut marque de validation. Ordre : contrôle des cas préparés, recontrôle des sources, réservation d'un
 * dossier neuf marqué `INCOMPLETE.json`, copie et relecture des cas, second recontrôle des sources, écriture du manifeste,
 * puis seulement retrait du marqueur. Une publication interrompue reste `INCOMPLETE`, jamais prête pour Excel.
 */
export function publishPreparedCases(stage, output, manifest, recheckSource = () => {}) {
  validateManifest(manifest); assertOrdinaryAncestors(stage, false);
  assertOrdinaryAncestors(dirname(output), false);
  const expected = manifest.cases.map(c => c.file).sort();
  if (JSON.stringify(readdirSync(stage).sort()) !== JSON.stringify(expected)) invalid();
  for (const c of manifest.cases) {
    assertOrdinaryAncestors(join(stage, c.file), true);
    const b = readEvidence(join(stage, c.file), 10 * 1024 * 1024);
    if (b.length !== c.bytes || digest(b) !== c.sha256) invalid();
  }
  recheckSource();
  mkdirSync(output, { mode: 0o700 }); // Réservation atomique : sans `recursive`, jamais par-dessus un dossier existant.
  const identity = lstatSync(output);
  const assertOwner = () => {
    const current = lstatSync(output);
    if (!current.isDirectory() || current.isSymbolicLink() || current.dev !== identity.dev || current.ino !== identity.ino) invalid();
  };
  const pending = join(output, 'INCOMPLETE.json');
  writeFileSync(pending, '{"status":"INCOMPLETE","productWindowsQualified":false}\n', { flag: 'wx', mode: 0o400 });
  for (const c of manifest.cases) {
    assertOwner(); copyFileSync(join(stage, c.file), join(output, c.file), constants.COPYFILE_EXCL);
    const b = readEvidence(join(output, c.file), 10 * 1024 * 1024);
    if (b.length !== c.bytes || digest(b) !== c.sha256) invalid();
  }
  recheckSource(); assertOwner();
  const bytes = Buffer.from(JSON.stringify(manifest) + '\n');
  writeFileSync(join(output, 'manifest.json'), bytes, { flag: 'wx', mode: 0o400 });
  // Un échec du retrait du marqueur reste sûr : le consommateur refuse INCOMPLETE même en présence d'un manifeste.
  // `unlinkSync` et non `rmSync` (TECH.retrait-lecture-seule) : le marqueur est en 0o400, soit l'attribut lecture seule
  // sous Windows ; l'effacement de libuv l'ignore, comme `removeTreeSync` pour un fichier (lu, non exécuté sous Windows).
  unlinkSync(pending);
  return { manifestSha256: digest(bytes), cases: manifest.cases.length };
}
