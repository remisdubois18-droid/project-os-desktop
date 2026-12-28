/**
 * Méthode fournie « simple » : actions, décisions et réunions, sans phase imposée.
 * Exemple générique de produit (aucune règle propre à une organisation). Modifiable par copie dans le Studio.
 * Toute modification doit incrémenter `version` : une version publiée est immuable. Avant de modifier,
 * figer la version courante dans `simple-<version>.ts` (définition autonome, en littéral) et l'ajouter au catalogue.
 *
 * 1.1.0 : l'état « Bloquée » des actions signale un blocage (remonté par le cockpit).
 * 1.2.0 : durée calculée des actions ; contrôle « échéance ≥ début » ; alerte « action en cours sans responsable ».
 * 1.3.0 : la vue liste des réunions devient « Registre des réunions » (l'onglet « Réunions » est celui du module).
 * 1.6.0 : le type « Document » (fichiers rangés, documents générés) avec un suivi à deux états, sans cycle imposé.
 * 1.7.0 : registre des risques d'exemple (audit du 2026-12-11, FUN-01 ; accord du propriétaire, qui lève Q-STU-3 ici).
 * 1.8.0 : RAID complet (hypothèses, problèmes) et mise en production avec check-list de bascule (audit, US-035 et US-037, D-335).
 * 1.9.0 : parties prenantes (registre, carte, RACI, plan de communication) et champs de cadrage de la fiche, repris par la note de
 *         cadrage (audit, US-026 FUN-01 et US-027 FUN-04, D-352).
 * 1.10.0 : mots de la navigation en cinq parties (rubriques du menu du projet, Piloter / Gouverner / Produire), sans autre changement (D-362).
 * 1.11.0 : participants de réunion en une seule liste, contrôles « fin après début » (fiche, mise en production) (audit du 2026-12-16,
 *          chantier F3 : FUN-N21, FUN-N27).
 * 1.12.0 : budget générique (lignes, prévu, commandé, payé, aucun seuil) : rubrique Budget, encart, colonne du portefeuille (audit du
 *          2026-12-16, chantier C7 : FUN-N17, choix du propriétaire du 2026-12-17).
 * 1.13.0 : mots du menu du projet en huit espaces (Tableau de bord, Tâches, Planning…), sans autre changement (audit de simplicité, S6, D-443).
 * 1.14.0 : champs du type « Document » (deux sections repliées) qui remplissent le procès-verbal de mise en production et le dossier
 *          d’exploitation fournis (audit du 2026-12-21, STU-08).
 * 1.15.0 : mots finaux, « volets » pour les huit parties du menu du projet, sans autre changement (audit du 2026-12-21, mots-finaux).
 * 1.16.0 : risques, budget et décisions complétés (D-570 à D-572).
 * 1.17.0 : charge d'une action, durées conseillées dans deux statuts (D-674).
 * 1.18.0 : en préparation pour la 0.10.5 (revue par type de projet, 28/12).
 *
 * Versions 1.4.0 et 1.5.0 : proposées (risques, budget et charge avec échelles et seuils d'exemple ; type
 * « Document » d'exemple) puis RETIRÉES AVANT TOUTE DIFFUSION, en attente d'une décision humaine (registre de
 * décisions). Ces numéros sont réservés (contrôlé par tests/unit/builtin-frozen.test.ts) : la version suivante de
 * celle-ci sera au moins 1.7.0. Les configurations proposées restent applicables explicitement :
 * `src/core/risks/recommended.ts`, `src/core/finance/recommended.ts`, `src/core/documents/recommended.ts`.
 *
 * Version courante : 1.18.0 (définition autonome dans `simple-1.18.0.ts`) ; la 1.3.0, la 1.6.0, la 1.7.0, la 1.8.0, la 1.9.0, la
 * 1.10.0, la 1.11.0, la 1.12.0, la 1.13.0, la 1.14.0, la 1.15.0, la 1.16.0 et la 1.17.0 restent figées dans leurs fichiers.
 */
import { simpleMethod_1_18_0 } from './simple-1.18.0';

export const simpleMethod = simpleMethod_1_18_0;
