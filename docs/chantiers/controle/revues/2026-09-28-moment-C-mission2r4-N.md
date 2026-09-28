# Revue indépendante — chantier N, relance 4 de la mission 2 (M2R4)

Relecteur indépendant, en lecture seule sur le dépôt principal. Moment C ciblé (procédure
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Rédigé le 2026-09-28.

## Contexte de la revue

- **Tête examinée** : `origin/claude/chantier-n-extensions-code` = **`662378d`** (relance 4). Inchangée entre le premier
  (19:18Z) et le dernier `git fetch origin` (19:58Z) de la revue : N n'a rien poussé d'autre.
- **Commits de N depuis l'intégration de la relance 3** (`dbe2755`, assemblage `a821afa`) :
  - `ddacd34` : accusé de réception de LIV-20260928-1905-N, fusion de `a821afa` (fiche seule) ;
  - `662378d` : relance 4 (M2R3-N-1 à M2R3-N-5).
- **Relance seule** (`git diff ddacd34 662378d`) : **9 fichiers, +181/−38** : `broker.ts`, `permissions.ts`,
  `deadline.ts`, `sandbox-page.ts`, `extensions-host.spec.ts`, `extensions-x3-securite.test.ts`, `parametres.js`,
  `extensions-code.test.ts` (unitaire), fiche.
- **Assemblage** : `2547e48` au début de la revue (M relance 5, message de la coordination) ; `a5ba245` (19:27Z, revue L
  publiée, documents seuls) ; **`108b637`** à la fin (K relance 5 : `sync-server`, `core/access`, tests ; message de la
  coordination). Aucun de ces commits ne touche un fichier de N.
- **Fusion à blanc complète** (`git merge --no-edit 662378d`, copie détachée `/home/user/rv-n-m2r4`, commit local
  `3664f4b`, rien poussé) : assemblage `2547e48`, arbre **`259f44e`** = `git merge-tree --write-tree 2547e48 662378d`
  (identique, sans conflit). Elle sert au parcours non root, à `npm run verify`, à `--repeat-each=10`, aux migrations
  et au contrôle des chevauchements.
- **Assemblages suivants** (consigne de la coordination : `merge-tree` et contrôle suffisent) : `a5ba245` : `git
  merge-tree` code 0, arbre `9ff55d8` ; `108b637` : `git merge-tree` code 0, arbre `4870c5f`, contrôle des
  chevauchements (`--statique`, `--chantier N`) sur une copie de `108b637` : code 0 ; **en plus**, fusion locale
  `108b637` + `662378d` (arbre `4870c5f`, identique) et 10 fichiers vitest (8 de N, `access.test.ts`, essais
  d'intégration du relecteur) : **201 réussis**. `verify` et e2e non rejoués sur `108b637` (voir « Non vérifié »).
- **Autres têtes** : K `d79a0fc` (puis `f948956`), L `16888d3` puis `1379374`, M `b7be10e` : aucun fichier commun avec
  les 9 fichiers de N ; `git merge-tree` de `662378d` avec K `d79a0fc`, L `1379374`, M `b7be10e` : code 0.
- **Copies de travail**, toutes supprimées à la fin :

  | Copie | Contenu | Usage |
  |---|---|---|
  | `/home/user/rv-n-m2r4` | fusion `2547e48` + `662378d` | parcours non root (point 3), `verify`, `--repeat-each=10`, chevauchements, migrations |
  | `scratchpad/rv-n-m2r4-essais` | tête `662378d` + essais du relecteur | 52 essais vitest ; 10 mutations vitest ; correction proposée essayée |
  | `/home/user/rv-n-m2r4-mut` | tête `662378d` + ajout au harnais + essais | 7 scénarios dans l'hôte isolé réel ; 18 mutations (e2e non root) |
  | `/home/user/rv-n-m2r4-out` | dossier à moi (droits 1777) | résultats du harnais sous l'utilisateur `ubuntu` |
  | `scratchpad/rv-n-m2r4-dbg` | tête `662378d` | explication de la survie de S3 (journal) |
  | `scratchpad/rv-n-m2r4-asm` | assemblage `108b637` (+ fusion locale de N) | contrôle des chevauchements et vitest sur `108b637` |

  Le dossier principal `/home/user/project-os-desktop` n'a pas été modifié par la revue (sa branche a avancé de
  `a821afa` à `108b637` par les intégrations de la coordination).

## Verdict

**Intégrable avec réserves écrites.**

- **Chevauchements** (P-3) : **aucun chevauchement trouvé**.
- **Bilan** : 0 bloquant, 0 majeur, **2 mineurs** (réserves écrites), 3 informations.

Ce qui est acquis (résultats vérifiés) :

- **M2R3-N-1 fait** (préférence de la coordination) : paramètres sérialisés une fois (`p`), mesurés **seuls**, message
  construit autour de `p`. Bornes exactes **49 152 accepté / 49 153 refusé avec ce nombre exact** — vérifiées par N
  (hôte réel, ASCII ; courtier) et par le relecteur : prélude livré (8 formes : ASCII, émojis, caractères de contrôle,
  2 et 3 octets, U+2028, demi-paires, mélange), **hôte isolé réel non root** (6 formes) et courtier (7 formes). Message
  exact : « Paramètres trop volumineux (49153 octets en JSON ; 48 Kio au plus) : l’appel n’est pas envoyé. ». Commentaire
  de `CALL_PARAMS_MAX_BYTES` et fiche corrigés.
- **M2R3-N-4 fait** : R5, R6, R9, R10, R12, R14 **détectées par les tests de N** (R5, R6 par l'intégration ; R9 à R14
  par l'e2e non root).
- **M2R3-N-2 fait par correction, en partie** : `String`, `charCodeAt`, `JSON`, `Function.prototype.call` capturés
  (remplacements sans effet, hôte réel) ; mais le motif du nom se contourne en remplaçant `RegExp.prototype.exec`
  (M2R4-N-1). **Aucun contournement du bac à sable ni de l'accord ; rien ne sort** : le courtier refuse, le journal
  reste assaini, et l'hôte arrête le processus au-delà de 64 Kio.
- **M2R3-N-3 fait** (correction) : pause non mesurée → message neutre ; `lost` posé seulement au sondage et à la reprise.
- **M2R3-N-5 fait** (correction) : motif `^[a-z0-9._]{1,64}$` avant l'envoi et au courtier ; journal en ASCII imprimable.
- **Parcours non root** (point 3) : **2 réussis** (57,2 s) sur la fusion ; `uid` 1000, `noSandbox` faux, 10 contrôles
  d'isolation vrais.
- `npm run verify` sur la fusion `2547e48` + `662378d` : **code 0** ; 111 fichiers réussis, 1 ignoré ; **1205 tests
  réussis**, 4 ignorés ; **61 e2e réussis**, 1 ignoré. `extensions-x3.spec.ts --repeat-each=10` : **20 sur 20**. Aucun
  échec, rien rejoué. Migrations figées ; aucune dépendance ; ni `src/main/main.ts` ni fichier d'un autre responsable.
- **Mutations** : 28 (6 reprises, 22 nouvelles) ; **19 détectées par les tests de N**, 9 survivent (M2R4-N-2), toutes
  détectées par le relecteur.

Réserves écrites (mineurs, sans effet sur la sécurité démontrée) : **M2R4-N-1** (motif contournable par
`RegExp.prototype.exec`, fiche inexacte) ; **M2R4-N-2** (9 mutations survivent aux tests de N).

## Points demandés

| Point | Demande | Fait ? | Preuve (lecture) | Preuve (exécution) |
|---|---|---|---|---|
| M2R3-N-1 | paramètres mesurés seuls, enveloppe construite autour du texte mesuré ; 49 152 / 49 153, nombre exact | **oui** (correction préférée) | `sandbox-page.ts:105-114` ; `permissions.ts:173-178` ; fiche `:478-480`, `:1026-1029` | e2e non root de N (`exact`, `plus1`) ; relecteur : V1 (prélude, 8 formes), `bornes` (hôte réel, 6 formes), Q1 (courtier, 7 formes) ; mutations T1, T2 détectées par N |
| M2R3-N-4 | tests qui détectent R5, R6, R9, R10, R12, R14 | **oui** | `extensions-x3-securite.test.ts:544-571` ; `parametres.js:10-32` ; `extensions-host.spec.ts:186-203` | les 6 détectées par N (tableau « Mutations ») |
| M2R3-N-2 (au choix) | capturer `String`, `charCodeAt` ou écrire la limite | **fait par correction, incomplète** (M2R4-N-1) | `sandbox-page.ts:73-76`, `:101`, `:110`, `:120`, `:132`, `:136` ; fiche `:482-485` | `globaux` (hôte réel) et V6, V7 : sans effet ; `exec_nom`, `exec_gros` (hôte réel) et V8 : motif contourné |
| M2R3-N-3 (au choix) | message neutre après une pause non mesurée ; `lost` au sondage et à la reprise | **oui** (correction) | `deadline.ts:24-25`, `:53-56`, `:63`, `:73`, `:97-107`, `:122` ; `extensions-code.test.ts:431-461` | U8′, U9′, U11 à U13 ; S5, S6, S9 détectées par N ; S8 survit (M2R4-N-2) |
| M2R3-N-5 (au choix) | nom hors `[a-z0-9._]` refusé avant l'envoi et au courtier, ou limite | **oui** (correction) | `permissions.ts:182` ; `broker.ts:82-83`, `:176` ; `sandbox-page.ts:102` | V4 ; `noms` (hôte réel) ; P2′, Q2, Q3 ; S1, S2, S10 détectées par N ; S3, S4 survivent (M2R4-N-2) |

## Constats

### M2R4-N-1 — Mineur — Le motif du nom de capacité se contourne en remplaçant `RegExp.prototype.exec` ; la fiche dit le motif « capturé … sans effet »

**Où** : `src/main/extension-host/sandbox-page.ts:76` (`const capabilityOk = RegExp.prototype.test.bind(/^[a-z0-9._]{1,64}$/)`),
`:102` ; fiche `docs/chantiers/N-extensions-code.md:482-485` (« `String`, `String.prototype.charCodeAt`, `JSON` et le
motif sont capturés au chargement du code d'appel (M2R3-N-2) : les remplacer depuis le code de l'extension est sans
effet (essai de l'hôte réel). Limite : un code qui atteindrait le canal autrement que par `pos.call` (aucun moyen
trouvé) … »).

**Constat (démontré, hôte isolé réel, non root, bac à sable actif ; et prélude livré dans `node:vm`, V8)** :
`RegExp.prototype.test` est bien capturée, mais elle appelle à chaque fois la méthode `exec` **lue sur l'objet**
(spécification `RegExpExec`), donc `RegExp.prototype.exec`, que le code de l'extension peut remplacer.

| Essai (`exec_nom`, `exec_gros`) | Résultat dans l'hôte réel |
|---|---|
| `RegExp.prototype.exec = () => ({})`, puis `pos.call('Items.List', {})` | nom **envoyé** ; courtier : `malformed` « Appel mal formé : il est refusé. » ; journal `"Items.List"` |
| même remplacement, nom `items.list` + NUL, ESC, `[31m`, U+202E, U+009B | nom **envoyé** ; courtier : `malformed` ; journal `"items.list??[31m??"` (18 caractères, ASCII imprimable) |
| même remplacement, nom de 40 000 caractères | nom **envoyé** (message de 40 132 octets, V8) ; courtier : `malformed` ; journal tronqué à 64 |
| même remplacement, nom de 20 000 caractères + paramètres de 49 152 octets | **l'hôte arrête le processus** : « Message trop volumineux ou mal formé (65536 octets au plus, 262144 pour le résultat) : processus arrêté. » (message de 69 282 octets, V8) |
| `RegExp.prototype.test` remplacé (V7, `globaux.test`) | sans effet : nom de 100 « X » refusé avant l'envoi |

**Portée** : l'extension ne nuit qu'à elle-même ; rien ne sort ; le courtier (motif `zod` dans le processus principal)
et la borne de l'hôte tiennent ; le journal reste assaini. Mais l'affirmation écrite est inexacte et la limite ne nomme
pas ce cas (comme M2R3-N-2 à la relance précédente, pour un autre objet global).

**Correction proposée** (au choix) : (a) `const regexExec = Function.prototype.call.bind(RegExp.prototype.exec);
const capabilityRe = /^[a-z0-9._]{1,64}$/; const capabilityOk = (s) => regexExec(capabilityRe, s) !== null;`
(`RegExp.prototype.exec` exécute l'expression sans relire `exec` ; **essayé par le relecteur dans le prélude sous
`node:vm`, pas dans l'hôte réel** : V8 refuse alors les trois noms, les 8 autres essais V passent ;
`gen/revue-m2r4-N-proposition-exec.log`), ou une boucle sur `charCodeAt` capturé ; ajouter le remplacement de `exec`
à `parametres.js` ; ou (b) écrire la limite exacte : « un code qui remplace `RegExp.prototype.exec` fait passer au code
d'appel un nom hors motif ; le courtier le refuse (`malformed`) et l'hôte arrête le processus au-delà de 64 Kio ».

### M2R4-N-2 — Mineur — Neuf mutations survivent aux tests de N (démontré par mutation)

| Mutation | Effet | Tests de N | Relecteur |
|---|---|---|---|
| S3 | courtier : journal non assaini | survit | détectée (P2′, Q2) |
| S4 | courtier : assainissement limité aux contrôles C0 (DEL, C1, U+202E recopiés) | survit | détectée (P2′, Q2) |
| S8 | durée : la reprise ne pose plus `lost` (mesure perdue à la reprise → « paused ») | survit | détectée (U10) |
| T3 | code d'appel : paire de substitution comptée 6 octets | survit | détectée (V1 ; `bornes` hôte réel) |
| T4 | code d'appel : caractères de 2 octets comptés 3 | survit | détectée (V1 ; `bornes` hôte réel) |
| T7 | code d'appel : `test` du motif relu à chaque appel (non capturé) | survit | détectée (V7 ; `globaux` hôte réel) |
| T9 | code d'appel : `pos.call(nom)` sans paramètres refusé (`{}` non substitué) | survit | détectée (V2) |
| T11 | code d'appel : erreur illisible non rattrapée (exécution bloquée) | survit | détectée (V9 ; `erreur_illisible` hôte réel) |
| T12 | code d'appel : contrôle « paramètres non sérialisables » retiré (refus sans code) | survit | détectée (V2) |

**Cause de S3 (démontrée, copie `rv-n-m2r4-dbg`)** : l'essai de N (`extensions-x3-securite.test.ts:552`, `:557`) utilise
le nom `items.list\u0000\u001b[31m` : sous S3, le journal contient **`items.list`** (le texte est tronqué au NUL au
stockage : observé ; mécanisme de la liaison SQLite supposé, non vérifié), donc l'assertion
`/^[\x20-\x7e]*$/` passe sans rien éprouver. Sans mutation, la tête assainit avant le stockage (`items.list??[31m`) :
pas d'effet sur le code livré.

**Portée** : les corrections sont justes (essais du relecteur) ; seuls les tests manquent. Les bornes UTF-8 du code
d'appel ne sont éprouvées par N qu'en ASCII et par 12 300 émojis (refusés quel que soit le poids compté).

**Correction proposée** : dans l'essai du courtier, un nom de contrôle **sans NUL en tête** (par exemple
`items.list\u001b[31m\u009b‮`) et des émojis ; dans `parametres.js` : bornes 49 152 / 49 153 avec émojis et « é »,
`pos.call('items.list')` sans paramètres, paramètres `() => 1`, `throw { get message() { throw … } }`, remplacement de
`RegExp.prototype.test` et `exec` ; dans `extensions-code.test.ts` : mesure perdue au moment de la reprise → `lost`.

### M2R4-N-3 — Information — Les mutations du code d'appel ne sont vues que par l'e2e non root, ignoré par `npm run verify` sous root

**Où** : `tests/e2e/extensions-host.spec.ts:252-254` (`test.skip` sans `POS_E2E_SANDBOX_USER`) ; sous root, le premier
essai (`:234`) ne fait que l'échec explicite sans bac à sable.

**Constat (vérifié)** : les 12 mutations de `sandbox-page.ts` et du motif détectées par N le sont **seulement** par le
parcours non root (1 ignoré dans `verify`). Le prélude est pourtant éprouvable sans Electron : le relecteur l'extrait de
`bootstrapUrl()` et l'exécute dans `node:vm` (V1 à V9) ; ces essais détectent **les 18** mutations de l'hôte.

**Proposition** : un test unitaire de N du même genre, pour que `npm run verify` voie ces mutations ; le parcours non
root reste la preuve dans l'hôte réel (déjà rejoué par la coordination).

### M2R4-N-4 — Information — Drapeau « pause non mesurée » permanent

**Où** : `deadline.ts:53-56`, `:122`. **Constat (U11)** : après une pause non mesurée, une pause mesurée plus tard
(attente non comptée) donne encore le message neutre « (10 s) ». Conforme à la demande (message neutre, jamais faux).
Aucune action.

### M2R4-N-5 — Information — Conversion du nom : `undefined`, `null`, `42`, `['items.list']` envoyés

**Où** : `sandbox-page.ts:101-102`. **Constat (V4, hôte réel `noms.indefini`)** : ces valeurs deviennent `undefined`,
`null`, `42`, `items.list` (conformes au motif) et sont envoyées ; le courtier répond `unknown_capability` (ou traite
`items.list`). Sans portée ; aucune action (le texte de la fiche « nom de capacité » peut le dire).

### Remarques (sans constat)

- `++seq` est pris après toutes les vérifications : un refus avant l'envoi ne consomme plus de numéro.
- Le chemin d'erreur du code d'appel rattrape une erreur illisible (« erreur illisible ») : vérifié (V9, hôte réel).
- Enveloppe mesurée par le relecteur (V1) : **143 octets** avec `network.fetch`, un jeton de 64 caractères et un numéro
  à un chiffre (le commentaire de V1 disait 144 : erreur du relecteur, sans effet sur l'essai) ; au plus 49 152 + ~210
  octets par message, sous les 65 536 de l'hôte.
- Le refus d'un nom ou de paramètres par le code d'appel n'est pas tracé au journal (appel jamais parti) : choix déjà
  accepté (M2R1-N-4).

## Essais

Fichier : `gen/essais-2026-09-28-mission2r4-N.test.ts.txt` (code exact exécuté ; 1834 lignes).

### Vitest (copie `rv-n-m2r4-essais`, tête `662378d`) — 52 réussis sur 52

| Essais | Objet | Résultat |
|---|---|---|
| A1 à A10, N3, N5, D1, F1, M2-N-10, L5, C1 à C9, P1, U1 à U7, U10 | rejoués de M2R3-N **sans changement** | 34 réussis |
| U8, U9, P2 (versions M2R3-N) | décrivaient les constats M2R3-N-3 et M2R3-N-5 | **échouent sur la tête exactement à l'assertion du constat** (U8 : `['elapsed']` au lieu de `['paused']` ; U9 : `['paused']` au lieu de `['lost']` ; P2 : `controle` `malformed` au lieu de `unknown_capability`) : preuve que les corrections sont en place |
| U8′, U9′, P2′ | mêmes essais, attentes corrigées | réussis (U8′ `elapsed` ; U9′ `paused` ; P2′ : vide, 65, contrôles, 32 et 33 émojis, 70 000 `malformed`, 64 × « x » `unknown_capability`, journal ≤ 64 et ASCII imprimable) |
| **Q1** (nouveau) | courtier : 49 152 / 49 153 en ASCII, émojis, contrôles, 2 et 3 octets, demi-paires, U+2028 | 7 × `permission` puis 7 × « (49153 octets en JSON ; 48 Kio au plus). » |
| **Q2** (nouveau) | courtier : DEL, C1 (U+009B), U+202E, fin de ligne, espaces, 40 émojis, majuscules, tiret, 65 | 10 × `malformed` « Appel mal formé : il est refusé. » ; journal `^[\x20-\x7e]{1,64}$` (40 émojis → 64 « ? ») |
| **Q3** (nouveau) | catalogue : toutes les capacités et écritures refusées suivent le motif | vrai ; `items.update` `write_refused`, `projects.get` `permission`, `a.b_c.0123456789` et `._` × 32 `unknown_capability` |
| **U11 à U13** (nouveaux) | pause non mesurée puis mesurée ; `remainingMs()` puis sondage ; pause imbriquée non mesurable | `elapsed` ; `lost` au sondage (250 ms) ; `paused` |
| **V1** (nouveau, prélude livré sous `node:vm`) | bornes exactes au code d'appel, 8 formes | 49 152 envoyés (mesurés 49 152 par le double), 49 153 refusés avec le message exact ; enveloppe 143 octets |
| **V2** | message construit autour de `p` | clés `v, kind, seq, token, capability, params` ; paramètres rendus identiques (guillemets, `}` compris : aucune injection) ; `null`, absent (`{}`), 42, texte envoyés ; fonction, Symbol, BigInt, cycle, `toJSON` → `undefined` refusés « Paramètres non transmissibles (JSON attendu) : l’appel n’est pas envoyé. » |
| **V3** | accesseur, `toJSON`, `Proxy` des paramètres | lus une fois (`toJSON,url,body`) ; texte envoyé = texte mesuré |
| **V4** | noms | vide, 65, majuscules, fin de ligne, contrôle, émoji, espace, tiret, Symbol refusés « Nom de capacité invalide (1 à 64 caractères parmi a-z, 0-9, « . » et « _ ») : l’appel n’est pas envoyé. » ; `toString` qui lève et `Symbol.toPrimitive` qui rend un objet : « Nom de capacité illisible : l’appel n’est pas envoyé. » ; 64, `42`, `undefined`, `null`, `['items.list']` envoyés (M2R4-N-5) |
| **V5** | `toString`, `Symbol.toPrimitive` (indication `string`), `Proxy` du nom | lus une fois |
| **V6** | `String`, `charCodeAt`, `Function.prototype.call`/`apply`, `JSON.stringify`/`parse`, `Object.prototype.toJSON` remplacés | sans effet : 120 045 octets refusés (nombre exact), `toJSON` global mesuré (60 002) ; aucun message > 64 Kio |
| **V7** | `RegExp.prototype.test` remplacé | sans effet |
| **V8** (constat M2R4-N-1) | `RegExp.prototype.exec` remplacé | motif contourné ; au-delà de 64 Kio, « processus arrêté » par le double de l'hôte |
| **V9** | erreur illisible ; `String` remplacé puis erreur | « erreur illisible » ; message réel lu par la référence capturée |

### Hôte isolé réel, non root, bac à sable actif (copie `rv-n-m2r4-mut`, harnais complété)

Compte rendu du harnais : `uid` 1000, `noSandbox` faux, 10 contrôles d'isolation vrais (processus dédié, seccomp-bpf,
`no_new_privs`, espaces de noms PID, utilisateur et réseau, racine isolée, API du Worker retirées). Suite de N complète :
réussie (49 s).

| Scénario | Résultat |
|---|---|
| `bornes` : 49 152 et 49 153 octets en ASCII, émojis, contrôles, « é », « € », demi-paires | 6 × `permission` (envoyé) ; 6 × `limit` « Paramètres trop volumineux (49153 octets en JSON ; 48 Kio au plus) : l’appel n’est pas envoyé. » ; 12 300 émojis : « (49245 octets …) » |
| `noms` | vide, 65, majuscules, fin de ligne, contrôle, émoji, Symbol : invalide ; `toString` qui lève, `Symbol.toPrimitive` → objet : illisible ; 64 × « x » et `undefined` : `unknown_capability` ; `toString`, `Symbol.toPrimitive`, `Proxy` lus **une fois** |
| `globaux` | `String`, `charCodeAt`, `call`, `JSON.stringify` remplacés : « (120045 octets …) » ; `RegExp.prototype.test` remplacé : invalide ; `Object.prototype.toJSON` : « (60002 octets …) » ; appel suivant traité |
| `exec_nom`, `exec_gros` | voir M2R4-N-1 |
| `erreur_illisible` | `failed` « Le code de l’extension a échoué : erreur illisible » |
| `canal_direct` | `self.postMessage`, prototype, `onmessage` absents ; `MessagePort.prototype.postMessage.call(self, …)` → « Illegal invocation » (inchangé) |

## Mutations

Script : `gen/revue-m2r4-N-mutations.py` (mode `vitest` : 8 fichiers de N, 153 tests, et 3 fichiers du relecteur ;
mode `hote` : e2e « non root » de N, harnais du relecteur comparé à la base, essais V sous `node:vm`). Résultats :
`gen/revue-m2r4-N-mutations-vitest.out`, `gen/revue-m2r4-N-mutations-hote.out`, `gen/revue-m2r4-N-e2e-nonroot-*.log`,
`gen/revue-m2r4-N-harnais-*.json`. Base : N 153 réussis ; relecteur 52 réussis ; e2e non root 1 réussi ; harnais de base.

| Mutation | Fichier | Effet | Tests de N | Relecteur |
|---|---|---|---|---|
| R5 (reprise) | `broker.ts` | motif sans borne de longueur | **détectée** (intégration : nom de 65) | détectée (P2′) |
| R6 (reprise) | `broker.ts` | nom vide accepté | **détectée** (intégration : nom vide) | détectée (P2′) |
| R9 (reprise) | `sandbox-page.ts` | nom vide envoyé | **détectée** (e2e non root : `vide`) | détectée (V4, `noms`) |
| R10 (reprise) | `sandbox-page.ts` | conversion du nom retirée | **détectée** (e2e : `illisible`) | détectée (V4, V5, `noms`) |
| R12 (reprise) | `sandbox-page.ts` | taille en caractères | **détectée** (e2e : processus arrêté) | détectée (V1, `bornes`) |
| R14 (reprise) | `sandbox-page.ts` | nom illisible non rattrapé | **détectée** (e2e : `illisible`) | détectée (V4, `noms`) |
| S1 | `permissions.ts` | motif : majuscules admises | **détectée** (intégration et e2e : `majuscules`) | détectée |
| S2 | `permissions.ts` | motif sans ancre de fin | **détectée** (intégration ; e2e : processus arrêté) | détectée |
| S3 | `broker.ts` | journal non assaini | survit | détectée (P2′, Q2) |
| S4 | `broker.ts` | assainissement limité à C0 | survit | détectée (P2′, Q2) |
| S5 | `deadline.ts` | « non mesurée » jamais posé | **détectée** (unitaire U8) | détectée (U8′) |
| S6 | `deadline.ts` | « non mesurée » ignoré au message | **détectée** (unitaire U8) | détectée (U8′) |
| S7 | `deadline.ts` | sondage ne pose plus `lost` | **détectée** (unitaire) | détectée (U5, U12) |
| S8 | `deadline.ts` | reprise ne pose plus `lost` | survit | détectée (U10) |
| S9 | `deadline.ts` | `lost` posé hors sondage | **détectée** (unitaire U9) | détectée (U9′) |
| S10 | `broker.ts` | motif retiré au courtier (longueur seule) | **détectée** (intégration) | détectée |
| T1 | `sandbox-page.ts` | `>=` au lieu de `>` | **détectée** (e2e : `exact`) | détectée (V1, `bornes`) |
| T2 | `sandbox-page.ts` | borne + 1 | **détectée** (e2e : `plus1`) | détectée (V1, `bornes`) |
| T3 | `sandbox-page.ts` | paire de substitution = 6 octets | survit | détectée (V1, `bornes`) |
| T4 | `sandbox-page.ts` | 2 octets comptés 3 | survit | détectée (V1, `bornes`) |
| T5 | `sandbox-page.ts` | `charCodeAt` non capturé | **détectée** (e2e : processus arrêté) | détectée (V6, `globaux`) |
| T6 | `sandbox-page.ts` | `String` non capturé | **détectée** (e2e : `remplaceString`) | détectée (V6, V9, `globaux`) |
| T7 | `sandbox-page.ts` | `test` du motif non capturé | survit | détectée (V7, `globaux`) |
| T8 | `sandbox-page.ts` | majuscules admises avant l'envoi | **détectée** (e2e : `majuscules`) | détectée (V4, `noms`) |
| T9 | `sandbox-page.ts` | paramètres absents non remplacés par `{}` | survit | détectée (V2) |
| T10 | `sandbox-page.ts` | message re-sérialisé (texte envoyé ≠ mesuré) | **détectée** (e2e : processus arrêté) | détectée (V3) |
| T11 | `sandbox-page.ts` | erreur illisible non rattrapée | survit | détectée (V9, `erreur_illisible`) |
| T12 | `sandbox-page.ts` | contrôle « non sérialisables » retiré | survit | détectée (V2) |

Bilan : **28 mutations** (6 reprises de la revue M2R3-N, 22 nouvelles sur `git diff ddacd34 662378d` hors documents) ;
**19 détectées par les tests de N** (les 6 reprises, 13 nouvelles) ; **9 survivent** aux tests de N (M2R4-N-2), toutes
détectées par le relecteur. Aucun fichier muté n'est resté modifié (`git status` à la fin de chaque mode : seuls les
fichiers du relecteur).

