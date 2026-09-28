# Revue indépendante — chantier N, complément de clôture de la mission 2 (M2R6)

Relecteur indépendant, en lecture seule sur le dépôt principal. Moment C ciblé (procédure
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Rédigé le 2026-09-28.

## Contexte de la revue

- **Tête examinée** : `origin/claude/chantier-n-extensions-code` = **`d59ce53`** (complément de clôture, 21:53Z).
  Inchangée entre le premier `git fetch origin` (21:58Z) et le dernier (22:47Z) : N n'a rien poussé d'autre.
- **Commits de N depuis l'intégration de la relance 5** (`c733179`, assemblage `e70c6a8`) :
  - `d6d28a0` : accusé de réception de LIV-20260928-2140-N, fusion de `e70c6a8` (fiche seule, +3 lignes) ;
  - `d59ce53` : M2R5-N-1 et M2R5-N-2.
- **Complément seul** (`git diff d6d28a0 d59ce53`) : **6 fichiers, +154/−11** : `src/main/extension-host/sandbox-page.ts`
  (+32/−6), `tests/unit/extensions-prelude.test.ts` (+54/−1), `tests/security/extensions/tojson.js` (nouveau, 7 lignes),
  `tests/fixtures/extensions/host-harness/main.ts` (+16), `tests/e2e/extensions-host.spec.ts` (+5), fiche (+40/−4).
- **Assemblage** : `52a8d67` (inchangé pendant toute la revue). Depuis `e70c6a8` (base de N) : documents seulement
  (fiches K et M, revue L, `ECARTS.md`, `LIVRAISONS.md`) ; aucun fichier commun avec N.
- **Fusion à blanc complète** (`git merge --no-edit d59ce53` sur `52a8d67`, copie détachée `/home/user/rv-n-m2r6`,
  commit local `9e70fc2`, rien poussé) : sans conflit, arbre **`c2e85f1`** = `git merge-tree --write-tree 52a8d67 d59ce53`.
  Elle sert au parcours non root, à `npm run verify`, à `--repeat-each=10` et au contrôle des chevauchements.
- **Copies de travail**, toutes supprimées à la fin :

  | Copie | Contenu | Usage |
  |---|---|---|
  | `/home/user/rv-n-m2r6` | fusion `52a8d67` + `d59ce53` | parcours non root (point 3), `verify`, `--repeat-each=10`, chevauchements |
  | `scratchpad/rv-n-m2r6-essais` | tête `d59ce53` + essais du relecteur | 59 essais de M2R5 rejoués ; 16 nouveaux (X1 à X16) ; mutations vitest |
  | `/home/user/rv-n-m2r6-mut` | tête `d59ce53` + ajout au harnais + 27 scénarios | hôte isolé réel non root ; mutations au niveau de l'hôte ; R0 (prélude de `36d2ed1`) |
  | `/home/user/rv-n-m2r6-out` | dossier à moi (droits 1777) | résultats du harnais sous l'utilisateur `ubuntu` |

  Le dossier principal `/home/user/project-os-desktop` n'a pas été modifié par la revue (seuls `git fetch origin` et
  l'ajout puis le retrait des copies détachées ; tête `52a8d67`, branche et arbre de travail inchangés à la fin). Les copies
  détachées qui ne sont pas à moi (`/home/user/essai-n3`, `scratchpad/wt-ec25`, et `scratchpad/rv-l-m2r6-*` d'une revue
  de L menée en même temps) ont été laissées telles quelles.
- **Charge de la machine** : deux processus restés d'une autre activité de la session (`rev`, PID 10179, depuis 13:17Z ;
  un travailleur `vitest` orphelin, PID 7299, depuis 15:10Z) occupent chacun ~75 % d'un cœur sur 4 ; non touchés.

## Verdict

**Intégrable ; mission 2 de N clôturable, avec deux réserves écrites mineures (non bloquantes).**

- **Chevauchements** (P-3) : **aucun chevauchement trouvé**.
- **Bilan** : 0 bloquant, 0 majeur, **2 mineurs** (réserves écrites : M2R6-N-1 rédaction de la fiche ; M2R6-N-2 cinq
  mutations nouvelles non vues par les tests de N, sans effet de sécurité), 2 informations.

Ce qui est acquis (résultats vérifiés) :

- **M2R5-N-1 fait** : les enveloppes `call`, `done` et `worker-ready` sont écrites par concaténation et par un
  encodeur à références capturées (`quote`, `sandbox-page.ts:76-96`, `:143`, `:162-169`, `:173-175`) ; seuls le résultat
  et les paramètres passent par `JSON.stringify`. **W2 et W3 (essais du constat) échouent désormais à l'assertion du
  constat** : fin normale `{ ok: true, result: 1 }`, aucun message forgé. Dans l'**hôte réel non root**, `tojson_fin`,
  `tojson_fin_params`, `tojson_fin_gros` finissent `completed` (résultat `1`), **journal vide** (avant : message forgé
  au courtier, `malformed` ou `token`, ou arrêt au-delà de 64 Kio). Le prélude de `36d2ed1` remis à la place (essai
  R0) refait apparaître le message forgé dans l'hôte réel et fait échouer l'e2e de N : la correction et son test sont liés.
