/**
 * « Versions » dans « Suivi des sprints » (D-803) : pour chaque version, ce qui est prévu, fait, et ce qu'il reste à finir avant de la livrer,
 * anomalies comprises. Un clic ouvre la fiche. Rien ne s'affiche quand la méthode ne désigne pas de type de version.
 */
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useMemo } from 'react';
import type { BurndownEvent } from '../../../core/agile/burndown';
import type { AgileConfig } from '../../../core/agile/config';
import { carrierOf, priorityLabel } from '../../../core/agile/plan';
import { scopeChanges } from '../../../core/agile/scope-changes';
import { pointsOf, type AgileSummary } from '../../../core/agile/sprints';
import { computeVersions, type VersionTotals } from '../../../core/agile/versions';
import { countedSprints, type VersionForecast } from '../../../core/agile/forecast';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { LateCounter } from '../../../core/domain/late-days';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { useLateCount } from '../../components/late-days';
import { Sign } from '../../components/icons';
import { MoreHelp } from '../../components/MoreHelp';
import { plural } from '../../components/text';
import { isCopy } from '../projects/copy-text';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { forecastTexts, NO_SPEED, openText, pointsText, scopeText, SPEED_UNREAD, speedSentence, sprintName } from './agile-texts';
import { VersionBurnup } from './VersionBurnup';
import { useForecast } from './use-forecast';

/** Depuis quand on compte les ajouts : le début du plus ancien sprint de la moyenne, sinon du sprint en cours. */
export function scopeStart(summary: AgileSummary, today: string): string | null {
  const counted = countedSprints(summary, today);
  const starts = counted.length > 0 ? counted.map((s) => s.start) : summary.sprints.filter((s) => s.category === 'active').flatMap((s) => s.start ?? []);
  return starts.length > 0 ? starts.reduce((a, b) => (a < b ? a : b)) : null;
}

const NO_VERSIONS: readonly VersionTotals[] = [];
/** Ce que compare chaque titre (D-1544). `view` : sans prévision, pas de colonne « Fin prévue ». */
const versionSorts = (def: MethodDefinition, config: AgileConfig, view: { byVersion: ReadonlyMap<string, VersionForecast> } | null | undefined): SortColumns<VersionTotals> => ({
  ref: { value: (v) => v.ref },
  date: { value: (v) => v.date },
  ...(view ? { forecast: { value: (v: VersionTotals) => (v.items.length === 0 ? null : view.byVersion.get(v.id)?.date) } } : {}),
  state: { value: (v) => stateOrder(def, config.versionType!, v.state) },
  planned: { value: (v) => v.planned, first: -1 },
  completed: { value: (v) => v.completed, first: -1 },
  remaining: { value: (v) => v.remaining, first: -1 },
  open: { value: (v) => (v.items.length === 0 ? null : v.open.reduce((n, o) => n + o.count, 0)), first: -1 },
});

