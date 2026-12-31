// Liste des composants livrés (EFC-06) et avis de licence complets (EFC-13), audit du 21/12/2026.
//
// À chaque construction, `scripts/build.mjs` écrit deux fichiers dans dist/, qu'electron-builder place en clair dans
// `resources/` (et non dans app.asar) :
//   - `composants.cdx.json` : liste au format CycloneDX 1.6 (JSON) de tout ce que contient l'installateur Windows : paquets
//     npm regroupés ou chargés à l'exécution, et composants hors npm (Chromium, Node, FFmpeg, SQLite, runtime Java,
//     moteur de transcription, lecteurs de formats, dictionnaires) ;
//   - `THIRD_PARTY_NOTICES.txt` : textes de licence des paquets regroupés (`licences-lib.mjs`), complétés ici par ceux des
//     composants natifs dont le paquet ne contient aucun fichier de licence.
// Aucun outil ajouté : les versions sont celles des scripts qui préparent chaque composant et de `package-lock.json`, jamais
// recopiées quand le dépôt les tient déjà. Même commit, même liste (date de la construction, identifiant tiré du contenu).
// `scripts/check-package.mjs` refuse un paquet dont un fichier n'appartient à aucun composant de cette liste.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHROMIUM_WINDOWS_PARTS } from './chromium-parties.mjs';
import { PACKAGE_CONTENTS, contentsOf } from './contenus-paquets.mjs';
import { MODEL_FILES, SHERPA_WINDOWS, VAD_FILE, VOICE_PRINT, VOICE_TURNS } from './fetch-local-stt.mjs';
import { ONE_MPL_EXCEPTION } from './licences-lib.mjs';
import { JAVA_RUNTIME_VERSION } from './prepare-java.mjs';
import { MPP_LIBRARIES } from './prepare-mpp.mjs';
import { CHROMIUM_VERSION, ELECTRON_VERSION } from './prepare-sources-tierces.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NOTICES_DIR = fileURLToPath(new URL('./components/notices/', import.meta.url));

export const COMPONENTS_FILE = 'composants.cdx.json';
export const NOTICES_FILE = 'THIRD_PARTY_NOTICES.txt';
/** Propriété CycloneDX qui donne l'emplacement d'un composant dans l'application installée. */
export const PATH_PROPERTY = 'project-os:chemin';

/**
 * Versions contenues dans des binaires livrés, que le dépôt ne tenait nulle part : relevées dans les binaires eux-mêmes.
 * Node, SQLite, NSIS et ses modules sont relus par `tests/unit/composants-livres.test.ts` à chaque montée. Celles d'ONNX Runtime et des
 * bibliothèques de sherpa-onnx ne le sont pas : une montée de sherpa-onnx arrête la construction tant qu'elles n'ont pas été relevées.
 */
export const NODE_VERSION = '24.24.0';
export const SQLITE_VERSION = '3.54.1';
export const SQLITE3MC_VERSION = '2.7.1';
/** ONNX Runtime de `sherpa-onnx-win-x64` (version écrite dans `onnxruntime.dll`), pour cette version de sherpa-onnx. */
export const SHERPA_VERSION = '1.13.8';
export const ONNXRUNTIME_VERSION = '1.28.2';
/** NSIS d'electron-builder (`app-builder-lib/out/toolsets/windows.js`) : programme d'installation et de désinstallation. */
export const NSIS_VERSION = '3.0.4.1';
const github = (repo, ref, sha256, name = `https://github.com/${repo}/archive/${ref}`) => ({ url: name, sha256 });

/** Archive des compléments de NSIS d'electron-builder (même fichier), d'où viennent les quatre modules ci-dessous. */
export const NSIS_RESOURCES_VERSION = '3.4.1';

/**
 * Modules contenus dans le programme d'installation, dont une partie reste dans le désinstallateur (RGL-06, audit du
 * 30/12/2026) : version, licence et empreinte relevées dans les fichiers d'electron-builder (variante « x86-unicode »).
 * `scripts/check-installer.mjs` ouvre chaque installateur construit et refuse tout programme absent de cette liste.
 */
