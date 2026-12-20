/**
 * Encart « Documents à examiner » du tableau de bord (D-Q7) : documents terminés (validés) dont une version plus
 * récente attend examen, et copies de travail modifiées hors application. Signal seulement : aucun statut changé.
 */
import { documentReviewSignal } from '../../../core/documents/columns';
import { useQuery } from '../../api/hooks';
import { call } from '../../api/client';
import { DashboardCard, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { concernsDocuments } from './common';

const MAX = 5;

export function DocumentsCockpitCard({ ctx }: { ctx: ProjectContext }) {
  // Sans le droit de lire les documents, aucun appel n'est fait (donc aucun refus inscrit au Journal) : la carte le dit.
  const docs = useQuery(() => call('documents.list', { projectId: ctx.project.id }), [ctx.project.id], concernsDocuments(ctx.project.id));
  if (docs.data === null) {
    return (
      <DashboardCard title="Documents à examiner" testId="documents">
        <p className="muted small">Vous n’avez pas accès aux documents de ce projet.</p>
      </DashboardCard>
    );
  }
  if (!docs.data) {
    return (
      <DashboardCard title="Documents à examiner" testId="documents">
        {docs.error ? <ErrorBanner error={docs.error} /> : <Spinner />}
      </DashboardCard>
    );
  }
  const toReview = docs.data.flatMap((d) => {
    const signal = documentReviewSignal(d);
    return signal ? [{ ...d, signal }] : [];
  });
  return (
    // D2 (PIL-02) : aucun document à examiner : encart masqué, nommé dans « Rien à signaler ».
    <DashboardCard title="Documents à examiner" count={toReview.length} tone={toReview.length > 0 ? 'warning' : undefined} testId="documents" empty={toReview.length === 0}>
      {toReview.length === 0 ? (
        <p className="muted small">Aucun document à examiner.</p>
      ) : (
        <ul className="cockpit-list">
          {toReview.slice(0, MAX).map((d) => (
            <li key={d.item.id} className="cockpit-entry" data-item-ref={d.item.ref}>
              <button type="button" className="link-button" onClick={() => ctx.openItem(d.item.id)}>
                <span className="ref">{d.item.ref}</span> {d.item.title}
              </button>
              <span className="small muted">{d.signal.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