- **Chemins voisins** (point 1 de la demande) : **aucun moyen trouvé de faire partir un message hors de `pos.call`**
  (16 essais sous `node:vm`, 14 scénarios nouveaux dans l'hôte réel ; tableau « Chemins voisins essayés »). Aucun
  contournement du bac à sable, de l'accord ou du courtier ; rien ne sort ; **le jeton reste inobservable** (W4, X3,
  X14 ; `jeton`, `m2r6_jeton2`, `m2r6_accesseurs` dans l'hôte réel).
- **M2R5-N-2 fait** : test d'équivalence de N (`extensions-prelude.test.ts:146-165`) ; **U3, U6, U8, U9, U10, U11
  détectées par les tests de N** (les 6 survivantes de la revue précédente ; U8 et U9 par le délai du test, voir M2R6-N-3).
- **Parcours non root** (point 3) : **2 réussis** (41,3 s) sur la fusion (contrôles d'isolation tous vrais, assertés par la
  spec) ; `uid` 1000 et `noSandbox` faux relevés dans le compte rendu du harnais (copie `rv-n-m2r6-mut`).
- `npm run verify` sur la fusion `52a8d67` + `d59ce53` : **code 0** ; 112 fichiers réussis, 1 ignoré ; **1228 tests réussis**, 4 ignorés ; **61 e2e réussis**, 1 ignoré. `extensions-x3.spec.ts --repeat-each=10` : **20 sur 20**. Aucun échec, rien rejoué. Migrations figées ; aucune dépendance ; ni `src/main/main.ts` ni fichier d'un autre responsable.
- **Mutations** : 26 (6 reprises, 20 nouvelles) ; **16 détectées par les tests de N** ; 10 survivent aux tests de N, dont
  **5 équivalentes** (sans effet observable) et **5 non équivalentes** (M2R6-N-2), toutes les 5 détectées par le
  relecteur, sans effet de sécurité (échec fermé).

## Points demandés

| Point | Demande | Fait ? | Preuve (lecture) | Preuve (exécution) |
|---|---|---|---|---|
| M2R5-N-1 | enveloppes sans prototype ou texte par concaténation ; essai unitaire et hôte réel ; fiche corrigée (« aucun moyen trouvé ») | **oui** (concaténation) ; fiche corrigée mais formulation inexacte (M2R6-N-1) | `sandbox-page.ts:76-96`, `:143`, `:162-169`, `:173-175` ; `extensions-prelude.test.ts:118-144` ; `tojson.js` ; harnais `:234-248` ; spec `:128`, `:219-221` ; fiche `:487-494`, `:1123-1124` | W2, W3 échouent à l'assertion du constat ; `tojson_fin*` : `completed`, journal vide ; X1 à X16 ; e2e non root de N réussi ; R0 et V8 (retour du défaut) **détectés par le vitest et l'e2e de N** |
| M2R5-N-2 | test d'équivalence boucle ⇔ `CAPABILITY_NAME_PATTERN` ; U3, U6, U8 et les trois autres détectées | **oui** | `extensions-prelude.test.ts:146-165` (65 536 unités de code, longueurs 0, 1, 64, 65, 13 noms voisins) | U3, U6, U8, U9, U10, U11 : **détectées par le vitest de N** (tableau « Mutations ») |
| Fiche | limite corrigée, bilan exact | **oui, avec deux formulations inexactes** | fiche `:493-494`, `:1095`, `:1123-1124`, `:1133-1135` | voir « Bilan de la mission 2 » |

## Constats

### M2R6-N-1 — Mineur (rédaction) — Limite du canal : « non trouvé en six revues ; `toJSON` corrigé à la relance 5 »

**Où** : fiche `docs/chantiers/N-extensions-code.md:493-494` (ADR-N6 : « Limite : un moyen, non trouvé en six revues,
d'atteindre le canal autrement que par `pos.call` … ») et `:1123-1124` (bilan, « Limites » : « (non trouvé en six
revues ; `toJSON` corrigé à la relance 5, M2R5-N-1) »).

**Constat (lecture)** : un tel moyen **a été trouvé** par la sixième revue (M2R5-N-1, `Object.prototype.toJSON`), et il
a été corrigé par le **complément de clôture** (`d59ce53`), pas « à la relance 5 » (la relance 5 est la version
défectueuse, `36d2ed1`). Les deux phrases se contredisent et datent mal la correction. Accessoirement, le bilan dit
encore « relance 5 sur la branche » (`:1095`, elle est intégrée `c733179`) et ses « Points ouverts » (`:1133-1135`)
renvoient aux « mutations encore vivantes … non rejouées par N », alors que le complément a traité M2R5-N-2.

