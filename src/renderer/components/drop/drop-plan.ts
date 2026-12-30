/** Ce que devient un dépôt (D-930 à D-932) : fichiers lus, choix proposés d'avance, description de la tâche, envoi pièce par pièce. Sans écran. */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { DROPPED_FILE_MAX_BYTES, DROPPED_FILES_MAX, DROPPED_TOO_BIG, type DroppedFile, type DroppedMail } from '../../../core/documents/dropped';
import { quickType } from '../../../core/domain/day-plan';
import { missingRequired, initialFieldValues, LONGTEXT_MAX } from '../../../core/domain/fields';
import { canLinkTypes, hasItemRight } from '../../../core/domain/project-writable';
import { receivedTitle } from '../../../core/domain/text';
import { dueKey } from '../../../core/domain/work-due';
import type { ProjectTeamRights } from '../../../core/contracts/entities';

export type DropCall = <M extends 'drop.read' | 'drop.place'>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

/** Fichier déposé, ses octets gardés dès le dépôt : une messagerie retire le sien peu après. */
export interface Dropped {
  name: string;
  bytes: Uint8Array<ArrayBuffer> | null;
  read: DroppedFile | null;
  /** Pourquoi rien n'en sera fait. */
  problem: string | null;
}

/** Ce qui peut entrer : le fichier (`piece` absent) ou une pièce d'un courriel. */
export interface Part {
  key: string;
  file: number;
  piece?: number;
  fileName: string;
  size: number;
  refusal: string | null;
  inline: boolean;
}

export const DROP_FOLDER = 'C’est un dossier : ouvrez-le et déposez les fichiers qu’il contient.';
export const DROP_UNREADABLE = 'Ce fichier n’a pas pu être lu. Enregistrez-le dans un dossier de l’ordinateur, puis déposez-le de nouveau.';
export const DROP_NOTHING = 'Rien n’a été reçu. Enregistrez d’abord le courriel ou le fichier dans un dossier de l’ordinateur, puis déposez-le ici.';
export const dropTooMany = (n: number): string => `${n} fichiers déposés : ${DROPPED_FILES_MAX} au plus à la fois. Les suivants n’ont pas été pris.`;
/** Mémoire : octets gardés pour un même dépôt. */
export const DROP_TOTAL_MAX_BYTES = 200 * 1024 * 1024;
export const DROP_TOTAL_REFUSAL = `Ce dépôt dépasse ${DROP_TOTAL_MAX_BYTES / 1024 / 1024} Mo en tout : déposez ce fichier à part.`;

/** Lit ce qui est déposé, sans rien écrire. Les octets sont tous demandés avant la première attente. */
export async function readDrop(files: readonly { name: string; size: number; folder: boolean; arrayBuffer(): Promise<ArrayBuffer> }[], call: DropCall): Promise<Dropped[]> {
  let total = 0;
  const taken = files.slice(0, DROPPED_FILES_MAX).map((f) => {
    if (f.folder) return { name: f.name, problem: DROP_FOLDER, bytes: null };
    if (f.size > DROPPED_FILE_MAX_BYTES) return { name: f.name, problem: DROPPED_TOO_BIG, bytes: null };
    if (total + f.size > DROP_TOTAL_MAX_BYTES) return { name: f.name, problem: DROP_TOTAL_REFUSAL, bytes: null };
    total += f.size;
    return { name: f.name, problem: null, bytes: f.arrayBuffer().then((b) => new Uint8Array(b), () => null) };
  });
  const out: Dropped[] = [];
  for (const { name, problem, bytes: reading } of taken) {
    const bytes = await reading;
    if (!bytes) {
      out.push({ name, bytes: null, read: null, problem: problem ?? DROP_UNREADABLE });
      continue;
    }
    try {
      const read = await call('drop.read', { name: name || 'fichier', bytes });
      out.push({ name: read.fileName, bytes: read.refusal ? null : bytes, read, problem: read.refusal });
    } catch (e) {
      out.push({ name, bytes: null, read: null, problem: e instanceof Error ? e.message : DROP_UNREADABLE });
    }
  }
  return out;
}

