# Vérification ciblée de levée — pré-câblage P3-6

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule),
  reproduit par la coordination sans modification de fond. Traitement des réserves en fin de document.

- **Date :** 2026-09-29.
- **Commit vérifié :** `9efd5d0` (`origin/claude/cool-curie-c6snmd`). Diff revu : `f9121cb..9efd5d0`.
- **Méthode :** relecteur indépendant, en lecture seule. Le dépôt principal n'a pas été modifié.
  - Pendant la vérification, la coordination a avancé `claude/cool-curie-c6snmd` à `65bb0df` (intégration de L).
  - Aucun fichier de P3-6 n'est touché par ce déplacement : `git diff --stat 9efd5d0 65bb0df` sur les fichiers de P3-6 ne montre que `src/core/contracts/api/documents.ts`.
- **Nettoyage :** worktree jetable `wt-levee-P36` supprimé (`git worktree remove --force`), arbres extraits supprimés. Je n'ai pas touché à `wt-levee-P31`.

**Verdict : levée sous réserves (listées).**
- P36-3 (bloquant) est levé par tous les chemins.
- Les propositions de modification et de transition sont utilisables par N dès maintenant.
- Pour la partie « application par politique » du point 4 de N, trois réserves sont à traiter ou à respecter : LP36-1, LP36-2 (point ouvert), LP36-3.

## 1. Commandes exécutées et résultats (faits vérifiés)

| Commande (worktree `9efd5d0`, sauf mention) | Résultat |
|---|---|
| `npm run check` | typecheck 0 erreur ; frontières conformes ; chevauchements (statique) 0 bloquant ; vitest : 132 fichiers réussis, 1 échoué, 1 ignoré ; **1 563 tests réussis, 1 échoué**, 4 ignorés (4 min 21). |
| Test échoué pendant `check` | `formats-robustesse-7` (L, M2R5-L-6) : 42,2 s mesurés pour une limite de 30 s, charge machine 16. Relancé seul avec `migrations-frozen` : 2 fichiers, 44 tests réussis, 1 ignoré. Ce test ne concerne pas P3-6. |
| `npx vitest run tests/integration/proposals-kinds.test.ts tests/unit/meetings.test.ts tests/integration/meetings.test.ts` (base des mutations) | 3 fichiers, **46 tests réussis** |
| Essais jetables (`levee-p36-essais.test.ts.txt`, `levee-p36-migration.test.ts.txt`), dont la migration depuis un espace créé par `f9121cb` (`git archive`) | 2 fichiers, 8 tests réussis ; sorties dans `levee-p36-essais.out` |
| `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/proposals.spec.ts` plus e2e jetable `levee-p36-e2e.spec.ts.txt` | 2 réussis |
| `npm run test:e2e` (suite complète) | **65 réussis**, 1 ignoré (`extensions-host` non root, attendu), 4,9 min |
| `git merge-tree --write-tree 9efd5d0 origin/claude/chantier-{n-extensions-code,m-fournisseurs,k-collaboration}` | aucun conflit (arbres `2963c27`, `57150d1`, `75d08d2`) |
| Arbres fusionnés (`git archive`, lien `node_modules`) : `tsc -p tsconfig.node.json` et `tsc -p tsconfig.web.json` | N, M, K : 0 erreur (6 sur 6) |
| Arbres fusionnés : tests des propositions, réunions, fournisseurs, extensions, accès, capture, synchronisation, connecteurs, sauvegarde, migrations, tableau de bord | N : 53 fichiers, 645 réussis ; M : 52 fichiers, 624 réussis ; K : 52 fichiers, 619 réussis (1 ignoré chacun) |
| Mutations (`levee-p36-mutations.py`) | back-end : 23 mutations, 17 détectées ; interface : 6 mutations, 2 détectées (voir §4) |

## 2. Statut par constat

