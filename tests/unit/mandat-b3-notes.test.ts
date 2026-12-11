/**
 * Mandat D-288, tranche b3-notes (vague 10 ; L2bis-B4, B5, B6, B8, B10 ; limite « titre non reconnu » de deck-doc-g).
 *
 * - Titre : chaque diapositive produite porte son titre dans un espace réservé « titre » (masque et mise en page le déclarent),
 *   reconnu comme tel par l'éditeur Doc-G ; un diaporama sans option garde les mêmes parties qu'avant (ni notes, ni média).
 * - Notes de l'orateur (B10) : le chef de projet écrit une note par diapositive du point (clé stable) ; la provenance générée
 *   n'y est ajoutée que sur demande ; les notes sont relues et modifiables par l'éditeur des fichiers reçus.
 * - Frise des jalons (B5) : diapositive native (formes et textes, aucune image) tirée du cliché du point, paginée, jalons sans
 *   date dits ; méthode sans type « Jalon » dite.
 * - Images (B4, B6, B8) : placées après la diapositive choisie (ou la précédente présente), partie binaire, relation, texte de
 *   remplacement ; image refusée nommée (format, taille), rien produit.
 * - Paramètres de `report.exportDeck` : clés, bornes et refus.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { nativePresentationEntries, readNativeSlides } from '../../src/backend/modules/documents/pptx';
import { packageBytes } from '../../src/backend/modules/documents/package';
import { reportParams, REPORT_DECK_IMAGES_MAX, REPORT_DECK_SLIDE_KEYS, type ReportSnapshotItem } from '../../src/core/contracts/api/reports';
import { buildCommunicationContext } from '../../src/core/communications';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { parseXml } from '../../src/core/documents/xml';
import { drawingParagraphTexts } from '../../src/core/presentations/drawingml';
import { buildDeck, buildDeckParts, DECK_IMAGES_MAX, DECK_MILESTONES_PER_SLIDE, type DeckMediaPart, type DeckPart, type DeckSlide } from '../../src/core/presentations/deck-build';
import { readSlideText } from '../../src/core/presentations/slide-text';
import { MILESTONE_FRISE_TITLE, pointMilestones, REPORT_DECK_SLIDE_LABELS, reportDeckSlides, type ReportDeckInput } from '../../src/core/reports';
import { STORED_JPEG_PASTED, STORED_PNG_PASTED } from '../fixtures/tableau-blanc/images-rangees';

const b64 = (s: string) => Uint8Array.from(Buffer.from(s, 'base64'));
const PNG = b64(STORED_PNG_PASTED);
const JPEG = b64(STORED_JPEG_PASTED);

const base = {
  projectName: 'Tablettes',
  today: '2026-12-03',
  calendarOf: null,
  cockpit: { progress: [], overdue: [], blocked: [], nextAction: null, pendingDecisions: [], nextMeeting: null },
};
const context = buildCommunicationContext({ ...base, report: { weather: '⛅ À surveiller (point du 01/12/2026)', weatherNote: 'Comité jeudi', since: [], sinceEmpty: 'Premier point.', gaps: [] } });
const input = (over: Partial<ReportDeckInput> = {}): ReportDeckInput => ({ projectLabel: 'TAB — Tablettes', reportDate: '2026-12-01', context, overdue: [], pointValues: true, ...over });

const slidesOf = (parts: (DeckPart | DeckMediaPart)[]) =>
  parts
    .filter((p): p is DeckPart => /^ppt\/slides\/slide\d+\.xml$/.test(p.name) && 'text' in p)
    .sort((a, b) => Number(/(\d+)\.xml$/.exec(a.name)![1]) - Number(/(\d+)\.xml$/.exec(b.name)![1]));
const partText = (parts: (DeckPart | DeckMediaPart)[], name: string) => (parts.find((p) => p.name === name) as DeckPart | undefined)?.text;

const dir = mkdtempSync(join(tmpdir(), 'mandat-b3-notes-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const fileOf = (parts: (DeckPart | DeckMediaPart)[]) => {
  const file = join(dir, `d-${Math.random().toString(16).slice(2)}.pptx`);
  writeFileSync(file, packageBytes(parts.map((p) => ({ name: p.name, data: 'bytes' in p ? Buffer.from(p.bytes) : Buffer.from(p.text, 'utf8') }))));
  return file;
};

describe('titre : espace réservé « titre » (accessibilité, mode plan)', () => {
  const parts = buildDeck(reportDeckSlides(input()));
  it('chaque diapositive porte exactement un espace réservé « titre », dont le texte est le titre de la diapositive', () => {
    const expected = reportDeckSlides(input()).map((s) => s.title);
    const slides = slidesOf(parts);
    expect(slides).toHaveLength(expected.length);
    slides.forEach((s, i) => {
      const titles = readSlideText(parseXml(s.text), 'slide').filter((p) => p.title);
      expect(titles.map((p) => p.text), s.name).toEqual([expected[i]]);
      expect(s.text.match(/<p:ph type="title"\/>/g), s.name).toHaveLength(1);
      expect(s.text, s.name).not.toContain('name="Titre"/><p:cNvSpPr txBox="1"/>');
    });
  });

  it('le masque et la mise en page déclarent l’espace réservé « titre »', () => {
    expect(partText(parts, 'ppt/slideMasters/slideMaster1.xml')).toContain('<p:ph type="title"/>');
    expect(partText(parts, 'ppt/slideLayouts/slideLayout1.xml')).toContain('<p:ph type="title"/>');
    expect(partText(parts, 'ppt/slideLayouts/slideLayout1.xml')).toContain('type="titleOnly"');
  });

  it('sans option : mêmes parties qu’avant (aucune note, aucun média), mêmes textes dans le même ordre', () => {
    const names = parts.map((p) => p.name);
    expect(names.some((n) => n.startsWith('ppt/notes') || n.startsWith('ppt/media/') || n.includes('theme2'))).toBe(false);
    expect(slidesOf(parts).map((s) => drawingParagraphTexts(parseXml(s.text))[0])).toEqual(reportDeckSlides(input()).map((s) => s.title));
    expect(reportDeckSlides(input()).every((s) => s.notes === undefined)).toBe(true);
  });

  it('sans option : identique à l’octet au paquet de la base (d72e199c), une fois la forme du titre, le masque et la mise en page mis à part', () => {
    // Paquet écrit par l'écrivain de la base pour la même entrée (relevé par un essai jetable dans un arbre de la base, gardé tel quel).
    const fixture = JSON.parse(readFileSync(join(__dirname, '../fixtures/mandat-b3-notes-base-deck.json'), 'utf8')) as { base: string; parts: DeckPart[] };
    expect(fixture.base).toBe('d72e199c8efedb4f510ef0b6247fe6b9265a2842');
    const NEW_TITLE = '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr>';
    const OLD_TITLE = '<p:cNvSpPr txBox="1"/><p:nvPr/>';
    const changed = new Set(['ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml']);
    expect(parts.map((p) => p.name)).toEqual(fixture.parts.map((p) => p.name));
    parts.forEach((p, i) => {
      if (changed.has(p.name)) return;
      const text = (p as DeckPart).text;
      const back = /^ppt\/slides\/slide\d+\.xml$/.test(p.name) ? text.split(NEW_TITLE).join(OLD_TITLE) : text;
      expect(back, p.name).toBe(fixture.parts[i]!.text);
    });
  });

  it('l’éditeur des fichiers reçus reconnaît le titre (« Titre de la diapositive N ») et le laisse modifiable', () => {
    const { slides } = readNativeSlides(nativePresentationEntries(fileOf(parts)));
    for (const s of slides) {
      const t = s.paragraphs.filter((p) => p.title);
      expect(t).toHaveLength(1);
      expect(t[0]!.locked).toBeNull();
    }
  });
});

describe('notes de l’orateur écrites par le chef de projet (B10)', () => {
  it('une note par diapositive, par sa clé ; les autres diapositives sans note ; aucune provenance sans demande', () => {
    const slides = reportDeckSlides(input({ notes: { meteo: 'Insister sur le commentaire\nDemander l’arbitrage', ecarts: 'Écart de deux semaines sur la recette' } }));
    const byTitle = new Map(slides.map((s) => [s.title, s.notes]));
    expect(byTitle.get('Météo')).toBe('Insister sur le commentaire\nDemander l’arbitrage');
    expect(byTitle.get('Écarts')).toBe('Écart de deux semaines sur la recette');
    expect(slides.filter((s) => s.notes !== undefined)).toHaveLength(2);
  });

  it('avec la provenance demandée : la note du chef de projet d’abord, puis la provenance générée', () => {
    const slides = reportDeckSlides(input({ speakerNotes: true, notes: { decisions: 'Arbitrage attendu sur le lot 2' } }));
    const d = slides.find((s) => s.title === 'Décisions attendues')!;
    expect(d.notes!.split('\n')[0]).toBe('Arbitrage attendu sur le lot 2');
    expect(d.notes).toContain('Données du point d’avancement du 01/12/2026.');
    expect(slides.every((s) => (s.notes ?? '').length > 0)).toBe(true);
  });

  it('une note vide ou faite d’espaces ne pose aucune note', () => {
    const slides = reportDeckSlides(input({ notes: { meteo: '  \n ' } }));
    expect(slides.every((s) => s.notes === undefined)).toBe(true);
  });

  it('notes écrites en parties notesSlide, relues et modifiables par l’éditeur des fichiers reçus', () => {
    const parts = buildDeck(reportDeckSlides(input({ notes: { titre: 'Accueillir le comité', meteo: 'Insister sur le commentaire' } })));
    const { slides } = readNativeSlides(nativePresentationEntries(fileOf(parts)));
    expect(slides[0]!.notes.map((p) => p.text)).toEqual(['Accueillir le comité']);
    expect(slides[1]!.notes.map((p) => p.text)).toEqual(['Insister sur le commentaire']);
    expect(slides.slice(2).every((s) => s.notes.length === 0)).toBe(true);
    expect(slides.flatMap((s) => s.notes).every((p) => p.locked === null)).toBe(true);
  });

  it('les libellés de l’écran couvrent toutes les clés du contrat, dans l’ordre du diaporama', () => {
    expect(Object.keys(REPORT_DECK_SLIDE_LABELS)).toEqual([...REPORT_DECK_SLIDE_KEYS]);
    expect(REPORT_DECK_SLIDE_LABELS.meteo).toBe('Météo');
    expect(REPORT_DECK_SLIDE_LABELS.jalons).toBe(MILESTONE_FRISE_TITLE);
  });
});

/** Méthode d'essai : un type « Jalon » (trait `milestone`, rôle `date`) et un type « Action ». */
const DEF = {
  objectTypes: [
    { key: 'jalon', label: 'Jalon', traits: ['milestone'], roles: { date: 'date' }, fields: [] },
    { key: 'action', label: 'Action', traits: ['action'], roles: { due: 'echeance' }, fields: [] },
  ],
} as unknown as MethodDefinition;
const snap = (over: Partial<ReportSnapshotItem> & { id: string }): ReportSnapshotItem => ({ ref: over.id.toUpperCase(), title: `Jalon ${over.id}`, typeKey: 'jalon', category: 'todo', due: '2026-12-15', ...over });

