// Sources des logiciels libres livrés avec Project OS (D-361, décision du propriétaire du 2026-12-15 : « rester dans les
// règles et ne pas être attaquable juridiquement »).
//
// L'installateur Windows livre des logiciels sous licence à réciprocité dont le code source doit être fourni : runtime
// Java (Temurin, GPLv2 avec exception Classpath), LibreOffice (MPL-2.0, parties LGPL et GPL), FFmpeg d'Electron (LGPL-2.1,
// `ffmpeg.dll`), dictionnaires du correcteur (MPL/LGPL/GPL). Ce script assemble le dossier `sources-tierces/` publié au
// même endroit que l'installateur (GPLv2 § 3, dernier alinéa) ; l'avis `resources/LOGICIELS-LIBRES.txt` livré y renvoie et
// offre aussi une copie sur demande écrite. Contenu :
//   java/                 sources Temurin 21.0.13+9 (empreinte identique au `.sha256.txt` publié par Adoptium) ;
//   libreoffice/          sources LibreOffice 26.8.3.1 (programme, dictionnaires, traductions ; empreintes relevées le
//                         2026-12-15 sur l'archive de la Document Foundation) ;
//   libreoffice/externes/ bibliothèques que la construction de LibreOffice emploie selon la plateforme, telles que les nomme
//                         `download.lst` de ses sources, chacune à l'empreinte qu'il donne (liste figée :
//                         scripts/sources-tierces-libreoffice.json ; outils d'essai odfvalidator, officeotron et veraPDF
//                         écartés, jamais livrés) ;
//   electron/             FFmpeg de Chromium 152.0.7977.169 (révision 2b68d2ba fixée par le DEPS de Chromium, configuration
//                         de construction comprise) et ce qu'Electron v44.13.3 y change (correctifs, réglages de construction) ;
//   dictionnaires/        dictionnaires Hunspell de Chromium (révision cccf64a8) dont sont tirés les `.bdic` livrés.
// Les archives tirées de chromium.googlesource.com ne sont pas identiques à l'octet d'un téléchargement à l'autre : elles
// sont contrôlées par l'empreinte de leur CONTENU (fichiers et liens, triés), pas du fichier compressé.
// MPXJ (LGPL-2.1) et le lecteur OneNote (MPL-2.0) ont déjà leurs sources DANS l'installateur.
//
//   node scripts/prepare-sources-tierces.mjs [--out <dossier>]     (défaut : release/sources-tierces)
//
// Cache : build/sources-tierces-dl/ (≈ 1,7 Go). Node doit utiliser le proxy configuré du poste (NODE_USE_ENV_PROXY=1).
// `npm run update:sign` refuse de signer une version sans ce dossier, complet et intact (checkSourcesTierces).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, createWriteStream, existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';
import { LIBREOFFICE } from './prepare-libreoffice.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LO_SRC = `https://downloadarchive.documentfoundation.org/libreoffice/old/${LIBREOFFICE.version}/src/`;
const JAVA_RELEASE = 'https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13%2B9/';
/**
 * Version d'Electron livrée : doit être celle de package.json (contrôlé par tests/unit/d361-sources-tierces.test.ts). À chaque
 * montée, relever le DEPS d'Electron (chromium_version), la révision de FFmpeg fixée par le DEPS de Chromium, puis la liste
 * `patches/ffmpeg/.patches` et les fichiers ci-dessous (taille, empreinte).
 */
