# Guide utilisateur de Project OS Desktop

Ce guide explique, en français simple, comment se servir de Project OS Desktop. Il s’adresse à une personne qui n’a
jamais vu l’application.

> **Mise à jour du 2026-12-15 (D-359)** : le guide suit les **cinq parties** de l’application (D-348) : **Ma journée**,
> **Portefeuille**, **Projet**, **Studio** et **Paramètres**, choisies en haut de l’écran, et le menu du projet rangé en
> **Piloter**, **Gouverner** et **Produire**. Les chapitres 1 et 4 décrivent cette navigation (captures `d348-*` du parcours
> `d348-cinq-parties.spec.ts`) ; dans tous les chapitres, une ancienne « onglet » d’un projet est devenue une **rubrique**
> du menu du projet, et chaque rubrique générale est située dans sa partie. Le menu personnalisable, « Toutes les
> rubriques » et le menu « Plus », décrits par les versions précédentes, n’existent plus. Toutes les captures produites par les
> parcours actuels ont été refaites le même jour (103 images) ; seules celles du chapitre 13 (travail en équipe, parcours
> retirés) datent d’avant et montrent l’ancienne barre latérale.
>
> **Version du guide** : états recopiés de `docs/STATUS.md` au commit `a7e7ec32` de l’assemblage
> `claude/scr-integration`, le 2026-11-13 ; texte relu et mis à jour sur cet assemblage, qui comprend les lots U1
> et U3 du chantier U (arrivée sur **Mon travail**, menu rangé et personnalisable, **Toutes les rubriques**, **Aide**)
> et la charte appliquée au moment C MC86 (barre latérale sombre, icônes du menu). Captures refaites le 2026-10-08
> sur l’assemblage `0dfc8e8` (menu rangé en groupes, barre latérale sombre et icônes visibles), y compris les écrans
> nouveaux : **Mon travail**, **Toutes les rubriques**, **Personnaliser le menu**, **Aide** (captures `u2-charte-*`
> et `u3-*` des e2e du chantier U, `s-*` du parcours `guide-captures.spec.ts` du chantier S ; journal du chantier S).
> Complété le 2026-10-11 pour les tranches A–C du lot UI (assemblage `devin/ui-tranche-d`) : premier choix du menu,
> six familles du projet, listes complètes de « Mon travail », réunion en trois zones, portefeuille « Priorités »
> (captures `ui-d-*` de `ux-mon-travail-liste.spec.ts` ; états non encore recopiés dans STATUS.md — recette humaine
> Windows non faite). Guide rédigé par le chantier S à partir du 2026-09-30.

## Ce que le guide promet, et ce qu’il ne promet pas

Le guide ne présente **aucune fonction sans preuve**. Chaque fonction porte l’un des états suivants, repris du
tableau de suivi du projet (`docs/STATUS.md`) :

| Mention dans le guide | Ce que cela veut dire |
|---|---|
| **Vérifié sous Linux** | Un parcours automatique de bout en bout (test « e2e ») a été exécuté avec succès dans l’application assemblée, sous Linux. Les captures d’écran du guide viennent de ces parcours. |
| **Windows non vérifié** | La fonction n’a pas été vérifiée par la recette humaine sous Windows (voir ci-dessous). Elle devrait se comporter comme sous Linux, mais ce n’est pas prouvé. La recette complète de la version **0.8.0** est décrite dans `RECETTE_WINDOWS_AGENT.md` (archivé) : elle est exécutée par un agent sur le PC du propriétaire, qui constate et signale ; **rien n’est validé par lui**. |
| **Intégré, non vérifié de bout en bout** | Le code est dans l’application et testé, mais une partie du parcours n’est pas prouvée (par exemple : testé avec un serveur simulé, ou sans l’éditeur réel). |
| **Simulé seulement** | La fonction a été testée contre un faux service (serveur, fournisseur ou micro simulé). Ne la considérez pas comme fonctionnelle avec un vrai compte. |
| **Conçu, non disponible** | La fonction est décrite dans la conception mais n’existe pas encore dans l’application. |

**Règle générale** : les parcours automatiques (option B de la recette) ont été exécutés **une fois** sur Windows 10 par le propriétaire le 2026-09-30, sur la base `09cba6d` avec des corrections locales depuis intégrées (76 e2e réussis sur les sources et sur l’application installée ; rapport du propriétaire, non rejoué par la coordination). La **recette humaine** (option A : Word, micro réel, coffre de Windows…) n’est **pas faite**, et les apports postérieurs ne sont pas vérifiés sous Windows. Pour la version 0.8.0, une recette Windows complète a été exécutée par un agent le 2026-10-04 sur le PC du propriétaire (`RECETTE_WINDOWS_AGENT.md` (archivé)) ; `STATUS.md` (UC-01) la résume ainsi : « recette complète par un agent sur `54f961c` (0.8.0, assemblage du moment C MC42) : installation silencieuse réussie, parcours sur l’application installée 96 réussis, 1 échoué (`sync-move-leave`, attente liée au coffre de Linux), 1 ignoré » ; les échecs propres à Windows sont repris par les chantiers. Une seconde recette par un agent a suivi le 2026-10-05 : « seconde recette par un agent sur `755e5bf3` (0.8.0) : parcours Electron 97 réussis, 1 ignoré (sources, paquet et application installée), installation silencieuse réussie » ; une recette d’agent du 2026-10-07 sur `afef7f9` a ajouté : suite qualité 36 réussis, 1 ignoré attendu, 0 échec ; parcours d’équipe exercés avec un coffre réel DPAPI (inscription du poste, épinglage HTTPS de l’assistant Rejoindre une équipe) — rapport local `rapports\q-afef7f9e\rapport.txt`, hors dépôt. Word, Excel, le micro réel, les dialogues natifs et la mesure de la transcription restent à vérifier par le propriétaire (recette humaine non faite) ; rapports non rejoués par la coordination.

`STATUS.md` garde donc la mention « Windows non vérifié ». Toutes les mentions « vérifié sous Linux » de ce guide s’entendent donc aussi « Windows non
vérifié ».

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
| 13 | [Comptes, rôles et travail en équipe](13-comptes-equipe.md) | UC-36, UC-42 |
| 14 | [Historique](14-historique.md) | UC-37 |
| 15 | [Communications](15-communications.md) | UC-23 à UC-25, UC-32 |
| 16 | [Partage de projet par le dossier partagé](16-partage-de-projet.md) | UC-42 (en partie), UC-03 (en partie), UC-37 |

Annexe : [tableau des états par cas d’usage](etats.md) (d’où viennent les mentions du guide, et les contradictions
relevées dans `STATUS.md`).

## Les captures d’écran

Les images du dossier [`images/`](images/) sont produites par les parcours automatiques existants (fonction `shot()`
des tests `tests/e2e/`), sans les modifier, en lançant `npm run verify`. Elles sont ensuite réduites (largeur 900 px,
format WebP) pour alléger le dépôt :

```
npm run verify
node docs/guide/reduire-captures.mjs 900 0.5
node docs/guide/verifier-guide.mjs
```

(Si le navigateur de Playwright est installé ailleurs, précédez la deuxième commande de `CHROMIUM=<chemin du
navigateur>`.) Elles montrent des **données d’exemple** fabriquées par les tests (projets « Refonte intranet »,
« Projet chiffré », etc.), jamais des données réelles. Chaque image garde le nom que lui donne le test : on retrouve
ainsi le parcours qui l’a produite.
