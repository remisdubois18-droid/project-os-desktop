# Revue indépendante — chantier N, relance 3 de la mission 2 (M2R3)

Relecteur indépendant, en lecture seule sur le dépôt principal. Moment C ciblé (procédure
`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à P-10). Rédigé le 2026-09-28.

## Contexte de la revue

- **Tête examinée** : `origin/claude/chantier-n-extensions-code` = **`3d22cf3`**. Inchangée entre le premier
  (17:55Z) et le dernier `git fetch origin` (18:52Z) de la revue.
- **Commits de N depuis la revue précédente** (tête `25c39f0`, intégrée en `360c1af`) :
  - `8eb42c0` : accusé de réception de LIV-20260928-1745-N, fusion de l'assemblage `f9a552f` ;
  - `3d22cf3` : relance 3 de la mission 2 (M2R2-N-1 à M2R2-N-3, EC-48).
- **Relance seule** (`git diff 8eb42c0 3d22cf3`) : **11 fichiers, +204/−38** (`broker.ts`, `permissions.ts`,
  `deadline.ts`, `host.ts`, `sandbox-page.ts`, deux e2e, `builder.ts`, `parametres.js`, un test unitaire, la fiche).
- **Assemblage** : `77a86ae` au début de la revue ; **`a04d6df`** à 18:11Z (message de la coordination : EC-48 fermé
  par `scripts/run-e2e.mjs`, dossier `pos-e2e-run-*` propre à chaque passage). `a04d6df` ne touche aucun fichier de N
  (`ECARTS.md`, `LIVRAISONS.md`, `scripts/run-e2e.mjs`).
- **Assemblage** encore avancé à **`1d555e6`** (18:47Z, relance 4 de K intégrée : `sync-server`, `sync/service.ts`,
  `core/access/targets.ts`, tests et documents ; **aucun fichier de N**) : `verify` déjà en cours sur `a04d6df` ; pour
  `1d555e6`, `git merge-tree --write-tree 1d555e6 3d22cf3` (arbre `b798e9b`, sans conflit) et contrôle des
  chevauchements (`--statique` et `--chantier N`, copie de l'assemblage `1d555e6`) : code 0, aucun chevauchement.
- **Fusions à blanc** (`git merge --no-edit 3d22cf3`, copie détachée `/home/user/rv-n-m2r3`, commits locaux, rien
  poussé) :

  | Assemblage | Fusion | Arbre | `git merge-tree --write-tree` | Usage |
  |---|---|---|---|---|
  | `77a86ae` | `8c8b62d` | `ed9fa70` | `ed9fa70` (identique), sans conflit | parcours non root, EC-48 |
  | `a04d6df` | `cb8f2f7` | `ee47f69` | `ee47f69` (identique), sans conflit | parcours non root, EC-48, `verify`, `--repeat-each=10`, chevauchements, migrations |

- **Autres têtes** : K `5a3c5b2`, L `3b76bcc`, M `9630da3` ; aucune ne modifie un des 11 fichiers de N ;
  `git merge-tree` de `3d22cf3` avec chacune : sans conflit.
- **Copies de travail**, toutes supprimées à la fin :

  | Copie | Contenu | Usage |
  |---|---|---|
  | `/home/user/rv-n-m2r3` | fusions à blanc ci-dessus | parcours non root (point 4), EC-48 (point 3), `verify` (point 6), chevauchements (point 5) |
  | `scratchpad/rv-n-m2r3-essais` | tête `3d22cf3` + essais du relecteur | 37 essais, 8 mutations unitaires et d'intégration |
  | `/home/user/rv-n-m2r3-mut` | tête `3d22cf3` + ajout au harnais | essais dans l'hôte isolé réel, 8 mutations de l'hôte, MQ13 |
  | `/home/user/rv-n-m2r3-tmp`, `/home/user/rv-n-m2r3-out` | dossiers à moi (droits 1777) | `TMPDIR` isolé (EC-48, mutations), résultats du harnais |
  | `scratchpad/rv-n-m2r3-asm` | assemblage `1d555e6` | contrôle des chevauchements |

  Le dossier principal `/home/user/project-os-desktop` n'a pas été modifié par la revue (sa branche a avancé de
  `77a86ae` à `1d555e6` par les intégrations de la coordination).

## Verdict

**Intégrable avec réserves écrites.**

- **Chevauchements** (P-3) : **aucun chevauchement trouvé**.
- **Bilan** : 0 bloquant, 0 majeur, **2 mineurs** (réserves écrites), 3 informations.

Ce qui est acquis (résultats vérifiés) :

- **M2R2-N-1 fait.** MQ2 et MQ5 : **détectées par les tests de N** (nouveau test de `widenedOrigins`). MQ14 (messages
  d'arrêt inversés) : **détectée** par l'e2e non root de N (messages exacts de « boucle » et « calcul »). MQ13 (les deux
  textes du dialogue sans hôtes) : **détectée** par le nouvel e2e de N (`extensions-x3.spec.ts`), dans ses deux formes.
- **M2R2-N-2 fait.** Trois messages exacts (`elapsed`, `paused`, `lost`) ; « de calcul » a disparu. Hôte isolé réel,
  non root : pause mesurée (choix en 3 s) puis calcul sans fin → « Durée maximale dépassée (10 s, attente du choix non
  comptée) » en 13,1 s ; 4 s de calcul, choix, puis calcul → même message en 13,1 s ; « boucle » → « (10 s) ».
- **M2R2-N-3 fait** (correction, pas seulement limite écrite). Une seule sérialisation : accesseur `get`, `toJSON` et
  `toString` du nom **lus une fois** (hôte réel) ; le texte envoyé est celui qui est mesuré. Nom de capacité borné
  (vide, 65 et 70 000 caractères refusés `malformed` avant l'envoi ; 64 envoyé) ; refus clair ; exécution terminée.
- **EC-48 fait** pour la spec de N : 3 dossiers `pos-host-*` créés par passage, **0 restant**, avec et sans le dossier
  propre au passage du script de `a04d6df` (`POS_E2E_KEEP_TMP=1` : la spec de N se nettoie d'elle-même).
- **Parcours non root** (point 4) : **2 réussis** sur les deux fusions ; bac à sable actif (`uid` 1000, 10 contrôles
  d'isolation vrais).
- **Aucun contournement du bac à sable ni de l'accord** : les 27 essais d'intégration (A1 à A10, C1 à C9, P1, P2…)
  passent ; dans l'hôte réel, les contournements du code d'appel (M2R3-N-2) n'arrêtent que le processus de
  l'extension ; rien ne sort, le courtier refuse.
- `npm run verify` sur la fusion `a04d6df` + `3d22cf3` : **code 0** ; 111 fichiers réussis, 1 ignoré ; **1195 tests réussis**, 4 ignorés ; **61 e2e réussis**, 1 ignoré ; `extensions-x3.spec.ts --repeat-each=10` : **20 sur 20**. Migrations inchangées ; aucune dépendance
  nouvelle ; aucun fichier d'un autre responsable ; ni `src/main/main.ts`.

Réserves écrites (mineurs, sans effet sur la sécurité démontrée) : **M2R3-N-1** (borne et message des paramètres :
enveloppe comptée) ; **M2R3-N-4** (six mutations des corrections survivent aux tests de N).

## Points demandés

| Point | Demande | Fait ? | Preuve (lecture) | Preuve (exécution) |
|---|---|---|---|---|
| M2R2-N-1 | tests qui détectent MQ2, MQ5, MQ14 ; e2e des deux textes « (local) » | **oui** | `tests/unit/extensions-code.test.ts:411-429` ; `tests/e2e/extensions-host.spec.ts:180`, `:210` ; `tests/e2e/extensions-x3.spec.ts:110-148` | MQ2, MQ5 détectées (unitaire de N) ; MQ14 détectée (e2e non root de N) ; MQ13a et MQ13b détectées (e2e de N) |
| M2R2-N-2 | message d'arrêt exact après une pause mesurée ; test | **oui** (deux cas rares restent imprécis, M2R3-N-3) | `deadline.ts:10`, `:95-99`, `:116` ; `host.ts:179-189` | U5 à U10 ; hôte réel : `pause_calcul`, `calcul_pause_calcul`, `boucle`, `calcul` |
| M2R2-N-3 | JSON mesuré envoyé une fois ; nom de capacité borné, refus clair | **oui** (écarts : M2R3-N-1, M2R3-N-2) | `sandbox-page.ts:95-109` ; `broker.ts:82` ; `permissions.ts:178-179` | hôte réel : `accesseurs`, `capacites`, `borne` ; courtier : P2 |
| EC-48 | `extensions-host.spec.ts` retire `pos-host-harness-*` et `pos-host-run-*` | **oui** | `extensions-host.spec.ts:71-74`, `:98-100` | passages isolés : 3 créés, 0 restant (deux fusions, avec et sans `POS_E2E_KEEP_TMP`) |

## Constats

### M2R3-N-1 — Mineur — Le code d'appel mesure le message entier : borne des paramètres et nombre affiché inexacts

**Où** : `src/main/extension-host/sandbox-page.ts:102-107` ; écrit : `src/core/extensions/permissions.ts:173-177`
(« Paramètres d'un appel au courtier, mesurés en JSON »), fiche `docs/chantiers/N-extensions-code.md:474-476`,
`docs/CONTRACTS.md:297` (« paramètres d'un appel au courtier bornés à 48 Kio en JSON »).

**Constat (démontré, hôte isolé réel, non root)** : depuis la sérialisation unique, la taille comparée à
`CALL_PARAMS_MAX_BYTES` est celle du **message** (`v`, `kind`, `seq`, jeton, nom de capacité, puis paramètres), et le
refus affiche ce nombre comme celui des paramètres. Le courtier, lui, mesure les paramètres seuls.

| Essai (`borne`) | Avant (revue M2R2-N, `25c39f0`) | Maintenant (`3d22cf3`) |
|---|---|---|
| paramètres de **49 152 octets** en JSON exactement | envoyés (refus `permission` du courtier) | **refusés avant l'envoi** : « Paramètres trop volumineux (**49295** octets en JSON ; 48 Kio au plus) » |
| enveloppe mesurée | — | **143 octets** (varie avec la longueur du jeton et du nom de capacité) |
| paramètres de 49 009 octets (message de 49 152) | envoyés | envoyés (`permission`) |
| paramètres de 49 010 octets (message de 49 153) | envoyés | refusés « (49153 octets en JSON …) » |
| 12 000 caractères de contrôle (e2e de N) | « (72061 octets …) » | « (**72204** octets …) » |
| 12 300 émojis (49 261 octets de paramètres) | refus « (49261 octets …) » | refus « (**49404** octets …) » |

**Portée** : texte et borne effective plus stricts d'environ 150 octets ; aucun effet sur la sécurité (la borne reste
sous les 64 Kio de l'hôte). Le constat ne remet pas en cause la sérialisation unique, qui est juste.

**Correction proposée** (au choix) : (a) sérialiser les paramètres une fois (`const p = stringify(params)`), mesurer `p`,
puis envoyer `'{"v":1,…,"params":' + p + '}'` (le texte mesuré reste celui qui est envoyé) ; ou (b) garder la mesure du
message et écrire « appel (enveloppe comprise) » dans le message, le commentaire de `CALL_PARAMS_MAX_BYTES`, la fiche et
le journal des contrats.

### M2R3-N-2 — Information — Le code d'appel dépend d'objets globaux que le code de l'extension peut remplacer

**Où** : `sandbox-page.ts:97` (`String(capability)` lit le `String` global au moment de l'appel), `:106`
(`text.charCodeAt` lit `String.prototype`) ; limite écrite : fiche `:477-478` et `:1000-1001` (« un code qui contourne
le code d'appel (envoi direct au canal) »).

**Constat (démontré, hôte isolé réel, non root)** :

| Essai | Résultat |
|---|---|
| `self.String` remplacé par une fonction qui rend `{ length: 5, toJSON: () => 'y' × 40 000 }` | borne du nom contournée : nom de 40 000 caractères envoyé ; **courtier : `malformed`** « Appel mal formé » (journal : nom tronqué à 64) ; l'extension reste ensuite bloquée jusqu'à « Durée maximale dépassée (10 s) » (observé ; explication par lecture, hypothèse : la réponse arrive pendant le remplacement et `parse(String(event.data))`, `sandbox-page.ts:115`, échoue) |
| `String.prototype.charCodeAt` remplacé (tout compte 1 octet) ; corps de 40 000 « € » (≈ 120 Ko en UTF-8) | mesure contournée ; **l'hôte arrête le processus** : « Message trop volumineux ou mal formé (65536 octets au plus …) » ; journal vide |
| accès direct au canal (essai `canal_direct`) | **aucun trouvé** : `self.postMessage`, `Object.getPrototypeOf(self).postMessage`, `onmessage`, `close` absents ; `MessagePort.prototype.postMessage` présent, mais `call(self, …)` → « Illegal invocation » ; journal vide (essai non exhaustif) |

**Portée** : l'extension ne nuit qu'à elle-même ; rien ne sort ; le courtier et la borne de l'hôte tiennent. La
limite écrite couvre l'effet, mais le mécanisme nommé (« envoi direct au canal ») n'est pas celui qui existe.

**Correction proposée** : capturer au chargement du prélude `const StringCtor = String` et
`const charCodeAt = Function.prototype.call.bind(String.prototype.charCodeAt)` (ou compter avec un `TextEncoder` lié),
puis exiger `typeof cap === 'string'` ; ou écrire la limite exacte : « un code qui remplace des objets globaux
(`String`, `String.prototype`) peut contourner le code d'appel ; l'hôte arrête alors son processus au-delà de 64 Kio ».

### M2R3-N-3 — Information — Message « attente du choix non comptée » dans deux cas rares ; « lost » collant

**Où** : `src/main/extension-host/deadline.ts:49-53` (une pause non mesurée ne change rien, mais `suspended` reste vrai
d'une pause mesurée antérieure) ; `:92-99` (`lost` posé par `cpuUsedMs()`, aussi appelé par `remainingMs()`).

**Constat (démontré, essais unitaires U8 et U9)** :

- U8 : 1re pause mesurée, puis mesure absente au début d'un 2e choix : l'attente du 2e choix **est comptée** (temps
  écoulé) et le message dit « attente du choix non comptée » (`paused`).
- U9 : mesure absente un instant pendant une pause, lue par `remainingMs()`, puis revenue : l'expiration ordinaire,
  plus tard, est annoncée « mesure du calcul perdue … par prudence » (`lost`). `remainingMs()` n'est appelé par aucun
  code de `src/` (recherche) : cas des seuls tests.

**Portée** : texte seulement ; la mesure ne disparaît en pratique que si le processus a disparu. U6, U7 et U10 : les
cas ordinaires donnent le bon message.

**Correction proposée** : un drapeau « pause non mesurée » qui ramène au message neutre « (10 s) » ; poser `lost`
seulement dans le sondage et la reprise.

### M2R3-N-4 — Mineur — Six mutations des corrections survivent aux tests de N (démontré par mutation)

| Mutation | Effet | Tests de N | Relecteur |
|---|---|---|---|
| R5 | courtier : borne du nom retirée (`max(100_000)`) | survit | détectée (P2) |
| R6 | courtier : nom vide accepté | survit | détectée (P2) |
| R9 | code d'appel : nom vide envoyé | survit (e2e non root) | détectée (`capacites.vide`) |
| R10 | code d'appel : `String(capability)` retiré | survit (e2e non root) | détectée (`illisible`, `nomToString`, `indefini`) |
| R12 | code d'appel : taille comptée en caractères, pas en octets | survit (e2e non root) | détectée (`emoji_trop` refusé par le courtier au lieu du code d'appel) |
| R14 | code d'appel : nom illisible non rattrapé | survit (e2e non root) | détectée (`illisible`) |

**Portée** : les corrections sont justes (essais du relecteur) ; seuls les tests manquent. La borne du nom au courtier
n'est éprouvée qu'à travers le code d'appel (70 000 caractères refusés avant l'envoi).

**Correction proposée** : un essai d'intégration du courtier sur le nom (vide, 64, 65) ; dans `parametres.js` :
nom vide, nom illisible, émojis (12 300 : refus du code d'appel « n'est pas envoyé »).

### M2R3-N-5 — Information — Nom de capacité : unités différentes au code d'appel et au courtier ; caractères de contrôle

**Où** : `sandbox-page.ts:98` (`cap.length` : unités UTF-16) ; `broker.ts:82` (`z.string().max(64)` de zod 4.6.5 :
**points de code**, vérifié : 33 émojis = 66 unités acceptés) ; `broker.ts:175`, `:552` (`slice(0, 64)` en unités).

**Constat (démontré)** : 33 émojis refusés avant l'envoi (« Nom de capacité invalide (1 à 64 caractères) »), mais
acceptés par le courtier (P2 : `unknown_capability`). Un nom avec caractères de contrôle (`items.list\0\x1b[31m\n`)
est envoyé ; le courtier le recopie dans son refus et au journal (antérieur à la relance). **Sans portée pratique** :
aucune capacité n'a de nom non ASCII ; le journal est rendu par React (texte échappé).

**Correction proposée** : refuser avant l'envoi et au courtier tout nom hors `[a-z0-9._]` (motif des capacités) ;
ou l'écrire comme limite.

### Remarques (sans constat)

- `++seq` est désormais pris **après** le contrôle du nom : un refus du nom ne consomme pas de numéro ; une
  sérialisation impossible en consomme un (sans effet : les numéros ne sont que croissants).
- Un harnais qui échoue avant `host.dispose()` laisse un `pos-extension-host-*` dans `TMPDIR` (observé une fois, sur un
  essai du relecteur mal formé) ; le dossier propre au passage de `a04d6df` le retire.
- Le refus du nom par le code d'appel n'est pas tracé au journal (comme celui des paramètres depuis M2R1-N-4) : l'appel
  n'est jamais parti. Choix déjà accepté.

## Essais

Fichier : `gen/essais-2026-09-28-mission2r3-N.test.ts.txt` (code exact exécuté).

### Intégration et unitaires (copie `rv-n-m2r3-essais`, tête `3d22cf3`) — 37 réussis sur 37

| Essais | Objet | Résultat |
|---|---|---|
| A1 à A10, N3, N5, D1, F1, M2-N-10, L5 | rejoués de M2R1-N et M2R2-N | 16 réussis |
| C1 à C9 | contournements de la règle « version en service » (M2R1-N-1) | 9 réussis ; A7 : 1, 1, 1 puis 2 connexions ; C2, C4 : 0 connexion nouvelle |
| P1 | borne des paramètres au courtier | réussi (49 152 envoyés ; 49 153 : « (49153 octets …) ») |
| **P2** (nouveau) | nom de capacité au courtier : vide, 64, 65, contrôle, 32 et 33 émojis, 70 000 | réussi : vide, 65 et 70 000 `malformed` ; 64, contrôle, 32 et **33** émojis `unknown_capability` ; journal ≤ 64 unités |
| U1 à U4 | pauses imbriquées, successives, mesure perdue, mesure absente | 4 réussis |
| U5 (adapté) | nature de l'expiration | réussi : `elapsed`, `elapsed`, `paused`, `lost` (avant : `false`, `false`, `true`, `true`) |
| **U6** (nouveau) | pause mesurée (20 s, 0,5 s de calcul) puis calcul sans fin | réussi : expiration à 29,5 s (9,5 s après la reprise), `paused` |
| **U7** (nouveau) | calcul pendant la pause jusqu'à épuisement | réussi : `paused` |
| **U8** (nouveau, constat) | 1re pause mesurée, 2e non mesurée | réussi : `paused` alors que la 2e attente est comptée (M2R3-N-3) |
| **U9** (nouveau, constat) | `remainingMs()` pendant une absence passagère de mesure | réussi : `lost` à une expiration ordinaire (M2R3-N-3) |
| **U10** (nouveau) | mesure perdue au moment de la reprise | réussi : `lost`, immédiat |

### Hôte isolé réel, non root, bac à sable actif (copie `rv-n-m2r3-mut`, harnais complété)

Compte rendu du harnais : `uid` 1000, `noSandbox` faux, 10 contrôles d'isolation vrais (dont seccomp-bpf, espaces de
noms PID, utilisateur et réseau, racine isolée, API du Worker retirées). Suite de N complète : réussie.

| Essai | Résultat |
|---|---|
| `borne` | voir M2R3-N-1 ; 12 000 émojis (48 060 octets) envoyés (`permission`) ; 12 300 : refus avant l'envoi |
| `accesseurs` : `get method` (`'POST'` puis `42`) | **1 lecture** ; refus `permission` (et non `malformed` : c'est bien la 1re valeur qui est partie) |
| `accesseurs` : `toJSON` (valide puis `url: 42`) | **1 lecture** ; `permission` |
| `accesseurs` : `get body` (« petit » puis 12 000 caractères de contrôle) | **1 lecture** ; `permission` ; processus vivant |
| `accesseurs` : nom `{ toString }` (`items.list` puis 70 000 × « x ») | **1 lecture** ; `permission` |
| `capacites` : `''`, 65, 70 000, 33 émojis | `malformed` « Nom de capacité invalide (1 à 64 caractères) : l'appel n'est pas envoyé » |
| `capacites` : 64 × « x », 32 émojis, caractères de contrôle, `Symbol('s')`, `undefined` | envoyés ; `unknown_capability` (« Symbol(s) », « undefined ») |
| `capacites` : `toString` qui lève | `malformed` « Nom de capacité illisible. » ; appel suivant traité |
| `contournement_String`, `contournement_charCodeAt` | voir M2R3-N-2 |
| `canal_direct` | aucun envoi direct : voir M2R3-N-2 |
| `pause_calcul` (choix en 3 s, puis calcul sans fin) | `limit` « Durée maximale dépassée (10 s, attente du choix non comptée) : processus arrêté. » en **13 098 ms** |
| `calcul_pause_calcul` (4 s de calcul, choix en 3 s, calcul sans fin) | même message, **13 114 ms** (10 s comptées, 3 s non comptées) |
| suite de N : `douze`, `calcul`, `boucle`, `params` | `completed` 12 158 ms ; « (10 s, attente du choix non comptée) » 17 347 ms ; « (10 s) » ; `gros` `limit`, `accesseur` `permission`, `lectures` 1, `capacite` `malformed` |

## Mutations

Scripts : `gen/revue-m2r3-N-mutations.py` (unitaires et intégration ; base : 150 tests réussis dans les 8 fichiers
`extensions*` de N) ; `gen/revue-m2r3-N-host-mutations.sh` (hôte réel, non root ; e2e « non root » de N + essais du
relecteur, comparés à la base par `gen/revue-m2r3-N-harnais-compare.py`) ; `gen/revue-m2r3-N-mq13.sh` (interface).
Résultats : `gen/revue-m2r3-N-mutations.out`, `gen/revue-m2r3-N-host-mutations.out`,
`gen/revue-m2r3-N-harnais-compare.out`, `gen/revue-m2r3-N-mq13.out`.

| Mutation | Fichier | Effet | Tests de N | Relecteur |
|---|---|---|---|---|
| MQ2 (reprise) | `grant-hosts.ts` | origine non déclarée en service comptée « local » | **détectée** (nouveau test unitaire) | détectée (C2, C4) |
| MQ5 (reprise) | `grant-hosts.ts` | version en service absente : rien d'élargi | **détectée** (nouveau test unitaire) ¹ | détectée (C2) |
| MQ14 (reprise, forme nouvelle) | `host.ts` | messages `elapsed` et `paused` échangés | **détectée** (e2e non root : `calcul`) | détectée |
| MQ13a (reprise) | `InstallDialog.tsx` | « déjà accordée » sans hôtes | **détectée** (e2e `extensions-x3`) | — |
| MQ13b (reprise) | `InstallDialog.tsx` | « Reconduire » sans hôtes | **détectée** (e2e `extensions-x3`) | — |
| R1 | `deadline.ts` | `lost` jamais posé | **détectée** | détectée (U5, U9, U10) |
| R2 | `deadline.ts` | `paused` prioritaire sur `lost` | **détectée** | détectée |
| R3 | `deadline.ts` | `paused` jamais posé | **détectée** | détectée (U5 à U7) |
| R4 | `deadline.ts` | toujours `elapsed` | **détectée** | détectée |
| R5 | `broker.ts` | borne du nom retirée | survit | détectée (P2) |
| R6 | `broker.ts` | nom vide accepté | survit | détectée (P2) |
| R7 | `sandbox-page.ts` | double sérialisation rétablie | **détectée** (e2e non root : processus arrêté) | détectée |
| R8 | `sandbox-page.ts` | borne du nom retirée au code d'appel | **détectée** (e2e non root : message) | détectée |
| R9 | `sandbox-page.ts` | nom vide envoyé | survit | détectée |
| R10 | `sandbox-page.ts` | `String(capability)` retiré | survit | détectée |
| R12 | `sandbox-page.ts` | taille en caractères, pas en octets | survit | détectée |
| R14 | `sandbox-page.ts` | nom illisible non rattrapé | survit | détectée |
| MH2 (reprise) | `host.ts` | mesure du calcul indisponible | **détectée** (e2e non root : `douze`) | détectée |

¹ Pendant MQ5, un second test de N a échoué (« limite d'appels par exécution… », 25,3 s) : délai dépassé sous une
charge de 18 à 22 ; il passe dans la base et dans toutes les autres mutations. Sans lien avec MQ5.

Bilan : **18 mutations** ; **12 détectées par les tests de N** (dont MQ2, MQ5, MQ14, MQ13a, MQ13b) ; 6 survivent aux
tests de N (M2R3-N-4), toutes détectées par le relecteur. Aucun fichier muté n'est resté modifié (`git status`).

## Chevauchements

- Les 11 fichiers de `8eb42c0..3d22cf3` sont dans « Fichiers attribués » de N (`src/backend/modules/extensions/**`,
  `src/core/extensions/**`, `src/main/extension-host/**`, `tests/unit/extensions*`, `tests/e2e/extensions*`,
  `tests/fixtures/extensions/**`, `tests/security/extensions/**`, fiche). **Ni `src/main/main.ts` ni fichier d'un
  autre responsable.**
- `node scripts/controle/check-overlaps.mjs --statique` (fusion `77a86ae` + N, puis `a04d6df` + N) : code 0,
  **aucun chevauchement trouvé** (informations `FICHIER_PARTAGE` CH-33 connues, hors N).
- `node scripts/controle/check-overlaps.mjs --chantier N` (mêmes copies) : code 0, **aucun chevauchement trouvé**
  (0 bloquant, 0 à examiner ; N : 2 commits non intégrés, base `f9a552f` ; K 2, L 26, M 2 commits non intégrés).
- Mêmes deux contrôles sur une copie de l'assemblage **`1d555e6`** : code 0, aucun chevauchement (K : 0 commit non
  intégré ; N : 2). `git merge-tree --write-tree 1d555e6 3d22cf3` : code 0, arbre `b798e9b`.
- K `5a3c5b2`, L `3b76bcc`, M `9630da3` : aucun fichier commun avec N ; `git merge-tree` avec `3d22cf3` : code 0.
- **Migrations** : aucune migration modifiée ni ajoutée ; `tests/unit/migrations-frozen.test.ts` : 25 réussis ;
  empreintes inchangées depuis la revue précédente : `extensions.0001_registry` `e4e2ddf3…57d2`,
  `extensions.0002_code` `878118cc…88ca`, `extensions.0003_x3` `8244d8e2…853a`.
- **Dépendances** : `package.json`, `package-lock.json`, `DEPENDENCIES.md` inchangés par N.

## Vérifications exécutées

| Commande (copie) | Résultat |
|---|---|
| `git fetch origin` (17:55Z, 18:12Z, 18:47Z, 18:52Z) | N `3d22cf3` inchangée ; assemblage `77a86ae`, `a04d6df`, puis `1d555e6` ; K `5a3c5b2`, L `3b76bcc`, M `9630da3` |
| `git merge-tree --write-tree 1d555e6 3d22cf3` ; `check-overlaps --statique` et `--chantier N` (copie `1d555e6`) | code 0 ; arbre `b798e9b` ; aucun chevauchement |
| `git merge --no-edit 3d22cf3` sur `77a86ae`, puis sur `a04d6df` | sans conflit ; arbres `ed9fa70`, `ee47f69` = `git merge-tree` |
| `node scripts/build.mjs && POS_E2E_SANDBOX_USER=ubuntu TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-host.spec.ts` (fusion `77a86ae`) | **2 réussis** (1,0 min ; non root 54,8 s) ; `pos-host-*` dans `/tmp` : 6 avant, 6 après, 0 nouveau |
| même parcours (fusion `a04d6df`) | **2 réussis** (52,1 s ; non root 47,2 s) ; `pos-host-*` et `pos-e2e-run-*` (profondeur 2) : 6 avant, 6 après, 0 nouveau |
| EC-48, `TMPDIR=/home/user/rv-n-m2r3-tmp` (fusion `77a86ae`) | 2 réussis ; vus : 1 `pos-host-harness-*`, 2 `pos-host-run-*` ; **restants : 0** |
| EC-48, même dossier, fusion `a04d6df`, `POS_E2E_KEEP_TMP=1` | 2 réussis ; 3 `pos-host-*` créés dans `pos-e2e-run-*` ; **restants : 0** (seuls `node-compile-cache`, `playwright-transform-cache-0`) |
| EC-48, même dossier, fusion `a04d6df`, sans cette variable | 2 réussis ; 3 créés ; **dossier vide** à la fin |
| `npx vitest run --reporter=verbose tests/integration/zz-revue-m2r3-n.test.ts tests/unit/zz-revue-m2r3-n.test.ts` (tête) | **37 réussis** |
| `python3 gen/revue-m2r3-N-mutations.py` | base 150 réussis ; 8 mutations : MQ2, MQ5, R1 à R4 détectées par N ; R5, R6 survivent (détectées par P2) |
| `gen/revue-m2r3-N-host-mutations.sh` (base puis 8 mutations, non root) | base : 1 réussi (1,5 min) ; MQ14, R7, R8, MH2 : 1 échec (**détectées**) ; R9, R10, R12, R14 : 1 réussi (survivent ; détectées par le relecteur) |
| `gen/revue-m2r3-N-mq13.sh` | MQ13a, MQ13b : 1 échec chacune (**détectées**) |
| `TMPDIR=/tmp npm run verify` (fusion `a04d6df` + `3d22cf3`, `cb8f2f7`) | **code 0** (754 s) : typecheck ; « Frontières d'architecture : conformes » ; « aucun chevauchement trouvé » ; **111 fichiers réussis, 1 ignoré ; 1195 tests réussis, 4 ignorés** ; e2e : **61 réussis, 1 ignoré** (7,2 min ; l'ignoré : parcours non root sans `POS_E2E_SANDBOX_USER`). Aucun échec, rien rejoué |
| `TMPDIR=/tmp node scripts/run-e2e.mjs tests/e2e/extensions-x3.spec.ts --repeat-each=10` (même fusion) | **20 réussis** (2 essais × 10 ; 1,5 min) |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` | 25 réussis ; empreintes ci-dessus |
| `check-overlaps.mjs --statique` et `--chantier N` (fusions) | code 0, aucun chevauchement |
| `git merge-tree --write-tree 3d22cf3` avec K, L, M | code 0 |
| `find /tmp -maxdepth 1 \( -name 'pos-e2e-*' -o -name 'pos-host-*' -o -name 'playwright-artifacts-*' \) -mmin +20 -exec rm -rf {} +` après les passages | 27 dossiers retirés (18:35Z), 0 à 18:52Z ; disque à 51 % |

Journaux : `gen/revue-m2r3-N-*.log`, `gen/revue-m2r3-N-*.out`, `gen/revue-m2r3-N-harnais-*.json`,
`gen/revue-m2r3-N-fp.json`.

**Compte rendu de N** (fiche, `3d22cf3`) : « 1191 tests réussis, 4 ignorés ; 61 e2e réussis, 1 ignoré » : cohérent
(vérifié par décompte : la fusion en compte **1195**, soit 1191 + les 4 tests de `tests/integration/recordings.test.ts`
ajoutés par l'assemblage après `f9a552f` ; 61 e2e identiques) ; `--repeat-each=10` « 20 réussis » : **reproduit** ;
parcours non root « 2 réussis » (utilisateur `tester`) : **reproduit** avec `ubuntu` ; `check-overlaps` « 0 bloquant,
0 à examiner » : **reproduit** ; EC-48 « 0 dossier `pos-host-*` » : **reproduit**. La fiche ne dit rien des mutations
R5 à R14 (normal : nouvelles) ; sa limite « envoi direct au canal » est imprécise (M2R3-N-2).

## Non vérifié

- **Windows et macOS** : plateformes non activées ; mesure du calcul non essayée.
- **Dialogue réel** : `shell.chooseFile` remplacé par un double (harnais, intégration).
- **Message `lost` dans l'hôte réel** : non provoqué (il faudrait perdre la mesure du processus vivant pendant un
  choix) ; éprouvé en unitaire seulement (U5, U9, U10). Texte lu (`host.ts:187`).
- **Course entre deux installations simultanées** : non orchestrée (inchangé par cette relance).
- **Fusion à trois K + L + M avec N** : textuelle seulement (paires).
- **`POS_E2E_SANDBOX_USER=tester`** (utilisateur de N) : non rejoué ; le relecteur a utilisé `ubuntu`.

## Demandes au coordinateur

1. **Intégration de N** (relance 3, tête `3d22cf3`) : possible avec les réserves M2R3-N-1 et M2R3-N-4 écrites (registre,
   fiche). `verify` vert sur la fusion avec `a04d6df` ; avec `1d555e6`, seule la fusion textuelle et le contrôle ont été
   faits (aucun fichier commun) : rejouer `npm run verify` et le parcours non root sur l'assemblage après la fusion.
2. **Registre** (`UC38.extensions-x3`), texte proposé à ajouter en fin de preuve :

   > relance 3 intégrée `<commit>` (revue `revues/2026-09-28-moment-C-mission2r3-N.md`) : M2R2-N-1 à M2R2-N-3 levés
   > (MQ2, MQ5, MQ13, MQ14 détectées ; messages d'arrêt exacts ; sérialisation unique ; nom de capacité borné) ;
   > EC-48 (spec de N) fait ; réserves mineures M2R3-N-1 (paramètres : enveloppe comptée) et M2R3-N-4 (tests de la
   > borne du nom)

3. **Journal des contrats** (`docs/CONTRACTS.md`, § 8), texte proposé :

   > | 2026-09-28 | Module `extensions` (N) | Intégration de la relance 3 de la mission 2 de N (tête `3d22cf3`) : nom de
   > capacité borné à 64 (`CAPABILITY_NAME_MAX`) au code d'appel isolé (refus `malformed` « Nom de capacité invalide
   > (1 à 64 caractères) : l'appel n'est pas envoyé ») et au courtier ; appel sérialisé une seule fois, **message entier**
   > (enveloppe comprise) mesuré avant l'envoi contre `CALL_PARAMS_MAX_BYTES` ; message d'arrêt : « (10 s) » sans
   > attente décomptée, « (10 s, attente du choix non comptée) » après une pause mesurée, « mesure du calcul perdue
   > pendant l'attente du choix, processus arrêté par prudence » | nouveau refus explicite ; texte d'arrêt changé ;
   > aucune migration |

4. **Statut** (`STATUS.md`, README) : UC-38 inchangé (lot X3 intégré) ; mentionner la relance 3 et ses réserves.
5. **EC-48** : la part de N est faite et vérifiée (3 dossiers `pos-host-*` créés, 0 restant, avec et sans
   `POS_E2E_KEEP_TMP=1`) ; la combinaison `scripts/run-e2e.mjs` de `a04d6df` + spec de N est verte, parcours non root
   compris ; aucun reste dans le dossier du passage. Texte proposé pour `ECARTS.md` : « `tests/e2e/extensions-host.spec.ts`
   retire ses dossiers (N, `3d22cf3`, vérifié par la revue M2R3-N) ».
6. **Suite pour N** (prochaine relance, rien de bloquant) : M2R3-N-1 (borne et texte des paramètres, ou contrat
   complété) ; M2R3-N-4 (tests : borne du nom au courtier, nom vide et illisible, émojis) ; M2R3-N-2, M2R3-N-3,
   M2R3-N-5 : au choix de N (limite écrite suffisante).
