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
