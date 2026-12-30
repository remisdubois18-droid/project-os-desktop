/**
 * Compte rendu d'une visite (D-792) : la visite, les réserves vues ce jour-là avec leurs photos, puis celles qui restaient à lever. En PDF, un texte
 * illustré ; en classeur, les mêmes réserves en tableau. Fonctions pures : les photos arrivent déjà réduites et contrôlées.
 */
import type { NativePicture, NativePictures } from '../contracts/api/documents-native';
import { formatDateFr } from '../domain/dates';
import { fileLinkId, fileLinkName } from '../domain/link-fields';
import { POINT_WORDS, readGrid } from '../visits/grid';
import { RESERVE_STATUS_WORDS, type ReserveLine, type visitReport } from '../visits/compute';
import type { PrintBodyBlock } from './print-html';
import type { ListTable } from './project-lists-print';

export type VisitReport = NonNullable<ReturnType<typeof visitReport>>;
/** Une photo prête à imprimer et ses dimensions, en points de l'image. */
export interface ReportPhoto {
  picture: NativePicture;
  width: number;
  height: number;
}

/** Taille au plus d'une photo imprimée, en millimètres : deux tiennent sous une réserve. */
const PHOTO = { width: 110, height: 75 } as const;

/** Photos que ce compte rendu peut montrer : celles de la visite, puis celles de ses réserves. */
export const reportPhotos = (r: VisitReport): string[] => [...new Set([...r.visit.photos, ...r.seen.flatMap((x) => x.photos)])];

const text = (value: string, label?: string): PrintBodyBlock => ({ kind: 'paragraph', ...(label ? { label } : {}), spans: [{ kind: 'text', text: value }] });

export function reserveTable(heading: string, rows: readonly ReserveLine[]): ListTable {
  return {
    heading,
    columns: ['Réf.', 'Réserve', 'Situation', 'Entreprise', 'Lieu', 'Responsable', 'À lever pour le', 'Levée le'],
    rows: rows.map((r) => [r.ref, r.title, `${RESERVE_STATUS_WORDS[r.status]}${r.late ? ', en retard' : ''}`, r.company ?? '—', r.place ?? '—', r.owner ?? '—', r.due ? formatDateFr(r.due) : '—', r.lifted ? formatDateFr(r.lifted) : '—']),
  };
}

export function visitReportBody(r: VisitReport, photos: ReadonlyMap<string, ReportPhoto>): { body: PrintBodyBlock[]; pictures: NativePictures; missing: string[] } {
  const body: PrintBodyBlock[] = [];
  const pictures: NativePictures = {};
  const missing: string[] = [];
  const show = (links: readonly string[], of: string) => {
    const lost: string[] = [];
    for (const link of links) {
      const id = fileLinkId(link);
      const photo = photos.get(id);
      if (!photo) {
        lost.push(fileLinkName(link));
        continue;
      }
      pictures[id] = photo.picture;
      // Une petite image garde sa taille : agrandie, elle serait floue.
      const k = Math.min(25.4 / 96, PHOTO.width / photo.width, PHOTO.height / photo.height);
      body.push({ kind: 'image', picture: id, alt: `Photo de ${of} : ${fileLinkName(link)}`, width: Math.round(photo.width * k * 10) / 10, height: Math.round(photo.height * k * 10) / 10 });
    }
    // Une photo qui manque est dite, jamais tue.
    if (lost.length > 0) body.push(text(lost.join(', '), 'Pièces jointes non montrées'));
    missing.push(...lost);
  };
  const { visit } = r;
  if (visit.people) body.push(text(visit.people, 'Personnes présentes'));
  const grid = readGrid(visit.notes ?? '');
  const notes = [grid.before, grid.after].filter((x) => x.trim()).join('\n\n');
  if (notes) body.push({ kind: 'heading', text: 'Constats' }, text(notes));
  // Points contrôlés (D-1077) : ce qui ne va pas d'abord.
  if (grid.points.length > 0) {
    const order = ['ko', 'todo', 'ok', 'na'];
    const rows = [...grid.points].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state)).map((p) => [POINT_WORDS[p.state], p.text]);
    body.push({ kind: 'heading', text: `Points contrôlés (${grid.points.length})` }, { kind: 'table', columns: ['Constat', 'Point'], rows });
  }
  show(visit.photos, 'la visite');
  body.push({ kind: 'heading', text: `Réserves vues à cette visite (${r.seen.length})` });
  if (r.seen.length === 0) body.push(text('Aucune réserve.'));
  for (const x of r.seen) {
    body.push({ kind: 'heading', level: 2, text: `${x.ref} ${x.title}` });
    const facts = [
      `${RESERVE_STATUS_WORDS[x.status]}${x.lifted ? ` le ${formatDateFr(x.lifted)}` : ''}`,
      ...(x.company ? [`Entreprise : ${x.company}`] : []),
      ...(x.place ? [`Lieu : ${x.place}`] : []),
      ...(x.owner ? [`Responsable : ${x.owner}`] : []),
      ...(x.due ? [`À lever pour le ${formatDateFr(x.due)}${x.late ? ' (en retard)' : ''}`] : []),
    ];
    body.push(text(`${facts.join('. ')}.`));
    show(x.photos, x.ref);
  }
  if (r.earlier.length > 0) {
    const t = reserveTable('', r.earlier);
    body.push({ kind: 'heading', text: `Autres réserves à lever (${r.earlier.length})` }, { kind: 'table', columns: t.columns, rows: t.rows as string[][] });
  }
  return { body, pictures, missing };
}

/** « Visite du 4 mars 2027, bâtiment A. » */
export const visitWords = (r: VisitReport): string => `${r.visit.date ? `Visite du ${formatDateFr(r.visit.date)}` : 'Visite sans date'}${r.visit.place ? `, ${r.visit.place}` : ''}.`;