const NSIS_MODULES = [
  { file: 'System.dll', sha256: '3eb38ae99653a7dbc724132ee240f6e5c4af4bfe7c01d31d23faf373f9f2eaca' },
  { file: 'nsDialogs.dll', sha256: '1e40211af65923c2f4fd02ce021458a7745d28e2f383835e3015e96575632172' },
];
const ADDED_NSIS_MODULES = [
  { file: 'StdUtils.dll', name: 'StdUtils (module NSIS)', version: '1.14', license: 'LGPL-2.1-or-later', notice: ['stdutils.txt', 'lgpl-2.1.txt'], sha256: 'b72e9013a6204e9f01076dc38dabbf30870d44dfc66962adbf73619d4331601e', source: github('lordmulder/stdutils', 'refs/tags/1.14.tar.gz', '4fb469e7e962ddf9cc83bc22fcca71d34009ae5ff6efdaef37591b771ef8f0ca'), role: 'Lecture des options de lancement, dans l’installateur et le désinstallateur.' },
  { file: 'nsis7z.dll', name: 'Nsis7z (module NSIS, 7-Zip)', version: '19.00', license: 'LGPL-2.1-or-later', notice: 'nsis7z.txt', sha256: 'b393f05e8ff919ef071181050e1873c9a776e1a0ae8329aefff7007d0cadf592', source: { url: 'https://nsis.sourceforge.io/Nsis7z_plug-in' }, role: 'Copie des fichiers de l’application, dans l’installateur.' },
  { file: 'UAC.dll', name: 'UAC (module NSIS)', version: '0.2.4c', license: 'Zlib', notice: 'uac.txt', sha256: '2f7f8fc05dc4fd0d5cda501b47e4433357e887bbfed7292c028d99c73b52dc08', source: { url: 'https://nsis.sourceforge.io/UAC_plug-in' }, role: 'Demande des droits d’administrateur, dans l’installateur et le désinstallateur.' },
  { file: 'WinShell.dll', name: 'WinShell (module NSIS)', version: '20121005', licenseName: 'Freeware', notice: 'winshell.txt', sha256: '9be85b986ea66a6997dde658abe82b3147ed2a1a3dcb784bb5176f41d22815a6', source: { url: 'https://nsis.sourceforge.io/WinShell_plug-in' }, role: 'Raccourcis du menu Démarrer, dans l’installateur et le désinstallateur.' },
];
/** Tous les programmes attendus à l'intérieur de l'installateur, désinstallateur à part (fichier et empreinte). */
export const INSTALLER_PROGRAMS = [...NSIS_MODULES, ...ADDED_NSIS_MODULES].map(({ file, sha256 }) => ({ file, sha256 }));

/** Paquets npm livrés sans être regroupés : binaires et modules chargés à l'exécution, avec leur emplacement. */
const RUNTIME_PACKAGES = {
  electron: [],
  'better-sqlite3-multiple-ciphers': ['resources/sqlite/win32-x64.node'],
  koffi: ['resources/koffi/win32-x64.node'],
  'sherpa-onnx-node': ['resources/engine/node_modules/sherpa-onnx-node'],
  'sherpa-onnx-win-x64': ['resources/engine/node_modules/sherpa-onnx-win-x64'],
};

/**
 * Bibliothèques liées dans `sherpa-onnx-c-api.dll` (construction sans synthèse de la parole, donc sans eSpeak NG ni
 * piper-phonemize, `SHERPA_WINDOWS`) : versions et empreintes des archives de sources lues dans `cmake/` de sherpa-onnx v1.13.8 (et de kaldi-decoder, kaldifst et kaldi-native-fbank aux versions qu'il épingle).
 */
