# Vérification ciblée de levée : relance 1 de la mission 3 du chantier N

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** (lecture seule, worktree retiré)

Aucun commit, push, checkout ou écriture n'a été fait dans le dépôt principal. À la fin, `git status` y est vide et la tête vaut `c3fd00d`. Effets sur `.git` :
- un `git fetch origin` au début ;
- deux worktrees jetables, `lev-N` (fusion à blanc) et `lev-N-base` (`c3fd00d`, pour comparer les décomptes), retirés ensuite (`git worktree remove --force` puis `git worktree prune`) ;
- les worktrees `lev-G`, `lev-K`, `lev-L`, `rev-kit`, `wt-ec25` et `wt-mc3` appartiennent à d'autres travaux. Ils sont intacts.

**Incident, sans effet sur le dépôt :** `npx vitest list --json <fichiers>` a pris le premier chemin comme fichier de sortie. Il a écrasé `tests/integration/extensions-code.test.ts` dans le worktree jetable `lev-N`. Le fichier a été restauré par `git restore` dans ce worktree avant tout essai. Tous les résultats ci-dessous sont postérieurs à la restauration.

**Têtes vérifiées**

| Moment | Branche N (`origin/claude/chantier-n-extensions-code`) | Coordination (`origin/claude/cool-curie-c6snmd`) |
|---|---|---|
| Début (vers 15:00Z) | `9af5d95`. Depuis la base `d1f6784` : 14 commits dont 2 fusions. Relance : `f03beb2` (accusé de réception) et `9af5d95` (13:15:52Z) | `c3fd00d` |
| Fin (15:32Z) | `9af5d95`, inchangée | `c3fd00d`, inchangée |

