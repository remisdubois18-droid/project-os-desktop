/**
 * Formats traités par le module Connecteurs, déclarés avec le type publié par le chantier L (`core/formats/types.ts`,
 * FMT-0 ; revue du moment A, NOUVEAU-KLMN-3 ; revue du moment C, NOUVEAU-C-M-3). Branchement dans la liste agrégée
 * (`core/formats/declarations.ts`) et régénération de la matrice : par la coordination, à l'intégration.
 *
 * « Importer » = lire le fichier d'échange et reporter ses valeurs dans le projet (synchronisation, sens fichier →
 * projet) ; « Exporter » = écrire le fichier d'échange depuis le projet (sens projet → fichier). Chaque case couverte
 * est prouvée par `tests/integration/connectors-formats.test.ts` (marque `formats:<format>:<opération>`), en local et
 * sur un serveur WebDAV simulé.
 */
import type { FormatDeclaration } from '../formats/types';

const PROOF = 'tests/integration/connectors-formats.test.ts';

export const CONNECTORS_FORMATS: readonly FormatDeclaration[] = [
  {
    format: 'csv',
    module: 'connectors',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Tableur d’échange : colonnes associées aux champs, valeurs lues et reportées dans le projet (maître par champ, conflits).' },
      export: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Tableur d’échange écrit : séparateur, encodage et fins de ligne d’origine conservés, lignes inchangées réécrites à l’identique.' },
    },
    limits: ['Une seule table par fichier ; UTF-16 refusé (enregistrer en CSV UTF-8).'],
  },
  {
    format: 'xlsx',
    module: 'connectors',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Classeur d’échange : une feuille nommée, valeurs enregistrées lues (dates comprises).' },
      export: {
        state: 'covered',
        fidelity: 2,
        // Classeur neuf (local et WebDAV) et classeur existant réécrit sans toucher le reste (revue R1-M-9).
        proofs: [PROOF, 'tests/integration/connectors.test.ts'],
        detail: 'Seules les cellules synchronisées de la feuille changent ; autres feuilles, styles et formules repris ; une cellule à formule n’est jamais remplacée.',
      },
    },
    limits: ['Une seule feuille synchronisée par connexion ; formules jamais recalculées par Project OS (recalcul demandé à l’ouverture).'],
  },
  {
    format: 'ics',
    module: 'connectors',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: ['tests/integration/connectors-calendar-import.test.ts'], detail: 'Agenda entrant local : événements individuels reliés par UID exact, champs associés repris dans le projet après analyse et confirmation, conflits explicites et mises à jour répétées sans doublon.' },
      export: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Agenda sortant : échéances, jalons et réunions, identifiants stables, séquence incrémentée.' },
    },
    limits: [
      'Agenda entrant : fichier local UTF-8 uniquement, confirmation manuelle ; pas de CalDAV entrant ni de politique automatique. Fichier jamais écrit ; seuls les champs associés sont repris.',
      'Récurrences, durées DURATION et fichiers malformés refusés en entier. Annulations et événements disparus signalés, sans suppression ni changement de statut automatique. UID comparés exactement tels que lus, sans rapprochement par titre.',
      'Dates civiles, heures et fuseaux de début et de fin distincts, secondes conservées sans conversion UTC ; colonne de fin exclusive réservée aux journées entières. Un statut vide associé est refusé : retirer cette correspondance pour conserver l’état initial de la méthode.',
      'Agenda sortant : Project OS reste maître ; les changements externes sont signalés et ne sont pas repris dans les objets.',
    ],
  },
];
