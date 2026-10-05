# Recette Windows du 2026-10-04 sur `54f961c` : tri et suites de la coordination

- Source : rapport du propriétaire, reproduit dans `recette-windows-2026-10-04-54f961c.md`.
- Révision testée : `54f961c`, assemblage du 2026-10-03 à 23:16Z, après le moment C MC42.
- Tri fait par la coordination le 2026-10-04 vers 13:30Z, sur l'assemblage `8a5db67`.
- Aucun test en échec n'a changé depuis `54f961c` (vérifié par `git log 54f961c..HEAD` sur chaque fichier) : les échecs
  sont présumés toujours présents sous Windows.
- Rien n'a été rejoué sous Windows par la coordination. Les constats ci-dessous sont ceux du rapport, avec
  l'interprétation de la coordination marquée [H].

## Ce qui passe (rapport du propriétaire, non rejoué)

| Domaine | Constat |
|---|---|
| Installation | `npm ci`, types et frontières : OK. Installateur 0.8.0 construit. Paquet inspecté conforme. Installation silencieuse OK. Version 0.8.0 lue à l'écran. |
| Parcours Electron | 96 réussis sur 98 (1 échec, 1 ignoré). Mêmes résultats sur les sources, le paquet et l'application installée. |
| Migration de 0.7 vers 0.8 sur une copie | 16 mises à jour de structure. Sauvegarde automatique valide. Projet et action conservés. 0.7 refuse ensuite la copie migrée (`WORKSPACE_TOO_NEW`). |
| Restauration comme copie | Nouvel identifiant d'espace. Données conservées. Fermeture et réouverture OK. |
| Coffre Windows (DPAPI) | Disponible. Clé fictive absente en clair. Conservée après fermeture. |
| Génération et exports | DOCX généré. XLSX, ODS et CSV exportés sans troncature. |
| Point sur ce poste | Deux instances : création, arrêt, conservation et redémarrage à la même adresse. |
| Chevauchements statiques, licences | OK. 0 bloquant. Composants embarqués sous licence MIT. |
| Portefeuille | Quatre tailles, jusqu'à 30 000 objets : tests réussis. Voir la limite du cache (RW-R-2). |
| Transcription locale | Trousse préparée : Python portable, cinq candidats, empreintes conformes. |

## Ce qui échoue ou reste à faire

