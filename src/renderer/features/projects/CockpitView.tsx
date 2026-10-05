/**
 * Tableau de bord du projet (UC-15) : avancement, retards, blocages, prochaine action, décisions attendues,
 * prochaine réunion et prochain jalon, calculés à partir des données réelles (computeCockpit). Une méthode peut
 * composer son tableau de bord (UC-08, écart EC-13 : encarts choisis et ordonnés, listes de vues) ; sinon, disposition
 * par défaut.
 */
import { Fragment, useMemo, type ReactNode } from 'react';
import type { DashboardBuiltinCard, DashboardCardDef } from '../../../core/contracts/method';
import { computeCockpit, viewCardEntries, type CockpitEntry } from '../../../core/domain/cockpit';
import { DEFAULT_VIEW_CARD_LIMIT } from '../../../core/domain/dashboard';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { DashboardCard, formatDateTime } from '../../components/ui';
import { cockpitCards, projectTabs } from '../registry';
import type { ProjectContext } from '../types';
import { describeProjectEvent, PROPOSAL_SOURCE_LABELS } from './history-text';
import { plural } from '../../components/text';
import { callIfAllowed } from '../../components/permissions';

function EntryLine({ e, ctx, dateLabel }: { e: CockpitEntry; ctx: ProjectContext; dateLabel?: string }) {
  return (
    <li className="cockpit-entry" data-item-ref={e.ref}>
      <button type="button" className="link-button" onClick={() => ctx.openItem(e.id)}>
        <span className="ref">{e.ref}</span> {e.title}
      </button>
      <span className="small muted">
        {[e.stateLabel, e.assignee, e.date ? `${dateLabel ?? 'le'} ${formatDateFr(e.date)}` : null].filter(Boolean).join(' · ')}
      </span>
    </li>
  );
}

function EntryList({ entries, ctx, empty, dateLabel, max = 6 }: { entries: CockpitEntry[]; ctx: ProjectContext; empty: string; dateLabel?: string; max?: number }) {
  if (entries.length === 0) return <p className="muted small">{empty}</p>;
  return (
    <ul className="cockpit-list">
      {entries.slice(0, max).map((e) => (
        <EntryLine key={e.id} e={e} ctx={ctx} {...(dateLabel ? { dateLabel } : {})} />
      ))}
      {entries.length > max && <li className="small muted">… et {plural(entries.length - max, 'autre', 'autres')}</li>}
    </ul>
  );
}

