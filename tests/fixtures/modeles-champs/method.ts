/**
 * Méthode de test du chantier B2 (modèles et champs) : le type « Note » de la méthode documentaire, enrichi de champs
 * à contrôles (liste obligatoire, date, nombre borné, champ calculé, oui/non obligatoire sans valeur par défaut,
 * référence à une action). Construite sur `noteMethod()` sans la modifier.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import type { Binding } from '../../../src/core/contracts/api/documents';
import { noteMethod, NOTE_METHOD_KEY } from '../documents/method';
import { p, writeDocx } from '../documents/docx-builder';

export { NOTE_METHOD_KEY };

export function champsMethod(version = '1.0.0'): MethodDefinition {
  const def = noteMethod(version);
  const note = def.objectTypes.find((t) => t.key === 'note')!;
  note.fields = [
    { key: 'nature', label: 'Nature', type: 'enum', required: true, description: 'Le genre de note.', options: [{ key: 'info', label: 'Information' }, { key: 'decision', label: 'Décision' }] },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'montant', label: 'Montant', type: 'number', min: 0, max: 1000 },
    { key: 'redacteur', label: 'Rédacteur', type: 'person' },
    { key: 'double', label: 'Montant doublé', type: 'number', formula: { op: 'add', args: [{ field: 'montant' }, { field: 'montant' }] } },
    { key: 'confidentiel', label: 'Confidentiel', type: 'boolean', required: true },
    { key: 'action_liee', label: 'Action liée', type: 'reference', refType: 'action' },
  ];
  return def;
}

/** Correspondances du modèle `writeChampsDocx` : emplacements reliés aux champs du document. */
export const CHAMPS_BINDINGS: Binding[] = [
  { slot: 'projet', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  { slot: 'nature', kind: 'scalar', source: 'doc.fields.nature', label: 'Note — Nature' },
  { slot: 'echeance', kind: 'scalar', source: 'doc.fields.echeance', label: 'Note — Échéance' },
  { slot: 'montant', kind: 'scalar', source: 'doc.fields.montant', label: 'Note — Montant' },
  { slot: 'redacteur', kind: 'scalar', source: 'doc.fields.redacteur', label: 'Note — Rédacteur' },
  { slot: 'reference', kind: 'scalar', source: 'doc.ref', label: 'Note — Référence' },
] as Binding[];

/** Modèle Word dont les emplacements portent les noms des champs de `champsMethod`. */
export function writeChampsDocx(path: string): string {
  const body = [
    p('Projet : {{projet}}'),
    p('Nature : {{nature}}'),
    p('Échéance : {{echeance}}'),
    p('Montant : {{montant}}'),
    p('Rédacteur : {{redacteur}}'),
    p('Référence : {{reference}}'),
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
  return writeDocx(path, body, 'En-tête');
}