export function partsOf(files: readonly Dropped[]): Part[] {
  return files.flatMap((f, file) => {
    if (!f.read || !f.bytes) return [];
    const whole: Part = { key: `${file}`, file, fileName: f.read.fileName, size: f.read.size, refusal: null, inline: false };
    return [whole, ...(f.read.mail?.pieces ?? []).map((p) => ({ key: `${file}:${p.index}`, file, piece: p.index, fileName: p.fileName, size: p.size, refusal: p.refusal, inline: p.inline }))];
  });
}

/** Choisi d'avance : tout, sauf ce qui est refusé et les images du texte (logos de signature). */
export const chosenFirst = (parts: readonly Part[]): string[] => parts.filter((p) => !p.refusal && !p.inline).map((p) => p.key);

const stem = (name: string): string => name.replace(/(.)\.[^.]+$/, '$1');
/** Titre proposé : l'objet du courriel, sinon le nom du fichier. */
export function titleOf(file: DroppedFile | null | undefined): string {
  if (!file) return '';
  return (file.mail?.subject || receivedTitle(stem(file.fileName))).slice(0, 500);
}

/** Plusieurs longs courriels ensemble : la description reste sous la borne d'un texte long. */
export const DROP_DESCRIPTION_MAX = LONGTEXT_MAX;
export const TEXT_CUT = '[Texte coupé ici : le courriel entier est plus long.]';
/** Texte du courriel pour une description, dont les marques de lien sont défaites : une adresse écrite par un inconnu reste lisible, jamais cachée sous un autre texte. */
export function mailDescription(mail: DroppedMail, sent: string | null): string {
  const head = [`Courriel de ${mail.from || 'expéditeur inconnu'}${sent ? `, envoyé le ${sent}` : ''}`, ...(mail.subject ? [`Objet : ${mail.subject}`] : [])];
  return [...head, '', mail.text, ...(mail.cut ? ['', TEXT_CUT] : [])].join('\n').replace(/\](?=\()/g, '] ').trim();
}

/* ------------------------------------------------------------------------------------------------ Tâche */

/** Types d'action que la personne peut créer ici ; celui qui ne demande qu'un titre en tête. `source` : fiche ou réunion à relier. */
export function taskTypes(def: MethodDefinition, project: { teamRights?: ProjectTeamRights | undefined }, sourceTypeKey?: string): ObjectTypeDef[] {
  const first = quickType(def)?.key;
  return def.objectTypes
    .filter((t) => t.traits.includes('action') && hasItemRight(project, def, t.key) && (sourceTypeKey === undefined || canLinkTypes(project, def, t.key, sourceTypeKey)))
    .sort((a, b) => Number(b.key === first) - Number(a.key === first));
}

/** Champs demandés : responsable, échéance, puis ce que la méthode rend obligatoire. */
export function taskFieldKeys(def: MethodDefinition, type: ObjectTypeDef): string[] {
  const required = missingRequired(type.fields, initialFieldValues(type.fields, {}).values).map((i) => (i.path ?? '').replace(/^fields\./, ''));
  const lead = [type.roles?.assignee, dueKey(def, type.key)].filter((k): k is string => !!k);
  return [...new Set([...lead, ...required])].filter((k) => k !== type.roles?.description && type.fields.some((f: FieldDef) => f.key === k && !f.formula));
}

/* ------------------------------------------------------------------------------------------------ Envoi */

export type PlaceInto = ApiParams<'drop.place'>['into'];
export interface Failure {
  part: Part;
  why: string;
}

/** Fait entrer chaque partie choisie ; une partie refusée n'arrête pas les autres. `done` garde ce qui est entré : un nouvel essai ne le refait pas. */
export async function placeParts(files: readonly Dropped[], parts: readonly Part[], into: (part: Part) => PlaceInto, done: Map<string, string | null>, call: DropCall, why: (e: unknown) => string, onPlaced: (placed: ApiResult<'drop.place'>) => void = () => undefined): Promise<Failure[]> {
  const failed: Failure[] = [];
  for (const part of parts) {
    if (done.has(part.key)) continue;
    const bytes = files[part.file]?.bytes;
    if (!bytes) continue;
    try {
      const placed = await call('drop.place', { name: files[part.file]!.name, bytes, ...(part.piece === undefined ? {} : { piece: part.piece }), into: into(part) });
      done.set(part.key, placed.document?.id ?? null);
      onPlaced(placed);
    } catch (e) {
      failed.push({ part, why: why(e) });
    }
  }
  return failed;
}
