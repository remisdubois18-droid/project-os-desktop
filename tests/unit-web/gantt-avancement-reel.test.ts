/**
 * Avancement réel dans la vue Gantt (D-333) — `gantt-progress.ts` (valeurs par ligne, pourcentage calculé d'un parent, formulaire), recalcul lu sur les
 * dates réelles (`proposeReschedule`), écriture et annulation (`writeProgress`, `undoChange`), part achevée et repères de jalon (`ganttTasks`).
 * Calendrier lundi à vendredi ; octobre 2031 : lundi 13, 20, 27.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { completeDraft, endForGap, progressByItem, readDraft } from '../../src/renderer/features/projects/gantt/gantt-progress';
import { proposeReschedule } from '../../src/renderer/features/projects/gantt/gantt-reschedule';
import type { RowDays } from '../../src/renderer/features/projects/gantt/gantt-row-days';
import { ganttTasks } from '../../src/renderer/features/projects/gantt/gantt-tasks';
import { undoChange, writeProgress, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';

const team = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' }],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', category: 'todo' }, { key: 'annule', category: 'cancelled' }] }],
  phases: [],
} as unknown as MethodDefinition;
const item = (id: string, debut: string, echeance: string, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'carte', ref: `R-${id}`, title: `Titre ${id}`, state: 'afaire', fields: { debut, echeance }, phase: null, rev: 2, deletedAt: null, ...extra }) as unknown as Item;
const TODAY = '2031-10-31';

describe('valeurs par ligne et pourcentage d’un parent', () => {
  // P a deux sous-tâches : P1 (13-17, 5 j, 100 %) et P2 (20-29, 8 j, 25 %), plus P3 annulée (ne compte pas). Q seule, rien de saisi.
  const P = item('P', '2031-10-13', '2031-10-29');
  const P1 = item('P1', '2031-10-13', '2031-10-17', { parentId: 'P', percentComplete: 100, actualStart: '2031-10-13', actualEnd: '2031-10-16' });
  const P2 = item('P2', '2031-10-20', '2031-10-29', { parentId: 'P', percentComplete: 25, actualStart: '2031-10-21' });
  const P3 = item('P3', '2031-10-20', '2031-10-21', { parentId: 'P', state: 'annule', percentComplete: 0 });
  const Q = item('Q', '2031-10-13', '2031-10-14');
  const items = [P, P1, P2, P3, Q];
  const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links: [], phases: null });
  const progress = progressByItem(def, items, model.parentIds, () => team);

  it('feuilles : valeurs saisies ; parent : (5 × 100 + 8 × 25) / 13 = 54 %, début réel le plus tôt, pas de fin tant qu’une n’est pas finie', () => {
    expect(progress.get('P1')).toEqual({ percent: 100, actualStart: '2031-10-13', actualEnd: '2031-10-16', computed: false });
    expect(progress.get('Q')).toEqual({ percent: 0, actualStart: null, actualEnd: null, computed: false });
    expect(progress.get('P')).toEqual({ percent: 54, actualStart: '2031-10-13', actualEnd: null, computed: true });
  });

  it('écart à la référence : fin réelle si elle est connue, sinon fin prévue', () => {
    expect(endForGap({ end: '2031-10-17' }, progress.get('P1'))).toEqual({ end: '2031-10-16' });
    expect(endForGap({ end: '2031-10-14' }, progress.get('Q'))).toEqual({ end: '2031-10-14' });
  });

  it('barres : part achevée posée pour une feuille avancée et pour le parent calculé, rien à 0 %', () => {
    const tasks = ganttTasks(model, new Map(), null, progress);
    const by = new Map(tasks.map((t) => [String(t.id), t]));
    expect(by.get('P1')!.posPercent).toBe(100);
    expect(by.get('P')!.posPercent).toBe(54);
    expect('posPercent' in by.get('Q')!).toBe(false);
  });
});

describe('formulaire de saisie', () => {
  const planned = { start: '2031-10-13', end: '2031-10-17' };
  it('valeurs proposées : au-dessus de 0 %, début prévu ; à 100 %, fin prévue ; « 40 % » se lit', () => {
    expect(completeDraft({ percent: '40 %', actualStart: '', actualEnd: '' }, planned, TODAY)).toEqual({ percent: '40', actualStart: '2031-10-13', actualEnd: '' });
    expect(completeDraft({ percent: '100', actualStart: '', actualEnd: '' }, planned, TODAY)).toEqual({ percent: '100', actualStart: '2031-10-13', actualEnd: '2031-10-17' });
    expect(completeDraft({ percent: '', actualStart: '2031-10-14', actualEnd: '2031-10-16' }, planned, TODAY)).toEqual({ percent: '100', actualStart: '2031-10-14', actualEnd: '2031-10-16' });
    expect(completeDraft({ percent: 'beaucoup', actualStart: '', actualEnd: '' }, planned, TODAY)).toEqual({ percent: 'beaucoup', actualStart: '', actualEnd: '' });
    // Tâche finie rouverte à 50 % : le pourcentage tapé reste, la lecture refuse au champ du pourcentage (relecture D-333).
    const reopened = completeDraft({ percent: '50', actualStart: '2031-10-13', actualEnd: '2031-10-16' }, planned, TODAY);
    expect(reopened.percent).toBe('50');
    expect(readDraft(reopened, TODAY)).toMatchObject({ ok: false, field: 'percent' });
  });
  it('lecture : refus au champ visé avec la phrase du noyau ; vide = 0 %', () => {
    expect(readDraft({ percent: '', actualStart: '', actualEnd: '' }, TODAY)).toEqual({ ok: true, value: { percentComplete: 0, actualStart: null, actualEnd: null } });
    expect(readDraft({ percent: '150', actualStart: '', actualEnd: '' }, TODAY)).toMatchObject({ ok: false, field: 'percent' });
    expect(readDraft({ percent: '30', actualStart: '', actualEnd: '' }, TODAY)).toMatchObject({ ok: false, field: 'actualStart' });
    expect(readDraft({ percent: '10', actualStart: '2031-11-02', actualEnd: '' }, TODAY)).toMatchObject({ ok: false, field: 'actualStart' });
    expect(readDraft({ percent: '100', actualStart: '2031-10-13', actualEnd: '2031-10-16' }, TODAY)).toEqual({
      ok: true,
      value: { percentComplete: 100, actualStart: '2031-10-13', actualEnd: '2031-10-16' },
    });
  });
});

describe('recalcul de la vue lu sur le réel', () => {
  it('A finie le mercredi 15 au lieu du vendredi 17 : A alignée (« aligné sur le réel »), B suit en « dès que possible »', () => {
    const A = item('A', '2031-10-13', '2031-10-17', { percentComplete: 100, actualStart: '2031-10-13', actualEnd: '2031-10-15' });
    const B = item('B', '2031-10-20', '2031-10-21');
    const items = [A, B];
    const links = [{ id: 'l', projectId: 'p', fromId: 'B', toId: 'A', kind: 'depends_on', createdAt: '', createdBy: '' }] as never;
    const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links, phases: null });
    const days: RowDays = { calendar: team, origin: 'jours de l’équipe', mention: null };
    const byId = new Map(items.map((i) => [i.id, i]));
    const ctx = { def, model, rowDays: new Map(items.map((i) => [i.id, days])), team, projectItemIds: new Set(['A', 'B']), currentItem: (id: string) => byId.get(id), refOf: (id: string) => `R-${id}`, parentIds: model.parentIds };
    const p = proposeReschedule(ctx, 'asap');
    if (!p.ok) throw new Error(p.why);
    expect(p.lines).toEqual([
      { id: 'A', ref: 'R-A', days: 0, before: { start: '2031-10-13', end: '2031-10-17' }, after: { start: '2031-10-13', end: '2031-10-15' }, actual: true },
      { id: 'B', ref: 'R-B', days: -2, before: { start: '2031-10-20', end: '2031-10-21' }, after: { start: '2031-10-16', end: '2031-10-17' } },
    ]);
    expect(p.writes.map((w) => [w.ref, w.fields])).toEqual([
      ['R-A', { debut: '2031-10-13', echeance: '2031-10-15' }],
      ['R-B', { debut: '2031-10-16', echeance: '2031-10-17' }],
    ]);
    expect(M.ACTUAL_MOVE).toBe('aligné sur le réel');
  });
});

describe('écriture et annulation', () => {
  function fakeCall(start: Partial<Item>) {
    let current = { ...item('A', '2031-10-13', '2031-10-17'), ...start } as Item;
    const sent: unknown[] = [];
    const call = (async (method: string, params: Record<string, unknown>) => {
      if (method === 'items.get') return current;
      if (method === 'items.setProgress') {
        sent.push(params);
        const { percentComplete, actualStart, actualEnd } = params as { percentComplete: number; actualStart: string | null; actualEnd: string | null };
        current = { ...current, percentComplete, actualStart: actualStart ?? undefined, actualEnd: actualEnd ?? undefined } as Item;
        return current;
      }
      throw new Error(method);
    }) as unknown as GanttCall;
    return { call, sent, set: (p: Partial<Item>) => (current = { ...current, ...p } as Item) };
  }

  it('écrit, puis « Annuler » remet l’avant', async () => {
    const f = fakeCall({ percentComplete: 20, actualStart: '2031-10-13' });
    const w = await writeProgress(f.call, item('A', '2031-10-13', '2031-10-17'), { percentComplete: 60, actualStart: '2031-10-13', actualEnd: null });
    if (!w.ok) throw new Error(w.why);
    expect(w.value.before).toEqual({ percentComplete: 20, actualStart: '2031-10-13', actualEnd: null });
    const u = await undoChange(f.call, w.value);
    expect(u).toEqual({ ok: true, value: null });
    expect(f.sent).toEqual([
      { id: 'A', percentComplete: 60, actualStart: '2031-10-13', actualEnd: null },
      { id: 'A', percentComplete: 20, actualStart: '2031-10-13', actualEnd: null },
    ]);
  });

  it('changé depuis : rien n’est remis, la raison est dite', async () => {
    const f = fakeCall({});
    const w = await writeProgress(f.call, item('A', '2031-10-13', '2031-10-17'), { percentComplete: 60, actualStart: '2031-10-13', actualEnd: null });
    if (!w.ok) throw new Error(w.why);
    f.set({ percentComplete: 80 });
    expect(await undoChange(f.call, w.value)).toEqual({ ok: false, why: M.CHANGED_SINCE });
    expect(f.sent).toHaveLength(1);
  });
});
