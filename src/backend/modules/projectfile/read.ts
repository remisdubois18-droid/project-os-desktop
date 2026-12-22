/**
 * Lecture d'un fichier du projet reçu (F1A) : la source est une entrée hostile. Rien n'est écrit. Ordre du moins cher au plus
 * cher : type et taille avant toute lecture (lien refusé avant l'ouverture sur toutes les plates-formes, relevé recoupé
 * sur le descripteur), en-tête seul, **signature (F1B)**, longueur exacte du corps, code de contrôle, puis seulement
 * l'analyse du JSON. Un fichier qui change pendant la lecture est refusé.
 */
import { createHash } from 'node:crypto';
import { constants, type Stats } from 'node:fs';
import { type FileHandle, lstat, open } from 'node:fs/promises';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FILE_LIMITS, PROJECT_FILE_PHRASES, type ProjectFileHeader, type ProjectFileLimits, type ProjectFileReason } from '../../../core/contracts/project-file';
import type { SignerJudgement } from '../../../core/contracts/project-signature';
import { canResume } from '../../../core/domain/project-signature';
import { parseProjectFileHeader } from '../../../core/domain/project-file';
import { READ_NONBLOCK } from '../../util/bounded-file';

const BLOCK = 1024 * 1024;
/** Drapeau « ne pas suivre de lien » de la plate-forme : absent sous Windows (0). */
const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;

/** Crochets de l'ouverture sûre (`noFollow`, `beforeOpen`), partagés par l'aperçu et la liste ; jamais lus d'une variable d'environnement. */
export interface OpenInternals {
  /** Drapeau d'ouverture « ne pas suivre de lien » ; 0 joue sous Linux le cas de Windows, où `O_NOFOLLOW` n'existe pas. */
  noFollow?: number | undefined;
  /** Appelé entre le relevé (`lstat`) et l'ouverture : essai d'un échange du fichier dans cet intervalle. */
  beforeOpen?: (() => void) | undefined;
}

/** Crochets des essais (jamais lus d'une variable d'environnement). */
export interface ReadInternals extends OpenInternals {
  /** Appelé après chaque bloc du corps lu. */
  afterBlock?: () => void;
}

/**
 * Refus de l'ouverture sûre, remis à l'appelant qui choisit ce qu'il lève (`refuse`) :
 * - `failed` : le relevé, l'ouverture ou le relevé du descripteur a échoué ; `cause` est l'erreur du système, telle quelle ;
 * - `not-regular` : ce n'est pas (ou plus) un fichier ordinaire (lien, dossier, tube), au relevé ou sur le descripteur ;
 * - `changed` : sans `O_NOFOLLOW`, le descripteur ne recoupe pas le relevé, au premier essai comme au second.
 */
export type OpenRefusal = { kind: 'failed'; cause: unknown } | { kind: 'not-regular' } | { kind: 'changed' };

/**
 * Ouverture d'une source hostile **sans suivre de lien au dernier élément du chemin** (le fichier lui-même), sur toutes les
 * plates-formes, sauf le risque résiduel de Windows dit ci-dessous ; les dossiers du chemin sont traversés tels que le
 * système les résout (un lien ou une jonction de dossier n'est pas vu ici, limite). Partagée par l'aperçu et la lecture
 * entière (ci-dessous, refus `unreadable_source`) et par la **liste du dossier partagé** (`list.ts` `readHeaderOf`, D-227
 * point 2 : entrée ignorée et comptée). Convention du dépôt (`backup/schedule.ts` `identityAt`, `cardfiles/service.ts`
 * `addFromSource`) : relevé `lstat` avant l'ouverture — ce qui n'est pas un fichier ordinaire (lien, dossier, tube) est
 * refusé sans ouverture.
 * - Là où `O_NOFOLLOW` existe (Linux, macOS), un lien posé après le relevé est refusé à l'ouverture même (ELOOP) : le
 *   descripteur n'est contrôlé que par son type, comme avant (aucun recoupement par chemin, donc aucun faux refus nouveau
 *   sur un partage réseau dont le cache de métadonnées serait en retard).
 * - Sous Windows (`O_NOFOLLOW` absent, D-226), l'ouverture suivrait un lien posé dans l'intervalle : le descripteur est
 *   recoupé avec le relevé (type, taille, date de modification ; pas de numéro de nœud, instable sur FAT32 ou exFAT). Un
 *   écart est relevé une seconde fois avant le refus : un cache de métadonnées en retard (client SMB) ne fait pas refuser
 *   un fichier sain, et un lien posé dans l'intervalle est vu au second relevé. Risque résiduel, ratifié par le
 *   propriétaire (D-227 point 1) et valable pour l'aperçu comme pour la liste : un échange vers une cible de même taille et
 *   de même date passe (essais « limite connue » de `f1a-lecture-lien-windows` et `f2-liste-lien-windows`).
 * Ouverture non bloquante : un tube nommé sans écrivain ne gèle pas un fil du moteur. Descripteur fermé sur tout refus.
 * @param refuse ce qui est levé pour chaque refus (appelé une fois, au moment du refus)
 */
