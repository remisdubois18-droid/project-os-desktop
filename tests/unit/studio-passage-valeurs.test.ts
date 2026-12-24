/** studio-10 : un champ qui change de type garde la valeur seulement si la conversion est exacte ; tout le reste est annoncé comme perdu. */
import { describe, expect, it } from 'vitest';
import type { FieldDef, FieldType } from '../../src/core/contracts/method';
import type { FieldValue } from '../../src/core/contracts/entities';
import { migrateFieldValues } from '../../src/core/domain/migration';

const OPTIONS = [{ key: 'panne', label: 'Panne' }, { key: 'usure', label: 'Usure normale' }, { key: 'choc', label: 'Choc, chute' }];
const champ = (type: FieldType, more: Partial<FieldDef> = {}): FieldDef => ({ key: 'x', label: 'Champ', type, ...(type === 'enum' || type === 'multienum' ? { options: OPTIONS } : {}), ...more });
/** Valeur après le changement de type ; `PERDUE` : annoncée comme perdue, telle quelle. */
const PERDUE = Symbol('perdue');
const passe = (from: FieldDef, to: FieldDef, value: FieldValue) => {
  const r = migrateFieldValues([from], [to], { x: value });
  if (r.dropped.length) expect([r.dropped, r.values]).toEqual([[{ field: 'x', value }], {}]);
  return r.dropped.length ? PERDUE : r.values['x'];
};
const cas = (from: FieldType, to: FieldType, value: FieldValue) => passe(champ(from), champ(to), value);

describe('conversions gardées', () => {
  it('un choix vers plusieurs choix, et retour s’il n’y a qu’une valeur', () => {
    expect(cas('enum', 'multienum', 'panne')).toEqual(['panne']);
    expect(passe(champ('enum'), champ('multienum', { options: OPTIONS.slice(1) }), 'panne')).toBe(PERDUE);
    expect(cas('multienum', 'enum', ['usure'])).toBe('usure');
    expect(cas('multienum', 'enum', ['usure', 'panne'])).toBe(PERDUE);
    expect(passe(champ('multienum'), champ('enum', { options: OPTIONS.slice(1) }), ['panne'])).toBe(PERDUE);
  });
  it.each(['text', 'longtext'] as const)('nombre, date, oui/non et choix vers « %s », dans une forme lisible', (to) => {
    expect(cas('number', to, 3)).toBe('3');
    expect(cas('number', to, -1234.5)).toBe('-1234,5');
    expect(cas('number', to, 0)).toBe('0');
    expect(cas('date', to, '2026-09-10')).toBe('10/09/2026');
    expect(cas('boolean', to, true)).toBe('Oui');
    expect(cas('boolean', to, false)).toBe('Non');
    expect(cas('enum', to, 'usure')).toBe('Usure normale');
    expect(cas('multienum', to, ['panne', 'usure'])).toBe('Panne, Usure normale');
    // Un libellé à virgule seul se relit ; parmi d'autres, il se lirait comme deux choix.
    expect(cas('multienum', to, ['choc'])).toBe('Choc, chute');
    expect(cas('multienum', to, ['panne', 'choc'])).toBe(PERDUE);
  });
  it('texte vers nombre : seulement une écriture exacte', () => {
    for (const [text, n] of [['12', 12], [' 12 ', 12], ['-0,5', -0.5], ['12.5', 12.5], ['12,50', 12.5], ['1 250,5', 1250.5], ['1 250', 1250], ['0', 0]] as const) expect([text, cas('text', 'number', text)]).toEqual([text, n]);
    // Zéro de tête, séparateur ambigu, chiffres de trop, unité ou mot : rien n'est deviné.
    for (const text of ['007', '+33', '1.234', '12.345.678', '12345678901234567890', '0,12345678901234567890', '12 €', '12 %', 'environ 12', '1 2', '12 à 15']) expect([text, cas('text', 'number', text)]).toEqual([text, PERDUE]);
    expect(passe(champ('text'), champ('number', { unit: 'h' }), '12,5 h')).toBe(12.5);
    expect(passe(champ('text'), champ('number', { max: 10 }), '12')).toBe(PERDUE);
  });
  it('texte vers date : JJ/MM/AAAA ou AAAA-MM-JJ, et une date qui existe', () => {
    expect(cas('text', 'date', '24/12/2026')).toBe('2026-12-24');
    expect(cas('text', 'date', '2026-12-24')).toBe('2026-12-24');
    for (const text of ['24/12/26', '31/02/2026', '12/24/2026', '24 décembre', '24/12/2026 14:00', '24/12/2026 ou après']) expect([text, cas('text', 'date', text)]).toEqual([text, PERDUE]);
  });
  it('texte vers choix : le libellé ou la clé d’une seule option', () => {
    expect(cas('text', 'enum', 'Usure normale')).toBe('usure');
    expect(cas('text', 'enum', 'usure')).toBe('usure');
    expect(cas('text', 'enum', 'Usure')).toBe(PERDUE);
    expect(cas('text', 'enum', 'usure normale')).toBe(PERDUE);
    expect(cas('text', 'multienum', 'Choc, chute')).toEqual(['choc']);
    expect(cas('text', 'multienum', 'Panne, Usure normale')).toEqual(['panne', 'usure']);
    expect(cas('text', 'multienum', 'Panne, Autre')).toBe(PERDUE);
    // Deux options possibles : on ne choisit pas à la place de la personne.
    expect(passe(champ('text'), champ('enum', { options: [{ key: 'a', label: 'b' }, { key: 'b', label: 'c' }] }), 'b')).toBe(PERDUE);
  });
  it('ce qui part en texte revient tel quel', () => {
    const aller: [FieldType, FieldValue][] = [['number', 1.234], ['number', 1e-7], ['number', 1e21], ['number', -0.05], ['date', '2026-02-01'], ['enum', 'choc'], ['multienum', ['panne', 'usure']], ['multienum', ['choc']], ['people', ['Alex Durand', 'Sam Petit']]];
    for (const [type, value] of aller) expect([value, cas('text', type, cas(type, 'text', value) as FieldValue)]).toEqual([value, value]);
  });
});

