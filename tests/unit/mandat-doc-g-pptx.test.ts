/**
 * D-288, tranche Doc-G (T-PPTX, L2bis-C1, C4, C5) — règle « sans perte ou verrouillé » des paragraphes d'une présentation
 * reçue (`core/presentations/slide-text.ts`, pur) et lecture des diapositives et des notes par l'adaptateur PPTX
 * (`backend/modules/documents/pptx.ts`) : repérage, verrouillages avec motif, réécriture en un seul passage avec la mise en
 * forme commune (police déclarée gardée, marques d'orthographe retirées), `a:pPr` et `a:endParaRPr` gardés, `a:br` pour un
 * saut de ligne, cellules de tableau, notes trouvées par la relation `notesSlide` (jamais par le numéro de fichier).
 */
import { describe, expect, it } from 'vitest';
import { editNativeSlides, readNativeSlides } from '../../src/backend/modules/documents/pptx';
import { valueMarkers } from '../../src/core/documents/pptx-divergence';
import { parseXml, serializeXml } from '../../src/core/documents/xml';
import { readSlideText, rewriteSlideText, SLIDE_LOSSES } from '../../src/core/presentations/slide-text';
import { DECLARED_FONT, pp, r, recuNotes, recuPptxEntries, recuSlide1, recuSlide2 } from '../fixtures/formats/recus-builder';

const doc = (xml: string) => parseXml(xml);
const texts = (xml: string, kind: 'slide' | 'notes' = 'slide') => readSlideText(doc(xml), kind).map((p) => [p.text, p.locked === null]);

