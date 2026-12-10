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

/* ------------------------------------------------------------------ D-288, tranche Doc-I (ajout) */

const COMMENTS_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml';
const HEADER_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml';
const FOOTER_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Commentaire de relecture fabriqué « façon Word » (auteur, date, initiales, un ou plusieurs paragraphes). */
export interface FixtureComment {
  id: string;
  author: string;
  date: string;
  paragraphs: string[];
}

/** Partie `word/comments.xml` des commentaires donnés. */
export function commentsXml(comments: readonly FixtureComment[]): string {
  const one = (c: FixtureComment) =>
    `<w:comment w:id="${c.id}" w:author="${c.author}" w:date="${c.date}" w:initials="${c.author
      .split(' ')
      .map((w) => w[0])
      .join('')}">${c.paragraphs.map((t) => `<w:p><w:pPr><w:pStyle w:val="Commentaire"/></w:pPr><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`).join('')}</w:comment>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:comments ${NS}>${comments.map(one).join('')}</w:comments>`;
}

/** Commentaires du DOCX annoté par un partenaire (Marie Martin, Paul Durand ; données fictives). */
export const ANNOTATED_COMMENTS: FixtureComment[] = [
  { id: '0', author: 'Marie Martin', date: '2026-11-03T09:15:00Z', paragraphs: ['Préciser la date de fin.'] },
  { id: '1', author: 'Paul Durand', date: '2026-11-04T16:40:00Z', paragraphs: ['Qui valide ce point ?', 'Voir avec Claire.'] },
];

/**
 * Corps d'un compte rendu annoté « façon Word » : un paragraphe sans annotation, un passage commenté (plage sur deux runs, renvoi),
 * une insertion et une suppression suivies d'auteurs différents, une ligne de tableau insérée en révision (`w:trPr/w:ins`), un
 * commentaire posé sur un point (sans plage), un paragraphe final sans annotation.
 */
export function annotatedBody(): string {
  const cell = (t: string) => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${p(t)}</w:tc>`;
  return [
    p('Compte rendu du comité de pilotage'),
    '<w:p><w:r><w:t xml:space="preserve">Le lot 2 est livré avec un </w:t></w:r><w:commentRangeStart w:id="0"/><w:r><w:t>délai de </w:t></w:r><w:r><w:t>six semaines</w:t></w:r><w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r><w:r><w:t>.</w:t></w:r></w:p>',
    '<w:p><w:r><w:t xml:space="preserve">La mise en service est prévue</w:t></w:r><w:ins w:id="11" w:author="Marie Martin" w:date="2026-11-03T09:20:00Z"><w:r><w:t xml:space="preserve"> après la recette</w:t></w:r></w:ins><w:del w:id="12" w:author="Paul Durand" w:date="2026-11-04T16:45:00Z"><w:r><w:delText xml:space="preserve"> en janvier</w:delText></w:r></w:del><w:r><w:t>.</w:t></w:r></w:p>',
    `<w:tbl><w:tblPr><w:tblW w:w="6000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>${cell('Action')}${cell('Échéance')}</w:tr><w:tr><w:trPr><w:ins w:id="13" w:author="Marie Martin" w:date="2026-11-03T09:30:00Z"/></w:trPr>${cell('Recette')}${cell('Mars')}</w:tr></w:tbl>`,
    '<w:p><w:r><w:t xml:space="preserve">Prochain comité en avril.</w:t></w:r><w:r><w:commentReference w:id="1"/></w:r></w:p>',
    p('Paragraphe final sans annotation.'),
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
}

/** Écrit un DOCX annoté (corps `annotatedBody`, commentaires `ANNOTATED_COMMENTS`), sans en-tête. */
export function writeAnnotatedDocx(path: string, body = annotatedBody(), comments: readonly FixtureComment[] | null = ANNOTATED_COMMENTS): string {
  if (existsSync(path)) unlinkSync(path);
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${comments ? `<Override PartName="/word/comments.xml" ContentType="${COMMENTS_TYPE}"/>` : ''}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${comments ? `<Relationship Id="rIdC1" Type="${REL}/comments" Target="comments.xml"/>` : ''}</Relationships>`;
  const w = new ZipWriter(path);
  w.add('[Content_Types].xml', Buffer.from(types));
  w.add('_rels/.rels', Buffer.from(ROOT_RELS));
  w.add('word/_rels/document.xml.rels', Buffer.from(rels));
  w.add('word/document.xml', Buffer.from(documentXml(body)));
  if (comments) w.add('word/comments.xml', Buffer.from(commentsXml(comments)));
  w.finish();
  return path;
}

/** Champ simple (`PAGE`, `NUMPAGES`…) avec son résultat en cache, comme Word l'écrit. */
export const simpleField = (instr: string, cached: string) => `<w:fldSimple w:instr=" ${instr} "><w:r><w:t>${cached}</w:t></w:r></w:fldSimple>`;
/** Champ complexe (`fldChar` begin / instrText / separate / résultat / end), comme Word l'écrit. */
export const complexField = (instr: string, cached: string) =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${cached}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;

/** Corps d'un modèle de livrable dans le sous-ensemble natif (paragraphes simples), en-tête et pied par défaut reliés. */
export function runningTemplateBody(paragraphs = 60): string {
  return [
    p('Note de suivi {{nom}}'),
    p('Référence : {{reference}}'),
    ...Array.from({ length: paragraphs }, (_, i) => p(`Paragraphe ${i + 1} du suivi : avancement des lots, points ouverts et décisions à préparer pour le comité.`)),
    `<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/><w:footerReference w:type="default" r:id="rIdF1"/><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>`,
  ].join('');
}

/** En-tête du modèle : nom du projet et référence (emplacements) ; pied : version (emplacement), numéro de page et nombre de pages (champs). */
export const RUNNING_HEADER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ${NS}>${p('{{nom}} — Réf. {{reference}}')}</w:hdr>`;
export const RUNNING_FOOTER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr ${NS}><w:p><w:r><w:t xml:space="preserve">Version {{version}} — Page </w:t></w:r>${simpleField('PAGE', '1')}<w:r><w:t xml:space="preserve"> sur </w:t></w:r>${complexField('NUMPAGES', '1')}</w:p></w:ftr>`;

/** Écrit un modèle DOCX avec en-tête et pied de page par défaut (corps `runningTemplateBody`). */
export function writeRunningTemplate(path: string, opts: { body?: string; header?: string; footer?: string } = {}): string {
  if (existsSync(path)) unlinkSync(path);
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="${HEADER_TYPE}"/><Override PartName="/word/footer1.xml" ContentType="${FOOTER_TYPE}"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdH1" Type="${REL}/header" Target="header1.xml"/><Relationship Id="rIdF1" Type="${REL}/footer" Target="footer1.xml"/></Relationships>`;
  const w = new ZipWriter(path);
  w.add('[Content_Types].xml', Buffer.from(types));
  w.add('_rels/.rels', Buffer.from(ROOT_RELS));
  w.add('word/_rels/document.xml.rels', Buffer.from(rels));
  w.add('word/document.xml', Buffer.from(documentXml(opts.body ?? runningTemplateBody())));
  w.add('word/header1.xml', Buffer.from(opts.header ?? RUNNING_HEADER));
  w.add('word/footer1.xml', Buffer.from(opts.footer ?? RUNNING_FOOTER));
  w.finish();
  return path;
}
