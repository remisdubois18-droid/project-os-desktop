/**
 * Opérations d'un espace d'équipe et leur ordre (UC-42, ADR-K3 ; chantier K, mission 2). **Conception** : la capture et
 * l'application réelles ne sont pas dans cette mission (hors mission : réplication). Ce fichier fixe la forme d'une
 * opération et l'ordre total déterministe dans lequel l'autorité et chaque poste les appliquent.
 */
import type { Change } from '../contracts/entities';
import { compareHlc, parseHlc } from './hlc';

export interface SyncOperation {
  /** Identifiant unique de l'opération (UUID v7), clé d'idempotence d'un renvoi. */
  id: string;
  /** Horodatage logique hybride, forme texte (`formatHlc`). */
  hlc: string;
  /** Entité visée (identité stable du noyau). */
  entity: { kind: string; id: string };
  /** Révision de base connue du poste émetteur (détection des conflits, C4). */
  baseRev: number | null;
  changes: Change[];
  /** Compte auteur (ADR-K1) ; le poste n'est jamais identifié ici (EC-46). */
  accountId: string;
}

export interface OrderResult {
  ordered: SyncOperation[];
  /** Opérations reçues plusieurs fois (même identifiant) : une seule est gardée, les autres sont signalées. */
  duplicates: string[];
  /** Opérations dont l'horodatage est illisible : écartées, jamais appliquées en silence. */
  rejected: { id: string; reason: string }[];
}

/**
 * Ordre total des opérations : horodatage (temps, compteur, nœud), puis identifiant. Les doublons d'identifiant sont
 * gardés une fois (le premier rencontré ; un doublon au contenu différent est signalé comme tel).
 */
export function orderOperations(ops: readonly SyncOperation[]): OrderResult {
  const seen = new Map<string, SyncOperation>();
  const duplicates: string[] = [];
  const rejected: { id: string; reason: string }[] = [];
  const parsed: { op: SyncOperation; key: ReturnType<typeof parseHlc> }[] = [];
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
