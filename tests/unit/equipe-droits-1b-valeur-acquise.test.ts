/**
 * EQUIPE-DROITS, étape 1b, relance 1, point 3 (1b-D1 ; décision 2 de la coordination, D-274) : `wholeProjectReadable` — « le compte lit
 * chaque élément du projet » — exige une décision entière sur « Lister les objets » **et** sur « Lire un objet ». Fonction pure du noyau,
 * lue dans l'aperçu des droits (`access.myPermissions`) ; c'est aussi l'aide commune des écrans (décision (f)).
 */
import { describe, expect, it } from 'vitest';
import { wholeProjectReadable } from '../../src/core/finance';

const mine = (list: string | null, get: string | null, account: unknown = { id: 'a' }) => ({
  account,
  capabilities: [...(list === null ? [] : [{ method: 'items.list', decision: list }]), ...(get === null ? [] : [{ method: 'items.get', decision: get }])],
});

describe('relance 1 de 1b, point 3 — `wholeProjectReadable`', () => {
  it('espace individuel (aucun compte) : oui, sans regarder les décisions', () => {
    expect(wholeProjectReadable(mine(null, null, null))).toBe(true);
  });

  it.each([
    ['always', 'always'],
    ['granted', 'granted'],
    ['always', 'granted'],
    ['granted', 'always'],
  ])('liste %s et lecture %s : oui', (list, get) => {
    expect(wholeProjectReadable(mine(list, get))).toBe(true);
  });

  it.each([
    ['granted', 'partial'],
    ['always', 'partial'],
    ['granted', 'denied'],
    ['granted', null],
    ['partial', 'granted'],
    ['denied', 'granted'],
    [null, 'granted'],
    [null, null],
  ])('liste %s et lecture %s : non (Wil liste tout sans tout lire)', (list, get) => {
    expect(wholeProjectReadable(mine(list, get))).toBe(false);
  });
});