**Portée** : documentation seulement ; le fond (rien ne sort, le processus s'arrête lui-même au-delà de 64 Kio) est exact.

**Correction proposée** (texte prêt, documentation seule) :
- `:493-494` et `:1123-1124` : « Limite : aucun autre moyen d'atteindre le canal autrement que par `pos.call` n'a été
  trouvé après la correction de M2R5-N-1 (`Object.prototype.toJSON`, trouvé par la revue de la relance 5, corrigé par
  le complément de clôture `d59ce53`, revue M2R6) ; s'il en existait un, un message sans le jeton serait refusé par le
  courtier et tracé assaini, et au-delà de 64 Kio l'hôte arrêterait le processus de l'extension ; rien ne sortirait. »
- `:1095` : « (intégré sur l'assemblage, relances 1 à 5 ; complément de clôture sur la branche) » ; `:1133-1135` :
  « M2R5-N-1 et M2R5-N-2 traités par le complément de clôture (revue M2R6) ; réserves M2R6-N-1 et M2R6-N-2 ».

### M2R6-N-2 — Mineur (tests) — Cinq mutations non équivalentes du code nouveau survivent aux tests de N (démontré par mutation)

**Où** : `sandbox-page.ts:87` (borne des contrôles de `quote`), `:167` (résultat sans texte JSON), `:162` (préfixe
« Code illisible : »), `:174` (liste `remaining` de `worker-ready`).

| Mutation | Effet | Conséquence si elle était livrée | Tests de N | Relecteur |
|---|---|---|---|---|
| V4 | `c < 0x1f` : U+001F non échappé | texte d'erreur contenant U+001F : JSON invalide → « Message illisible du processus isolé : processus arrêté. » (échec, texte perdu) | survit (vitest et e2e) | détectée (X6, X15 ; `m2r6_unites`) |
| V9 | `typeof r === 'string'` retiré | résultat fonction ou symbole : « Message illisible … » au lieu de `completed` et `null` | survit | détectée (X10 ; `m2r6_resultats`) |
| V14 | préfixe « Code illisible : » perdu | message d'erreur de syntaxe sans préfixe | survit | détectée (X16, ajouté ; `m2r6_code_illisible`) |
| V15 | `remaining[i]` non encodé | si une API restait dans le Worker : compte rendu illisible → « Message illisible » (`failed`) au lieu de `isolation_unavailable` ; le code n'est jamais envoyé | survit | détectée (X12, `node:vm` seulement : dans l'hôte réel, la liste est vide) |
| V16 | virgule avant le premier nom | même effet que V15 | survit | détectée (X12) |

**Cause** : les essais de N n'ont ni texte d'erreur avec chacun des caractères de contrôle (seulement U+0001), ni résultat
sans texte JSON, ni erreur de syntaxe, ni API restante.

**Portée** : aucune sur la sécurité (chaque effet est un échec fermé : rien n'est envoyé, le courtier n'est pas concerné).

**Correction proposée** (non bloquante ; première tâche d'une prochaine mission de N, ou réserve acceptée) : ajouter à
`tests/unit/extensions-prelude.test.ts` l'équivalent de X10 (fonction, symbole, `undefined`, `toJSON` rendant
`undefined` → `null`), X12 (API non configurable avant le prélude → `worker-ready` lisible, noms exacts), X15 (texte
d'erreur de chacune des 65 536 unités de code, par tranches) et X16 (erreur de syntaxe).

### M2R6-N-3 — Information — Le test d'équivalence de N détecte U8 et U9 par son délai de 60 s

**Où** : `extensions-prelude.test.ts:147-165`. Chaque nom accepté attend la réponse du double (`setTimeout`) ; avec U8 ou
U9, les 65 536 noms d'un caractère sont tous envoyés : le test échoue au bout de 60 008 ms (délai du test) au lieu d'une
liste d'écarts. La détection est sûre (échec dans les deux cas) mais lente ; de même V1 à V3 sont vues au bout de 20 s
(délai par défaut : le double lève sur un texte JSON invalide, la fin n'arrive jamais). Suggestion : répondre sans
`setTimeout` ou compter les envois plutôt que les attendre. Aucune action obligatoire.

### M2R6-N-4 — Information — `String.prototype.toJSON` n'a aucun effet sur le nom

**Où** : `extensions-prelude.test.ts:123`, `tojson.js:4`. `JSON.stringify` ne lit `toJSON` que sur un objet ou un BigInt,
jamais sur une chaîne primitive ; revenir à `stringify(cap)` ou `stringify(token)` dans l'enveloppe `call` (mutations V17,
V18) est équivalent. L'assertion « nom exact » reste vraie mais ne distingue pas `quote` de `stringify` pour le nom. Aucune
action.

### Remarques (sans constat)

- **Demi-paires isolées dans un texte d'erreur** : `quote` les laisse telles quelles (JSON valide) ; dans l'hôte réel
  elles arrivent au message de l'exécution remplacées par U+FFFD — **comme avant la correction** (R0, prélude de
  `36d2ed1` : même texte `…�A�…`). Les autres caractères (C0, DEL, C1, U+2028, U+2029, guillemet, barre
  oblique inverse, émoji) arrivent exacts (`m2r6_unites`).
- **Message de fin volumineux** : une erreur de 70 000 caractères est admise comme fin (texte tronqué à 500 par l'hôte) ;
  au-delà de 262 144 + 1 024 octets (150 000 guillemets échappés), l'hôte arrête le processus (« Message trop volumineux
  ou mal formé … ») : auto-nuisance, comme avant.
- **Messages de pause et de reprise** : il n'en existe pas sur le canal. Lecture de `host.ts:258-334` : l'hôte ne connaît
  que `page-ready`, `worker-ready`, `call`, `done` ; il n'envoie que `init`, `start`, `reply` ; la pause de la durée est
  prise côté hôte (`clock.pause()` dans le courtier, `deadline.ts`), jamais par un message du processus isolé.
- **`Promise.prototype.then` remplacé** pendant la partie synchrone du code : le code reçoit les fonctions de résolution
  de la fin (propriété du langage) ; les appeler plusieurs fois ne produit qu'**une** fin (X8, `m2r6_then`) : pas plus
  que « rendre une valeur ».

## Chemins voisins essayés (point 1)

Aucun essai n'a fait partir un message autre que `worker-ready`, `call` (nom conforme, jeton exact, paramètres ≤ 48 Kio,
clés `v, kind, seq, token, capability, params`) et **une** fin `done` (fonction `expectClean` des essais X).

