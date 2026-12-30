/**
 * Section « Découpage » de la fiche d'un élément (BAO-2, D-259) : parent (choix parmi les éléments du projet, ou « aucun »),
 * sous-éléments avec leur case, leur statut, leur responsable et leur échéance (D-560), « Ajouter un sous-élément » (titre seul ; la fiche
 * reste ouverte et le champ garde le curseur ; plusieurs lignes collées font autant de sous-éléments).
 * Lecture : toujours (les éléments sont déjà lus). Gestes : seulement si le projet est modifiable. Le choix d'un parent passe par la règle unique (`judgeParentMove`) avant l'appel.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { findType, stateCategory } from '../../../../core/domain/method-model';
import { itemWritable } from '../../../../core/domain/project-writable';
import { judgeParentMove } from '../../../../core/domain/wbs-tree';
import { call, toApiError, withBatch } from '../../../api/client';
import { undoNotSavedSentence } from '../../../api/atomic';
import { useQuery } from '../../../api/hooks';
import { refusalText } from '../../../api/refusal';
import { SectionFold } from '../../../components/SectionFold';
import { Button } from '../../../components/ui';
import { isCopy } from '../copy-text';
import { createDeletedItemsLoader } from '../deleted-items';
import { ADD_CHILD, ADD_CHILD_LABEL, ADD_CHILD_TITLE, addedText, CHILDREN_LABEL, CHILDREN_NONE, deleteChildrenText, movedText, PARENT_LABEL, PARENT_GONE, PARENT_NONE, removedText, SECTION_TITLE, UNDO } from './wbs-messages';
import { ancestorsIn, subtreeHeightIn, wbsIndex } from './wbs-model';
import { undoParentMove, type ParentMove } from './wbs-undo';
import { addChildren, NOTHING_ADDED, titlesPaste, undoAdded } from '../tasks/add-titles';
import { TaskLine } from '../tasks/TaskLine';
import { isChecked } from '../tasks/task-gestures';
import { skippedLine, useTaskGestures } from '../tasks/use-task-gestures';
import { ProgressBar } from '../../../components/progress-bar';
import './wbs.css';

/**
 * Éléments qui peuvent devenir parent de `item` (règle unique, comme le service) : ni lui, ni un descendant, profondeur bornée.
 * `deleted` : éléments supprimés lus, comptés dans les niveaux comme le fait le service, jamais proposés. Une seule table.
 */
export function parentChoices(item: Item, items: readonly Item[], deleted: readonly Item[] = []): Item[] {
  const index = wbsIndex(items, deleted);
  const height = subtreeHeightIn(index, item.id);
  return items
    .filter((c) => !c.deletedAt && c.id !== item.id)
    .filter((c) => judgeParentMove({ itemId: item.id, itemRef: item.ref, parentId: c.id, parentRef: c.ref, ancestorsOfParent: ancestorsIn(index, c.id), subtreeHeight: height }).ok)
    .sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
}

/** Phrase ajoutée à la confirmation de suppression d'un parent (proposition de la question 4), vide sans sous-élément. */
export function childrenWarning(items: readonly Item[], id: string): string {
  const n = items.filter((i) => i.parentId === id && !i.deletedAt).length;
  return n > 0 ? `\n\n${deleteChildrenText(n)}` : '';
}

/**
 * Clé de relecture des éléments supprimés (relance 2) : les identifiants des éléments vivants, triés. Une modification (titre,
 * champs, parent, révision) ne la change pas ; une suppression, une restauration ou une création, si.
 */
export function deletedReloadKey(items: readonly Item[]): string {
  return items
    .filter((i) => !i.deletedAt)
    .map((i) => i.id)
    .sort()
    .join(' ');
}

/** Ce qui vient d'être fait dans la section, et de quoi le défaire. */
export interface WbsLive {
  text: string;
  undo?: { move: ParentMove } | { added: Item[] };
}

export interface WbsSectionViewProps {
  item: Item;
  def: MethodDefinition;
  items: readonly Item[];
  /** Éléments supprimés du projet (comptés dans les niveaux, jamais proposés). */
  deleted?: readonly Item[] | undefined;
  /** Projet modifiable : choix du parent et ajout d'un sous-élément. */
  writable: boolean;
  busy: boolean;
  live: WbsLive | null;
  onParent(parentId: string | null): void;
  /** Rend vrai quand c'est créé : le champ se vide pour le suivant. */
  onAdd(titles: readonly string[]): Promise<boolean>;
  /** Collage refusé en entier : la raison. */
  onRefuse(why: string): void;
  onOpen(id: string): void;
  onCheck(item: Item, done: boolean): void;
  onUndo(undo: NonNullable<WbsLive['undo']>): Promise<void>;
}

