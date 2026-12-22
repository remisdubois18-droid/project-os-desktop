/**
 * Comparer deux projets (SM-26, E18, ARB-R-14) : ce que chacun attend, et « ce qui change entre leurs versions » quand ils suivent la même méthode.
 * Lecture seule : trois lectures déjà offertes par projet (`projects.get`, `phases.overview`) et `projects.list` pour choisir l'autre projet ; le calcul est
 * pur (`core/domain/projects-compare`). Aucune écriture, aucune décision ; une lecture qui échoue le dit et ne bloque rien.
 */
import { useState } from 'react';
import type { Project } from '../../../core/contracts/entities';
import { compareProjects, type CompareSide } from '../../../core/domain/projects-compare';
import { CHANGES, changeLines, limitNote, summaryLine } from '../../../core/studio/diff';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';

/** Un projet lu en entier pour la comparaison : sa méthode et l'obligation effective de ses attendus. */
async function readSide(id: string): Promise<CompareSide> {
  const [detail, overview] = await Promise.all([call('projects.get', { id }), call('phases.overview', { projectId: id })]);
  return {
    name: detail.project.name,
    methodName: detail.method.name,
    methodKey: detail.project.methodKey,
    version: detail.project.methodVersion,
    definition: detail.method.definition,
    expected: overview.expected,
  };
}

export function ProjectsCompare({ project, onClose }: { project: Project; onClose: () => void }) {
  const projects = useQuery(() => call('projects.list', {}), []);
  const [otherId, setOtherId] = useState('');
  const others = (projects.data ?? []).filter((p) => p.id !== project.id);
  const comparison = useQuery(
    async () => {
      if (!otherId) return null;
      const [a, b] = await Promise.all([readSide(project.id), readSide(otherId)]);
      return { a, b, result: compareProjects(a, b) };
    },
    [project.id, otherId],
  );
  const c = comparison.data;

  return (
    <Modal title="Comparer avec un autre projet" onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <ErrorBanner error={projects.error ?? comparison.error} />
      <FormField label={`Comparer « ${project.name} » avec`} htmlFor="compare-other">
        <select id="compare-other" value={otherId} onChange={(e) => setOtherId(e.target.value)}>
          <option value="">Choisir un projet…</option>
          {others.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>
      {comparison.loading && otherId && !c && <Spinner />}
      {c && (
        <div data-compare>
          <table aria-label="Comparaison des deux projets" className="table">
            <thead>
              <tr>
                <th scope="col"> </th>
                <th scope="col">{c.a.name}</th>
                <th scope="col">{c.b.name}</th>
              </tr>
            </thead>
            <tbody>
              {c.result.rows.map((r) => (
                <tr key={r.key} data-compare-row={r.key}>
                  <th scope="row">{r.label}</th>
                  <td>{r.a}</td>
                  <td>{r.same ? 'les mêmes' : r.b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p data-compare-note>{c.result.note}</p>
          {c.result.changes && (
            <section className="studio-changes" data-compare-changes aria-labelledby="compare-changes-title">
              <h3 id="compare-changes-title">{CHANGES.title}</h3>
              <p data-changes-summary>{summaryLine(c.result.changes)}</p>
              {changeLines(c.result.changes).length > 0 && (
                <details>
                  <summary>{CHANGES.detail}</summary>
                  <ul>
                    {changeLines(c.result.changes).map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                </details>
              )}
              {limitNote(c.result.changes) && <p className="muted small">{limitNote(c.result.changes)}</p>}
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
