/**
 * Parent de chaque ligne d'un planning importé, d'après son niveau hiérarchique (BAO-2, D-259, UC-06). Pur, sans état :
 * appelé par `plan.ts` quand le réglage `keepHierarchy` est vrai.
 *
 * Règles : pile des niveaux dans l'ordre du fichier ; un saut de niveau (1 → 3) rattache la ligne au dernier niveau ouvert,
 * avec un avertissement ; une ligne non importée (erreur, ignorée) n'est jamais parent : ses enfants sont rattachés à
 * l'ancêtre importé le plus proche (ou à la racine), avec un avertissement ; au-delà de `WBS_MAX_DEPTH`, la ligne est
 * rattachée au niveau le plus bas permis, avec un avertissement. Niveau absent ou illisible : à la racine, la pile ne change pas.
 */
import { WBS_MAX_DEPTH } from '../domain/wbs-tree';

/** Colonne lue (`MSPDI_TASK_HEADERS`, `MPX_TASK_FIELDS[3]`) : jamais un autre texte. */
export const OUTLINE_LEVEL_HEADER = 'Niveau hiérarchique';

export interface HierarchyLine {
  /** Niveau du fichier (1 = premier niveau), `null` si absent ou illisible. */
  level: number | null;
  /** Vrai si la ligne sera écrite ou désigne un élément existant (création, mise à jour, inchangée). */
  kept: boolean;
  /** Numéro de ligne du fichier (pour les phrases). */
  line: number;
}

export interface HierarchyResult {
  /** Index (dans la liste reçue) de la ligne parent de chaque ligne, `null` à la racine. */
  parentIndex: (number | null)[];
  /** Avertissement de chaque ligne, `null` sans avertissement. */
  warnings: (string | null)[];
}

/** Niveau lu d'une cellule : entier positif, sinon `null`. */
export function readOutlineLevel(cell: string | undefined): number | null {
  const t = (cell ?? '').trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 ? n : null;
}

export function hierarchyOf(lines: readonly HierarchyLine[]): HierarchyResult {
  const parentIndex: (number | null)[] = lines.map(() => null);
  const warnings: (string | null)[] = lines.map(() => null);
  /** Profondeur effective de chaque ligne gardée (1 à la racine). */
  const depth: (number | null)[] = lines.map(() => null);
  const stack: { level: number; index: number }[] = [];
  lines.forEach((l, i) => {
    if (l.level === null) {
      if (l.kept) depth[i] = 1;
      return;
    }
    while (stack.length && stack[stack.length - 1]!.level >= l.level) stack.pop();
    const top = stack[stack.length - 1];
    if (l.kept) {
      let parent: number | null = null;
      let warning: string | null = null;
      if (top && top.level < l.level - 1) {
        warning = `Niveau ${l.level} après un niveau ${top.level} : rattachée à la ligne ${lines[top.index]!.line}.`;
      }
      // Ancêtre importé le plus proche dans la pile.
      for (let k = stack.length - 1; k >= 0; k--) {
        if (lines[stack[k]!.index]!.kept) {
          parent = stack[k]!.index;
          break;
        }
      }
      if (top && !lines[top.index]!.kept) {
        warning = `La ligne ${lines[top.index]!.line} (parent) n’est pas importée : ${parent === null ? 'placée à la racine' : `rattachée à la ligne ${lines[parent]!.line}`}.`;
      }
      // Profondeur : au-delà de la borne, rattachée à l'ancêtre du niveau WBS_MAX_DEPTH - 1 (la ligne devient le 10ᵉ niveau).
      if (parent !== null && depth[parent]! + 1 > WBS_MAX_DEPTH) {
        let p: number = parent;
        while (depth[p]! > WBS_MAX_DEPTH - 1) p = parentIndex[p]!;
        parent = p;
        warning = `Niveau ${l.level} au-delà de ${WBS_MAX_DEPTH} : rattachée au ${WBS_MAX_DEPTH}ᵉ niveau (sous la ligne ${lines[p]!.line}).`;
      }
      parentIndex[i] = parent;
      warnings[i] = warning;
      depth[i] = parent === null ? 1 : depth[parent]! + 1;
    }
    stack.push({ level: l.level, index: i });
  });
  return { parentIndex, warnings };
}
