/** Compléments de l'éditeur du tableau blanc (D-592) : gestes sur plusieurs éléments, plusieurs notes d'un coup, votes, minuteur, notes en tâches. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { displayLabel, type WhiteboardModel } from '../../../core/diagrams';
import { hasItemRight } from '../../../core/domain/project-writable';
import { plural } from '../../../core/domain/text';
import { atomicWhy, notSavedSentence, withBatch } from '../../api/client';
import { MenuButton } from '../../components/Menu';
import { Button, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { branchTaskTypes, type BranchCall } from './task-from-branch-run';
import { freeNotes, runTasksFromNotes, type TasksFromNotesResult } from './tasks-from-notes';
import { ALIGN_LABELS, type AlignSide } from './arrange';
import { alignMany, distributeMany, duplicateMany, groupMany, lockMany, NOTES_AT_ONCE, ungroupMany, voteRanking } from './whiteboard-arrange-ops';
import type { WhiteboardOpResult } from './whiteboard-ops';

type Apply = (op: WhiteboardOpResult) => void;

/** Dupliquer, grouper, verrouiller, aligner : pour un élément ou plusieurs. */
export function ArrangeActions({ model, ids, apply }: { model: WhiteboardModel; ids: readonly string[]; apply: Apply }) {
  const chosen = [...model.nodes, ...(model.images ?? []), ...(model.sections ?? [])].filter((x) => ids.includes(x.id));
  const locked = chosen.length > 0 && chosen.every((x) => x.locked === true);
  const grouped = chosen.some((x) => 'group' in x && x.group !== undefined);
  const sides = Object.keys(ALIGN_LABELS) as AlignSide[];
  return (
    <div className="diagrams-row-inline whiteboard-arrange" data-testid="whiteboard-arrange">
      {ids.length > 1 && (
        <MenuButton
          size="sm"
          floating
          label="Aligner"
          entries={[
            ...sides.map((side) => ({ key: side, label: ALIGN_LABELS[side], separatorBefore: side === 'top', onSelect: () => apply(alignMany(model, ids, side)) })),
            { key: 'x', label: 'Répartir en largeur', separatorBefore: true, onSelect: () => apply(distributeMany(model, ids, 'x')) },
            { key: 'y', label: 'Répartir en hauteur', onSelect: () => apply(distributeMany(model, ids, 'y')) },
          ]}
        />
      )}
      <Button size="sm" aria-keyshortcuts="Control+D" onClick={() => apply(duplicateMany(model, ids))}>
        Dupliquer
      </Button>
      {(ids.length > 1 || grouped) && (
        <Button size="sm" onClick={() => apply(grouped ? ungroupMany(model, ids) : groupMany(model, ids))}>
          {grouped ? 'Défaire le groupe' : 'Grouper'}
        </Button>
      )}
      <Button size="sm" onClick={() => apply(lockMany(model, ids, !locked))}>
        {locked ? 'Déverrouiller' : 'Verrouiller'}
      </Button>
    </div>
  );
}

/** Une idée par ligne : autant de notes. */
export function NotesDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (text: string) => string | null }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const count = text.split('\n').filter((l) => l.trim() !== '').length;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const refused = onAdd(text);
    if (refused === null) onClose();
    else setProblem(refused);
  };
  return (
    <Modal
      title="Plusieurs notes"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="whiteboard-notes" disabled={count === 0}>
            {count > 1 ? `Poser ${count} notes` : 'Poser la note'}
          </Button>
        </>
      }
    >
      <form id="whiteboard-notes" onSubmit={submit}>
        <FormField label="Une idée par ligne" htmlFor="whiteboard-notes-text" hint={`${NOTES_AT_ONCE} notes au plus à la fois.`}>
          <textarea id="whiteboard-notes-text" rows={10} value={text} onChange={(e) => setText(e.target.value)} data-autofocus />
        </FormField>
        {problem && <p className="field-error" role="alert">{problem}</p>}
      </form>
    </Modal>
  );
}

/** Notes les plus votées. Rien tant qu'aucune note n'a de vote. */
export function VotesPanel({ model, readOnly, onChoose, onClear }: { model: WhiteboardModel; readOnly: boolean; onChoose: (id: string) => void; onClear: () => void }) {
  const ranking = voteRanking(model);
  if (ranking.length === 0) return null;
  return (
    <section className="diagrams-panel" aria-labelledby="whiteboard-votes-title" data-testid="whiteboard-votes">
      <h3 id="whiteboard-votes-title">Résultat des votes</h3>
      <ol className="whiteboard-votes">
        {ranking.slice(0, 10).map((n) => (
          <li key={n.id}>
            <button type="button" className="link-button" onClick={() => onChoose(n.id)}>{displayLabel(n.label.split('\n')[0] ?? '')}</button>
            <span className="muted small">{plural(n.votes!, 'vote', 'votes')}</span>
          </li>
        ))}
      </ol>
      {ranking.length > 10 && <p className="muted small">Les dix premières notes sont montrées.</p>}
      {!readOnly && <Button size="sm" onClick={onClear}>Remettre les votes à zéro</Button>}
    </section>
  );
}

