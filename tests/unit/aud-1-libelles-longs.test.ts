/**
 * AUD-1 : un nom de document attendu, de réunion attendue, de catégorie ou de règle de la méthode plus long que ce que le contrat
 * accepte (120 signes) ne doit jamais sortir des fonctions d’édition : sinon l’enregistrement du brouillon est refusé par le contrat
 * (« Too big »), et l’assistant échoue au dernier geste. Les fonctions d’édition rognaient à 200 signes.
 */
import { describe, expect, it } from 'vitest';
import { readDraft } from '../../src/core/domain/method-reader';
import { addCategory, addDeliverable, renameCategory, updateDeliverable } from '../../src/core/studio/deliverable-editing';
import { addMeeting, updateMeeting } from '../../src/core/studio/meeting-editing';
import { addRule, duplicateRule } from '../../src/core/studio/rule-editing';
import { buildWizardDefinition, emptyWizardAnswers, validateWizard } from '../../src/core/studio/wizard-model';
import type { MethodDefinition } from '../../src/core/contracts/method';

const long = (n: number) => 'é'.repeat(n);
const ok = <T extends object>(r: T | { refused: string }): T => {
  if ('refused' in r) throw new Error(r.refused);
  return r;
};

function base(): MethodDefinition {
  const a = emptyWizardAnswers();
  a.name = 'Essai';
  a.stepsText = 'Cadrage';
  a.documents = [{ label: 'Charte', step: 0, required: true }];
  a.meetings = [{ label: 'Lancement', step: 0, required: true }];
  a.levelsText = 'Faible\nForte';
  expect(validateWizard(a)).toEqual([]);
  return buildWizardDefinition(a);
}
const lisible = (def: MethodDefinition) => {
  const r = readDraft(JSON.parse(JSON.stringify(def)));
  return r.ok ? [] : r.issues.map((i) => `${i.path} : ${i.message}`);
};

describe('AUD-1 : libellés plus longs que le contrat', () => {
  it('un document attendu nommé de 150 signes reste lisible par le contrat', () => {
    const d = base();
    const id = d.deliverables![0]!.id;
    expect(lisible(ok(updateDeliverable(d, id, { label: long(150) })).def)).toEqual([]);
  });
  it('une réunion attendue nommée de 150 signes reste lisible par le contrat', () => {
    const d = base();
    const id = d.expectedMeetings![0]!.id;
    expect(lisible(ok(updateMeeting(d, id, { label: long(150) })).def)).toEqual([]);
  });
  it('une catégorie de 150 signes, ajoutée ou renommée, reste lisible par le contrat', () => {
    const d = base();
    const added = ok(addCategory(d, long(150)));
    expect(lisible(added.def)).toEqual([]);
    expect(lisible(renameCategory(ok(addCategory(d, 'Courte')).def, added.categoryId, long(150)))).toEqual([]);
  });
  it('une règle de la méthode de 150 signes, ou copiée depuis une règle de 120 signes, reste lisible par le contrat', () => {
    const d = base();
    const r = ok(addRule(d, long(150)));
    expect(lisible(r.def)).toEqual([]);
    const r120 = ok(addRule(d, long(120)));
    expect(lisible(ok(duplicateRule(r120.def, r120.ruleId)).def)).toEqual([]);
  });
  it('un nom de document attendu de 120 signes avec le modèle de règle « Décision d’un point » ne fait pas échouer l’assistant', () => {
    const a = emptyWizardAnswers();
    a.name = 'Essai';
    a.stepsText = 'Cadrage';
    a.validations = { 0: long(120) };
    a.documents = [{ label: 'Charte', step: 0, required: true }];
    a.rules = [{ template: 'point', target: 'deliverable:0', effect: 'make_optional' }];
    expect(validateWizard(a)).toEqual([]);
    expect(lisible(buildWizardDefinition(a))).toEqual([]);
  });
});
