/**
 * Onglet « Sprints » d'un projet (BAO-19, étape 2 ; UC-16, UC-11) : totaux par sprint (engagé, fait, restant),
 * carnet hors sprint, vélocité des sprints terminés (tableau, et barres « engagé / fait » par l'enveloppe de BAO-6 avec son
 * tableau équivalent). Entrée : `ctx.items` déjà lus par la page du projet, et l'historique dès qu'un sprint est terminé. Un clic sur un sprint ou un
 * élément ouvre sa fiche. « Préparer un sprint » (D-709) et « Clore… » (D-710) partent d'ici. Burndown du sprint choisi
 * (étape 3, `Burndown.tsx`) : par défaut le sprint en cours, sinon le plus récent.
 */
import { useMemo, useState } from 'react';
import { resolveAgileConfig, type AgileConfig } from '../../../core/agile/config';
import { scopeChanges } from '../../../core/agile/scope-changes';
import { computeSprints, pointsOf, sprintConflicts, type SprintTotals } from '../../../core/agile/sprints';
import { CATEGORY_LABELS } from '../../../core/domain/conditions';
import { unfinishedIn } from '../../../core/agile/plan';
import { itemWritable } from '../../../core/domain/project-writable';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import type { MethodDefinition } from '../../../core/contracts/method';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { plural } from '../../components/text';
import { ReadFailed } from '../../components/query-state';
import { MoreItem, useSliced } from '../../components/slice-row';
import { Button, EmptyState } from '../../components/ui';
import { isCopy } from '../projects/copy-text';
import type { ProjectContext } from '../types';
import { Burndown } from './Burndown';
import { CARRIED_NOTE, CARRIED_UNREAD, COPY_SCOPE_NOTE, SCOPE_NOTE, cancelledNote, pointsText, scopeText, sprintName, velocitySentence } from './agile-texts';
import { CloseSprintDialog } from './CloseSprintDialog';
import { ItemsPerMonth } from './ItemsPerMonth';
import { SprintConflicts } from './SprintConflicts';
import { SprintPlanner } from './SprintPlanner';
import { VersionsSection } from './VersionsSection';
import { useCarried } from './use-carried';
import './agile.css';

/** Modèle des barres « engagé / fait » des sprints terminés. */
export function velocityChartModel(finished: SprintTotals[], unit: string): ChartModel {
  return {
    title: `Vélocité : points engagés et faits par sprint terminé (${unit})`,
    categoryHeader: 'Sprint',
    categoryNoun: ['sprint terminé', 'sprints terminés'],
    categories: finished.map(sprintName),
    series: [
      { key: 'engage', label: 'Engagé', tone: 'planned', values: finished.map((s) => s.committed) },
      { key: 'fait', label: 'Fait', tone: 'actual', values: finished.map((s) => s.completed) },
    ],
    unit: { kind: 'count', label: unit },
  };
}

function SprintItems({ sprint, def, config, ctx }: { sprint: SprintTotals; def: MethodDefinition; config: AgileConfig; ctx: ProjectContext }) {
  const cut = useSliced();
  const [items, carried] = [cut(sprint.items, 'elements'), cut(sprint.carried, 'partis')];
  if (sprint.items.length === 0 && sprint.carried.length === 0) return <p className="muted small">Aucun élément rangé dans ce sprint.</p>;
  return (
    <ul className="agile-items">
      {items.shown.map((it) => {
        const cfg = config.items.find((c) => c.typeKey === it.typeKey)!;
        const pts = pointsOf(it, cfg.pointsField);
        const state = findState(findWorkflow(def, it.typeKey), it.state)?.label ?? null;
        return (
          <li key={it.id}>
            <button type="button" className="link-button" onClick={() => ctx.openItem(it.id)}>
              {it.ref} · {it.title}
            </button>{' '}
            <span className="muted small">
              — {pts === null ? 'sans points' : pointsText(pts, config.unit)}
              {state && <> · {state}</>}
            </span>
          </li>
        );
      })}
      <MoreItem slice={items} what="éléments" />
      {carried.shown.map((it) => (
        <li key={it.id}>
          <button type="button" className="link-button" onClick={() => ctx.openItem(it.id)}>
            {it.ref} · {it.title}
          </button>{' '}
          <span className="muted small">— non fini à la clôture, parti du sprint</span>
        </li>
      ))}
      <MoreItem slice={carried} what="éléments partis" />
    </ul>
  );
}

