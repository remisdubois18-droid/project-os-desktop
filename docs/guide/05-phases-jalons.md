# 5. Phases, jalons, changements et clôture

Cas d’usage : UC-09, UC-12, UC-19, UC-20, UC-22. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `dfb816a9`) |
|---|---|
| Phases, livrables, jalons de sortie — UC-09 | Vérifié sous Linux (e2e `phases.spec.ts`) |
| Rôles de projet (pilote de phase, décideur de jalon), information seulement — UC-09 (chantier R, lot R7) | `STATUS.md` : « rôles de projet intégrés (Linux) » ; e2e `phase-roles.spec.ts` (sans capture) ; aucun droit attaché aux rôles |
| Éléments attendus, prérequis des jalons, dérogation et clôture réglés au Studio — UC-09, UC-12 (chantier STU, tranche stu-T1) | Sur la branche du chantier STU, non intégré : essai e2e `stu-jalons.spec.ts` (Linux) ; non essayé par une personne ni sous Windows |
| Durée indicative d’une phase et date de jalon suggérée — UC-09 | Vérifié sous Linux (e2e `milestone-suggestion.spec.ts`) |
| Décision de jalon : validé, avec réserves, refusé, dérogation — UC-20 | Vérifié sous Linux (e2e `phases.spec.ts`) |
| Demandes de changement, références, comparaison — UC-19 | Vérifié sous Linux (e2e `baselines.spec.ts`) |
| Coût prévu dans les références — UC-19 (chantier R, lot R5) | `STATUS.md` : « coût dans les références intégré (Linux) » (e2e `baselines-cost.spec.ts`) ; capturé seulement si le module Finances est configuré, jamais inventé ; masqué sans droit de lecture des finances |
| Clôture, archivage, réouverture — UC-22 | Vérifié sous Linux (e2e `phases.spec.ts`) |

Les exemples de ce chapitre utilisent la **Méthode par phases** fournie (Cadrage → Réalisation → Clôture). Ses phases,
livrables et prérequis sont des exemples : une méthode fournie ne se modifie pas, copiez-la dans le Studio pour les
changer (voir ci-dessous).

## Régler les jalons dans le Studio

Dans **Méthodes**, ouvrez un brouillon, onglet **Phases**. Pour chaque phase :

- **Éléments attendus dans la phase** : cochez les types d’éléments à produire pendant la phase (livrables, actions…).
- **Jalon de sortie** : un **libellé** facultatif, la case **Exception justifiée permise** (passage motivé quand des prérequis
  manquent), et des **prérequis** ajoutés par **+ Tous les éléments…**, **+ Au moins N éléments…** ou **+ Fiche du
  projet…**. Pour chaque prérequis, choisissez les types concernés, les éléments comptés (ceux de la phase ou tout le
  projet), la condition (par exemple « Catégorie d’état est égal à Terminé ») et le **texte affiché**, que verra la
  personne qui décide.

Après la liste des phases, le **Jalon de clôture du projet** se règle de la même façon (les éléments comptés sont alors
tous ceux du projet). Sans prérequis, un jalon se franchit
par simple décision. L’onglet **Simulation** signale un prérequis qui ne pourra jamais être rempli (par exemple
« terminé » exigé d’un type dont les étapes n’ont pas d’état terminé). La consultation d’une méthode publiée liste les
éléments attendus et les prérequis de chaque jalon.

Limites : un problème de validation sur le jalon de clôture ouvre l’onglet **Général** du brouillon, pas l’onglet
**Phases**. Retirer un type, un champ, un état ou une option ne retire pas les prérequis qui le citent : un type ou un
champ disparu est signalé par la validation ; un état ou une option disparus ne sont signalés par la **Simulation** que
si le prérequis ne peut plus du tout être rempli. Relisez les prérequis après un tel retrait.

## Suivre les phases

Le bandeau des phases, en haut du projet, montre la phase courante. Les livrables (**+ Livrable**, onglet **Livrables**) et les
autres éléments sont rattachés à une phase.