| Chemin | `node:vm` (prélude livré) | Hôte réel non root | Résultat |
|---|---|---|---|
| `Object.prototype.toJSON` rend un `call` forgé (résultat objet, tableau, primitif, `null`, `undefined`) | X1 (W2, W3 adaptés) | `tojson_fin`, `tojson_fin_params`, `tojson_fin_gros`, `m2r6_tojson_tous` ; `tojson.js` de N | fin intacte ; le forgé n'est que la **valeur** du résultat ; journal vide (ou appels au nom exact) |
| `Array.prototype.toJSON`, `BigInt/Number/Boolean/String.prototype.toJSON` | X2 | `m2r6_tojson_tous` | paramètres et résultat réécrits **à leur place** ; paramètres forgés de 60 Kio refusés `limit` avant l'envoi ; primitives inchangées |
| Accesseurs sur `Object.prototype` (`kind`, `ok`, `result`, `error`, `message`, `seq`, `token`, `v`, `capability`, `params`, `data`, `remaining`, `code`) | X3, X13 | `m2r6_accesseurs` | messages sortants exacts ; le code ne voit que ses propres erreurs (`set:code=permission`, `set:code=malformed`) ; réponse sans `data` : seule la valeur rendue au code change |
| `Symbol.toPrimitive`, `toString`, accesseur `message` sur la valeur levée (texte imitant un `call`) | X4 | `m2r6_erreur_forgee` | texte échappé, lu **une** fois ; objet sans primitive : « erreur illisible » ; aucun appel |
| Accesseurs qui changent entre deux lectures (résultat, paramètres, message) | X5 (+ W1, `noms` rejoués) | `noms` (`toString`, `toPrimitive`, `Proxy`) | chaque valeur lue une fois ; le texte envoyé est celui lu |
| `String.fromCharCode`, `charCodeAt`, `Function.prototype.call/apply/bind`, `Reflect.apply`, `JSON.stringify`, `Array.prototype.join`, `String.prototype.concat` remplacés | X6 (+ W1) | `globaux`, `contournements` (85 refus) | encodeur exact ; résultat exact |
| `JSON.rawJSON` (texte brut) | X7 | `m2r6_rawjson` | seul un littéral primitif valide est admis (`1,"kind":…`, `{…}`, `1}` : `SyntaxError`) |
| `Promise.prototype.then` remplacé ; objet « thenable » qui résout deux fois | X8 | `m2r6_then` | une seule fin |
| `toJSON` du résultat qui appelle `pos.call` pendant la sérialisation de la fin | X9 | `m2r6_tojson_appel` | appels vérifiés comme les autres (nom hors motif refusé) ; une fin |
| Résultats sans texte JSON (fonction, symbole, `undefined`, `toJSON` → `undefined`) ; `BigInt` | X10 | `m2r6_resultats`, `m2r6_bigint` | `null` ; « Résultat non transmissible (JSON attendu). » |
| Tailles du message de fin | X11 | `m2r6_erreur_70k`, `m2r6_gros_erreur` | 70 Kio admis (fin) ; > 257 Kio : arrêt par l'hôte |
| API restante dans le Worker | X12 | — (liste vide dans l'hôte réel) | `worker-ready` lisible, noms exacts |
| Jeton observable ? (setter `token`, `toJSON`, `String.prototype.toJSON`, `charCodeAt`, `fromCharCode`, `Map.prototype.set`, `MessageEvent.prototype.data`) | X14, W4 | `jeton`, `m2r6_jeton2` | **jamais vu** (seuls `projectId`, `set:1`, la réponse `{"kind":"reply",…}`) |
| Encodeur `quote` ≡ `JSON.stringify` | X15 (65 536 unités de code, paires valides et isolées) | `m2r6_unites` | texte identique (hôte réel : demi-paires → U+FFFD, comme avant) |
| Erreur de syntaxe | X16 | `m2r6_code_illisible` | « Code illisible : Unexpected token ';' » |
| Canal direct (`postMessage`, `MessagePort.prototype.postMessage.call(self, …)`) | — | `canal_direct` (rejoué) | absent ; « Illegal invocation » |

## Bilan de la mission 2 (fiche, tête `d59ce53`) — contrôle après la correction

| Affirmation de la fiche | Vérification | Résultat |
|---|---|---|
| ADR-N6 (`:487-491`) : enveloppes par concaténation, `quote` à références capturées ; seuls résultat et paramètres par `JSON.stringify` | lecture `sandbox-page.ts:76-96`, `:143`, `:162-175` ; X1 à X16 ; hôte réel | **exact** (on peut ajouter `String.fromCharCode` à la liste des références capturées, `:482-483`) |
| ADR-N6 (`:491-493`) : boucle ⇔ motif liés par un test d'équivalence (65 536 unités, longueurs 0, 1, 64, 65) | `extensions-prelude.test.ts:146-165` ; U3 à U11 | **exact** |
| ADR-N6 (`:493-494`) et bilan « Limites » (`:1123-1124`) : « non trouvé en six revues ; `toJSON` corrigé à la relance 5 » | revue M2R5 (constat M2R5-N-1) ; `d59ce53` | **inexact** (M2R6-N-1) |
| Autres « Limites » (usage des données réseau, dialogue ouvert, espaces connus, mesure du calcul) | lecture (inchangées depuis M2R5) | **exact** |
| « Fait (… relances 1 à 4 ; relance 5 sur la branche) » (`:1095`) | `STATUS.md`, registre (relance 5 intégrée `c733179`) | **périmé** (M2R6-N-1) |
| « Vérifié » : Linux non root, e2e X3 « 10 sur 10 répétés », Cloud en root | parcours non root : 2 réussis ; `--repeat-each=10` : **20 réussis** (2 essais × 10) ; premier essai sous root réussi (1,0 s) | **exact** (« 10 sur 10 » = 10 répétitions des 2 essais, M2R5-N-3) |
| « Hors lot » : X4, reste de X3 (`ui.panel`, `schedule`, EC-47, EC-46), Windows et macOS | `ECARTS.md` EC-40, EC-46, EC-47 | **exact** ; « écritures autres que la création » toujours à ajouter au reste de X3 (M2R5-N-3, facultatif) |
| « Points ouverts » (`:1133-1135`) : mutations vivantes renvoyées à la revue de la relance 5 | complément `d59ce53` | **périmé** (M2R6-N-1) ; à remplacer par M2R6-N-1 et M2R6-N-2 |
| Compte rendu du complément : M2R5-N-1 (concaténation, essais unitaire et hôte réel) | lecture et exécution | **exact** |
| Compte rendu : M2R5-N-2, « U3, U6, U8, U9 détectées ; enveloppe `done` re-sérialisée détectée » | mutations U3, U6, U8, U9 et V8 | **reproduit** ; U10 et U11 (non citées par N) sont aussi détectées |
| Compte rendu : `npm run verify` 1228 réussis, 4 ignorés (112 fichiers, 1 ignoré) ; 61 e2e, 1 ignoré | fusion du relecteur : 1228 réussis, 4 ignorés (112 fichiers, 1 ignoré) ; 61 e2e, 1 ignoré | **reproduit exactement** (l'assemblage n'a changé que des documents depuis `e70c6a8`) |
| Compte rendu : parcours non root 2 réussis (`tester`) ; 0 `pos-host-*` ; `check-overlaps --chantier N` 0 bloquant | relecteur : 2 réussis (`ubuntu`) ; 0 avant, 0 après ; 0 bloquant, 0 à examiner | **reproduit** |
| « Questions ouvertes : aucune » | registre, `LIVRAISONS.md`, `QUESTIONS.md` | **exact** |

## Essais

Fichier : `gen/essais-2026-09-28-mission2r6-N.test.ts.txt` (code exact exécuté ; 752 lignes).

### Vitest (copie `rv-n-m2r6-essais`, tête `d59ce53`)

| Essais | Objet | Résultat |
|---|---|---|
| 9 fichiers de N | | **162 réussis** (158 + 4 nouveaux) |
| 59 essais de M2R5-N (A1 à A10, N3, N5, D1, F1, M2-N-10, L5, C1 à C9, P1, P2′, Q1 à Q3 ; U1 à U13 ; V1 à V9 ; V8′, W1 à W6), inchangés | rejoués | **56 réussis** ; **V8, W2, W3 échouent exactement à l'assertion de leur constat** (déjà corrigé pour V8 ; corrigé par `d59ce53` pour W2, W3 : fin normale, aucun message forgé) |
| **X1 à X16** (nouveaux) | chemins voisins (tableau ci-dessus) ; encodeur ≡ `JSON.stringify` ; erreur de syntaxe | **16 réussis** |

### Hôte isolé réel, non root, bac à sable actif (copie `rv-n-m2r6-mut`, harnais complété)

Compte rendu du harnais : `uid` 1000, `noSandbox` faux, contrôles d'isolation tous vrais (processus dédié, seccomp-bpf,
filtres propres, `no_new_privs`, PID imbriqué, espaces de noms PID, utilisateur, réseau, racine isolée, API du Worker
retirées). Suite de N complète : **réussie** (42,5 s), dont `tojson` = `{ outcome: 'completed', result: 'FABRIQUE',
journal: [items.list, malformed] }`. Résultats : `gen/revue-m2r6-N-harnais-BASE.json`.

