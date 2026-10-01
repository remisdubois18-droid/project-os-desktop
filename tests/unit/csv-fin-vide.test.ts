/**
 * MC20-R-1 : `parseCsv` arrêté par `maxRecords` dit lui-même si le reste du texte est sans valeur (`blankTail`), avec
 * ses propres règles de fins de ligne et de guillemets : une valeur après la coupe n'est jamais lue comme un blanc.
 * Comparé, sur des textes tirés au hasard, à la lecture complète du même texte.
 */
import { describe, expect, it } from 'vitest';
import { isBlankRecord, parseCsv } from '../../src/core/imports/csv';

const cut = (text: string, maxRecords = 2) => parseCsv(text, ';', { maxRecords });

describe('MC20-R-1 : fin vide d’un CSV coupé', () => {
  it('blancs, séparateurs, fins de ligne CR, LF, CRLF et champs entre guillemets blancs : fin vide', () => {
    for (const tail of ['\n', ' ; ;\t\n', '\r\r\n\n', ';;;\r\n ; \r', '"";" "\n', '"  \r\n  " ;""\r\n', '  ""  ;\n', ' ; \n']) {
      const r = cut(`a;b\nc;d\n${tail}`);
      expect(r, JSON.stringify(tail)).toMatchObject({ truncated: true, blankTail: true });
      expect(r.records).toHaveLength(2);
    }
  });

  it('une valeur après la coupe : pas de fin vide (guillemet doublé, séparateur entre guillemets, texte après un guillemet fermant, guillemet jamais refermé)', () => {
    for (const tail of ['\n\nTotal;3\n', '""""\n', '";"\n', '"a"\n', '"" x\n', '"   \n\n', ' ;\r ;\rx', '\n"\n\n" "\n', '"" " "\n', '"";"" "" \n']) {
      const r = cut(`a;b\nc;d\n${tail}`);
      expect(r.truncated, JSON.stringify(tail)).toBe(true);
      expect(r.blankTail, JSON.stringify(tail)).toBeUndefined();
    }
  });

  it('retours chariot seuls dans des notes entre guillemets avant la coupe, « Total » juste après : vu (cas de la revue MC20-R-1)', () => {
    const notes = Array.from({ length: 20 }, (_, k) => `${k};"note\rsur deux lignes"`).join('\n');
    const r = parseCsv(`n;note\n${notes}\nTotal;20\n\n\n`, ';', { maxRecords: 21 });
    expect(r.records).toHaveLength(21);
    expect(r).toMatchObject({ truncated: true });
    expect(r.blankTail).toBeUndefined();
    expect(parseCsv(`n;note\n${notes}\n\n\n\n`, ';', { maxRecords: 21 })).toMatchObject({ truncated: true, blankTail: true });
  });

  it('textes tirés au hasard : fin vide si et seulement si la lecture complète ne trouve aucune valeur après la coupe', () => {
    let seed = 20261001;
    const rand = (k: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % k;
    };
    const alphabet = [' ', ';', '"', '"', '\r', '\n', '\n', '\r\n', 'x', '\t'];
    let blank = 0;
    for (let t = 0; t < 20000; t++) {
      const len = 1 + rand(24);
      let text = '';
      for (let k = 0; k < len; k++) text += alphabet[rand(alphabet.length)];
      const maxRecords = 1 + rand(3);
      const r = parseCsv(text, ';', { maxRecords });
      if (!r.truncated) continue;
      const full = parseCsv(text, ';');
      const expected = full.records.slice(maxRecords).every(isBlankRecord) && full.issues.length === 0;
      expect(r.blankTail === true, JSON.stringify(text)).toBe(expected);
      expect(r.records).toEqual(full.records.slice(0, maxRecords));
      if (expected) blank++;
    }
    expect(blank).toBeGreaterThan(500);
  });
});
