/** Comptes proposés à l'Administrateur : lus par `callIfAllowed` (droit lu sans trace, jamais un appel pour voir : aucun refus inscrit, D-121). */
import { callIfAllowed } from '../../components/permissions';
import type { AccountChoice } from './people-targets';

export async function loadAccountChoices(): Promise<AccountChoice[]> {
  const list = await callIfAllowed('access.accounts', {});
  return (list ?? []).map((a) => ({ id: a.id, name: a.name, active: a.active }));
}
