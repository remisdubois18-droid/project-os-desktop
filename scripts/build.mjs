// Construit le processus principal et le preload (esbuild) puis l'interface (Vite) dans dist/.
// Contrôle après regroupement (`scripts/bundle-net.mjs`, revues Q23-2, Q23-3, Q23B-1 à Q23B-3 du pré-câblage Q-23) :
// tout paquet regroupé doit être un composant distribué à licence permissive et respecter les règles d'import de sa
// couche et des bibliothèques à portée, quelle que soit la forme d'import ; les entrées du point (construites par
// `scripts/build-point.mjs`, chantier O) sont analysées avec les mêmes options, sans rien écrire. Écrit ensuite
// `dist/THIRD_PARTY_NOTICES.txt`, les avis de licence des paquets regroupés (revue Q23-4).
import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createBundleNet } from './bundle-net.mjs';
import { noticesText, shippedClosure } from './licences-lib.mjs';
import { oneManifestPins } from './one-manifest-pins.mjs';
import { prepareSheetjs } from './sheetjs/prepare.mjs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const onePins = await oneManifestPins();

rmSync('dist', { recursive: true, force: true });
// Composant XLSB (SheetJS CE épinglé) : préparé hors ligne et vérifié par empreintes à chaque construction, pour
// qu'un clone propre n'obtienne ni e2e rouge ni paquet sans le composant (revue du 14 octobre 2026, zone 4, constat 1).
prepareSheetjs(resolve('build', 'sheetjs'));

const net = createBundleNet(new Map([...shippedClosure().values()].filter((e) => e.dir).map((e) => [e.dir, e])));

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  external: ['electron'],
  logLevel: 'warning',
  metafile: true,
  define: { __PROJECT_OS_ONE_MANIFEST_PINS__: JSON.stringify(onePins) },
};

// Version du logiciel figée à la construction (app.getVersion() dépend du mode de lancement).
net.checkMetafile((await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.js', define: { ...common.define, 'process.env.POS_APP_VERSION': JSON.stringify(pkg.version) } })).metafile);
net.checkMetafile((await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.js' })).metafile);
// Préload de la fenêtre « Écran public » (SCR-E4) : ne contient que `onState`, aucun appel vers le backend.
net.checkMetafile((await build({ ...common, entryPoints: ['src/preload/preload-public.ts'], outfile: 'dist/preload/preload-public.js' })).metafile);
// Processus de travail de la transcription locale (R-34) : lancé par child_process.fork ; sherpa-onnx-node n'est
// pas regroupé (createRequire à l'exécution, résolu depuis le dossier moteur — installateur ou node_modules).
await build({ ...common, entryPoints: ['src/backend/stt-worker.ts'], outfile: 'dist/stt-worker.js' });
// Amorce des processus séparés lancés par `utilityProcess` (SEC-02) : arrête le processus quand son module a fini.
await build({ ...common, entryPoints: ['src/main/node-entry.ts'], outfile: 'dist/main/node-entry.js' });
await viteBuild({ configFile: 'vite.config.mts', logLevel: 'warn', plugins: [net.vitePlugin] });
// Entrées du point (mêmes options que `scripts/build-point.mjs`), analysées sans écriture.
for (const entry of ['src/backend/point-admin/launcher.ts', 'src/backend/point-admin/cli.ts']) {
  net.checkMetafile((await build({ ...common, entryPoints: [entry], write: false, outfile: 'dist/point-analyse.js' })).metafile);
}
if (net.problems.size) {
  rmSync('dist', { recursive: true, force: true });
  console.error(`Contrôle après regroupement : ${net.problems.size} écart(s)\n- ${[...net.problems].join('\n- ')}`);
  process.exit(1);
}
writeFileSync('dist/THIRD_PARTY_NOTICES.txt', noticesText(net.bundled.values()));
// Point de synchronisation hébergé sur ce poste (O-2) : dist/point, sans argument (cible limitée à dist/).
execFileSync(process.execPath, ['scripts/build-point.mjs'], { stdio: 'inherit' });
console.log(`Build terminé : dist/ (${net.bundled.size} paquets regroupés, avis dans dist/THIRD_PARTY_NOTICES.txt)`);