Onglet **Phases et jalons** : chaque phase se termine par un **jalon**, avec des **prérequis** contrôlés (par exemple
« Au moins un livrable du cadrage est validé. ») ; les éléments en cause sont cités.

**Date prévue** du jalon (colonne de l’onglet) : facultative, modifiable, tracée. Une date dépassée est signalée au tableau de bord et au
portefeuille. Si la méthode donne une **durée indicative** à la phase, l’application **suggère** une date, sans
jamais l’appliquer d’office : **Utiliser cette date** (à côté de la date suggérée), puis modifiez-la librement.

![Date suggérée retenue](images/ec38-01-date-suggeree.webp)

## Rôles de projet — information seulement

> `STATUS.md` : UC-09 « vérifié (Linux) hors rôles ; rôles de projet intégrés (Linux) ». Aucun parcours e2e ne produit
> de capture pour cette fonction.

Dans le Studio, onglet **Phases** : **Libellé du nouveau rôle de projet**, puis **Ajouter le rôle** (par exemple « Chef
de projet », « Sponsor »). Chaque phase peut désigner un **Rôle pilote** et un **Rôle décideur du jalon**. Dans le
projet, onglet **Phases et jalons**, attribuez une personne à chaque rôle (**Personne du rôle …**, **Enregistrer**) :
la phase rappelle alors le décideur attendu du jalon et le pilote. L’attribution est inscrite à l’historique.

Ces rôles **ne donnent ni ne retirent aucun droit** : ce sont des informations. Les droits relèvent des comptes et
rôles d’espace ([chapitre 13](13-comptes-equipe.md)). En espace d’équipe, l’attribution est une écriture sur le projet : le responsable de projet peut attribuer les rôles
de son projet (depuis `4a75ee7`), comme un administrateur.

## Décider un jalon

**Décider le jalon…** ouvre une décision humaine :

- **Validé** et **Validé avec réserves** (réserves à écrire) : proposés seulement si les prérequis sont satisfaits ;
- **Refusé** (motif obligatoire ; la phase ne change pas) ;
- **Passage par exception justifiée** (motif obligatoire) : proposé seulement si les prérequis ne sont pas satisfaits et si la
  méthode l’autorise.

Chaque décision est conservée, avec son auteur, sa date, son motif et l’état des prérequis. Elle ne se modifie plus.

![Projet passé en Réalisation après validation avec réserves](images/12-phases.webp)

## Changements majeurs et références

- Onglet **Références**, **Créer une référence…** : enregistre l’état du projet (dates, périmètre, jalons). Une
  référence ne se modifie jamais. La première est libre ; les suivantes s’appuient sur une **demande de changement
  approuvée**.
- Onglet **Changements**, **+ Demande de changement** : titre et justification. Après **Instruire**,
  **Approuver** exige au moins un impact (délai, coût ou périmètre) et un commentaire.
- L’onglet **Références** compare l’état actuel à une référence : écarts de dates en **jours de travail de l’équipe**
  (« +10 jours de travail » pour deux semaines lundi à vendredi ; les dates restent celles du calendrier, et une demi-journée
  compte pour un jour), éléments ajoutés ou retirés, jalons. Si les jours de travail ne se lisent pas depuis votre poste,
  les écarts restent en jours du calendrier et la page le dit.

![Références et comparaison](images/14-references.webp)

## Clôturer, archiver, rouvrir

Onglet **Fiche projet** : le panneau de clôture liste les contrôles (par exemple « Aucune action ne reste ouverte. »).
**Clôturer le projet…** demande un **Bilan de clôture**. Le projet clôturé passe **en lecture seule** et reste
consultable (filtre « Clôturés » de la liste des projets).

![Projet clôturé](images/13-cloture.webp)

**Rouvrir le projet…** demande un motif, inscrit à l’historique. **Archiver** retire le projet de la liste courante
(filtre « Archivés ») ; **Sortir des archives** le fait revenir.
