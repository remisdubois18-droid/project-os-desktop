/**
 * Panneau « Reprendre depuis » de la fenêtre de génération (UC-25, UC-27, UC-28 ; B3). Montre, avant « Générer », ce qui
 * sera repris d'un document existant, ce qui manque, ce qui diffère et ce qui ne peut pas l'être. Rien n'est repris qui ne
 * soit affiché ici. Présentation seulement : le plan est calculé par le serveur (`documents.reusePlan`), l'état (choix,
 * cases cochées) reste à `GenerateDialog.tsx`. Les données du projet ne sont jamais modifiées par la reprise.
 */
import type { DocumentSummary, ReuseLine, ReusePlan, ReuseState } from '../../../core/contracts/api/documents';
import { REUSE_STATE_LABELS } from '../../../core/documents/reuse';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { ApiError } from '../../api/client';
import { ErrorBanner, FormField, Spinner } from '../../components/ui';
import { plural } from '../../components/text';
import './reuse.css';

export type ReuseMode = 'none' | 'previous' | 'project';

export const REUSE_TITLE = 'Reprendre les valeurs d’un autre document (facultatif)';
export const REUSE_OPTIONS: Record<ReuseMode, string> = {
  none: 'Ne rien reprendre',
  previous: 'La version précédente de ce document',
  project: 'Un autre document de ce projet',
};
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
      <table className="reuse-table">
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
}) {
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
      {mode !== 'none' && loading && <Spinner />}
      {mode !== 'none' && error && <ErrorBanner error={error} />}
      {mode !== 'none' && plan && !error && (
        <>
          <p className="reuse-summary" data-reuse-summary role="status">
            Depuis {plan.fromRef}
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
