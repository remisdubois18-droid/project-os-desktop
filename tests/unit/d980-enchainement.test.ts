/** D-980 : jour d'une échéance, et automatismes qu'on croirait enchaînés. */
import { describe, expect, it } from 'vitest';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import { dueActsOn, seemsToWake } from '../../src/core/domain/flows';

const T = '2026-06-15';
describe('jour où une échéance ferait agir', () => {
  it.each([
    [-3, '2026-06-16', T, T], // déjà dans les trois jours : dès maintenant
    [-3, '2026-06-30', T, '2026-06-27'],
    [-3, '2026-06-14', T, null], // passée
    [0, T, T, T],
    [1, '2026-06-14', T, T],
    [1, '2026-06-13', T, null], // avant l'activation
    [1, '2026-06-13', '2026-06-10', T], // en attente depuis
  ])('%i jours, échéance %s, depuis %s', (days, due, since, on) => expect(dueActsOn(days, due, T, since)).toBe(on));
});

const spec = (s: Partial<FlowSpec>): FlowSpec => ({ typeKey: 'action', when: { kind: 'created' }, only: [], then: [{ kind: 'comment', text: 'x' }], ...s });
describe('on croirait qu’ils s’enchaînent', () => {
  const finit = spec({ then: [{ kind: 'state', to: 'terminee' }] });
  it('statut', () => {
    expect(seemsToWake(finit, spec({ when: { kind: 'state', to: 'terminee' } }))).toBe(true);
    expect(seemsToWake(finit, spec({ when: { kind: 'state', to: null } }))).toBe(true);
    expect(seemsToWake(finit, spec({ when: { kind: 'state', to: 'en_cours' } }))).toBe(false);
    expect(seemsToWake(finit, spec({ typeKey: 'risque', when: { kind: 'state', to: 'terminee' } }))).toBe(false);
  });
  it('champ, création, « sinon » ; jamais une échéance, qui sera suivie', () => {
    const date = spec({ only: [{ kind: 'late', is: true }], otherwise: [{ kind: 'date', field: 'echeance', days: 2 }] });
    expect(seemsToWake(date, spec({ when: { kind: 'field', field: 'echeance' } }))).toBe(true);
    expect(seemsToWake(date, spec({ when: { kind: 'due', days: 0 } }))).toBe(false);
    const cree = spec({ typeKey: 'risque', then: [{ kind: 'create', typeKey: 'action', title: 'Suite', days: null, samePerson: false, child: false }] });
    expect(seemsToWake(cree, spec({}))).toBe(true);
    expect(seemsToWake(cree, spec({ typeKey: 'risque' }))).toBe(false);
  });
});
