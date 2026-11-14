# Vérification de g48 — vague 4 et W5-1 fusionnées (2026-11-14)

Assemblage : `integ-g48`, tête vérifiée `3c324608` (vague 4 W4-1 à W4-7 avec leurs commits tardifs, W5-1, corrections d’intégration d’ORCH, sur `11054189`). Linux, conteneur du Cloud, Electron sous Xvfb ; composants OneNote et SheetJS présents (`build/`). Commandes (script de tranches d’ORCH) : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, `npx vitest run --shard=i/10` (i = 1 à 10), `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` en 12 tranches.

Le guide 08 du Studio et son essai (`tests/unit/w3-2-guide-studio.test.ts`) ont été modifiés **pendant** le passage (19:31, passage lancé à 19:30 sur `3c324608`) : l’arbre vérifié n’est donc pas exactement `3c324608` pour une partie de vitest ; l’essai et le contrôle du guide ont été relancés seuls ensuite (4 essais verts ; contrôle du guide conforme), sans journal gardé. Après le passage, le garde du fond de fenêtre contre un clic sur une notification a été ajouté (`ui.tsx`, `styles.css`) et rejoué en ciblé (section « Passage ciblé après le passage complet »).

## Contrôles statiques

- typecheck : 0 erreur ; frontières : conformes (trois écarts de la première vérification de `dbe02be0` corrigés) ; chevauchements : 0 bloquant, en mode statique ; les fiches W4-1 à W4-7 et W5-1 écrivent leurs fichiers attribués en paragraphe (aucun chemin lu) et W5-1 n’était pas au registre : leurs fichiers ne sont pas couverts par ce contrôle.

## vitest (10 tranches)

| Tranche | Résultat |
|---|---|
| 1 | 1531 passed ; 1 skipped (1532) |
| 2 | 1427 passed ; 1 skipped (1428) |
| 3 | 1975 passed ; 15 skipped (1990) |
| 4 | 1572 passed ; 1 skipped (1573) |
| 5 | 1572 passed ; 1 expected fail (1573) |
| 6 | 1 failed ; 1505 passed ; 29 skipped (1535) |
| 7 | 1541 passed ; 1 skipped (1542) |
| 8 | 1655 passed ; 3 skipped (1658) |
| 9 | 1579 passed ; 1 skipped (1580) |
| 10 | 1469 passed ; 21 skipped (1490) |

Total : **15 826 réussis, 1 échec, 73 ignorés, 1 échec attendu**. Le seul échec : `tests/unit/formats-matrix.test.ts`, case `formats:odb:import` (preuve ODB, Debian 13 seulement ; Q10 au propriétaire).

## e2e (12 tranches)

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
| 10 | 44 passed |
| 11 | 50 passed |
| 12 | 48 passed |

Total : **658 réussis, 9 ignorés, 0 échec** (les instables connus `f1b-signature-fichier` et `t6-inserer-colonne` ont réussi dans ce passage).

## Première vérification (tête `dbe02be0`, avant les corrections d’intégration)

vitest : 15 813 réussis, 1 échec (`formats-matrix`) ; frontières : **3 écarts** ; e2e : 641 réussis, 4 échecs (`f1b-signature-fichier` et `t6-inserer-colonne`, instables connus ; `w3-5-equipe-deux-postes` essai 2 et `f3b-pret-confirmation`, régressions de fusion), 11 non joués (9 en série après l’échec de `w3-5`, 1 après `f3b-pret-confirmation`, 1 après `f1b-signature-fichier`). Les deux régressions et les trois écarts sont corrigés (D-224).

## Passage ciblé après le passage complet (garde du fond de fenêtre)

Après le contrôle de la clôture, `ui.tsx` (le fond d’une fenêtre ignore un appui sur une notification) et `styles.css` (« Tout fermer » cliquable pendant une fenêtre) ont changé. Essai rouge `w4-3-fenetres.spec.ts` « un clic sur une notification … ne ferme pas la fenêtre » : rouge avant (la fenêtre se fermait), vert après, rouge de nouveau sur la mutation (garde retiré). Rejoués ensuite sur l’application reconstruite :

- `npx vitest run tests/unit-web` : **2 787 réussis**, 0 échec ;
- e2e ciblés (16 fichiers : `w4-3-fenetres`, `w4-4-confirmations`, `f3b-pret-confirmation`, `w5-1-gardes-navigation`, `ux-garde-sortie`, `studio-garde-sortie`, `a4-corbeille`, `w3-4-d-fichier-projet`, `w3-4-c-coffre-programmee`, `vault`, `cal-charge-pret`, `cal-pret-jours`, `sm29-accessibilite`, `f1b-signature-fichier`, `w3-5-equipe-deux-postes`, `sync-dossier-recuperation`) : **39 réussis, 2 ignorés, 0 échec** ;
- parcours qualité `tests/qualite/point-sur-ce-poste.spec.ts` (`--config tests/qualite/playwright.config.ts`) : **échec à la ligne 57**, avant les étapes réalignées (état du jeton d’amorçage « memory » au lieu de « present ») : ce parcours se joue avec un trousseau réel (`tests/qualite/avec-trousseau.sh`, D-124), absent de ce conteneur ; le réalignement sur la fenêtre de l’application n’est donc **pas prouvé** par un passage.

Le reste de l’application n’a pas été rejoué après ce garde (le passage complet ci-dessus porte sur `3c324608`).

Rien n’a été vu par une personne ni essayé sous Windows.
