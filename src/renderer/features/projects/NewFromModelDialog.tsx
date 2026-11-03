/**
 * Fenêtre « Créer à partir d'un modèle ou d'un tableau… » de la page des projets (T9b, UC-04, UC-05 en partie) : « Mes modèles » (les vôtres), « Archivés »
 * (repliés, restaurables : un modèle ne se supprime jamais), les modèles fournis (trois mises en page neutres, non modifiables, qu'on peut garder comme les
 * siens) et le choix d'un tableau existant à copier. Le même moteur que « Copier le tableau » (`board-copy-run.ts`). Le focus revient au bouton qui a ouvert la
 * fenêtre ; après archiver ou restaurer, au titre de la liste.
 */
import { useEffect, useRef, useState } from 'react';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { copyBoardName, isFreeBoardProject, PROJECT_NAME_MAX } from '../../../core/domain/board-copy';
import { contentCounts, PROVIDED_MODELS, type BoardContent } from '../../../core/domain/board-model';
import { call } from '../../api/client';
import { decisionFor } from '../../components/permissions';
import { Button, FormField, Modal } from '../../components/ui';
import { CopyRunPanel } from './views/KanbanCopyBoardDialog';
import { BOARD_COPY_CANCEL, BOARD_COPY_NAME_TOO_LONG, BOARD_COPY_OPEN, BOARD_COPY_PROMISES, BOARD_COPY_STOP, BOARD_COPY_STRUCTURE, BOARD_COPY_WITH_CARDS } from './views/kanban-board-copy-messages';
import { keepContentAsModel, setModelArchived, useBoardModels } from './views/use-board-models';
import { useBoardCopyRights, useBoardCopyRun } from './views/use-board-copy';
import {
  FROM_MODEL_ARCHIVE, FROM_MODEL_ARCHIVED, FROM_MODEL_BOARD_FIELD, FROM_MODEL_BOARD_NONE, FROM_MODEL_BOARD_UNREADABLE, FROM_MODEL_BOARDS, FROM_MODEL_CHOOSE, FROM_MODEL_CLOSE, FROM_MODEL_KEEP, FROM_MODEL_KEPT,
  FROM_MODEL_MINE, FROM_MODEL_NAME, FROM_MODEL_NAME_REQUIRED, FROM_MODEL_NO_ACCOUNT, FROM_MODEL_NO_ARCHIVED, FROM_MODEL_NONE, FROM_MODEL_PICK, FROM_MODEL_PROVIDED, FROM_MODEL_PROVIDED_HELP, FROM_MODEL_RESTORE,
  FROM_MODEL_STAYS_HERE, FROM_MODEL_SUBMIT, FROM_MODEL_TITLE, FROM_MODEL_UNREADABLE, fromModelCounts,
} from './new-from-model-messages';
import './views/board-models.css';

type Pick = { kind: 'model'; id: string } | { kind: 'provided'; key: string } | { kind: 'board'; id: string } | null;

