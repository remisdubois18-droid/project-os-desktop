/**
 * Section « Dépendances » de la fiche (D-560, UC-16, UC-21) : ce que cette tâche attend, ce qu'elle bloque, et l'ajout d'un lien en cherchant
 * une tâche par son titre ou sa référence. Mêmes liens et mêmes règles que le Gantt (`gantt-write.ts`, `core/links.ts` : boucle, doublon).
 * Un lien simple (« Reliée à ») se montre dans « Éléments reliés ». Un lien vers un autre projet se lit dans « Dépendances » du planning.
 */
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Item, Link } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { stateCategory } from '../../../../core/domain/method-model';
import { searchFold } from '../../../../core/domain/search-text';
import { DEPENDENCY_KIND } from '../../../../core/portfolio/dependencies';
import { CHAIN_LINK_KIND } from '../../../../core/raid/treatments';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Sign } from '../../../components/icons';
import { ReadFailed } from '../../../components/query-state';
import { SectionFold } from '../../../components/SectionFold';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { TaskLine } from './TaskLine';
import { useTaskGestures } from './use-task-gestures';

export type LinkRelation = 'waits' | 'blocks' | 'related';
export const RELATION_LABELS: Record<LinkRelation, string> = { waits: 'Attend', blocks: 'Bloque', related: 'Reliée à' };
const SUGGESTIONS = 8;
/** Tâches déjà reliées citées avant « et N autres ». */
const LINKED_SHOWN = 3;
const kindOf = (relation: LinkRelation): string => (relation === 'related' ? CHAIN_LINK_KIND : DEPENDENCY_KIND);

export interface LinkedTask {
  link: Link;
  item: Item;
}

