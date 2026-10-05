/**
 * Tableau du portefeuille : indicateurs par projet (selon la méthode de chaque projet) et synthèses avec leur règle.
 * Chaque valeur ouvre le projet source sur l'onglet pertinent ; « Non applicable » n'est jamais présenté comme 0.
 */
import type { ReactNode } from 'react';
import type { Indicator, PortfolioItemRef, PortfolioOverview, PortfolioProjectRow } from '../../../core/contracts/api/portfolio';
import { formatDateFr } from '../../../core/domain/dates';
import { formatAmount } from '../../../core/finance/format';
import { formatDateTime } from '../../components/ui';
import { NotApplicable, Rules, SourceLink, useOpenProject } from './shared';
import { plural } from '../../components/text';

const refsTitle = (items: PortfolioItemRef[]) => items.map((i) => `${i.ref} ${i.title}${i.date ? ` (${formatDateFr(i.date)})` : ''}`).join('\n');

function Cell<T>({ ind, render }: { ind: Indicator<T>; render: (v: T) => ReactNode }) {
  return <>{ind.applicable ? render(ind.value) : <NotApplicable reason={ind.reason} />}</>;
}

function CountLink({ row, k, one, many }: { row: PortfolioProjectRow; k: 'overdue' | 'blocked' | 'pendingDecisions'; one: string; many: string }) {
  return (
    <Cell
      ind={row[k]}
      render={(items) => (
        <SourceLink projectId={row.projectId} tab={row.tabs[k]} label={`${plural(items.length, one, many)} — ouvrir le projet ${row.name}`} title={items.length ? refsTitle(items) : undefined} testId={k}>
          <span className={items.length ? 'portfolio-alert' : ''}>{items.length}</span>
        </SourceLink>
      )}
    />
  );
}

function ProjectRow({ row }: { row: PortfolioProjectRow }) {
  const open = useOpenProject();
  const money = (n: number | null, c: string) => (n === null ? '—' : `${formatAmount(n)} ${c}`);
  return (
    <tr data-project={row.name}>
      <th scope="row">
        <button type="button" className="link-button" onClick={() => open(row.projectId, 'cockpit')}>
          {row.code ? `${row.code} — ` : ''}
          {row.name}
        </button>
        {row.status !== 'active' && <span className="portfolio-flag">{row.status === 'closed' ? 'Clôturé' : 'Archivé'}</span>}
      </th>
      <td className="small">
        {row.methodName} <span className="muted">v{row.methodVersion}</span>
      </td>
      <td>
        <Cell
          ind={row.phase}
          render={(p) => (
            <SourceLink projectId={row.projectId} tab={row.tabs.phase} label={`Phase : ${p.label} — ouvrir les phases du projet ${row.name}`} testId="phase">
              {p.label}
              {p.position !== null && <span className="muted small"> ({p.position}/{p.count})</span>}
            </SourceLink>
          )}
        />
      </td>
      <td>
        <Cell
          ind={row.nextMilestone}
          render={(m) =>
            m ? (
              <SourceLink projectId={row.projectId} tab={row.tabs.nextMilestone} label={`Prochain jalon : ${m.label}${m.date ? `, prévu le ${formatDateFr(m.date)}` : ''}${m.late ? ', date dépassée' : ''} — ouvrir le projet ${row.name}`} testId="milestone">
                {m.label}
                {m.date && <span className="muted small"> ({formatDateFr(m.date)})</span>}
                {m.late && <span className="portfolio-flag portfolio-flag-danger">Date dépassée</span>}
              </SourceLink>
            ) : (
              <span className="muted">Aucun</span>
            )
          }
        />
      </td>
      <td>
        <Cell
          ind={row.progress}
          render={(p) => (
            <SourceLink
              projectId={row.projectId}
              tab={row.tabs.progress}
              label={`Avancement ${p.ratio === null ? 'sans objet de travail' : `${Math.round(p.ratio * 100)} %`} — ouvrir le tableau de bord du projet ${row.name}`}
              title={p.byType.map((t) => `${t.label} : ${t.done} / ${t.counted}`).join('\n') || 'Aucun objet de travail'}
              testId="progress"
            >
              {p.ratio === null ? '—' : `${Math.round(p.ratio * 100)} %`}
              <span className="muted small"> ({p.done}/{p.counted})</span>
            </SourceLink>
          )}
        />
      </td>
      <td className="portfolio-num">
        <CountLink row={row} k="overdue" one="élément en retard" many="éléments en retard" />
      </td>
      <td className="portfolio-num">
        <CountLink row={row} k="blocked" one="élément bloqué" many="éléments bloqués" />
      </td>
      <td className="portfolio-num">
        <CountLink row={row} k="pendingDecisions" one="décision attendue" many="décisions attendues" />
      </td>
      <td>
        <Cell
          ind={row.risks}
          render={(r) => (
            <SourceLink
              projectId={row.projectId}
              tab={row.tabs.risks}
              label={`${plural(r.open, 'risque ouvert', 'risques ouverts')}${r.highest ? `, niveau le plus élevé ${r.highest.label}` : ''} — ouvrir les risques du projet ${row.name}`}
              title={r.items.length ? refsTitle(r.items) : undefined}
              testId="risks"
            >
              {r.highest ? (
                <span className="portfolio-level">
                  {r.highest.color && <span className="portfolio-dot" style={{ background: r.highest.color }} aria-hidden="true" />}
                  {r.highest.label} × {r.highest.count}
                </span>
              ) : (
                <span className="muted">Aucun coté</span>
              )}
              <span className="muted small"> · {plural(r.open, 'ouvert', 'ouverts')}</span>
            </SourceLink>
          )}
        />
      </td>
      <td>
        <Cell
          ind={row.budget}
          render={(b) => (
            <SourceLink
              projectId={row.projectId}
              tab={row.tabs.budget}
              label={`Budget prévu ${money(b.planned, b.currency)}, engagé ${money(b.committed, b.currency)}, réalisé ${money(b.actual, b.currency)}${b.overrun ? ', dépassement' : ''} — ouvrir le budget du projet ${row.name}`}
              title={b.alerts.join('\n') || undefined}
              testId="budget"
            >
              <span className="portfolio-budget small">
                <span>Prévu {money(b.planned, b.currency)}</span>
                <span>Engagé {money(b.committed, b.currency)}</span>
                <span>Réalisé {money(b.actual, b.currency)}</span>
              </span>
              {b.overrun && <span className="portfolio-flag portfolio-flag-danger">Dépassement</span>}
            </SourceLink>
          )}
        />
      </td>
      <td className="portfolio-num">
        <SourceLink projectId={row.projectId} tab={row.tabs.dependencies} label={`${plural(row.dependencyConflicts, 'dépendance en conflit', 'dépendances en conflit')} — ouvrir les dépendances du projet ${row.name}`} testId="dependencies">
          {row.dependencyConflicts ? <span className="portfolio-alert">⚠ {row.dependencyConflicts}</span> : '0'}
        </SourceLink>
      </td>
      <td className="small">
        {row.lastActivity ? (
          <SourceLink projectId={row.projectId} tab={row.tabs.lastActivity} label={`Dernière activité : ${row.lastActivity.summary} — ouvrir l’historique du projet ${row.name}`} testId="activity">
            {formatDateTime(row.lastActivity.at)}
            <span className="muted"> · {row.lastActivity.summary}</span>
          </SourceLink>
        ) : (
          <span className="muted">—</span>
        )}
      </td>
    </tr>
  );
}