export const ELECTRON_VERSION = '44.13.3';
export const CHROMIUM_VERSION = '152.0.7977.169';
const ELECTRON_RAW = `https://raw.githubusercontent.com/electron/electron/v${ELECTRON_VERSION}/`;
/** Correctifs qu'Electron applique à FFmpeg (dans l'ordre de `.patches`) et réglages de construction : [chemin, taille, SHA-256]. */
const ELECTRON_FILES = [
  ['patches/ffmpeg/.patches', 353, '7ae9918542a26472fab34fbf926a83c8b450c662f93fc4e15ecf8d9d0e111d7e'],
  ['patches/ffmpeg/link_with_loader_path.patch', 1219, 'bc6cdc29ad4ec2641dd59b4c3a25375b9166c35e202e5122cb73190885ec647d'],
  ['patches/ffmpeg/avformat_mov_keep_frag_index_current_on_its_fragment_in.patch', 1183, '674980513978a4586b4792f19cfaca297c88a9dc6784877e104e9381b517c8e7'],
  ['patches/ffmpeg/avcodec_h264_slice_reset_next_output_pic.patch', 1904, 'f7005ec45a85dd9a9f32b3814bac7e43e9da08c4954dffd6fb40b31eea8e7a4b'],
  ['patches/ffmpeg/avformat_mov_zero_uninitialized_tts_data_realloc_slack.patch', 3506, 'af98a92c7b19a3ab9242595dc7b7b1430f0de62493e858e03e8d101a2e5b2889'],
  ['patches/ffmpeg/cherry-pick-42a2a7a2b2ce.patch', 2884, 'b12751781fd75accd298bb60b0fa8e0cd165d6926b39ae67c808f84183bfb4a9'],
  ['patches/ffmpeg/cherry-pick-53a707254426.patch', 5842, 'c0f7a3b8b46b3def8fe5cd17132063a4e882c3827d315537404d3e83609471d9'],
  ['patches/ffmpeg/cherry-pick-14908894b769.patch', 1512, '07fcf079d0e931fd69df0959fb357eeb71a9133adc438b072405c5a0a0f851d7'],
  ['patches/ffmpeg/cherry-pick-878e4c23c639.patch', 10674, '54bbcf8d5568a669a3c5444f0443b5007f82b7d26b564f175207f4cae66e16dc'],
  ['patches/ffmpeg/cherry-pick-69fcec9338cd.patch', 1502, 'c2f01f46bfc85e06b086538e948cfe33a6217e1eacbea49a1e94cdc4815389ed'],
  ['build/args/all.gn', 5123, '3d9ce9e16f7fe8237d7c6c2ea9570f09cc883fda80d7ad462430df7052717a60'],
  ['build/args/release.gn', 902, 'b4490cee911e0ed136a6d095c69a7914cb3f4aa2d5517e3f987a2b5f45d3cd56'],
];
const GITILES = 'https://chromium.googlesource.com/';
const LO_EXTERNALS = JSON.parse(readFileSync(join(root, 'scripts', 'sources-tierces-libreoffice.json'), 'utf8'));

/**
 * Archives de sources exigées (chemin dans `sources-tierces/`). `sha256` : empreinte du fichier ; `contentSha256` :
 * empreinte du contenu d'une archive tar.gz (voir tarContentDigest), pour les archives produites à la demande.
 */
export const SOURCES_TIERCES = Object.freeze([
  { path: 'java/OpenJDK21U-jdk-sources_21.0.13_9.tar.gz', url: `${JAVA_RELEASE}OpenJDK21U-jdk-sources_21.0.13_9.tar.gz`, size: 115_231_532, sha256: 'b5232c9980d8a0f0459676c084c41c6e2c771ed9e785890b03c6a438406ad1ca' },
  { path: `libreoffice/libreoffice-${LIBREOFFICE.version}.tar.xz`, url: `${LO_SRC}libreoffice-${LIBREOFFICE.version}.tar.xz`, size: 303_031_904, sha256: '83006a81376988d04a73eaa4dcf44f6f12774a81fd763726406a831905a9de28' },
  { path: `libreoffice/libreoffice-dictionaries-${LIBREOFFICE.version}.tar.xz`, url: `${LO_SRC}libreoffice-dictionaries-${LIBREOFFICE.version}.tar.xz`, size: 62_442_836, sha256: '62652a9ff21dc04f76042c72034d6920db9b054d56b4fa72151d031daaa92164' },
  { path: `libreoffice/libreoffice-translations-${LIBREOFFICE.version}.tar.xz`, url: `${LO_SRC}libreoffice-translations-${LIBREOFFICE.version}.tar.xz`, size: 236_367_940, sha256: '22c191a11907d1c449f27aa2ca976e02abdd98eaf59f823ecf8b35609bf838f0' },
  ...LO_EXTERNALS.externals.map((e) => ({ path: `libreoffice/externes/${e.file}`, url: e.url, size: null, sha256: e.sha256 })),
  { path: 'electron/chromium-ffmpeg-2b68d2babae73714846961fb0ee47e3b3d2e39a9.tar.gz', url: `${GITILES}chromium/third_party/ffmpeg/+archive/2b68d2babae73714846961fb0ee47e3b3d2e39a9.tar.gz`, contentSha256: '735f2a5b475e1b658f24663ecd0e72a203294d7001aac49b8235c60349df7386' },
  ...ELECTRON_FILES.map(([file, size, sha256]) => ({ path: `electron/electron-v${ELECTRON_VERSION}/${file}`, url: `${ELECTRON_RAW}${file}`, size, sha256 })),
  { path: 'dictionnaires/chromium-hunspell_dictionaries-cccf64a8acc951afe3f47fee023908e55699bc58.tar.gz', url: `${GITILES}chromium/deps/hunspell_dictionaries/+archive/cccf64a8acc951afe3f47fee023908e55699bc58.tar.gz`, contentSha256: 'b1333548f83d568df1b057a3a5083d41ec516ca76903e2627cc59f612b96ab46' },
]);
export const LO_SOURCE_TARBALL = SOURCES_TIERCES[1].path;
export const INDEX_FILE = 'SOURCES-TIERCES.txt';
export const SUMS_FILE = 'SHA256SUMS';
/** Outils d'essai de la construction de LibreOffice, jamais livrés dans son installateur : leurs sources ne sont pas dues. */
const TEST_ONLY = new Set(['ODFVALIDATOR_JAR', 'OFFICEOTRON_JAR', 'VERAPDF_JAR']);

