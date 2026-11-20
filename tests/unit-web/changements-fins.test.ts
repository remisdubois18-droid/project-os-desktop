/**
 * BAO-15, étape 2 — section « Dates réelles de fin », rendu réel (lectures simulées) : prévu (référence) / prévu (actuel)
 * / réel, écarts en jours de travail par `workdayGap` (lundi à vendredi, valeurs écrites à la main) ; sans le droit
 * `history.list`, pas de colonne « Fin réelle » ; sans jours de travail, aucun écart.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { phasesMethod } from '../../src/core/methods/builtin';

let events: unknown = [];
let comparison: unknown = null;
let team: unknown = null;
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => ({}), callFor: async () => ({}) }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('loadItemEvents')) return q(events);
    if (src.includes('loadLatestComparison')) return q(comparison);
    if (src.includes('loadTeamCalendar')) return q(team);
    return q(undefined);
  },
}));

const { ActualEndsSection, NO_HISTORY_NOTE, PARTIAL_HISTORY_NOTE, TEAM_LOADING_NOTE } = await import('../../src/renderer/features/changes/ActualEndsSection');
const { historyRefresh } = await import('../../src/renderer/features/changes/load-ends');
const loadModule = await import('../../src/renderer/features/changes/load');

const it_ = (id: string, state: string, fields: Record<string, unknown>, typeKey = 'livrable') => ({ id, ref: id.toUpperCase(), title: `T ${id}`, typeKey, state, fields }) as unknown as Item;
const ITEMS = [it_('l1', 'valide', { echeance: '2027-03-01' }), it_('l2', 'valide', { echeance: '2027-03-10' }), it_('l3', 'valide', {}), it_('l4', 'en_redaction', { echeance: '2027-03-01' })];
const tr = (seq: number, id: string, at: string) => ({ seq, at, action: 'transitioned', entityKind: 'item', entityId: id, changes: [{ field: 'state', before: 'a_valider', after: 'valide' }] });
const EVENTS = [tr(1, 'l1', '2027-03-05T10:00:00.000Z'), tr(2, 'l2', '2027-03-08T10:00:00.000Z')];
const COMPARISON = { added: [{ id: 'l3', ref: 'L3', title: 'T' }], removed: [], changed: [{ id: 'l1', ref: 'L1', title: 'T', changes: [{ field: 'due', label: 'Échéance', baseline: '2027-02-26', current: '2027-03-01' }] }] };
const TEAM = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] }), origin: 'team', person: null };
const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: phasesMethod }, items: ITEMS, openItem: () => undefined } as never;
const render = () => renderToStaticMarkup(createElement(ActualEndsSection, { ctx }));
const cell = (html: string, ref: string, col: string) => new RegExp(`data-item-ref="${ref}"[^]*?data-col="${col}"[^>]*>([^<]*)<`).exec(html)?.[1];

describe('dates réelles de fin', () => {
  it('prévu à la référence, prévu actuel, réel et écarts en jours de travail', () => {
    events = EVENTS;
    comparison = COMPARISON;
    team = TEAM;
    const html = render();
    expect(cell(html, 'L1', 'reference')).toBe('26/02/2027');
    expect(cell(html, 'L1', 'actuel')).toBe('01/03/2027');
    expect(cell(html, 'L1', 'reel')).toBe('05/03/2027');
    expect(cell(html, 'L1', 'ecart-reference')).toBe('+5 jours de travail');
    expect(cell(html, 'L1', 'ecart-actuel')).toBe('+4 jours de travail');
    expect(cell(html, 'L2', 'reference')).toBe('10/03/2027');
    expect(cell(html, 'L2', 'ecart-actuel')).toBe('−2 jours de travail');
    expect(cell(html, 'L3', 'reference')).toBe('ajouté depuis');
    expect(cell(html, 'L3', 'reel')).toBe('date réelle inconnue');
    expect(html).not.toContain('data-item-ref="L4"');
    expect(html).toContain('Fin réelle');
  });

  it('sans le droit history.list : pas de colonne « Fin réelle », la phrase le dit', () => {
    events = 'no';
    const html = render();
    expect(html).not.toContain('Fin réelle');
    expect(html).not.toContain('data-col="reel"');
    expect(html).toContain(NO_HISTORY_NOTE.replace(/’/g, '’'));
    expect(cell(html, 'L1', 'reference')).toBe('26/02/2027');
  });

  it('droit partiel sur history.list : phrase distincte de l’absence de droit, pas de colonne', () => {
    events = 'partial';
    comparison = COMPARISON;
    team = TEAM;
    const html = render();
    expect(html).not.toContain('data-col="reel"');
    expect(html).toContain(PARTIAL_HISTORY_NOTE);
    expect(html).not.toContain(NO_HISTORY_NOTE);
    expect(PARTIAL_HISTORY_NOTE).not.toBe(NO_HISTORY_NOTE);
    events = 'no';
    expect(render()).toContain(NO_HISTORY_NOTE);
  });

  it('jours de travail en cours de lecture : la phrase le dit, sans prétendre qu’ils ne se lisent pas ; non lus : pas « depuis ce poste »', () => {
    events = EVENTS;
    comparison = COMPARISON;
    team = undefined;
    const loading = render();
    expect(loading).toContain(TEAM_LOADING_NOTE);
    expect(loading).not.toContain('ne se lisent pas');
    expect(cell(loading, 'L1', 'ecart-actuel')).toBe('');
    team = null;
    const unread = render();
    expect(unread).not.toContain('depuis ce poste');
    expect(unread).not.toContain(TEAM_LOADING_NOTE);
  });

  it('relecture de l’historique seulement sur un passage d’état d’un élément du projet', () => {
    const r = historyRefresh('p1');
    expect(r([{ entityKind: 'item', entityId: 'x', projectId: 'p1', action: 'transitioned' }])).toBe(true);
    expect(r([{ entityKind: 'item', entityId: 'x', projectId: 'p1', action: 'updated' }])).toBe(false);
    expect(r([{ entityKind: 'link', entityId: 'x', projectId: 'p1', action: 'created' }])).toBe(false);
    expect(r([{ entityKind: 'item', entityId: 'x', projectId: 'p2', action: 'transitioned' }])).toBe(false);
  });

  it('genre de lien de l’étape 3 (report au planning) exporté depuis l’étape 3 seulement ; rien de l’étape 4', () => {
    expect((loadModule as Record<string, unknown>).REPORTED_LINK).toBe('changes.reported');
    expect(Object.keys(loadModule).some((k) => /budget/i.test(k))).toBe(false);
  });

  it('sans jours de travail lus : aucun écart ; sans référence : colonne vide', () => {
    events = EVENTS;
    team = null;
    comparison = null;
    const html = render();
    expect(cell(html, 'L1', 'ecart-reference')).toBe('');
    expect(cell(html, 'L1', 'reference')).toBe('—');
    expect(html).toContain('aucun écart n’est calculé');
  });
});
