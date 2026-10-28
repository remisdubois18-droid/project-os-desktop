/**
 * Méthode d'essai de la reprise des valeurs (B3) : la méthode documentaire de test, dont le type « Note » reçoit des
 * champs variés (texte, date, énumération, obligatoire, calculé, référence). Importe la fixture de `documents`, ne la
 * modifie pas.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { noteMethod } from '../documents/method';

export function repriseMethod(version = '1.0.0'): MethodDefinition {
  const def = noteMethod(version);
  const note = def.objectTypes.find((t) => t.key === 'note')!;
  note.fields = [
    { key: 'redacteur', label: 'Rédacteur', type: 'person' },
    { key: 'auteur', label: 'Auteur', type: 'person', required: true },
    { key: 'resume', label: 'Résumé', type: 'text' },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    {
      key: 'niveau',
      label: 'Niveau',
      type: 'enum',
      options: [
        { key: 'bas', label: 'Bas' },
        { key: 'haut', label: 'Haut' },
      ],
      defaultValue: 'bas',
    },
    { key: 'taille', label: 'Taille', type: 'number' },
    { key: 'double', label: 'Taille + 1', type: 'number', formula: { op: 'add', args: [{ field: 'taille' }, { value: 1 }] } },
    { key: 'lie', label: 'Décision liée', type: 'reference', refType: 'decision' },
  ];
  return def;
}
