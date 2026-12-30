/**
 * Rubrique « Déploiement » d'un projet (D-779, D-780 ; UC-11, UC-15, UC-16) : une ligne par site, poste, service ou application, une colonne par
 * étape, rangées par vague, par lieu ou par nature. Entrée : `ctx.items`, déjà lus par la page du projet ; aucune lecture ici.
 * Une vague ou une ligne dont tout est fait se propose à terminer : rien ne se termine sans la personne.
 */
import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import type { WorkflowDef } from '../../../core/contracts/method';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import {
  filterRows, groupings, rolloutGroups, rolloutRows, rolloutTotals, stepTotals, wavesOf, type RolloutCell, type RolloutGroup, type RolloutGrouping, type RolloutRow, type RolloutShow,
} from '../../../core/rollout/compute';
import { resolveRolloutConfig, type RolloutConfig, type RolloutGrid } from '../../../core/rollout/config';
import { equipmentByRow, type LinkedEquipment } from '../../../core/rollout/equipment';
import { outsideWave, shiftedDates, waveSpan, type WaveSpan } from '../../../core/rollout/waves';
import { nearDay } from '../../components/dates';
import { Sign } from '../../components/icons';
import { KeyFigures } from '../../components/KeyFigures';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { ProgressBar } from '../../components/progress-bar';
import { ROLLOUT_CELLS, useRovingCards } from '../../components/roving-cards';
import { MoreButton, SLICE, useSlices } from '../../components/slices';
import { sameProps, useStableCallbacks } from '../../components/stable-callbacks';
import { plural } from '../../components/text';
import { Button, EmptyState } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { RolloutCurve } from './RolloutCurve';
import { AddRowsDialog, BlockDialog, ShiftDialog, StepDialog, WaveDialog } from './RolloutDialogs';
import { useRollout } from './use-rollout';
import './rollout.css';

const GROUPING_LABELS: Record<RolloutGrouping, string> = { wave: 'Par vague', place: 'Par lieu ou service', kind: 'Par nature', none: 'Sans groupe' };
const SHOW_LABELS: Record<RolloutShow, string> = { all: 'Toutes les lignes', open: 'Pas encore finies', late: 'En retard', blocked: 'Bloquées', finished: 'Finies' };
const LOOSE: Record<RolloutGrouping, string> = { wave: 'Sans vague', place: 'Lieu ou service à préciser', kind: 'Nature à préciser', none: 'Toutes les lignes' };

/** Matériels écrits sous le nom d'une ligne ; les autres se lisent dans sa fiche. */
const EQUIPMENT_SHOWN = 3;

/** Ce que dit une case, en mots : la couleur et le signe ne font que le répéter. */
export function cellWords(c: RolloutCell, day: (iso: string | null) => string = formatDateFr, outside: 'before' | 'after' | null = null): string {
  return `${stateWords(c, day)}${outside === null ? '' : outside === 'before' ? ', avant la vague' : ', après la vague'}`;
}

function stateWords(c: RolloutCell, day: (iso: string | null) => string): string {
  switch (c.state) {
    case 'done':
      return `faite le ${day(c.done)}`;
    case 'skipped':
      return 'sans objet';
    case 'blocked':
      return c.planned ? `bloquée, prévue le ${day(c.planned)}` : 'bloquée';
    case 'late':
      return `en retard, prévue le ${day(c.planned)}`;
    case 'planned':
      return `prévue le ${day(c.planned)}`;
    case 'closed':
      return 'pas faite';
    case 'empty':
      return 'sans date';
  }
}

function Cell({ cell, row, wave, today, onPick }: { cell: RolloutCell; wave: WaveSpan | undefined; row: RolloutRow; today: string; onPick: (() => void) | null }) {
  const sign = { done: 'yes', blocked: 'blocked', late: 'late' }[cell.state as string] as 'yes' | 'blocked' | 'late' | undefined;
  const date = cell.state === 'done' ? cell.done : cell.state === 'closed' ? null : cell.planned;
  const shown = (
    <>
      {sign && <Sign kind={sign} />}
      <span>{cell.state === 'skipped' ? 'Sans objet' : date ? nearDay(date, today) : cell.state === 'blocked' ? 'Bloquée' : '—'}</span>
    </>
  );
  const outside = outsideWave(cell, wave);
  const said = cellWords(cell, formatDateFr, outside);
  const look = `rollout-cell is-${cell.state}${outside ? ' is-outside' : ''}`;
  // Le nom lu contient la date telle qu'elle est écrite dans la case (WCAG 2.5.3).
  const words = `${cell.step.label}, ${row.item.title} : ${cellWords(cell, (iso) => (iso ? nearDay(iso, today) : ''), outside)}`;
  return (
    <td data-step={cell.step.key} data-cell={cell.state} data-outside={outside ?? undefined} data-open={onPick ? '' : undefined}>
      {onPick ? (
        <button type="button" className={look} aria-label={words} title={said} onClick={onPick}>
          {shown}
        </button>
      ) : (
        <span className={look} title={said}>
          <span className="sr-only">{said}</span>
          <span aria-hidden="true">{shown}</span>
        </span>
      )}
    </td>
  );
}

