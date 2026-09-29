# Vérification ciblée de levée — pré-câblages P3-1 et P3-2

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule),
  reproduit par la coordination sans modification de fond. Traitement des réserves en fin de document.

- **Date** : 2026-09-29
- **Commit vérifié** : `f9121cb` (`origin/claude/cool-curie-c6snmd`). Diff revu : `614bc8e..f9121cb`, soit 21 fichiers, +907 / −140.
- **Cadre** : lecture seule sur le dépôt. Tous les essais ont tourné dans le worktree jetable `wt-levee-P31` (supprimé à la fin, `git status` vide avant suppression) et dans des arbres extraits par `git archive` (supprimés aussi). Les sondes, journaux et le script de mutations restent dans `scratchpad/` sous le préfixe `levee-p31-`.
- **Hors périmètre** : la branche a avancé depuis à `9efd5d0` (P3-6 corrigé). Pour le contrat de capture, ce commit n'ajoute que `ServiceOperation.label?` dans `call-context.ts`.

**Verdict : levée sous réserves (listées).** Les trois bloquants P31-1, P31-2 et P31-3 sont corrigés, et les sondes adverses ne les remettent pas en défaut. Restent deux réserves de conception, LP31-1 et LP31-2, et des trous de tests (LP31-8).

## 1. Commandes exécutées et résultats exacts (faits vérifiés)

| Commande ou essai | Résultat |
|---|---|
| `npm run check` (worktree `f9121cb`) | code de sortie 0 (1 min 33 s). Typecheck bon ; « Frontières d'architecture : conformes » ; chevauchements : « aucun chevauchement trouvé ». Vitest : 133 fichiers réussis, 1 ignoré ; **1 556 tests réussis**, 4 ignorés |
| `npm run test:e2e` | code de sortie 0 : **65 réussis**, 1 ignoré (4,0 min). Avec `check`, cela équivaut à `verify` vert |
| 4 fichiers ciblés (`capture-precablage`, `capture-declarations`, `imports`, `proposals-kinds`) sans mutation | 4 fichiers, **55 tests réussis** |
| Information du test des déclarations | 41 tables non déclarées hors noyau ; 36 méthodes du poste ; 25 méthodes à chemin local (liste identique à §5.1) ; 8 méthodes à secret : `connectors.clearSecret`, `connectors.setSecret`, `providers.clearKey`, `providers.setKey`, `providers.transcribe`, `recordings.redeemSendConsent`, `sync.clearToken`, `sync.setToken` |
| Sondes L1 à L13 (`scratchpad/levee-p31-sondes/levee-p31-sondes.test.ts`) | toutes exécutées ; résultats cités dans les tableaux ci-dessous |
| Instrumentation de toute la suite : transactions qui modifient des lignes sans historique | 1 348 transactions : `extensions.run` (undeclared) 1 182, `extensions.install` (local-path) 110, `recordings.transcribe` (undeclared) 38, `extensions.disable` 6, `extensions.enable` 5, `providers.transcribe` (secret) 2, `outside-call` 5. **Aucune méthode du noyau.** Suite verte |
| `AsyncLocalStorage.exit` avec fonction asynchrone (`runOutsideCall`) | Node 22.22.2 et Node 24.21.0 (Electron 44, `ELECTRON_RUN_AS_NODE`), sortie identique : `exit-sync:- \| exit-after-await:- \| exit-timer:- \| back-in-call:A \| then-registered-in-exit:-` |
| Mesure : `projects.get` × 5 000 et `items.create` × 1 000, 3 passes, 2 séries | Lecture : 115 / 100 / 104 puis 156 / 108 / 106 µs (`614bc8e`) contre 129 / 103 / 112 puis 151 / 120 / 113 µs (`f9121cb`), soit environ +5 à 10 %. Création : 1 870 à 4 766 µs contre 2 284 à 3 374 µs, écart non mesurable (bruit) |
| `git merge-tree --write-tree f9121cb origin/claude/chantier-{k,m,n,l,g}` | **aucun conflit** pour les 5 branches |
| Arbres fusionnés : `tsc -p tsconfig.node.json`, `tsc -p tsconfig.web.json`, `check-boundaries`, vitest ciblé (capture, accès, import, propositions, sync, et tests modifiés par la branche) | Tout vert. K : 21 fichiers, 167 tests ; M : 21, 215 ; N : 24, 238 ; L : 25, 285 (+3 ignorés) ; G : 20, 187 |
| Vitest complet sur les fusions K, M et N | K : 1 559 réussis, 4 ignorés. M : 1 561 réussis, 4 ignorés. N : 2 échecs dans `formats-robustesse-7` (DOCX/PPTX « faite 37 382 ms », dépassement de temps sous charge). Relancé seul : 17/17 dans la fusion N comme dans `f9121cb`. N ne touche pas `documents`, donc sans lien avec la capture |
| Recherche de `setUncapturedMethods`, `replication`, `authorizeServiceWrite`, `callInfo`, etc. dans les ajouts des 5 branches | aucune branche n'utilise le contrat. G porte l'ancienne version, mais ne modifie pas ces fichiers : la fusion reprend `f9121cb`. **Aucune rupture** due à `setCapturePolicy`, aux nouvelles raisons ou aux nouveaux appels `authorizeServiceWrite` |

