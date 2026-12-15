// LibreOffice embarqué dans l'installateur Windows (D-341, décision du propriétaire du 2026-12-15 : « laisser le choix à
// l'utilisateur s'il veut l'installer ou pas lors de l'installation, mais il faut l'embarquer »).
//
// Source : l'installateur officiel de The Document Foundation (MSI Windows x64), non modifié, épinglé par SHA-256 (empreinte
// identique au fichier `.sha256` publié par la Document Foundation). Licence : MPL-2.0 pour LibreOffice, avec des
// composants sous d'autres licences libres (liste dans le produit installé, `readmes/` et `share/` de LibreOffice).
// L'installateur de Project OS le garde dans `resources/libreoffice` ; la page « LibreOffice » de l'installation propose de
// l'extraire pour ce compte (case cochée par défaut), sans droits d'administrateur (build/installer.nsh).
//
//   node scripts/prepare-libreoffice.mjs
//
// Sorties : build/libreoffice/ (LibreOffice.msi, component.json, LISEZMOI-LIBREOFFICE.txt). Cache : build/libreoffice-dl/.
// Node doit utiliser le proxy configuré du poste (NODE_USE_ENV_PROXY=1).
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** Version livrée (branche 26.8) ; empreinte relevée le 2026-12-15, identique au `.sha256` publié. */
export const LIBREOFFICE = Object.freeze({
  version: '26.8.3.1',
  file: 'LibreOffice_26.8.3.1_Win_x86-64.msi',
  url: 'https://downloadarchive.documentfoundation.org/libreoffice/old/26.8.3.1/win/x86_64/LibreOffice_26.8.3.1_Win_x86-64.msi',
  size: 376_311_808,
  sha256: '0e6918c273eabbdbbd800ee0dacbbf130a14c13c2e4cec861b06dd59e015bf94',
  sources: 'https://downloadarchive.documentfoundation.org/libreoffice/old/26.8.3.1/src/',
});
/** Fichiers livrés dans `resources/libreoffice` (contrôlés par scripts/check-package.mjs). */
export const LIBREOFFICE_FILES = ['LibreOffice.msi', 'component.json', 'LISEZMOI-LIBREOFFICE.txt'];

export async function fileSha256(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

/** Texte livré à côté du MSI : provenance, licence, sources, et où l'installation le range. */
export function readme() {
  return [
    `LibreOffice ${LIBREOFFICE.version} — The Document Foundation — https://www.libreoffice.org`,
    '',
    'Installateur officiel Windows x64, non modifié (LibreOffice.msi). LibreOffice est distribué sous Mozilla Public License 2.0 ;',
    'certains de ses composants le sont sous d\'autres licences libres, dont les textes sont installés avec LibreOffice',
    '(fichiers LICENSE.html, license.txt et NOTICE, et dossier readmes, à la racine du dossier de LibreOffice).',
    `Sources correspondantes : ${LIBREOFFICE.sources}`,
    '',
    'L\'installation de Project OS propose de l\'installer pour votre compte, sans droits d\'administrateur, dans',
    '%LOCALAPPDATA%\\Programs\\Project OS LibreOffice. Project OS l\'emploie pour l\'aperçu fidèle des documents, l\'export PDF',
    'et les diapositives en séance. La désinstallation de Project OS le retire. « LibreOffice » est une marque de',
    'The Document Foundation ; Project OS n\'est ni édité ni approuvé par elle.',
    '',
  ].join('\r\n');
}

async function download() {
  const cache = join(root, 'build', 'libreoffice-dl');
  mkdirSync(cache, { recursive: true });
  const path = join(cache, LIBREOFFICE.file);
  if (existsSync(path) && statSync(path).size === LIBREOFFICE.size && (await fileSha256(path)) === LIBREOFFICE.sha256) return path;
  rmSync(path, { force: true });
  const response = await fetch(LIBREOFFICE.url, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`Téléchargement de ${LIBREOFFICE.file} refusé : HTTP ${response.status}`);
  const partial = `${path}.partiel`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
  if (statSync(partial).size !== LIBREOFFICE.size || (await fileSha256(partial)) !== LIBREOFFICE.sha256) {
    rmSync(partial, { force: true });
    throw new Error(`Empreinte ou taille de ${LIBREOFFICE.file} incorrecte : installateur refusé.`);
  }
  renameSync(partial, path);
  return path;
}

async function main() {
  const msi = await download();
  const out = join(root, 'build', 'libreoffice');
  const stage = `${out}.partiel`;
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  copyFileSync(msi, join(stage, 'LibreOffice.msi'));
  writeFileSync(join(stage, 'component.json'), `${JSON.stringify({ protocol: 1, version: LIBREOFFICE.version, file: LIBREOFFICE.file, size: LIBREOFFICE.size, sha256: LIBREOFFICE.sha256, license: 'MPL-2.0', sources: LIBREOFFICE.sources }, null, 2)}\n`);
  writeFileSync(join(stage, 'LISEZMOI-LIBREOFFICE.txt'), readme());
  rmSync(out, { recursive: true, force: true });
  renameSync(stage, out);
  console.log(`LibreOffice ${LIBREOFFICE.version} préparé : build/libreoffice (${Math.round(LIBREOFFICE.size / 1024 / 1024)} Mio).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
