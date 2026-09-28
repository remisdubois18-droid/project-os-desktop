# Revue indépendante — chantier N, relance 5 (dernière) de la mission 2 (M2R5)

Relecteur indépendant, en lecture seule sur le dépôt principal. Moment C ciblé (procédure
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Rédigé le 2026-09-28.

## Contexte de la revue

- **Tête examinée** : `origin/claude/chantier-n-extensions-code` = **`36d2ed1`** (relance 5 et bilan de la mission 2,
  20:23Z). Inchangée entre le premier `git fetch origin` (20:25Z) et le dernier (21:22Z) : N n’a rien poussé d’autre.
- **Commits de N depuis l'intégration de la relance 4** (`dd14b9d`, assemblage `cdc59c5`) :
  - `fb4369c` : accusé de réception de LIV-20260928-2015-N, fusion de `cdc59c5` (fiche seule) ;
  - `36d2ed1` : relance 5 (M2R4-N-1 à M2R4-N-3) et bilan de la mission 2.
- **Relance seule** (`git diff fb4369c 36d2ed1`) : **9 fichiers, +270/−7** : `sandbox-page.ts` (boucle du nom, export
  de `WORKER_PRELUDE`), `extensions-host.spec.ts`, harnais `host-harness/main.ts`, `extensions-x3-securite.test.ts`,
  `erreur-illisible.js` (nouveau), `parametres.js`, `extensions-code.test.ts` (unitaire), `extensions-prelude.test.ts`
  (nouveau), fiche.
- **Assemblage** : `b4aaa31` (relance 6 de M intégrée, message de la coordination ; aucun fichier de N) au moment de la
  fusion à blanc ; puis **`eb4d777`** (20:3xZ : revue L publiée, `ECARTS.md`, `LIVRAISONS.md` ; documents seuls).
- **Fusion à blanc complète** (`git merge --no-edit 36d2ed1` sur `b4aaa31`, copie détachée `/home/user/rv-n-m2r5`,
  commit local `3dc0d97`, rien poussé) : sans conflit, arbre **`c80e6a9`** = `git merge-tree --write-tree b4aaa31
  36d2ed1`. Elle sert au parcours non root, à `npm run verify`, à `--repeat-each=10` et au contrôle des chevauchements.
  Avec `eb4d777` (documents seuls) : `git merge-tree` code 0, arbre `5b2a899` (consigne de la coordination :
  `merge-tree` et contrôle suffisent ; le contrôle `--chantier N` a d'ailleurs pris `eb4d777` pour référence).
  Puis **`a689ae5`** (relance 6 de K intégrée ; message de la coordination ; aucun fichier de N) : `git merge-tree` code 0,
  arbre `af834fa` ; contrôle des chevauchements (`--statique`, `--chantier N`) sur une copie de `a689ae5` : code 0 ;
  `verify` et e2e non rejoués sur `a689ae5` (consigne de la coordination).
- **Copies de travail**, toutes supprimées à la fin :

  | Copie | Contenu | Usage |
  |---|---|---|
  | `/home/user/rv-n-m2r5` | fusion `b4aaa31` + `36d2ed1` | parcours non root (point 4), `verify`, `--repeat-each=10`, chevauchements |
  | `scratchpad/rv-n-m2r5-essais` | tête `36d2ed1` + essais du relecteur | 52 essais rejoués ; 7 nouveaux (V8′, W1 à W6) ; mutations vitest ; correction proposée essayée |
  | `/home/user/rv-n-m2r5-mut` | tête `36d2ed1` + ajout au harnais + 13 scénarios | 13 scénarios dans l'hôte isolé réel ; mutations (e2e non root) |
  | `/home/user/rv-n-m2r5-out` | dossier à moi (droits 1777) | résultats du harnais sous l'utilisateur `ubuntu` |
  | `scratchpad/rv-n-m2r5-asm` | assemblage `a689ae5` | contrôle des chevauchements sur `a689ae5` |

  Le dossier principal `/home/user/project-os-desktop` n'a pas été modifié par la revue (seuls `git fetch origin` et
  l'ajout puis le retrait des copies détachées).

## Verdict

**Intégrable avec réserves écrites.**

- **Chevauchements** (P-3) : **aucun chevauchement trouvé**.
- **Bilan** : 0 bloquant, 0 majeur, **2 mineurs** (réserves écrites), 2 informations.

Ce qui est acquis (résultats vérifiés) :

- **M2R4-N-1 fait** : le nom est vérifié par une boucle sur `charCodeAt` capturé (`sandbox-page.ts:76-85`), sans
  expression régulière. Remplacer `RegExp.prototype.exec`, `test`, `@@match`, `@@replace`, `@@search`, `@@split`,
  `String.prototype.charCodeAt`, `codePointAt`, `Function.prototype.call`, `apply`, `bind`, `Reflect.apply`, redéfinir
  `call` ou le prototype de la fonction capturée, passer un `Proxy` : **aucun nom hors motif ne passe `pos.call`** —
  prélude livré sous `node:vm` (W1 : 17 noms × 5 contextes = 85 refus) **et hôte isolé réel non root**
  (`contournements` : 85 refus ; `exec_nom`, `exec_gros` : refusés avant l'envoi, là où la relance 4 les envoyait).
  L'ancien essai V8 (constat M2R4-N-1) échoue sur la tête exactement à l'assertion du constat.
- **M2R4-N-2 fait** : **S3, S4, S8, T3, T4, T7, T9, T11, T12 détectées par les tests de N** (les 9).
- **M2R4-N-3 fait** (choix de N) : `tests/unit/extensions-prelude.test.ts` ; **aucune mutation n'est plus vue
  seulement par l'e2e non root** : toutes celles que l'e2e de N détecte, le vitest de N les détecte aussi.
- **Aucun contournement du bac à sable ni de l'accord ; rien ne sort** : le jeton reste inobservable (W4 ; hôte réel
  `jeton`), un message forgé est refusé par le courtier (`malformed`, `token`) et tracé assaini, l'hôte arrête le
  processus au-delà de 64 Kio ; `Map`, `Error`, `Promise` remplacés : auto-nuisance seule (W5, `map_error`).
- **Parcours non root** (point 4) : **2 réussis** (49,0 s) sur la fusion ; `uid` 1000, `noSandbox` faux, contrôles
  d'isolation vrais.
- `npm run verify` sur la fusion `b4aaa31` + `36d2ed1` : **code 0** ; 112 fichiers réussis, 1 ignoré ; **1218 tests réussis**, 4 ignorés ; **61 e2e réussis**, 1 ignoré. `extensions-x3.spec.ts --repeat-each=10` : **20 sur 20**. Aucun échec, rien rejoué. Migrations figées ; aucune dépendance ; ni `src/main/main.ts` ni fichier d'un autre responsable.
- **Mutations** : 22 (9 reprises, 13 nouvelles) ; **16 détectées par les tests de N** (les 9 reprises, 7 nouvelles) ;
  6 survivent (M2R5-N-2), toutes détectées par le relecteur.

Réserves écrites (mineurs, sans effet sur la sécurité démontrée) : **M2R5-N-1** (le message de fin se réécrit par
`Object.prototype.toJSON` : un message forgé atteint l'hôte hors de `pos.call` ; la fiche dit « aucun moyen trouvé ») ;
**M2R5-N-2** (6 mutations de la boucle du nom survivent : la règle est écrite deux fois sans test qui les lie).

## Points demandés

| Point | Demande | Fait ? | Preuve (lecture) | Preuve (exécution) |
|---|---|---|---|---|
| M2R4-N-1 | capturer `exec` ou boucle sur `charCodeAt` capturé ; remplacement de `exec` et `test` dans `parametres.js` ; fiche corrigée (`:482-485`) | **oui** (boucle) ; fiche corrigée pour `exec`, mais sa « Limite » reste inexacte (M2R5-N-1) | `sandbox-page.ts:76-85`, `:111` ; `parametres.js:30-35` ; `extensions-prelude.test.ts:81-106` ; `extensions-host.spec.ts:204` ; fiche `:482-489` | e2e non root de N (`regexp`) ; relecteur : V8 échoue à l'assertion du constat, V8′, W1 (vm), `exec_nom`, `exec_gros`, `contournements` (hôte réel) ; T7 et U13 détectées par N |
| M2R4-N-2 | tests qui détectent S3, S4, S8, T3, T4, T7, T9, T11, T12 | **oui** | `extensions-x3-securite.test.ts:554-557` ; `extensions-code.test.ts:464-482` ; `parametres.js:11-19` ; `erreur-illisible.js` ; `extensions-host.spec.ts:203-217` ; `extensions-prelude.test.ts:50-111` | les 9 détectées par N (tableau « Mutations ») |
| M2R4-N-3 (au choix) | test unitaire du prélude | **fait** | `extensions-prelude.test.ts` (4 essais ; `WORKER_PRELUDE` exporté, `sandbox-page.ts:66`) | T3 à T12 et U1, U2, U4, U5, U7, U12, U13 détectées par le vitest de N ; aucune par l'e2e seul |
| Bilan | fiche : fait, vérifié, limites, hors lot (X4, Windows, macOS), points ouverts | **oui, avec une affirmation contredite** | fiche `:1081-1124` | voir « Bilan de la mission 2 » ci-dessous ; limite « aucun moyen trouvé » contredite (M2R5-N-1) |

## Constats

### M2R5-N-1 — Mineur — Le message de fin se réécrit par `Object.prototype.toJSON` : un message forgé atteint l'hôte hors de `pos.call` ; la fiche dit « aucun moyen trouvé »

**Où** : `src/main/extension-host/sandbox-page.ts:103` (`const send = (message) => { try { post(stringify(message)); } …`),
`:144-145` (fin de l'exécution : `send({ kind: 'done', ok: true, result })`, `send({ kind: 'done', ok: false, error: { message: text } })`) ;
fiche `docs/chantiers/N-extensions-code.md:488-489` (ADR-N6) et `:1111-1112` (bilan, « Limites ») : « Limite : un code qui
atteindrait le canal autrement que par `pos.call` (aucun moyen trouvé) et dépasserait 64 Kio arrêterait son propre
processus. »

**Constat (démontré : prélude livré sous `node:vm`, W2, W3 ; hôte isolé réel, non root, bac à sable actif,
`tojson_fin*`)** : `JSON.stringify` est bien capturé, mais il consulte `toJSON` **sur l'objet sérialisé** ; l'enveloppe
du message de fin hérite d'`Object.prototype`, que le code de l'extension peut compléter. Le code de l'extension définit
`Object.prototype.toJSON` qui rend, pour l'objet `{ kind: 'done', … }`, un objet de son choix ; `send` envoie ce texte
tel quel.

| Essai | Résultat |
|---|---|
| W2 (vm) : `toJSON` rend `{ v: 1, kind: 'call', seq: 4242, token: 'jeton-forge', capability: 'Items.List\u001b[31m', params: {} }` | message « call » **envoyé** (102 octets), aucune fin |
| `tojson_fin` (hôte réel), même message avec U+202E, puis erreur non rattrapée 1,5 s après | courtier : `malformed` « Appel mal formé : il est refusé. » ; journal `"Items.List?[31m?"` (16 caractères, ASCII imprimable) ; exécution `failed` (« Uncaught Error: fin après le message forgé ») |
| `tojson_fin_params` (hôte réel) : nom `network.fetch`, paramètres de 60 045 octets (> 48 Kio, < 64 Kio) | message transmis au courtier (le code d'appel ne mesure pas ce chemin) ; refus `token` « Jeton de capacité inconnu ou d’une autre exécution » ; rien envoyé au réseau |
| `tojson_fin_gros` (hôte réel), W3 : message de 70 082 octets | l'hôte arrête le processus : « Message trop volumineux ou mal formé (65536 octets au plus, 262144 pour le résultat) : processus arrêté. » |
| W4 (vm), `jeton` (hôte réel) : setter `Object.prototype.token`, `toJSON` espion, `Map.prototype.set` espionné, accesseur `MessageEvent.prototype.data` redéfini | le jeton n'apparaît nulle part (seulement `projectId`, `resolve,reject` et le texte de la réponse `{"kind":"reply","seq":1,…}`) |

**Portée** : un seul message par exécution (celui de la fin), sans le jeton : le courtier le refuse (motif `zod` et
jeton comparé en temps constant, dans le processus principal) et le trace assaini ; la borne de l'hôte (64 Kio) tient.
Rien ne sort ; aucun accord contourné ; l'extension ne nuit qu'à elle-même (sa fin est perdue : l'exécution se termine
par sa propre erreur ou par la durée maximale). Mais l'affirmation écrite (« aucun moyen trouvé ») est contredite, et la
vérification du nom et de la taille par le code d'appel ne couvre pas ce chemin (nom hors motif et paramètres > 48 Kio
atteignent le courtier).

**Correction proposée** (au choix) : (a) enveloppes du prélude sans prototype : `send({ __proto__: null, kind: 'done', ok:
true, result: … })` et `send({ __proto__: null, kind: 'done', ok: false, error: { __proto__: null, message: text } })`
(`:144-145` ; de même `:103` et `:142` par cohérence) — **essayé par le relecteur sous `node:vm`, pas dans l'hôte réel** :
W2 et W3 échouent comme attendu (fin normale, aucun message forgé), les 16 autres essais du prélude (dont les 4 de N)
réussissent (`gen/revue-m2r5-N-proposition-proto.log`) ; ou construire le texte par concaténation comme pour `call`
(le résultat sérialisé une fois, vérifié `string`) ; ajouter un essai (unitaire et hôte réel) ; ou (b) écrire la limite
exacte à `:488-489` et `:1111-1112` : « le code de l'extension peut réécrire le message de fin (`Object.prototype.toJSON`)
et envoyer ainsi un message de son choix, un seul, hors des contrôles du code d'appel ; sans le jeton, qu'il ne peut pas
lire, le courtier le refuse (`malformed` ou `token`) et le trace assaini ; au-delà de 64 Kio, l'hôte arrête le
processus ».

### M2R5-N-2 — Mineur — Six mutations de la boucle du nom survivent aux tests de N (démontré par mutation)

**Où** : `sandbox-page.ts:78-85` (règle écrite en boucle) et `src/core/extensions/permissions.ts` (`CAPABILITY_NAME_PATTERN`,
courtier) : la même règle est écrite deux fois, et `sandbox-page.ts` n'importe plus le motif ; aucun test ne les lie.

| Mutation | Effet | Tests de N | Relecteur |
|---|---|---|---|
| U3 | « { » admis (`c <= 123`) | survit | détectée (W1, W6 ; `contournements`) |
| U6 | « - » au lieu de « _ » | survit | détectée (V4, W1, W6 ; `contournements`) |
| U8 | dernier caractère non vérifié | survit | détectée (V4, W1, W6 ; `contournements`) |
| U9 | premier caractère non vérifié | survit | détectée (W1 ; `contournements`) |
| U10 | « : » admis (`c <= 58`) | survit | détectée (W1, W6 ; `contournements`) |
| U11 | « ` » admis (`c >= 96`) | survit | détectée (W1, W6 ; `contournements`) |

**Cause** : les noms éprouvés par N commencent tous par un caractère interdit (`Items.List`) ou contiennent un caractère
largement hors plage (contrôle, émoji) ; aucun nom au premier caractère valide et au dernier interdit, aucun caractère
voisin des plages (`/`, `:`, `` ` ``, `{`, `-`).

**Portée** : aucune sur la sécurité (le courtier applique le motif et refuse `malformed`) ; seul le refus clair avant
l'envoi peut dériver du motif sans qu'un test le voie.

**Correction proposée** : un essai d'équivalence comme W6 du relecteur (boucle du prélude ⇔ `CAPABILITY_NAME_PATTERN`
pour les 65 536 unités de code et les longueurs 0, 1, 64, 65 : **détecte U1 à U8, U10 à U12**) et des noms dont un seul caractère est interdit, au début ou à la fin :
`Items.list` (U9), `items.lisT` (U8).

### M2R5-N-3 — Information — Bilan de la mission 2 : précisions

Voir « Bilan de la mission 2 » ci-dessous. Hors M2R5-N-1 : « e2e de l'interface (X3, 10 sur 10 répétés) » =
`--repeat-each=10`, soit 20 passages de 2 essais ; « paramètres cycliques » (T12) ne sont éprouvés qu'en unitaire ; le
message `lost` n'est provoqué qu'en unitaire (essais U10 et U12 du relecteur, test « reprise sans mesure » de N), jamais dans l'hôte réel ; ces points
peuvent être écrits tels quels. Aucune action obligatoire.

### M2R5-N-4 — Information — `WORKER_PRELUDE` exporté pour le test

**Où** : `sandbox-page.ts:66`. Le test de N exécute la chaîne source ; la page livrée l'embarque par
`JSON.stringify(WORKER_PRELUDE)` (`:166`) : même texte (les essais du relecteur l'extraient de `bootstrapUrl()` et
donnent les mêmes résultats). Export sans autre usage que le test ; aucune action.

### Remarques (sans constat)

- `Object.defineProperty(String.prototype, 'length', …)` est refusé (`TypeError`) ; redéfinir `call` ou le prototype de
  `String.prototype.charCodeAt` d'origine est sans effet (la fonction liée garde sa cible) : W1, `contournements`.
- `Map.prototype.set` remplacé : l'appel échoue sans rien envoyer ; `Error` remplacé : refus sans envoi (l'erreur rendue
  devient illisible pour l'extension) ; `Promise` remplacé : sans effet (référence capturée) — W5, `map_error`.
- Nom `Proxy` dont `Symbol.toPrimitive` change à chaque lecture : lu **une** fois ; objet sans primitive
  (`toString` rend un objet `String`, `valueOf` un objet) : « Nom de capacité illisible ».

## Bilan de la mission 2 (fiche `:1081-1124`) — contrôle affirmation par affirmation

| Affirmation de la fiche | Vérification | Résultat |
|---|---|---|
| Fait, intégré relances 1 à 4, relance 5 sur la branche | `STATUS.md` UC-38 (« relances 1 à 4 de la mission 2 intégrées (`dd14b9d`) ») ; registre `UC38.extensions-x3` | **exact** |
| `data.write` = propositions de création, source fixée, autres écritures `write_refused` | courtier (`REFUSED_WRITE_CAPABILITIES`, `proposals.create`) ; registre ; e2e non root (proposition créée, écritures refusées) | **exact** |
| `files.choose` : 512 Kio, 3 choix, 120 s, refus liens, spéciaux, `/proc`, `/sys`, `/dev`, fichiers de l'espace et des réglages ; durée suspendue, calcul compté | `permissions.ts:157-163` (`CHOSEN_FILE_MAX_BYTES`, `CHOSEN_FILES_PER_RUN`, `CHOICE_WAIT_MAX_MS`) ; `broker.ts` (`SYSTEM_PSEUDO_DIRS`) ; e2e : choix de 12 s réussi (`extensions-host.spec.ts:174`) | **exact** |
| `network.hosts` : 20 requêtes, corps 32 Kio, paramètres 48 Kio, adresse contrôlée à la connexion, `addresses.ts` unique | `permissions.ts:167-179` ; `CONTRACTS.md` (lignes du 2026-09-28) | **exact** |
| Plafond (R-29) par `scopeContains` ; interface ; modèles (`templateExtensions()` de L) | registre, `CONTRACTS.md`, `STATUS.md` | **exact** (non rejoué par cette revue au-delà de `verify`) |
| Vérifié : Linux non root (proposition, refus, choix de 12 s, calcul sans fin arrêté, bornes, erreur illisible, processus détruits, aucune fuite) | parcours non root du relecteur : 2 réussis ; spec `:146-242` | **exact** |
| Vérifié : e2e de l'interface « X3, 10 sur 10 répétés » | `--repeat-each=10` : **20 réussis** (2 essais × 10) | exact sur le fond ; « 10 sur 10 » = 10 répétitions des 2 essais (M2R5-N-3) |
| Vérifié : Cloud en root, échec explicite sans repli | premier essai de `extensions-host.spec.ts` réussi sous root (3,1 s) | **exact** |
| Limites : usage des données réseau, dialogue ouvert, espaces connus, mesure du calcul par Electron | lecture (fiche, `deadline.ts:1-8`) | **exact** |
| Limites : « un code qui atteindrait le canal autrement que par `pos.call` (aucun moyen trouvé) » | W2, W3 ; hôte réel `tojson_fin*` | **contredit** (M2R5-N-1) |
| Hors lot : X4, reste de X3 (`ui.panel`, `schedule`), EC-47, EC-46 ; Windows et macOS non activés, rien vérifié | `EXTENSIONS_CODE.md:145-149` (« X3, partie 2 et X4 à venir ») ; `ECARTS.md` EC-40, EC-46, EC-47 ; fiche `:105` | **exact** ; on peut ajouter « écritures autres que la création (modification, transition, suppression) par le noyau » au reste de X3, que la fiche n'écrit qu'en « Fait » (`write_refused`) |
| Points ouverts : aucune demande au coordinateur en attente ; mutations vivantes renvoyées à cette revue | registre, `LIVRAISONS.md` | **exact** ; à compléter par M2R5-N-1 et M2R5-N-2 |
| Compte rendu : `npm run verify` 1216 réussis, 4 ignorés (112 fichiers) ; 61 e2e, 1 ignoré | fusion du relecteur : 1218 réussis, 4 ignorés (112 fichiers, 1 ignoré) ; 61 e2e, 1 ignoré | **cohérent** (+2 essais de `recordings.test.ts` apportés par l'assemblage) |
| Compte rendu : parcours non root 2 réussis (`tester`) ; 0 `pos-host-*` ; `check-overlaps` 0 bloquant | relecteur : 2 réussis (`ubuntu`) ; 0 nouveau dossier ; 0 bloquant, 0 à examiner | **reproduit** |

## Essais

Fichier : `gen/essais-2026-09-28-mission2r5-N.test.ts.txt` (code exact exécuté ; 2295 lignes).

### Vitest (copie `rv-n-m2r5-essais`, tête `36d2ed1`)

| Essais | Objet | Résultat |
|---|---|---|
| 52 essais de M2R4-N (A1 à A10, N3, N5, D1, F1, M2-N-10, L5, C1 à C9, P1, P2′, Q1 à Q3 ; U1 à U13 ; V1 à V9) | rejoués **sans changement** | **51 réussis** ; **V8 échoue exactement à l'assertion du constat M2R4-N-1** (`Items.List` n'est plus envoyé : `malformed`) : preuve de la correction |
| **V8′** (nouveau) | `exec` remplacé (`() => ({})`, puis `() => null`) | majuscules, contrôles, 40 000 caractères refusés avant l'envoi ; `items.list` envoyé ; nom de 20 000 + 48 Kio : `malformed`, pas d'arrêt |
| **W1** | 17 noms hors motif (majuscules, ESC, 100 « X », `ı`, `ｉ`, U+200B, NUL final, demi-paire, espace, tiret, U+0301, `{`, `` ` ``, `:`, `/`, 65, vide) × 5 contextes (aucun remplacement ; `RegExp` : `exec`, `test`, `@@match`, `@@replace`, `@@search`, `@@split` ; `String.prototype.charCodeAt`, `codePointAt` ; `Function.prototype.call`, `apply`, `bind`, `Reflect.apply` ; `defineProperty`/`setPrototypeOf` sur la fonction d'origine, `Function.prototype.call` non inscriptible) ; `Proxy` ; objet sans primitive | **85 refus** « Nom de capacité invalide » ; `items.list` envoyé 5 fois ; `String.prototype.length` : `TypeError` ; `Proxy` lu une fois ; objet : « illisible » ; seul `items.list` envoyé |
| **W2, W3** (constat M2R5-N-1) | `Object.prototype.toJSON` réécrit la fin | voir M2R5-N-1 |
| **W4** | jeton observable ? | non |
| **W5** | `Map.prototype.set`, `Error`, `Promise` remplacés | rien d'envoyé hors des vérifications |
| **W6** (fichier `-b`) | boucle du prélude ⇔ `CAPABILITY_NAME_PATTERN` (65 536 unités de code, longueurs 0, 1, 64, 65) | **équivalents** (38 caractères admis ; 0 et 65 refusés, 1 et 64 envoyés) |
| 9 fichiers de N (tête) | | **158 réussis** |

### Hôte isolé réel, non root, bac à sable actif (copie `rv-n-m2r5-mut`, harnais complété)

Compte rendu du harnais : `uid` 1000, `noSandbox` faux, contrôles d'isolation vrais (processus dédié, seccomp-bpf,
filtres propres, `no_new_privs`, PID imbriqué, espaces de noms PID, utilisateur, réseau, racine isolée, API du Worker
retirées). Suite de N complète : **réussie** (44,0 s). Journal : `gen/revue-m2r5-N-harnais-BASE.log` ; résultats
`gen/revue-m2r5-N-harnais-BASE.json`.

| Scénario | Résultat |
|---|---|
| `bornes` (rejoué) | 6 formes (ASCII, émojis, contrôles, « é », « € », demi-paires) : 49 152 envoyés (`permission`), 49 153 refusés « (49153 octets en JSON ; 48 Kio au plus) » ; 12 300 émojis : « (49245 octets …) » |
| `noms` (rejoué) | vide, 65, majuscules, fin de ligne, contrôle, émoji, Symbol : invalide ; illisibles : illisible ; 64 × « x » et `undefined` : `unknown_capability` ; `toString`, `toPrimitive`, `Proxy` lus une fois |
| `globaux` (rejoué) | `String`, `charCodeAt`, `call`, `JSON.stringify` remplacés : « (120045 octets …) » ; `test` : invalide ; `toJSON` global : « (60002 octets …) » ; appel suivant traité |
| `exec_nom` (rejoué, constat M2R4-N-1) | **désormais** majuscules, contrôles, 40 000 caractères : refusés avant l'envoi ; journal : seulement l'appel suivant (`items.list`) |
| `exec_gros` (rejoué) | **désormais** refus « Nom de capacité invalide » (`failed`), plus d'arrêt du processus ; journal vide |
| `erreur_illisible`, `canal_direct` (rejoués) | « erreur illisible » ; `postMessage`, `onmessage` absents, `MessagePort.prototype.postMessage.call(self, …)` : « Illegal invocation » |
| `contournements` (nouveau, = W1) | **85 refus** avant l'envoi ; journal : 6 × `items.list` (5 contextes + `Proxy`) |
| `tojson_fin`, `tojson_fin_params`, `tojson_fin_gros` (nouveaux) | voir M2R5-N-1 |
| `jeton` (nouveau) | `MessageEvent` présent ; vus : `toJSON:projectId`, la réponse `{"kind":"reply","seq":1,…}` ; **jeton jamais vu** |
| `map_error` (nouveau) | `Map.prototype.set` : échec sans envoi ; `Error` : refus sans envoi ; `Promise` : sans effet ; journal : 2 × `items.list` |

## Mutations

Script : `gen/revue-m2r5-N-mutations.py` (mode `vitest` : 9 fichiers de N, 158 tests, et 4 fichiers du relecteur ; mode
`hote` : e2e « non root » de N, harnais du relecteur comparé à la base). Résultats : `gen/revue-m2r5-N-mutations-vitest.out`,
`gen/revue-m2r5-N-mutations-hote.out`, `gen/revue-m2r5-N-mutations-W6.out`, `gen/revue-m2r5-N-e2e-nonroot-*.log`,
`gen/revue-m2r5-N-harnais-*.json`. Base : N 158 réussis ; relecteur 57 réussis (+ V8 ancien, ignoré) ; e2e non root 1
réussi ; harnais de base.

| Mutation | Fichier | Effet | vitest de N | e2e non root de N | Relecteur |
|---|---|---|---|---|---|
| S3 (reprise) | `broker.ts` | journal non assaini | **détectée** (intégration, `controleSansNul`) | — | détectée (P2′, Q2) |
| S4 (reprise) | `broker.ts` | assainissement limité à C0 | **détectée** (intégration) | — | détectée (P2′, Q2) |
| S8 (reprise) | `deadline.ts` | reprise ne pose plus `lost` | **détectée** (unitaire, « reprise sans mesure ») | — | détectée (U10) |
| T3 (reprise) | `sandbox-page.ts` | paire de substitution = 6 octets | **détectée** (prélude : bornes) | **détectée** | détectée (V1 ; `bornes`) |
| T4 (reprise) | `sandbox-page.ts` | 2 octets comptés 3 | **détectée** | **détectée** | détectée (V1 ; `bornes`) |
| T7 (reprise, adaptée) | `sandbox-page.ts` | `charCodeAt` non capturé dans la boucle du nom (plus d'expression régulière) | **détectée** (prélude : noms) | **détectée** | détectée (V6, W1 ; `contournements`) |
| T9 (reprise) | `sandbox-page.ts` | absents non remplacés par `{}` | **détectée** (prélude : sans paramètres) | **détectée** (`sans`) | détectée (V2) |
| T11 (reprise) | `sandbox-page.ts` | erreur illisible non rattrapée | **détectée** (prélude) | **détectée** (`illegible`) | détectée (V9 ; `erreur_illisible`) |
| T12 (reprise) | `sandbox-page.ts` | contrôle « non sérialisables » retiré | **détectée** (prélude) | **détectée** (`fonction`) | détectée (V2) |
| U1 | boucle | borne haute 65 | **détectée** | survit | détectée (V4, W6 ; `contournements`) |
| U2 | boucle | borne basse retirée (nom vide envoyé) | **détectée** | **détectée** | détectée (V4, W6) |
| U3 | boucle | « { » admis | survit | survit | détectée (W1, W6 ; `contournements`) |
| U4 | boucle | majuscules et ``[\]^_` `` admis | **détectée** | **détectée** | détectée |
| U5 | boucle | « / » au lieu de « . » | **détectée** | **détectée** | détectée |
| U6 | boucle | « - » au lieu de « _ » | survit | survit | détectée (V4, W1, W6 ; `contournements`) |
| U7 | boucle | arrêt au premier caractère interdit, nom admis | **détectée** | **détectée** | détectée |
| U8 | boucle | dernier caractère non vérifié | survit | survit | détectée (V4, W1, W6 ; `contournements`) |
| U9 | boucle | premier caractère non vérifié | survit | survit | détectée (W1 ; `contournements`) |
| U10 | boucle | « : » admis | survit | survit | détectée (W1, W6 ; `contournements`) |
| U11 | boucle | « ` » admis | survit | survit | détectée (W1, W6 ; `contournements`) |
| U12 | boucle | seul le premier caractère vérifié | **détectée** | survit | détectée (V4, W6 ; `contournements`) |
| U13 | boucle | retour à l'expression régulière (relit `exec`) | **détectée** (prélude : `regexp`) | **détectée** (`regexp`) | détectée (V7, V8′, W1 ; `contournements`) |

Bilan : **22 mutations** (9 reprises de M2R4-N-2, dont T7 adaptée au nouveau code ; 13 nouvelles sur `git diff fb4369c
36d2ed1` hors documents, toutes dans la boucle du nom, seul code modifié hormis l’export de `WORKER_PRELUDE`) ; **16 détectées par les tests de N** (les 9
reprises, 7 nouvelles) ; **6 survivent** (U3, U6, U8, U9, U10, U11 : M2R5-N-2), toutes détectées par le relecteur.
**Aucune n'est vue seulement par l'e2e non root** : les 11 que l'e2e de N détecte, son vitest les détecte aussi
(M2R4-N-3 atteint) ; U1 et U12 ne sont vues que par le vitest. Aucun fichier muté n'est resté modifié (`git status` à
la fin de chaque mode : seuls les fichiers du relecteur ; l'interruption d'un premier lancement a laissé T3 appliquée
dans la copie `rv-n-m2r5-mut`, annulée par `git checkout` avant la relance complète).

## Chevauchements

- Les 9 fichiers de `fb4369c..36d2ed1` sont dans « Fichiers attribués » de N (fiche `:110-119` : `src/main/extension-host/**`,
  `tests/unit/extensions*.test.ts`, `tests/integration/extensions*.test.ts`, `tests/e2e/extensions*.spec.ts`,
  `tests/fixtures/extensions/**`, `tests/security/extensions/**`, fiche). **Ni `src/main/main.ts` ni fichier d'un autre
  responsable** ; ni `docs/conception/EXTENSIONS_CODE.md`, ni `docs/CONTRACTS.md`, ni `STATUS.md`.
- `node scripts/controle/check-overlaps.mjs --statique` (fusion `b4aaa31` + N ; copie de `a689ae5`) : code 0, **aucun
  chevauchement trouvé** (5 informations `FICHIER_PARTAGE` CH-08 et CH-33 connues, hors N).
- `node scripts/controle/check-overlaps.mjs --chantier N` (fusion, référence d'assemblage `eb4d777` au moment du
  contrôle ; copie de `a689ae5`, référence `a689ae5`) : code 0, **aucun chevauchement trouvé** (0 bloquant, 0 à
  examiner, 0 information ; N : 2 commits non intégrés, base commune `cdc59c5`).
- `git merge-tree --write-tree` de `36d2ed1` avec `b4aaa31` (`c80e6a9`), `eb4d777` (`5b2a899`), `a689ae5` (`af834fa`),
  K `da04e70`, L `6ff374c`, M `bc48a07` : code 0 ; aucun fichier commun entre `eb4d777..a689ae5` et la relance.
- **Migrations** : aucune migration modifiée ni ajoutée (`git diff fb4369c 36d2ed1` : aucun fichier de migration) ;
  `tests/unit/migrations-frozen.test.ts` réussi dans `npm run verify`.
- **Dépendances** : `package.json`, `package-lock.json`, `DEPENDENCIES.md` inchangés par N.

## Vérifications exécutées

| Commande (copie) | Résultat |
|---|---|
| `git fetch origin` (20:25Z, 20:31Z, 20:52Z, 21:20Z, 21:22Z) | N `36d2ed1` inchangée ; assemblage `cdc59c5`, `b4aaa31`, `eb4d777`, puis `a689ae5` |
| `git merge --no-edit 36d2ed1` sur `b4aaa31` (`/home/user/rv-n-m2r5`) | sans conflit ; arbre `c80e6a9` = `git merge-tree` |
| `node scripts/build.mjs && POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (fusion ; `chmod -R a+rX`) | **2 réussis** (49,0 s ; non root 42,0 s ; root 3,1 s) ; journal `gen/revue-m2r5-N-e2e-nonroot.log` ; `pos-host-*`/`pos-e2e-run-*` : 1 avant (autre revue), 1 après, 0 nouveau |
| `TMPDIR=/tmp npm run verify` (fusion `3dc0d97`) | **code 0** (717 s) : typecheck ; « Frontières d’architecture : conformes » ; « aucun chevauchement trouvé » ; **112 fichiers réussis, 1 ignoré ; 1218 tests réussis, 4 ignorés** ; e2e **61 réussis, 1 ignoré** (7,3 min ; l'ignoré : parcours non root sans `POS_E2E_SANDBOX_USER`). **Aucun échec, rien rejoué**. Journal `gen/revue-m2r5-N-verify-fusion.log` |
| `TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=10` (fusion) | **20 réussis** (1,7 min) ; `gen/revue-m2r5-N-e2e-x3-repeat.log` |
| `check-overlaps.mjs --statique` et `--chantier N` (fusion ; copie `a689ae5`) | code 0, aucun chevauchement |
| `git merge-tree --write-tree` (`b4aaa31`, `eb4d777`, `a689ae5`, K, L, M) | code 0 |
| `npx vitest run` des 52 essais de M2R4-N, inchangés (tête) | 51 réussis, 1 échec attendu (V8 : assertion du constat corrigé) |
| `npx vitest run` des 9 fichiers de N (tête) | **158 réussis** |
| `npx vitest run` de `zz-revue-m2r5-n-prelude*.test.ts` (tête) | **7 réussis** (V8′, W1 à W6) |
| harnais complété, `-g 'non root'` (`rv-n-m2r5-mut`, `ubuntu`) | 1 réussi (44,0 s) ; 13 scénarios (tableau « Essais ») |
| `python3 gen/revue-m2r5-N-mutations.py vitest BASE …` | 22 mutations : 16 détectées par N, 6 survivent, toutes détectées par le relecteur |
| `python3 gen/revue-m2r5-N-mutations.py hote …` (19 passages non root, 41 à 80 s) | 11 détectées par l'e2e de N, 8 survivent à l'e2e (U1, U3, U6, U8 à U12) ; harnais du relecteur : 17 sur 19 (T9, T12 : vues par V2) |
| W6 contre U1 à U13 et T7 (`gen/revue-m2r5-N-mutations-W6.out`) | détecte U1 à U8, U10 à U12 |
| correction proposée M2R5-N-1 essayée (prélude, `node:vm`), puis annulée | W2, W3 échouent comme attendu ; 16 autres réussis |
| `find /tmp -maxdepth 1 \( -name 'pos-e2e-*' -o -name 'pos-host-*' -o -name 'playwright-artifacts-*' \) -mmin +20 -exec rm -rf {} +` après chaque passage e2e (et dans le script de mutations) | exécuté (20:29Z, après chaque mutation, 21:05Z, 21:20Z) ; un `pos-e2e-run-*` récent d'une autre revue laissé en place ; disque à 58 % |

**Compte rendu de N** (fiche, `36d2ed1`) : « 1216 tests réussis, 4 ignorés (112 fichiers, 1 ignoré) ; 61 e2e réussis,
1 ignoré » : **cohérent** (la fusion en compte 1218 = 1216 + 2 essais de `tests/integration/recordings.test.ts` ajoutés
par l'assemblage entre `cdc59c5` et `b4aaa31` : 34 → 36 ; 61 e2e identiques) ; parcours non root « 2 réussis »
(`tester`) : **reproduit** avec `ubuntu` ; `check-overlaps` : **reproduit**. Affirmation contredite : « aucun moyen
trouvé » (M2R5-N-1).

## Non vérifié

- **`npm run verify` et parcours non root sur `eb4d777` et `a689ae5`** : seuls `git merge-tree` et le contrôle des
  chevauchements ont été faits (consigne de la coordination ; aucun fichier commun avec la relance).
- **Correction proposée de M2R5-N-1 dans l'hôte réel** : essayée sous `node:vm` seulement.
- **Messages forgés d'autres genres** (`page-ready`, `worker-ready` après le démarrage) : lus dans `host.ts:274-331`
  (« Message inconnu du processus isolé : processus arrêté ») ; non provoqués.
- **Windows et macOS** : plateformes non activées ; rien n'y est vérifié.
- **Message `lost` dans l'hôte réel** : non provoqué (unitaire seulement : test « reprise sans mesure » de N, essais U10 et U12 du relecteur).
- **`POS_E2E_SANDBOX_USER=tester`** (utilisateur de N) : non rejoué ; le relecteur a utilisé `ubuntu`.
- **Essais sous `node:vm`** : moteur V8 de Node 22, pas celui d'Electron ; les comportements décisifs (boucle du nom,
  contournements, message de fin réécrit, jeton) ont été confirmés dans l'hôte réel.
- Affirmations du bilan sur le plafond, l'interface et les modèles : non rejouées au-delà de `npm run verify`.

## Demandes au coordinateur

1. **Intégration de N** (relance 5, tête `36d2ed1`) : possible avec les réserves M2R5-N-1 et M2R5-N-2 écrites. `verify`
   vert sur la fusion avec `b4aaa31` ; avec `a689ae5`, rejouer `npm run verify` et le parcours non root sur
   l'assemblage après la fusion (comme d'habitude).
2. **Registre** (`UC38.extensions-x3`), texte proposé à ajouter en fin de preuve :

   > relance 5 intégrée `<commit>` (revue `revues/2026-09-28-moment-C-mission2r5-N.md`) : M2R4-N-1 à M2R4-N-3 levés
   > (nom vérifié par une boucle sur `charCodeAt` capturé : `exec`, `test`, `@@match`… remplacés sans effet, hôte réel ;
   > S3, S4, S8, T3, T4, T7, T9, T11, T12 détectées ; test unitaire du code d'appel, aucune mutation vue seulement par
   > l'e2e non root) ; bilan de la mission 2 dans la fiche ; réserves mineures M2R5-N-1 (message de fin réécrit par
   > `Object.prototype.toJSON` : un message forgé atteint l'hôte hors de `pos.call`, le courtier le refuse ; fiche
   > « aucun moyen trouvé » inexacte) et M2R5-N-2 (6 mutations sur 22 survivent : règle du nom écrite deux fois) ;
   > mission 2 close le `<date>` (décision de la coordination)

3. **Journal des contrats** (`docs/CONTRACTS.md`, § 8) : **aucun changement de contrat** (même règle du nom, mêmes
   refus, mêmes textes ; `WORKER_PRELUDE` exporté pour le test, interne au module). Si une ligne est souhaitée :

   > | 2026-09-28 | Module `extensions` (N) | Intégration de la relance 5 de la mission 2 de N (tête `36d2ed1`) : au code
   > d'appel isolé, le nom de capacité est vérifié par une boucle sur `charCodeAt` capturé (même règle que
   > `CAPABILITY_NAME_PATTERN`, sans expression régulière) ; refus et textes inchangés | aucun changement visible ;
   > aucune migration |

4. **Statut** (`STATUS.md`, ligne UC-38), remplacer la fin « réserves mineures M2R4-N-1 (motif contournable depuis
   l'extension : le courtier refuse), M2R4-N-2 (tests) » par :

   > **relance 5 intégrée** (`<commit>`) : nom vérifié par une boucle sur `charCodeAt` capturé (remplacer `exec` ou
   > `test` depuis l'extension est sans effet, vérifié dans l'hôte réel), code d'appel éprouvé aussi en unitaire ;
   > **mission 2 (lot X3, partie 1) close** ; réserves mineures M2R5-N-1 (message de fin réécrit par l'extension : un
   > message forgé atteint l'hôte, le courtier le refuse) et M2R5-N-2 (tests de la boucle du nom) ; X3 partie 2 et X4 à
   > venir ; Windows et macOS non activés

   et, dans `ECARTS.md` (EC-40), « X3 : mission 2 de N » → « X3 partie 1 : mission 2 de N close ; X3 partie 2
   (`ui.panel`, `schedule`, écritures autres que la création, application par politique EC-47) et X4 à venir ».

## Avis de clôture de la mission 2 de N

**Avis : la mission 2 de N (UC-38, lot X3 partie 1) peut être close**, avec les réserves écrites M2R5-N-1 et M2R5-N-2.
La décision reste à la coordination et au propriétaire.

- **Fondement** (résultats vérifiés) : les demandes des relances 1 à 5 sont faites ; aucun contournement du bac à sable,
  de l'accord ou du courtier trouvé en six revues ; isolation vérifiée dans l'hôte réel non root (`uid` 1000, seccomp,
  espaces de noms, racine isolée) ; `npm run verify` vert sur la fusion ; parcours non root 2 réussis ; X3 20 sur 20
  répétés ; 16 mutations sur 22 détectées par les tests de N, dont toutes celles du code d'appel déjà vues par l'e2e ;
  aucun chevauchement ; migrations figées.
- **Ce qui reste ouvert, et à qui** :

  | Point | Nature | Responsable proposé |
  |---|---|---|
  | M2R5-N-1 | message de fin réécrit par `Object.prototype.toJSON` : corriger (2 lignes et un essai) **ou** écrire la limite exacte dans la fiche (ADR-N6, bilan) | N (première tâche de sa prochaine mission, ou correctif isolé si la coordination le préfère) ; en attendant, texte au registre et au statut (coordination) |
  | M2R5-N-2 | essai d'équivalence boucle ⇔ motif (W6) et noms voisins des plages | N (même moment) |
  | X3 partie 2 (`ui.panel`, `schedule`, écritures autres que la création) | lot à venir | coordination (moment A d'une mission 3), N pressenti |
  | EC-47 (application par politique) | liste commune des opérations sensibles | coordination |
  | EC-46 (accord propre au poste) | identité du poste | coordination (proposition : K) |
  | X4 (plan de vérification de sécurité exécuté, revue indépendante « Évasion ») | lot à venir | coordination, N ; relecteur indépendant |
  | Windows et macOS (recette, activation) | plateformes non activées | coordination et propriétaire (poste de recette) |