| N° | Constat (rapport) | Responsable | Suite (choix R-42 de la coordination) |
|---|---|---|---|
| RW-K-1 | e2e `sync-move-leave.spec.ts:136`, sur les sources, le paquet et l'application installée. Attendu « nœud de ce poste illisible ici ». Reçu « aucun nœud à détacher ». | K | Le test suppose un coffre indisponible, comme sous Linux ; sous Windows le coffre fonctionne. Rendre l'attente dépendante de la disponibilité du coffre et vérifier les deux branches. **Et** établir si « aucun nœud à détacher » est juste quand le coffre est lisible : si un nœud existait, c'est un défaut du produit, pas du test. |
| RW-K-2 | `sync-relance-lk3.test.ts`, nettoyage (ligne 38) : `EPERM` en retirant le dossier temporaire. Reproduit. | K | [H] Une ressource n'est pas fermée avant le retrait (base, fichier, socket). La trouver et la fermer. Pas de simple nouvel essai qui masquerait la fuite. |
| RW-O-1 | `point-package.test.ts:85` : arrêt par `SIGTERM`, attendu `0`, reçu `null`. Reproduit. | O | Windows n'a pas de signaux POSIX. Vérifier sous `win32` ce que garantit l'arrêt réel du point (processus terminé, verrou libéré, redémarrage possible). |
| RW-O-2 | `point-package`, battement : « l'archive de sauvegarde de l'espace d'équipe est exigée ». Dépend de l'essai précédent. | O | Rendre l'essai indépendant de RW-O-1. |
| RW-O-3 | `point-package.test.ts:210` : cible `lien-depot/../neuf-lien`, attendu code `64`, reçu `0`. Reproduit. | O | [H] Windows résout `..` sur le chemin écrit, avant les liens : la cible devient `neuf-lien`, hors du dépôt. Choix : refuser partout une cible dont le chemin donné contient `..` après un lien (code 64 sur tous les systèmes). Vérifier que rien n'a été écrit. |
| RW-Q-1 | 16 essais de la suite qualité (`equipe-deux-instances`, `propositions-deux-postes`, `roles-projet-equipe`) : chemins `C:\…\C:\…`, `ENOENT`. | Q | `sA.root.split('/').pop()` (`aides.ts:196`, `equipe-deux-instances.spec.ts:40`, `roles-projet-equipe.spec.ts:36`) → `basename(sA.root)`. Chercher les autres suppositions de `/` dans `tests/qualite`. |
| RW-Q-2 | `import-utf16:58`, `parcours5-extension:81` : `WORKSPACE_NOT_OPEN` juste après un redémarrage. | Q | Attendre la fin de la réouverture de l'espace avant d'appeler l'API, sur un signal de l'interface. |
| RW-N-1 | `extensions-code.test.ts`, vers la ligne 390 (500 appels), et `extensions-writes.test.ts`, vers la ligne 692 (épuisement) : délai de 20 s dépassé. Les deux passent avec un seul processus d'essai. | N | Délai propre à ces essais de charge (plus long sous `win32`), ou charge réduite sans perdre la propriété vérifiée. Jamais sautés. |
| RW-R-1 | `save-dialog-export-target.test.ts:51` : mode attendu `0600`, reçu `0666`. | R | NTFS ne garde pas les droits POSIX. Sous `win32`, vérifier ce que Windows conserve (attribut lecture seule s'il était posé). Sous POSIX, rien ne change. |
| RW-R-2 | Portefeuille : les médianes viennent du cache rempli par l'échauffement. À 30 000 objets, plusieurs appels dépassent 200 ms. | R | Mesurer séparément le premier calcul après une vraie modification et les appels répétés. Rapporter les deux face au seuil de 200 ms, sans assertion stricte (essai désactivé par défaut). |
| RW-C-1 | Le script `verifier-windows.ps1` s'arrête au premier échec. | coordination | Comportement voulu : le rapport authentique reste en échec. Aucune modification. |
| RW-C-2 | Installateur non signé (`NotSigned`). | propriétaire | Décision R-47 (signature), inchangée. |

## Suivi des corrections

| N° | État au 2026-10-04 vers 14:25Z |
|---|---|
| RW-O-1, RW-O-2, RW-O-3 | Corrigés par O (`87cacae`), revue levée, intégrés au moment C MC55. À revérifier sous Windows. |
| RW-R-1, RW-R-2 | Corrigés par R (`9b95d8b`), revue levée sous réserves, intégrés au moment C MC55. À revérifier sous Windows. Pour la mesure, ajouter `--disableConsoleIntercept --silent=false`. |
| RW-Q-1, RW-Q-2 | Corrigés par Q (`6cedd2d`), revue levée sous réserves, intégrés au moment C MC55. Le scénario complet des 16 essais à deux postes n'a jamais tourné : il tournera à la prochaine recette Windows. |
| RW-K-1, RW-K-2 | Corrigés par K (`811f775`), revue levée, intégrés au moment C MC56 (vers 15:28Z). RW-K-1 était un défaut réel du produit : le message de sortie de l'équipe disait « aucun nœud à détacher » à tort. À revérifier sous Windows. |
| RW-N-1 | Corrigé par N (`e4459e9`, délai de 120 s sous Windows pour les deux essais de charge), revue levée, intégré au moment C MC56. À revérifier sous Windows, avec `--reporter=verbose` pour voir les durées. |
| RW-R-2 (prompt de recette) | `docs/RECETTE_WINDOWS_AGENT.md` (phase 2, point 2) mis à jour par la coordination (`284eca8`). |
| RW-N-1 (prompt de recette) | `docs/RECETTE_WINDOWS_AGENT.md` (phase 2, point 5) : durée des deux essais de charge, ajoutée par la coordination au moment C MC57 (`28e0288`). Suites MC56 de K, O, R, Q, N intégrées au moment C MC57 (vers 16:15Z), toutes levées. |

## À faire par le propriétaire (aucun agent ne peut le faire à sa place)

- **Word et Excel** : vérifier le contenu des fichiers générés et faire une modification dans Word. Statut
  HUMAIN et NON FAIT. Procédure dans `VALIDATIONS-RESTANTES.md` du dossier de recette.
- **Micro physique** : statut BLOQUÉ, aucun micro physique sur le poste.
- **Mesure de la transcription** (R-34) : couper le réseau, puis relancer `2-mesurer.cmd`. La mesure a refusé de
  démarrer avec le réseau actif, comme prévu.
- **Recette nocturne** : **autorisée par le propriétaire le 2026-10-04 (R-49)** ; mise en place demandée à l'agent de la prochaine recette (§0.3 du prompt). Avant cette autorisation : non activée. Elle demande une autorisation explicite pour le remplacement répété de
  l'installation **et** pour la publication des rapports.
- **Espaces personnels** : les sauvegarder avant de les ouvrir avec 0.8. La migration empêche le retour à 0.7.
- **Nouvelle recette** : la relancer sur la tête de l'assemblage, une fois les corrections ci-dessus intégrées.
