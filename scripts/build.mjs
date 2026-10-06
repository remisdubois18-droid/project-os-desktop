// Construit le processus principal et le preload (esbuild) puis l'interface (Vite) dans dist/.
// Contrôle après regroupement (revue Q23-2, Q23-3 du pré-câblage Q-23) : tout paquet de node_modules regroupé doit
// appartenir à la fermeture des composants distribués (`scripts/licences-lib.mjs`, licence permissive) et, pour les
// bibliothèques à portée, n'être importé que depuis les fichiers permis (`scripts/dependency-scopes.mjs`), quelle que
// soit la forme d'import. Écrit ensuite `dist/THIRD_PARTY_NOTICES.txt`, les avis de licence des paquets regroupés
// (revue Q23-4 : le regroupement retire les commentaires de licence).
import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { SCOPED_EXTERNAL } from './dependency-scopes.mjs';
import { isPermissive, noticesText, packageDirOfPath, packageOfPath, shippedClosure } from './licences-lib.mjs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

rmSync('dist', { recursive: true, force: true });

const shipped = new Map([...shippedClosure().values()].filter((e) => e.dir).map((e) => [e.dir, e]));
const bundled = new Map();
const problems = new Set();
const SRC = resolve('src');

/** Un fichier regroupé : paquet de node_modules contrôlé ; import depuis `src/` contrôlé pour les portées. */
function seen(importer, imported) {
  const abs = resolve(imported.split('?')[0]);
  const name = packageOfPath(abs);
  if (!name) return;
  const dir = realpathSync(packageDirOfPath(abs));
  const entry = shipped.get(dir);
  if (!entry) problems.add(`paquet regroupé hors des composants distribués (scripts/licences-lib.mjs) : ${name} (${relative('.', dir)})`);
  else if (!isPermissive(entry.license)) problems.add(`paquet regroupé sans licence permissive : ${name} — ${entry.license}`);
  else bundled.set(dir, entry);
  if (!importer) return;
  const from = relative(SRC, resolve(importer.split('?')[0]));
  if (from.startsWith('..')) return;
  const scoped = SCOPED_EXTERNAL.find((e) => e.pkg === name);
  if (scoped && !scoped.allows(from.split(sep).join('/'))) problems.add(`src/${from.split(sep).join('/')} : « ${name} » n'est permis que dans ${scoped.where} (décision Q-23)`);
}

function checkMetafile(metafile) {
  for (const [input, info] of Object.entries(metafile.inputs)) {
    seen(null, input);
    for (const imp of info.imports) if (!imp.external) seen(input, imp.path);
  }
}

const packagesNet = {
  name: 'project-os-paquets-regroupes',
  apply: 'build',
  generateBundle() {
    for (const id of this.getModuleIds()) {
      if (id.startsWith('\0')) continue;
      seen(null, id);
      for (const imp of this.getModuleInfo(id)?.importedIds ?? []) if (!imp.startsWith('\0')) seen(id, imp);
    }
  },
};

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  external: ['electron'],
  logLevel: 'warning',
  metafile: true,
};

// Version du logiciel figée à la construction (app.getVersion() dépend du mode de lancement).
checkMetafile((await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.js', define: { 'process.env.POS_APP_VERSION': JSON.stringify(pkg.version) } })).metafile);
checkMetafile((await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.js' })).metafile);
await viteBuild({ configFile: 'vite.config.mts', logLevel: 'warn', plugins: [packagesNet] });
if (problems.size) {
  rmSync('dist', { recursive: true, force: true });
  console.error(`Contrôle après regroupement : ${problems.size} écart(s)\n- ${[...problems].join('\n- ')}`);
  process.exit(1);
}
writeFileSync('dist/THIRD_PARTY_NOTICES.txt', noticesText(bundled.values()));
// Point de synchronisation hébergé sur ce poste (O-2) : dist/point, sans argument (cible limitée à dist/).
execFileSync(process.execPath, ['scripts/build-point.mjs'], { stdio: 'inherit' });
console.log(`Build terminé : dist/ (${bundled.size} paquets regroupés, avis dans dist/THIRD_PARTY_NOTICES.txt)`);