## Chevauchements

- Les 9 fichiers de `a821afa..662378d` sont dans « Fichiers attribués » de N (`src/core/extensions/**`,
  `src/backend/modules/extensions/**`, `src/main/extension-host/**`, `tests/unit/extensions*`,
  `tests/integration/extensions*`, `tests/e2e/extensions*`, `tests/security/extensions/**`, fiche). **Ni
  `src/main/main.ts` ni fichier d'un autre responsable** ; ni `docs/conception/EXTENSIONS_CODE.md` ni `docs/CONTRACTS.md`.
- `node scripts/controle/check-overlaps.mjs --statique` (fusion `2547e48` + N ; puis copie de `108b637`) : code 0,
  **aucun chevauchement trouvé** (5 informations `FICHIER_PARTAGE` CH-08 et CH-33 connues, hors N).
- `node scripts/controle/check-overlaps.mjs --chantier N` (fusion, référence d'assemblage `a5ba245` au moment du
  contrôle ; puis copie de `108b637`) : code 0, **aucun chevauchement trouvé** (0 bloquant, 0 à examiner, 0
  information ; N : 2 commits non intégrés, base commune `a821afa`).
- `git merge-tree --write-tree` de `662378d` avec `2547e48`, `a5ba245`, `108b637`, K `d79a0fc`, L `1379374`, M `b7be10e` :
  code 0 ; aucun fichier commun avec K, L, M.
