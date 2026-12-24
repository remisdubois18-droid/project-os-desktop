/**
 * « Tableaux du projet » (D-606, UC-16) : ouvrir un tableau, en ajouter un, le renommer, choisir ses cartes, le retirer du menu et l'y
 * remettre. Un tableau de la méthode s'ouvre seulement : il se règle dans la méthode. Retirer un tableau ne touche ni ses cartes ni ses colonnes.
 */
import { useId, useState } from 'react';
import type { ProjectBoard } from '../../../../core/contracts/entities';
import { boardMode } from '../../../../core/domain/board';
import type { LabelRecord } from '../../../../core/domain/labels';
import { BOARD_TYPES_GONE, boardsWithoutType, boardTypes, lacksTypes, ownBoardOf, PROJECT_BOARD_NAME_MAX, PROJECT_BOARDS_FULL, PROJECT_BOARDS_MAX, validateBoardName } from '../../../../core/domain/project-boards';
import { foldText } from '../../../../core/domain/text';
import { call, toApiError, withBatch } from '../../../api/client';
import { Button, FormField, Modal } from '../../../components/ui';
import { teamRightNote } from '../../../../core/domain/project-writable';
import type { ProjectContext } from '../../types';
import { CardFormModal } from './KanbanCardDialogs';
import * as M from './kanban-boards-messages';

export interface KanbanBoardsDialogProps {
  ctx: ProjectContext;
  viewKey: string;
  labels: readonly LabelRecord[];
  onClose: () => void;
}

