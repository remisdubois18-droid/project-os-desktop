/**
 * D-288, tranche Doc-I, relance 1 (R1, R2) — coûts linéaires sur un DOCX hostile (lecture dans le processus principal : un parcours
 * quadratique gèlerait l'application) et bornes alignées entre lecture et impression :
 * - C1 : 100 000 plages de commentaire jamais fermées et 100 000 runs : passages lus en temps borné (budget 4 s) ;
 * - C2 : révisions imbriquées (cibles distinctes) autour d'un million de runs : texte de chaque révision coupé tôt, temps borné ;
 * - C3 : champs complexes imbriqués sans fin dans un en-tête : refus nommé au-delà de la profondeur admise, temps borné ; champs à la
 *   suite : lecture bornée ;
 * - R2 : une ligne d'en-tête de 250 caractères est lue coupée à 200 avec « … » et s'imprime sans coupe silencieuse ; un morceau de plus
 *   de 200 caractères est refusé à l'impression, jamais coupé en silence.
 * Marges de temps (relance 3) : 4 s pour C1 et C2, 2 s pour B1 et B1', 1 s pour C3 ; mesures dans la note de livraison (avant correction :
 * plusieurs secondes à plusieurs minutes).
 * - B1' (relance 3) : environ 250 révisions imbriquées autour d'un `w:t` de très nombreux enfants, ou d'entités longues à zéros : coût
 *   borné (enfants et caractères bruts comptés, travail vérifié) ; la mémoire par cible est une économie (une cible lue une fois).
 * - N1 (relance 4) : un `w:t` d'en-tête ou d'une plage de commentaire ouverte n'est décodé que sur un préfixe borné.
 */
import { describe, expect, it } from 'vitest';
import { NATIVE_REVIEW_LIMITS } from '../../src/core/contracts/api/documents';
import { nativePrintDocument, printHtml } from '../../src/core/documents/print-html';
import { readDocxReview, readNativeBody, readRunningText, RUNNING_LIMITS, runningTextWeight } from '../../src/core/documents/wordml';
import { parseXml } from '../../src/core/documents/xml';
import { commentsXml, documentXml } from '../fixtures/documents/docx-builder';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const BUDGET_MS = 1000;
/** Relances 2 et 3 : C1 et C2 mesurent 0,2 à 0,8 s selon la charge ; budget de 4 s (les mutations M7, M8 et M11 restent rouges). */
const C1_BUDGET_MS = 4000;
/** Relance 2 (R1) : chemins a et b du texte d'une révision (lecture d'environ 20 Mo de XML) ; budget mesuré, voir la note. */
const B1_BUDGET_MS = 2000;
const timed = <T>(f: () => T): { value: T; ms: number } => {
  const t = performance.now();
  const value = f();
  return { value, ms: performance.now() - t };
};

