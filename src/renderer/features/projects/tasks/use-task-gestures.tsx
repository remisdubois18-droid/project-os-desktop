/**
 * Gestes sur les tâches, côté écran (D-560, D-561) : lance `task-gestures.ts`, dit ce qui a été fait, propose « Annuler » et demande le motif
 * d'un statut qui en exige un. Un statut atteint est annoncé (`publishUndoable`) : une tâche qui se répète avance d'où qu'on la termine.
 */
import { useRef, useState, type ReactNode } from 'react';
import type { Item, TransitionOption } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { findState, findType, findWorkflow } from '../../../../core/domain/method-model';
import { referenceChoices } from '../../../../core/domain/reference-choices';
import { notSavedSentence, undoNotSavedSentence } from '../../../api/atomic';
import { call, toApiError, withBatch } from '../../../api/client';
import { refusalText } from '../../../api/refusal';
import { useQuery } from '../../../api/hooks';
import { QueryView } from '../../../components/query-state';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { afterRefusal, useUndoOwner, type UndoOutcome } from '../../../components/undo/last-gestures';
import { Button, FormField, Modal } from '../../../components/ui';
import { publishUndoable } from '../status-repeat/status-events';
import { touchesDates } from './late-successors';
import { useLateSuccessors } from './use-late-successors';
import { TransitionAskFields, useTransitionAnswers } from '../transition-ask';
import type { StatusUndoInfo } from '../status-repeat/status-repeat-run';
import { undoWithGesture } from '../status-repeat/status-repeat-screen';
import { changeParent, changeStatus, changeValues, deleteItems, doneTarget, setLabel, stateByLabel, undoneIds, type GestureResult, type NeedsAnswers, type Skipped, type StatusAnswers, type TaskPatch, type TaskUndo } from './task-gestures';
import type { BlockRow } from './block-edit';
import { changeBlock, undoGestures } from './block-run';
import { isLinkField } from '../../../../core/domain/link-fields';

const nameOf = (items: readonly Item[]) => (items.length === 1 ? `« ${items[0]!.title} » (${items[0]!.ref})` : plural(items.length, 'élément', 'éléments'));

/** « « Devis » (A-3) : Terminée. » devient « « Devis » (A-3), Terminée. », à dire après « C’est annulé : ». */
const undoneText = (items: readonly Item[], text: string) => {
  const name = nameOf(items);
  return text.startsWith(`${name} : `) ? `${name}, ${text.slice(name.length + 3)}` : text;
};

/** « 2 éléments laissés de côté : A-3 (raison), A-7 (raison). » Trois exemples au plus. */
export function skippedLine(skipped: readonly Skipped[]): string {
  if (skipped.length === 0) return '';
  // Une même raison ne se dit qu'une fois.
  if (skipped.length > 1 && new Set(skipped.map((s) => s.why)).size === 1) {
    return `${plural(skipped.length, 'élément laissé de côté', 'éléments laissés de côté')} (${skipped.slice(0, 3).map((s) => s.ref).join(', ')}${skipped.length > 3 ? '…' : ''}) : ${skipped[0]!.why.replace(/\.$/, '')}.`;
  }
  const shown = skipped.slice(0, 3).map((s) => `${s.ref} (${s.why.replace(/\.$/, '')})`);
  return `${plural(skipped.length, 'élément laissé de côté', 'éléments laissés de côté')} : ${shown.join(', ')}${skipped.length > 3 ? '…' : '.'}`;
}

