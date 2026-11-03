/**
 * Fenêtre « Copier le tableau » (T9b, UC-04, UC-05, UC-37) : le nom (« Copie de … », 200 signes au plus), « Seulement la structure » (proposé d'abord) ou
 * « Le tableau avec ses cartes » (jusqu'à 200), ce qui est copié et ne l'est pas, puis une barre d'avancement lisible, un bouton « Arrêter » et une
 * phrase finale qui dit exactement ce qui est fait. Affichage et état de la fenêtre seulement : la suite d'appels est `board-copy-run.ts`. Le focus
 * initial est le champ du nom (puis « Arrêter » pendant la copie, puis « Ouvrir la copie » à la fin) ; Échap ferme (ou arrête pendant la copie) ; le
 * tableau rend le focus à « Menu ▾ ». Les choix se parcourent aux flèches (boutons radio).
 */
import { useEffect, useState } from 'react';
import type { Project } from '../../../../core/contracts/entities';
import type { ObjectTypeDef, ViewDef } from '../../../../core/contracts/method';
import { BOARD_COPY_CARDS_MAX, copyBoardName, PROJECT_NAME_MAX } from '../../../../core/domain/board-copy';
import { Button, FormField, Modal } from '../../../components/ui';
import type { BoardCopyProgress, BoardCopyResult } from './board-copy-run';
import { useBoardCopyRun, type BoardCopyRun } from './use-board-copy';
import {
  BOARD_COPY_CANCEL, BOARD_COPY_CHOICE, BOARD_COPY_CLOSE, BOARD_COPY_NAME_FIELD, BOARD_COPY_NAME_REQUIRED, BOARD_COPY_NAME_TOO_LONG, BOARD_COPY_OPEN, BOARD_COPY_PROMISES, BOARD_COPY_STEP,
  BOARD_COPY_STOP, BOARD_COPY_STRUCTURE, BOARD_COPY_STRUCTURE_HELP, BOARD_COPY_SUBMIT, BOARD_COPY_TITLE, BOARD_COPY_WITH_CARDS, boardCopyOutcome, boardCopyProgress, boardCopyWhyNoCards,
} from './kanban-board-copy-messages';
import './board-models.css';

/** Barre d'avancement, phrase annoncée et résultat : partagés avec « Créer à partir d'un modèle ». */
export function CopyRunPanel({ run, name }: { run: BoardCopyRun; name: string }) {
  const p: BoardCopyProgress | null = run.progress;
  const r: BoardCopyResult | null = run.result;
  if (run.phase === 'running') {
    const total = p?.cardsTotal ?? 0;
    const text = p && p.stage === 'cards' && total > 0 ? boardCopyProgress(p.cardsDone, total) : (BOARD_COPY_STEP[p?.stage ?? 'project'] ?? BOARD_COPY_STEP.project!);
    return (
      <div data-testid="board-copy-running">
        <div className="board-copy-progress" role="progressbar" aria-label={text} aria-valuemin={0} aria-valuemax={Math.max(total, 1)} aria-valuenow={p?.cardsDone ?? 0}>
          <span style={{ width: `${total > 0 ? Math.round(((p?.cardsDone ?? 0) / total) * 100) : 5}%` }} />
        </div>
        <p role="status" data-testid="board-copy-status">{text}</p>
      </div>
    );
  }
  if (run.phase === 'done' && r) {
    return (
      <p role="status" data-testid="board-copy-outcome">
        {boardCopyOutcome(r, name)}
      </p>
    );
  }
  return null;
}

export interface KanbanCopyBoardDialogProps {
  project: Project;
  view: ViewDef;
  types: readonly ObjectTypeDef[];
  /** Cartes du tableau, archivées exclues, filtre ignoré. */
  cardCount: number;
  onClose: () => void;
  onOpen: (projectId: string) => void;
}

