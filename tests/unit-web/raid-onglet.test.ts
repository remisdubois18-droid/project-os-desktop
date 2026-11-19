/**
 * BAO-11, étape 1 — onglet « RAID » rendu (react-dom/server) : quatre sections, nombres, section « Risques » selon le droit
 * de lire le registre. Sans droit : ni criticité ni niveau, la phrase seule ; la lecture passe par `callIfAllowed`.
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import { raidItems, raidMethod } from '../fixtures/raid/projet';

const state = vi.hoisted(() => ({ query: { data: undefined as unknown, error: null as unknown, loading: false }, allowed: null as unknown, calls: [] as string[], n: 0 }));
// Première lecture de l'onglet : les niveaux du registre ; la seconde (revues, étape 2) reste sans donnée ici.
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => (state.n++ % 2 === 0 ? state.query : { data: undefined, error: null, loading: true }) }));
vi.mock('../../src/renderer/components/permissions', () => ({
  decisionFor: async () => ({ permission: 'yes', account: null }),
  permissionFor: async () => 'yes',
  callIfAllowed: async (method: string) => {
    state.calls.push(method);
    return state.allowed;
  },
}));

const { RaidTab } = await import('../../src/renderer/features/raid/RaidTab');
const { loadRiskLevels } = await import('../../src/renderer/features/raid/raid-data');
const { raidAvailable } = await import('../../src/renderer/features/raid/index');

const def = raidMethod(true);
const ctx = (items = raidItems()) =>
  ({
    project: { id: 'p1', name: 'P', status: 'active' } as Project,
    method: { key: 'm', version: '1.0.0', definition: def } as unknown as MethodVersionRecord,
    items,
    moduleData: {},
    openItem: () => undefined,
    createItem: () => undefined,
    showTab: () => undefined,
    showView: () => undefined,
  }) as never;
const html = () => {
  state.n = 0;
  return renderToStaticMarkup(createElement(RaidTab, { ctx: ctx() }));
};

beforeEach(() => {
  state.calls.length = 0;
  state.query = { data: undefined, error: null, loading: false };
});

describe('onglet RAID', () => {
  it('quatre sections, nombres « affichés sur total », un élément une fois', () => {
    state.query.data = { status: 'denied' };
    const h = html();
    expect([...h.matchAll(/data-raid-section="(\w+)"/g)].map((m) => m[1])).toEqual(['risks', 'problems', 'decisions', 'actions']);
    expect(h).toContain('Risques <span class="muted small">(3 sur 4)</span>');
    expect(h).toContain('Problèmes <span class="muted small">(2 sur 3)</span>');
    expect(h).toContain('Décisions <span class="muted small">(1 sur 2)</span>');
    expect(h).toContain('Actions <span class="muted small">(3 sur 4)</span>');
    expect(h.match(/data-item-ref="RQ-1"/g)).toHaveLength(1);
    expect(h).toContain('9 éléments affichés');
  });

  it('sans droit de lire le registre : la phrase, ni criticité ni niveau', () => {
    state.query.data = { status: 'denied' };
    const h = html();
    expect(h).toContain('Votre compte ne peut pas lire le registre des risques de ce projet : la criticité, le niveau et les revues ne sont pas affichés.');
    expect(h).not.toContain('>Niveau<');
    expect(h).not.toContain('>Criticité<');
    expect(h).not.toContain('Élevé');
  });

  it('avec le droit : criticité et niveau du registre (aucune seconde règle)', () => {
    state.query.data = { status: 'ready', scoreLabel: 'Criticité', scores: new Map([['id-RQ-1', 9]]), levels: new Map([['id-RQ-1', { key: 'eleve', label: 'Élevé', color: '#ea580c' }]]) };
    const h = html();
    expect(h).toContain('>Criticité<');
    expect(h).toContain('>Niveau<');
    expect(h).toContain('data-level="eleve"');
    expect(h).not.toContain('Votre compte ne peut pas lire');
  });

  it('loadRiskLevels : passe par callIfAllowed ; refus = « denied », sans autre appel', async () => {
    state.allowed = null;
    expect(await loadRiskLevels('p1')).toEqual({ status: 'denied' });
    expect(state.calls).toEqual(['risks.register']);
    state.allowed = { configured: false, explanations: ['Non configuré.'], rows: [] };
    expect(await loadRiskLevels('p1')).toEqual({ status: 'unconfigured', explanation: 'Non configuré.' });
  });

  it('disponibilité : trait risk, action ou decision, ou bloc modules.raid', () => {
    expect(raidAvailable(def)).toBe(true);
    const bare = { ...def, objectTypes: def.objectTypes.filter((t) => t.traits.includes('meeting')), modules: {} };
    expect(raidAvailable(bare)).toBe(false);
    expect(raidAvailable({ ...bare, modules: { raid: {} } })).toBe(true);
  });
});
