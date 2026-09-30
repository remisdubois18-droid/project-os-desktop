# Vérification ciblée de levée : relance 3 de la mission 3 du chantier N (R-36)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30** (le gabarit indiquait 2026-09-29 ; la vérification a eu lieu le 2026-09-30, de 09:42Z à 10:08Z). Aucun commit, push, checkout ni écriture dans le dépôt principal : tout a été fait dans le worktree jetable `lev6-N` (base `9124e7f` + fusion à blanc de N), retiré à la fin (`git worktree remove --force`, puis `git worktree prune`) ; `git status` du dépôt principal vide à la fin. Les worktrees `lev6-G`, `lev6-K`, `lev6-L`, `lev6-kit`, `wt-ec25` et `wt-mc6` appartiennent à d'autres travaux et n'ont pas été touchés.

**Têtes vérifiées**

| Moment | Branche N (`origin/claude/chantier-n-extensions-code`) | Assemblage (`origin/claude/cool-curie-c6snmd`) |
|---|---|---|
| Début (09:42Z) | `cd85274`. Deux commits non intégrés sur la base commune `95d065a` :<br>• `8b11f4f` (2026-09-29 23:43:02Z) : accusé de réception LIV-20260929-2345-N (fiche seule, +5 lignes ; parent `95d065a`) ;<br>• `cd85274` (2026-09-29 23:55:48Z) : relance 3 | `9124e7f` (2026-09-30 08:02:14Z) |
| Fin (10:07Z, après `git fetch`) | `cd85274`, inchangée | `9124e7f`, inchangée |

