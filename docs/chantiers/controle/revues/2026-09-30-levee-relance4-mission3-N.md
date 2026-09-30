# Vérification ciblée de levée : relance 4 de la mission 3 du chantier N (LN5-1 à LN5-3, contrat `ExtensionAppliedWrites.items[].kinds`)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30.** Vérification faite de 14:10Z à 14:37Z. Rien n'a été écrit dans le dépôt principal : aucun commit, aucun push, aucun checkout, aucun fichier modifié. Tout s'est fait dans le worktree jetable `lev7-N` : base `d8ea387`, plus une fusion à blanc de N.
- Le worktree `lev7-N` d'une tentative interrompue (tête `b84ea91`) a d'abord été retiré.
- Le worktree de cette vérification a été retiré à la fin (`git worktree remove --force`, puis `git worktree prune`).
- `git status` du dépôt principal : vide à la fin.
- Les worktrees `lev7-ADR`, `lev7-K`, `lev7-LG`, `lev7-M`, `wt-ec25` et `wt-mc7` n'ont pas été touchés.

**Têtes vérifiées**

| Moment | Branche N (`origin/claude/chantier-n-extensions-code`) | Assemblage (`origin/claude/cool-curie-c6snmd`) |
|---|---|---|
| Début (14:10Z) | `e1a6b21`. Deux commits non intégrés sur la base commune `561a63e` :<br>• `d6a1e33` (2026-09-30 10:42:49Z) : accusé de réception LIV-20260930-1040-N et fusion de `561a63e` ;<br>• `e1a6b21` (2026-09-30 10:54:29Z) : relance 4 | `d8ea387` (2026-09-30 14:03:29Z) |
| Fin (14:36Z, après `git fetch`) | `e1a6b21`, inchangée | `d8ea387`, inchangée |

