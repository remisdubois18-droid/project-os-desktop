/**
 * Entrée de catalogue : Microsoft 365 (Graph). Rangement par outil (tranche CF0).
 *
 * Chantier CONN-M365 (2026-11-18, D-253) : agenda (lecture d'une période, proposée par l'agenda entrant), invitation
 * Outlook et courriel depuis le compte de la personne sont construits et essayés contre un faux fournisseur d'identité
 * et un faux serveur Graph (`tests/integration/conn-m365-outlook.test.ts`). Fichiers OneDrive et SharePoint, Planner :
 * hors de ce chantier, retirés des capacités déclarées.
 *
 * Chantier CONN-M365-2 (2026-11-18, D-256 ; demande M365-D4) : état **« testé sur serveur simulé »**
 * (`status: 'simulated'`, preuve = l'essai ci-dessus). Jamais « vérifié » : aucun compte Microsoft réel, aucune
 * exécution hébergée consignée (pas d'attribut `verification`). Compte rendu publié joint au courriel et comptes reliés
 * par les responsables de projet : même chantier.
 *
 * D-358 (US-039, audit du 2026-12-11) : réunion Teams avec l'invitation, documents OneDrive et SharePoint (parcourir,
 * déposer sans remplacer, reprendre un fichier), tâches Planner reprises comme actions (lecture seule côté Planner),
 * navigateur ouvert par le produit. Essayé contre le même faux serveur (`tests/integration/conn-m365-suite.test.ts`).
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
      'invitation Outlook (réunion Teams comprise) et courriel depuis le compte de la personne, compte rendu publié joint (aperçu exact, accord, trace)',
      'documents OneDrive et SharePoint : parcourir les dossiers ouverts à la personne, déposer un document du projet (aperçu, accord, jamais de remplacement), reprendre un fichier sur le poste',
      'Planner : tâches d’un plan proposées comme actions d’un projet, reprises après accord (lecture seule côté Planner)',
      'OAuth 2.0 avec PKCE, navigateur du système ouvert par le produit ; identifiant d’application saisi par l’organisation ; jetons dans le coffre du poste',
    ],
    status: 'simulated',
    evidence: 'tests/integration/conn-m365-outlook.test.ts',
  },
];
