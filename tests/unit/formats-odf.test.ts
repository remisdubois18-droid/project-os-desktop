/**
 * Chantier L, lot FMT-1 — cœur ODF texte (`core/documents/odf.ts`) et ses extensions communes (contenu actif,
 * métadonnées identifiantes, relecture) : cas limites de la lecture et de l'écriture ODF.
 */
import { describe, expect, it } from 'vitest';
import { findOdfActiveContent } from '../../src/core/documents/active-content';
import { anonymizePart, findIdentifyingMetadata } from '../../src/core/documents/library';
import { inspectOdfPart, MISSING_STYLE, odfCommentTexts, odfNestedTexts, odfParagraphTexts, OdfRenderer, odfTextNodes, readOdfControls, tagOfBookmark } from '../../src/core/documents/odf';
import { summarizeInspection, type PartInspection, type RenderModel } from '../../src/core/documents/wordml';
import { parseXml, serializeNode, serializeXml } from '../../src/core/documents/xml';
import { contentXml, IDENTIFYING_META, setBookmarkText, stylesXml, tp } from '../fixtures/formats/odf-builder';

const inspect = (...xml: string[]) => {
  const acc: PartInspection = { slots: new Map(), malformed: [] };
  for (const x of xml) inspectOdfPart(parseXml(x), acc);
  return summarizeInspection(acc);
};

const render = (xml: string, model: RenderModel) => {
  const doc = parseXml(xml);
  const r = new OdfRenderer(model);
  r.renderPart(doc);
  return { xml: serializeXml(doc), doc, report: r.report };
};

const scalars = (o: Record<string, string | null>): RenderModel => ({ scalars: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { text: v, label: k }])), lists: {} });

