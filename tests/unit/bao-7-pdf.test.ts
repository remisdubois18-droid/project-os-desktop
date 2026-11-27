/**
 * BAO-7, étape 2 b, résultat 11 (UC-15, UC-29 en partie) : document imprimable du rapport d'un point
 * (`reportPrintDocument`, `src/core/reports/print.ts`). Il est tiré **des mêmes blocs** que le fichier Word
 * (`renderedBlocks`) : même texte, dans le même ordre (titre, intertitres, paragraphes, puces préfixées « • ») ; un tableau
 * d'une colonne par partie, A4 portrait ; le texte saisi est échappé par la brique commune `printHtml`.
 */
import { describe, expect, it } from 'vitest';
import { buildCommunicationContext, standardCommunication } from '../../src/core/communications';
import type { Block } from '../../src/core/communications/render';
import { printHtml, type PrintDocument } from '../../src/core/documents/print-html';
import { renderedBlocks, reportPrintDocument, toLibraryBlocks } from '../../src/core/reports';

/** Texte d'un document imprimable, dans l'ordre de lecture : titre, puis pour chaque tableau son intertitre et ses lignes. */
const printText = (d: PrintDocument) => [d.title, ...d.tables.flatMap((t) => [...(t.heading ? [t.heading] : []), ...t.rows.map((r) => r.join(' | '))])];
/** Texte du Word, dans le même ordre. */
const wordText = (subject: string, blocks: readonly Block[]) => toLibraryBlocks(subject, blocks).map((b) => ('text' in b ? b.text : ''));

const HOSTILE = 'Lot <b>2</b> & "fournisseur"';
const BLOCKS: Block[] = [
  { type: 'paragraph', lines: ['Introduction avant tout intertitre'] },
  { type: 'heading', text: 'Météo' },
  { type: 'paragraph', lines: ['⛈ En difficulté (point du 19/11/2026)', HOSTILE] },
  { type: 'heading', text: 'Retards' },
  { type: 'bullets', items: ['A-1 — Relancer le fournisseur', 'A-2 — Rédiger la note'] },
  { type: 'heading', text: 'Partie vide' },
  { type: 'heading', text: 'Décisions attendues' },
  { type: 'paragraph', lines: ['à compléter'] },
];

describe('BAO-7 — rapport en PDF : document imprimable', () => {
  it('texte du document imprimable = texte du Word (titre, intertitres, paragraphes, puces « • »)', () => {
    const doc = reportPrintDocument('Alpha — Rapport', BLOCKS, 'Produit par Project OS');
    expect(printText(doc)).toEqual(wordText('Alpha — Rapport', BLOCKS));
    expect(doc.orientation).toBe('portrait');
    expect(doc.footer).toBe('Produit par Project OS');
    expect(doc.tables.map((t) => t.heading)).toEqual([undefined, 'Météo', 'Retards', 'Partie vide', 'Décisions attendues']);
    expect(doc.tables.every((t) => t.columns.length === 1 && t.columns[0] === 'Contenu')).toBe(true);
    expect(doc.tables[2]!.rows).toEqual([['• A-1 — Relancer le fournisseur'], ['• A-2 — Rédiger la note']]);
  });

  it('rapport réel tiré du texte fourni : même texte que le Word', () => {
    const context = buildCommunicationContext({
      projectName: 'Alpha',
      today: '2026-11-19',
      calendarOf: null,
      cockpit: { progress: [], overdue: [], blocked: [], nextAction: null, pendingDecisions: [], nextMeeting: null },
      report: { weather: '⛈ En difficulté', weatherNote: HOSTILE, since: ['Terminé : A-1 — Rédiger la note'], sinceEmpty: '', gaps: null },
    });
    const rendered = renderedBlocks(standardCommunication('rapport_comite')!, context);
    const doc = reportPrintDocument(rendered.subject, rendered.blocks, 'pied');
    expect(printText(doc)).toEqual(wordText(rendered.subject, rendered.blocks));
    for (const h of ['Météo', 'Fait depuis le dernier point', 'Retards', 'Écarts', 'Décisions attendues', 'Prochaines échéances']) expect(doc.tables.map((t) => t.heading)).toContain(h);
  });

  it('objet vide : titre neutre ; le texte saisi est échappé par printHtml', () => {
    const doc = reportPrintDocument('  ', BLOCKS, 'pied');
    expect(doc.title).toBe('Rapport d’avancement');
    const html = printHtml(doc);
    expect(html).toContain('Lot &lt;b&gt;2&lt;/b&gt; &amp; &quot;fournisseur&quot;');
    expect(html).not.toContain('<b>2</b>');
  });
});
