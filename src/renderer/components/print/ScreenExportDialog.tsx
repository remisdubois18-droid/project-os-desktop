/**
 * Boîte « Exporter… » commune des écrans (BAO-16, UC-15, UC-21) : choix du format (PDF ou Excel), puis emplacement par
 * la fenêtre du système (`shell.chooseSaveTarget`), puis appel de la méthode d'export de l'écran (`onExport`). Le
 * serveur relit tout sous les droits du compte : la boîte n'envoie que des choix. Modèle : `TimelinePrintDialog.tsx`.
 *
 * `ScreenExportButton` : bouton « Exporter… » qui ouvre la boîte ; il porte `data-export` (attribut propre à chaque
 * écran, mode strict de Playwright) et n'est montré que si le compte a le droit d'exporter (`permissionFor`, aucun refus
 * inscrit au Journal).
 */
import { useState } from 'react';
import type { ScreenExportFormat, ScreenExportResult } from '../../../core/contracts/api/documents-exports';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { permissionFor } from '../permissions';
import { Button, Modal, Spinner } from '../ui';
import './print.css';

export const SCREEN_EXPORT_FORMATS_LABELS: Record<ScreenExportFormat, { label: string; detail: string; filter: string }> = {
  pdf: { label: 'PDF', detail: 'document à imprimer ou à joindre, format A4', filter: 'Document PDF' },
  xlsx: { label: 'Excel (.xlsx)', detail: 'classeur d’une feuille, valeurs en texte', filter: 'Classeur Excel' },
};

export const SCREEN_EXPORT_EXISTS = 'Un fichier porte déjà ce nom : il n’a pas été remplacé. Choisissez un autre nom ou confirmez le remplacement.';

export function screenExportDone(r: ScreenExportResult): string {
  const cut = r.truncated > 0 ? ` ${r.truncated === 1 ? 'Une cellule trop longue a été raccourcie' : `${r.truncated} cellules trop longues ont été raccourcies`} (32 767 caractères au plus).` : '';
  return `Fichier ${SCREEN_EXPORT_FORMATS_LABELS[r.format].label} écrit : ${r.path}.${cut}`;
}

export interface ScreenExportProps {
  /** Titre de la boîte (« Exporter le tableau de bord »). */
  title: string;
  /** Ce qui sera exporté, dit à la personne. */
  intro: string;
  /** Promesses écrites sous l'introduction (lecture des droits, contenu non repris…). */
  notes?: string[];
  /** Nom de fichier proposé, sans extension. */
  fileStem: string;
  /** Appel de la méthode d'export de l'écran. */
  onExport: (format: ScreenExportFormat, target: { path: string; replaceConfirmed: boolean }) => Promise<ScreenExportResult>;
  /** Attribut propre à l'écran (`dashboard`, `portfolio`). */
  testId: string;
  /**
   * Détail d'un format, facultatif, qui remplace celui de `SCREEN_EXPORT_FORMATS_LABELS` pour cet écran (demande D3 de
   * BAO-8 : le budget en `.xlsx` écrit des cellules typées, CH-160, et ne doit pas dire « valeurs en texte »).
   */
  formatDetails?: Partial<Record<ScreenExportFormat, string>>;
}

export function ScreenExportDialog({ title, intro, notes, fileStem, onExport, testId, formatDetails, onClose }: ScreenExportProps & { onClose: () => void }) {
  const [format, setFormat] = useState<ScreenExportFormat>('pdf');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const info = SCREEN_EXPORT_FORMATS_LABELS[format];
      const target = await call('shell.chooseSaveTarget', { title, defaultPath: `${portableFileName(fileStem, 'Export', 120)}.${format}`, filters: [{ name: info.filter, extensions: [format] }] });
      if (!target) return;
      setDone(screenExportDone(await onExport(format, target)));
    } catch (e) {
      const err = toApiError(e);
      setError(err.code === 'CONFLICT' ? SCREEN_EXPORT_EXISTS : err.message || 'L’export n’a pas pu être fait.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        done === null ? (
          <>
            <Button onClick={onClose}>Annuler</Button>
            <Button variant="primary" onClick={() => void run()} disabled={busy} aria-busy={busy} data-autofocus="" data-export-submit={testId}>
              Exporter
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onClose} data-export-close={testId}>
            Fermer
          </Button>
        )
      }
    >
      <p className="muted">{intro}</p>
      <fieldset className="screen-export-formats" data-export-formats={testId}>
        <legend>Format du fichier</legend>
        {(['pdf', 'xlsx'] as const).map((f) => (
          <label key={f} className="checkbox">
            <input type="radio" name={`export-format-${testId}`} value={f} checked={format === f} onChange={() => setFormat(f)} disabled={busy} />
            {SCREEN_EXPORT_FORMATS_LABELS[f].label} <span className="muted small">— {formatDetails?.[f] ?? SCREEN_EXPORT_FORMATS_LABELS[f].detail}</span>
          </label>
        ))}
      </fieldset>
      {notes && notes.length > 0 && (
        <ul className="small muted">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {busy && <Spinner label="Export en cours…" />}
      <div role="status" aria-live="polite">
        {done && <p data-export-done={testId}>{done}</p>}
      </div>
      {error && (
        <p className="banner banner-error" role="alert" data-export-error={testId}>
          {error}
        </p>
      )}
    </Modal>
  );
}

/** Bouton « Exporter… » : montré seulement si le compte a le droit d'appeler `method` (aucun appel refusé). */
export function ScreenExportButton({ method, projectId, ...props }: ScreenExportProps & { method: string; projectId?: string | null }) {
  const [open, setOpen] = useState(false);
  const allowed = useQuery(() => permissionFor(method, projectId ?? null).then((p) => p === 'yes'), [method, projectId ?? null]);
  if (allowed.data !== true) return null;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} data-export={props.testId}>
        Exporter…
      </Button>
      {open && <ScreenExportDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
