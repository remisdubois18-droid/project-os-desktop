/**
 * CONTRAT PARTAGÉ — Structure d'un espace de travail sur disque (format « project-os/workspace » v1).
 *
 *   <dossier de l'espace>/
 *     project-os-workspace.json   manifeste (format, version, identifiant)
 *     workspace.sqlite            données structurées (SQLite)
 *     files/                      fichiers gérés (documents, pièces jointes) — modules
 *       .contents/                magasin des contenus de l'espace, adressés par empreinte (C5, K) — nom réservé
 *     .project-os.lock            verrou d'ouverture (présent tant que l'espace est ouvert)
 *     .project-os-acl             marqueur du durcissement NTFS de l'espace (CH-102, SEC-D-5 ; Windows seul,
 *                                 lié au chemin et au compte, jamais exporté dans une archive `.posbackup`)
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { PosError } from '../../core/contracts/errors';

export const WORKSPACE_FORMAT = 'project-os/workspace';
export const WORKSPACE_FORMAT_VERSION = 1;
export const MANIFEST_FILE = 'project-os-workspace.json';
export const DB_FILE = 'workspace.sqlite';
export const FILES_DIR = 'files';
export const LOCK_FILE = '.project-os.lock';
/** Marque d'un dossier de travail de la sauvegarde ou de la restauration, tant qu'il n'est pas fini. */
export const OPERATION_MARKER_FILE = '.operation-project-os.json';
/** Manifeste d'une restauration en cours : il ne prend son nom qu'à la fin. */
export const MANIFEST_PARTIAL_FILE = `${MANIFEST_FILE}.partiel`;

/**
 * Magasin des contenus de l'espace (C5, lot de contrat K-14 du 2026-10-02 ; `docs/CONTRACTS.md` §9), relatif au dossier
 * de l'espace : contenus des fichiers gérés, adressés par leur empreinte (`FileRef`), rangés et lus par K seulement
 * (organisation interne de K ; les modules passent par `ModuleContext.files`). **Nom réservé** : jamais déclaré dans
 * `ReplicationDeclaration.stationFileDirs` (le retrait des données propres au poste emporterait le magasin), jamais
 * désigné par un fichier géré (`managedFiles`) ni par `materialize`. Un contenu partagé hors du journal
 * (`sharedContent`, ADR-K8) n'y est **jamais** rangé : il vit dans la table propre au poste du module.
 */
export const CONTENTS_DIR = 'files/.contents';
/** Nom de premier niveau de `files/` réservé au magasin des contenus (`CONTENTS_DIR`). */
export const CONTENTS_DIR_NAME = '.contents';

/** Fin du nom d'un contenu chiffré du magasin (D-500) ; un contenu d'avant n'a que son empreinte pour nom, et il est en clair. */
export const SEALED_CONTENT_SUFFIX = '.project-os';
/** `rel` (relatif à l'espace) est un contenu chiffré du magasin : il ne se lit que par lui. */
export const isSealedContent = (rel: string): boolean => rel.startsWith(`${CONTENTS_DIR}/`) && /^[0-9a-f]{64}\.project-os$/.test(rel.slice(CONTENTS_DIR.length + 1));

/** Points de code ignorables (Unicode `Default_Ignorable_Code_Point`) : invisibles, et ignorés par HFS+ pour une partie. */
const IGNORABLE_CODE_POINTS = /\p{Default_Ignorable_Code_Point}/gu;

/**
 * Nom d'un segment tel qu'un système de fichiers peut le résoudre (K14L-7, revue MC48-K-4) : forme de compatibilité NFKC
 * (`ſ` U+017F vaut `s`, lettres pleine chasse), points de code ignorables retirés (U+200B, U+206A, U+00AD, U+FEFF…), flux
 * NTFS retiré (tout ce qui suit `:`), points et espaces finaux retirés, espaces de tête retirés (prudent), casse repliée
 * (`toLowerCase().toUpperCase().toLowerCase()` : `ı` vaut `i`, `ẞ` et `ß` valent `ss`), puis NFKC à nouveau (le retrait
 * et le repli peuvent défaire la forme normale ; revues MC49-C-4 et C-8). `.contents.`, `.Contents `, `.contents::$DATA`,
 * `.contentſ` et `.con\u206Atents` désignent le même dossier que `.contents`. Le repli est volontairement large : il ne
 * sert qu'à **refuser**. La fonction est idempotente (vérifié pour chaque point de code par `tests/unit/contrat-c5.test.ts`).
 */
