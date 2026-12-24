/**
 * Données jointes par une classe du réglage « Données envoyées à l'IA » : chacune correspond à une mention montrée à la
 * personne, et chaque mention à une donnée réellement jointe. Relu sur toutes les méthodes fournies et sur une méthode qui
 * désigne tous les champs que les blocs budget et risques savent désigner.
 */
import { describe, expect, it } from 'vitest';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { phasesMethod_1_14_0 } from '../../src/core/methods/builtin/phases-1.14.0';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { AMOUNT_PARTS, dataClass, DATA_CLASSES, DATA_SETTINGS_NEVER, DATA_SETTINGS_SCOPE } from '../../src/core/providers/data-classes';
import { classValuesOf, declaredValuesOf } from '../../src/backend/modules/providers/contexts/classes';

const number = (key: string, label: string): FieldDef => ({ key, label, type: 'number' });

/** Méthode à étapes, complétée des deux seules clés de budget que cette méthode ne désigne pas (dépassement, répartition). */
function everyAmount(): MethodDefinition {
  const def = structuredClone(phasesMethod_1_14_0) as MethodDefinition;
  const type = def.objectTypes.find((t) => t.key === 'ligne_budgetaire')!;
  type.fields = [...type.fields, number('cout_depassement', 'Surcoût'), { key: 'repartition', label: 'Répartition', type: 'text' }];
  const budget = (def.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget;
  Object.assign(budget.types[0]!, { overrunCostField: 'cout_depassement', plannedSplitField: 'repartition' });
  return def;
}

/** Un nombre reconnaissable dans chaque champ de nombre, un texte dans chaque texte, un nom dans chaque champ « personne ». */
function filled(def: MethodDefinition, typeKey: string): Record<string, unknown> {
  const type = def.objectTypes.find((t) => t.key === typeKey)!;
  const out: Record<string, unknown> = {};
  type.fields.forEach((f, i) => {
    if (f.type === 'number') out[f.key] = 1000 + i;
    else if (f.type === 'person') out[f.key] = `Nom ${i}`;
    else if (f.type === 'people') out[f.key] = [`Nom ${i}`, `Autre ${i}`];
    else if (f.type === 'date') out[f.key] = '2026-03-01';
    else if (f.type === 'text' || f.type === 'longtext') out[f.key] = `Texte ${i}`;
  });
  if ('repartition' in out) out.repartition = '2026 : 7001';
  return out;
}

const METHODS: MethodDefinition[] = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((m) => m.definition), everyAmount()];

describe('chaque donnée jointe est annoncée', () => {
  it('toutes les méthodes : toute valeur jointe porte une mention, et la mention est dans le texte montré', () => {
    const seen = new Set<string>();
    for (const def of METHODS) {
      for (const type of def.objectTypes) {
        const fields = filled(def, type.key);
        const joined = classValuesOf(def, type.key, fields as never);
        const declared = declaredValuesOf(def, type.key, fields as never);
        // Rien ne part sans passer par la table des mentions.
        expect(declared.map(({ key, label, value }) => ({ key, label, value })), `${def.key} · ${type.key}`).toEqual(joined);
        for (const v of declared) {
          expect(v.said.trim().length, `${type.key} · ${v.label}`).toBeGreaterThan(2);
          expect(dataClass(v.key).description, `${def.key} · ${type.key} · ${v.label}`).toContain(v.said);
          expect(dataClass(v.key).sent).toContain(v.said);
          seen.add(`${v.key} · ${v.said}`);
        }
      }
    }
    // Et chaque mention d'un montant d'élément dit une donnée réellement jointe.
    for (const part of [AMOUNT_PARTS.budget, AMOUNT_PARTS.transfer, AMOUNT_PARTS.risk]) for (const said of Object.values(part)) expect(seen).toContain(`project.amounts · ${said}`);
  });

  it('montants : les mots attendus pour chaque champ, aucun champ de nombre hors de cette liste', () => {
    const def = everyAmount();
    const expected: Record<string, Record<string, string>> = {
      ligne_budgetaire: {
        montant_prevu: 'prévu', montant_engage: 'commandé', montant_realise: 'payé', montant_devis: 'devis', cout_final_estime: 'coût final estimé',
        prix_unitaire: 'prix unitaire', cout_depassement: 'coût du dépassement', repartition: 'prévu par année',
      },
      virement: { montant: 'montant' },
      risque: { cout_si_arrive: 'coût ou gain s’il arrive', cout_apres: 'coût ou gain après traitement', cout_traitement: 'coût du traitement' },
    };
    const shown = dataClass('project.amounts').description;
    for (const type of def.objectTypes) {
      const fields = filled(def, type.key);
      const amounts = classValuesOf(def, type.key, fields as never).filter((v) => v.key === 'project.amounts');
      const words = expected[type.key] ?? {};
      const values = Object.keys(words).map((k) => (k === 'repartition' ? '7001 €' : `${fields[k]} €`));
      expect(amounts.map((v) => v.value).sort(), type.key).toEqual(values.sort());
      for (const w of Object.values(words)) expect(shown, `${type.key} · ${w}`).toContain(w);
    }
    expect(shown).toContain('ligne');
    expect(shown).toContain('virement');
    expect(shown).toContain('risque');
  });

  it('la phrase « n’envoie jamais » ne contredit pas la liste des montants', () => {
    expect(DATA_SETTINGS_NEVER).not.toContain('tout nombre qui n’est pas un montant de ligne budgétaire');
    expect(DATA_SETTINGS_NEVER).toContain('cité à « Montants »');
    expect(DATA_CLASSES.map((c) => c.description).join(' ')).not.toContain('aucun autre nombre');
  });

  it('« Tous les projets » : les extraits et les totaux sont dits ; « Remplir un champ » est nommé', () => {
    expect(dataClass('project.long-text').description).toContain('notes d’une réunion');
    expect(dataClass('project.long-text').description).toContain('120 caractères');
    expect(dataClass('project.amounts').description).toContain('totaux de chaque projet');
    expect(DATA_SETTINGS_SCOPE).toContain('« Remplir un champ » envoie la valeur actuelle du champ');
  });

  it('les nombres du texte s’écrivent en français', () => {
    expect(dataClass('project.long-text').description).toContain('1\u00A0500 caractères');
  });
});
