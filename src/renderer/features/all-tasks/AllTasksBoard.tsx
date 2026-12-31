/** Kanban de toutes les tâches (D-614) : colonnes communes, cartes du Kanban d'un projet avec le code du projet en plus. */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { COMMON_COLUMNS, COMMON_LABELS, columnsFor, compareTasks, type CommonColumn } from '../../../core/domain/all-tasks';
import { findWorkflow } from '../../../core/domain/method-model';
import type { LabelColorKey } from '../../../core/domain/labels';
import { itemWritable } from '../../../core/domain/project-writable';
import { projectPrefix, qualifiedRef } from '../../../core/domain/qualified-ref';
import { MoreButton, sliceWith } from '../../components/slices';
import { Button, EmptyState, Modal } from '../../components/ui';
import { KanbanCard } from '../projects/views/KanbanCard';
import type { CommonViewProps } from './AllTasksPage';
import type { ProjectTasks, Task } from './data';
import { ProjectMover, type MoveTask } from './ProjectMover';

/** Cartes dessinées d'abord dans une colonne, puis à chaque suite ; moins quand chaque projet a ses colonnes. */
export const SLICE = 40;
export const SLICE_BY_PROJECT = 10;

interface Card {
  task: Task;
  owner: ProjectTasks;
}

/** Gestes d'une carte, stables d'un dessin à l'autre. */
interface CardHandlers {
  open: (card: Card) => void;
  start: (e: DragEvent<HTMLElement>, card: Card) => void;
  end: () => void;
  key: (e: KeyboardEvent<HTMLElement>, card: Card) => void;
  ask: (card: Card) => void;
}

