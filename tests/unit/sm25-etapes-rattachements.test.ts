/** SM-25 relance 1 (Y4) : les validations, documents, réunions et règles restent rattachés à LEUR étape quand la page 2 change. */
import { describe, expect, it } from 'vitest';
import { buildWizardDefinition, emptyWizardAnswers, validateWizard, type WizardAnswers } from '../../src/core/studio/wizard-model';
import { removeItem, setStepsText } from '../../src/renderer/features/studio/wizard-flow';

const full = (): WizardAnswers => ({
  ...emptyWizardAnswers(),
  name: 'M',
  stepsText: 'A\nB\nC',
  validations: { 0: 'Valider A', 1: 'Valider B', 2: 'Valider C' },
  documents: [{ label: 'DocA', step: 0, required: true }, { label: 'DocB', step: 1, required: true }, { label: 'DocC', step: 2, required: false }],
  meetings: [{ label: 'RB', step: 1, required: true }, { label: 'RFin', step: null, required: false }],
  levelsText: 'Bas\nHaut',
  rules: [{ template: 'criticite', target: 'deliverable:2', effect: 'require' }, { template: 'point', target: 'meeting:0', effect: 'require' }],
});
const where = (a: WizardAnswers) => {
  const def = buildWizardDefinition(a);
  return {
    points: def.phases.flatMap((p) => (p.points ?? []).map((x) => `${p.label}:${x.label}`)),
    docs: (def.deliverables ?? []).map((d) => `${d.label}@${def.phases.find((p) => p.key === d.phase)?.label ?? 'fin'}`),
    meets: (def.expectedMeetings ?? []).map((m) => `${m.label}@${def.phases.find((p) => p.key === m.phase)?.label ?? 'fin'}`),
  };
};

describe('SM-25 relance 1 — page 2 : rattachements stables', () => {
  it('retrait au milieu : B part avec ses validation, document, réunion ; C garde les siens ; règles décalées ou à rechoisir', () => {
    const b = setStepsText(full(), 'A\nC');
    expect(validateWizard({ ...b, rules: [] })).toEqual([]);
    expect(b.validations).toEqual({ 0: 'Valider A', 1: 'Valider C' });
    expect(b.documents.map((d) => [d.label, d.step])).toEqual([['DocA', 0], ['DocC', 1]]);
    expect(b.meetings.map((m) => [m.label, m.step])).toEqual([['RFin', null]]);
    expect(b.rules[0]!.target).toBe('deliverable:1'); // DocC
    expect(b.rules[1]!.target).toBe(''); // la réunion visée est retirée : à rechoisir
    expect(b.stepNotice).toContain('« B »');
    expect(b.stepNotice).toContain('sa validation');
    expect(b.stepNotice).toContain('page 7');
    expect(where({ ...b, rules: [] })).toEqual({ points: ['A:Valider A', 'C:Valider C'], docs: ['DocA@A', 'DocC@C'], meets: ['RFin@fin'] });
  });
  it('retrait au début', () => {
    const b = setStepsText(full(), 'B\nC');
    expect(b.validations).toEqual({ 0: 'Valider B', 1: 'Valider C' });
    expect(b.documents.map((d) => [d.label, d.step])).toEqual([['DocB', 0], ['DocC', 1]]);
    expect(b.meetings.map((m) => [m.label, m.step])).toEqual([['RB', 0], ['RFin', null]]);
    expect(b.rules.map((r) => r.target)).toEqual(['deliverable:1', 'meeting:0']);
    expect(b.stepNotice).toContain('« A »');
  });
  it('retrait à la fin', () => {
    const b = setStepsText(full(), 'A\nB');
    expect(b.validations).toEqual({ 0: 'Valider A', 1: 'Valider B' });
    expect(b.documents.map((d) => d.label)).toEqual(['DocA', 'DocB']);
    expect(b.rules[0]!.target).toBe('');
    expect(b.rules[1]!.target).toBe('meeting:0');
    expect(b.stepNotice).toContain('« C »');
  });
  it('réordonnancement : tout suit son étape, rien n’est retiré, pas d’avis', () => {
    const b = setStepsText(full(), 'C\nA\nB');
    expect(b.validations).toEqual({ 0: 'Valider C', 1: 'Valider A', 2: 'Valider B' });
    expect(where({ ...b, rules: [] })).toEqual({
      points: ['C:Valider C', 'A:Valider A', 'B:Valider B'],
      docs: ['DocA@A', 'DocB@B', 'DocC@C'],
      meets: ['RB@B', 'RFin@fin'],
    });
    expect(b.stepNotice).toBe('');
    expect(b.rules.map((r) => r.target)).toEqual(['deliverable:2', 'meeting:0']);
  });
  it('ajout d’une ligne au milieu : le reste est décalé, la nouvelle étape n’a rien', () => {
    const b = setStepsText(full(), 'A\nNEUF\nB\nC');
    expect(b.validations).toEqual({ 0: 'Valider A', 2: 'Valider B', 3: 'Valider C' });
    expect(b.documents.map((d) => [d.label, d.step])).toEqual([['DocA', 0], ['DocB', 2], ['DocC', 3]]);
    expect(b.meetings[0]!.step).toBe(2);
    expect(b.stepNotice).toBe('');
    expect(validateWizard(b)).toEqual([]);
  });
  it('étape renommée : ses rattachements la suivent', () => {
    const b = setStepsText(full(), 'A\nBéta\nC');
    expect(b.validations[1]).toBe('Valider B');
    expect(b.documents[1]!.step).toBe(1);
    expect(b.stepNotice).toBe('');
  });
  it('retirer un document à la main : les règles qui visaient des documents sont à rechoisir (removeItem inchangé)', () => {
    const b = removeItem(full(), 'documents', 0);
    expect(b.rules.map((r) => r.target)).toEqual(['', 'meeting:0']);
  });
});