export interface TaskGestures {
  busy: boolean;
  /** Coche ou décoche des tâches. */
  check(items: readonly Item[], done: boolean): Promise<boolean>;
  /** `from` : statut que la personne voyait ; s'il a changé depuis, rien n'est écrit. */
  status(items: readonly Item[], label: string, from?: string): Promise<boolean>;
  /** `what` : ce qui a changé, en quelques mots (« responsable changé »). */
  values(items: readonly Item[], patchOf: (item: Item) => TaskPatch | { why: string }, what: string): Promise<boolean>;
  /** Plusieurs cases d'un coup (D-1001) : `cells`, leur nombre. */
  cells(rows: readonly BlockRow[], cells: number): Promise<boolean>;
  parent(items: readonly Item[], parent: Item | null): Promise<boolean>;
  label(items: readonly Item[], label: { id: string; name: string }, attached: boolean): Promise<boolean>;
  remove(items: readonly Item[]): Promise<boolean>;
  /** Fenêtre du motif, à poser dans l'écran. */
  dialog: ReactNode;
}

export function useTaskGestures(projectId: string, def: MethodDefinition): TaskGestures {
  const toast = useToast();
  const sayLate = useLateSuccessors(projectId, def);
  const [busy, setBusy] = useState(false);
  /** Ctrl + Z défait encore ces gestes après leur annonce, tant que l'écran est ouvert (D-1296). */
  const owner = useUndoOwner();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const asked = useRef(new Set<string>());
  const [ask, setAsk] = useState<(NeedsAnswers & { error?: string; answer: ((answers: StatusAnswers | null) => void) | null }) | null>(null);

  /** `next` : actions suivantes que le geste a fait créer (tâches qui se répètent) ; elles partent avec lui. `what` : le geste, à redire quand son annonce est partie. */
  const undo = (u: readonly TaskUndo[], next: ReadonlyMap<string, Promise<StatusUndoInfo | null>>, what?: string): Promise<UndoOutcome> => {
    // À son tour, après les gestes déjà demandés.
    const turn = queue.current
      .then(async () => {
        // Avant d'ouvrir le lot : une création encore en cours attendrait sa fin.
        const made = new Map(await Promise.all([...next].map(async ([id, info]) => [id, await info] as const)));
        return withBatch(async (inBatch) => {
          const r = await undoGestures((fn) => fn(inBatch), u);
          // Seulement pour les tâches dont le statut est bien revenu : ailleurs, la suivante a encore sa raison d'être.
          return { ...r, said: await undoWithGesture(inBatch, projectId, r.statusIds.map((id) => made.get(id) ?? null)) };
        });
      })
      .then((r) => {
        if (r.restored > 0) toast.success([what ? `C’est annulé : ${what}` : 'C’est annulé.', ...r.said, skippedLine(r.skipped)].filter(Boolean).join(' '));
        else toast.error('Rien n’a été annulé', [skippedLine(r.skipped)]);
      })
      .catch((e: unknown): UndoOutcome => {
        const err = toApiError(e);
        toast.error('Rien n’a été annulé', [undoNotSavedSentence(err.message)]);
        return afterRefusal(err);
      });
    queue.current = turn;
    return turn;
  };
  const tell = (r: Omit<GestureResult, 'undo'> & { undo: TaskUndo | readonly TaskUndo[] | null }, text: string, next: ReadonlyMap<string, Promise<StatusUndoInfo | null>> = new Map()): boolean => {
    if (r.changed.length === 0) {
      toast.error('Rien n’a changé', [skippedLine(r.skipped)]);
      return false;
    }
    const undos = r.undo === null ? [] : 'kind' in r.undo ? [r.undo] : r.undo;
    toast.success([text, skippedLine(r.skipped)].filter(Boolean).join(' '), undos.length > 0 ? { actions: [{ label: 'Annuler', run: (byKey) => undo(undos, next, byKey && undoneText(r.changed, text)) }], about: [...new Set(undos.flatMap(undoneIds))], owner } : undefined);
    return true;
  };
  /** Les gestes s'écrivent l'un après l'autre, dans l'ordre où la personne les fait : aucun n'est oublié. */
  const guarded = async (fn: () => Promise<boolean>): Promise<boolean> => {
    waiting.current += 1;
    setBusy(true);
    const mine = queue.current.then(fn);
    queue.current = mine.catch(() => undefined);
    try {
      return await mine;
    } catch (e) {
      const err = toApiError(e);
      toast.error('Rien n’a changé', err.reasons.length > 0 ? err.reasons : [err.code === 'FORBIDDEN' ? refusalText(err) : notSavedSentence(refusalText(err))]);
      return false;
    } finally {
      waiting.current -= 1;
      if (waiting.current === 0) setBusy(false);
    }
  };
  /** Annonce les statuts atteints : une tâche qui se répète avance. */
  const reached = (items: readonly Item[]) => new Map(items.flatMap((i) => (i.state === null ? [] : [[i.id, publishUndoable({ projectId, itemId: i.id, state: i.state })] as const])));
  const late = (changed: readonly Item[], undo: TaskUndo | null | undefined) => {
    const moved = undo?.kind === 'values' ? undo.rows.filter((row) => touchesDates(def, changed.find((i) => i.id === row.id)!.typeKey, Object.keys(row.after.fields ?? {}))) : [];
    sayLate(moved.map((row) => row.id));
  };
  const move = (items: readonly Item[], target: Parameters<typeof changeStatus>[3]) =>
    guarded(async () => {
      let r = await changeStatus(withBatch, def, items, target);
      if ('waiting' in r) {
        const needs = r;
        try {
          for (let error = ''; ; ) {
            const answers = await new Promise<StatusAnswers | null>((answer) => setAsk({ ...needs, error, answer }));
            if (answers === null) return false;
            setAsk({ ...needs, answer: null });
            // Refusé : la fenêtre garde ce qui est écrit et dit pourquoi.
            try {
              r = await changeStatus(withBatch, def, items, target, answers);
              if ('waiting' in r) return false;
              if (!needs.one || r.changed.length > 0) break;
              error = r.skipped.map((x) => x.why).join(' ');
            } catch (e) {
              if (!needs.one) throw e;
              const err = toApiError(e);
              error = err.reasons.join(' ') || notSavedSentence(refusalText(err));
            }
          }
        } finally {
          setAsk(null);
        }
      }
      const next = reached(r.changed);
      const first = r.changed[0];
      return tell(r, first ? `${nameOf(r.changed)} : ${findState(findWorkflow(def, first.typeKey), first.state)?.label ?? first.state}.` : '', next);
    });

  return {
    busy,
    check: async (items, done) => {
      // Un double clic demande deux fois la même chose : une seule écriture.
      const key = `${String(done)} ${items.map((i) => i.id).join(' ')}`;
      if (asked.current.has(key)) return false;
      asked.current.add(key);
      return move(items, (item, options) => doneTarget(def, item, options, done)).finally(() => asked.current.delete(key));
    },
    status: (items, label, from) => move(items, stateByLabel(def, label, from)),
    values: (items, patchOf, what) =>
      guarded(async () => {
        const r = await changeValues(withBatch, items, patchOf, def);
        const told = tell(r, `${nameOf(r.changed)} : ${what}.`);
        late(r.changed, r.undo);
        return told;
      }),
    cells: (rows, cells) =>
      guarded(async () => {
        const r = await changeBlock(withBatch, def, rows);
        const told = tell(r, `${nameOf(r.changed)} : ${r.skipped.length > 0 ? 'cases changées' : plural(cells, 'case changée', 'cases changées')}.`, reached(r.moved));
        late(r.changed, r.undo.find((u) => u.kind === 'values'));
        return told;
      }),
    parent: (items, parent) =>
      guarded(async () => {
        const r = await changeParent(withBatch, items, parent?.id ?? null);
        return tell(r, parent ? `${nameOf(r.changed)} : maintenant sous « ${parent.title} ».` : `${nameOf(r.changed)} : maintenant à la racine.`);
      }),
    label: (items, label, attached) =>
      guarded(async () => {
        const ids = items.map((i) => i.id);
        const changedIds = await withBatch((inBatch) => setLabel(inBatch, projectId, label.id, ids, attached));
        const touched = new Set(changedIds);
        return tell(
          {
            changed: items.filter((i) => touched.has(i.id)),
            skipped: items.filter((i) => !touched.has(i.id)).map((i) => ({ ref: i.ref, why: attached ? 'a déjà l’étiquette' : 'n’a pas l’étiquette' })),
            undo: changedIds.length > 0 ? { kind: 'label', projectId, labelId: label.id, rows: items.filter((i) => touched.has(i.id)).map((i) => ({ id: i.id, ref: i.ref })), attached } : null,
          },
          `${nameOf(items.filter((i) => touched.has(i.id)))} : étiquette « ${label.name} » ${attached ? 'posée' : 'retirée'}.`,
        );
      }),
    remove: (items) =>
      guarded(async () => {
        const r = await deleteItems(withBatch, items);
        return tell(r, `${nameOf(r.changed)} : dans la corbeille.`);
      }),
    dialog: ask && (ask.one ? <AskFields projectId={projectId} def={def} item={ask.one.item} option={ask.one.option} error={ask.error ?? ''} busy={ask.answer === null} onAnswer={(answers) => ask.answer?.(answers)} /> : <AskComment refs={ask.waiting} onAnswer={(comment) => ask.answer?.(comment === null ? null : { comment })} />),
  };
}

