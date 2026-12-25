/**
 * Fiche projet ouverte pendant que le projet change ailleurs (clôture, étape, méthode, autre écran) : les champs que la personne n'a pas touchés
 * prennent la nouvelle valeur, les siens restent. Sans React.
 */
import type { FieldValue, Project } from '../../../core/contracts/entities';
import { fieldDiffers } from '../../components/leave-guard';

export interface SheetValues {
  name: string;
  code: string;
  description: string;
  fields: Record<string, FieldValue>;
}

export const sheetValues = (p: Project): SheetValues => ({ name: p.name, code: p.code ?? '', description: p.description, fields: p.fields });

/** `base` : fiche d'où part la saisie ; `sent` : valeurs que la personne vient d'enregistrer. `clash` : champs changés des deux côtés, à des valeurs différentes. */
export function rebaseSheet(mine: SheetValues, base: SheetValues, now: SheetValues, sent: SheetValues | null): { values: SheetValues; clash: string[] } {
  const clash: string[] = [];
  const pick = <T extends FieldValue | undefined>(key: string, of: (v: SheetValues) => T): T => {
    const [m, b, n] = [of(mine), of(base), of(now)];
    if (!fieldDiffers(b, m) || (sent && !fieldDiffers(of(sent), m)) || !fieldDiffers(n, m)) return n;
    if (fieldDiffers(b, n)) clash.push(key);
    return m;
  };
  const fields: Record<string, FieldValue> = {};
  for (const k of new Set([...Object.keys(now.fields), ...Object.keys(mine.fields)])) {
    const v = pick(`fields.${k}`, (x) => x.fields[k]);
    if (v !== undefined) fields[k] = v;
  }
  return { values: { name: pick('name', (x) => x.name), code: pick('code', (x) => x.code), description: pick('description', (x) => x.description), fields }, clash };
}
