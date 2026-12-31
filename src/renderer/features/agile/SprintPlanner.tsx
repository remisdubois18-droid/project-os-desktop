/**
 * « Préparer un sprint » (D-709 ; UC-16) : le carnet à gauche, le sprint à droite, les points comptés et comparés à ce que les derniers sprints ont
 * fini. On range un élément avec son bouton, en le glissant, ou à plusieurs. Chaque geste est écrit aussitôt et s'annule.
 */
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import type { AgileConfig } from '../../../core/agile/config';
import { arrangeBacklog, carrierOf, nextSprint, openSprints, priorityLabel, sprintOf, unfinishedIn, type PlanSort } from '../../../core/agile/plan';
import { pointsOf, sprintConflictsOf, type AgileSummary } from '../../../core/agile/sprints';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { focusWhenReady } from '../../components/focus-when-ready';
import { StatusIcon } from '../../components/icons';
import { MoreButton, useSlices } from '../../components/slices';
import { plural } from '../../components/text';
import { Button, EmptyState } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import { ListCellEditor } from '../projects/tasks/ListCellEditor';
import { cellEditable, cellPatch } from '../projects/tasks/list-edit';
import { useTaskGestures, type TaskGestures } from '../projects/tasks/use-task-gestures';
import type { ProjectContext } from '../types';
import { loadSentence, pointsText, sprintName } from './agile-texts';
import { SprintConflicts } from './SprintConflicts';
import { moveToSprint } from './sprint-run';

const DRAG = 'application/x-project-os-sprint-item';
/** Valeur du choix « Carnet » dans la liste de gauche. */
const BACKLOG = '';