## 2. Tableau par constat

| Constat | Statut | Preuve | Remarque |
|---|---|---|---|
| **P31-1** (secrets) | **levé** | `capture.ts:61,69,83` ; `dispatcher.ts:70` (le secret est examiné en premier) ; `session.ts:201` et `backend-app.ts:129` (`params: null`). **L1a** : dans tout le contrat, aucun nom suspect hors règle (seulement `remote.auth` qui est une énumération, `requireSignature` et `author`). **L1b** : `providers.setKey` appelé en imbriqué depuis une méthode du noyau : aucune fuite, raison finale `secret`. **L9** : secret + chemin → `secret` ; octets + secret → `secret`. Mutations N1, N2, N3, N23 et N24 détectées | La règle repose sur le nommage (LP31-7) |
| **P31-2** (déclaration explicite, `external`, propagation) | **levé sous réserve** (test manquant : N5) | `dispatcher.ts:75,77,174`. **L2a** : une méthode du noyau appelle en imbriqué un module non déclaré qui écrit → fin `undeclared`. **L2b** : un appel imbriqué lancé sans attendre, après la fin, devient une nouvelle opération `undeclared` ; le parent reste correct. Mutations N4, N6 et N25 détectées ; **N5** (écrivain non déclaré jamais propagé) **non détectée** | La raison d'une transaction peut valoir `null` avant la propagation (L1b, L2a) : seule la fin d'appel fait foi (écrit en §5.1). Une lecture du poste imbriquée rend l'opération non capturable (L7, LP31-12) |
| **P31-3** (gardes et filtres en `control`, `outsideOperation`, `notices`, `error`) | **levé sous réserve LP31-1** | `dispatcher.ts:204-226`. **L3a** : écriture d'une garde après une attente, d'un filtre, et du crochet `onCallEnd` → toutes `outside-call`, une seule fin (`tx:1`). **L3c** : vrai module `access`, mode équipe, **pendant un rejeu** : `FORBIDDEN`, trace `outside-call`, aucune fin. **L11** : garde qui écrit puis lève → `outside-call`, aucune fin. **L10** : `error: FORBIDDEN` dans la fin d'appel. N7 détectée ; **N8** (filtres hors `control`) et **N15** (`error` jamais transmis) **non détectées** | Un appel d'API imbriqué lancé depuis une garde repasse dans l'opération (LP31-1) |
| P31-4 (contexte après l'appel) | **levé sous réserve LP31-3** | `dispatcher.ts:177` ; `call-context.ts:89-99`. **L13** : écriture tardive après un rejeu → `outside-call`, compte « Profil a », heure locale, identifiant non imposé. **L4** : `outsideOperation` asynchrone reste hors opération après l'attente, puis on revient dans l'opération. Même comportement sous Node 22 et 24. N10 et N16 détectées ; **N9** (`op.ended` dans `session.actor`) **non détectée** | `outsideOperation` dans une transaction ouverte n'en sort pas (LP31-3) |
| P31-5 (garde réelle au rejeu) | **transmis (K), formulation à compléter** | §5.1 ligne 159. **L3c**, premier essai : un rejeu par « Lou », sans rôle, est **accepté** quand le poste a choisi l'administrateur. Le défaut est toujours ouvert, comme prévu | §5.1 ne nomme que la garde. Il faut aussi nommer `filterResult` et `recordDenial`, et signaler l'heure d'origine en phase `control` (LP31-4) |
| P31-6 (rejeu non atomique) | **transmis (K), correctement formulé** | §5.1, « Rejeu non atomique » | `expectedTransactions` n'est pas ajouté : K fait lui-même le contrôle. `transactions` compte aussi les transactions sans historique (`changes`) |
| P31-7 (horodatages) | **levé sous réserve LP31-4** | `session.ts:107`. Test « heure imposée » ; N13 détectée. **L3d** : en `control`, `now()` rend l'heure d'origine | `at` n'est pas validée |
| P31-8 (chemins locaux, `workspace.rename`) | **levé** (limite écrite) | Les 25 méthodes de §5.1 sont identiques à la sortie du test. `capture.ts:42-45` et §5.1 pour `workspace.rename` | — |
| P31-9 (ports contournables) | **levé sous réserve** | Limite organisationnelle écrite (§5.1). M11 détectée. **N22 non détectée** : le test « voit les contournements connus » recopie ses propres expressions régulières, il ne vérifie donc pas la liste réellement utilisée | Par lecture des motifs, trois contournements restent invisibles : `const { dispatcher } = ctx.app`, `Object.assign(session, { writeAuthorizer: … })`, et `ctx.app.registerHandlers(…, { override: true })` sur une méthode du noyau (elle garde l'attribution `core`) |
| P31-10 (divergence) | **levé sous réserve** (identifiants non typés, choix accepté) | `session.ts:157`, `dispatcher.ts:179`. N11 détectée | Les types des entités créées se lisent dans `notices` |
| P31-11 (écritures sans `record()`) | **levé** | `session.ts:194,238`. N14 et N26 détectées. Instrumentation ci-dessus | Effet de bord : des lectures deviennent des opérations (LP31-5) |
| P31-12 (session de fin) | **levé sous réserve** (non testé) | `backend-app.ts:121-125`, par lecture. **N12 non détectée** | Si la session est fermée, la fin est ignorée : K verra une opération sans fin |
| P31-13 (P3-2 : couverture) | **levé sous réserve LP31-6** | Test des 16 écritures ; M3, M8, N21 (`typeKey` de `links.delete`) et N27 détectées ; **N19** (`items.restore`) et **N20** (`projects.update`) **non détectées** | Nature coopérative écrite (§5.1). Les écritures de `MethodService` ne sont pas couvertes |
| P31-14 (motifs d'annulation) | **levé sous réserve LP31-9** | `imports/service.ts:608-628`. N17 détectée ; **N18** (refus des lignes « mises à jour ») **non détectée**. **L6** : 1 500 appels de la décision par liste d'un lot de 1 500 lignes, 13 ms avec une décision triviale comme sans décision | — |
| P31-15 (M) | **transmis (M), formulation partielle** | §5.1 : « simulation dans `runServiceOperation`, garder `FORBIDDEN` » | Manquent l'isolement de chaque ligne (points de reprise) et le compte qui a configuré la politique. Ajouter LP31-2 |
| P31-16 (clés imbriquées, coût) | **levé** | Parcours `deepKeys` de tout le contrat : aucun chemin ni secret imbriqué | Coût mesuré ci-dessus (+5 à 10 % en lecture) |
| P31-17 (types, `events`) | **levé** | `capture.ts:31` et `types.ts:165` (`string`) ; `core/index.ts:29` (`reproducedTables: ['events']`) | — |

## 3. Nouveaux constats

| Id | Gravité | Constat et preuve (faits vérifiés) | Correction proposée |
|---|---|---|---|
| **LP31-1** | **réserve** (K, point 1 ; P31-3) | Un appel d'API imbriqué lancé depuis une garde ou un filtre (phase `control`) repasse en phase `handler` et rejoint l'opération. `dispatcher.ts:147-148` ne regarde pas `parent.phase`. **L3b**, appel direct : l'objet créé par la garde est compté (`txIndex 0`, `createdIds` : 1), fin `tx:2`. **Au rejeu**, cet objet prend **l'identifiant imposé** (`guardItemTookImposed: true`), puis la fin donne `{ok:false, tx:1}` : c'est exactement le symptôme de P31-3. La garde réelle d'`access` n'appelle pas l'API (`access/index.ts:55-65`) : le défaut est latent, mais §5.1 affirme sans exception que ces écritures sont hors opération | Un appel imbriqué hérite de `phase: parent.phase` (ou est refusé depuis `control`), et un test couvre ce cas |
| **LP31-2** | **réserve** (M, point 7) | `session.outsideOperation(fn)` fait sortir de l'**opération de service** : les écritures faites dedans échappent à la décision. `call-context.ts:98` (`storage.exit`) ; `session.ts:263`. **L12** : `{"direct":"Refus sonde L12.","outside":"permis","items":["Via outsideOperation"]}` | `runOutsideCall` garde `service` (cadre `{operation: null, service, phase: 'handler'}`), ou la limite est écrite, avec un test |
| LP31-3 | mineur | `outsideOperation` appelée dans une transaction ouverte n'en sort pas : `tx` fait `if (db.inTransaction) return fn()`. **L4** : la dernière transaction de l'opération contient 2 événements alors qu'un seul identifiant est noté ; l'objet créé « hors opération » aurait un identifiant différent sur chaque poste au rejeu | Lever une erreur dans ce cas, ou écrire la limite en §5.1 |
| LP31-4 | mineur (K) | En phase `control` d'un rejeu, `now()` rend l'heure d'origine et `actor` le compte auteur. La trace locale d'un refus est donc datée du passé (**L3c** : `at 2026-01-02T03:04:05.000Z`, auteur Lou). `CaptureTransaction.at` est documenté « Heure du poste » (`types.ts:127`), ce qui est faux pendant un rejeu. `ReplayRequest.at` n'est pas validée | Choix technique réversible pour K ou la coordination : `now()` ne rendrait l'heure d'origine qu'en phase `handler`. Corriger la documentation, valider le format ISO |
| LP31-5 | mineur (K) | Conséquence de P31-11 : `phases.overview` et `projects.closureOverview` alignent les phases (`phases.ts:89-105`) sans historique et deviennent des opérations capturables. **L5** : `{"m":"phases.overview","u":null,"ev":0,"ch":4}` et fin émise. Cela arrive seulement pour un projet ancien ou dont la méthode a changé. L'effet est idempotent (`INSERT OR IGNORE`) | Écrire ce cas en §5.1 ; K le tolère ou le filtre |
| LP31-6 | mineur (documentation) | `MethodService` : 8 transactions, aucun `authorizeServiceWrite`. Ces écritures portent sur `method_versions`, table répliquée. Elles sont atteignables dans une opération de service par un appel imbriqué, puisque `service` est hérité (`dispatcher.ts:148`), par exemple `methods.deprecate` et `reinstate` appelés par les extensions. Or §5.1:189 dit « toutes les écritures des services du noyau » | Couvrir ces écritures, ou écrire l'exception (définitions de l'espace) |
| LP31-7 | mineur | La règle des secrets repose sur le nommage. **L9** : `connectors.update {key:'sk-…'}` donne `external` et les paramètres sont transmis ; `{config:{password}}` n'est pas vu. Le contrat est propre aujourd'hui (L1a) | Marquer les secrets dans le schéma (champ explicite vérifié par le test), ou ajouter une liste de contrôle en revue |
| LP31-8 | mineur (tests) | 9 mutations non détectées sur des comportements corrigés : N5, N8, N9, N12, N15, N18, N19, N20, N22. Le test « contournements connus » est tautologique | Ajouter des tests ; les sondes L2a, L3a, L10 et L13 sont prêtes à reprendre |
| LP31-9 | mineur | `revertRefusal` ne demande pas la même décision que l'annulation réelle : le sujet est calculé sans formules ni `applyFieldPatch`, et la décision est demandée même quand la ligne ne changerait rien (le réel la saute si `changes.length === 0`, `items.ts:229`). Coût : une décision par ligne à chaque liste ou lecture d'un lot | Même simulation que P31-15, ou écrire la limite |
| LP31-10 | mineur | `STATUS_METHODS[action]!` (`phases.ts:46,342`) avec `action: string`. C'est sûr aujourd'hui (3 clés, 3 appelants), mais un nouveau statut transmettrait `undefined` sans erreur de typage | Typer `action` comme une clé de `STATUS_METHODS` |
| LP31-11 | mineur (documentation) | `COLLABORATION.md:135` cite `docs/chantiers/revues/…` au lieu de `docs/chantiers/controle/revues/…`. P31-5 est à compléter (voir plus haut) | Corriger |
| LP31-12 | information | La propagation est prudente : une lecture imbriquée du poste (`app.info`) rend l'opération `station` (**L7**). Latent : le noyau ne fait aucun appel imbriqué aujourd'hui. **Hypothèse non exécutée** : sur la branche N, le planificateur, armé hors appel, ferait de chaque `proposals.create` du courtier une opération du noyau capturable, alors qu'un `extensions.run` manuel est `undeclared` | K et N doivent en être informés |

## 4. Mutations (4 fichiers de tests indiqués)

**Détectées, 23** :
- M2, M3, M8, M11, M12 ;
- N1 (ordre des raisons), N2 (`PARAMS_WITHHELD` vidé), N3 (paramètres retenus seulement dans les transactions) ;
- N4 (propagation retirée), N6 (lecture non déclarée propagée) ;
- N7 (`control` retiré des gardes), N10 (`op.ended` ignoré dans `currentOperation`), N11 (`diverged` non posé) ;
- N13 (heure imposée ignorée), N14 (`changes` ignoré), N16 (`outsideOperation` sans effet) ;
- N17 (`revertRefusal` toujours permis), N21 (`typeKey` retiré de `links.delete`) ;
- N23 (suffixes de `SECRET_PARAM` oubliés), N24 (motif `*.nom` retiré), N25 (`undeclared` retiré) ;
- N26 (`notices` vidées), N27 (contrôle de `phases.plan` retiré).

**Non détectées, 9** :
- N5 (écrivain non déclaré imbriqué jamais propagé) ;
- N8 (`control` retiré des filtres) ;
- N9 (`op.ended` jamais lu dans `session.actor`) ;
- N12 (`op.session` ignorée) ;
- N15 (`error` jamais transmis à la fin d'appel) ;
- N18 (refus des lignes « mises à jour » ignorés à l'annulation) ;
- N19 (contrôle de `items.restore` retiré) ;
- N20 (contrôle de `projects.update` retiré) ;
- N22 (motif `['dispatcher']` retiré et contournement ajouté).

Les 5 mutations de la première revue (M2, M3, M8, M11, M12) sont désormais toutes détectées. Chaque mutation a été restaurée depuis une copie ; le worktree était propre à la fin.

## 5. Ce que K et M doivent savoir

**K (points 1 à 4)**
- Décider sur `CaptureCallEnd` (raison finale et `error`), jamais sur l'`uncaptured` d'une transaction : il peut valoir `null` avant la propagation.
- Ne pas s'appuyer sur `error` ni sur les filtres en `control` sans ajouter ses propres tests : N15 et N8 ne sont pas couvertes.
- Le crochet `onTransaction` s'exécute dans l'opération. Ne jamais y appeler `newEntityId()` : **L8** donne `CONFLICT` au rejeu. Écrire le journal avec `newId()`.
- Garde et trace des refus : écrire directement (`s.tx`), jamais par un appel d'API imbriqué (LP31-1).
- P31-5 : dans `check`, `filterResult` et `recordDenial`, décider pour `session.actor` quand `callInfo().replayed`. En phase `control` d'un rejeu, `now()` vaut l'heure d'origine (LP31-4).
- `outsideOperation` : ne pas l'appeler dans une transaction ouverte (LP31-3). Armer la boucle de synchronisation hors appel. Le fonctionnement est vérifié sous Node 24.21.0 (Electron 44).
- Rejouer en C3 seulement les opérations à une transaction. Une opération sans fin (poste arrêté, ou session fermée : P31-12) est interrompue. Tenir l'ensemble des opérations appliquées.
- Fournir `ReplayRequest.at`. Ne jamais copier `events`.
- Des lectures peuvent arriver comme opérations (LP31-5).
- Aujourd'hui, seul le noyau est capturable.
- Aucune branche n'utilise `setUncapturedMethods` : rien à adapter.

**M (point 7)**
- Faire les écritures dans `runServiceOperation`, **sans** `outsideOperation` à l'intérieur (LP31-2).
- Faire tourner la simulation dans `runServiceOperation`, garder `FORBIDDEN`, isoler chaque ligne et garder le compte qui a configuré la politique (P31-15).
- Les méthodes des connecteurs et des fournisseurs restent `undeclared`. Leurs 8 méthodes à secret sont couvertes. Tout nouveau secret doit suivre la règle de nommage (LP31-7).
- Passer à `newEntityId()` avant de déclarer la réplication.
- Les écritures des définitions (`methods.*`) ne passent pas par la décision (LP31-6).

## 6. Séparation des natures

- **Faits vérifiés** : toutes les commandes et sorties ci-dessus, les sondes L1 à L13, l'instrumentation, les mutations, les fusions, et les lectures de code citées avec leurs lignes.
- **Hypothèses** :
  - LP31-12, second volet : planificateur de N et contexte des rappels du courtier, non exécuté.
  - Les contournements de P31-9 sont établis par lecture des expressions régulières, sans essai.
  - L'échec `formats-robustesse-7` dans la fusion N est dû à la charge : le test passe seul, mais ce n'est pas prouvé autrement.
- **Propositions** : la colonne « Correction proposée ». Ce sont des choix techniques réversibles de la coordination ou de K ; aucun ne relève d'une décision du propriétaire.

**Verdict : levée sous réserves (listées).** Réserves : LP31-1 (appel d'API depuis une garde), LP31-2 (`outsideOperation` fait sortir de l'opération de service), LP31-8 (9 mutations non détectées sur les corrections). Le reste est mineur (LP31-3 à LP31-7, LP31-9 à LP31-12), plus deux compléments de formulation à transmettre : P31-5 pour K, P31-15 pour M.

## Traitement des réserves (coordination, 2026-09-29)

Corrections faites dans le commit qui publie ce rapport (message « Réserves de la levée de P3-1 et P3-2 traitées »).

| Réserve | Traitement | Preuve |
|---|---|---|
| **LP31-1** | Un appel imbriqué hérite de la phase de son parent : lancé depuis un contrôle ou un filtre, il reste hors de l'opération (aucun identifiant imposé consommé, aucune propagation de raison) | test « appel d'API lancé depuis un contrôle » ; mutation détectée |
| **LP31-2** | `runOutsideCall` garde l'opération de service en cours (cadre sans opération, même `service`) | test « `outsideOperation` garde l'opération de service » ; mutation détectée |
| LP31-3 | `outsideOperation` dans une transaction ouverte : erreur | même test ; mutation détectée |
| LP31-4 | `session.now()` rend l'heure d'origine dans le gestionnaire seulement (contrôles : heure du poste) ; `ReplayRequest.at` validée (ISO 8601 UTC, sinon `VALIDATION`) ; documentation de `CaptureTransaction.at` corrigée | test « rejeu : heure d'origine dans le gestionnaire seulement » ; 2 mutations détectées |
| LP31-5, LP31-6, LP31-7, LP31-9, LP31-12 | Limites écrites dans `COLLABORATION.md` §5.1 (lectures qui écrivent, définitions `methods.*` hors décision, règle de nommage des secrets, approximation de la décision à blanc de l'annulation, propagation prudente et journal de K) | §5.1 |
| **LP31-8** | Tests ajoutés pour N5, N8, N9, N15, N18, N19, N20, N22 (test statique : la liste réellement appliquée, étendue à la déstructuration, `captureHook` / `writeAuthorizer` sous toute forme, `registerHandlers`) ; N12 (session de fin) reste vérifié par lecture seulement : la seule façon de l'observer (changer d'espace pendant un appel) ferme la session et supprime la fin dans les deux cas | 8 mutations sur 9 désormais détectées (N12 exclue) |
| LP31-10 | `STATUS_METHODS` typé (`as const`), paramètre `action` limité à ses clés | `tsc` |
| LP31-11 | Chemin de la revue corrigé dans §5.1 ; P31-5 complété (`check`, `filterResult`, `recordDenial`) | §5.1 |
| P31-15 (M) | Complément transmis à M : isoler chaque ligne, garder le compte qui a configuré la politique, aucune `outsideOperation` dans une opération de service | livraison à M |

Mutations rejouées après ces corrections (`capture-precablage`, `capture-declarations`) : **13 sur 13 détectées**
(N5, N8, N9, N15, N18, N19, N20, N22 et une par correction LP31-1 à LP31-4).
