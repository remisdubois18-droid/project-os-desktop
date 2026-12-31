// Construit le processus principal et le preload (esbuild) puis l'interface (Vite) dans dist/.
// Contrôle après regroupement (`scripts/bundle-net.mjs`, revues Q23-2, Q23-3, Q23B-1 à Q23B-3 du pré-câblage Q-23) :
// tout paquet regroupé doit être un composant distribué à licence permissive et respecter les règles d'import de sa
// couche et des bibliothèques à portée, quelle que soit la forme d'import. (Le point de synchronisation n'est plus construit :
// V1 sans travail en équipe, D-313.) Écrit ensuite `dist/THIRD_PARTY_NOTICES.txt`, les avis de licence des paquets regroupés (revue Q23-4).
import { build } from 'esbuild';
import { build as viteBuild } from 'vite';
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createBundleNet } from './bundle-net.mjs';
import { COMPONENTS_FILE, NOTICES_FILE, SCAN_FILES, componentsList, nativeNotices } from './composants-livres.mjs';
import { undeclaredContents } from './contenus-paquets.mjs';
import { noticesText, shippedClosure } from './licences-lib.mjs';
import { oneManifestPins } from './one-manifest-pins.mjs';
import { PINS_FILE, sourcePins } from './empreintes-composants.mjs';
import { prepareSheetjs } from './sheetjs/prepare.mjs';
import { dirname, resolve } from 'node:path';
import { buildStamp, stampDefines } from './build-stamp.mjs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const onePins = await oneManifestPins();
// Empreinte de la construction (OPS-N01) : commit, copie de travail modifiée, date ; montrée dans « À propos » et app.info.
const stamp = buildStamp();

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