export function SprintPlanner({ ctx, config, summary, onBack }: { ctx: ProjectContext; config: AgileConfig; summary: AgileSummary; onBack: () => void }) {
  const def = ctx.method.definition;
  const tasks = useTaskGestures(ctx.project.id, def);
  const open = openSprints(summary);
  const [chosen, setChosen] = useState('');
  const sprint = open.find((s) => s.id === chosen) ?? open.find((s) => s.category === 'todo') ?? open[0];
  // Un sprint créé d'ici est celui qu'on prépare.
  const awaiting = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    const born = awaiting.current && open.find((s) => !awaiting.current!.has(s.id));
    if (!born) return;
    awaiting.current = null;
    setChosen(born.id);
  }, [open]);
  const canCreate = itemWritable(ctx.project, def, config.sprintType);
  const create = () => {
    awaiting.current = new Set(open.map((s) => s.id));
    const next = nextSprint(def, config, summary, summary.sprints[summary.sprints.length - 1]);
    ctx.createItem(config.sprintType, { ...(next.title ? { title: next.title } : {}), fields: next.fields });
  };

  const [source, setSource] = useState(BACKLOG);
  // Un autre sprint peut servir de source tant qu'il lui reste quelque chose à finir, même terminé.
  const sources = summary.sprints.filter((s) => s.id !== sprint?.id && s.items.length > 0 && unfinishedIn(def, config, ctx.items, s.id).length > 0);
  // Rangé dans un sprint mis à la corbeille ou absent d'une copie : ni au carnet, ni dans un sprint montré.
  const known = new Set(summary.sprints.map((s) => s.id));
  const missing = [...new Set(ctx.items.map((i) => sprintOf(config, i)).filter((id): id is string => id !== null && !known.has(id)))].filter((id) => unfinishedIn(def, config, ctx.items, id).length > 0);
  const from = sources.some((s) => s.id === source) || missing.includes(source) ? source : BACKLOG;
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<PlanSort>('rank');
  const [reverse, setReverse] = useState(false);
  const available = useMemo(() => unfinishedIn(def, config, ctx.items, from || null), [def, config, ctx.items, from]);
  const left = useMemo(() => arrangeBacklog(def, config, available, { query, sort, reverse }), [def, config, available, query, sort, reverse]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const canMove = (i: Item) => itemWritable(ctx.project, def, i.typeKey);
  const pickedItems = left.filter((i) => picked.has(i.id) && canMove(i));
  const slices = useSlices();
  const limit = slices.limitOf(from);
  const held = useRef<{ items: Item[]; from: string | null } | null>(null);

  const zone = useRef<HTMLDivElement>(null);
  const move = async (items: readonly Item[], source: string | null, to: string | null) => {
    // Un sprint terminé, annulé ou absent ne reçoit plus rien (D-709).
    if (items.length === 0 || source === to || (to !== null && !open.some((s) => s.id === to))) return;
    const name = to === null ? 'au carnet' : `dans « ${summary.sprints.find((s) => s.id === to)?.title ?? 'ce sprint'} »`;
    // La ligne part : le curseur va sur la suivante de la même liste, dès que ses boutons répondent, pour ranger à la suite au clavier.
    const pressed = document.activeElement?.closest<HTMLElement>('[data-plan-item]');
    const beside = [pressed?.nextElementSibling, pressed?.previousElementSibling].find((el) => el?.hasAttribute('data-plan-item'));
    // Plus rien à côté : la main passe au sprint montré, plutôt que de se perdre.
    const target = !pressed ? null : beside ? `[data-plan-item="${CSS.escape(beside.getAttribute('data-plan-item')!)}"] [data-plan-move]` : '#agile-plan-sprint';
    if (!(await tasks.values(items, moveToSprint(config, to, source), name))) return;
    setPicked((now) => new Set([...now].filter((id) => !items.some((i) => i.id === id))));
    if (target) focusWhenReady(() => (document.activeElement === null || document.activeElement === document.body ? zone.current?.querySelector<HTMLElement>(target) : null), { tries: 20, settle: (el) => (el.focus(), document.activeElement === el) });
  };

  if (!sprint)
    return (
      <PlannerFrame onBack={onBack}>
        <EmptyState title="Aucun sprint à préparer" action={canCreate && <Button variant="primary" onClick={create}>Nouveau sprint…</Button>}>
          Créez d’abord le sprint, avec son début et sa fin.
        </EmptyState>
      </PlannerFrame>
    );

  const inSprint = sprint.items;
  const load = loadSentence(sprint.committed, summary.velocity.average, summary.velocity.counted, config.unit);
  const sprintItem = ctx.items.find((i) => i.id === sprint.id);
  const flow = findWorkflow(def, config.sprintType);
  const startState = flow?.states.find((s) => s.category === 'active');
  const goalKey = findType(def, config.sprintType)?.roles?.description;
  const goal = goalKey && typeof sprintItem?.fields[goalKey] === 'string' ? (sprintItem.fields[goalKey] as string).trim() : '';
  const drop = (to: string | null) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!held.current || held.current.from === to) return;
      e.preventDefault();
      e.currentTarget.setAttribute('data-drop-target', 'true');
    },
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) e.currentTarget.removeAttribute('data-drop-target');
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      e.currentTarget.removeAttribute('data-drop-target');
      const h = held.current;
      held.current = null;
      if (!h) return;
      e.preventDefault();
      void move(h.items, h.from, to);
    },
  });
  const drag = (item: Item, source: string | null) => ({
    draggable: true,
    onDragStart: (e: DragEvent<HTMLElement>) => {
      const group = source !== sprint.id && picked.has(item.id) ? pickedItems : [item];
      held.current = { items: group, from: source };
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData(DRAG, item.id);
    },
    onDragEnd: () => {
      held.current = null;
    },
  });
  const line = { ctx, def, config, tasks };
  const sourceId = from || null;
  return (
    <PlannerFrame onBack={onBack}>
      <div className="agile-plan" ref={zone}>
        <section aria-labelledby="agile-plan-left" data-agile="plan-carnet" {...(sourceId === null || open.some((s) => s.id === sourceId) ? drop(sourceId) : {})}>
          <h3 id="agile-plan-left">À ranger</h3>
          <div className="agile-plan-tools">
            {sources.length + missing.length > 0 && (
              <>
                <label className="sr-only" htmlFor="agile-plan-source">Éléments montrés</label>
                <select
                  id="agile-plan-source"
                  value={from}
                  onChange={(e) => {
                    setSource(e.target.value);
                    setPicked(new Set());
                  }}
                >
                  <option value={BACKLOG}>Carnet, hors sprint</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      Restes de {sprintName(s)}
                    </option>
                  ))}
                  {missing.map((id) => (
                    <option key={id} value={id}>
                      Restes d’un sprint absent
                    </option>
                  ))}
                </select>
              </>
            )}
            <label className="sr-only" htmlFor="agile-plan-search">Rechercher</label>
            <input id="agile-plan-search" type="search" placeholder="Rechercher" title="Par titre ou par référence" value={query} onChange={(e) => setQuery(e.target.value)} />
            <label className="sr-only" htmlFor="agile-plan-sort">Trier par</label>
            <select id="agile-plan-sort" value={sort} onChange={(e) => setSort(e.target.value as PlanSort)}>
              <option value="rank">Ordre des cartes</option>
              <option value="priority">Priorité</option>
              <option value="points">Points</option>
            </select>
            <label className="checkbox">
              <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} />
              Ordre inverse
            </label>
          </div>
          <div className="agile-plan-bulk">
            <Button size="sm" variant="primary" disabled={pickedItems.length === 0 || tasks.busy} onClick={() => void move(pickedItems, sourceId, sprint.id)}>
              {pickedItems.length > 0 ? `Ajouter au sprint (${pickedItems.length})` : 'Ajouter au sprint'}
            </Button>
            <span className="muted small">
              {pickedItems.length > 0
                ? pointsText(pickedItems.reduce((n, i) => n + (pointsOf(i, carrierOf(config, i)!.pointsField) ?? 0), 0), config.unit)
                : left.length < available.length
                  ? `${plural(left.length, 'élément trouvé', 'éléments trouvés')} sur ${available.length}`
                  : plural(left.length, 'élément', 'éléments', 'Aucun élément')}
            </span>
          </div>
          {left.length === 0 ? (
            <p className="muted small">{available.length > 0 ? 'Aucun élément ne correspond à la recherche.' : 'Tout est rangé : il ne reste rien ici.'}</p>
          ) : (
            <ul className="agile-plan-list">
              {left.slice(0, limit).map((i) => (
                <PlanLine
                  key={i.id}
                  {...line}
                  item={i}
                  drag={canMove(i) ? drag(i, sourceId) : {}}
                  pick={canMove(i) ? { on: picked.has(i.id), set: (on) => setPicked((now) => new Set(on ? [...now, i.id] : [...now].filter((x) => x !== i.id))) } : null}
                  action={canMove(i) ? { label: 'Ajouter', name: `Ajouter ${i.ref} au sprint`, run: () => void move([i], sourceId, sprint.id) } : null}
                />
              ))}
              {left.length > limit && (
                <li>
                  <MoreButton what="lignes" rest={left.length - limit} onMore={() => slices.more(from)} />
                </li>
              )}
            </ul>
          )}
        </section>
        <section aria-labelledby="agile-plan-right" data-agile="plan-sprint" {...drop(sprint.id)}>
          <h3 id="agile-plan-right">Le sprint</h3>
          <div className="agile-plan-tools">
            <label className="sr-only" htmlFor="agile-plan-sprint">Sprint à préparer</label>
            <select id="agile-plan-sprint" value={sprint.id} onChange={(e) => setChosen(e.target.value)}>
              {open.map((s) => (
                <option key={s.id} value={s.id}>
                  {sprintName(s)}
                </option>
              ))}
            </select>
            {canCreate && <Button size="sm" onClick={create}>Nouveau sprint…</Button>}
            <Button size="sm" variant="ghost" onClick={() => ctx.openItem(sprint.id)}>Ouvrir la fiche</Button>
          </div>
          <p className="small">
            {sprint.start && sprint.end ? `Du ${formatDateFr(sprint.start)} au ${formatDateFr(sprint.end)}.` : 'Ce sprint n’a pas encore ses dates.'} {goal && <>Objectif : {goal}</>}
          </p>
          <p className="agile-plan-load" role="status" data-agile="plan-charge">
            <strong>{pointsText(sprint.committed, config.unit)}</strong> pour {plural(inSprint.length, 'élément', 'éléments', 'aucun élément')}
            {sprint.withoutPoints.length > 0 && <>, dont {plural(sprint.withoutPoints.length, 'élément', 'éléments')} sans points</>}.{' '}
            <span className={load.over ? 'agile-plan-over' : 'muted'}>
              {load.over && <StatusIcon kind="warning" />} {load.text}
            </span>
          </p>
          {inSprint.length === 0 ? (
            <p className="muted small">Glissez ici les éléments à faire, ou cliquez « Ajouter ».</p>
          ) : (
            <ul className="agile-plan-list">
              {inSprint.map((i) => {
                const finished = findState(findWorkflow(def, i.typeKey), i.state)?.category === 'done';
                const mine = canMove(i) && !finished;
                return <PlanLine key={i.id} {...line} item={i} drag={mine ? drag(i, sprint.id) : {}} pick={null} action={mine ? { label: 'Retirer', name: `Retirer ${i.ref} du sprint`, run: () => void move([i], sprint.id, null) } : null} />;
              })}
            </ul>
          )}
          <SprintConflicts list={sprintConflictsOf(sprint, summary.sprints)} />
          {sprint.category === 'todo' && startState && sprintItem && canCreate && (
            <p>
              <Button disabled={tasks.busy} onClick={() => void tasks.status([sprintItem], startState.label)}>
                Démarrer ce sprint
              </Button>
            </p>
          )}
        </section>
      </div>
      {tasks.dialog}
    </PlannerFrame>
  );
}

