/**
 * Méthode d'essai de la reprise depuis un autre projet (B4) : une seule clé, **deux versions**. La version récente a une
 * option d'énumération et un champ de plus que l'ancienne. Importe les fixtures de `documents` et de `reprise`, ne les
 * modifie pas.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { repriseMethod } from '../reprise/method';

export const OLD_VERSION = '1.0.0';
export const NEW_VERSION = '2.0.0';

export function b4Method(version: string = NEW_VERSION): MethodDefinition {
  const def = repriseMethod(version);
  const note = def.objectTypes.find((t) => t.key === 'note')!;
  if (version === NEW_VERSION) {
    const niveau = note.fields.find((f) => f.key === 'niveau')!;
    if (niveau.type === 'enum') niveau.options = [...(niveau.options ?? []), { key: 'critique', label: 'Critique' }];
    note.fields.push({ key: 'service', label: 'Service', type: 'text' });
  }
  return def;
}
