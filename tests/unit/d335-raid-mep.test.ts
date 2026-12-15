/**
 * Audit EP-10 (D-335) — US-035 (hypothèses et dépendances du RAID) et US-037 (mise en production, liste de bascule) : règles pures.
 */
import { describe, expect, it } from 'vitest';
import type { DependencyEdge, DependencyEnd } from '../../src/core/contracts/api/portfolio';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { checklistTemplateOf, missingTemplateLists, validateChecklistsBlock } from '../../src/core/domain/checklist-templates';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { computeRaidDependencies, isBlockingDependency, resolveRaidConfig, validateRaidBlock } from '../../src/core/raid';
import { assumptionCanBecomeRisk, riskFromAssumptionDraft } from '../../src/core/raid/treatments';
import { withAssumptionExample } from '../../src/core/raid/recommended';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { countedFromLine, itemPaidOverrun } from '../../src/core/finance/budget-outlook';

const item = (over: Partial<Item>): Item => ({ id: 'i1', projectId: 'p1', typeKey: 'hypothese', ref: 'HYP-1', title: 'Le réseau suffit', state: 'a_verifier', fields: {}, rev: 1, createdAt: '', updatedAt: '', deletedAt: null, ...over }) as Item;

describe('D-335 — méthodes fournies', () => {
  for (const def of [simpleMethod, phasesMethod]) {
    it(`${def.key}@${def.version} : RAID complet et liste de bascule valides`, () => {
      const state = resolveRaidConfig(def);
      expect(state.issues).toEqual([]);
      expect(state.config?.assumptions).toEqual([{ typeKey: 'hypothese', invalidState: 'invalidee' }]);
      expect(state.config?.problems).toEqual([{ typeKey: 'probleme' }]);
      expect(validateChecklistsBlock(def.modules?.checklists, def)).toEqual([]);
      const t = checklistTemplateOf(def, 'mise_en_production');
      expect(t?.lists.map((l) => l.title)).toEqual(['Avant la bascule', 'Bascule', 'Après la bascule']);
      expect(def.objectTypes.find((x) => x.key === 'mise_en_production')?.traits).toEqual(['milestone']);
      expect(checklistTemplateOf(def, 'action')).toBeNull();
    });
  }
});

describe('D-335 — hypothèses du RAID', () => {
  it('« Transformer en risque » : seulement dans le statut d’invalidation réglé', () => {
    const state = resolveRaidConfig(simpleMethod);
    expect(assumptionCanBecomeRisk(state, { typeKey: 'hypothese', state: 'a_verifier' })).toBe(false);
    expect(assumptionCanBecomeRisk(state, { typeKey: 'hypothese', state: 'invalidee' })).toBe(true);
    expect(assumptionCanBecomeRisk(state, { typeKey: 'action', state: 'invalidee' })).toBe(false);
  });
  it('sans statut d’invalidation réglé : toujours proposé', () => {
    const def = structuredClone(simpleMethod) as MethodDefinition;
    (def.modules!.raid as { assumptions: { typeKey: string; invalidState?: string }[] }).assumptions = [{ typeKey: 'hypothese' }];
    expect(assumptionCanBecomeRisk(resolveRaidConfig(def), { typeKey: 'hypothese', state: 'a_verifier' })).toBe(true);
  });
  it('le risque proposé reprend le titre et cite l’hypothèse d’origine', () => {
    const d = riskFromAssumptionDraft(simpleMethod, item({ fields: { description: 'Débit mesuré en 2025.' } }), 'risque');
    expect(d.title).toBe('Le réseau suffit');
    expect(Object.values(d.fields).join(' ')).toContain('Hypothèse invalidée : HYP-1 « Le réseau suffit ».');
    expect(Object.values(d.fields).join(' ')).toContain('Débit mesuré en 2025.');
  });
  it('réglages refusés : type inconnu, type de risque, statut inconnu, doublon', () => {
    const msg = (block: unknown) => validateRaidBlock(block, simpleMethod).map((i) => i.message).join(' | ');
    expect(msg({ assumptions: [{ typeKey: 'inconnu' }] })).toMatch(/inconnu/);
    expect(msg({ assumptions: [{ typeKey: 'risque' }] })).toMatch(/Risque/);
    expect(msg({ assumptions: [{ typeKey: 'hypothese', invalidState: 'nulle_part' }] })).toMatch(/Statut « nulle_part » inconnu/);
    expect(msg({ assumptions: [{ typeKey: 'hypothese' }, { typeKey: 'hypothese' }] })).not.toBe('');
  });
  it('l’exemple ajoute un type d’hypothèse valide à une méthode qui n’en a pas', () => {
    const r = withAssumptionExample(structuredClone(simpleMethod_sansHypothese()));
    expect(r.refusal).toBeNull();
    expect(resolveRaidConfig(r.definition!).issues).toEqual([]);
    expect(resolveRaidConfig(r.definition!).config?.assumptions?.[0]?.invalidState).toBe('invalidee');
    // Seconde demande : refus écrit, rien n'est remplacé.
    expect(withAssumptionExample(r.definition!).refusal).not.toBeNull();
  });
});

function simpleMethod_sansHypothese(): MethodDefinition {
  const def = structuredClone(simpleMethod) as MethodDefinition;
  def.objectTypes = def.objectTypes.filter((t) => t.key !== 'hypothese');
  def.workflows = def.workflows.filter((w) => w.key !== 'hypothese');
  delete (def.modules!.raid as { assumptions?: unknown }).assumptions;
  return def;
}