describe('frise des jalons (B5)', () => {
  it('jalons du cliché du point : type « Jalon » seulement, annulés exclus, triés par date ; sans date comptés à part', () => {
    const m = pointMilestones(DEF, [
      snap({ id: 'j2', due: '2027-01-12', title: 'Mise en service' }),
      snap({ id: 'j1', due: '2026-12-15', title: 'Recette', category: 'done' }),
      snap({ id: 'j3', due: null }),
      snap({ id: 'j4', category: 'cancelled' }),
      snap({ id: 'a1', typeKey: 'action', due: '2026-12-10' }),
    ]);
    expect(m.hasType).toBe(true);
    expect(m.items.map((i) => [i.ref, i.label, i.date, i.reached])).toEqual([
      ['J1', 'Recette', '2026-12-15', true],
      ['J2', 'Mise en service', '2027-01-12', false],
    ]);
    expect(m.undated).toBe(1);
  });

  it('diapositive native après « Prochaines échéances » : dates, intitulés, atteint ou prévu, aucune image', () => {
    const m = pointMilestones(DEF, [snap({ id: 'j1', due: '2026-12-15', title: 'Recette', category: 'done' }), snap({ id: 'j2', due: '2027-01-12', title: 'Mise en service' }), snap({ id: 'j3', due: null })]);
    const slides = reportDeckSlides(input({ milestones: m }));
    const i = slides.findIndex((s) => s.title === MILESTONE_FRISE_TITLE);
    expect(slides[i - 1]!.title).toBe('Prochaines échéances');
    const parts = buildDeckParts(slides);
    expect(parts.some((p) => p.name.startsWith('ppt/media/'))).toBe(false);
    const xml = slidesOf(parts)[i]!.text;
    const texts = drawingParagraphTexts(parseXml(xml));
    expect(texts[0]).toBe(MILESTONE_FRISE_TITLE);
    expect(texts).toEqual(expect.arrayContaining(['15/12/2026', 'J1 — Recette', 'Atteint', '12/01/2027', 'J2 — Mise en service', 'Prévu', '1 jalon sans date, absent de la frise.']));
    expect(xml).toContain('prst="diamond"');
  });

  it(`plus de ${DECK_MILESTONES_PER_SLIDE} jalons : suite sur une diapositive suivante`, () => {
    const many = Array.from({ length: DECK_MILESTONES_PER_SLIDE + 2 }, (_, k) => snap({ id: `j${k + 10}`, due: `2027-02-${String(k + 10).padStart(2, '0')}` }));
    const slides = slidesOf(buildDeckParts(reportDeckSlides(input({ milestones: pointMilestones(DEF, many) }))));
    const titles = slides.map((s) => drawingParagraphTexts(parseXml(s.text))[0]);
    expect(titles).toContain(MILESTONE_FRISE_TITLE);
    expect(titles).toContain(`${MILESTONE_FRISE_TITLE} (suite)`);
  });

  it('aucun jalon, ou méthode sans type « Jalon » : dit sur la diapositive', () => {
    const none = slidesOf(buildDeckParts(reportDeckSlides(input({ milestones: pointMilestones(DEF, []) }))));
    expect(none.map((s) => drawingParagraphTexts(parseXml(s.text))).find((t) => t[0] === MILESTONE_FRISE_TITLE)).toEqual([MILESTONE_FRISE_TITLE, 'Aucun jalon daté au jour du point.']);
    const noType = pointMilestones({ objectTypes: [] } as unknown as MethodDefinition, []);
    expect(noType.hasType).toBe(false);
    const t = slidesOf(buildDeckParts(reportDeckSlides(input({ milestones: noType })))).map((s) => drawingParagraphTexts(parseXml(s.text))).find((x) => x[0] === MILESTONE_FRISE_TITLE);
    expect(t![1]).toContain('aucun type « Jalon »');
  });
});

