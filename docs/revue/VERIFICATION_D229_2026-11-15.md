# Vérification de D-229 intégrée (2026-11-15)

Arbre vérifié : `integ-g48` sur `b66598a5`, au-dessus de `5a9b2dbe` (D-228 poussé), puis le correctif `8b394026` né de cette vérification.

Ce qui est vérifié :

- intégration de `D228-PREUVES-RECETTE` ;
- intégration de `D228-PORT-0` à `D228-PORT-7`, avec les corrections de leur revue adverse ;
- cinq correctifs du produit : `D229-LIEN-BORNE`, `D229-CAPTURE-FERMETURE`, `D229-CAPTURE-ARRET`, `D229-DOSSIER-RESERVE` (point 7 du propriétaire) et `D229-COPIES-SANS-LIEN` (point 8).

Environnement : Linux, conteneur du Cloud, Electron sous Xvfb. Composants OneNote et SheetJS présents (`build/`), LibreOffice présent.

Commandes (script de tranches d'ORCH) :

- `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` ;
- `npx vitest run --shard=i/10`, pour i = 1 à 10 ;
- `node scripts/build.mjs` ;
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`, en 12 tranches.

Le passage a été lancé vers 14:10 et a fini à 15:44.

## Contrôles statiques

- typecheck : 0 erreur ;
- frontières : conformes ;
- chevauchements : 0 bloquant.

## vitest (10 tranches, `b66598a5`)

| Tranche | Résultat |
|---|---|
| 1 | 1550 passed ; 2 skipped (1552) |
| 2 | 1472 passed ; 4 skipped (1476) |
| 3 | 1975 passed ; 16 skipped (1991) |
| 4 | 1620 passed ; 3 skipped (1623) |
| 5 | 1658 passed ; 1 expected fail (1659) |
| 6 | 1 failed ; 1528 passed ; 29 skipped (1558) |
| 7 | 1550 passed ; 1 skipped (1551) |
| 8 | 1691 passed ; 3 skipped (1694) |
| 9 | 1640 passed ; 5 skipped (1645) |
| 10 | 1443 passed ; 21 skipped (1464) |

Total : **16 127 réussis, 1 échec, 84 ignorés, 1 échec attendu**. Pour comparaison, D-228 comptait 15 905 réussis et 76 ignorés.

Le seul échec est `tests/unit/formats-matrix.test.ts`, case `formats:odb:import`. C'est la preuve ODB, qui ne passe que sous Debian 13. Il est **inchangé depuis g48** (question Q10 au propriétaire).

## e2e (12 tranches, `b66598a5`)

| Tranche | Résultat |
|---|---|
| 1 | 56 passed |
| 2 | 3 skipped, 52 passed |
| 3 | 45 passed |
| 4 | 1 skipped, 76 passed |
| 5 | 3 skipped, 69 passed |
| 6 | 1 skipped, 59 passed |
| 7 | 37 passed |
| 8 | 1 skipped, 64 passed |
| 9 | 58 passed |
| 10 | 45 passed |
| 11 | 50 passed |
| 12 | 1 failed, 1 did not run, 46 passed |

Total : **657 réussis, 1 échec, 9 ignorés, 1 non joué** (668 essais).

Les 9 ignorés sont les mêmes qu'en D-228 :

- bac à sable non root : `fin-b2-extension-isolee` ×2 et `extensions-host` ;
- `imports-odb` ×2 ;
- `vault` empaqueté (DPAPI) ;
- `c2-moteur-reel`, sans voix ;
- `b1-visionneuse`, à lancer avec `B1_SANS_LIBREOFFICE=1` ;
- demande `w3-5` 526.

### Échec : `f1b-signature-fichier.spec.ts:121`

**Constat.** Le test attendait le focus sur « Le repère de mon ordinateur ». Il l'a trouvé sur le résultat du dépôt (« Le projet « Déménagement » est enregistré… »). Le second essai du fichier, joué en série, n'a pas tourné.

**Rejeu.** Joué seul 3 fois, le fichier passe à chaque fois (2 réussis, environ 14 s). Ni le fichier ni l'écran n'ont été touchés depuis F1B R3.

**Cause.** Elle est établie par la lecture du code ; elle n'a pas été reproduite par l'écran.

- La reprise du focus du partage, `focusId` (`src/renderer/features/sharing/use-sharing.ts`, ajoutée par ORCH en `87a5971a` pour `f3-relais-projet`), remet le focus sur l'élément visé pendant 600 ms, chaque fois qu'il retombe sur le corps du document.
- Si la personne clique un autre bouton dans ce délai, puis ferme la fenêtre ouverte depuis ce bouton, le focus passe un instant par le corps. La reprise le vole alors au bouton.
- Sous la charge des tranches parallèles, les minuteries s'étirent et le cas se produit.

**Correctif `D229-FOCUS-REPRIS` (`8b394026`).**

- Les éléments focalisés après l'élément visé sont relevés.
- S'il en reste un dans le document, la reprise s'abstient.
- Un déclencheur déjà retiré ne compte pas : le cas de `f3-relais-projet` est gardé.
- L'écouteur est retiré après la dernière reprise.

**Preuves du correctif.**

- Essai `tests/unit-web/d229-focus-repris.test.ts` (faux document minimal) : rouge contre l'ancien code (2 échecs).
- 3 mutations tuées : abstention retirée, abstention sur toute focalisation, écouteur jamais retiré.
- `tests/unit-web` : 295 fichiers, 2 791 réussis.
- Typecheck 0 et construction 0.
- Les 12 parcours e2e de l'écran de partage (`a1-menu-simple`, `cal-charge-pret`, `cal-pret-echeance`, `cal-pret-jours`, `f1b-signature-fichier`, `f2-partage-dossier`, `f3-relais-projet`, `f3b-fin-de-pret`, `f3c-message-inconnu`, `f3d-retour-lecture-seule`, `t9-exporter-projet`, `w3-4-d-fichier-projet`) : 21 réussis, 0 échec.

## Essais propres à D-229 (avant intégration, dans les tranches ci-dessus)

Chaque correctif a suivi le même chemin : essai rouge d'abord, mutations observées, revue adverse, corrections d'ORCH sur les constats. Journaux dans le carnet d'ORCH.

- `D228-PREUVES-RECETTE` : 5 mutations tuées sur le contrôle du texte des essais exigés.
- `D229-LIEN-BORNE` : 12 essais, dont les sauts Windows levés dans `documents-one-gros` et `documents-releve-projet`.
- `D229-CAPTURE-FERMETURE` et `D229-CAPTURE-ARRET`.
- `D229-DOSSIER-RESERVE` : un essai réel sous Windows (point de montage et jonction), qui ne tourne que sous Windows.
- `D229-COPIES-SANS-LIEN` : trois versions de l'ouvrier, chacune relue par un adversaire. Après ces revues, ORCH a corrigé trois points :
  - la réception n'est jamais refusée (le point fait foi) ;
  - le nettoyage des imports reste sur le même volume ;
  - des gardes empêchent un faux refus.

  L'essai d'ORCH en compte 18. Sous Linux, 89 essais de copies et 262 essais des suites voisines passent.

Deux mutations survivent, acceptées comme défense en profondeur :

- `noFollow` de la copie à la réception, couvert par le contrôle d'empreinte ;
- branche `unlink` du nettoyage des imports, équivalente.

## Limites

- **Rien n'a tourné sous Windows** depuis le run 43643654092. La seconde recette ciblée, autorisée une fois par le propriétaire, est lancée après le dépôt de ces consignes (D-230).
- Limites écrites dans le code et dans D-229 :
  - bandeau de l'écran inexact quand le dossier d'un document est un lien ;
  - version en lecture seule ouverte à travers un dossier lié (empreinte contrôlée) ;
  - dossiers des modèles et `materialize` du magasin des contenus non parcourus contre une jonction vers un volume ;
  - courses entre un relevé et l'usage d'un chemin : Node n'offre pas `openat` ;
  - partage réseau, OneDrive, exFAT et FAT32 non éprouvés.
- Risque du fichier jumeau étendu à `openNoFollowSync` : au propriétaire (DECISIONS_OUVERTES, section D-226, point 9).
- `documents/service.ts` est modifié d'environ 300 lignes, alors que la branche en pause `claude/chantier-sd-documents` le modifie aussi. Il faudra fusionner avec soin à sa reprise.
- `actionlint` n'a pas été exécuté par ORCH : l'exécution a été refusée par le classeur de sécurité, et ORCH ne l'a pas contourné.

Rien n'a été vu par une personne.