export function VersionsSection({ ctx, config, sprints, events }: { ctx: ProjectContext; config: AgileConfig; sprints: AgileSummary; events: readonly BurndownEvent[] | null }) {
  const def = ctx.method.definition;
  const summary = useMemo(() => computeVersions(def, config, ctx.items), [def, config, ctx.items]);
  const copy = isCopy(ctx.project);
  const { view, error } = useForecast(ctx.project.id, copy, def, config, ctx.items, sprints, summary, events);
  const countLate = useLateCount();
  const today = toIsoDate(new Date());
  const since = scopeStart(sprints, today);
  const scope = useMemo(() => {
    if (!summary || !events || since === null || since > today) return null;
    const born = new Map(ctx.items.map((i) => [i.id, toIsoDate(new Date(i.createdAt))]));
    // Une version créée depuis se remplit d'abord : ses ajouts comptent à partir du lendemain de sa création.
    return scopeChanges(def, config, ctx.items, events, (c) => c.versionField, new Map(summary.versions.map((v) => [v.id, [born.get(v.id) ?? since, since].sort()[1]!])));
  }, [def, config, ctx.items, events, summary, since, today]);
  const sorts = useMemo(() => versionSorts(def, config, view), [def, config, view]);
  const sort = useTableSort(`versions ${ctx.project.id}`, summary?.versions ?? NO_VERSIONS, sorts);
  if (!summary) return null;
  const moved = summary.versions.some((v) => scopeText(scope?.get(v.id), config.unit) !== '');
  const type = findType(def, config.versionType!);
  const { unit } = config;
  const labelled = (v: VersionTotals) => v.open.map((o) => ({ label: findType(def, o.typeKey)?.label ?? o.typeKey, count: o.count }));
  return (
    <section aria-labelledby="agile-versions-titre" data-agile="versions">
      <h3 id="agile-versions-titre">{type?.pluralLabel ?? 'Versions'}</h3>
      {summary.versions.length === 0 ? (
        <p className="muted small">Aucune version dans ce projet. Créez un élément « {type?.label ?? 'Version'} », puis choisissez-le dans les éléments à livrer.</p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table agile-table">
              <caption className="sr-only">Points prévus, faits et restants par version ({unit}), et éléments à finir.</caption>
              <thead>
                <tr>
                  <SortTh by={sort} id="ref">Version</SortTh>
                  <SortTh by={sort} id="date">Date visée</SortTh>
                  {view && <SortTh by={sort} id="forecast">Fin prévue</SortTh>}
                  <SortTh by={sort} id="state">Statut</SortTh>
                  <SortTh by={sort} id="planned" className="agile-num">Prévu</SortTh>
                  <SortTh by={sort} id="completed" className="agile-num">Fait</SortTh>
                  <SortTh by={sort} id="remaining" className="agile-num">Restant</SortTh>
                  <SortTh by={sort} id="open">Encore à finir</SortTh>
                  {moved && <th scope="col">Ajouts en cours de route</th>}
                </tr>
              </thead>
              <tbody>
                {sort.rows.map((v) => (
                  <tr key={v.id} data-version={v.ref}>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => ctx.openItem(v.id)}>
                        {sprintName(v)}
                      </button>
                    </th>
                    <td>{formatDateFr(v.date) || '—'}</td>
                    {view && <ForecastCell version={v} forecast={view.byVersion.get(v.id)} countLate={countLate} />}
                    <td>
                      <StateBadge workflow={findWorkflow(def, config.versionType!)} state={v.state} />
                    </td>
                    <td className="agile-num" data-total="prevu">{pointsText(v.planned, unit)}</td>
                    <td className="agile-num" data-total="fait">{pointsText(v.completed, unit)}</td>
                    <td className="agile-num" data-total="restant">{pointsText(v.remaining, unit)}</td>
                    <td data-total="a-finir">{v.items.length === 0 ? 'Aucun élément rangé' : openText(labelled(v))}</td>
                    {moved && <td data-total="ajouts">{scopeText(scope?.get(v.id), unit) || '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {error && <p className="muted small">{SPEED_UNREAD}</p>}
          {view && <p data-agile="vitesse">{view.speed ? speedSentence(view.speed.average, view.speed.sprints, unit) : NO_SPEED}</p>}
          {(view?.speed || moved) && (
            <MoreHelp label="Comment c’est calculé" testId="versions-calcul">
              <ul>
                {view?.speed && (
                  <>
                    <li>Les versions se font l’une après l’autre, par date visée. L’équipe ne donne pas toute sa vitesse à chacune en même temps.</li>
                    <li>
                      {view.team.length > 0
                        ? `Les absences et les jours de travail comptent pour ${view.team.length > 6 ? plural(view.team.length, 'personne', 'personnes') : view.team.join(', ')}.`
                        : 'Aucun élément n’a de responsable : l’équipe compte pour une personne, avec ses jours de travail.'}
                    </li>
                    <li>« Entre le… et le… » : à la vitesse du meilleur, puis du moins bon des sprints comptés.</li>
                    <li>La date suppose que l’équipe travaille d’abord aux versions. Une anomalie ou une demande en plus la repousse.</li>
                  </>
                )}
                {moved && <li>Ajouts en cours de route : depuis la fin du {formatDateFr(since)}, ou du jour où la version a été créée si elle est plus récente. Les points sont ceux d’aujourd’hui.</li>}
              </ul>
            </MoreHelp>
          )}
          {summary.versions.map((v) => (
            <details key={v.id} className="agile-sprint-items">
              <summary>
                Éléments de {sprintName(v)} ({plural(v.items.length, 'élément', 'éléments', 'aucun élément')})
              </summary>
              <VersionItems version={v} def={def} config={config} ctx={ctx} />
            </details>
          ))}
          <VersionBurnup ctx={ctx} config={config} versions={summary.versions} />
        </>
      )}
      {summary.unlinked > 0 && (
        <p className="muted small" data-agile="version-absente">{plural(summary.unlinked, 'élément à finir est rangé', 'éléments à finir sont rangés')} dans une version absente de cette liste.</p>
      )}
      {summary.unplanned > 0 && summary.versions.length > 0 && (
        <p className="muted small" data-agile="sans-version">{plural(summary.unplanned, 'élément à finir n’a', 'éléments à finir n’ont')} pas de version prévue.</p>
      )}
    </section>
  );
}

function ForecastCell({ version: v, forecast: f, countLate }: { version: VersionTotals; forecast: VersionForecast | undefined; countLate: LateCounter }) {
  if (!f || v.items.length === 0) return <td data-total="fin-prevue">—</td>;
  const t = forecastTexts(f, f.lateDays > 0 ? countLate(v.date!, f.date!) : null);
  return (
    <td data-total="fin-prevue">
      {t.main}
      {t.late && (
        <small className="agile-forecast-late">
          <Sign kind="late" /> {t.late}
        </small>
      )}
      {t.notes.map((n) => (
        <small key={n} className="muted">
          {n}
        </small>
      ))}
    </td>
  );
}

function VersionItems({ version, def, config, ctx }: { version: VersionTotals; def: MethodDefinition; config: AgileConfig; ctx: ProjectContext }) {
  if (version.items.length === 0) return <p className="muted small">Aucun élément rangé dans cette version.</p>;
  return (
    <ul className="agile-items">
      {version.items.map((i) => {
        const points = pointsOf(i, carrierOf(config, i)!.pointsField);
        const facts = [findType(def, i.typeKey)?.label, points === null ? 'sans points' : pointsText(points, config.unit), findState(findWorkflow(def, i.typeKey), i.state)?.label, priorityLabel(def, i)];
        return (
          <li key={i.id}>
            <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)}>
              {i.ref} · {i.title}
            </button>{' '}
            <span className="muted small">— {facts.filter(Boolean).join(' · ')}</span>
          </li>
        );
      })}
    </ul>
  );
}
