# Livraison du chantier #9 — preuves Windows

**Livraison autonome terminée le 14 octobre 2026.**
Branche : `reprise/2026-10-14-preuves`.
Base de cette intervention : `529a3c224fca84e3609d5ea5d1c4cb2268c268db`.

## Périmètre de clôture

L'issue #9 portait sur un inspecteur externe, limité aux deux schémas d'échec
récupérés, ses tests, sa traçabilité et les liens de coordination vers #4–#8.
Le livrable est désormais exécutable et reproductible avec ses deux archives
originales. La clôture de cette livraison ne vaut ni intégration à ProjectOS,
ni validation des autres chantiers, ni qualification Windows.

## Résultats obtenus

Les 45 tests initiaux ont été rejoués avec succès. Une campagne contradictoire
supplémentaire a ensuite révélé des défauts réels dans l'inspecteur :

| Défaut reproduit | Correction et critère vérifié |
|---|---|
| Nom ZIP avec NUL accepté après troncature | Refus avant la comparaison à la liste autorisée |
| Erreurs DEFLATE et certains offsets ZIP malformés non maîtrisés | Exception transformée en diagnostic fermé, sans traceback dans la CLI |
| Arguments invalides affichés et code 2 ambigu | Code 3 pour les erreurs ; arguments masqués ; options abrégées/répétées refusées |
| Fichier d'entrée symbolique accepté ; FIFO bloquante | Fichier ordinaire exigé, ouverture non bloquante si disponible, identité contrôlée avant/après |
| Marqueur de démarrage annoncé sans reçu ; nettoyage contradictoire | Cohérence inter-reçus contrôlée, aucune identité ni qualification inventée |

Ont aussi été ajoutés : limite de profondeur JSON, refus des flottants et des
entiers excessifs, comparaison facultative de l'empreinte d'archive attendue,
acceptation sur les deux artefacts historiques et garde structurelle hors ligne.

La suite finale comporte **95 tests**, tous réussis, aucun échec ni test ignoré.
Un des tests parcourt **512 mutations à graine fixée**, non comptées comme des
tests indépendants. Exécution sous **Linux / Python 3.13.5**.
Le détail signé par aucune autorité externe est dans `results/final-tests.json` ;
son empreinte de journal permet seulement de contrôler la copie du journal fourni.
L'auto-revue et les tests contradictoires ne sont pas une revue indépendante.

La campagne initiale contradictoire a retourné 13 échecs et 127 erreurs comptées
par unittest, dont des sous-cas de mutation, avant correction. Ces résultats
rouges sont conservés avec leurs empreintes ; ils ne sont pas rebaptisés verts.

## Acceptation sur données réelles

Les archives sont identiques aux octets récupérés précédemment depuis GitHub.
Chaque diagnostic retourne **2**, résultat attendu d'une preuve comprise mais
non qualifiante, et non un échec des tests du collecteur.

| Archive | Constat conservé |
|---|---|
| ONE, run 38410901162 | Préparation arrêtée à OFFICIAL_ARCHIVES ; cause racine non déterminée |
| Extensions, run 38412881540 | Sortie enfant 1 ; marqueur absent ; REPORT_READ_FAILED ; identité enfant manquante ; opérations natives NOT_TESTED |

Aucun reçu ne prouve une réussite Windows. Les deux rapports conservent
`productWindowsQualified=false`. L'empreinte seule n'atteste pas leur origine.

## Coordination et protection de l'existant

#4 reprend la préparation ONE ; #5 le démarrage et l'isolation ; #6 les formats
Windows ; #7 les polices ODB et la non-régression ; #8 l'installateur et l'audio.
Le présent chantier ne remplace aucun de ces travaux et n'en clôt aucun.

Seul `diagnostics/reprise-2026-10-14/**` est concerné sur la branche dédiée.
Aucun fichier `src/**`, workflow, dépendance, licence, paramètre de sécurité,
registre métier ou branche d'origine n'est changé. Pas de fusion dans `main`,
pas de nouveau job Actions, pas d'agent autonome payant ni de coût engagé.
Les limites ODB/MPP et les statuts FONC-002/FONC-004 ne sont pas modifiés.

## Ce qui n'est pas prétendu

Pas de récupération exacte du fichier `actions_collect.py` perdu de vue,
pas de prise en charge des futurs reçus, pas de tests Windows ou Microsoft,
pas de non-régression applicative ni de microphone matériel qualifié.
Les contrôles multi-branches et la revue indépendante A/B/C du projet ne sont
pas déclarés satisfaits. Ils restent requis avant une éventuelle adoption
applicative ; la livraison externe isolée ne contourne pas cette condition.

Références techniques consultées : documentation officielle Python 3.13
`zipfile`, `os`, `argparse`. Les résultats ici décrits proviennent des essais
réellement exécutés, pas d'une déduction à partir de cette documentation.
