/**
 * Chantier U2 de l'audit du 18/12/2026 (« Mon travail » juste) : chargement réel (`loadMyWork`) sur une API simulée.
 * - TRV-07 : un livrable (type daté avec responsable) au nom exact de la personne est « à elle » ; une réunion de la semaine sans aucun
 *   participant inscrit aussi (poste à une seule personne, D-312) ; une décision dont elle est seulement décideuse reste à part.
 * - PAR-04 : les retards cachés par « Ce qui me concerne » sont comptés (`hiddenOverdue`), l'écran ne dit plus « aucun retard ».
 * - PAR-T19 : la référence est précédée du code du projet quand plusieurs projets sont affichés (`refLabel`) ; la recherche le trouve.
 * L'écran (titre, intertitres, rechargement après « Modifier mon nom ») est vérifié en e2e (`tests/e2e/u2-mon-travail-juste.spec.ts`).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeetingSummary } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { etapes_2_3_0 } from '../../src/core/methods/library/etapes-2.3.0';

type Handler = (params: unknown) => unknown;
let handlers: Record<string, Handler> = {};
vi.mock('../../src/renderer/api/client', async () => ({
  call: async (method: string, params: unknown) => {
    const h = handlers[method];
    if (!h) throw new Error(`appel inattendu : ${method}`);
    return h(params);
  },
}));

const { currentPerson, defaultScope, filterWorkRows, hasMine, hiddenOverdue, loadMyWork, myWorkEncarts, refLabel, responsibleOn, scopeWork, workRows } = await import('../../src/renderer/features/my-work/data');

const today = toIsoDate(new Date());
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown>, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p1', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null, ...extra }) as Item;
const meeting = (id: string): MeetingSummary =>
  ({ item: item(id, 'reunion', 'prevue', { date_reunion: addDays(today, 2) }), meetingType: 'comite', meetingTypeLabel: 'Comité', date: addDays(today, 2), category: 'todo', agendaCount: 0, pendingProposals: 0, minutesVersion: null }) as MeetingSummary;

const items = [
  item('l1', 'produit', 'a_produire', { responsable: 'Camille Martin', echeance: addDays(today, 10) }), // livrable à elle, dans 10 jours
  item('l2', 'produit', 'a_produire', { responsable: 'Nadia', echeance: addDays(today, 3) }), // livrable d'une autre
  item('a1', 'action', 'a_faire', { responsable: 'Nadia', echeance: addDays(today, -4) }), // retard d'une autre
  item('d1', 'decision', 'a_instruire', { decideur: 'Camille Martin' }), // décideuse seulement
];
const participants: Record<string, { name: string; accountId: string | null }[]> = { m1: [], m2: [{ name: 'Thomas', accountId: null }] };

function setup(projects = [{ id: 'p1', name: 'Migration', code: 'MSG', status: 'active' }]) {
  handlers = {
    'people.list': () => ({ people: [], distinct: [] }),
    'profile.get': () => ({ name: 'Camille Martin' }),
    'projects.list': () => projects,
    'projects.get': () => ({ project: { id: 'p1' }, method: { definition: etapes_2_3_0 } }),
    'items.list': () => items,
    'meetings.list': () => [meeting('m1'), meeting('m2')],
    'proposals.list': () => [],
    'meetings.get': (p) => ({ participants: participants[(p as { meetingId: string }).meetingId] ?? [] }),
  };
}

beforeEach(() => setup());

describe('U2 — TRV-07 : ce qui me concerne n’oublie ni livrable ni réunion', () => {
  it('livrable dont la personne est responsable : à elle (À venir, tous ses éléments ouverts) ; celui d’une autre, non', async () => {
    const w = await loadMyWork(currentPerson);
    const mine = scopeWork(w, 'mine');
    expect(workRows(mine, 'upcoming').map((r) => r.e.id)).toEqual(['l1']);
    expect(workRows(mine, 'open').map((r) => r.e.id)).toEqual(['l1']);
    expect(workRows(mine, 'week').map((r) => r.e.id)).toEqual([]);
    // La décision dont elle est décideuse reste traitée à part (X-F1), pas comme un élément à elle.
    expect(w.projects[0]!.mine?.itemIds).not.toContain('d1');
    expect(w.projects[0]!.mine?.decidingIds).toEqual(['d1']);
  });

  it('réunion de la semaine sans participant inscrit : à elle ; avec d’autres participants seulement : non', async () => {
    const w = await loadMyWork(currentPerson);
    expect(scopeWork(w, 'mine').projects[0]!.meetings.map((m) => m.item.id)).toEqual(['m1']);
    expect(scopeWork(w, 'all').projects[0]!.meetings.map((m) => m.item.id)).toEqual(['m1', 'm2']);
  });

  it('réunion sans participant : montrée, mais ne fait pas arriver sur « Ce qui me concerne » ; avec un compte, pas « à moi »', async () => {
    handlers['items.list'] = () => [];
    const w = await loadMyWork(currentPerson);
    expect(w.projects[0]!.mine?.openMeetingIds).toEqual(['m1']);
    expect(scopeWork(w, 'mine').projects[0]!.meetings.map((m) => m.item.id)).toEqual(['m1']);
    expect(hasMine(w)).toBe(false);
    expect(defaultScope(w, myWorkEncarts())).toBe('all');
    const team = await loadMyWork(async () => ({ name: 'Camille Martin', accountId: 'acc-camille' }));
    expect(team.projects[0]!.mine?.meetingIds).toEqual([]);
  });

  it('responsibleOn : nom exact, liste de noms, élément supprimé, type sans échéance', () => {
    const prod = (fields: Record<string, unknown>, extra: Partial<Item> = {}) => item('x', 'produit', 'a_produire', fields, extra);
    expect(responsibleOn(etapes_2_3_0, prod({ responsable: 'Camille Martin' }), 'Camille Martin')).toBe(true);
    expect(responsibleOn(etapes_2_3_0, prod({ responsable: 'camille martin' }), 'Camille Martin')).toBe(false);
    expect(responsibleOn(etapes_2_3_0, prod({ responsable: ['Nadia', 'Camille Martin'] }), 'Camille Martin')).toBe(true);
    expect(responsibleOn(etapes_2_3_0, prod({ responsable: 'Camille Martin' }, { deletedAt: '2026-12-01T00:00:00Z' }), 'Camille Martin')).toBe(false);
    expect(responsibleOn(etapes_2_3_0, item('d', 'decision', 'a_instruire', { decideur: 'Camille Martin' }), 'Camille Martin')).toBe(false);
    expect(responsibleOn(etapes_2_3_0, prod({ responsable: '' }), '')).toBe(false);
  });
});

describe('U2 — PAR-04 : jamais « aucun retard » quand des retards existent', () => {
  it('retards des projets qui ne sont pas à la personne : comptés en « Ce qui me concerne », zéro en « Tous mes projets »', async () => {
    const w = await loadMyWork(currentPerson);
    expect(workRows(scopeWork(w, 'mine'), 'overdue')).toEqual([]);
    expect(hiddenOverdue(w, 'mine')).toBe(1);
    expect(hiddenOverdue(w, 'all')).toBe(0);
    expect(hiddenOverdue(undefined, 'mine')).toBe(0);
  });
});

describe('U2 — PAR-T19 : référence et code du projet', () => {
  it('un seul projet : la référence seule ; plusieurs projets : le code du projet devant ; projet sans code : la référence seule', async () => {
    const one = await loadMyWork(currentPerson);
    const p = one.projects[0]!;
    expect(refLabel(one, p, 'A-1')).toBe('A-1');
    setup([
      { id: 'p1', name: 'Migration', code: 'MSG', status: 'active' },
      { id: 'p2', name: 'Refonte', code: null, status: 'active' } as never,
    ]);
    const two = await loadMyWork(currentPerson);
    expect(refLabel(two, two.projects[0]!, 'A-1')).toBe('MSG A-1');
    expect(refLabel(two, two.projects[1]!, 'A-1')).toBe('A-1');
    // La recherche de la liste complète trouve aussi le code du projet.
    expect(filterWorkRows(workRows(two, 'open'), 'MSG', '').every((r) => r.p.project.id === 'p1')).toBe(true);
    expect(filterWorkRows(workRows(two, 'open'), 'MSG', '').length).toBeGreaterThan(0);
  });
});

describe('U2 — PAR-03 : « Moi (nom) » en premier dans un champ « personne »', () => {
  it('la personne de l’écran vient en tête, la valeur enregistrée reste son nom ; sans nom connu, l’ordre de la liste', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { PersonInput } = await import('../../src/renderer/components/PersonInput');
    const { MyNameContext } = await import('../../src/renderer/components/people-context');
    const choices = [
      { name: 'Bruno', accountId: null },
      { name: 'Léa Durand', accountId: null },
      { name: 'Zoé', accountId: null },
    ];
    const input = createElement(PersonInput, { id: 'f', value: '', onChange: () => {}, choices });
    const html = renderToStaticMarkup(createElement(MyNameContext.Provider, { value: 'Léa Durand' }, input));
    const options = [...html.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]);
    expect(options.slice(0, 4)).toEqual([
      ['', '—'],
      ['Léa Durand', 'Moi (Léa Durand)'],
      ['Bruno', 'Bruno'],
      ['Zoé', 'Zoé'],
    ]);
    const plain = renderToStaticMarkup(input);
    expect(plain).not.toContain('Moi (');
  });
});
