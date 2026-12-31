/** D-1405 : dates internes d'un PDF imprimé, remises au jour de la publication sans déplacer un octet. */
import { describe, expect, it } from 'vitest';
import { pdfDatedAt } from '../../src/backend/util/pdf-date';

const pdf = (stamp: string) => Buffer.concat([Buffer.from(`%PDF-1.4\n<</Creator (x)\n/CreationDate (D:${stamp}+00'00')\n/ModDate (D:${stamp}+00'00')>>\n`, 'latin1'), Buffer.from([0xff, 0x00, 0x80, 0xe9]), Buffer.from('\nD:20200101000000 du texte\n%%EOF', 'latin1')]);

describe('pdfDatedAt', () => {
  it('deux impressions du même document donnent le même fichier, de même longueur', () => {
    const [a, b] = [pdfDatedAt(pdf('20261230201649'), '2026-10-25T09:30:00.000Z'), pdfDatedAt(pdf('20261230201703'), '2026-10-25T09:30:00.000Z')];
    expect(a.equals(b)).toBe(true);
    expect(a.equals(pdf('20261025093000'))).toBe(true);
  });

  it('une date de publication illisible laisse le fichier tel quel', () => {
    expect(pdfDatedAt(pdf('20261230201649'), 'hier').equals(pdf('20261230201649'))).toBe(true);
  });
});