/** Rendu sans état de la section (essais et fiche). */
export function WbsSectionView(p: WbsSectionViewProps) {
  const [title, setTitle] = useState('');
  const children = p.items.filter((i) => i.parentId === p.item.id && !i.deletedAt).sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  const parent = p.item.parentId ? p.items.find((i) => i.id === p.item.parentId) : undefined;
  const gone = p.item.parentId ? p.deleted?.find((i) => i.id === p.item.parentId) : undefined;
  const choices = useMemo(() => (p.writable ? parentChoices(p.item, p.items, p.deleted) : []), [p.writable, p.item, p.items, p.deleted]);
  // « Annulé » ne compte ni comme fait, ni comme à faire.
  const counted = children.filter((c) => stateCategory(p.def, c.typeKey, c.state) !== 'cancelled');
  const done = counted.filter((c) => isChecked(p.def, c)).length;
  const input = useRef<HTMLInputElement>(null);
  const focusInput = () => void window.setTimeout(() => input.current?.focus(), 0);
  const add = (titles: readonly string[]) =>
    void p.onAdd(titles).then((ok) => {
      if (ok) setTitle('');
      focusInput();
    });
  const selectId = `wbs-parent-${p.item.id}`;
  const addId = `wbs-add-${p.item.id}`;
  return (
    <section className="wbs-section" data-testid="wbs-section" aria-labelledby={`wbs-section-${p.item.id}`}>
      <SectionFold filled={!!p.item.parentId || children.length > 0} heading={<h3 id={`wbs-section-${p.item.id}`}>{SECTION_TITLE}</h3>}>
      {p.writable ? (
        <p className="small">
          <label htmlFor={selectId}>{PARENT_LABEL} </label>
          <select id={selectId} value={p.item.parentId ?? ''} disabled={p.busy} onChange={(e) => p.onParent(e.target.value === '' ? null : e.target.value)} data-testid="wbs-parent">
            <option value="">{PARENT_NONE}</option>
            {p.item.parentId && !choices.some((c) => c.id === p.item.parentId) && (
              <option value={p.item.parentId}>{parent ? `${parent.ref} « ${parent.title} »` : gone ? `${PARENT_GONE} : ${gone.ref} « ${gone.title} »` : PARENT_GONE}</option>
            )}
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ref} « {c.title} »
              </option>
            ))}
          </select>
        </p>
      ) : (
        <p className="small" data-testid="wbs-parent-text">
          {PARENT_LABEL} : {parent ? `${parent.ref} « ${parent.title} »` : p.item.parentId ? PARENT_GONE : PARENT_NONE}
        </p>
      )}
      <p className="small task-lines-head">
        {CHILDREN_LABEL}
        {counted.length > 0 && (
          <span data-testid="wbs-progress">
            {done} sur {counted.length} {done > 1 ? 'terminés' : 'terminé'} <ProgressBar done={done} counted={counted.length} />
          </span>
        )}
      </p>
      {children.length === 0 ? (
        <p className="small muted">{CHILDREN_NONE}</p>
      ) : (
        <ul className="task-lines" data-testid="wbs-children">
          {children.map((c) => (
            <TaskLine key={c.id} item={c} def={p.def} onOpen={p.onOpen} onCheck={p.writable ? p.onCheck : undefined} />
          ))}
        </ul>
      )}
      {p.writable && (
        <form
          className="wbs-section-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) add([title.trim()]);
          }}
        >
          <label htmlFor={addId} className="sr-only">
            {ADD_CHILD_LABEL}
          </label>
          <input
            ref={input}
            id={addId}
            type="text"
            maxLength={500}
            placeholder={ADD_CHILD_TITLE}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onPaste={(e) => {
              const read = titlesPaste(e);
              if (!read) return;
              e.preventDefault();
              // Le navigateur envoie encore le collage à un champ désactivé qui avait le curseur : un second collage créerait tout en double.
              if (p.busy) p.onRefuse('Un ajout est en cours : collez de nouveau dans un instant.');
              else if ('why' in read) p.onRefuse(read.why);
              else add(read.lines);
            }}
            disabled={p.busy}
            data-testid="wbs-add-title"
          />
          <Button size="sm" type="submit" disabled={p.busy || !title.trim()} data-testid="wbs-add">
            {ADD_CHILD}
          </Button>
        </form>
      )}
      <div className="wbs-live small" role="status" aria-live="polite" data-testid="wbs-section-live">
        {p.live && <span>{p.live.text}</span>}
        {p.live?.undo && (
          <Button size="sm" variant="ghost" disabled={p.busy} onClick={() => void p.onUndo(p.live!.undo!).then(focusInput)}>
            {UNDO}
          </Button>
        )}
      </div>
      </SectionFold>
    </section>
  );
}

