/**
 * Fenêtre « Imprimer le Gantt » (D-943) : mise en page et ce qui est dessiné, puis l'emplacement du PDF. Elle n'envoie que des identifiants : le serveur
 * relit titres, dates, dépendances et référence. Les lignes sont celles de l'écran à l'ouverture (filtre et parents repliés compris).
 */
import { useState } from 'react';
import type { ApiParams } from '../../../../core/contracts/api';
import { GANTT_PRINT_MAX_ROWS } from '../../../../core/contracts/api/documents-exports';
import { portableFileName } from '../../../../core/domain/archive-paths';
import { LEVEL_WORDS, type TimelinePrintLevel } from '../../../../core/documents/timeline-print';
import { call, toApiError } from '../../../api/client';
import { plural } from '../../../components/text';
import { Button, Modal, Spinner } from '../../../components/ui';
import { TIMELINE_PRINT_BUSY, TIMELINE_PRINT_CANCEL, TIMELINE_PRINT_CLOSE, TIMELINE_PRINT_EXISTS, TIMELINE_PRINT_FILE_TYPE, TIMELINE_PRINT_SUBMIT } from './timeline-print-messages';

export const GANTT_PRINT = 'Imprimer le Gantt';
export const GANTT_PRINT_OPEN = 'Imprimer le Gantt…';

export interface GanttPrintScreen {
  projectId: string;
  projectName: string;
  viewKey: string;
  level: TimelinePrintLevel;
  rowIds: string[];
  /** `null` : chemin critique non calculé. */
  criticalIds: string[] | null;
  reference: { id: string; name: string } | null;
  /** Éléments sans date, qui n'ont pas de barre. */
  undated: number;
}

export function GanttPrintDialog({ screen: given, onClose }: { screen: GanttPrintScreen; onClose: () => void }) {
  const [screen] = useState(given);
  const [fit, setFit] = useState<'page' | 'pages'>('page');
  const [links, setLinks] = useState(true);
  const [critical, setCritical] = useState(screen.criticalIds !== null);
  const [reference, setReference] = useState(screen.reference !== null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tooMany = screen.rowIds.length > GANTT_PRINT_MAX_ROWS;

  const print = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const target = await call('shell.chooseSaveTarget', { title: GANTT_PRINT, defaultPath: `${portableFileName(`${screen.projectName} Gantt`, 'Gantt', 120)}.pdf`, filters: [{ name: TIMELINE_PRINT_FILE_TYPE, extensions: ['pdf'] }] });
      if (!target) return;
      const r = await call('documents.exportGanttPdf', {
        projectId: screen.projectId,
        viewKey: screen.viewKey,
        scale: screen.level,
        fit,
        rowIds: screen.rowIds as ApiParams<'documents.exportGanttPdf'>['rowIds'],
        links,
        ...(critical && screen.criticalIds ? { criticalIds: screen.criticalIds } : {}),
        ...(reference && screen.reference ? { baselineId: screen.reference.id } : {}),
        targetPath: target.path,
        overwrite: target.replaceConfirmed,
      });
      setDone(`Le PDF est écrit : ${r.path} (${plural(r.rows, 'ligne', 'lignes')}, ${plural(r.pages, 'page', 'pages')})${r.replaced ? ' ; fichier existant remplacé' : ''}.`);
    } catch (e) {
      const err = toApiError(e);
      setError(err.code === 'CONFLICT' ? TIMELINE_PRINT_EXISTS : err.message);
    } finally {
      setBusy(false);
    }
  };
  const box = (label: string, checked: boolean, set: (v: boolean) => void, testId: string, off = false) => (
    <div>
      <label className="checkbox">
        <input type="checkbox" checked={checked} disabled={off} onChange={(e) => set(e.target.checked)} data-testid={testId} />
        {label}
      </label>
    </div>
  );
  const radio = (value: 'page' | 'pages', label: string) => (
    <div>
      <label className="checkbox">
        <input type="radio" name="gantt-print-fit" checked={fit === value} onChange={() => setFit(value)} data-testid={`gantt-print-${value}`} />
        {label}
      </label>
    </div>
  );

  return (
    <Modal
      title={GANTT_PRINT}
      onClose={onClose}
      footer={
        done !== null ? (
          <Button variant="primary" onClick={onClose} data-testid="gantt-print-close">
            {TIMELINE_PRINT_CLOSE}
          </Button>
        ) : (
          <>
            <Button onClick={onClose}>{TIMELINE_PRINT_CANCEL}</Button>
            <Button variant="primary" onClick={() => void print()} disabled={busy || tooMany} aria-busy={busy} data-autofocus="" data-testid="gantt-print-submit">
              {TIMELINE_PRINT_SUBMIT}
            </Button>
          </>
        )
      }
    >
      <p className="muted">
        PDF A4 en paysage : {plural(screen.rowIds.length, 'ligne', 'lignes')}, comme à l’écran.
        {screen.undated > 0 && ` ${plural(screen.undated, 'élément sans date n’est pas dessiné', 'éléments sans date ne sont pas dessinés')}.`}
      </p>
      <fieldset className="list-columns">
        <legend>Mise en page</legend>
        {radio('page', 'Toute la période sur la largeur d’une page')}
        {radio('pages', `À l’échelle de l’écran (${LEVEL_WORDS[screen.level]}), sur plusieurs pages s’il le faut`)}
      </fieldset>
      <fieldset className="list-columns">
        <legend>À dessiner</legend>
        {box('Dépendances', links, setLinks, 'gantt-print-links')}
        {box('Chemin critique', critical, setCritical, 'gantt-print-critical', screen.criticalIds === null)}
        {screen.reference && box(`Référence ${screen.reference.name}`, reference, setReference, 'gantt-print-reference')}
      </fieldset>
      {tooMany && (
        <p className="banner banner-warning" role="note">
          On n’imprime pas plus de {GANTT_PRINT_MAX_ROWS.toLocaleString('fr-FR')} lignes à la fois : filtrez le planning.
        </p>
      )}
      {busy && <Spinner label={TIMELINE_PRINT_BUSY} />}
      <div role="status" aria-live="polite">
        {done && <p data-testid="gantt-print-done">{done}</p>}
      </div>
      {error && (
        <p className="banner banner-error" role="alert" data-testid="gantt-print-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
