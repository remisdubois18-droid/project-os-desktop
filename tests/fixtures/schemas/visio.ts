/** Fichiers Visio d'essai, écrits à la main d'après le format public (`.vsdx`) : gabarits, groupes, couloirs, liens accrochés ou posés. */
import { writeEntries, type Entry } from '../../../src/backend/modules/documents/package';

const NS = 'xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const RELS = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';

export const cell = (n: string, v: number | string) => `<Cell N="${n}" V="${v}"/>`;
export interface VisioShape {
  id: number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  master?: number;
  text?: string;
  extra?: string;
  inside?: string;
  attrs?: string;
}
/** Forme : `x`, `y` au centre, en pouces, ordonnée vers le haut. Sans taille : celle du gabarit. */
export const shape = (s: VisioShape) =>
  `<Shape ID="${s.id}" Type="${s.inside ? 'Group' : 'Shape'}"${s.master === undefined ? '' : ` Master="${s.master}"`}${s.attrs ?? ''}>` +
  (s.x === undefined ? '' : cell('PinX', s.x)) + (s.y === undefined ? '' : cell('PinY', s.y)) +
  (s.w === undefined ? '' : cell('Width', s.w) + cell('LocPinX', s.w / 2)) + (s.h === undefined ? '' : cell('Height', s.h) + cell('LocPinY', s.h / 2)) +
  (s.extra ?? '') + (s.text === undefined ? '' : `<Text>${s.text}</Text>`) + (s.inside ? `<Shapes>${s.inside}</Shapes>` : '') + '</Shape>';
export const connector = (id: number, from: [number, number], to: [number, number], text = '', extra = cell('EndArrow', 4)) => shape({ id, text, extra: cell('BeginX', from[0]) + cell('BeginY', from[1]) + cell('EndX', to[0]) + cell('EndY', to[1]) + extra });
export const glue = (id: number, from: number, to: number) => `<Connect FromSheet="${id}" FromCell="BeginX" ToSheet="${from}" ToCell="PinX"/><Connect FromSheet="${id}" FromCell="EndX" ToSheet="${to}" ToCell="PinX"/>`;
export const pageXml = (shapes: string, connects = '') => `<PageContents ${NS}><Shapes>${shapes}</Shapes><Connects>${connects}</Connects></PageContents>`;

export interface VisioFile {
  pages: { name: string; xml: string; attrs?: string; sheet?: string }[];
  /** Gabarits : numéro, nom, taille, contenu supplémentaire de la forme. */
  masters?: { id: number; name: string; w?: number; h?: number; extra?: string }[];
  more?: Entry[];
  /** Cible écrite dans les relations de la première page, pour un fichier fabriqué. */
  firstTarget?: string;
}
const text = (name: string, xml: string): Entry => ({ name, data: Buffer.from(`<?xml version="1.0" encoding="utf-8"?>${xml}`, 'utf8') });
const rel = (k: number, target: string) => `<Relationship Id="rId${k + 1}" Type="page" Target="${target}"/>`;

