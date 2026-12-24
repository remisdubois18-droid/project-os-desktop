/**
 * Entrées de catalogue : Trello, sources REST en lecture seule (fiche CONN-JT2, UC-39), une entrée par descripteur
 * (`trello-board-cards`, `trello-board-lists`, `trello-boards`). Rangement par outil (tranche CF0). Testé sur serveur
 * simulé seulement : aucun compte Trello réel essayé.
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

const STANDARD = 'API REST de Trello (v1, JSON), clé d’API et jeton';
const COMMON = ['clé d’API et jeton ensemble dans le coffre du poste, envoyés dans un en-tête (jamais dans l’adresse)', 'la lecture n’écrit rien dans Trello'];
const EVIDENCE = 'tests/integration/conn-jt2-trello.test.ts';

export const trelloEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'trello', label: 'Trello : cartes', family: 'Gestion de projet', standard: STANDARD, transport: 'network', capabilities: ['cartes d’un tableau → tâches ; la liste d’une carte est lue par son identifiant', 'renvoi des changements vers Trello, seulement si vous l’activez, après votre accord', ...COMMON], status: 'simulated', evidence: EVIDENCE, descriptor: { id: 'trello-board-cards', version: 1 } },
  { id: 'trello-lists', label: 'Trello : listes', family: 'Gestion de projet', standard: STANDARD, transport: 'network', capabilities: ['listes d’un tableau (nom de chaque identifiant de liste)', ...COMMON], status: 'simulated', evidence: EVIDENCE, descriptor: { id: 'trello-board-lists', version: 1 } },
  { id: 'trello-boards', label: 'Trello : tableaux', family: 'Gestion de projet', standard: STANDARD, transport: 'network', capabilities: ['tableaux du compte (identifiant de chaque tableau)', ...COMMON], status: 'simulated', evidence: EVIDENCE, descriptor: { id: 'trello-boards', version: 1 } },
];
