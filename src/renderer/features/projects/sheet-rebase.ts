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

/** Enregistrement confirmé : la saisie partie (`typed`), et ce que le service en a gardé (`saved`), par exemple sans espace au bout. */
export interface SheetDone {
  typed: SheetValues;
  saved: SheetValues;
}

/**
 * `base` : fiche d'où part la saisie ; `done` : enregistrement confirmé depuis. `clash` : champs changés ailleurs et ici, à des valeurs différentes ;
 * jamais ce que cet écran vient d'enregistrer lui-même. `held` : champ où l'on écrit encore, qui garde l'espace au bout que le service a retirée.
 */
export function rebaseSheet(mine: SheetValues, base: SheetValues, now: SheetValues, done: SheetDone | null, held: string | null = null): { values: SheetValues; clash: string[] } {
  const clash: string[] = [];
  const from = done?.typed ?? base;
  const seen = done?.saved ?? base;
  const pick = <T extends FieldValue | undefined>(key: string, of: (v: SheetValues) => T): T => {
    const [m, n] = [of(mine), of(now)];
    if (!fieldDiffers(n, m) || (key === held && typeof m === 'string' && m.trim() === n)) return m;
    if (!fieldDiffers(of(from), m)) return n;
    if (fieldDiffers(of(seen), n)) clash.push(key);
    return m;
  };
  const fields: Record<string, FieldValue> = {};
  for (const k of new Set([...Object.keys(now.fields), ...Object.keys(mine.fields)])) {
    const v = pick(`fields.${k}`, (x) => x.fields[k]);
    if (v !== undefined) fields[k] = v;
  }
  return { values: { name: pick('name', (x) => x.name), code: pick('code', (x) => x.code), description: pick('description', (x) => x.description), fields }, clash };
}
