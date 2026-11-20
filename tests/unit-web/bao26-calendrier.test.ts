/**
 * BAO-26, étape 3 — glisser une date dans le calendrier : plan pur (valeurs écrites à la main, semaine du lundi 8 mars 2027) et câblage de la vue.
 * - la date écrite est celle que la vue montre (rôle `date`, sinon échéance) et prend exactement le jour visé, même un jour non travaillé ;
 * - début et échéance : la durée en jours de travail est gardée, sur un week-end et sur un jour fermé ; sans jours lus : jours du calendrier ;
 * - clavier : Alt + ← / → un jour, Alt + ↑ / ↓ une semaine ; aucune autre combinaison ;
 * - vue : pastille glissable et raccourcis seulement avec le droit ; copie : ni glisser ni raccourci, une phrase ; le clic qui ouvre la fiche est gardé.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { countWorkdays, createWorkCalendar } from '../../src/core/domain/workdays';
import { keyDelta, planCalendarMove, shownDateKey, spanAfterMove, successorsReport } from '../../src/renderer/features/projects/calendar-move/calendar-move-plan';
import { DEPS_UNREAD, NO_DATE, ONLY_BY_BUTTON, OUT_OF_RANGE, READONLY_COPY, READONLY_RIGHTS } from '../../src/renderer/features/projects/calendar-move/calendar-move-messages';
import calendarSource from '../../src/renderer/features/projects/views/CalendarView.tsx?raw';

const rights = vi.hoisted(() => ({ value: true as boolean | undefined }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => ({ data: rights.value, error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _types: unknown, items: Item[]) => ({ kept: items, hidden: 0, archived: 0, active: false, frameProps: {}, labels: { limited: true, ready: true, state: null, labelsOf: () => [] }, barProps: {} }),
}));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({
  ...(await orig<object>()),
  useDisplay: () => [{ mode: 'month', anchor: '2027-03-12' }, () => undefined],
}));
const { CalendarView } = await import('../../src/renderer/features/projects/views/CalendarView');

const def = structuredClone(simpleMethod) as MethodDefinition;
/** Lundi à vendredi ; mardi 16 mars 2027 fermé. */
const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2027-03-16', to: '2027-03-16' }] });
const action = (fields: Record<string, string>, id = 'a'): Item =>
  ({ id, projectId: 'p1', typeKey: 'action', ref: 'A-1', title: 'Recette', state: 'a_faire', rev: 3, deletedAt: null, fields }) as unknown as Item;
const meeting = { id: 'r', projectId: 'p1', typeKey: 'reunion', ref: 'RE-1', title: 'Comité', state: null, rev: 1, deletedAt: null, fields: { date_reunion: '2027-03-12' } } as unknown as Item;
// Lundi 8 → vendredi 12 mars 2027 : 5 jours de travail.
const week = action({ debut: '2027-03-08', echeance: '2027-03-12' });
const ok = (p: ReturnType<typeof planCalendarMove>) => {
  if (!p.ok) throw new Error(`plan refusé : ${String(p.why)}`);
  return p;
};

