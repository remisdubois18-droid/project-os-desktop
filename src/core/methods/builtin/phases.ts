/**
 * Méthode fournie « par phases » : exemple générique de cycle de vie (Cadrage → Réalisation → Clôture) avec un
 * jalon de validation humaine à la fin de chaque phase. Aucune règle propre à une organisation ; modifiable par copie.
 * Toute modification doit incrémenter `version` : une version publiée est immuable. Avant de modifier,
 * figer la version courante dans `phases-<version>.ts` (définition autonome, en littéral) et l'ajouter au catalogue.
 *
 * 1.0.0 : phases, livrables, jalons, clôture ; demandes de changement et références (UC-19).
 * 1.3.0 : le type « Document » (fichiers rangés, documents générés) avec un suivi à deux états, sans cycle imposé.
 * 1.4.0 : le type « Réserve » et le rôle « réserves » du module « Recette et qualité » (décision D-294, suite de D-293 Q27) :
 *         « Suivre ces réserves… » s'ouvre après un « Validé avec réserves » sans passer par le Studio.
 * 1.5.0 : champs du cadrage sur la fiche (repris par la note de cadrage) et registre des risques d'exemple (audit du
 *         2026-12-11, FUN-01 et FUN-04).
 * 1.6.0 : RAID complet (hypothèses, problèmes) et mise en production avec check-list de bascule (audit, US-035 et US-037, D-335).
 * 1.7.0 : parties prenantes (registre, carte, RACI, plan de communication), marchés et achats, recette complète (cas de test,
 *         campagnes, exécutions, anomalies, réserves) (audit, US-026 FUN-01, D-352).
 * 1.8.0 : mots de la navigation en cinq parties (rubriques du menu du projet, Piloter / Gouverner / Produire), sans autre changement (D-362).
 * 1.9.0 : impacts des demandes de changement comptés, participants de réunion en une seule liste, contrôles « fin après début » (fiche,
 *         mise en production, marché, campagne) (audit du 2026-12-16, chantier F3 : FUN-N19, FUN-N21, FUN-N27).
 * 1.10.0 : budget générique (lignes, prévu, commandé, payé, aucun seuil), commandes et factures reliées à une ligne (audit du
 *          2026-12-16, chantier C7 : FUN-N17, choix du propriétaire du 2026-12-17).
 * 1.11.0 : mots du menu du projet en huit espaces (Tableau de bord, Tâches, Planning…), sans autre changement (audit de simplicité, S6, D-443).
 * 1.12.0 : champs du type « Document » (deux sections repliées) qui remplissent le procès-verbal de mise en production et le dossier
 *          d’exploitation fournis (audit du 2026-12-21, STU-08).
 * 1.13.0 : mots finaux, « volets » pour les huit parties du menu du projet, sans autre changement (audit du 2026-12-21, mots-finaux).
 * 1.14.0 : risques, budget, décisions, changements et livrables complétés (D-570 à D-574).
 * 1.15.0 : charge d'une action, durées conseillées dans quatre statuts (D-674).
 * 1.16.0 : livrée avec la 0.10.5 (revue par type de projet, 28/12).
 * 1.17.0 : exigences facultatives et matrice de traçabilité dans la recette (audit du 2026-12-29, D-870).
 *
 * Versions 1.1.0 et 1.2.0 : proposées (risques, budget, charge et type « Document » d'exemple) puis RETIRÉES AVANT
 * TOUTE DIFFUSION, en attente d'une décision humaine (registre de décisions). Numéros réservés (contrôlé par
 * tests/unit/builtin-frozen.test.ts) : la version suivante de celle-ci sera au moins 1.4.0.
 *
 * Version courante : 1.17.0 (définition autonome dans `phases-1.17.0.ts`) ; la 1.0.0, la 1.3.0, la 1.4.0, la 1.5.0, la 1.6.0, la 1.7.0,
 * la 1.8.0, la 1.9.0, la 1.10.0, la 1.11.0, la 1.12.0, la 1.13.0, la 1.14.0, la 1.15.0 et la 1.16.0 restent figées dans leurs fichiers.
 */
import { phasesMethod_1_17_0 } from './phases-1.17.0';

export const phasesMethod = phasesMethod_1_17_0;
