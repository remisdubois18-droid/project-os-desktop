/** BAO-10 étape 1 — exemple recommandé : ajouts sans remplacement, définition valide, aucun seuil, préavis calculé. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { evaluateExpression } from '../../src/core/domain/expressions';
import { validateMethodDefinition, validateMethodDraft } from '../../src/core/domain/method-validation';
import { withRecommendedFinance } from '../../src/core/finance';
// Base figée sans budget : la 1.12.0 en porte un, que l'exemple recommandé ne remplace pas (D-393).
import { blankMethod, simpleMethod_1_11_0 as simpleMethod } from '../../src/core/methods/builtin';
import { resolveProcurementConfig, withRecommendedProcurement } from '../../src/core/procurement';

const KEYS = ['fournisseur', 'marche', 'avenant', 'devis', 'commande', 'facture'];

describe('withRecommendedProcurement', () => {
  it('ajoute types, statuts et bloc ; la définition passe validateMethodDraft (avec et sans budget, méthode vierge)', () => {
    for (const base of [withRecommendedFinance({ ...simpleMethod, key: 'test.a', version: '1.0.0' }), { ...simpleMethod, key: 'test.b', version: '1.0.0' }, { ...blankMethod, key: 'test.c', version: '1.0.0' }]) {
      const d = withRecommendedProcurement(base);
      expect(validateMethodDraft(d).issues).toEqual([]);
      expect(validateMethodDefinition(d).issues).toEqual([]);
      expect(resolveProcurementConfig(d).issues).toEqual([]);
      for (const k of KEYS) expect(d.objectTypes.some((t) => t.key === k)).toBe(true);
      expect(d.workflows.map((w) => w.key)).toEqual(expect.arrayContaining(['cycle_marche', 'cycle_piece_achat']));
      expect(d.views.find((v) => v.key === 'registre_marches')).toMatchObject({ kind: 'list', typeKeys: ['marche'] });
    }
  });

  it('ne remplace aucune clé existante et ne touche pas l’original', () => {
    const base = withRecommendedFinance({ ...simpleMethod, key: 'test.a', version: '1.0.0' });
    const custom: MethodDefinition = structuredClone(base);
    custom.objectTypes.push({ key: 'fournisseur', label: 'Prestataire maison', pluralLabel: 'Prestataires', refPrefix: 'FO', traits: [], fields: [] });
    custom.workflows.push({ key: 'cycle_marche', label: 'Mon cycle', initial: 'a', states: [{ key: 'a', label: 'A', category: 'todo' }] });
    const before = structuredClone(custom);
    const d = withRecommendedProcurement(custom);
    expect(custom).toEqual(before);
    expect(d.objectTypes.find((t) => t.key === 'fournisseur')!.label).toBe('Prestataire maison');
    expect(d.workflows.find((w) => w.key === 'cycle_marche')!.label).toBe('Mon cycle');
    // Un bloc existant est conservé tel quel.
    const withBlock = structuredClone(base);
    withBlock.modules = { ...withBlock.modules, procurement: { contracts: [{ typeKey: 'x', initialAmountField: 'y' }] } };
    expect(withRecommendedProcurement(withBlock).modules!.procurement).toEqual({ contracts: [{ typeKey: 'x', initialAmountField: 'y' }] });
  });

  it('préfixe déjà pris : un préfixe libre est choisi', () => {
    const base: MethodDefinition = structuredClone({ ...blankMethod, key: 'test.c', version: '1.0.0' });
    base.objectTypes.push({ key: 'contrat_maison', label: 'Contrat maison', pluralLabel: 'Contrats maison', refPrefix: 'MC', traits: [], fields: [] });
    const d = withRecommendedProcurement(base);
    expect(d.objectTypes.find((t) => t.key === 'marche')!.refPrefix).toBe('MC2');
    expect(validateMethodDefinition(d).issues).toEqual([]);
  });

  it('n’ajoute jamais le bloc modules.finance ; sans budget, aucune ligne budgétaire', () => {
    const d = withRecommendedProcurement({ ...simpleMethod, key: 'test.b', version: '1.0.0' });
    expect(d.modules!.finance).toBeUndefined();
    expect(JSON.stringify(d.modules!.procurement)).not.toContain('budgetLineField');
    const withBudget = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.a', version: '1.0.0' }));
    const facture = withBudget.objectTypes.find((t) => t.key === 'facture')!;
    expect(facture.fields.find((f) => f.key === 'ligne_budgetaire')).toMatchObject({ type: 'reference', refType: 'ligne_budgetaire' });
  });

  it('aucun seuil, ratio ni horizon imposé ; procédures neutres', () => {
    const d = withRecommendedProcurement({ ...simpleMethod, key: 'test.b', version: '1.0.0' });
    const cfg = resolveProcurementConfig(d).config!;
    expect(cfg.thresholds).toEqual([]);
    expect(cfg.amendmentRatio).toBeUndefined();
    expect(cfg.warningRatio).toBeUndefined();
    expect(cfg.noticeHorizonDays).toBeUndefined();
    const proc = d.objectTypes.find((t) => t.key === 'marche')!.fields.find((f) => f.key === 'procedure')!;
    expect(proc.options!.map((o) => o.label)).toEqual(['Procédure 1', 'Procédure 2', 'Procédure 3']);
  });

  it('la date limite de préavis est un champ calculé (add_days) ; la date de fin est le rôle « échéance »', () => {
    const d = withRecommendedProcurement({ ...simpleMethod, key: 'test.b', version: '1.0.0' });
    const marche = d.objectTypes.find((t) => t.key === 'marche')!;
    expect(marche.roles!.due).toBe('date_fin');
    const f = marche.fields.find((x) => x.key === 'date_limite_preavis')!;
    expect(f.formula).toMatchObject({ op: 'add_days' });
    expect(evaluateExpression(f.formula!, { date_fin: '2026-12-31', preavis_jours: 30 }, 't')).toBe('2026-12-01');
    expect(evaluateExpression(f.formula!, { date_fin: '2026-12-31' }, 't')).toBeNull();
  });
  it('étape 4 : « Date de paiement » sur le seul type « Facture », désignée par le bloc ; méthode déjà équipée inchangée', () => {
    const d = withRecommendedProcurement(withRecommendedFinance({ ...simpleMethod, key: 'test.a', version: '1.0.0' }));
    for (const k of ['devis', 'commande', 'avenant', 'marche']) expect(d.objectTypes.find((t) => t.key === k)!.fields.some((f) => f.key === 'date_paiement')).toBe(false);
    expect(d.objectTypes.find((t) => t.key === 'facture')!.fields.find((f) => f.key === 'date_paiement')).toMatchObject({ label: 'Date de paiement', type: 'date' });
    const pieces = resolveProcurementConfig(d).config!.pieces!;
    expect(pieces.map((p) => [p.typeKey, p.paymentDateField])).toEqual([
      ['devis', undefined],
      ['commande', undefined],
      ['facture', 'date_paiement'],
    ]);
    // Une méthode qui a déjà appliqué l'exemple (bloc existant) n'est pas changée.
    const old = structuredClone(d);
    delete (old.modules!.procurement as { pieces: { paymentDateField?: string }[] }).pieces[2]!.paymentDateField;
    expect(withRecommendedProcurement(old)).toEqual(old);
  });
});
