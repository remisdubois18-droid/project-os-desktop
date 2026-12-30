/**
 * D-783 : chaque espace s'ajoute à la dernière version de chaque méthode fournie ou prête à l'emploi, sans rien y remplacer, et la
 * méthode obtenue passe les contrôles de publication de chaque module.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareSemver } from '../../src/core/domain/semver';
import { resolveFinanceConfig } from '../../src/core/finance/config';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { ordersNoLongerCounted } from '../../src/core/procurement/pending-impact';
import { addSpace, addSpaces, spaceAdditions } from '../../src/core/spaces/add';
import { PROJECT_SPACES } from '../../src/core/spaces/catalog';
import { item } from '../fixtures/bao19/method';

const space = (id: string) => PROJECT_SPACES.find((s) => s.id === id)!;

function latestOfEach(): MethodDefinition[] {
  const all = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => ('definition' in e ? (e as { definition: MethodDefinition }).definition : (e as MethodDefinition)))];
  const best = new Map<string, MethodDefinition>();
  for (const d of all) {
    const known = best.get(d.key);
    if (!known || compareSemver(d.version, known.version) > 0) best.set(d.key, d);
  }
  return [...best.values()];
}

/** Espaces que la méthode ne peut pas recevoir d'un geste : aucun type d'action où compter le temps, elle a déjà un type du même nom, ou rien à mettre dans un sprint. */
const REFUSED: Record<string, string[]> = { 'builtin.blank': ['workload'], 'builtin.board': ['agile'], 'pret.services': ['changes'], 'pret.safe': ['agile'] };

const simple = latestOfEach().find((d) => d.key === 'builtin.simple')!;