export function WbsSection({ item, def, projectId, items, onOpenItem }: { item: Item; def: MethodDefinition; projectId: string; items: Item[]; onOpenItem?: ((id: string) => void) | undefined }) {
  const project = useQuery(() => call('projects.get', { id: projectId }).then((d) => d?.project ?? null), [projectId]);
  const writable = !item.deletedAt && !item.copy && project.data != null && !isCopy(project.data) && itemWritable(project.data, def, item.typeKey);
  // Supprimés du projet, lus seulement si le geste est permis : niveaux comptés comme le service.
  const loader = useMemo(() => createDeletedItemsLoader(), []);
  useEffect(() => () => loader.cancel(), [loader]);
  // Relus seulement quand la liste des vivants change (suppression, restauration, création), pas à chaque modification ni à
  // chaque avis de changement (`refreshOn` : jamais ; la liste `items`, relue par la fiche, porte déjà ces avis).
  const reloadKey = useMemo(() => deletedReloadKey(items), [items]);
  const deleted = useQuery(
    () => (writable && project.data ? loader.load(project.data) : Promise.resolve([] as Item[])),
    // Identifiant du projet, pas l'objet : `projects.get` relu rend un objet neuf à chaque avis.
    [writable, project.data?.id, reloadKey],
    () => false,
  );
  const gestures = useTaskGestures(projectId, def);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<WbsLive | null>(null);
  if (!findType(def, item.typeKey) || item.copy) return null;
  const all = items.some((i) => i.id === item.id) ? items : [...items, item];
  const refOf = (id: string | null) => (id ? all.find((i) => i.id === id)?.ref ?? null : null);
  const onParent = async (parentId: string | null) => {
    setBusy(true);
    const before = item.parentId ?? null;
    try {
      await call('items.setParent', { id: item.id, parentId });
      setLive({ text: movedText(item.ref, refOf(parentId)), undo: { move: { itemId: item.id, ref: item.ref, before, after: parentId } } });
    } catch (e) {
      setLive({ text: toApiError(e).message });
    } finally {
      setBusy(false);
    }
  };
  const onRefuse = (why: string) => setLive({ text: `${NOTHING_ADDED}. ${why}` });
  const onAdd = async (titles: readonly string[]): Promise<boolean> => {
    setBusy(true);
    try {
      const added = await addChildren(withBatch, item, titles);
      setLive({ text: addedText(added.map((i) => i.ref), item.ref), undo: { added } });
      return true;
    } catch (e) {
      onRefuse(refusalText(toApiError(e)));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const onUndo = async (undo: NonNullable<WbsLive['undo']>) => {
    setBusy(true);
    try {
      if ('move' in undo) {
        const out = await undoParentMove(undo.move, { get: (id) => call('items.get', { id }), setParent: (id, parentId) => call('items.setParent', { id, parentId }) });
        setLive({ text: out.text });
      } else {
        const { removed, skipped } = await undoAdded(withBatch, undo.added);
        setLive({ text: [removedText(removed), skippedLine(skipped)].filter(Boolean).join(' ') });
      }
    } catch (e) {
      setLive({ text: undoNotSavedSentence(toApiError(e).message), undo });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
    <WbsSectionView
      item={item}
      def={def}
      items={all}
      deleted={deleted.data ?? undefined}
      writable={writable}
      busy={busy || gestures.busy}
      live={live}
      onParent={(id) => void onParent(id)}
      onAdd={onAdd}
      onRefuse={onRefuse}
      onCheck={(i, d) => void gestures.check([i], d)}
      onOpen={(id) => onOpenItem?.(id)}
      onUndo={onUndo}
    />
    {gestures.dialog}
    </>
  );
}
