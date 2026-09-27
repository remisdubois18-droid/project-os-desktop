/**
 * UC-08, écart EC-13 : tableau de bord composé par la méthode — composition par défaut, contrôles de cohérence,
 * encart « liste d'une vue » (filtre par catégorie d'état, tri, total), cohérence avec les encarts des modules.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { MethodDefinitionSchema, type MethodDefinition } from '../../src/core/contracts/method';
import { viewCardEntries } from '../../src/core/domain/cockpit';
import { MODULE_DASHBOARD_CARDS, dashboardCardLabel, defaultDashboard } from '../../src/core/domain/dashboard';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedRisks } from '../../src/core/risks/recommended';

const def: MethodDefinition = simpleMethod;
const issuesOf = (d: MethodDefinition) => {
  const v = validateMethodDefinition(d);
  return v.ok ? [] : v.issues.map((i) => i.message);
};

let seq = 0;
function item(typeKey: string, state: string, fields: Record<string, unknown> = {}, over: Partial<Item> = {}): Item {
  seq += 1;
  return {
    id: `i${seq}`,
    projectId: 'p',
    typeKey,
    ref: `A-${seq}`,
    title: `Élément ${seq}`,
    state,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-09-27T00:00:00.000Z',
    createdBy: 'x',
    updatedAt: '2026-09-27T00:00:00.000Z',
    updatedBy: 'x',
    deletedAt: null,
    ...over,
  } as Item;
}

describe('composition du tableau de bord', () => {
  it('par défaut : encarts fixes, puis encarts des modules utiles avant « À vérifier »', () => {
    expect(defaultDashboard(def).map((c) => dashboardCardLabel(def, c))).toEqual([
      'Avancement',
      'Prochaine action',
      'Prochaine réunion',
      'Prochain jalon',
      'En retard',
      'Blocages',
      'Décisions attendues',
      'À vérifier',
      'Propositions à valider',
      'Dernières modifications',
    ]);
    const withRisks = withRecommendedRisks(def);
    const cards = defaultDashboard(withRisks);
    expect(cards.map((c) => (c.kind === 'module' ? `module:${c.key}` : c.kind === 'builtin' ? c.key : c.view)).slice(6, 9)).toEqual(['decisions', 'module:risks', 'alertes']);
  });

  it('une composition valide passe la validation et la forme du format', () => {
    const composed: MethodDefinition = {
      ...def,
      dashboard: {
        cards: [
          { kind: 'view', view: 'actions', label: 'Actions en cours', categories: ['active'], limit: 3 },
          { kind: 'builtin', key: 'retards' },
          { kind: 'view', view: 'decisions' },
        ],
      },
    };
    expect(issuesOf(composed)).toEqual([]);
    expect(MethodDefinitionSchema.safeParse({ ...def, dashboard: { cards: [] } }).success).toBe(false);
    expect(MethodDefinitionSchema.safeParse({ ...def, dashboard: { cards: [{ kind: 'builtin', key: 'inconnu' }] } }).success).toBe(false);
    expect(MethodDefinitionSchema.safeParse({ ...def, dashboard: { cards: [{ kind: 'view', view: 'actions', limit: 0 }] } }).success).toBe(false);
  });

  it('contrôles : encart en double, encart de module inconnu ou sans type concerné, vue inconnue', () => {
    const bad: MethodDefinition = {
      ...def,
      dashboard: {
        cards: [
          { kind: 'builtin', key: 'retards' },
          { kind: 'builtin', key: 'retards' },
          { kind: 'module', key: 'meteo' },
          { kind: 'module', key: 'risks' },
          { kind: 'view', view: 'inconnue' },
        ],
      },
    };
    expect(issuesOf(bad)).toEqual([
      'Encart en double dans le tableau de bord : « En retard ».',
      'Encart de module inconnu : meteo (encarts disponibles : risks, finance, documents).',
      'L’encart « Risques principaux » exige un type d’objet qui porte l’usage « risk » : aucun type de la méthode ne le porte.',
      'L’encart de liste cite une vue inconnue : inconnue.',
    ]);
    expect(issuesOf({ ...withRecommendedRisks(def), dashboard: { cards: [{ kind: 'module', key: 'risks' }] } })).toEqual([]);
  });
});

describe('encart « liste d’une vue »', () => {
  const a1 = item('action', 'en_cours', { echeance: '2026-10-20' });
  const a2 = item('action', 'a_faire', { echeance: '2026-10-01' });
  const a3 = item('action', 'terminee', { echeance: '2026-09-01' });
  const a4 = item('action', 'en_cours');
  const a5 = item('action', 'en_cours', { echeance: '2026-09-15' }, { deletedAt: '2026-09-20T00:00:00.000Z' });
  const d1 = item('decision', 'a_instruire');
  const items = [a1, a2, a3, a4, a5, d1];

  it('par défaut : éléments ouverts des types de la vue, triés par date puis référence, supprimés exclus', () => {
    const r = viewCardEntries(def, ['action'], items, { limit: 6 });
    expect(r.total).toBe(3);
    expect(r.entries.map((e) => e.ref)).toEqual([a2.ref, a1.ref, a4.ref]);
    expect(r.entries[0]).toMatchObject({ stateLabel: 'À faire', date: '2026-10-01' });
  });

  it('catégories choisies et limite : total conservé', () => {
    expect(viewCardEntries(def, ['action'], items, { categories: ['active'], limit: 6 }).entries.map((e) => e.ref)).toEqual([a1.ref, a4.ref]);
    expect(viewCardEntries(def, ['action'], items, { categories: ['done'], limit: 6 }).entries.map((e) => e.ref)).toEqual([a3.ref]);
    const limited = viewCardEntries(def, ['action', 'decision'], items, { limit: 2 });
    expect(limited.total).toBe(4);
    expect(limited.entries).toHaveLength(2);
  });
});

describe('cohérence avec les modules d’interface', () => {
  it('chaque encart de tableau de bord enregistré par un module figure au catalogue du noyau', () => {
    const root = join(__dirname, '../../src/renderer/features');
    const registered: string[] = [];
    for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      let text: string;
      try {
        text = readFileSync(join(root, dir.name, 'index.tsx'), 'utf8');
      } catch {
        continue;
      }
      const block = text.split('cockpitCards:')[1];
      if (!block) continue;
      for (const m of block.matchAll(/\bkey:\s*'([a-z_]+)'/g)) registered.push(m[1]!);
    }
    expect(registered.length).toBeGreaterThan(0);
    for (const key of registered) expect(MODULE_DASHBOARD_CARDS.map((c) => c.key), key).toContain(key);
  });
});