type LineGestures = { toggle: (ids: readonly string[], on: boolean) => void; openItem: (id: string) => void; step: (item: Item, stepKey: string) => void };
const NO_EQUIPMENT: readonly LinkedEquipment[] = [];

/** Une ligne de la grille : redessinée seulement quand ce qu'elle montre a changé (D-898). */
const Line = memo(function Line({ row: r, picked, writable, flow, equipment = NO_EQUIPMENT, wave, today, gestures }: { row: RolloutRow; picked: boolean; writable: boolean; flow: WorkflowDef | undefined; equipment?: readonly LinkedEquipment[] | undefined; wave: WaveSpan | undefined; today: string; gestures: LineGestures }) {
  return (
    <tr data-item-ref={r.item.ref} className={r.cancelled ? 'rollout-cancelled' : undefined}>
      <th scope="row">
        <span className="rollout-name">
          {writable && <label className="rollout-pick"><input type="checkbox" aria-label={`Choisir ${r.item.title}`} checked={picked} onChange={(e) => gestures.toggle([r.item.id], e.target.checked)} /></label>}
          <span>
            <button type="button" className="link-button" onClick={() => gestures.openItem(r.item.id)}>
              {r.item.title}
            </button>
            {r.blocked && (
              <span className="rollout-reason">
                <Sign kind="blocked" /> {r.reason ?? 'Raison non écrite'}
              </span>
            )}
            {equipment.slice(0, EQUIPMENT_SHOWN).map((e) => (
              <span key={e.id} className="rollout-equipment">
                <button type="button" className="link-button" onClick={() => gestures.openItem(e.id)}>
                  {e.name === r.item.title ? 'Matériel' : e.name}
                </button>{' '}
                : {e.words}
              </span>
            ))}
            {equipment.length > EQUIPMENT_SHOWN && <span className="rollout-equipment">et {equipment.length - EQUIPMENT_SHOWN} de plus</span>}
          </span>
        </span>
      </th>
      <td>
        <StateBadge workflow={flow} state={r.item.state} />
      </td>
      {r.cells.map((c) => (
        <Cell key={c.step.key} cell={c} row={r} wave={wave} today={today} onPick={writable && !r.cancelled ? () => gestures.step(r.item, c.step.key) : null} />
      ))}
    </tr>
  );
}, sameProps);

/**
 * Groupes repliés à l'arrivée (D-898) : les vagues finies ou annulées, puis ceux qui feraient dépasser une tranche de lignes à l'écran entier.
 * Le premier groupe non fini s'ouvre toujours. Un filtre cherche partout : une vague finie s'y ouvre comme une autre.
 */
export function foldedAtStart(groups: readonly RolloutGroup[], filtered: boolean): Set<string> {
  const folded = new Set<string>();
  let drawn = 0;
  let full = false;
  for (const g of groups) {
    if (!filtered && (g.wave?.category === 'done' || g.wave?.category === 'cancelled')) {
      folded.add(g.key);
      continue;
    }
    full ||= drawn > 0 && drawn + g.rows.length > SLICE;
    // Un groupe vide ne coûte rien : ouvert, il montrera les lignes qu'on y ajoute.
    if (full && g.rows.length > 0) folded.add(g.key);
    else drawn += g.rows.length;
  }
  return folded;
}

/** Groupe de chaque ligne, par identifiant. */
export function placesOf(groups: Iterable<RolloutGroup>): Map<string, string> {
  const places = new Map<string, string>();
  for (const g of groups) for (const r of g.rows) places.set(r.item.id, g.key);
  return places;
}

/**
 * Groupe qui vient de recevoir des lignes, nouvelles ou déplacées (D-898) : il s'ouvre, pour qu'on voie ce qu'on vient d'y mettre.
 * Plusieurs groupes à la fois, c'est un import : rien ne s'ouvre, l'écran resterait long.
 */