const end = (over: Partial<DependencyEnd>): DependencyEnd => ({
  itemId: 'x', ref: 'A-1', title: 'T', deleted: false, typeLabel: 'Action', stateLabel: null, category: 'todo', start: null, due: null,
  projectId: 'p1', projectName: 'P1', projectStatus: 'active', ...over,
}) as DependencyEnd;
const edge = (id: string, down: Partial<DependencyEnd>, up: Partial<DependencyEnd>): DependencyEdge => ({
  linkId: id, linkProjectId: down.projectId ?? 'p1', downstream: end(down), upstream: end(up), crossProject: (down.projectId ?? 'p1') !== (up.projectId ?? 'p1'),
  conflicts: [], createdAt: '', createdBy: '',
});

describe('D-335 — dépendances du RAID', () => {
  it('bloquante : l’élément qui attend est ouvert et l’attendu n’est pas terminé', () => {
    expect(isBlockingDependency(edge('l', {}, { category: 'active' }))).toBe(true);
    expect(isBlockingDependency(edge('l', {}, { category: 'done' }))).toBe(false);
    expect(isBlockingDependency(edge('l', {}, { category: 'done', deleted: true }))).toBe(true);
    expect(isBlockingDependency(edge('l', {}, { category: 'cancelled' }))).toBe(true);
    expect(isBlockingDependency(edge('l', { category: 'done' }, { category: 'todo' }))).toBe(false);
  });
  it('ouverts : les bloquantes seulement, d’abord par échéance de l’attendu ; tous : avec les autres ; autres projets écartés', () => {
    const edges = [
      edge('a', { ref: 'A-1' }, { ref: 'B-1', category: 'done' }),
      edge('b', { ref: 'A-2' }, { ref: 'B-2', due: '2027-02-01' }),
      edge('c', { ref: 'A-3' }, { ref: 'C-1', due: '2027-01-15', projectId: 'p2' }),
      edge('d', { ref: 'Z-1', projectId: 'p2' }, { ref: 'A-9' }),
      edge('e', { ref: 'Y-1', projectId: 'p3' }, { ref: 'Y-2', projectId: 'p3' }),
    ];
    const open = computeRaidDependencies(edges, 'p1', 'open');
    expect(open.rows.map((r) => r.linkId)).toEqual(['c', 'b', 'd']);
    expect([open.total, open.blocking]).toEqual([4, 3]);
    expect(open.rows.find((r) => r.linkId === 'd')?.inbound).toBe(false);
    expect(open.rows.find((r) => r.linkId === 'c')?.crossProject).toBe(true);
    expect(computeRaidDependencies(edges, 'p1', 'all').rows.map((r) => r.linkId)).toEqual(['c', 'b', 'd', 'a']);
  });
});

describe('D-335 — modèle de listes à cocher', () => {
  it('listes manquantes comparées par titre, sans casse ni blancs', () => {
    const t = checklistTemplateOf(simpleMethod, 'mise_en_production')!;
    expect(missingTemplateLists(t, [' avant la BASCULE ']).map((l) => l.title)).toEqual(['Bascule', 'Après la bascule']);
    expect(missingTemplateLists(t, t.lists.map((l) => l.title))).toEqual([]);
  });
  it('réglages refusés : type inconnu, modèle en double, titres en double, trop de cases', () => {
    const msg = (block: unknown) => validateChecklistsBlock(block, simpleMethod).map((i) => i.message).join(' | ');
    expect(msg({ templates: [{ typeKey: 'inconnu', lists: [{ title: 'L', entries: ['a'] }] }] })).toMatch(/inconnu/);
    expect(msg({ templates: [{ typeKey: 'action', lists: [{ title: 'L', entries: ['a'] }] }, { typeKey: 'action', lists: [{ title: 'M', entries: ['a'] }] }] })).toMatch(/deux fois/);
    expect(msg({ templates: [{ typeKey: 'action', lists: [{ title: 'L', entries: ['a'] }, { title: ' l ', entries: ['b'] }] }] })).toMatch(/portent le titre/);
    const big = Array.from({ length: 20 }, (_, i) => ({ title: `L${i}`, entries: Array.from({ length: 11 }, (_, j) => `c${j}`) }));
    expect(msg({ templates: [{ typeKey: 'action', lists: big }] })).toMatch(/220 cases/);
    expect(msg({ templates: [{ typeKey: 'action', lists: [{ title: 'L', entries: ['a'] }], extra: 1 }] })).not.toBe('');
  });
});

describe('D-335 — dépassement du payé traité d’après les montants comptés (relecture)', () => {
  it('la boîte de dialogue voit le dépassement que la ligne montre quand les pièces liées font foi', () => {
    const def = withRecommendedFinance(structuredClone(simpleMethod) as MethodDefinition);
    const cfgs = resolveFinanceConfig(def).config!.budget!.types;
    const item = { typeKey: cfgs[0]!.typeKey, fields: { montant_prevu: 5000, montant_engage: 0, montant_realise: 0 } };
    expect(itemPaidOverrun(def, cfgs, item)).toBeNull();
    const counted = countedFromLine({ linked: { committed: 1000, actual: 1500, paid: 1500, counted: { committed: true, paid: true }, sources: [] } });
    expect(counted).toEqual({ committed: 1000, actual: 1500 });
    expect(itemPaidOverrun(def, cfgs, item, counted)?.computed).toBe(500);
    // Pièces non comptées (payé non connu) : la saisie reste la source.
    expect(countedFromLine({ linked: { committed: 1000, actual: 1500, paid: 0, counted: { committed: true, paid: false }, sources: [] } })).toEqual({ committed: 1000 });
  });
});