describe('images : graphique, photo, schéma (B4, B6, B8)', () => {
  it('placées après la diapositive choisie ; clé absente du diaporama : après la précédente présente', () => {
    const slides = reportDeckSlides(
      input({
        images: [
          { after: 'avancement', title: 'Budget du projet', image: PNG, alt: 'Graphique des totaux du budget', caption: 'Budget relu le 03/12/2026' },
          { after: 'indicateurs', title: 'Photo du chantier', image: JPEG, alt: 'Salle équipée de tablettes' },
          { after: 'pieces', title: 'Schéma du réseau', image: PNG, alt: 'Schéma du réseau des tablettes' },
        ],
      }),
    );
    const titles = slides.map((s) => s.title);
    expect(titles.slice(titles.indexOf('Avancement'), titles.indexOf('Avancement') + 3)).toEqual(['Avancement', 'Budget du projet', 'Photo du chantier']);
    expect(titles.at(-1)).toBe('Schéma du réseau');
  });

  it('paquet : parties binaires, types de contenu, relation, texte de remplacement, légende', () => {
    const parts = buildDeckParts(reportDeckSlides(input({ images: [{ after: 'meteo', title: 'Photo du chantier', image: JPEG, alt: 'Salle équipée', caption: 'Prise le 02/12/2026' }] })));
    const media = parts.filter((p): p is DeckMediaPart => 'bytes' in p);
    expect(media).toHaveLength(1);
    expect(media[0]!.name).toBe('ppt/media/image3.jpeg');
    expect(Buffer.from(media[0]!.bytes).equals(Buffer.from(JPEG))).toBe(true);
    expect(partText(parts, '[Content_Types].xml')).toContain('<Default Extension="jpeg" ContentType="image/jpeg"/>');
    expect(partText(parts, 'ppt/slides/_rels/slide3.xml.rels')).toContain('Target="../media/image3.jpeg"');
    const xml = partText(parts, 'ppt/slides/slide3.xml')!;
    expect(xml).toContain('descr="Salle équipée"');
    expect(drawingParagraphTexts(parseXml(xml))).toEqual(['Photo du chantier', 'Prise le 02/12/2026']);
  });

  it('image refusée nommée (format, taille) : rien n’est produit', () => {
    const text = new TextEncoder().encode('ceci n’est pas une image');
    expect(() => buildDeckParts(reportDeckSlides(input({ images: [{ after: 'meteo', title: 'Photo du chantier', image: text, alt: 'x' }] })))).toThrow(/Image de la diapositive « Photo du chantier » refusée : .*Rien n’a été produit\./);
    const big = new Uint8Array(1024 * 1024 + 1);
    big.set(PNG);
    expect(() => buildDeckParts(reportDeckSlides(input({ images: [{ after: 'meteo', title: 'Grand graphique', image: big, alt: 'x' }] })))).toThrow(/« Grand graphique » refusée : .*Mio/);
  });
});