export function resolvedFilesSegment(segment: string): string {
  const s = segment.normalize('NFKC').replace(IGNORABLE_CODE_POINTS, '').normalize('NFKC');
  const colon = s.indexOf(':');
  const folded = (colon < 0 ? s : s.slice(0, colon)).toLowerCase().toUpperCase().toLowerCase().normalize('NFKC');
  return folded.replace(IGNORABLE_CODE_POINTS, '').replace(/[. ]+$/, '').trimStart();
}

/**
 * Vrai si `segment` a la forme d'un nom court 8.3 de Windows (`CONTEN~1`, `RECORD~1`, `CO1A2B~1`, `NOTE~12.TXT`) : sur
 * NTFS, un tel nom peut désigner un dossier au nom long quelconque, dont le magasin des contenus ou un dossier propre au
 * poste (revue MC48-K-4). Il est donc refusé comme nom de premier niveau de `files/` (`isReservedFilesEntry`).
 */
export function isShortNameAlias(segment: string): boolean {
  const m = /^([^.~]{1,6})~([0-9]{1,6})(\.[^.]{1,3})?$/.exec(resolvedFilesSegment(segment));
  return m !== null && m[1]!.length + 1 + m[2]!.length <= 8;
}

/**
 * Vrai si `name` (nom de premier niveau de `files/`, tel que déclaré dans `stationFileDirs` ou désigné par un chemin)
 * désigne **ou peut désigner** le magasin des contenus : comparaison **sans la casse**, comme le retrait des dossiers
 * propres au poste (revue LK4-4), après résolution des alias (`resolvedFilesSegment` : NFKC, ignorables, flux, points et
 * espaces finaux) ; tout nom court 8.3 (`isShortNameAlias`) est tenu pour réservé, faute de pouvoir savoir quel nom long
 * il désigne (revue MC48-K-4).
 */
export function isReservedFilesEntry(name: string): boolean {
  return resolvedFilesSegment(name) === CONTENTS_DIR_NAME || isShortNameAlias(name);
}

/**
 * Vrai si `relativePath` (relatif au dossier de l'espace, séparateurs `/` ou `\\`) est le magasin des contenus ou se
 * trouve dessous, sans la casse, **après normalisation** (K14L-7) : `.` retirés, `..` appliqués, autres segments
 * résolus (`resolvedFilesSegment` ; un segment fait seulement de points vaut `.`) ; un nom court 8.3 au premier niveau de
 * `files/` est tenu pour le magasin (`isShortNameAlias`, revue MC48-K-4). Un chemin qui sortirait
 * du dossier de l'espace rend faux : il est refusé avant, par la règle des chemins de l'espace. K normalise de même avant
 * toute décision (`materialize`, retrait des données propres au poste).
 */
export function isUnderContentsDir(relativePath: string): boolean {
  const parts: string[] = [];
  for (const raw of relativePath.split(/[\\/]+/)) {
    const t = raw.trim();
    if (t === '..') {
      if (!parts.length) return false;
      parts.pop();
      continue;
    }
    const seg = resolvedFilesSegment(t);
    if (seg !== '') parts.push(seg);
  }
  return parts.length >= 2 && parts[0] === FILES_DIR && (parts[1] === CONTENTS_DIR_NAME || isShortNameAlias(parts[1]!));
}

