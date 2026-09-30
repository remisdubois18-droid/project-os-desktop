/**
 * Opérations d'un espace d'équipe et leur ordre (UC-42, ADR-K3 ; chantier K, missions 2 et 3). Ce fichier fixe la forme
 * d'une opération échangée et l'ordre total déterministe (horodatage logique hybride, puis identifiant).
 */
import type { CapturedCall } from '../contracts/capture';
import { compareHlc, parseHlc } from './hlc';

/**
 * Opération échangée entre un poste et le point (mission 3 ; A3-K-3) : **dérivée du type unique** `CapturedCall` du
 * contrat de capture (appel d'API de premier niveau validé), avec l'horodatage logique hybride posé par le module
 * `sync` (nœud de ce poste, lu dans le coffre) et ce nœud. Plus de forme « entité et changements ».
 */
export interface SyncOperation extends Omit<CapturedCall, 'hlc'> {
  /** Horodatage logique hybride, forme texte (`formatHlc`). */
  hlc: string;
  /** Nœud du poste émetteur (attribué par le point à l'inscription). */
  node: string;
  /** Changements faits par l'auteur (clé, avant, après), lus dans son historique (C4, ADR-K9). */
  changes?: FieldChange[] | undefined;
  /** Base causale : dernier numéro d'ordre du point connu à l'écriture (C4). */
  baseSeq?: number | undefined;
}

/** Changement d'une clé (`title`, `phase`, `state`, `fields.<clé>`) lu dans l'historique de l'auteur. */
export interface FieldChange {
  key: string;
  before: unknown;
  after: unknown;
}

export interface OrderResult<T extends { id: string; hlc: string } = SyncOperation> {
  ordered: T[];
  /** Opérations reçues plusieurs fois (même identifiant) : une seule est gardée, les autres sont signalées. */
  duplicates: string[];
  /** Opérations dont l'horodatage est illisible : écartées, jamais appliquées en silence. */
  rejected: { id: string; reason: string }[];
}

/**
 * Ordre total des opérations : horodatage (temps, compteur, nœud), puis identifiant. Les doublons d'identifiant sont
 * gardés une fois (le premier rencontré ; un doublon au contenu différent est signalé comme tel).
 */
export function orderOperations<T extends { id: string; hlc: string }>(ops: readonly T[]): OrderResult<T> {
  const seen = new Map<string, T>();
  const duplicates: string[] = [];
  const rejected: { id: string; reason: string }[] = [];
  const parsed: { op: T; key: ReturnType<typeof parseHlc> }[] = [];
  for (const op of ops) {
    const prev = seen.get(op.id);
    if (prev) {
      duplicates.push(JSON.stringify(prev) === JSON.stringify(op) ? op.id : `${op.id} (contenu différent)`);
      continue;
    }
    let key: ReturnType<typeof parseHlc>;
    try {
      key = parseHlc(op.hlc);
    } catch (e) {
      rejected.push({ id: op.id, reason: (e as Error).message });
      continue;
    }
    seen.set(op.id, op);
    parsed.push({ op, key });
  }
  parsed.sort((a, b) => compareHlc(a.key, b.key) || (a.op.id < b.op.id ? -1 : a.op.id > b.op.id ? 1 : 0));
  return { ordered: parsed.map((p) => p.op), duplicates, rejected };
}
