/**
 * Bibliothèque des méthodes prêtes à l'emploi (REV-PI-4, décisions Q-STU-1 à Q-STU-7 ; tranches stu-T3a et stu-T3b).
 * Ces méthodes ne sont **jamais installées d'office** (Q-STU-6) : l'administrateur les ajoute à l'espace depuis
 * « Méthodes ». Clés dans l'espace réservé `pret.` (aucune méthode d'espace ne peut le prendre).
 *
 * Chaque version est un fichier figé `<nom>-<version>.ts`, définition littérale autonome : une fois livrée, elle ne change
 * plus (empreinte épinglée, `tests/unit/stu-bibliotheque.test.ts`) ; une évolution est une nouvelle version, ajoutée ici.
 * Valeurs d'exemple, modifiables après ajout (en copiant la méthode) ; aucune règle d'organisation.
 */
import type { MethodDefinition } from '../../contracts/method';
import { cycleV_1_0_0 } from './cycle-v-1.0.0';
import { cycleV_2_0_0 } from './cycle-v-2.0.0';
import { etapes_1_0_0 } from './etapes-1.0.0';
import { etapes_2_0_0 } from './etapes-2.0.0';
import { flux_1_0_0 } from './flux-1.0.0';
import { flux_2_0_0 } from './flux-2.0.0';
import { iterationsCourtes_1_0_0 } from './iterations-courtes-1.0.0';
import { iterationsCourtes_2_0_0 } from './iterations-courtes-2.0.0';
import { agile_1_0_0 } from './agile-1.0.0';
import { agilepm_1_0_0 } from './agilepm-1.0.0';
import { cinqTemps_1_0_0 } from './cinq-temps-1.0.0';
import { cinqTemps_2_0_0 } from './cinq-temps-2.0.0';
import { hybride_1_0_0 } from './hybride-1.0.0';
import { safe_1_0_0 } from './safe-1.0.0';
import { services_1_0_0 } from './services-1.0.0';
import { services_2_0_0 } from './services-2.0.0';
import { etapes_2_1_0 } from './etapes-2.1.0';
import { cinqTemps_2_1_0 } from './cinq-temps-2.1.0';
import { iterationsCourtes_2_1_0 } from './iterations-courtes-2.1.0';
import { flux_2_1_0 } from './flux-2.1.0';
import { cycleV_2_1_0 } from './cycle-v-2.1.0';
import { services_2_1_0 } from './services-2.1.0';
import { agile_1_1_0 } from './agile-1.1.0';
import { agilepm_1_1_0 } from './agilepm-1.1.0';
import { safe_1_1_0 } from './safe-1.1.0';
import { hybride_1_1_0 } from './hybride-1.1.0';
import { etapes_2_2_0 } from './etapes-2.2.0';
import { cinqTemps_2_2_0 } from './cinq-temps-2.2.0';
import { iterationsCourtes_2_2_0 } from './iterations-courtes-2.2.0';
import { flux_2_2_0 } from './flux-2.2.0';
import { cycleV_2_2_0 } from './cycle-v-2.2.0';
import { services_2_2_0 } from './services-2.2.0';
import { agile_1_2_0 } from './agile-1.2.0';
import { agilepm_1_2_0 } from './agilepm-1.2.0';
import { safe_1_2_0 } from './safe-1.2.0';
import { hybride_1_2_0 } from './hybride-1.2.0';
import { etapes_2_3_0 } from './etapes-2.3.0';
import { cinqTemps_2_3_0 } from './cinq-temps-2.3.0';
import { iterationsCourtes_2_3_0 } from './iterations-courtes-2.3.0';
import { flux_2_3_0 } from './flux-2.3.0';
import { cycleV_2_3_0 } from './cycle-v-2.3.0';
import { services_2_3_0 } from './services-2.3.0';
import { agile_1_3_0 } from './agile-1.3.0';
import { agilepm_1_3_0 } from './agilepm-1.3.0';
import { safe_1_3_0 } from './safe-1.3.0';
import { hybride_1_3_0 } from './hybride-1.3.0';
import { etapes_2_4_0 } from './etapes-2.4.0';
import { cinqTemps_2_4_0 } from './cinq-temps-2.4.0';
import { iterationsCourtes_2_4_0 } from './iterations-courtes-2.4.0';
import { flux_2_4_0 } from './flux-2.4.0';
import { cycleV_2_4_0 } from './cycle-v-2.4.0';
import { services_2_4_0 } from './services-2.4.0';
import { agile_1_4_0 } from './agile-1.4.0';
import { agilepm_1_4_0 } from './agilepm-1.4.0';
import { safe_1_4_0 } from './safe-1.4.0';
import { hybride_1_4_0 } from './hybride-1.4.0';
import { iterationsCourtes_2_5_0 } from './iterations-courtes-2.5.0';
import { agile_1_5_0 } from './agile-1.5.0';
import { hybride_1_5_0 } from './hybride-1.5.0';
import { iterationsCourtes_2_6_0 } from './iterations-courtes-2.6.0';
import { agile_1_6_0 } from './agile-1.6.0';
import { hybride_1_6_0 } from './hybride-1.6.0';
import { cycleV_2_5_0 } from './cycle-v-2.5.0';
import { flux_2_5_0 } from './flux-2.5.0';
import { services_2_5_0 } from './services-2.5.0';
import { agilepm_1_5_0 } from './agilepm-1.5.0';
import { safe_1_5_0 } from './safe-1.5.0';
import { achatMateriel_1_0_0 } from './achat-materiel-1.0.0';
import { deploiement_1_0_0 } from './deploiement-1.0.0';
import { travaux_1_0_0 } from './travaux-1.0.0';
import { evenement_1_0_0 } from './evenement-1.0.0';
import { evenement_1_1_0 } from './evenement-1.1.0';
import { accompagnement_1_0_0 } from './accompagnement-1.0.0';
import { cycleV_2_6_0 } from './cycle-v-2.6.0';
import { iterationsCourtes_2_7_0 } from './iterations-courtes-2.7.0';
import { agile_1_7_0 } from './agile-1.7.0';
import { agilepm_1_6_0 } from './agilepm-1.6.0';
import { safe_1_6_0 } from './safe-1.6.0';
import { services_2_6_0 } from './services-2.6.0';
import { achatMateriel_1_1_0 } from './achat-materiel-1.1.0';
import { deploiement_1_1_0 } from './deploiement-1.1.0';
import { deploiement_1_2_0 } from './deploiement-1.2.0';
import { travaux_1_1_0 } from './travaux-1.1.0';
import { travaux_1_2_0 } from './travaux-1.2.0';
import { travaux_1_3_0 } from './travaux-1.3.0';
import { accompagnement_1_1_0 } from './accompagnement-1.1.0';
import { accompagnement_1_2_0 } from './accompagnement-1.2.0';
import { cycleV_2_7_0 } from './cycle-v-2.7.0';
import { flux_2_6_0 } from './flux-2.6.0';
import { flux_2_7_0 } from './flux-2.7.0';
import { cinqTemps_2_5_0 } from './cinq-temps-2.5.0';
import { evenement_1_2_0 } from './evenement-1.2.0';
import { services_2_7_0 } from './services-2.7.0';

