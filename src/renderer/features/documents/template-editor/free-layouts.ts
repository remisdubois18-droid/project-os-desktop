/** Blocs neufs et dispositions toutes prêtes d'une diapositive libre (D-693). Les données proposées existent dans la méthode du modèle. */
import type { ListSourceOption, SourceCatalog, SourceOption } from '../../../../core/contracts/api/documents';
import type { FreeBlock } from '../../../../core/contracts/api/documents-template-editor';
import { FILL_LIST, PHASES_LIST } from '../../../../core/documents/sources';
import type { ListChoice } from '../../../../core/documents/template-slots';

export interface FreeData {
  /** `null` ou absent : le modèle n'est encore relié à aucune méthode. */
  catalog: SourceCatalog | null | undefined;
  /** Relie ces colonnes et rend leurs emplacements, dans l'ordre. */
  link: (choice: ListChoice) => string[];
}
type Frame = Pick<FreeBlock, 'x' | 'y' | 'w' | 'h'>;

export const freeLists = (catalog: SourceCatalog | null | undefined): ListSourceOption[] => (catalog?.lists ?? []).filter((l) => l.typeKey !== FILL_LIST && l.columns.length > 0);
const named = (l: ListSourceOption, ...sources: string[]): SourceOption | undefined => l.columns.find((c) => sources.includes(c.source));

export const choiceOf = (l: ListSourceOption, filter: ListChoice['filter'], columns: readonly SourceOption[]): ListChoice => ({ typeKey: l.typeKey, label: l.label, filter, columns: columns.map(({ source, label }) => ({ source, label })) });
/** Ce qu'un graphique montre d'abord d'une liste : ses statuts. */
export const firstCategory = (l: ListSourceOption): SourceOption => named(l, 'state', 'status') ?? l.columns[0]!;
/** Ce qu'une frise montre d'abord d'une liste : son nom, sa date, son statut. */
export function firstTimeline(l: ListSourceOption): { label: SourceOption; date: SourceOption; detail: SourceOption | undefined } {
  return { label: named(l, 'title', 'label') ?? l.columns[0]!, date: named(l, 'plannedEnd') ?? l.columns.find((c) => /échéance|date|fin/i.test(c.label)) ?? l.columns[0]!, detail: named(l, 'state', 'status') };
}

export function newText(at: Frame, more: Partial<Extract<FreeBlock, { kind: 'text' }>> = {}): FreeBlock {
  return { kind: 'text', text: '', size: 18, ...more, ...at };
}
export function newChart(at: Frame, data: FreeData, form: Extract<FreeBlock, { kind: 'chart' }>['form'] = 'column', list = 0): FreeBlock | null {
  const lists = freeLists(data.catalog).filter((l) => l.typeKey !== PHASES_LIST);
  const l = lists[list] ?? lists[0] ?? freeLists(data.catalog)[0];
  if (!l) return null;
  const by = firstCategory(l);
  return { kind: 'chart', ...at, form, title: `${l.label} par ${by.label.toLowerCase()}`, category: data.link(choiceOf(l, 'all', [by]))[0]! };
}
export function newTimeline(at: Frame, data: FreeData): FreeBlock | null {
  const lists = freeLists(data.catalog);
  const l = lists.find((x) => x.typeKey === PHASES_LIST) ?? lists[0];
  if (!l) return null;
  const { label, date, detail } = firstTimeline(l);
  const row = data.link(choiceOf(l, 'all', [label, date, ...(detail ? [detail] : [])]));
  return { kind: 'timeline', ...at, label: row[0]!, date: row[1]!, ...(row[2] ? { detail: row[2] } : {}) };
}

export interface FreeLayout {
  key: string;
  label: string;
  hint: string;
  /** La disposition a besoin des données d'une méthode. */
  data: boolean;
  blocks: (data: FreeData) => (FreeBlock | null)[];
}
export const FREE_LAYOUTS: readonly FreeLayout[] = [
  { key: 'texte-graphique', label: 'Texte et graphique', hint: 'Vos points à gauche, un graphique à droite.', data: true, blocks: (d) => [newText({ x: 60, y: 190, w: 660, h: 560 }, { size: 24, bullets: true }), newChart({ x: 760, y: 190, w: 780, h: 560 }, d)] },
  { key: 'messages-frise', label: 'Messages et frise', hint: 'Trois messages, puis les étapes du projet.', data: true, blocks: (d) => [...[60, 560, 1060].map((x, i) => newText({ x, y: 190, w: 480, h: 220 }, { size: 24, align: 'center', fill: i === 0 ? 'accent' : 'light' })), newTimeline({ x: 60, y: 480, w: 1480, h: 300 }, d)] },
  { key: 'deux-graphiques', label: 'Deux graphiques', hint: 'Côte à côte, avec une phrase dessous.', data: true, blocks: (d) => [newChart({ x: 60, y: 190, w: 720, h: 480 }, d), newChart({ x: 820, y: 190, w: 720, h: 480 }, d, 'pie', 1), newText({ x: 60, y: 700, w: 1480, h: 90 }, { size: 18 })] },
  { key: 'image-texte', label: 'Image et texte', hint: 'Une grande image, votre texte à côté.', data: false, blocks: () => [{ kind: 'image', x: 60, y: 190, w: 880, h: 600 }, newText({ x: 980, y: 190, w: 560, h: 600 }, { size: 18 })] },
];
