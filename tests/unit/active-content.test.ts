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
      'Macros (word/vbaProject.bin) : du code que le traitement de texte peut exécuter.',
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
      'Macros (type de document « prenant en charge les macros ») : du code que le traitement de texte peut exécuter.',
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