/** Préfixe réservé des clés de la bibliothèque. */
export const METHOD_LIBRARY_PREFIX = 'pret.' as const;

export interface MethodLibraryEntry {
  definition: MethodDefinition;
  /** Idée de la méthode en une phrase, montrée avant l'ajout. */
  idea: string;
  /** Méthode écrite pour un type de projet (achat, travaux…) : « Nouveau projet » la propose avant les façons de gérer (D-810). */
  projectType?: true;
}

/**
 * Une entrée par version. Ordre : les 1.0.0 d'abord, puis les 2.0.0 de SM-31 et SM-32 (ajoutées à la suite). La carte « Fournies » de la
 * galerie (`gallery.ts`, `referenceEntry`) ne dépend pas de cet ordre : version employée dans l'espace, sinon la plus récente.
 */
export const METHOD_LIBRARY: readonly MethodLibraryEntry[] = [
  { definition: etapes_1_0_0, idea: 'Projet découpé en étapes ; à chaque fin d’étape, un comité vérifie que le projet reste justifié et décide de poursuivre.' },
  { definition: iterationsCourtes_1_0_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective.' },
  { definition: flux_1_0_0, idea: 'Travail en flux continu sur un tableau, sans itérations fixes ; on limite le travail en cours et on améliore le flux.' },
  { definition: cycleV_1_0_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir par les tests jusqu’à la recette.' },
  { definition: services_1_0_0, idea: 'Mise en service et vie d’un service : engagements de service, changements arbitrés, incidents et problèmes, démarrage accompagné.' },
  { definition: agile_1_0_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: cinqTemps_1_0_0, idea: 'Initialisation, planification, exécution avec maîtrise des écarts, clôture ; lots de travaux, parties prenantes, changements arbitrés.' },
  { definition: agilepm_1_0_0, idea: 'Date et budget tenus, contenu ajusté : exigences classées par importance, périodes de durée fixe, revue avec le métier, six étapes de l’idée au bilan.' },
  { definition: safe_1_0_0, idea: 'Plusieurs équipes qui livrent ensemble : cycle de planification commun, dépendances suivies, démonstration commune ; niveau projet et équipes d’équipes seulement.' },
  { definition: hybride_1_0_0, idea: 'Cadrage, conception et recette validés par jalons ; réalisation en itérations courtes sur un carnet ordonné.' },
  // SM-31 et SM-32 : nouvelles versions 2.0.0, à côté des 1.0.0 restées intactes.
  { definition: etapes_2_0_0, idea: 'Projet découpé en Étapes ; à chaque fin d’Étape, un comité décide de poursuivre ; documents et réunions attendus aux fins d’Étape.' },
  { definition: cinqTemps_2_0_0, idea: 'Initialisation, planification, exécution avec maîtrise des écarts, clôture ; valeur attendue, parties prenantes, documents et réunions attendus.' },
  { definition: iterationsCourtes_2_0_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective attendues ; Guide Scrum 2020 cité.' },
  { definition: flux_2_0_0, idea: 'Travail en flux continu sur un tableau ; on limite le travail en cours ; règles du flux écrites, cadences tenues à titre d’information.' },
  { definition: cycleV_2_0_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir ; documents et revues attendus à chaque fin d’étape, jusqu’à la recette.' },
  { definition: services_2_0_0, idea: 'Mise en service et vie d’un service : changements arbitrés, mise en œuvre planifiée, démarrage suivi ; documents et revues attendus.' },
  // METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-264, D-265) : vue « Registre des documents », une version nouvelle par clé ; idée reprise de la source.
  { definition: etapes_2_1_0, idea: 'Projet découpé en Étapes ; à chaque fin d’Étape, un comité décide de poursuivre ; documents et réunions attendus aux fins d’Étape.' },
  { definition: cinqTemps_2_1_0, idea: 'Initialisation, planification, exécution avec maîtrise des écarts, clôture ; valeur attendue, parties prenantes, documents et réunions attendus.' },
  { definition: iterationsCourtes_2_1_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective attendues ; Guide Scrum 2020 cité.' },
  { definition: flux_2_1_0, idea: 'Travail en flux continu sur un tableau ; on limite le travail en cours ; règles du flux écrites, cadences tenues à titre d’information.' },
  { definition: cycleV_2_1_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir ; documents et revues attendus à chaque fin d’étape, jusqu’à la recette.' },
  { definition: services_2_1_0, idea: 'Mise en service et vie d’un service : changements arbitrés, mise en œuvre planifiée, démarrage suivi ; documents et revues attendus.' },
  { definition: agile_1_1_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: agilepm_1_1_0, idea: 'Date et budget tenus, contenu ajusté : exigences classées par importance, périodes de durée fixe, revue avec le métier, six étapes de l’idée au bilan.' },
  { definition: safe_1_1_0, idea: 'Plusieurs équipes qui livrent ensemble : cycle de planification commun, dépendances suivies, démonstration commune ; niveau projet et équipes d’équipes seulement.' },
  { definition: hybride_1_1_0, idea: 'Cadrage, conception et recette validés par jalons ; réalisation en itérations courtes sur un carnet ordonné.' },
  // METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS, lot D-271 : mots du budget (« Montant commandé », « Montant payé ») ; idée reprise de la source.
  { definition: etapes_2_2_0, idea: 'Projet découpé en Étapes ; à chaque fin d’Étape, un comité décide de poursuivre ; documents et réunions attendus aux fins d’Étape.' },
  { definition: cinqTemps_2_2_0, idea: 'Initialisation, planification, exécution avec maîtrise des écarts, clôture ; valeur attendue, parties prenantes, documents et réunions attendus.' },
  { definition: iterationsCourtes_2_2_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective attendues ; Guide Scrum 2020 cité.' },
  { definition: flux_2_2_0, idea: 'Travail en flux continu sur un tableau ; on limite le travail en cours ; règles du flux écrites, cadences tenues à titre d’information.' },
  { definition: cycleV_2_2_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir ; documents et revues attendus à chaque fin d’étape, jusqu’à la recette.' },
  { definition: services_2_2_0, idea: 'Mise en service et vie d’un service : changements arbitrés, mise en œuvre planifiée, démarrage suivi ; documents et revues attendus.' },
  { definition: agile_1_2_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: agilepm_1_2_0, idea: 'Date et budget tenus, contenu ajusté : exigences classées par importance, périodes de durée fixe, revue avec le métier, six étapes de l’idée au bilan.' },
  { definition: safe_1_2_0, idea: 'Plusieurs équipes qui livrent ensemble : cycle de planification commun, dépendances suivies, démonstration commune ; niveau projet et équipes d’équipes seulement.' },
  { definition: hybride_1_2_0, idea: 'Cadrage, conception et recette validés par jalons ; réalisation en itérations courtes sur un carnet ordonné.' },
  // Mandat D-288, tranche CH-RD-M (D-294, suite de D-293 Q27) : type « Réserve » et rôle « réserves » ; idée reprise de la source.
  { definition: etapes_2_3_0, idea: 'Projet découpé en Étapes ; à chaque fin d’Étape, un comité décide de poursuivre ; documents et réunions attendus aux fins d’Étape.' },
  { definition: cinqTemps_2_3_0, idea: 'Initialisation, planification, exécution avec maîtrise des écarts, clôture ; valeur attendue, parties prenantes, documents et réunions attendus.' },
  { definition: iterationsCourtes_2_3_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective attendues ; Guide Scrum 2020 cité.' },
  { definition: flux_2_3_0, idea: 'Travail en flux continu sur un tableau ; on limite le travail en cours ; règles du flux écrites, cadences tenues à titre d’information.' },
  { definition: cycleV_2_3_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir ; documents et revues attendus à chaque fin d’étape, jusqu’à la recette.' },
  { definition: services_2_3_0, idea: 'Mise en service et vie d’un service : changements arbitrés, mise en œuvre planifiée, démarrage suivi ; documents et revues attendus.' },
  { definition: agile_1_3_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: agilepm_1_3_0, idea: 'Date et budget tenus, contenu ajusté : exigences classées par importance, périodes de durée fixe, revue avec le métier, six étapes de l’idée au bilan.' },
  { definition: safe_1_3_0, idea: 'Plusieurs équipes qui livrent ensemble : cycle de planification commun, dépendances suivies, démonstration commune ; niveau projet et équipes d’équipes seulement.' },
  { definition: hybride_1_3_0, idea: 'Cadrage, conception et recette validés par jalons ; réalisation en itérations courtes sur un carnet ordonné.' },
  // Suite de STU-08 (choix du propriétaire du 2026-12-23) : rubriques du procès-verbal de mise en production et du dossier d’exploitation ; idée reprise de la source.
  { definition: etapes_2_4_0, idea: 'Projet découpé en Étapes ; à chaque fin d’Étape, un comité décide de poursuivre ; documents et réunions attendus aux fins d’Étape.' },
  { definition: cinqTemps_2_4_0, idea: 'Initialisation, planification, exécution avec maîtrise des écarts, clôture ; valeur attendue, parties prenantes, documents et réunions attendus.' },
  { definition: iterationsCourtes_2_4_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective attendues ; Guide Scrum 2020 cité.' },
  { definition: flux_2_4_0, idea: 'Travail en flux continu sur un tableau ; on limite le travail en cours ; règles du flux écrites, cadences tenues à titre d’information.' },
  { definition: cycleV_2_4_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir ; documents et revues attendus à chaque fin d’étape, jusqu’à la recette.' },
  { definition: services_2_4_0, idea: 'Mise en service et vie d’un service : changements arbitrés, mise en œuvre planifiée, démarrage suivi ; documents et revues attendus.' },
  { definition: agile_1_4_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: agilepm_1_4_0, idea: 'Date et budget tenus, contenu ajusté : exigences classées par importance, périodes de durée fixe, revue avec le métier, six étapes de l’idée au bilan.' },
  { definition: safe_1_4_0, idea: 'Plusieurs équipes qui livrent ensemble : cycle de planification commun, dépendances suivies, démonstration commune ; niveau projet et équipes d’équipes seulement.' },
  { definition: hybride_1_4_0, idea: 'Cadrage, conception et recette validés par jalons ; réalisation en itérations courtes sur un carnet ordonné.' },
  // D-709 : « Suivi des sprints » réglé d'avance ; objectif et bilan demandés au passage ; idée reprise de la source.
  { definition: iterationsCourtes_2_5_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective attendues ; Guide Scrum 2020 cité.' },
  { definition: agile_1_5_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: hybride_1_5_0, idea: 'Cadrage, conception et recette validés par jalons ; réalisation en itérations courtes sur un carnet ordonné.' },
  // D-803 : anomalies et versions, comptées dans « Suivi des sprints » ; idée reprise de la source.
  { definition: iterationsCourtes_2_6_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective attendues ; Guide Scrum 2020 cité.' },
  { definition: agile_1_6_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: hybride_1_6_0, idea: 'Cadrage, conception et recette validés par jalons ; réalisation en itérations courtes sur un carnet ordonné.' },
  // D-811 : registre des enseignements dans les cinq méthodes qui ne l'avaient pas ; idée reprise de la source.
  { definition: cycleV_2_5_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir ; documents et revues attendus à chaque fin d’étape, jusqu’à la recette.' },
  { definition: flux_2_5_0, idea: 'Travail en flux continu sur un tableau ; on limite le travail en cours ; règles du flux écrites, cadences tenues à titre d’information.' },
  { definition: services_2_5_0, idea: 'Mise en service et vie d’un service : changements arbitrés, mise en œuvre planifiée, démarrage suivi ; documents et revues attendus.' },
  { definition: agilepm_1_5_0, idea: 'Date et budget tenus, contenu ajusté : exigences classées par importance, périodes de durée fixe, revue avec le métier, six étapes de l’idée au bilan.' },
  { definition: safe_1_5_0, idea: 'Plusieurs équipes qui livrent ensemble : cycle de planification commun, dépendances suivies, démonstration commune ; niveau projet et équipes d’équipes seulement.' },
  // D-809 : une méthode par type de projet, avec les rubriques de la revue du 28/12.
  { definition: achatMateriel_1_0_0, projectType: true, idea: 'Du besoin à la remise du matériel : offres comparées, commande, livraisons contrôlées, matériel remis à chacun, factures payées.' },
  { definition: deploiement_1_0_0, projectType: true, idea: 'La même chose installée à plusieurs endroits : un site pilote, puis des vagues ; une grille montre chaque site et chaque étape.' },
  { definition: travaux_1_0_0, projectType: true, idea: 'Lots confiés à des entreprises, visites de chantier et réserves, assurances et autorisations suivies, réception des travaux.' },
  { definition: evenement_1_0_0, projectType: true, idea: 'Une date qui ne bouge pas : temps forts, salles et matériel réservés, budget et recettes, déroulé du jour heure par heure.' },
  { definition: accompagnement_1_0_0, projectType: true, idea: 'Un nouvel outil ou une nouvelle organisation : groupes accompagnés étape par étape, communication, formations, résultats mesurés.' },
  // Audit du 2026-12-29 (D-870 à D-873) : recette du Cycle en V, carte « En retard », remise du matériel et des lots, dates cohérentes ; idée reprise de la source.
  { definition: cycleV_2_6_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir ; documents et revues attendus à chaque fin d’étape, jusqu’à la recette.' },
  { definition: iterationsCourtes_2_7_0, idea: 'Produit construit par sprints courts : carnet de produit, objectif de sprint, revue et rétrospective attendues ; Guide Scrum 2020 cité.' },
  { definition: agile_1_7_0, idea: 'Vision partagée, carnet ordonné par la valeur, itérations courtes terminées par une démonstration, versions livrées régulièrement.' },
  { definition: agilepm_1_6_0, idea: 'Date et budget tenus, contenu ajusté : exigences classées par importance, périodes de durée fixe, revue avec le métier, six étapes de l’idée au bilan.' },
  { definition: safe_1_6_0, idea: 'Plusieurs équipes qui livrent ensemble : cycle de planification commun, dépendances suivies, démonstration commune ; niveau projet et équipes d’équipes seulement.' },
  { definition: services_2_6_0, idea: 'Mise en service et vie d’un service : changements arbitrés, mise en œuvre planifiée, démarrage suivi ; documents et revues attendus.' },
  { definition: achatMateriel_1_1_0, projectType: true, idea: 'Du besoin à la remise du matériel : offres comparées, commande, livraisons contrôlées, matériel remis à chacun, factures payées.' },
  { definition: deploiement_1_1_0, projectType: true, idea: 'La même chose installée à plusieurs endroits : un site pilote, puis des vagues ; une grille montre chaque site et chaque étape.' },
  { definition: travaux_1_1_0, projectType: true, idea: 'Lots confiés à des entreprises, visites de chantier et réserves, assurances et autorisations suivies, réception des travaux.' },
  { definition: accompagnement_1_1_0, projectType: true, idea: 'Un nouvel outil ou une nouvelle organisation : groupes accompagnés étape par étape, communication, formations, résultats mesurés.' },
  // Chantier 21 (D-1110 à D-1116) : invités et programme, convocations, plusieurs preuves ; idée reprise de la source.
  { definition: deploiement_1_2_0, projectType: true, idea: 'La même chose installée à plusieurs endroits : un site pilote, puis des vagues ; une grille montre chaque site et chaque étape.' },
  { definition: travaux_1_2_0, projectType: true, idea: 'Lots confiés à des entreprises, visites de chantier et réserves, assurances et autorisations suivies, réception des travaux.' },
  { definition: evenement_1_1_0, projectType: true, idea: 'Une date qui ne bouge pas : temps forts, salles et matériel réservés, budget et recettes, déroulé du jour heure par heure.' },
  { definition: accompagnement_1_2_0, projectType: true, idea: 'Un nouvel outil ou une nouvelle organisation : groupes accompagnés étape par étape, communication, formations, résultats mesurés.' },
  // Journal de chantier (D-1343) ; idée reprise de la source.
  { definition: travaux_1_3_0, projectType: true, idea: 'Lots confiés à des entreprises, visites de chantier et réserves, assurances et autorisations suivies, réception des travaux.' },
  // Audit du 2026-12-30 (D-1231, D-1232) : campagnes et exécutions du Cycle en V, fin jamais avant le début ; idée reprise de la source.
  { definition: cycleV_2_7_0, idea: 'Exigences, conception et réalisation, puis vérification en miroir ; documents et revues attendus à chaque fin d’étape, jusqu’à la recette.' },
  { definition: flux_2_6_0, idea: 'Travail en flux continu sur un tableau ; on limite le travail en cours ; règles du flux écrites, cadences tenues à titre d’information.' },
  { definition: cinqTemps_2_5_0, idea: 'Initialisation, planification, exécution avec maîtrise des écarts, clôture ; valeur attendue, parties prenantes, documents et réunions attendus.' },
  // Améliorations du 2026-12-30 (D-1376, D-1377) : date de l'événement reprise par son étape, incidents datés ; idée reprise de la source.
  { definition: evenement_1_2_0, projectType: true, idea: 'Une date qui ne bouge pas : temps forts, salles et matériel réservés, budget et recettes, déroulé du jour heure par heure.' },
  { definition: services_2_7_0, idea: 'Mise en service et vie d’un service : changements arbitrés, mise en œuvre planifiée, démarrage suivi ; documents et revues attendus.' },
  // Audit du 2026-12-31 (D-1497) : cartes datées par leur statut, limite de la fiche sur le tableau ; idée reprise de la source.
  { definition: flux_2_7_0, idea: 'Travail en flux continu sur un tableau ; on limite le travail en cours ; règles du flux écrites, cadences tenues à titre d’information.' },
];

export {
  agile_1_0_0,
  agilepm_1_0_0,
  cinqTemps_1_0_0,
  cinqTemps_2_0_0,
  cycleV_1_0_0,
  cycleV_2_0_0,
  etapes_1_0_0,
  etapes_2_0_0,
  flux_1_0_0,
  flux_2_0_0,
  hybride_1_0_0,
  iterationsCourtes_1_0_0,
  iterationsCourtes_2_0_0,
  safe_1_0_0,
  services_1_0_0,
  services_2_0_0,
  etapes_2_1_0,
  cinqTemps_2_1_0,
  iterationsCourtes_2_1_0,
  flux_2_1_0,
  cycleV_2_1_0,
  services_2_1_0,
  agile_1_1_0,
  agilepm_1_1_0,
  safe_1_1_0,
  hybride_1_1_0,
  etapes_2_2_0,
  cinqTemps_2_2_0,
  iterationsCourtes_2_2_0,
  flux_2_2_0,
  cycleV_2_2_0,
  services_2_2_0,
  agile_1_2_0,
  agilepm_1_2_0,
  safe_1_2_0,
  hybride_1_2_0,
  etapes_2_3_0,
  cinqTemps_2_3_0,
  iterationsCourtes_2_3_0,
  flux_2_3_0,
  cycleV_2_3_0,
  services_2_3_0,
  agile_1_3_0,
  agilepm_1_3_0,
  safe_1_3_0,
  hybride_1_3_0,
  etapes_2_4_0,
  cinqTemps_2_4_0,
  iterationsCourtes_2_4_0,
  flux_2_4_0,
  cycleV_2_4_0,
  services_2_4_0,
  agile_1_4_0,
  agilepm_1_4_0,
  safe_1_4_0,
  hybride_1_4_0,
  iterationsCourtes_2_5_0,
  agile_1_5_0,
  hybride_1_5_0,
  iterationsCourtes_2_6_0,
  agile_1_6_0,
  hybride_1_6_0,
  cycleV_2_5_0,
  flux_2_5_0,
  services_2_5_0,
  agilepm_1_5_0,
  safe_1_5_0,
  achatMateriel_1_0_0,
  deploiement_1_0_0,
  travaux_1_0_0,
  evenement_1_0_0,
  accompagnement_1_0_0,
  cycleV_2_6_0,
  iterationsCourtes_2_7_0,
  agile_1_7_0,
  agilepm_1_6_0,
  safe_1_6_0,
  services_2_6_0,
  achatMateriel_1_1_0,
  deploiement_1_1_0,
  travaux_1_1_0,
  accompagnement_1_1_0,
};
