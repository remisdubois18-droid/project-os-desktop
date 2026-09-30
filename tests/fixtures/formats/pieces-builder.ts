/**
 * Fichiers d'essai des formats importés comme pièce (mission 4 de L, FMT-6) : XML Word 2003, message `.eml`, dessin ODF
 * (paquet et à plat), formule ODF, diagramme Visio. Écrits à la main dans la forme des logiciels d'origine ; aucun n'est
 * produit par Word, Outlook, LibreOffice ou Visio eux-mêmes (recette).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { utf16le, writeCfb } from './cfb-writer';
import { writeZip } from './odf-builder';

const put = (path: string, data: string | Buffer): string => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  return path;
};

const ODF_NS =
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:math="http://www.w3.org/1998/Math/MathML"';

export function writeWord2003(path: string): string {
  return put(
    path,
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<?mso-application progid="Word.Document"?>\n' +
      '<w:wordDocument xmlns:w="http://schemas.microsoft.com/office/word/2003/wordml" xmlns:wx="http://schemas.microsoft.com/office/word/2003/auxHint" xmlns:o="urn:schemas-microsoft-com:office:office">' +
      '<o:DocumentProperties><o:Author>Camille Martin</o:Author></o:DocumentProperties>' +
      '<w:body><wx:sect><w:p><w:r><w:t>Compte rendu — comité</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>Décision :</w:t></w:r><w:r><w:tab/><w:t>valider la phase</w:t></w:r><w:r><w:br/><w:t>suite</w:t></w:r></w:p>' +
      '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cellule A</w:t></w:r></w:p></w:tc></w:tr></w:tbl>' +
      '<w:sectPr/></wx:sect></w:body></w:wordDocument>',
  );
}

export function writeEml(path: string): string {
  const b = 'frontiere-42';
  return put(
    path,
    [
      'From: =?UTF-8?Q?Camille_Martin?= <camille@exemple.invalid>',
      'To: equipe@exemple.invalid',
      'Date: Tue, 30 Sep 2026 10:00:00 +0200',
      'Subject: =?UTF-8?B?Q29tcHRlIHJlbmR1IGR1IGNvbWl0w6k=?=',
      'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${b}"`,
      '',
      `--${b}`,
      'Content-Type: multipart/alternative; boundary="alt"',
      '',
      '--alt',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Bonjour,=0A=0ALe comit=C3=A9 a valid=C3=A9 la phase 2.',
      '--alt',
      'Content-Type: text/html; charset=utf-8',
      '',
      '<p>Bonjour,</p><p>Le comité a validé la phase 2.</p>',
      '--alt--',
      `--${b}`,
      'Content-Type: application/pdf; name="compte-rendu.pdf"',
      'Content-Disposition: attachment; filename="compte-rendu.pdf"',
      'Content-Transfer-Encoding: base64',
      '',
      'JVBERi0xLjQKJSVFT0YK',
      `--${b}--`,
      '',
    ].join('\r\n'),
  );
}

const ODG_CONTENT = `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${ODF_NS} office:version="1.3"><office:body><office:drawing><draw:page draw:name="Organisation"><draw:frame svg:x="1cm" svg:y="1cm" svg:width="5cm" svg:height="2cm"><draw:text-box><text:p>Direction</text:p></draw:text-box></draw:frame><draw:custom-shape svg:x="1cm" svg:y="4cm" svg:width="5cm" svg:height="2cm"><text:p>Service projet</text:p></draw:custom-shape></draw:page></office:drawing></office:body></office:document-content>`;

export function writeOdg(path: string): string {
  return writeZip(path, [
    { name: 'mimetype', data: Buffer.from('application/vnd.oasis.opendocument.graphics') },
    { name: 'content.xml', data: Buffer.from(ODG_CONTENT) },
    { name: 'META-INF/manifest.xml', data: Buffer.from('<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.graphics"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>') },
  ]);
}

export function writeFodg(path: string): string {
  return put(path, `<?xml version="1.0" encoding="UTF-8"?><office:document ${ODF_NS} office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.graphics"><office:body><office:drawing><draw:page draw:name="Plan"><draw:frame svg:width="5cm" svg:height="2cm"><draw:text-box><text:p>Salle A</text:p></draw:text-box></draw:frame></draw:page></office:drawing></office:body></office:document>`);
}

export function writeFormula(path: string): string {
  const content = `<?xml version="1.0" encoding="UTF-8"?><math:math xmlns:math="http://www.w3.org/1998/Math/MathML" display="block"><math:semantics><math:mrow><math:mi>E</math:mi><math:mo>=</math:mo><math:mi>m</math:mi><math:msup><math:mi>c</math:mi><math:mn>2</math:mn></math:msup></math:mrow><math:annotation encoding="StarMath 5.0">E = m c^2</math:annotation></math:semantics></math:math>`;
  return writeZip(path, [
    { name: 'mimetype', data: Buffer.from('application/vnd.oasis.opendocument.formula') },
    { name: 'content.xml', data: Buffer.from(content) },
  ]);
}

const VISIO_NS = 'http://schemas.microsoft.com/office/visio/2012/main';

export function writeVsdx(path: string): string {
  const REL = 'http://schemas.microsoft.com/visio/2010/relationships';
  const page = (shapes: string[]) =>
    `<?xml version="1.0" encoding="UTF-8"?><PageContents xmlns="${VISIO_NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve"><Shapes>${shapes
      .map(
        (t, k) =>
          `<Shape ID="${k + 1}" Type="Shape"><Cell N="PinX" V="${2 + k * 3}"/><Cell N="PinY" V="4"/><Cell N="Width" V="2"/><Cell N="Height" V="1"/><Cell N="LocPinX" V="1" F="Width*0.5"/><Cell N="LocPinY" V="0.5" F="Height*0.5"/><Section N="Geometry" IX="0"><Row T="MoveTo" IX="1"><Cell N="X" V="0"/><Cell N="Y" V="0"/></Row><Row T="LineTo" IX="2"><Cell N="X" V="2"/><Cell N="Y" V="0"/></Row><Row T="LineTo" IX="3"><Cell N="X" V="2"/><Cell N="Y" V="1"/></Row><Row T="LineTo" IX="4"><Cell N="X" V="0"/><Cell N="Y" V="1"/></Row><Row T="LineTo" IX="5"><Cell N="X" V="0"/><Cell N="Y" V="0"/></Row></Section><Text><cp IX="0"/>${t}</Text></Shape>`,
      )
      .join('')}</Shapes></PageContents>`;
  const rels = (items: [string, string, string][]) =>
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`).join('')}</Relationships>`;
  const pageSheet = (id: number, name: string) => `<Page ID="${id}" NameU="${name}" Name="${name}"><PageSheet><Cell N="PageWidth" V="11"/><Cell N="PageHeight" V="8.5"/></PageSheet><Rel r:id="rId${id + 1}"/></Page>`;
  return writeZip(path, [
    {
      name: '[Content_Types].xml',
      data: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/visio/document.xml" ContentType="application/vnd.ms-visio.drawing.main+xml"/><Override PartName="/visio/pages/pages.xml" ContentType="application/vnd.ms-visio.pages+xml"/><Override PartName="/visio/pages/page1.xml" ContentType="application/vnd.ms-visio.page+xml"/><Override PartName="/visio/pages/page2.xml" ContentType="application/vnd.ms-visio.page+xml"/></Types>',
      ),
    },
    { name: '_rels/.rels', data: Buffer.from(rels([['rId1', `${REL}/document`, 'visio/document.xml']])) },
    { name: 'visio/document.xml', data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><VisioDocument xmlns="${VISIO_NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><DocumentSettings/></VisioDocument>`) },
    { name: 'visio/_rels/document.xml.rels', data: Buffer.from(rels([['rId1', `${REL}/pages`, 'pages/pages.xml']])) },
    { name: 'visio/pages/pages.xml', data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><Pages xmlns="${VISIO_NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${pageSheet(0, 'Page-1')}${pageSheet(1, 'Page-2')}</Pages>`) },
    { name: 'visio/pages/_rels/pages.xml.rels', data: Buffer.from(rels([['rId1', `${REL}/page`, 'page1.xml'], ['rId2', `${REL}/page`, 'page2.xml']])) },
    { name: 'visio/pages/page1.xml', data: Buffer.from(page(['Demande', 'Analyse &amp; cadrage'])) },
    { name: 'visio/pages/page2.xml', data: Buffer.from(page(['Mise en service'])) },
  ]);
}

/** Message Outlook `.msg` : propriétés en flux, date d'envoi dans les propriétés fixes, une pièce jointe PDF. */
export function writeMsg(path: string): string {
  const prop = (id: string, value: string) => ({ name: `__substg1.0_${id}001F`, data: utf16le(value) });
  const fixed = new Uint8Array(32 + 16);
  const v = new DataView(fixed.buffer);
  v.setUint32(32, 0x00390040, true);
  // 2026-09-30T08:00:00Z en FILETIME (centaines de nanosecondes depuis 1601).
  v.setBigUint64(40, (BigInt(Date.UTC(2026, 8, 30, 8, 0, 0)) + 11_644_473_600_000n) * 10_000n, true);
  const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
  return put(
    path,
    Buffer.from(
      writeCfb([
        { name: '__properties_version1.0', data: fixed },
        prop('0037', 'Compte rendu du comité'),
        prop('0C1A', 'Camille Martin'),
        prop('5D01', 'camille@exemple.invalid'),
        prop('0E04', 'Équipe projet'),
        prop('1000', 'Bonjour,\r\n\r\nLe comité a validé la phase 2.'),
        {
          name: '__attach_version1.0_#00000000',
          children: [prop('3707', 'compte-rendu.pdf'), prop('370E', 'application/pdf'), { name: '__substg1.0_37010102', data: pdf }],
        },
      ]),
    ),
  );
}