/**
 * Bibliothèques nommées par `download.lst` des sources de LibreOffice : fichier, empreinte SHA-256 et adresse
 * (dev-www.libreoffice.org, `extern/` pour les fichiers non archivés, comme LibreOffice les télécharge lui-même).
 * Sert à relever et à revérifier la liste figée scripts/sources-tierces-libreoffice.json.
 * @param {string} text contenu de download.lst
 */
export function externalsFromDownloadList(text) {
  const vars = new Map();
  for (const m of text.matchAll(/^([A-Z0-9_]+)\s*:=\s*(.+?)\s*$/gm)) vars.set(m[1], m[2]);
  const expand = (v, depth = 0) => {
    if (depth > 10) throw new Error(`download.lst : variable trop imbriquée (${v}).`);
    return v.replace(/\$\(([A-Z0-9_]+)\)/g, (_, name) => {
      if (!vars.has(name)) throw new Error(`download.lst : variable ${name} inconnue.`);
      return expand(vars.get(name), depth + 1);
    });
  };
  const out = [];
  for (const [key, value] of vars) {
    const kind = /_(TARBALL|JAR|TTF|DLL)$/.exec(key)?.[1];
    if (!kind || TEST_ONLY.has(key)) continue;
    const file = expand(value);
    const sha256 = vars.get(`${key.slice(0, -kind.length - 1)}_SHA256SUM`);
    if (!/^[0-9a-f]{64}$/.test(sha256 ?? '')) throw new Error(`download.lst : empreinte de ${key} absente ou invalide.`);
    if (!/^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(file)) throw new Error(`download.lst : nom de fichier refusé (${file}).`);
    out.push({ file, sha256, url: `https://dev-www.libreoffice.org/${kind === 'TARBALL' ? 'src' : 'extern'}/${file}` });
  }
  if (out.length === 0) throw new Error('download.lst : aucune bibliothèque trouvée.');
  return out;
}

