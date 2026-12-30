/** Qui tient l'annuaire des fournisseurs dans une équipe (D-1207), et ce que les autres y ont changé. Noyau pur. */
import { historySteps, textOf, type HistoryRow, type HistoryStep, type TeamWrite } from '../team/history';
import { SUPPLIER_DETAIL_LABELS, supplierKey } from './index';

/** Inscrit par le module `team`. */
export const SUPPLIERS_RIGHT_SERVICE = 'team.suppliers';
export interface SuppliersRight {
  /** La personne d'ici peut écrire dans l'annuaire. */
  mayWrite: boolean;
  /** Elle suit des achats : un changement fait par un autre lui est dit. */
  follows: boolean;
  /** Administrateurs qui peuvent lui donner ce droit. */
  admins: string[];
}
/** `null` : pas d'équipe, chacun tient le sien. */
export type SuppliersRightOf = () => SuppliersRight | null;

/** Changement d'une fiche par quelqu'un d'autre, que la personne d'ici n'a pas encore vu. */
export interface SupplierChange {
  id: string;
  name: string;
  /** Ce qui a changé, sans le recopier : « Téléphone, Courriel ». */
  what: string[];
  by: string[];
  at: string;
  /** L'heure de cet envoi précède ce que son ordinateur avait déjà reçu. */
  late: boolean;
}

const WORDS: Readonly<Record<string, string>> = { name: 'Nom', other_names: 'Autres écritures', ...SUPPLIER_DETAIL_LABELS };

/** Tout ce par quoi un achat retrouve cette fiche : son nom et ses autres écritures. */
function keysOf(row: HistoryRow | null): string[] {
  let others: unknown = [];
  try {
    others = JSON.parse(textOf(row, 'other_names') || '[]');
  } catch {
    /* trop longues pour être dans l'envoi : le nom suffit */
  }
  return [textOf(row, 'name'), ...(Array.isArray(others) ? others.filter((o): o is string => typeof o === 'string') : [])].map(supplierKey).filter((k) => k !== '');
}

/**
 * Fiches changées par les autres depuis `seen` (dernier lot vu de chaque ordinateur). Une fiche neuve qui reprend un nom déjà connu compte aussi : ses
 * coordonnées remplacent celles d'avant. La plus récente d'abord.
 */
export function supplierChanges(writes: readonly TeamWrite[], isSeen: (w: TeamWrite) => boolean): SupplierChange[] {
  const known = new Set<string>();
  const found = new Map<string, SupplierChange>();
  const gone = new Set<string>();
  const note = ({ write: w, after }: HistoryStep, what: readonly string[]): void => {
    if (w.mine || isSeen(w) || what.length === 0) return;
    const before = found.get(w.id);
    found.delete(w.id);
    found.set(w.id, { id: w.id, name: textOf(after, 'name'), what: [...new Set([...(before?.what ?? []), ...what])], by: [...new Set([...(before?.by ?? []), w.by])], at: w.at, late: w.late || (before?.late ?? false) });
  };
  for (const step of historySteps(writes)) {
    const keys = keysOf(step.after ?? step.before);
    if (step.after === null) gone.add(step.write.id);
    else if (step.before === null) {
      gone.delete(step.write.id);
      if (keys.some((k) => known.has(k))) note(step, ['Fiche refaite']);
    } else note(step, Object.entries(WORDS).flatMap(([column, word]) => (step.changed.has(column) ? [word] : [])));
    for (const k of keys) known.add(k);
  }
  return [...found.values()].filter((c) => !gone.has(c.id)).reverse();
}