export function AllTasksBoard({ projects, everyProject, byProject, onByProject, today, tools, onOpen, colorOf, back }: CommonViewProps & { byProject: boolean; onByProject: (on: boolean) => void }) {
  const movers = useRef(new Map<string, MoveTask>());
  const register = useCallback((id: string, move: MoveTask | null) => void (move ? movers.current.set(id, move) : movers.current.delete(id)), []);
  const [drag, setDrag] = useState<Card | null>(null);
  const [asked, setAsked] = useState<Card | null>(null);
  const board = useRef<HTMLDivElement>(null);
  /** Carte déplacée au clavier : elle reprend le focus dans sa colonne d'arrivée. */
  const refocus = useRef<{ id: string; to: CommonColumn } | null>(null);

  // « Sans statut » reste tant qu'une carte sans statuts existe, même terminée : elle doit pouvoir y revenir.
  const columns = useMemo(() => COMMON_COLUMNS.filter((c) => c !== 'none' || everyProject.some((p) => p.tasks.some((t) => !findWorkflow(p.def, t.item.typeKey)))), [everyProject]);
  const groups = useMemo(() => {
    const cardsOf = (list: readonly ProjectTasks[]): Record<CommonColumn, Card[]> => {
      const out: Record<CommonColumn, Card[]> = { none: [], todo: [], active: [], blocked: [], done: [] };
      for (const owner of list) for (const task of owner.tasks) out[task.column].push({ task, owner });
      const key = ({ task: { due, item }, owner }: Card) => ({ due, updatedAt: item.updatedAt, ref: qualifiedRef(owner.project, item.ref) });
      for (const c of COMMON_COLUMNS) out[c] = out[c].map((card) => ({ card, k: key(card) })).sort((a, b) => compareTasks(c, a.k, b.k)).map((x) => x.card);
      return out;
    };
    return byProject ? projects.map((p) => ({ key: p.project.id, owner: p, cards: cardsOf([p]) })) : [{ key: 'tous', owner: null, cards: cardsOf(projects) }];
  }, [projects, byProject]);

  useEffect(() => {
    const wanted = refocus.current;
    if (!wanted || document.activeElement !== document.body) return;
    const card = board.current?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(wanted.id)}"] .kanban-card-open`);
    // Carte trop loin dans la colonne, ou cachée par un filtre : le titre de la colonne.
    (card ?? board.current?.querySelector<HTMLElement>(`[data-column="${wanted.to}"] .kanban-col-header`))?.focus();
    refocus.current = null;
  }, [groups]);

  const move = async (card: Card, to: CommonColumn, keyboard = false) => {
    if (card.task.column === to) return;
    refocus.current = keyboard ? { id: card.task.item.id, to } : null;
    const moved = await movers.current.get(card.owner.project.id)?.(card.task, to);
    if (!moved) refocus.current = null;
  };
  const latest = useRef({ onOpen, move });
  latest.current = { onOpen, move };
  const [on] = useState<CardHandlers>(() => ({
    open: ({ owner, task }) => latest.current.onOpen(owner.project.id, task.item.id),
    start: (e, card) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', card.task.item.ref);
      setDrag(card);
    },
    end: () => setDrag(null),
    key: (e, card) => {
      if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      // Une colonne que la méthode du projet n'a pas est sautée.
      const own = columnsFor(card.owner.def, card.task.item.typeKey);
      const to = own[own.indexOf(card.task.column) + (e.key === 'ArrowLeft' ? -1 : 1)];
      if (to) void latest.current.move(card, to, true);
    },
    ask: setAsked,
  }));

  return (
    <div ref={board} data-testid="all-tasks-board">
      {tools(
        <label className="check">
          <input type="checkbox" checked={byProject} onChange={(e) => onByProject(e.target.checked)} />
          Ranger par projet
        </label>,
      )}
      {projects.length === 0 && <EmptyState title="Aucune tâche avec ces filtres">« Tout montrer » les retire.</EmptyState>}
      {/* Rangé par projet : les noms des colonnes une seule fois, en vue pendant le défilement. Chaque colonne garde le sien pour la lecture. */}
      {byProject && projects.length > 0 && (
        <div className="all-tasks-columns" aria-hidden="true">
          {columns.map((c) => {
            const count = groups.reduce((n, g) => n + g.cards[c].length, 0);
            return (
              <div key={c} className={`kanban-col-header${c === 'blocked' && count > 0 ? ' is-blocking' : ''}`}>
                <span>{COMMON_LABELS[c]}</span>
                <span className="count">{count}</span>
              </div>
            );
          })}
        </div>
      )}
      {groups.map((g, i) => {
        if (projects.length === 0) return null;
        const content = (
          <div className="kanban">
            {columns.map((c) => (
              <Column
                key={c}
                column={c}
                owner={g.owner}
                cards={g.cards[c]}
                colorOf={colorOf}
                slice={byProject ? SLICE_BY_PROJECT : SLICE}
                back={back}
                today={today}
                dragging={drag?.task.item.id ?? null}
                accepts={drag !== null && (g.owner === null || g.owner.project.id === drag.owner.project.id)}
                onDrop={() => {
                  setDrag(null);
                  if (drag) void move(drag, c);
                }}
                on={on}
              />
            ))}
          </div>
        );
        if (!g.owner) return <section key={g.key} aria-label="Tous les projets">{content}</section>;
        return (
          <section key={g.key} className="all-tasks-group" aria-label={g.owner.project.name}>
            <h2>
              {g.owner.project.code && <span className="project-code">{g.owner.project.code}</span>}
              {g.owner.project.name}
            </h2>
            <NearScreen now={i < 4 || g.owner.tasks.some((t) => t.item.id === back)}>{content}</NearScreen>
          </section>
        );
      })}
      <p className="muted small">Au clavier, sur une carte : Alt + flèche gauche ou droite la change de colonne.</p>
      {asked && (
        <Modal title={`Déplacer « ${asked.task.item.title} »`} onClose={() => setAsked(null)} footer={<Button onClick={() => setAsked(null)}>Annuler</Button>}>
          <div className="all-tasks-choices">
            {columnsFor(asked.owner.def, asked.task.item.typeKey).map((c) => (
              <Button
                key={c}
                disabled={c === asked.task.column}
                onClick={() => {
                  setAsked(null);
                  void move(asked, c, true);
                }}
              >
                {COMMON_LABELS[c]}
              </Button>
            ))}
          </div>
        </Modal>
      )}
      {everyProject.map((p) => (
        <ProjectMover key={p.project.id} data={p} register={register} />
      ))}
    </div>
  );
}

