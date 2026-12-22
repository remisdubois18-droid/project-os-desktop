#!/usr/bin/env node
// Signe une version à publier (D-338) : écrit l'avis de version `project-os-update.json` à côté de l'installateur.
//
//   npm run update:sign -- <installateur .exe> [<second installateur .exe>] --key <clé privée> [--notes <fichier texte>] [--version X.Y.Z] [--date AAAA-MM-JJ] [--valable <jours>]
//   npm run update:sign -- --renouveler <project-os-update.json> --key <clé privée> [--valable <jours>]
//
// Durée de validité (SAP-14, audit du 21/12/2026) : l'avis porte une date de fin signée, 30 jours après sa signature par défaut
// (--valable, 1 à 90 jours). Passé ce jour, les postes le refusent. `--renouveler` re-signe l'avis de la version courante avec
// une nouvelle date de fin, sans rien changer d'autre : l'avis d'avant doit être signé par la même clé.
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
/** Durée de validité par défaut : UPDATE_NOTICE_VALID_DAYS de src/core/updates/manifest.ts (tenu par l'essai d338). */
const VALID_DAYS = 30;
const MAX_VALID_DAYS = 90;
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

/** Saisie au clavier sans écho (le terminal n'affiche rien). */
async function askHidden(prompt) {
  const { stdin, stderr } = process;
  if (!stdin.isTTY) fail('Clé chiffrée et aucun clavier : donnez la phrase de passe par la variable PROJECT_OS_UPDATE_KEY_PASSPHRASE.');
  stderr.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return await new Promise((done) => {
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stderr.write('\n');
          done(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          stderr.write('\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

const renewed = args.includes('--renouveler') ? resolve(opt('--renouveler') ?? fail('Indiquez l’avis à renouveler (--renouveler <project-os-update.json>).')) : null;
const validDays = args.includes('--valable') ? Number(opt('--valable')) : VALID_DAYS;
if (!Number.isInteger(validDays) || validDays < 1 || validDays > MAX_VALID_DAYS) fail(`Durée de validité refusée (--valable : 1 à ${MAX_VALID_DAYS} jours).`);
/** Dernier jour de validité, à l'heure locale de ce poste (AAAA-MM-JJ). */
const expiresAt = (() => {
  const d = new Date();
  d.setDate(d.getDate() + validDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();
if (renewed && positional.length > 0) fail('--renouveler reprend l’avis tel quel : n’indiquez pas d’installateur.');
if (!renewed && (positional.length === 0 || positional.length > 2)) fail('Indiquez l’installateur léger, le complet, ou les deux (.exe).');
const files = positional.map((p) => resolve(p));
if (!renewed && new Set(files.map((f) => dirname(f))).size !== 1) fail('Les deux installateurs doivent être dans le même dossier (l’avis est posé à côté).');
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
// Clé chiffrée par une phrase de passe (EFC-12, `update:keygen` depuis l'audit du 21/12/2026) : phrase demandée au clavier,
// sans écho, ou donnée par PROJECT_OS_UPDATE_KEY_PASSPHRASE (enchaînement sans clavier). Une clé d'avant, en clair, est encore
// lue, avec un avertissement.
const keyPem = readFileSync(keyFile);
let privateKey;
if (keyPem.includes('ENCRYPTED PRIVATE KEY')) {
  const passphrase = process.env.PROJECT_OS_UPDATE_KEY_PASSPHRASE ?? (await askHidden('Phrase de passe de la clé de publication : '));
  try {
    privateKey = createPrivateKey({ key: keyPem, format: 'pem', passphrase });
  } catch {
    fail('Phrase de passe fausse, ou fichier de clé abîmé : rien n’a été signé.');
  }
} else {
  privateKey = createPrivateKey(keyPem);
  console.warn('ATTENTION : cette clé privée n’est pas chiffrée. Créez une clé chiffrée (npm run update:keygen) et remplacez-la (docs/exploitation/MISES_A_JOUR.md).');
}
if (privateKey.asymmetricKeyType !== 'ed25519') fail('La clé fournie n’est pas une clé Ed25519.');
const publicKey = createPublicKey(privateKey);
const keyId = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16);
const trusted = readFileSync(join(root, 'src', 'main', 'updates', 'trusted-keys.ts'), 'utf8');
// Date de fin et rôle de la clé, lus dans son bloc de trusted-keys.ts (EFC-12) : une clé périmée ne signe plus ; une clé
// qui le sera dans moins de 90 jours le fait dire ; la clé de secours signe seulement la version qui retire une clé.
// Bloc `{ … }` de la clé, quel que soit l'ordre de ses champs (le PEM ne contient pas d'accolade).
const keyBlock = new RegExp(`\\{[^{}]*\\bid: '${keyId}'[^{}]*\\}`).exec(trusted)?.[0] ?? '';
const expiresField = /expiresAt: '([^']*)'/.exec(keyBlock)?.[1];
if (expiresField !== undefined) {
  // Même lecture que les postes (`keyExpired`) : un jour qui n'existe pas au calendrier vaut clé périmée.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expiresField);
  const last = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  if (!m || !last || last.getFullYear() !== Number(m[1]) || last.getMonth() !== Number(m[2]) - 1 || last.getDate() !== Number(m[3])) {
    fail(`La date de fin de la clé ${keyId} (« ${expiresField} ») n'existe pas au calendrier : les postes refuseraient cet avis. Corrigez trusted-keys.ts.`);
  }
  const end = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1).getTime();
  if (end <= Date.now()) fail(`La clé ${keyId} est arrivée à sa date de fin (${expiresField}) : les postes refuseraient cet avis. Signez avec la clé suivante.`);
  if (end - Date.now() < 90 * 86_400_000) console.warn(`ATTENTION : la clé ${keyId} arrive à sa date de fin le ${expiresField}. Ajoutez la clé suivante dans trusted-keys.ts dès cette version.`);
}
if (/role: 'secours'/.test(keyBlock)) console.warn(`ATTENTION : la clé ${keyId} est la clé de secours. Elle ne sert qu’à publier la version qui retire une clé perdue ou volée (docs/exploitation/MISES_A_JOUR.md).`);

/** Signe `payload` (texte JSON exact), contrôle la signature et écrit l'avis dans `out`. */
function writeNotice(payload, out) {
  const signature = sign(null, Buffer.from(payload, 'utf8'), privateKey).toString('base64');
  if (!verify(null, Buffer.from(payload, 'utf8'), publicKey, Buffer.from(signature, 'base64'))) fail('Vérification de la signature produite en échec.');
  writeFileSync(out, `${JSON.stringify({ format: 1, keyId, payload, signature }, null, 2)}\n`);
  console.log(`Avis de version écrit : ${out}`);
  console.log(`  valable jusqu’au ${expiresAt} inclus ; à renouveler avant (npm run update:sign -- --renouveler <avis> --key <clé>), sinon les postes le refuseront`);
  console.log(`  clé ${keyId}`);
  if (!trusted.includes(`'${keyId}'`)) console.warn(`ATTENTION : la clé ${keyId} n'est pas dans src/main/updates/trusted-keys.ts : les postes installés refuseront cet avis.`);
}

if (renewed) {
  let previous;
  try {
    previous = JSON.parse(readFileSync(renewed, 'utf8'));
  } catch {
    fail(`Avis illisible : ${renewed}`);
  }
  if (previous?.keyId !== keyId || typeof previous.payload !== 'string' || !verify(null, Buffer.from(previous.payload, 'utf8'), publicKey, Buffer.from(String(previous.signature), 'base64'))) {
    fail('Cet avis n’est pas signé par cette clé, ou il a été modifié : rien n’a été renouvelé. Signez de nouveau la version avec ses installateurs.');
  }
  const content = JSON.parse(previous.payload);
  writeNotice(JSON.stringify({ ...content, expiresAt }), renewed);
  console.log(`  version ${content.version} renouvelée. Déposez cet avis à la place du précédent, dans le dossier ou à l’adresse de mise à jour.`);
  process.exit(0);
}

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

const out = join(dirname(files[0]), MANIFEST);
writeNotice(JSON.stringify({ product: 'project-os', version, publishedAt, expiresAt, notes, platform: 'win32-x64', installers }), out);
for (const [edition, i] of Object.entries(installers)) console.log(`  version ${version}, ${edition} : ${i.file}, ${i.size} octets, sha256 ${i.sha256}`);
console.log('Déposez le ou les installateurs, cet avis ET le dossier sources-tierces, ensemble, dans le dossier ou à l’adresse de mise à jour.');