const SHERPA_PARTS = [
  { name: 'kaldi-native-fbank', version: '1.22.3', license: 'Apache-2.0', source: github('csukuangfj/kaldi-native-fbank', 'refs/tags/v1.22.3.tar.gz', '9176cc66fc7ce1edf85cf355b06e320c57db6297df74277f575183468893cf61') },
  { name: 'kissfft', version: 'febd4caeed32e33ad8b2e0bb5ea77542c40f18ec', license: 'BSD-3-Clause', notice: 'kissfft.txt', source: github('mborgerding/kissfft', 'febd4caeed32e33ad8b2e0bb5ea77542c40f18ec.zip', '497103e664168ebe39580b757adbe616f6cf85a16572af581ca7bc42d0ab13fd') },
  { name: 'kaldi-decoder', version: '0.3.0', license: 'Apache-2.0', source: github('k2-fsa/kaldi-decoder', 'refs/tags/v0.3.0.tar.gz', 'b9f34cfb4fd3b1344100eead79ef4d37aa15962274b9e3056de345021f76a1b0') },
  { name: 'kaldifst', version: '1.8.0', license: 'Apache-2.0', source: github('k2-fsa/kaldifst', 'refs/tags/v1.8.0.tar.gz', '3f247b7e5a2409071202f5e2bc6200060f66728c0a3443c03923ad2723e040b3') },
  { name: 'openfst', version: '1.8.5', license: 'Apache-2.0', source: github('csukuangfj/openfst', 'refs/tags/v1.8.5-2026-04-10.tar.gz', 'c3549940384cbe4fa9f18c2bcfb1bfbd0a80492fd1b0bfa27433cee395a6a199') },
  { name: 'eigen', version: '3.4.0', license: 'MPL-2.0', notice: 'mpl-2.0.txt', source: { url: 'https://gitlab.com/libeigen/eigen/-/archive/3.4.0/eigen-3.4.0.tar.gz', sha256: '8586084f71f9bde545ee7fa6d00288b264a2b7ac3607b974e54d13e7162c1c72' } },
  { name: 'simple-sentencepiece', version: '0.7', license: 'Apache-2.0', source: github('pkufool/simple-sentencepiece', 'refs/tags/v0.7.tar.gz', '1748a822060a35baa9f6609f84efc8eb54dc0e74b9ece3d82367b7119fdc75af') },
  { name: 'hclust-cpp', version: '2026-02-25', license: 'BSD-2-Clause', notice: 'hclust-cpp.txt', source: github('csukuangfj/hclust-cpp', 'refs/tags/2026-02-25.tar.gz', '8f14e024c709d73afb40ae69cb22de4b73dba67cbce40f2e518813da8139ab56') },
  { name: 'nlohmann-json', version: '3.12.0', license: 'MIT', notice: 'nlohmann-json.txt', source: github('nlohmann/json', 'refs/tags/v3.12.0.tar.gz', '4b92eb0c06d10683f7447ce9406cb97cd4b453be18d7279320f7b2f025c10187') },
];

/**
 * Bibliothèques contenues dans `onnxruntime.dll` (leurs noms s'y lisent) : versions et empreintes de `cmake/deps.txt` d'ONNX
 * Runtime à la version livrée. Leurs textes de licence sont dans `ThirdPartyNotices.txt` d'ONNX Runtime, repris en entier.
 */
const ONNXRUNTIME_PARTS = [
  ['abseil-cpp', '20250814.0', 'Apache-2.0', 'abseil/abseil-cpp', 'refs/tags/20250814.0', 'a9eb1d648cbca4d4d788737e971a6a7a63726b07'],
  ['cpuinfo', '4628dc060ce4e82345dc166bbac875609db4ff69', 'BSD-2-Clause', 'pytorch/cpuinfo', '4628dc060ce4e82345dc166bbac875609db4ff69', 'e58d4b47c16a982111c897e669ae4f1821a393d7'],
  ['date', '3.0.1', 'MIT', 'HowardHinnant/date', 'refs/tags/v3.0.1', '2dac0c81dc54ebdd8f8d073a75c053b04b56e159'],
  ['eigen', '1d8b82b0740839c0de7f1242a3585e3390ff5f33', 'MPL-2.0', 'eigen-mirror/eigen', '1d8b82b0740839c0de7f1242a3585e3390ff5f33/eigen-1d8b82b0740839c0de7f1242a3585e3390ff5f33', '05b19b49e6fbb91246be711d801160528c135e34'],
  ['flatbuffers', '23.5.26', 'Apache-2.0', 'google/flatbuffers', 'refs/tags/v23.5.26', '59422c3b5e573dd192fead2834d25951f1c1670c'],
  ['microsoft-gsl', '4.2.1', 'MIT', 'microsoft/GSL', 'refs/tags/v4.2.1', '1094e3bb7a8af763dcb136ccd676e6e75e614eec'],
  ['nlohmann-json', '3.11.3', 'MIT', 'nlohmann/json', 'refs/tags/v3.11.3', '5e88795165cc8590138d1f47ce94ee567b85b4d6'],
  ['onnx', '1.22.0', 'Apache-2.0', 'onnx/onnx', 'refs/tags/v1.22.0', '2b2cd58ac7a26df5371266149e0c76776330cdf1'],
  ['protobuf', '21.12', 'BSD-3-Clause', 'protocolbuffers/protobuf', 'refs/tags/v21.12', '7cf2733949036c7d52fda017badcab093fe73bfa'],
  ['re2', '2024-07-02', 'BSD-3-Clause', 'google/re2', 'refs/tags/2024-07-02', '646e1728269cde7fcef990bf4a8e87b047882e88'],
  ['safeint', '3.0.28', 'MIT', 'dcleblanc/SafeInt', 'refs/tags/3.0.28', '23f252040ff6cb9f1fd18575b32fa8fb5928daac'],
].map(([name, version, license, repo, ref, sha1]) => ({ name, version, license, source: { url: `https://github.com/${repo}/archive/${ref}.zip`, sha1 } }));

