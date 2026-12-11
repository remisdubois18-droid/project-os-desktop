/**
 * D-288, tranche b3-editeur (vague 11, L2bis-B1) — réordonner, dupliquer, retirer une diapositive d'une présentation modifiée dans
 * Project OS : règle pure (`core/presentations/slide-order.ts`) et application au paquet par l'adaptateur PPTX
 * (`editNativeSlides` avec un ordre). Présentation « reçue » fabriquée (`recus-builder`) : notes croisées, image, graphique,
 * diapositive masquée ; diaporama du produit (`buildDeckParts`, avec image) : rien de verrouillé pour la duplication.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { editNativeSlides, nativePresentationEntries, readNativeSlides, slideCopyLocks, slideNotes } from '../../src/backend/modules/documents/pptx';
import { packageBytes, type Entry } from '../../src/backend/modules/documents/package';
import { buildDeckParts, type DeckSlide } from '../../src/core/presentations/deck-build';
import { COPY_LOCK_CHART, COPY_LOCK_CONTROL, COPY_LOCK_LINKED_MEDIA, planSlideOrder, slideCopyLock, SlideOrderError } from '../../src/core/presentations/slide-order';
import { recuPptxEntries } from '../fixtures/formats/recus-builder';
import { STORED_PNG_PASTED } from '../fixtures/tableau-blanc/images-rangees';

const PNG = Buffer.from(STORED_PNG_PASTED, 'base64');

const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const dir = mkdtempSync(join(tmpdir(), 'b3-editeur-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const S1 = 'ppt/slides/slide1.xml';
const S2 = 'ppt/slides/slide2.xml';
const S3 = 'ppt/slides/slide3.xml';

const part = (entries: Entry[], name: string) => entries.find((e) => e.name === name)?.data.toString('utf8');
const names = (entries: Entry[]) => entries.map((e) => e.name);
const fileOf = (entries: Entry[]) => {
  const f = join(dir, `p-${Math.random().toString(16).slice(2)}.pptx`);
  writeFileSync(f, packageBytes(entries, ['[Content_Types].xml']));
  return f;
};
/** Relit le paquet produit comme un fichier reçu (lecteur commun du produit). */
const reread = (entries: Entry[]) => nativePresentationEntries(fileOf(entries));
const texts = (entries: Entry[]) => readNativeSlides(reread(entries)).slides.map((s) => s.paragraphs[0]?.text);
const recu = () => nativePresentationEntries(fileOf(recuPptxEntries() as Entry[]));

describe('règle pure : ordre final, refus motivés', () => {
  const current = [
    { part: 'a', label: 'diapositive 1', copyLock: null },
    { part: 'b', label: 'diapositive 2', copyLock: 'graphique (partie propre à la diapositive)' },
  ];
  it('ordre identique : inchangé ; une partie répétée est une copie ; une partie absente est retirée', () => {
    expect(planSlideOrder(current, ['a', 'b']).unchanged).toBe(true);
    expect(planSlideOrder(current, ['b', 'a'])).toEqual({ order: [{ part: 'b', copy: 0 }, { part: 'a', copy: 0 }], removed: [], unchanged: false });
    expect(planSlideOrder(current, ['a', 'a', 'b']).order.map((o) => o.copy)).toEqual([0, 1, 0]);
    expect(planSlideOrder(current, ['b'])).toMatchObject({ removed: ['a'], unchanged: false });
  });
  it('refus : présentation vidée, partie inconnue, duplication d’une diapositive verrouillée (avec motif), trop de diapositives', () => {
    expect(() => planSlideOrder(current, [])).toThrow(SlideOrderError);
    expect(() => planSlideOrder(current, [])).toThrow('au moins une diapositive');
    expect(() => planSlideOrder(current, ['a', 'z'])).toThrow('la partie z n’est pas une diapositive');
    expect(() => planSlideOrder(current, ['a', 'b', 'b'])).toThrow('la diapositive 2 ne se duplique pas dans Project OS (graphique (partie propre à la diapositive))');
    expect(() => planSlideOrder(current, ['a', 'a', 'a'], 2)).toThrow('au plus 2 diapositives');
  });
  it('verrou de duplication : types recopiables, puis motif par type (média lié, contrôle, graphique, partie inconnue)', () => {
    const rel = (t: string, external = false) => ({ type: `${R}/${t}`, external });
    expect(slideCopyLock([rel('slideLayout'), rel('notesSlide'), rel('image'), rel('hyperlink', true), rel('slide')])).toBeNull();
    expect(slideCopyLock([rel('image', true)])).toBe(COPY_LOCK_LINKED_MEDIA);
    expect(slideCopyLock([rel('control')])).toBe(COPY_LOCK_CONTROL);
    expect(slideCopyLock([rel('chart'), rel('chart')])).toBe(COPY_LOCK_CHART);
    expect(slideCopyLock([rel('tags')])).toBe('partie inconnue (tags)');
    expect(slideCopyLock([rel('video'), rel('oleObject')])).toBe('vidéo ou son, objet incorporé');
  });
});