- `561a63e..d8ea387` touche 12 fichiers, aucun sous `src/` ni sous `tests/`.
- Fusion à blanc `d8ea387` + N : automatique (`9fdbd50`), **9 fichiers, +358 / −13**.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git worktree remove --force $SP/lev7-N` (reste de la tentative interrompue, `b84ea91`), puis `git worktree prune` | dépôt principal | retiré |
| `git worktree add --detach $SP/lev7-N d8ea387` ; `ln -s …/wt-ec25/node_modules` ; `git merge --no-edit origin/claude/chantier-n-extensions-code` | `lev7-N` | fusion automatique, 9 fichiers |
| `git diff --stat d8ea387 HEAD`, comparé aux « Fichiers attribués » de la fiche de N (l. 130-139) | `lev7-N` | [V] 9 fichiers, **tous attribués à N** : `service.ts`, `src/core/contracts/api/extensions.ts`, `AppliedWrites.tsx`, `CodePanel.tsx`, `extensions-writes.test.ts`, `unit/extensions-panel.test.ts`, `e2e/extensions-applied.spec.ts`, `tests/fixtures/extensions/ui-harness/entry.jsx` (nouveau), la fiche.<br>Aucune migration, aucune dépendance (`esbuild` ^0.28.2 figure déjà dans `package.json`). Ni `main.ts`, ni `src/preload/**`, ni `broker.ts` |
| `npx vitest run tests/unit/extension*.test.ts tests/integration/extension*.test.ts` | `lev7-N` | **13 fichiers, 226 tests réussis** (`lev7-n-cible.log`). La revue précédente en comptait 222 |
| `npx vitest list` | `lev7-N` | `extensions-writes` : 27 (base 24) ; `unit/extensions-panel` : 7 (base 6) |
| `npm run typecheck` | `lev7-N` | sortie 0 (node et web) |
| `npm run lint:boundaries` | `lev7-N` | « Frontières d’architecture : conformes. » |
| `node scripts/controle/check-overlaps.mjs --chantier N` | `lev7-N` | **« aucun chevauchement trouvé »** (`lev7-n-overlaps.log`) |
| `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/extensions-applied.spec.ts` | `lev7-N` | build : sortie 0 ; **3 e2e réussis** (activité ; harnais « qui a appliqué » ; harnais « sans application »), 17,5 s (`lev7-n-e2e.log`). Aucun dossier `pos-ui-harness-*` restant dans `/tmp` |
| Essais du relecteur `tests/integration/zz-lev7-n.test.ts` (F1 à F6) | `lev7-N` | **6 réussis** (`lev7-n-essais.log`). Mesure F5 : `lev7-n-essais-f5.log`. Copie : `$SP/essais-mc7-N.test.ts.txt` |
| Essai e2e du relecteur `tests/e2e/zz-lev7-n.spec.ts` (E-PL, E-VOL), par `run-e2e.mjs` | `lev7-N` | **2 réussis** (`lev7-n-e2e-essai.log`, `lev7-n-e2e-essai.json`). Copie : `$SP/essais-mc7-N.spec.ts.txt` |
| `python3 $SP/mut-lev7-n.py` : 15 mutations contre les 8 fichiers vitest de N | `lev7-N` | **14 détectées sur 15** ; `git status` propre après chacune (`mut-lev7-n.log`, `mut-lev7-n.json`) |
| `python3 $SP/mut-lev7-n.py --essais LS2` | `lev7-N` | LS2 **détectée** par l'essai F2 (`mut-lev7-n-essais.log`) |
| `python3 $SP/mut-lev7-n-e2e.py` : 7 mutations d'interface ; pour chacune : reconstruction, e2e de N, puis E-PL si la mutation survit | `lev7-N` | **5 détectées sur 7 par l'e2e de N** ; LC2 et LC3 survivent, puis sont **détectées par E-PL**. Build : sortie 0 à chaque fois. `git status` propre après chacune (`mut-lev7-n-e2e.log`, `mut-lev7-n-e2e.json`, `mut-lev7-n-e2e-*-{build,n,essai}.log`) |
| `git grep -n "ExtensionAppliedWrite\|appliedWrites\|ExtensionRunRecord"` sur `src`, `tests` et `scripts` ; `git grep` sur toutes les branches distantes ; `git diff --stat <base commune> origin/claude/chantier-{g,k,l,m}…` sur les 7 fichiers qui lisent le contrat | assemblage + N ; dépôt | voir LN6-1 |
| `id tester` | poste | « no such user » |
| Journal `$SP/mc7-verify.log` (`npm run verify` de la coordination) | lecture | Assemblage `mc-essai-7` = `c08f9af` (worktree `wt-mc7`) : `d8ea387` plus les cinq branches ; N y entre à `e1a6b21` (second parent de `07f46b6`).<br>`typecheck`, `lint:boundaries` et `lint:overlaps --statique` (« aucun chevauchement trouvé ») passent.<br>Vitest : **1 886 réussis, 7 ignorés** (157 fichiers : 156 réussis, 1 ignoré).<br>E2e : **76 réussis, 1 ignoré** (`extensions-host.spec.ts:286`, bac à sable non root). Les 3 essais de `extensions-applied.spec.ts` y réussissent (n° 17 à 19).<br>Ligne finale **`exit=0`** (fichier écrit à 14:12:20Z) |

**Essais du relecteur, résultats [V]**

- **F1 (LN5-3)** : un objet est créé, puis modifié, puis change d'état dans la même exécution. Les trois écritures sont `accepted` et le compte rendu vaut `{count: 3, items: [{kind: 'create', kinds: ['create','update','transition']}]}`.
- **F2** : la suite modification, changement d'état, modification donne `count: 3`, `kinds: ['update','transition']` (sans doublon) et `kind: 'update'`.
- **F3** : deux objets dans deux projets donnent un genre par objet, dans l'ordre des écritures. `extensions.activity` rend exactement le même compte rendu que `extensions.run`. L'invariant `kind === kinds[0]` est tenu, sans doublon.
- **F4 (LN5-1, côté données)** : exécution planifiée avec `network.hosts` accordé, par `runScheduledTick`. L'activité donne `trigger: 'schedule'`, `kinds: ['update','transition']` et `networkOrigins: ['https://api.exemple.org']`.
- **F5 (coût, LN5-5)** : une exécution qui applique 600 créations s'arrête à la limite d'appels (`stopped`) avec `count = 500` et **`items.length = 500`**.
  - Avec 5 exécutions de ce type, `extensions.activity` répond en 20 ms, pour une réponse de 632 832 octets en JSON.
- **F6 (rendu serveur)** : sans `kinds` (ancienne forme) ou avec `kinds: []`, l'affichage se replie sur `kind`. Trois genres s'affichent « (créé, modifié, état changé) ».
  - Avec `when` : « par l’exécution du 30/09/2026 09:00 ». Sans `when` : « par cette exécution ».
- **E-PL (e2e, application assemblée)** : l'espace est préparé par le backend réel avec le double de l'hôte. Une exécution **planifiée** (`runScheduledTick`) y applique une modification puis un changement d'état. Dans l'application :
  - la ligne de l'activité montre « (planifiée) » et le bandeau « 2 écritures appliquées sans confirmation par l’exécution du … » ;
  - le bandeau affiche l'objet « Action modifiée par planification (modifié, état changé) » et le rappel avec l'origine ;
  - « Voir l’historique du projet » ouvre le projet, **onglet « Historique » sélectionné** (`aria-selected="true"`).
- **E-VOL (e2e, mesure)** : trois exécutions de 500 créations appliquées chacune.
  - Le tableau de l'activité compte **1 500 lignes de liste** (une lecture `items.get` par objet et par ligne d'activité).
  - Bandeaux affichés en 634 ms ; tous les titres lus (plus aucun « … ») en 1 884 ms.

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LN5-1 (réserve) | **levé** | [V] `CodePanel.tsx:458` : `<AppliedWritesNotice applied={r.appliedWrites} when={formatDateTime(r.startedAt)} />` dans la cellule « Détail » de **chaque** ligne de l'activité, sans condition sur `trigger`. Le compte rendu y est complet : nombre, objets avec référence et titre lus sous le compte, genres, rappel avec les origines, « Voir l’historique du projet » par projet, date.<br>• E2e `extensions-applied.spec.ts` étendu, réussi : objet, « (modifié) », rappel avec l'origine, lien vers le projet ; rien pour l'exécution sans application.<br>• Test d'intégration d'une exécution planifiée (`E2 (LN5-2)`), réussi : compte rendu complet et événement « Exécution planifiée … 2 écriture(s) appliquée(s) sans confirmation ».<br>• Écran d'une exécution **planifiée** dans l'application assemblée : vérifié par E-PL, réussi.<br>• Reste mineur : aucun test de N ne couvre ce cas d'écran (LN6-2). |
| LN5-2 (mineur) | **levé** | [V] E2, E4, E5 repris dans `extensions-writes.test.ts` et E8 dans `unit/extensions-panel.test.ts` (tous réussis). Les survivantes de la revue précédente sont maintenant **détectées par les tests vitest de N** : NR7, NR7a et NR7b (E4) ; NR9 (E5) ; NR16 (E2) ; NR14 et NR15 (E8).<br>Harnais d'interface (`tests/fixtures/extensions/ui-harness/entry.jsx`, construit par esbuild, rendu dans une fenêtre Electron) :<br>• `CodePanel` et `PanelFrame` réels ;<br>• le client réel `call` passe par un pont `window.projectOs` simulé ;<br>• `NavigationContext` est le vrai contexte, avec un `navigate` qui enregistre les routes.<br>Bandeau présent après « Exécuter » et après « Afficher » quand l'exécution a appliqué, absent sinon ; routes vérifiées : `{project, p1, tab: 'history'}` et `{project, p1, itemId: 'a2'}`. **NR2 et NR3 sont désormais détectées** (harnais, rejouées ici). |
| LN5-3 (information, facultatif) | **levé** | [V] `service.ts:1806-1813` : genres réunis par objet, dans l'ordre, sans doublon ; `kind` reste le premier. Affichage « (modifié, état changé) » (`AppliedWrites.tsx:41`). E5 de N, F1 et F2 du relecteur ; mutations LS1 à LS5 et LU1 détectées (LS2 par F2). |
| LN5-4 (information) | **levé** (coordination) | [V] Ligne « Additif (champ de sortie) » pour `ExtensionRunRecord.appliedWrites` au journal de `docs/CONTRACTS.md` (l. 337). Le nouvel ajout `kinds` est traité en LN6-1. |
| LN5-5 (information) | inchangé | Le calcul se fait toujours à chaque lecture de l'activité ; N l'écrit en limite (« recalculé à chaque lecture de l'activité (une requête par exécution, LN5-5) »). Mesure complémentaire : F5 et E-VOL, voir LN6-3. |
| LN5-6 (information) | **levé** | [V] Le verify de l'intégration précédente est sorti à 0 (suites de la revue précédente). Le verify `mc-essai-7`, qui contient N à `e1a6b21`, est sorti à 0 (`exit=0`). |
| R-36 / EC-53 | données et écran complets | [V] Pour les trois déclencheurs (manuel, panneau, planifié) :<br>• données justes (E2, E4, E5, F1 à F4) ;<br>• écran complet après « Exécuter », au panneau (harnais) et dans l'activité, planifiée comprise (e2e de N, E-PL) ;<br>• rien n'est bloqué.<br>La fermeture d'EC-53 revient à la coordination, à l'intégration. |
| D-08 | respecté | [V] `broker.ts` n'est pas touché. Le diff de `service.ts` se limite à `appliedWrites()` (l. 1805-1813) : aucune modification de la logique `relaysAiOutput`. |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LN6-1 | information | **Contrat partagé : ajout strict, cohérent avec tous ses lecteurs, documenté en partie.** Détail dans le paragraphe « Point particulier » ci-dessous. | Coordination : ligne au journal de `docs/CONTRACTS.md` : « `ExtensionAppliedWrites.items[].kinds` (`ExtensionAppliedWriteKind[]` : genres appliqués à l'objet, dans l'ordre, sans doublon ; `kind` = premier genre, inchangé) ; type `ExtensionAppliedWriteKind` exporté — Additif (champ de sortie ; calculé à la lecture, aucune migration) ». N : nommer le type exporté dans la fiche. |
| LN6-2 | mineur | **Écran d'une exécution planifiée : non couvert par les tests de N.** Dans l'e2e de N, l'exécution qui a appliqué est lancée à la main (`extensions.run`). Deux mutations **survivent à tous les tests de N** (vitest et e2e) [V] :<br>• LC2 : bandeau retiré de l'activité pour `trigger === 'schedule'` ;<br>• LC3 : date de l'exécution retirée du bandeau de l'activité.<br>L'essai E-PL du relecteur (planifiée, application assemblée) les détecte toutes les deux. Le code est juste aujourd'hui (aucune condition sur `trigger`, `CodePanel.tsx:458`) : c'est la garde qui manque. | Dans `extensions-applied.spec.ts`, préparer aussi une exécution planifiée (`runScheduledTick` sur le backend de préparation, comme E-PL). Vérifier « (planifiée) », « par l’exécution du », l'objet, et que le lien sélectionne l'onglet « Historique » (`aria-selected`). |
| LN6-3 | mineur | **Liste des objets non bornée dans chaque ligne de l'activité.** LN5-1 rend le compte rendu complet dans chaque ligne (20 exécutions au plus, `CodePanel.tsx:270`). Chaque objet listé lance un `items.get` (`AppliedWrites.tsx:61`). Une exécution peut appliquer jusqu'à 500 écritures, donc lister 500 objets (F5 [V]).<br>• E-VOL [V] : 3 exécutions × 500 donnent 1 500 lignes dans le tableau et 1 500 lectures, chargées en 1,9 s ici.<br>• Extrapolation [H] : jusqu'à 10 000 lignes et lectures pour 20 exécutions de ce type.<br>• Dans la même cellule, le journal des appels est borné à 20 (`.slice(0, 20)`).<br>Rien de faux ni de dangereux : c'est la lisibilité et le coût à l'ouverture qui en souffrent. | Borner l'affichage à une vingtaine d'objets par bandeau, avec « et N autres (voir l’historique du projet) », comme le journal des appels. Le nombre `count` reste entier. Facultatif : bandeaux de l'activité repliables (`<details>`). |
| LN6-4 | information | **Une région vivante par ligne d'historique.** Le bandeau porte `role="status"` (`AppliedWrites.tsx:31`), c'est-à-dire une région vivante « polite ». Il est désormais rendu dans chaque ligne de l'activité. Les titres des objets s'y remplacent de façon asynchrone (« … » puis le titre). [H] Un lecteur d'écran peut annoncer ces mises à jour à l'ouverture de l'activité (non essayé avec un lecteur d'écran). | Dans l'activité, utiliser un conteneur non vivant (`role="group"` ou `<section aria-label=…>`) et garder `role="status"` pour le bandeau qui suit « Exécuter » ou une action de panneau. Adapter les sélecteurs des e2e. |
| LN6-5 | mineur | **Commentaire d'e2e périmé et harnais hors typage.**<br>• L'en-tête de `tests/e2e/extensions-applied.spec.ts` (l. 8-9) dit encore que le bandeau affiché après « Exécuter » est vérifié par le rendu React de `tests/unit/extensions-panel.test.ts`. Il l'est désormais par le harnais du même fichier.<br>• `entry.jsx` n'est pas typé (limite écrite par N) : ses données simulées (`ExtensionRunRecord`, `ExtensionPanelView`, réponses du pont) ne seront pas signalées par `tsc` si le contrat change. | Mettre l'en-tête à jour. Facultatif : `// @ts-check` avec des annotations JSDoc importées du contrat, ou une configuration de typage DOM pour le harnais. |

**Point particulier : le contrat `src/core/contracts/api/extensions.ts` (LN6-1) [V]**

- **Changement exact** (diff `d8ea387..e1a6b21`, l. 252-265) :
  - nouveau type exporté `ExtensionAppliedWriteKind = 'create' | 'update' | 'transition'`, identique à l'union qui était écrite en ligne auparavant ;
  - `items[].kind` est gardé, avec le même type, et documenté « Première écriture appliquée à l'objet ». C'est le comportement d'avant : l'ancien code ne gardait que la première entrée (`if (!items.has(…)) items.set(…)`). La mutation LS3 (`kind` = dernier genre) est détectée ;
  - `items[].kinds: ExtensionAppliedWriteKind[]` est ajouté : champ **obligatoire** dans la réponse, commentaire « (LN5-3 ; ajout) ».
- **Strictement additif pour les lecteurs.**
  - Aucun champ n'est retiré, renommé ou retypé ; aucun schéma zod de requête n'est touché ; aucun schéma de réponse n'existe (`ExtensionsResults` est un type seul).
  - `kinds` est calculé à la lecture (`service.ts:1794-1815`) et n'est pas enregistré : aucune migration, et les exécutions anciennes reçoivent aussi `kinds`.
  - L'événement `extensions.run_completed` garde `appliedWrites` sous forme de nombre, sans changement.
  - Réserve de forme seulement : `kinds` étant obligatoire, tout futur **producteur** TypeScript devra le fournir. Le seul producteur est `ExtensionService.appliedWrites()`.
- **Cohérent avec tous les lecteurs** (`git grep` sur l'assemblage fusionné) :
  - `AppliedWrites.tsx`, qui lit `kinds` avec un repli sur `kind` pour une donnée d'ancienne forme (F6) ;
  - `CodePanel.tsx`, qui lit `count` et `networkOrigins` pour la marque, et passe l'objet au bandeau ;
  - `ExtensionPanels.tsx`, qui transmet l'objet ;
  - les tests : `extensions-writes` avec `toEqual` complets mis à jour, `unit/extensions-panel` en ancienne forme non typée, e2e en `toMatchObject`, et le harnais.
  - Le filtre d'accès (`access.filterApiResult`) ne traite pas `extensions.*`.
  - Les quatre autres branches ne modifient aucun des 7 fichiers qui lisent le contrat depuis leur base commune avec l'assemblage : G (`b17f472`, base `1675b8b`), K (`4d05a1a`, base `c35d348`), L (`05c914c`, base `561a63e`), M (`538d1c2`, base `1675b8b`). Fusion sans conflit ni lecteur tiers.
- **Documentation.**
  - Présente : commentaire du contrat, ADR-N9 de la fiche (« genres réunis par objet (`kinds`, ajout au contrat ; « modifié, état changé », LN5-3) ») et compte rendu de la relance 4.
  - Absente : le type exporté `ExtensionAppliedWriteKind` n'est pas nommé dans la fiche, et aucune ligne « compatibilité » explicite n'y figure (`CONTRACTS.md` §7, point 1).
  - Le contrat est bien un fichier attribué à N. La ligne du journal revient à la coordination.

## Mutations

Chaque mutation est un remplacement unique, suivi des tests puis de la restauration ; `git status` est propre après chacune.
- Colonne « Tests de N » : 8 fichiers vitest de N (`extensions-writes`, `-panel` ×2, `-schedule`, `-x3`, `-prelude`, `-code` ×2). Pour LC1 à LC3, LU3, NR2, NR3 et NR4 : reconstruction, puis e2e `extensions-applied.spec.ts`.
- Colonne « Essais » : `zz-lev7-n.test.ts`, ou l'e2e E-PL, lancés seulement sur les survivantes.

| Mutation | Fichier | Tests de N | Essais du relecteur |
|---|---|---|---|
| NR1 : compte rendu retiré (backend) [témoin] | `service.ts` | détectée | — |
| NR7 : rappel réseau pour tout accord (rejouée) | `service.ts` | **détectée** (E4 de N) | — |
| NR7a : rappel pour un accord donné après l'exécution (rejouée) | `service.ts` | **détectée** (E4 de N) | — |
| NR7b : rappel pour un accord retiré avant l'exécution (rejouée) | `service.ts` | **détectée** (E4 de N) | — |
| NR9 : nombre = nombre d'objets (rejouée) | `service.ts` | **détectée** (E5 de N) | — |
| NR16 : exécutions planifiées exclues (rejouée) | `service.ts` | **détectée** (E2 de N) | — |
| NR14 : nombre affiché = nombre d'objets (rejouée) | `AppliedWrites.tsx` | **détectée** (E8 de N) | — |
| NR15 : lien vers l'historique retiré (rejouée) | `AppliedWrites.tsx` | **détectée** (E8 de N) | — |
| LS1 : genres non réunis (seul le premier) | `service.ts` | détectée (E5) | — |
| LS2 : genres en double | `service.ts` | **survit** | détectée (F2) |
| LS3 : `kind` = dernier genre (contrat) | `service.ts` | détectée (E5) | — |
| LS4 : `kinds` vide | `service.ts` | détectée (3 essais) | — |
| LS5 : ordre des genres inversé | `service.ts` | détectée (E5) | — |
| LU1 : `kinds` ignoré à l'affichage | `AppliedWrites.tsx` | détectée (E8) | — |
| LU2 : date ignorée à l'affichage | `AppliedWrites.tsx` | détectée (E8) | — |
| LC1 : compte rendu retiré de la ligne de l'activité (LN5-1) | `CodePanel.tsx` | **détectée par l'e2e** `extensions-applied.spec.ts:22` | — |
| LC2 : compte rendu de l'activité sauf pour les exécutions planifiées | `CodePanel.tsx` | **survit** (e2e : 3 réussis) | détectée (E-PL) |
| LC3 : date absente du compte rendu de l'activité | `CodePanel.tsx` | **survit** (e2e : 3 réussis) | détectée (E-PL) |
| LU3 : lien vers l'onglet par défaut au lieu de « Historique » | `AppliedWrites.tsx` | **détectée par l'e2e** (harnais, `:131`) ; l'essai de l'application (`:22`) réussit | — |
| NR2 : bandeau après « Exécuter » retiré (rejouée) | `CodePanel.tsx` | **détectée par l'e2e** (harnais) | — |
| NR3 : bandeau du panneau retiré (rejouée) | `ExtensionPanels.tsx` | **détectée par l'e2e** (harnais) | — |
| NR4 : marque de l'activité retirée (rejouée) | `CodePanel.tsx` | **détectée par l'e2e** `:22` | — |

**Total : 19 détectées sur 22 par les tests de N (14 en vitest, 5 par l'e2e). Avec les essais du relecteur : 22 sur 22.**
- Survivantes : LS2 (doublon de genres, sans effet visible hors d'un triple enchaînement) ; LC2 et LC3 (cas planifié à l'écran, LN6-2).
- Les neuf survivantes de la revue précédente (NR2, NR3, NR7, NR7a, NR7b, NR9, NR14, NR15, NR16) sont **toutes détectées par N**.

## Vérité du compte rendu

**Conforme [V]**
- **Fichiers annoncés** : exactement les 9 fichiers du diff. Aucune dépendance ni migration, ni `main.ts`, ni `src/preload/**`, ni fichier d'un autre responsable.
- **Décomptes par fichier** : `extensions-writes` « 27, +3 » (24 → 27) ; `unit/extensions-panel` « +1 » (6 → 7) ; e2e `extensions-applied` « 3, +2 et 1 étendu ».
- **Décompte global** : « 1873 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; 76 e2e réussis, 1 ignoré ». C'est conforme **par calcul** : le verify d'intégration de `561a63e` donnait 1 869 et 74 ; N ajoute +4 vitest, +2 e2e et aucun fichier vitest. Non rejoué ici (consigne). L'assemblage `mc-essai-7` des cinq branches donne 1 886 et 76, sortie 0.
- **Contenu** :
  - LN5-1 : bandeau complet dans la ligne de l'activité, rien pour l'exécution sans application, lien vers le projet où figure la modification. Vrai (e2e rejoué).
  - LN5-2 : E2, E4, E5, E8, harnais, « 2 bandeaux … « 3 écritures », « (modifié, état changé) », rappel, un lien par projet ; navigation vers l'historique et l'objet ; aucun bandeau sans application ». Vrai (lecture de `entry.jsx` et de l'e2e, rejoués).
  - « Retirer l'un ou l'autre bandeau (NR2, NR3) fait échouer l'essai » : vrai (rejoué).
  - LN5-3 : vrai.
- **Horodatages** :
  - « 10:42Z LIV-20260930-1040-N reçu » : le déclencheur a été tiré à 10:41:49Z et `d6a1e33` date de 10:42:49Z.
  - « 10:54Z relance 4 faite » : `e1a6b21` date de 10:54:29Z.
  - Ils concordent.
- **Limites écrites** : harnais en JSX hors du typage Node, construit par esbuild à chaque essai ; compte rendu recalculé à chaque lecture. Ces limites sont exactes.
- **`check-overlaps`** : « 0 bloquant » ; le relecteur obtient « aucun chevauchement trouvé ».

**Inexact ou incomplet**
- ADR-N9 : « dans la ligne de l'activité de toute exécution qui a appliqué, planifiée comprise ». C'est vrai du code, et vérifié ici (E-PL). Mais le compte rendu ne dit pas que sa propre vérification de l'écran porte sur une exécution lancée à la main : le cas planifié à l'écran n'est couvert par aucun test de N (LC2 et LC3 survivent, LN6-2).
- « “Voir l'historique du projet” ouvre le projet où figure la modification » : c'est exact, mais l'e2e de l'application ne vérifie pas que l'onglet ouvert est « Historique ». Seul le harnais le vérifie, par la route (LU3).
- Le type exporté `ExtensionAppliedWriteKind` n'est pas mentionné dans la fiche (LN6-1).
- L'en-tête de l'e2e `extensions-applied.spec.ts` est périmé (LN6-5).
- **Non vérifiable ici** : « `POS_E2E_SANDBOX_USER=tester … extensions-host.spec.ts` : 2 réussis », car `id tester` donne « no such user » sur ce poste. Même remarque que les revues précédentes.
- **Non vérifiable ici** : « Aucun dossier `/tmp/pos-host-*` ni `/tmp/pos-ui-harness-*` restant », qui concerne le poste de N. Ici, aucun `pos-ui-harness-*` ne restait après les passages du relecteur ; le harnais écrit dans le dossier temporaire du passage, retiré par `run-e2e.mjs`.

## Verdict : levée

**Levée.** Les points demandés sont tenus :
- **LN5-1** (réserve) : le compte rendu complet est rendu dans la ligne de l'activité de toute exécution qui a appliqué, planifiée comprise. L'e2e de N a été étendu, un test d'intégration couvre l'exécution planifiée, et l'essai E-PL vérifie le cas planifié dans l'application assemblée.
- **LN5-2** : E2, E4, E5 et E8 sont repris, et le harnais rend `CodePanel` et `PanelFrame`. Les 9 survivantes de la revue précédente sont détectées par N.
- **LN5-3** : les genres sont réunis par objet.

D-08 est intact. Le contrat ne change que par ajout et reste cohérent avec tous ses lecteurs. Le verify de l'assemblage `mc-essai-7` est sorti à 0.

Suites mineures pour une relance ultérieure, sans bloquer l'intégration :
- **LN6-2** : garde e2e du cas planifié à l'écran ;
- **LN6-3** : liste des objets bornée dans l'activité ;
- **LN6-5** : en-tête d'e2e et typage du harnais.

Informations : LN6-1 (ligne du journal des contrats, à la coordination) et LN6-4.

Fichiers utiles (scratchpad `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/`) :
- essais : `essais-mc7-N.test.ts.txt`, `essais-mc7-N.spec.ts.txt` ;
- mutations : `mut-lev7-n.py`, `mut-lev7-n.log`, `mut-lev7-n.json`, `mut-lev7-n-essais.log`, `mut-lev7-n-essais-sel.json`, `mut-lev7-n-e2e.py`, `mut-lev7-n-e2e.log`, `mut-lev7-n-e2e.json`, `mut-lev7-n-e2e-*.log` ;
- tests ciblés : `lev7-n-cible.log`, `lev7-n-essais.log`, `lev7-n-essais-f5.log` ;
- contrôles : `lev7-n-typecheck.log`, `lev7-n-bound.log`, `lev7-n-overlaps.log` ;
- construction et e2e : `lev7-n-build.log`, `lev7-n-e2e.log`, `lev7-n-e2e-essai.log`, `lev7-n-e2e-essai.json`.

## Suites données par la coordination (2026-09-30)

- **Intégration** : relance 4 de la mission 3 de N (`e1a6b21`) fusionnée sur `claude/cool-curie-c6snmd` par le commit
  qui publie cette vérification, avec L, G et K ; `npm run verify` sur l’assemblage (N, L, G, K, règle d’automatisation `36cdf33`) : vitest 1 886 tests réussis, 7 ignorés (156 fichiers, 1 ignoré) ; e2e 76 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0. Contrat : `ExtensionAppliedWriteKind` et
  `ExtensionAppliedWrites.items[].kinds` consignés au journal de `docs/CONTRACTS.md` (additif, champ de sortie calculé
  à la lecture ; LN6-1).
- **Décision R-36 et EC-53** : compte rendu complet des écritures appliquées sans confirmation pour les exécutions
  manuelles, de panneau et planifiées, à l'écran et dans l'activité : **EC-53 fermé** par cette intégration (une règle
  plus stricte reste possible sur décision du propriétaire).
- **Mission 3 de N** : réserves toutes levées. **Suites** (relance suivante, sans bloquer) : LN6-2 (garde e2e du cas
  planifié à l'écran), LN6-3 (liste des objets bornée dans l'activité), LN6-4 (région non vivante dans l'activité),
  LN6-5 (en-tête de l'e2e, typage du harnais) ; puis mission 4 (moment A de la vague 7, §4).
