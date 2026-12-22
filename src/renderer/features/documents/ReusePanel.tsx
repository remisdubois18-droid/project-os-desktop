/**
 * Panneau « Reprendre depuis » de la fenêtre de génération (UC-25, UC-27, UC-28 ; B3). Montre, avant « Générer », ce qui
 * sera repris d'un document existant, ce qui manque, ce qui diffère et ce qui ne peut pas l'être. Rien n'est repris qui ne
 * soit affiché ici. Présentation seulement : le plan est calculé par le serveur (`documents.reusePlan`), l'état (choix,
 * cases cochées) reste à `GenerateDialog.tsx`. Les données du projet ne sont jamais modifiées par la reprise.
 */
import type { DocumentSummary, ReuseLine, ReusePlan, ReuseSources, ReuseState } from '../../../core/contracts/api/documents';
import { REUSE_STATE_LABELS } from '../../../core/documents/reuse';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { ApiError } from '../../api/client';
import { ErrorBanner, FormField, Spinner } from '../../components/ui';
import { plural } from '../../components/text';
import './reuse.css';

export type ReuseMode = 'none' | 'previous' | 'project' | 'other_project';

export const REUSE_TITLE = 'Reprendre les valeurs d’un autre document (facultatif)';
export const REUSE_OPTIONS: Record<ReuseMode, string> = {
  none: 'Ne rien reprendre',
  previous: 'La version précédente de ce document',
  project: 'Un autre document de ce projet',
  other_project: 'Un document d’un autre projet de la même méthode',
};
export const NO_OTHER_SOURCE = 'Aucun autre projet de la même méthode ne contient de document que vous puissiez lire.';
export const OTHER_PROJECT_FIRST = 'Choisissez d’abord un projet d’origine.';
export const REUSE_REMINDER =
  'Rien n’est repris sans que vous le voyiez ici. Les données du projet ne sont pas modifiées : pour qu’une valeur devienne la donnée du projet, utilisez « Reporter dans la donnée » dans les écarts du document.';