describe('paramètres de report.exportDeck', () => {
  const schema = reportParams['report.exportDeck'];
  const ok = { projectId: 'p1', reportId: 'r1', targetPath: 'C:\\comite.pptx' };
  it('sans option : accepté comme avant', () => {
    expect(schema.safeParse(ok).success).toBe(true);
  });
  it('notes, provenance, frise et images acceptées ; bornes reprises de l’écrivain', () => {
    expect(REPORT_DECK_IMAGES_MAX).toBe(DECK_IMAGES_MAX);
    const deck = { provenanceNotes: true, milestones: true, notes: [{ slide: 'meteo', text: 'Insister' }], images: [{ after: 'avancement', title: 'Budget', alt: 'Graphique', data: STORED_PNG_PASTED }] };
    expect(schema.safeParse({ ...ok, deck }).success).toBe(true);
  });
  it('refus : clé inconnue, note en double, texte de remplacement vide, trop d’images', () => {
    expect(schema.safeParse({ ...ok, deck: { notes: [{ slide: 'inconnue', text: 'x' }] } }).success).toBe(false);
    expect(schema.safeParse({ ...ok, deck: { notes: [{ slide: 'meteo', text: 'a' }, { slide: 'meteo', text: 'b' }] } }).success).toBe(false);
    expect(schema.safeParse({ ...ok, deck: { images: [{ after: 'meteo', title: 'Photo', alt: ' ', data: STORED_PNG_PASTED }] } }).success).toBe(false);
    const img = { after: 'meteo', title: 'Photo', alt: 'Photo', data: STORED_PNG_PASTED };
    expect(schema.safeParse({ ...ok, deck: { images: Array.from({ length: REPORT_DECK_IMAGES_MAX + 1 }, () => img) } }).success).toBe(false);
  });
});
