/**
 * D-288, tranche Doc-I, relance 1 (R1, R2) — coûts linéaires sur un DOCX hostile (lecture dans le processus principal : un parcours
 * quadratique gèlerait l'application) et bornes alignées entre lecture et impression :
 * - C1 : 100 000 plages de commentaire jamais fermées et 100 000 runs : passages lus en temps borné ;
 * - C2 : révisions imbriquées autour d'un très long texte : texte de chaque révision coupé tôt, temps borné ;
 * - C3 : champs complexes imbriqués sans fin dans un en-tête : refus nommé au-delà de la profondeur admise, temps borné ; champs à la
 *   suite : lecture bornée ;
 * - R2 : une ligne d'en-tête de 250 caractères est lue coupée à 200 avec « … » et s'imprime sans coupe silencieuse ; un morceau de plus
 *   de 200 caractères est refusé à l'impression, jamais coupé en silence.
 * Marge de temps choisie : 1 seconde par lecture sur ce poste (mesuré : quelques dizaines de millisecondes après correction ; avant,
 * plusieurs secondes à plusieurs minutes).
 */
import { describe, expect, it } from 'vitest';
import { NATIVE_REVIEW_LIMITS } from '../../src/core/contracts/api/documents';
import { nativePrintDocument, printHtml } from '../../src/core/documents/print-html';
import { readDocxReview, readNativeBody, readRunningText, RUNNING_LIMITS } from '../../src/core/documents/wordml';
import { parseXml } from '../../src/core/documents/xml';
import { commentsXml, documentXml } from '../fixtures/documents/docx-builder';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const BUDGET_MS = 1000;
const timed = <T>(f: () => T): { value: T; ms: number } => {
  const t = performance.now();
  const value = f();
  return { value, ms: performance.now() - t };
};

describe('Coûts linéaires sur un DOCX hostile (R1)', () => {
  it('C1 — 100 000 plages ouvertes, 100 000 runs : passages lus en moins d’une seconde, bornés', () => {
    const N = 100_000;
    const starts = Array.from({ length: N }, (_, i) => `<w:commentRangeStart w:id="${i}"/>`).join('');
    const runs = Array.from({ length: N }, () => '<w:r><w:t>mot </w:t></w:r>').join('');
    const body = readNativeBody(parseXml(documentXml(`<w:p>${starts}${runs}</w:p>`)));
    const comments = parseXml(commentsXml(Array.from({ length: 2000 }, (_, i) => ({ id: String(i), author: 'A', date: '2026-01-01T00:00:00Z', paragraphs: ['x'] }))));
    const { value, ms } = timed(() => readDocxReview(body, comments));
    expect(ms).toBeLessThan(BUDGET_MS);
    expect(value.comments).toHaveLength(2000);
    expect(value.comments[0]!.passage.length).toBeLessThanOrEqual(NATIVE_REVIEW_LIMITS.passage + 1);
    expect(value.comments[0]!.passage.startsWith('mot mot')).toBe(true);
  });

  it('C2 — 200 révisions imbriquées autour d’un texte d’un million de caractères : texte coupé tôt, en moins d’une seconde', () => {
    const depth = 200;
    const text = 'x'.repeat(1_000_000);
    const open = Array.from({ length: depth }, (_, i) => `<w:ins w:id="${i}" w:author="A" w:date="2026-01-01T00:00:00Z">`).join('');
    const body = readNativeBody(parseXml(documentXml(`<w:p>${open}<w:r><w:t>${text}</w:t></w:r>${'</w:ins>'.repeat(depth)}</w:p>`)));
    const { value, ms } = timed(() => readDocxReview(body, null));
    expect(ms).toBeLessThan(BUDGET_MS);
    expect(value.revisions).toHaveLength(depth);
    for (const r of value.revisions) expect(r.text.length).toBeLessThanOrEqual(NATIVE_REVIEW_LIMITS.text + 1);
  });

  it('C3 — 100 000 champs imbriqués dans un en-tête : refus nommé, en moins d’une seconde ; 100 000 champs à la suite : lecture bornée', () => {
    const N = 100_000;
    const nested = `<w:hdr ${NS}><w:p>${'<w:r><w:fldChar w:fldCharType="begin"/></w:r>'.repeat(N)}${'<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>'.repeat(N)}</w:p></w:hdr>`;
    const doc = parseXml(nested);
    const t = performance.now();
    expect(() => readRunningText(doc)).toThrow(/champs imbriqués/);
    expect(performance.now() - t).toBeLessThan(BUDGET_MS);
    const field = '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
    const flat = parseXml(`<w:hdr ${NS}><w:p>${field.repeat(N)}</w:p></w:hdr>`);
    const { value, ms } = timed(() => readRunningText(flat));
    expect(ms).toBeLessThan(BUDGET_MS);
    expect(value[0]!.length).toBeLessThanOrEqual(RUNNING_LIMITS.chars);
  });
});

describe('Bornes de l’en-tête alignées entre lecture et impression (R2)', () => {
  it('ligne de 250 caractères : lue coupée à 200 avec « … » ; imprimée telle que lue, sans seconde coupe', () => {
    const long = 'a'.repeat(250);
    const lines = readRunningText(parseXml(`<w:hdr ${NS}><w:p><w:r><w:t>${long}</w:t></w:r></w:p></w:hdr>`));
    const piece = lines[0]![0]!;
    expect(piece).toEqual({ kind: 'text', text: `${'a'.repeat(199)}…` });
    const html = printHtml(nativePrintDocument('Note', [], 'f', { header: lines }));
    expect(html).toContain(`"${'a'.repeat(199)}…"`);
  });

  it('morceau de plus de 200 caractères à l’impression : refus dit, jamais coupé en silence', () => {
    expect(() => printHtml(nativePrintDocument('Note', [], 'f', { header: [[{ kind: 'text', text: 'a'.repeat(250) }]] }))).toThrow(/en-tête ou pied de page dont un morceau dépasse 200 caractères/);
  });
});