export function NewFromModelDialog({ projects, onClose, onOpen }: { projects: readonly ProjectSummary[]; onClose: () => void; onOpen: (projectId: string) => void }) {
  const rights = useBoardCopyRights(false);
  const models = useBoardModels(rights.ready && rights.model);
  const [pick, setPick] = useState<Pick>(null);
  const [name, setName] = useState('');
  const [boardId, setBoardId] = useState('');
  const [withCards, setWithCards] = useState(false);
  const [problem, setProblem] = useState('');
  const [kept, setKept] = useState<string[]>([]);
  const run = useBoardCopyRun();
  const listTitle = useRef<HTMLHeadingElement>(null);
  const boards = projects.filter((p) => p.methodKey === 'builtin.board' && p.deletedAt === undefined && p.copy !== true);

  useEffect(() => {
    const target = run.phase === 'running' ? 'board-copy-stop' : run.phase === 'done' ? 'board-copy-open' : null;
    if (target) document.querySelector<HTMLElement>(`[data-testid="${target}"]`)?.focus();
  }, [run.phase]);

  const choose = (next: Pick, label: string) => {
    setPick(next);
    setName(label);
    setProblem('');
  };
  const afterListChange = async (action: Promise<string | null>) => {
    const refusal = await action;
    if (refusal) setProblem(refusal);
    models.reload();
    listTitle.current?.focus();
  };

  const submit = async () => {
    const given = name.trim();
    if (given === '') return setProblem(FROM_MODEL_NAME_REQUIRED);
    if (given.length > PROJECT_NAME_MAX) return setProblem(BOARD_COPY_NAME_TOO_LONG);
    if (!pick) return setProblem(FROM_MODEL_PICK);
    setProblem('');
    if (pick.kind === 'board') {
      const detail = await call('projects.get', { id: pick.id });
      const def = detail.method.definition;
      const view = def.views.find((v) => v.kind === 'kanban');
      const readable = (await decisionFor('board.getTemplates', pick.id)).permission === 'yes';
      if (!view || !isFreeBoardProject({ methodKey: detail.project.methodKey, phases: def.phases.length, types: def.objectTypes }) || !readable) return setProblem(FROM_MODEL_BOARD_UNREADABLE);
      void run.start({ name: given, description: detail.project.description, methodKey: detail.project.methodKey, methodVersion: detail.project.methodVersion, viewKey: view.key, source: { kind: 'board', projectId: pick.id, viewKey: view.key, typeKeys: view.typeKeys, types: def.objectTypes, withCards } });
      return;
    }
    const content: BoardContent | null = pick.kind === 'provided' ? (PROVIDED_MODELS.find((m) => m.key === pick.key)?.content ?? null) : (models.active.find((m) => m.id === pick.id)?.content ?? null);
    if (!content) return setProblem(FROM_MODEL_UNREADABLE);
    void run.start({ name: given, description: '', methodKey: 'builtin.board', methodVersion: '', viewKey: 'kanban', source: { kind: 'content', content } });
  };

  const radio = (id: string, checked: boolean, label: string, onPick: () => void, detail?: string) => (
    <label className="board-copy-choice">
      <input type="radio" name="from-model-pick" id={id} checked={checked} onChange={onPick} data-testid={id} /> <span>{label}{detail ? <span className="small muted"> — {detail}</span> : null}</span>
    </label>
  );

  return (
    <Modal
      title={FROM_MODEL_TITLE}
      onClose={run.phase === 'running' ? run.stop : onClose}
      wide
      footer={
        run.phase === 'form' ? (
          <>
            <Button onClick={onClose}>{BOARD_COPY_CANCEL}</Button>
            <Button variant="primary" disabled={!rights.create} onClick={() => void submit()} data-testid="from-model-submit">{FROM_MODEL_SUBMIT}</Button>
          </>
        ) : run.phase === 'running' ? (
          <Button onClick={run.stop} data-testid="board-copy-stop">{BOARD_COPY_STOP}</Button>
        ) : (
          <>
            <Button onClick={onClose}>{FROM_MODEL_CLOSE}</Button>
            {run.result?.project && <Button variant="primary" onClick={() => onOpen(run.result!.project!.id)} data-testid="board-copy-open">{BOARD_COPY_OPEN}</Button>}
          </>
        )
      }
    >
      {run.phase !== 'form' ? (
        <CopyRunPanel run={run} name={name} />
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <FormField label={FROM_MODEL_NAME} htmlFor="from-model-name">
            <input id="from-model-name" type="text" value={name} data-autofocus="" autoComplete="off" aria-invalid={problem ? true : undefined} data-testid="from-model-name" onChange={(e) => { setName(e.target.value); setProblem(''); }} />
          </FormField>
          {(problem || run.refusal) && <p className="kanban-quick-add-error small" role="alert" data-testid="from-model-problem">{problem || run.refusal}</p>}
          <fieldset className="from-model-group" role="radiogroup" aria-label={FROM_MODEL_CHOOSE}>
            <legend>{FROM_MODEL_MINE}</legend>
            <h3 className="sr-only" tabIndex={-1} ref={listTitle}>{FROM_MODEL_MINE}</h3>
            {rights.noAccount && <p className="small muted" data-testid="from-model-no-account">{FROM_MODEL_NO_ACCOUNT}</p>}
            {!rights.noAccount && models.ready && models.active.length === 0 && <p className="small muted" data-testid="from-model-none">{FROM_MODEL_NONE}</p>}
            {models.active.map((m) => (
              <div className="from-model-row" key={m.id}>
                {radio(`from-model-model-${m.id}`, pick?.kind === 'model' && pick.id === m.id, m.name, () => choose({ kind: 'model', id: m.id }, m.name), m.content ? fromModelCounts(contentCounts(m.content)) : FROM_MODEL_UNREADABLE)}
                <Button size="sm" onClick={() => void afterListChange(setModelArchived(m.id, true))} data-testid={`from-model-archive-${m.id}`}>{FROM_MODEL_ARCHIVE}</Button>
              </div>
            ))}
            {models.available && <p className="small muted" data-testid="from-model-stays">{FROM_MODEL_STAYS_HERE}</p>}
            <details data-testid="from-model-archived">
              <summary>{FROM_MODEL_ARCHIVED}</summary>
              {models.archived.length === 0 ? <p className="small muted">{FROM_MODEL_NO_ARCHIVED}</p> : (
                <ul className="from-model-list">
                  {models.archived.map((m) => (
                    <li className="from-model-row" key={m.id}>
                      <span>{m.name}</span>
                      <Button size="sm" onClick={() => void afterListChange(setModelArchived(m.id, false))} data-testid={`from-model-restore-${m.id}`}>{FROM_MODEL_RESTORE}</Button>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </fieldset>
          <fieldset className="from-model-group" role="radiogroup" aria-label={FROM_MODEL_PROVIDED}>
            <legend>{FROM_MODEL_PROVIDED}</legend>
            <p className="small muted">{FROM_MODEL_PROVIDED_HELP}</p>
            {PROVIDED_MODELS.map((m) => (
              <div className="from-model-row" key={m.key}>
                {radio(`from-model-provided-${m.key}`, pick?.kind === 'provided' && pick.key === m.key, m.name, () => choose({ kind: 'provided', key: m.key }, m.name), m.content.columns.map((c) => c.name).join(' · '))}
                <Button size="sm" disabled={!rights.model || models.active.some((x) => x.name === m.name) || kept.includes(m.key)} onClick={() => void afterListChange(keepContentAsModel(m.name, m.content).then((r) => { if (r === null) setKept((k) => [...k, m.key]); return r; }))} data-testid={`from-model-keep-${m.key}`}>
                  {kept.includes(m.key) ? FROM_MODEL_KEPT : FROM_MODEL_KEEP}
                </Button>
              </div>
            ))}
          </fieldset>
          <fieldset className="from-model-group" role="radiogroup" aria-label={FROM_MODEL_BOARDS}>
            <legend>{FROM_MODEL_BOARDS}</legend>
            {boards.length === 0 ? <p className="small muted">{FROM_MODEL_BOARD_NONE}</p> : (
              <>
                {radio('from-model-board', pick?.kind === 'board', FROM_MODEL_BOARD_FIELD, () => { const id = boardId || boards[0]!.id; setBoardId(id); choose({ kind: 'board', id }, copyBoardName(boards.find((b) => b.id === id)!.name)); })}
                <select aria-label={FROM_MODEL_BOARD_FIELD} value={boardId || boards[0]!.id} data-testid="from-model-board-select" onChange={(e) => { setBoardId(e.target.value); choose({ kind: 'board', id: e.target.value }, copyBoardName(boards.find((b) => b.id === e.target.value)!.name)); }}>
                  {boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                {pick?.kind === 'board' && (
                  <>
                    <label className="board-copy-choice"><input type="radio" name="from-model-cards" checked={!withCards} onChange={() => setWithCards(false)} data-testid="from-model-structure" /> {BOARD_COPY_STRUCTURE}</label>
                    <label className="board-copy-choice"><input type="radio" name="from-model-cards" checked={withCards} onChange={() => setWithCards(true)} data-testid="from-model-cards" /> {BOARD_COPY_WITH_CARDS}</label>
                    <ul className="board-copy-promises small muted">{BOARD_COPY_PROMISES.map((t) => <li key={t}>{t}</li>)}</ul>
                  </>
                )}
              </>
            )}
          </fieldset>
        </form>
      )}
    </Modal>
  );
}
