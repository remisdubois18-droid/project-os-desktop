# Relevé de la boîte à outils du chef de projet — 2026-11-18

**Demande du propriétaire (2026-11-18)** : l’outil doit être la boîte à outils complète du chef de projet, sans autre logiciel
(gestion, budget, analyse…), avec les meilleurs outils ; « confirme-moi qu’on n’a rien oublié, sinon il faudra créer un
nouveau chantier pour chaque outil oublié ».

**Méthode** : trois agents de lecture (niveau 1, Opus 5.5, effort moyen) ont vérifié 70 outils dans le code de la tête
`7bfaaf09`, chacun avec sa preuve (fichier et ligne, essai écrit), après recherche en français et en anglais. Aucun essai
n’a été rejoué : « présent » veut dire code présent et essai écrit. Les tailles sont des estimations [H] : petit ≈ 1 à
2 jours, moyen ≈ 3 à 6 jours, gros ≈ 1,5 à 3 semaines (rythme mesuré de D-250 à D-252, vérification complète comprise).
Les rapports complets des agents sont résumés ici ; rien n’est décidé par ce document.

## 1. Réponse courte

**Non, la boîte à outils n’est pas complète.** Le quotidien est couvert (actions en liste, Kanban, calendrier, frise ;
étapes et jalons ; réunions, ordre du jour, compte rendu, décisions ; documents générés depuis des modèles, versions ;
listes de contrôle ; rappels ; jours ouvrés et fériés ; tableau de bord ; portefeuille ; budget prévu/engagé/réalisé ;
registre et matrice des risques ; demandes de changement ; références ; seize modèles de communication ; import
CSV, XLSX, MS Project XML et MPX ; sauvegarde). Mais il manque des outils centraux du métier, et **plusieurs outils
existants ne sont visibles que si la méthode les configure** : aucune méthode installée d’office n’active le budget, les
risques ni la charge (les versions 1.4.0 et 1.5.0 de la méthode simple, qui les ajoutaient, attendent la validation
humaine de la méthode de pilotage d’exemple : ordre du jour, (a) n° 8 et (b) n° 14 ; `src/core/methods/builtin/simple.ts:12-16`).

## 2. Chantiers proposés (à créer après validation du propriétaire)

Valeur : ★★★ primordial au quotidien ; ★★ utile ; ★ secondaire. « Déjà validé » : fait partie du plan du 2026-11-18.

