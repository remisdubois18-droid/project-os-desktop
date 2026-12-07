/**
 * BAO-7, étape 4, résultat 13 : écrivain de présentation minimal (`src/core/presentations/deck-build.ts`). Le paquet est relu
 * par les lecteurs du produit : textes des diapositives (`drawingParagraphTexts`), contenu actif nul (`findActiveContent`),
 * **aucun repère** FMT-PPTX (`readPresentationMarkers` refuse : rien à relire) ; textes avec `<`, `&`, `"` échappés ; liste
 * longue paginée ; aucune métadonnée, aucune image, aucun lien externe ; diapositives du rapport tirées du contexte des
 * communications (valeurs absentes « à compléter »).
 */
import { describe, expect, it } from 'vitest';
import { findActiveContent } from '../../src/core/documents/active-content';
import { readPresentationMarkers } from '../../src/core/documents/pptx-divergence';
import { parseXml } from '../../src/core/documents/xml';
import { drawingParagraphTexts } from '../../src/core/presentations/drawingml';
import { buildDeck, DECK_BULLETS_PER_SLIDE, type DeckSlide } from '../../src/core/presentations/deck-build';
import { buildCommunicationContext } from '../../src/core/communications';
import { reportDeckSlides } from '../../src/core/reports';
import * as deckModule from '../../src/core/presentations/deck-build';
import * as reportsModule from '../../src/core/reports';
import { exif, jpeg, png, pngChunk } from '../fixtures/tableau-blanc/images';
import { STORED_JPEG_PASTED, STORED_PNG_PASTED } from '../fixtures/tableau-blanc/images-rangees';

const HOSTILE = 'Lot <b>2</b> & "fournisseur"';
const SLIDES: DeckSlide[] = [
  { kind: 'title', title: `Alpha — ${HOSTILE}`, subtitle: 'Point du 19/11/2026' },
  { kind: 'bullets', title: 'Fait depuis le dernier point', items: Array.from({ length: DECK_BULLETS_PER_SLIDE + 3 }, (_, i) => `Terminé : A-${i + 1} — ${HOSTILE}`) },
  { kind: 'table', title: 'Retards', columns: ['Réf.', 'Titre', 'Échéance'], rows: [['A-1', HOSTILE, '06/01/2020']] },
  { kind: 'bullets', title: 'Décisions attendues', items: [], empty: 'Aucune décision en attente.' },
];
const slideTexts = (parts: { name: string; text: string }[]) =>
  parts
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p.name))
    .sort((a, b) => Number(/(\d+)\.xml$/.exec(a.name)![1]) - Number(/(\d+)\.xml$/.exec(b.name)![1]))
    .map((p) => drawingParagraphTexts(parseXml(p.text)));