export function SprintsTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveAgileConfig(def), [def]);
  const config = state.config;
  const { carried, events, since, tooLong, query } = useCarried(ctx.project.id, isCopy(ctx.project), def, config, ctx.items);
  const summary = useMemo(() => (config ? computeSprints(def, config, ctx.items, carried) : null), [def, config, ctx.items, carried]);
  // Ce qui est entré dans un sprint en cours après son premier jour, et ce qui en est sorti (D-1066).
  const scope = useMemo(() => {
    if (!config || !summary || !events || since === null) return null;
    const today = toIsoDate(new Date());
    const started = summary.sprints.filter((s) => s.category === 'active' && s.start !== null && s.start >= since && s.start <= today);
    return scopeChanges(def, config, ctx.items, events, (c) => c.sprintField, new Map(started.map((s) => [s.id, s.start!])));
  }, [def, config, ctx.items, events, since, summary]);
  const [chosen, setChosen] = useState<string>('');
  const [planning, setPlanning] = useState(false);
  const [closing, setClosing] = useState<string | null>(null);
  if (!config || !summary) return null;
  if (planning) return <SprintPlanner ctx={ctx} config={config} summary={summary} onBack={() => setPlanning(false)} />;
  // Clore et ranger écrivent sur les deux : le sprint et ses éléments.
  const canPlan = config.items.some((c) => itemWritable(ctx.project, def, c.typeKey));
  const canClose = canPlan && itemWritable(ctx.project, def, config.sprintType);
  const hasActive = findWorkflow(def, config.sprintType)?.states.some((s) => s.category === 'active') === true;
  const gestureOf = (s: SprintTotals): string | null => {
    const rest = unfinishedIn(def, config, ctx.items, s.id);
    // Tout ou rien : dans une équipe, les droits peuvent différer d'un type à l'autre (carnet, anomalies).
    if (!rest.every((i) => itemWritable(ctx.project, def, i.typeKey))) return null;
    if (s.finished) return canPlan && rest.length > 0 ? 'Reporter les restes…' : null;
    return canClose && (s.category === 'active' || (s.category === 'todo' && !hasActive)) ? 'Clore…' : null;
  };
  // Une lecture des éléments par sprint, gardée pour tout l'écran : refaite à chaque case, elle figeait un long projet (VIT-06).
  const gestures = new Map(summary.sprints.map((s) => [s.id, gestureOf(s)]));
  const anyGesture = [...gestures.values()].some(Boolean);
  const closingSprint = summary.sprints.find((s) => s.id === closing);
  const fallback = summary.sprints.find((s) => s.category === 'active') ?? summary.sprints[summary.sprints.length - 1];
  const burndownSprint = summary.sprints.find((s) => s.id === chosen) ?? fallback;
  const burndownItem = burndownSprint ? ctx.items.find((i) => i.id === burndownSprint.id) : undefined;
  const unit = config.unit;
  const copy = isCopy(ctx.project);
  const cancelled = summary.sprints.reduce((n, s) => n + s.cancelled, 0);
  const sprintLabel = findType(def, config.sprintType)?.pluralLabel ?? 'Sprints';
  return (
    <div className="agile-tab" data-agile="onglet">
      <div className="section-header">
        <h2>Suivi des sprints</h2>
        {canPlan && <Button onClick={() => setPlanning(true)}>Préparer un sprint</Button>}
      </div>
      {closingSprint && <CloseSprintDialog key={closingSprint.id} ctx={ctx} config={config} summary={summary} sprint={closingSprint} onClose={() => setClosing(null)} />}
      <p className="muted small" data-agile="perimetre">
        {SCOPE_NOTE}
        {cancelled > 0 && <> {cancelledNote(cancelled)}</>}
        {summary.sprints.some((s) => s.carried.length > 0) && <> {CARRIED_NOTE}</>}
        {tooLong && summary.sprints.some((s) => s.finished) && <> {CARRIED_UNREAD}</>}
      </p>
      {query.error && <ReadFailed what="ce que les sprints terminés ont laissé" error={query.error} onRetry={query.reload} />}
      {copy && (
        <p className="banner banner-info" role="note" data-agile="copie">
          {COPY_SCOPE_NOTE}
        </p>
      )}
      {summary.sprints.length === 0 ? (
        <EmptyState title="Aucun sprint dans ce projet">Créez un élément « {findType(def, config.sprintType)?.label ?? config.sprintType} » pour commencer.</EmptyState>
      ) : (
        <section aria-labelledby="agile-totaux-titre" data-agile="totaux">
          <h3 id="agile-totaux-titre">Totaux par sprint ({unit})</h3>
          <SprintConflicts list={sprintConflicts(summary.sprints)} />
          <div className="table-wrap">
            <table className="table agile-table">
              <caption className="sr-only">{sprintLabel} : points engagés, faits et restants ({unit}).</caption>
              <thead>
                <tr>
                  <th scope="col">Sprint</th>
                  <th scope="col">Début</th>
                  <th scope="col">Fin</th>
                  <th scope="col">Avancement</th>
                  <th scope="col" className="agile-num">Engagé</th>
                  <th scope="col" className="agile-num">Fait</th>
                  <th scope="col" className="agile-num">Restant</th>
                  <th scope="col" className="agile-num">Sans points</th>
                  {anyGesture && <th scope="col"><span className="sr-only">Gestes</span></th>}
                </tr>
              </thead>
              <tbody>
                {summary.sprints.map((s) => (
                  <tr key={s.id} data-sprint={s.ref}>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => ctx.openItem(s.id)}>
                        {sprintName(s)}
                      </button>
                    </th>
                    <td>{formatDateFr(s.start) || '—'}</td>
                    <td>{formatDateFr(s.end) || '—'}</td>
                    <td>{s.category ? CATEGORY_LABELS[s.category] : '—'}</td>
                    <td className="agile-num" data-total="engage">{pointsText(s.committed, unit)}</td>
                    <td className="agile-num" data-total="fait">{pointsText(s.completed, unit)}</td>
                    <td className="agile-num" data-total="restant">{pointsText(s.remaining, unit)}</td>
                    <td className="agile-num">{s.withoutPoints.length}</td>
                    {anyGesture && (
                      <td>
                        {gestures.get(s.id) && (
                          <Button size="sm" aria-label={`${s.finished ? 'Reporter les restes de' : 'Clore'} ${s.ref}`} onClick={() => setClosing(s.id)}>
                            {gestures.get(s.id)}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {summary.sprints.map((s) => {
            const moved = scopeText(scope?.get(s.id), unit);
            return moved && (
              <p key={s.id} data-agile="ajouts-en-cours">
                {sprintName(s)}, depuis la fin de son premier jour ({formatDateFr(s.start)}) : {moved}.
              </p>
            );
          })}
          {summary.sprints.map((s) => (
            <details key={s.id} className="agile-sprint-items">
              <summary>
                Éléments de {sprintName(s)} ({plural(s.items.length + s.carried.length, 'élément', 'éléments', 'aucun élément')})
              </summary>
              <SprintItems sprint={s} def={def} config={config} ctx={ctx} />
            </details>
          ))}
        </section>
      )}
      <VersionsSection ctx={ctx} config={config} sprints={summary} events={events} />
      <section aria-labelledby="agile-carnet-titre" data-agile="carnet">
        <h3 id="agile-carnet-titre">Carnet hors sprint</h3>
        <p data-total="carnet">
          {summary.backlog.count === 0 ? (
            'Aucun élément du carnet hors sprint.'
          ) : (
            <>
          {pointsText(summary.backlog.points, unit)} pour{' '}
          {plural(summary.backlog.count, 'élément ni fait ni annulé, rangé dans aucun sprint', 'éléments ni faits ni annulés, rangés dans aucun sprint')}
          {summary.backlog.withoutPoints > 0 && <> (dont {plural(summary.backlog.withoutPoints, 'élément', 'éléments')} sans points)</>}.
            </>
          )}
        </p>
        {summary.unlinked.count > 0 && (
          <p className="muted small">
            {plural(summary.unlinked.count, 'élément est rangé', 'éléments sont rangés')} dans un sprint absent de cette liste ({pointsText(summary.unlinked.points, unit)}).
          </p>
        )}
      </section>
      {burndownSprint && burndownItem && (
        <section aria-labelledby="agile-burndown-titre" data-agile="burndown">
          <h3 id="agile-burndown-titre">Burndown</h3>
          <div className="studio-label">
            <label htmlFor="agile-burndown-sprint">Sprint du burndown</label>
            <select id="agile-burndown-sprint" value={burndownSprint.id} onChange={(e) => setChosen(e.target.value)}>
              {summary.sprints.map((s) => (
                <option key={s.id} value={s.id}>
                  {sprintName(s)}
                </option>
              ))}
            </select>
          </div>
          <Burndown projectId={ctx.project.id} copy={copy} def={def} config={config} sprint={burndownItem} items={ctx.items} carried={carried?.get(burndownSprint.id)} name={sprintName(burndownSprint)} />
        </section>
      )}
      <section aria-labelledby="agile-velocite-titre" data-agile="velocite">
        <h3 id="agile-velocite-titre">Vélocité</h3>
        <p data-agile="velocite-phrase">{velocitySentence(summary.velocity.average, summary.velocity.counted, summary.velocity.window, unit)}</p>
        {summary.velocity.sprints.length > 0 && (
          <Chart
            model={velocityChartModel(summary.velocity.sprints, unit)}
            name="agile-velocite"
            height={Math.max(200, Math.min(340, 140 + summary.velocity.sprints.length * 28))}
            onSelect={(i) => summary.velocity.sprints[i] && ctx.openItem(summary.velocity.sprints[i]!.id)}
          />
        )}
      </section>
      <ItemsPerMonth ctx={ctx} config={config} />
    </div>
  );
}