/** Fichiers de la reconnaissance des scans (D-1084), copiés dans `dist/scan-text/` s'ils portent l'empreinte de ceux qui ont été relus. */
export const SCAN_FILES = [
  { name: 'tesseract-core.wasm', from: 'node_modules/tesseract-wasm/dist/tesseract-core.wasm', sha256: '3822dc6ee83d507f2bd2f83b97a3dd5dabf3ea71a9836d951602c9054615137e' },
  { name: 'fra.traineddata.gz', from: 'node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz', sha256: 'd611139672b3752c7097e671e4a1d9209dfd37f2aeb081ef6487fba3351e9255' },
  { name: 'jbig2.wasm', from: 'node_modules/pdfjs-dist/wasm/jbig2.wasm', sha256: '466f45c2a61a698152fb5400c27e56ff2ceb73dcb71fde3fc366a502308eaab0' },
  { name: 'openjpeg.wasm', from: 'node_modules/pdfjs-dist/wasm/openjpeg.wasm', sha256: '7ea4b2b04613370ad4e9c1162da750cc88b4b176eac0d0c164b3caff23fc0a46' },
];
const scanSha = (name) => SCAN_FILES.find((f) => f.name === name).sha256;
/** Versions de Tesseract et de Leptonica : `third_party_versions.mk` de tesseract-wasm 0.11.0, à relever à chaque montée. */
const SCAN_COMPONENTS = [
  { type: 'library', name: 'Tesseract', version: '5.3.0', license: 'Apache-2.0', sameAs: 'sherpa-onnx', sha256: scanSha('tesseract-core.wasm'), role: 'Reconnaissance du texte des scans, dans tesseract-wasm.' },
  { type: 'library', name: 'Leptonica', version: '1.83.1', license: 'BSD-2-Clause', notice: 'leptonica.txt', role: 'Traitement des images, dans Tesseract.' },
  { type: 'library', name: 'comlink', version: '4.4', license: 'Apache-2.0', sameAs: 'sherpa-onnx', role: 'Contenu dans tesseract-wasm.' },
  { type: 'machine-learning-model', name: 'Modèle français de Tesseract (tessdata_best, entiers)', version: '4.0.0', license: 'Apache-2.0', sameAs: 'sherpa-onnx', sha256: scanSha('fra.traineddata.gz'), role: 'Lettres et mots français, pour la reconnaissance du texte des scans.' },
  { type: 'library', name: 'PDFium (décodeur JBIG2)', version: 'pdf.js', license: 'BSD-3-Clause', notice: 'pdfium-jbig2.txt', sha256: scanSha('jbig2.wasm'), role: 'Images des PDF scannés, livré avec pdf.js.' },
  { type: 'library', name: 'OpenJPEG', version: 'pdf.js', license: 'BSD-2-Clause', notice: 'openjpeg.txt', sha256: scanSha('openjpeg.wasm'), role: 'Images des PDF scannés, livré avec pdf.js.' },
];

/** Précision jointe aux composants dont l'inventaire vient de leurs sources. */
const SOME_BUILD_ONLY = 'Quelques-uns ne servent qu’à sa construction.';

/** Bibliothèques Rust du lecteur OneNote : verrou du module, licences de l'inventaire livré quand le composant est préparé. */
function oneParts(root) {
  const lock = readFileSync(join(root, 'scripts', 'one', 'wasm', 'Cargo.lock'), 'utf8');
  const inventory = join(root, 'build', 'one', 'win32-x64', 'sources', 'cargo-dependencies.json');
  const licences = new Map(existsSync(inventory) ? JSON.parse(readFileSync(inventory, 'utf8')).packages.map((p) => [`${p.name}@${p.version}`, p.license]) : []);
  return lock
    .split('[[package]]')
    .slice(1)
    .map((block) => {
      const field = (k) => new RegExp(`^${k} = "([^"]*)"$`, 'm').exec(block)?.[1];
      return { name: field('name'), version: field('version'), sha256: field('checksum') };
    })
    .filter((p) => p.name !== 'project-os-one-wasm')
    .map((p) => {
      const mpl = p.name.startsWith('onenote_parser');
      const license = mpl ? 'MPL-2.0' : licences.get(`${p.name}@${p.version}`)?.replaceAll('/', ' OR ');
      return { name: p.name, version: p.version, purl: `pkg:cargo/${p.name}@${p.version}`, ...(license ? { license } : {}), ...(p.sha256 ? { sha256: p.sha256 } : {}) };
    });
}

