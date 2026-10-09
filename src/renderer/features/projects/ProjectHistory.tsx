/**
 * Historique du projet : qui a changé quoi, quand (socle UC-37). Dépendances entrantes (EC-14) : un lien créé ou
 * supprimé dans un autre projet vers un élément de celui-ci apparaît aussi ici, en lecture seule, lu depuis
 * l'événement unique du projet aval (`includeIncomingLinks`). Extrémité de remplacement (L5-4) : quand la cible
 * d'un lien est hors de la copie détenue, l'événement porte sa charge résolue à la lecture (`data.toEnd` —
 * référence, titre, état, jamais de projet cible), affichée sans navigation vers l'objet.
 */
import { useState } from 'react';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, formatDateTime } from '../../components/ui';
import type { HistoryEvent, Item, LinkEnd } from '../../../core/contracts/entities';
import type { ProjectContext } from '../types';
import { REPLACEMENT_END_LABEL } from '../../../core/portfolio/dependencies';
import { actionLabel, describeProjectEvent, isDerogation } from './history-text';

/**
 * Ligne d'un événement de lien (dépendance du projet ou dépendance entrante). `byId` : objets du projet courant ;
 * `projectName` : projets visibles. La cible est résolue dans le projet, sinon par la charge `data.toEnd`
 * (extrémité de remplacement, L5-4 — la charge seule, marquée ; jamais de nom ni de statut de projet cible).
 */
export function linkEventDetail(
  ev: HistoryEvent,
  byId: ReadonlyMap<string, Pick<Item, 'id' | 'ref' | 'title'>>,
  projectName: ReadonlyMap<string, string>,
  projectId: string,
): { subject: string; targetId: string | null; detail: string } {
  const data = (ev.data ?? {}) as { fromId?: string; toId?: string; kind?: string; toEnd?: LinkEnd };
  const end = data.toEnd;
  // Lien d'un autre projet visant ce projet (EC-14) : l'aval n'est jamais nommé (projet masqué : « d’un autre projet »).
  if (ev.projectId !== projectId) {
    const target = data.toId ? byId.get(data.toId) : undefined;
    const from = ev.projectId ? projectName.get(ev.projectId) : undefined;
    const what = target ? `${target.ref} « ${target.title} »` : end ? `${end.ref} « ${end.title} »` : 'un élément de ce projet';
    const where = from ? `du projet « ${from} »` : 'd’un autre projet';
    const suffix = !target && end ? ` (${REPLACEMENT_END_LABEL})` : '';
    return {
      subject: 'Dépendance entrante',
      targetId: target?.id ?? null,
      detail: ev.action === 'deleted' ? `Un élément ${where} ne dépend plus de ${what}${suffix}` : `Un élément ${where} dépend désormais de ${what}${suffix}`,
    };
  }
  // Lien du projet : l'aval est un objet du projet ; la cible est un objet (détenu) ou la charge servie — non ouvrable.
  const dependency = data.kind !== undefined ? data.kind === 'depends_on' : true;
  const verb = dependency ? ('dépend de' as const) : ('est lié à' as const);
  const undone = dependency ? ('ne dépend plus de' as const) : ('n’est plus lié à' as const);
  const from = data.fromId ? byId.get(data.fromId) : undefined;
  const to = data.toId ? byId.get(data.toId) : undefined;
  const fromLabel = from ? `${from.ref} « ${from.title} »` : 'un élément';
  const toLabel = to ? `${to.ref} « ${to.title} »` : end ? `${end.ref} « ${end.title} »` : 'un élément';
  const suffix = !to && end ? ` (${REPLACEMENT_END_LABEL})` : '';
  return {
    subject: dependency ? 'Dépendance' : 'Lien',
    targetId: from?.id ?? null,
    detail: ev.action === 'deleted' ? `${fromLabel} ${undone} ${toLabel}${suffix}` : `${fromLabel} ${verb} ${toLabel}${suffix}`,
  };
}

export function ProjectHistory({ ctx }: { ctx: ProjectContext }) {
  const history = useQuery(() => call('history.list', { projectId: ctx.project.id, limit: 300, includeIncomingLinks: true }), [ctx.project.id]);
  const projects = useQuery(() => call('projects.list', {}), []);
  const projectName = new Map((projects.data ?? []).map((p) => [p.id, p.name]));
  const isIncoming = (ev: HistoryEvent) => ev.entityKind === 'link' && ev.projectId !== ctx.project.id;
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  const [onlyDerogations, setOnlyDerogations] = useState(false);
  const events = (history.data ?? []).filter((ev) => !onlyDerogations || isDerogation(ev));

  return (
    <div className="project-history">
      <ErrorBanner error={history.error} />
      <div className="view-toolbar">
        <label className="checkbox">
          <input type="checkbox" checked={onlyDerogations} onChange={(e) => setOnlyDerogations(e.target.checked)} />
          Dérogations uniquement
        </label>
      </div>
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
          {events.map((ev) => {
            if (ev.entityKind === 'link') {
              // Lien du projet ou dépendance entrante : extrémités résolues (charge servie comprise), jamais le projet cible.
              const d = linkEventDetail(ev, byId, projectName, ctx.project.id);
              return (
                <tr key={ev.id} className={isIncoming(ev) ? 'row-incoming-link' : undefined}>
                  <td className="nowrap">{formatDateTime(ev.at)}</td>
                  <td>{ev.actorName}</td>
                  <td>
                    {d.targetId ? (
                      <button type="button" className="link-button" onClick={() => ctx.openItem(d.targetId!)}>
                        {d.subject}
                      </button>
                    ) : (
                      d.subject
                    )}
                  </td>
                  <td>{actionLabel(ev)}</td>
                  <td>{d.detail}</td>
                </tr>
              );
            }
            const d = describeProjectEvent(ev, ctx.method, byId);
            return (
              <tr key={ev.id} className={isDerogation(ev) ? 'row-derogation' : undefined}>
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
                <td>{isDerogation(ev) ? 'dérogation' : actionLabel(ev)}</td>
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