describe('repérage et verrouillages', () => {
  it('diapositive 1 : titre modifiable (seules les marques d’orthographe diffèrent), paragraphe mixte verrouillé, champ verrouillé, groupe compris', () => {
    const paras = readSlideText(doc(recuSlide1()), 'slide');
    expect(paras.map((p) => p.text)).toEqual(['Lancement du portail', 'Objectif : ouvrir le portail aux agents', 'Budget validé', 'Ligne une\nLigne deux', 'Texte du groupe', '1']);
    expect(paras.map((p) => p.paragraph)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(paras[0]).toMatchObject({ title: true, locked: null, cell: null });
    expect(paras[1]).toMatchObject({ title: false, locked: null });
    expect(paras[2]!.locked).toBe('mise en forme différente selon les passages');
    expect(paras[3]!.locked).toBeNull();
    expect(paras[4]!.locked).toBeNull();
    expect(paras[5]!.locked).toBe('champ calculé (numéro de diapositive, date)');
  });

  it('tableau : cellules repérées (tableau, ligne, colonne) ; cellule couverte par une fusion verrouillée', () => {
    const paras = readSlideText(doc(recuSlide2()), 'slide');
    expect(paras.map((p) => [p.text, p.cell])).toEqual([
      ['Avancement des lots', null],
      ['Lot', { table: 0, row: 0, col: 0 }],
      ['Avancement', { table: 0, row: 0, col: 1 }],
      ['Recette', { table: 0, row: 1, col: 0 }],
      ['40 %', { table: 0, row: 1, col: 1 }],
      ['Formation des agents', { table: 0, row: 2, col: 0 }],
      ['', { table: 0, row: 2, col: 1 }],
    ]);
    expect(paras[5]!.locked).toBeNull();
    expect(paras[6]!.locked).toBe('cellule couverte par une fusion');
  });

  it('notes : seul le cadre « corps » est lu (ni image de la diapositive ni numéro de page)', () => {
    expect(texts(recuNotes(['Rappeler la date', 'Remercier Claire']), 'notes')).toEqual([['Rappeler la date', true], ['Remercier Claire', true]]);
  });

  it('repère de relecture, contenu alternatif, contenu non textuel : verrouillés avec motif', () => {
    const [open, close] = valueMarkers('pos:projet', 'abcdef012345');
    const slide = (body: string) => `<p:sld xmlns:a="a" xmlns:p="p" xmlns:mc="mc"><p:cSld><p:spTree><p:sp><p:txBody>${body}</p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
    const marked = readSlideText(doc(slide(pp(r(`${open}Portail${close}`)))), 'slide');
    expect(marked[0]).toMatchObject({ text: 'Portail', locked: 'valeur repérée pour la relecture des écarts' });
    const alt = readSlideText(doc(`<p:sld xmlns:a="a" xmlns:p="p" xmlns:mc="mc"><p:cSld><p:spTree><mc:AlternateContent><mc:Choice><p:sp><p:txBody>${pp(r('Choix'))}</p:txBody></p:sp></mc:Choice></mc:AlternateContent></p:spTree></p:cSld></p:sld>`), 'slide');
    expect(alt[0]!.locked).toBe('contenu alternatif (selon la version de PowerPoint)');
    const math = readSlideText(doc(slide(`<a:p>${r('x = ')}<a14:m xmlns:a14="a14"/></a:p>`)), 'slide');
    expect(math[0]!.locked).toBe('contenu non textuel dans le paragraphe');
  });
});

describe('réécriture', () => {
  it('titre réécrit en un seul passage : police déclarée gardée, marques d’orthographe retirées ; a:pPr et a:endParaRPr gardés', () => {
    const d = doc(recuSlide1());
    rewriteSlideText(d, 'slide', [{ paragraph: 0, text: 'Ouverture du portail' }, { paragraph: 1, text: 'Objectif : ouvrir à tous' }]);
    const xml = serializeXml(d);
    expect(xml).toContain(`<a:p><a:r><a:rPr lang="fr-FR"><a:latin typeface="${DECLARED_FONT}"/></a:rPr><a:t>Ouverture du portail</a:t></a:r><a:endParaRPr lang="fr-FR" dirty="0"/></a:p>`);
    expect(xml).toContain('<a:p><a:pPr lvl="0"/><a:r><a:rPr lang="fr-FR"/><a:t>Objectif : ouvrir à tous</a:t></a:r><a:endParaRPr lang="fr-FR" dirty="0"/></a:p>');
    expect(xml).not.toContain('err="1"');
    // Le reste de la diapositive est réémis tel quel.
    expect(xml).toContain('Budget </a:t>');
    expect(readSlideText(d, 'slide').map((p) => p.text).slice(0, 2)).toEqual(['Ouverture du portail', 'Objectif : ouvrir à tous']);
  });

  it('saut de ligne : « \\n » écrit a:br avec la mise en forme commune ; texte vide : plus aucun passage', () => {
    const d = doc(recuSlide1());
    rewriteSlideText(d, 'slide', [{ paragraph: 3, text: 'Un\nDeux\nTrois' }, { paragraph: 4, text: '' }]);
    const xml = serializeXml(d);
    expect(xml).toContain('<a:p><a:r><a:rPr lang="fr-FR"/><a:t>Un</a:t></a:r><a:br><a:rPr lang="fr-FR"/></a:br><a:r><a:rPr lang="fr-FR"/><a:t>Deux</a:t></a:r><a:br><a:rPr lang="fr-FR"/></a:br><a:r><a:rPr lang="fr-FR"/><a:t>Trois</a:t></a:r><a:endParaRPr lang="fr-FR" dirty="0"/></a:p>');
    expect(readSlideText(d, 'slide')[3]!.text).toBe('Un\nDeux\nTrois');
    expect(readSlideText(d, 'slide')[4]!.text).toBe('');
  });

  it('cellule de tableau réécrite ; texte échappé', () => {
    const d = doc(recuSlide2());
    rewriteSlideText(d, 'slide', [{ paragraph: 4, text: '75 % <livré> & testé' }]);
    expect(serializeXml(d)).toContain('<a:t>75 % &lt;livré&gt; &amp; testé</a:t>');
    expect(readSlideText(d, 'slide')[4]!.text).toBe('75 % <livré> & testé');
  });

  it('refus : paragraphe verrouillé, rang inconnu, rang repris deux fois ; rien n’est modifié', () => {
    for (const edits of [[{ paragraph: 2, text: 'x' }], [{ paragraph: 99, text: 'x' }], [{ paragraph: 0, text: 'a' }, { paragraph: 0, text: 'b' }]]) {
      const d = doc(recuSlide1());
      const before = serializeXml(d);
      expect(() => rewriteSlideText(d, 'slide', edits)).toThrow();
      expect(serializeXml(d)).toBe(before);
    }
    // Paragraphe de notes hors du cadre « corps » : inconnu.
    expect(() => rewriteSlideText(doc(recuNotes(['A'])), 'notes', [{ paragraph: 1, text: 'x' }])).toThrow();
  });

  it('pertes dites avant l’édition : disposition, orthographe, masque, aperçu fidèle', () => {
    expect(SLIDE_LOSSES.join('\n')).toMatch(/disposition n’est pas recalculée/);
    expect(SLIDE_LOSSES.join('\n')).toMatch(/vérification orthographique/);
    expect(SLIDE_LOSSES.join('\n')).toMatch(/masque/);
    expect(SLIDE_LOSSES.join('\n')).toMatch(/aperçu fidèle/);
    for (const l of SLIDE_LOSSES) expect(l).not.toMatch(/\(s\)/);
  });
});

describe('adaptateur PPTX : diapositives dans l’ordre, masquées signalées, notes par relation', () => {
  it('trois diapositives ; la 3e masquée ; notes de la 1re lues dans notesSlide2.xml (numéros croisés)', () => {
    const { slides, losses } = readNativeSlides(recuPptxEntries());
    expect(slides.map((s) => [s.number, s.part, s.hidden])).toEqual([
      [1, 'ppt/slides/slide1.xml', false],
      [2, 'ppt/slides/slide2.xml', false],
      [3, 'ppt/slides/slide3.xml', true],
    ]);
    expect(slides[0]!.notes.map((p) => [p.part, p.text])).toEqual([
      ['ppt/notesSlides/notesSlide2.xml', 'Rappeler la date de mise en service'],
      ['ppt/notesSlides/notesSlide2.xml', 'Remercier Claire'],
    ]);
    expect(slides[1]!.notes).toEqual([]);
    expect(slides[2]!.notes.map((p) => p.text)).toEqual(['Note de la diapositive masquée']);
    expect(slides[0]!.paragraphs.every((p) => p.part === 'ppt/slides/slide1.xml')).toBe(true);
    // Pertes : règles communes, plus le contenu gardé tel quel de cette présentation.
    expect(losses.slice(0, SLIDE_LOSSES.length)).toEqual([...SLIDE_LOSSES]);
    expect(losses.join('\n')).toContain('1 graphique');
    expect(losses.join('\n')).toContain('1 diapositive masquée');
    expect(losses.join('\n')).toMatch(/3 paragraphes verrouillés/);
  });

  it('diapositive masquée par show="false" : signalée aussi', () => {
    const entries = recuPptxEntries().map((e) => (e.name === 'ppt/slides/slide2.xml' ? { name: e.name, data: Buffer.from(e.data.toString('utf8').replace('<p:sld ', '<p:sld show="false" '), 'utf8') } : e));
    expect(readNativeSlides(entries).slides.map((s) => s.hidden)).toEqual([false, true, true]);
  });

  it('seules les parties touchées sont réécrites ; partie inconnue ou masque visé : refus', () => {
    const entries = recuPptxEntries();
    const out = editNativeSlides(entries, [{ part: 'ppt/notesSlides/notesSlide2.xml', paragraph: 1, text: 'Remercier Claire et Marie' }]);
    const changed = out.filter((e, i) => !e.data.equals(entries[i]!.data)).map((e) => e.name);
    expect(changed).toEqual(['ppt/notesSlides/notesSlide2.xml']);
    expect(out.map((e) => e.name)).toEqual(entries.map((e) => e.name));
    expect(() => editNativeSlides(entries, [{ part: 'ppt/slideMasters/slideMaster1.xml', paragraph: 0, text: 'x' }])).toThrow(/rien n’a été enregistré/);
    expect(() => editNativeSlides(entries, [])).toThrow(/Aucune modification/);
  });
});