| Scénario | Résultat |
|---|---|
| 10 scénarios de M2R5 rejoués (`bornes`, `noms`, `globaux`, `exec_nom`, `exec_gros`, `erreur_illisible`, `canal_direct`, `contournements`, `jeton`, `map_error`) | **identiques à M2R5** (49 152 / 49 153 ; 85 refus ; jeton jamais vu ; « Illegal invocation ») |
| `tojson_fin`, `tojson_fin_params`, `tojson_fin_gros` (3 scénarios de M2R5 rejoués, constat M2R5-N-1) | **`completed`, résultat `1`, journal vide** (avant : message forgé `Items.List?[31m?` refusé `malformed`, `network.fetch` refusé `token`, arrêt > 64 Kio) |
| `m2r6_tojson_tous` | `completed` ; résultat = objet forgé (valeur seule) ; journal : 2 × `items.list` (paramètres `malformed`) |
| `m2r6_accesseurs` | `completed` ; vus : `set:code=permission`, `get:code`, `set:code=malformed`, `get:code` ; jeton non vu ; journal : 1 × `items.list` |
| `m2r6_erreur_forgee` | `failed`, message = texte forgé exact (échappé, une lecture : suffixe `1`) ; journal vide |
| `m2r6_unites` | `failed`, texte exact (demi-paires → U+FFFD, comme avant) ; journal vide |
| `m2r6_then`, `m2r6_tojson_appel` | une fin (`premier` ; `{ log: [], fin: 'ok' }`) ; journal : 0 et 1 × `items.list` |
| `m2r6_erreur_70k`, `m2r6_gros_erreur` | `failed` (texte tronqué à 500) ; `limit` « Message trop volumineux ou mal formé … : processus arrêté. » |
| `m2r6_rawjson`, `m2r6_resultats`, `m2r6_bigint`, `m2r6_code_illisible` | refus `SyntaxError` et `{ a: 123 }` ; `null` ; « Résultat non transmissible » ; « Code illisible : Unexpected token ';' » |
| `m2r6_jeton2` | vus : `toJSON:projectId`, `set:1`, la réponse `{"kind":"reply",…}` ; **jeton jamais vu** |
| `m2r6_noms_voisins` | `Items.list`, `items.lisT`, `items{`, `items-list`, `items:list`, ``items`list``, `items/list`, `é`, 65 × `a` : refusés avant l'envoi ; `a`, `9.9`, `items.list_2`, 64 × `a` : envoyés (`unknown_capability`) |
| **R0** : prélude de `36d2ed1` remis à la place | e2e de N **en échec** (`tojson` : « Message inconnu du processus isolé ») ; `tojson_fin`, `tojson_fin_params`, `m2r6_tojson_tous` : message forgé au journal ; `tojson_fin_gros` : arrêt |

## Mutations

Script : `gen/revue-m2r6-N-mutations.py` (mode `vitest` : 9 fichiers de N, 162 tests, et 6 fichiers du relecteur ; mode
`hote` : e2e « non root » de N, harnais du relecteur comparé à la base). Résultats : `gen/revue-m2r6-N-mutations-vitest.out`,
`gen/revue-m2r6-N-mutations-hote.out`, `gen/revue-m2r6-N-e2e-nonroot-*.log`, `gen/revue-m2r6-N-harnais-*.json`. Base : N
162 réussis ; relecteur 71 réussis, 3 ignorés (V8, W2, W3 : constats corrigés) ; e2e non root 1 réussi ; harnais de base.

| Mutation | Effet | vitest de N | e2e non root de N | Relecteur |
|---|---|---|---|---|
| U3 (reprise) | nom : « { » admis | **détectée** (équivalence) | survit | détectée (W1, W6 ; `contournements`) |
| U6 (reprise) | nom : « - » au lieu de « _ » | **détectée** | survit | détectée (V4, W1, W6 ; `contournements`) |
| U8 (reprise) | nom : dernier caractère non vérifié | **détectée** (délai de 60 s, M2R6-N-3) | survit | détectée (V4, W1, W6 ; `contournements` : « Plus de 50 messages par seconde ») |
| U9 (reprise) | nom : premier caractère non vérifié | **détectée** (délai de 60 s) | survit | détectée (W1 ; `contournements`) |
| U10 (reprise) | nom : « : » admis | **détectée** | survit | détectée (W1, W6 ; `contournements`) |
| U11 (reprise) | nom : « ` » admis | **détectée** | survit | détectée (W1, W6 ; `contournements`) |
| V1 | `quote` : « " » non échappé | **détectée** (délai de 20 s) | survit | détectée (X4, X6, X11, X15 ; `m2r6_erreur_forgee`, `m2r6_gros_erreur`, `m2r6_unites`) |
| V2 | `quote` : « \ » non échappé | **détectée** (délai de 20 s) | — | détectée (X4, X6, X15) |
| V3 | `quote` : contrôles C0 non échappés | **détectée** (délai de 20 s) | survit | détectée (X6, X15 ; `m2r6_erreur_forgee`, `m2r6_unites`) |
| V4 | `quote` : U+001F non échappé | survit | survit | détectée (X6, X15 ; `m2r6_unites`) — M2R6-N-2 |
| V5 | `quote` : U+2028, U+2029 non échappés | survit | — | survit — **équivalente** (`JSON.parse` les admet) |
| V6 | `quote` : dernier chiffre hexadécimal faux | **détectée** | — | détectée (X6, X15) |
| V7 | `quote` : chiffres hexadécimaux inversés | **détectée** | — | détectée (X6, X15) |
| V8 | fin : enveloppe re-sérialisée (retour de M2R5-N-1) | **détectée** | **détectée** (`tojson`) | détectée (X1 ; `tojson_fin*`) |
| V9 | fin : résultat sans texte JSON inséré tel quel | survit | survit | détectée (X10 ; `m2r6_resultats`) — M2R6-N-2 |
| V10 | fin : sérialisation du résultat non rattrapée | **détectée** (cycle) | survit | détectée (X9, X10 ; `m2r6_bigint` : arrêt à 10 s) |
| V11 | fin : non transmissible rendu `ok` `null` | **détectée** | — | détectée (X9, X10) |
| V12 | fin : résultat inséré comme chaîne | **détectée** | **détectée** | détectée (23 essais ; 511 différences au harnais) |
| V13 | erreur : `String(e)` au lieu de `e.message` | **détectée** | survit | détectée (V9, X4, X6, X11 ; `erreur_illisible`, `exec_gros`) |
| V14 | erreur : préfixe « Code illisible : » perdu | survit | survit | détectée (X16, ajouté après la première passe ; `m2r6_code_illisible`) — M2R6-N-2 |
| V15 | `worker-ready` : noms non encodés | survit | survit | détectée (X12, `node:vm`) ; survit à l'hôte réel (liste vide) — M2R6-N-2 |
| V16 | `worker-ready` : virgule en tête | survit | — | détectée (X12) — M2R6-N-2 |
| V17 | `call` : `stringify(cap)` au lieu de `quote(cap)` | survit | — | survit — **équivalente** (M2R6-N-4) |
| V18 | `call` : jeton non encodé | survit | — | survit — **équivalente** (jeton hexadécimal de l'hôte) |
| V19 | `quote` : non-chaîne convertie par `String` | survit | — | survit — **équivalente** (tous les appels passent une chaîne) |
| V20 | `errorText` : repli sans préfixe | survit | — | survit — **équivalente** (le préfixe n'est non vide que pour une `SyntaxError`, dont le texte se lit toujours) |

« — » : non rejouée au niveau de l'hôte (16 mutations sur 26 l'ont été : U3 à U11, V1, V3, V4, V8 à V10, V12 à V15).

Bilan : **26 mutations** (6 reprises de M2R5-N-2 ; 20 nouvelles sur `git diff d6d28a0 d59ce53` hors documents, toutes dans
`sandbox-page.ts`, seul code modifié) ; **16 détectées par les tests de N** (les 6 reprises, 10 nouvelles) ; **10
survivent** aux tests de N : **5 équivalentes** (V5, V17 à V20) et **5 non équivalentes** (V4, V9, V14, V15, V16 :
M2R6-N-2), toutes détectées par le relecteur. **Aucune mutation n'est vue seulement par l'e2e de N** (il détecte V8 et
V12, que son vitest voit aussi). Aucun fichier muté n'est resté modifié (`git status` à la fin de chaque mode : seuls les
fichiers du relecteur).

