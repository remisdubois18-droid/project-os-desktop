/**
 * BAO-18, étape A — écran de l'échéance qui se répète d'une action à statuts, rendu statique : section de la fiche (case, cadence, pause, résumé), lecture
 * seule dite, « Créer l'action suivante » proposé seulement pour une action terminée dont l'échéance n'a pas avancé, message annoncé avec « Annuler » ;
 * canal « action passée à un statut terminé » (forme vérifiée) ; phrases (mots simples, promesses vraies). Le comportement complet (clic, clavier, focus) est
 * prouvé par `tests/e2e/bao18-repetition.spec.ts` sur le produit construit.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AutomationState, DueRepeatRecord } from '../../src/core/contracts/api/automations';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { StatusRepeatPanel, type StatusRepeatPanelProps } from '../../src/renderer/features/projects/status-repeat/StatusRepeatSection';
import { parseStatusReached, publishStatusReached, statusReachedSubscribers, subscribeStatusReached } from '../../src/renderer/features/projects/status-repeat/status-events';
import * as M from '../../src/renderer/features/projects/status-repeat/status-repeat-messages';

const P = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const I = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const S = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d';
const def = structuredClone(blankMethod) as MethodDefinition;
const item = (state: string, fields: Record<string, unknown> = { echeance: '2026-03-10' }) => ({ id: I, projectId: P, typeKey: 'action', title: 'Relevé', ref: 'A-4', state, fields, deletedAt: null }) as never;
const repeat = (over: Partial<DueRepeatRecord> = {}): DueRepeatRecord => ({ series: S, cardId: I, viewKey: 'kanban', unit: 'month', every: 1, anchorDay: 10, paused: false, archivedAt: null, ...over });
const ui = (state: Partial<AutomationState> = {}) =>
  ({ me: 'Moi', today: () => '2026-03-10', setDueRepeat: async () => undefined, state: { projectId: P, paused: false, buttons: [], runs: [], dueRepeats: [], dueOccurrences: [], cardRepeats: [], ...state } }) as unknown as StatusRepeatPanelProps['ui'];
const render = (over: Partial<StatusRepeatPanelProps> = {}) =>
  renderToStaticMarkup(
    createElement(StatusRepeatPanel, {
      item: item('a_faire'),
      def,
      projectId: P,
      ui: ui(),
      writable: true,
      note: null,
      busy: false,
      onCreate: () => undefined,
      onUndo: () => undefined,
      onCloseNote: () => undefined,
      messageRef: { current: null },
      ...over,
    }),
  );

describe('section « Échéance qui se répète » d’une action à statuts', () => {
  it('sans répétition : la case est là, décochée, active ; l’aide dit l’action terminée gardée et le geste de la personne', () => {
    const out = render();
    expect(out).toContain('Échéance qui se répète');
    expect(out).toContain('Répéter l’échéance');
    expect(out).toMatch(/data-testid="status-repeat-toggle"/);
    expect(out).not.toMatch(/checked=""/);
    expect(out).not.toMatch(/data-testid="status-repeat-toggle"[^>]*disabled|disabled[^>]*data-testid="status-repeat-toggle"/);
    expect(out).toContain(M.STATUS_HELP);
    expect(out).toContain(M.STATUS_ELSEWHERE);
    expect(out).not.toContain('status-repeat-create');
  });
  it('action sans échéance : case grisée, la phrase dit pourquoi (aria-describedby)', () => {
    const out = render({ item: item('a_faire', {}) });
    expect(out).toMatch(/disabled/);
    expect(out).toContain(`aria-describedby="status-repeat-why-${I}"`);
    expect(out).toContain(M.STATUS_NEEDS_DATE);
  });
  it('avec une répétition : cochée, cadence dite, pause, façon de compter', () => {
    const out = render({ ui: ui({ dueRepeats: [repeat()] }) });
    expect(out).toMatch(/checked=""/);
    expect(out).toContain('Chaque mois (le 10)');
    expect(out).toContain('Mettre cette répétition en pause');
    expect(out).toContain('status-repeat-mode-change');
  });
  it('en pause (série ou projet) : dit ; rien n’est proposé', () => {
    const paused = render({ item: item('fait'), ui: ui({ dueRepeats: [repeat({ paused: true })] }) });
    expect(paused).toContain(M.STATUS_PAUSED_NOTE);
    expect(paused).not.toContain('status-repeat-create');
    const project = render({ item: item('fait'), ui: ui({ paused: true, dueRepeats: [repeat()] }) });
    expect(project).toContain(M.STATUS_PROJECT_PAUSED_NOTE);
    expect(project).not.toContain('status-repeat-create');
  });
  it('action terminée ailleurs, sans action suivante : « Créer l’action suivante » proposé ; déjà avancée : non, sauf si c’est annulé', () => {
    const offered = render({ item: item('fait'), ui: ui({ dueRepeats: [repeat()] }) });
    expect(offered).toContain(M.STATUS_OFFER);
    expect(offered).toContain('>Créer l’action suivante<');
    const advanced = (undone: boolean) => render({ item: item('fait'), ui: ui({ dueRepeats: [repeat()], dueOccurrences: [{ id: 'r', series: S, cardId: I, nextCardId: 'n', dueOn: '2026-03-10', undone, doneAt: '2026-03-10T10:00:00.000Z' }] }) });
    expect(advanced(false)).not.toContain('status-repeat-create');
    // Annulée : la personne peut la recréer d'ici (D-564).
    expect(advanced(true)).toContain('status-repeat-create');
    expect(render({ item: item('a_faire'), ui: ui({ dueRepeats: [repeat()] }) })).not.toContain('status-repeat-create');
  });
  it('lecture seule (projet clos, copie) : on lit, rien ne se règle ni ne se crée, la phrase le dit', () => {
    const out = render({ item: item('fait'), writable: false, ui: ui({ dueRepeats: [repeat()] }) });
    expect(out).toContain('Chaque mois (le 10)');
    expect(out).toContain(M.STATUS_READ_ONLY);
    expect(out).not.toContain('status-repeat-every');
    expect(out).not.toContain('status-repeat-create');
    expect(out).toMatch(/data-testid="status-repeat-toggle"[^>]*disabled|disabled[^>]*data-testid="status-repeat-toggle"/);
  });
  it('message annoncé (role="status") avec « Annuler » quand l’action suivante peut se retirer', () => {
    const out = render({ note: { text: M.statusCreated('A-5', '2026-04-10', 0), undo: { run: { id: 'r' } as never, nextId: 'n', nextRef: 'A-5', nextRev: 3 } } });
    expect(out).toContain('role="status"');
    expect(out).toContain('Action suivante créée : A-5, échéance le 10/04/2026, au statut de départ. L’action terminée reste telle quelle.');
    expect(out).toContain('>Annuler<');
  });
  it('titre piégé : rendu comme du texte', () => {
    const out = render({ item: { ...(item('fait') as object), title: '<img src=x onerror=alert(1)>' } as never });
    expect(out).not.toContain('<img');
  });
});

describe('canal « action passée à un statut terminé »', () => {
  it('forme vérifiée : seuls projet, élément et statut ; une forme hostile n’est remise à personne', () => {
    expect(parseStatusReached({ projectId: P, itemId: I, state: 'fait' })).toEqual({ projectId: P, itemId: I, state: 'fait' });
    for (const bad of [null, [], 'x', { projectId: P, itemId: I }, { projectId: P, itemId: I, state: '' }, { projectId: P, itemId: I, state: 'fait', autre: 1 }, { projectId: 1, itemId: I, state: 'fait' }]) expect(parseStatusReached(bad)).toBeNull();
    const got: unknown[] = [];
    const off = subscribeStatusReached((e) => got.push(e));
    expect(statusReachedSubscribers()).toBe(1);
    expect(publishStatusReached({ projectId: P, itemId: I, state: 'x', extra: true })).toBe(false);
    expect(publishStatusReached({ projectId: P, itemId: I, state: 'fait' })).toBe(true);
    off();
    expect(statusReachedSubscribers()).toBe(0);
    expect(got).toEqual([{ projectId: P, itemId: I, state: 'fait' }]);
  });
  it('un abonné qui lève n’empêche pas les autres', () => {
    const got: string[] = [];
    const a = subscribeStatusReached(() => {
      throw new Error('x');
    });
    const b = subscribeStatusReached((e) => got.push(e.state));
    expect(publishStatusReached({ projectId: P, itemId: I, state: 'fait' })).toBe(true);
    a();
    b();
    expect(got).toEqual(['fait']);
  });
});

describe('phrases', () => {
  const all = Object.entries(M).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v] as const] : []));
  it('mots simples : jamais « workflow », « template », « clone », « règle », « déclencheur », « script »', () => {
    expect(all.length).toBeGreaterThan(10);
    for (const [k, v] of all) expect(v, k).not.toMatch(/\b(workflow|template|clone|règles?|déclencheurs?|scripts?|identifiants?)\b/i);
  });
  it('promesses vraies : l’action terminée reste telle quelle ; l’action suivante compte ; rien sans geste ; corbeille restaurable', () => {
    expect(M.STATUS_HELP).toContain('L’action terminée reste telle quelle');
    expect(M.STATUS_HELP).toContain('compte comme une action du projet');
    expect(M.STATUS_HELP).toContain('Rien n’est créé sans votre geste');
    expect(M.STATUS_UNDONE).toContain('corbeille');
    expect(M.STATUS_UNDONE).toContain('restaurer');
    // Le geste d'une liste ou du Kanban dit déjà « C'est annulé » : sa suite ne le répète pas, et ne dit pas que l'action terminée est intacte.
    expect(M.nextTrashed([])).toBe('');
    expect(M.nextTrashed(['A-5'])).toBe('L’action suivante A-5 est dans la corbeille.');
    expect(M.nextTrashed(['A-5', 'A-6', 'A-7', 'A-8'])).toBe('Les 4 actions suivantes sont dans la corbeille : A-5, A-6, A-7…');
    for (const said of [M.STATUS_UNDO_NEWER, M.STATUS_UNDO_CHANGED, M.STATUS_UNDO_KEPT('refusé.')]) expect(said).not.toMatch(/(?:^C’est annulé)|action terminée/);
    expect(M.statusCreated('A-5', '2026-06-10', 2)).toContain('2 périodes passées ont été sautées (l’action était en retard)');
    expect(M.statusPartial(null, 'Refusé.')).toBe('L’action suivante n’a pas été créée (Refusé). L’action terminée reste telle quelle.');
  });
});
