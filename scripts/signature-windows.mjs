// Signature Windows (Authenticode) des installateurs (D-1125), avec le certificat acheté par le propriétaire.
//
//   npm run signer -- <Project-OS-Setup-X.Y.Z.exe> [<Project-OS-Setup-X.Y.Z-complet.exe>] [--certificat <empreinte>]
//
// À lancer sur le poste Windows où le certificat est disponible (clé USB branchée, ou service du vendeur ouvert), sur les
// installateurs téléchargés depuis la « Fabrication de l'installateur », leur fichier .sha256 à côté. Le certificat est désigné par
// son empreinte (40 caractères hexadécimaux, ce n'est pas un secret), en argument ou par PROJECT_OS_SIGN_CERT. Aucun secret n'est
// lu ni gardé ici : Windows, ou le programme du vendeur, demande lui-même le code.
//
// L'installateur est contrôlé contre son .sha256, signé dans une copie, relu par Windows (signature valide, bon certificat, date
// certifiée), puis seulement mis à la place de l'original ; son .sha256 est réécrit. Un échec laisse tout comme avant.
// Fabrication sur le poste (`npm run dist:win`) : la même variable PROJECT_OS_SIGN_CERT fait signer electron-builder (`signingArgs`).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, win32 } from 'node:path';
import { isEntryPoint } from './check-package.mjs';

export const CERT_VARIABLE = 'PROJECT_OS_SIGN_CERT';
/** Service de date certifiée (RFC 3161) : public, sans compte, accepté quel que soit le vendeur du certificat. */
export const TIMESTAMP_URL = 'http://timestamp.digicert.com';
const INSTALLER = /^Project-OS-Setup-\d+\.\d+\.\d+(?:-complet)?\.exe$/;

/**
 * Empreinte du certificat écrite en 40 caractères majuscules ; `null` si elle est absente, lève si elle est inutilisable. La fenêtre
 * de Windows la montre avec des espaces et la copie parfois précédée d'un signe invisible.
 */
export function certificateOf(value) {
  if (value === undefined || value.trim() === '') return null;
  const hex = value.replace(/[\s:\u200e\u200f\u202a-\u202e\ufeff]/g, '').toUpperCase();
  if (!/^[0-9A-F]{40}$/.test(hex)) throw new Error('Empreinte de certificat refusée : 40 caractères (chiffres et lettres de A à F) sont attendus.');
  return hex;
}

/** Réglages ajoutés à electron-builder quand un certificat est donné : un fichier qui ne peut pas être signé arrête la construction. */
export function signingArgs(certificate) {
  return certificate ? ['-c.win.signExecutable=true', `-c.win.signtoolOptions.certificateSha1=${certificate}`, '-c.forceCodeSigning=true'] : [];
}

