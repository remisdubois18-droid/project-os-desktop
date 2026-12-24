/**
 * Validation d'un document qui valide son livrable (audit du 16/12/2026, FUN-N15, D-366) : crochet `afterItemTransition` du module
 * Documents. Règle pure : `core/documents/deliverable-item.ts` (`deliverablesValidatedBy`). Chaque livrable passe par la transition du
 * noyau (contrôles du cycle, historique, droits) dans une sous-transaction : un refus laisse ce livrable tel quel, sans annuler la
 * validation du document ni celle des autres livrables.
 */
import type { Item } from '../../../core/contracts/entities';
import { deliverablesValidatedBy, DELIVERABLE_LINK_KIND, validatedByComment } from '../../../core/documents/deliverable-item';
import { findType, stateCategory, typesWithTrait } from '../../../core/domain/method-model';
import type { WorkspaceSession } from '../../workspace/session';

export function validateLinkedDeliverables(session: WorkspaceSession, document: Item, from: string | null): void {
  const project = session.projects.get(document.projectId);
  const def = session.projects.methodOf(project);
  if (!findType(def, document.typeKey)?.traits.includes('document') || typesWithTrait(def, 'deliverable').length === 0) return;
  // Seulement l'entrée dans « terminé » : passer d'un état terminé à un autre ne revalide pas un livrable qu'une personne a rouvert.
  if (stateCategory(def, document.typeKey, from) === 'done' || stateCategory(def, document.typeKey, document.state) !== 'done') return;
  const links = session.links.list({ projectId: project.id, kind: DELIVERABLE_LINK_KIND });
  // Un livrable abîmé reste à valider par la personne : le document, lui, n'y est pour rien.
  const items = session.items.listReadable({ projectId: project.id });
  const comment = validatedByComment(def, document);
  for (const { item, to } of deliverablesValidatedBy(def, document, items, links)) {
    try {
      session.tx(() => session.items.transition({ id: item.id, rev: item.rev, to, comment }));
    } catch {
      // Transition refusée par le cycle du livrable (condition, champ obligatoire, projet en lecture seule) : la personne le validera
      // elle-même. Limite : cet appel interne ne repasse pas par les gardes d'appel de l'API (comme le crochet des réunions).
    }
  }
}
