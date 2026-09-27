/**
 * Construction de fichiers DOCX de test, fidèles à ce que produit Word : texte découpé en plusieurs « runs »,
 * marques du correcteur au milieu d'un emplacement, en-tête, tableau avec ligne répétée.
 * Utilise l'utilitaire ZIP de l'application (aucune dépendance).
 */
import { existsSync, renameSync, unlinkSync } from 'node:fs';
import { ZipReader, ZipWriter } from '../../../src/backend/util/zip';

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

export const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdH1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>`;

/** Paragraphe simple (un seul run). */
export const p = (text: string, rPr = '') => `<w:p><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

/** Cellule de tableau contenant un paragraphe. */
const tc = (inner: string) => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr>${inner}</w:tc>`;

/** Corps de la « note » de test : emplacements simples, découpés, liste en tableau. */
export function noteBody(): string {
  return [
    // Emplacement découpé par Word en deux runs, avec une marque du correcteur au milieu.
    '<w:p><w:pPr><w:pStyle w:val="Titre"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Note — {{pro</w:t></w:r><w:proofErr w:type="spellStart"/><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>jet}}</w:t></w:r><w:proofErr w:type="spellEnd"/></w:p>',
    '<w:p><w:r><w:t xml:space="preserve">Objectif : </w:t></w:r><w:r><w:t>{{</w:t></w:r><w:r><w:t>objectif</w:t></w:r><w:r><w:t>}}</w:t></w:r></w:p>',
    p('Responsable : {{responsable}}'),
    p('Rédacteur : {{redacteur}} — statut {{statut}}'),
    `<w:tbl><w:tblPr><w:tblW w:w="6000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid>`,
    `<w:tr>${tc(p('Réf.'))}${tc(p('Action'))}${tc(p('Échéance'))}</w:tr>`,
    `<w:tr>${tc(p('{{actions.ref}}'))}${tc(p('{{actions.titre}}'))}${tc(p('{{actions.echeance}}'))}</w:tr>`,
    '</w:tbl>',
    p('Généré le {{date}}.'),
    '<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
}

export function documentXml(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}><w:body>${body}</w:body></w:document>`;
}

export function headerXml(text: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ${NS}>${p(text)}</w:hdr>`;
}

/** Écrit un DOCX minimal valide (document, en-tête, relations). */
export function writeDocx(path: string, body = noteBody(), header = 'Référence {{reference}}', extra: { name: string; text: string }[] = []): string {
  if (existsSync(path)) unlinkSync(path);
  const w = new ZipWriter(path);
  w.add('[Content_Types].xml', Buffer.from(CONTENT_TYPES));
  w.add('_rels/.rels', Buffer.from(ROOT_RELS));
  w.add('word/_rels/document.xml.rels', Buffer.from(DOC_RELS));
  w.add('word/document.xml', Buffer.from(documentXml(body)));
  w.add('word/header1.xml', Buffer.from(headerXml(header)));
  for (const e of extra) w.add(e.name, Buffer.from(e.text));
  w.finish();
  return path;
}

/** Lit une partie d'un DOCX. */
export function readPart(path: string, name = 'word/document.xml'): string {
  const z = ZipReader.open(path);
  try {
    const e = z.find(name);
    if (!e) throw new Error(`Partie absente : ${name}`);
    return z.read(e).toString('utf8');
  } finally {
    z.close();
  }
}

/** Réécrit un DOCX en transformant ses parties XML (simule une modification dans un éditeur). */
export function editDocx(path: string, transform: (xml: string, name: string) => string): void {
  const z = ZipReader.open(path);
  const entries = z.entries.map((e) => ({ name: e.name, data: z.read(e) }));
  z.close();
  const temp = `${path}.edit`;
  if (existsSync(temp)) unlinkSync(temp);
  const w = new ZipWriter(temp);
  for (const e of entries) w.add(e.name, e.name.endsWith('.xml') ? Buffer.from(transform(e.data.toString('utf8'), e.name)) : e.data);
  w.finish();
  unlinkSync(path);
  // Renommage : même chemin, contenu nouveau (comme un enregistrement par l'éditeur).
  renameSync(temp, path);
}

/** Remplace le texte d'un contrôle de contenu balisé `pos:<tag>` (première occurrence). */
export function setControlText(xml: string, tag: string, text: string): string {
  const re = new RegExp(`(<w:tag w:val="${tag.replace(/[[\].]/g, '\\$&')}"/>[\\s\\S]*?<w:sdtContent>)([\\s\\S]*?)(</w:sdtContent>)`);
  if (!re.test(xml)) throw new Error(`Contrôle introuvable : ${tag}`);
  return xml.replace(re, (_, a: string, _b: string, c: string) => `${a}<w:r><w:t xml:space="preserve">${text}</w:t></w:r>${c}`);
}

/** Propriétés de document identifiantes (auteur, société) pour les tests d'anonymisation. */
export const IDENTIFYING_PROPS = [
  {
    name: 'docProps/core.xml',
    text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Note</dc:title><dc:creator>Camille Martin</dc:creator><cp:lastModifiedBy>Dominique Durand</cp:lastModifiedBy></cp:coreProperties>',
  },
  {
    name: 'docProps/app.xml',
    text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Company>Exemple SA</Company><Manager>Alex Petit</Manager></Properties>',
  },
];