export function receivingGroup(before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>): string | null {
  const keys = new Set<string>();
  for (const [id, key] of after) if (before.get(id) !== key) keys.add(key);
  return keys.size === 1 ? [...keys][0]! : null;
}

export function RolloutTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveRolloutConfig(def), [def]);
  const [chosen, setChosen] = useState('');
  if (!state.config) return null;
  const grid = state.config.grids.find((g) => g.typeKey === chosen) ?? state.config.grids[0]!;
  return <GridScreen key={grid.typeKey} ctx={ctx} config={state.config} grid={grid} onGrid={setChosen} />;
}

type Open = { kind: 'step'; items: Item[]; stepKey?: string } | { kind: 'block'; items: Item[] } | { kind: 'wave'; items: Item[] } | { kind: 'shift'; items: Item[] } | { kind: 'add' };

function GridScreen({ ctx, config, grid, onGrid }: { ctx: ProjectContext; config: RolloutConfig; grid: RolloutGrid; onGrid: (typeKey: string) => void }) {
  const def = ctx.method.definition;
  const today = toIsoDate(new Date());
  const type = findType(def, grid.typeKey)!;
  const flow = findWorkflow(def, grid.typeKey);
  const gestures = useRollout(ctx, grid);
  const slices = useSlices();
  const rootRef = useRef<HTMLDivElement>(null);
  useRovingCards(rootRef, ROLLOUT_CELLS); // UXI-16
  const ways = groupings(config, grid);
  const [by, setBy] = useState<RolloutGrouping>(ways[0]!);
  const [show, setShow] = useState<RolloutShow>('all');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  // Groupes que la personne a ouverts ou repliés ; les autres suivent `foldedAtStart`.
  const [chosen, setChosen] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [open, setOpen] = useState<Open | null>(null);

  const rows = useMemo(() => rolloutRows(def, grid, ctx.items, today), [def, grid, ctx.items, today]);
  const shown = useMemo(() => filterRows(def, rows, show, search, grid), [def, rows, show, search, grid]);
  const filtered = show !== 'all' || search.trim() !== '';
  const groups = useMemo(() => rolloutGroups(def, config, grid, by, shown, ctx.items, !filtered), [def, config, grid, by, shown, ctx.items, filtered]);
  // Fixé à l'arrivée et à chaque changement de vue : une étape notée ou une ligne ajoutée ne replie rien sous la main de la personne.
  const view = JSON.stringify([by, show, search.trim()]);
  const [start, setStart] = useState(() => ({ view, folded: foldedAtStart(groups, filtered) }));
  if (start.view !== view) setStart({ view, folded: foldedAtStart(groups, filtered) });
  // L'avancement d'un groupe est celui de toutes ses lignes : un filtre ne le change pas.
  const whole = useMemo(() => new Map(rolloutGroups(def, config, grid, by, rows, ctx.items).map((g) => [g.key, g])), [def, config, grid, by, rows, ctx.items]);
  const [placed, setPlaced] = useState(() => ({ by, whole, places: placesOf(whole.values()) }));
  if (placed.whole !== whole) {
    const places = placesOf(whole.values());
    const receiving = placed.by === by ? receivingGroup(placed.places, places) : null;
    setPlaced({ by, whole, places });
    if (receiving !== null) setChosen((now) => new Map(now).set(receiving, true));
  }
  const waves = useMemo(() => wavesOf(def, config, ctx.items), [def, config, ctx.items]);
  const spans = useMemo(() => new Map(waves.map((w) => [w.id, waveSpan(def, w)])), [def, waves]);
  const outside = useMemo(() => new Map([...whole].map(([key, g]) => [key, g.rows.reduce((n, r) => n + r.cells.filter((c) => outsideWave(c, spans.get(String(r.item.fields[grid.waveField ?? ''] ?? ''))) !== null).length, 0)])), [whole, spans, grid]);
  const spanOf = (r: RolloutRow) => spans.get(String(r.item.fields[grid.waveField ?? ''] ?? ''));
  const totals = useMemo(() => rolloutTotals(rows), [rows]);
  const equipment = useMemo(() => equipmentByRow(def, grid, ctx.items), [def, grid, ctx.items]);

  const writable = itemWritable(ctx.project, def, grid.typeKey);
  const waveWritable = config.waveType !== undefined && itemWritable(ctx.project, def, config.waveType);
  const canBlock = writable && !!flow?.states.some((s) => s.blocked);
  // Une ligne que le filtre cache n'est pas touchée par un geste groupé.
  const selection = shown.filter((r) => picked.has(r.item.id));
  const toggle = (ids: readonly string[], on: boolean) =>
    setPicked((now) => {
      const next = new Set(now);
      for (const id of ids) if (on) next.add(id);
        else next.delete(id);
      return next;
    });
  const launch = (next: Open) => {
    gestures.clearError();
    setOpen(next);
  };
  const close = () => setOpen(null);
  const done = () => {
    setOpen(null);
    setPicked(new Set());
  };
  const finished = rows.filter((r) => r.stepsDone && !r.cancelled && r.category !== 'done');
  const dialog = { ctx, grid, gestures, onClose: close, onDone: done };
  const columns = 2 + grid.steps.length;

  const [stable, latest] = useStableCallbacks<LineGestures>({ toggle, openItem: ctx.openItem, step: (item, stepKey) => launch({ kind: 'step', items: [item], stepKey }) });
  latest.current = { toggle, openItem: ctx.openItem, step: (item, stepKey) => launch({ kind: 'step', items: [item], stepKey }) };
  const line = (r: RolloutRow) => (
    <Line key={r.item.id} row={r} picked={picked.has(r.item.id)} writable={writable} flow={flow} equipment={equipment.get(r.item.id)} wave={spanOf(r)} today={today} gestures={stable} />
  );

  return (
    <div className="rollout" data-rollout="onglet" ref={rootRef}>
      <PageActions>
        {writable && (
          <Button onClick={() => launch({ kind: 'add' })}>Ajouter plusieurs lignes…</Button>
        )}
        {rows.length > 0 && <RegisterExportButton register="rollout" project={ctx.project} />}
      </PageActions>
      {config.grids.length > 1 && (
        <label className="rollout-tool">
          Grille
          <select value={grid.typeKey} onChange={(e) => onGrid(e.target.value)} data-rollout="grille">
            {config.grids.map((g) => (
              <option key={g.typeKey} value={g.typeKey}>
                {findType(def, g.typeKey)?.pluralLabel ?? g.typeKey}
              </option>
            ))}
          </select>
        </label>
      )}
      {rows.length === 0 && waves.length === 0 ? (
        <EmptyState title={`Rien à suivre pour l’instant : ${type.pluralLabel.toLocaleLowerCase('fr')}`}>
          Collez une liste de noms avec « Ajouter plusieurs lignes… ». Chaque ligne aura une case par étape, avec sa date prévue et sa date de fin.
        </EmptyState>
      ) : (
        <>
          <KeyFigures
            label="Avancement du déploiement"
            testId="deploiement"
            figures={[
              { key: 'finies', label: 'Lignes finies', value: `${totals.finished} sur ${totals.total}`, ...(totals.cancelled > 0 ? { note: plural(totals.cancelled, 'annulée, non comptée', 'annulées, non comptées') } : {}) },
              { key: 'retard', label: 'En retard', value: totals.late, tone: totals.late > 0 ? 'warning' : undefined },
              { key: 'bloquees', label: 'Bloquées', value: totals.blocked, tone: totals.blocked > 0 ? 'danger' : undefined },
            ]}
          />
          <div className="view-toolbar">
            <input type="search" aria-label="Rechercher une ligne" placeholder="Rechercher…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="Lignes à montrer" value={show} onChange={(e) => setShow(e.target.value as RolloutShow)}>
              {(Object.keys(SHOW_LABELS) as RolloutShow[]).map((k) => (
                <option key={k} value={k}>
                  {SHOW_LABELS[k]}
                </option>
              ))}
            </select>
            {ways.length > 1 && (
              <select aria-label="Regrouper les lignes" value={by} onChange={(e) => setBy(e.target.value as RolloutGrouping)}>
                {ways.map((k) => (
                  <option key={k} value={k}>
                    {GROUPING_LABELS[k]}
                  </option>
                ))}
              </select>
            )}
            {waveWritable && (
              <Button variant="ghost" onClick={() => ctx.createItem(config.waveType!)}>
                Ajouter une vague
              </Button>
            )}
          </div>
          {writable && finished.length > 0 && (
            <div className="banner banner-info rollout-offer" role="note" data-rollout="a-terminer">
              <span>
                {finished.length === 1 ? `Toutes les étapes de « ${finished[0]!.item.title} » sont faites.` : `${finished.length} lignes ont toutes leurs étapes faites.`}
              </span>
              <Button size="sm" disabled={gestures.busy} onClick={() => void gestures.finish(finished.map((r) => r.item), (now) => new Set(rolloutRows(def, grid, now, today).filter((r) => r.stepsDone).map((r) => r.item.id)))}>
                {finished.length === 1 ? 'La passer à terminée' : 'Les passer à terminées'}
              </Button>
            </div>
          )}
          {gestures.error && open === null && (
            <p className="error small" role="alert">
              {gestures.error}
            </p>
          )}
          {selection.length > 0 && (
            <div className="list-bulk" role="group" aria-label="Gestes sur les lignes choisies" data-rollout="lot">
              <strong>{plural(selection.length, 'ligne choisie', 'lignes choisies')}</strong>
              <Button size="sm" onClick={() => launch({ kind: 'step', items: selection.map((r) => r.item) })}>
                Noter une étape…
              </Button>
              {grid.waveField && waves.length > 0 && (
                <Button size="sm" onClick={() => launch({ kind: 'wave', items: selection.map((r) => r.item) })}>
                  Changer de vague…
                </Button>
              )}
              {selection.some((r) => shiftedDates(def, grid, r.item, 1, null) !== null) && (
                <Button size="sm" onClick={() => launch({ kind: 'shift', items: selection.map((r) => r.item) })}>
                  Décaler les dates…
                </Button>
              )}
              {canBlock && (
                <Button size="sm" onClick={() => launch({ kind: 'block', items: selection.map((r) => r.item) })}>
                  Signaler un blocage…
                </Button>
              )}
              {selection.some((r) => r.blocked) && (
                <Button size="sm" disabled={gestures.busy} onClick={() => void gestures.unblock(selection.filter((r) => r.blocked).map((r) => r.item)).then((ok) => ok && setPicked(new Set()))}>
                  Lever le blocage
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>
                Ne rien choisir
              </Button>
            </div>
          )}
          {shown.length === 0 && filtered ? (
            <EmptyState title="Aucune ligne ne correspond" action={<Button onClick={() => { setShow('all'); setSearch(''); }}>Montrer toutes les lignes</Button>}>
              Changez la recherche ou le choix des lignes à montrer.
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table rollout-grid" data-rollout="table">
                <caption className="sr-only">{type.pluralLabel} : une ligne chacun, une colonne par étape.{writable && ' Les flèches passent d’une case à l’autre.'}</caption>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="rollout-name">
                        {writable && shown.length > 0 && (
                          <label className="rollout-pick">
                            <input
                              type="checkbox"
                              aria-label="Choisir toutes les lignes montrées"
                              checked={selection.length === shown.length}
                              ref={(el) => {
                                if (el) el.indeterminate = selection.length > 0 && selection.length < shown.length;
                              }}
                              onChange={(e) => toggle(shown.map((r) => r.item.id), e.target.checked)}
                            />
                          </label>
                        )}
                        {type.titleLabel ?? 'Nom'}
                      </span>
                    </th>
                    <th scope="col">Statut</th>
                    {grid.steps.map((s) => {
                      const t = stepTotals(rows, s.key);
                      return (
                        <th scope="col" key={s.key}>
                          {s.label} <span className="rollout-step-count">{`${t.done} sur ${t.total}`}</span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                {groups.map((g) => {
                  const isOpen = chosen.get(g.key) ?? !start.folded.has(g.key);
                  const limit = slices.limitOf(`${by}:${g.key}`);
                  return (
                    <tbody key={g.key} data-group={g.label ?? LOOSE[by]}>
                      {by !== 'none' && (
                        <GroupHead
                          group={whole.get(g.key) ?? g}
                          shown={g.rows}
                          outside={outside.get(g.key) ?? 0}
                          found={filtered && !isOpen ? g.rows.length : 0}
                          status={g.wave && <StateBadge workflow={findWorkflow(def, g.wave.item.typeKey)} state={g.wave.item.state} />}
                          title={g.label ?? LOOSE[by]}
                          columns={columns}
                          open={isOpen}
                          picked={picked}
                          busy={gestures.busy}
                          onToggle={() => setChosen((now) => new Map(now).set(g.key, !isOpen))}
                          onPick={writable ? toggle : null}
                          onOpen={g.wave ? () => ctx.openItem(g.wave!.item.id) : null}
                          onFinish={g.wave && waveWritable ? () => void gestures.finish([g.wave!.item], (now) => new Set(rolloutGroups(def, config, grid, 'wave', rolloutRows(def, grid, now, today), now).filter((x) => x.ready).map((x) => x.key))) : null}
                        />
                      )}
                      {isOpen && g.rows.slice(0, limit).map(line)}
                      {isOpen && g.rows.length > limit && (
                        <tr>
                          <td colSpan={columns}>
                            <MoreButton what="lignes du déploiement" rest={g.rows.length - limit} onMore={() => slices.more(`${by}:${g.key}`)} />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  );
                })}
              </table>
            </div>
          )}
          {rows.length > 0 && <RolloutCurve rows={rows} grid={grid} today={today} />}
        </>
      )}
      {open?.kind === 'step' && <StepDialog {...dialog} items={open.items} stepKey={open.stepKey} />}
      {open?.kind === 'block' && <BlockDialog {...dialog} items={open.items} />}
      {open?.kind === 'wave' && <WaveDialog {...dialog} items={open.items} waves={waves} />}
      {open?.kind === 'shift' && <ShiftDialog {...dialog} items={open.items} />}
      {open?.kind === 'add' && <AddRowsDialog {...dialog} waves={waves.filter((w) => !['done', 'cancelled'].includes(findWorkflow(def, w.typeKey)?.states.find((s) => s.key === w.state)?.category ?? ''))} />}
    </div>
  );
}

function GroupHead({ group, shown, outside, found, status, title, columns, open, picked, busy, onToggle, onPick, onOpen, onFinish }: { group: RolloutGroup; shown: readonly RolloutRow[]; /** Dates prévues hors de leur vague. */ outside: number; /** Lignes que le filtre garde, quand le groupe est replié. */ found: number; status: ReactNode; title: string; columns: number; open: boolean; picked: ReadonlySet<string>; busy: boolean; onToggle: () => void; onPick: ((ids: readonly string[], on: boolean) => void) | null; onOpen: (() => void) | null; onFinish: (() => void) | null }) {
  const { totals, wave } = group;
  const ids = shown.map((r) => r.item.id);
  const some = ids.filter((id) => picked.has(id)).length;
  const dates = wave && (wave.start || wave.end) ? [wave.start && `du ${formatDateFr(wave.start)}`, wave.end && `au ${formatDateFr(wave.end)}`].filter(Boolean).join(' ') : null;
  return (
    <tr className="rollout-group" data-rollout="groupe">
      <th scope="rowgroup" colSpan={columns}>
        <span className="rollout-group-line">
          {onPick && ids.length > 0 && (
            <label className="rollout-pick">
              <input
                type="checkbox"
                aria-label={`Choisir les lignes de « ${title} »`}
                checked={some === ids.length}
                ref={(el) => {
                  if (el) el.indeterminate = some > 0 && some < ids.length;
                }}
                onChange={(e) => onPick(ids, e.target.checked)}
              />
            </label>
          )}
          <button type="button" className="rollout-fold" aria-expanded={open} aria-label={`Lignes de « ${title} »`} onClick={onToggle}>
            <Sign kind={open ? 'open' : 'closed'} />
          </button>
          {onOpen ? (
            <button type="button" className="link-button rollout-group-name" onClick={onOpen}>
              {title}
            </button>
          ) : (
            <span className="rollout-group-name">{title}</span>
          )}
          {status}
          {dates && <span className="rollout-group-fact">{dates}</span>}
          <span className="rollout-group-fact" data-rollout="avancement">
            {totals.total === 0 ? 'Aucune ligne' : `${plural(totals.finished, 'ligne finie', 'lignes finies')} sur ${totals.total}`}
          </span>
          {totals.total > 0 && <ProgressBar done={totals.finished} counted={totals.total} />}
          {totals.late > 0 && <span className="badge badge-late">{totals.late} en retard</span>}
          {totals.blocked > 0 && (
            <span className="rollout-blocked-count">
              <Sign kind="blocked" /> {plural(totals.blocked, 'bloquée', 'bloquées')}
            </span>
          )}
          {found > 0 && <span className="rollout-group-fact">{plural(found, 'ligne trouvée', 'lignes trouvées')}</span>}
          {outside > 0 && (
            <span className="rollout-group-fact" data-rollout="hors-vague">
              {plural(outside, 'date', 'dates')} hors de la vague
            </span>
          )}
          {group.elsewhere > 0 && <span className="rollout-group-fact">{plural(group.elsewhere, 'ligne à finir', 'lignes à finir')} dans une autre grille</span>}
          {group.ready && onFinish && (
            <Button size="sm" disabled={busy} aria-label={`Terminer la vague « ${title} »`} onClick={onFinish}>
              Terminer la vague
            </Button>
          )}
        </span>
      </th>
    </tr>
  );
}