| N° | Chantier proposé | Ce qui manque (preuve principale) | Taille | Valeur |
|---|---|---|---|---|
| BAO-1 | Budget, risques, charge et références actifs dès le premier projet | aucun bloc `modules` dans les méthodes d’office (`src/core/methods/builtin/*.ts`) ; onglet Références seulement avec un type « demande de changement » (`BaselinesTab.tsx:25-27`) | petit (après votre validation de la méthode d’exemple) | ★★★ |
| BAO-2 | Sous-tâches et découpage (WBS) : parent, niveaux, cumuls, vue en arbre, import MS Project qui garde la hiérarchie | un élément n’a aucun parent (`src/core/contracts/entities.ts:372-403`) ; l’import aplatit (`src/core/imports/mspdi.ts:191-233`) | gros | ★★★ |
| BAO-3 | Gantt complet : flèches, glisser et étirer, jalons sur la frise, dépendances typées (FS/SS/FF/SF) avec décalage, recalcul des dates, chemin critique et marge, export PDF | pas de glisser hors Kanban ; « ne recalcule aucune date » (`src/core/domain/step-durations.ts:3`) ; lien sans type (`links.ts:122-161`) | gros (export PDF déjà validé) | ★★★ |
| BAO-4 | Temps passés : feuille de temps, prévu contre réalisé, reste à faire | aucune saisie ; « pas de reste à faire calculé » (`src/core/finance/workload.ts:495`) | moyen à gros | ★★★ |
| BAO-5 | Ressources : fiche ressource (annuaire, taux journalier, capacité, compétences), plusieurs personnes ou % par tâche, coût calculé charge × taux remonté au budget | une personne est un nom libre (`method.ts:56`) ; aucun taux | moyen (inclut « personnes reconnues dans la charge », déjà validé) | ★★★ |
| BAO-6 | Graphiques : barres, camemberts, courbes, burndown, courbe en S, au tableau de bord, au budget et au portefeuille | aucune bibliothèque de graphiques (`package.json`) ; licence d’un composant à évaluer | gros | ★★★ |
| BAO-7 | Météo du projet et rapport d’avancement ou de comité en un clic (modèle fourni, « fait depuis le dernier point », écarts), diaporama de comité généré | aucun champ de santé (`entities.ts:145-160`) ; aucun modèle de diaporama | moyen | ★★★ |
| BAO-8 | Budget complet : atterrissage, reste à payer et à faire, plusieurs années, investissement et fonctionnement, export du budget et des risques en Excel et PDF | aucune prévision de fin ; `computeBudget` ne lit aucune date (`budget.ts:82-115`) ; l’export exclut les registres des modules (`documents.ts:729`) | moyen | ★★★ |
| BAO-9 | Envoi par courriel des communications et des comptes rendus depuis leur onglet (destinataires, pièce jointe) | SMTP existant mais non relié (`mail-service.ts`) ; à relier aussi à Outlook (déjà validé) | moyen | ★★★ |
| BAO-10 | Marchés et contrats (numéro, montants, avenants, plafond, alertes d’échéance) et achats détaillés (devis, commandes, factures, fournisseurs) | aucun objet marché ou contrat ; un seul objet par dépense (`recommended.ts:70-88`) | moyen à gros | ★★★ |
| BAO-11 | RAID : registre des problèmes d’office, vue consolidée risques-actions-problèmes-décisions, revue des risques (date, rappel, résiduel), décision avec « pourquoi » et lien à une réunion | « Problème » seulement dans des méthodes de la bibliothèque ; aucune revue des risques | moyen | ★★ |
| BAO-12 | Parties prenantes : registre réutilisable, carte influence et intérêt, matrice RACI, plan de communication relié aux rappels | type seulement dans « Cinq temps » (`cinq-temps-2.0.0.ts:67-101`) ; aucune RACI | moyen | ★★ |
| BAO-13 | Modèles de livrables fournis : note de cadrage, fiche projet, procès-verbal de recette, bilan de projet généré | trois modèles génériques seulement (`src/core/documents/library.ts:30-66`) | petit à moyen | ★★ |
| BAO-14 | Recette et qualité : campagnes, procès-verbal généré, réserves suivies jusqu’à leur levée, matrice de traçabilité exigences × tests × actions | cas de test et anomalies seulement dans « Cycle en V » | moyen | ★★ |
| BAO-15 | Changements complets : cumul des impacts approuvés, report dans le budget et le planning, dates réelles de fin | l’approbation ne change ni planning ni budget | moyen | ★★ |
| BAO-16 | Exports et impression : tableau de bord, portefeuille et compte rendu en PDF et Excel, bouton « Imprimer » | aucun appel à l’impression du système | petit à moyen | ★★ |
| BAO-17 | Portefeuille : feuille de route multi-projets, priorisation et arbitrage par score | trois panneaux seulement (`PortfolioPage.tsx:16`) | moyen | ★★ |
| BAO-18 | Modèle ou duplication d’un projet géré par une méthode ; répétition des actions à statuts | modèles seulement pour « Tableau libre » (`board-copy.ts:53-55`) ; répétition refusée pour une carte à statuts (`automations/service.ts:398`) | moyen | ★★ |
| BAO-19 | Agile dans le produit : sprint, totaux de points, vélocité, burndown | seulement des types de méthodes de la bibliothèque | moyen (après BAO-6) | ★★ |
| BAO-20 | Notes et connaissance : bloc-notes du projet, leçons apprises communes à tous les projets, glossaire, liens libres et adresses web cliquables, texte des documents dans la recherche globale | aucun wiki (`PagesPanel.tsx`) ; champ « url » non cliquable (`FieldInput.tsx:121-122`) | moyen | ★★ |
| BAO-21 | Notifications d’activité et mentions @ (commentaire, assignation) ; circuit de validation d’un document (relecteurs, visa) | aucune mention ; statut de document seulement par le workflow | moyen ; plus utile avec le partage en équipe | ★★ |
| BAO-22 | Outils d’analyse : SWOT, Ishikawa, Pareto, matrice de décision par score, dossier d’opportunité et retour sur investissement | aucune occurrence | moyen | ★ |
| BAO-23 | Schémas : carte mentale, tableau blanc, organigramme des tâches graphique, BPMN | aucune occurrence | gros | ★ |
| BAO-24 | Valeur acquise (coût budgété, coût réel, CPI, SPI) | aucune occurrence ; demande des montants datés (après BAO-4 et BAO-8) | gros | ★ |
| BAO-25 | Sondages et recueil d’avis | aucune occurrence | moyen | ★ |
| BAO-26 | Petits compléments : estimation à trois points, jalons ponctuels, glisser une date dans le calendrier, nivellement de la charge | voir les relevés | petit à gros (nivellement) | ★ |
| BAO-27 | Congés avec motif, demande et validation | le motif est exclu par choix (`workcal.ts:10-12`) : revient sur une décision antérieure | moyen | ★ |

## 3. Lien avec le plan déjà validé le 2026-11-18

Déjà validés : barre de la sauvegarde programmée (en cours), thème sombre, Jira et Trello, écarts des présentations,
import `.mpp`, Outlook et Microsoft 365, réglage des données envoyées à l’IA, OneNote sous Windows, export PDF du
planning, « À faire cette semaine », personnes reconnues dans la charge ; puis le partage avec l’équipe et la grille
complète des droits. Le « Gantt complet » (BAO-3) était en attente de réponse.

## 4. Limites de ce relevé

- Aucun essai rejoué ; aucune vérification à l’écran.
- Les branches non intégrées n’ont été lues que par leur nom et leurs messages (`chantier-e-risques-budget`, 74 commits
  anciens, non examinée).
- Un outil peut se fabriquer dans le Studio sans être une fonction du produit (types « Partie prenante », « SWOT »…) :
  noté « partiel (méthode) » dans les relevés.
- Tailles et valeurs : estimations et jugement d’ORCH, à valider.
