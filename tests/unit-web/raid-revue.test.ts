/**
 * BAO-11, étape 2 — section « Revues des risques » de l'onglet RAID (rendu react-dom/server) : nombres, état de chaque
 * revue avec la mention du calendrier, résiduel ; « Marquer revu » seulement avec le droit de modifier (sans droit, le
 * bouton n'existe pas et rien n'est appelé) ; sans droit de lire le registre, aucune revue.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import { departureCalendarOf } from '../../src/core/reminders/compute';
import { raidItems, raidMethod } from '../fixtures/raid/projet';

const state = vi.hoisted(() => ({ levels: undefined as unknown, side: undefined as unknown, calls: [] as string[], permission: 'yes' as string }));
// Chaque lecture est reconnue par ce qu'elle demande, jamais par son rang d'appel dans l'onglet.
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const src = String(fetcher);
    if (src.includes('loadRiskLevels')) return state.levels;
    if (src.includes('loadReviewCalendar')) return state.side;
    return { data: undefined, error: null, loading: true };
  },
}));
vi.mock('../../src/renderer/api/client', () => ({ call: async (m: string) => void state.calls.push(m), callFor: async (_a: unknown, m: string) => void state.calls.push(m) }));
vi.mock('../../src/renderer/components/permissions', () => ({
  callIfAllowed: async (m: string) => void state.calls.push(m),
  decisionFor: async () => ({ permission: state.permission, account: null }),
  permissionFor: async () => state.permission,
}));

const { RaidTab } = await import('../../src/renderer/features/raid/RaidTab');
const { canWrite } = await import('../../src/renderer/features/raid/raid-data');
const { ReviewForm } = await import('../../src/renderer/features/raid/RaidReviews');

const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue', residualProbabilityField: 'probabilite_residuelle', residualImpactField: 'impact_residuel', reviewEveryDays: 30 };
const def = raidMethod({ problems: [{ typeKey: 'probleme' }], riskReviews: [REVIEW] });
const today = new Date();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterday = iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));
const items = (): Item[] => {
  const all = raidItems();
  Object.assign(all.find((i) => i.ref === 'RQ-2')!.fields, { prochaine_revue: yesterday, probabilite_residuelle: 'possible', impact_residuel: 'modere' });
  return all;
};
const ctx = { project: { id: 'p1', name: 'P', status: 'active' } as Project, method: { definition: def } as unknown as MethodVersionRecord, items: items(), moduleData: {}, openItem: () => undefined, createItem: () => undefined, showTab: () => undefined, showView: () => undefined } as never;
const ready = { data: { status: 'ready', register: { configured: true, issues: [], types: [], typeKey: null, scope: 'all', rows: [], matrix: null, legend: [], explanations: [], treatmentColumns: [], ownerLabel: null, scoreLabel: 'Criticité' }, rows: new Map(), scoreLabel: 'Criticité', scores: new Map(), levels: new Map() }, error: null, loading: false };
const render = (levels: unknown, side: unknown) => {
  state.levels = levels;
  state.side = side;
  return renderToStaticMarkup(createElement(RaidTab, { ctx }));
};

beforeEach(() => {
  state.calls.length = 0;
});

describe('revues dans l’onglet RAID', () => {
  it('nombres, état et mention du calendrier, résiduel ; bouton « Marquer revu » avec le droit', () => {
    const h = render(ready, { data: { calendar: { calOf: departureCalendarOf, originOf: () => 'team' }, canReview: true }, error: null, loading: false });
    expect(h).toContain('data-raid="revues"');
    expect(h).toContain('En retard : 1 · À faire : 0 · À planifier : 2');
    expect(h).toMatch(/data-review-ref="RQ-2" data-review-status="late"/);
    expect(h).toContain('(jours de travail de l’équipe)');
    expect(h).toContain('4 · Moyen');
    expect(h).toContain('>Résiduel<');
    expect(h.match(/Marquer revu/g)).toHaveLength(3);
    expect(state.calls).toEqual([]);
  });

  it('sans droit de modifier : aucun bouton ; aucun calendrier lu : mention', () => {
    const h = render(ready, { data: { calendar: null, canReview: false }, error: null, loading: false });
    expect(h).not.toContain('Marquer revu');
    expect(h).not.toContain('scope="col">Action<');
    expect(h).toContain('Aucun calendrier de travail ne se lit : les écarts sont comptés en jours du calendrier.');
  });

  it('sans droit de lire le registre : aucune revue, la phrase seule', () => {
    const h = render({ data: { status: 'denied' }, error: null, loading: false }, { data: { calendar: null, canReview: true }, error: null, loading: false });
    expect(h).not.toContain('data-raid="revues"');
    expect(h).not.toContain('Marquer revu');
    expect(h).toContain('Votre compte ne peut pas lire le registre des risques');
  });

  it('droit d’écrire : « oui » seulement (« selon l’élément » = non)', async () => {
    for (const [p, ok] of [['yes', true], ['partial', false], ['no', false]] as const) {
      state.permission = p;
      expect(await canWrite('items.update', 'p1')).toBe(ok);
    }
    state.permission = 'yes';
  });

  it('« La dernière revue sera datée d’aujourd’hui » seulement si le bloc règle la dernière revue', () => {
    const form = (config: Record<string, unknown>) =>
      renderToStaticMarkup(createElement(ReviewForm, { row: { id: 'id-RQ-2', ref: 'RQ-2', config } as never, item: { id: 'id-RQ-2', rev: 1 } as never, today: '2026-11-19', onDone: () => undefined }));
    expect(form(REVIEW)).toContain('La dernière revue sera datée d’aujourd’hui (19/11/2026).');
    const sans = form({ typeKey: 'risque', nextReviewField: 'prochaine_revue' });
    expect(sans).not.toContain('dernière revue sera datée');
    expect(sans).toContain('Confirmer la revue');
  });
});
