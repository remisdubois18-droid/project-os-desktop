/**
 * Livrables du projet rappelés dans « Documents » (audit du 18/12/2026, TRV-10 ; suite de FUN-N15, D-366). Un livrable (cahier des
 * charges, note de cadrage…) est un élément de la méthode, rangé dans Tâches › Livrables ; la personne le cherche pourtant d'abord
 * ici. La liste le montre, avec un lien vers sa fiche : lecture seule, rien n'est créé ni relié.
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { ProjectContext } from '../types';

/** Éléments « Livrable » (trait `deliverable`) du projet, dans l'ordre de leurs références. */
export function projectDeliverables(ctx: Pick<ProjectContext, 'items' | 'method'>) {
  const keys = new Set(typesWithTrait(ctx.method.definition, 'deliverable').map((t) => t.key));
  return ctx.items.filter((i) => keys.has(i.typeKey) && !i.deletedAt).sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
}

/** Vue de liste de la méthode qui montre les livrables (« Livrables » des méthodes fournies), s'il y en a une. */
export function deliverablesView(ctx: Pick<ProjectContext, 'method'>) {
  const keys = new Set(typesWithTrait(ctx.method.definition, 'deliverable').map((t) => t.key));
  return ctx.method.definition.views.find((v) => v.kind === 'list' && !!v.typeKeys?.length && v.typeKeys.every((k) => keys.has(k)));
}

export function ProjectDeliverables({ ctx }: { ctx: Pick<ProjectContext, 'items' | 'method' | 'openItem' | 'showView'> }) {
  const items = projectDeliverables(ctx);
  if (items.length === 0) return null;
  const view = deliverablesView(ctx);
  return (
    <section className="documents-deliverables" aria-labelledby="documents-deliverables-title" data-testid="documents-deliverables">
      <h3 id="documents-deliverables-title" className="small">
        Livrables du projet ({items.length})
      </h3>
      <p className="muted small">Ce sont des éléments du projet, suivis à part des fichiers. Ouvrez-en un pour voir sa fiche et le document qui lui est relié.</p>
      <ul className="documents-deliverables-list">
        {items.map((i) => (
          <li key={i.id}>
            <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)} aria-label={`${i.ref} ${i.title} — ouvrir la fiche`}>
              <span className="ref">{i.ref}</span> {i.title}
            </button>
          </li>
        ))}
      </ul>
      {view && (
        <button type="button" className="link-button small" onClick={() => ctx.showView(view.key)}>
          Voir la liste « {view.label} »
        </button>
      )}
    </section>
  );
}
