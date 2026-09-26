/** Historique du projet : qui a changé quoi, quand (socle UC-37). */
import type { FieldValue, HistoryEvent } from '../../../core/contracts/entities';
import { displayValue } from '../../../core/domain/fields';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, formatDateTime } from '../../components/ui';
import type { ProjectContext } from '../types';

const ACTIONS: Record<string, string> = {
  created: 'création',
  updated: 'modification',
  transitioned: 'changement de statut',
  deleted: 'suppression',
  restored: 'restauration',
  accepted: 'proposition acceptée',
  rejected: 'proposition rejetée',
};

export function ProjectHistory({ ctx }: { ctx: ProjectContext }) {
  const history = useQuery(() => call('history.list', { projectId: ctx.project.id, limit: 300 }), [ctx.project.id]);
  const def = ctx.method.definition;
  const byId = new Map(ctx.items.map((i) => [i.id, i]));

  const describe = (ev: HistoryEvent): { subject: string; detail: string } => {
    if (ev.entityKind === 'project') {
      return { subject: 'Projet', detail: ev.action === 'created' ? 'Création du projet' : ev.changes.map((c) => c.field).join(', ') };
    }
    const data = (ev.data ?? {}) as { ref?: string; title?: string; comment?: string };
    const item = byId.get(ev.entityId);
    const type = item ? findType(def, item.typeKey) : undefined;
    const subject = `${item?.ref ?? data.ref ?? ev.entityKind}${item ? ` « ${item.title} »` : data.title ? ` « ${data.title} »` : ''}`;
    if (ev.action === 'transitioned' && item) {
      const wf = findWorkflow(def, item.typeKey);
      const c = ev.changes[0];
      return {
        subject,
        detail: `${findState(wf, String(c?.before))?.label ?? c?.before} → ${findState(wf, String(c?.after))?.label ?? c?.after}${data.comment ? ` — « ${data.comment} »` : ''}`,
      };
    }
    if (ev.action === 'updated') {
      return {
        subject,
        detail: ev.changes
          .map((c) => {
            const f = type?.fields.find((x) => `fields.${x.key}` === c.field);
            const label = c.field === 'title' ? 'Titre' : f?.label ?? c.field;
            const show = (v: unknown) => (v === null || v === undefined ? '(vide)' : displayValue(f, v as FieldValue) || String(v));
            return `${label} : ${show(c.before)} → ${show(c.after)}`;
          })
          .join(' ; '),
      };
    }
    return { subject, detail: ACTIONS[ev.action] ?? ev.action };
  };

  return (
    <div className="project-history">
      <ErrorBanner error={history.error} />
      {history.data && history.data.length === 0 && <EmptyState title="Aucun événement" />}
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Auteur</th>
            <th scope="col">Élément</th>
            <th scope="col">Action</th>
            <th scope="col">Détail</th>
          </tr>
        </thead>
        <tbody>
          {history.data?.map((ev) => {
            const d = describe(ev);
            return (
              <tr key={ev.id}>
                <td className="nowrap">{formatDateTime(ev.at)}</td>
                <td>{ev.actorName}</td>
                <td>
                  {byId.has(ev.entityId) ? (
                    <button type="button" className="link-button" onClick={() => ctx.openItem(ev.entityId)}>
                      {d.subject}
                    </button>
                  ) : (
                    d.subject
                  )}
                </td>
                <td>{ACTIONS[ev.action] ?? ev.action}</td>
                <td>{d.detail}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {history.data && history.data.length >= 300 && (
        <Button size="sm" onClick={history.reload}>
          Actualiser
        </Button>
      )}
    </div>
  );
}