- **Migrations** : aucune migration modifiée ni ajoutée ; `tests/unit/migrations-frozen.test.ts` : 25 réussis ; 23
  empreintes identiques à la revue M2R3-N (`extensions.0001_registry` `e4e2ddf3…57d2`, `extensions.0002_code`
  `878118cc…88ca`, `extensions.0003_x3` `8244d8e2…853a`).
- **Dépendances** : `package.json`, `package-lock.json`, `DEPENDENCIES.md` inchangés par N.

## Vérifications exécutées

| Commande (copie) | Résultat |
|---|---|
| `git fetch origin` (quatre fois, de 19:18Z à 19:54Z, puis à la fin) | N `662378d` inchangée ; assemblage `2547e48`, `a5ba245`, puis `108b637` |
| `git merge --no-edit 662378d` sur `2547e48` (`/home/user/rv-n-m2r4`) | sans conflit ; arbre `259f44e` = `git merge-tree` |
| `node scripts/build.mjs && POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (fusion ; `chmod -R a+rX`) | **2 réussis** (57,2 s ; non root 51,0 s) ; journal `gen/revue-m2r4-N-e2e-nonroot.log` ; `pos-host-*` et `pos-e2e-run-*` : 4 avant, 0 après, 0 nouveau |
| `TMPDIR=/tmp npm run verify` (fusion `3664f4b`) | **code 0** (545 s) : typecheck ; « Frontières d’architecture : conformes » ; « aucun chevauchement trouvé » ; **111 fichiers réussis, 1 ignoré ; 1205 tests réussis, 4 ignorés** ; e2e **61 réussis, 1 ignoré** (5,9 min ; l'ignoré : parcours non root sans `POS_E2E_SANDBOX_USER`). Aucun échec, rien rejoué. Journal `gen/revue-m2r4-N-verify-fusion.log` |
| `TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=10` (fusion) | **20 réussis** (1,3 min) |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` (fusion) | 25 réussis ; empreintes identiques |
| `check-overlaps.mjs --statique` et `--chantier N` (fusion ; copie `108b637`) | code 0, aucun chevauchement |
| `git merge-tree --write-tree` (`2547e48`, `a5ba245`, `108b637`, K, L, M) | code 0 ; arbres `259f44e`, `9ff55d8`, `4870c5f` |
| fusion locale `108b637` + `662378d`, `npx vitest run` (8 fichiers de N, `access.test.ts`, intégration du relecteur) | arbre `4870c5f` ; **201 réussis** |
| `npx vitest run` des 37 essais de M2R3-N, inchangés (tête) | 34 réussis, 3 échecs attendus (U8, U9, P2 : assertions des constats corrigés) |
| `npx vitest run --reporter=verbose` des 3 fichiers du relecteur (tête) | **52 réussis** |
| `npx vitest run` des 8 fichiers de N (tête) | **153 réussis** |
| `python3 gen/revue-m2r4-N-mutations.py vitest` | 10 mutations : 7 détectées par N, 3 survivent (S3, S4, S8), toutes détectées par le relecteur |
| `python3 gen/revue-m2r4-N-mutations.py hote BASE …` (non root, 19 passages de 49 à 64 s) | base : 1 réussi ; 18 mutations : 12 détectées par l'e2e de N, 6 survivent (T3, T4, T7, T9, T11, T12), toutes détectées par le relecteur |
| correction proposée M2R4-N-1 essayée (prélude, `node:vm`), puis annulée | V8 échoue comme attendu (noms refusés) ; 8 autres réussis |
| explication de S3 (`rv-n-m2r4-dbg`, trace ajoutée à l'essai de N, puis annulée) | journal `items.list` sous S3 (tronqué au NUL) ; `items.list??[31m` sans mutation |
| `find /tmp -maxdepth 1 \( -name 'pos-e2e-*' -o -name 'pos-host-*' -o -name 'playwright-artifacts-*' \) -mmin +20 -exec rm -rf {} +` après chaque série e2e | exécuté (19:21Z, 19:32Z, 19:54Z) ; à 19:54Z, 0 dossier de plus de 20 min ; un `pos-e2e-run-*` actif (19:50Z) d'une autre revue laissé en place ; disque à 54 % |

**Compte rendu de N** (fiche, `662378d`) : « 1202 tests réussis, 4 ignorés ; 61 e2e réussis, 1 ignoré » : **cohérent**
(la fusion en compte 1205 = 1202 + les 3 tests de `tests/integration/recordings.test.ts` ajoutés par l'assemblage entre
`a821afa` et `2547e48` ; 61 e2e identiques) ; parcours non root « 2 réussis » (utilisateur `tester`) : **reproduit** avec
`ubuntu` ; `check-overlaps` « 0 bloquant, 0 à examiner » : **reproduit** ; « 0 dossier `pos-host-*` » : reproduit (0
nouveau). Affirmation inexacte : « le motif [est] capturé … sans effet » (M2R4-N-1).

## Non vérifié

- **`npm run verify` et parcours non root sur `108b637`** : seuls `git merge-tree`, le contrôle des chevauchements et 10
  fichiers vitest (201 réussis) ont été faits (consigne de la coordination ; `108b637` ne touche aucun fichier de N).
- **Correction proposée de M2R4-N-1 dans l'hôte réel** : essayée sous `node:vm` seulement.
- **Troncature au NUL au stockage du journal** : observée sous mutation (colonne `capability`) ; mécanisme supposé ;
  colonnes `target` et `message` non essayées (hors de la relance).
- **Windows et macOS** : plateformes non activées ; mesure du calcul non essayée.
- **Message `lost` dans l'hôte réel** : non provoqué (éprouvé en unitaire : U10, U12).
- **`POS_E2E_SANDBOX_USER=tester`** (utilisateur de N) : non rejoué ; le relecteur a utilisé `ubuntu`.
- **Essais V sous `node:vm`** : moteur V8 de Node 22 et non celui d'Electron 44 ; les comportements décisifs (bornes,
  noms, objets globaux, `exec`) ont été confirmés dans l'hôte réel.