/** Parties de Chromium sous LGPL ou MPL (D-1434) : sauf axe-core, leur version est celle de Chromium. */
const CHROMIUM_PARTS = CHROMIUM_WINDOWS_PARTS.map(({ titles: _titles, source, ...p }) => ({ type: 'library', version: `Chromium ${CHROMIUM_VERSION}`, ...p, source: { url: source } }));

const maven = (l, extra) => {
  const [version, artifact, ...group] = l.path.split('/').reverse();
  return { type: 'library', name: artifact, version, license: l.license, purl: `pkg:maven/${group.reverse().join('.')}/${artifact}@${version}`, sha256: l.sha256, ...extra };
};

/**
 * Composants livrés hors npm, en clair (nom, version, licence, rôle, emplacement). `complet` : installateur avec le modèle de
 * transcription. `chemins` : ce que le composant occupe dans l'application installée ; sans chemin, il est contenu dans un
 * autre fichier, que `role` nomme.
 */
export function nativeComponents({ complet = false, root = ROOT } = {}) {
  const engine = 'resources/engine';
  return [
    { type: 'framework', name: 'Chromium', version: CHROMIUM_VERSION, license: 'BSD-3-Clause', cpe: `cpe:2.3:a:google:chrome:${CHROMIUM_VERSION}:*:*:*:*:*:*:*`, role: 'Affichage de l’application, dans Electron. Ses propres bibliothèques sont décrites dans LICENSES.chromium.html.', parts: CHROMIUM_PARTS, partsNote: 'Seules les parties sous licence LGPL ou MPL sont comptées ici.' },
    { type: 'framework', name: 'Node.js', version: NODE_VERSION, license: 'MIT', cpe: `cpe:2.3:a:nodejs:node.js:${NODE_VERSION}:*:*:*:*:*:*:*`, role: 'Exécution de l’application, dans Electron.' },
    { type: 'library', name: 'FFmpeg', version: `Chromium ${CHROMIUM_VERSION}`, license: 'LGPL-2.1-or-later', role: 'Lecture des sons et vidéos, livré avec Electron (ffmpeg.dll).' },
    { type: 'library', name: 'SQLite', version: SQLITE_VERSION, license: 'blessing', cpe: `cpe:2.3:a:sqlite:sqlite:${SQLITE_VERSION}:*:*:*:*:*:*:*`, role: 'Base de données de l’espace de travail, dans le module SQLite.' },
    { type: 'library', name: 'SQLite3 Multiple Ciphers', version: SQLITE3MC_VERSION, license: 'MIT', notice: 'sqlite3-multiple-ciphers.txt', role: 'Chiffrement de la base de données, dans le module SQLite.' },
    { type: 'platform', name: 'Eclipse Temurin (OpenJDK)', version: JAVA_RUNTIME_VERSION, license: 'GPL-2.0-only WITH Classpath-exception-2.0', cpe: `cpe:2.3:a:eclipse:temurin:${JAVA_RUNTIME_VERSION.split('+')[0]}:*:*:*:*:*:*:*`, role: 'Java, pour lire les bases Access et les plannings Microsoft Project.', chemins: ['resources/java'] },
    ...MPP_LIBRARIES.map((l) =>
      maven(l, l.file.startsWith('mpxj-') ? { role: 'Lecture des plannings Microsoft Project (.mpp).', chemins: [`resources/mpp/lib/${l.file}`, 'resources/mpp/sources'] } : { role: 'Employé par le lecteur des plannings .mpp.', chemins: [`resources/mpp/lib/${l.file}`] }),
    ),
    { ...maven({ path: 'com/healthmarketscience/jackcess/jackcess/5.0.3', sha256: 'e2b74b2b5bec1a0bef7673161660a6d85ed52f2815fbc51a80ed1a66ec06b6af', license: 'Apache-2.0' }), role: 'Lecture des bases Access.', chemins: ['resources/access/jackcess-5.0.3.jar'] },
    { type: 'library', name: 'SheetJS Community Edition', version: '0.20.3', license: 'Apache-2.0', purl: 'pkg:generic/sheetjs@0.20.3', sha256: '1a0fb062ee9781b13f6687371b202aaefc53b6ce55b530c027e01f9c087b77db', role: 'Export des tableaux au format Excel binaire (.xlsb).', chemins: ['resources/sheetjs/xlsx.mjs'] },
    { type: 'library', name: 'onenote_parser', version: ONE_MPL_EXCEPTION.version, license: 'MPL-2.0', role: 'Lecture des sections OneNote (.one). Modifié ; sources livrées à côté.', chemins: ['resources/one/win32-x64'], source: { path: `resources/one/win32-x64/${ONE_MPL_EXCEPTION.archive}`, sha256: ONE_MPL_EXCEPTION.sha256 }, parts: oneParts(root), partsNote: SOME_BUILD_ONLY },
    { type: 'library', name: 'Bibliothèque standard de Rust', version: JSON.parse(readFileSync(join(root, 'scripts', 'one', 'wasm-toolchain.json'), 'utf8')).release, license: 'MIT OR Apache-2.0', role: 'Contenue dans le lecteur OneNote.' },
    { type: 'library', name: 'ONNX Runtime', version: ONNXRUNTIME_VERSION, license: 'MIT', notice: ['onnxruntime.txt', 'onnxruntime-tiers.txt'], role: 'Calcul du modèle de transcription (onnxruntime.dll, dans sherpa-onnx).', parts: ONNXRUNTIME_PARTS },
    { type: 'library', name: 'sherpa-onnx', version: SHERPA_VERSION, license: 'Apache-2.0', notice: 'apache-2.0.txt', sha256: SHERPA_WINDOWS.library.sha256, role: 'Moteur de transcription (sherpa-onnx-c-api.dll), construction officielle sans synthèse de la parole.', parts: SHERPA_PARTS },
    { type: 'machine-learning-model', name: 'Silero VAD', version: `sha256-${VAD_FILE.sha256.slice(0, 12)}`, license: 'MIT', notice: 'silero-vad.txt', sha256: VAD_FILE.sha256, role: 'Repérage des passages parlés avant la transcription.', chemins: [`${engine}/${VAD_FILE.to}`] },
    { type: 'machine-learning-model', name: 'pyannote segmentation 3.0 (int8)', version: `sha256-${VOICE_TURNS.file.sha256.slice(0, 12)}`, license: 'MIT', notice: 'pyannote-segmentation.txt', sha256: VOICE_TURNS.file.sha256, role: 'Repérage des tours de parole (séparation des voix).', chemins: [`${engine}/${VOICE_TURNS.file.to}`] },
    { type: 'machine-learning-model', name: 'WeSpeaker ResNet34-LM (VoxCeleb)', version: `sha256-${VOICE_PRINT.sha256.slice(0, 12)}`, license: 'CC-BY-4.0', notice: 'wespeaker-voxceleb.txt', sha256: VOICE_PRINT.sha256, role: 'Comparaison des voix d’un même enregistrement (séparation des voix).', chemins: [`${engine}/${VOICE_PRINT.to}`] },
    ...(complet
      ? [{ type: 'machine-learning-model', name: 'Whisper « small » (int8)', version: `sha256-${MODEL_FILES[0].sha256.slice(0, 12)}`, license: 'MIT', notice: 'whisper.txt', role: 'Modèle de transcription (OpenAI, adapté par sherpa-onnx).', chemins: [`${engine}/models/whisper-small`], parts: MODEL_FILES.map((f) => ({ type: 'file', name: f.name, version: null, sha256: f.sha256 })) }]
      : []),
    ...SCAN_COMPONENTS,
    { type: 'data', name: 'Dictionnaire français (Dicollecte)', version: '3-0', license: 'MPL-2.0', sha256: '6cffc13b549c33d44180a3a7b13943fe0eadfbe80bcdbccc76f67c55c2012968', role: 'Correcteur d’orthographe.', chemins: ['resources/dictionaries/fr-FR-3-0.bdic'] },
    { type: 'data', name: 'Dictionnaire anglais (SCOWL)', version: '10-1', licenseName: 'SCOWL', sha256: 'a075b01d9b015c616511a9e87da77da3d9881621db32f584e4606ddabf1c1100', role: 'Correcteur d’orthographe.', chemins: ['resources/dictionaries/en-US-10-1.bdic'] },
    { type: 'application', name: 'NSIS', version: NSIS_VERSION, license: 'Zlib', notice: 'nsis.txt', role: 'Programme d’installation et de désinstallation.', parts: NSIS_MODULES.map((m) => ({ type: 'file', name: m.file, version: null, sha256: m.sha256 })) },
    ...ADDED_NSIS_MODULES.map(({ file: _file, ...m }) => ({ type: 'library', ...m })),
  ];
}