- `95d065a..9124e7f` ne touche que 7 fichiers de `docs/` (aucun fichier de N).
- Fusion à blanc `9124e7f` + N : automatique, **15 fichiers, +523 / −20**.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git diff --stat 9124e7f HEAD`, comparé à « Fichiers attribués » de la fiche de N et au registre | `lev6-N` | [V] 15 fichiers, **tous attribués à N** : `broker.ts`, `service.ts`, `src/core/contracts/api/extensions.ts`, `src/core/extensions/sensitive.ts`, `src/main/extension-host/probe.ts`, `AppliedWrites.tsx` (nouveau), `CodePanel.tsx`, `ExtensionPanels.tsx`, `InstallDialog.tsx`, `extensions-writes.test.ts`, `tests/unit/extensions-code.test.ts`, `tests/unit/extensions-panel.test.ts`, `tests/e2e/extensions-apply.spec.ts`, `tests/e2e/extensions-applied.spec.ts` (nouveau), la fiche. Aucune migration, aucune dépendance ; ni `main.ts`, ni `src/preload/**` |
| `npx vitest run` sur 13 fichiers de N (`extensions-writes`, `-schedule`, `-panel` ×2, `-code` ×2, `-prelude`, `extensions` ×2, `-x3`, `-x3-securite`, `extension-active-content`, `-formats`) | `lev6-N` | **13 fichiers, 222 tests réussis** (`lev6-n-cible.log`) |
| `npx vitest list` | `lev6-N` | `extensions-writes` 24 (base 19), `unit/extensions-code` 21 (base 19), `unit/extensions-panel` 6 (base 5) |
| `npm run typecheck` | `lev6-N` | sortie 0 (node et web) |
| `npm run lint:boundaries` | `lev6-N` | « Frontières d’architecture : conformes. » |
| `node scripts/controle/check-overlaps.mjs --chantier N` | `lev6-N` | Mode complet, assemblage `9124e7f` : 0 bloquant nouveau, 0 connu, 0 à examiner, 0 information : **« aucun chevauchement trouvé »** |
| Essais du relecteur `tests/integration/zz-lev6-n.test.ts` (E1a, E1b ×2, E2, E3a, E3b, E3c, E4, E5, E6, E7, E8) | `lev6-N` | **12 réussis** (`lev6-n-essais.log`). Copie : `$SP/essais-mc6-N.test.ts.txt` |
| `python3 $SP/mut-lev6-n.py` : 30 mutations (NM10, NM13, NM14, NM16, NM17, NM19, NM20 rejouées ; NR1 à NR21) contre 8 fichiers de N | `lev6-N` | **19 détectées sur 30** en vitest ; `git status` propre après chacune (`mut-lev6-n.log`, `mut-lev6-n.json`) |
| `python3 $SP/mut-lev6-n.py --essais` sur 9 survivantes (hors NR4 et NR21, visées par l'e2e) | `lev6-N` | **7 détectées sur 9** ; NR2 et NR3 survivent (`mut-lev6-n-essais.log`) |
| `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/extensions-applied.spec.ts tests/e2e/extensions-apply.spec.ts` | `lev6-N` | build : sortie 0 ; **3 e2e réussis** (`lev6-n-e2e.log`) |
| Même build et mêmes e2e avec NR4 (marque de l'activité retirée) et NR21 (case « Reconduire data.apply » active), puis restauration | `lev6-N` | build : sortie 0 ; **2 e2e en échec** : `extensions-applied.spec.ts:76` (NR4) et `extensions-apply.spec.ts:82` `toBeDisabled` (NR21) : **deux mutations détectées** ; source restaurée, `git status` propre |
| `npx vitest run` des 4 fichiers en échec dans `mc6-verify.log` + `migrations-frozen` ; puis `sensitive-operations` | `lev6-N` | 5 fichiers, 81 réussis, 1 ignoré ; puis 3 réussis |
| `id tester` | poste | « no such user » |
| Journal `$SP/mc6-verify.log` de la coordination | lecture | voir ci-dessous |

**Journal `$SP/mc6-verify.log` (`npm run verify` de la coordination).**
- Assemblage `mc-essai-6` = `50ac077` (worktree `wt-mc6`), cinq branches ; il contient N à `cd85274` (second parent de `55ce87d`).
- Ligne finale : **`exit=1`**. Vitest : **4 échecs**, 1 864 réussis, 7 ignorés (156 fichiers : 4 en échec, 151 réussis, 1 ignoré). Les e2e n'ont pas été lancés.
- Les 4 échecs sont tous « Hook timed out in 10000ms » dans un `beforeEach` (création de l'espace), hors des fichiers de N : `formats-classeurs`, `proposals-kinds`, `documents-export-vues`, `risks`. Le verify s'est terminé à 09:42:24Z, pendant que plusieurs relecteurs lançaient leurs tests (charge moyenne 7 à 8 relevée ensuite).
- [V] Ces 4 fichiers réussissent dans `lev6-N` (base + N seule). [H] Échecs dus à la charge, sans lien avec N. **Le verify de l'assemblage reste à refaire** avant intégration (LN5-6).

**Essais du relecteur, résultats [V]**

- **E1a (sonde, environnement injecté).** `platformStatus` pour `win32` et `darwin`, avec `uid` absent, 0 et 501, `--no-sandbox` et chacune des 9 options de `WEAKENING_SWITCHES` (26 cas) :
  - toujours `available: false` ;
  - la raison commence par « Windows » ou « macOS » et contient « aucun repli » : le message complet « Exécution impossible : <raison> » satisfait donc `extensions-code.spec.ts:82` et `expectExplicitFailure`.
- **E1b (hôte réel, `process.platform` simulé).** `ElectronExtensionHost` réel, avec `electron` simulé par `vi.mock` et `process.platform` redéfini à `win32`, puis à `darwin`, branché par `registerExtensionHost` sur le backend réel :
  - `extensions.isolation` renvoie `available: false`, et sa raison contient « aucun repli » ;
  - `extensions.run` échoue en `UNSUPPORTED`, avec le message `^Exécution impossible : Windows… aucun repli` (ou `macOS…`) ;
  - l'activité montre `isolation_unavailable` avec le même message et `appliedWrites: null` ;
  - `process.platform` a été restauré (`linux`) et l'hôte libéré (`dispose`).
- **E2 (exécution planifiée qui applique).** `runScheduledTick` : l'exécution `trigger: 'schedule'` porte `appliedWrites = {count: 2, items: [action1 modifié, objet créé], networkOrigins: []}`. Résumé de l'événement : « Exécution planifiée … 2 écriture(s) appliquée(s) sans confirmation », `appliedWrites: 2`.
- **E3a (en attente, état terminé).** Transition vers `terminee` : `pending`, `appliedWrites: null`, résumé sans mention, `appliedWrites: 0` dans l'événement. L'acceptation ultérieure par une personne ne fait pas apparaître de compte rendu.
- **E3b (D-08).** Extension qui déclare `relaysAiOutput` :
  - l'installation avec `data.apply` est refusée (`VALIDATION`) ;
  - installée sans `data.apply`, sa modification reste `pending`, l'objet est inchangé et `appliedWrites` vaut `null`.
- **E3c (mélange).** Une modification appliquée dans P1 et une création en attente dans P2 (sans `data.apply`) : `count: 1`, seul l'objet appliqué est listé.
- **E4 (rappel réseau).** `network.hosts` déclaré mais non accordé : `networkOrigins: []`. Accordé : `[origine]`. Retiré avant l'exécution suivante : `[]`. L'activité garde `[[], [origine], []]` pour les trois exécutions.
- **E5 (même objet deux fois).** Modification puis changement d'état du même objet : `count: 2`, un seul objet listé, avec le premier genre seulement (`update`). Voir LN5-3.
- **E6 (exécution arrêtée).** `data.apply` retiré pendant l'exécution, après une écriture appliquée :
  - issue `stopped`, `appliedWrites.count = 1` ;
  - résumé de `run_failed` : « 1 écriture(s) appliquée(s) sans confirmation ».
- **E7 (deux extensions).** Le compte rendu d'une exécution ne compte que les écritures de sa propre opération (`decision_operation` = identifiant de l'exécution).
- **E8 (rendu React avec `NavigationContext`).** « Voir l’historique du projet » est affiché une fois par projet (2 pour 2 projets), et seulement avec la navigation. Le nombre affiché est `count` (3) et non le nombre d'objets (2). Libellé « (état changé) ».

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LN4-1 (mineur) | **levé** | [V] V3a et V3c repris dans `extensions-writes.test.ts` (reconduction explicite et `grantsKept` ; exécution de la v1 arrêtée, appel suivant refusé `token`, rien appliqué). NM10, NM13 et NM14 sont maintenant **détectées par les tests de N** (V3a, V3c). |
| LN4-2 (mineur) | **levé** | [V] `InstallDialog.tsx:156-166` : `data.apply` avec `relaysAiOutput` → case `disabled`, non cochée, mention « sera retiré (sortie d’IA relayée) ». E2e `extensions-apply.spec.ts` (LN4-2) réussi ; NR21 détectée par cet e2e. Le serveur reste l'autorité (retrait de toute façon, V3a). |
| LN4-3 (mineur) | **levé** | [V] Diff : commentaire du champ `served` (`broker.ts:173-177`) et de `overwrite_both_sides` (`sensitive.ts:22-26`) alignés sur LN3-1 ; `not_read` décrit comme « défense en profondeur, inatteignable depuis LN3-1 » (`sensitive.ts:55-56`). |
| LN4-4 (information) | **levé** | [V] Puce « Limite de la création (LN4-4) » ajoutée à l'ADR-N9 de la fiche, conforme à V4. |
| LN4-5 (information) | **levé** | [V] L'essai d'épuisement lit d'abord puis exige `> 400` et `≤ 500` propositions réellement créées (réussi). Test de la description de `data.write` (`unit/extensions-code.test.ts`) : NM20 est maintenant **détectée**. |
| LN4-6 (information) | inchangé | Aucune migration de rattrapage ; hors périmètre de la relance. |
| LN4-7 (information) | inchangé | L'essai planifié d'épuisement n'a pas échoué ici. Sous NM10, deux autres essais (`extensions-schedule` « avant l’échéance… », `extensions-writes` « exécution lancée depuis un panneau ») ont échoué au 1er passage de la campagne (NM10 ne les vise pas), puis ont réussi dans tous les passages suivants où la mutation ne les visait pas (NR1, NR10 et NR17 visent l'essai de panneau). [H] Délais dus à la charge. |
| Recette Windows (option B, priorité) | **levé** | [V] `probe.ts:31-40` et `:67` : raisons Windows, macOS et plateforme inconnue complétées par « le code de l’extension n’est pas exécuté, aucun repli ». Test unitaire par plateforme (NR19 et NR20 détectées). E1a et E1b : message complet « Exécution impossible : Windows/macOS … aucun repli » par l'hôte réel et le service. Non rejoué sous un vrai Windows (recette X4). |
| R-36 (compte rendu des écritures appliquées sans confirmation) | **levé en partie** | [V] Backend complet pour les trois déclencheurs : manuel (tests de N), panneau (test de N), planifié (E2). Nombre juste (E5, E6), objets justes (E2, E3c), rappel réseau limité à la période de l'exécution (E4), absent pour les écritures en attente (E3a, E3b, E3c), rien n'est bloqué. **Écran** : compte rendu complet (nombre, objets, lien, rappel avec origines) seulement juste après « Exécuter » ou une action de panneau ; pour une exécution planifiée, l'activité n'affiche que le nombre et « — accès au réseau » (LN5-1). |
| D-08 | respecté | [V] Aucune modification de la logique `relaysAiOutput` (diff : commentaires seulement dans `broker.ts`). NM16, NM17 et NM19 détectées par N ; E3b. |
| LN3-5, LN3-6 (information) | inchangés | Côté coordination (`docs/conception/EXTENSIONS_CODE.md`), non vérifiés ici. |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LN5-1 | réserve | **Exécution planifiée : compte rendu R-36 incomplet à l'écran.** Le bandeau complet `AppliedWritesNotice` (nombre, objets avec référence et titre, « Voir l’historique du projet », rappel avec les origines) n'est rendu qu'à deux endroits : l'état local `last` après « Exécuter » (`CodePanel.tsx:415`) et l'état `applied` d'un panneau après une action (`ExtensionPanels.tsx:91`). Il disparaît dès qu'on quitte l'écran.<br>Pour une exécution planifiée, où la personne n'est pas devant l'écran au moment de l'écriture, l'écran ne donne que :<br>• la marque de l'activité (`CodePanel.tsx:446-453`) : « N appliquée(s) sans confirmation — accès au réseau », sans objets, sans lien et sans origines ;<br>• le résumé de `extensions.run_completed` au journal de l'espace, avec le nombre seul.<br>La consigne R-36 (nombre, objets touchés, lien vers l'historique) n'est donc tenue que pour le nombre. Les données du backend sont complètes (E2 [V]) ; les écritures restent tracées à l'historique du projet. Rien n'est dangereux : l'intégration reste possible. | Rendre `AppliedWritesNotice` (ou une forme compacte : objets et lien vers l'historique) dans la ligne de l'activité pour toute exécution qui a `appliedWrites`, planifiée comprise.<br>Étendre `extensions-applied.spec.ts`, dont l'espace préparé contient déjà une exécution qui a appliqué : titre de l'objet et bouton « Voir l’historique du projet » dans l'activité.<br>Ajouter un test d'intégration de `appliedWrites` pour une exécution planifiée (E2). |
| LN5-2 | mineur | **Onze mutations survivent aux tests vitest de N [V] ; neuf d'entre elles survivent aussi à ses e2e :**<br>• NR2 : bandeau après « Exécuter » retiré de `CodePanel` ;<br>• NR3 : bandeau du panneau retiré ;<br>• NR7, NR7a, NR7b : fenêtre des accords réseau ignorée (accord donné après l'exécution, ou retiré avant) ;<br>• NR9 : nombre = nombre d'objets ;<br>• NR14 : nombre affiché = nombre d'objets ;<br>• NR15 : lien vers l'historique retiré ;<br>• NR16 : exécutions planifiées exclues.<br>Les deux autres, NR4 et NR21, sont détectées par les e2e de N.<br>Sept des neuf sont détectées par les essais E2, E4, E5 et E8. NR2 et NR3 ne le sont par personne : le « rendu React réel » du compte rendu vérifie le composant seul, pas son branchement dans `CodePanel` ni dans `PanelFrame` (non rendu avec `NavigationContext`, donc lien jamais rendu dans les tests). | Reprendre E2, E4, E5 et E8 dans les tests de N.<br>Ajouter un rendu de `CodePanel` et de `PanelFrame`, avec `call` simulé et `NavigationContext` : bandeau présent après une exécution qui a appliqué, absent sinon. |
| LN5-3 | information | **Objets dédoublonnés avec le premier genre seulement.** Un objet modifié puis changé d'état dans la même exécution donne « 2 écritures » et une seule ligne « (modifié) » : le changement d'état n'est pas nommé [V] E5 (`service.ts:1806`). Le nombre reste juste. | Facultatif : réunir les genres par objet (« modifié, état changé »). |
| LN5-4 | information | **Contrat modifié : ajout seul.** `ExtensionRunRecord.appliedWrites` (obligatoire dans la réponse, `null` si rien n'est appliqué) et la nouvelle interface `ExtensionAppliedWrites` (`extensions.ts:245-262` ; champ l. 249, interface l. 253).<br>• Aucun schéma de requête (zod) modifié, aucune migration ; aucun autre producteur de `ExtensionRunRecord` dans `src/` ni dans `tests/` (`grep`).<br>• Le contrat est attribué à N (fiche, « Fichiers attribués »).<br>• L'événement porte `appliedWrites` sous forme de **nombre**, l'API sous forme d'**objet** : même nom, deux formes. | Coordination : ligne « additif » au journal de `docs/CONTRACTS.md` ; mise à jour du registre (`UC38.extensions-x3-partie2`, « R-36 à faire ») et d'EC-53 à l'intégration. |
| LN5-5 | information | **Portée des identifiants exposés et coût.**<br>• `appliedWrites.items` rend les identifiants des objets créés et leur projet à tout compte qui a `extensions.activity`. Le titre, lui, est lu sous le compte (« objet non lisible par ce compte » sinon). Le journal des appels exposait déjà les cibles des modifications, mais pas l'identifiant d'un objet créé.<br>• Le calcul se fait à chaque lecture de l'activité (une requête par exécution), sans index sur `proposals.decision_operation`.<br>• Les origines réseau sont relues dans les accords à chaque lecture ; ce sont les accords en vigueur, pas les requêtes faites (limite écrite par N). | Aucune action requise ; à garder en mémoire pour le mode équipe (K) et les gros espaces. |
| LN5-6 | information | **Verify de l'assemblage `mc-essai-6` en échec** (`exit=1`) : 4 délais de `beforeEach` hors de N, e2e non lancés. Les 4 fichiers réussissent dans `lev6-N` [V]. [H] Charge due aux relectures simultanées. | Coordination : relancer `npm run verify` sur l'assemblage (poste moins chargé) avant d'intégrer ; ne pas conclure sur les e2e sans ce passage. |

## Mutations

Chaque mutation est un remplacement unique, suivi des tests puis de la restauration ; `git status` est propre après chacune.
- Colonne « Tests de N » : 8 fichiers vitest de N (`extensions-writes`, `-panel` ×2, `-schedule`, `-x3`, `-prelude`, `-code` ×2) ; pour NR4 et NR21, les e2e `extensions-applied.spec.ts` et `extensions-apply.spec.ts` après rebuild.
- Colonne « Essais » : `zz-lev6-n.test.ts`, lancé seulement sur les survivantes.

| Mutation | Fichier | Tests de N | Essais du relecteur |
|---|---|---|---|
| NM10 : accord reconduit explicitement gardé (rejouée) | `service.ts` | **détectée** (V3a de N) | — |
| NM13 : exécutions en cours non arrêtées (rejouée) | `service.ts` | **détectée** (V3c de N) | — |
| NM14 : `grantsKept` annonce `data.apply` (rejouée) | `service.ts` | **détectée** (V3a de N) | — |
| NM16 : le courtier applique pour une extension qui relaie une IA (D-08) | `broker.ts` | détectée | — |
| NM17 : déclaration non transmise au courtier (D-08) | `service.ts` | détectée | — |
| NM19 : `data.apply` permis à une extension qui relaie une IA (D-08) | `service.ts` | détectée | — |
| NM20 : description de `data.write` revenue à l'ancienne (rejouée) | `permissions.ts` | **détectée** (test unitaire LN4-5) | — |
| NR19 : « aucun repli » retiré de la raison Windows | `probe.ts` | détectée | — |
| NR20 : « aucun repli » retiré de la raison macOS | `probe.ts` | détectée | — |
| NR1 : compte rendu retiré (backend, `appliedWrites: null`) | `service.ts` | détectée | — |
| NR7 : rappel réseau pour tout accord, hors période | `service.ts` | **survit** | détectée (E4) |
| NR7a : rappel pour un accord donné après l'exécution | `service.ts` | **survit** | détectée (E4) |
| NR7b : rappel pour un accord retiré avant l'exécution | `service.ts` | **survit** | détectée (E4) |
| NR8 : rappel réseau jamais (backend) | `service.ts` | détectée | — |
| NR9 : mauvais nombre (objets au lieu d'écritures) | `service.ts` | **survit** | détectée (E5) |
| NR10 : mauvais nombre (+1) | `service.ts` | détectée | — |
| NR11 : résumé de l'événement sans le nombre | `service.ts` | détectée | — |
| NR12 : compte rendu vide au lieu d'absent | `service.ts` | détectée | — |
| NR16 : exécutions planifiées exclues | `service.ts` | **survit** | détectée (E2) |
| NR17 : exécutions de panneau exclues | `service.ts` | détectée | — |
| NR18 : propositions validées par une personne comptées | `service.ts` | détectée | — |
| NR2 : bandeau après « Exécuter » retiré (compte rendu retiré) | `CodePanel.tsx` | **survit** | **survit** |
| NR3 : bandeau du panneau retiré | `ExtensionPanels.tsx` | **survit** | **survit** |
| NR4 : marque de l'activité retirée | `CodePanel.tsx` | survit en vitest ; **détectée par l'e2e** `extensions-applied.spec.ts:76` | — |
| NR5 : rappel réseau toujours affiché | `AppliedWrites.tsx` | détectée | — |
| NR6 : rappel réseau jamais affiché | `AppliedWrites.tsx` | détectée | — |
| NR13 : bandeau affiché pour 0 écriture | `AppliedWrites.tsx` | détectée | — |
| NR14 : nombre affiché = nombre d'objets | `AppliedWrites.tsx` | **survit** | détectée (E8) |
| NR15 : lien vers l'historique retiré | `AppliedWrites.tsx` | **survit** | détectée (E8) |
| NR21 : case « Reconduire data.apply » active (LN4-2) | `InstallDialog.tsx` | survit en vitest ; **détectée par l'e2e** `extensions-apply.spec.ts:82` | — |

**Total : 21 détectées sur 30 par les tests de N (19 en vitest, 2 par les e2e). Avec les essais du relecteur : 28 sur 30.** Survivantes : NR2 et NR3 (branchement des bandeaux, LN5-2). Les quatre mutations rejouées de la revue précédente (NM10, NM13, NM14 et NM20) sont désormais détectées par N.

## Vérité du compte rendu

**Conforme [V]**
- **Fichiers annoncés** : exactement les 15 fichiers du diff. Aucune dépendance, aucune migration, aucun fichier d'un autre responsable (contrat `extensions.ts` attribué à N).
- **Décomptes par fichier** : `extensions-writes` « 24, +5 » (19 → 24 par `vitest list` : V3a, V3c et 3 essais R-36 ; épuisement adapté) ; `unit/extensions-code` « +2 » ; `unit/extensions-panel` « +1 » ; e2e `extensions-apply` « +1 » et `extensions-applied` nouveau (1 essai).
- **Décompte global** : « 1848 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; 74 e2e réussis, 1 ignoré ». C'est conforme **par calcul** : `mc5-verify.log` donnait 1 840 et 72 ; N ajoute +8 vitest, +2 e2e et aucun fichier vitest. Non rejoué ici (consigne).
- **Contenu** : « compte rendu affiché (2 écritures, objets, événement), absent… , rappel réseau, exécution de panneau ; V3a, V3c » : vrai (tests de N, réussis ici). E2e « activité avec « 1 appliquée(s) sans confirmation — accès au réseau » … rien sur l'autre ; objet modifié visible » : vrai (3 e2e réussis). LN4-2 à LN4-5 : vrais.
- **Horodatages** : journal de la fiche à 23:42Z (reçu) pour un déclencheur tiré à 23:42:18Z et `8b11f4f` à 23:43:02Z ; 23:55Z pour `cd85274` à 23:55:48Z. Ils concordent.
- **Limites écrites** : bandeau après « Exécuter » non exercé dans l'application assemblée ; correctif Windows non rejoué sous Windows ; `networkOrigins` = accords en vigueur, pas requêtes faites. Ces limites sont exactes.
- **`check-overlaps`** : « 0 bloquant » ; le relecteur obtient « aucun chevauchement trouvé ».

**Inexact ou incomplet**
- « Vérifié par le rendu React » (limite du bandeau après « Exécuter ») : le rendu vérifie le composant seul. Son branchement dans `CodePanel` et dans `PanelFrame` n'est vérifié par aucun test (NR2, NR3).
- « Affiché … dans l'activité de l'extension (toute exécution, planifiée comprise) » (ADR-N9 et compte rendu) : pour l'activité, c'est le nombre et la marque réseau seulement, pas les objets ni le lien (LN5-1).
- Le compte rendu ne signale pas que le compte rendu d'une exécution planifiée n'est vérifié par aucun test de N (NR16).
- **Non vérifiable ici** : « `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis (`id tester` : uid 1001 sur ce poste) », car `id tester` donne « no such user » sur ce poste. Même remarque que la revue précédente.
- **Non vérifiable ici** : « Aucun dossier `/tmp/pos-host-*` restant », qui concerne le poste de N.

## Verdict : levée sous réserves

Les points à lever le sont, D-08 est intact, et le contrat ne change que par ajout :
- **Recette Windows et macOS** : la raison contient « aucun repli », vérifié jusqu'au message complet par l'hôte réel avec la plateforme simulée (E1b).
- **LN4-1 à LN4-5** sont levés, et NM10, NM13, NM14 et NM20 sont désormais détectées par N.
- **R-36** est juste côté données pour les exécutions manuelles, planifiées et de panneau : bon nombre, bons objets, rappel réseau seulement pendant un accord, rien pour les écritures en attente, rien de bloqué.

Réserves pour la relance suivante :
- **LN5-1** : le compte rendu complet (objets, lien vers l'historique) manque à l'écran pour les exécutions planifiées ;
- **LN5-2** : branchement des bandeaux et plusieurs gardes de R-36 non testés par N.

Avant d'intégrer, la coordination doit relancer son `npm run verify` : il est sorti à 1, sur des délais hors de N (LN5-6).

Fichiers utiles (scratchpad `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/`) :
- essais : `essais-mc6-N.test.ts.txt` ;
- mutations : `mut-lev6-n.py`, `mut-lev6-n.log`, `mut-lev6-n.json`, `mut-lev6-n-essais.log`, `mut-lev6-n-essais-sel.json` ;
- tests ciblés : `lev6-n-cible.log`, `lev6-n-essais.log`, `lev6-n-nonreg.log` ;
- contrôles : `lev6-n-typecheck.log`, `lev6-n-bound.log`, `lev6-n-overlaps.log` ;
- construction et e2e : `lev6-n-build.log`, `lev6-n-e2e.log`, `lev6-n-build-nr4-nr21.log`, `lev6-n-e2e-nr4-nr21.log`.

## Suites données par la coordination (2026-09-30)

- **Intégration** : relance 3 de la mission 3 de N (`cd85274`) fusionnée sur `claude/cool-curie-c6snmd` par le commit
  qui publie cette vérification, avec K, M, L et G ; `npm run verify` sur l’assemblage des cinq branches (migration `sync.0004_origin_at` figée) : vitest 1 869 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 74 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0 (un premier passage, lancé pendant les relectures, avait échoué sur 4 délais de préparation de tests hors des chantiers, sans échec d’assertion ; les 4 fichiers passent seuls, 50 sur 50). Contrat `ExtensionRunRecord.appliedWrites` (ajout)
  consigné au journal de `docs/CONTRACTS.md` (LN5-4). L'option B de la recette Windows peut être rétablie dans
  `docs/VERIFICATION_WINDOWS.md` (« aucun repli » dans les raisons Windows et macOS, vérifié par plateforme simulée ; non
  rejoué sous Windows).
- **Décision R-36** : juste côté données pour les exécutions manuelles, planifiées et de panneau ; **EC-53 reste ouvert**
  jusqu'à LN5-1.
- **Relance suivante** : **LN5-1** (réserve : compte rendu complet, objets et lien vers l'historique, dans la ligne de
  l'activité pour toute exécution qui a appliqué des écritures, planifiée comprise ; e2e et test d'intégration),
  LN5-2 (essais E2, E4, E5, E8 repris ; rendu de `CodePanel` et `PanelFrame` avec `NavigationContext`), LN5-3
  (facultatif). LN5-5 : gardé en mémoire (mode équipe, gros espaces).