/** `signtool.exe` du kit de Windows le plus récent, ou celui de PROJECT_OS_SIGNTOOL ; `null` s'il n'est pas installé. */
export function findSigntool(env, { exists = existsSync, list = readdirSync } = {}) {
  if (env.PROJECT_OS_SIGNTOOL) return exists(env.PROJECT_OS_SIGNTOOL) ? env.PROJECT_OS_SIGNTOOL : null;
  const kits = win32.join(env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin');
  if (!exists(kits)) return null;
  const versions = list(kits)
    .filter((n) => /^\d+(\.\d+)+$/.test(n))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  return versions.map((v) => win32.join(kits, v, 'x64', 'signtool.exe')).find((p) => exists(p)) ?? null;
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Contenu d'un fichier ; `missing` est dit s'il n'existe pas. */
function readOr(path, missing) {
  try {
    return readFileSync(path);
  } catch (e) {
    throw e.code === 'ENOENT' ? new Error(missing) : e;
  }
}

/** Le .sha256 est remplacé d'un coup : jamais à moitié écrit. */
function replaceSums(sums, hash, name) {
  writeFileSync(`${sums}.nouveau`, `${hash}  ${name}\n`);
  renameSync(`${sums}.nouveau`, sums);
}

/** Signature lue par Windows. Le chemin passe par une variable d'environnement, jamais dans le texte de la commande. */
function readSignature(path) {
  const command =
    '$s = Get-AuthenticodeSignature -LiteralPath $env:POS_SIGN_FILE; ' +
    '[pscustomobject]@{ status = [string]$s.Status; thumbprint = [string]$s.SignerCertificate.Thumbprint; dated = $null -ne $s.TimeStamperCertificate } | ConvertTo-Json -Compress';
  const ps = win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const env = { ...process.env, POS_SIGN_FILE: path };
  // Lancé depuis PowerShell 7, ce chemin ferait chercher à PowerShell 5.1 les modules de l'autre version.
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'psmodulepath') delete env[k];
  const r = spawnSync(ps, ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', env });
  if (r.status !== 0) throw new Error('Windows n’a pas pu relire la signature.');
  return JSON.parse(r.stdout);
}

/**
 * Signe un installateur ; rend `signed` ou `already`, lève sinon (l'original est alors intact).
 * @param {string} path
 * @param {string} certificate
 * @param {{ sign: (path: string) => boolean, signature: (path: string) => { status: string, thumbprint: string, dated: boolean } }} fx
 */
export function signInstaller(path, certificate, fx) {
  const name = basename(path);
  if (!INSTALLER.test(name)) throw new Error(`${name} : ce nom n’est pas celui d’un installateur de Project OS.`);
  const actual = sha256(readOr(path, `${name} : fichier introuvable.`));
  const sums = `${path}.sha256`;
  const [expected, named] = readOr(sums, `${name}.sha256 est absent : téléchargez-le avec l’installateur et gardez-le à côté.`).toString('utf8').trim().split(/\s+/);
  const good = (s) => s.status === 'Valid' && s.thumbprint.toUpperCase() === certificate && s.dated;
  const matches = named === name && expected?.toLowerCase() === actual;
  if (good(fx.signature(path))) {
    // Arrêté entre les deux remplacements : l'installateur est bien signé, son .sha256 reste à refaire.
    if (!matches) replaceSums(sums, actual, name);
    return 'already';
  }
  if (!matches) throw new Error(`${name} ne correspond pas à son fichier .sha256 : téléchargement incomplet ou fichier changé. Rien n’a été signé.`);
  // La copie garde l'extension .exe : signtool et Windows s'y fient pour reconnaître le genre de fichier.
  const copy = join(dirname(path), `a-signer-${name}`);
  try {
    copyFileSync(path, copy);
    if (!fx.sign(copy)) throw new Error(`${name} : la signature a échoué (voir le message de signtool ci-dessus). L’installateur est intact.`);
    if (!good(fx.signature(copy))) throw new Error(`${name} : Windows ne reconnaît pas la signature obtenue, ou elle n’est pas datée. L’installateur est intact.`);
    const signed = sha256(readFileSync(copy));
    renameSync(copy, path);
    replaceSums(sums, signed, name);
    return 'signed';
  } finally {
    rmSync(copy, { force: true });
  }
}

function main(args) {
  const at = args.indexOf('--certificat');
  const files = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1)).map((f) => resolve(f));
  const unknown = args.find((a) => a.startsWith('--') && a !== '--certificat');
  if (unknown) throw new Error(`Option inconnue : ${unknown}`);
  if (files.length === 0) throw new Error('Indiquez le ou les installateurs à signer.');
  const certificate = certificateOf(at >= 0 ? (args[at + 1] ?? '') : process.env[CERT_VARIABLE]);
  if (!certificate) throw new Error(`Indiquez l’empreinte du certificat (--certificat <empreinte>, ou la variable ${CERT_VARIABLE}).`);
  if (process.platform !== 'win32') throw new Error('La signature se fait sous Windows, sur le poste où le certificat est disponible.');
  const tool = findSigntool(process.env);
  if (!tool) throw new Error('signtool.exe est introuvable : installez le « Windows SDK » de Microsoft (la case « Signing Tools for Desktop Apps » suffit).');
  const fx = {
    sign: (path) => spawnSync(tool, ['sign', '/sha1', certificate, '/fd', 'sha256', '/tr', TIMESTAMP_URL, '/td', 'sha256', '/d', 'Project OS', path], { stdio: 'inherit' }).status === 0,
    signature: readSignature,
  };
  for (const f of files) console.log(signInstaller(f, certificate, fx) === 'already' ? `${basename(f)} : déjà signé par ce certificat.` : `${basename(f)} : signé, et son fichier .sha256 est refait.`);
  console.log('Signez maintenant l’avis de version (npm run update:sign) : toujours après la signature de l’installateur, jamais avant.');
}

if (isEntryPoint(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