function PlannerFrame({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return (
    <div className="agile-tab" data-agile="preparation">
      <div className="section-header">
        <h2>Préparer un sprint</h2>
        <Button onClick={onBack}>Revenir au suivi</Button>
      </div>
      {children}
    </div>
  );
}

interface PlanLineProps {
  ctx: ProjectContext;
  def: MethodDefinition;
  config: AgileConfig;
  tasks: TaskGestures;
  item: Item;
  drag: object;
  pick: { on: boolean; set: (on: boolean) => void } | null;
  action: { label: string; name: string; run: () => void } | null;
}

function PlanLine({ ctx, def, config, tasks, item, drag, pick, action }: PlanLineProps) {
  const key = carrierOf(config, item)!.pointsField;
  const points = pointsOf(item, key);
  const [editing, setEditing] = useState(false);
  const cell = useRef<HTMLButtonElement>(null);
  const field = findType(def, item.typeKey)?.fields.find((f) => f.key === key);
  const shown = points === null ? 'sans points' : pointsText(points, config.unit);
  const editable = itemWritable(ctx.project, def, item.typeKey) && cellEditable(def, item, key);
  const priority = priorityLabel(def, item);
  return (
    <li data-plan-item={item.id} data-plan-ref={item.ref} {...(editing ? {} : drag)}>
      {pick && <input type="checkbox" aria-label={`Choisir ${item.ref}`} checked={pick.on} onChange={(e) => pick.set(e.target.checked)} />}
      <span className="agile-plan-name">
        <button type="button" className="link-button" onClick={() => ctx.openItem(item.id)}>
          <span className="ref">{item.ref}</span> {item.title}
        </button>
        <span className="agile-plan-facts muted small">
          <StateBadge workflow={findWorkflow(def, item.typeKey)} state={item.state} />
          {priority && <span>{priority}</span>}
        </span>
      </span>
      {editing ? (
        <ListCellEditor
          item={item}
          def={def}
          column={key}
          references={() => []}
          onSave={(i, { value, from }) => tasks.values([i], cellPatch(def, key, value, from), `« ${field?.label ?? key} » changé`)}
          onDone={(refocus) => {
            setEditing(false);
            if (refocus) focusWhenReady(() => cell.current);
          }}
        />
      ) : editable ? (
        <button ref={cell} type="button" className="list-cell" aria-label={`${field?.label ?? 'Points'} de ${item.ref} : ${shown}. Modifier`} onClick={() => setEditing(true)}>
          {shown}
        </button>
      ) : (
        <span className="small">{shown}</span>
      )}
      {action && (
        <Button size="sm" data-plan-move="" aria-label={action.name} disabled={tasks.busy} onClick={action.run}>
          {action.label}
        </Button>
      )}
    </li>
  );
}