/** Dessine son contenu quand il approche de l'écran, puis le garde : soixante projets rangés l'un sous l'autre s'ouvrent sans attendre. */
function NearScreen({ now, children }: { now: boolean; children: ReactNode }) {
  const [near, setNear] = useState(now || typeof IntersectionObserver === 'undefined');
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (near || !root.current) return;
    const watch = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && setNear(true), { rootMargin: '600px' });
    watch.observe(root.current);
    return () => watch.disconnect();
  }, [near]);
  return near ? children : <div ref={root} className="all-tasks-waiting" />;
}

interface ColumnProps {
  column: CommonColumn;
  owner: ProjectTasks | null;
  cards: readonly Card[];
  colorOf: CommonViewProps['colorOf'];
  slice: number;
  back: string | null;
  today: string;
  dragging: string | null;
  accepts: boolean;
  onDrop: () => void;
  on: CardHandlers;
}

function Column({ column, owner, cards, colorOf, slice, back, today, dragging, accepts, onDrop, on }: ColumnProps) {
  const [over, setOver] = useState(false);
  const [limit, setLimit] = useState(() => sliceWith(cards.findIndex((c) => c.task.item.id === back), slice));
  const name = `Colonne ${COMMON_LABELS[column]}`;
  return (
    <section
      className={`kanban-col${over && accepts ? ' drop-target' : ''}${column === 'done' ? ' cat-done' : ''}${column === 'blocked' && cards.length > 0 ? ' is-blocking' : ''}`}
      aria-label={owner ? `${name}, ${owner.project.name}` : name}
      data-column={column}
      onDragOver={(e) => {
        if (!accepts) return;
        e.preventDefault();
        if (!over) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        if (!accepts) return;
        e.preventDefault();
        onDrop();
      }}
    >
      <div className="kanban-col-header" tabIndex={-1}>
        <span>{COMMON_LABELS[column]}</span>
        <span className="count">{cards.length}</span>
      </div>
      <ul className="kanban-cards">
        {cards.slice(0, limit).map(({ task, owner: own }) => (
          <TaskCard key={task.item.id} task={task} owner={own} code={owner === null} today={today} color={colorOf(task.item.id)} dragging={dragging === task.item.id} on={on} />
        ))}
        {cards.length > limit && (
          <li className="kanban-cards-more">
            <MoreButton what="cartes" rest={cards.length - limit} onMore={() => setLimit(limit + slice)} />
          </li>
        )}
      </ul>
    </section>
  );
}

const TaskCard = memo(function TaskCard({ task, owner, code, color, today, dragging, on }: Card & { code: boolean; color: LabelColorKey | undefined; today: string; dragging: boolean; on: CardHandlers }) {
  const { item } = task;
  const card = { task, owner };
  const writable = itemWritable(owner.project, owner.def, item.typeKey);
  return (
    <KanbanCard
      item={{ ...item, ref: qualifiedRef(owner.project, item.ref) }}
      def={owner.def}
      project={code ? { code: projectPrefix(owner.project), name: owner.project.name } : undefined}
      stateLabels={labelsOf(owner)}
      color={color}
      dragging={dragging}
      overdue={task.late}
      blocked={task.blocked ? { label: task.blocked, days: null } : undefined}
      today={today}
      dropSpot={undefined}
      readOnly={!writable}
      computedKeys={[]}
      computed={undefined}
      onOpen={() => on.open(card)}
      onDragStart={(e) => on.start(e, card)}
      onDragEnd={on.end}
      onKeyDown={(e) => writable && on.key(e, card)}
      menu={writable ? { buttonOnly: true, keys: ['open', 'move'], onSelect: (key) => (key === 'move' ? on.ask(card) : on.open(card)) } : undefined}
    />
  );
});

const labels = new WeakMap<ProjectTasks['def'], Record<string, string>>();
/** Mots des statuts de la méthode, calculés une fois. */
function labelsOf({ def }: ProjectTasks): Record<string, string> {
  let out = labels.get(def);
  if (!out) labels.set(def, (out = Object.fromEntries(def.workflows.flatMap((w) => w.states.map((s) => [s.key, s.label])))));
  return out;
}