describe('D-783 : espaces à ajouter', () => {
  it.each(latestOfEach().map((d) => [d.key, d] as const))('%s reçoit chaque espace qui lui manque, un par un puis tous ensemble', (key, def) => {
    const frozen = JSON.stringify(def);
    const refused: string[] = [];
    for (const s of PROJECT_SPACES.filter((x) => !x.isPresent(def, key))) {
      const r = addSpace(def, key, s);
      if (!r.definition) {
        expect(r.refusal).toMatch(/\.$/);
        refused.push(s.id);
        continue;
      }
      expect(s.isPresent(r.definition, key), s.id).toBe(true);
      // Rien de ce qui était là n'est retiré ni changé, sauf des champs ajoutés.
      for (const t of def.objectTypes) {
        const now = r.definition.objectTypes.find((x) => x.key === t.key)!;
        expect(now.fields.slice(0, t.fields.length)).toEqual(t.fields);
        // Un rôle qui manquait peut désigner un champ ajouté ; ceux déjà réglés restent.
        expect(now.roles ?? {}).toMatchObject(t.roles ?? {});
        expect({ ...now, fields: [], roles: null }).toEqual({ ...t, fields: [], roles: null });
      }
      expect(r.definition.workflows.slice(0, def.workflows.length)).toEqual(def.workflows);
      expect(r.definition.views.slice(0, def.views.length)).toEqual(def.views);
    }
    expect(JSON.stringify(def)).toBe(frozen);
    // Sans « Marchés et achats », ses deux parties renvoient à la rubrique, qui les comprend. De même les campagnes sans « Recette ».
    const parts = [...(def.modules?.procurement === undefined ? ['payments', 'receipts'] : []), ...(space('quality').isPresent(def, key) ? [] : ['campaigns'])];
    expect([...refused].sort()).toEqual([...parts, ...(REFUSED[key] ?? [])].sort());
    const all = addSpaces(def, key, PROJECT_SPACES.map((s) => s.id).filter((id) => !refused.includes(id)));
    expect(all.refusal).toBeNull();
    const prefixes = all.definition!.objectTypes.map((t) => t.refPrefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });
});

describe('D-783 : cas particuliers', () => {
  it('les achats ajoutés avec le budget désignent leur ligne budgétaire', () => {
    const board = latestOfEach().find((d) => d.key === 'builtin.board')!;
    const r = addSpaces(board, board.key, ['procurement', 'budget']);
    expect(r.definition!.objectTypes.find((t) => t.key === 'facture')!.fields.some((f) => f.refType === 'ligne_budgetaire')).toBe(true);
    expect(spaceAdditions(board, r.definition!).types).toEqual(expect.arrayContaining(['Fournisseurs', 'Factures', 'Lignes budgétaires']));
  });

  it('un type de même clé servant à autre chose fait refuser l’espace, avec son nom', () => {
    const own: MethodDefinition = {
      ...simple,
      objectTypes: [...simple.objectTypes, { key: 'campagne', label: 'Campagne d’affichage', pluralLabel: 'Campagnes d’affichage', refPrefix: 'CAF', traits: [], fields: [{ key: 'ville', label: 'Ville', type: 'text' }] }],
    };
    const r = addSpace(own, own.key, space('quality'));
    expect(r.definition).toBeNull();
    expect(r.refusal).toContain('« Campagne d’affichage »');
  });

  it('un préfixe déjà pris n’est pas donné deux fois', () => {
    const own: MethodDefinition = { ...simple, objectTypes: simple.objectTypes.map((t) => (t.key === 'action' ? { ...t, refPrefix: 'FO' } : t)) };
    expect(addSpace(own, own.key, space('procurement')).definition!.objectTypes.find((t) => t.key === 'fournisseur')!.refPrefix).toBe('FO2');
  });

  it('un cas de test ajouté sans livrables n’a pas de lien vers un type inconnu', () => {
    const r = addSpace(simple, simple.key, space('quality'));
    expect(r.definition!.objectTypes.find((t) => t.key === 'cas_de_test')!.fields.map((f) => f.key)).not.toContain('livrable');
  });

  it('sans type d’action, les sprints sont refusés avec la raison', () => {
    const blank = latestOfEach().find((d) => d.key === 'builtin.blank');
    const def = { ...(blank ?? simple), objectTypes: [], views: [], modules: {} } as MethodDefinition;
    expect(addSpace(def, def.key, space('agile')).refusal).toContain('aucun type d’action');
  });

  it('un type dont l’usage est décoché fait refuser l’espace au lieu d’annoncer un ajout sans effet', () => {
    const own: MethodDefinition = { ...simple, objectTypes: simple.objectTypes.map((t) => (t.key === 'reunion' ? { ...t, traits: [] } : t)) };
    expect(addSpace(own, own.key, space('meetings')).refusal).toContain('un type « Réunion »');
  });

  it('des statuts du même nom font refuser l’espace, et la phrase parle de statuts', () => {
    const board = latestOfEach().find((d) => d.key === 'builtin.board')!;
    const states = (key: string): MethodDefinition => ({ ...board, workflows: [...board.workflows, { key, label: 'Mon suivi', initial: 'a', states: [{ key: 'a', label: 'A', category: 'todo' }] }] });
    for (const [key, id] of [['document', 'documents'], ['probleme', 'problems'], ['hypothese', 'assumptions'], ['iteration', 'agile']] as const) {
      expect(addSpace(states(key), board.key, space(id)).refusal, id).toBe('La méthode a déjà des statuts « Mon suivi », réglés autrement : ajoutez cette rubrique dans Méthodes.');
    }
  });

  it('une méthode qui ne règle que la charge reçoit un budget qui compte', () => {
    const board = latestOfEach().find((d) => d.key === 'builtin.board')!;
    const own: MethodDefinition = {
      ...board,
      objectTypes: board.objectTypes.map((t) => ({ ...t, fields: [...t.fields, { key: 'effort', label: 'Effort', type: 'number' as const }] })),
      modules: { finance: { workload: { types: [{ typeKey: 'carte', loadField: 'effort' }], period: 'week', unit: 'j' } } },
    };
    const config = resolveFinanceConfig(addSpace(own, own.key, space('budget')).definition!).config;
    expect(config?.budget?.types[0]?.typeKey).toBe('ligne_budgetaire');
    expect(config?.workload?.types[0]?.loadField).toBe('effort');
  });

  it('une méthode agile qui suit ses anomalies reçoit la recette avec elles', () => {
    const agile = latestOfEach().find((d) => d.key === 'pret.agile')!;
    const { definition } = addSpace(agile, agile.key, space('quality'));
    expect(definition!.objectTypes.filter((t) => t.key === 'anomalie')).toHaveLength(1);
    expect(definition!.objectTypes.find((t) => t.key === 'anomalie')!.fields.find((f) => f.key === 'execution')?.refType).toBe('execution');
  });

  it('les achats d’avant reçoivent le suivi jusqu’au paiement, les réceptions et le matériel, sans perdre un statut', () => {
    const before = BUILTIN_METHODS.find((d) => d.key === 'builtin.phases' && d.version === '1.15.0')!;
    expect(['payments', 'receipts'].map((id) => space(id).isPresent(before, before.key))).toEqual([false, false]);
    const after = addSpaces(before, before.key, ['payments', 'receipts']).definition!;
    expect(['payments', 'receipts'].map((id) => space(id).isPresent(after, before.key))).toEqual([true, true]);
    for (const key of ['commande', 'facture']) {
      const states = (d: MethodDefinition) => d.workflows.find((w) => w.key === d.objectTypes.find((t) => t.key === key)!.workflow)!.states.map((s) => s.key);
      expect(states(after)).toEqual(expect.arrayContaining(states(before)));
    }
    expect(addSpace(simple, simple.key, space('receipts')).refusal).toContain('« Marchés et achats »');
  });

  it('deux rubriques s’ajoutent dans un ordre ou dans l’autre', { timeout: 60_000 }, () => {
    for (const def of ['builtin.simple', 'builtin.board', 'pret.agile'].map((k) => latestOfEach().find((d) => d.key === k)!)) {
      const free = PROJECT_SPACES.filter((s) => !s.isPresent(def, def.key));
      const alone = new Map(free.map((s) => [s.id, addSpace(def, def.key, s).definition]));
      for (const a of free) for (const b of free) {
        const first = alone.get(a.id);
        if (a === b || !first || !alone.get(b.id) || b.isPresent(first, def.key)) continue;
        expect([def.key, a.id, b.id, addSpace(first, def.key, b).refusal]).toEqual([def.key, a.id, b.id, null]);
      }
    }
  });

  it('documents et visites cochés ensemble : une réserve se place sur un plan', () => {
    const board = latestOfEach().find((d) => d.key === 'builtin.board')!;
    const keys = (ids: string[]) => addSpaces(board, board.key, ids).definition!.objectTypes.find((t) => t.key === 'reserve')!.fields.map((f) => f.key);
    expect(keys(['visits', 'documents'])).toEqual(expect.arrayContaining(['plan', 'endroit_plan']));
    expect(keys(['quality'])).not.toContain('endroit_plan');
  });

  it('les commandes que l’accord sort du commandé sont annoncées, avec leur montant', () => {
    const before = BUILTIN_METHODS.find((d) => d.key === 'builtin.phases' && d.version === '1.15.0')!;
    const after = addSpace(before, before.key, space('payments')).definition!;
    const orders = [item('commande', 'en_preparation', { montant: 10000 }), item('commande', 'en_cours', { montant: 5 }), item('commande', 'annulee', { montant: 7 })];
    expect(ordersNoLongerCounted(before, after, orders)).toMatch(/^1 commande pas encore passée ne comptera plus dans le commandé \(10\s000,00/);
    expect(ordersNoLongerCounted(after, after, orders)).toBeNull();
  });
});

describe('D-812 : « Temps et charge »', () => {
  it('donne une durée de travail au premier type d’action, et reprend le champ de charge déjà là', () => {
    const blank = latestOfEach().find((d) => d.key === 'builtin.blank')!;
    expect(addSpace(blank, blank.key, space('workload')).refusal).toContain('type d’action');
    const { workload: _, ...finance } = (simple.modules?.finance ?? {}) as Record<string, unknown>;
    const bare: MethodDefinition = { ...simple, modules: { ...simple.modules, finance } as MethodDefinition['modules'] };
    const r = addSpace(bare, bare.key, space('workload'));
    const { typeKey, loadField } = (r.definition!.modules!.finance as unknown as { workload: { types: { typeKey: string; loadField: string }[] } }).workload.types[0]!;
    const fields = r.definition!.objectTypes.find((t) => t.key === typeKey)!.fields;
    expect(fields.filter((f) => f.key === loadField)).toHaveLength(1);
    expect(fields.find((f) => f.key === loadField)!.type).toBe('number');
    // Un champ de même clé compté en heures, ou calculé, reste à la méthode : la charge en jours a le sien.
    const hours: MethodDefinition = { ...bare, objectTypes: bare.objectTypes.map((t) => (t.key === typeKey ? { ...t, fields: [...t.fields.filter((f) => f.key !== 'charge'), { key: 'charge', label: 'Charge (h)', type: 'number' as const, unit: 'h' }] } : t)) };
    const h = addSpace(hours, hours.key, space('workload')).definition!;
    expect((h.modules!.finance as unknown as { workload: { types: { loadField: string }[] } }).workload.types[0]!.loadField).not.toBe('charge');
    // Le reste du budget n'a pas bougé.
    expect(r.definition!.modules!.finance).toMatchObject(finance);
  });
});
