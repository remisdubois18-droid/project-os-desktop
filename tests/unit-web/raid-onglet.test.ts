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
    if (src.includes('decisions.register')) return state.links;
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
  it('sections, nombres « affichés sur total », un élément une fois ; D3 : plus de section « Actions »', () => {
    state.query.data = { status: 'denied' };
    const h = html();
    expect([...h.matchAll(/data-raid-section="(\w+)"/g)].map((m) => m[1])).toEqual(['risks', 'assumptions', 'problems', 'dependencies', 'decisions']);
    expect(h).toContain('Risques <span class="muted small">(3 sur 4)</span>');
    expect(h).toContain('Problèmes <span class="muted small">(2 sur 3)</span>');
    // REG-04 (audit du 18/12/2026, D-471) : plus de liste ni de nombre d'éléments dans la section « Décisions », seulement le lien.
    expect(h).toContain('<h2 id="raid-decisions-title">Décisions</h2>');
    expect(h).not.toContain('data-item-ref="D-1"');
    expect(h).not.toContain('Actions <span');
    expect(h).not.toContain('data-item-ref="A-1"');
    expect(h.match(/data-item-ref="RQ-1"/g)).toHaveLength(1);
    expect(h).toContain('5 éléments affichés');
    expect(h).toContain('les décisions sont dans le registre');
    expect(h).toContain('Les actions se suivent dans « Tâches »');
  });

  it('D-321, REG-04 : la section « Décisions » n’est qu’un lien « Voir les décisions (N) » vers le registre unique (D-317)', () => {
    state.query.data = { status: 'denied' };
    let h = html();
    expect(h).toContain('data-raid="decisions-registre"');
    expect(h).toContain('>Voir les décisions</button>');
    expect(h.match(/data-raid="decisions-registre"/g)).toHaveLength(1);
    expect(h).not.toContain('décisions saisies comme éléments');
    // Nombre lu dans le registre (décisions, jalons et visas), pas celui des seuls éléments.
    state.links.data = 5;
    h = html();
    expect(h).toContain('>Voir les décisions (5)</button>');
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

  it('D3 (audit du 18/12/2026) : liste courte d’abord, plus graves en haut, matrice et cotation repliées, sections vides repliées', () => {
    const level = (key: string, label: string) => ({ key, label, color: '#ea580c' });
    const register = { configured: true, issues: [], types: [], typeKey: 'risque', scope: 'all', rows: [], matrix: { probabilities: [], impacts: [], probabilityLabel: 'Probabilité', impactLabel: 'Impact', cells: [], unratedIds: [] }, legend: [], explanations: [], treatmentColumns: [], ownerLabel: null, scoreLabel: 'Criticité' };
    state.query.data = {
      status: 'ready',
      register,
      rows: new Map(),
      scoreLabel: 'Criticité',
      scores: new Map([['id-RQ-1', 9], ['id-RQ-2', 4], ['id-RQ-4', null]]),
      levels: new Map([['id-RQ-1', level('eleve', 'Élevé')], ['id-RQ-2', level('moyen', 'Moyen')]]),
    };
    const h = html();
    const risks = h.slice(h.indexOf('data-raid-section="risks"'), h.indexOf('</section>', h.indexOf('data-raid-section="risks"')));
    // Cinq colonnes, dans cet ordre, et la liste avant la matrice.
    const list = risks.slice(risks.indexOf('data-raid="liste-risques"'), risks.indexOf('</table>', risks.indexOf('data-raid="liste-risques"')));
    expect([...list.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map((m) => m[1])).toEqual(['Risque', 'Niveau', 'Responsable', 'Échéance', 'État']);
    expect(risks.indexOf('data-raid="liste-risques"')).toBeLessThan(risks.indexOf('data-raid="matrice-repliee"'));
    // Par niveau : RQ-1 (9) puis RQ-2 (4), puis RQ-4 sans score (alors que la date mettrait RQ-2 en premier).
    expect([...list.matchAll(/data-item-ref="([^"]+)"/g)].map((m) => m[1])).toEqual(['RQ-1', 'RQ-2', 'RQ-4']);
    expect(list).toContain('Retard de livraison');
    // Matrice et cotation : repliées (pas d'attribut « open »).
    expect(risks).toMatch(/<details class="raid-fold raid-fold-sub" data-raid="matrice-repliee"><summary>Voir la matrice des risques/);
    expect(risks).toMatch(/<details class="raid-fold raid-fold-sub" data-raid="cotation-repliee"><summary>Voir la cotation et le traitement/);
    expect(risks).toContain('data-risk-detail="RQ-1"');
    expect(risks).not.toContain('Nouvel élément');
    // Sections : « Hypothèses » vide repliée ; « Problèmes » (2 lignes) dépliée.
    const fold = (key: string) => h.slice(h.indexOf(`data-raid-section="${key}"`)).match(/<details class="raid-fold"( open="")?>/)?.[1] ?? null;
    expect(fold('assumptions')).toBeNull();
    expect(fold('problems')).toBe(' open=""');
  });

  it('D3 : tri « par date » choisi, l’ordre de la vue est gardé ; registre non lu, pas de colonne « Niveau »', async () => {
    const { byLevel } = await import('../../src/renderer/features/raid/RaidRiskList');
    const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] as never[];
    expect(byLevel(rows, new Map([['a', null], ['b', 4], ['c', 9], ['d', 4]])).map((r: { id: string }) => r.id)).toEqual(['c', 'b', 'd', 'a']);
    state.query.data = { status: 'denied' };
    expect(html()).not.toContain('>Niveau<');
  });

  it('loadRiskLevels : réponse vide = « denied », sans autre appel', async () => {
    state.allowed = null;
    expect(await loadRiskLevels('p1')).toEqual({ status: 'denied' });
    expect(state.calls).toEqual(['risks.register']);
    state.allowed = { configured: false, explanations: ['Non configuré.'], issues: [{ path: 'modules.risks', message: 'Bloc absent.' }], rows: [] };
    expect(await loadRiskLevels('p1')).toEqual({ status: 'unconfigured', explanation: 'Non configuré.', issues: ['Bloc absent.'] });
  });

  it('D1 (VIS-01, audit du 18/12/2026) : plus de second bouton « Nouvel élément : Risque » ; le risque se crée par « + Risque » de l’en-tête', () => {
    state.query.data = { status: 'denied' };
    state.create.data = true;
    expect(html()).toContain('raid-create'); // D1 : « + Problème », « + Hypothèse »
    // D3 (D-434) : le risque se crée par le seul bouton bleu de l'en-tête (« + Risque »), jamais par un second bouton ici.
    expect(html()).not.toContain('Nouvel élément');
    expect(html()).not.toContain('+ Risque');
    state.create.data = false;
    expect(html()).not.toContain('raid-create');
    state.create.data = undefined; // droit pas encore lu : pas de bouton
    expect(html()).not.toContain('raid-create');
  });

  it('droit de créer toujours acquis (V1 locale sans droits, D-428)', async () => {
    const { canWrite } = await import('../../src/renderer/features/raid/raid-data');
    expect(await canWrite('items.create', 'p1')).toBe(true);
  });

  it('REG-04 : le « pourquoi » manquant et la réunion ne sont plus dans le RAID (ils sont dans le registre)', () => {
    const withReason = raidMethod({ problems: [{ typeKey: 'probleme' }], decisions: [{ typeKey: 'decision', reasonField: 'pourquoi' }] });
    const c = { ...(ctx() as object), method: { key: 'm', version: '1.0.0', definition: withReason } } as never;
    state.query.data = { status: 'denied' };
    const h = renderToStaticMarkup(createElement(RaidTab, { ctx: c }));
    expect(h).not.toContain('sans « Pourquoi »');
    expect(h).not.toContain('Lier à une réunion');
    expect(h).toContain('data-raid="decisions-registre"');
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
