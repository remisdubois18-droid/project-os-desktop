/**
 * Entrée de catalogue : Google Agenda et Drive (tranche CF0, puis D-587). État « testé sur serveur simulé » : compte, agenda et
 * documents essayés contre un faux Google (`tests/integration/conn-google.test.ts`), jamais contre un compte réel.
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const googleEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'google',
    label: 'Google Agenda et Drive',
    family: 'Agendas',
    standard: 'API Google Agenda v3 et Drive v3, OAuth 2.0 avec PKCE',
    transport: 'network',
    capabilities: [
      'agenda : événements d’une période proposés comme réunions d’un projet, retenus ligne par ligne',
      'Drive : déposer un document après aperçu et accord, sans jamais remplacer un fichier',
      'Drive : reprendre un fichier, ou un document Google en Word, Excel, PowerPoint ou PDF',
      'authentification : identifiant d’application de l’organisation, jetons au coffre du poste',
      'limites : 50 Mo par fichier, 10 Mo pour un document Google ; « Partagés avec moi » non parcouru',
    ],
    status: 'simulated',
    evidence: 'tests/integration/conn-google.test.ts',
  },
];