export async function openRegularFile(path: string, internals: OpenInternals, refuse: (refusal: OpenRefusal) => unknown): Promise<{ handle: FileHandle; st: Stats }> {
  const noFollow = internals.noFollow ?? NO_FOLLOW;
  for (let attempt = 1; ; attempt++) {
    let before: Stats;
    try {
      before = await lstat(path);
    } catch (cause) {
      throw refuse({ kind: 'failed', cause });
    }
    // Ni lien (le relevé ne le suit pas), ni dossier, ni fichier spécial : refusé sans ouverture.
    if (!before.isFile()) throw refuse({ kind: 'not-regular' });
    internals.beforeOpen?.();
    let handle: FileHandle;
    try {
      handle = await open(path, READ_NONBLOCK | noFollow);
    } catch (cause) {
      throw refuse({ kind: 'failed', cause });
    }
    let st: Stats;
    try {
      st = await handle.stat();
    } catch (cause) {
      await handle.close();
      throw refuse({ kind: 'failed', cause });
    }
    if (!st.isFile()) {
      await handle.close();
      throw refuse({ kind: 'not-regular' });
    }
    if (noFollow !== 0 || (st.size === before.size && st.mtimeMs === before.mtimeMs)) return { handle, st };
    await handle.close();
    if (attempt >= 2) throw refuse({ kind: 'changed' });
  }
}

/** Aperçu et lecture entière : tout refus de l'ouverture sûre est le même, `unreadable_source` (rien du système cité). */
const openSource = (path: string, internals: OpenInternals): Promise<{ handle: FileHandle; st: Stats }> => openRegularFile(path, internals, () => fileError('unreadable_source'));

export const fileError = (reason: ProjectFileReason, code: 'VALIDATION' | 'UNSUPPORTED' = 'VALIDATION'): PosError =>
  new PosError(reason === 'too_new' ? 'UNSUPPORTED' : code, PROJECT_FILE_PHRASES[reason], { reason });

/** Jugement de l'en-tête (F1B), fourni par les gestionnaires qui connaissent la clé du poste et les personnes reconnues. */
export type HeaderJudge = (header: ProjectFileHeader) => SignerJudgement;

const REFUSED_AS: Record<'unknown' | 'retired' | 'unsigned' | 'invalid', ProjectFileReason> = {
  unknown: 'signer_unknown',
  retired: 'signer_retired',
  unsigned: 'unsigned',
  invalid: 'signature_invalid',
};

/** Seuls un fichier de ce poste et un fichier d'une personne reconnue passent ; tout autre état est refusé, phrase fixe, rien du fichier cité. */
export function requireResumable(judgement: SignerJudgement): void {
  if (canResume(judgement.state)) return;
  throw fileError(REFUSED_AS[judgement.state as keyof typeof REFUSED_AS]);
}

export interface ReadFile {
  size: number;
  header: ProjectFileHeader;
  /** Jugement de la signature (`mine` ou `recognized` : sinon la lecture a été refusée avant le corps). */
  signer: SignerJudgement;
  /** Corps décodé du JSON, pas encore jugé. */
  bodyValue: unknown;
  bodySha256: string;
  /** Bornes de ce contenu quand ce ne sont pas celles d'un fichier d'échange (copie déposée dans le dossier du projet). */
  limits?: ProjectFileLimits;
}

export interface ReadHeader {
  size: number;
  header: ProjectFileHeader;
  /** Octets de la ligne d'en-tête, saut de ligne exclu. */
  headerBytes: number;
}

/**
 * Lecture de l'**en-tête seul** (F1B) : type et taille avant toute lecture, 64 Kio + 1 au plus, jamais le corps (ni code de
 * contrôle, ni analyse du JSON). C'est ce que lit un fichier pas encore reconnu : la surface d'un corps hostile n'est exposée
 * qu'à un signataire reconnu.
 */
export async function readProjectFileHeader(
  path: string,
  limits: { fileBytes: number } = PROJECT_FILE_LIMITS,
  internals: OpenInternals = {},
): Promise<ReadHeader> {
  const { handle, st } = await openSource(path, internals);
  try {
    if (st.size > limits.fileBytes) throw fileError('too_big');
    const head = Buffer.alloc(Math.min(st.size, PROJECT_FILE_LIMITS.headerBytes + 1));
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    const parsed = parseProjectFileHeader(head.subarray(0, bytesRead));
    if (!parsed.ok) throw fileError(parsed.reason);
    return { size: st.size, header: parsed.header, headerBytes: parsed.headerBytes };
  } finally {
    await handle.close();
  }
}

