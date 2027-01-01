/**
 * Onglet « Suites du projet » (D-793, D-794 ; UC-15, UC-22, UC-24) : garanties, contrats, réserves et résultats à suivre après la clôture. C'est la
 * seule liste d'un projet clôturé qui se modifie encore.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort, type TableSort } from '../../components/table-sort/TableSort';
import { useMemo, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { FOLLOWUP_STATUS_LABELS, followupsFigures, followupsOverview, followupWritable, resolveFollowupsConfig, type FollowupLine, type FollowupStatus } from '../../../core/followups';
import { call } from '../../api/client';
import { LateNote } from '../../components/overdue';
import { formatDate } from '../../components/dates';
import { rowGestureFocus } from '../../components/gesture-focus';
import { KeyFigures } from '../../components/KeyFigures';
import { useLateCount } from '../../components/late-days';
import { MoreHelp } from '../../components/MoreHelp';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { SpaceCard } from '../../components/SpaceCard';
import { plural } from '../../components/text';
import { Badge, Button, EmptyState, ErrorBanner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';
import { FinishDialog, FollowupDialog } from './FollowupDialog';

const TONES: Record<FollowupStatus, string> = { late: 'late', soon: 'warning', later: 'info', undated: 'neutral', done: 'success', dropped: 'neutral' };

function useOverview(ctx: ProjectContext) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveFollowupsConfig(def), [def]);
  const today = toIsoDate(new Date());
  const overview = useMemo(() => (state.config ? followupsOverview(def, state.config, ctx.items, today) : null), [def, state, ctx.items, today]);
  return { state, today, overview };
}

const NO_LINES: readonly FollowupLine[] = [];
const STATUS_ORDER = Object.keys(TONES);
/** Ce que compare chaque titre (D-1544). Situation : ce qui est en retard d'abord. */
const SORTS: SortColumns<FollowupLine> = {
  ref: { value: (l) => l.ref },
  owner: { value: (l) => l.owner },
  due: { value: (l) => l.due },
  status: { value: (l) => STATUS_ORDER.indexOf(l.status) },
};

type Asked = { kind: 'edit'; item: Item | null; end: (saved: boolean) => void } | { kind: 'finish'; row: FollowupLine; rev: number; dropped: boolean; end: (saved: boolean) => void };

