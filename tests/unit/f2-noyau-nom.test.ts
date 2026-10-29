/** F2 étape 1 — règle pure du nom de session du poste : confirmé, puis modifiable une seule fois (D-61 interprété). */
import { describe, expect, it } from 'vitest';
import { NAME_HISTORY_MAX, NAME_MAX, NAME_PHRASES, appendNameHistory, confirmLock, decideNameChange, nameStatusOf, type NameLock } from '../../src/core/domain/session-name';

const confirmed: NameLock = { confirmedAt: '2026-10-29T10:00:00.000Z', changesUsed: 0 };
const locked: NameLock = { confirmedAt: '2026-10-29T10:00:00.000Z', changesUsed: 1 };

describe('F2 — règle du nom de session', () => {
  it('non confirmé : libre, sans limite, rien de consommé (UC-02)', () => {
    for (const requested of ['Paul', 'Marie', 'Léa', 'Paul']) expect(decideNameChange({ lock: null, current: 'Paul', requested })).toEqual({ kind: 'free', name: requested });
  });
  it('confirmé : le même nom (après trim, casse comprise) ne fait rien', () => {
    expect(decideNameChange({ lock: confirmed, current: 'Paul', requested: 'Paul' })).toEqual({ kind: 'same' });
    expect(decideNameChange({ lock: confirmed, current: 'Paul', requested: '  Paul  ' })).toEqual({ kind: 'same' });
    expect(decideNameChange({ lock: locked, current: 'Paul', requested: 'Paul' })).toEqual({ kind: 'same' });
  });
  it('la casse compte : « paul » est un autre nom', () => {
    expect(decideNameChange({ lock: confirmed, current: 'Paul', requested: 'paul' })).toEqual({ kind: 'refuse', reason: 'name_confirmed' });
  });
  it('confirmé, autre nom sans avertissement montré : refusé, rien de consommé', () => {
    expect(decideNameChange({ lock: confirmed, current: 'Paul', requested: 'Pierre' })).toEqual({ kind: 'refuse', reason: 'name_confirmed' });
    expect(decideNameChange({ lock: confirmed, current: 'Paul', requested: 'Pierre', acknowledged: false })).toEqual({ kind: 'refuse', reason: 'name_confirmed' });
  });
  it('confirmé, autre nom avec avertissement montré : consomme l’unique modification', () => {
    expect(decideNameChange({ lock: confirmed, current: 'Paul', requested: ' Pierre ', acknowledged: true })).toEqual({ kind: 'consume', name: 'Pierre' });
  });
  it('verrouillé : tout autre nom refusé, avec ou sans avertissement', () => {
    expect(decideNameChange({ lock: locked, current: 'Pierre', requested: 'Paul', acknowledged: true })).toEqual({ kind: 'refuse', reason: 'name_locked' });
    expect(decideNameChange({ lock: locked, current: 'Pierre', requested: 'Paul' })).toEqual({ kind: 'refuse', reason: 'name_locked' });
  });
  it('nom vide, espaces seuls, 121 signes : invalide, dans tous les états', () => {
    for (const lock of [null, confirmed, locked]) {
      expect(decideNameChange({ lock, current: 'Paul', requested: '' }).kind).toBe('invalid');
      expect(decideNameChange({ lock, current: 'Paul', requested: '   \t ' }).kind).toBe('invalid');
      expect(decideNameChange({ lock, current: 'Paul', requested: 'x'.repeat(NAME_MAX + 1), acknowledged: true }).kind).toBe('invalid');
    }
    expect(decideNameChange({ lock: null, current: 'Paul', requested: 'x'.repeat(NAME_MAX) }).kind).toBe('free');
  });
  it('la confirmation n’a pas de saisie : elle garde la première date et ne consomme rien', () => {
    expect(confirmLock(null, '2026-10-29T10:00:00.000Z')).toEqual({ confirmedAt: '2026-10-29T10:00:00.000Z', changesUsed: 0 });
    expect(confirmLock(confirmed, '2027-01-01T00:00:00.000Z')).toEqual(confirmed);
    expect(confirmLock(locked, '2027-01-01T00:00:00.000Z')).toEqual(locked);
  });
});

describe('F2 — état du nom et historique', () => {
  it('état : non confirmé, confirmé (une modification restante), verrouillé', () => {
    expect(nameStatusOf('Paul', null, [])).toEqual({ name: 'Paul', confirmed: false, locked: false, changesLeft: 1, history: [] });
    expect(nameStatusOf('Paul', confirmed, [])).toMatchObject({ confirmed: true, locked: false, changesLeft: 1 });
    expect(nameStatusOf('Pierre', locked, [{ name: 'Paul', at: 'x' }])).toMatchObject({ confirmed: true, locked: true, changesLeft: 0, history: [{ name: 'Paul', at: 'x' }] });
  });
  it('historique borné à dix entrées, les plus récentes gardées', () => {
    let h: { name: string; at: string }[] = [];
    for (let i = 0; i < 15; i++) h = appendNameHistory(h, { name: `n${i}`, at: String(i) });
    expect(NAME_HISTORY_MAX).toBe(10);
    expect(h).toHaveLength(10);
    expect(h[0]!.name).toBe('n5');
    expect(h[9]!.name).toBe('n14');
  });
  it('phrases : vraies et sans jargon', () => {
    expect(NAME_PHRASES.name_confirmed).toBe('Pour changer votre nom, ouvrez la rubrique Partage de projets : vous ne pourrez le faire qu’une fois.');
    expect(NAME_PHRASES.name_locked).toBe('Votre nom a déjà été changé une fois : il ne peut plus l’être. Les actions déjà faites gardent leur nom dans l’historique.');
    for (const p of Object.values(NAME_PHRASES)) expect(p).not.toMatch(/paquet|empreinte|migration|identifiant|\btable\b|rejeu|\(s\)/i);
  });
});
