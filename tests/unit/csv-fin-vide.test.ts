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
      // Générateur congruentiel exact (modulo 2^31 calculé sur 32 bits, MC26-COORD-P-1) : en flottants, le produit
      // dépassait 2^53 et le tirage bouclait sur quelques milliers de valeurs.
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return (seed >>> 16) % k;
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

describe('MC20-COORD-CSV-2 : fin vide avec la virgule et la tabulation comme séparateurs, blancs Unicode', () => {
  const others = (d: string) => [';', ',', '\t'].filter((x) => x !== d);
  for (const [name, d] of [
    ['virgule', ','],
    ['tabulation', '\t'],
  ] as const) {
    const cutWith = (text: string) => parseCsv(text, d, { maxRecords: 2 });
    const head = `a${d}b\nc${d}d\n`;

    it(`${name} : séparateurs, blancs et champs blancs entre guillemets après la coupe : fin vide`, () => {
      for (const tail of [`${d}${d}\n`, ` ${d} ${d}\r\n`, `""${d}" "\n`, `"  \r\n  " ${d}""\r\n`, '  \n', `" "${d}　\n`]) {
        expect(cutWith(head + tail), JSON.stringify(tail)).toMatchObject({ truncated: true, blankTail: true });
      }
    });

    // La tabulation hors séparateur est un blanc (comme dans la lecture complète) ; `;` et `,` hors séparateur sont des valeurs.
    it(`${name} : un autre séparateur visible après la coupe est une valeur, jamais un blanc`, () => {
      for (const o of others(d).filter((x) => x !== '\t')) {
        // `""` fermé puis tabulation puis `""` : la tabulation n'est pas un séparateur ici, le second guillemet est une valeur.
        for (const tail of [`${o}\n`, ` ${o} \n`, `${d}${o}${d}\n`, ...(d === ',' ? ['""\t""\n'] : [])]) {
          const r = cutWith(head + tail);
          expect(r.truncated, JSON.stringify(tail)).toBe(true);
          expect(r.blankTail, JSON.stringify(tail)).toBeUndefined();
          expect(parseCsv(head + tail, d).records.slice(2).every(isBlankRecord), JSON.stringify(tail)).toBe(false);
        }
      }
    });

    it(`${name} : textes tirés au hasard, fin vide si et seulement si la lecture complète ne trouve aucune valeur`, () => {
      let seed = d === ',' ? 20261002 : 20261003;
      const rand = (k: number) => {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        return (seed >>> 16) % k;
      };
      const alphabet = [' ', d, d, '"', '"', '\r', '\n', '\n', '\r\n', 'x', ' ', ...others(d)];
      let blank = 0;
      for (let t = 0; t < 20000; t++) {
        const len = 1 + rand(24);
        let text = '';
        for (let k = 0; k < len; k++) text += alphabet[rand(alphabet.length)];
        const maxRecords = 1 + rand(3);
        const r = parseCsv(text, d, { maxRecords });
        if (!r.truncated) continue;
        const full = parseCsv(text, d);
        const expected = full.records.slice(maxRecords).every(isBlankRecord) && full.issues.length === 0;
        expect(r.blankTail === true, JSON.stringify(text)).toBe(expected);
        expect(r.records).toEqual(full.records.slice(0, maxRecords));
        if (expected) blank++;
      }
      expect(blank).toBeGreaterThan(300);
    });
  }
});
