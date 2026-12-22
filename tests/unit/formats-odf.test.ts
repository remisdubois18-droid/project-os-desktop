/**
 * Chantier L, lot FMT-1 — cœur ODF texte (`core/documents/odf.ts`) et ses extensions communes (contenu actif,
 * métadonnées identifiantes, relecture) : cas limites de la lecture et de l'écriture ODF.
 */
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { ODF_WRITE, odtAdapter } from '../../src/backend/modules/documents/odt';
import { writeEntries } from '../../src/backend/modules/documents/package';
import type { PosError } from '../../src/core/contracts/errors';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { findOdfActiveContent, internalHref, type PackagePart } from '../../src/core/documents/active-content';
import { anonymizePart, findIdentifyingMetadata } from '../../src/core/documents/library';
import { inspectOdfPart, MISSING_STYLE, odfCommentTexts, odfNestedTexts, odfParagraphTexts, OdfRenderer, odfTextNodes, readOdfControls, tagOfBookmark } from '../../src/core/documents/odf';
import { summarizeInspection, type PartInspection, type RenderModel } from '../../src/core/documents/wordml';
import { parseXml, serializeNode, serializeXml } from '../../src/core/documents/xml';
import { missingMarker } from '../../src/core/documents/missing-marker';
import { contentXml, identifyingMeta, odtEntries, setBookmarkText, stylesXml, tp, writeOdt, writeZip, zipEntries } from '../fixtures/formats/odf-builder';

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
    expect(xml).toContain(`<text:span text:style-name="${MISSING_STYLE}">${missingMarker('a')}</text:span>`);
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
  it('contenu actif ODF sur des parties sans contenu actif : aucun constat ; index de bibliothèques vides ignorés', () => {
    expect(findOdfActiveContent([{ name: 'content.xml', text: contentXml(tp('<text:a xlink:href="https://exemple.invalid">lien cliquable</text:a>') + '<text:p><draw:frame><draw:image xlink:href="Pictures/a.png"/></draw:frame></text:p>') }, { name: 'Basic/script-lc.xml' }, { name: 'Basic/Standard/script-lb.xml' }])).toEqual([]);
  });
});

/** Partie `content.xml` (ou `styles.xml`) déclarant les espaces de noms ODF, avec un corps donné. */
const part = (body: string, name = 'content.xml') => ({ name, text: contentXml(body) });
const scan = (...parts: PackagePart[]) => findOdfActiveContent(parts);
const frame = (inner: string) => `<text:p><draw:frame draw:name="C">${inner}</draw:frame></text:p>`;