const MINUTES = [1, 3, 5, 10, 15] as const;
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Minuteur d'atelier : à l'écran seulement, jamais rangé dans le tableau blanc. */
export function Timer({ announce, onEnd }: { announce: (message: string) => void; onEnd: () => void }) {
  const [end, setEnd] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const ended = useRef(onEnd);
  ended.current = onEnd;
  useEffect(() => {
    if (end === null) return;
    const tick = setInterval(() => {
      if (Date.now() < end) { setNow(Date.now()); return; }
      setEnd(null);
      ended.current();
    }, 250);
    return () => clearInterval(tick);
  }, [end]);
  const start = (minutes: number) => {
    setNow(Date.now());
    setEnd(Date.now() + minutes * 60_000);
    announce(`Minuteur : ${plural(minutes, 'minute', 'minutes')}.`);
  };
  if (end === null) return <MenuButton size="sm" floating label="Minuteur" entries={MINUTES.map((m) => ({ key: String(m), label: plural(m, 'minute', 'minutes'), onSelect: () => start(m) }))} />;
  return (
    <span className="whiteboard-timer" data-testid="whiteboard-timer">
      <strong role="timer" aria-label="Temps restant">{clock(end - now)}</strong>
      <Button size="sm" onClick={() => { setEnd(null); announce('Minuteur arrêté.'); }}>Arrêter</Button>
    </span>
  );
}

export interface TasksFromNotesProps {
  ctx: ProjectContext;
  model: WhiteboardModel;
  ids: readonly string[];
  dirty: boolean;
  /** Un enregistrement est déjà parti. */
  saving: boolean;
  documentId: string;
  baseVersion: number;
  baseVersionId: string;
  /** Modèle à jour, saisie en cours comprise ; `null` : saisie refusée. */
  current(): WhiteboardModel | null;
  /** `base` : modèle envoyé ; l'écran peut avoir changé depuis. */
  saved(result: TasksFromNotesResult & { base: WhiteboardModel }): void;
  /** Enregistrement en cours : l'écran n'en lance pas un second. */
  onBusy(busy: boolean): void;
  announce(message: string): void;
}

/** Notes choisies changées en éléments du projet, reliés, et tableau blanc enregistré : tout ou rien. */
export function TasksFromNotes({ ctx, model, ids, dirty, saving, documentId, baseVersion, baseVersionId, current, saved, onBusy, announce }: TasksFromNotesProps) {
  const types = branchTaskTypes(ctx.method.definition).filter((t) => hasItemRight(ctx.project, ctx.method.definition, t.key));
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const [busy, setBusy] = useState(false);
  const count = freeNotes(model, ids).length;
  if (types.length === 0 || count === 0) return null;
  const run = async () => {
    const base = current();
    if (!base) return;
    setBusy(true);
    onBusy(true);
    try {
      const result = await withBatch((send) => runTasksFromNotes(send as unknown as BranchCall, { projectId: ctx.project.id, documentId, baseVersion, baseVersionId, model: base, ids, typeKey }));
      saved({ ...result, base });
      announce(`${plural(result.refs.length, 'élément créé et relié', 'éléments créés et reliés')} : ${result.refs.join(', ')}. Version ${result.version} enregistrée.`);
    } catch (e) {
      announce(notSavedSentence(atomicWhy(e)));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  return (
    <details className="diagrams-task-from-branch" data-testid="whiteboard-tasks">
      <summary className="small">{count > 1 ? `Changer ces ${count} notes en tâches` : 'Changer cette note en tâche'}</summary>
      <p className="muted small">Le texte de la note devient le titre. Le tableau blanc est enregistré avec les liens{dirty ? ' et vos changements en cours' : ''} ; en cas d’échec, rien n’est écrit.</p>
      {types.length > 1 && (
        <FormField label="Type" htmlFor="whiteboard-tasks-type">
          <select id="whiteboard-tasks-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
            {types.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </FormField>
      )}
      <Button size="sm" disabled={busy || saving} onClick={() => void run()}>{count > 1 ? 'Créer et relier' : 'Créer et relier la note'}</Button>
    </details>
  );
}