export function KanbanCopyBoardDialog({ project, view, types, cardCount, onClose, onOpen }: KanbanCopyBoardDialogProps) {
  const [name, setName] = useState(() => copyBoardName(project.name));
  const [withCards, setWithCards] = useState(false);
  const [problem, setProblem] = useState('');
  const run = useBoardCopyRun();
  const why = cardCount > BOARD_COPY_CARDS_MAX ? boardCopyWhyNoCards(cardCount) : null;
  // Le focus suit la fenêtre : « Arrêter » pendant la copie, « Ouvrir la copie » (sinon « Fermer ») à la fin.
  useEffect(() => {
    const target = run.phase === 'running' ? 'board-copy-stop' : run.phase === 'done' ? 'board-copy-open' : null;
    if (target) document.querySelector<HTMLElement>(`[data-testid="${target}"]`)?.focus();
  }, [run.phase]);
  const submit = () => {
    const given = name.trim();
    if (given === '') return setProblem(BOARD_COPY_NAME_REQUIRED);
    if (given.length > PROJECT_NAME_MAX) return setProblem(BOARD_COPY_NAME_TOO_LONG);
    setProblem('');
    void run.start({ name: given, description: project.description, methodKey: project.methodKey, methodVersion: project.methodVersion, viewKey: view.key, source: { kind: 'board', projectId: project.id, viewKey: view.key, typeKeys: view.typeKeys, types, withCards: withCards && why === null } });
  };
  const cards = withCards && why === null;
  return (
    <Modal
      title={BOARD_COPY_TITLE}
      onClose={run.phase === 'running' ? run.stop : onClose}
      footer={
        run.phase === 'form' ? (
          <>
            <Button onClick={onClose}>{BOARD_COPY_CANCEL}</Button>
            <Button variant="primary" onClick={submit} data-testid="board-copy-submit">
              {BOARD_COPY_SUBMIT}
            </Button>
          </>
        ) : run.phase === 'running' ? (
          <Button onClick={run.stop} data-testid="board-copy-stop">
            {BOARD_COPY_STOP}
          </Button>
        ) : (
          <>
            <Button onClick={onClose} data-testid="board-copy-close">{BOARD_COPY_CLOSE}</Button>
            {run.result?.project && (
              <Button variant="primary" onClick={() => onOpen(run.result!.project!.id)} data-testid="board-copy-open">
                {BOARD_COPY_OPEN}
              </Button>
            )}
          </>
        )
      }
    >
      {run.phase === 'form' ? (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <FormField label={BOARD_COPY_NAME_FIELD} htmlFor="board-copy-name">
            <input id="board-copy-name" type="text" value={name} data-autofocus="" autoComplete="off" aria-invalid={problem ? true : undefined} data-testid="board-copy-name" onChange={(e) => { setName(e.target.value); setProblem(''); }} />
          </FormField>
          {(problem || run.refusal) && (
            <p className="kanban-quick-add-error small" role="alert" data-testid="board-copy-problem">
              {problem || run.refusal}
            </p>
          )}
          <fieldset className="board-copy-choices" role="radiogroup" data-testid="board-copy-choices">
            <legend>{BOARD_COPY_CHOICE}</legend>
            <label className="board-copy-choice">
              <input type="radio" name="board-copy-kind" checked={!cards} data-testid="board-copy-structure" onChange={() => setWithCards(false)} /> {BOARD_COPY_STRUCTURE}
            </label>
            <p className="small muted">{BOARD_COPY_STRUCTURE_HELP}</p>
            <label className="board-copy-choice">
              <input type="radio" name="board-copy-kind" checked={cards} disabled={why !== null} {...(why !== null ? { 'aria-describedby': 'board-copy-why' } : {})} data-testid="board-copy-cards" onChange={() => setWithCards(true)} /> {BOARD_COPY_WITH_CARDS}
            </label>
          </fieldset>
          {why !== null && <p id="board-copy-why" className="small muted" data-testid="board-copy-why">{why}</p>}
          <ul className="board-copy-promises small muted" data-testid="board-copy-promises">
            {BOARD_COPY_PROMISES.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </form>
      ) : (
        <CopyRunPanel run={run} name={name} />
      )}
    </Modal>
  );
}
