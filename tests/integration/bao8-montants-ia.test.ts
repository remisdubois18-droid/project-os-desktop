/**
 * BAO-8 étape 4, sous-étape 4a (passage CH-176) — montants nouveaux d'une ligne vers l'IA. Le contexte envoyé est une
 * liste blanche (`classValuesOf`) : le montant du devis, le coût final estimé saisi et le coût du dépassement partent
 * **avec** la classe « montants » (comme les trois montants existants, et sont donc relevés par IA-ANON) ; la cause du
 * dépassement, champ `longtext`, part avec la classe « textes longs ». Un champ `number` hors du bloc budget ne part pas.
 * Relance 1 de 4a (D-271, m6) : les données de l'outil (cause, coût, « vu », somme gardée) ne partent JAMAIS (ce ne sont pas
 * des champs du type) ; l'ancien champ de cause (texte long) part avec « textes longs » ; un ancien champ de coût orphelin
 * encore `number` (type qui ne suit plus commandé et payé) part en « montants ». Les libellés de l'exemple sont ceux de D-271.
 */
import { describe, expect, it } from 'vitest';
import { BUDGET_LINE_TOOL_FIELDS } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { classValuesOf, type ClassValue } from '../../src/backend/modules/providers/contexts/classes';

function method(designate: boolean): MethodDefinition {
  const def = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.ia', version: '1.0.0' });
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  for (const f of [
    { key: 'devis', label: 'Montant du devis', type: 'number' as const },
    { key: 'cout_saisi', label: 'Coût final estimé saisi', type: 'number' as const },
    { key: 'cout_dep', label: 'Coût du dépassement', type: 'number' as const },
    { key: 'cause_dep', label: 'Cause du dépassement', type: 'longtext' as const },
  ]) {
    if (!t.fields.some((x) => x.key === f.key)) t.fields.push(f);
  }
  const cfg = {
    typeKey: 'ligne_budgetaire',
    plannedField: 'montant_prevu',
    committedField: 'montant_engage',
    actualField: 'montant_realise',
    ...(designate ? { quoteAmountField: 'devis', forecastField: 'cout_saisi', overrunCostField: 'cout_dep', overrunCauseField: 'cause_dep' } : {}),
  };
  def.modules = { ...def.modules, finance: { budget: { types: [cfg], currency: '€' } } };
  return def;
}

const fields = { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500, devis: 9000, cout_saisi: 9500, cout_dep: 450, cause_dep: 'Supplément de licences' };

describe('BAO-8 4a — classes des montants nouveaux (CH-176)', () => {
  it('désignés par la méthode : devis, coût final saisi et coût du dépassement classés « montants », cause classée « textes longs »', () => {
    const values = classValuesOf(method(true), 'ligne_budgetaire', fields);
    expect(values.filter((v) => v.key === 'project.amounts')).toEqual<ClassValue[]>([
      { key: 'project.amounts', label: 'Montant prévu', value: '10000 €' },
      { key: 'project.amounts', label: 'Montant commandé', value: '6000 €' },
      { key: 'project.amounts', label: 'Montant payé', value: '6500 €' },
      { key: 'project.amounts', label: 'Coût final estimé saisi', value: '9500 €' },
      { key: 'project.amounts', label: 'Montant du devis', value: '9000 €' },
      { key: 'project.amounts', label: 'Coût du dépassement', value: '450 €' },
    ]);
    expect(values.filter((v) => v.key === 'project.long-text').map((v) => [v.label, v.value])).toContainEqual(['Cause du dépassement', 'Supplément de licences']);
  });

  it('non désignés : les champs `number` hors du bloc budget ne partent dans aucune classe', () => {
    const values = classValuesOf(method(false), 'ligne_budgetaire', fields);
    expect(values.filter((v) => v.key === 'project.amounts').map((v) => v.label)).toEqual(['Montant prévu', 'Montant commandé', 'Montant payé']);
  });

  it('données de l’outil : jamais envoyées, quelle que soit la classe (cause, coût, « vu », somme gardée)', () => {
    const T = BUDGET_LINE_TOOL_FIELDS;
    const withTool = { ...fields, [T.cause]: 'Cause-outil-ZK42', [T.cost]: 87123, [T.seen]: true, [T.treated]: 76543 };
    const sent = JSON.stringify(classValuesOf(method(true), 'ligne_budgetaire', withTool));
    for (const secret of ['ZK42', '87123', '76543', ...Object.values(T)]) expect(sent, secret).not.toContain(secret);
    // L'ancien champ de cause, lui, part en « textes longs » (valeur de la ligne, sous son droit et selon les classes).
    expect(sent).toContain('Supplément de licences');
  });

  it('ancien champ de coût orphelin encore `number` (type qui ne suit plus le payé) : part en « montants »', () => {
    const def = method(true);
    const cfg = (def.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types[0]!;
    delete cfg.actualField;
    const values = classValuesOf(def, 'ligne_budgetaire', fields);
    expect(values.filter((v) => v.key === 'project.amounts').map((v) => v.label)).toContain('Coût du dépassement');
  });
});
