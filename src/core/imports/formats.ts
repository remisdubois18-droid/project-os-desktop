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
      import: { state: 'covered', fidelity: 2, proofs: ['tests/integration/imports-odb-lecteur.test.ts'], detail: 'Une table choisie d’une base HSQLDB 1.8 ou Firebird, lue par Project OS sans LibreOffice, sous Windows comme sous Linux ; valeurs typées, pertes et exclusions explicites ; simulation, transaction, source conservée, provenance et annulation.' },
    },
    limits: [
      'Lecture dans une page isolée : ni réseau, ni fichier du poste, 30 secondes et mémoire bornée. Rien n’est exécuté : formulaires, requêtes, rapports, macros et réglages ne sont pas lus. Sur un Debian 13 amd64 où LibreOffice est installé, le lecteur facultatif qui passe par LibreOffice Base 25.2 reste en place.',
      'Source 10 Mio, données développées 32 Mio, 500 tables et colonnes, 5 000 lignes par table.',
      'Refusés avec une phrase claire : base chiffrée ou protégée par un mot de passe, tables rangées dans un autre fichier ou sur un serveur, base Firebird non enregistrée par LibreOffice, version inconnue, journal dont une instruction n’est pas connue. Vues et tables reliées montrées, non sélectionnables. Colonnes heure, binaires ou calculées à écarter.',
      'NULL, texte vide ou fait de blancs, précision et date-heure suivent les mêmes contrôles que les tables Access. NULL ne modifie pas un objet existant ; à la création il supprime les valeurs par défaut, et un statut NULL requis produit une erreur de ligne.',
      'Dates HSQLDB rangées selon le fuseau du poste d’origine : le jour reste juste dans un fuseau voisin, une date-heure écrite dans un autre fuseau est décalée sans pouvoir être reconnue. Table sans clé : l’ordre des lignes n’est pas garanti.',
      'Comparé à LibreOffice 24.2 sur des bases fictives tirées au hasard (HSQLDB 1.8, Firebird 3.0) ; bases réelles de toutes les versions de LibreOffice non éprouvées.',
    ],
  },
];
