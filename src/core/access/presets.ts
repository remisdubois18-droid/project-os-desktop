/**
 * Préréglages de rôles (R-21) : **aide seulement**. Un préréglage n'est jamais appliqué tel quel : il est copié dans
 * un rôle de l'espace, que l'utilisateur modifie ou supprime librement. Aucune liste fermée de rôles n'est imposée et
 * aucun préréglage ne traduit une règle d'organisation ; leur contenu est un exemple de départ, modifiable.
 */
import type { AccessPermission, AccessPreset } from '../contracts/api/access';

const WS = { kind: 'workspace' } as const;
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const reads: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };

export const ACCESS_PRESETS: readonly AccessPreset[] = [
  {
    key: 'administrateur',
    name: 'Administrateur',
    description: 'Toutes les capacités de l’espace, y compris celles ajoutées plus tard et la gestion des comptes et des droits.',
    permissions: [{ grant: { kind: 'all' }, scope: WS }],
  },
  {
    key: 'responsable-projet',
    name: 'Responsable de projet',
    description:
      'Toutes les lectures et écritures (sans l’administration). Attribué sur un projet, il se limite à ce projet ; les listes de l’espace (projets, méthodes) restent visibles.',
    permissions: [reads, { grant: { kind: 'nature', nature: 'write' }, scope: WS }],
  },
  {
    key: 'contributeur',
    name: 'Contributeur',
    description: 'Lectures ; création, modification et changement d’état des objets ; liens ; propositions ; réunions ; documents des projets.',
    permissions: [
      reads,
      { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: WS },
      { grant: { kind: 'group', group: 'links', nature: 'write' }, scope: WS },
      cap('proposals.create'),
      { grant: { kind: 'group', group: 'meetings', nature: 'write' }, scope: WS },
      { grant: { kind: 'group', group: 'documents', nature: 'write' }, scope: WS },
    ],
  },
  {
    key: 'valideur',
    name: 'Valideur',
    description: 'Lectures ; changement d’état des objets ; décisions de jalon ; acceptation ou rejet des propositions ; publication des comptes rendus ; clôture.',
    permissions: [
      reads,
      cap('items.transition'),
      cap('phases.decide'),
      cap('proposals.accept'),
      cap('proposals.reject'),
      cap('meetings.acceptProposal'),
      cap('meetings.rejectProposal'),
      cap('meetings.publishMinutes'),
      cap('projects.close'),
    ],
  },
  {
    key: 'observateur',
    name: 'Observateur',
    description: 'Toutes les lectures, aucune écriture.',
    permissions: [reads],
  },
];

export function findPreset(key: string): AccessPreset | undefined {
  return ACCESS_PRESETS.find((p) => p.key === key);
}