/** Encart « liste d'une vue » d'un tableau de bord composé (EC-13) : éléments filtrés, total, lien vers la vue. */
function ViewListCard({ card, index, ctx }: { card: Extract<DashboardCardDef, { kind: 'view' }>; index: number; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const view = def.views.find((v) => v.key === card.view);
  const limit = card.limit ?? DEFAULT_VIEW_CARD_LIMIT;
  const list = useMemo(
    () => viewCardEntries(def, view?.typeKeys ?? [], ctx.items, { categories: card.categories, limit }),
    [def, view, ctx.items, card.categories, limit],
  );
  if (!view) return null;
  return (
    <DashboardCard title={card.label ?? view.label} count={list.total} testId={`vue-${index + 1}-${view.key}`}>
      <EntryList entries={list.entries} ctx={ctx} empty="Aucun élément concerné." max={limit} />
      {list.total > list.entries.length && <p className="small muted">… et {plural(list.total - list.entries.length, 'autre', 'autres')}</p>}
      <button type="button" className="link-button small" onClick={() => ctx.showView(view.key)}>
        Ouvrir la vue « {view.label} »
      </button>
    </DashboardCard>
  );
}

/**
 * R11 (chantier U, constat 18 de l'audit) : projet actif sans aucun élément. Dit par quoi commencer, avec les types de
 * la méthode du projet (aucun libellé inventé) ; disparaît dès le premier élément.
 */
function GettingStarted({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const action = def.objectTypes.find((t) => t.traits.includes('action')) ?? def.objectTypes.find((t) => !t.traits.includes('meeting'));
  const meeting = def.objectTypes.find((t) => t.traits.includes('meeting'));
  const meetingsTab = cockpitTabAvailable(ctx, 'meetings');
  if (ctx.items.length > 0 || ctx.project.status !== 'active') return null;
  return (
    <section className="cockpit-start" aria-labelledby="cockpit-start-h" data-testid="cockpit-start">
      <h2 id="cockpit-start-h">Commencez par</h2>
      <ul>
        {action && (
          <li>
            <button type="button" className="link-button" onClick={() => ctx.createItem(action.key)}>
              ajouter un élément « {action.label} »
            </button>
          </li>
        )}
        {meeting && (
          <li>
            <button type="button" className="link-button" onClick={() => (meetingsTab ? ctx.showTab('meetings') : ctx.createItem(meeting.key))}>
              planifier une réunion
            </button>
          </li>
        )}
        <li>
          <button type="button" className="link-button" onClick={() => ctx.showTab('sheet')}>
            compléter la fiche du projet
          </button>
        </li>
      </ul>
    </section>
  );
}

function cockpitTabAvailable(ctx: ProjectContext, key: string): boolean {
  return projectTabs().some((t) => t.key === key && t.isAvailable(ctx));
}

export function CockpitView({ ctx }: { ctx: ProjectContext }) {
  const today = toIsoDate(new Date());
  const cockpit = useMemo(() => computeCockpit(ctx.method.definition, ctx.items, today), [ctx.method.definition, ctx.items, today]);
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === ctx.project.id);
  // Lectures facultatives : appelées seulement si le droit est acquis (lecture sans trace, MC69-U-2).
  const pending = useQuery(() => callIfAllowed('proposals.list', { projectId: ctx.project.id, status: ['pending'] }, ctx.project.id), [ctx.project.id], concerns);
  const recent = useQuery(() => callIfAllowed('history.list', { projectId: ctx.project.id, limit: 8 }, ctx.project.id), [ctx.project.id], concerns);
  const byId = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const hasPhases = ctx.method.definition.phases.length > 0;
  const phases = useQuery(() => (hasPhases ? callIfAllowed('phases.overview', { projectId: ctx.project.id }, ctx.project.id) : Promise.resolve(null)), [ctx.project.id, hasPhases], concerns);
  const phaseLabel = (key: string | null) => ctx.method.definition.phases.find((p) => p.key === key)?.label ?? '';
  const moduleCards = cockpitCards().filter((c) => c.isAvailable(ctx));
  const milestoneDate = phases.data?.phases.find((p) => p.key === phases.data?.current)?.plannedEnd ?? null;
  const milestoneLate = !!milestoneDate && milestoneDate < today && ctx.project.status === 'active';

  const builtin: Record<DashboardBuiltinCard, () => ReactNode> = {
    avancement: () => (
      <DashboardCard title="Avancement" testId="avancement">
        {cockpit.progress.length === 0 ? (
          <p className="muted small">Aucun élément suivi pour l’instant.</p>
        ) : (
          <ul className="cockpit-progress">
            {cockpit.progress.map((p) => {
              const pct = p.ratio === null ? 0 : Math.round(p.ratio * 100);
              return (
                <li key={p.typeKey}>
                  <div className="cockpit-progress-head">
                    <strong>{p.label}</strong>
                    <span className="small muted">
                      {p.done} {p.done > 1 ? 'terminés' : 'terminé'} sur {p.total - p.cancelled}
                      {p.cancelled > 0 ? ` · ${plural(p.cancelled, 'annulé', 'annulés')}` : ''}
                    </span>
                  </div>
                  <div className="progress" role="progressbar" aria-label={`Avancement : ${p.label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                    <div className="progress-bar" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </DashboardCard>
    ),
    'prochaine-action': () => (
      <DashboardCard title="Prochaine action" testId="prochaine-action">
        {cockpit.nextAction ? (
          <ul className="cockpit-list">
            <EntryLine e={cockpit.nextAction} ctx={ctx} dateLabel="échéance" />
          </ul>
        ) : (
          <p className="muted small">Aucune action ouverte.</p>
        )}
      </DashboardCard>
    ),
    'prochaine-reunion': () => (
      <DashboardCard title="Prochaine réunion" testId="prochaine-reunion">
        {cockpit.noMeetingType ? (
          <p className="muted small">La méthode du projet ne prévoit pas de réunions.</p>
        ) : cockpit.nextMeeting ? (
          <ul className="cockpit-list">
            <EntryLine e={cockpit.nextMeeting} ctx={ctx} />
          </ul>
        ) : (
          <p className="muted small">Aucune réunion à venir.</p>
        )}
      </DashboardCard>
    ),
    'prochain-jalon': () => (
      <DashboardCard title="Prochain jalon" testId="prochain-jalon" tone={milestoneLate ? 'danger' : undefined}>
        {hasPhases && phases.data ? (
          phases.data.current ? (
            <p className="small">
              <strong>{phases.data.milestoneLabel}</strong> (fin de la phase « {phaseLabel(phases.data.current)} »)
              {milestoneDate ? (
                <>
                  {' '}
                  prévu le <strong data-milestone-date>{formatDateFr(milestoneDate)}</strong>
                  {milestoneLate && <strong className="text-danger"> — date dépassée</strong>}
                </>
              ) : (
                <span className="muted"> — date non planifiée</span>
              )}
              {' '}: {plural(phases.data.checks.filter((c) => c.ok).length, 'prérequis rempli', 'prérequis remplis')} sur {phases.data.checks.length}.
            </p>
          ) : (
            <p className="muted small">Toutes les phases sont passées : le projet peut être clôturé.</p>
          )
        ) : cockpit.noMilestoneType ? (
          <p className="muted small">La méthode du projet ne définit pas de jalons.</p>
        ) : cockpit.nextMilestone ? (
          <ul className="cockpit-list">
            <EntryLine e={cockpit.nextMilestone} ctx={ctx} />
          </ul>
        ) : (
          <p className="muted small">Aucun jalon à venir.</p>
        )}
      </DashboardCard>
    ),
    retards: () => (
      <DashboardCard title="En retard" count={cockpit.overdue.length} tone={cockpit.overdue.length ? 'danger' : undefined} testId="retards">
        <EntryList entries={cockpit.overdue} ctx={ctx} empty="Aucun élément en retard." dateLabel="échéance" />
      </DashboardCard>
    ),
    blocages: () => (
      <DashboardCard title="Blocages" count={cockpit.blocked.length} tone={cockpit.blocked.length ? 'warning' : undefined} testId="blocages">
        <EntryList entries={cockpit.blocked} ctx={ctx} empty="Aucun élément bloqué." dateLabel="échéance" />
      </DashboardCard>
    ),
    decisions: () => (
      <DashboardCard title="Décisions attendues" count={cockpit.pendingDecisions.length} testId="decisions">
        <EntryList entries={cockpit.pendingDecisions} ctx={ctx} empty="Aucune décision en attente." />
      </DashboardCard>
    ),
    alertes: () => (
      <DashboardCard title="À vérifier" count={cockpit.warnings.length} tone={cockpit.warnings.length ? 'warning' : undefined} testId="alertes">
        {cockpit.warnings.length === 0 ? (
          <p className="muted small">Aucune alerte de contrôle.</p>
        ) : (
          <ul className="cockpit-list">
            {cockpit.warnings.slice(0, 6).map((w) => (
              <li key={w.id} className="cockpit-entry" data-item-ref={w.ref}>
                <button type="button" className="link-button" onClick={() => ctx.openItem(w.id)}>
                  <span className="ref">{w.ref}</span> {w.title}
                </button>
                <span className="small muted">{w.messages.join(' ; ')}</span>
              </li>
            ))}
          </ul>
        )}
      </DashboardCard>
    ),
    propositions: () => (
      <DashboardCard title="Propositions à valider" count={pending.data?.length ?? 0} testId="propositions">
        {pending.data && pending.data.length > 0 ? (
          <ul className="cockpit-list">
            {pending.data.slice(0, 6).map((p) => (
              <li key={p.id} className="cockpit-entry">
                <span>
                  {p.kind === 'update' ? 'Modification de ' : p.kind === 'transition' ? 'Changement d’état de ' : ''}
                  {p.payload.title}
                </span>
                <span className="small muted">
                  {PROPOSAL_SOURCE_LABELS[p.sourceKind] ?? p.sourceKind} · proposé par {p.createdBy} le {formatDateTime(p.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">Aucune proposition en attente de validation.</p>
        )}
      </DashboardCard>
    ),
    activite: () => (
      <DashboardCard title="Dernières modifications" testId="activite">
        {recent.data && recent.data.length > 0 ? (
          <ul className="cockpit-list">
            {recent.data.map((ev) => {
              const d = describeProjectEvent(ev, ctx.method, byId);
              return (
                <li key={ev.id} className="cockpit-entry">
                  <span>
                    {d.subject} — {d.detail}
                  </span>
                  <span className="small muted">
                    {formatDateTime(ev.at)} · {ev.actorName}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted small">Aucune activité.</p>
        )}
      </DashboardCard>
    ),
  };

  const composed = ctx.method.definition.dashboard;
  if (composed) {
    const renderCard = (card: DashboardCardDef, index: number): ReactNode => {
      if (card.kind === 'builtin') return builtin[card.key]();
      if (card.kind === 'module') {
        const moduleCard = cockpitCards().find((c) => c.key === card.key);
        return moduleCard && moduleCard.isAvailable(ctx) ? moduleCard.render(ctx) : null;
      }
      return <ViewListCard card={card} index={index} ctx={ctx} />;
    };
    return (
      <div className="cockpit cockpit-composed" data-dashboard="composed">
        <GettingStarted ctx={ctx} />
        <div className="cockpit-grid">
          {composed.cards.map((card, i) => (
            <Fragment key={`${i}-${card.kind}`}>{renderCard(card, i)}</Fragment>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="cockpit">
      <GettingStarted ctx={ctx} />
      {builtin.avancement()}

      <div className="cockpit-grid">
        {builtin['prochaine-action']()}
        {builtin['prochaine-reunion']()}
        {builtin['prochain-jalon']()}
      </div>

      <div className="cockpit-grid">
        {builtin.retards()}
        {builtin.blocages()}
        {builtin.decisions()}
      </div>

      {moduleCards.length > 0 && (
        <div className="cockpit-grid">
          {moduleCards.map((c) => (
            <Fragment key={c.key}>{c.render(ctx)}</Fragment>
          ))}
        </div>
      )}

      <div className="cockpit-grid">
        {builtin.alertes()}
        {builtin.propositions()}
        {builtin.activite()}
      </div>
    </div>
  );
}
