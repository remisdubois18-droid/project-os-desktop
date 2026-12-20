/**
 * Section « Découpage » de la fiche d'un élément (BAO-2, D-259) : parent (choix parmi les éléments du projet, ou « aucun »),
 * sous-éléments, « Ajouter un sous-élément » (titre seul, `items.create` avec `parentId`, puis ouverture de la fiche).
 * Lecture : toujours (les éléments sont déjà lus). Gestes : seulement si le projet est modifiable (V1 sans comptes
 * ni droits, D-428). Le choix d'un parent passe par la règle unique (`judgeParentMove`) avant l'appel.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { findType } from '../../../../core/domain/method-model';
import { projectWritable } from '../../../../core/domain/project-writable';
import { judgeParentMove, parentTypeFits } from '../../../../core/domain/wbs-tree';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Button } from '../../../components/ui';
import { isCopy } from '../copy-text';
import { createDeletedItemsLoader } from '../deleted-items';
import { ADD_CHILD, ADD_CHILD_LABEL, ADD_CHILD_TITLE, CHILDREN_LABEL, CHILDREN_NONE, deleteChildrenText, movedText, PARENT_LABEL, PARENT_NONE, SECTION_TITLE, UNDO } from './wbs-messages';
import { ancestorsIn, subtreeHeightIn, wbsIndex } from './wbs-model';
import { undoParentMove, type ParentMove } from './wbs-undo';
import './wbs.css';

/**
 * Éléments qui peuvent devenir parent de `item` (règle unique, comme le service) : ni lui, ni un descendant, profondeur bornée.
 * `deleted` : éléments supprimés lus, comptés dans les niveaux comme le fait le service, jamais proposés. Une seule table.
 * `def` donné : seuls les types qui vont avec celui de l'élément sont proposés (`parentTypeFits`, audit du 18/12/2026, GES-02).
 */