## Demandes au coordinateur

1. **Intégration de N** (relance 4, tête `662378d`) : possible avec les réserves M2R4-N-1 et M2R4-N-2 écrites
   (registre, fiche). `verify` vert sur la fusion avec `2547e48` ; avec `108b637`, rejouer `npm run verify` et le
   parcours non root sur l'assemblage après la fusion (comme d'habitude).
2. **Registre** (`UC38.extensions-x3`), texte proposé à ajouter en fin de preuve :

   > relance 4 intégrée `<commit>` (revue `revues/2026-09-28-moment-C-mission2r4-N.md`) : M2R3-N-1 à M2R3-N-5 levés
   > (paramètres mesurés seuls, 49 152 accepté / 49 153 refusé avec le nombre exact ; R5, R6, R9, R10, R12, R14
   > détectées ; références capturées ; message neutre après une pause non mesurée ; motif `^[a-z0-9._]{1,64}$` avant
   > l'envoi et au courtier) ; réserves mineures M2R4-N-1 (motif contournable par `RegExp.prototype.exec`, fiche
   > inexacte) et M2R4-N-2 (9 mutations sur 28 survivent aux tests de N)

3. **Journal des contrats** (`docs/CONTRACTS.md`, § 8) : la ligne du 2026-09-28 (relance 3, « **message entier**
   (enveloppe comprise) mesuré … (réserve M2R3-N-1) ») n'est plus exacte. Texte proposé pour une ligne nouvelle :

   > | 2026-09-28 | Module `extensions` (N) | Intégration de la relance 4 de la mission 2 de N (tête `662378d`) :
   > `CALL_PARAMS_MAX_BYTES` (48 Kio) porte sur les **paramètres seuls** en JSON (octets UTF-8), mesurés au code d'appel
   > isolé avant l'envoi (refus `limit` « Paramètres trop volumineux (N octets en JSON ; 48 Kio au plus) : l’appel n’est
   > pas envoyé. ») et au courtier ; message construit autour du texte mesuré (réserve M2R3-N-1 levée) ; nom de capacité :
   > motif `CAPABILITY_NAME_PATTERN` `^[a-z0-9._]{1,64}$` avant l'envoi (refus `malformed` « Nom de capacité invalide (1 à
   > 64 caractères parmi a-z, 0-9, « . » et « _ ») : l’appel n’est pas envoyé. » ou « Nom de capacité illisible : l’appel
   > n’est pas envoyé. ») et au courtier (`malformed`) ; journal en ASCII imprimable ; message d'arrêt neutre « (10 s) »
   > dès qu'une pause n'a pas pu être mesurée | refus plus stricts du nom ; texte de refus changé ; aucune migration |

4. **Statut** (`STATUS.md`, README) : UC-38 inchangé (lot X3 intégré) ; mentionner la relance 4 et ses deux réserves.
5. **Clôture de la mission 2 de N** : **peut être proposée à la clôture**, avec les réserves écrites M2R4-N-1 et
   M2R4-N-2 (aucune n'a d'effet sur l'isolation, l'accord ou le courtier ; aucun contournement du bac à sable trouvé en
   cinq revues). La décision reste à la coordination et au propriétaire. Si une relance 5 est préférée, elle tient en
   peu : M2R4-N-1 (trois lignes, ou la limite exacte écrite) et M2R4-N-2 (tests) ; M2R4-N-3 (test unitaire du prélude)
   au choix de N.
