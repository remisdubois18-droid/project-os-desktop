# Revue indépendante — chantier M, relance 5 de la mission 2

- **Moment** : C ciblé (avant intégration), procédure `docs/chantiers/controle/PROCEDURE.md` (règles P-1 à P-10).
  Revue en lecture seule : rien de modifié, commité ni poussé dans le dépôt principal ni sur une branche distante.
  Copies de travail temporaires détachées (`scratchpad/rv-m-m2r5-tete`, `rv-m-m2r5-fusion`, `rv-m-m2r5-fusion2`),
  supprimées à la fin. Aucun modèle d'IA ni service externe. Pendant la revue, la coordination a avancé la copie
  principale de `77a86ae` à `1d555e6` (`git reflog` : « merge coord-ec25: Fast-forward ») ; la revue n'y a rien fait.
- **Branche relue** : `origin/claude/chantier-m-fournisseurs`.
  - Tête `feb1567` au premier `git fetch` (code et tests).
  - Tête **`9630da3`** ensuite (17:55:51Z, « fiche (compte rendu, vérification) »). `git diff feb1567 9630da3 --stat` :
    seule `docs/chantiers/M-fournisseurs.md` change (+23 lignes).
  - Tête `9630da3` inchangée au dernier `git fetch`.
  - Base : `git merge-base 77a86ae 9630da3` = `77a86ae`. Aucune fusion propre à M.
  - Code propre à M : `git diff 77a86ae 9630da3` = 3 fichiers, +111/−2 :
    `src/backend/modules/recordings/service.ts` (1 ligne), `tests/integration/recordings.test.ts` (+87/−1),
    la fiche.
- **Assemblage** :
  - `77a86ae` au début. **Fusion à blanc complète** (`npm run verify`) faite sur `77a86ae` + `9630da3` : avance rapide,
    arbre identique à `9630da3`.
  - Puis `a04d6df` (EC-48 : `scripts/run-e2e.mjs`, ECARTS, LIVRAISONS ; aucun fichier de M) : `git merge-tree`
    seulement (code 0).
  - Puis **`1d555e6`** (relance 4 de K intégrée : `src/core/access/targets.ts`, synchronisation, tests), tête au dernier
    `git fetch`. Sur `1d555e6` + `9630da3` (vraie fusion, commit local `be52a16`, non poussé) :
    - `git merge-tree` (code 0) ;
    - contrôle des chevauchements ;
    - `npm run check` complet (sans e2e) ;
    - essais de la revue, tests de M et tests de K liés aux enregistrements.
- **Référentiel** :
  - demande LIV-20260928-1800-M (`docs/coordination/LIVRAISONS.md:800` de `a04d6df` ; texte : `msg_M_m2r5.txt`) ;
  - revue précédente `revues/2026-09-28-moment-C-mission2r4-M.md` (M2R4-M-1 à M2R4-M-8) et ses 62 essais
    (`revues/essais-2026-09-28-mission2r4-M.test.ts.txt`) ;
  - R-31 et ses suites (`docs/coordination/REGISTRE_DECISIONS.md:373-412`) ; `docs/CONTRACTS.md` ;
  - compte rendu de M (`docs/chantiers/M-fournisseurs.md:763-784` de `9630da3`).

## Verdict

**Intégrable.**

Les deux demandes sont faites. Chacune est prouvée par la lecture du code et par l'exécution :
- **M2R4-M-1** : l'audio est supprimé entre l'émission du jeton et sa remise. Le refus dit la suppression, avec la date
  inscrite : « L'audio a été supprimé (conservation) le … : rien n'est envoyé. ». Il ne mentionne plus « ce compte ».
  La trace `failed` reprend ce texte mot pour mot. Rien n'est envoyé ; l'accord d'envoi n'est pas consommé. Le test
  de M échoue si la correction est retirée.
