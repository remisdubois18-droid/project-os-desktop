/**
 * Onglet « Analyses » d'un projet (BAO-22) : liste des analyses, création (sortes livrées), éditeur par sorte, archivage et
 * restauration (jamais de suppression). Lecture seule sans bouton si le compte n'a pas le droit d'écrire ou si le projet
 * n'est pas modifiable ; aucune lecture « pour voir » (voir `data.ts`).
 */
import { useId, useState } from 'react';
import { ANALYSIS_KIND_LABELS, type AnalysisKind } from '../../../core/analyses/model';
import type { AnalysisRecord } from '../../../core/contracts/api/analyses';
import { formatDateFr } from '../../../core/domain/dates';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ANALYSES_EMPTY, ANALYSES_INTRO, ANALYSES_NO_READ, ANALYSES_READ_ONLY, creatableKinds, defaultTitle } from './analyses-text';
import { loadAnalyses } from './data';
import { AnalysisEditor } from './editors';

export function AnalysesTab({ ctx }: { ctx: ProjectContext }) {
  const project = ctx.project;
  const [showArchived, setShowArchived] = useState(false);
  const view = useQuery(
    () => loadAnalyses(project, showArchived),
    [project.id, project.status, project.copy, project.handedBack?.at, showArchived],
    (n) => n.some((x) => x.entityKind === 'analysis' || x.entityKind.startsWith('access_') || x.entityKind === 'workspace' || x.entityKind === 'project'),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const creatable = creatableKinds();
  const [kind, setKind] = useState<AnalysisKind>(creatable[0]!.kind);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const kindId = useId();

  if (view.loading && !view.data) return <Spinner />;
  if (view.error && !view.data) return <ErrorBanner error={view.error} />;
  const records = view.data?.records ?? null;
  const canWrite = view.data?.canWrite === true;

  if (records === null) {
    return (
      <div className="analyses" data-analyses="racine">
        <p className="muted" role="note" data-analyses="sans-lecture">
          {ANALYSES_NO_READ}
        </p>
      </div>
    );
  }

  const selected: AnalysisRecord | null = records.find((r) => r.id === selectedId) ?? null;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await call('analysis.create', { projectId: project.id, kind, title: defaultTitle(kind) });
      setSelectedId(r.id);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="analyses" data-analyses="racine">
      <aside className="analyses-side" aria-label="Analyses du projet">
        <h2>Analyses du projet</h2>
        <p className="small muted">{ANALYSES_INTRO}</p>
        <ErrorBanner error={view.error} />
        {records.length === 0 ? (
          <p className="small muted" data-analyses="vide">
            {ANALYSES_EMPTY}
          </p>
        ) : (
          <ul className="analyses-list" data-analyses="liste">
            {records.map((r) => (
              <li key={r.id}>
                <button type="button" className="analyses-item" aria-current={r.id === selectedId} onClick={() => setSelectedId(r.id)} data-analysis-id={r.id}>
                  <span className="analyses-item-title">{r.title}</span>
                  <span className="small muted">
                    {ANALYSIS_KIND_LABELS[r.kind]} · modifiée le {formatDateFr(r.updatedAt.slice(0, 10))}
                  </span>
                  {r.archived && <Badge>archivée</Badge>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className="small">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Afficher les archivées
        </label>
        {canWrite ? (
          <div className="analyses-new" data-analyses="nouvelle">
            <label htmlFor={kindId}>Nouvelle analyse</label>
            <div className="analyses-row">
              <select id={kindId} value={kind} onChange={(e) => setKind(e.target.value as AnalysisKind)}>
                {creatable.map((k) => (
                  <option key={k.kind} value={k.kind}>
                    {k.label}
                  </option>
                ))}
              </select>
              <Button size="sm" disabled={busy} onClick={() => void create()}>
                Créer
              </Button>
            </div>
          </div>
        ) : (
          <p className="small muted" role="note" data-analyses="lecture-seule">
            {ANALYSES_READ_ONLY}
          </p>
        )}
        <ErrorBanner error={error} />
      </aside>
      <section className="analyses-main" aria-label="Analyse">
        {selected ? (
          <AnalysisEditor key={`${selected.id}:${selected.rev}`} ctx={ctx} record={selected} canWrite={canWrite} />
        ) : (
          <p className="muted">{records.length > 0 ? 'Choisissez une analyse dans la liste.' : canWrite ? 'Créez une première analyse.' : ANALYSES_EMPTY}</p>
        )}
      </section>
    </div>
  );
}
