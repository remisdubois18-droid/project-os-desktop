#!/usr/bin/env node
// Signe une version à publier (D-338) : écrit l'avis de version `project-os-update.json` à côté de l'installateur.
//
//   npm run update:sign -- <installateur .exe> [<second installateur .exe>] --key <clé privée> [--notes <fichier texte>] [--version X.Y.Z] [--date AAAA-MM-JJ]
//
// Deux installateurs (D-334) : le léger (`Project-OS-Setup-X.Y.Z.exe`) et le complet (`…-complet.exe`), dans le même dossier ;
// l'un ou les deux. Chaque poste prend celui de son édition.
// La clé peut aussi être donnée par la variable PROJECT_OS_UPDATE_KEY_FILE. La version vient par défaut de package.json, et le
// nom de l'installateur doit la contenir (garde contre la signature d'un ancien fichier). L'avis produit est relu et vérifié
// avec la clé publique tirée de la clé privée ; un avertissement est affiché si cette clé n'est pas dans trusted-keys.ts.
// Rien n'est publié : déposez ensuite l'installateur ET l'avis ensemble dans le dossier ou à l'adresse de mise à jour.
// Sources des logiciels libres livrés (D-361) : la signature est refusée sans le dossier `sources-tierces/` complet à côté
// des installateurs (ou désigné par --sources), à publier au même endroit (node scripts/prepare-sources-tierces.mjs).
// Essais seulement : PROJECT_OS_SOURCES_TIERCES_TEST_PINS désigne un JSON des archives exigées à la place des archives épinglées.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSourcesTierces } from '../prepare-sources-tierces.mjs';

const MANIFEST = 'project-os-update.json';
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

if (positional.length === 0 || positional.length > 2) fail('Indiquez l’installateur léger, le complet, ou les deux (.exe).');
const files = positional.map((p) => resolve(p));
if (new Set(files.map((f) => dirname(f))).size !== 1) fail('Les deux installateurs doivent être dans le même dossier (l’avis est posé à côté).');
const keyFile = opt('--key') ?? process.env.PROJECT_OS_UPDATE_KEY_FILE ?? fail('Indiquez la clé privée (--key ou PROJECT_OS_UPDATE_KEY_FILE).');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const version = opt('--version') ?? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const publishedAt = opt('--date') ?? new Date().toISOString().slice(0, 10);
const notesFile = opt('--notes');
const notes = notesFile ? readFileSync(notesFile, 'utf8').replace(/\r\n/g, '\n').trim() : '';

if (!/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(version)) fail(`Version « ${version} » refusée (forme X.Y.Z attendue).`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) fail('Date refusée (AAAA-MM-JJ).');
if (notes.length > 4000) fail('Notes de version trop longues (4 000 caractères au plus).');
const installers = {};
for (const installer of files) {
  const file = basename(installer);
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._()+-]*\.exe$/.test(file) || file.includes('..')) fail(`Nom d’installateur refusé : ${file}`);
  if (!file.includes(version)) fail(`Le nom « ${file} » ne contient pas la version ${version} : est-ce bien le bon installateur ?`);
  const edition = /-complet\.exe$/i.test(file) ? 'complet' : 'leger';
  if (installers[edition]) fail(`Deux installateurs de l’édition « ${edition} » donnés.`);
  installers[edition] = { file, size: statSync(installer).size, sha256: createHash('sha256').update(readFileSync(installer)).digest('hex') };
}
const privateKey = createPrivateKey(readFileSync(keyFile));
if (privateKey.asymmetricKeyType !== 'ed25519') fail('La clé fournie n’est pas une clé Ed25519.');
const publicKey = createPublicKey(privateKey);
const keyId = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16);
const trusted = readFileSync(join(root, 'src', 'main', 'updates', 'trusted-keys.ts'), 'utf8');

const sourcesDir = resolve(opt('--sources') ?? join(dirname(files[0]), 'sources-tierces'));
const testPins = process.env.PROJECT_OS_SOURCES_TIERCES_TEST_PINS;
let sourceOptions;
if (testPins) {
  // Aiguillage des essais : jamais avec une clé de publication réelle (inscrite dans trusted-keys.ts).
  if (trusted.includes(`'${keyId}'`)) fail('PROJECT_OS_SOURCES_TIERCES_TEST_PINS est réservé aux essais : refusé avec une clé de publication réelle.');
  const required = JSON.parse(readFileSync(testPins, 'utf8'));
  if (!Array.isArray(required) || required.length === 0 || !required.every((r) => typeof r?.path === 'string' && /^[0-9a-f]{64}$/.test(r?.sha256 ?? ''))) fail('PROJECT_OS_SOURCES_TIERCES_TEST_PINS : liste d’archives invalide.');
  console.warn('ATTENTION : sources tierces contrôlées avec une liste d’essai (PROJECT_OS_SOURCES_TIERCES_TEST_PINS) : ne pas publier.');
  sourceOptions = { required, expectedIndex: null };
}
const sourceProblems = await checkSourcesTierces(sourcesDir, sourceOptions);
if (sourceProblems.length > 0) fail(`Sources des logiciels libres incomplètes (${sourcesDir}) : signature refusée.\n- ${sourceProblems.join('\n- ')}\nPréparez-les : node scripts/prepare-sources-tierces.mjs --out ${join(dirname(files[0]), 'sources-tierces')}`);

const payload = JSON.stringify({ product: 'project-os', version, publishedAt, notes, platform: 'win32-x64', installers });
const signature = sign(null, Buffer.from(payload, 'utf8'), privateKey).toString('base64');
if (!verify(null, Buffer.from(payload, 'utf8'), publicKey, Buffer.from(signature, 'base64'))) fail('Vérification de la signature produite en échec.');
const out = join(dirname(files[0]), MANIFEST);
writeFileSync(out, `${JSON.stringify({ format: 1, keyId, payload, signature }, null, 2)}\n`);

console.log(`Avis de version écrit : ${out}`);
for (const [edition, i] of Object.entries(installers)) console.log(`  version ${version}, ${edition} : ${i.file}, ${i.size} octets, sha256 ${i.sha256}`);
console.log(`  clé ${keyId}`);
if (!trusted.includes(`'${keyId}'`)) console.warn(`ATTENTION : la clé ${keyId} n'est pas dans src/main/updates/trusted-keys.ts : les postes installés refuseront cet avis.`);
console.log('Déposez le ou les installateurs, cet avis ET le dossier sources-tierces, ensemble, dans le dossier ou à l’adresse de mise à jour.');