describe('Coûts linéaires sur un DOCX hostile (R1)', () => {
  it('C1 — 100 000 plages ouvertes, 100 000 runs : passages lus en moins de 4 secondes, bornés', () => {
    const N = 100_000;
    const starts = Array.from({ length: N }, (_, i) => `<w:commentRangeStart w:id="${i}"/>`).join('');
    const runs = Array.from({ length: N }, () => '<w:r><w:t>mot </w:t></w:r>').join('');
    const body = readNativeBody(parseXml(documentXml(`<w:p>${starts}${runs}</w:p>`)));
    const comments = parseXml(commentsXml(Array.from({ length: 2000 }, (_, i) => ({ id: String(i), author: 'A', date: '2026-01-01T00:00:00Z', paragraphs: ['x'] }))));
    const { value, ms } = timed(() => readDocxReview(body, comments));
    expect(ms).toBeLessThan(C1_BUDGET_MS);
    expect(value.comments).toHaveLength(2000);
    expect(value.comments[0]!.passage.length).toBeLessThanOrEqual(NATIVE_REVIEW_LIMITS.passage + 1);
    expect(value.comments[0]!.passage.startsWith('mot mot')).toBe(true);
  });

  it('C2 — 200 révisions imbriquées autour de 1 000 000 runs : texte coupé tôt, en moins de 4 secondes', () => {
    const depth = 200;
    const open = Array.from({ length: depth }, (_, i) => `<w:ins w:id="${i}" w:author="A" w:date="2026-01-01T00:00:00Z">`).join('');
    const body = readNativeBody(parseXml(documentXml(`<w:p>${open}${'<w:r><w:t>mot </w:t></w:r>'.repeat(1_000_000)}${'</w:ins>'.repeat(depth)}</w:p>`)));
    const { value, ms } = timed(() => readDocxReview(body, null));
    expect(ms).toBeLessThan(C1_BUDGET_MS);
    expect(value.revisions).toHaveLength(depth);
    for (const r of value.revisions) expect(r.text.length).toBeLessThanOrEqual(NATIVE_REVIEW_LIMITS.text + 1);
  });

  it('B1 (relance 2), chemin a — 2 000 mises en forme modifiées visant un paragraphe d’un texte de 20 Mo : texte lu une fois, préfixe seul décodé', () => {
    const changes = '<w:pPrChange w:id="1" w:author="A" w:date="2026-01-01T00:00:00Z"><w:pPr/></w:pPrChange>'.repeat(2000);
    const body = readNativeBody(parseXml(documentXml(`<w:p><w:pPr>${changes}</w:pPr><w:r><w:t>${'x'.repeat(20_000_000)}</w:t></w:r></w:p>`)));
    const { value, ms } = timed(() => readDocxReview(body, null));
    expect(ms).toBeLessThan(B1_BUDGET_MS);
    expect(value.revisions).toHaveLength(2000);
    expect(value.revisions[1999]!.text).toBe(`${'x'.repeat(NATIVE_REVIEW_LIMITS.text)}…`);
  });

  it('B1 (relance 2), chemin b — 2 000 mises en forme modifiées visant un paragraphe de 1 990 000 runs vides : parcours arrêté tôt', () => {
    const changes = '<w:pPrChange w:id="1" w:author="A" w:date="2026-01-01T00:00:00Z"><w:pPr/></w:pPrChange>'.repeat(2000);
    const body = readNativeBody(parseXml(documentXml(`<w:p><w:pPr>${changes}</w:pPr>${'<w:r/>'.repeat(1_990_000)}<w:r><w:t>fin</w:t></w:r></w:p>`)));
    const { value, ms } = timed(() => readDocxReview(body, null));
    expect(ms).toBeLessThan(B1_BUDGET_MS);
    expect(value.revisions).toHaveLength(2000);
  });

  it('B1′ (relance 3) — 250 révisions imbriquées autour d’un w:t de 1 990 000 enfants sans texte : enfants comptés, coût borné', () => {
    const depth = 250;
    const open = Array.from({ length: depth }, (_, i) => `<w:ins w:id="${i}" w:author="A" w:date="2026-01-01T00:00:00Z">`).join('');
    const body = readNativeBody(parseXml(documentXml(`<w:p>${open}<w:r><w:t>${'<!---->'.repeat(1_990_000)}fin</w:t></w:r>${'</w:ins>'.repeat(depth)}</w:p>`)));
    const { value, ms } = timed(() => readDocxReview(body, null));
    // Relance 4 (R3) : garde par le travail fait, avant celle du temps (au plus 2 × max × 10 par lecture, une lecture par cible).
    expect(value.work).toBeLessThanOrEqual(depth * 2 * (NATIVE_REVIEW_LIMITS.text + 1) * 10);
    expect(ms).toBeLessThan(B1_BUDGET_MS);
    expect(value.revisions).toHaveLength(depth);
  });

  it('B1′ (relance 3) — 250 révisions imbriquées autour de 1 000 entités longues à zéros : caractères bruts comptés, coût borné', () => {
    const depth = 250;
    const open = Array.from({ length: depth }, (_, i) => `<w:ins w:id="${i}" w:author="A" w:date="2026-01-01T00:00:00Z">`).join('');
    const entity = `&#${'0'.repeat(20_100)}65;`;
    const body = readNativeBody(parseXml(documentXml(`<w:p>${open}<w:r><w:t>${`${entity}<!---->`.repeat(1000)}</w:t></w:r>${'</w:ins>'.repeat(depth)}</w:p>`)));
    const { value, ms } = timed(() => readDocxReview(body, null));
    // Relance 4 (R3) : garde par le travail fait, avant celle du temps (au plus 2 × max × 10 par lecture, une lecture par cible).
    expect(value.work).toBeLessThanOrEqual(depth * 2 * (NATIVE_REVIEW_LIMITS.text + 1) * 10);
    expect(ms).toBeLessThan(B1_BUDGET_MS);
    expect(value.revisions).toHaveLength(depth);
  });

  it('A1 (relances 3 et 4) — mémoire par cible, une économie : 2 000 révisions visant le même paragraphe, une seule lecture de son texte', () => {
    const changes = '<w:pPrChange w:id="1" w:author="A" w:date="2026-01-01T00:00:00Z"><w:pPr/></w:pPrChange>'.repeat(2000);
    const body = readNativeBody(parseXml(documentXml(`<w:p><w:pPr>${changes}</w:pPr><w:r><w:t>${'<!---->'.repeat(100_000)}texte</w:t></w:r></w:p>`)));
    const value = readDocxReview(body, null);
    expect(value.revisions).toHaveLength(2000);
    expect(value.textReads).toBe(1);
  });

  it('N1 (relance 4) — en-tête : w:t de 20 Mo de tabulations écrites en entités, préfixe seul décodé, « … » gardé', () => {
    const doc = parseXml(`<w:hdr ${NS}><w:p><w:r><w:t>Réf. ${'&#9;'.repeat(5_000_000)}</w:t></w:r></w:p></w:hdr>`);
    const { value, ms } = timed(() => readRunningText(doc));
    expect(ms).toBeLessThan(BUDGET_MS);
    const text = (value[0]![0] as { text: string }).text;
    expect(text.startsWith('Réf. \t')).toBe(true);
    expect(text.endsWith('…')).toBe(true);
    expect(runningTextWeight(text)).toBeLessThanOrEqual(RUNNING_LIMITS.chars);
  });

  it('N1 (relance 4) — passage d’un commentaire : plage ouverte sur un w:t de 20 Mo d’entités, préfixe seul décodé', () => {
    const body = readNativeBody(parseXml(documentXml(`<w:p><w:commentRangeStart w:id="0"/><w:r><w:t>${'&#9;'.repeat(5_000_000)}</w:t></w:r><w:commentRangeEnd w:id="0"/></w:p>`)));
    const comments = parseXml(commentsXml([{ id: '0', author: 'A', date: '2026-01-01T00:00:00Z', paragraphs: ['x'] }]));
    const { value, ms } = timed(() => readDocxReview(body, comments));
    expect(value.work).toBeLessThanOrEqual(NATIVE_REVIEW_LIMITS.passage * 4 * 10 * 2);
    expect(ms).toBeLessThan(BUDGET_MS);
    expect(value.comments[0]!.passage.length).toBeLessThanOrEqual(NATIVE_REVIEW_LIMITS.passage + 1);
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

  it('relance 2 (A1) : « Projet », tabulation, 300 caractères : tabulation comptée pour quatre, « … » gardé à l’impression', () => {
    const lines = readRunningText(parseXml(`<w:hdr ${NS}><w:p><w:r><w:t>Projet</w:t><w:tab/><w:t>${'b'.repeat(300)}</w:t></w:r></w:p></w:hdr>`));
    const text = (lines[0]![0] as { text: string }).text;
    expect(runningTextWeight(text)).toBe(RUNNING_LIMITS.chars);
    expect(text.endsWith('b…')).toBe(true);
    const html = printHtml(nativePrintDocument('Note', [], 'f', { header: lines }));
    expect(html).toContain(`"Projet    ${'b'.repeat(189)}…"`);
  });

  it('relance 2 (A2) : six lignes dont la 5ᵉ fait 199 caractères : place du « … » réservée, l’impression ne refuse pas', () => {
    const para = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const lines = readRunningText(parseXml(`<w:hdr ${NS}>${['L1', 'L2', 'L3', 'L4', 'c'.repeat(199), 'L6'].map(para).join('')}</w:hdr>`));
    expect(lines).toHaveLength(RUNNING_LIMITS.lines);
    const fifth = (lines[4]![0] as { text: string }).text;
    expect(fifth).toBe(`${'c'.repeat(198)} …`);
    expect(runningTextWeight(fifth)).toBeLessThanOrEqual(RUNNING_LIMITS.chars);
    expect(() => printHtml(nativePrintDocument('Note', [], 'f', { header: lines }))).not.toThrow();
  });

  it('morceau de plus de 200 caractères à l’impression : refus dit, jamais coupé en silence', () => {
    expect(() => printHtml(nativePrintDocument('Note', [], 'f', { header: [[{ kind: 'text', text: 'a'.repeat(250) }]] }))).toThrow(/en-tête ou pied de page dont un morceau dépasse 200 caractères/);
  });
});