**Fusion à blanc**
- `c3fd00d` + `origin/claude/chantier-n-extensions-code` : fusion automatique sans conflit. Commit local `5c45952` (parents `c3fd00d` et `9af5d95`), jamais poussé.
- `git diff c3fd00d...9af5d95` : 28 fichiers, +3 109 / −80.
- La relance `9af5d95` seule : 13 fichiers, +527 / −71.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git diff --stat c3fd00d...origin/claude/chantier-n-extensions-code`, filtré sur la section « Fichiers attribués » de la fiche de N | dépôt (lecture) | [V] 28 fichiers, **tous dans l'attribution de N**. Ni `main.ts`, ni `src/preload/**`, ni fichier du noyau ou de K. Seul contrat modifié : `src/core/contracts/api/extensions.ts`, qui appartient à N (ajout `relaysAiOutput?: true`) |
| `npx vitest run` sur les 7 fichiers de N (`extensions-writes`, `extensions-panel` en intégration et en unitaire, `extensions-schedule`, `extensions-x3`, `extensions-prelude`, `extensions-code`) | `lev-N` | 7 fichiers, **101 tests réussis** : 15, 12, 5, 11, 9, 12, 37 |
| `npx vitest run` sur 17 fichiers : extensions en unitaire et en intégration, `extension-active-content`, `extensions-formats`, `extensions-x3-securite`, `proposals-kinds`, `sensitive-operations`, `migrations-frozen`, `unit-web/module-panels` | `lev-N` | 17 fichiers, **263 réussis, 1 ignoré** (non-régression) |
| `npm run typecheck` | `lev-N` | sortie 0 (node et web) |
| `npm run lint:boundaries` | `lev-N` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --chantier N` | `lev-N` | Mode complet, assemblage `c3fd00d`. 0 bloquant nouveau, 0 bloquant connu, 0 à examiner, 0 information. **« aucun chevauchement trouvé »** |
| Essais du relecteur `tests/integration/zz-lev-n.test.ts` (L1 à L6, dont L3d, L3e et L4c) | `lev-N` | **18 réussis** (essais d'observation ; constats ci-dessous). Copie avec l'e2e dans `$SP/essais-lev-N.test.ts.txt` |
| `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/zz-lev-n.spec.ts tests/e2e/extensions-panel.spec.ts` | `lev-N`, en root | build : sortie 0. **2 e2e réussis** : EC-53 dans l'application assemblée (voir ci-dessous) et panneau d'accueil |
| `python3 $SP/mut-lev-n.py` : LM1 à LM24, avec MN1 et MN2 rejouées, contre les 7 fichiers de N | `lev-N` | **19 détectées sur 26**. `git status` propre après chacune (seuls les essais non suivis apparaissent). Journaux : `mut-lev-n.log`, `mut-lev-n.json`, `mut-lev-n-sel.json` |
| `python3 $SP/mut-lev-n.py --essais …` sur les survivantes, et LM22 contre l'e2e du relecteur (rebuild) | `lev-N` | 6 des 7 survivantes détectées. LM9 survit : elle est équivalente |
| `vitest list` comparé par fichier (`lev-N-base` / `lev-N`) ; décompte statique des `test(` e2e | `lev-N-base`, `lev-N`, `git show` | +47 tests vitest, tous dans les fichiers de N. E2e : 69 déclarations à `c3fd00d`, 71 à `9af5d95` (voir « Vérité du compte rendu ») |
| `id tester` | poste | « no such user » : le parcours non root de l'hôte isolé n'est pas rejouable ici |
| Journal `$SP/verify-mc3.log` : `npm run verify` de la coordination sur l'assemblage `e4680bc` (`c3fd00d`, relances de L, G, M et K, N à `9af5d95`), terminé vers 15:07Z | lecture | **`exit=0`**. Vitest : 153 fichiers réussis, 1 ignoré ; **1 806 réussis, 7 ignorés**. E2e : **71 réussis, 1 ignoré** (n° 19, hôte non root). Les e2e des extensions (n° 16 à 25), `proposals.spec` et `meetings.spec:17` ont réussi |

**Essais du relecteur, résultats [V]**

**L1 (E3-bis rejoué, module `access` réel, mode équipe).** Bob a `proposals.accept` seulement sur « Projet confidentiel RH » ; l'extension a `data.read`, `data.write` et `data.apply`.
- Modification lue, transition et création : chacune rend exactement `{status:'pending', pendingReason:'refused'}`.
- `items.get` et `items.list` hors droits de Bob, `projects.get` : réponse unique `unavailable`.
- Aucun des mots « Bob », « RH », « confidentiel », « permission », « rôle » ou « compte » n'apparaît dans les réponses.
- Le texte de K (« le compte « Bob » n'a pas la permission « Accepter une proposition »… accordée seulement sur le projet « Projet confidentiel RH » ») figure seulement au journal des appels.
- **L1b** : les refus de K à la lecture et à la création d'une proposition donnent la même réponse qu'un objet absent.

**L2 (erreurs d'`applyByPolicy`).** Quatre cas testés : `Error` ordinaire, `PosError` `NOT_FOUND`, `PosError` `IMMUTABLE`, valeur qui n'est pas une `Error`.
- Réponse `ok` avec `pending` et `refused`.
- Journal : `allowed = true`, message « Accepté, application refusée : <code> : <texte> ».
- Aucun texte secret dans la réponse, objet inchangé.
- Un réessai volontaire crée une deuxième proposition en attente (voir LN3-5).

**L3 (révision de base).**
- L3b : révision lue pendant une exécution précédente, ou révision d'un autre objet : `not_read`.
- L3c : un objet changé par une personne entre la lecture et la proposition donne `unavailable`, sans écrasement. Une révision devinée donne `not_read`. Une révision servie par `items.list` est appliquée.
- L3e : une liste limitée par la portée de lecture ne rend pas les révisions des objets retenus.
- L3a et L3d : voir LN3-1.

**L4 (déclencheur porté par l'appel).**
- L4a : clic et échéance au même instant. L'exécution est `manual`, `files.choose` reste possible, le report est tracé une fois.
- L4b : deux extensions échues au même tick sont chacune `schedule`.
- L4c : une exécution planifiée créée puis en échec (isolation indisponible) est tracée par elle-même, sans report en double.

**L5 (lien vers un objet supprimé).** `ui.render` et `items.get` rendent la même erreur pour un objet supprimé et pour un objet absent. Quand l'objet lié est supprimé après la publication, la lecture donne `description: null`, et `lastIssue` indique « Le panneau affiché n'est plus valable… ».

**L6 (EC-53).** Voir LN3-2.

**E2e `zz-lev-n.spec.ts`** :
- l'inspection affiche l'avertissement « … y compris la réponse d'un assistant (IA) » ;
- la fenêtre « Accorder « data.apply » » affiche le bandeau (`role="note"`), absent pour `data.write` ;
- une extension qui déclare relayer une IA : « Accorder » affiche le refus, et aucun accord n'est créé.

## État des constats de la revue précédente

| N° | Gravité initiale | État | Preuve |
|---|---|---|---|
| M3-N-1 | bloquant | **Levé** [V] | • `pendingReason` n'accepte plus que la liste fermée `confirmation_required`, `not_read` ou `refused` (`EXTENSION_PENDING_REASONS`, typée). Le texte exact va dans `note`, écrit au seul journal.<br>• L1 et L1b (voir plus haut).<br>• Autres chemins cherchés : réponse de `handle` (la réponse unique vaut pour toute `PosError`), chemin « résultat retenu » (texte du courtier seulement), `lastIssue` et journaux. Ces derniers ne sont lisibles que par l'API de la personne (`extensions.activity`, `extensions.panels`), car aucune capacité ne les expose au code.<br>• Mutations LM1, LM2 et LM24 détectées par les tests de N. |
| M3-N-2 | réserve | **Levé** [V] | • Toute erreur est rattrapée (L2 ; test `TRANSITION_BLOCKED` de N ; LM3 détectée).<br>• `proposals.applyByPolicy` du noyau s'exécute dans `s.tx` : un refus annule tout, sans écriture partielle.<br>• Une proposition par appel ; trace exacte. Le code reçoit désormais `ok` et l'identifiant : il n'a plus de raison de réessayer. |
| M3-N-3 | réserve | **Levé pour l'écrasement** [V] ; **fuite non levée** (LN3-1) | • Application par politique seulement si `objet:baseRev` a été servi dans cette exécution (`items.get`, `items.list`), après la trace.<br>• La révision produite par sa propre application n'est pas tenue pour servie : test de N, LM5 détectée.<br>• Commentaire de `sensitive.ts` et ADR-N9 corrigés, limite écrite.<br>• En revanche, le nombre de révisions se lit toujours dans les réponses de `proposals.create`, sans `data.read` (L3a). |
| M3-N-4 | mineur | **Levé** [V] | E11 et E7 repris dans les tests de N : MN1 et MN2 sont maintenant détectées. Titre du test corrigé. |
| M3-N-5 | mineur | **Levé** [V] | • `AsyncLocalStorage` autour de l'appel de `scheduleTick`. Le répartiteur n'a pas de file d'attente (`dispatcher.invoke` est appelé directement), donc le contexte suit l'appel.<br>• L4a, L4b et L4c ; test de course de N (LM8 et LM10 détectées).<br>• LM11 n'est détectée que par L4c (LN3-3). |
| M3-N-6 | mineur | **Levé** [V] | Déclencheur lu dans la colonne de l'exécution (`panel` compris) ; LM12 détectée. |
| M3-N-7 | mineur | **Levé** [V] | L5 ; test de N ; LM13 et LM14 détectées. |
| M3-N-8 | mineur | **Levé** [V] | • Valeur d'option = son rang ; test statique étendu en liste d'autorisation ; rendu serveur réel.<br>• LM15, LM16 (= MN24) et LM17 (attribut `name`, hors liste) détectées. |
| M3-N-9 | information | inchangé | Défenses redondantes : non rejoué. |
| M3-N-10 | information | **résolu** [V] | CH-39 est « résolu » au registre. |
| M3-N-11 (devenu EC-53) | information | **mis en œuvre** [V] ; réserve mineure LN3-2 | • Champ `relaysAiOutput` (booléen ; toute autre valeur rend le manifeste mal formé).<br>• `data.apply` refusé à l'installation et à l'accord (`VALIDATION`), et jamais appliqué par le courtier.<br>• Avertissements `ai_output_apply` et `apply_network` à l'inspection ; bandeau dans la fenêtre d'accord (e2e du relecteur). |
| M3-N-12 | information | **résolu hors N** [V] | `meetings.spec:17` réussit dans `verify-mc3.log` (n° 36). |
| M3-N-13 | information | inchangé, complété | À l'intégration :<br>• journal des contrats, avec en plus `ExtensionManifest.relaysAiOutput` et les codes `pendingReason` de la réponse de `proposals.create` au code ;<br>• empreinte de `extensions.0004_schedule` ;<br>• N-8 et P36-1 ;<br>• parcours non root non rejoué. |
| ADRN8-1, ADRN8-2, isolation, planification, panneaux | — | **aucune régression** [V] | 101 tests de N et 263 tests de non-régression réussis. E2e des extensions n° 16 à 25 réussis dans `verify-mc3.log`. |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LN3-1 | **réserve** | **La création d'une proposition de modification ou de transition sert d'oracle sur un objet que l'extension ne peut pas lire** (`data.write` sans `data.read`). La relance ne supprime l'écrasement qu'au moment de l'application. Le noyau vérifie la révision, les valeurs et la transition à la **création**, et la réponse du courtier (`unavailable` ou `ok`) révèle donc :<br>• **la révision** — [V] L3a : `rev1` et `rev2` → `unavailable`, `rev3` → `ok, not_read`, `rev4` et `rev5` → `unavailable` ; `items.get` → `permission`. Même chose avec `data.write` seul (L3a-bis) ;<br>• **l'égalité d'une valeur devinée** — [V] L3d : `priorite = basse` ou `normale` → proposition créée ; `priorite = haute` (la vraie valeur) → `unavailable` (journal : « VALIDATION : La proposition ne change rien à l'objet ») ;<br>• **l'état courant** — [V] L3d : « vers a_faire » → `unavailable` (« Aucune transition de « a_faire » vers « a_faire » »).<br>Portée limitée : il faut un objet couvert par un accord `data.write` explicite. Les sondes sont tracées. Chaque essai « faux » laisse une proposition en attente, visible (4 dans L3d).<br>La description de `data.write` n'en dit rien. La fuite des révisions était déjà citée dans M3-N-3 ; la livraison n'imposait que la règle d'application, que N a suivie. | • Dans le courtier, pour `update` et `transition` : exiger `itemId:baseRev` ∈ `served` (objet lu sous `data.read` pendant l'exécution) **avant** tout appel au noyau. Sinon, réponse unique sans création.<br>• Cette règle est cohérente avec le contrat écrit (« `baseRev` : révision LUE par l'extension »), et `not_read` devient une garde de défense en profondeur.<br>• Reprendre L3a et L3d en tests.<br>• Limite écrite dans l'ADR-N9. |
| LN3-2 | mineur | **EC-53 : un accord `data.apply` antérieur reste en vigueur après une mise à jour vers une version qui déclare relayer une IA.**<br>[V] L6a : v1 signée avec `data.apply` accordé, puis v2 (même clé) avec `relaysAiOutput: true`. `grantsNeedReconfirmation = false` ; les accords en vigueur restent `data.apply`, `data.read`, `data.write`.<br>Le courtier n'applique rien (`confirmation_required`, objet inchangé). Mais l'écran affiche un accord inerte, et l'avertissement `ai_output_apply` dit « ne lui sera jamais accordée ».<br>LM19 et LM20 (gardes du courtier) survivent aux tests de N ; elles sont détectées par L6a. | • Retirer, avec un motif tracé, les accords `data.apply` à l'installation d'une version qui déclare `relaysAiOutput`, ou exiger leur reconfirmation.<br>• Reprendre L6a en test. |
| LN3-3 | mineur | **Gardes de la relance non exercées par les tests de N.** Ces mutations survivent aux tests de N et sont détectées par les essais du relecteur :<br>• LM6 : clé des révisions servies sans l'objet (L3b, L3e) ;<br>• LM7 : `items.list` sert aussi les objets retenus (L3e) ;<br>• LM11 : report en double quand une exécution planifiée échoue après sa création (L4c) ;<br>• LM22 : bandeau de la fenêtre d'accord retiré (e2e `zz-lev-n.spec.ts`). | Reprendre L3b, L3e, L4c, L6a et l'e2e du bandeau dans les tests de N. |
| LN3-4 | information | **Répartition des motifs.** Une transition vers un état terminé, ou qui exige un commentaire, rend `refused` : c'est le `CONFLICT` du noyau.<br>La branche `confirmation_required` « opération sensible » n'est pas atteignable : seule `deletion` y mène, et elle n'est jamais proposable. L'ADR-N9 reste cohérente (« tout refus… état terminé »), mais un auteur d'extension peut attendre `confirmation_required` pour une confirmation exigée. [V] | Facultatif :<br>• soit une correspondance fermée des détails du noyau (`category`, `reason`) vers `confirmation_required`, sans texte ;<br>• soit une phrase dans l'ADR-N9. |
| LN3-5 | information | **Autres points**, sans rapport avec la relance.<br>• Réessai volontaire : deuxième proposition en attente, car le noyau ne dédoublonne pas [V] (L2).<br>• Chemin antérieur à la relance, non testé [H] : si l'écriture au journal échoue, le code reçoit « L'appel n'a pas pu être tracé : il est refusé » alors que la proposition a été créée, voire appliquée. | Coordination : à garder en mémoire. Aucune action demandée à N dans cette relance. |
| LN3-6 | information | **Suites d'intégration** : journal des contrats (`relaysAiOutput`, codes `pendingReason`) ; `docs/conception/EXTENSIONS_CODE.md` (API des extensions, fichier de la coordination) à compléter ; empreinte de `extensions.0004_schedule` ; N-8 ; P36-1. | Coordination. |

## Mutations

Chaque mutation est un remplacement unique, suivi des tests puis de la restauration ; `git status` est propre après chacune. Colonne « Tests de N » : les 7 fichiers de N. Colonne « Essais » : `zz-lev-n.test.ts`, et l'e2e du relecteur pour LM22.

| Mutation | Fichier | Tests de N | Essais du relecteur |
|---|---|---|---|
| LM1 : texte du refus rendu dans `pendingReason` | `broker.ts` | détectée | — |
| LM2 : texte exact absent du journal | `broker.ts` | détectée | — |
| LM3 : seuls `CONFLICT`, `FORBIDDEN` et `VALIDATION` rattrapés | `broker.ts` | détectée | — |
| LM4 : révision servie non exigée | `broker.ts` | détectée | — |
| LM5 : révision produite par sa propre application tenue pour servie | `broker.ts` | détectée | — |
| LM6 : clé sans l'objet | `broker.ts` | **survit** | détectée (L3b, L3e) |
| LM7 : `items.list` sert aussi les objets retenus | `broker.ts` | **survit** | détectée (L3e) |
| LM8 : contexte de l'appel ignoré | `service.ts` | détectée | — |
| LM9 : extension du marqueur non vérifiée | `service.ts` | **survit** | survit : **équivalente** (aucun appel `extensions.run` d'une autre extension dans ce contexte) |
| LM10 : échéance non lancée non tracée | `service.ts` | détectée | — |
| LM11 : exécution créée non notée au marqueur | `service.ts` | **survit** | détectée (L4c) |
| LM12 : déclencheur de l'événement faux pour un panneau | `service.ts` | détectée | — |
| LM13 : lien vers un objet supprimé accepté | `broker.ts` | détectée | — |
| LM14 : description écartée sans issue | `service.ts` | détectée | — |
| LM15 : texte de l'option dans `value` | `ExtensionPanels.tsx` | détectée | — |
| LM16 : texte dans `title` (MN24 rejouée) | `ExtensionPanels.tsx` | détectée | — |
| LM17 : libellé dans `name` (attribut non listé) | `ExtensionPanels.tsx` | détectée | — |
| LM18 : `data.apply` accordé à une extension qui relaie une IA | `service.ts` | détectée | — |
| LM19 : le courtier applique pour une extension qui relaie une IA | `broker.ts` | **survit** | détectée (L6a) |
| LM20 : déclaration non transmise au courtier | `service.ts` | **survit** | détectée (L6a) |
| LM21 : avertissement `apply_network` retiré | `manifest.ts` | détectée | — |
| LM22 : bandeau de la fenêtre d'accord retiré | `CodePanel.tsx` | **survit** | détectée (e2e du relecteur, après rebuild) |
| LM23 : valeur non booléenne acceptée | `manifest.ts` | détectée | — |
| LM24 : texte de K dans la réponse unique (non-régression R1-N-1) | `broker.ts` | détectée | — |
| MN1 (rejouée) : garde « version sans `data.apply` » retirée | `broker.ts` | détectée (E11) | — |
| MN2 (rejouée) : plafond ignoré pour `data.apply` | `broker.ts` | détectée (E7) | — |

**Total : 19 détectées sur 26 par les tests de N. Avec les essais du relecteur : 25 sur 26.** La seule survivante, LM9, est équivalente.

## Vérité du compte rendu

**Conforme [V]**

**Décomptes.**
- « 1 762 tests réussis, 7 ignorés (150 fichiers, 1 ignoré) » : conforme **par calcul**, sans relancer toute la suite (consigne).
  - Base sans N : 1 713 réussis (journal de la coordination), plus 2 tests (deux migrations figées par `d1f6784`), soit 1 715.
  - N ajoute +47 tests : 101 exécutés dans ses 7 fichiers, contre 54 à `c3fd00d` (37 + 9 + 8). La liste par fichier ne montre aucun autre écart.
  - Les fichiers passent de 147 à 151 (+4).
- « 70 e2e réussis, 1 ignoré » : 71 déclarations à `9af5d95` contre 69 à `c3fd00d` (+2 : `extensions-panel.spec`, `extensions-schedule.spec`). La base donnait 68 réussis et 1 ignoré.
- Nombres d'essais par fichier : 15 (+6), 11 (+1), 12 (+1), 5 (+1). Conformes.

**Contenu.**
- **M3-N-1** : « aucun texte du noyau ni de K n'est remis au code isolé » : vrai (L1, L2, LM1, LM24).
- **M3-N-3** : « une révision devinée, ou produite par sa propre application, n'est jamais appliquée par politique » : vrai (test de N, L3c, LM5).
- **Fichiers modifiés** : tous dans l'attribution ; aucune migration nouvelle.
- **Horodatages du journal de la fiche** (12:58Z, 13:15Z) : ils concordent avec les commits (12:57:31Z, 13:15:52Z).

**Inexact ou incomplet**
- EC-53, « `data.apply` jamais accordé » : vrai pour tout nouvel accord, faux pour un accord déjà en vigueur avant une mise à jour qui ajoute la déclaration (LN3-2).
- Les limites écrites ne mentionnent ni la fuite par création de proposition (LN3-1), ni LN3-2.
- **Non vérifiable ici** : `POS_E2E_SANDBOX_USER=tester … 2 réussis`, car l'utilisateur `tester` n'existe pas sur ce poste. Le journal de la coordination montre le test non root ignoré (n° 19).
- N annonce le verdict « vérification incomplète » pour `check-overlaps`. Sur l'assemblage, le relecteur obtient « aucun chevauchement trouvé » en mode complet. Il n'y a pas de contradiction de fond.

**Points signalés par N pour le propriétaire** (réponse technique seulement)
- **EC-53 plus strict** : pas nécessaire pour lever M3-N-11 tel que la coordination l'a cadré. La mesure actuelle met en œuvre le choix réversible, vérifié de bout en bout (e2e). Le reste, LN3-2, se corrige dans ce cadre.
- **M3-N-3, exiger aussi `data.read` au moment de l'application** : techniquement redondant pour l'écrasement. Une révision servie provient déjà d'une lecture sous `data.read`, et un retrait de `data.read` arrête l'exécution (`stopRuns`, vérifié dans la revue précédente). Ni la mesure actuelle ni cette variante, placées à l'application, ne lèvent LN3-1 : l'oracle naît à la **création** de la proposition.

## Verdict

**Levée sous réserves (intégrable).**
- Le bloquant M3-N-1 est levé : avec le module `access` réel en mode équipe, aucun texte de K ni du noyau n'atteint le code isolé, et tous les motifs sont des codes fermés.
- M3-N-2 est levé.
- M3-N-3 est levé pour l'écrasement.
- Les mineurs M3-N-4 à M3-N-8 sont levés.
- EC-53 est mis en œuvre.
- Aucune régression : typecheck, frontières, chevauchements et tests ciblés sont verts, et le `verify` de la coordination sur les cinq branches sort à 0.

Réserves à traiter dans une relance ultérieure :
- **LN3-1** : oracle sur la révision, les valeurs et l'état via `proposals.create` sans `data.read`. Correction courte : exiger une révision servie avant l'appel au noyau.
- **LN3-2** : accord `data.apply` antérieur gardé, mais inerte.
- **LN3-3** : tests à reprendre des essais du relecteur.

Fichiers utiles (scratchpad `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/`) :
- `essais-lev-N.test.ts.txt` (essais en intégration et e2e) ;
- `mut-lev-n.py`, `mut-lev-n.log`, `mut-lev-n.json`, `mut-lev-n-sel.json`, `mut-lev-n-essais-sel.json` ;
- `lev-n-essais.log`, `levN-cible.log`, `lev-n-nonreg.log`, `lev-n-e2e.log`, `lev-n-e2e-lm22.log`, `lev-n-overlaps.log`, `lev-n-typecheck.log`.

## Suites données par la coordination (2026-09-29)

- **Intégration** : mission 3 de N (`9af5d95` : points 1, 3, 4 et relance 1) fusionnée sur `claude/cool-curie-c6snmd`
  par le commit qui publie cette vérification, avec K, M, L et G ; `npm run verify` sur l'assemblage des cinq branches (K, M, N, L, G) : vitest 1 806 tests réussis, 7 ignorés ; e2e 71 réussis, 1 ignoré ; sortie 0. Migration `extensions.0004_schedule` figée ;
  journal des contrats complété.
- **Points signalés par N pour le propriétaire** : (1) **M3-N-3, exiger aussi `data.read`** : non retenu, techniquement
  redondant (constat du relecteur) ; la fuite LN3-1 se corrige autrement (révision servie exigée **avant** l'appel au
  noyau) : choix technique de la coordination. (2) **EC-53 plus strict** (interdire `data.apply` avec `network.hosts`) :
  non nécessaire techniquement ; reste une décision possible du propriétaire, présentée comme point ouvert.
- **Relance 2 de N** : LN3-1 (réserve), LN3-2, LN3-3 (mineurs), LN3-4 (facultatif) ; LN3-5 gardé en mémoire par la
  coordination ; LN3-6 : `docs/conception/EXTENSIONS_CODE.md` à compléter par la coordination (API des extensions de la
  mission 3). Précisions N-8 : codées par K dans sa relance.