export function visioParts({ pages, masters = [], more = [], firstTarget }: VisioFile): Entry[] {
  return [
    text('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    text('visio/pages/pages.xml', `<Pages ${NS}>${pages.map((p, k) => `<Page ID="${k}" Name="${p.name}"${p.attrs ?? ''}><PageSheet>${p.sheet ?? ''}</PageSheet><Rel r:id="rId${k + 1}"/></Page>`).join('')}</Pages>`),
    text('visio/pages/_rels/pages.xml.rels', `<Relationships ${RELS}>${pages.map((_p, k) => rel(k, k === 0 && firstTarget ? firstTarget : `page${k + 1}.xml`)).join('')}</Relationships>`),
    ...pages.map((p, k) => text(`visio/pages/page${k + 1}.xml`, p.xml)),
    ...(masters.length === 0
      ? []
      : [
          text('visio/masters/masters.xml', `<Masters ${NS}>${masters.map((m, k) => `<Master ID="${m.id}" NameU="${m.name}"><Rel r:id="rId${k + 1}"/></Master>`).join('')}</Masters>`),
          text('visio/masters/_rels/masters.xml.rels', `<Relationships ${RELS}>${masters.map((_m, k) => rel(k, `master${k + 1}.xml`)).join('')}</Relationships>`),
          ...masters.map((m, k) => text(`visio/masters/master${k + 1}.xml`, `<MasterContents ${NS}><Shapes>${shape({ id: 5, x: 0, y: 0, w: m.w ?? 1, h: m.h ?? 0.75, extra: m.extra ?? '' })}</Shapes></MasterContents>`)),
        ]),
    ...more,
  ];
}
export const writeVisio = (file: string, content: VisioFile): string => {
  writeEntries(file, visioParts(content));
  return file;
};

/** Circuit d'une demande : début, étape, décision, document, base, fin ; deux couloirs ; liens accrochés, dont un à une partie de groupe. */
export const CIRCUIT: VisioFile = {
  masters: [
    { id: 1, name: 'Terminator' },
    { id: 2, name: 'Process' },
    { id: 3, name: 'Decision' },
    { id: 4, name: 'Document' },
    { id: 6, name: 'Database' },
    { id: 7, name: 'Swimlane' },
    { id: 8, name: 'CFF Container' },
    { id: 9, name: 'Dynamic connector', extra: cell('BeginX', 0) + cell('EndX', 1) + cell('EndArrow', 4) },
  ],
  pages: [
    {
      name: 'Circuit',
      xml: pageXml(
        shape({ id: 90, master: 8, x: 6, y: 5, w: 12, h: 4, text: 'Titre du cadre' }) +
          shape({ id: 91, master: 7, x: 6, y: 6, w: 12, h: 2, inside: shape({ id: 92, x: 0.2, y: 1, w: 0.4, h: 2, text: 'Accueil' }) }) +
          shape({ id: 93, master: 7, x: 6, y: 4, w: 12, h: 2, inside: shape({ id: 94, x: 0.2, y: 1, w: 0.4, h: 2, text: 'Service' }) }) +
          shape({ id: 1, master: 1, x: 1.5, y: 6, text: 'Demande reçue' }) +
          shape({ id: 2, master: 2, x: 3.5, y: 6, text: 'Vérifier\n<cp IX="0"/>le dossier', extra: cell('FillForegnd', '#5b9bd5') }) +
          shape({ id: 3, master: 3, x: 5.5, y: 4, text: 'Complet ?' }) +
          shape({ id: 4, master: 4, x: 7.5, y: 4, inside: shape({ id: 41, x: 0.5, y: 0.4, w: 1, h: 0.5, text: 'Réponse' }) }) +
          shape({ id: 5, master: 6, x: 9, y: 4, text: 'Registre' }) +
          shape({ id: 6, master: 1, x: 11, y: 4, text: 'Fin' }) +
          shape({ id: 7, master: 2, x: 11, y: 6 }) +
          shape({ id: 8, attrs: '', x: 2, y: 3, w: 1, h: 1, extra: '' }).replace('Type="Shape"', 'Type="Foreign"') +
          [20, 21, 22, 23, 24, 25].map((id) => shape({ id, master: 9, ...(id === 22 ? { text: 'Oui' } : id === 25 ? { text: 'Non' } : {}) })).join(''),
        glue(20, 1, 2) + glue(21, 2, 3) + glue(22, 3, 41) + glue(23, 4, 5) + glue(24, 5, 6) + glue(25, 3, 2),
      ),
    },
    { name: 'Fond', attrs: ' Background="1"', xml: pageXml(shape({ id: 1, x: 1, y: 1, w: 1, h: 1, text: 'Cartouche' })) },
    { name: 'Vide', xml: pageXml('') },
  ],
};