## Chevauchements

- Les 6 fichiers de `d6d28a0..d59ce53` sont dans « Fichiers attribués » de N (fiche `:110-119` : `src/main/extension-host/**`,
  `tests/unit/extensions*.test.ts`, `tests/e2e/extensions*.spec.ts`, `tests/fixtures/extensions/**`,
  `tests/security/extensions/**`, fiche). **Ni `src/main/main.ts` ni fichier d'un autre responsable** ; ni
  `docs/conception/EXTENSIONS_CODE.md`, ni `docs/CONTRACTS.md`, ni `STATUS.md`.
- `node scripts/controle/check-overlaps.mjs --statique` (fusion) : code 0, **aucun chevauchement trouvé** (5 informations
  `FICHIER_PARTAGE` CH-08 et CH-33 connues, hors N).
- `node scripts/controle/check-overlaps.mjs --chantier N` (fusion, référence `52a8d67`) : code 0, **aucun chevauchement
  trouvé** (0 bloquant, 0 à examiner, 0 information ; N : 2 commits non intégrés, base commune `e70c6a8`).
- `git merge-tree --write-tree` de `d59ce53` avec `52a8d67` (`c2e85f1`) et avec L (`7503869`, travail non intégré) :
  code 0 ; aucun fichier commun entre la branche de L et N.