describe('ODF : contenu actif, un cas par test (formats:odt:import)', () => {
  it('macros Basic, scripts et boîtes de dialogue du paquet', () => {
    expect(scan({ name: 'Basic/Standard/Module1.xml' }, { name: 'Dialogs/Standard/Dialog1.xml' })).toEqual(['Macros (Basic/Standard/Module1.xml, Dialogs/Standard/Dialog1.xml) : du code que l’application qui ouvre le fichier peut exécuter.']);
  });

  it('script en ligne (`office:script`)', () => {
    const text = contentXml(tp('x')).replace('<office:scripts/>', '<office:scripts><office:script script:language="ooo:Basic">Sub Main</office:script></office:scripts>');
    expect(scan({ name: 'content.xml', text })).toEqual(['Script en ligne (content.xml : ooo:Basic) : du code que l’application qui ouvre le fichier peut exécuter.']);
  });

  it('macro liée à un événement et lien qui lance une macro (même dans un lien cliquable)', () => {
    const text = contentXml(tp('<text:a xlink:href="vnd.sun.star.script:Standard.M.Main?language=Basic&amp;location=document">clic</text:a>')).replace(
      '<office:scripts/>',
      '<office:scripts/><office:event-listeners><script:event-listener script:language="ooo:script" script:event-name="dom:load" xlink:href="vnd.sun.star.script:Standard.M.Load"/></office:event-listeners>',
    );
    expect(scan({ name: 'content.xml', text })).toEqual([
      'Macro liée à un événement (content.xml : dom:load).',
      'Lien qui lance une macro (vnd.sun.star.script:Standard.M.Load).',
      'Lien qui lance une macro (vnd.sun.star.script:Standard.M.Main?language=Basic&location=document).',
    ]);
  });

  it('objet OLE incorporé, objet incorporé, objet lié', () => {
    expect(scan(part(frame('<draw:object-ole xlink:href="./Object 1"/>') + frame('<draw:object xlink:href="./Object 2"/>') + frame('<draw:object xlink:href="https://exemple.invalid/o"/>')))).toEqual([
      'Objet OLE incorporé (./Object 1) : il peut contenir un programme ou un autre fichier.',
      'Objet incorporé (./Object 2) : il peut contenir un programme ou un autre fichier.',
      'Ressource externe chargée à l’ouverture (objet lié : https://exemple.invalid/o).',
    ]);
  });

  it('applet et greffon', () => {
    expect(scan(part(frame('<draw:applet draw:code="A.class"/>') + frame('<draw:plugin xlink:href="Plugins/p"/>')))).toEqual(['Applet incorporé (content.xml).', 'Greffon incorporé (content.xml).']);
  });

  it('cadre flottant externe (`draw:floating-frame`)', () => {
    expect(scan(part(frame('<draw:floating-frame xlink:href="https://exemple.invalid/page"/>')))).toEqual(['Ressource externe chargée à l’ouverture (cadre flottant : https://exemple.invalid/page).']);
  });

  it('image liée (`draw:image`) hors du paquet, y compris chemin absolu ou parent', () => {
    expect(scan(part(frame('<draw:image xlink:href="file:///C:/logo.png"/>') + frame('<draw:image xlink:href="../logo.png"/>')))).toEqual([
      'Ressource externe chargée à l’ouverture (image liée : file:///C:/logo.png).',
      'Ressource externe chargée à l’ouverture (image liée : ../logo.png).',
    ]);
  });

  it('image de fond liée (`style:background-image`) dans styles.xml', () => {
    const styles = stylesXml().replace('<office:styles>', '<office:styles><style:style style:name="Fond" style:family="paragraph"><style:paragraph-properties><style:background-image xlink:href="https://exemple.invalid/fond.png"/></style:paragraph-properties></style:style>');
    expect(scan({ name: 'styles.xml', text: styles })).toEqual(['Ressource externe chargée à l’ouverture (image de fond liée : https://exemple.invalid/fond.png).']);
  });

  it('image de remplissage liée (`draw:fill-image`)', () => {
    const styles = stylesXml().replace('<office:styles>', '<office:styles><draw:fill-image draw:name="Motif" xlink:href="https://exemple.invalid/motif.png"/>');
    expect(scan({ name: 'styles.xml', text: styles })).toEqual(['Ressource externe chargée à l’ouverture (image de remplissage liée : https://exemple.invalid/motif.png).']);
  });

  it('bouton de formulaire vers une adresse externe et image de formulaire (`form:image-data`)', () => {
    const forms = '<office:forms><form:form xmlns:form="urn:oasis:names:tc:opendocument:xmlns:form:1.0" form:name="F"><form:button form:id="b" xlink:href="https://exemple.invalid/envoi" form:image-data="https://exemple.invalid/b.png"/></form:form></office:forms>';
    expect(scan(part(forms + tp('x')))).toEqual([
      'Ressource externe chargée à l’ouverture (image de formulaire : https://exemple.invalid/b.png).',
      'Ressource externe chargée à l’ouverture (bouton de formulaire : https://exemple.invalid/envoi).',
    ]);
  });

  it('section liée, tableau lié, liaison DDE', () => {
    expect(
      scan(
        part(
          '<text:section text:name="S"><text:section-source xlink:href="../autre.odt"/></text:section>' +
            '<table:table table:name="T"><table:table-source xlink:href="https://exemple.invalid/t.ods"/></table:table>' +
            '<text:dde-connection-decls><text:dde-connection-decl office:name="D" office:dde-application="soffice"/></text:dde-connection-decls>',
        ),
      ),
    ).toEqual([
      'Ressource externe chargée à l’ouverture (section liée : ../autre.odt).',
      'Ressource externe chargée à l’ouverture (tableau lié : https://exemple.invalid/t.ods).',
      'Liaison DDE (content.xml) : mise à jour depuis un autre programme.',
    ]);
  });

  it('adresse écrite en entité : décodée avant le contrôle', () => {
    expect(scan(part(frame('<draw:image xlink:href="&#104;ttps://exemple.invalid/x.png"/>')))).toEqual(['Ressource externe chargée à l’ouverture (image liée : https://exemple.invalid/x.png).']);
  });

  it('autre préfixe pour les mêmes espaces de noms : reconnu', () => {
    const text =
      '<o:document-content xmlns:o="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:d="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:l="http://www.w3.org/1999/xlink" xmlns:t="urn:oasis:names:tc:opendocument:xmlns:text:1.0">' +
      '<o:body><o:text><t:p><d:frame><d:image l:href="https://exemple.invalid/x.png"/></d:frame></t:p></o:text></o:body></o:document-content>';
    expect(scan({ name: 'content.xml', text })).toEqual(['Ressource externe chargée à l’ouverture (image liée : https://exemple.invalid/x.png).']);
    // Préfixe habituel lié à un autre espace de noms : ce n'est pas une adresse XLink.
    const other = text.replace('xmlns:l="http://www.w3.org/1999/xlink"', 'xmlns:l="urn:exemple:autre"');
    expect(scan({ name: 'content.xml', text: other })).toEqual([]);
  });

  it('modèle attaché (`meta:template`), comme le modèle attaché d’un DOCX', () => {
    expect(scan({ name: 'meta.xml', text: identifyingMeta(true) })).toEqual(['Ressource externe chargée à l’ouverture (modèle attaché : ../modeles/exemple.ott).']);
    expect(scan({ name: 'meta.xml', text: identifyingMeta(false) })).toEqual([]);
  });

  it('partie chiffrée (manifeste) et partie XML illisible (déclaration de type refusée) : signalées', () => {
    const manifest =
      '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"><manifest:encryption-data manifest:checksum="x"/></manifest:file-entry></manifest:manifest>';
    expect(scan({ name: 'META-INF/manifest.xml', text: manifest })).toEqual(['Partie chiffrée (content.xml) : son contenu n’est pas vérifiable.']);
    const refused = scan({ name: 'settings.xml', text: '<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x>&e;</x>' });
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatch(/^Partie illisible \(settings\.xml : Déclaration de type de document non prise en charge/);
  });

  it('adresse qui sort du paquet après normalisation (`..`, `.`, barre oblique inverse) : externe ; adresse interne normalisée : interne (R1-L-2)', () => {
    expect(scan(part(frame('<draw:image xlink:href="Pictures/../../secret.png"/>') + frame('<draw:image xlink:href="./../secret.png"/>') + frame('<draw:image xlink:href="..\\secret.png"/>')))).toEqual([
      'Ressource externe chargée à l’ouverture (image liée : Pictures/../../secret.png).',
      'Ressource externe chargée à l’ouverture (image liée : ./../secret.png).',
      'Ressource externe chargée à l’ouverture (image liée : ..\\secret.png).',
    ]);
    expect(scan(part(frame('<draw:image xlink:href="Pictures/x/../a.png"/>') + frame('<draw:image xlink:href="./Pictures\\a.png"/>')))).toEqual([]);
    expect(internalHref('Pictures/../a.png')).toBe(true);
    expect(internalHref('\\\\serveur\\partage\\a.png')).toBe(false);
  });

  it('objets incorporés à données en ligne (`office:binary-data`), sans adresse (R1-L-2)', () => {
    expect(scan(part(frame('<draw:object-ole><office:binary-data>AAAA</office:binary-data></draw:object-ole>') + frame('<draw:object><math:math xmlns:math="http://www.w3.org/1998/Math/MathML"/></draw:object>')))).toEqual([
      'Objet incorporé en ligne (content.xml, draw:object-ole) : il peut contenir un programme ou un autre fichier.',
      'Objet incorporé en ligne (content.xml, draw:object) : il peut contenir un programme ou un autre fichier.',
    ]);
  });

  it('formulaires : propriété d’adresse externe, source de données, instance XForms (R1-L-2)', () => {
    const forms =
      '<office:forms><form:form xmlns:form="urn:oasis:names:tc:opendocument:xmlns:form:1.0" form:name="F" form:datasource="file:///C:/base.odb"><form:image form:id="i"><form:properties><form:property form:property-name="ImageURL" office:value-type="string" office:string-value="https://exemple.invalid/i.png"/></form:properties></form:image></form:form>' +
      '<xforms:model xmlns:xforms="http://www.w3.org/2002/xforms"><xforms:instance src="https://exemple.invalid/donnees.xml"/></xforms:model></office:forms>';
    expect(scan(part(forms + tp('x')))).toEqual([
      'Formulaire lié à une source de données (file:///C:/base.odb).',
      'Ressource externe d’un formulaire (form:property : https://exemple.invalid/i.png).',
      'Instance XForms chargée à l’ouverture (https://exemple.invalid/donnees.xml).',
    ]);
    // Valeurs ordinaires d'un formulaire (implémentation de contrôle, nom) : pas des adresses.
    expect(scan(part('<office:forms><form:form xmlns:form="urn:oasis:names:tc:opendocument:xmlns:form:1.0" form:name="F"><form:text form:id="t" form:control-implementation="ooo:com.sun.star.form.component.TextField"/></form:form></office:forms>' + tp('x')))).toEqual([]);
  });

  it('macro lancée par un clic (`text:execute-macro`) et par un menu (`menu:id`) (R1-L-6)', () => {
    expect(scan(part(tp('<text:execute-macro text:name="Standard.Module1.Main">clic</text:execute-macro>')))).toEqual(['Macro lancée par un clic (content.xml : Standard.Module1.Main).']);
    const menubar = '<menu:menubar xmlns:menu="http://openoffice.org/2001/menu" menu:id="menubar"><menu:menu menu:id="vnd.sun.star.script:Standard.Module1.Main?language=Basic&amp;location=document"/></menu:menubar>';
    expect(scan({ name: 'Configurations2/menubar/menubar.xml', text: menubar })).toEqual(['Lien qui lance une macro (vnd.sun.star.script:Standard.Module1.Main?language=Basic&location=document).']);
  });

  it('espaces de noms ODF en version 1.x : ramenés à 1.0 (R1-L-7)', () => {
    const text =
      '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.2" xmlns:script="urn:oasis:names:tc:opendocument:xmlns:script:1.2" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.2" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">' +
      '<office:scripts><office:script script:language="ooo:Basic">x</office:script></office:scripts><office:body><office:text><office:event-listeners><script:event-listener script:event-name="dom:load" script:macro-name="M"/></office:event-listeners><text:p><draw:frame><draw:object-ole xlink:href="./Object 1" xmlns:xlink="http://www.w3.org/1999/xlink"/></draw:frame></text:p></office:text></office:body></office:document-content>';
    expect(scan({ name: 'content.xml', text })).toEqual([
      'Script en ligne (content.xml : ooo:Basic) : du code que l’application qui ouvre le fichier peut exécuter.',
      'Macro liée à un événement (content.xml : dom:load).',
      'Objet OLE incorporé (./Object 1) : il peut contenir un programme ou un autre fichier.',
    ]);
  });

  it('partie au décodage impossible (encodage non pris en charge) : signalée ; bibliothèques Basic à déclaration PUBLIC : lisibles (R1-L-1, R1-L-8)', () => {
    expect(scan({ name: 'content.xml', error: 'encodage déclaré « UTF-7 » non pris en charge (UTF-8 ou UTF-16 attendu)' })).toEqual([
      'Partie illisible (content.xml : encodage déclaré « UTF-7 » non pris en charge (UTF-8 ou UTF-16 attendu)) : son contenu actif n’est pas vérifiable.',
    ]);
    const lc = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE library:libraries PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "libraries.dtd">\n<library:libraries xmlns:library="http://openoffice.org/2000/library"/>';
    expect(scan({ name: 'Basic/script-lc.xml', text: lc }, { name: 'Configurations2/accelerator/current.xml', text: '' })).toEqual([]);
  });

  it('métadonnées identifiantes ODF repérées puis retirées ; auteurs des commentaires et révisions aussi', () => {
    expect(findIdentifyingMetadata('meta.xml', identifyingMeta(true)).map((f) => `${f.label} : ${f.value}`)).toEqual([
      'Auteur initial : Camille Martin',
      'Auteur : Dominique Durand',
      'Imprimé par : Alex Petit',
      'Modèle d’origine : Modèle Exemple SA',
      'Propriété personnalisée : Service',
    ]);
    const cleaned = anonymizePart('meta.xml', identifyingMeta(true))!;
    expect(findIdentifyingMetadata('meta.xml', cleaned)).toEqual([]);
    expect(cleaned).not.toContain('meta:template');
    expect(cleaned).toContain('<meta:generator>LibreOffice/7.6</meta:generator>');
    const content = contentXml(tp('a<office:annotation><dc:creator>Camille Martin</dc:creator><text:p>c</text:p></office:annotation>'));
    expect(findIdentifyingMetadata('content.xml', content).map((f) => f.label)).toEqual(['Auteur']);
    expect(findIdentifyingMetadata('content.xml', anonymizePart('content.xml', content)!)).toEqual([]);
  });
});

describe('déclarations de type refusées : jamais ignorées en silence (formats:odt:import, formats:odt:export)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'formats-doctype-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const DOCTYPE = '<?xml version="1.0"?>\n<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]>';

  it('ODF : `content.xml` ou `styles.xml` avec une déclaration de type : fichier refusé, motif donné', () => {
    const content = writeOdt(join(dir, 'content.odt'), { content: contentXml().replace('<?xml version="1.0" encoding="UTF-8"?>\n', DOCTYPE) });
    expect(() => odtAdapter.inspect(content)).toThrow(/n’est pas un texte ODF/);
    try {
      odtAdapter.inspect(content);
    } catch (e) {
      expect((e as PosError).details).toMatchObject({ detail: expect.stringMatching(/^content\.xml : Déclaration de type de document non prise en charge/) });
    }
    const styles = writeOdt(join(dir, 'styles.odt'), { styles: stylesXml().replace('<?xml version="1.0" encoding="UTF-8"?>\n', DOCTYPE) });
    expect(() => odtAdapter.inspect(styles)).toThrow(/n’est pas un texte ODF/);
  });

  it('ODF : modèle de styles sans `content.xml` : refus au message clair (R1-L-14)', () => {
    const file = writeZip(join(dir, 'styles.ott'), odtEntries({ template: true }).filter((e) => e.name !== 'content.xml'));
    expect(() => odtAdapter.inspect(file)).toThrow(/modèle de styles sans contenu \(partie content\.xml absente\)/);
  });

  it('ODF : `meta.xml` illisible : signalé à l’inspection, retrait des métadonnées refusé explicitement (aucune copie)', () => {
    const file = writeOdt(join(dir, 'meta.odt'), { meta: identifyingMeta().replace('<?xml version="1.0" encoding="UTF-8"?>\n', DOCTYPE) });
    const i = odtAdapter.inspect(file);
    // Signal distinct (relance 2, R1-L-3) : jamais mêlé aux métadonnées identifiantes.
    expect(i.identifying).toEqual([]);
    expect(i.unreadable).toEqual([{ part: 'meta.xml', reason: expect.stringMatching(/^Déclaration de type de document non prise en charge/), metadata: true }]);
    expect(i.remarks.filter((r) => r.code === 'unreadable_part').map((r) => r.message)).toEqual([expect.stringContaining('leur retrait sera refusé')]);
    expect(i.activeContent[0]).toMatch(/^Partie illisible \(meta\.xml : Déclaration de type de document non prise en charge/);
    const out = join(dir, 'meta-copie.odt');
    expect(() => odtAdapter.anonymizedCopy(file, out)).toThrow(/Retrait des métadonnées identifiantes impossible : la partie meta\.xml est illisible/);
    expect(existsSync(out)).toBe(false);
  });

  it('DOCX : `docProps/core.xml` illisible : même règle (formats:docx:export)', () => {
    const file = writeDocx(join(dir, 'core.docx'), undefined, undefined, [{ name: 'docProps/core.xml', text: `${DOCTYPE}<x>&e;</x>` }]);
    expect(docxAdapter.inspect(file).identifying).toEqual([]);
    expect(docxAdapter.inspect(file).unreadable.map((u) => [u.part, u.metadata])).toEqual([['docProps/core.xml', true]]);
    expect(() => docxAdapter.anonymizedCopy(file, join(dir, 'core-copie.docx'))).toThrow(/la partie docProps\/core\.xml est illisible/);
    expect(existsSync(join(dir, 'core-copie.docx'))).toBe(false);
  });
});

describe('écriture des paquets : stockage sans compression demandé (réponse L-2, R1-L-5)', () => {
  it('`writeEntries(…, stored)` stocke une entrée compressible telle quelle ; sans la demande, elle est compressée', () => {
    const dir = mkdtempSync(join(tmpdir(), 'formats-store-'));
    try {
      const data = Buffer.from('application/vnd.oasis.opendocument.text '.repeat(50));
      const entries = [
        { name: 'mimetype', data },
        { name: 'autre', data },
      ];
      writeEntries(join(dir, 'a.zip'), entries, ['mimetype'], ['mimetype']);
      expect(zipEntries(join(dir, 'a.zip')).map((e) => [e.name, e.method])).toEqual([
        ['mimetype', 0],
        ['autre', 8],
      ]);
      // Sans la demande, la même entrée est compressée : c'est bien l'option qui garantit le stockage.
      writeEntries(join(dir, 'b.zip'), entries, ['mimetype']);
      expect(zipEntries(join(dir, 'b.zip'))[0]!.method).toBe(8);
      // L'adaptateur ODF demande le stockage de `mimetype` (et sa place en tête).
      expect(ODF_WRITE).toEqual({ first: ['mimetype'], stored: ['mimetype'] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('relance 3 : retrait des métadonnées, encodages, modèles (formats:odt:export, formats:docx:export)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'formats-r3-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const REFUSED = '<?xml version="1.0"?>\n<!DOCTYPE x [<!ENTITY e "x">]>';
  const replaceParts = (file: string, parts: { name: string; data: Buffer }[]) =>
    writeZip(file, [...zipEntries(file).filter((e) => !parts.some((p) => p.name === e.name)).map(({ name, data }) => ({ name, data })), ...parts]);

  it('sous-document ODF (`Object 1/content.xml`) illisible : lu par le retrait, donc bloquant (R2-L-1)', () => {
    const file = writeOdt(join(dir, 'objet.odt'), {
      extra: [{ name: 'Object 1/content.xml', data: `${REFUSED}<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><office:annotation><dc:creator>Camille Martin</dc:creator></office:annotation></office:document-content>` }],
    });
    expect(odtAdapter.inspect(file).unreadable).toEqual([{ part: 'Object 1/content.xml', reason: expect.any(String), metadata: true }]);
    expect(() => odtAdapter.anonymizedCopy(file, join(dir, 'objet-copie.odt'))).toThrow(/la partie Object 1\/content\.xml est illisible/);
    expect(existsSync(join(dir, 'objet-copie.odt'))).toBe(false);
  });

  it('glossaire DOCX (`word/glossary/document.xml`) illisible : bloquant (R2-L-1) ; bibliothèques Basic et configuration : jamais bloquantes', () => {
    const file = writeDocx(join(dir, 'glossaire.docx'), undefined, undefined, [{ name: 'word/glossary/document.xml', text: `${REFUSED}<w:glossaryDocument/>` }]);
    expect(docxAdapter.inspect(file).unreadable.map((u) => [u.part, u.metadata])).toEqual([['word/glossary/document.xml', true]]);
    expect(() => docxAdapter.anonymizedCopy(file, join(dir, 'glossaire-copie.docx'))).toThrow(/la partie word\/glossary\/document\.xml est illisible/);
    const odt = writeOdt(join(dir, 'config.odt'), { extra: [{ name: 'Configurations2/toolbar/x.xml', data: `${REFUSED}<x/>` }, { name: 'Basic/Standard/M.xml', data: `${REFUSED}<x/>` }] });
    expect(odtAdapter.inspect(odt).unreadable.map((u) => [u.part, u.metadata])).toEqual([
      ['Configurations2/toolbar/x.xml', false],
      ['Basic/Standard/M.xml', false],
    ]);
    expect(() => odtAdapter.anonymizedCopy(odt, join(dir, 'config-copie.odt'))).not.toThrow();
  });

  it('partie de métadonnées en UTF-16 : copie anonymisée réécrite en UTF-16 (BOM conservé) (R2-L-3)', () => {
    const file = writeDocx(join(dir, 'utf16.docx'));
    const core = '<?xml version="1.0" encoding="UTF-16"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Camille Martin</dc:creator></cp:coreProperties>';
    replaceParts(file, [{ name: 'docProps/core.xml', data: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(core, 'utf16le')]) }]);
    const out = join(dir, 'utf16-copie.docx');
    expect(docxAdapter.anonymizedCopy(file, out)).toEqual(['Auteur : Camille Martin']);
    const part = zipEntries(out).find((e) => e.name === 'docProps/core.xml')!.data;
    expect([part[0], part[1]]).toEqual([0xff, 0xfe]);
    expect(part.subarray(2).toString('utf16le')).toContain('<dc:creator/>');
  });

  it('partie de texte en UTF-16 (sans BOM, big-endian) : rendue dans le même encodage (R2-L-3)', () => {
    const file = writeDocx(join(dir, 'corps16.docx'));
    const original = zipEntries(file).find((e) => e.name === 'word/document.xml')!.data.toString('utf8').replace('encoding="UTF-8"', 'encoding="UTF-16"');
    const be = Buffer.from(original, 'utf16le');
    be.swap16();
    replaceParts(file, [{ name: 'word/document.xml', data: be }]);
    const out = join(dir, 'corps16-rendu.docx');
    docxAdapter.render(file, { scalars: { objectif: { text: 'Valeur UTF-16', label: 'objectif' } }, lists: {} }, out);
    const part = Buffer.from(zipEntries(out).find((e) => e.name === 'word/document.xml')!.data);
    expect([part[0], part[1]]).toEqual([0x00, 0x3c]);
    part.swap16();
    expect(part.toString('utf16le')).toContain('Valeur UTF-16');
    expect(docxAdapter.read(out).controls.find((c) => c.tag === 'pos:objectif')?.text).toBe('Valeur UTF-16');
  });

  it('modèle `.ott` dont le `mimetype` finit par une fin de ligne : le document produit a le type exact d’un texte (R2-L-5)', () => {
    const file = writeZip(join(dir, 'fin-de-ligne.ott'), odtEntries({ template: true }).map((e) => (e.name === 'mimetype' ? { name: e.name, data: Buffer.from('application/vnd.oasis.opendocument.text-template\n') } : e)));
    const out = join(dir, 'fin-de-ligne.odt');
    odtAdapter.render(file, { scalars: {}, lists: {} }, out);
    expect(zipEntries(out).find((e) => e.name === 'mimetype')!.data.toString()).toBe('application/vnd.oasis.opendocument.text');
  });

  it('bibliothèque Basic liée (`library:link="true"`, variable de chemin) : signalée (R2-L-6)', () => {
    const lc = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE library:libraries PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "libraries.dtd">\n<library:libraries xmlns:library="http://openoffice.org/2000/library" xmlns:xlink="http://www.w3.org/1999/xlink"><library:library library:name="Lib" xlink:href="$(USER)/basic/Lib/script.xlb/" xlink:type="simple" library:link="true"/></library:libraries>';
    expect(findOdfActiveContent([{ name: 'Basic/script-lc.xml', text: lc }])).toEqual(['Bibliothèque de macros liée hors du document (Basic/script-lc.xml : Lib → $(USER)/basic/Lib/script.xlb/).']);
  });

  it('déclaration de type : une seule, avant l’élément racine (R2-L-7)', () => {
    const d = '<!DOCTYPE x PUBLIC "a" "b">';
    expect(() => parseXml(`${d}<x/>`, { externalDoctype: true })).not.toThrow();
    expect(() => parseXml(`${d}${d}<x/>`, { externalDoctype: true })).toThrow(/Déclaration de type/);
    expect(() => parseXml(`<x/>${d}`, { externalDoctype: true })).toThrow(/Déclaration de type/);
    expect(() => parseXml(`${d}<x/>`)).toThrow(/Déclaration de type/);
  });
});

describe('relance 4 : détection et retrait sur toute partie lisible ; exemption ODF des seules parties illisibles (R3-L-1) (formats:odt:export, formats:docx:export)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'formats-r4-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const REFUSED = '<?xml version="1.0"?>\n<!DOCTYPE x [<!ENTITY e "x">]>';
  const CORE = '<?xml version="1.0" encoding="UTF-8"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Camille Martin</dc:creator></cp:coreProperties>';

  it('DOCX : propriétés lisibles dans `Basic/core.xml` : détectées et retirées de la copie', () => {
    const file = writeDocx(join(dir, 'basic.docx'), undefined, undefined, [{ name: 'Basic/core.xml', text: CORE }]);
    expect(docxAdapter.inspect(file).identifying).toEqual(['Auteur : Camille Martin']);
    const out = join(dir, 'basic-copie.docx');
    expect(docxAdapter.anonymizedCopy(file, out)).toEqual(['Auteur : Camille Martin']);
    expect(zipEntries(out).find((e) => e.name === 'Basic/core.xml')!.data.toString()).not.toContain('Camille Martin');
  });

  it('ODT : objet incorporé `./Scripts` (flux `Scripts/content.xml`, `Scripts/meta.xml`) : métadonnées détectées et retirées', () => {
    const meta = identifyingMeta();
    const content = contentXml(tp('a<office:annotation><dc:creator>Alex Petit</dc:creator><text:p>c</text:p></office:annotation>'));
    const file = writeOdt(join(dir, 'scripts.odt'), { extra: [{ name: 'Scripts/content.xml', data: content }, { name: 'Scripts/meta.xml', data: meta }] });
    const i = odtAdapter.inspect(file);
    expect(i.identifying).toEqual(expect.arrayContaining(['Auteur : Alex Petit', 'Auteur initial : Camille Martin']));
    const out = join(dir, 'scripts-copie.odt');
    odtAdapter.anonymizedCopy(file, out);
    const parts = zipEntries(out);
    expect(parts.find((e) => e.name === 'Scripts/content.xml')!.data.toString()).not.toContain('Alex Petit');
    expect(parts.find((e) => e.name === 'Scripts/meta.xml')!.data.toString()).not.toContain('Camille Martin');
  });

  it('parties illisibles : exemption ODF à la casse exacte, jamais pour les flux fixes d’un sous-document, jamais en DOCX', () => {
    const odt = writeOdt(join(dir, 'casse.odt'), {
      extra: [
        { name: 'Scripts/x.xml', data: `${REFUSED}<x/>` },
        { name: 'SCRIPTS/x.xml', data: `${REFUSED}<x/>` },
        { name: 'Scripts/content.xml', data: `${REFUSED}<x/>` },
      ],
    });
    expect(odtAdapter.inspect(odt).unreadable.map((u) => [u.part, u.metadata])).toEqual([
      ['Scripts/x.xml', false],
      ['SCRIPTS/x.xml', true],
      ['Scripts/content.xml', true],
    ]);
    expect(() => odtAdapter.anonymizedCopy(odt, join(dir, 'casse-copie.odt'))).toThrow(/la partie SCRIPTS\/x\.xml est illisible \(.*\) ; la partie Scripts\/content\.xml est illisible/);
    const docx = writeDocx(join(dir, 'basic-illisible.docx'), undefined, undefined, [{ name: 'Basic/x.xml', text: `${REFUSED}<x/>` }]);
    expect(docxAdapter.inspect(docx).unreadable.map((u) => [u.part, u.metadata])).toEqual([['Basic/x.xml', true]]);
    // R4-L-1 : la copie d'un DOCX dont `Basic/x.xml` est illisible est refusée (aucune exemption hors ODF).
    expect(() => docxAdapter.anonymizedCopy(docx, join(dir, 'basic-illisible-copie.docx'))).toThrow(/la partie Basic\/x\.xml est illisible/);
    expect(existsSync(join(dir, 'basic-illisible-copie.docx'))).toBe(false);
  });

  it('ODT : `content.xml` en UTF-16 : rendu dans le même encodage et relu (R3-L-4)', () => {
    const file = writeOdt(join(dir, 'utf16.odt'), {
      content: contentXml(tp('Objectif : {{objectif}}')).replace('encoding="UTF-8"', 'encoding="UTF-16"'),
    });
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(zipEntries(file).find((e) => e.name === 'content.xml')!.data.toString('utf8'), 'utf16le')]);
    writeZip(file, zipEntries(file).map((e) => (e.name === 'content.xml' ? { name: e.name, data: utf16 } : { name: e.name, data: e.data })));
    const out = join(dir, 'utf16-rendu.odt');
    odtAdapter.render(file, { scalars: { objectif: { text: 'Valeur UTF-16', label: 'objectif' } }, lists: {} }, out);
    const part = zipEntries(out).find((e) => e.name === 'content.xml')!.data;
    expect([part[0], part[1]]).toEqual([0xff, 0xfe]);
    expect(part.subarray(2).toString('utf16le')).toContain('Valeur UTF-16');
    expect(odtAdapter.read(out).controls.find((c) => c.tag === 'pos:objectif')?.text).toBe('Valeur UTF-16');
  });
});

describe('classeurs ODF : contenu actif (mission 2) (formats:ods:import)', () => {
  it('plage liée à une base de données, formule DDE ou WEBSERVICE ; formule ordinaire non signalée', () => {
    const db = '<office:spreadsheet><table:database-ranges><table:database-range table:name="Clients" table:target-range-address="Feuille1.A1:Feuille1.C9"><table:database-source-sql table:database-name="Base clients" table:sql-statement="SELECT *"/></table:database-range></table:database-ranges></office:spreadsheet>';
    const cells = (f: string) => `<office:spreadsheet><table:table table:name="F"><table:table-row><table:table-cell table:formula="${f}" office:value-type="float" office:value="0"/></table:table-row></table:table></office:spreadsheet>`;
    const wrap = (body: string) => ({ name: 'content.xml', text: contentXml('').replace('<office:body><office:text></office:text></office:body>', `<office:body>${body}</office:body>`) });
    expect(findOdfActiveContent([wrap(db)])).toEqual(['Connexion de données (content.xml : base « Base clients ») : le tableur peut lire une source externe.']);
    expect(findOdfActiveContent([wrap(cells('of:=DDE(&quot;soffice&quot;;&quot;x&quot;;&quot;y&quot;)'))])[0]).toMatch(/^Formule qui lit une source externe \(content\.xml : of:=DDE\(/);
    expect(findOdfActiveContent([wrap(cells('of:=WEBSERVICE(&quot;https://exemple.invalid&quot;)'))])[0]).toMatch(/^Formule qui lit une source externe/);
    expect(findOdfActiveContent([wrap(cells('of:=SUM([.A1:.A9])'))])).toEqual([]);
  });
});