describe('ce qui n’est pas exact reste annoncé comme perdu', () => {
  it('ni devinette, ni identifiant technique, ni nom de personne inventé', () => {
    expect(cas('boolean', 'enum', true)).toBe(PERDUE);
    expect(cas('text', 'boolean', 'peut-être')).toBe(PERDUE);
    expect(cas('number', 'date', 20261224)).toBe(PERDUE);
    expect(cas('reference', 'text', '01a2a82f-8575-7253-84e3-d824eae25d57')).toBe(PERDUE);
    expect(cas('text', 'reference', 'LOT-1')).toBe(PERDUE);
    expect(cas('date', 'person', '2026-12-24')).toBe(PERDUE);
    expect(cas('enum', 'person', 'panne')).toBe(PERDUE);
  });
  it('un texte trop long pour un texte court', () => {
    expect(cas('longtext', 'text', 'a'.repeat(501))).toBe(PERDUE);
  });
});

describe('les personnes, comme avant (D-613)', () => {
  it('texte, une personne, plusieurs personnes', () => {
    expect(cas('text', 'people', 'Alex Durand ; Sam Petit')).toEqual(['Alex Durand', 'Sam Petit']);
    expect(cas('text', 'person', 'Alex Durand')).toBe('Alex Durand');
    expect(cas('person', 'people', 'Alex Durand')).toEqual(['Alex Durand']);
    expect(cas('person', 'text', 'Alex Durand')).toBe('Alex Durand');
    expect(cas('people', 'person', ['Alex Durand'])).toBe('Alex Durand');
    expect(cas('people', 'person', ['Alex Durand', 'Sam Petit'])).toBe(PERDUE);
    expect(cas('people', 'text', ['Alex Durand', 'Sam Petit'])).toBe('Alex Durand, Sam Petit');
  });
});