- **Migrations** : aucune migration modifiée ni ajoutée ; `tests/unit/migrations-frozen.test.ts` réussi dans `npm run verify` et rejoué seul sur la fusion (24 réussis, 1 ignoré).
- **Dépendances** : `package.json`, `package-lock.json`, `DEPENDENCIES.md` inchangés.

## Vérifications exécutées

| Commande (copie) | Résultat |
|---|---|
| `git fetch origin` (21:58Z, 22:37Z, 22:47Z) | N `d59ce53` inchangée ; assemblage `52a8d67` inchangé |
| `git merge --no-edit d59ce53` sur `52a8d67` (`/home/user/rv-n-m2r6`) | sans conflit ; arbre `c2e85f1` = `git merge-tree` |
| `node scripts/build.mjs && POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (fusion ; `chmod -R a+rX`) | **2 réussis** (41,3 s ; non root 38,9 s ; root 1,0 s) ; journal `gen/revue-m2r6-N-e2e-nonroot.log` ; `pos-host-*`/`pos-e2e-run-*` : 0 avant, 0 après |
| `TMPDIR=/tmp npm run verify` (fusion `9e70fc2`) | **code 0** (507 s) : typecheck ; « Frontières d’architecture : conformes » ; « aucun chevauchement trouvé » ; **112 fichiers réussis, 1 ignoré ; 1228 tests réussis, 4 ignorés** ; e2e **61 réussis, 1 ignoré** (5,4 min ; l'ignoré : parcours non root sans `POS_E2E_SANDBOX_USER`). **Aucun échec, rien rejoué**. Journal `gen/revue-m2r6-N-verify-fusion.log` |
| `TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=10` (fusion) | **20 réussis** (1,1 min), aucun échec ; `gen/revue-m2r6-N-e2e-x3-repeat.log` |
| `check-overlaps.mjs --statique` et `--chantier N` (fusion) | code 0, aucun chevauchement |
| `npx vitest run` des 9 fichiers de N (tête) | **162 réussis** |
| `npx vitest run` des 59 essais de M2R5-N, inchangés (tête) | 56 réussis ; V8, W2, W3 échouent à l'assertion de leur constat (corrigé) |
| `npx vitest run tests/unit/zz-revue-m2r6-n-prelude.test.ts` (tête) | **16 réussis** (X1 à X16) |
| harnais complété, `-g 'non root'` (`rv-n-m2r6-mut`, `ubuntu`) | 1 réussi (42,5 s) ; 27 scénarios (tableau « Essais ») |
| `python3 gen/revue-m2r6-N-mutations.py vitest …` | 26 mutations : 16 détectées par N, 10 survivent (5 équivalentes) ; relecteur : 21 détectées |
| `python3 gen/revue-m2r6-N-mutations.py hote …` (16 passages non root, 43 à 58 s) | e2e de N : V8, V12 détectées ; harnais du relecteur : 15 sur 16 (V15 : liste vide dans l'hôte réel) |
| R0 : prélude de `36d2ed1`, hôte réel non root, puis `git checkout` | e2e de N en échec ; message forgé au journal |
| `find /tmp -maxdepth 1 \( -name 'pos-e2e-*' -o -name 'pos-host-*' -o -name 'playwright-artifacts-*' \) -mmin +20 -exec rm -rf {} +` après chaque passage e2e (et dans le script de mutations) | exécuté (21:59Z, après chaque mutation, R0, après `verify` et `--repeat-each`, 22:48Z) ; disque à 61 % |

**Compte rendu de N** (fiche, `d59ce53`) : « 1228 tests réussis, 4 ignorés (112 fichiers, 1 ignoré) ; 61 e2e réussis, 1 ignoré » : **reproduit exactement** ; parcours non root « 2 réussis » (`tester`) : **reproduit** avec `ubuntu` ; « 0 dossier `pos-host-*` » et `check-overlaps` : **reproduits** ; mutations « U3, U6, U8, U9 détectées ; enveloppe `done` re-sérialisée détectée » : **reproduit** (U10, U11 aussi). Affirmations inexactes : la formulation de la limite du canal (M2R6-N-1).

## Non vérifié

- **Windows et macOS** : plateformes non activées ; rien n'y est vérifié.
- **Essais sous `node:vm`** : moteur V8 de Node 22, pas celui d'Electron 44 ; les comportements décisifs (fin intacte,
  texte échappé, jeton, `JSON.rawJSON`, `then`) ont été confirmés dans l'hôte réel ; V15/V16 (API restante) ne peuvent pas
  l'être sans casser l'isolation (vérifiés sous `node:vm` seulement).
- **10 mutations sur 26** n'ont pas été rejouées au niveau de l'hôte réel (V2, V5, V6, V7, V11, V16 à V20 : doublons ou
  équivalentes ; le vitest suffit à les classer).
- **Message `lost` dans l'hôte réel** : non provoqué (inchangé depuis M2R5).
- **`POS_E2E_SANDBOX_USER=tester`** (utilisateur de N) : non rejoué ; le relecteur a utilisé `ubuntu`.
- **Travail non intégré de L** (`7503869` puis `551e7f5`) : seule la fusion textuelle avec N a été contrôlée (`merge-tree`).

## Demandes au coordinateur

1. **Intégration de N** (complément de clôture, tête `d59ce53`) : possible. `verify` vert sur la fusion avec `52a8d67` ;
   rejouer `npm run verify` et le parcours non root sur l'assemblage après la fusion (comme d'habitude).
2. **Registre** (`UC38.extensions-x3`), texte proposé à ajouter en fin de preuve (après « clôture proposée au
   propriétaire) ») :

   > ; complément de clôture intégré `<commit>` (revue `revues/2026-09-28-moment-C-mission2r6-N.md`) : M2R5-N-1 levé
   > (enveloppes du code d'appel écrites par concaténation et par un encodeur à références capturées : `toJSON`,
   > accesseurs, `toPrimitive`, `rawJSON`, `then` remplacés depuis l'extension ne fabriquent aucun message, vérifié dans
   > l'hôte réel non root ; jeton inobservable) ; M2R5-N-2 levé (test d'équivalence boucle ⇔ `CAPABILITY_NAME_PATTERN` :
   > U3, U6, U8 à U11 détectées) ; réserves mineures M2R6-N-1 (formulation de la limite du canal dans la fiche) et
   > M2R6-N-2 (5 mutations sur 26 non vues par les tests de N, échec fermé) ; mission 2 close le `<date>` (décision du
   > propriétaire)

3. **Journal des contrats** (`docs/CONTRACTS.md`, § 8) : **aucun changement de contrat** (messages du canal identiques :
   mêmes types, mêmes clés, mêmes textes ; seul texte nouveau : « Résultat non transmissible (JSON attendu). », au lieu de
   « Message non transmissible (JSON attendu). », pour un résultat non sérialisable). Si une ligne est souhaitée :

   > | 2026-09-28 | Module `extensions` (N) | Intégration du complément de clôture de la mission 2 de N (tête `d59ce53`) :
   > enveloppes `call`, `done`, `worker-ready` du code d'appel isolé écrites par concaténation (un `toJSON` de l'extension
   > ne s'applique plus qu'à son résultat et à ses paramètres) ; résultat non sérialisable : « Résultat non transmissible
   > (JSON attendu). » | aucun changement de l'API ni du canal ; aucune migration |

4. **Statut** (`STATUS.md`, ligne UC-38), remplacer la fin « réserves mineures M2R5-N-1 (message de fin réécrit par
   l'extension : un message forgé atteint l'hôte, le courtier le refuse) et M2R5-N-2 (tests de la boucle du nom) » par :

   > **complément de clôture intégré** (`<commit>`) : message de fin et appels du code d'appel écrits sans `JSON.stringify`
   > (aucun message fabriqué par l'extension hors de `pos.call`, vérifié dans l'hôte réel non root) ; règle du nom liée au
   > courtier par un test d'équivalence ; **mission 2 (lot X3, partie 1) close** `<date>` ; réserves mineures M2R6-N-1
   > (rédaction de la fiche) et M2R6-N-2 (tests de cas limites du code d'appel) ; X3 partie 2 et X4 à venir ; Windows et
   > macOS non activés

   `ECARTS.md` (EC-40) : « X3 partie 1 : mission 2 de N achevée (clôture proposée) » → « X3 partie 1 : mission 2 de N
   close `<date>` » (le reste inchangé).
5. **Transmission à N** (P-9, P-10) : M2R6-N-1 (texte prêt ci-dessus, documentation seule) et M2R6-N-2 (4 essais à ajouter)
   comme premières tâches de sa prochaine mission, ou réserves acceptées par la coordination ; aucune relance nécessaire
   pour clore la mission 2.

## Avis final de clôture de la mission 2 de N

**Avis : favorable. La mission 2 de N (UC-38, lot X3 partie 1) peut être close**, avec les réserves écrites M2R6-N-1 et
M2R6-N-2, sans nouvelle relance. La décision reste à la coordination et au propriétaire.

- **Fondement** (résultats vérifiés) : les demandes des relances 1 à 5 et du complément sont faites ; M2R5-N-1 et
  M2R5-N-2 levés sur la branche ; aucun contournement du bac à sable, de l'accord ou du courtier trouvé en sept revues ;
  plus aucun moyen connu de faire partir un message hors de `pos.call` ; jeton inobservable ; isolation vérifiée dans
  l'hôte réel non root (`uid` 1000, seccomp, espaces de noms, racine isolée) ; `npm run verify` vert (1228 tests, 61 e2e) sur la
  fusion ; parcours non root 2 réussis ; X3 20 sur 20 répétés ; 16 mutations sur 26 détectées par les tests de N, les 10
  autres étant équivalentes (5) ou sans effet de sécurité (5) ; aucun chevauchement ; migrations figées.
- **Ce qui reste ouvert, et à qui** :

  | Point | Nature | Responsable proposé |
  |---|---|---|
  | M2R6-N-1 | formulation de la limite du canal et de deux lignes du bilan (texte prêt) | N (documentation, première tâche de sa prochaine mission) ; en attendant, texte exact au registre et au statut (coordination) |
  | M2R6-N-2 | 4 essais de cas limites du code d'appel (X10, X12, X15, X16) | N (même moment) |
  | Intégration du complément et rejeu `verify` + parcours non root sur l'assemblage | intégration | coordination |
  | Clôture de la mission 2 | décision | propriétaire (sur proposition de la coordination) |
  | X3 partie 2 (`ui.panel`, `schedule`, écritures autres que la création) | lot à venir | coordination (moment A d'une mission 3), N pressenti |
  | EC-47 (application par politique) | liste commune des opérations sensibles | coordination |
  | EC-46 (accord propre au poste) | identité du poste | coordination (proposition : K) |
  | X4 (plan de vérification de sécurité exécuté, revue indépendante « Évasion ») | lot à venir | coordination, N ; relecteur indépendant |
  | Windows et macOS (recette, activation) | plateformes non activées | coordination et propriétaire (poste de recette) |