export function parentChoices(item: Item, items: readonly Item[], deleted: readonly Item[] = [], def?: MethodDefinition): Item[] {
  const index = wbsIndex(items, deleted);
  const height = subtreeHeightIn(index, item.id);
  const traitsOf = (typeKey: string) => (def ? findType(def, typeKey)?.traits ?? [] : []);
  const fits = (c: Item) => !def || parentTypeFits({ typeKey: item.typeKey, traits: traitsOf(item.typeKey) }, { typeKey: c.typeKey, traits: traitsOf(c.typeKey) });
  return items
    .filter((c) => !c.deletedAt && c.id !== item.id)
    .filter(fits)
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

export interface WbsSectionViewProps {
  item: Item;
  items: readonly Item[];
  /** Éléments supprimés du projet (comptés dans les niveaux, jamais proposés). */
  deleted?: readonly Item[] | undefined;
  /** Méthode du projet : parents proposés parmi les types qui vont avec celui de l'élément (GES-02). */
  def?: MethodDefinition | undefined;
  canMove: boolean;
  canCreate: boolean;
  busy: boolean;
  live: { text: string; move: ParentMove | null } | null;
  onParent(parentId: string | null): void;
  onAdd(title: string): void;
  onOpen(id: string): void;
  onUndo(m: ParentMove): void;
}

/** Rendu sans état de la section (essais et fiche). */
export function WbsSectionView(p: WbsSectionViewProps) {
  const [title, setTitle] = useState('');
  const children = p.items.filter((i) => i.parentId === p.item.id && !i.deletedAt).sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  const parent = p.item.parentId ? p.items.find((i) => i.id === p.item.parentId) : undefined;
  const choices = useMemo(() => (p.canMove ? parentChoices(p.item, p.items, p.deleted, p.def) : []), [p.canMove, p.item, p.items, p.deleted, p.def]);
  const selectId = `wbs-parent-${p.item.id}`;
  const addId = `wbs-add-${p.item.id}`;
  return (
    <section className="wbs-section" data-testid="wbs-section" aria-labelledby={`wbs-section-${p.item.id}`}>
      <h3 id={`wbs-section-${p.item.id}`}>{SECTION_TITLE}</h3>
      {p.canMove ? (
        <p className="small">
          <label htmlFor={selectId}>{PARENT_LABEL} </label>
          <select id={selectId} value={p.item.parentId ?? ''} disabled={p.busy} onChange={(e) => p.onParent(e.target.value === '' ? null : e.target.value)} data-testid="wbs-parent">
            <option value="">{PARENT_NONE}</option>
            {parent && !choices.some((c) => c.id === parent.id) && (
              <option value={parent.id}>
                {parent.ref} « {parent.title} »
              </option>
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
          {PARENT_LABEL} : {parent ? `${parent.ref} « ${parent.title} »` : p.item.parentId ? 'supprimé ou hors de votre vue' : PARENT_NONE}
        </p>
      )}
      <p className="small">{CHILDREN_LABEL} :</p>
      {children.length === 0 ? (
        <p className="small muted">{CHILDREN_NONE}</p>
      ) : (
        <ul className="wbs-section-children" data-testid="wbs-children">
          {children.map((c) => (
            <li key={c.id}>
              <button type="button" className="link-button" onClick={() => p.onOpen(c.id)}>
                {c.ref} « {c.title} »
              </button>
            </li>
          ))}
        </ul>
      )}
      {p.canCreate && (
        <form
          className="wbs-section-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) p.onAdd(title.trim());
          }}
        >
          <label htmlFor={addId} className="sr-only">
            {ADD_CHILD_LABEL}
          </label>
          <input id={addId} type="text" placeholder={ADD_CHILD_TITLE} value={title} onChange={(e) => setTitle(e.target.value)} disabled={p.busy} data-testid="wbs-add-title" />
          <Button size="sm" type="submit" disabled={p.busy || !title.trim()} data-testid="wbs-add">
            {ADD_CHILD}
          </Button>
        </form>
      )}
      <div className="wbs-live small" role="status" aria-live="polite" data-testid="wbs-section-live">
        {p.live && <span>{p.live.text}</span>}
        {p.live?.move && (
          <Button size="sm" variant="ghost" onClick={() => p.onUndo(p.live!.move!)}>
            {UNDO}
          </Button>
        )}
      </div>
    </section>
  );
}

export function WbsSection({ item, def, projectId, items, onOpenItem }: { item: Item; def: MethodDefinition; projectId: string; items: Item[]; onOpenItem?: ((id: string) => void) | undefined }) {
  const project = useQuery(() => call('projects.get', { id: projectId }).then((d) => d?.project ?? null), [projectId]);
  const writable = !item.deletedAt && !item.copy && project.data != null && !isCopy(project.data) && projectWritable(project.data);
  const rights = useQuery(
    async () => ({ move: writable, create: writable }),
    [projectId, writable],
  );
  // Supprimés du projet, lus seulement si le geste est permis : niveaux comptés comme le service.
  const loader = useMemo(createDeletedItemsLoader, []);
  useEffect(() => () => loader.cancel(), [loader]);
  // Relus seulement quand la liste des vivants change (suppression, restauration, création), pas à chaque modification ni à
  // chaque avis de changement (`refreshOn` : jamais ; la liste `items`, relue par la fiche, porte déjà ces avis).
  const reloadKey = useMemo(() => deletedReloadKey(items), [items]);
  const deleted = useQuery(
    () => (rights.data?.move && project.data ? loader.load(project.data) : Promise.resolve([] as Item[])),
    // Identifiant et copie du projet, pas l'objet : `projects.get` relu rend un objet neuf à chaque avis.
    [rights.data?.move, project.data?.id, project.data ? isCopy(project.data) : false, reloadKey],
    () => false,
  );
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<{ text: string; move: ParentMove | null } | null>(null);
  if (!findType(def, item.typeKey) || item.copy) return null;
  const all = items.some((i) => i.id === item.id) ? items : [...items, item];
  const refOf = (id: string | null) => (id ? all.find((i) => i.id === id)?.ref ?? null : null);
  const onParent = async (parentId: string | null) => {
    setBusy(true);
    const before = item.parentId ?? null;
    try {
      await call('items.setParent', { id: item.id, parentId });
      setLive({ text: movedText(item.ref, refOf(parentId)), move: { itemId: item.id, ref: item.ref, before, after: parentId } });
    } catch (e) {
      setLive({ text: toApiError(e).message, move: null });
    } finally {
      setBusy(false);
    }
  };
  const onAdd = async (title: string) => {
    setBusy(true);
    try {
      const child = await call('items.create', { projectId, typeKey: item.typeKey, title, parentId: item.id });
      setLive({ text: `${child.ref} créé sous ${item.ref}.`, move: null });
      onOpenItem?.(child.id);
    } catch (e) {
      setLive({ text: toApiError(e).message, move: null });
    } finally {
      setBusy(false);
    }
  };
  const onUndo = async (m: ParentMove) => {
    const out = await undoParentMove(m, { get: (id) => call('items.get', { id }), setParent: (id, parentId) => call('items.setParent', { id, parentId }) });
    setLive({ text: out.text, move: null });
  };
  return (
    <WbsSectionView
      item={item}
      items={all}
      deleted={deleted.data ?? undefined}
      def={def}
      canMove={!!rights.data?.move}
      canCreate={!!rights.data?.create}
      busy={busy}
      live={live}
      onParent={(id) => void onParent(id)}
      onAdd={(t) => void onAdd(t)}
      onOpen={(id) => onOpenItem?.(id)}
      onUndo={(m) => void onUndo(m)}
    />
  );
}