describe('présentation reçue : lecture du verrou de duplication', () => {
  it('diapositive 2 (graphique) verrouillée avec son motif ; 1 et 3 se dupliquent ; perte dite', () => {
    const { slides, losses } = readNativeSlides(recu());
    expect(slides.map((s) => s.copyLock)).toEqual([null, COPY_LOCK_CHART, null]);
    expect(losses.join('\n')).toContain('1 diapositive ne se duplique pas ici (motif sur chacune) ; elle se déplace et se retire comme les autres.');
    expect(losses.join('\n')).not.toMatch(/\(s\)/);
  });
});

describe('réordonner', () => {
  it('seul sldIdLst change : diapositives, notes, médias et relations des diapositives restent à l’octet', () => {
    const src = recu();
    const out = editNativeSlides(src, [], [S3, S1, S2]);
    expect(texts(out)).toEqual([texts(src)[2], 'Lancement du portail', 'Avancement des lots']);
    const changed = out.filter((e) => !src.find((x) => x.name === e.name)?.data.equals(e.data)).map((e) => e.name);
    expect(changed).toEqual(['ppt/presentation.xml']);
    expect(names(out).sort()).toEqual(names(src).sort());
    // Notes suivies par relation : la diapositive 2 (ancienne 1) garde ses notes ; la masquée (première) aussi.
    expect(readNativeSlides(reread(out)).slides.map((s) => s.notes.map((p) => p.text))).toEqual([['Note de la diapositive masquée'], ['Rappeler la date de mise en service', 'Remercier Claire'], []]);
  });
});

describe('dupliquer', () => {
  it('copie de la diapositive 1 : nouvelle partie à l’octet, notes recopiées et renvoyées vers la copie, image partagée, types déclarés', () => {
    const src = recu();
    const out = editNativeSlides(src, [], [S1, S1, S2, S3]);
    expect(part(out, 'ppt/slides/slide4.xml')).toBe(part(src, S1));
    const rels4 = part(out, 'ppt/slides/_rels/slide4.xml.rels')!;
    expect(rels4).toContain('Target="../notesSlides/notesSlide3.xml"');
    expect(rels4).toContain('Target="../media/image1.png"');
    expect(part(out, 'ppt/notesSlides/notesSlide3.xml')).toBe(part(src, 'ppt/notesSlides/notesSlide2.xml'));
    expect(part(out, 'ppt/notesSlides/_rels/notesSlide3.xml.rels')).toContain('Target="../slides/slide4.xml"');
    // L'original renvoie toujours à ses propres notes.
    expect(part(out, 'ppt/slides/_rels/slide1.xml.rels')).toBe(part(src, 'ppt/slides/_rels/slide1.xml.rels'));
    expect(part(out, 'ppt/notesSlides/_rels/notesSlide2.xml.rels')).toBe(part(src, 'ppt/notesSlides/_rels/notesSlide2.xml.rels'));
    const types = part(out, '[Content_Types].xml')!;
    expect(types).toContain('<Override PartName="/ppt/slides/slide4.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>');
    expect(types).toContain('<Override PartName="/ppt/notesSlides/notesSlide3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>');
    const pres = part(out, 'ppt/presentation.xml')!;
    expect(pres).toContain('<p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="259" r:id="rId5"/><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst>');
    expect(part(out, 'ppt/_rels/presentation.xml.rels')).toContain('<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide4.xml"/>');
    const read = readNativeSlides(reread(out)).slides;
    expect(read.map((s) => s.paragraphs[0]?.text)).toEqual(['Lancement du portail', 'Lancement du portail', 'Avancement des lots', read[3]!.paragraphs[0]?.text]);
    expect(read[1]!.notes.map((p) => p.text)).toEqual(['Rappeler la date de mise en service', 'Remercier Claire']);
    expect(slideNotes(fileOf(out)).slice(0, 2)).toEqual(['Rappeler la date de mise en service\nRemercier Claire', 'Rappeler la date de mise en service\nRemercier Claire']);
  });

  it('identifiant de création PowerPoint (p14:creationId) tiré de nouveau pour la copie ; le reste de la diapositive à l’octet', () => {
    const P14 = 'xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"';
    const withId = recu().map((e) => (e.name === S1 ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('</p:sld>', `<p:extLst><p:ext uri="{BB962C8B-B14F-4D97-AF65-F5344CB8AC3E}"><p14:creationId ${P14} val="123"/></p:ext></p:extLst></p:sld>`)) } : e));
    const out = editNativeSlides(withId, [], [S1, S1, S2, S3]);
    const copy = part(out, 'ppt/slides/slide4.xml')!;
    expect(part(out, S1)).toContain('val="123"');
    expect(copy).not.toContain('val="123"');
    expect(copy.replace(/val="\d+"/, 'val="123"')).toBe(part(withId, S1));
  });

  it('nom neuf : une partie _rels orpheline du même nom n’est pas reprise', () => {
    const orphan = [...recu(), { name: 'ppt/slides/_rels/slide4.xml.rels', data: Buffer.from('<Relationships/>') }];
    const out = editNativeSlides(orphan, [], [S1, S1, S2, S3]);
    expect(names(out)).toContain('ppt/slides/slide5.xml');
    expect(part(out, 'ppt/slides/_rels/slide4.xml.rels')).toBe('<Relationships/>');
  });

  it('texte corrigé et copie dans le même enregistrement : la copie porte le texte corrigé', () => {
    const out = editNativeSlides(recu(), [{ part: S1, paragraph: 0, text: 'Ouverture du portail' }], [S1, S2, S3, S1]);
    expect(texts(out).slice(0, 1)).toEqual(['Ouverture du portail']);
    expect(texts(out)[3]).toBe('Ouverture du portail');
  });

  it('refus motivé : diapositive à graphique ; média lié ; rien d’écrit', () => {
    expect(() => editNativeSlides(recu(), [], [S1, S2, S2, S3])).toThrow('Ordre des diapositives refusé : la diapositive 2 ne se duplique pas dans Project OS (graphique (partie propre à la diapositive)). Rien n’a été enregistré.');
    const linked = recu().map((e) => (e.name === 'ppt/slides/_rels/slide3.xml.rels' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('</Relationships>', `<Relationship Id="rIdV" Type="${R}/video" Target="file:///C:/film.mp4" TargetMode="External"/></Relationships>`)) } : e));
    expect(slideCopyLocks(linked).get(S3)).toBe(COPY_LOCK_LINKED_MEDIA);
    expect(() => editNativeSlides(linked, [], [S1, S2, S3, S3])).toThrow('média lié');
  });
});

