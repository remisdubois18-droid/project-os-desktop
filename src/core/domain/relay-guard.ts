/**
 * Garde d'un projet donné (F3B, UC-42 partiel ; D-87 (2)) : noyau pur. Décide si une écriture dans un projet demande la
 * confirmation de la personne, d'après **la seule ligne de relais de ce poste** (jamais une date ni une horloge de l'autre
 * poste). Le noyau n'importe aucun module ; le service (`projectfile/lent-guard.ts`) l'appelle.
 */
import { localDay } from './dates';
import type { RelayClosedReason, RelayKind, RelayRole, RelayState } from '../contracts/project-relay';
import { displayText } from './project-file';
import { relayDue } from './project-relay';

/** Ce que le garde lit d'une ligne de relais de ce poste. */
export interface LentLine {
  role: RelayRole;
  kind: RelayKind;
  state: RelayState;
  counterpartName: string | null;
  until: string | null;
  openedAt: string;
}

export type LentVerdict =
  | { kind: 'none' }
  | { kind: 'ask'; relayKind: 'lend' | 'transfer'; counterpartName: string; since: string; until: string | null; overdueDays: number };

/** Durée de l'accord donné par la confirmation, pour un projet (D-91, précision du 2026-11-01) : une « modification » est un geste. */
export const LENT_WINDOW_MINUTES = 2;

const NO_NAME = 'une autre personne';

/** `none` : aucune ligne ouverte, ou ligne de celui qui tient le projet, ou ligne fermée ; sinon `ask` (prêt ou don définitif). */
export function lentVerdict(line: LentLine | null, today: string): LentVerdict {
  if (!line || line.state !== 'open' || line.role !== 'gave') return { kind: 'none' };
  const name = line.counterpartName === null ? '' : displayText(line.counterpartName);
  const due = line.kind === 'lend' ? relayDue(line.until, today) : { state: 'none' as const, days: 0 };
  return {
    kind: 'ask',
    relayKind: line.kind === 'lend' ? 'lend' : 'transfer',
    counterpartName: name === '' ? NO_NAME : name,
    since: localDay(line.openedAt),
    until: line.kind === 'lend' ? line.until : null,
    overdueDays: due.state === 'overdue' ? due.days : 0,
  };
}

/* ------------------------------------------------------------------ Copie rendue (F3D, D-132 (4)) ----------------- */

/** Ce que le verdict de lecture seule lit de **la ligne la plus récente** d'un projet sur ce poste (ouverte d'abord, puis `opened_at DESC`). */
export interface HandedBackLine {
  role: RelayRole;
  kind: RelayKind;
  state: RelayState;
  closedReason: RelayClosedReason | null;
  counterpartName: string | null;
  closedAt: string | null;
  /** Le fichier de retour a-t-il été écrit (`file_name` posé) ? Une copie rendue sans fichier reste en lecture seule (C7). */
  fileWritten: boolean;
}

export type HandedBackVerdict = { kind: 'none' } | { kind: 'readOnly'; counterpartName: string; handedBackAt: string; fileWritten: boolean };

/**
 * Lecture seule : la ligne la plus récente est un prêt **tenu** (`holds` + `lend`), fermé par « Rendre le projet »
 * (`handed_back`). Tout autre état (don définitif, reprise de la main, remplacé, donné à son tour, ligne ouverte) : `none`.
 * Que le fichier de retour soit écrit ou non ne change rien (C1, C7).
 */
export function handedBackVerdict(latest: HandedBackLine | null): HandedBackVerdict {
  if (!latest || latest.state !== 'closed' || latest.role !== 'holds' || latest.kind !== 'lend' || latest.closedReason !== 'handed_back') return { kind: 'none' };
  const name = latest.counterpartName === null ? '' : displayText(latest.counterpartName);
  return { kind: 'readOnly', counterpartName: name === '' ? NO_NAME : name, handedBackAt: latest.closedAt ?? '', fileWritten: latest.fileWritten };
}
