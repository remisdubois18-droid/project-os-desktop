/**
 * Formats traités par l'import d'un projet déjà commencé (UC-06, module Imports, coordination), déclarés avec le type
 * publié par le chantier L (`core/formats/types.ts`, écart EC-45). Branché dans la liste agrégée
 * (`core/formats/declarations.ts`, chantier L ; relance 2 de sa mission 1).
 *
 * « Importer » = créer ou mettre à jour des objets du projet à partir des lignes, après aperçu confirmé ; « Prévisualiser »
 * = aperçu des lignes converties, des correspondances proposées et des erreurs, sans écriture. Chaque case couverte est
 * prouvée par `tests/integration/imports.test.ts` (marque `formats:<format>:<opération>` dans le titre du test).
 * Access et ODB déclarent leurs tables qualifiées avec lecteurs facultatifs et pertes explicites.
 * Les formats sans déclaration restent « à faire » dans la matrice.
 */
import type { FormatDeclaration } from '../formats/types';

const PROOF = 'tests/integration/imports.test.ts';

export const IMPORTS_FORMATS: readonly FormatDeclaration[] = [
  {
    format: 'csv',
    module: 'imports',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Une ligne = un objet : champs associés aux colonnes, provenance tracée, lignes en erreur jamais importées, lot annulable.' },
      preview: { state: 'covered', fidelity: 1, proofs: [PROOF], detail: 'Aperçu sans écriture : encodage et séparateur détectés, correspondances proposées, erreurs par ligne.' },
    },
    limits: ['Une seule table par fichier ; UTF-16 lu avec marque d’ordre des octets (« Texte Unicode ») ou sans marque quand le motif est net ; octets nuls ambigus : fichier refusé (enregistrer en CSV UTF-8).'],
  },
  {
    format: 'xlsx',
    module: 'imports',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Feuille choisie ; dates, nombres et booléens convertis ; erreurs de formule signalées.' },
      preview: { state: 'covered', fidelity: 1, proofs: [PROOF], detail: 'Aperçu sans écriture de la feuille choisie, avec les mêmes contrôles que le CSV.' },
    },
    limits: ['Valeurs enregistrées seulement (formules jamais recalculées) ; cellules fusionnées : valeur de la première cellule ; un tableau par feuille.'],
  },
  {
    format: 'accdb',
    module: 'imports',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: ['tests/integration/imports-access.test.ts'], detail: 'Table locale MDB/ACCDB choisie, cellules typées et NULL distincts, pertes refusées avant import ; source originale et provenance conservées, transaction et lot annulable.' },
    },
    limits: [
      'Lecteur facultatif Jackcess 5.0.3 préparé et Java 21+ installé séparément ; capacité réelle testée avant lecture, diagnostic explicite si absent ou incomplet. Aucun téléchargement pendant un import.',
      'Source de 10 Mio, 500 tables/colonnes et 5 000 lignes au plus ; sortie de 64 Mio, JVM 128 Mio et délai de 30 secondes par opération. Tables liées jamais ouvertes, expressions non évaluées ; formulaires, macros, requêtes, états, pièces jointes/OLE, hyperliens et types complexes non importés. Colonnes non représentables à exclure explicitement.',
      'NULL reste absent à la création et ne modifie pas un objet existant. NULL vers un statut requis produit une erreur de ligne ; exclure cette colonne pour choisir le statut initial. Texte vide/espaces et précision/date-heure perdus refusés sur colonne mappée ; les lignes avec erreurs métier ne sont jamais importées, les autres suivent les compteurs et décisions explicites.',
      'Recette Linux sur bases fictives MDB 2000/2003 et ACCDB 2007/2010/2019 générées puis lues avec Jackcess. Microsoft Access Windows, SMB/UNC, bases réellement chiffrées et toutes variantes historiques non qualifiés.',
    ],
  },
  {
    format: 'odb', module: 'imports',
    operations: {
      import: { state: 'covered', fidelity: 2, partial: 'Sous Linux seulement, avec un lecteur facultatif ; ailleurs, copier la table dans LibreOffice Calc, l’enregistrer en XLSX ou CSV, puis l’importer', proofs: ['tests/integration/imports-odb.test.ts'], detail: 'Une table locale HSQLDB ou Firebird choisie, valeurs typées sans aller-retour CSV, pertes/exclusions explicites ; simulation, transaction, source conservée, provenance et annulation.' },
    },
    limits: [
      'Lecteur facultatif Debian 13 amd64 seulement : Base 25.2, Python 3.13/pyuno, Java 21, HSQLDB 1.8 et Firebird 4.0, Bubblewrap 0.12.0 installés séparément. Deux témoins et versions vérifiés avant disponibilité ; aucun repli sans confinement ni téléchargement pendant un import. Dernière preuve réelle : 5 décembre 2026, sur Debian 13.8 avec LibreOffice 25.2.3. LibreOffice 26.8, apporté par les mises à jour de sécurité de Debian 13 depuis le 30 novembre 2026, n’est pas qualifié : le lecteur y reste indisponible. Hors Debian 13, l’écran indique la conduite : ouvrir la base dans LibreOffice Base, copier la table dans Calc, l’enregistrer en XLSX ou CSV, puis l’importer.',
      'Source 10 Mio, ZIP développé 32 Mio/512 membres, 500 tables/colonnes et 5 000 lignes ; résultat 64 Mio, délai 30 secondes descendants inclus, CPU 20 secondes et adressage 4 Gio par processus. Les tmpfs bornés ne constituent pas un plafond de RAM agrégée.',
      'Connexions externes, tables TEXT/externes, macros, événements actifs, chiffrement et réglages non qualifiés refusés. Vues non sélectionnables ; formulaires, rapports, requêtes, relations et applications Base non migrés. Les types inconnus/calculés/binaires sont à exclure explicitement, jamais remplacés par NULL.',
      'NULL, texte vide/espaces, précision et date-heure suivent les mêmes contrôles que les tables Access. NULL ne modifie pas un objet existant ; à la création il supprime les valeurs par défaut, et un statut NULL requis produit une erreur de ligne. Les valeurs non représentables mappées bloquent les écritures avant confirmation.',
      'Recette sur corpus fictif HSQLDB/Firebird, contrôles positifs macros/Java et confinement réel. Installation native sur poste utilisateur, toutes variantes ODB et compatibilité générale LibreOffice non revendiquées.',
    ],
  },
];
