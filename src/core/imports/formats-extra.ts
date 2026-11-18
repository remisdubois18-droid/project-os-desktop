/**
 * Déclarations des formats du lot R6 (chantier R, EC-45) — fichier propre à R, **branché** dans la liste agrégée
 * (`core/formats/declarations.ts`) par le chantier L (`6415555`) ; la matrice est régénérée par L et la coordination.
 *
 * État : lu par l'import (`imports.preview`, `imports.execute` ; contrat `ImportSource.format`, LIV-20260930-1845-R) et
 * prouvé par `tests/integration/imports-formats-extra.test.ts` (marques `formats:vcf:*`, `formats:mpp:*`).
 *
 * Clés de l'inventaire (`core/formats/inventory.ts`) : `vcf` (contacts) et `mpp` (planification, extensions `.mpp` et
 * `.mpx`, « et XML de projet »). Le `.mpp` binaire est lu par le lecteur facultatif d'IMP-MPP (`backend/modules/imports/mpp.ts`).
 */
import type { FormatDeclaration } from '../formats/types';

const PROOF = 'tests/integration/imports-formats-extra.test.ts';

/** Limite commune rappelée pour la matrice (correction de la limite UTF-16 de `formats.ts` : coordination, NOUVEAU-V7-09). */
export const UTF16_LIMIT =
  'UTF-16 LE ou BE lu de bout en bout (avec BOM, ou sans BOM quand le motif est net) ; octets nuls au motif ambigu signalés et refusés.';

export const IMPORTS_FORMATS_EXTRA: readonly FormatDeclaration[] = [
  {
    format: 'ics', module: 'imports',
    operations: {
      import: { state: 'covered', fidelity: 2, proofs: ['tests/integration/formats-ics-import.test.ts'], detail: 'événements individuels importés en objets après correspondances et confirmation, source conservée, lot annulable' },
      preview: { state: 'covered', fidelity: 1, proofs: ['tests/integration/formats-ics-import.test.ts'], detail: 'table de douze colonnes : UID, titre, description, jour/heure/fuseau de début, fin exclusive de journée entière, état, catégories, Fin (date-heure), Heure de fin et Fuseau de fin ; aucune écriture' },
    },
    limits: ['Réutilise le lecteur iCalendar des connecteurs, sans second parseur. Dates et heures de début et de fin telles qu’écrites, secondes préservées ; fuseaux non convertis, fin exclusive pour les journées entières seulement. Récurrences, DURATION et problèmes de lecture bloquent l’import, jamais d’import partiel silencieux. Alarmes, participants et pièces jointes ne sont pas transformés en champs ; le fichier source complet reste conservé. Ce parcours est un import de projet ; le connecteur agenda entrant local et manuel fait l’objet d’une déclaration séparée dans Connecteurs.'],
  },
  {
    format: 'vcf',
    module: 'imports',
    operations: {
      preview: { state: 'covered', fidelity: 1, proofs: [PROOF], detail: 'Contacts vCard 2.1, 3.0 et 4.0 : une fiche = une ligne (nom, organisation, courriels, téléphones, adresse, note), aperçu sans écriture.' },
      import: { state: 'covered', fidelity: 2, proofs: [PROOF], detail: 'Fiches importées comme objets avec les correspondances, contrôles et traces de l’import CSV.' },
    },
    limits: ['Photos, logos, sons et clés gardés sans être décodés ; fiches imbriquées (AGENT) rattachées à la fiche englobante.', UTF16_LIMIT],
  },
  {
    format: 'mpp',
    module: 'imports',
    operations: {
      preview: {
        state: 'covered', partial: 'MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21)',
        fidelity: 1,
        proofs: [PROOF],
        detail: 'MPX, XML de projet (MSPDI) et, lecteur facultatif préparé, MPP binaire (Project 98 à 2019 et suivants : MPP8, MPP9, MPP12, MPP14 ; `tests/integration/imp-mpp-import.test.ts`, `imp-mpp-lecteur.test.ts`) : table des tâches (dates, durées, jalons, prédécesseurs, ressources ; pour le MPP, type et décalage de chaque lien) ou des ressources, aperçu sans écriture.',
      },
      import: { state: 'covered', partial: 'MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21)', fidelity: 2, proofs: [PROOF], detail: 'Tâches ou ressources importées comme objets (dates converties), avec les correspondances et contrôles de l’import CSV ; pour le MPP, prédécesseurs, types et décalages des liens importables dans des champs texte.' },
    },
    limits: [
      'MPP binaire : lecteur facultatif MPXJ 16.11.0 (LGPL-2.1, non modifié, processus Java séparé) préparé par `npm run prepare:mpp` avec Java 21+ installé séparément ; absent, refus clair avec la conduite (enregistrer en XML de projet). Aucun téléchargement ni envoi réseau pendant un import. Fichier protégé par mot de passe refusé, jamais contourné ; version inconnue refusée.',
      'MPP binaire : source de 10 Mio et 5 000 lignes au plus, JVM 256 Mio, délai de 60 secondes, résultat de 64 Mio. Calendriers, coûts, références, champs personnalisés, sous-projets et affectations détaillées non importés. Recette Linux sur fichiers d’essai du projet MPXJ ; Microsoft Project et Windows non qualifiés.',
      'Aucun calendrier appliqué : durées en heures telles que le fichier les donne (MPP : converties par MPXJ selon les heures par jour du projet) ; prédécesseurs importés comme texte, pas encore comme liens.',
      'MPX : dates selon l’ordre déclaré par le fichier (enregistrement 12) ; année sur deux chiffres lue 2000 à 2069 ou 1970 à 1999.',
    ],
  },
];
