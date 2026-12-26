/**
 * « Mon travail » dit la même chose que la recherche et les rapports : « Ce qui me concerne » compte tout élément dont je suis responsable,
 * quel que soit son type (coherence-9) ; un élément bloqué n'est jamais compté une seconde fois dans « À venir (30 jours) » ; l'étendue
 * choisie reste après une fiche ouverte puis fermée (coherence-14).
 */
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { factsMatch, searchFacts } from '../../src/core/domain/search-filters';
import { simpleMethod } from '../../src/core/methods/builtin';
import { concernsPerson } from '../../src/core/people/designation';

const today = toIsoDate(new Date());
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown>): Item =>
  ({ id, projectId: 'p1', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;
const past = addDays(today, -3);
const items = [
  item('a1', 'action', 'a_faire', { responsable: 'Bruno', echeance: past }),
  item('a2', 'action', 'a_faire', { responsable: 'Carla', echeance: past }),
  item('doc1', 'document', 'en_cours', { redacteur: 'Bruno', echeance: past }),
  item('rq1', 'risque', 'identifie', { proprietaire: 'Bruno ', echeance_traitement: past }),
  item('pb1', 'probleme', 'ouvert', { pilote: 'Carla', echeance: past }),
  item('d1', 'decision', 'a_instruire', { decideur: 'Bruno' }),
  item('v1', 'action', 'bloquee', { responsable: 'Bruno', echeance: addDays(today, 12) }),
  item('v2', 'action', 'a_faire', { responsable: 'Bruno', echeance: addDays(today, 13) }),
];

vi.mock('../../src/renderer/api/client', () => ({
  call: async (method: string) => {
    if (method === 'profile.get') return { name: 'Bruno' };
    if (method === 'people.list') return { people: [] };
    if (method === 'projects.list') return [{ id: 'p1', name: 'Travaux', code: null, status: 'active', counts: { total: 8, todo: 7, active: 1, done: 0 } }];
    if (method === 'projects.get') return { project: { id: 'p1' }, method: { definition: simpleMethod } };
    if (method === 'items.list') return items;
    return [];
  },
}));
let loaded: unknown;
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: (fn: () => unknown) => ({ data: String(fn).includes('loadMyWork') ? loaded : undefined, loading: false, error: null, reload: () => undefined }) }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/features/my-work/MyWorkHanded', () => ({ HANDED_TITLE: '', HandedOver: () => null, useHandedOver: () => [] }));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({ usePrefs: () => null }));
vi.mock('../../src/renderer/features/projects/time/my-day-store', () => ({ useMyDay: () => ({ data: undefined }), writeMyDay: () => Promise.resolve() }));
vi.mock('../../src/renderer/shell/navigation', () => ({ useNavigation: () => ({ route: { kind: 'my-work' }, navigate: () => undefined }) }));
vi.mock('../../src/renderer/features/projects/module-panels', () => ({ ModulePanels: () => null }));
vi.mock('../../src/renderer/features/projects/NewProjectWizard', () => ({ NewProjectWizard: () => null }));
/** Boutons du dernier rendu, par leur texte : leur geste se joue sans navigateur. */
const buttons = new Map<string, () => void>();
vi.mock('../../src/renderer/components/ui', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/components/ui')>();
  return {
    ...real,
    Button: (p: ComponentProps<typeof real.Button>) => {
      if (typeof p.children === 'string') buttons.set(p.children, () => p.onClick?.({} as never));
      return createElement(real.Button, p);
    },
  };
});

const { currentPerson, loadMyWork, scopeWork, withoutBlocked, workRows } = await import('../../src/renderer/features/my-work/data');
const { MyWorkPage } = await import('../../src/renderer/features/my-work/MyWorkPage');
const ids = (rows: readonly { e: { id: string } }[]) => rows.map((r) => r.e.id).sort();

describe('« Ce qui me concerne » : tout élément dont je suis responsable', () => {
  it('document et risque à mon nom comptent en retard ; ceux des autres, non', async () => {
    const mine = scopeWork(await loadMyWork(currentPerson), 'mine');
    expect(ids(workRows(mine, 'overdue'))).toEqual(['a1', 'doc1', 'rq1']);
    expect(ids(workRows(mine, 'decisions'))).toEqual(['d1']);
  });

  it('mêmes éléments que la recherche « Mes éléments », qui lit le responsable', () => {
    const open = items.filter((i) => concernsPerson({ typeKey: i.typeKey, subject: { fields: i.fields } }, 'Bruno', simpleMethod));
    const found = items.filter((i) => factsMatch({ people: ['Bruno'] } as never, searchFacts(simpleMethod, i, today), today));
    expect(open.map((i) => i.id)).toEqual(found.map((i) => i.id));
    expect(concernsPerson({ typeKey: 'risque', subject: { fields: { proprietaire: 'bruno' } } }, 'Bruno', simpleMethod)).toBe(false);
    expect(concernsPerson({ typeKey: 'risque', subject: { fields: { proprietaire: '' } } }, '', simpleMethod)).toBe(false);
  });
});

describe('« À venir (30 jours) »', () => {
  it('un élément bloqué est montré avec les blocages, une seule fois', async () => {
    const w = withoutBlocked(await loadMyWork(currentPerson));
    expect(ids(workRows(w, 'blocked'))).toEqual(['v1']);
    expect(ids(workRows(w, 'upcoming'))).toEqual(['v2']);
  });
});

describe('étendue choisie', () => {
  it('« Tous mes projets » reste choisi après avoir quitté l’écran', async () => {
    loaded = await loadMyWork(currentPerson);
    const pressed = () => /<button[^>]*aria-pressed="true"[^>]*>([^<]*)</.exec(renderToStaticMarkup(createElement(MyWorkPage)))?.[1];
    expect(pressed()).toBe('Ce qui me concerne');
    buttons.get('Tous mes projets')!();
    // Fiche ouverte puis fermée : l'écran est monté de nouveau.
    expect(pressed()).toBe('Tous mes projets');
    // Une autre personne ne reprend pas ce choix.
    loaded = { ...(loaded as object), me: { name: 'Carla' } };
    expect(pressed()).toBe('Ce qui me concerne');
  });
});