export const ManifestSchema = z.object({
  format: z.literal(WORKSPACE_FORMAT),
  formatVersion: z.number().int().positive(),
  id: z.string().min(1),
  createdAt: z.string(),
});
export type WorkspaceManifest = z.infer<typeof ManifestSchema>;

export function workspacePaths(directory: string) {
  return {
    directory,
    manifest: join(directory, MANIFEST_FILE),
    db: join(directory, DB_FILE),
    files: join(directory, FILES_DIR),
    contents: join(directory, FILES_DIR, CONTENTS_DIR_NAME),
    lock: join(directory, LOCK_FILE),
  };
}

/** Suite proposée quand un fichier de l'espace manque ou est abîmé (FSE-14, audit du 21/12/2026). */
const MISSING_FILE_NEXT_STEP = 'Si vous l’avez déplacé, remettez-le dans ce dossier. Sinon, utilisez « Restaurer une sauvegarde… ».';

/** Refus d'ouverture dont l'issue est une sauvegarde : `restore` fait proposer le geste à l'accueil. */
const needsRestore = (message: string, directory: string, file: string) => new PosError('WORKSPACE_INVALID', message, { directory, file, restore: true });

export const tooNewError = (formatVersion: number) =>
  new PosError('WORKSPACE_TOO_NEW', 'Cet Espace de travail utilise un format plus récent que ce logiciel. Mettez le logiciel à jour pour l’ouvrir.', { formatVersion });

/** Base réellement endommagée (D-372, point 5) : refus maintenu, avec la marche à suivre. Texte vérifié par les essais. */
export const DAMAGED_DATABASE_MESSAGE =
  'La base de données de l’Espace de travail est endommagée ou illisible. Ne modifiez pas le dossier de l’Espace de travail : faites-en d’abord une copie complète, puis restaurez votre dernière sauvegarde (« Restaurer une sauvegarde » sur l’accueil). La copie garde les données d’origine si une récupération est tentée plus tard.';

/** Le manifeste se refait d'après la base (`manifest-rebuild.ts`) : c'est elle qui le propose, ce refus-ci ne connaît que la sauvegarde. */
export function readManifest(directory: string): WorkspaceManifest {
  const p = workspacePaths(directory);
  if (!existsSync(p.manifest)) {
    // Données présentes : c'est bien un espace, il lui manque un fichier ; le dire au lieu de nier l'espace.
    if (existsSync(p.db)) {
      throw needsRestore(`Il manque un fichier dans le dossier de cet Espace de travail : « ${MANIFEST_FILE} ». Vos données y sont toujours, mais l’Espace de travail ne peut pas s’ouvrir sans lui. ${MISSING_FILE_NEXT_STEP}`, directory, MANIFEST_FILE);
    }
    throw new PosError('WORKSPACE_INVALID', 'Ce dossier ne contient pas d’Espace de travail Project OS. Choisissez le dossier de l’Espace de travail lui-même, pas celui qui le contient.', { directory });
  }
  const damaged = () => needsRestore(`Le fichier « ${MANIFEST_FILE} » de cet Espace de travail est abîmé : l’Espace de travail ne peut pas s’ouvrir. Utilisez « Restaurer une sauvegarde… ».`, directory, MANIFEST_FILE);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(p.manifest, 'utf8'));
  } catch (e) {
    // Lecture refusée par le système (droits, fichier retenu) : ce n'est pas un fichier abîmé, la cause est dite par l'ouverture.
    if (!(e instanceof SyntaxError)) throw e;
    throw damaged();
  }
  const parsed = ManifestSchema.safeParse(raw);
  if (!parsed.success) throw damaged();
  if (parsed.data.formatVersion > WORKSPACE_FORMAT_VERSION) throw tooNewError(parsed.data.formatVersion);
  if (!existsSync(p.db)) {
    throw needsRestore(`Il manque le fichier des données de cet Espace de travail : « ${DB_FILE} ». Sans lui, vos projets ne peuvent pas être lus. ${MISSING_FILE_NEXT_STEP}`, directory, DB_FILE);
  }
  return parsed.data;
}