/** Paquets npm livrés : ceux que la construction a regroupés (`bundled`), plus ceux chargés à l'exécution. */
export function npmComponents(bundled, root = ROOT) {
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages;
  const keys = new Map();
  for (const e of bundled) keys.set(relative(root, e.dir).split(sep).join('/'), e);
  for (const name of Object.keys(RUNTIME_PACKAGES)) if (!keys.has(`node_modules/${name}`)) keys.set(`node_modules/${name}`, { name });
  const out = new Map();
  for (const [key, e] of keys) {
    const locked = lock[key];
    if (!locked?.version) throw new Error(`${e.name} : absent de package-lock.json (${key}), liste des composants livrés impossible.`);
    if (e.version && e.version !== locked.version) throw new Error(`${e.name} : ${e.version} installé, ${locked.version} dans package-lock.json (npm ci).`);
    const purl = `pkg:npm/${e.name.replace(/^@/, '%40')}@${locked.version}`;
    out.set(purl, {
      type: e.name === 'electron' ? 'framework' : 'library',
      name: e.name,
      version: locked.version,
      license: e.license ?? locked.license,
      purl,
      ...(locked.integrity?.startsWith('sha512-') ? { sha512: Buffer.from(locked.integrity.slice(7), 'base64').toString('hex') } : {}),
      chemins: RUNTIME_PACKAGES[e.name] ?? [],
      parts: contentsOf(e.name, locked.version).map(({ mark: _mark, notice: _notice, ...p }) => ({ type: 'library', ...p })),
    });
  }
  return [...out.values()].sort((a, b) => (a.purl < b.purl ? -1 : 1));
}

