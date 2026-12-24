/**
 * Fenêtre « Exporter la frise en PDF » (PLAN-PDF, UC-16) : dit ce qui sera imprimé (**ce que l'écran montre** : échelle, regroupement, filtre appliqué),
 * choisit l'emplacement du PDF (`shell.chooseSaveTarget`) puis appelle `documents.exportTimelinePdf`. Le cliché est pris à l'ouverture : les nombres et les
 * identifiants envoyés sont ceux que la personne a lus, quoi que devienne l'écran fenêtre ouverte. Le serveur donne les dates et croise les identifiants avec
 * ce que le compte lit. Le focus initial est le bouton d'impression ; Échap ferme.
 */
import { useState } from 'react';
import type { Project } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { portableFileName } from '../../../../core/domain/archive-paths';
import { call, toApiError } from '../../../api/client';
import { Button, Modal, Spinner } from '../../../components/ui';
import { TIMELINE_PRINT_BUSY, TIMELINE_PRINT_CANCEL, TIMELINE_PRINT_CLOSE, TIMELINE_PRINT_DIALOG_TITLE, TIMELINE_PRINT_EXISTS, TIMELINE_PRINT_FAILED, TIMELINE_PRINT_FILE_TYPE, TIMELINE_PRINT_INTRO, TIMELINE_PRINT_PROMISES, TIMELINE_PRINT_SUBMIT, TIMELINE_PRINT_TITLE, timelinePrintDone, timelinePrintHeadline, timelinePrintNotDrawn, printBlock, type TimelinePrintSnapshot } from './timeline-print-messages';

export function TimelinePrintDialog({ project, view, snapshot: given, onClose }: { project: Project; view: ViewDef; snapshot: TimelinePrintSnapshot; onClose: () => void }) {
  const [snapshot] = useState(given);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dated = new Set(snapshot.groups.flatMap((g) => g.ids)).size;
  const blocked = printBlock(snapshot);

  const print = async () => {
    if (busy || blocked !== null) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const target = await call('shell.chooseSaveTarget', { title: TIMELINE_PRINT_DIALOG_TITLE, defaultPath: `${portableFileName(`${project.name} ${view.label}`, 'Planning', 120)}.pdf`, filters: [{ name: TIMELINE_PRINT_FILE_TYPE, extensions: ['pdf'] }] });
      if (!target) return;
      const r = await call('documents.exportTimelinePdf', {
        projectId: project.id,
        viewKey: view.key,
        scale: snapshot.level,
        groupBy: snapshot.groupBy,
        groups: snapshot.groups.map((g) => ({ label: g.label, itemIds: g.ids })),
        unplannedIds: snapshot.unplannedIds,
        targetPath: target.path,
        overwrite: target.replaceConfirmed,
      });
      setDone(timelinePrintDone(r));
    } catch (e) {
      const err = toApiError(e);
      setError(err.code === 'CONFLICT' ? TIMELINE_PRINT_EXISTS : err.message || TIMELINE_PRINT_FAILED);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={TIMELINE_PRINT_TITLE}
      onClose={onClose}
      footer={
        done === null ? (
          <>
            <Button onClick={onClose}>{TIMELINE_PRINT_CANCEL}</Button>
            <Button variant="primary" onClick={() => void print()} disabled={busy || blocked !== null} aria-busy={busy} data-autofocus="" data-testid="timeline-print-submit">
              {TIMELINE_PRINT_SUBMIT}
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onClose} data-testid="timeline-print-close">
            {TIMELINE_PRINT_CLOSE}
          </Button>
        )
      }
    >
      <p className="muted">{TIMELINE_PRINT_INTRO}</p>
      <p data-testid="timeline-print-headline">{timelinePrintHeadline(dated, snapshot.unplannedIds.length, snapshot.level, snapshot.groupBy, snapshot.groupField)}</p>
      {snapshot.notDrawn > 0 && <p data-testid="timeline-print-not-drawn">{timelinePrintNotDrawn(snapshot.notDrawn)}</p>}
      <ul className="small muted" data-testid="timeline-print-promises">
        {TIMELINE_PRINT_PROMISES.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {blocked !== null && (
        <p className="banner banner-warning" role="note" data-testid="timeline-print-blocked">
          {blocked}
        </p>
      )}
      {busy && <Spinner label={TIMELINE_PRINT_BUSY} />}
      <div role="status" aria-live="polite">
        {done && <p data-testid="timeline-print-done">{done}</p>}
      </div>
      {error && (
        <p className="banner banner-error" role="alert" data-testid="timeline-print-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