/** Tâches attendues et bloquées par `item`, parmi les éléments vivants du projet ; `hidden` : liens dont l'autre bout n'est pas ici. */
export function dependenciesOf(item: Item, links: readonly Link[], items: readonly Item[]): { waits: LinkedTask[]; blocks: LinkedTask[]; hidden: number } {
  const byId = new Map(items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const waits: LinkedTask[] = [];
  const blocks: LinkedTask[] = [];
  let hidden = 0;
  for (const link of links) {
    if (link.kind !== DEPENDENCY_KIND) continue;
    const out = link.fromId === item.id;
    const other = byId.get(out ? link.toId : link.fromId);
    if (!other) hidden += 1;
    else (out ? waits : blocks).push({ link, item: other });
  }
  return { waits, blocks, hidden };
}

/** Éléments vivants dont la référence et le titre contiennent tous les mots cherchés. */
function matching(items: readonly Item[], query: string): Item[] {
  const words = searchFold(query).split(/\s+/).filter(Boolean);
  return words.length === 0 ? [] : items.filter((i) => !i.deletedAt && words.every((w) => searchFold(`${i.ref} ${i.title}`).includes(w)));
}

/** Tâches proposées pour un lien : ni elle-même, ni une déjà liée ainsi ; les ouvertes d'abord. */
export function linkSuggestions(def: MethodDefinition, item: Item, items: readonly Item[], taken: ReadonlySet<string>, query: string): Item[] {
  const closed = (i: Item) => ['done', 'cancelled'].includes(stateCategory(def, i.typeKey, i.state) ?? '');
  return matching(items, query)
    .filter((i) => i.id !== item.id && !taken.has(i.id))
    .sort((a, b) => Number(closed(a)) - Number(closed(b)) || a.ref.localeCompare(b.ref, 'fr', { numeric: true }))
    .slice(0, SUGGESTIONS);
}

/** Pourquoi rien n'est proposé : la tâche cherchée est déjà reliée (et comment), c'est celle de la fiche, ou aucune ne porte ces mots. */
export function nothingFoundText(item: Item, items: readonly Item[], links: readonly Link[], relation: LinkRelation, query: string): string {
  const hits = matching(items, query);
  const linked = hits.flatMap((i) => {
    const link = links.find((l) => l.kind === kindOf(relation) && ((l.fromId === item.id && l.toId === i.id) || (l.fromId === i.id && l.toId === item.id)));
    return link ? [`${i.ref} ${i.title} (${RELATION_LABELS[relation === 'related' ? 'related' : link.fromId === item.id ? 'waits' : 'blocks']})`] : [];
  });
  if (linked.length > 0) {
    const more = linked.length - LINKED_SHOWN;
    return `${linked.length > 1 ? 'Déjà reliées' : 'Déjà reliée'} : ${linked.slice(0, LINKED_SHOWN).join(', ')}${more > 0 ? ` et ${plural(more, 'autre', 'autres')}` : ''}.`;
  }
  return hits.some((i) => i.id === item.id) ? 'Un élément ne se relie pas à lui-même.' : 'Aucune tâche trouvée.';
}

export function ItemLinksSection({ item, def, projectId, items, writable, onOpenItem }: { item: Item; def: MethodDefinition; projectId: string; items: Item[]; writable: boolean; onOpenItem?: ((id: string) => void) | undefined }) {
  const toast = useToast();
  const gestures = useTaskGestures(projectId, def);
  const links = useQuery(
    () => call('links.list', { projectId, itemId: item.id, includeIncoming: true }),
    [projectId, item.id],
    (n) => n.some((x) => x.projectId === projectId && x.entityKind === 'link'),
  );
  const [relation, setRelation] = useState<LinkRelation>('waits');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const base = useId();

  const { waits, blocks, hidden } = useMemo(() => dependenciesOf(item, links.data ?? [], items), [item, links.data, items]);
  const pending = waits.filter((w) => !['done', 'cancelled'].includes(stateCategory(def, w.item.typeKey, w.item.state) ?? '')).length;
  const taken = useMemo(() => {
    const ofKind = (links.data ?? []).filter((l) => l.kind === kindOf(relation));
    return new Set(ofKind.map((l) => (l.fromId === item.id ? l.toId : l.fromId)));
  }, [links.data, relation, item.id]);
  const found = linkSuggestions(def, item, items, taken, query);
  if (item.deletedAt || item.copy) return null;
  if (!writable && waits.length + blocks.length === 0 && !links.error) return null;

  const run = async (work: () => Promise<unknown>, done: string, undo: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      const back = () =>
        void undo()
          .then(links.reload)
          .catch((e: unknown) => toast.error('Rien n’a été annulé', [toApiError(e).message]));
      toast.success(done, { actions: [{ label: 'Annuler', run: back }] });
      links.reload();
    } catch (e) {
      toast.error('Rien n’a changé', [toApiError(e).message]);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  };
  const add = (other: Item) => {
    // « A attend B » : A dépend de B. « Reliée à » : un lien simple, dans les deux sens.
    const [fromId, toId] = relation === 'blocks' ? [other.id, item.id] : [item.id, other.id];
    let id = '';
    void run(
      async () => {
        id = (await call('links.create', { projectId, fromId, toId, kind: kindOf(relation) })).id;
        setQuery('');
        setActive(0);
      },
      `${item.ref} ${relation === 'waits' ? 'attend' : relation === 'blocks' ? 'bloque' : 'est reliée à'} ${other.ref}.`,
      () => call('links.delete', { id }),
    );
  };
  const remove = ({ link, item: other }: LinkedTask) =>
    void run(
      () => call('links.delete', { id: link.id }),
      `Le lien avec ${other.ref} est retiré.`,
      () =>
        call('links.create', {
          projectId: link.projectId,
          fromId: link.fromId,
          toId: link.toId,
          kind: link.kind,
          ...(link.dependencyType ? { dependencyType: link.dependencyType } : {}),
          ...(link.lagDays ? { lagDays: link.lagDays } : {}),
        }),
    );
  const onKey = (e: KeyboardEvent) => {
    if (found.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((active + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      add(found[Math.min(active, found.length - 1)]!);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setQuery('');
    }
  };
  const list = (title: string, rows: LinkedTask[], testId: string) =>
    rows.length > 0 && (
      <>
        <h4 className="task-lines-title">{title}</h4>
        <ul className="task-lines" data-testid={testId}>
          {rows.map((r) => (
            <TaskLine key={r.link.id} item={r.item} def={def} onOpen={onOpenItem} onCheck={writable ? (i, d) => void gestures.check([i], d) : undefined}>
              {writable && (
                <button type="button" className="task-line-remove" disabled={busy} aria-label={`Retirer le lien avec ${r.item.ref}`} onClick={() => remove(r)}>
                  <Sign kind="no" />
                </button>
              )}
            </TaskLine>
          ))}
        </ul>
      </>
    );
  const listId = `${base}-found`;
  return (
    <section className="item-links" data-testid="item-links" aria-labelledby={`${base}-title`}>
      <SectionFold
        filled={waits.length + blocks.length + hidden > 0 || !!links.error}
        heading={
          <h3 id={`${base}-title`}>
            Dépendances {pending > 0 && <span className="task-lines-note">{plural(pending, 'élément à finir avant', 'éléments à finir avant')}</span>}
          </h3>
        }
      >
      {links.error && <ReadFailed what="les dépendances" error={links.error} onRetry={links.reload} stale={!!links.data} testId="dependances-non-lues" />}
      {list('Attend', waits, 'item-links-waits')}
      {list('Bloque', blocks, 'item-links-blocks')}
      {hidden > 0 && <p className="small muted">{plural(hidden, 'autre dépendance', 'autres dépendances')} vers un autre projet ou vers un élément supprimé.</p>}
      {writable && (
        <div className="item-links-add">
          <label className="sr-only" htmlFor={`${base}-relation`}>
            Sorte de lien
          </label>
          <select id={`${base}-relation`} value={relation} onChange={(e) => setRelation(e.target.value as LinkRelation)}>
            {(Object.keys(RELATION_LABELS) as LinkRelation[]).map((r) => (
              <option key={r} value={r}>
                {RELATION_LABELS[r]}
              </option>
            ))}
          </select>
          <div className="item-links-search" data-typing-ignored>
            <input
              ref={input}
              type="text"
              role="combobox"
              autoComplete="off"
              aria-label="Tâche à relier"
              aria-expanded={found.length > 0}
              aria-controls={listId}
              aria-activedescendant={found.length > 0 ? `${listId}-${Math.min(active, found.length - 1)}` : undefined}
              placeholder="Rechercher un élément à relier"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
            />
            <ul id={listId} role="listbox" aria-label="Tâches trouvées" className="item-links-found" hidden={found.length === 0}>
              {found.map((i, n) => (
                <li key={i.id} id={`${listId}-${n}`} role="option" aria-selected={n === Math.min(active, found.length - 1)} onMouseDown={(e) => e.preventDefault()} onClick={() => add(i)}>
                  <span className="ref">{i.ref}</span> {i.title}
                </li>
              ))}
            </ul>
            {query.trim() !== '' && found.length === 0 && (
              <p className="small muted" role="status">
                {nothingFoundText(item, items, links.data ?? [], relation, query)}
              </p>
            )}
          </div>
        </div>
      )}
      </SectionFold>
      {gestures.dialog}
    </section>
  );
}