describe('plan : date montrée et durée gardée en jours de travail', () => {
  it('échéance glissée au mercredi 17 (mardi 16 fermé) : début au mercredi 10, cinq jours de travail gardés', () => {
    const p = ok(planCalendarMove(def, week, '2027-03-17', cal));
    expect(p.fields).toEqual({ debut: '2027-03-10', echeance: '2027-03-17' });
    expect(p.before).toEqual({ debut: '2027-03-08', echeance: '2027-03-12' });
    expect(countWorkdays(cal, '2027-03-10', '2027-03-17')).toBe(5);
    expect(p).toMatchObject({ startMoved: true, offDay: false, counted: 'workdays', start: '2027-03-10', end: '2027-03-17' });
  });
  it('déposée un samedi (week-end) : l’échéance prend le samedi tel quel, le début ne bouge pas, la vue le dira', () => {
    const p = ok(planCalendarMove(def, week, '2027-03-13', cal));
    expect(p.fields).toEqual({ debut: '2027-03-08', echeance: '2027-03-13' });
    expect(p.offDay).toBe(true);
  });
  it('déposée sur le jour fermé (mardi 16) : gardée telle quelle, début décalé d’un jour de travail', () => {
    const p = ok(planCalendarMove(def, week, '2027-03-16', cal));
    expect(p.fields).toEqual({ debut: '2027-03-09', echeance: '2027-03-16' });
    expect(p.offDay).toBe(true);
  });
  it('avancée au mercredi 10 : début au jeudi 4', () => {
    expect(ok(planCalendarMove(def, week, '2027-03-10', cal)).fields).toEqual({ debut: '2027-03-04', echeance: '2027-03-10' });
  });
  it('jours non lus : durée gardée en jours du calendrier (cinq jours plus tard)', () => {
    const p = ok(planCalendarMove(def, week, '2027-03-17', null));
    expect(p.fields).toEqual({ debut: '2027-03-13', echeance: '2027-03-17' });
    expect(p).toMatchObject({ counted: 'calendar', offDay: false });
  });
  it('sans début : seule l’échéance change ; réunion (rôle date) : seule sa date', () => {
    const p = ok(planCalendarMove(def, action({ echeance: '2027-03-12' }), '2027-03-17', cal));
    expect(p.fields).toEqual({ echeance: '2027-03-17' });
    expect(p.startMoved).toBe(false);
    expect(ok(planCalendarMove(def, meeting, '2027-03-15', cal)).fields).toEqual({ date_reunion: '2027-03-15' });
  });
  it('type à rôles date et échéance, date renseignée : la date montrée seule est écrite, jamais l’échéance', () => {
    const d = structuredClone(def);
    const t = d.objectTypes.find((x) => x.key === 'action')!;
    t.fields.push({ key: 'jour', label: 'Jour', kind: 'date' } as never);
    t.roles = { ...t.roles, date: 'jour' };
    const item = action({ debut: '2027-03-08', echeance: '2027-03-12', jour: '2027-03-10' });
    expect(shownDateKey(d, item)).toBe('jour');
    expect(ok(planCalendarMove(d, item, '2027-03-11', cal)).fields).toEqual({ jour: '2027-03-11' });
  });
  it('même jour : rien à dire ; sans date : refus ; hors de 2000 à 2999 : refus', () => {
    expect(planCalendarMove(def, week, '2027-03-12', cal)).toEqual({ ok: false, why: null });
    expect(planCalendarMove(def, action({}), '2027-03-12', cal)).toEqual({ ok: false, why: NO_DATE });
    expect(planCalendarMove(def, week, '3000-01-01', cal)).toEqual({ ok: false, why: OUT_OF_RANGE });
  });
});

describe('clavier', () => {
  const k = (key: string, more: Partial<{ altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}) =>
    keyDelta({ key, altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, ...more });
  it('Alt + ← / → : un jour ; Alt + ↑ / ↓ : une semaine', () => {
    expect([k('ArrowLeft'), k('ArrowRight'), k('ArrowUp'), k('ArrowDown')]).toEqual([-1, 1, -7, 7]);
  });
  it('sans Alt, ou avec Ctrl, Maj ou Méta, ou une autre touche : rien', () => {
    expect([k('ArrowLeft', { altKey: false }), k('ArrowLeft', { ctrlKey: true }), k('ArrowLeft', { shiftKey: true }), k('ArrowLeft', { metaKey: true }), k('Enter')]).toEqual([
      null, null, null, null, null,
    ]);
  });
});

