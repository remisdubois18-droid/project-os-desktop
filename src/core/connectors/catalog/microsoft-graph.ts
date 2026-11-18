/**
 * Entrée de catalogue : Microsoft 365 (Graph). Rangement par outil (tranche CF0).
 *
 * Chantier CONN-M365 (2026-11-18, D-253) : agenda (lecture d'une période, proposée par l'agenda entrant), invitation
 * Outlook et courriel depuis le compte de la personne sont construits et essayés contre un faux fournisseur d'identité
 * et un faux serveur Graph (`tests/integration/conn-m365-outlook.test.ts`). Fichiers OneDrive et SharePoint, Planner :
 * hors de ce chantier, retirés des capacités déclarées.
 *
 * **État laissé « conçu » jusqu'à l'intégration** (demande M365-D4 de la fiche du chantier) : le passage à « testé sur
 * serveur simulé » (`status: 'simulated'`, `evidence` = l'essai ci-dessus) exige d'adapter deux essais du catalogue que
 * ce chantier ne possède pas (`tests/unit/connectors-policy.test.ts` : préfixe imposé du fichier de preuve ;
 * `tests/unit/connectors-verification.test.ts` : libellés entrée par entrée). Jamais « vérifié » : aucun compte réel,
 * aucune exécution hébergée consignée (pas de `verification`).
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const microsoftGraphEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'microsoft-graph',
    label: 'Microsoft 365 (Graph)',
    family: 'Agendas',
    alsoFamilies: ['Messagerie'],
    standard: 'API Microsoft Graph',
    transport: 'network',
    capabilities: [
      'agenda Outlook : événements d’une période, proposés comme réunions (lecture seule, à confirmer)',
      'invitation Outlook et courriel depuis le compte de la personne (aperçu exact, accord, trace)',
      'OAuth 2.0 avec PKCE ; identifiant d’application saisi par l’organisation ; jetons dans le coffre du poste',
    ],
    status: 'designed',
    evidence: null,
  },
];
