# Seconde recette Windows ciblée (D-230) : résultat du run 43733136882 (2026-11-15)

Run 43733136882, sur `171bb881`, lancé par la demande versionnée le 2026-11-15 à 16:01 UTC et terminé à 17:16. Portée : « tout ». La partie unitaire en une part comptait 61 fichiers, dont les 8 témoins des composants.

Accord du propriétaire du 2026-11-15 : une seule exécution. Machine : `windows-2022`, compte administrateur intégré (`runneradmin`), Node 24.21.0, Electron 44.10.2. Lecture des journaux par l'API GitHub. Les artefacts n'ont pas pu être téléchargés, parce que la politique réseau de la session refuse l'hôte de stockage. Les journaux des tâches ont été lus en entier, sauf les 34 premières lignes de la tâche « Installateur », qui ne couvrent que la préparation de la machine.

## Ce qui a tourné, et le résultat

| Tâche | Étape | Résultat |
|---|---|---|
| Demande | lecture de la demande | autorisée, portée « tout », 1 part, 61 fichiers |
| Composant OneNote (Ubuntu) | construction épinglée | réussie |
| Essais (part 1/1) | typecheck, frontières | réussis |
| | LibreOffice officiel | installé et contrôlé : 24.2.7.2, signature Authenticode de The Document Foundation valide |
| | composant OneNote | contrôlé (empreintes du manifeste et du module) |
| | Vitest sous Node, 61 fichiers | **59 fichiers réussis et 2 ignorés ; 1 060 essais réussis, 0 échec, 93 ignorés** (26 min) |
| | témoins des composants | LibreOffice éprouvé par 7 fichiers (120 essais) ; OneNote par 22 essais ; « témoins des composants exigés : accepté » |
| | rejeu sous le Node d'Electron (17 fichiers) | **176 réussis, 6 échecs, 3 ignorés** (voir plus bas) |
| Parcours sur les sources | première passe, sans LibreOffice | **646 réussis, 4 échecs, 18 ignorés** (668 essais, 1 h 07, plafond 150 min) |
| | seconde passe, LibreOffice réel | **11 réussis** sur 11 au plan ; 4 exclus avec leur motif (ils exigent l'absence de LibreOffice) |
| Installateur | construction NSIS, installation silencieuse, fusibles | réussis |
| | parcours sur l'application installée, sans LibreOffice | **618 réussis, 5 échecs, 45 ignorés** (1 h 05) |
| | seconde passe, LibreOffice réel | **10 réussis, 1 ignoré admis** (liste fermée : le parcours dépend d'une variable que l'application installée ignore) |
| | désinstallation silencieuse | code 0 ; l'exécutable n'est plus présent |

Comparaison avec le run 43643654092 du 2026-11-14 :

- l'installateur avait été refusé par l'inspection du paquet ;
- les parcours sur les sources s'étaient arrêtés au plafond, à 527 sur 668 (433 réussis, 81 échecs) ;
- la partie unitaire s'était arrêtée au plafond vers 30 % des fichiers, avec 46 échecs dans 8 fichiers.

Ces 8 fichiers passent tous cette fois.

## Échecs et classement

Aucun échec ne vient d'un défaut du produit. Chacun a été lu sur son message, sa ligne et le code de l'essai.

| Essai | Où | Cause | Classement | Correctif |
|---|---|---|---|---|
| `sec2b-import-dossier.spec.ts:119` et `:246` | sources et application installée | le nom du compte du propriétaire est celui de l'utilisateur du système (« runneradmin ») ; l'essai attendait « root » (conteneur Linux) | essai | `97b6f32a` : nom lu dans la réponse d'`access.enableTeam` |
| `f3d-retour-lecture-seule.spec.ts:82` | sources seulement (passé sur l'application installée) | après « Reprendre », l'aide n'attendait que la fermeture d'une fenêtre absente ; le nouveau prêt est parti avant la fin de la reprise. Refus juste du produit : « Ce projet a déjà un don ou un prêt en cours sur ce poste » | essai (course) | `97b6f32a` : résultat « repris » ou « mis à jour » attendu |
| `w3-6-extensions.spec.ts:15` | sources et application installée | extension à code désactivée sous Windows (règle REV-IA-5 a, SEC-6) : aucune fenêtre d'accord ; l'essai l'attendait | essai | `97b6f32a` : refus vérifié comme dans `extensions-code.spec.ts` (passé sous Windows dans ce run) ; reste du parcours avec l'extension de contenu seule |
| `recordings.spec.ts:34`, `recordings-micro.spec.ts:94` | application installée seulement | le moteur local de transcription est livré dans le paquet ; la carte propose « Transcrire » ; l'essai attendait « non installé » | essai | `97b6f32a` : attente selon le mode (installée ou sources) |
| rejeu Electron : `d229-rendre-inscriptible`, `d229-copies-sans-lien-orch` (×4), `d229-copies-sans-lien-revue` (×2) | essais ajoutés en D-229 au rejeu | `rmSync` du Node d'Electron refuse un fichier en lecture seule (sonde : `rmSync=EPERM`) ; les échecs sont dans la préparation ou le nettoyage des essais | essai | `6484fa0d` : retraits par libuv ; garde de la liste du rejeu |

## Limites

- Les correctifs des essais n'ont **pas été rejoués sous Windows**. Sous Linux, les 7 parcours concernés et les 4 fichiers du rejeu passent, et le texte du refus Windows a été contrôlé contre la liste des mots proscrits. Les branches propres à Windows et à l'application installée ne s'exécutent pas sous Linux.
- Une troisième exécution facturable demande un nouvel accord du propriétaire (DECISIONS_OUVERTES, section D-226, point 10). La demande ne sait pas cibler les parcours de bout en bout : ils seraient rejoués en entier.
- Les essais ignorés restent ce qu'ils sont, rien n'est compté comme réussi :
  - les extensions à code (Windows) ;
  - les notifications et les rappels de bureau, sur l'application installée ;
  - les aiguillages de test que l'application installée ignore ;
  - le coffre DPAPI sur les sources.
- Machine hébergée, compte administrateur, sans session humaine. Ce run ne remplace pas la recette humaine sur Windows 11 avec un compte standard, Office et un micro réel (`docs/VERIFICATION_WINDOWS.md`).
- L'empreinte de l'MSI de LibreOffice et celle du certificat du signataire ont été relevées mais ne sont pas épinglées (CHAINE-2) :
  - MSI : `cd7cc555ccafcf42d571662fdc29c37c68b49d32d3f8f5b2a113e782145d59e6` ;
  - certificat : `6480532A562B36D1BFFFC5B5EACF7C31E74E9B28`.

Rien n'a été vu par une personne.