describe('retirer', () => {
  it('diapositive 1 retirée : sa partie, ses relations, ses notes et son image (qu’elle seule portait) sont retirées avec leurs types', () => {
    const src = recu();
    const out = editNativeSlides(src, [], [S2, S3]);
    for (const n of [S1, 'ppt/slides/_rels/slide1.xml.rels', 'ppt/notesSlides/notesSlide2.xml', 'ppt/notesSlides/_rels/notesSlide2.xml.rels', 'ppt/media/image1.png']) expect(names(out), n).not.toContain(n);
    const types = part(out, '[Content_Types].xml')!;
    expect(types).not.toContain('/ppt/slides/slide1.xml');
    expect(types).not.toContain('/ppt/notesSlides/notesSlide2.xml');
    expect(part(out, 'ppt/_rels/presentation.xml.rels')).not.toContain('slides/slide1.xml');
    expect(part(out, 'ppt/presentation.xml')).toContain('<p:sldIdLst><p:sldId id="257" r:id="rId3"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst>');
    // Graphique, son classeur, masque, thème : gardés à l'octet.
    for (const n of ['ppt/charts/chart1.xml', 'ppt/embeddings/Classeur_Microsoft_Excel.xlsx', 'ppt/slideMasters/slideMaster1.xml', 'ppt/theme/theme1.xml', S2, S3]) expect(part(out, n), n).toBe(part(src, n));
    expect(readNativeSlides(reread(out)).slides).toHaveLength(2);
  });

  it('déclaration de type écrite dans une autre casse : retirée avec la partie', () => {
    const cased = recu().map((e) => (e.name === '[Content_Types].xml' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('PartName="/ppt/slides/slide1.xml"', 'PartName="/PPT/Slides/Slide1.xml"')) } : e));
    expect(part(editNativeSlides(cased, [], [S2, S3]), '[Content_Types].xml')).not.toMatch(/\/ppt\/slides\/slide1\.xml/i);
  });

  it('image partagée avec une diapositive gardée : l’image reste', () => {
    const shared = recu().map((e) => (e.name === 'ppt/slides/_rels/slide3.xml.rels' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('</Relationships>', `<Relationship Id="rIdI" Type="${R}/image" Target="../media/image1.png"/></Relationships>`)) } : e));
    const out = editNativeSlides(shared, [], [S2, S3]);
    expect(names(out)).toContain('ppt/media/image1.png');
    expect(part(out, '[Content_Types].xml')).toContain('Extension="png"');
  });

  it('une partie déjà orpheline dans la version de départ est gardée telle quelle', () => {
    const orphan = [...recu(), { name: 'ppt/media/orpheline.png', data: Buffer.from('x') }];
    expect(names(editNativeSlides(orphan, [], [S2, S3]))).toContain('ppt/media/orpheline.png');
  });

  it('refus : présentation vidée ; diapositive visée par un lien d’une diapositive gardée ; paragraphe modifié d’une diapositive retirée', () => {
    expect(() => editNativeSlides(recu(), [], [])).toThrow('au moins une diapositive');
    const linked = recu().map((e) => (e.name === 'ppt/slides/_rels/slide2.xml.rels' ? { ...e, data: Buffer.from(e.data.toString('utf8').replace('</Relationships>', `<Relationship Id="rIdJ" Type="${R}/slide" Target="slide1.xml"/></Relationships>`)) } : e));
    expect(() => editNativeSlides(linked, [], [S2, S3])).toThrow('la diapositive 1 est la cible d’un lien de la diapositive 2');
    expect(() => editNativeSlides(recu(), [{ part: 'ppt/notesSlides/notesSlide2.xml', paragraph: 0, text: 'x' }], [S2, S3])).toThrow('appartient à une diapositive retirée');
  });

  it('aucun changement (même ordre, aucun texte) : refus « Aucune modification »', () => {
    expect(() => editNativeSlides(recu(), [], [S1, S2, S3])).toThrow('Aucune modification à enregistrer');
  });
});

