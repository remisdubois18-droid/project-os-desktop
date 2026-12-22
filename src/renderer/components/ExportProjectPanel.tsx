/**
 * Panneau « Exporter le projet » (T9c, UC-03 partiel) : le fichier du projet de F1A/F1B, rangé où la personne le choisit, **signé par ce poste** et **en
 * clair**. L'avertissement est affiché AVANT le clic (le clic vaut accord) ; l'emplacement vient de `shell.chooseSaveTarget`, puis `projectfile.build`
 * est appelé tel quel (jamais d'écrasement, hors du dossier de l'espace). Aucun second format. Le panneau vit dans `components/` parce
 * que `features/projects` n'importe pas `features/sharing` : le menu du tableau (fenêtre) et la page Partage (section) le montent tous deux.
 * L'export est refusé pendant un prêt ou après un don.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { ProjectSummary } from '../../core/contracts/entities';
import { portableFileName } from '../../core/domain/archive-paths';
import { call, toApiError, type ApiError } from '../api/client';
import { useQuery } from '../api/hooks';
import { ReadFailed } from './query-state';
import { Button, FormField, Spinner } from './ui';
import {
  EXPORT_BUSY, EXPORT_DIALOG_TITLE, EXPORT_PICK_PROJECT, EXPORT_SECTION_TITLE, EXPORT_EXISTS, EXPORT_FAILED, EXPORT_FILE_TYPE, EXPORT_INTRO, EXPORT_LENT, EXPORT_NOT_INCLUDED, EXPORT_PLAIN_MORE, EXPORT_PLAIN_WARNING, EXPORT_SIGNED, EXPORT_SUBMIT,
  exportDefaultName, exportResultView, type ExportedView,
} from './export-project-messages';

export interface ExportOffer {
  /** Relais non lus : l'écran le dit et propose de réessayer. */
  failure?: { error: ApiError; retry: () => void };
  /** Les relais sont lus. */
  ready: boolean;
  /** Le projet est prêté ou donné depuis ce poste (relais ouvert) : l'export est refusé. */
  lent: boolean;
}

const NONE: ExportOffer = { ready: false, lent: false };

/** Le projet est-il prêté ou donné depuis ce poste ? `skip` : rien n'est lu (`ready` reste faux). */
export function useExportOffer(projectId: string, skip = false): ExportOffer {
  const q = useQuery(
    async (): Promise<ExportOffer> => {
      if (skip) return NONE;
      const relays = (await call('projectfile.relays', {})) as { projectId: string; role: string; state: string }[];
      return { ready: true, lent: relays.some((r) => r.projectId === projectId && r.role === 'gave' && r.state === 'open') };
    },
    [projectId, skip],
  );
  return q.error ? { ...(q.data ?? NONE), failure: { error: q.error, retry: q.reload } } : (q.data ?? NONE);
}

export function ExportProjectPanel({ projectId, projectName, onExported, focusSubmit }: { projectId: string; projectName: string; onExported?: () => void; focusSubmit?: boolean }) {
  const offer = useExportOffer(projectId);
  const submit = useRef<HTMLParagraphElement>(null);
  // Dans une fenêtre, les relais se lisent après son ouverture : le bouton prend le focus dès qu'il existe (une fois).
  const shown = offer.ready && !offer.lent;
  useEffect(() => {
    if (focusSubmit && shown) submit.current?.querySelector('button')?.focus();
  }, [focusSubmit, shown]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ExportedView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const exportNow = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const target = await call('shell.chooseSaveTarget', { title: EXPORT_DIALOG_TITLE, defaultPath: exportDefaultName(portableFileName(projectName, 'Projet', 120)), filters: [{ name: EXPORT_FILE_TYPE, extensions: ['posprojet'] }] });
      if (!target) return;
      const result = await call('projectfile.build', { projectId, filePath: target.path, plain: true });
      setDone(exportResultView(result, projectName));
      onExported?.();
    } catch (e) {
      const err = toApiError(e);
      setError(err.code === 'CONFLICT' ? EXPORT_EXISTS : err.message || EXPORT_FAILED);
    } finally {
      setBusy(false);
    }
  };

  if (!offer.ready) return offer.failure ? <ReadFailed what="l’état du prêt de ce projet" error={offer.failure.error} onRetry={offer.failure.retry} /> : <Spinner />;
  return (
    <div data-testid="export-project-panel">
      <p className="muted">{EXPORT_INTRO}</p>
      <p className="sharing-plain" role="note" data-testid="export-project-warning">
        <strong>{EXPORT_PLAIN_WARNING}</strong> {EXPORT_PLAIN_MORE} {EXPORT_SIGNED} {EXPORT_NOT_INCLUDED}
      </p>
      {offer.lent ? (
        <p className="banner banner-warning" role="note" data-testid="export-project-lent">
          {EXPORT_LENT}
        </p>
      ) : (
        <p ref={submit}>
          <Button variant="primary" onClick={() => void exportNow()} disabled={busy} aria-busy={busy} data-testid="export-project-submit">
            {EXPORT_SUBMIT}
          </Button>
        </p>
      )}
      {busy && <Spinner label={EXPORT_BUSY} />}
      <div role="status" aria-live="polite">
        {done && (
          <div tabIndex={-1} className="sharing-result" data-testid="export-project-done">
            <p>{done.headline}</p>
            <ul>
              {done.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {error && (
        <div tabIndex={-1} className="banner banner-error" role="alert" data-testid="export-project-error">
          {error}
        </div>
      )}
    </div>
  );
}

/** Section de la page Partage : « Exporter un projet dans un fichier » pour **tout** projet (pas seulement un tableau). */
export function ExportProjectSection({ projects }: { projects: ProjectSummary[] | undefined }) {
  const fieldId = useId();
  const [projectId, setProjectId] = useState('');
  const chosen = projects?.find((p) => p.id === projectId);
  return (
    <section aria-labelledby="sharing-export-title" className="sharing-block" data-testid="export-project-section">
      <h2 id="sharing-export-title">{EXPORT_SECTION_TITLE}</h2>
      <FormField label={EXPORT_PICK_PROJECT} htmlFor={fieldId}>
        <select id={fieldId} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">Choisir un projet…</option>
          {(projects ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.code ? ` (${p.code})` : ''}
            </option>
          ))}
        </select>
      </FormField>
      {chosen && <ExportProjectPanel key={chosen.id} projectId={chosen.id} projectName={chosen.name} />}
    </section>
  );
}
