/** D-1388 : trois méthodes d'essai dont les champs se rejoignent ou non, pour les encarts qui comptent et rangent par un champ. */
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { pilotageSimpleMethod } from './example-methods';

const choice = (label: string, key: string) => ({ key, label });
const service = (...options: [string, string][]): FieldDef => ({ key: 'service', label: 'Service', type: 'enum', options: options.map(([label, key]) => choice(label, key)) });

function withFields(name: string, label: string, added: Record<string, FieldDef[]>, types: ObjectTypeDef[] = []): MethodDefinition {
  const base = withRecommendedDocuments(pilotageSimpleMethod());
  return { ...base, key: name, name: label, objectTypes: [...base.objectTypes.map((t) => ({ ...t, fields: [...t.fields, ...(added[t.key] ?? [])] })), ...types] };
}

/** Un lot n'a ni statut ni échéance : ce n'est pas un élément suivi. */
const LOT: ObjectTypeDef = { key: 'lot', label: 'Lot', pluralLabel: 'Lots', refPrefix: 'LOT', traits: [], fields: [{ key: 'surface', label: 'Surface', type: 'number', unit: 'm²' }] };

export const assistanceMethod = (): MethodDefinition =>
  withFields(
    'exemple.assistance',
    'Assistance (essai)',
    {
      action: [
        service(['Accueil', 'accueil'], ['Technique', 'technique'], ['Juridique', 'juridique']),
        { key: 'domaines', label: 'Domaines', type: 'multienum', options: [choice('Réseau', 'reseau'), choice('Poste', 'poste'), choice('Logiciel', 'logiciel')] },
        { key: 'urgent', label: 'Urgent', type: 'boolean' },
        { key: 'relais', label: 'Relais', type: 'person' },
        { key: 'recu_le', label: 'Reçu le', type: 'date' },
        { key: 'satisfaction', label: 'Satisfaction', type: 'number', format: 'rating' },
        { key: 'trajet', label: 'Trajet', type: 'number', unit: 'km' },
      ],
      ligne_budgetaire: [{ key: 'lot', label: 'Lot', type: 'reference', refType: 'lot' }],
    },
    [LOT],
  );

/** Le même champ « Service », avec d'autres clés de choix ; « Urgent » y est une liste, donc un autre champ. */
export const relationsMethod = (): MethodDefinition =>
  withFields('exemple.relations', 'Relations (essai)', { action: [service(['Accueil', 'acc'], ['Presse', 'pre']), { key: 'urgent', label: 'Urgent', type: 'enum', options: [choice('Très', 'tres')] }] });

/** Aucun de ces champs. */
export const plainMethod = (): MethodDefinition => withFields('exemple.sobre', 'Sobre (essai)', {});
