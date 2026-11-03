/**
 * Fenêtre « Imprimer en colonnes » (T9c, UC-16 partiel) : dit ce qui sera imprimé (**ce que l'écran montre** : filtre appliqué, cartes archivées exclues,
 * colonnes repliées comprises), choisit l'emplacement du PDF (`shell.chooseSaveTarget`) puis appelle `documents.exportBoardPdf`. Le cliché des colonnes
 * est pris à l'ouverture : les nombres et les identifiants envoyés sont ceux que la personne a lus, quoi que devienne l'écran fenêtre ouverte. Le
 * serveur croise les identifiants avec ce que le compte lit. Le focus initial est le bouton d'impression ; Échap ferme ; le tableau rend le focus
 * à « Menu du tableau ».
 */
import { useState } from 'react';
import type { Project } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { portableFileName } from '../../../../core/domain/archive-paths';
import { PRINT_MAX_COLUMNS, PRINT_MAX_IDS, PRINT_MAX_IDS_PER_COLUMN } from '../../../../core/domain/board-print';
import { call, toApiError } from '../../../api/client';
import { Button, Modal, Spinner } from '../../../components/ui';
import { PRINT_BUSY, PRINT_CANCEL, PRINT_CLOSE, PRINT_DIALOG_TITLE, PRINT_EXISTS, PRINT_FAILED, PRINT_FILE_TYPE, PRINT_INTRO, PRINT_NO_CARD, PRINT_PROMISES, PRINT_SUBMIT, PRINT_TITLE, printDone, printHeadline, printHidden, printTooBig } from './kanban-print-messages';

/** Une colonne telle que l'écran la montre : son nom et les identifiants de ses cartes affichées, dans l'ordre. */
export interface PrintScreenColumn {
  label: string;
  ids: string[];
}

export function KanbanPrintDialog({ project, view, columns, hiddenCount, onClose }: { project: Project; view: ViewDef; columns: PrintScreenColumn[]; hiddenCount: number; onClose: () => void }) {
  // Cliché pris à l'ouverture (la fenêtre est montée à l'ouverture seulement).
  const [snapshot] = useState(() => ({ columns, hiddenCount }));
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cards = snapshot.columns.reduce((n, c) => n + c.ids.length, 0);
  const tooBig = snapshot.columns.length > PRINT_MAX_COLUMNS || cards > PRINT_MAX_IDS || snapshot.columns.some((c) => c.ids.length > PRINT_MAX_IDS_PER_COLUMN);
  const blocked = cards === 0 ? PRINT_NO_CARD : tooBig ? printTooBig(snapshot.columns.length, cards) : null;

  const print = async () => {
    if (busy || blocked !== null) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const target = await call('shell.chooseSaveTarget', { title: PRINT_DIALOG_TITLE, defaultPath: `${portableFileName(`${project.name} ${view.label}`, 'Tableau', 120)}.pdf`, filters: [{ name: PRINT_FILE_TYPE, extensions: ['pdf'] }] });
      if (!target) return;
      const r = await call('documents.exportBoardPdf', {
        projectId: project.id,
        viewKey: view.key,
        columns: snapshot.columns.map((c) => ({ label: c.label, itemIds: c.ids })),
        targetPath: target.path,
        overwrite: target.replaceConfirmed,
      });
      setDone(printDone(r));
    } catch (e) {
      const err = toApiError(e);
      setError(err.code === 'CONFLICT' ? PRINT_EXISTS : err.message || PRINT_FAILED);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={PRINT_TITLE}
      onClose={onClose}
      footer={
        done === null ? (
          <>
            <Button onClick={onClose}>{PRINT_CANCEL}</Button>
            <Button variant="primary" onClick={() => void print()} disabled={busy || blocked !== null} aria-busy={busy} data-autofocus="" data-testid="board-print-submit">
              {PRINT_SUBMIT}
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onClose} data-testid="board-print-close">
            {PRINT_CLOSE}
          </Button>
        )
      }
    >
      <p className="muted">{PRINT_INTRO}</p>
      <p data-testid="board-print-headline">{printHeadline(cards, snapshot.columns.length)}</p>
      {snapshot.hiddenCount > 0 && <p data-testid="board-print-hidden">{printHidden(snapshot.hiddenCount)}</p>}
      <ul className="small muted" data-testid="board-print-promises">
        {PRINT_PROMISES.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {blocked !== null && (
        <p className="banner banner-warning" role="note" data-testid="board-print-blocked">
          {blocked}
        </p>
      )}
      {busy && <Spinner label={PRINT_BUSY} />}
      <div role="status" aria-live="polite">
        {done && <p data-testid="board-print-done">{done}</p>}
      </div>
      {error && (
        <p className="banner banner-error" role="alert" data-testid="board-print-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