export function FollowupsTab({ ctx }: { ctx: ProjectContext }) {
  const { state, today, overview: o } = useOverview(ctx);
  const [asked, setAsked] = useState<Asked | null>(null);
  const { run, error, busy } = useRunner({ once: true });
  const countLate = useLateCount();
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const openSort = useTableSort(`followups ${ctx.project.id}`, o?.open ?? NO_LINES, SORTS);
  const closedSort = useTableSort(`followups-closed ${ctx.project.id}`, o?.closed ?? NO_LINES, SORTS);
  const config = state.config;
  if (!config || !o) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>Réglage des suites à corriger dans la méthode :</strong>
        <ul>
          {state.issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  const def = ctx.method.definition;
  const writable = followupWritable(ctx.project, def, config.typeKey);
  const workflow = findWorkflow(def, config.typeKey);
  const droppable = !!workflow?.states.some((s) => s.category === 'cancelled');
  const total = o.open.length + o.closed.length;
  const close = (saved: boolean) => {
    setAsked(null);
    if (saved) asked?.end(true);
  };
  const resume = (row: FollowupLine, button: HTMLElement) => {
    const end = rowGestureFocus(button);
    void run(() => call('items.transition', { id: row.id, rev: items.get(row.id)!.rev, to: workflow!.initial }), `${row.ref} est de nouveau à suivre.`).then((done) => end(!!done));
  };
  const table = (sort: TableSort<FollowupLine>, caption: string) => (
    <div className="table-wrap">
      <table className="table followups-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Suite</SortTh>
            <SortTh by={sort} id="owner">Responsable</SortTh>
            <SortTh by={sort} id="due">Échéance</SortTh>
            <SortTh by={sort} id="status">Situation</SortTh>
            {writable && <th scope="col">Gestes</th>}
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((l) => {
            const over = l.status === 'done' || l.status === 'dropped';
            return (
              <tr key={l.id} data-followup={l.ref} data-status={l.status}>
                <td>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(l.id)}>
                    <span className="ref">{l.ref}</span> {l.title}
                  </button>
                  <div className="followups-note">
                    {l.kind && <span>{l.kind}</span>}
                    {l.expected && <span>Attendu : {l.expected}</span>}
                    {l.outcome && <span>Constaté : {l.outcome}</span>}
                  </div>
                </td>
                <td>{l.owner ?? <span className="muted">Personne</span>}</td>
                <td>
                  {l.due ? formatDate(l.due) : <span className="muted">—</span>}
                  {l.status === 'late' && <LateNote late={countLate(l.due!, today, l.owner)} />}
                  {l.status === 'soon' && <div className="followups-note">{l.daysLeft === 0 ? 'aujourd’hui' : `dans ${plural(l.daysLeft!, 'jour', 'jours')}`}</div>}
                </td>
                <td>
                  <Badge tone={TONES[l.status]}>{FOLLOWUP_STATUS_LABELS[l.status]}</Badge>
                </td>
                {writable && (
                  <td>
                    <div className="followups-gestures">
                      {over ? (
                        <Button size="sm" variant="ghost" disabled={busy} aria-label={`Reprendre ${l.ref}`} onClick={(e) => resume(l, e.currentTarget)}>
                          Reprendre
                        </Button>
                      ) : (
                        <>
                          <Button size="sm" aria-label={`Terminer ${l.ref}`} onClick={(e) => setAsked({ kind: 'finish', row: l, rev: items.get(l.id)!.rev, dropped: false, end: rowGestureFocus(e.currentTarget) })}>
                            Terminer…
                          </Button>
                          <Button size="sm" variant="ghost" aria-label={`Modifier ${l.ref}`} onClick={(e) => setAsked({ kind: 'edit', item: items.get(l.id)!, end: rowGestureFocus(e.currentTarget) })}>
                            Modifier…
                          </Button>
                          {droppable && (
                            <Button size="sm" variant="ghost" aria-label={`Classer ${l.ref} sans suite`} onClick={(e) => setAsked({ kind: 'finish', row: l, rev: items.get(l.id)!.rev, dropped: true, end: rowGestureFocus(e.currentTarget) })}>
                              Sans suite…
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  return (
    <section className="followups-tab" aria-labelledby="followups-title">
      <h2 id="followups-title" className="sr-only">
        Suites du projet
      </h2>
      <PageActions>
        {writable && (
          <Button variant="primary" data-shortcut="new" onClick={() => setAsked({ kind: 'edit', item: null, end: () => undefined })}>
            + {findType(def, config.typeKey)!.label}
          </Button>
        )}
        {total > 0 && <RegisterExportButton register="followups" project={ctx.project} />}
      </PageActions>
      <MoreHelp lead={ctx.project.status === 'active' ? 'Ce qui restera à suivre une fois le projet clôturé.' : 'Le projet est terminé, mais ces lignes restent modifiables et rappelées.'}>
        <p>
          La fenêtre de clôture propose d’y mettre les garanties, les contrats, les réserves et les sommes encore en cours. Chaque suite reste dans « Rappels » jusqu’à ce que
          vous la terminiez.
        </p>
      </MoreHelp>
      <ErrorBanner error={error} title="Rien n’a été enregistré." />
      {total === 0 ? (
        <EmptyState title="Aucune suite à ce projet.">Notez ici une garantie, un contrat ou un résultat à regarder plus tard.</EmptyState>
      ) : (
        <>
          <KeyFigures figures={followupsFigures(o)} label="Suites en bref" testId="suites" />
          {o.open.length > 0 ? table(openSort, 'Suites à suivre') : <p className="muted">Plus rien à suivre.</p>}
          {o.closed.length > 0 && (
            <details className="followups-closed">
              <summary>Terminées ou sans suite ({o.closed.length})</summary>
              {table(closedSort, 'Suites terminées ou sans suite')}
            </details>
          )}
        </>
      )}
      {asked?.kind === 'edit' && <FollowupDialog ctx={ctx} config={config} item={asked.item} onClose={close} />}
      {asked?.kind === 'finish' && <FinishDialog ctx={ctx} config={config} row={asked.row} rev={asked.rev} dropped={asked.dropped} onClose={close} />}
    </section>
  );
}

/** Encart du tableau de bord : les chiffres de l'onglet, puis ce qui est en retard et ce qui vient. */
export function FollowupsCard({ ctx }: { ctx: ProjectContext }) {
  const { overview: o } = useOverview(ctx);
  const lines = (o?.open ?? []).filter((l) => l.status === 'late' || l.status === 'soon').map((l) => ({ id: l.id, text: `${l.title} : ${l.status === 'late' ? 'en retard' : 'bientôt'} (${formatDate(l.due!)})` }));
  return (
    <SpaceCard
      title="Suites du projet"
      testId="suites"
      figures={o ? followupsFigures(o) : []}
      lines={lines}
      empty={o ? 'Rien à suivre bientôt.' : 'Réglage de la méthode à corriger dans le Studio.'}
      more="Voir les suites du projet"
      onOpen={ctx.openItem}
      onMore={() => ctx.showTab('followups')}
    />
  );
}
