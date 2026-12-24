/** Relecture, documents-7 : quand deux écritures disent la même valeur ; documents-6 : le compte rendu écrit un nombre comme un document. */
import { describe, expect, it } from 'vitest';
import type { MeetingDetail, MinutesVersion } from '../../src/core/contracts/api/meetings';
import type { FieldDef } from '../../src/core/contracts/method';
import { minutesDataOf, resolveMinutesScalar } from '../../src/core/documents/minutes-sources';
import { sameData, sameWritten } from '../../src/core/documents/sources';

const champ = (type: FieldDef['type'], more: Partial<FieldDef> = {}): FieldDef => ({ key: 'x', label: 'X', type, ...more });
const same = (def: FieldDef | undefined, a: string | null, b: string | null, raw?: FieldDef['defaultValue']) => sameWritten(def, { text: a }, { text: b, raw: raw as never });

describe('même valeur, écritures différentes', () => {
  it('date, oui ou non, choix, plusieurs choix, personnes', () => {
    expect(same(champ('date'), '2026-10-15', '15/10/2026', '2026-10-15')).toBe(true);
    expect(same(champ('date'), '16/10/2026', '15/10/2026', '2026-10-15')).toBe(false);
    expect(same(champ('boolean'), 'oui', 'Oui', true)).toBe(true);
    const options = [{ key: 'haute', label: 'Haute' }, { key: 'basse', label: 'Basse' }];
    expect(same(champ('enum', { options }), 'HAUTE', 'Haute', 'haute')).toBe(true);
    expect(same(champ('multienum', { options }), 'Haute,Basse', 'Haute, Basse', ['haute', 'basse'])).toBe(true);
    expect(same(champ('people'), 'Alex Durand ; Sam Petit', 'Alex Durand, Sam Petit', ['Alex Durand', 'Sam Petit'])).toBe(true);
    expect(same(champ('people'), 'Alex Durand', 'Alex Durand, Sam Petit', ['Alex Durand', 'Sam Petit'])).toBe(false);
  });

  it('texte, valeur absente, texte illisible ou champ sans définition : les textes seuls', () => {
    expect(same(champ('text'), '1,50', '1,5', '1,5')).toBe(false);
    expect(same(undefined, '1,50', '1,5')).toBe(false);
    expect(same(champ('number'), null, '0', 0)).toBe(false);
    expect(same(champ('number'), 'environ 5', '5', 5)).toBe(false);
    expect(same(champ('number'), 'environ 5', 'environ  5')).toBe(true);
  });

  it('la donnée : une présentation nouvelle n’est pas un changement, un libellé renommé en est un', () => {
    const cout = champ('number', { format: 'amount' });
    expect(sameData(cout, { text: '1234567,5', raw: 1234567.5 }, { text: '1\u202f234\u202f567,50 €', raw: 1234567.5 })).toBe(true);
    expect(sameData(cout, { text: '1234567,5', raw: 1234567.5 }, { text: '1\u202f234\u202f567,60 €', raw: 1234567.6 })).toBe(false);
    const etat = champ('enum', { options: [{ key: 'haute', label: 'Élevée' }] });
    expect(sameData(etat, { text: 'Haute', raw: 'haute' }, { text: 'Élevée', raw: 'haute' })).toBe(false);
  });
});

describe('compte rendu', () => {
  it('nombre de la réunion : sa présentation, sinon l’écriture d’avant', () => {
    const fieldDefs: FieldDef[] = [champ('number', { key: 'cout', format: 'amount' }), champ('number', { key: 'taux', format: 'percent' }), champ('number', { key: 'libre' })];
    const detail = { meeting: { ref: 'R-1', title: 'Revue', fields: { cout: 1250.5, taux: 12.5, libre: 1250.5 } }, meetingType: { key: 'g', label: 'Réunion' }, date: null } as unknown as MeetingDetail;
    const data = minutesDataOf(detail, { meetingType: 'g', sections: [] } as unknown as MinutesVersion, { project: { name: 'P', code: null }, fieldDefs, stateLabel: null });
    const text = (key: string) => resolveMinutesScalar(`reunion.fields.${key}`, data).text?.replace(/[\u00a0\u202f]/g, ' ');
    expect([text('cout'), text('taux'), text('libre')]).toEqual(['1 250,50 €', '12,5 %', '1250,5']);
  });
});
