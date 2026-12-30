/**
 * Clic droit dans un champ de texte ou sur un texte choisi (D-1297, UC-01) : propositions du correcteur, Couper, Copier, Coller, Tout
 * sélectionner. Le menu est celui du système, donc aussi celui de la touche Menu et de Maj + F10.
 *
 * Un écran qui garde le clic droit pour lui (carte du Kanban) ou qui le bloque (urne d'un vote) retient l'évènement dans la page : Chromium
 * n'appelle alors pas ce menu. L'écran public et les pages isolées n'en ont pas.
 */
import { Menu, type BrowserWindow, type ContextMenuParams, type MenuItemConstructorOptions } from 'electron';

/** Propositions montrées, au plus. */
export const MAX_SUGGESTIONS = 5;
export const NO_SUGGESTION = 'Aucune proposition';

/** Ce que le menu lit de l'endroit cliqué. */
export type TextSpot = Pick<ContextMenuParams, 'isEditable' | 'selectionText' | 'misspelledWord' | 'dictionarySuggestions'> & {
  editFlags: Pick<ContextMenuParams['editFlags'], 'canCut' | 'canCopy' | 'canPaste' | 'canSelectAll'>;
};

/** Nombre de lettres à ajouter, retirer, changer ou échanger avec leur voisine pour passer d'un mot à l'autre ; la casse ne compte pas. */
function distance(from: string, to: string): number {
  const [a, b] = [from.toLowerCase(), to.toLowerCase()];
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? rows[i - 2]![j - 2]! + 1 : Infinity;
      row.push(Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), swapped));
    }
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}

/** Le mot le plus proche d'abord : Chromium mêle les propositions du français et de l'anglais, l'anglais parfois devant. */
const closestFirst = (word: string, suggestions: readonly string[]): string[] =>
  suggestions.map((s) => ({ s, d: distance(word, s) })).sort((x, y) => x.d - y.d).map((x) => x.s);

/** Entrées du menu ; vide : pas de menu. `replace` : met la proposition à la place du mot souligné. */
export function textMenu(spot: TextSpot, replace: (word: string) => void): MenuItemConstructorOptions[] {
  const { editFlags: can } = spot;
  if (!spot.isEditable) return spot.selectionText.trim() !== '' && can.canCopy ? [{ role: 'copy', label: 'Copier' }] : [];
  const words = closestFirst(spot.misspelledWord, spot.dictionarySuggestions).slice(0, MAX_SUGGESTIONS);
  const spelling: MenuItemConstructorOptions[] =
    spot.misspelledWord === ''
      ? []
      : [
          // « & » soulignerait la lettre suivante.
          ...(words.length > 0 ? words.map((word) => ({ label: word.replaceAll('&', '&&'), click: () => replace(word) })) : [{ label: NO_SUGGESTION, enabled: false }]),
          { type: 'separator' as const },
        ];
  return [
    ...spelling,
    { role: 'cut', label: 'Couper', enabled: can.canCut },
    { role: 'copy', label: 'Copier', enabled: can.canCopy },
    { role: 'paste', label: 'Coller', enabled: can.canPaste },
    { type: 'separator' },
    { role: 'selectAll', label: 'Tout sélectionner', enabled: can.canSelectAll },
  ];
}

/** Branche le menu sur une fenêtre de l'application. */
export function offerTextMenu(win: BrowserWindow): void {
  const wc = win.webContents;
  wc.on('context-menu', (_event, params) => {
    const entries = textMenu(params, (word) => wc.replaceMisspelling(word));
    if (entries.length === 0) return;
    // Demandé au clavier, il s'ouvre près du champ et non sous la souris.
    const spot = params.menuSourceType === 'keyboard' ? { x: params.x, y: params.y } : {};
    Menu.buildFromTemplate(entries).popup({ window: win, sourceType: params.menuSourceType, ...spot });
  });
}