function toCycloneDx(c) {
  const ref = c.ref ?? c.purl ?? `${c.name}@${c.version}`;
  const hashes = [...(c.sha256 ? [{ alg: 'SHA-256', content: c.sha256 }] : []), ...(c.sha512 ? [{ alg: 'SHA-512', content: c.sha512 }] : [])];
  const properties = [...(c.chemins ?? []).map((value) => ({ name: PATH_PROPERTY, value })), ...(c.partsNote ? [{ name: 'project-os:note', value: c.partsNote }] : [])];
  return {
    type: c.type ?? 'library',
    'bom-ref': ref,
    name: c.name,
    ...(c.version ? { version: c.version } : {}),
    ...(c.role ? { description: c.role } : {}),
    ...(hashes.length ? { hashes } : {}),
    ...(c.license ? { licenses: [{ expression: c.license }] } : c.licenseName ? { licenses: [{ license: { name: c.licenseName } }] } : {}),
    ...(c.cpe ? { cpe: c.cpe } : {}),
    ...(c.purl ? { purl: c.purl } : {}),
    ...(c.source ? { externalReferences: [{ type: 'source-distribution', url: c.source.url ?? c.source.path, ...(c.source.sha1 ? { hashes: [{ alg: 'SHA-1', content: c.source.sha1 }] } : c.source.sha256 ? { hashes: [{ alg: 'SHA-256', content: c.source.sha256 }] } : {}) }] } : {}),
    ...(c.parts?.length ? { components: c.parts.map((p) => toCycloneDx({ ...p, ref: p.ref ?? `${ref}/${p.name}@${p.version ?? 'fichier'}` })) } : {}),
    ...(properties.length ? { properties } : {}),
  };
}

/**
 * Liste CycloneDX 1.6 de l'installateur Windows.
 * @param {{ version: string, stamp: { commit: string, dirty: boolean, builtAt: string }, bundled: Iterable<{ name: string, version: string, license: string, dir: string }>, complet?: boolean, root?: string }} a
 */
