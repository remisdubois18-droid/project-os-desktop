/** Entrée de catalogue : GLPI (auto-hébergé), tickets d'un projet en lecture seule (US-042, D-347) ; descripteur `glpi-tickets`. */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const glpiEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'glpi',
    label: 'GLPI (auto-hébergé, versions 10 à 12)',
    family: 'Gestion de projet',
    standard: 'API historique de GLPI (apirest.php, JSON), clé d’accès personnelle',
    transport: 'network',
    capabilities: [
      'tickets d’un projet GLPI → tâches, statuts (lecture seule : rien n’est renvoyé à GLPI)',
      'clé d’accès personnelle (« Jeton d’API ») et jeton d’application facultatif dans le coffre du poste',
      'session ouverte à chaque lecture et fermée ensuite ; jeton de session jamais gardé',
      'API et connexion par jeton à activer par l’administrateur de GLPI',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-glpi.test.ts',
    descriptor: { id: 'glpi-tickets', version: 1 },
  },
  {
    id: 'glpi-connexion',
    label: 'GLPI (auto-hébergé, version 11 et suivantes), par sa page de connexion',
    family: 'Gestion de projet',
    standard: 'API récente de GLPI (api.php, JSON), connexion OAuth 2.0 dans le navigateur',
    transport: 'network',
    capabilities: [
      'tickets d’un projet GLPI → tâches, statuts (lecture seule : rien n’est renvoyé à GLPI)',
      'connexion sur la page de GLPI, avec votre compte habituel : aucune clé à recopier',
      'jetons et secret du client dans le coffre du poste ; adresse en https seulement',
      'client OAuth à créer par l’administrateur de GLPI',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-glpi-connexion.test.ts',
    descriptor: { id: 'glpi-tickets-connexion', version: 1 },
  },
];
