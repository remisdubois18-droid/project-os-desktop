/**
 * Écart EC-31 (revue du moment C de I, C-I-6) : contenu actif d'un paquet Office Open XML — macros, objets incorporés,
 * ActiveX, ressources externes chargées à l'ouverture — détecté ; un lien hypertexte n'en est pas.
 */
import { describe, expect, it } from 'vitest';
import { findActiveContent } from '../../src/core/documents/active-content';

const rels = (...entries: string[]) => `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries.join('')}</Relationships>`;
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

describe('contenu actif d’un DOCX (EC-31)', () => {
  it('rien pour un paquet ordinaire, même avec un lien hypertexte externe', () => {
    expect(
      findActiveContent([
        { name: '[Content_Types].xml', text: '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
        { name: 'word/document.xml' },
        { name: 'word/media/image1.png' },
        { name: 'word/_rels/document.xml.rels', text: rels(`<Relationship Id="rId9" Type="${R}/hyperlink" Target="https://exemple.org" TargetMode="External"/>`) },
      ]),
    ).toEqual([]);
  });

  it('macros, objet incorporé, ActiveX et modèle attaché distant', () => {
    const found = findActiveContent([
      { name: '[Content_Types].xml', text: '<Types><Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>' },
      { name: 'word/vbaProject.bin' },
      { name: 'word/embeddings/oleObject1.bin' },
      { name: 'word/activeX/activeX1.xml' },
      { name: 'word/activeX/_rels/activeX1.xml.rels', text: rels() },
      { name: 'word/_rels/settings.xml.rels', text: rels(`<Relationship TargetMode='External' Target='http://exemple.invalid/modele.dotm' Id='rId1' Type='${R}/attachedTemplate'/>`) },
    ]);
    expect(found).toEqual([
      'Macros (word/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.',
      'Objet incorporé (word/embeddings/oleObject1.bin) : il peut contenir un programme ou un autre fichier.',
      'Contrôle ActiveX (word/activeX/activeX1.xml).',
      'Ressource externe chargée à l’ouverture (modèle attaché : http://exemple.invalid/modele.dotm).',
    ]);
  });

  it('document « prenant en charge les macros » renommé, image liée à distance', () => {
    const found = findActiveContent([
      { name: '[Content_Types].xml', text: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override ContentType="application/vnd.ms-word.document.macroEnabled.main+xml"/></Types>' },
      { name: 'word/_rels/document.xml.rels', text: rels(`<Relationship Id="rId4" Type="${R}/image" Target="https://exemple.invalid/pixel.png" TargetMode="External"/>`) },
    ]);
    expect(found).toEqual([
      'Macros (type de document « prenant en charge les macros ») : du code que l’application qui ouvre le fichier peut exécuter.',
      'Ressource externe chargée à l’ouverture (image liée : https://exemple.invalid/pixel.png).',
    ]);
  });
});

describe('OOXML : relations et types sur le XML analysé (relance 2 de L, R1-L-9)', () => {
  it('`TargetMode` écrit en entité, relations préfixées, déclaration de type PUBLIC : reconnus', () => {
    const prefixed = `<?xml version="1.0"?>\n<r:Relationships xmlns:r="http://schemas.openxmlformats.org/package/2006/relationships"><r:Relationship Id="rId9" Type="${R}/attachedTemplate" Target="http://exemple.invalid/m.dotm" TargetMode="&#69;xternal"/></r:Relationships>`;
    expect(findActiveContent([{ name: 'word/_rels/settings.xml.rels', text: prefixed }])).toEqual(['Ressource externe chargée à l’ouverture (modèle attaché : http://exemple.invalid/m.dotm).']);
  });

  it('relation dans un autre espace de noms : ignorée ; partie de relations illisible : signalée', () => {
    expect(findActiveContent([{ name: 'x.rels', text: `<Relationships xmlns="urn:autre"><Relationship Type="${R}/image" Target="https://x" TargetMode="External"/></Relationships>` }])).toEqual([]);
    expect(findActiveContent([{ name: 'word/_rels/document.xml.rels', text: '<Relationships' }])[0]).toMatch(/^Partie illisible \(word\/_rels\/document\.xml\.rels : /);
  });
});


describe('classeurs et présentations OOXML (mission 2 de L)', () => {
  const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  it('objets incorporés, ActiveX, feuilles de macros Excel 4.0, modèle de données', () => {
    expect(findActiveContent([{ name: 'xl/embeddings/oleObject1.bin' }, { name: 'ppt/embeddings/oleObject2.bin' }, { name: 'ppt/activeX/activeX1.xml' }, { name: 'xl/macrosheets/sheet1.xml' }, { name: 'xl/model/item.data' }])).toEqual([
      'Objet incorporé (xl/embeddings/oleObject1.bin) : il peut contenir un programme ou un autre fichier.',
      'Objet incorporé (ppt/embeddings/oleObject2.bin) : il peut contenir un programme ou un autre fichier.',
      'Contrôle ActiveX (ppt/activeX/activeX1.xml).',
      'Feuille de macros Excel 4.0 (xl/macrosheets/sheet1.xml) : du code que le tableur peut exécuter.',
      'Modèle de données (xl/model/item.data) : il peut se connecter à des sources de données externes.',
    ]);
  });

  it('liaisons DDE et OLE, connexions de données', () => {
    const link = `<externalLink xmlns="${S}"><ddeLink ddeService="cmd" ddeTopic="/C calc"/></externalLink>`;
    const ole = `<externalLink xmlns="${S}"><oleLink progId="Excel.Sheet.12"/></externalLink>`;
    const conn = `<connections xmlns="${S}"><connection id="1" name="Base clients" type="1"><dbPr connection="DSN=Clients" command="SELECT *"/></connection></connections>`;
    expect(findActiveContent([{ name: 'xl/externalLinks/externalLink1.xml', text: link }, { name: 'xl/externalLinks/externalLink2.xml', text: ole }, { name: 'xl/connections.xml', text: conn }])).toEqual([
      'Liaison DDE (xl/externalLinks/externalLink1.xml : cmd|/C calc) : mise à jour depuis un autre programme.',
      'Liaison OLE (xl/externalLinks/externalLink2.xml : Excel.Sheet.12) : mise à jour depuis un autre programme.',
      'Connexion de données (xl/connections.xml : Base clients, dbPr) : le tableur peut lire une source externe à l’ouverture ou à l’actualisation.',
    ]);
  });

  it('formules qui lisent une source externe (DDE, WEBSERVICE) ; formule ordinaire non signalée', () => {
    const sheet = (f: string) => `<worksheet xmlns="${S}"><sheetData><row r="1"><c r="A1"><f>${f}</f><v>0</v></c></row></sheetData></worksheet>`;
    expect(findActiveContent([{ name: 'xl/worksheets/sheet1.xml', text: sheet("cmd|' /C calc'!A0") }])).toEqual(["Formule qui lit une source externe (xl/worksheets/sheet1.xml : =cmd|' /C calc'!A0)."]);
    expect(findActiveContent([{ name: 'xl/worksheets/sheet1.xml', text: sheet('WEBSERVICE(&quot;https://exemple.invalid&quot;)') }])[0]).toMatch(/^Formule qui lit une source externe/);
    expect(findActiveContent([{ name: 'xl/worksheets/sheet1.xml', text: sheet('SUM(A2:A9)*2') }])).toEqual([]);
  });
});
