/**
 * Vue Kanban : colonnes = états du workflow configuré. Glisser une carte déclenche la même
 * transition contrôlée que depuis la fiche (conditions, commentaire obligatoire). Les valeurs calculées par un
 * module pour les types de la vue (niveau de risque, document à examiner : écarts EC-09, EC-16) s'affichent sur
 * les cartes.
 */
import { Fragment, useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { Item, TransitionOption } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { displayValue } from '../../../../core/domain/fields';
import { findType, findWorkflow } from '../../../../core/domain/method-model';
import { moduleColumnsFor } from '../../../../core/domain/view-columns';
import { call, toApiError } from '../../../api/client';
import { Button, FormField, Modal } from '../../../components/ui';
import { useToast } from '../../../components/toast';
import { OverdueTag, overdueIds } from '../../../components/overdue';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { dateOf, roleOf } from './common';
import { ModuleCellView, useModuleColumnValues } from './module-columns';
import { announceEdge, announcePosition, KEYBOARD_HINT } from './kanban-messages';
import { insertionIndex, orderColumn, planDrop, planKeyMove, verticalScrollStep, type KeyDirection } from './kanban-order';
import { RANK_OVERFLOW_MESSAGE } from '../../../../core/domain/rank';
import './kanban-board.css';
import { KanbanQuickAdd } from './KanbanQuickAdd';

export function KanbanView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  // Copie partielle (L5-3b), projet clôturé ou archivé : lecture seule — ni glisser-déposer, ni clavier, ni ajout (aucune
  // transition possible ; les éléments d'une copie ne portent pas d'état), pas d'appel aux règles des modules.
  const copy = isCopy(ctx.project);
  const readOnly = copy || ctx.project.status !== 'active';
  const toast = useToast();
  const workflow = findWorkflow(def, view.typeKeys[0]!);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ state: string; index: number } | null>(null);
  const [live, setLive] = useState('');
  const [commentFor, setCommentFor] = useState<{ item: Item; option: TransitionOption; rank: string | null; announce: string | null } | null>(null);
  const [comment, setComment] = useState('');
  const boardRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<{ id: string; until: number } | null>(null);
  // Une touche est ignorée tant que l'écriture de la précédente n'est pas revenue dans la liste (sinon elle partirait de l'ancien ordre).
  const keyLock = useRef<{ items: Item[]; until: number } | null>(null);
  // Dernière position du pointeur pendant un glisser : le défilement vertical continue même quand la main ne bouge plus.
  const pointerY = useRef<number | null>(null);
  const computedDefs = moduleColumnsFor(def, view.typeKeys);
  const computed = useModuleColumnValues(
    ctx,
    copy ? [] : computedDefs.map((c) => c.key),
  );

  // Colonne plus haute que la fenêtre : près du bord haut ou bas, le conteneur défilant le plus proche défile pendant le glisser.
  useEffect(() => {
    if (!dragging) return;
    const timer = setInterval(() => {
      const y = pointerY.current;
      const board = boardRef.current;
      if (y === null || !board) return;
      for (let el: HTMLElement | null = board.parentElement; el; el = el.parentElement) {
        const scrollable = /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight;
        if (!scrollable && el !== document.documentElement) continue;
        const rect = el === document.documentElement ? { top: 0, bottom: window.innerHeight } : el.getBoundingClientRect();
        const step = verticalScrollStep(y, Math.max(rect.top, 0), Math.min(rect.bottom, window.innerHeight));
        if (step === 0) return;
        const before = el.scrollTop;
        el.scrollTop += step;
        if (el.scrollTop !== before) return;
      }
    }, 40);
    return () => clearInterval(timer);
  }, [dragging]);

  // Le nœud de la carte change de place quand l'ordre change : le focus est rendu explicitement à la carte déplacée.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    const active = document.activeElement;
    if (Date.now() > pending.until || (active && active !== document.body && !active.closest('.kanban-card'))) {
      pendingFocus.current = null;
      return;
    }
    const button = boardRef.current?.querySelector<HTMLElement>(`.kanban-card[data-item-id="${pending.id}"] .kanban-card-open`);
    if (button && document.activeElement !== button) button.focus();
  });

  if (!workflow) return <p className="muted">Cette vue nécessite des étapes (colonnes) dans la méthode du projet.</p>;
  const items = ctx.items.filter((i) => view.typeKeys.includes(i.typeKey));
  const columns = workflow.states.map((s) => ({ key: s.key, label: s.label, cards: orderColumn(items.filter((i) => i.state === s.key)) }));
  // Retard : règle du noyau (R1).
  const late = overdueIds(def, ctx.items);

  /** Passe la carte dans une autre colonne, à la position `rank` si elle est donnée. Rend `true` si la carte a bougé. */
  const move = async (item: Item, to: string, opts: { comment?: string; rank?: string | null; announce?: string | null } = {}): Promise<boolean> => {
    if (readOnly || item.state === to) return false;
    try {
      const options = await call('items.availableTransitions', { id: item.id });
      const option = options.find((o) => o.to === to);
      const target = workflow.states.find((s) => s.key === to)?.label ?? to;
      if (!option) {
        toast.error(`Passage vers « ${target} » non prévu`, ['Le workflow de la méthode ne prévoit pas cette transition.']);
        return false;
      }
      if (!option.allowed) {
        toast.error(
          `${item.ref} ne peut pas passer à « ${target} »`,
          option.derogable ? [...option.reasons, 'Une dérogation justifiée est possible depuis la fiche de l’élément.'] : option.reasons,
        );
        return false;
      }
      if (option.commentRequired && opts.comment === undefined) {
        setCommentFor({ item, option, rank: opts.rank ?? null, announce: opts.announce ?? null });
        setComment('');
        return false;
      }
      await call('items.transition', { id: item.id, rev: item.rev, to, ...(opts.comment ? { comment: opts.comment } : {}), ...(opts.rank ? { rank: opts.rank } : {}) });
      toast.success(`${item.ref} → ${target}`);
      if (opts.announce) setLive(opts.announce);
      setCommentFor(null);
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    }
  };

  /** Change la place d'une carte dans sa colonne. */
  const reorder = async (item: Item, rank: string, announce: string): Promise<boolean> => {
    try {
      await call('items.reorder', { id: item.id, rank });
      setLive(announce);
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    }
  };

  const failure = (e: unknown) => toast.error(e instanceof Error && e.message === RANK_OVERFLOW_MESSAGE ? RANK_OVERFLOW_MESSAGE : 'Cette carte ne peut pas être placée ici.');

  const indexAt = (section: HTMLElement, clientY: number): number => {
    const boxes = Array.from(section.querySelectorAll<HTMLElement>('.kanban-card')).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.itemId ?? '', top: r.top, bottom: r.bottom };
    });
    return insertionIndex(clientY, boxes, dragging);
  };

  const onDragOverColumn = (e: DragEvent<HTMLElement>, state: string) => {
    e.preventDefault();
    setOver(state);
    const index = indexAt(e.currentTarget, e.clientY);
    setDrop((d) => (d && d.state === state && d.index === index ? d : { state, index }));
  };

  const onDrop = (e: DragEvent<HTMLElement>, state: string) => {
    e.preventDefault();
    setOver(null);
    setDrop(null);
    pointerY.current = null;
    if (readOnly) return;
    const id = e.dataTransfer.getData('text/plain') || dragging;
    const item = items.find((i) => i.id === id);
    setDragging(null);
    if (!item) return;
    const column = columns.find((c) => c.key === state)!;
    try {
      const plan = planDrop(column.cards, item, indexAt(e.currentTarget, e.clientY));
      if (plan.noop) return;
      const announce = announcePosition(item.ref, plan.position, plan.total, column.label);
      if (item.state === state) {
        if (plan.rank) void reorder(item, plan.rank, announce);
      } else void move(item, state, { rank: plan.rank, announce });
    } catch (err) {
      failure(err);
    }
  };

  /** Alt + flèches : haut / bas = une place dans la colonne ; gauche / droite = colonne voisine, en bas. */
  const onCardKey = (e: KeyboardEvent<HTMLElement>, item: Item) => {
    if (readOnly || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const direction: KeyDirection | undefined = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key] as KeyDirection | undefined;
    if (!direction) return;
    e.preventDefault();
    if (keyLock.current && keyLock.current.items === ctx.items && Date.now() < keyLock.current.until) return;
    const label = columns.find((c) => c.key === item.state)?.label ?? '';
    try {
      const plan = planKeyMove(columns, item.id, direction);
      if (!plan) return;
      if (plan.kind === 'edge') {
        setLive(announceEdge(plan.edge, item.ref, label));
        return;
      }
      pendingFocus.current = { id: item.id, until: Date.now() + 2500 };
      keyLock.current = { items: ctx.items, until: Date.now() + 2000 };
      const release = (done: boolean) => {
        if (!done) keyLock.current = null;
      };
      if (plan.kind === 'reorder') void reorder(item, plan.rank, announcePosition(item.ref, plan.position, plan.total, label)).then(release);
      else {
        const target = columns.find((c) => c.key === plan.to)!.label;
        void move(item, plan.to, { rank: plan.rank, announce: announcePosition(item.ref, plan.position, plan.total, target) }).then(release);
      }
    } catch (err) {
      failure(err);
    }
  };

  /**
   * Pendant un glisser, défile automatiquement le tableau quand le pointeur approche de son bord gauche ou droit :
   * les colonnes hors écran restent atteignables (demande B-6). Plus le pointeur est près du bord, plus c'est rapide.
   */
  const autoScroll = (e: DragEvent<HTMLDivElement>) => {
    pointerY.current = e.clientY;
    const el = boardRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const r = el.getBoundingClientRect();
    const edge = Math.min(96, r.width / 4);
    if (e.clientX > r.right - edge) el.scrollLeft += 6 + Math.round((e.clientX - (r.right - edge)) / 3);
    else if (e.clientX < r.left + edge) el.scrollLeft -= 6 + Math.round((r.left + edge - e.clientX) / 3);
  };

  return (
    <div className="kanban-wrap">
      <div className="view kanban" data-view={view.key} ref={boardRef} onDragOver={autoScroll}>
        {columns.map((col) => {
          const s = workflow.states.find((x) => x.key === col.key)!;
          const lineAt = drop && drop.state === col.key && dragging ? drop.index : null;
          const others = col.cards.filter((c) => c.id !== dragging);
          let seen = 0;
          return (
            <section
              key={s.key}
              className={`kanban-col ${over === s.key ? 'drop-target' : ''} cat-${s.category}`}
              aria-label={`Colonne ${s.label}`}
              data-state={s.key}
              onDragOver={(e) => onDragOverColumn(e, s.key)}
              onDragLeave={(e) => {
                if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
                setOver((o) => (o === s.key ? null : o));
                setDrop((d) => (d && d.state === s.key ? null : d));
              }}
              onDrop={(e) => onDrop(e, s.key)}
            >
              <header className="kanban-col-header">
                <span>{s.label}</span>
                <span className="count">{col.cards.length}</span>
              </header>
              <ul className="kanban-cards">
                {col.cards.map((i) => {
                  const type = findType(def, i.typeKey);
                  const assignee = roleOf(def, i, 'assignee');
                  const due = dateOf(def, i, 'due', 'date');
                  const priorityField = type?.roles?.priority ? type.fields.find((f) => f.key === type.roles?.priority) : undefined;
                  const priority = priorityField ? i.fields[priorityField.key] : undefined;
                  // Trait d'insertion : porté par la carte voisine (avant elle, ou après la dernière), sans rien ajouter à la mise en page.
                  const rank = i.id === dragging ? -1 : seen++;
                  const dropSpot = lineAt === null || rank < 0 ? undefined : rank === lineAt ? 'before' : rank === others.length - 1 && lineAt >= others.length ? 'after' : undefined;
                  return (
                    <Fragment key={i.id}>
                      <li
                        className={`kanban-card ${dragging === i.id ? 'dragging' : ''}${late.has(i.id) ? ' is-overdue' : ''}${dropSpot ? ` drop-${dropSpot}` : ''}`}
                        data-drop={dropSpot}
                        draggable={!readOnly}
                        data-item-ref={i.ref}
                        data-item-id={i.id}
                        onDragStart={(e) => {
                          if (readOnly) return;
                          e.dataTransfer.setData('text/plain', i.id);
                          e.dataTransfer.effectAllowed = 'move';
                          setDragging(i.id);
                        }}
                        onDragEnd={() => {
                          pointerY.current = null;
                          setDragging(null);
                          setDrop(null);
                          setOver(null);
                        }}
                        onKeyDown={(e) => onCardKey(e, i)}
                      >
                        <button type="button" className="kanban-card-open" onClick={() => ctx.openItem(i.id)}>
                          <span className="ref">{i.ref}</span>
                          <span className="kanban-card-title">{i.title}</span>
                        </button>
                        <div className="kanban-card-meta small muted">
                          {assignee ? <span>{String(assignee)}</span> : null}
                          {due ? <span>Échéance {displayValue({ key: 'd', label: 'd', type: 'date' }, due)}</span> : null}
                          {late.has(i.id) ? <OverdueTag compact /> : null}
                          {priority ? <span className={`prio prio-${String(priority)}`}>{displayValue(priorityField, priority)}</span> : null}
                          {computedDefs.map((c) => (
                            <ModuleCellView key={c.key} cell={computed.data?.[c.key]?.[i.id]} column={c.key} />
                          ))}
                        </div>
                      </li>
                    </Fragment>
                  );
                })}
              </ul>
              <KanbanQuickAdd
                ctx={ctx}
                view={view}
                state={s.key}
                stateLabel={s.label}
                initial={workflow.initial}
                initialLabel={workflow.states.find((x) => x.key === workflow.initial)?.label ?? workflow.initial}
                readOnly={readOnly}
              />
            </section>
          );
        })}
        {commentFor && (
          <Modal
            title={`${commentFor.item.ref} — ${commentFor.option.label}`}
            onClose={() => setCommentFor(null)}
            footer={
              <>
                <Button onClick={() => setCommentFor(null)}>Annuler</Button>
                <Button
                  variant="primary"
                  disabled={!comment.trim()}
                  onClick={() => void move(commentFor.item, commentFor.option.to, { comment: comment.trim(), rank: commentFor.rank, announce: commentFor.announce })}
                >
                  Confirmer
                </Button>
              </>
            }
          >
            <FormField label="Commentaire obligatoire" htmlFor="kanban-comment" required>
              <textarea id="kanban-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
            </FormField>
          </Modal>
        )}
      </div>
      {!readOnly && <p className="kanban-hint small muted">{KEYBOARD_HINT}</p>}
      <p className="sr-only" role="status" aria-live="polite" data-testid="kanban-live">
        {live}
      </p>
    </div>
  );
}