describe('sections et diaporamas personnalisés', () => {
  const P14 = 'xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"';
  const withSections = () =>
    recu().map((e) =>
      e.name === 'ppt/presentation.xml'
        ? {
            ...e,
            data: Buffer.from(
              e.data
                .toString('utf8')
                .replace('<p:sldSz', '<p:custShowLst><p:custShow name="Court" id="0"><p:sldLst><p:sld r:id="rId2"/><p:sld r:id="rId4"/></p:sldLst></p:custShow></p:custShowLst><p:sldSz')
                .replace('</p:presentation>', `<p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"><p14:sectionLst ${P14}><p14:section name="Début" id="{A}"><p14:sldIdLst><p14:sldId id="256"/><p14:sldId id="257"/></p14:sldIdLst></p14:section><p14:section name="Fin" id="{B}"><p14:sldIdLst><p14:sldId id="258"/></p14:sldIdLst></p14:section></p14:sectionLst></p:ext></p:extLst></p:presentation>`),
            ),
          }
        : e,
    );
  it('copie rangée dans la section de son original ; retrait ôté des sections et du diaporama personnalisé', () => {
    const out = editNativeSlides(withSections(), [], [S1, S1, S2]);
    const pres = part(out, 'ppt/presentation.xml')!;
    expect(pres).toContain('<p14:section name="Début" id="{A}"><p14:sldIdLst><p14:sldId id="256"/><p14:sldId id="259"/><p14:sldId id="257"/></p14:sldIdLst></p14:section><p14:section name="Fin" id="{B}"><p14:sldIdLst/></p14:section>');
    expect(pres).toContain('<p:sldLst><p:sld r:id="rId2"/></p:sldLst>');
  });
  it('réordonner à l’intérieur d’une section : accepté ; couper une section : refusé', () => {
    expect(() => editNativeSlides(withSections(), [], [S2, S1, S3])).not.toThrow();
    expect(() => editNativeSlides(withSections(), [], [S1, S3, S2])).toThrow('rangée en sections');
  });
});

describe('diaporama du produit (point d’avancement, image comprise)', () => {
  it('aucune diapositive verrouillée pour la duplication ; copie et retrait relus par le lecteur commun', () => {
    const slides: DeckSlide[] = [
      { kind: 'title', title: 'PRJ-01 — Portail', subtitle: 'Point du 03/12/2026', notes: 'Accueillir le comité' },
      { kind: 'image', title: 'Photo du chantier', image: PNG, alt: 'Salle équipée' },
      { kind: 'bullets', title: 'Faits marquants', items: ['Recette terminée'] },
    ];
    const entries: Entry[] = buildDeckParts(slides).map((p) => ({ name: p.name, data: 'text' in p ? Buffer.from(p.text, 'utf8') : Buffer.from(p.bytes) }));
    expect(entries.some((e) => e.name.startsWith('ppt/media/'))).toBe(true);
    const src = reread(entries);
    const read = readNativeSlides(src).slides;
    expect(read.every((s) => s.copyLock === null)).toBe(true);
    const order = read.map((s) => s.part);
    const out = editNativeSlides(src, [], [order[0]!, order[0]!, ...order.slice(2)]);
    const again = readNativeSlides(reread(out)).slides;
    expect(again.map((s) => s.paragraphs[0]?.text)).toEqual([read[0]!.paragraphs[0]?.text, read[0]!.paragraphs[0]?.text, ...read.slice(2).map((s) => s.paragraphs[0]?.text)]);
    expect(again[1]!.notes.map((p) => p.text)).toEqual(['Accueillir le comité']);
  });
});