describe('vue Calendrier', () => {
  const view = def.views.find((v) => v.kind === 'calendar')!;
  const project = (extra: object = {}) => ({ id: 'p1', name: 'Alpha', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.simple', methodVersion: '1.6.0', ...extra });
  const render = (p: object) => renderToStaticMarkup(createElement(CalendarView, { view, ctx: { project: p, method: { definition: def }, items: [week, meeting], openItem: () => undefined } as never }));
  it('avec le droit : pastilles glissables, raccourcis annoncés, zone aria-live, consigne « les suivantes ne bougent que par le bouton »', () => {
    rights.value = true;
    const html = render(project());
    expect(html.match(/class="calendar-chip[^"]*"[^>]*draggable="true"/g)).toHaveLength(2);
    expect(html).toContain('aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown"');
    expect(html).toMatch(/role="status" aria-live="polite"/);
    expect(html).toContain('Dans le calendrier, les suivantes ne bougent que par le bouton.');
  });
  it('copie : aucun glisser, aucun raccourci, une phrase', () => {
    rights.value = true;
    const html = render(project({ copy: true }));
    expect(html).not.toContain('draggable="true"');
    expect(html).not.toContain('aria-keyshortcuts');
    expect(html).toContain(READONLY_COPY);
  });
  it('droit encore inconnu : rien de glissable, aucune phrase de refus', () => {
    rights.value = undefined;
    const html = render(project());
    expect(html).not.toContain('draggable="true"');
    expect(html).not.toContain('ne se changent pas');
  });
  it('passage borné : le clic qui ouvre la fiche est gardé ; aucune logique de date ni écriture dans la vue', () => {
    expect(calendarSource).toContain('onClick={() => ctx.openItem(i.id)}');
    expect(calendarSource).toContain('{...move.chipProps(i)}');
    expect(calendarSource).toContain('{...move.cellProps(iso)}');
    expect(calendarSource).toContain('{move.bar}');
    expect(calendarSource).not.toMatch(/planCalendarMove|planMove|shiftDays|items\.update|draggable=/);
  });
});

describe('relance 1 de l’étape 3 : suivantes contrôlées sur la période de planning, dépendances non lues dites', () => {
  it('type à rôles date et échéance, date renseignée : les suivantes sont contrôlées sur la période début → échéance, jamais sur la seule date', () => {
    const d = structuredClone(def);
    const t = d.objectTypes.find((x) => x.key === 'action')!;
    t.fields.push({ key: 'jour', label: 'Jour', kind: 'date' } as never);
    t.roles = { ...t.roles, date: 'jour' };
    const item = action({ debut: '2027-03-08', echeance: '2027-03-12', jour: '2027-03-10' });
    const p = ok(planCalendarMove(d, item, '2027-03-11', cal));
    expect(spanAfterMove(d, item, p.fields)).toEqual({ start: '2027-03-08', end: '2027-03-12' });
  });
  it('échéance glissée : période après le geste (début décalé, échéance au jour visé)', () => {
    const p = ok(planCalendarMove(def, week, '2027-03-17', cal));
    expect(spanAfterMove(def, week, p.fields)).toEqual({ start: '2027-03-10', end: '2027-03-17' });
    expect(spanAfterMove(def, meeting, { date_reunion: '2027-03-15' })).toEqual({ start: '2027-03-15', end: '2027-03-15' });
  });
  it('phrases des suivantes : liens non lus → « Dépendances non lues : suivantes non vérifiées. », sans bouton', () => {
    expect(successorsReport(null)).toEqual({ parts: [DEPS_UNREAD], push: false });
    expect(DEPS_UNREAD).toBe('Dépendances non lues : suivantes non vérifiées.');
    expect(successorsReport({ ok: false, why: 'boucle.' })).toEqual({ parts: ['Les suivantes ne sont pas calculées : boucle.'], push: false });
    expect(successorsReport({ ok: true, writes: [], kept: [], note: null })).toEqual({ parts: [], push: false });
    const w = { ok: true as const, writes: [{ ref: 'A-2' }, { ref: 'A-3' }] as never, kept: [], note: null };
    expect(successorsReport(w)).toEqual({ parts: ['2 suivantes ne respectent plus leur lien : A-2, A-3.', ONLY_BY_BUTTON], push: true });
  });
  it('droit refusé : phrase « votre compte ne peut pas modifier », rien de glissable, aucun raccourci', () => {
    rights.value = false;
    const view = def.views.find((v) => v.kind === 'calendar')!;
    const p = { id: 'p1', name: 'Alpha', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.simple', methodVersion: '1.6.0' };
    const html = renderToStaticMarkup(createElement(CalendarView, { view, ctx: { project: p, method: { definition: def }, items: [week, meeting], openItem: () => undefined } as never }));
    expect(html).toContain(READONLY_RIGHTS);
    expect(html).not.toContain('draggable="true"');
    expect(html).not.toContain('aria-keyshortcuts');
  });
});