/** Planning MPX (en-tête, ordre des dates, titre, ressource, tâches), dans la forme de l'essai de l'import (chantier R). */
export function writeMpx(path: string): string {
  return put(
    path,
    Buffer.from(
      [
        'MPX,Microsoft Project for Windows,4.0,ANSI',
        '12,1,0,8:00,/,:,am,pm,0,0',
        '30,Refonte intranet',
        '40,Nom,Initiales',
        '41,1,2',
        '50,Camille Martin,CM',
        '60,Nom,Début,Fin,Noms des ressources',
        '61,1,50,51,72',
        '70,Étude préalable,16/10/26 08:00,22/10/26 17:00,Camille Martin',
        '70,Recette,02/11/26,06/11/26,',
        '',
      ].join('\r\n'),
      'latin1',
    ),
  );
}

/** XML de projet (MSPDI) enregistré en `.xml`. */
export function writeMspdi(path: string): string {
  return put(
    path,
    `<?xml version="1.0" encoding="UTF-8"?>
<Project xmlns="http://schemas.microsoft.com/project"><Name>refonte.xml</Name><Title>Refonte intranet</Title>
<Tasks><Task><UID>0</UID><ID>0</ID><Name>Refonte</Name></Task>
<Task><UID>1</UID><ID>1</ID><Name>Étude préalable</Name><Start>2026-10-16T08:00:00</Start><Finish>2026-10-22T17:00:00</Finish></Task>
<Task><UID>2</UID><ID>2</ID><Name>Recette</Name><Start>2026-11-02T08:00:00</Start><Finish>2026-11-06T17:00:00</Finish>
<PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type></PredecessorLink></Task></Tasks>
<Resources><Resource><UID>1</UID><ID>1</ID><Name>Camille Martin</Name></Resource></Resources>
<Assignments><Assignment><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID></Assignment></Assignments></Project>`,
  );
}
