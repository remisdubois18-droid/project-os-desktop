/**
 * Fenêtre du collage de plusieurs lignes (T5b, UC-16) : aperçu (les 10 premiers titres et « et N autres », la limite de la colonne
 * dite ici, jamais un refus), création avec « Arrêter », résultat. Affichage pur : le formulaire d'ajout décide et appelle l'API.
 * Titres affichés par React sans interprétation. Focus : Créer/Annuler → le champ d'ajout (retour du déclencheur par `Modal`) ;
 * pendant la création, « Arrêter » ; à la fin ou à l'arrêt, le message de résultat. Échap : annule l'aperçu, arrête la création.
 */
import { useEffect, useRef } from 'react';
import { Button, Modal } from '../../../components/ui';
import type { PastePhase } from './use-paste-cards';
import {
  PASTE_CANCEL,
  PASTE_CLOSE,
  PASTE_CREATE,
  PASTE_HELP,
  PASTE_STOP,
  pasteDone,
  pasteFailed,
  pasteHidden,
  pasteMore,
  pasteNotPlaced,
  pasteRunning,
  pasteStopped,
  pasteTitle,
} from './kanban-paste-messages';

export const PASTE_PREVIEW_TITLES = 10;

export interface KanbanPasteDialogProps {
  phase: PastePhase;
  columnLabel: string;
  /** Phrase de limite (colonne déjà à sa limite ou qui la dépasserait), ou `null`. */
  limitNote: string | null;
  /** Nombre de cartes créées que le filtre actif masque (dit dans le résultat). */
  hiddenCount: number;
  onCreate: () => void;
  onStop: () => void;
  onClose: () => void;
}

/** Phrase du résultat d'une création terminée ou arrêtée. */
export function pasteResultSentence(phase: Extract<PastePhase, { kind: 'done' }>, columnLabel: string): string {
  const { outcome, lines } = phase;
  const done = outcome.created.length;
  if (outcome.failure?.stage === 'place') return pasteNotPlaced(outcome.placed, columnLabel, outcome.failure.reason);
  if (outcome.failure) return pasteFailed(done, lines.length, outcome.failure.reason);
  if (outcome.stopped) return pasteStopped(done, lines.length);
  return pasteDone(done);
}

export function KanbanPasteDialog({ phase, columnLabel, limitNote, hiddenCount, onCreate, onStop, onClose }: KanbanPasteDialogProps) {
  const result = useRef<HTMLParagraphElement>(null);
  const finished = phase.kind === 'done';
  const running = phase.kind === 'running';
  useEffect(() => {
    if (finished) result.current?.focus();
  }, [finished]);
  // Le bouton « Arrêter » remplace « Créer » dans la même fenêtre : le focus ne le suit pas tout seul.
  useEffect(() => {
    if (running) document.querySelector<HTMLElement>('[data-testid="paste-stop"]')?.focus();
  }, [running]);
  const lines = phase.lines;
  const shown = lines.slice(0, PASTE_PREVIEW_TITLES);
  const footer =
    phase.kind === 'preview' ? (
      <>
        <Button onClick={onClose}>{PASTE_CANCEL}</Button>
        <Button variant="primary" onClick={onCreate} data-testid="paste-create">
          {PASTE_CREATE}
        </Button>
      </>
    ) : phase.kind === 'running' ? (
      <Button variant="primary" data-autofocus onClick={onStop} data-testid="paste-stop">
        {PASTE_STOP}
      </Button>
    ) : (
      <Button variant="primary" onClick={onClose} data-testid="paste-close">
        {PASTE_CLOSE}
      </Button>
    );
  return (
    <Modal title={pasteTitle(lines.length, columnLabel)} onClose={phase.kind === 'running' ? onStop : onClose} footer={footer}>
      <div className="kanban-paste" data-testid="paste-dialog">
        {phase.kind !== 'done' && (
          <ol className="kanban-paste-lines" data-testid="paste-lines">
            {shown.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        )}
        {phase.kind !== 'done' && lines.length > shown.length && <p className="small muted">{pasteMore(lines.length - shown.length)}</p>}
        {phase.kind === 'preview' && <p className="small muted">{PASTE_HELP}</p>}
        {phase.kind === 'preview' && limitNote && (
          <p className="small" data-testid="paste-limit">
            {limitNote}
          </p>
        )}
        {phase.kind === 'running' && (
          <p role="status" aria-live="polite" data-testid="paste-progress">
            {pasteRunning(phase.done, lines.length)}
          </p>
        )}
        {phase.kind === 'done' && (
          <>
            <p ref={result} tabIndex={-1} role="status" data-testid="paste-result">
              {pasteResultSentence(phase, columnLabel)}
            </p>
            {hiddenCount > 0 && <p className="small muted">{pasteHidden(hiddenCount)}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
