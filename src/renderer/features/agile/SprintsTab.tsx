/**
 * Onglet « Sprints » d'un projet (BAO-19, étape 2 ; UC-16, UC-11). Lecture seule : totaux par sprint (engagé, fait, restant),
 * carnet hors sprint, vélocité des sprints terminés (tableau, et barres « engagé / fait » par l'enveloppe de BAO-6 avec son
 * tableau équivalent). Entrée : `ctx.items` déjà lus par la page du projet ; aucun appel nouveau. Un clic sur un sprint ou un
 * élément ouvre sa fiche (ranger un élément dans un sprint passe par sa fiche, champ de référence). Burndown du sprint choisi
 * (étape 3, `Burndown.tsx`) : par défaut le sprint en cours, sinon le plus récent.
 */
import { useMemo, useState } from 'react';
import { resolveAgileConfig, type AgileConfig } from '../../../core/agile/config';
import { computeSprints, pointsOf, type SprintTotals } from '../../../core/agile/sprints';
import { CATEGORY_LABELS } from '../../../core/domain/conditions';
import { formatDateFr } from '../../../core/domain/dates';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import type { MethodDefinition } from '../../../core/contracts/method';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';
import { plural } from '../../components/text';
import { EmptyState } from '../../components/ui';
import { isCopy } from '../projects/copy-text';
import type { ProjectContext } from '../types';
import { Burndown } from './Burndown';
import { COPY_SCOPE_NOTE, SCOPE_NOTE, cancelledNote, pointsText, velocitySentence } from './agile-texts';
import './agile.css';

function sprintName(s: { ref: string; title: string }): string {
  return `${s.ref} · ${s.title}`;
}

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
  if (sprint.items.length === 0) return <p className="muted small">Aucun élément rangé dans ce sprint.</p>;
  return (
    <ul className="agile-items">
      {sprint.items.map((it) => {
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
    </ul>
  );
}

export function SprintsTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveAgileConfig(def), [def]);
  const config = state.config;
  const summary = useMemo(() => (config ? computeSprints(def, config, ctx.items) : null), [def, config, ctx.items]);
  const [chosen, setChosen] = useState<string>('');
  if (!config || !summary) return null;
  const fallback = summary.sprints.find((s) => s.category === 'active') ?? summary.sprints[summary.sprints.length - 1];
  const burndownSprint = summary.sprints.find((s) => s.id === chosen) ?? fallback;
  const burndownItem = burndownSprint ? ctx.items.find((i) => i.id === burndownSprint.id) : undefined;
  const unit = config.unit;
  const copy = isCopy(ctx.project);
  const cancelled = summary.sprints.reduce((n, s) => n + s.cancelled, 0);
  const sprintLabel = findType(def, config.sprintType)?.pluralLabel ?? 'Sprints';
  return (
    <div className="agile-tab" data-agile="onglet">
      <h2>Suivi des sprints</h2>
      <p className="muted small" data-agile="perimetre">
        {SCOPE_NOTE}
        {cancelled > 0 && <> {cancelledNote(cancelled)}</>}
      </p>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {summary.sprints.map((s) => (
            <details key={s.id} className="agile-sprint-items">
              <summary>
                Éléments de {sprintName(s)} ({plural(s.items.length, 'élément', 'éléments', 'aucun élément')})
              </summary>
              <SprintItems sprint={s} def={def} config={config} ctx={ctx} />
            </details>
          ))}
        </section>
      )}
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
          <Burndown projectId={ctx.project.id} copy={copy} def={def} config={config} sprint={burndownItem} items={ctx.items} name={sprintName(burndownSprint)} />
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
    </div>
  );
}
