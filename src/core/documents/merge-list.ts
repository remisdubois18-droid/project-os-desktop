/**
 * Génération par lots depuis une liste (publipostage, audit du 2026-12-11, US-052 / FUN-12, D-345). Noyau pur.
 *
 * Une liste (feuille d'un classeur ou CSV) donne un document par ligne : chaque colonne dont le nom est celui d'un
 * emplacement simple du modèle (relié, dans le modèle, à « Colonne de la liste » ou à une donnée) remplit cet emplacement (même règle de comparaison que la liaison par le nom, `comparable`) ;
 * la valeur de la liste passe avant la donnée du projet reliée à cet emplacement. Les autres emplacements sont remplis comme
 * d'habitude (données du projet) ou signalés absents. Une cellule vide est une valeur absente, jamais inventée.
 *
 * Les valeurs d'une ligne sont rangées avec la version générée (clé interne `MERGE_REPORT_KEY` du compte rendu, retirée de
 * toute réponse) : une régénération les réapplique, comme la restriction des listes.
 */
import type { Binding, TemplateSlot } from '../contracts/api/documents';
import type { MergeMatch, MergePlan } from '../contracts/api/documents-merge';
import { plural } from '../domain/text';
import { comparable } from './auto-bindings';
import { isListColumnSource, type BuiltModel } from './sources';

/** Clé interne du compte rendu rangé : valeurs de la ligne, relues par la régénération ; jamais rendue. */
export const MERGE_REPORT_KEY = 'mergedRow';
/** Motif d'une cellule vide de la liste (valeur absente signalée dans le document et le compte rendu). */
export const MERGE_EMPTY_REASON = 'Cellule vide dans la liste';

/** Valeurs d'une ligne rangées avec la version générée. */
export interface StoredMerge {
  /** Nom du fichier de la liste (jamais un chemin). */
  list: string;
  /** Numéro de la ligne dans le tableur (1 = première ligne de la feuille). */
  line: number;
  values: Record<string, string>;
}

/**
 * Relie les colonnes aux emplacements simples du modèle par le nom. Une colonne au plus par emplacement (la première, dans
 * l'ordre de la liste) ; les listes du modèle ne sont jamais remplies par une colonne.
 */
export function planMerge(headers: readonly string[], slots: readonly Pick<TemplateSlot, 'slot' | 'kind'>[], bindings: readonly Binding[]): MergePlan {
  const matches: MergeMatch[] = [];
  const slotsLeft: MergePlan['slotsLeft'] = [];
  const used = new Set<number>();
  const normHeaders = headers.map((h) => comparable(h));
  for (const s of slots) {
    if (s.kind !== 'scalar') continue;
    // Une colonne de liste n'est pas une donnée du projet : rien n'est « remplacé », rien ne remplit l'emplacement sans colonne.
    const bound = bindings.find((b) => b.kind === 'scalar' && b.slot === s.slot && !isListColumnSource(b.source));
    const norm = comparable(s.slot);
    const index = norm === null ? -1 : normHeaders.findIndex((h, i) => h === norm && !used.has(i));
    if (index < 0) {
      slotsLeft.push({ slot: s.slot, bound: bound ? bound.label || bound.slot : null });
      continue;
    }
    used.add(index);
    matches.push({ column: headers[index]!, index, slot: s.slot, replaces: bound ? bound.label || bound.slot : null });
  }
  matches.sort((a, b) => a.index - b.index);
  return { matches, ignoredColumns: headers.filter((_, i) => !used.has(i)), slotsLeft };
}

/** Valeurs d'une ligne pour les emplacements reliés (cellule absente → texte vide). */
export function mergeRowValues(cells: readonly string[], plan: Pick<MergePlan, 'matches'>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of plan.matches) out[m.slot] = cells[m.index] ?? '';
  return out;
}

/** Titre du document d'une ligne : nom du modèle, puis la valeur de la colonne choisie, ou le numéro de ligne si elle est vide. */
export function mergeTitle(templateName: string, cells: readonly string[], titleIndex: number | null, line: number): string {
  const value = titleIndex === null ? '' : (cells[titleIndex] ?? '').replace(/\s+/g, ' ').trim();
  return `${templateName} — ${value || `ligne ${line}`}`.slice(0, 500);
}

/**
 * Applique les valeurs d'une ligne au modèle de rendu : chaque emplacement simple du modèle reçoit sa valeur ; sa valeur de
 * référence (donnée du projet) est retirée, car le document ne la reprend plus. Une cellule vide garde la donnée du projet
 * reliée à l'emplacement (rien n'est effacé par un vide) ; sans donnée reliée, elle est signalée absente. Un emplacement que
 * le modèle n'a pas (ou plus, à la régénération) est ignoré.
 */
export function applyMergedValues(built: BuiltModel, slots: readonly Pick<TemplateSlot, 'slot' | 'kind'>[], merge: StoredMerge, bindings: readonly Binding[] = []): BuiltModel {
  const scalars = { ...built.model.scalars };
  const values = { ...built.values };
  const applied = new Set<string>();
  const missing = [...built.missing];
  for (const s of slots) {
    if (s.kind !== 'scalar' || !(s.slot in merge.values)) continue;
    const text = merge.values[s.slot]!;
    if (text.trim() === '' && bindings.some((b) => b.kind === 'scalar' && b.slot === s.slot && !isListColumnSource(b.source))) continue;
    const label = `${s.slot} (liste « ${merge.list} », ligne ${merge.line})`;
    scalars[s.slot] = { text: text.trim() === '' ? null : text, label };
    delete values[s.slot];
    applied.add(s.slot);
    if (text.trim() === '') missing.push({ slot: s.slot, rowKey: null, column: null, label, reason: MERGE_EMPTY_REASON });
  }
  return {
    ...built,
    model: { ...built.model, scalars },
    values,
    missing: missing.filter((m) => !(m.rowKey === null && m.column === null && applied.has(m.slot) && m.reason !== MERGE_EMPTY_REASON)),
  };
}

/** Phrase du compte rendu : d'où viennent les valeurs (jamais leur texte). */
export function mergeNotice(merge: StoredMerge, slots: readonly string[]): string {
  return `Valeurs reprises de la ligne ${merge.line} de la liste « ${merge.list} » : ${plural(slots.length, 'champ rempli', 'champs remplis')} (${slots.join(', ')}).`;
}

/** Valeurs rangées dans un compte rendu (JSON de la colonne `report`), ou `null` (absentes ou mal formées). */
export function storedMerge(report: Record<string, unknown> | null): StoredMerge | null {
  const raw = report?.[MERGE_REPORT_KEY] as Partial<StoredMerge> | undefined;
  if (!raw || typeof raw !== 'object' || typeof raw.list !== 'string' || typeof raw.line !== 'number') return null;
  const v = raw.values;
  if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.values(v).every((x) => typeof x === 'string')) return null;
  return { list: raw.list, line: raw.line, values: { ...(v as Record<string, string>) } };
}
