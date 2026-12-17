# Guide utilisateur de Project OS Desktop

Ce guide explique, en français simple, comment se servir de Project OS Desktop. Il s’adresse à une personne qui n’a
jamais vu l’application.

> **Mise à jour du 2026-12-17 (D-380)** : le guide est remis en phase avec l’application actuelle. Il décrit une application
> **entièrement locale**, sans synchronisation, sans comptes ni droits et sans travail à plusieurs postes (décisions D-312
> et D-313) ; on échange toujours un projet **par fichier** entre deux postes (chapitre 16). L’ancien chapitre 13 « Comptes,
> rôles et travail en équipe » est rangé dans [`archive/`](archive/README.md) ; le nouveau chapitre 13 ne garde que les
> jours de travail des personnes et de l’équipe. Les chapitres suivent les
> **cinq parties** de l’application (**Ma journée**, **Portefeuille**, **Projet**, **Studio**, **Paramètres**) et le menu du
> projet rangé en **Piloter**, **Gouverner** et **Produire** (D-370). Le chapitre 7 décrit désormais **Demandes**,
> **Programmes** et **Arbitrages**. Les 108 captures d’écran ont été refaites le 17/12/2026 par les parcours automatiques
> (44 parcours), avec la nouvelle apparence « clair et aéré » (D-374, D-375, D-376) ; elles viennent d’un poste d’essai
> Linux, où le nom du compte affiché est parfois « root ».

## Ce que le guide promet, et ce qu’il ne promet pas

Le guide ne présente **aucune fonction sans preuve**. Chaque fonction porte l’un des états suivants, repris du
tableau de suivi du projet (`docs/STATUS.md`, copie du 2026-12-17) :

| Mention dans le guide | Ce que cela veut dire |
|---|---|
| **Vérifié sous Linux** | Un parcours automatique de bout en bout (test « e2e ») a été exécuté avec succès dans l’application assemblée, sous Linux, avec des données réelles sur disque et une relance de l’application. Les captures d’écran du guide viennent de ces parcours. |
| **Intégré, non vérifié de bout en bout** | Le code est dans l’application et testé, mais une partie du parcours n’est pas prouvée (par exemple : testé avec un serveur simulé, ou sans l’éditeur réel). |
| **Simulé seulement** | La fonction a été testée contre un faux service (serveur, fournisseur ou micro simulé). Ne la considérez pas comme fonctionnelle avec un vrai compte. |
| **Conçu, non disponible** | La fonction est décrite dans la conception mais n’existe pas encore dans l’application. |
| **Retiré de la V1** | La fonction ne fait plus partie de la première version (par exemple les comptes, les rôles et le travail à plusieurs postes). |

**À propos de Windows.** « Vérifié sous Linux » n’est ni une validation par une personne ni une preuve sous Windows. La
recette Windows de décembre 2026 a été jugée bonne par le propriétaire du produit (14/12/2026), sans relevé cas d’usage par
cas d’usage : le guide ne la compte donc pas comme une vérification de chaque fonction.

Le guide ne contient **aucune règle propre à une organisation**. Les méthodes, seuils, modèles et exemples cités sont
des **exemples non validés**, que vous pouvez modifier ou ignorer.

## Sommaire

| # | Chapitre | Cas d’usage |
|---|---|---|
| 1 | [Installer et démarrer](01-installer-demarrer.md) | UC-01, UC-04, UC-05 |
| 2 | [Espace de travail et sauvegarde](02-espace-sauvegarde.md) | UC-02, UC-03 |
| 3 | [Méthodes et Studio](03-methodes-studio.md) | UC-07 à UC-14 |
| 4 | [Projets, actions et vues](04-projets-vues.md) | UC-05, UC-08, UC-15, UC-16 |
| 5 | [Étapes, jalons, changements et clôture](05-phases-jalons.md) | UC-09, UC-19, UC-20, UC-22 |
| 6 | [Risques et budget](06-risques-budget.md) | UC-17, UC-18 |
| 7 | [Portefeuille](07-portefeuille.md) | UC-21 |
| 8 | [Documents et modèles](08-documents-modeles.md) | UC-23 à UC-28 |
| 9 | [Réunions et enregistrements](09-reunions-enregistrements.md) | UC-29 à UC-35 |
| 10 | [Importer un projet déjà commencé](10-import.md) | UC-06 |
| 11 | [Extensions](11-extensions.md) | UC-38 |
| 12 | [Connecteurs, fournisseurs et assistants](12-connecteurs-assistants.md) | UC-39, UC-40, UC-41 |
| 13 | [Jours de travail](13-jours-de-travail.md) | UC-16, UC-18 (calendrier) |
| 14 | [Historique](14-historique.md) | UC-37 |
| 15 | [Communications](15-communications.md) | UC-23 à UC-25, UC-32 |
| 16 | [Partage de projet par le dossier partagé](16-partage-de-projet.md) | UC-03 (en partie), UC-37 |

L’ancien chapitre 13 décrivait le travail en équipe, retiré de la V1 (UC-36 et UC-42, D-312 et D-313). Il est
conservé dans [`archive/`](archive/README.md) ; le chapitre 13 actuel ne traite que des jours de travail.

Annexe : [tableau des états par cas d’usage](etats.md) (copie du tableau de `docs/STATUS.md`, avec le chapitre où chaque
cas d’usage est décrit).

## Les captures d’écran

Les images du dossier [`images/`](images/) sont produites par les parcours automatiques existants (fonction `shot()`
des tests `tests/e2e/`), sans les modifier, en lançant `npm run verify`. Elles sont ensuite réduites (largeur 900 px,
format WebP) pour alléger le dépôt :

```
npm run verify
node docs/guide/reduire-captures.mjs 900 0.5
node docs/guide/verifier-guide.mjs
```

La dernière commande contrôle les liens, les images, la copie des états (`etats.md` contre `docs/STATUS.md`) et les
citations. Elle tourne aussi dans l’intégration continue, sous la forme `node docs/guide/verifier-guide.mjs --sans-images`
(sans la comparaison avec les captures produites par les parcours automatiques).

(Si le navigateur de Playwright est installé ailleurs, précédez la deuxième commande de `CHROMIUM=<chemin du
navigateur>`.) Elles montrent des **données d’exemple** fabriquées par les tests (projets « Refonte intranet »,
« Projet chiffré », etc.), jamais des données réelles. Chaque image garde le nom que lui donne le test : on retrouve
ainsi le parcours qui l’a produite.
