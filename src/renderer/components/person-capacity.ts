/**
 * Capacité d'une personne (D-328, audit US-012) : **une seule** par personne, par unité de charge et par période, enregistrée sur sa fiche
 * (`resources.setCapacity`) et lue telle quelle par l'onglet « Charge » de chaque projet, la charge du portefeuille et la liste des
 * personnes. Les écrans de charge désignent une personne par le nom de sa fiche (D-319) : `save` retrouve la fiche par son nom (ou une
 * de ses autres écritures) ; un nom qui n'a pas encore de fiche l'inscrit d'abord, comme « Ajouter une personne… » d'un champ « personne ».
 */
import { useState } from 'react';
import type { WorkloadPeriodKind } from '../../core/contracts/api/finance';
import type { PeopleState } from '../../core/contracts/api/people';
import type { ChangeNotice } from '../../core/contracts/entities';
import { sameName } from '../../core/domain/workcal-resolve';
import { call, toApiError, withBatch, type ApiError, type CallFn } from '../api/client';
import { useToast } from './toast';
import { notifyPeopleChanged } from './people-context';

/** Une écriture qui change une capacité, une fiche ou la liste : les écrans de charge relisent. */
export const capacityChanged = (n: readonly ChangeNotice[]): boolean => n.some((x) => x.entityKind === 'resource_capacity');

export const periodWordOf = (period: WorkloadPeriodKind): string => (period === 'week' ? 'semaine' : 'mois');

/** Fiche qui porte ce nom (nom exact, sinon une autre écriture confirmée) ; `null` : aucune. */
export function personIdNamed(state: PeopleState, name: string): string | null {
  return state.people.find((p) => sameName(p.name, name))?.id ?? state.people.find((p) => p.aliases.some((a) => sameName(a.name, name)))?.id ?? null;
}

/** Fiche de ce nom, inscrite si elle n'existe pas encore (`c` : appel d'un lot, D-395 ; l'appelant prévient alors de l'ajout). */
export async function personIdFor(name: string, c: CallFn = call): Promise<{ id: string; added: boolean }> {
  const known = personIdNamed(await c('people.list', undefined), name);
  if (known !== null) return { id: known, added: false };
  const state = await c('people.add', { name: name.trim() });
  const added = personIdNamed(state, name);
  if (added === null) throw new Error(`« ${name.trim()} » n’a pas pu être ajoutée à la liste des personnes.`);
  return { id: added, added: true };
}

/** Enregistre (ou retire avec `null`) la capacité d'une personne désignée par son nom ou par sa fiche. */
export function useSavePersonCapacity() {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (person: { name: string; id?: string | null }, unit: string, period: WorkloadPeriodKind, capacity: number | null): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      if (person.id) await call('resources.setCapacity', { personId: person.id, unit, period, capacity });
      else {
        // DATA-N10 (D-395) : nouvelle fiche et sa capacité dans un seul lot (D-314) : un arrêt entre les deux ne laisse plus une
        // personne inscrite sans la capacité saisie.
        const { added } = await withBatch(async (inBatch) => {
          const found = await personIdFor(person.name, inBatch);
          await inBatch('resources.setCapacity', { personId: found.id, unit, period, capacity });
          return found;
        });
        if (added) notifyPeopleChanged();
      }
      const name = person.name.trim();
      toast.success(capacity === null ? `Capacité de ${name} retirée` : `Capacité de ${name} enregistrée : elle vaut pour tous les projets`);
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { save, error, busy };
}