export function IndicatorsPanel({ data }: { data: PortfolioOverview }) {
  const open = useOpenProject();
  const nameOf = (id: string) => data.rows.find((r) => r.projectId === id)?.name ?? id;
  return (
    <div className="portfolio-panel">
      {data.rows.length === 0 ? (
        <p className="muted">Aucun projet retenu par le filtre.</p>
      ) : (
        <div className="table-wrap">
          <table className="table portfolio-table" data-portfolio="projets">
            <caption className="sr-only">Indicateurs par projet</caption>
            <thead>
              <tr>
                <th scope="col">Projet</th>
                <th scope="col">Méthode</th>
                <th scope="col">Phase</th>
                <th scope="col">Prochain jalon</th>
                <th scope="col">Avancement</th>
                <th scope="col">En retard</th>
                <th scope="col">Bloqués</th>
                <th scope="col">Décisions attendues</th>
                <th scope="col">Risques</th>
                <th scope="col">Budget</th>
                <th scope="col">Dépendances en conflit</th>
                <th scope="col">Dernière activité</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <ProjectRow key={r.projectId} row={r} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section aria-labelledby="portfolio-totals-title">
        <h2 id="portfolio-totals-title" className="sr-only">
          Synthèses du portefeuille
        </h2>
        <div className="portfolio-totals">
          {data.totals.map((t) => (
            <div key={t.key} className="portfolio-total" data-total={t.key}>
              <h3>{t.label}</h3>
              <p className="portfolio-total-value">{t.value}</p>
              {/* Projets exclus de la synthèse : toujours visibles, hors du repli (MC69-U-5, contrat `exclusion`). */}
              {t.exclusion && <p className="small portfolio-exclusion">{t.exclusion}</p>}
              {/* R6 (chantier U, constat 24) : la règle de calcul reste lisible, repliée sous la valeur. */}
              <details className="muted small portfolio-rule">
                <summary>Comment est-ce calculé ?</summary>
                {t.rule}
              </details>
              {t.key !== 'projects' && t.projectIds.length > 0 && (
                <p className="small portfolio-sources">
                  Projets :{' '}
                  {t.projectIds.map((id, i) => (
                    <span key={id}>
                      {i > 0 && ', '}
                      <button type="button" className="link-button" onClick={() => open(id, 'cockpit')}>
                        {nameOf(id)}
                      </button>
                    </span>
                  ))}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
      {data.excluded.count > 0 && (
        <p className="muted small">
          {plural(data.excluded.count, 'projet clôturé ou archivé exclu', 'projets clôturés ou archivés exclus')} par le filtre.
        </p>
      )}
      <Rules rules={data.rules} />
    </div>
  );
}