describe('ODF : lecture des emplacements (formats:odt:import)', () => {
  it('emplacements du corps et des pages maîtresses ; styles et révisions supprimées ignorés', () => {
    const content = contentXml(tp('A {{un}}') + '<text:tracked-changes><text:changed-region text:id="c1"><text:deletion><text:p>{{supprime}}</text:p></text:deletion></text:changed-region></text:tracked-changes>');
    const { slots, problems } = inspect(content, stylesXml('En-tête {{deux}}'));
    expect(slots.map((s) => s.slot)).toEqual(['deux', 'un']);
    expect(problems).toEqual([]);
  });

  it('emplacement dans un lien ou une note, coupé par une tabulation, mal formé, liste hors tableau : signalés, jamais ignorés', () => {
    const problems = inspect(
      contentXml(
        tp('Voir <text:a xlink:href="https://exemple.invalid">{{lien}}</text:a>') +
          tp('Note<text:note text:note-class="footnote"><text:note-citation>1</text:note-citation><text:note-body><text:p>corps</text:p></text:note-body></text:note> {{a<text:tab/>b}}') +
          tp('{{mal formé}}') +
          tp('{{liste.colonne}}'),
      ),
    ).problems.map((p) => p.message);
    expect(problems.join('\n')).toMatch(/Emplacement non remplaçable : \{\{lien\}\} \(lien hypertexte\)/);
    expect(problems.join('\n')).toMatch(/Emplacement mal formé : « \{\{mal formé\}\} »/);
    expect(problems.join('\n')).toMatch(/La liste « liste » doit être placée dans une ligne de tableau/);
    expect(problems.join('\n')).toMatch(/Emplacement non remplaçable : \{\{a\tb\}\} \(coupé par une tabulation/);
    expect(problems).toHaveLength(4);
  });

  it('texte des paragraphes : espaces text:s, tabulations, sauts de ligne, entités ; zones de texte, notes et commentaires à part', () => {
    const doc = parseXml(
      contentXml(
        tp('a<text:s text:c="2"/>b<text:tab/>c<text:line-break/>d &amp; e') +
          tp('Ancre<draw:frame><draw:text-box><text:p>Dans la zone</text:p></draw:text-box></draw:frame><office:annotation><dc:creator>X</dc:creator><text:p>Commentaire</text:p></office:annotation>') +
          tp('Appel<text:note><text:note-citation>1</text:note-citation><text:note-body><text:p>Texte de note</text:p></text:note-body></text:note>'),
      ),
    );
    expect(odfParagraphTexts(doc)).toEqual(['a  b\tc\nd & e', 'Ancre', 'Appel1']);
    expect(odfNestedTexts(doc)).toEqual({ textBoxes: ['Dans la zone'], notes: ['Texte de note'] });
    expect(odfCommentTexts(doc)).toEqual(['Commentaire']);
  });
});

describe('ODF : génération (formats:odt:generate)', () => {
  it('valeurs écrites comme en ODF : espaces répétés, tabulations, sauts de ligne, caractères réservés', () => {
    expect(odfTextNodes('a  b\tc\nd<e>&').map(serializeNode).join('')).toBe('a <text:s/>b<text:tab/>c<text:line-break/>d&lt;e&gt;&amp;');
    expect(odfTextNodes(' x').map(serializeNode).join('')).toBe('<text:s/>x');
  });

  it('valeur absente : marqueur visible surligné par un style automatique ajouté une fois ; jamais inventée', () => {
    const { xml, report } = render(contentXml(tp('{{a}} et {{b}}')), scalars({ a: null, b: null }));
    expect(report.missing.map((m) => m.slot)).toEqual(['a', 'b']);
    expect(xml.match(new RegExp(`style:name="${MISSING_STYLE}"`, 'g'))).toHaveLength(1);
    expect(xml).toContain(`<text:span text:style-name="${MISSING_STYLE}">[Valeur absente : a]</text:span>`);
    // Sans valeur absente, aucun style ajouté (fidélité).
    expect(render(contentXml(tp('{{a}}')), scalars({ a: 'x' })).xml).not.toContain(MISSING_STYLE);
  });

  it('style ajouté aussi dans une partie sans styles automatiques ni espaces de noms fo et style', () => {
    const bare = '<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:master-styles><text:p>{{a}}</text:p></office:master-styles></office:document-styles>';
    const { xml } = render(bare, scalars({ a: null }));
    expect(xml).toMatch(/xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1\.0"/);
    expect(xml).toMatch(/xmlns:fo=/);
    expect(xml.indexOf('<office:automatic-styles>')).toBeLessThan(xml.indexOf('<office:master-styles>'));
    expect(() => parseXml(xml)).not.toThrow();
  });

  it('même emplacement deux fois : signets uniques (`~2`), relus sous la même étiquette', () => {
    const { doc } = render(contentXml(tp('{{a}} / {{a}}')), scalars({ a: 'v' }));
    const xml = serializeXml(doc);
    expect(xml).toContain('text:name="pos:a"');
    expect(xml).toContain('text:name="pos:a~2"');
    expect(tagOfBookmark('pos:a~2')).toBe('pos:a');
    expect(tagOfBookmark('repere')).toBeNull();
    expect(readOdfControls(doc).map((c) => [c.tag, c.text])).toEqual([
      ['pos:a', 'v'],
      ['pos:a', 'v'],
    ]);
  });

  it('liste vide : « Aucun élément » ; liste non reliée : valeurs absentes signalées', () => {
    const row = '<table:table><table:table-row><table:table-cell><text:p>{{l.x}}</text:p></table:table-cell><table:table-cell><text:p>{{l.y}}</text:p></table:table-cell></table:table-row></table:table>';
    const empty = render(contentXml(row), { scalars: {}, lists: { l: { label: 'L', rows: [] } } });
    expect(odfParagraphTexts(empty.doc)).toEqual(['Aucun élément', '']);
    expect(readOdfControls(empty.doc).map((c) => c.tag)).toEqual(['pos:l[]']);
    const unbound = render(contentXml(row), { scalars: {}, lists: {} });
    expect(unbound.report.unbound).toEqual(['l']);
    expect(unbound.report.missing).toHaveLength(2);
  });

  it('portées imbriquées : la mise en forme du début de l’emplacement est conservée ; texte voisin intact', () => {
    const { xml } = render(contentXml('<text:p text:style-name="S">Avant <text:span text:style-name="G">{{a</text:span><text:span text:style-name="I">}} après</text:span></text:p>'), scalars({ a: 'V' }));
    expect(xml).toContain('<text:p text:style-name="S">Avant <text:span text:style-name="G"><text:bookmark-start text:name="pos:a"/>V<text:bookmark-end text:name="pos:a"/></text:span><text:span text:style-name="I"> après</text:span></text:p>');
  });
});

describe('ODF : relecture après modification dans un éditeur (formats:odt:generate)', () => {
  it('valeur modifiée, marqueur remplacé, paragraphe ajouté dans le signet, signet sans fin', () => {
    const { xml } = render(contentXml(tp('{{a}}') + tp('{{b}}') + tp('{{c}}')), scalars({ a: 'x', b: null, c: 'z' }));
    let edited = setBookmarkText(xml, 'pos:a', 'Nouvelle <text:span text:style-name="T1">valeur</text:span>');
    edited = setBookmarkText(edited, 'pos:b', 'Saisie');
    edited = edited.replace('<text:bookmark-end text:name="pos:c"/>', '');
    const controls = readOdfControls(parseXml(edited));
    expect(controls.map((c) => [c.tag, c.text])).toEqual([
      ['pos:a', 'Nouvelle valeur'],
      ['pos:b', 'Saisie'],
      ['pos:c', 'z'],
    ]);
    const unchanged = readOdfControls(parseXml(xml));
    expect(unchanged.find((c) => c.tag === 'pos:b')?.text).toBeNull();
  });
});

describe('ODF : contenu actif et métadonnées (formats:odt:import, formats:odt:export)', () => {
  it('contenu actif : applets, greffons, sections liées, DDE, objets liés ; index de bibliothèques vides non signalés', () => {
    const text = '<x><draw:applet/><draw:plugin/><text:section-source xlink:href="../autre.odt"/><text:dde-connection-decl/><draw:object xlink:href="https://exemple.invalid/o"/><draw:object xlink:href="./Object 2"/></x>';
    const found = findOdfActiveContent([
      { name: 'content.xml', text },
      { name: 'Basic/script-lc.xml' },
      { name: 'Basic/Standard/script-lb.xml' },
      { name: 'Dialogs/Standard/Dialog1.xml' },
    ]);
    expect(found).toEqual([
      'Macros (Dialogs/Standard/Dialog1.xml) : du code que le traitement de texte peut exécuter.',
      'Ressource externe chargée à l’ouverture (objet lié : https://exemple.invalid/o).',
      'Objet incorporé (./Object 2) : il peut contenir un programme ou un autre fichier.',
      'Applet incorporé (content.xml).',
      'Greffon incorporé (content.xml).',
      'Ressource externe chargée à l’ouverture (section liée : ../autre.odt).',
      'Liaison DDE (content.xml) : mise à jour depuis un autre programme.',
    ]);
    expect(findOdfActiveContent([{ name: 'content.xml', text: '<draw:image xlink:href="Pictures/a.png"/>' }, { name: 'Basic/script-lc.xml' }])).toEqual([]);
  });

  it('métadonnées identifiantes ODF repérées puis retirées ; auteurs des commentaires et révisions aussi', () => {
    expect(findIdentifyingMetadata('meta.xml', IDENTIFYING_META).map((f) => `${f.label} : ${f.value}`)).toEqual([
      'Auteur initial : Camille Martin',
      'Auteur : Dominique Durand',
      'Imprimé par : Alex Petit',
      'Modèle d’origine : Modèle Exemple SA',
      'Propriété personnalisée : Service',
    ]);
    const cleaned = anonymizePart('meta.xml', IDENTIFYING_META)!;
    expect(findIdentifyingMetadata('meta.xml', cleaned)).toEqual([]);
    expect(cleaned).not.toContain('meta:template');
    expect(cleaned).toContain('<meta:generator>LibreOffice/7.6</meta:generator>');
    const content = contentXml(tp('a<office:annotation><dc:creator>Camille Martin</dc:creator><text:p>c</text:p></office:annotation>'));
    expect(findIdentifyingMetadata('content.xml', content).map((f) => f.label)).toEqual(['Auteur']);
    expect(findIdentifyingMetadata('content.xml', anonymizePart('content.xml', content)!)).toEqual([]);
  });
});
