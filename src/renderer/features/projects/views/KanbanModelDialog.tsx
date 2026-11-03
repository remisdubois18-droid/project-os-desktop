/**
 * Fenêtre « Garder comme modèle de tableau » (T9b, UC-04, UC-05) : un nom, « Seulement la structure » ou « Avec jusqu'à 50 cartes d'exemple », et ce que
 * le modèle garde et où il reste (phrase écrite d'après les essais). Le tableau est lu (jamais modifié) ; le modèle ne porte aucun identifiant. Le focus
 * initial est le champ du nom ; Échap ferme ; le tableau rend le focus à « Menu ▾ ».
 */
import { useState } from 'react';
import type { Project } from '../../../../core/contracts/entities';
import type { ObjectTypeDef, ViewDef } from '../../../../core/contracts/method';
import { MODEL_CARDS_MAX } from '../../../../core/domain/board-model';
import { Button, FormField, Modal } from '../../../components/ui';
import { MODEL_CANCEL, MODEL_CHOICE, MODEL_CLOSE, MODEL_NAME_FIELD, MODEL_SAVED, MODEL_SIZE_PROMISE, MODEL_STAYS_HERE, MODEL_STRUCTURE, MODEL_SUBMIT, MODEL_TITLE, MODEL_TOO_MANY_CARDS, MODEL_WITH_CARDS } from './board-models-messages';
import { saveBoardAsModel } from './use-board-models';
import './board-models.css';

export function KanbanModelDialog({ project, view, types, cardCount, onClose }: { project: Project; view: ViewDef; types: readonly ObjectTypeDef[]; cardCount: number; onClose: () => void }) {
  const [name, setName] = useState(() => project.name.trim().slice(0, 60).trim());
  const [withCards, setWithCards] = useState(false);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const why = cardCount > MODEL_CARDS_MAX ? MODEL_TOO_MANY_CARDS(cardCount) : null;
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    const refusal = await saveBoardAsModel({ name, projectId: project.id, viewKey: view.key, typeKeys: view.typeKeys, types, withCards: withCards && why === null });
    setBusy(false);
    if (refusal !== null) return setProblem(refusal);
    setProblem('');
    setSaved(MODEL_SAVED(name.trim()));
  };
  const cards = withCards && why === null;
  return (
    <Modal
      title={MODEL_TITLE}
      onClose={onClose}
      footer={
        saved === null ? (
          <>
            <Button onClick={onClose}>{MODEL_CANCEL}</Button>
            <Button variant="primary" onClick={() => void submit()} {...(busy ? { 'aria-busy': true } : {})} data-testid="board-model-submit">
              {MODEL_SUBMIT}
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onClose} data-testid="board-model-close">
            {MODEL_CLOSE}
          </Button>
        )
      }
    >
      {saved === null ? (
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <FormField label={MODEL_NAME_FIELD} htmlFor="board-model-name">
            <input id="board-model-name" type="text" value={name} data-autofocus="" autoComplete="off" aria-invalid={problem ? true : undefined} data-testid="board-model-name" onChange={(e) => { setName(e.target.value); setProblem(''); }} />
          </FormField>
          {problem && <p className="kanban-quick-add-error small" role="alert" data-testid="board-model-problem">{problem}</p>}
          <fieldset className="board-copy-choices" role="radiogroup">
            <legend>{MODEL_CHOICE}</legend>
            <label className="board-copy-choice"><input type="radio" name="board-model-kind" checked={!cards} data-testid="board-model-structure" onChange={() => setWithCards(false)} /> {MODEL_STRUCTURE}</label>
            <label className="board-copy-choice"><input type="radio" name="board-model-kind" checked={cards} disabled={why !== null} {...(why !== null ? { 'aria-describedby': 'board-model-why' } : {})} data-testid="board-model-cards" onChange={() => setWithCards(true)} /> {MODEL_WITH_CARDS}</label>
          </fieldset>
          {why !== null && <p id="board-model-why" className="small muted" data-testid="board-model-why">{why}</p>}
          <p className="small muted">{MODEL_SIZE_PROMISE}</p>
          <p className="small muted" data-testid="board-model-stays">{MODEL_STAYS_HERE}</p>
        </form>
      ) : (
        <p role="status" data-testid="board-model-saved">{saved}</p>
      )}
    </Modal>
  );
}
