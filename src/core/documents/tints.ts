/** Couleurs selon une condition dans un fichier (D-1168) : les mêmes teintes que l'écran en clair (`jetons.css`), et leur légende en mots. Fonctions pures. */
import type { ExportColors } from '../contracts/api/export-looks';
import { LABEL_COLORS, labelColorName, type LabelColorKey } from '../domain/labels';

/** Fond d'une ligne et trait qui la borde, en hexadécimal sans « # ». */
export const TINTS: Readonly<Record<LabelColorKey, { fill: string; line: string }>> = {
  gris: { fill: 'E3E6EB', line: '6B7686' },
  bleu: { fill: 'DBE7FB', line: '2B5797' },
  vert: { fill: 'D9F0E0', line: '17703A' },
  jaune: { fill: 'FDF0B8', line: '8A6500' },
  orange: { fill: 'FDE1C8', line: 'B45309' },
  rouge: { fill: 'FBD9D5', line: 'B42318' },
  violet: { fill: 'E8DEFA', line: '6D3FC0' },
  rose: { fill: 'FBDBE8', line: 'BE185D' },
};

export interface LegendLine {
  color: LabelColorKey;
  text: string;
}
export interface RowTints {
  /** Couleur de chaque ligne, au même rang. */
  tints: (LabelColorKey | undefined)[];
  /** Ce que veut dire chaque couleur présente dans le fichier. */
  legend: LegendLine[];
}

/** Couleurs des lignes d'un fichier ; `null` : aucune ligne n'en a. */
export function rowTints(ids: readonly string[], colors: ExportColors | undefined): RowTints | null {
  if (!colors) return null;
  const byId = new Map(colors.ids.flatMap((c) => c.ids.map((id) => [id, c.color] as const)));
  const tints = ids.map((id) => byId.get(id));
  const present = new Set(tints);
  if (!LABEL_COLORS.some((c) => present.has(c.key))) return null;
  // La couleur est toujours nommée : une impression en noir et blanc garde le sens de la légende.
  return { tints, legend: colors.legend.filter((l) => present.has(l.color)).map((l) => ({ color: l.color, text: `${labelColorName(l.color)} : ${l.words}` })) };
}
