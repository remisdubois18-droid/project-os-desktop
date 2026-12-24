/** D-596 : champs demandés à un changement de statut, mises à jour automatiques, dans la même décision. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { decideTransition, type TransitionInput } from '../../src/core/domain/item-decisions';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { isDirectTransition, transitionOptions } from '../../src/core/domain/workflow';
import { addTrialCard, moveTrialCard, newTrialProject } from '../../src/core/studio/trial';
import { walkStates } from '../../src/core/connectors/state-walk';
import { FLUX_INCIDENT, methodeIncident, TYPE_INCIDENT } from '../fixtures/champs-sous-condition';

const decide = (over: Partial<TransitionInput> = {}) =>
  decideTransition({ workflow: FLUX_INCIDENT, type: TYPE_INCIDENT, item: { title: 'Écran noir', state: 'ouvert', fields: { urgent: true } }, to: 'resolu', today: '2026-12-24', me: 'Camille Durand', ...over });

describe('passage proposé', () => {
  it('permis, avec ses champs à demander, même si la condition attend la réponse', () => {
    const [option] = transitionOptions(FLUX_INCIDENT, { title: 'x', state: 'ouvert', fields: {} }, TYPE_INCIDENT.fields, 'incident');
    expect(option).toMatchObject({ to: 'resolu', allowed: true, reasons: [], ask: [{ field: 'solution', required: true }, { field: 'cout', required: false }] });
    expect(isDirectTransition(option!)).toBe(false);
  });
});

describe('décision', () => {
  it('écrit les réponses et les mises à jour ensemble', () => {
    const d = decide({ fields: { solution: 'Écran remplacé', cout: 120 } });
    expect(d).toMatchObject({ allowed: true, values: { solution: 'Écran remplacé', cout: 120, cloture: '2026-12-24', clos_par: 'Camille Durand', urgent: false } });
  });
  it('refuse sans la réponse obligatoire, et refuse un champ non demandé', () => {
    expect(decide()).toMatchObject({ allowed: false });
    expect(decide({ fields: { solution: 'ok', contact: 'a@b.fr' } })).toMatchObject({ allowed: false, message: 'Le champ « Contact » n’est pas demandé pour ce changement de statut.' });
  });
  it('« seulement s’il est vide » respecte la valeur déjà là ; « est vidé » la retire', () => {
    const item = { title: 'x', state: 'ouvert', fields: { solution: 'ok', cloture: '2026-01-02' } };
    expect(decide({ item })).toMatchObject({ allowed: true, values: { cloture: '2026-01-02' } });
    const back = decide({ item: { ...item, state: 'resolu' }, to: 'ouvert' });
    expect(back.allowed && back.values).toEqual({ solution: 'ok' });
  });
  it('sans jour ni personne connus, refuse au lieu d’écrire n’importe quoi', () => {
    expect(decide({ fields: { solution: 'ok' }, today: undefined })).toMatchObject({ allowed: false });
  });
  it('une exception justifiée ne dispense pas d’un champ demandé', () => {
    const workflow = { ...FLUX_INCIDENT, transitions: FLUX_INCIDENT.transitions!.map((t) => ({ ...t, derogable: true })) };
    expect(decide({ workflow, derogation: { reason: 'Urgence' } })).toMatchObject({ allowed: false, derogable: false });
  });
  it('champ exigé par le statut d’arrivée : demandé, sauf s’il manquait déjà', () => {
    const type = { ...TYPE_INCIDENT, fields: TYPE_INCIDENT.fields.map((f) => (f.key === 'contact' ? { ...f, requiredWhen: { op: 'eq' as const, field: 'state', value: 'resolu' } } : f)) };
    const options = transitionOptions(FLUX_INCIDENT, { title: 'x', state: 'ouvert', fields: { solution: 'ok' } }, type.fields, 'incident');
    expect(options[0]!.ask).toContainEqual({ field: 'contact', required: true });
    expect(decide({ type, fields: { solution: 'ok' } })).toMatchObject({ allowed: false, message: 'Le champ « Contact » est demandé pour ce changement de statut.' });
    const always = { ...type, fields: type.fields.map((f) => (f.key === 'contact' ? { ...f, requiredWhen: undefined, required: true } : f)) } as typeof type;
    expect(decide({ type: always, fields: { solution: 'ok' } })).toMatchObject({ allowed: true });
  });
});

describe('mêmes règles dans l’essai et dans l’import', () => {
  it('essai de la méthode', () => {
    const added = addTrialCard(newTrialProject(methodeIncident()), { typeKey: 'incident', title: 'Panne', fields: {} });
    if (!added.ok) throw new Error('carte refusée');
    const id = added.project.cards[0]!.id;
    expect(moveTrialCard(added.project, id, 'resolu')).toMatchObject({ ok: false });
    expect(moveTrialCard(added.project, id, 'resolu', { fields: { solution: 'Changé' }, today: '2026-12-24' })).toMatchObject({ ok: true, card: { state: 'resolu', fields: { solution: 'Changé', cloture: '2026-12-24' } } });
  });
  it('import d’un tableau', () => {
    const base = { workflow: FLUX_INCIDENT, type: TYPE_INCIDENT, title: 'x', from: 'ouvert', path: ['resolu'], linked: () => null, today: '2026-12-24' };
    expect(walkStates({ ...base, fields: {} }).errors[0]).toContain('Passage de « Ouvert » à « Résolu » impossible');
    expect(walkStates({ ...base, fields: { solution: 'ok' } })).toMatchObject({ errors: [], fields: { cloture: '2026-12-24', clos_par: 'Import' } });
  });
});

describe('validation de la méthode', () => {
  it.each<[string, (d: MethodDefinition) => void, string]>([
    ['champ cité deux fois', (d) => void d.workflows[0]!.transitions![0]!.set!.push({ field: 'cout', to: 'clear' }), 'cite deux fois le champ cout'],
    ['champ inconnu', (d) => void d.workflows[0]!.transitions![0]!.ask!.push({ field: 'rien' }), 'champ inconnu : rien'],
    ['date du jour dans un texte', (d) => void d.workflows[0]!.transitions![0]!.set!.push({ field: 'contact', to: 'today' }), 'demande un champ date'],
    ['valeur manquante', (d) => void d.workflows[0]!.transitions![0]!.set!.push({ field: 'contact', to: 'value' }), 'manque ou ne sert pas'],
    ['valeur refusée par le champ', (d) => void d.workflows[0]!.transitions![0]!.set!.push({ field: 'avis', to: 'value', value: 9 }), 'valeur invalide'],
  ])('refuse : %s', (_nom, change, attendu) => {
    const d = methodeIncident();
    change(d);
    expect(validateMethodDefinition(d).issues.map((i) => i.message).join('\n')).toContain(attendu);
  });
});
