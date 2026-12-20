/**
 * BAO-11, étape 1 — onglet « RAID » rendu (react-dom/server) : quatre sections, nombres, section « Risques » selon le droit
 * de lire le registre. Sans droit : ni criticité ni niveau, la phrase seule ; la lecture est un simple appel (D-428).
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import { raidItems, raidMethod } from '../fixtures/raid/projet';

const state = vi.hoisted(() => ({
  query: { data: undefined as unknown, error: null as unknown, loading: false },
  create: { data: undefined as unknown, error: null as unknown, loading: false },
  links: { data: undefined as unknown, error: null as unknown, loading: false },
  perms: {} as Record<string, string>,
  allowed: null as unknown,
  calls: [] as string[],
}));
// Chaque lecture de l'onglet est reconnue par ce qu'elle demande (et non par son rang d'appel) : niveaux du registre,
// droit de créer un élément ; les autres (revues, liens) restent sans donnée ici.
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const src = String(fetcher);
    if (src.includes('loadRiskLevels')) return state.query;
    if (src.includes('items.create')) return state.create;
    if (src.includes('loadDecisionLinks')) return state.links;
    return { data: undefined, error: null, loading: true };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string) => {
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
  return renderToStaticMarkup(createElement(RaidTab, { ctx: ctx() }));
};

beforeEach(() => {
  state.calls.length = 0;
  state.query = { data: undefined, error: null, loading: false };
  state.create = { data: undefined, error: null, loading: false };
  state.links = { data: undefined, error: null, loading: false };
  state.perms = {};
});

describe('onglet RAID', () => {
  it('quatre sections, nombres « affichés sur total », un élément une fois', () => {
    state.query.data = { status: 'denied' };
    const h = html();
    expect([...h.matchAll(/data-raid-section="(\w+)"/g)].map((m) => m[1])).toEqual(['risks', 'assumptions', 'problems', 'dependencies', 'decisions', 'actions']);
    expect(h).toContain('Risques <span class="muted small">(3 sur 4)</span>');
    expect(h).toContain('Problèmes <span class="muted small">(2 sur 3)</span>');
    expect(h).toContain('Décisions <span class="muted small">(1 sur 2)</span>');
    expect(h).toContain('Actions <span class="muted small">(3 sur 4)</span>');
    expect(h.match(/data-item-ref="RQ-1"/g)).toHaveLength(1);
    expect(h).toContain('9 éléments affichés');
  });

  it('D-321 : la section « Décisions » mène au registre unique des décisions (D-317)', () => {
    state.query.data = { status: 'denied' };
    const h = html();
    expect(h).toContain('data-raid="decisions-registre"');
    expect(h).toContain('Ouvrir le registre des décisions');
    expect(h.match(/data-raid="decisions-registre"/g)).toHaveLength(1);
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
    state.query.data = { status: 'ready', register: { configured: true, issues: [], types: [], typeKey: null, scope: 'all', rows: [], matrix: null, legend: [], explanations: [], treatmentColumns: [], ownerLabel: null, scoreLabel: 'Criticité' }, rows: new Map(), scoreLabel: 'Criticité', scores: new Map([['id-RQ-1', 9]]), levels: new Map([['id-RQ-1', { key: 'eleve', label: 'Élevé', color: '#ea580c' }]]) };
    const h = html();
    expect(h).toContain('>Criticité<');
    expect(h).toContain('>Niveau<');
    expect(h).toContain('data-level="eleve"');
    expect(h).not.toContain('Votre compte ne peut pas lire');
  });

  it('audit US-020 : la section « Risques » porte la matrice, la cotation et le traitement du registre (ancien onglet « Risques »)', () => {
    const level = { key: 'eleve', label: 'Élevé', color: '#ea580c' };
    const row = { id: 'id-RQ-1', ref: 'RQ-1', title: 'Fournisseur en retard', typeKey: 'risque', state: null, stateLabel: null, category: null, probability: { key: 'probable', label: 'Probable', rank: 3 }, impact: { key: 'majeur', label: 'Majeur', rank: 3 }, rated: true, score: 9, level, owner: null, treatment: [{ key: 'mesures', label: 'Mesures', value: 'Relance hebdomadaire' }] };
    const matrix = {
      probabilities: [{ key: 'probable', label: 'Probable', rank: 1 }],
      impacts: [{ key: 'majeur', label: 'Majeur', rank: 1 }],
      probabilityLabel: 'Probabilité',
      impactLabel: 'Impact',
      cells: [{ probability: 'probable', impact: 'majeur', score: 9, level, itemIds: ['id-RQ-1', 'id-absent'] }],
      unratedIds: [],
    };
    const register = { configured: true, issues: [], types: [], typeKey: 'risque', scope: 'all', rows: [row], matrix, legend: [{ ...level, min: 6 }], explanations: ['Criticité = probabilité × impact.', 'Niveau = seuil.'], treatmentColumns: [{ key: 'mesures', label: 'Mesures' }], ownerLabel: null, scoreLabel: 'Criticité' };
    state.query.data = { status: 'ready', register, rows: new Map([['id-RQ-1', row]]), scoreLabel: 'Criticité', scores: new Map([['id-RQ-1', 9]]), levels: new Map([['id-RQ-1', level]]) };
    const h = html();
    expect(h).toContain('data-risks="matrice"');
    // La case ne compte que les risques affichés par la liste : « id-absent » n'est pas une ligne de la section.
    expect(h).toContain('data-count="1"');
    expect(h).toContain('>Probabilité<');
    expect(h).toContain('>Mesures<');
    expect(h).toContain('Relance hebdomadaire');
    expect(h).toContain('La matrice et la liste portent sur les mêmes risques');
  });

  it('audit du 18/12/2026 (VIS-08) : six colonnes visibles d’office, les autres masquées et proposées par « Colonnes… »', () => {
    const level = { key: 'eleve', label: 'Élevé', color: '#ea580c' };
    const row = { id: 'id-RQ-1', ref: 'RQ-1', title: 'Fournisseur en retard', typeKey: 'risque', state: null, stateLabel: null, category: null, probability: { key: 'probable', label: 'Probable', rank: 3 }, impact: { key: 'majeur', label: 'Majeur', rank: 3 }, rated: true, score: 9, level, owner: null, treatment: [{ key: 'mesures', label: 'Mesures', value: 'Relance hebdomadaire' }] };
    const register = { configured: true, issues: [], types: [], typeKey: 'risque', scope: 'all', rows: [row], matrix: null, legend: [], explanations: [], treatmentColumns: [{ key: 'mesures', label: 'Mesures' }], ownerLabel: null, scoreLabel: 'Criticité' };
    state.query.data = { status: 'ready', register, rows: new Map([['id-RQ-1', row]]), scoreLabel: 'Criticité', scores: new Map([['id-RQ-1', 9]]), levels: new Map([['id-RQ-1', level]]) };
    const h = html();
    const risks = h.slice(h.indexOf('data-raid-section="risks"'), h.indexOf('</section>', h.indexOf('data-raid-section="risks"')));
    const heads = [...risks.matchAll(/<th scope="col"( hidden="")?[^>]*>([^<]*)<\/th>/g)].map((m) => [m[2], m[1] ? 'masquée' : 'visible']);
    expect(heads.filter(([, v]) => v === 'visible').map(([t]) => t)).toEqual(['Réf.', 'Titre', 'État', 'Personne en charge', 'Date', 'Niveau']);
    expect(heads.filter(([, v]) => v === 'masquée').map(([t]) => t)).toEqual(['Type', 'Probabilité', 'Impact', 'Criticité', 'Mesures']);
    expect(risks).toContain('Colonnes… (5 masquées)');
    // Les valeurs masquées restent dans la ligne (lecture, impression du texte, essais) : seule leur colonne est cachée.
    expect(risks).toContain('Relance hebdomadaire');
  });

  it('loadRiskLevels : réponse vide = « denied », sans autre appel', async () => {
    state.allowed = null;
    expect(await loadRiskLevels('p1')).toEqual({ status: 'denied' });
    expect(state.calls).toEqual(['risks.register']);
    state.allowed = { configured: false, explanations: ['Non configuré.'], issues: [{ path: 'modules.risks', message: 'Bloc absent.' }], rows: [] };
    expect(await loadRiskLevels('p1')).toEqual({ status: 'unconfigured', explanation: 'Non configuré.', issues: ['Bloc absent.'] });
  });

  it('« Nouvel élément » : seulement si le droit de créer est « oui » (jamais pour un Observateur)', () => {
    state.query.data = { status: 'denied' };
    state.create.data = true;
    expect(html()).toContain('Nouvel élément : ');
    state.create.data = false;
    expect(html()).not.toContain('Nouvel élément');
    state.create.data = undefined; // droit pas encore lu : pas de bouton
    expect(html()).not.toContain('Nouvel élément');
  });

  it('droit de créer toujours acquis (V1 locale sans droits, D-428)', async () => {
    const { canWrite } = await import('../../src/renderer/features/raid/raid-data');
    expect(await canWrite('items.create', 'p1')).toBe(true);
  });

  it('décisions sans « Pourquoi » : nombre des lignes affichées, avec sa portée écrite', () => {
    const withReason = raidMethod({ problems: [{ typeKey: 'probleme' }], decisions: [{ typeKey: 'decision', reasonField: 'pourquoi' }] });
    const c = { ...(ctx() as object), method: { key: 'm', version: '1.0.0', definition: withReason } } as never;
    state.query.data = { status: 'denied' };
    state.links.data = { links: [], create: false, remove: false };
    const h = renderToStaticMarkup(createElement(RaidTab, { ctx: c }));
    // « Ouverts » : seule D-1 (à instruire, sans motif) est affichée ; D-2 (prise) ne l'est pas.
    expect(h).toContain('1 décision affichée sans « Pourquoi » (ouvertes et prises ; une décision abandonnée n’est pas signalée).');
  });

  it('date du jour : prochain minuit local (onglet laissé ouvert après minuit)', async () => {
    const { msUntilMidnight } = await import('../../src/renderer/features/raid/raid-data');
    expect(msUntilMidnight(new Date(2026, 10, 19, 23, 59, 0))).toBe(60_000);
    expect(msUntilMidnight(new Date(2026, 10, 19, 0, 0, 0))).toBe(24 * 3_600_000);
    expect(msUntilMidnight(new Date(2026, 11, 31, 18, 0, 0))).toBe(6 * 3_600_000);
  });

  it('disponibilité : trait risk, action ou decision, ou bloc modules.raid', () => {
    expect(raidAvailable(def)).toBe(true);
    const bare = { ...def, objectTypes: def.objectTypes.filter((t) => t.traits.includes('meeting')), modules: {} };
    expect(raidAvailable(bare)).toBe(false);
    expect(raidAvailable({ ...bare, modules: { raid: {} } })).toBe(true);
  });
});
