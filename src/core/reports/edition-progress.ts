/**
 * Éditions diffusées et avancement (MANDAT-AUTONOMIE, tranche l3-5 ; D-288, D-291 Q26 : « Si c'est un document prévu par la
 * méthodologie il compte sinon il compte pas ») — règle unique, noyau pur.
 *
 * Une édition diffusée d'un point (version rangée par « Diffuser… », annexe du point, tranche l3-4b) ne compte dans l'encart
 * « Avancement », les indicateurs de comité, l'export du tableau de bord et les valeurs figées des points suivants que si son
 * élément **porte un document attendu** par la méthode du projet : `item.methodElement` est un document attendu de la méthode, du même
 * type (critère `isCarrier` de `domain/obligations.ts`, lu par `deliverableStatuses(...).carrierIds`, sans seconde copie). Sinon elle
 * est retirée du compte. Aucune autre règle d'avancement ne change : le reste du tableau de bord lit tous les éléments.
 */
import type { ProgressReportSummary } from '../contracts/api/reports';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { interpretMethod } from '../domain/method-reader';
import { deliverableStatuses, type DeliverableObligation } from '../domain/obligations';
import { plural } from '../domain/text';

/**
 * Documents des éditions de tous les points d'un projet (`report.list`, champ `editionDocumentIds`, déjà réduit par le serveur aux
 * documents que le lecteur lit), sans doublon.
 */
export function editionIdsOf(reports: readonly Pick<ProgressReportSummary, 'editionDocumentIds'>[]): Set<string> {
  return new Set(reports.flatMap((r) => r.editionDocumentIds ?? []));
}

/**
 * Éléments à retirer de l'avancement : parmi les documents d'éditions `ids` qui sont des éléments vivants de `items`, ceux qui ne
 * portent aucun document attendu par la méthode du projet (un porteur supprimé n'en est plus un). Ensemble vide : rien n'est retiré.
 */
export function editionsOutOfProgress(def: MethodDefinition, items: readonly Item[], ids: Iterable<string>): Set<string> {
  // Relance 1 (B1) : seuls les éléments **vivants** de `items` sont retenus — une édition dont le document a été supprimé (l'annexe la
  // garde, en ajout seul) n'est plus dans aucun compte, ni dite par la phrase de l'écran.
  const live = new Set(items.filter((i) => !i.deletedAt).map((i) => i.id));
  const wanted = new Set([...ids].filter((id) => live.has(id)));
  if (wanted.size === 0) return new Set();
  const carriers = expectedDocumentCarriers(def, items);
  return new Set([...wanted].filter((id) => !carriers.has(id)));
}

/**
 * Porteurs d'un document attendu (tranche l3-5b, D-291 Q26) : éléments vivants de `items` dont `methodElement` est un document attendu
 * de la méthode, du même type (critère `isCarrier`, lu par `deliverableStatuses(...).carrierIds`). Rend, pour chacun, le libellé du
 * document attendu. Règle unique : celle d'`editionsOutOfProgress` (une édition rangée dans un porteur compte) et celle des porteurs
 * proposés par « Diffuser… » (`diffuse-steps.ts`).
 */
export function expectedDocumentCarriers(def: MethodDefinition, items: readonly Item[]): Map<string, string> {
  // Tous les documents attendus de la méthode, qu'ils s'appliquent d'office ou seulement par une règle du projet (relecture, constat 4) :
  // « prévu par la méthode » ne dépend pas de l'obligation effective. Le point de contrôle ne sert pas au critère de porteur.
  const model = interpretMethod(def);
  const all: DeliverableObligation[] = model.deliverables.map((d) => ({ deliverable: d, required: false, checkpoint: { kind: 'closure', phaseKey: null, pointId: null }, categoryLabel: null }));
  const out = new Map<string, string>();
  for (const s of deliverableStatuses(model, items, undefined, all)) for (const id of s.carrierIds) if (!out.has(id)) out.set(id, s.obligation.deliverable.label);
  return out;
}

/** Phrase sous « Avancement » (écran) : éditions diffusées retirées du compte. */
export function editionsExcludedText(n: number): string {
  return `${plural(n, 'édition diffusée d’un point n’est pas comptée : ce n’est pas un document prévu par la méthode', 'éditions diffusées des points ne sont pas comptées : ce ne sont pas des documents prévus par la méthode')}.`;
}

/** Lecture des éditions des points en échec : rien n'est retiré, et l'écran le dit (choix de la session, à confirmer). */
export const EDITIONS_UNREAD_TEXT =
  'Les éditions diffusées des points n’ont pas pu être lues : si un point a été diffusé, son édition est comptée ici dans l’avancement.';
