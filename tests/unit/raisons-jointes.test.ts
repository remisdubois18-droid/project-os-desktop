/** Raisons d'un refus réunies en une phrase (assistant-17) : un seul point, à la fin ; jamais « . ; » ni deux points de suite. */
import { describe, expect, it } from 'vitest';
import type { Condition } from '../../src/core/contracts/method';
import { evaluateCondition } from '../../src/core/domain/conditions';
import { joinReasons } from '../../src/core/domain/text';

describe('raisons réunies', () => {
  it('le point de chaque raison ne reste qu’à la dernière ; points de suspension et raison seule gardés', () => {
    expect(joinReasons(['Le budget est vide.', 'Un accord manque.'])).toBe('Le budget est vide ; Un accord manque.');
    expect(joinReasons(['à compléter...', 'fin'])).toBe('à compléter... ; fin');
    expect(joinReasons(['Seule.'])).toBe('Seule.');
    expect(joinReasons([])).toBe('');
  });

  it('« une des conditions suivantes » : les raisons, finies par un point, se lisent en une phrase', () => {
    const any: Condition = { op: 'any', conditions: [{ op: 'filled', field: 'date' }, { op: 'filled', field: 'lieu', message: 'Le lieu est vide.' }] };
    const r = evaluateCondition(any, { title: 'A', state: null, fields: {} });
    expect(r.reasons).toEqual(['Une des conditions suivantes doit être remplie : Le champ « date » doit être renseigné ; Le lieu est vide.']);
  });
});