| Id | Statut | Preuve | Remarque |
|---|---|---|---|
| **P36-3** | **levé** | `proposals.ts:350` : seul `...(d.note ? { comment: d.note } : {})` est passé ; `:254` et `:289` passent `trim() \|\| null`. Essai L1 : note `"     "` ou `"\t\n "` → `TRANSITION_BLOCKED`, proposition restée `pending` ; `applyByPolicy` sans note ou avec une note d'espaces → `TRANSITION_BLOCKED`, `pending`. Essai L2 : transition **dérogeable** bloquée, acceptée avec une note → `TRANSITION_BLOCKED` (`derogable: true`), `pending`, état inchangé. Aucune dérogation n'est possible par une proposition. Onglet : `ProposalsTab.tsx:142,181` (e2e « Accepter » inactif sans note ; mutation U1 détectée). | La note d'une politique vaut justification : voir LP36-2. La mutation N2 (justification par défaut sur le seul chemin « politique ») survit. Transition bloquée ou dérogeable dans l'onglet : voir LP36-10. |
| P36-1 | transmis (K) ; formulation correcte, **livraison à faire** | `catalog.ts:165` inchangé (`newItem`). Le suivi du moment A indique « à venir : livraisons à K (… P36-1, P36-2, P36-13) ». | Le mot « transmis » est prématuré : LP36-9. |
| P36-2 | transmis (K), point ouvert ; livraison à faire | idem | L'ADR-N9 (« contrôle d'accès de K sur le compte qui valide ») reste ouverte. Sur le chemin « politique », l'objet est bien contrôlé (essai L3, refus sur `items.update` avec `objectId`). |
| P36-4 | levé | `proposals.ts:169,179,188,190-196` ; documentation `types.ts:224-238`. Test « P36-4 » ; mutations N13 et N14 détectées. | `proposalKind` n'est pas transmis à la décision : LP36-8. |
| P36-5 | **levé sous réserves** LP36-1, LP36-2, LP36-3 et LP36-5 | Voir la question 3 ci-dessous. | — |
| P36-6 | levé sous réserve (limite assumée) | Champ calculé refusé dès la proposition (`:150-158` ; N15 détectée). Essai L7 : un champ obligatoire vidé est accepté à la proposition, puis refusé à l'acceptation avec le détail (`fields.date_reunion`). Le détail s'affiche (`ApiError.issues` / `reasons`). | Règles, champs obligatoires et conditions restent contrôlés seulement à l'acceptation. |
| P36-7 | levé | `:334-339` ; N16 détectée. Essai L7 : titre d'espaces refusé par le schéma (`overrides.title`). | N17 survit, mais elle est équivalente via l'API : `shortText` fait déjà `trim` (`core.ts:36`). |
| P36-8 | levé dans le noyau et l'onglet ; **transmis (M)** pour `AssistantsTab`, livraison à faire | `similarity.ts:116` (N20 détectée) ; `ProposalsTab.tsx:140`. L'e2e jetable confirme : une modification `meeting` a ses boutons, une création `ai` est renvoyée à l'onglet « Assistants ». | U2 survit dans l'e2e du dépôt. `AssistantsTab` affiche toujours toute proposition `ai` comme une création. |
| P36-9 | levé | Essai L6 : `kind: 'delete'` → chemin `kind` « Invalid discriminator value… » ; `to` absent → chemin `to` ; création sans `kind` ou avec `kind: undefined` acceptée ; `expected` refusé. | — |
| P36-10 | levé sous réserve (partiel) | L'e2e jetable voit la colonne « Actuel » (`Priorité Normale Basse Haute`) et aucun bouton « Accepter » pour une proposition périmée. Références affichées par référence et titre, `aria-label` avec l'objet, note visible (`role="note"`). | Non faits, comme annoncé : lien vers la réunion ou l'assistant ; `proposals.list` à chaque ouverture de projet. Deux propositions sur le même objet ont encore le même nom accessible. U4 survit (non testé dans le dépôt). |
| P36-11 | levé | `proposals.ts:197` ; le dispatcher hérite de `service` (`dispatcher.ts:148` pour un appel imbriqué, `:166` pour un appel de premier niveau dans une opération). Essai L5 : `app.call` dans l'opération → libellé repris ; appel imbriqué → libellé repris ; 600 caractères → 500 ; libellé d'espaces → `null` ; import sans libellé → `null` ; `sourceLabel` en paramètre → `VALIDATION` « Unrecognized key ». | N19 (borne) et U5 (affichage) survivent. Le courtier de N n'ouvre encore aucune opération de service. |
| P36-12 | levé | MU6 détectée (« projet clos »), MU10 détectée (`transitioned` avec corrélation), MU12 détectée (e2e) ; conversion supprimée (`:328-330`). | MU5 n'a plus d'objet. |
| P36-13 | transmis (K) ; livraison à faire | `capture.ts:12-16` (écrit en `f9121cb`) | `applyByPolicy` n'est pas une méthode d'API : ses écritures appartiennent à l'opération englobante, ou sont hors appel (information pour K). |
| P36-14 | non levé : limite acceptée | Écrite seulement dans le tableau de traitement de la revue. `JournalPage.tsx:385` affiche seulement « Corrélation <uuid> ». | — |