export function componentsList({ version, stamp, bundled, complet = false, root = ROOT }) {
  const npm = npmComponents(bundled, root);
  const electron = npm.find((c) => c.name === 'electron');
  if (electron?.version !== ELECTRON_VERSION) throw new Error(`Electron ${electron?.version} livré, ${ELECTRON_VERSION} attendu par scripts/prepare-sources-tierces.mjs : versions de Chromium et de Node à relever.`);
  for (const name of ['sherpa-onnx-node', 'sherpa-onnx-win-x64']) if (npm.find((c) => c.name === name)?.version !== SHERPA_VERSION) throw new Error(`${name} : version différente de ${SHERPA_VERSION} ; relever ONNX Runtime et les bibliothèques liées (scripts/composants-livres.mjs).`);
  const components = [...nativeComponents({ complet, root }), ...npm].map(toCycloneDx);
  const ref = `project-os@${version}`;
  const body = {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: {
      timestamp: stamp.builtAt,
      tools: { components: [{ type: 'application', name: 'scripts/composants-livres.mjs' }] },
      component: {
        type: 'application',
        'bom-ref': ref,
        name: 'Project OS',
        version,
        properties: [
          { name: 'project-os:construction', value: `${stamp.commit}${stamp.dirty ? ' avec modifications non enregistrées' : ''}` },
          { name: 'project-os:installateur', value: complet ? 'Windows x64, complet (modèle de transcription inclus)' : 'Windows x64' },
        ],
      },
    },
    components,
    dependencies: [{ ref, dependsOn: components.map((c) => c['bom-ref']) }],
  };
  const h = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const serialNumber = `urn:uuid:${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
  return { bomFormat: body.bomFormat, specVersion: body.specVersion, serialNumber, ...body };
}

/** Constats sur une liste lue (forme, champs obligatoires, repères uniques) ; vide : liste exploitable. */
export function componentsListProblems(list) {
  if (list?.bomFormat !== 'CycloneDX' || list.specVersion !== '1.6' || !/^urn:uuid:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(list.serialNumber ?? '') || !Array.isArray(list.components) || !list.components.length || !list.metadata?.component?.version) return [`${COMPONENTS_FILE} : liste CycloneDX 1.6 invalide.`];
  const problems = [];
  const refs = new Set();
  const visit = (c, nested) => {
    if (typeof c?.name !== 'string' || !c.name || typeof c.type !== 'string') return problems.push(`${COMPONENTS_FILE} : composant sans nom ou sans type.`);
    if (!nested && (!c.version || !c.licenses?.length)) problems.push(`${COMPONENTS_FILE} : ${c.name} sans version ou sans licence.`);
    if (!c['bom-ref'] || refs.has(c['bom-ref'])) problems.push(`${COMPONENTS_FILE} : repère absent ou en double (${c['bom-ref'] ?? c.name}).`);
    refs.add(c['bom-ref']);
    for (const p of c.components ?? []) visit(p, true);
  };
  for (const c of list.components) visit(c, false);
  return problems;
}

/** Emplacements déclarés par les composants d'une liste (`resources/…`). */
export const declaredPaths = (list) => list.components.flatMap((c) => (c.properties ?? []).filter((p) => p.name === PATH_PROPERTY).map((p) => p.value));

const RULE = '-'.repeat(78);
/** Textes de licence des composants natifs dont le paquet livré ne contient aucun fichier de licence. */
export function nativeNotices({ complet = false, root = ROOT } = {}) {
  const read = (f) => readFileSync(join(NOTICES_DIR, f), 'utf8').trim();
  const direct = nativeComponents({ complet, root });
  // Un seul exemplaire du texte Apache-2.0, pour sherpa-onnx et celles de ses bibliothèques qui la partagent.
  const parts = SHERPA_PARTS.map((p) => (p.notice ? p : { ...p, sameAs: 'sherpa-onnx' }));
  // koffi (D-749) : seul son module natif est livré, sans son dossier npm ni sa licence.
  const koffi = { name: 'koffi', version: JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages['node_modules/koffi'].version, license: 'MIT', notice: 'koffi.txt' };
  // Logiciels contenus dans un paquet npm (D-1520) : le paquet ne joint pas leur avis.
  const contained = Object.values(PACKAGE_CONTENTS).flatMap((p) => p.parts);
  const blocks = [koffi, ...direct.filter((c) => c.notice || c.sameAs), ...parts, ...contained].map((c) => `${c.name} ${c.version} — ${c.license ?? c.licenseName}\n${c.source?.url ? `Sources : ${c.source.url}\n` : ''}\n${c.notice ? [c.notice].flat().map(read).join('\n\n') : `Texte de la licence : le même que pour ${c.sameAs}, ci-dessus.`}`);
  return `${RULE}\n\nComposants natifs livrés hors du regroupement\n\nLes autres composants ont leurs textes dans leur dossier (resources\\java\\legal, resources\\mpp, resources\\access,\nresources\\one, resources\\sheetjs, resources\\dictionaries). Liste complète : ${COMPONENTS_FILE}.\n\n${RULE}\n\n${blocks.join(`\n\n${RULE}\n\n`)}\n`;
}
