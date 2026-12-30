// Contrôle l'intérieur du programme d'installation Windows (RGL-06, audit du 30/12/2026).
//
// `check-package.mjs` lit le dossier de l'application, pas l'installateur : les petits modules qu'electron-builder y ajoute
// (NSIS et ses compléments), et ceux que garde le désinstallateur, n'étaient donc dans aucune liste. Ce contrôle ouvre
// l'installateur et compare l'empreinte de chaque programme qu'il contient à `INSTALLER_PROGRAMS` (composants-livres.mjs) :
// un module ajouté, retiré ou changé par une montée d'electron-builder refuse l'installateur tant qu'il n'est pas déclaré.
//
// Lecture : un installateur NSIS est un programme suivi d'un en-tête puis de blocs « longueur, contenu », chacun compressé à
// part (Deflate) ou non. Rien n'est exécuté ni écrit. Une forme inconnue est un refus, jamais une acceptation.
// Usage : node scripts/check-installer.mjs <Project-OS-Setup-….exe>
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { constants, inflateRawSync } from 'node:zlib';
import { isEntryPoint } from './check-package.mjs';
import { INSTALLER_PROGRAMS } from './composants-livres.mjs';

/** Marque de l'en-tête NSIS ; quatre octets de réglages la précèdent. */
const MARK = Buffer.concat([Buffer.from([0xef, 0xbe, 0xad, 0xde]), Buffer.from('NullsoftInst', 'latin1')]);
/** Réglage « pas de somme de contrôle » : sans lui, quatre octets ferment la suite des blocs. */
const NO_CHECKSUM = 4;
const COMPRESSED = 0x80000000;
/** Un désinstallateur dans un installateur : une profondeur de 2 suffit, 3 laisse une marge. */
const MAX_DEPTH = 3;
/** Aucun programme de l'installateur ne dépasse quelques centaines de kilo-octets : borne contre un bloc démesuré. */
const MAX_INFLATED = 64 * 1024 * 1024;

const isProgram = (b) => b.length > 1 && b[0] === 0x4d && b[1] === 0x5a;

/** Contenus d'un programme NSIS, en-tête compris (premier bloc) ; lève une erreur si la suite des blocs n'est pas exacte. */
function blocksOf(exe) {
  const at = exe.indexOf(MARK);
  if (at < 4 || at + 24 > exe.length) throw new Error('ce n’est pas un programme d’installation NSIS');
  const end = at - 4 + exe.readUInt32LE(at + 20) - (exe.readUInt32LE(at - 4) & NO_CHECKSUM ? 0 : 4);
  if (end > exe.length) throw new Error('fichier incomplet');
  const blocks = [];
  let p = at + 24;
  while (p < end) {
    if (p + 4 > end) throw new Error('suite de blocs illisible');
    const word = exe.readUInt32LE(p);
    const size = word & ~COMPRESSED;
    if (size <= 0 || p + 4 + size > end) throw new Error('suite de blocs illisible');
    const body = exe.subarray(p + 4, p + 4 + size);
    blocks.push(word >= COMPRESSED ? inflateRawSync(body, { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: MAX_INFLATED }) : body);
    p += 4 + size;
  }
  if (blocks[0]?.length !== exe.readUInt32LE(at + 16)) throw new Error('en-tête illisible (compression inconnue)');
  return blocks;
}

/**
 * Programmes contenus dans un installateur (modules et désinstallateur compris, leurs propres modules aussi) : empreinte,
 * taille, et `nested` pour un programme NSIS, dont le contenu est lu à son tour.
 */
export function installerPrograms(exe, depth = 1) {
  if (depth > MAX_DEPTH) throw new Error('programmes emboîtés trop profondément');
  const found = [];
  for (const block of blocksOf(exe).slice(1)) {
    if (!isProgram(block)) continue;
    const nested = block.includes(MARK);
    found.push({ sha256: createHash('sha256').update(block).digest('hex'), size: block.length, nested });
    if (nested) found.push(...installerPrograms(block, depth + 1));
  }
  return found;
}

/** Constats sur un installateur ; vide : tout ce qu'il contient est déclaré, et tout ce qui est déclaré y est. */
export function inspectInstaller(exe, declared = INSTALLER_PROGRAMS) {
  let found;
  try {
    found = installerPrograms(exe).filter((p) => !p.nested);
  } catch (e) {
    return [`contenu illisible : ${e instanceof Error ? e.message : String(e)}.`];
  }
  const known = new Set(declared.map((d) => d.sha256));
  const seen = new Set(found.map((p) => p.sha256));
  const unknown = new Map(found.filter((p) => !known.has(p.sha256)).map((p) => [p.sha256, p.size]));
  return [
    ...[...unknown].map(([sha256, size]) => `programme non déclaré (${size} octets, sha256 ${sha256}) : version, licence et sources à ajouter dans scripts/composants-livres.mjs.`),
    ...declared.filter((d) => !seen.has(d.sha256)).map((d) => `${d.file} déclaré mais absent, ou à une autre version (scripts/composants-livres.mjs).`),
  ];
}

if (isEntryPoint(import.meta.url)) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('Usage : node scripts/check-installer.mjs <installateur.exe>');
    process.exit(1);
  }
  let failed = false;
  for (const file of files) {
    let problems;
    try {
      problems = inspectInstaller(readFileSync(file));
    } catch (e) {
      problems = [`lecture impossible : ${e instanceof Error ? e.message : String(e)}`];
    }
    if (problems.length) failed = true;
    if (problems.length) console.error(`${file} : installateur refusé.\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    else console.log(`${file} : les ${INSTALLER_PROGRAMS.length} modules de l’installateur sont déclarés, aucun autre programme.`);
  }
  process.exit(failed ? 1 : 0);
}
