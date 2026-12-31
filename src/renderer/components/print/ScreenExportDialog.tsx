/**
 * Boîte « Exporter… » commune des écrans (BAO-16, UC-15, UC-21) : choix du format (PDF ou Excel), puis emplacement par
 * la fenêtre du système (`shell.chooseSaveTarget`), puis appel de la méthode d'export de l'écran (`onExport`). Le
 * serveur relit tout : la boîte n'envoie que des choix. Modèle : `TimelinePrintDialog.tsx`.
 *
 * `ScreenExportButton` : bouton « Exporter… » qui ouvre la boîte ; il porte `data-export` (attribut propre à chaque
 * écran, mode strict de Playwright).
 */
import { useState, type ReactNode } from 'react';
import type { ScreenExportFormat, ScreenExportResult } from '../../../core/contracts/api/documents-exports';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call, toApiError } from '../../api/client';
import { Button, Modal, Spinner } from '../ui';
import './print.css';

export const SCREEN_EXPORT_FORMATS_LABELS: Record<ScreenExportFormat, { label: string; detail: string; filter: string }> = {
  pdf: { label: 'PDF', detail: 'document à imprimer ou à joindre, format A4', filter: 'Document PDF' },
  xlsx: { label: 'Excel (.xlsx)', detail: 'classeur d’une feuille, valeurs en texte', filter: 'Classeur Excel' },
};

export const SCREEN_EXPORT_EXISTS = 'Un fichier porte déjà ce nom : il n’a pas été remplacé. Choisissez un autre nom ou confirmez le remplacement.';

export function screenExportDone(r: ScreenExportResult): string {
  const cut = r.truncated > 0 ? ` ${r.truncated === 1 ? 'Une cellule trop longue a été raccourcie' : `${r.truncated} cellules trop longues ont été raccourcies`} (32 767 caractères au plus).` : '';
  return `Fichier ${SCREEN_EXPORT_FORMATS_LABELS[r.format].label} écrit : ${r.path}.${cut}${r.leftOut ? ` ${r.leftOut}` : ''}`;
}

export interface ScreenExportProps {
  /** Titre de la boîte (« Exporter le tableau de bord »). */
  title: string;
  /** Ce qui sera exporté, dit à la personne. */
  intro: string;
  /** Promesses écrites sous l'introduction (contenu non repris…). */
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
  formatDetails?: Partial<Record<ScreenExportFormat, string>> | undefined;
  /** Choix propre à l'écran, sous le format (le mois des temps, D-636). */
  options?: ReactNode;
  /** Autre façon d'exporter, sous la boîte ; la choisir la ferme (dépôt automatique d'un rapport, D-1545). */
  other?: { label: string; onSelect: () => void } | undefined;
}

export function ScreenExportDialog({ title, intro, notes, fileStem, onExport, testId, formatDetails, options, other, onClose }: ScreenExportProps & { onClose: () => void }) {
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
          <Button onClick={onClose} data-export-close={testId}>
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
      {options}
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
      {other && (
        <p className="small">
          <button
            type="button"
            className="link-button"
            disabled={busy}
            onClick={() => {
              onClose();
              other.onSelect();
            }}
          >
            {other.label}
          </button>
        </p>
      )}
    </Modal>
  );
}

/** Bouton « Exporter… » et sa boîte. `size` : « sm » dans un tableau ou une fiche ; sur la ligne du titre, la taille des autres boutons. */
export function ScreenExportButton({ label = 'Exporter…', ariaLabel, size, ...props }: ScreenExportProps & { label?: string; ariaLabel?: string; size?: 'sm' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={size} onClick={() => setOpen(true)} data-export={props.testId} aria-label={ariaLabel}>
        {label}
      </Button>
      {open && <ScreenExportDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
