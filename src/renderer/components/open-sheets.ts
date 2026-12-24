/** Fiches et documents ouverts à l'écran, pour la présence dans l'équipe (D-540, D-538) : chaque écran dit le sien, `features/team` le lit. */
import { useEffect, useRef } from 'react';

/** Une fiche s'enregistre d'elle-même : on la dit encore « en modification » un moment après. */
export const EDITING_MS = 60_000;

interface OpenSheet {
  projectId: string;
  itemId: string;
  /** Des changements ne sont pas encore enregistrés. */
  dirty: boolean;
  /** Fin des derniers changements. */
  editedAt: number;
}

/** Fiches ouvertes à l'écran, la dernière au-dessus. */
const sheets = new Map<symbol, OpenSheet>();
let changed: () => void = () => undefined;
export const onOpenSheets = (listener: () => void): void => void (changed = listener);

export const openedNow = (now: number) => {
  const top = [...sheets.values()].at(-1);
  return top ? { projectId: top.projectId, itemId: top.itemId, editing: top.dirty || now - top.editedAt < EDITING_MS } : null;
};

/** Dit que cette fiche est ouverte tant que l'écran est monté, et qu'elle change quand `dirty` l'est. */
export function useOpenSheet(projectId: string, itemId: string, dirty: boolean): void {
  const key = useRef(Symbol('fiche'));
  useEffect(() => {
    const at = key.current;
    sheets.set(at, { projectId, itemId, dirty: false, editedAt: 0 });
    changed();
    return () => {
      sheets.delete(at);
      changed();
    };
  }, [projectId, itemId]);
  useEffect(() => {
    const sheet = sheets.get(key.current);
    if (!sheet || !dirty) return;
    const first = Date.now() - sheet.editedAt >= EDITING_MS;
    sheet.dirty = true;
    if (first) changed();
    return () => {
      sheet.dirty = false;
      sheet.editedAt = Date.now();
    };
  }, [dirty, projectId, itemId]);
}