### Réponses ciblées aux questions 2 à 6

**Question 2 (P36-3) :** plus aucune justification par défaut, par aucun chemin du noyau (acceptation par une personne, application par politique, note faite d'espaces).
- L'onglet désactive « Accepter » quand `commentRequired` est vrai (e2e).
- Transition bloquée : le bouton reste actif ; le clic donne « Action impossible » avec les raisons, et la proposition reste en attente (e2e jetable, `Accepter actif = true`).
- Transition dérogeable : aucune dérogation n'est possible par une proposition, mais l'onglet ne le dit pas (LP36-10).
- Pendant le chargement de `items.availableTransitions`, ou si cette lecture est refusée, le bouton est actif. Le noyau refuse quand même : aucun contournement.

**Question 3 (P36-5) :**
- **Inatteignable depuis l'interface ou l'API.** Aucun gestionnaire n'y mène (`handlers.ts:69-71`). `proposals.accept` n'a ni mode ni politique dans ses paramètres (`strictObject`). `REFUSED_WRITE_CAPABILITIES` refuse `proposals.accept` et `proposals.reject` aux extensions. Une recherche de `applyByPolicy` dans `src` ne trouve que `proposals.ts`.
- **Refus vérifiés (essai L3 et tests) :**
  - hors opération de service → `FORBIDDEN` ;
  - politique vide → `VALIDATION` ;
  - opération « assistant », ou proposition `ai` → `FORBIDDEN` ;
  - vers `prise` (done) ou `abandonnee` (cancelled) → `CONFLICT`, `category: 'terminal_state_decision'` ;
  - proposition périmée → `CONFLICT` ;
  - deuxième application, ou acceptation humaine après application → `CONFLICT` « déjà traitée » ;
  - projet clos → `FORBIDDEN` ;
  - décision d'accès refusée sur `items.update` (cible `objectId` = objet visé) ou sur `proposals.accept` → `FORBIDDEN`, rien d'écrit (proposition `pending`, titre inchangé).
- **Trace :**
  - distincte dans `Proposal.decisionMode`, `decisionRef`, `decisionOperationId`, `decidedBy` (= compte de l'opération) ;
  - événement `policy_applied` avec `mode`, `policy`, `operationId`, `account` ;
  - libellé dans le journal et l'historique, onglet (`ProposalsTab.tsx:199-201`), export JSON (essai M), CSV d'audit (action brute et données).
  - **Pas distincte :** provenance d'un objet créé (`validatedBy` en texte libre, LP36-6) ; compte rendu et revue de réunion (LP36-3) ; acceptation par `accept` dans une opération (LP36-1) ; auteur des événements (LP36-4).
- **Catégories RC-04 :**
  - `terminal_state_decision` est appliquée par le noyau. Elle repose sur la catégorie d'état `done`/`cancelled`, qui est la sémantique « ouvert / terminé » du contrat (`method.ts:170-175`). C'est aussi la correspondance de l'ADR-N9 : aucune règle métier inventée.
  - `deletion` : non proposable (`kind` limité, essai L6).
  - `overwrite_both_sides` : périmée refusée côté noyau ; `baseRev` = révision lue par l'extension, côté N.
  - `scope_changed` : laissée à N, à juste titre.

**Question 4 (P36-11) :** voir le tableau.
- Seul du code du back-end qui appelle `runServiceOperation` fixe le libellé ; aucune API ne l'expose.
- Hypothèse : un module de confiance ne recopie pas du texte d'extension dans ce libellé.

**Question 5 (migration), essai M :**
- Un espace créé avec `f9121cb` s'ouvre, et `core.0008` est appliquée.
- 5 propositions sont reprises (création, modification et transition en attente, une acceptée, une rejetée), avec `mode: 'human'`, `decisionRef`, `decisionOperationId` et `sourceLabel` à `null`.
- La contrainte `CHECK` refuse `'robot'`, et `NOT NULL` refuse `NULL`. `integrity_check` rend `ok` et `foreign_key_check` ne renvoie rien.
- Après migration : acceptation d'une modification, application par politique d'une transition et acceptation d'une création fonctionnent. L'export contient les nouveaux champs et la documentation mise à jour. La sauvegarde est `OK`.
- `core.0007` n'a pas changé depuis `614bc8e` (le diff ne fait qu'ajouter `core.0008`). Les deux empreintes figées passent `migrations-frozen`.

**Question 6 (régressions) :**
- Réunions : doublons corrects (N20 détectée).
- `AssistantsTab` : inchangé ; il n'y a aujourd'hui que des créations `ai`.
- Courtier de N : création sans `kind` via l'union discriminée ; les tests d'extensions passent sur la fusion N.
- Tableau de bord : aucune régression, mais le type de proposition n'est pas affiché (LP36-7).

## 3. Nouveaux constats

| Id | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| **LP36-1** | réserve | `accept` et `reject` restent appelables dans une opération de service, et sont alors tracés comme une décision **humaine** du compte actif du poste. Essai L4 : `s.proposals.accept`, `app.call('proposals.accept')` et `reject` sous une opération « Camille » donnent `{ mode: 'human', decidedBy: 'Testeur' }`. Aucun contrôle de `callInfo().service` (`proposals.ts:253-255`, `382-398`). | Dans `accept` et `reject` : `FORBIDDEN` si `this.s.callInfo().service` est défini, avec un renvoi vers `applyByPolicy`, plus un test. Rien ne casse : sur les 4 branches, seuls le service des réunions et l'interface appellent `accept`/`reject`, hors opération. |
| **LP36-2** | réserve (point ouvert, à trancher par la coordination ou le propriétaire) | La note passée à `applyByPolicy` devient le commentaire exigé par le workflow. Essai L1 : « Rouvrir » (`commentRequired`, état visé non terminé) appliqué avec la note « Réouverture automatique » → accepté, `mode: 'policy'`. La justification est donc écrite par le module. La mutation N2 (note par défaut sur ce chemin) survit. | Options, sans les trancher : (a) refuser l'application par politique d'une transition `commentRequired`, qui reste alors à confirmer par une personne comme un état terminé ; (b) l'admettre, et interdire à N une note constante. Dans les deux cas, ajouter un test : politique sans note sur `commentRequired` → `TRANSITION_BLOCKED`, `pending`. |
| **LP36-3** | réserve | `applyByPolicy` accepte toute source sauf `ai`. Essai L4 : une proposition créée dans l'écran d'une réunion, appliquée par la politique d'une extension → OK. Le compte rendu généré porte alors « - A-2 [Action] Action de réunion — validation : Camille » (`minutes.ts:86`), et `ReviewPanel.tsx:247` n'affiche que `decidedBy`. Dans un document lisible et publiable, cela ressemble à une validation humaine. | Proposition : limiter `applyByPolicy` aux propositions de la même source que l'opération (`p.sourceKind === service.kind` ; l'ADR-N9 parle des « propositions d'une extension »), ou au moins exclure `meeting`. Afficher aussi le mode dans le compte rendu et la revue de réunion. |
| LP36-4 | mineur (information P3-2 et K) | L'auteur des événements `policy_applied`, `created` et `updated` est le compte actif du poste (`actorName: "Testeur"`, `createdBy: "Testeur"`). Le compte de l'opération ne figure que dans `data.account` et `decidedBy` (essai L4). En mode équipe, le journal et la colonne « Auteur » du CSV d'audit peuvent nommer une autre personne. | À examiner avec P3-2 ; ce n'est pas propre à P3-6. |
| LP36-5 | mineur (tests) | Survivent : N2, N5 (opération « assistant »), N6 (`cancelled`), N11 (provenance), N19 (borne) ; U2, U3 (affichage « politique »), U4 (« Actuel »), U5 (source). | Tests correspondants. L'e2e jetable `levee-p36-e2e.spec.ts.txt` couvre U2 et U4. U3 demande un test d'interface isolé, puisqu'aucune API n'applique par politique. |
| LP36-6 | mineur | Provenance d'une création par politique : `validatedBy: "Camille (politique « Politique A »)"` (`proposals.ts:321`), affichée « validée par … » (`ItemEditor.tsx:366`). Aucun champ structuré dans `Provenance` (`entities.ts:249`). | Champ additif (mode et politique) ; libellé « appliquée par la politique … (compte …) ». |
| LP36-7 | mineur (interface) | Tableau de bord (`CockpitView.tsx:196-203`) : une modification ou une transition n'est affichée que par un titre, sans indication de sa nature. | Préfixer par « Modification de » ou « Changement d'état de ». |
| LP36-8 | mineur | `decisionTarget` (`proposals.ts:248-250`) ne transmet pas `proposalKind`, alors que la documentation (`types.ts:237`) dit « `proposals.*` ». | L'ajouter, ou restreindre la documentation à `proposals.create`. |
| LP36-9 | mineur (traçabilité) | Le traitement dit « transmis à K » et « information transmise à M », mais aucune livraison n'existe à `9efd5d0` (suivi du moment A : « à venir »). | Écrire « à transmettre » jusqu'à la livraison. |
| LP36-10 | mineur (interface) | Transition bloquée : « Accepter » reste actif (refus propre ensuite). Transition dérogeable : aucune dérogation possible par une proposition, sans que l'onglet le dise (essai L2 et e2e jetable). | Désactiver le bouton si `allowed === false`. Indiquer qu'il faut rejeter la proposition, puis faire le changement d'état depuis la fiche. |

## 4. Mutations

Tests lancés : `proposals-kinds` et `meetings` (unitaires et d'intégration). Les mutations d'interface sont testées par build puis e2e `proposals.spec.ts`.

**Mutations de la première revue**
- MU5 : sans objet (code supprimé).
- MU6 : **détectée**.
- MU10 : **détectée**.
- MU12 : **détectée**.

**Nouvelles mutations du back-end**
- **Détectées :**
  - N1 : justification par défaut, chemin commun ;
  - N3 : application hors opération de service ;
  - N4 : proposition d'IA appliquée ;
  - N7 : état terminé non vérifié ;
  - N8 : événement `accepted` au lieu de `policy_applied` ;
  - N9 : `decidedBy` = compte du poste ;
  - N10 : mode enregistré « human » ;
  - N12 : décision d'accès retirée ;
  - N13 : sujet d'une transition = état actuel ;
  - N14 : `proposalKind` absent ;
  - N15 : champ calculé accepté ;
  - N16 : titre modifiable sans être proposé ;
  - N18 : source lisible jamais enregistrée ;
  - N20 : transition comptée comme doublon ;
  - N21 : garde « périmée » retirée.
- **Survivent :**
  - N2 : justification par défaut sur le seul chemin « politique » ;
  - N5 : opération « assistant » admise ;
  - N6 : `cancelled` non terminal ;
  - N11 : provenance sans la politique ;
  - N17 : mutation équivalente via l'API ;
  - N19 : source non bornée.

**Mutations d'interface**
- **Détectées :** U1 (« Accepter » actif sans la note exigée).
- **Survivent :** U2 (renvoi quelle que soit la nature), U3 (politique affichée comme une acceptation), U4 (pas de colonne « Actuel »), U5 (source non affichée).

**Total :** 19 mutations sur 29 détectées.

## 5. Ce que N doit savoir avant son point 4

1. **Forme des appels** (via `ctx.app.call('proposals.create', …)`, `sourceKind: 'extension'`, `sourceId: null`) :
   - modification : `{ projectId, kind: 'update', itemId, baseRev, payload: { title?, fields? } }` ;
   - transition : `{ projectId, kind: 'transition', itemId, baseRev, to }` ;
   - titre et champs sont sous `payload` (écart avec l'ADR-N9) ;
   - `expected` et `sourceLabel` sont refusés (`strictObject`) ; les valeurs attendues et l'état de départ sont lus par le noyau.
2. **`baseRev`** est la révision **lue par l'extension**. Le `itemView` du courtier (`broker.ts:133-135` sur la branche N) doit exposer `rev`, sinon `overwrite_both_sides` est annulé.
3. **`ServiceOperation.label` :**
   - ouvrir `session.runServiceOperation({ kind: 'extension', operationId: <exécution>, accountId, accountName, label: 'Extension « nom » version (exécution …)' }, fn)` autour des appels du courtier ;
   - libellé tiré du manifeste installé, jamais du texte de l'extension ;
   - les appels `ctx.app.call` imbriqués en héritent (vérifié) ; il est borné à 500 caractères et affiché hors de l'extrait ;
   - toutes les écritures du noyau passent alors par la décision d'accès de K pour ce compte.
4. **`applyByPolicy({ id, policyRef, note? })`** :
   - synchrone, dans une opération de service ; `policyRef` non vide (politique ou accord) ;
   - ne jamais utiliser `proposals.accept` ou `reject` dans une opération, sinon la trace devient humaine (LP36-1) ;
   - n'appliquer que les propositions de l'extension (LP36-3) ;
   - ne passer aucune note constante tant que LP36-2 n'est pas tranché : la note devient le commentaire exigé.
5. **Retours d'erreur :**
   - création : `CONFLICT` (révision) ; `VALIDATION` (autre projet, objet supprimé, transition inexistante, aucun changement, champ calculé, valeur invalide, `kind` inconnu ; le détail nomme le champ) ; `NOT_FOUND` (objet absent) ; `FORBIDDEN` (projet clos, décision de K) ;
   - application : `FORBIDDEN` (hors opération, IA ou assistant, projet clos, décision de K) ; `VALIDATION` (politique vide, règles, champs obligatoires) ; `CONFLICT` (périmée, déjà traitée, ou `details.category = 'terminal_state_decision'` : laisser en attente pour une personne) ; `TRANSITION_BLOCKED` (conditions, commentaire exigé) ;
   - en cas de refus, rien n'est écrit et la proposition reste en attente.
6. **Limites :**
   - règles, champs obligatoires et conditions ne sont contrôlés qu'à l'acceptation (P36-6) ;
   - en mode équipe, P36-1 et P36-2 attendent K ;
   - l'auteur des événements est le compte du poste (LP36-4) ;
   - pas de libellé « via la proposition » dans l'historique de l'objet (P36-14) ;
   - `scope_changed` et la correspondance des catégories sensibles restent chez N ;
   - la validation se fait dans « Suivi › Propositions », sans nouvel écran dans le module Extensions (D2-8).

## 6. Séparation des natures

- **Faits vérifiés :** §1, essais L1 à L7 et M, e2e jetable, mutations du §4, trois fusions (sans conflit, `tsc`, tests), `check` et suite e2e complète.
- **Hypothèses :**
  - l'échec de `formats-robustesse-7` vient de la charge machine (réussi seul, charge environ 5) ;
  - seul du code de confiance du back-end ouvre une opération de service ;
  - aucune course dans une transaction synchrone ;
  - la future décision de K lira `objectId` et `subject` comme ils sont documentés.
- **Propositions :** colonne « Correction proposée » du §3 et options de LP36-2. Aucune décision n'est prise.
- **Points ouverts :** LP36-2 ; P36-2 (« accepter » vaut-il « écrire » ?) ; livraisons à K et M à faire.

Tous les fichiers sont dans `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/` :
- essais : `levee-p36-essais.test.ts.txt`, `levee-p36-migration.test.ts.txt`, `levee-p36-e2e.spec.ts.txt`, sorties dans `levee-p36-essais.out` ;
- mutations : `levee-p36-mutations.py`, `levee-p36-mut-backend.log`, `levee-p36-mut-ui.log` ;
- vérifications : `levee-p36-check.log`, `levee-p36-e2e.log`, `levee-p36-merge-*-{tsc,vitest}.log`.

## Traitement des réserves (coordination, 2026-09-29)

Corrections faites dans le commit qui publie ce rapport (message « Réserves de la levée de P3-6 traitées »).

| Réserve | Traitement | Preuve |
|---|---|---|
| **LP36-1** | `proposals.accept` et `proposals.reject` refusés (`FORBIDDEN`) dans une opération de service : une décision humaine n'y est jamais prise | test « LP36-1 » ; mutation détectée |
| **LP36-2** (point ouvert) | **Choix réversible de la coordination : option (a)** : une transition dont le workflow exige un commentaire n'est jamais appliquée par une politique (`CONFLICT`, confirmation d'une personne), comme un état terminé ; la justification n'est jamais écrite par un module | test « LP36-2 et LP36-3 » ; mutation détectée |
| **LP36-3** | Une politique n'applique que les propositions de sa propre source (`sourceKind` = nature de l'opération) : jamais celles d'une réunion, d'un import ou d'une autre source ; le compte rendu et la revue de réunion ne peuvent donc plus montrer une application par politique comme une validation | même test ; mutation détectée |
| LP36-4 | Transmis à K (information : auteur des événements dans une opération de service) | LIV-20260929-1120-K |
| LP36-5 | Tests ajoutés : opération « assistant » (y compris de même source), état annulé terminal, provenance d'une création par politique, libellé borné à 500 caractères ; e2e : modification venant d'une réunion validée dans l'onglet, colonne « Actuel » d'une proposition périmée. N2 est couverte par LP36-2 ; U3 (affichage « politique » de l'onglet) et U5 (source affichée) : non testés à l'écran (aucune API n'applique par politique ni ne fixe la source) | 9 mutations sur 9 détectées (dont U2, U4) |
| LP36-6 | `Provenance` (proposition) : champ additif `policy` ; `validatedBy` = compte de l'opération ; fiche : « appliquée par la politique « … » (compte …) » | test « LP36-5 » (provenance) |
| LP36-7 | Tableau de bord : « Modification de … », « Changement d'état de … » | lecture |
| LP36-8 | `proposalKind` transmis aussi pour l'acceptation et le rejet | test « LP36-8 » ; mutation détectée |
| LP36-9 | Livraisons faites depuis : K (LIV-20260929-1120-K : P36-1, P36-2, P36-13, LP36-4) ; M et N : livraisons qui suivent ce commit | `LIVRAISONS.md` |
| LP36-10 | « Accepter » inactif quand la transition est bloquée ; message : une dérogation ne se fait pas par une proposition (la rejeter, puis changer l'état depuis la fiche) | lecture ; e2e existant |
