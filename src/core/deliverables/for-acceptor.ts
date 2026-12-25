/** Livrables remis qu'une personne doit valider, pour « Mon travail » (D-574). À part de `to-accept.ts`, que lisent les rappels. */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { cockpitEntry, type CockpitEntry } from '../domain/cockpit';
import { submittedDeliverables } from './to-accept';

/** Livrables remis que la personne doit valider, sous l'une des écritures de son nom, par échéance puis référence. */
export function deliverablesToAccept(def: MethodDefinition, items: readonly Item[], names: readonly string[]): CockpitEntry[] {
  return submittedDeliverables(def, items)
    .filter((x) => x.acceptor !== null && names.includes(x.acceptor))
    .map((x) => cockpitEntry(def, x.item, x.due))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
}