/** Champs demandés par le statut (D-596), et son motif s'il en faut un : la même saisie que dans la fiche. */
function AskFields({ projectId, def, item, option, error, busy, onAnswer }: { projectId: string; def: MethodDefinition; item: Item; option: TransitionOption; error: string; busy: boolean; onAnswer: (answers: StatusAnswers | null) => void }) {
  const [comment, setComment] = useState('');
  const type = findType(def, item.typeKey)!;
  const answers = useTransitionAnswers(findWorkflow(def, item.typeKey), type, item, option);
  // Les autres éléments ne servent qu'à un champ qui en désigne un.
  const refers = type.fields.some(isLinkField);
  const others = useQuery(() => (refers ? call('items.list', { projectId }) : Promise.resolve([])), [projectId, refers], () => false);
  const missing = answers.incomplete || (option.commentRequired && !comment.trim());
  return (
    <Modal
      title={`${item.ref} : passer à « ${findState(findWorkflow(def, item.typeKey), option.to)?.label ?? option.label} »`}
      onClose={() => onAnswer(null)}
      footer={
        <>
          <Button onClick={() => onAnswer(null)}>Annuler</Button>
          <Button variant="primary" disabled={missing || busy} aria-busy={busy} onClick={() => onAnswer({ comment: comment.trim() || undefined, fields: answers.fields })}>
            Changer le statut
          </Button>
        </>
      }
    >
      <QueryView q={others} what="les éléments à désigner">
        {(items) => (
          <TransitionAskFields
            type={type}
            answers={answers}
            idPrefix="task-gesture-f"
            referenceOptions={(refType) => referenceChoices(items, refType, item.id)}
          />
        )}
      </QueryView>
      {option.commentRequired && (
        <FormField label="Motif" htmlFor="task-gesture-comment" required hint="Ce statut demande un motif, gardé dans l’historique.">
          <textarea id="task-gesture-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
        </FormField>
      )}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}

function AskComment({ refs, onAnswer }: { refs: string[]; onAnswer: (comment: string | null) => void }) {
  const [comment, setComment] = useState('');
  return (
    <Modal
      title="Pourquoi ce changement ?"
      onClose={() => onAnswer(null)}
      footer={
        <>
          <Button onClick={() => onAnswer(null)}>Annuler</Button>
          <Button variant="primary" disabled={!comment.trim()} onClick={() => onAnswer(comment.trim())}>
            Changer le statut
          </Button>
        </>
      }
    >
      <FormField label="Motif" htmlFor="task-gesture-comment" required hint={`Ce statut demande un motif, gardé dans l’historique. Concerné : ${refs.slice(0, 5).join(', ')}${refs.length > 5 ? '…' : ''}.`}>
        <textarea id="task-gesture-comment" rows={3} data-autofocus value={comment} onChange={(e) => setComment(e.target.value)} />
      </FormField>
    </Modal>
  );
}
