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
import { MODULE_DASHBOARD_CARDS, dashboardCardLabel, defaultDashboard, moduleCardsFor } from '../../src/core/domain/dashboard';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin/simple-1.6.0';
import { removeObjectType, withoutUnavailableCards } from '../../src/core/studio/editing';
import { withRecommendedRisks } from '../../src/core/risks/recommended';

// Méthode sans type « Risque » : la Méthode simple 1.6.0 (la 1.7.0 porte le registre des risques, D-312).
const def: MethodDefinition = simpleMethod_1_6_0;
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
  it('par défaut : encarts fixes, « À vérifier » et propositions, puis encarts des modules utiles, puis l’activité (ERG-11)', () => {
    expect(defaultDashboard(def).map((c) => dashboardCardLabel(def, c))).toEqual([
      // UX-N06 (C5) puis ERG-11 (audit du 21/12) : la synthèse d'abord (D-513 : blocages, retards, décisions, réunion, jalon
      // et prochaine action), puis l'avancement, puis ce qui attend une vérification ou une validation.
      'Blocages',
      'En retard',
      'À venir',
      'Décisions attendues',
      'Prochaine réunion',
      'Prochain jalon',
      'Prochaine action',
      'Avancement',
      'À vérifier',
      'Propositions à valider',
      // BAO-7 (D12) : météo du projet, encart possible pour toute méthode (`anyMethod`).
      'Météo du projet',
      // Encart possible pour toute méthode, affiché selon le projet (documents sans type « document », NOUVEAU-C-9).
      'Documents à examiner',
      'Dernières modifications',
    ]);
    const withRisks = withRecommendedRisks(def);
    const cards = defaultDashboard(withRisks);
    expect(cards.map((c) => (c.kind === 'module' ? `module:${c.key}` : c.kind === 'builtin' ? c.key : c.kind === 'view' ? c.view : c.chart.id)).slice(9, 13)).toEqual(['propositions', 'module:reports', 'module:risks', 'module:documents']);
    // « Composer » à partir du défaut garde l'encart des documents : la composition est valide.
    expect(issuesOf({ ...def, dashboard: { cards: defaultDashboard(def) } })).toEqual([]);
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

  it('encart « Marchés et achats » (BAO-10) : possible seulement quand la méthode porte le bloc `modules.procurement`', () => {
    expect(moduleCardsFor(def).map((c) => c.key)).not.toContain('procurement');
    const withBlock: MethodDefinition = { ...def, modules: { ...(def.modules ?? {}), procurement: {} } };
    expect(moduleCardsFor(withBlock).map((c) => c.key)).toContain('procurement');
    const asked: MethodDefinition = { ...def, dashboard: { cards: [{ kind: 'module', key: 'procurement' }] } };
    expect(issuesOf(asked)).toEqual([
      'L’encart « Marchés et achats » exige le réglage « Marchés et achats » de la méthode (bloc `modules.procurement`) : la méthode ne le porte pas.',
    ]);
    expect(issuesOf({ ...asked, modules: { procurement: {} } })).toEqual([]);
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
      'Encart de module inconnu : meteo (encarts disponibles : reports, risks, rollout, finance, procurement, income, documents, compliance, training, guests, visits, sitelog, followups, bookings).',
      'L’encart « Risques principaux » exige un type d’élément qui porte l’usage « Risque (module Risques : matrice et registre) » : aucun type de la méthode ne le porte.',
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

  it('un type sans workflow compte comme ouvert, avec ou sans états choisis (NOUVEAU-C-10)', () => {
    const free: MethodDefinition = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'decision' ? (({ workflow: _w, ...rest }) => rest)(t) : t)) };
    const open = viewCardEntries(free, ['decision'], [d1], { limit: 6 });
    expect(open.total).toBe(1);
    expect(viewCardEntries(free, ['decision'], [d1], { categories: ['todo', 'active'], limit: 6 }).total).toBe(1);
    expect(viewCardEntries(free, ['decision'], [d1], { categories: ['active'], limit: 6 }).total).toBe(1);
    expect(viewCardEntries(free, ['decision'], [d1], { categories: ['done'], limit: 6 }).total).toBe(0);
  });

  it('catégories choisies et limite : total conservé', () => {
    expect(viewCardEntries(def, ['action'], items, { categories: ['active'], limit: 6 }).entries.map((e) => e.ref)).toEqual([a1.ref, a4.ref]);
    expect(viewCardEntries(def, ['action'], items, { categories: ['done'], limit: 6 }).entries.map((e) => e.ref)).toEqual([a3.ref]);
    const limited = viewCardEntries(def, ['action', 'decision'], items, { limit: 2 });
    expect(limited.total).toBe(4);
    expect(limited.entries).toHaveLength(2);
  });
});

describe('Studio : retrait d’un type ou d’une vue (NOUVEAU-C-12)', () => {
  it('les encarts qui listent une vue disparue sont retirés avec elle ; plus aucun encart : tableau de bord par défaut', () => {
    const composed: MethodDefinition = {
      ...def,
      dashboard: { cards: [{ kind: 'builtin', key: 'retards' }, { kind: 'view', view: 'decisions' }] },
    };
    const onlyDecisions = composed.views.filter((v) => v.typeKeys.length === 1 && v.typeKeys[0] === 'decision').map((v) => v.key);
    expect(onlyDecisions).toContain('decisions');
    const after = removeObjectType(composed, 'decision');
    expect(after.views.some((v) => v.key === 'decisions')).toBe(false);
    expect(after.dashboard?.cards).toEqual([{ kind: 'builtin', key: 'retards' }]);
    // Retirer ce type peut laisser d'autres références à corriger ailleurs, jamais dans le tableau de bord.
    const v = validateMethodDefinition(after);
    expect(v.ok ? [] : v.issues.filter((i) => i.path?.startsWith('dashboard'))).toEqual([]);
    const onlyView: MethodDefinition = { ...def, dashboard: { cards: [{ kind: 'view', view: 'decisions' }] } };
    expect(withoutUnavailableCards({ ...onlyView, views: onlyView.views.filter((v) => v.key !== 'decisions') }).dashboard).toBeUndefined();
  });

  it('un encart de module dont plus aucun type ne porte l’usage est retiré avec le type (NOUVEAU-D-13)', () => {
    const withRisks = withRecommendedRisks(def);
    const riskType = withRisks.objectTypes.find((t) => t.traits.includes('risk'))!;
    const composed: MethodDefinition = { ...withRisks, dashboard: { cards: [{ kind: 'module', key: 'risks' }, { kind: 'module', key: 'documents' }, { kind: 'builtin', key: 'retards' }] } };
    const after = removeObjectType(composed, riskType.key);
    // « Documents à examiner » reste possible pour toute méthode.
    expect(after.dashboard?.cards).toEqual([{ kind: 'module', key: 'documents' }, { kind: 'builtin', key: 'retards' }]);
    const v = validateMethodDefinition(after);
    expect(v.ok ? [] : v.issues.filter((i) => i.path?.startsWith('dashboard'))).toEqual([]);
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