/** Phrase de synthèse : les nombres par état, accordés par `plural`. */
export function reuseSummary(lines: readonly ReuseLine[]): string {
  const n = (s: ReuseState) => lines.filter((l) => l.state === s).length;
  const parts = [
    n('will') && `${plural(n('will'), 'valeur sera reprise', 'valeurs seront reprises')}`,
    n('differs') && `${plural(n('differs'), 'valeur diffère', 'valeurs diffèrent')}`,
    n('same') && `${plural(n('same'), 'valeur est déjà identique', 'valeurs sont déjà identiques')}`,
    n('missing') && `${plural(n('missing'), 'valeur manque dans le document d’origine', 'valeurs manquent dans le document d’origine')}`,
    n('cannot') && `${plural(n('cannot'), 'valeur ne peut pas être reprise', 'valeurs ne peuvent pas être reprises')}`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(', ')}.` : 'Aucune valeur à reprendre.';
}

/** Plan de reprise demandé au serveur ; `null` tant qu'aucun choix de reprise n'est fait. */
export function useReusePlan(p: { projectId: string; templateId: string | undefined; templateVersion: number | undefined; documentId: string | undefined; fromDocumentId: string | null }) {
  return useQuery<ReusePlan | null>(
    () =>
      p.fromDocumentId && p.templateId
        ? call('documents.reusePlan', {
            projectId: p.projectId,
            templateId: p.templateId,
            ...(p.templateVersion ? { templateVersion: p.templateVersion } : {}),
            fromDocumentId: p.fromDocumentId,
            ...(p.documentId ? { documentId: p.documentId } : {}),
          })
        : Promise.resolve(null),
    [p.projectId, p.templateId, p.templateVersion, p.documentId, p.fromDocumentId],
    () => false,
  );
}

function Lines({ title, lines, checked, onToggle, idPrefix }: { title: string; lines: readonly ReuseLine[]; checked: ReadonlySet<string>; onToggle: (line: ReuseLine, on: boolean) => void; idPrefix: string }) {
  if (lines.length === 0) return null;
  return (
    <>
      <p className="reuse-group">{title}</p>
      <table aria-label={title} className="reuse-table">
        <thead>
          <tr>
            <th scope="col">Reprendre</th>
            <th scope="col">Valeur</th>
            <th scope="col">État</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const id = `${idPrefix}-${l.kind}-${l.key}`;
            return (
              <tr key={`${l.kind}:${l.key}`} data-reuse-line={l.key} data-reuse-state={l.state}>
                <td>
                  {l.carriable ? (
                    <label className="checkbox">
                      <input id={id} type="checkbox" checked={checked.has(`${l.kind}:${l.key}`)} onChange={(e) => onToggle(l, e.target.checked)} />
                      {l.label}
                    </label>
                  ) : (
                    <span>{l.label}</span>
                  )}
                </td>
                <td>
                  {l.shown ?? '—'}
                  {l.kind === 'slot' && l.dataValue !== null && l.state !== 'same' && <span className="muted small"> (données du projet : {l.dataValue})</span>}
                </td>
                <td>
                  <span className={`reuse-state reuse-state-${l.state}`}>{REUSE_STATE_LABELS[l.state]}</span>
                  <p className="small muted reuse-note">{l.reason}</p>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

export function ReusePanel({
  modes,
  mode,
  onMode,
  documents,
  fromDocumentId,
  onSource,
  plan,
  loading,
  error,
  checked,
  onToggle,
  hiddenCount,
  idPrefix = 'documents-reuse',
  otherSources,
  otherLoading = false,
  fromProjectId = null,
  onProject,
}: {
  modes: readonly ReuseMode[];
  mode: ReuseMode;
  onMode: (m: ReuseMode) => void;
  documents: readonly DocumentSummary[];
  fromDocumentId: string | null;
  onSource: (id: string | null) => void;
  plan: ReusePlan | null | undefined;
  loading: boolean;
  error: ApiError | null;
  checked: ReadonlySet<string>;
  onToggle: (line: ReuseLine, on: boolean) => void;
  /** Valeurs reprises placées dans la section repliée « Autres informations » (comptées ici, jamais reprises en silence). */
  hiddenCount: number;
  idPrefix?: string;
  /** Troisième mode (B4) : documents d'autres projets de la même méthode que le compte lit. */
  otherSources?: ReuseSources | null;
  otherLoading?: boolean;
  fromProjectId?: string | null;
  onProject?: (id: string | null) => void;
}) {
  const otherProjects = otherSources?.projects ?? [];
  const chosenProject = otherProjects.find((p) => p.id === fromProjectId) ?? null;
  const lines = plan ? [...plan.fields, ...plan.slots] : [];
  return (
    <section className="reuse-panel" data-reuse-panel aria-labelledby={`${idPrefix}-title`}>
      <h3 id={`${idPrefix}-title`}>{REUSE_TITLE}</h3>
      <FormField label="Reprendre depuis" htmlFor={`${idPrefix}-mode`}>
        <select id={`${idPrefix}-mode`} value={mode} onChange={(e) => onMode(e.target.value as ReuseMode)}>
          {modes.map((m) => (
            <option key={m} value={m}>
              {REUSE_OPTIONS[m]}
            </option>
          ))}
        </select>
      </FormField>
      {mode === 'project' && (
        <FormField label="Document d’origine" htmlFor={`${idPrefix}-source`}>
          <select id={`${idPrefix}-source`} value={fromDocumentId ?? ''} onChange={(e) => onSource(e.target.value || null)}>
            <option value="">— Choisir un document —</option>
            {documents.map((d) => (
              <option key={d.item.id} value={d.item.id}>
                {d.item.ref} — {d.item.title}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {mode === 'other_project' && otherLoading && <Spinner />}
      {mode === 'other_project' && !otherLoading && otherSources && otherProjects.length === 0 && (
        <p className="small muted" role="status" data-reuse-no-source>
          {NO_OTHER_SOURCE}
        </p>
      )}
      {mode === 'other_project' && otherProjects.length > 0 && (
        <>
          <FormField label="Projet d’origine" htmlFor={`${idPrefix}-project`}>
            <select id={`${idPrefix}-project`} value={fromProjectId ?? ''} onChange={(e) => onProject?.(e.target.value || null)}>
              <option value="">— Choisir un projet —</option>
              {otherProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Document d’origine" htmlFor={`${idPrefix}-source`}>
            <select
              id={`${idPrefix}-source`}
              value={fromDocumentId ?? ''}
              disabled={!chosenProject}
              aria-describedby={chosenProject ? undefined : `${idPrefix}-source-why`}
              onChange={(e) => onSource(e.target.value || null)}
            >
              <option value="">— Choisir un document —</option>
              {(chosenProject?.documents ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.ref} — {d.title}
                </option>
              ))}
            </select>
          </FormField>
          {!chosenProject && (
            <p id={`${idPrefix}-source-why`} className="small muted" data-reuse-source-why>
              {OTHER_PROJECT_FIRST}
            </p>
          )}
          {(otherSources?.more ?? 0) > 0 && (
            <p className="small muted" data-reuse-more>
              {plural(otherSources!.more, 'autre projet n’est pas montré', 'autres projets ne sont pas montrés')}.
            </p>
          )}
          {chosenProject && chosenProject.more > 0 && (
            <p className="small muted" data-reuse-more-docs>
              {plural(chosenProject.more, 'autre document n’est pas montré', 'autres documents ne sont pas montrés')}.
            </p>
          )}
        </>
      )}
      {mode === 'other_project' && otherSources?.partial && (
        <p className="small muted" role="status" data-reuse-partial>
          La liste est peut-être incomplète.
        </p>
      )}
      {mode !== 'none' && loading && <Spinner />}
      {mode !== 'none' && error && <ErrorBanner error={error} />}
      {mode !== 'none' && plan && !error && (
        <>
          <p className="reuse-summary" data-reuse-summary role="status">
            {plan.mode === 'other_project' ? 'Depuis un document d’un autre projet' : `Depuis ${plan.fromRef}`}
            {plan.fromVersion !== null ? ` (version ${plan.fromVersion})` : ''} : {reuseSummary(lines)}
          </p>
          {hiddenCount > 0 && (
            <p className="reuse-summary small" data-reuse-hidden>
              {plural(hiddenCount, 'valeur reprise est dans', 'valeurs reprises sont dans')} « Autres informations (facultatif) », plus bas dans cette fenêtre.
            </p>
          )}
          {plan.notes.map((n) => (
            <p key={n} className="small muted" data-reuse-note>
              {n}
            </p>
          ))}
          <Lines title="Champs du document" lines={plan.fields} checked={checked} onToggle={onToggle} idPrefix={idPrefix} />
          <Lines title="Valeurs saisies dans le fichier" lines={plan.slots} checked={checked} onToggle={onToggle} idPrefix={idPrefix} />
        </>
      )}
      <p className="small muted reuse-reminder">{REUSE_REMINDER}</p>
    </section>
  );
}
