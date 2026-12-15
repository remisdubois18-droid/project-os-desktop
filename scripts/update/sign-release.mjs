#!/usr/bin/env node
// Signe une version à publier (D-338) : écrit l'avis de version `project-os-update.json` à côté de l'installateur.
//
//   npm run update:sign -- <installateur .exe> --key <clé privée> [--notes <fichier texte>] [--version X.Y.Z] [--date AAAA-MM-JJ]
//
// La clé peut aussi être donnée par la variable PROJECT_OS_UPDATE_KEY_FILE. La version vient par défaut de package.json, et le
// nom de l'installateur doit la contenir (garde contre la signature d'un ancien fichier). L'avis produit est relu et vérifié
// avec la clé publique tirée de la clé privée ; un avertissement est affiché si cette clé n'est pas dans trusted-keys.ts.
// Rien n'est publié : déposez ensuite l'installateur ET l'avis ensemble dans le dossier ou à l'adresse de mise à jour.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const installer = positional[0] ? resolve(positional[0]) : fail('Indiquez le fichier de l’installateur (.exe).');
const keyFile = opt('--key') ?? process.env.PROJECT_OS_UPDATE_KEY_FILE ?? fail('Indiquez la clé privée (--key ou PROJECT_OS_UPDATE_KEY_FILE).');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const version = opt('--version') ?? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const publishedAt = opt('--date') ?? new Date().toISOString().slice(0, 10);
const notesFile = opt('--notes');
const notes = notesFile ? readFileSync(notesFile, 'utf8').replace(/\r\n/g, '\n').trim() : '';

if (!/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(version)) fail(`Version « ${version} » refusée (forme X.Y.Z attendue).`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) fail('Date refusée (AAAA-MM-JJ).');
if (notes.length > 4000) fail('Notes de version trop longues (4 000 caractères au plus).');
const file = basename(installer);
if (!/^[A-Za-z0-9][A-Za-z0-9 ._()+-]*\.exe$/.test(file) || file.includes('..')) fail(`Nom d’installateur refusé : ${file}`);
if (!file.includes(version)) fail(`Le nom « ${file} » ne contient pas la version ${version} : est-ce bien le bon installateur ?`);

const size = statSync(installer).size;
const sha256 = createHash('sha256').update(readFileSync(installer)).digest('hex');
const privateKey = createPrivateKey(readFileSync(keyFile));
if (privateKey.asymmetricKeyType !== 'ed25519') fail('La clé fournie n’est pas une clé Ed25519.');
const publicKey = createPublicKey(privateKey);
const keyId = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16);

const payload = JSON.stringify({ product: 'project-os', version, publishedAt, notes, platform: 'win32-x64', installer: { file, size, sha256 } });
const signature = sign(null, Buffer.from(payload, 'utf8'), privateKey).toString('base64');
if (!verify(null, Buffer.from(payload, 'utf8'), publicKey, Buffer.from(signature, 'base64'))) fail('Vérification de la signature produite en échec.');
const out = join(dirname(installer), MANIFEST);
writeFileSync(out, `${JSON.stringify({ format: 1, keyId, payload, signature }, null, 2)}\n`);

const trusted = readFileSync(join(root, 'src', 'main', 'updates', 'trusted-keys.ts'), 'utf8');
console.log(`Avis de version écrit : ${out}`);
console.log(`  version ${version}, installateur ${file}, ${size} octets, sha256 ${sha256}, clé ${keyId}`);
if (!trusted.includes(`'${keyId}'`)) console.warn(`ATTENTION : la clé ${keyId} n'est pas dans src/main/updates/trusted-keys.ts : les postes installés refuseront cet avis.`);
console.log('Déposez l’installateur ET cet avis, ensemble, dans le dossier ou à l’adresse de mise à jour.');
