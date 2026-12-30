/**
 * Section « Dépendances » de l'onglet RAID (audit US-035, FUN-06) : les dépendances qui touchent le projet, calculées par
 * `computeRaidDependencies` sur `portfolio.dependencies` (règle unique des conflits). « Ouverts » : les dépendances bloquantes ;
 * « Tous les états » : toutes. Les liens se posent et se retirent dans l'onglet « Dépendances » (bouton ci-dessous).
 */
import type { ApiError } from '../../api/client';
import type { DependencyEnd } from '../../../core/contracts/api/portfolio';
import type { UnreadableCount } from '../../../core/contracts/entities';
import { formatDateFr } from '../../../core/domain/dates';
import type { RaidDependencies } from '../../../core/raid/dependencies';
import { MoreRow, useSliced } from '../../components/slice-row';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { UncountedNotice } from '../../components/UncountedNotice';
import type { ProjectContext } from '../types';

function End({ ctx, end }: { ctx: ProjectContext; end: DependencyEnd }) {
  const here = end.projectId === ctx.project.id && end.nature === 'real' && !end.deleted;
  const label = `${end.ref} ${end.title}`;
  return (
    <span>
      {here ? (
        <button type="button" className="link-button" onClick={() => ctx.openItem(end.itemId)}>
          {label}
        </button>
      ) : (
        label
      )}
      {end.projectId !== ctx.project.id && <span className="muted small"> ({end.nature === 'replacement' ? 'non consultable ici' : `projet ${end.projectName}`})</span>}
      {end.deleted && <span className="muted small"> (supprimé)</span>}
    </span>
  );
}

export function RaidDependenciesSection(p: { ctx: ProjectContext; data: RaidDependencies | null; unreadable?: UnreadableCount[] | undefined; loading: boolean; error: ApiError | null }) {
  const { ctx, data } = p;
  const shown = data?.rows.length ?? 0;
  const rows = useSliced()(data?.rows ?? []);
  // D-1187 : aucune dépendance dans le projet : le titre et le bouton suffisent.
  const nothing = data?.total === 0;
  const manage = (
    <Button size="sm" variant="ghost" onClick={() => ctx.showTab('dependencies')}>
      Gérer les dépendances
    </Button>
  );
  return (
    <section className={nothing ? 'raid-block is-empty' : 'raid-block'} aria-labelledby="raid-dependencies-title" data-raid-section="dependencies">
      <div className="raid-head">
        <h2 id="raid-dependencies-title">
          Dépendances{' '}
          {data && <span className="muted small">({shown === data.total ? data.total : `${shown} sur ${data.total}`})</span>}
        </h2>
        {nothing && manage}
      </div>
      {!nothing && (
        <p className="small">
          {data ? `${plural(data.blocking, 'dépendance bloquante', 'dépendances bloquantes')} : un élément ouvert attend un élément qui n’est pas terminé. ` : ''}
          {manage}
        </p>
      )}
      <UncountedNotice counts={p.unreadable} />
      {p.loading && !data && <Spinner label="Lecture des dépendances…" />}
      {p.error && <ErrorBanner error={p.error} title="Impossible de lire les dépendances du projet." />}
      {data && !nothing && data.rows.length === 0 && <p className="muted small">Aucune dépendance dans cette sélection.</p>}
      {data && data.rows.length > 0 && (
        <div className="table-wrap">
          <table aria-label="Dépendances" className="table raid-table">
            <thead>
              <tr>
                <th scope="col">Élément qui attend</th>
                <th scope="col">Élément attendu</th>
                <th scope="col">État de l’élément attendu</th>
                <th scope="col">Échéance de l’élément attendu</th>
                <th scope="col">Bloquante</th>
                <th scope="col">Alertes</th>
              </tr>
            </thead>
            <tbody>
              {rows.shown.map((r) => (
                <tr key={r.linkId} data-dependency={`${r.waiting.ref}>${r.awaited.ref}`}>
                  <td>
                    <End ctx={ctx} end={r.waiting} />
                  </td>
                  <td>
                    <End ctx={ctx} end={r.awaited} />
                  </td>
                  <td>{r.awaited.deleted ? 'Supprimé' : r.awaited.stateLabel ?? <span className="muted">—</span>}</td>
                  <td>{r.awaited.due ? formatDateFr(r.awaited.due) : <span className="muted">—</span>}</td>
                  <td>{r.blocking ? <strong>Oui</strong> : 'Non'}</td>
                  <td>
                    {r.conflicts.length === 0 ? (
                      <span className="muted">—</span>
                    ) : (
                      <ul className="small">
                        {r.conflicts.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
              <MoreRow slice={rows} what="dépendances" span={6} />
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