describe('BAO-7 — écrivain de présentation', () => {
  const parts = buildDeck(SLIDES);
  it('paquet minimal : types, relations, présentation, masque, mise en page, thème, une partie par diapositive ; aucune métadonnée ni image', () => {
    const names = parts.map((p) => p.name);
    expect(names[0]).toBe('[Content_Types].xml');
    for (const n of ['_rels/.rels', 'ppt/presentation.xml', 'ppt/_rels/presentation.xml.rels', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/theme/theme1.xml'])
      expect(names).toContain(n);
    expect(names.some((n) => n.startsWith('docProps/') || n.startsWith('ppt/media/'))).toBe(false);
    expect(parts.find((p) => p.name === 'ppt/slideMasters/_rels/slideMaster1.xml.rels')?.text).toContain('../theme/theme1.xml');
    const all = parts.map((p) => p.text).join('');
    expect(all).not.toMatch(/TargetMode="External"|https?:\/\/(?!schemas\.openxmlformats\.org)/);
    for (const p of parts) expect(() => parseXml(p.text), p.name).not.toThrow();
  });

  it('relu par le lecteur des présentations : textes dans l’ordre, liste longue sur deux diapositives, échappement', () => {
    const texts = slideTexts(parts);
    expect(texts).toHaveLength(5);
    expect(texts[0]).toEqual([`Alpha — ${HOSTILE}`, 'Point du 19/11/2026']);
    expect(texts[1]![0]).toBe('Fait depuis le dernier point');
    expect(texts[1]).toHaveLength(1 + DECK_BULLETS_PER_SLIDE);
    expect(texts[2]![0]).toBe('Fait depuis le dernier point (suite)');
    expect(texts[2]).toHaveLength(1 + 3);
    expect(texts[3]).toEqual(['Retards', 'Réf.', 'Titre', 'Échéance', 'A-1', HOSTILE, '06/01/2020']);
    expect(texts[4]).toEqual(['Décisions attendues', 'Aucune décision en attente.']);
    expect(parts.map((p) => p.text).join('')).toContain('Lot &lt;b&gt;2&lt;/b&gt; &amp; &quot;fournisseur&quot;');
  });

  it('contenu actif nul ; aucun repère FMT-PPTX (rien à relire : la relecture refuse)', () => {
    expect(findActiveContent(parts.map((p) => ({ name: p.name, text: p.text })))).toEqual([]);
    const docs = parts.filter((p) => p.name.endsWith('.xml') && p.name.startsWith('ppt/slides/')).map((p) => ({ doc: parseXml(p.text), where: p.name }));
    expect(() => readPresentationMarkers(docs)).toThrow(/Aucun repère/);
  });
});

describe('BAO-7 — diapositives du rapport', () => {
  const base = {
    projectName: 'Alpha',
    today: '2026-11-19',
    calendarOf: null,
    cockpit: {
      progress: [{ typeKey: 'action', label: 'Actions', total: 2, done: 1, cancelled: 0, open: 1, ratio: 0.5 }],
      overdue: [{ id: 'a', ref: 'A-1', title: 'Relancer', typeLabel: 'Action', stateLabel: 'À faire', date: '2020-01-06', assignee: 'Zed' }],
      blocked: [],
      nextAction: null,
      pendingDecisions: [],
      nextMeeting: null,
    },
  };
  it('une diapositive par partie, dans l’ordre du rapport ; météo en symbole et mot ; absents « à compléter »', () => {
    const context = buildCommunicationContext({ ...base, report: { weather: '⛅ À surveiller (point du 19/11/2026)', weatherNote: 'Comité jeudi', since: [], sinceEmpty: 'Premier point : rien à comparer.', gaps: null } });
    const slides = reportDeckSlides({ projectLabel: 'Alpha', reportDate: '2026-11-19', context, overdue: base.cockpit.overdue });
    expect(slides.map((s) => s.title)).toEqual([
      'Alpha — Rapport d’avancement',
      'Météo',
      'Fait depuis le dernier point',
      'Avancement',
      'Retards',
      'Éléments bloqués',
      'Écarts',
      'Risques ouverts',
      'Décisions attendues',
      'Prochaines échéances',
    ]);
    expect(slides[0]).toMatchObject({ kind: 'title', subtitle: 'Point du 19/11/2026 · Météo : ⛅ À surveiller (point du 19/11/2026)' });
    expect(slides[1]).toMatchObject({ kind: 'bullets', items: ['⛅ À surveiller (point du 19/11/2026)', 'Comité jeudi'] });
    expect(slides[2]).toMatchObject({ kind: 'bullets', items: [], empty: 'Premier point : rien à comparer.' });
    expect(slides[4]).toMatchObject({ kind: 'table', columns: ['Réf.', 'Titre', 'Échéance', 'Responsable'], rows: [['A-1', 'Relancer', '06/01/2020', 'Zed']] });
    expect(slides[6]).toMatchObject({ kind: 'bullets', items: ['à compléter'] });
    expect(slides[9]).toMatchObject({ kind: 'bullets', items: ['Prochaine action : à compléter', 'Prochaine réunion : à compléter'] });
  });
});

describe('BAO-7 — bornes (relecture indépendante)', () => {
  it('liste et tableau longs bornés à 40 lignes avec « … et N autres » : aucune partie coupée par la borne des diapositives', async () => {
    const { reportDeckSlides, DECK_LIST_MAX } = await import('../../src/core/reports');
    const since = Array.from({ length: 3000 }, (_, i) => `Nouveau : A-${i} — Élément ${i}`);
    const overdue = Array.from({ length: 500 }, (_, i) => ({ id: `${i}`, ref: `A-${i}`, title: 't', typeLabel: 'Action', stateLabel: null, date: null, assignee: null }));
    const context = buildCommunicationContext({ projectName: 'Alpha', today: '2026-11-19', calendarOf: null, cockpit: { progress: [], overdue, blocked: [], nextAction: null, pendingDecisions: [], nextMeeting: null }, report: { weather: 'w', weatherNote: null, since, sinceEmpty: '', gaps: [] } });
    const slides = reportDeckSlides({ projectLabel: 'Alpha', reportDate: '2026-11-19', context, overdue });
    const fait = slides.find((s) => s.title === 'Fait depuis le dernier point') as { items: readonly string[] };
    expect(fait.items).toHaveLength(DECK_LIST_MAX + 1);
    expect(fait.items.at(-1)).toBe('… et 2960 autres (liste complète dans le rapport Word)');
    const texts = slideTexts(buildDeck(slides));
    expect(texts.at(-1)?.[0]).toBe('Prochaines échéances');
    expect(texts.some((t) => t[0] === 'Décisions attendues')).toBe(true);
  });

  it('taille de l’opération répliquée : un cliché de 5 000 éléments aux titres longs dépasse 4 Mo et est dit', async () => {
    const { reportRecordBytes, REPORT_MAX_REPLICATED_BYTES, reportTooLargeMessage } = await import('../../src/core/reports');
    const snapshot = Array.from({ length: 5000 }, (_, i) => ({ id: `id-${i}`, ref: `A-${i}`, title: 'é'.repeat(1000), typeKey: 'action', category: 'todo', due: null }));
    const bytes = reportRecordBytes({ projectId: 'p', reportDate: '2026-11-19', weather: 'good', weatherNote: '', snapshot, baselineId: null, budget: null });
    expect(bytes).toBeGreaterThan(REPORT_MAX_REPLICATED_BYTES);
    expect(reportRecordBytes({ snapshot: [] })).toBeLessThan(REPORT_MAX_REPLICATED_BYTES);
    expect(reportTooLargeMessage(bytes)).toMatch(/limite 4 Mo\) .*Rien n’a été enregistré\./);
  });
});

/**
 * Mandat D-288, tranche B-2 (L2bis-B3, B4 à B6, B8 à B10) : briques du diaporama. KPI daté (valeur, unité, date d'arrêté,
 * source), notes d'orateur en parties `notesSlide`, image PNG ou JPEG ré-encodée (règle du tableau blanc, stade `stored`),
 * décisions reliées à leur objet. Un diaporama sans notes ni image garde le paquet d'avant. Les nouvelles fonctions sont lues
 * par l'espace de noms : sur la base (sans elles), seuls ces essais rougissent.
 */
describe('Mandat B-2 — briques du diaporama', () => {
  const deckNs = deckModule as unknown as Record<string, unknown>;
  const reportsNs = reportsModule as unknown as Record<string, unknown>;
  type AnyPart = { name: string; text?: string; bytes?: Uint8Array };
  const buildDeckParts = (slides: unknown[]) => (deckNs.buildDeckParts as (s: unknown[]) => AnyPart[])(slides);
  const b64 = (s: string) => Uint8Array.from(Buffer.from(s, 'base64'));
  const textOf = (parts: AnyPart[], name: string) => parts.find((p) => p.name === name)?.text ?? '';
  const textsOf = (parts: AnyPart[]) => slideTexts(parts.filter((p): p is { name: string; text: string } => typeof p.text === 'string'));
  const base = {
    projectName: 'Alpha',
    today: '2026-12-07',
    calendarOf: null,
    cockpit: {
      progress: [{ typeKey: 'action', label: 'Actions', total: 3, done: 1, cancelled: 1, open: 1, ratio: 0.5 }],
      overdue: [],
      blocked: [],
      nextAction: null,
      pendingDecisions: [{ id: 'd1', ref: 'D-1', title: 'Choisir le <fournisseur>', typeLabel: 'Décision', stateLabel: 'À instruire', date: '2026-12-15', assignee: 'Direction' }],
      nextMeeting: null,
    },
    report: { weather: '☀ Bon', weatherNote: null, since: [], sinceEmpty: 'Premier point : rien à comparer.', gaps: null },
  };
  const deckOf = (over: Record<string, unknown> = {}) => {
    const context = buildCommunicationContext({ ...base, ...over } as Parameters<typeof buildCommunicationContext>[0]);
    return (reportsNs.reportDeckSlides as (i: unknown) => DeckSlide[])({
      projectLabel: 'Alpha',
      reportDate: '2026-11-19',
      context,
      overdue: [],
      ...('decisions' in over ? { decisions: over.decisions } : {}),
      ...('speakerNotes' in over ? { speakerNotes: over.speakerNotes } : {}),
    });
  };

  it('B3 : l’avancement est une tuile KPI datée (valeur, unité, détail, arrêté au jour de l’export, source)', () => {
    const slides = deckOf();
    expect(slides.map((s) => s.title)[3]).toBe('Avancement');
    expect(slides[3]).toMatchObject({ kind: 'kpi', value: '50', unit: '%', detail: '1 élément terminé sur 2', measuredOn: '2026-12-07', source: reportsNs.DECK_PROGRESS_SOURCE });
    const texts = textsOf(buildDeckParts(slides));
    expect(texts[3]).toEqual(['Avancement', '50 %', '1 élément terminé sur 2', 'Arrêté au 07/12/2026', `Source : ${String(reportsNs.DECK_PROGRESS_SOURCE)}`]);
  });

  it('B3 : valeur absente « à compléter », toujours datée ; date absente dite, jamais inventée', () => {
    const slides = deckOf({ cockpit: { ...base.cockpit, progress: [] } });
    expect(slides[3]).toMatchObject({ kind: 'kpi', value: 'à compléter', unit: undefined, measuredOn: '2026-12-07' });
    const noDate = buildDeckParts([{ kind: 'kpi', title: 'Budget consommé', value: '42', unit: 'k€', measuredOn: null, source: 'Saisie' }]);
    expect(textsOf(noDate)[0]).toEqual(['Budget consommé', '42 k€', 'Date de mesure : à compléter', 'Source : Saisie']);
  });

  it('B10 : notes d’orateur en parties notesSlide reliées (masque des notes, thème) ; jamais sur la diapositive', () => {
    const parts = buildDeckParts([
      { kind: 'title', title: 'Comité', notes: 'Accueillir les référents.\nRappeler l’ordre du jour & <les> "règles".' },
      { kind: 'bullets', title: 'Points', items: ['Un'] },
    ]);
    const names = parts.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['ppt/notesSlides/notesSlide1.xml', 'ppt/notesSlides/_rels/notesSlide1.xml.rels', 'ppt/notesMasters/notesMaster1.xml', 'ppt/notesMasters/_rels/notesMaster1.xml.rels', 'ppt/theme/theme2.xml']));
    expect(names).not.toContain('ppt/notesSlides/notesSlide2.xml');
    expect(textOf(parts, 'ppt/slides/_rels/slide1.xml.rels')).toContain('Target="../notesSlides/notesSlide1.xml"');
    expect(textOf(parts, 'ppt/slides/_rels/slide2.xml.rels')).not.toContain('notesSlide');
    expect(textOf(parts, 'ppt/notesSlides/_rels/notesSlide1.xml.rels')).toContain('Target="../slides/slide1.xml"');
    expect(textOf(parts, 'ppt/presentation.xml')).toMatch(/<p:sldMasterIdLst>.*<\/p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId5"\/><\/p:notesMasterIdLst><p:sldIdLst>/);
    expect(textOf(parts, 'ppt/_rels/presentation.xml.rels')).toContain('Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"');
    expect(textOf(parts, '[Content_Types].xml')).toContain('PartName="/ppt/notesSlides/notesSlide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"');
    expect(drawingParagraphTexts(parseXml(textOf(parts, 'ppt/notesSlides/notesSlide1.xml')))).toEqual(['Accueillir les référents.', 'Rappeler l’ordre du jour & <les> "règles".']);
    expect(textsOf(parts)[0]).toEqual(['Comité']);
    for (const p of parts) if (p.text !== undefined) expect(() => parseXml(p.text!), p.name).not.toThrow();
  });

  it('B10 : notes générées sur demande seulement (relecture, réserve 4) : par défaut, le diaporama de comité n’en porte aucune', () => {
    const slides = deckOf();
    expect(slides.map((s) => s.notes)).toEqual(Array.from({ length: 10 }, () => undefined));
    const parts = buildDeckParts(slides);
    expect(parts.map((p) => p.name).some((n) => /notes/i.test(n))).toBe(false);
    expect(deckOf({ speakerNotes: false }).every((s) => s.notes === undefined)).toBe(true);
  });

  it('B10 : la note des « Écarts » dit la vraie provenance (dates relues à l’export, budget au jour du point) — relecture, réserve 1', () => {
    const slides = deckOf({ speakerNotes: true, report: { ...base.report, gaps: ['Budget au 19/11/2026 : prévu 10 €, commandé 0 €, payé 0 €'] } });
    const gaps = slides.find((s) => s.title === 'Écarts')!;
    expect(gaps.notes).toBe('Écarts de dates relus à l’export, le 07/12/2026, par rapport à la référence du point ; budget au jour du point (19/11/2026).');
    expect(gaps.notes).not.toContain('Données du point');
  });

  it('B10 : le diaporama de comité porte, sur demande, des notes sur chaque diapositive (provenance et date) ; sans notes, le paquet d’avant', () => {
    const slides = deckOf({ speakerNotes: true });
    expect(slides.every((s) => typeof s.notes === 'string' && s.notes.length > 0)).toBe(true);
    expect(slides[3]!.notes).toContain('mesuré le 07/12/2026 (jour de l’export), et non au jour du point (19/11/2026)');
    const plain = buildDeck(SLIDES);
    expect(plain.map((p) => p.name).some((n) => /notes/i.test(n))).toBe(false);
    expect(textOf(plain, 'ppt/presentation.xml')).not.toContain('notesMasterIdLst');
    expect(buildDeckParts(SLIDES)).toEqual(plain);
  });

  it('B4, B5, B6, B8 : image PNG ou JPEG ré-encodée écrite en p:pic et partie média, proportions gardées, texte de remplacement', () => {
    const chart = b64(STORED_PNG_PASTED);
    const photo = b64(STORED_JPEG_PASTED);
    const parts = buildDeckParts([
      { kind: 'image', title: 'Budget', image: chart, alt: 'Graphique <budget> & "réalisé"', caption: 'Source : Project OS' },
      { kind: 'image', title: 'Chantier', image: photo, alt: 'Photo du chantier' },
    ]);
    const media = parts.filter((p) => p.name.startsWith('ppt/media/'));
    expect(media.map((p) => p.name)).toEqual(['ppt/media/image1.png', 'ppt/media/image2.jpeg']);
    expect(media[0]!.bytes).toEqual(chart);
    expect(media[1]!.bytes).toEqual(photo);
    const types = textOf(parts, '[Content_Types].xml');
    expect(types).toContain('<Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>');
    expect(textOf(parts, 'ppt/slides/_rels/slide1.xml.rels')).toContain('Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"');
    const slide1 = textOf(parts, 'ppt/slides/slide1.xml');
    expect(slide1).toContain('<a:blip r:embed="rId2"/>');
    expect(slide1).toContain('descr="Graphique &lt;budget&gt; &amp; &quot;réalisé&quot;"');
    const ext = /<p:pic>.*?<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(slide1)!;
    expect(Math.abs(Number(ext[1]) / Number(ext[2]) - 64 / 48)).toBeLessThan(0.001);
    expect(textsOf(parts)[0]).toEqual(['Budget', 'Source : Project OS']);
    expect(findActiveContent(parts.filter((p) => p.text !== undefined).map((p) => ({ name: p.name, text: p.text! })))).toEqual([]);
  });

  it('panne : image refusée (type par les octets, métadonnées, morceau étranger, trop d’images) ; rien n’est produit', () => {
    const one = (image: Uint8Array) => () => buildDeckParts([{ kind: 'title', title: 'T' }, { kind: 'image', title: 'Photo <x>', image, alt: 'p' }]);
    expect(one(new TextEncoder().encode('GIF89a……'))).toThrow(/Image de la diapositive « Photo <x> » refusée : seules les images PNG et JPEG.*Rien n’a été produit\./);
    expect(one(jpeg(40, 30, { extra: [exif()] }))).toThrow(/refusée/);
    expect(one(png(8, 8, { extra: [pngChunk('tEXt', [...new TextEncoder().encode('Author\u0000Bernard')])] }))).toThrow(/morceau « tEXt » non admis/);
    expect(one(png(5000, 1))).toThrow(/dimensions hors des bornes/);
    const many = Array.from({ length: Number(deckNs.DECK_IMAGES_MAX) + 1 }, () => ({ kind: 'image', title: 'G', image: png(4, 4), alt: 'g' }));
    expect(() => buildDeckParts(many)).toThrow(/21 images : 20 au plus\. Rien n’a été produit\./);
    expect(() => buildDeck([{ kind: 'image', title: 'G', image: png(4, 4), alt: 'g' } as DeckSlide])).toThrow(/buildDeckParts/);
  });

  it('B9 : décisions reliées à leur objet (référence, intitulé, statut, date, décideur) ; manquants « à compléter » ; liste d’avant sans objets', () => {
    const decisions = [...base.cockpit.pendingDecisions, { id: 'd2', ref: 'D-2', title: 'Valider le lot 2', typeLabel: 'Décision', stateLabel: null, date: null, assignee: null }];
    const slides = deckOf({ decisions });
    const slide = slides.find((s) => s.title === 'Décisions attendues')!;
    expect(slide).toMatchObject({ kind: 'decision', decisions: [{ id: 'd1', ref: 'D-1', label: 'Choisir le <fournisseur>', status: 'À instruire', date: '2026-12-15', decider: 'Direction' }, { id: 'd2', ref: 'D-2' }] });
    const texts = textsOf(buildDeckParts([slide]));
    expect(texts[0]).toEqual(['Décisions attendues', 'Réf.', 'Intitulé', 'Statut', 'Date', 'Décideur', 'D-1', 'Choisir le <fournisseur>', 'À instruire', '15/12/2026', 'Direction', 'D-2', 'Valider le lot 2', 'à compléter', 'à compléter', 'à compléter']);
    const many = Array.from({ length: 13 }, (_, i) => ({ id: `d${i}`, ref: `D-${i}`, label: 'x', status: 'À instruire', date: null, decider: null }));
    expect(textsOf(buildDeckParts([{ kind: 'decision', title: 'Décisions', decisions: many }])).map((t) => t[0])).toEqual(['Décisions', 'Décisions (suite)']);
    const before = deckOf().find((s) => s.title === 'Décisions attendues');
    expect(before).toMatchObject({ kind: 'bullets', items: ['D-1 — Choisir le <fournisseur> (le 15/12/2026 ; responsable : Direction)'] });
  });
  it('B9 : plus de 40 décisions — la coupe est dite sur la diapositive (ligne visible « … et N autres »), comme les listes et les retards — relecture, réserve 2', () => {
    const decisions = Array.from({ length: 45 }, (_, i) => ({ id: `d${i}`, ref: `D-${i + 1}`, title: `Décision ${i + 1}`, typeLabel: 'Décision', stateLabel: 'À instruire', date: null, assignee: null }));
    const slide = deckOf({ decisions }).find((s) => s.title === 'Décisions attendues')!;
    expect(slide).toMatchObject({ kind: 'decision' });
    expect((slide as { decisions: readonly unknown[] }).decisions).toHaveLength(Number(reportsNs.DECK_LIST_MAX));
    const texts = textsOf(buildDeckParts([slide]));
    expect(texts.map((t) => t[0])).toEqual(['Décisions attendues', 'Décisions attendues (suite)', 'Décisions attendues (suite)', 'Décisions attendues (suite)']);
    const all = texts.flat();
    expect(all).toContain('D-40');
    expect(all).not.toContain('D-41');
    // La ligne visible n'est écrite qu'une fois, après la dernière décision gardée.
    expect(texts[3]!.slice(-5)).toEqual(['…', 'et 5 autres (liste complète dans le rapport Word)', '', '', '']);
    expect(all.filter((t) => t.startsWith('et 5 autres'))).toHaveLength(1);
    // Même règle que les listes à puces (une seule phrase).
    const bullets = deckOf({ cockpit: { ...base.cockpit, pendingDecisions: decisions } }).find((s) => s.title === 'Décisions attendues')!;
    expect((bullets as unknown as { items: string[] }).items.at(-1)).toBe('… et 5 autres (liste complète dans le rapport Word)');
    // Exactement 40 : aucune ligne ajoutée.
    const forty = deckOf({ decisions: decisions.slice(0, 40) }).find((s) => s.title === 'Décisions attendues')!;
    expect(textsOf(buildDeckParts([forty])).flat()).not.toContain('…');
  });

  it('B4 à B8 : une image large ou haute tient dans la zone du corps (avec ou sans légende), centrée, proportions gardées — relecture, réserve 3', () => {
    const W = 12192000;
    const MARGIN = 457200;
    const BODY_Y = 365760 + 914400 + 91440;
    const BODY_BOTTOM = 6858000 - MARGIN;
    const CAPTION_H = 548640;
    for (const [w, h] of [
      [4000, 100],
      [100, 4000],
      [64, 48],
    ] as const) {
      for (const caption of [undefined, 'Légende']) {
        const parts = buildDeckParts([{ kind: 'image', title: 'Image', image: png(w, h), alt: 'a', caption }]);
        expect(textOf(parts, 'ppt/presentation.xml')).toContain(`<p:sldSz cx="${W}" cy="6858000"/>`);
        const m = /<p:pic>.*?<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(textOf(parts, 'ppt/slides/slide1.xml'))!;
        const [x, y, cx, cy] = m.slice(1).map(Number) as [number, number, number, number];
        const bottom = BODY_BOTTOM - (caption ? CAPTION_H : 0);
        const where = `${w}×${h}${caption ? ' avec légende' : ''}`;
        expect(x, where).toBeGreaterThanOrEqual(MARGIN);
        expect(x + cx, where).toBeLessThanOrEqual(W - MARGIN);
        expect(y, where).toBeGreaterThanOrEqual(BODY_Y);
        expect(y + cy, where).toBeLessThanOrEqual(bottom);
        // Le côté limitant occupe sa zone (à un point près) ; l'autre est centré.
        expect(Math.min(W - 2 * MARGIN - cx, bottom - BODY_Y - cy), where).toBeLessThanOrEqual(1);
        expect(Math.abs(x - MARGIN - (W - MARGIN - (x + cx))), where).toBeLessThanOrEqual(1);
        expect(Math.abs(cx / cy - w / h) / (w / h), where).toBeLessThan(0.01);
      }
    }
  });
});