/**
 * Lecture entière d'un fichier reçu, en deux temps : l'**en-tête** est lu et **jugé** (`judge`) ; si la signature n'est pas celle
 * d'un poste ou d'une personne reconnue, le fichier est refusé **sans que son corps soit lu** (ni longueur, ni code de contrôle,
 * ni analyse). Seul un signataire reconnu expose ce code à un corps.
 * @param judge jugement de l'en-tête (obligatoire : aucune lecture de corps sans lui)
 * @param limits bornes (injectées par les essais ; jamais lues d'une variable d'environnement)
 */
export async function readProjectFile(path: string, judge: HeaderJudge, limits: { fileBytes: number } = PROJECT_FILE_LIMITS, hooks: ReadInternals = {}): Promise<ReadFile> {
  // Type contrôlé sur le relevé (lien jamais suivi) puis sur le descripteur, recoupés (`openSource`).
  const { handle, st } = await openSource(path, hooks);
  try {
    if (st.size > limits.fileBytes) throw fileError('too_big');
    const head = Buffer.alloc(Math.min(st.size, PROJECT_FILE_LIMITS.headerBytes + 1));
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    const parsed = parseProjectFileHeader(head.subarray(0, bytesRead));
    if (!parsed.ok) throw fileError(parsed.reason);
    const header = parsed.header;
    const signer = judge(header);
    requireResumable(signer);
    const bodyStart = parsed.headerBytes + 1;
    const present = st.size - bodyStart;
    if (header.body.bytes > limits.fileBytes) throw fileError('too_big');
    if (present < header.body.bytes) throw fileError('truncated');
    if (present > header.body.bytes) throw fileError('altered');
    const body = Buffer.alloc(header.body.bytes);
    const hash = createHash('sha256');
    for (let done = 0; done < body.length; ) {
      const r = await handle.read(body, done, Math.min(BLOCK, body.length - done), bodyStart + done);
      if (r.bytesRead === 0) throw fileError('truncated');
      hash.update(body.subarray(done, done + r.bytesRead));
      done += r.bytesRead;
      hooks.afterBlock?.();
    }
    const after = await handle.stat();
    if (after.size !== st.size || after.mtimeMs !== st.mtimeMs) throw fileError('unreadable_source');
    const bodySha256 = hash.digest('hex');
    if (bodySha256 !== header.body.sha256) throw fileError('altered');
    return { size: st.size, header, signer, bodyValue: decodeBody(body), bodySha256 };
  } finally {
    await handle.close();
  }
}

function decodeBody(body: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  } catch {
    throw fileError('hostile');
  }
}

/** Valeurs par ligne au plus, toutes tables comprises, et place laissée à la méthode et à la liste des fichiers. */
const VALUES_PER_ROW = 64;
const OTHER_CONTAINERS = 1_000_000;

/**
 * Compte les listes, les objets et les valeurs hors des textes, avant de décoder : un corps d'une taille permise mais fait de millions de
 * listes vides prendrait sinon des gigaoctets et figerait l'application.
 */
function tooManyValues(body: Uint8Array, limits: ProjectFileLimits): boolean {
  let containers = 0;
  let commas = 0;
  let inText = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (inText) {
      if (c === 0x5c) i++;
      else if (c === 0x22) inText = false;
    } else if (c === 0x22) inText = true;
    else if (c === 0x2c) commas++;
    else if (c === 0x5b || c === 0x7b) containers++;
  }
  return containers > limits.rowsTotal + OTHER_CONTAINERS || commas > limits.rowsTotal * VALUES_PER_ROW;
}

/**
 * Même lecture qu'au-dessus, d'un contenu déjà en mémoire : la copie d'un projet, une fois déchiffrée. `admit` lève si le signataire ne
 * convient pas ; comme pour un fichier, le corps n'est regardé qu'ensuite.
 */
export function readProjectFileBytes(data: Uint8Array, judge: HeaderJudge, limits: ProjectFileLimits, admit: (judgement: SignerJudgement, header: ProjectFileHeader) => void = requireResumable): ReadFile {
  if (data.length > limits.fileBytes) throw fileError('too_big');
  const parsed = parseProjectFileHeader(data, limits);
  if (!parsed.ok) throw fileError(parsed.reason);
  const header = parsed.header;
  const signer = judge(header);
  admit(signer, header);
  const body = data.subarray(parsed.headerBytes + 1);
  if (body.length < header.body.bytes) throw fileError('truncated');
  const bodySha256 = createHash('sha256').update(body).digest('hex');
  if (body.length > header.body.bytes || bodySha256 !== header.body.sha256) throw fileError('altered');
  if (tooManyValues(body, limits)) throw fileError('hostile');
  return { size: data.length, header, signer, bodyValue: decodeBody(body), bodySha256, limits };
}
