/**
 * « Versions » dans « Suivi des sprints » (D-803) : pour chaque version, ce qui est prévu, fait, et ce qu'il reste à finir avant de la livrer,
 * anomalies comprises. Un clic ouvre la fiche. Rien ne s'affiche quand la méthode ne désigne pas de type de version.
 */
import { useMemo } from 'react';
import type { AgileConfig } from '../../../core/agile/config';
import { carrierOf, priorityLabel } from '../../../core/agile/plan';
import { pointsOf } from '../../../core/agile/sprints';
import { computeVersions, type VersionTotals } from '../../../core/agile/versions';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { plural } from '../../components/text';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { openText, pointsText, sprintName } from './agile-texts';

export function VersionsSection({ ctx, config }: { ctx: ProjectContext; config: AgileConfig }) {
  const def = ctx.method.definition;
  const summary = useMemo(() => computeVersions(def, config, ctx.items), [def, config, ctx.items]);
  if (!summary) return null;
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
                  <th scope="col">Version</th>
                  <th scope="col">Date visée</th>
                  <th scope="col">Statut</th>
                  <th scope="col" className="agile-num">Prévu</th>
                  <th scope="col" className="agile-num">Fait</th>
                  <th scope="col" className="agile-num">Restant</th>
                  <th scope="col">Encore à finir</th>
                </tr>
              </thead>
              <tbody>
                {summary.versions.map((v) => (
                  <tr key={v.id} data-version={v.ref}>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => ctx.openItem(v.id)}>
                        {sprintName(v)}
                      </button>
                    </th>
                    <td>{formatDateFr(v.date) || '—'}</td>
                    <td>
                      <StateBadge workflow={findWorkflow(def, config.versionType!)} state={v.state} />
                    </td>
                    <td className="agile-num" data-total="prevu">{pointsText(v.planned, unit)}</td>
                    <td className="agile-num" data-total="fait">{pointsText(v.completed, unit)}</td>
                    <td className="agile-num" data-total="restant">{pointsText(v.remaining, unit)}</td>
                    <td data-total="a-finir">{v.items.length === 0 ? 'Aucun élément rangé' : openText(labelled(v))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {summary.versions.map((v) => (
            <details key={v.id} className="agile-sprint-items">
              <summary>
                Éléments de {sprintName(v)} ({plural(v.items.length, 'élément', 'éléments', 'aucun élément')})
              </summary>
              <VersionItems version={v} def={def} config={config} ctx={ctx} />
            </details>
          ))}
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
