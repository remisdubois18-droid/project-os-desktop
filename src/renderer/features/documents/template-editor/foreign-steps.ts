/** « Annuler » et « Rétablir » dans un classeur ou une présentation venus d'ailleurs (D-1160) : la saisie dit seulement ce qui change dans le fichier lu. */
import type { TemplateContent } from '../../../../core/contracts/api/documents-template-editor';
import { tracked, type Tracked } from '../../../components/undo/undo-history';
import { cellKey } from '../SheetCellEditor';
import { slideKey, slideOrderChange } from '../SlideTextEditor';

export interface ForeignDraft {
  slides: Readonly<Record<string, string>>;
  order: string[] | null;
  cells: Readonly<Record<string, string>>;
}
export const NOTHING_WRITTEN: ForeignDraft = { slides: {}, order: null, cells: {} };

type Read = Pick<TemplateContent, 'slides' | 'sheets'>;
type Texts = Readonly<Record<string, string>>;

const slideTexts = (c: Read): Texts => Object.fromEntries((c.slides ?? []).flatMap((s) => [...s.paragraphs, ...s.notes]).filter((p) => p.locked === null).map((p) => [slideKey(p), p.text]));
const cellTexts = (c: Read): Texts => Object.fromEntries((c.sheets ?? []).flatMap((s) => s.rows.flatMap((r) => r.cells).filter((x) => x.locked === null).map((x) => [cellKey(s.name, x.ref), x.text])));

/** Textes d'avant qui ne sont plus dans le fichier ; `null` : ses parties ont bougé, un ancien état ne s'y retrouverait pas. */
function replaced(before: Texts, after: Texts): Texts | null {
  const keys = Object.keys(before);
  if (keys.length !== Object.keys(after).length || keys.some((k) => after[k] === undefined)) return null;
  return Object.fromEntries(keys.filter((k) => before[k] !== after[k]).map((k) => [k, before[k]!]));
}

/** Après un enregistrement, le fichier relu devient le départ : chaque ancien état reprend les textes qu'il lui supposait. */
export function keptForeign(t: Tracked<ForeignDraft>, before: Read, after: Read): Tracked<ForeignDraft> {
  const slides = replaced(slideTexts(before), slideTexts(after));
  const cells = replaced(cellTexts(before), cellTexts(after));
  if (!slides || !cells || slideOrderChange(before.slides ?? [], t.now.order)) return tracked(NOTHING_WRITTEN);
  const from = (x: ForeignDraft): ForeignDraft => ({ ...x, slides: { ...slides, ...x.slides }, cells: { ...cells, ...x.cells } });
  return { now: NOTHING_WRITTEN, history: { ...t.history, past: t.history.past.map(from), future: t.history.future.map(from), lastSource: null } };
}