export function KanbanBoardsDialog({ ctx, viewKey, labels, onClose }: KanbanBoardsDialogProps) {
  const [form, setForm] = useState<{ board: ProjectBoard | null } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const def = ctx.method.definition;
  const views = def.views.filter((v) => v.kind === 'kanban');
  const boards = ctx.boards ?? [];
  const retired = boards.filter((b) => b.retiredAt !== null);
  const full = boards.length - retired.length >= PROJECT_BOARDS_MAX;
  const retireNote = teamRightNote(ctx.project, 'pilotage', 'delete');
  const open = (key: string) => {
    onClose();
    ctx.showView(key);
  };
  if (form) return <BoardForm ctx={ctx} board={form.board} labels={labels} onBack={() => setForm(null)} onDone={(made) => (form.board ? setForm(null) : open(made.viewKey))} />;

  const run = async (method: 'board.retireBoard' | 'board.restoreBoard', board: ProjectBoard) => {
    setBusy(true);
    setError('');
    try {
      await call(method, { projectId: ctx.project.id, id: board.id });
      // Le tableau affiché disparaît du menu : on passe à un autre tableau, sinon au tableau de bord.
      if (method === 'board.retireBoard' && board.viewKey === viewKey) {
        const next = views.find((v) => v.key !== viewKey);
        onClose();
        if (next) ctx.showView(next.key);
        else ctx.showTab('cockpit');
      }
    } catch (e) {
      const err = toApiError(e);
      setError(err.reasons?.[0] ?? err.message);
    } finally {
      setBusy(false);
    }
  };
  const retireButton = (board: ProjectBoard) => (
    <Button size="sm" variant="ghost" aria-label={M.retireName(board.name)} title={retireNote ?? undefined} disabled={busy || !!retireNote} onClick={() => void run('board.retireBoard', board)}>{M.RETIRE}</Button>
  );
  const cardsOf = (board: ProjectBoard) => (board.labelId === null ? M.ALL_CARDS : M.labelCards(labels.find((l) => l.id === board.labelId)?.name ?? null));
  return (
    <Modal
      title={M.BOARDS_TITLE}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{M.CLOSE}</Button>
          <Button variant="primary" data-testid="boards-new" disabled={busy || full} onClick={() => setForm({ board: null })}>
            {M.NEW_BOARD}
          </Button>
        </>
      }
    >
      <ul className="kanban-boards" data-testid="boards-list">
        {views.map((v) => {
          const board = boards.find((b) => b.id === ownBoardOf(v)?.id);
          return (
            <li key={v.key} data-board={v.key}>
              <div>
                <strong>{v.label}</strong>
                <span className="small muted">{board ? cardsOf(board) : M.METHOD_BOARD}</span>
              </div>
              <div className="kanban-views-actions">
                {v.key === viewKey ? <span className="small muted">{M.SHOWN}</span> : <Button size="sm" aria-label={M.openName(v.label)} onClick={() => open(v.key)}>{M.OPEN}</Button>}
                {board && (
                  <>
                    <Button size="sm" variant="ghost" aria-label={M.editName(v.label)} disabled={busy} onClick={() => setForm({ board })}>{M.EDIT}</Button>
                    {retireButton(board)}
                  </>
                )}
              </div>
            </li>
          );
        })}
        {boardsWithoutType(def, boards).map((b) => (
          <li key={b.id} data-board={b.viewKey}>
            <div>
              <strong>{b.name}</strong>
              <span className="small muted">{BOARD_TYPES_GONE}</span>
            </div>
            <div className="kanban-views-actions">{retireButton(b)}</div>
          </li>
        ))}
      </ul>
      {full && <p className="small muted">{PROJECT_BOARDS_FULL}</p>}
      {retired.length > 0 && (
        <section className="kanban-views-edit" data-testid="boards-retired">
          <h3>{M.RETIRED_TITLE}</h3>
          <ul>
            {retired.map((b) => {
              const note = lacksTypes(def, b) ? BOARD_TYPES_GONE : retireNote;
              return (
                <li key={b.id}>
                  {b.name}
                  <span className="kanban-views-actions">
                    <Button size="sm" variant="ghost" aria-label={M.editName(b.name)} disabled={busy} onClick={() => setForm({ board: b })}>{M.EDIT}</Button>
                    <Button size="sm" aria-label={M.restoreName(b.name)} title={note ?? undefined} disabled={busy || !!note} onClick={() => void run('board.restoreBoard', b)}>{M.RESTORE}</Button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {boards.length > 0 && <p className="small muted">{M.RETIRE_NOTE}</p>}
      {error && (
        <p className="kanban-form-error small" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}

type Cards = 'added' | 'label' | 'all';

function BoardForm({ ctx, board, labels, onBack, onDone }: { ctx: ProjectContext; board: ProjectBoard | null; labels: readonly LabelRecord[]; onBack: () => void; onDone: (board: ProjectBoard) => void }) {
  const id = useId();
  const def = ctx.method.definition;
  const choices = boardTypes(def);
  const [name, setName] = useState(board?.name ?? '');
  const [typeKeys, setTypeKeys] = useState<readonly string[]>(() => board?.typeKeys ?? [(choices.find((t) => t.traits.includes('action')) ?? choices[0])?.key ?? '']);
  const [cards, setCards] = useState<Cards>(board ? (board.labelId === null ? 'all' : 'label') : 'added');
  const [labelId, setLabelId] = useState(labels.find((l) => l.id === board?.labelId)?.id ?? labels[0]?.id ?? '');
  const [statusColumns, setStatusColumns] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mode = boardMode(def, { typeKeys: [...typeKeys] }).mode;
  const mainType = choices.find((t) => t.key === typeKeys[0]);
  // Seuls des éléments aux mêmes statuts vont ensemble dans un tableau.
  const alike = choices.filter((t) => t.key !== mainType?.key && t.workflow === mainType?.workflow);

  const submit = async () => {
    const check = validateBoardName(name, []);
    if (!check.ok) return setError(check.message);
    setBusy(true);
    setError('');
    const projectId = ctx.project.id;
    try {
      const saved = await withBatch(async (inBatch) => {
        let label = cards === 'label' ? labelId : null;
        // Les cartes ajoutées à ce tableau portent une étiquette à son nom ; une étiquette de ce nom sert si elle existe déjà.
        const same = (l: LabelRecord) => foldText(l.name) === foldText(check.name);
        if (cards === 'added') label = labels.find(same)?.id ?? (await inBatch('label.create', { projectId, name: check.name, color: 'bleu' })).labels.find(same)!.id;
        return board
          ? inBatch('board.updateBoard', { projectId, id: board.id, name: check.name, labelId: label })
          : inBatch('board.addBoard', { projectId, name: check.name, typeKeys: [...typeKeys], labelId: label, statusColumns: statusColumns && mode === 'fixed' });
      });
      onDone(saved);
    } catch (e) {
      const err = toApiError(e);
      setError(err.reasons?.[0] ?? err.message);
      setBusy(false);
    }
  };
  const radio = (value: Cards, text: string) => (
    <label>
      <input type="radio" name={`${id}-cards`} value={value} checked={cards === value} onChange={() => setCards(value)} /> {text}
    </label>
  );
  return (
    <CardFormModal title={board ? M.editName(board.name) : M.NEW_BOARD} submit={board ? M.SAVE : M.CREATE} busy={busy} disabled={!mainType && !board} error={error} onSubmit={() => void submit()} onClose={onBack}>
      <FormField label={M.NAME_FIELD} htmlFor={`${id}-name`}>
        <input id={`${id}-name`} type="text" data-autofocus="" data-testid="boards-name" value={name} maxLength={PROJECT_BOARD_NAME_MAX} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </FormField>
      <fieldset className="kanban-form-choices is-stacked">
        <legend>{M.CARDS_LEGEND}</legend>
        {!board && radio('added', M.CARDS_ADDED)}
        {labels.length > 0 && radio('label', M.CARDS_LABEL)}
        {cards === 'label' && (
          <select aria-label={M.LABEL_FIELD} data-testid="boards-label" value={labelId} onChange={(e) => setLabelId(e.target.value)}>
            {labels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )}
        {radio('all', M.CARDS_ALL)}
      </fieldset>
      {cards === 'added' && <p className="small muted">{M.ADDED_NOTE}</p>}
      {!board && choices.length > 1 && (
        <FormField label={M.TYPE_FIELD} htmlFor={`${id}-type`}>
          <select id={`${id}-type`} data-testid="boards-type" value={mainType?.key ?? ''} onChange={(e) => setTypeKeys([e.target.value])}>
            {choices.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {!board && alike.length > 0 && (
        <fieldset className="kanban-form-choices" data-testid="boards-types">
          <legend>{M.TYPES_LEGEND}</legend>
          {alike.map((t) => (
            <label key={t.key}>
              <input type="checkbox" checked={typeKeys.includes(t.key)} onChange={(e) => setTypeKeys(e.target.checked ? [...typeKeys, t.key] : typeKeys.filter((k) => k !== t.key))} /> {t.label}
            </label>
          ))}
        </fieldset>
      )}
      {!board && mode === 'fixed' && (
        <label className="kanban-form-check">
          <input type="checkbox" checked={statusColumns} onChange={(e) => setStatusColumns(e.target.checked)} /> {M.STATUS_COLUMNS}
        </label>
      )}
    </CardFormModal>
  );
}