// Empreintes des composants chargés hors de l'archive, contrôlées avant chargement dans l'application installée (SAP-09,
// EFC-08) : modules SQLite livrés (electron-builder.yml, depuis node_modules) et script du moteur de transcription.
const sha256Of = (path) => (existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex') : null);
const sqlitePins = Object.fromEntries(['win32-x64.node', 'linux-x64.node'].map((n) => [n, sha256Of(`node_modules/better-sqlite3-multiple-ciphers/prebuilds/${n}`)]));
// D-749 : identification de Windows auprès d'un proxy ; paquet npm installé seulement sous Windows.
const koffiPins = { 'win32-x64.node': sha256Of('node_modules/@koromix/koffi-win32-x64/win32_x64/koffi.node') };
// Processus de travail de la transcription locale (R-34) : lancé par child_process.fork ; sherpa-onnx-node n'est
// pas regroupé (createRequire à l'exécution, résolu depuis le dossier moteur — installateur ou node_modules). Construit
// avant la partie locale, qui porte son empreinte.
await build({ ...common, entryPoints: ['src/backend/stt-worker.ts'], outfile: 'dist/stt-worker.js' });
const sttWorkerPin = sha256Of('dist/stt-worker.js');

// Version du logiciel figée à la construction (app.getVersion() dépend du mode de lancement). Paquet de recette
// (`POS_DIST_RECETTE=1`) fixé ici aussi : seul lui garde les options de débogage au lancement (SAP-04).
net.checkMetafile((await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.js', define: { ...common.define, 'process.env.POS_APP_VERSION': JSON.stringify(pkg.version), ...stampDefines(stamp), __POS_RECETTE__: JSON.stringify(process.env.POS_DIST_RECETTE === '1'), __POS_SQLITE_SHA256__: JSON.stringify(sqlitePins), __POS_KOFFI_SHA256__: JSON.stringify(koffiPins) } })).metafile);
// Partie locale dans son processus séparé (US-017, D-331) : à côté de main.js, pour que les chemins qu'elle calcule depuis
// `__dirname` (processus de travail, lecteur PDF) restent ceux d'avant.
net.checkMetafile((await build({ ...common, entryPoints: ['src/backend/process/entry.ts'], outfile: 'dist/main/backend.js', define: { ...common.define, 'process.env.POS_APP_VERSION': JSON.stringify(pkg.version), __POS_STT_WORKER_SHA256__: JSON.stringify(sttWorkerPin) } })).metafile);
// Java et moteur de transcription livrés, relus avant usage par l'application installée (V-21) : relevé à côté de backend.js.
writeFileSync(`dist/main/${PINS_FILE}`, `${JSON.stringify(sourcePins(resolve('.')), null, 1)}\n`);
net.checkMetafile((await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.js' })).metafile);
// Préload de la fenêtre « Écran public » (SCR-E4) : ne contient que `onState`, aucun appel vers le backend.
net.checkMetafile((await build({ ...common, entryPoints: ['src/preload/preload-public.ts'], outfile: 'dist/preload/preload-public.js' })).metafile);
// Préload de la fenêtre « à côté » (D-1393) : lectures seulement, par son propre canal.
net.checkMetafile((await build({ ...common, entryPoints: ['src/preload/preload-beside.ts'], outfile: 'dist/preload/preload-beside.js' })).metafile);
// Préload de la petite fenêtre d'ajout (D-747) : des messages vers le processus principal, aucun appel vers le backend.
net.checkMetafile((await build({ ...common, entryPoints: ['src/preload/preload-quick-add.ts'], outfile: 'dist/preload/preload-quick-add.js' })).metafile);
// Lecture du texte des PDF (recherche plein texte, audit FUN-09) : processus séparé, pdf.js regroupé dedans. Copié hors de
// l'archive de l'application avant chaque lecture (`src/backend/util/pdf-text.ts`) ; `import.meta.url` de pdf.js rendu par le
// chemin du fichier (sortie CommonJS).
net.checkMetafile(
  (await build({
    ...common,
    entryPoints: ['src/backend/pdf-text-worker.ts'],
    outfile: 'dist/pdf-text-worker.js',
    define: { ...common.define, 'import.meta.url': '__pos_import_meta_url' },
    banner: { js: "const __pos_import_meta_url = require('node:url').pathToFileURL(__filename).href;" },
  })).metafile,
);
// SAP-06 (audit du 21/12/2026) : page de lecture du texte des PDF reçus, chargée dans une fenêtre cachée en bac à sable du
// processus principal (`src/main/pdf-text-host.ts`), et son préchargement (un seul pont, aucun accès aux fichiers ni au réseau).
net.checkMetafile(
  (await build({
    ...common,
    platform: 'browser',
    format: 'iife',
    target: 'chrome140',
    entryPoints: ['src/renderer/components/viewer/pdf-text-page.ts'],
    outfile: 'dist/pdf-text-reader/reader.js',
    define: { ...common.define, 'import.meta.url': '"pos-pdf-text://lecteur/reader.js"' },
  })).metafile,
);
// D-1084 : page qui reconnaît le texte des scans, avec le moteur Tesseract, son modèle français et les décodeurs d'images de pdf.js.
net.checkMetafile(
  (await build({
    ...common,
    platform: 'browser',
    format: 'iife',
    target: 'chrome140',
    entryPoints: ['src/renderer/components/viewer/scan-text-page.ts'],
    outfile: 'dist/scan-text/reader.js',
    define: { ...common.define, 'import.meta.url': '"pos-scan-text://lecteur/reader.js"' },
  })).metafile,
);
for (const f of SCAN_FILES) {
  if (sha256Of(f.from) !== f.sha256) throw new Error(`${f.from} : absent ou différent de celui qui a été relu (npm ci, scripts/composants-livres.mjs).`);
  copyFileSync(f.from, `dist/scan-text/${f.name}`);
}
net.checkMetafile((await build({ ...common, entryPoints: ['src/preload/preload-sealed-page.ts'], outfile: 'dist/preload/preload-sealed-page.js' })).metafile);
// Mêmes pages pour les sections OneNote, l'export XLSB et les bases LibreOffice (`src/main/received-file-hosts.ts`). `worker.mjs` n'est pas regroupé : il
// vient du composant SheetJS livré, contrôlé par empreinte.
const sealed = { ...common, platform: 'browser', target: 'chrome140' };
net.checkMetafile((await build({ ...sealed, format: 'iife', entryPoints: ['src/renderer/sealed/one-page.ts'], outfile: 'dist/sealed/one.js' })).metafile);
net.checkMetafile((await build({ ...sealed, format: 'iife', entryPoints: ['src/renderer/sealed/odb-page.ts'], outfile: 'dist/sealed/odb.js' })).metafile);
net.checkMetafile((await build({ ...sealed, format: 'esm', external: ['./worker.mjs'], entryPoints: ['src/renderer/sealed/xlsb-page.ts'], outfile: 'dist/sealed/xlsb.js' })).metafile);
// Programme des dossiers partagés (D-490) : dans l'archive de l'application, comme la partie locale qui le lance.
net.checkMetafile((await build({ ...common, entryPoints: ['src/backend/shared/program.ts'], outfile: 'dist/main/shared-program.js' })).metafile);
// Programme des travaux longs sur une base (D-1120), à côté de la partie locale lui aussi.
net.checkMetafile((await build({ ...common, entryPoints: ['src/backend/db/apart-program.ts'], outfile: 'dist/main/db-program.js' })).metafile);
// Programme joint au fichier à ajouter dans Claude (D-742) : un seul fichier, sans composant externe, lancé par le Node.js de l'application Claude.
net.checkMetafile((await build({ ...common, target: 'node18', sourcemap: false, external: [], entryPoints: ['src/backend/modules/providers/reading/claude-bridge.ts'], outfile: 'dist/main/claude-bridge.js' })).metafile);
// Amorce des processus séparés lancés par `utilityProcess` (SEC-02) : arrête le processus quand son module a fini.
await build({ ...common, entryPoints: ['src/main/node-entry.ts'], outfile: 'dist/main/node-entry.js' });
await viteBuild({ configFile: 'vite.config.mts', logLevel: 'warn', plugins: [net.vitePlugin] });
// Petite fenêtre d'ajout, à part : assemblée avec l'interface, elle en changerait l'ordre des feuilles de style (D-327).
await viteBuild({ configFile: 'vite.config.mts', mode: 'quick-add', logLevel: 'warn', plugins: [net.vitePlugin] });
// Logiciels contenus dans un paquet déjà assemblé (D-1520) : lus dans les cartes de sources, que l'installateur n'emporte pas.
const sourcesOf = (map) => JSON.parse(readFileSync(map, 'utf8')).sources.map((source) => ({ source, map }));
const written = readdirSync('dist', { recursive: true }).map(String).filter((f) => f.endsWith('.map')).flatMap((f) => sourcesOf(resolve('dist', f)));
// La carte d'un fichier de paquet, quand le paquet la livre, dit ce qu'il contient déjà.
const inPackages = new Set(written.filter((x) => x.source.includes('node_modules/')).map((x) => `${resolve(dirname(x.map), x.source)}.map`));
const sources = [...written, ...[...inPackages].filter((f) => existsSync(f)).flatMap(sourcesOf)].map((x) => x.source);
for (const mark of undeclaredContents(sources, [...net.bundled.values()].map((e) => e.name))) net.problems.add(`logiciel contenu dans un paquet, sans licence déclarée (scripts/contenus-paquets.mjs) : ${mark}`);
if (net.problems.size) {
  rmSync('dist', { recursive: true, force: true });
  console.error(`Contrôle après regroupement : ${net.problems.size} écart(s)\n- ${[...net.problems].join('\n- ')}`);
  process.exit(1);
}
// EFC-06, EFC-13 (audit du 21/12/2026) : avis de licence complets et liste des composants livrés, lus par l'onglet « Logiciels
// libres » de l'Aide, recopiés en clair dans resources/ par electron-builder et contrôlés par check-package.mjs.
const complet = process.env.POS_DIST_COMPLET === '1';
writeFileSync(`dist/${NOTICES_FILE}`, `${noticesText(net.bundled.values())}\n${nativeNotices({ complet })}`);
writeFileSync(`dist/${COMPONENTS_FILE}`, `${JSON.stringify(componentsList({ version: pkg.version, stamp, bundled: net.bundled.values(), complet }), null, 2)}\n`);
copyFileSync('resources/LOGICIELS-LIBRES.txt', 'dist/LOGICIELS-LIBRES.txt');
// Licence de Project OS (D-1252), lue dans l'Aide et livrée à côté des avis.
copyFileSync('LICENSE', 'dist/LICENCE-PROJECT-OS.txt');
console.log(`Build terminé : dist/ (version ${pkg.version}, construction ${stamp.commit}${stamp.dirty ? ' avec modifications non enregistrées' : ''}, ${net.bundled.size} paquets regroupés, avis dans dist/${NOTICES_FILE}, liste des composants dans dist/${COMPONENTS_FILE})`);