- **M2R4-M-2** : les mutations PF et PM, puis PO, font échouer un test de M. Les quatre causes d'accord de la trace
  `discarded` sont vérifiées par M.

Résultats chiffrés :
- **Essais** : les 62 essais de la revue précédente sont rejoués sans adaptation. On y ajoute 8 essais nouveaux (E40a à
  E40g, E41a). Les 70 réussissent sur la tête et sur la fusion avec `1d555e6`.
- **Mutations** : 20 mutations, toutes détectées, dont 17 par un test de M.
- **Chevauchements** : aucun.
- **Migrations** : aucune migration modifiée ni ajoutée par M.
- **Vérification** : `npm run verify` passe sur la fusion à blanc (code 0, e2e compris). `npm run check` passe sur la
  fusion avec la tête courante `1d555e6`.

Aucune réserve. Constats d'information : M2R5-M-1 à M2R5-M-5.

**Verdict du contrôle des chevauchements (P-3)** : « aucun chevauchement trouvé ».

## Points demandés

| N° | Point | Résultat | Preuve |
|---|---|---|---|
| 1 | M2R4-M-1 : audio supprimé entre l'émission du jeton et sa remise. Le message dit la suppression (cause exacte, comme la trace), pas « ce compte ». Test. | **Fait, prouvé** | `recordings/service.ts:648` ; trace `failed` `:595` ; test de M `recordings.test.ts:686` ; essais E34b (rejoué, message désormais exact), E40a à E40g ; mutations PO, QA à QM |
| 2 | M2R4-M-2 : tests de M pour les deux libellés couverts seulement par la revue (mutations PF et PM) | **Fait, prouvé** | tests de M `recordings.test.ts:462` (E14, texte exact de l'arrêt entre les parties), `:742` (relecture en erreur avant la 2e partie, texte exact et taille), `:708` (quatre causes `discarded`) ; PF → 1 test de M en échec, PM → 2 ; QN, QO, QP, QQ détectées par M |
| 3 | Pas de régression (R-31 et suites) | **Aucune régression constatée** | 62 essais rejoués sans adaptation ; 105 tests de M (6 fichiers) ; `npm run verify` de la fusion ; `npm run check` et tests de K `access-recordings` sur la fusion avec `1d555e6` |
| 4 | Accusé de réception et compte rendu | **Fait** (tête `9630da3`) | fiche `:763-766` (« LIV-20260928-1800-M reçu ») ; `:768-784`. Les chiffres annoncés sont retrouvés par la fusion à blanc (voir « Vérifications exécutées ») |

Lecture du code (`recordings/service.ts`, tête `9630da3`) :
- **Remise du jeton** (`redeemSendConsent`, `:637-659`). Ordre des contrôles :
  1. jeton du compte courant, ni utilisé ni expiré (`:639-645`), sinon refus commun ;
  2. **audio supprimé** (`:648`), message propre ;
  3. accord d'enregistrement en vigueur (`:649`) ;
  4. retrait depuis l'accord d'envoi (`:651-652`) ;
  5. fichier présent (`:654`).

  L'accord d'envoi n'est consommé qu'après tous ces contrôles (`:655-657`).
- **Date du message** : `audio_deleted_at` (date inscrite de la suppression), au même format que les autres messages
  de M (`slice(0, 16)`, heure UTC).
- **« (conservation) »** : exact. Seule l'application de la conservation écrit `audio_deleted_at`
  (`:238`, seule écriture trouvée par `git grep` dans `src/`). Aucun module autre que `recordings` ne l'écrit, la
  synchronisation comprise. Il n'existe pas de suppression d'un audio à l'unité : une suppression « par l'utilisateur »
  est l'application explicite de la conservation par le compte qui en a la capacité.
- **Trace** : `transcribe` écrit `failed` avec le message de l'erreur (`:592-597`). Le texte de la remise et celui de
  la réception (`:602`, « … pendant sa transcription ») ont le même début, avec la même date.

## Constats

### M2R5-M-1 — Information (tests) : la date du message n'est pas discriminée par le test de M

- **Où** : `tests/integration/recordings.test.ts:686-706`. La conservation est appliquée à `2026-10-05 09:00` et la
  remise a lieu au même instant (horloge non déplacée).
- **Preuve** : mutation QD (heure de la remise au lieu de `audio_deleted_at` dans le message de `:648`).
  - Aucun test de M n'échoue.
  - Six essais de la revue échouent (E40a, E40b, E40d à E40g) : ils placent la suppression à une autre heure que la
    remise.
- **Portée** : aucune. Le code lit bien la date inscrite (E40a : message « le 2026-10-05 09:00 » pour une remise à
  09:01 le 1er octobre).
- **Proposition (facultative, M)** : dans le test, remettre l'horloge à une autre heure avant la remise, comme dans E40a.

### M2R5-M-2 — Information (tests) : l'ordre des contrôles à la remise n'est vérifié que par la revue

- **Mutation QF** (audio contrôlé après l'accord d'enregistrement) : aucun test de M n'échoue. E40d échoue : avec un
  retrait et une suppression, le message deviendrait « accord retiré » au lieu de la suppression.
- **Mutation QG** (audio contrôlé avant le jeton) : aucun test de M n'échoue. E40e et E40g échouent : un jeton d'un
  autre compte, ou expiré, recevrait le message de la suppression au lieu du refus commun.
- **Portée** : aucune. Les deux ordres donnent une cause réelle et rien n'est envoyé. L'ordre actuel est cohérent avec
  la réception (`:600-603` : audio d'abord, puis accord), comme E34c l'avait vérifié.
- **Proposition (facultative, M)** : un test « retrait et suppression » et un test « autre compte et suppression ».

### M2R5-M-3 — Information (comportement) : quand le jeton est invalide, le refus commun l'emporte sur la suppression

- **Preuve (E40e, E40g)** :
  - Le compte change **et** l'audio est supprimé entre l'émission et la remise : « Aucun accord d'envoi tracé et
    valable pour cet enregistrement, ce moteur et ce compte… ». La trace `failed` dit la même chose. Rendu ensuite à
    Lou, le même jeton reçoit le message de la suppression (rien n'est envoyé).
  - Le jeton est expiré **et** l'audio supprimé : refus commun ; le même jeton, non expiré, reçoit le message de la
    suppression.
- **Conclusion** : c'est cohérent. Le jeton est contrôlé en premier ; un jeton qui n'est pas valable pour ce compte
  n'apprend rien de plus. La demande M2R4-M-1 visait un jeton valable (même compte), et ce cas est corrigé (E40a,
  E40f).
- **À noter** : « ce compte » s'affiche aussi pour un jeton expiré. Ce cas ne se produit pas dans le parcours normal
  (remise immédiate) ; seul un jeton intercepté puis rejoué 15 minutes plus tard y arrive.

### M2R5-M-4 — Information (trace) : la trace `failed` porte la cause dans son résumé seulement

- La trace `discarded` porte un champ `cause` (donnée, M2R3-M-5). La trace `failed` (`:595`) n'a que le résumé, qui
  reprend le message exact. Données de la trace : `{ recordingId }`.
- La demande (« cause exacte, comme la trace ») est satisfaite par le texte.
- **Proposition (facultative, M)** : ajouter un champ `cause`, par exemple `'audio supprimé (conservation)'`, pour
  filtrer le journal sans lire de libellé.

### M2R5-M-5 — Information (documentation) : commentaires du contrat toujours à compléter (suite de M2R4-M-5)

- `src/core/contracts/api/recordings.ts:114-118` (`recordings.redeemSendConsent`) : ni le compte émetteur ni le refus
  d'un audio supprimé n'y figurent. `:120-124` (`sendAllowed`) et `:112-113` (`transcribe`) : comme en M2R4-M-5.
- Cela n'était pas demandé dans cette relance. Forme des méthodes inchangée.

## Essais

- **Fichier** : `scratchpad/gen/essais-2026-09-28-mission2r5-M.test.ts.txt` (code exact exécuté), copié dans
  `tests/integration/zz-revue-m2r5.test.ts` des copies. Il reprend le fichier M2R4 sans changement de scénario ni
  d'attente ; seuls le préfixe du dossier temporaire et l'en-tête changent. Les essais E40 et E41 sont ajoutés.
- **Journaux** : `revue-m2r5-M-essais.log` (tête `9630da3`) : **70 réussis sur 70** (78 s). `revue-m2r5-M-essais-fusion-1d555e6.log`
  (fusion `1d555e6` + `9630da3`, avec les tests de M et de K) : **126 réussis sur 126** (70 + 34 + 4 + 18).

| Essai | Objet | Résultat |
|---|---|---|
| E1 à E39 (62) | Rejeu de la revue M2R4 (jetons, retraits, refus, horloge, parties, conservation, frontière, « ce poste », repères, tailles, jeton lié au compte, W8) | **62 réussis, sans adaptation.** E34b observe désormais « VALIDATION L'audio a été supprimé (conservation) le 2026-10-05 09:00 : rien n'est envoyé. » (trace identique) |
| E40a | Conservation appliquée par l'utilisateur entre le jeton et la remise ; remise à 09:01 le 1er octobre, suppression datée du 5 octobre 09:00 | Refus `VALIDATION` au texte exact, date de la suppression. Trace `failed` : « Transcription de « comite.wav » échouée, rien n'a été enregistré : » + même texte. Aucun « ce compte » dans tout le journal. Aucune trace `discarded`. 0 envoi, 0 requête `/audio/transcriptions`. Accord non consommé. Nouvel essai refusé avant tout jeton (« … plus rien à transcrire. »), aucun nouvel accord émis |
| E40b | Même suppression **pendant** la transcription, puis sur un 2e enregistrement **avant la remise** | Pendant : `CONFLICT` « … le 2026-10-05 09:00 pendant sa transcription. Reçu après l'arrêt de l'envoi : non conservé. », `discarded` avec la cause « audio supprimé (conservation) ». Avant la remise : « … le 2026-10-07 10:00 : rien n'est envoyé. », trace identique. Même libellé de tête, même format de date |
| E40c | Fichier audio retiré du disque hors de l'application entre le jeton et la remise | `NOT_FOUND` « Le fichier audio de cet enregistrement est introuvable dans l'espace. », trace identique, 0 envoi, accord non consommé |
| E40d | Entre le jeton et la remise : retrait ; refus ; retrait puis accord ; refus puis accord ; retrait **et** suppression | Cinq refus `VALIDATION`, chacun avec sa cause exacte : « est retiré (09:10, Relecteur) », « est refusé (09:20…) », « a été retiré (09:31…) pendant l'envoi », « a été refusé (09:41…) pendant l'envoi », « L'audio a été supprimé (conservation) le 2026-10-05 09:00… ». Trace `failed` identique chaque fois, jamais « ce compte ». 0 envoi, 5 accords non consommés, aucune transcription |
| E40e | Mode équipe : compte changé (Lou → Rémi) ; compte changé **et** conservation appliquée par le premier compte ; puis jeton rendu à Lou | « … ce moteur et ce compte… » dans les deux premiers cas, avec 2 traces `failed` (M2R5-M-3). Jeton rendu à Lou : message de la suppression. 0 envoi, accords non consommés |
| E40f | Mode équipe : conservation appliquée par un autre compte (premier compte), Lou rétabli avant la remise | Message exact de la suppression ; trace identique ; `audio_deleted_by` = « Relecteur » ; 0 envoi ; accord non consommé |
| E40g | Jeton intercepté, audio supprimé, remise directe (`providers.transcribe` et `recordings.redeemSendConsent`) : expiré, puis valable | Expiré : refus commun (M2R5-M-3). Valable : message exact de la suppression par les deux méthodes. 0 envoi, accord non consommé |
| E41a | Envoi normal (audio présent, accord en vigueur, même compte) | Transcription v1 conservée, 1 envoi, accord consommé ; rejeu du jeton refusé |

## Mutations

- **Outils** : script `revue-m2r5-M-mutations.py`, sortie `revue-m2r5-M-mutations.out`. Copie `9630da3` détachée.
- **Tests rejoués à chaque mutation** : les tests de M (6 fichiers, 105 tests) — `tests/integration/recordings.test.ts`
  (34), `tests/unit/recordings.test.ts`, `tests/integration/providers.test.ts`,
  `tests/integration/providers-simulated.test.ts`, `tests/unit/providers.test.ts`,
  `tests/integration/providers-loopback.test.ts`. Les essais de la revue (70) sont comptés à part.
- **Témoin sans mutation** : **175 réussis**.
- Chaque fichier est restauré après sa mutation. `git status` final : seul le fichier d'essais ajouté.

| Mutation | Ce qui est changé | Tests de M en échec | Essais de la revue en échec | Détectée |
|---|---|---|---|---|
| PF | Nombre de parties retiré du message d'une relecture en erreur (M2R3-M-2) | **1** : M2R4-M-2 relecture (`:742`) | 2 (E30b, E37a) | oui, par M |
| PM | Ancien texte « reçu après le retrait » entre les parties (M2R3-M-5) | **2** : E14 (`:440`), M2R4-M-2 relecture | 5 (E14, E18, E30b, E35b, E37a) | oui, par M |
| PO | Contrôle de l'audio supprimé retiré de la remise (M2R4-M-1) | **1** : M2R4-M-1 (`:686`) | 6 (E40a, b, d, e, f, g) | oui, par M (non détectable en M2R4) |
| QA | Retour à l'ancien refus commun (« ce compte ») | **1** : M2R4-M-1 | 6 | oui, par M |
| QB | Message sans la date | **1** | 6 | oui, par M |
| QC | Message sans « (conservation) » | **1** | 6 | oui, par M |
| QD | Heure de la remise au lieu de la date de suppression | **0** | 6 (E40a, b, d, e, f, g) | oui, par la revue seulement (M2R5-M-1) |
| QE | Code `CONFLICT` au lieu de `VALIDATION` | **1** | 6 | oui, par M |
| QF | Audio contrôlé après l'accord d'enregistrement (ordre) | **0** | 1 (E40d) | oui, par la revue seulement (M2R5-M-2) |
| QG | Audio contrôlé avant le jeton | **0** | 2 (E40e, E40g) | oui, par la revue seulement (M2R5-M-2) |
| QH | Accord d'envoi consommé avant le refus | **1** | 6 (E34b, E40a, d, e, f, g) | oui, par M |
| QI | Message sans « rien n'est envoyé » | **1** | 6 | oui, par M |
| QJ | Date sans l'heure | **1** | 6 | oui, par M |
| QK | Audio contrôlé après le fichier (`NOT_FOUND` d'abord) | **1** | 6 | oui, par M |
| QL | Cause de la trace `failed` remplacée par un texte générique | **1** : M2R4-M-1 | 5 (E40a, b, c, d, f) | oui, par M |
| QM | Trace `failed` non écrite | **2** : panne du moteur, M2R4-M-1 | 9 (E27i, E34b, E39b, E40a à f) | oui, par M |
| QN | Cause « refusé pendant l'envoi » tracée « retiré pendant l'envoi » | **1** : M2R4-M-2 causes (`:708`) | 1 (E35a) | oui, par M |
| QO | Cause « refusé » tracée « retiré » | **1** : M2R4-M-2 causes | 1 (E35a) | oui, par M |
| QP | Nombre de parties déjà envoyées faux (+1) | **2** : E14, M2R4-M-2 relecture | 6 (E14, E18, E27c, E30b, E35b, E37a) | oui, par M |
| QQ | Cause « pendant l'envoi » perdue (retrait puis accord tracé « retiré ») | **1** : M2R4-M-2 causes | 1 (E35a) | oui, par M |

Bilan :
- **20 mutations sur 20 détectées** ; **17 par un test de M**.
- PF et PM (non détectées par M en M2R4) et PO (non détectable en M2R4) le sont maintenant par M. Le compte rendu de M
  le dit (fiche `:777-778`) ; c'est vérifié.
- Les 12 mutations de la ligne modifiée (PO, QA à QK) : 9 détectées par M (PO, QA à QC, QE, QH à QK). QD, QF et QG
  sont détectées par la revue seulement (M2R5-M-1, M2R5-M-2). Les 2 mutations de la trace `failed` (QL, QM) sont
  détectées par M.
- Les causes et libellés visés par M2R4-M-2 (QN, QO, QP, QQ) sont tous détectés par M.
- Les mutations PA à PN et NA à MJ de la revue M2R4 n'ont pas été rejouées une à une. Leur code n'a pas changé
  (`git diff 77a86ae 9630da3` : une seule ligne de code). Les 62 essais et les 105 tests de M qui les détectaient
  réussissent.

## Chevauchements

- **Contrôle automatique `--chantier M`** :
  - copie de la fusion `77a86ae` + `9630da3` : code 0 ; bloquants nouveaux 0, connus 0, à examiner 0, informations 0 ;
    **« aucun chevauchement trouvé »** ;
  - copie de la fusion `1d555e6` + `9630da3` : code 0, même verdict. K `5a3c5b2` est intégrée (0 commit non intégré).
- Notes du contrôle (première copie) : K `5a3c5b2` (2 commits non intégrés alors), L `3b76bcc` (26), M `9630da3` (2),
  N `3d22cf3` (2).
- **`--statique`** :
  - copie `77a86ae` + `9630da3` : code 0 ; 0 bloquant, 0 à examiner ; 5 informations, toutes étrangères à M
    (`FICHIER_PARTAGE` CH-08 et CH-33 : A, E, F, COORD) ;
  - même verdict dans `npm run verify` et dans `npm run check` de la fusion avec `1d555e6`.
- **Fichiers modifiés par M** (`git diff 77a86ae 9630da3`, 3 fichiers) :
  - `src/backend/modules/recordings/service.ts` ;
  - `tests/integration/recordings.test.ts` ;
  - `docs/chantiers/M-fournisseurs.md`.

  Tous sont attribués à M : fiche, « Fichiers attribués », `:136-140` ; registre `UC30.enregistrement`,
  `UC31.transcription`. **Aucun fichier d'un autre responsable modifié.**
- **Intersections** : aucun fichier commun avec l'assemblage `77a86ae..1d555e6` (17 fichiers : K, coordination), ni
  avec K (`tests/integration/access-recordings.test.ts` est à K, non touché par M), L `3b76bcc` ou N `3d22cf3`.
  `git merge-tree` de `9630da3` avec `a04d6df`, `1d555e6`, L et N : code 0 pour tous.
- **Contrats partagés** : aucun modifié (`src/core/contracts/**` inchangé ; voir M2R5-M-5). `package.json` et
  `package-lock.json` inchangés.
- **Migrations** : aucun fichier de migration dans `git diff 77a86ae 9630da3`. `tests/unit/migrations-frozen.test.ts`
  réussit.
  - 23 empreintes : les 22 de la revue M2R4 sont identiques ; `extensions.0003_x3` a été ajoutée par N (commit
    `26ac601`, intégrée avant `77a86ae`), pas par M.
  - `recordings.0001_init` = `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5`, inchangée.
- **Seconde implémentation** : aucune.

## Vérifications exécutées

| Commande | Résultat |
|---|---|
| `git fetch origin` (début, pendant, fin) ; têtes | M `feb1567`, puis **`9630da3`** (fiche seule), inchangée à la fin ; assemblage `77a86ae`, puis `a04d6df`, puis **`1d555e6`** ; K `5a3c5b2` (intégrée dans `1d555e6`) ; L `3b76bcc` ; N `3d22cf3` |
| `git merge-base 77a86ae 9630da3` | `77a86ae` |
| `git diff feb1567 9630da3 --stat` | 1 fichier : `docs/chantiers/M-fournisseurs.md` (+23) |
| Fusion à blanc `77a86ae` + `9630da3` (`git merge --no-edit`, avance rapide, copie détachée), **`npm run verify`** (journal `revue-m2r5-M-verify-fusion.log`) | **code 0** en 772 s ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; vitest : **111 fichiers réussis, 1 ignoré (112) ; 1 197 tests réussis, 4 ignorés (1 201)** (259 s) ; e2e : **60 réussis, 1 ignoré** (`extensions-host.spec.ts:224`, utilisateur non root), dont `recordings.spec.ts:34` et `providers.spec.ts:26` (7,7 min). Aucun échec, rien à rejouer. Mêmes nombres que le compte rendu de M |
| Passages antérieurs de la même fusion | 1er lancement : code 127, rien exécuté (`/usr/bin/time` absent de la machine). 2e sur `feb1567` : arrêté volontairement pendant vitest quand la tête est passée à `9630da3` (`revue-m2r5-M-verify-fusion-feb1567-interrompu.log`). Aucun résultat tiré de ces deux passages |
| `git merge-tree --write-tree a04d6df 9630da3` | code 0, arbre `496f2ad…` ; aucun fichier commun |
| Fusion `1d555e6` + `9630da3` (commit local `be52a16`, copie détachée), **`npm run check`** (journal `revue-m2r5-M-check-fusion-1d555e6.log`) | **code 0** en 264 s ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; vitest : **111 fichiers réussis, 1 ignoré (112) ; 1 201 tests réussis, 4 ignorés (1 205)**. e2e non relancés : le delta `77a86ae..1d555e6` ne touche aucun fichier de M |
| Sur cette fusion : essais de la revue, `recordings.test.ts` (M), `access-recordings.test.ts` et `tests/unit/access.test.ts` (K) | **126 réussis** (70 + 34 + 4 + 18) |
| `git merge-tree --write-tree 1d555e6 9630da3` | code 0, arbre `da09d96…` |
| `node scripts/controle/check-overlaps.mjs --chantier M` (fusion `77a86ae` + M, puis fusion `1d555e6` + M) et `--statique` | code 0 ; « aucun chevauchement trouvé » |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` (fusion) | 1 fichier, **25 tests réussis** ; 23 empreintes (22 identiques à M2R4, 1 de N) ; `recordings.0001_init` inchangée |
| `npm run licenses` (fusion) | code 0 ; `package.json` et `package-lock.json` identiques à l'assemblage |
| Essais de la revue (`--reporter=verbose`), tête `9630da3` | **70 réussis** (62 rejoués + 8 nouveaux) |
| Mutations (20) et témoin | Témoin 175 réussis ; 20 détectées sur 20 (17 par un test de M) |
| Nettoyage e2e (`find /tmp -maxdepth 1 … -mmin +20 -exec rm -rf {} +`) | Fait après le passage e2e et en fin de revue |

Journaux (`scratchpad/gen/`) :
- vérifications : `revue-m2r5-M-verify-fusion.log`, `revue-m2r5-M-verify-fusion-feb1567-interrompu.log`,
  `revue-m2r5-M-check-fusion-1d555e6.log`, `revue-m2r5-M-licenses.log` ;
- chevauchements : `revue-m2r5-M-overlaps.log`, `revue-m2r5-M-overlaps-statique.log`,
  `revue-m2r5-M-overlaps-1d555e6.log` ;
- migrations : `revue-m2r5-M-frozen.log`, `revue-m2r5-M-fp.json` ;
- essais : `essais-2026-09-28-mission2r5-M.test.ts.txt`, `revue-m2r5-M-essais-nouveaux.ts.part`,
  `revue-m2r5-M-essais.log`, `revue-m2r5-M-essais-fusion-1d555e6.log` ;
- mutations : `revue-m2r5-M-mutations.py`, `revue-m2r5-M-mutations.out`.

## Non vérifié

- **Réel** : service de transcription réel, coffre réel (`safeStorage`), Windows. L'envoi depuis l'écran n'est pas
  couvert par un parcours e2e (pas de coffre en e2e). L'affichage du nouveau message dans l'écran n'a pas été observé.
- **Fenêtres forcées** : les essais E40 placent la suppression, le retrait ou le changement de compte par un crochet
  sur l'appel imbriqué `providers.transcribe`. Dans l'application, cette fenêtre ne s'ouvre que si un autre appel
  s'intercale dans le répartiteur ; ce n'a pas été observé.
- **e2e sur `1d555e6` + M** : non relancés (`npm run check` seulement). Le delta de l'assemblage ne touche aucun fichier
  de M ; `scripts/run-e2e.mjs` (EC-48) a changé, mais pas les parcours.
- **Mutations antérieures** (PA à PN, NA à MJ) : non rejouées une à une (voir « Mutations »).
- **Durées** : machine partagée avec d'autres revues (charge de 6 à 21 sur 4 processeurs). Valeurs indicatives.

## Demandes au coordinateur

1. **Intégration** : possible (tête `9630da3`, base `77a86ae`). Textes prêts à publier :
   - **Registre** (`REGISTRE_RESPONSABILITES.md`, lignes `UC30.enregistrement` et `UC31.transcription`), à ajouter en
     fin de preuve : « relance 5 intégrée `<commit de fusion>` (revue `revues/2026-09-28-moment-C-mission2r5-M.md`) :
     M2R4-M-1 et M2R4-M-2 levés ; aucune réserve ».
   - **Contrats** (`docs/CONTRACTS.md`, journal) : « 2026-09-28 | Module `recordings` (M) | Intégration de la
     relance 5 de la mission 2 de M (tête `9630da3`) : à la remise du jeton (`recordings.redeemSendConsent`), un audio
     supprimé par la conservation est refusé avec sa cause (« L'audio a été supprimé (conservation) le … : rien n'est
     envoyé. »), reprise dans la trace `failed` | message précisé, signature inchangée ; aucune migration ».
   - **Statut** (`STATUS.md`, UC-30 et UC-31) : « relance 5 de M intégrée : cause exacte d'un audio supprimé avant la
     remise du jeton ; libellés et causes d'arrêt couverts par les tests de M (revue M2R5 : 70 essais, 20 mutations
     détectées, dont 17 par M) ».
   - Aucune migration à figer en plus (`recordings.0001_init` inchangée).
2. **Suites facultatives, dans les fichiers de M** (non bloquantes, à grouper avec une prochaine relance s'il y en
   a une) :
   - M2R5-M-1 : dans le test M2R4-M-1, une heure de remise différente de l'heure de suppression ;
   - M2R5-M-2 : tests « retrait et suppression » et « autre compte et suppression » (ordre des contrôles) ;
   - M2R5-M-4 : champ `cause` dans la trace `failed` ;
   - M2R5-M-5 (suite de M2R4-M-5) : commentaires du contrat `recordings.redeemSendConsent`, `sendAllowed` et
     `transcribe`.
3. **Informations** reprises de M2R4, sans changement : M2R4-M-3 (repère « refusé » suivi d'un accord), M2R4-M-4
   (empreinte des parties prévues), M2R4-M-6 (premier compte d'équipe : identifiant du profil, à K), M2R4-M-7
   (libellés redondants).
