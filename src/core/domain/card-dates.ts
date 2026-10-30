/**
 * « Échéance dépassée » d'une carte sans étapes (TL1, UC-16) : une indication du tableau, calculée à l'affichage, jamais
 * enregistrée ni lue par un calcul du projet (D-66). Un type à étapes n'est jamais concerné : son retard est celui du
 * tableau de bord (`computeCockpit`). Fonction pure : « aujourd'hui » est un paramètre.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { isIsoDate } from './dates';
import { findType, roleDate } from './method-model';

/**
 * Identifiants des cartes sans étapes dont l'échéance (`due`, sinon `date`) est strictement avant `today`, hors cartes
 * supprimées, cochées « Terminé » et déjà en retard pour le tableau de bord (`alreadyLate` : aucune double marque).
 * Marque « Terminé » non lisible ou pas encore chargée (`doneReadable` faux) : ensemble vide, pour ne jamais signaler une
 * carte que le propriétaire a cochée.
 */
export function cardDatePassedIds(
  def: MethodDefinition,
  items: readonly Item[],
  today: string,
  doneIds: ReadonlySet<string>,
  doneReadable: boolean,
  alreadyLate: ReadonlySet<string>,
): ReadonlySet<string> {
  const out = new Set<string>();
  if (!doneReadable || !isIsoDate(today)) return out;
  for (const i of items) {
    if (i.deletedAt || doneIds.has(i.id) || alreadyLate.has(i.id)) continue;
    const type = findType(def, i.typeKey);
    if (!type || type.workflow) continue;
    const date = roleDate(type, i.fields, 'due', 'date');
    if (date !== null && date < today) out.add(i.id);
  }
  return out;
}