/** Lit `download.lst` dans l'archive des sources de LibreOffice (tar GNU avec xz ; relevé de la liste, sous Linux). */
export function readDownloadList(tarball) {
  const r = spawnSync('tar', ['-xJOf', tarball, `libreoffice-${LIBREOFFICE.version}/download.lst`], { maxBuffer: 4 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`download.lst illisible dans ${tarball} : ${r.error?.message ?? String(r.stderr)}`);
  return r.stdout.toString('utf8');
}

export async function fileSha256(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

/**
 * Empreinte du CONTENU d'une archive tar.gz : SHA-256 des lignes « type chemin empreinte » triées, une par fichier
 * ordinaire (empreinte de ses octets) ou lien (empreinte de sa cible) ; dossiers ignorés ; en-têtes pax et noms longs GNU
 * pris en compte. Stable quand l'archive est recompressée ou réordonnée.
 */
export async function tarContentDigest(path) {
  const lines = [];
  let buf = Buffer.alloc(0);
  let entry = null; // { name, type, remaining, padding, hash, chunks }
  let nextName = null;
  const finish = (e) => {
    if (e.type === 'L') nextName = Buffer.concat(e.chunks).toString('utf8').replace(/\0.*$/s, '');
    else if (e.type === 'x') {
      const pax = Buffer.concat(e.chunks).toString('utf8');
      const m = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(pax);
      if (m) nextName = m[1];
    } else if (e.type === '0' || e.type === '\0' || e.type === '7') lines.push(`f ${e.name} ${e.hash.digest('hex')}`);
  };
  const consume = (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    for (;;) {
      if (entry) {
        if (entry.remaining > 0) {
          const n = Math.min(entry.remaining, buf.length);
          if (n === 0) return;
          const part = buf.subarray(0, n);
          if (entry.chunks) entry.chunks.push(Buffer.from(part));
          else entry.hash.update(part);
          entry.remaining -= n;
          buf = buf.subarray(n);
          if (entry.remaining > 0) return;
        }
        if (buf.length < entry.padding) return;
        buf = buf.subarray(entry.padding);
        finish(entry);
        entry = null;
      }
      if (buf.length < 512) return;
      const header = buf.subarray(0, 512);
      buf = buf.subarray(512);
      if (header.every((b) => b === 0)) continue;
      const str = (o, l) => header.subarray(o, o + l).toString('utf8').replace(/\0.*$/s, '');
      const size = parseInt(str(124, 12).trim() || '0', 8);
      const type = String.fromCharCode(header[156]);
      const prefix = str(345, 155);
      let name = nextName ?? (prefix ? `${prefix}/${str(0, 100)}` : str(0, 100));
      if (!['L', 'x', 'g'].includes(type)) nextName = null;
      name = name.replace(/^\.\//, '');
      if (type === '2') lines.push(`l ${name} ${createHash('sha256').update(str(157, 100)).digest('hex')}`);
      entry = { name, type, remaining: size, padding: (512 - (size % 512)) % 512, hash: createHash('sha256'), chunks: ['L', 'x', 'g'].includes(type) ? [] : null };
    }
  };
  const gunzip = createReadStream(path).pipe(createGunzip());
  for await (const chunk of gunzip) consume(chunk);
  if (entry && entry.remaining === 0) finish(entry);
  else if (entry) throw new Error(`${path} : archive tronquée.`);
  if (lines.length === 0) throw new Error(`${path} : archive vide.`);
  return createHash('sha256').update(`${lines.sort().join('\n')}\n`).digest('hex');
}

/** Texte d'accompagnement du dossier publié (contrôlé à l'identique avant signature). */
export function index() {
  return [
    'Project OS — sources de logiciels libres livrés avec l’installateur',
    '',
    'Ce dossier est publié avec l’installateur de Project OS de la même version. Il contient le code source correspondant',
    'du runtime Java, de LibreOffice, de la bibliothèque FFmpeg d’Electron et des dictionnaires du correcteur, tel que',
    'publié par leurs auteurs. Pour les autres logiciels libres livrés, voir LOGICIELS-LIBRES.txt dans le dossier',
    'resources de l’application installée.',
    '',
    'Runtime Java : Eclipse Temurin 21.0.13+9 (OpenJDK), GPLv2 avec l’exception « Classpath ».',
    `  ${SOURCES_TIERCES[0].path}  (publié par Adoptium)`,
    '  Le runtime livré (resources\\java) est produit, sans modification du code source, depuis le JDK officiel Temurin par :',
    '  jlink --add-modules <modules> --strip-debug --no-header-files --no-man-pages --compress zip-9',
    '  (modules : fichier « release » du runtime livré ; script : scripts/prepare-java.mjs du dépôt de Project OS).',
    '',
    `LibreOffice ${LIBREOFFICE.version} (installateur officiel Windows x64, non modifié), MPL-2.0, avec des parties sous LGPL`,
    '  et GPL et des bibliothèques tierces sous leurs propres licences.',
    ...SOURCES_TIERCES.slice(1, 4).map((s) => `  ${s.path}`),
    `  libreoffice/externes/ : ${LO_EXTERNALS.externals.length} bibliothèques que la construction de LibreOffice emploie selon la`,
    '  plateforme, nommées par le fichier download.lst de ses sources, chacune à l’empreinte que ce fichier donne.',
    '',
    `FFmpeg (ffmpeg.dll, livré avec Electron v${ELECTRON_VERSION} / Chromium ${CHROMIUM_VERSION}), LGPL-2.1 ou ultérieure :`,
    '  electron/chromium-ffmpeg-<révision>.tar.gz : arbre chromium/third_party/ffmpeg à la révision fixée par Chromium,',
    '  configuration de construction (BUILD.gn, chromium/config) comprise ;',
    `  electron/electron-v${ELECTRON_VERSION}/ : correctifs qu’Electron applique à FFmpeg et réglages de construction (is_component_ffmpeg).`,
    '',
    'Dictionnaires du correcteur (resources\\dictionaries, fr-FR et en-US au format .bdic de Chromium) :',
    '  dictionnaires/chromium-hunspell_dictionaries-<révision>.tar.gz (fichiers fr_FR et en_US d’origine et leurs licences).',
    '',
    'MPXJ 16.11.0 (LGPL-2.1) et le lecteur OneNote (MPL-2.0) : leurs sources sont dans l’installateur lui-même',
    '(resources\\mpp\\sources et resources\\one\\win32-x64\\sources).',
    '',
    `Empreintes SHA-256 de tous les fichiers : ${SUMS_FILE}.`,
    '',
  ].join('\r\n');
}

async function download({ url, size, sha256, contentSha256 }, cachePath) {
  const ok = async (p) => (size == null || statSync(p).size === size) && (sha256 ? (await fileSha256(p)) === sha256 : (await tarContentDigest(p)) === contentSha256);
  if (existsSync(cachePath) && (await ok(cachePath).catch(() => false))) return cachePath;
  rmSync(cachePath, { force: true });
  mkdirSync(dirname(cachePath), { recursive: true });
  let lastError;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    try {
      const response = await fetch(url, { redirect: 'follow' });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const partial = `${cachePath}.partiel`;
      await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
      if (!(await ok(partial).catch(() => false))) {
        rmSync(partial, { force: true });
        throw new Error('empreinte ou taille incorrecte : fichier refusé');
      }
      renameSync(partial, cachePath);
      return cachePath;
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`Téléchargement de ${url} : ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}

/** Copie sans dupliquer sur le disque quand c'est possible (lien physique), sinon copie. */
function place(from, to) {
  mkdirSync(dirname(to), { recursive: true });
  try {
    linkSync(from, to);
  } catch {
    copyFileSync(from, to);
  }
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isDirectory() && !st.isSymbolicLink()) out.push(...listFiles(p, base));
    else out.push({ rel: relative(base, p).split(sep).join(posix.sep), symlink: st.isSymbolicLink() });
  }
  return out;
}

/**
 * Contrôle d'un dossier `sources-tierces/` avant publication : index identique à celui de cette version, SHA256SUMS
 * présent, chaque fichier listé présent et à son empreinte, aucun fichier non listé ni lien, et chaque archive exigée
 * présente (à l'empreinte épinglée, ou au contenu épinglé). Rend la liste des problèmes.
 * @param {string} dir
 * @param {{ required?: { path: string, sha256?: string, contentSha256?: string }[], expectedIndex?: string | null }} [options]
 */
export async function checkSourcesTierces(dir, { required = SOURCES_TIERCES, expectedIndex = index() } = {}) {
  if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return [`${dir} : dossier des sources tierces absent (node scripts/prepare-sources-tierces.mjs).`];
  const problems = [];
  const sumsPath = join(dir, SUMS_FILE);
  if (!existsSync(sumsPath)) return [`${SUMS_FILE} absent de ${dir}.`];
  const sums = new Map();
  for (const line of readFileSync(sumsPath, 'utf8').split(/\r?\n/).filter(Boolean)) {
    const m = /^([0-9a-f]{64}) {2}([^\\]+)$/.exec(line);
    if (!m || m[2].startsWith('/') || m[2].split('/').includes('..')) problems.push(`${SUMS_FILE} : ligne illisible « ${line.slice(0, 120)} ».`);
    else sums.set(m[2], m[1]);
  }
  const files = listFiles(dir).filter((f) => f.rel !== SUMS_FILE);
  for (const f of files) {
    if (f.symlink) problems.push(`${f.rel} : lien symbolique refusé.`);
    else if (!sums.has(f.rel) && f.rel !== INDEX_FILE) problems.push(`${f.rel} : fichier non listé dans ${SUMS_FILE}.`);
  }
  if (!files.some((f) => f.rel === INDEX_FILE)) problems.push(`${INDEX_FILE} absent.`);
  else if (expectedIndex != null && readFileSync(join(dir, INDEX_FILE), 'utf8') !== expectedIndex) problems.push(`${INDEX_FILE} : texte différent de celui de cette version.`);
  const real = new Set(files.filter((f) => !f.symlink).map((f) => f.rel));
  for (const [rel, sha] of sums) {
    if (!real.has(rel)) problems.push(`${rel} : listé dans ${SUMS_FILE} mais absent.`);
    else if ((await fileSha256(join(dir, ...rel.split('/')))) !== sha) problems.push(`${rel} : empreinte différente de ${SUMS_FILE}.`);
  }
  for (const w of required) {
    if (w.sha256) {
      if (sums.get(w.path) !== w.sha256) problems.push(`${w.path} : source exigée absente ou à une autre empreinte.`);
    } else if (!sums.has(w.path) || !real.has(w.path)) problems.push(`${w.path} : source exigée absente.`);
    else {
      const digest = await tarContentDigest(join(dir, ...w.path.split('/'))).catch((e) => `illisible (${e instanceof Error ? e.message : String(e)})`);
      if (digest !== w.contentSha256) problems.push(`${w.path} : contenu différent de la révision exigée.`);
    }
  }
  return problems;
}

const OUTPUT_ENTRIES = [SUMS_FILE, INDEX_FILE, 'java', 'libreoffice', 'electron', 'dictionnaires'];

/** Dossier de sortie remplaçable : absent, ou un dossier de sources tierces déjà préparé (jamais un autre dossier). */
function replaceableOutput(out) {
  if (!existsSync(out)) return true;
  if (!lstatSync(out).isDirectory()) return false;
  const names = readdirSync(out);
  return names.includes(SUMS_FILE) && names.includes(INDEX_FILE) && names.every((n) => OUTPUT_ENTRIES.includes(n));
}

async function main() {
  const i = process.argv.indexOf('--out');
  if (i > 0 && (!process.argv[i + 1] || process.argv[i + 1].startsWith('--'))) throw new Error('--out : indiquez un dossier.');
  const out = resolve(i > 0 ? process.argv[i + 1] : join(root, 'release', 'sources-tierces'));
  if (!replaceableOutput(out)) throw new Error(`${out} existe et n'est pas un dossier de sources tierces : rien n'est effacé. Choisissez un dossier neuf.`);
  const cache = join(root, 'build', 'sources-tierces-dl');
  const stage = `${out}.partiel`;
  if (existsSync(stage) && !readdirSync(stage).every((n) => OUTPUT_ENTRIES.includes(n))) throw new Error(`${stage} existe et n'est pas un dossier de sources tierces : rien n'est effacé.`);
  rmSync(stage, { recursive: true, force: true });
  const placed = [];
  let n = 0;
  for (const s of SOURCES_TIERCES) {
    const cached = await download(s, join(cache, ...s.path.split('/')));
    const target = join(stage, ...s.path.split('/'));
    place(cached, target);
    placed.push({ path: s.path, sha256: s.sha256 ?? (await fileSha256(target)) });
    if (++n % 20 === 0) console.log(`  ${n}/${SOURCES_TIERCES.length}`);
  }
  writeFileSync(join(stage, INDEX_FILE), index());
  writeFileSync(join(stage, SUMS_FILE), `${placed.map((p) => `${p.sha256}  ${p.path}`).join('\n')}\n`);
  const problems = await checkSourcesTierces(stage);
  if (problems.length > 0) throw new Error(`Dossier des sources refusé :\n- ${problems.join('\n- ')}`);
  rmSync(out, { recursive: true, force: true });
  renameSync(stage, out);
  console.log(`Sources tierces prêtes : ${out} (${placed.length} fichiers). À publier avec l'installateur, au même endroit.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
