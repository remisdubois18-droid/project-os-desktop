# Revue indépendante — chantier M, complément de clôture de la mission 2 (relance 7)

- **Moment** : C ciblé (avant intégration), procédure `docs/chantiers/controle/PROCEDURE.md` (règles P-1 à P-10).
  Revue en lecture seule : rien de modifié, commité ni poussé dans le dépôt principal ni sur une branche distante.
  Copies de travail temporaires détachées (`scratchpad/rv-m-m2r7-tete`, `rv-m-m2r7-mut`, `rv-m-m2r7-mut2`,
  `rv-m-m2r7-fusion`), supprimées à la fin. Aucun modèle d'IA ni service externe ; aucun message à une session.
  Pendant la revue, la coordination a avancé la copie principale de `b4aaa31` à `a689ae5` ; la revue n'y a rien fait.
- **Branche relue** : `origin/claude/chantier-m-fournisseurs`.
  - Tête `3de5fe4` au premier `git fetch` (20:30:30Z : code, contrat, tests).
  - Tête **`bc48a07`** ensuite (20:35:45Z : « clôture : bilan complété (M2R6-M-1, M2R6-M-2), vérification »).
    `git diff 3de5fe4 bc48a07 --stat` : **seule `docs/chantiers/M-fournisseurs.md` change** (+49/−13 : bilan et
    journal). Le code relu et essayé à `3de5fe4` est donc celui de `bc48a07`.
  - Tête `bc48a07` inchangée aux `git fetch` suivants, dont le dernier (21:21:30Z).
  - Base : `git merge-base b4aaa31 bc48a07` = `b4aaa31` (M part directement de l'assemblage de la relance 6).
  - Changements propres à M : `git diff b4aaa31 bc48a07` = 4 fichiers, +181/−17 :
    `src/backend/modules/recordings/service.ts` (+20/−2), `src/core/contracts/api/recordings.ts` (+4/−2, commentaire),
    `tests/integration/recordings.test.ts` (+108, 4 tests), la fiche (+49/−13).
- **Assemblage** : `b4aaa31` au début ; `eb4d777` ensuite (documentation seulement : revue de L, ECARTS, LIVRAISONS) ;
  puis **`a689ae5`** (relance 6 de K intégrée : `src/backend/sync-server/server.ts`, deux tests de K, documentation ;
  aucun fichier de M), tête au dernier `git fetch`. **Fusion à blanc de référence** : `a689ae5` + `bc48a07` (vraie
  fusion, commit local `e47497e`, non poussé), `npm run verify` complet, journal
  `scratchpad/gen/revue-m2r7-M-verify-fusion.log`. Une première fusion `eb4d777` + `bc48a07` a été arrêtée dès
  l'annonce de `a689ae5` par la coordination (journal `revue-m2r7-M-verify-fusion-eb4d777-interrompu.log`, pendant
  les tests unitaires, sans résultat utilisé).
- **Référentiel** :
  - demande LIV-20260928-2030-M (texte : `scratchpad/gen/msg_M_m2r7.final.txt`) : M2R6-M-1, M2R6-M-2, M2R6-M-3 ;
  - revue précédente `revues/2026-09-28-moment-C-mission2r6-M.md` (M2R6-M-1 à M2R6-M-5) et ses 81 essais
    (`revues/essais-2026-09-28-mission2r6-M.test.ts.txt`) ;
  - R-19 et R-31 avec leurs suites (`docs/coordination/REGISTRE_DECISIONS.md:217-221`, `:373-412`) ; `docs/CONTRACTS.md`
    (journal, lignes `recordings`) ; `docs/STATUS.md` (UC-30, UC-31, `:70-71`) ; `docs/coordination/ECARTS.md` (EC-04) ;
    registre `UC30.enregistrement`, `UC31.transcription` ;
  - fiche de M, version `bc48a07` : mission 2 (`:85-125`), bilan (`:807-878`), journal du complément (`:880-892`).

## Verdict

**Intégrable.**

Les trois demandes sont faites. Chacune est prouvée par la lecture et par l'exécution :
- **M2R6-M-1** : l'essai E45a de la revue est repris comme test de M (`tests/integration/recordings.test.ts:826`) ; les
  mutations PA, PB, PC (contrôle du dossier, de la taille, du SHA-256 retirés dans `providers/service.ts`) font
  échouer ce test. Le bilan dit « vérifié » pour le fichier remis et sépare l'écran vérifié en e2e (réglages, réunion,
  accords, import, historique) de l'envoi et de l'extraction « faits, non vérifiés à l'écran ».
- **M2R6-M-2** : le point ouvert « précisions d'accès chez K » est retiré (mention « faites par K, `8c384fe` ») ;
  l'élément hors lot, les deux limites et les neuf points d'information demandés sont ajoutés, avec des résumés
  fidèles aux revues.
- **M2R6-M-3** : M a choisi la correction du code (pas seulement du commentaire). Le refus « fichier audio
  introuvable » porte `details.cause` = « fichier audio introuvable » ; la trace `failed` porte la même cause ; le
  jeton n'est pas consommé ; rien n'est envoyé. Le commentaire du contrat cite ce contrôle en dernier et dit la cause
  générique et le jeton consommé pour les contrôles faits après la remise (vrai : E48b).

En plus : **M2R6-M-4** (liste fermée des causes) et **M2R6-M-5** (causes d'accord de la trace `failed` testées par M)
sont faits. Les mutations RC, RD, RI, RN, détectées par la revue seulement en M2R6, le sont maintenant par un test de M.

**R-31 sans régression** : E44a, E44b et les essais E1 à E45a (R-31 et ses suites) réussissent ; aucune règle de
conservation, d'accord ou d'envoi n'a changé.

Constats : **aucun bloquant, aucune réserve sur le code**. Un constat mineur de rédaction (M2R7-M-1 : nombre de tests
contradictoire dans le bilan) et quatre constats d'information (M2R7-M-2 à M2R7-M-5), sans effet sur l'intégration.

Résultats chiffrés :
- **Essais** : les 81 essais de la revue M2R6, rejoués d'abord **sans changement** : 78 réussis, 3 en échec (E40c,
  E42a, E43c), tous trois sur le refus « introuvable » dont M2R6-M-3 demandait le changement. Adaptés au comportement
  demandé (même scénario), plus 11 essais nouveaux (E46a à E48c) : **92 réussis sur 92** à la tête et sur la fusion.
- **Mutations** : 26 mutations, **toutes détectées**. 19 sur `git diff b4aaa31 bc48a07` (hors documentation), dont
  **12 détectées par un test de M** et 7 par la revue seulement (3 d'entre elles visent des causes que le module
  n'écrit jamais dans une trace). Plus 4 anciennes (RC, RD, RI, RN) et 3 hors du diff (PA, PB, PC, test E45a de M) :
  **toutes détectées par M**.
- **Chevauchements** : aucun. **Migrations** : aucune modifiée ni ajoutée (23 empreintes identiques à la revue M2R6).
- **Vérification** : `npm run verify` sur la fusion `a689ae5` + `bc48a07` : **code 0** en 663 s ; vitest 111 fichiers
  réussis, 1 ignoré ; **1 218 tests réussis**, 4 ignorés ; **61 parcours e2e réussis**, 1 ignoré ; aucun échec, rien à
  rejouer.

**Verdict du contrôle des chevauchements (P-3)** : « aucun chevauchement trouvé ».

## Points demandés

| N° | Point | Résultat | Preuve |
|---|---|---|---|
| 1 | M2R6-M-1 : essai E45a repris en test dans `tests/integration/recordings.test.ts`, puis « vérifié » ; bilan de l'écran corrigé selon le texte donné | **Fait, prouvé** | Test de M `:826` (modifié, lien hors du dossier, taille + 1 octet : trois messages exacts ; `server.uploads` vide ; 0 requête `/audio/transcriptions`) ; PA, PB, PC → ce test en échec ; fiche `:820-822` (« fichier remis vérifié … — test E45a ») et `:832-834` (écran : texte équivalent à celui demandé) |
| 2 | M2R6-M-2 : point ouvert d'accès retiré ; hors lot « affichage des propositions d'IA » ; limites « transcription facultative (R-19) » et « pièce jointe ou document : hors accord et hors conservation » ; points d'information listés | **Fait** | Fiche `:858-859` (point ouvert retiré, fait par K `8c384fe`) ; `:854-856` (hors lot complet : 5 éléments de la mission `:115-117`) ; `:844-845` (deux limites, conformes à la mission `:118-121` et à R-19 « produit complet sans IA ») ; `:861-876` (M2R2-M-5, M2R4-M-3, M2R4-M-4, M2R4-M-6 à K, M2R4-M-7, M2R5-M-3, M2R6-M-3 à M2R6-M-5 : résumés relus contre les revues M2R2, M2R4, M2R5, M2R6, fidèles) |
| 3 | M2R6-M-3 : cause du « fichier audio introuvable » (`details.cause` et trace `failed`), essais E43c, E42a ; ou commentaire corrigé | **Fait, prouvé** (correction du code, la plus complète) | `recordings/service.ts:678` ; liste fermée `:123-135` ; contrat `recordings.ts:123-126` ; test de M `:859` ; E43c et E42a adaptés et réussis ; E46a à E46e ; mutations SA, SB, SC, SD détectées par M |
| 4 | Liste fermée des causes (aucun texte libre, aucune donnée personnelle) | **Fait, prouvé** | `service.ts:123-135` et `:615` ; E47a (lecture : 10 littéraux = la liste, aucune cause construite), E47b (12 erreurs étrangères), E47c (traces `discarded`) ; test de M `:888` ; SH, SI, SJ, SK, SL, SQ détectées par M |
| 5 | Accusé de réception, aucune migration, aucun fichier d'un autre, `src/main/main.ts` non touché, forme du contrat inchangée | **Fait** | Fiche `:880-881` (« LIV-20260928-2030-M reçu ») ; `git diff --name-status b4aaa31 bc48a07` : 4 fichiers de M ; E48a (code du contrat identique à `b4aaa31` sans les commentaires ; 6 lignes changées, toutes de commentaire) ; migrations figées |
| 6 | Pas de régression R-31 | **Fait, prouvé** | E1 à E45a (dont E44a, E44b, E40, E42) réussis ; RC, RD, RI, RN détectées par M ; code des accords, de la conservation et de l'envoi inchangé hors des lignes citées |

Lecture du code (`recordings/service.ts`, tête `bc48a07`) :
- **Liste fermée** (`:119-135`) : `SEND_CAUSES`, 10 valeurs ; `GENERIC_SEND_CAUSE` = « échec de l'envoi ou du moteur ».
- **Trace `failed`** (`:612-616`) : cause = `details.cause` d'une `PosError` **seulement si** c'est une chaîne de la liste ;
  sinon la cause générique. Résumé inchangé (texte de l'erreur).
- **Trace `discarded`** (`:626`) : cause prise dans `SendStop`, dont toutes les valeurs sont des littéraux de la liste
  (E47a). Le filtre ne s'y applique pas ; la liste y est tenue par construction.
- **Remise** (`:658-683`), ordre inchangé : jeton (compte, usage, expiration) → audio supprimé → accord d'enregistrement →
  retrait depuis l'émission → **fichier présent** (`:678`, désormais `{ cause: 'fichier audio introuvable' }`) ; le
  jeton n'est consommé qu'après (`:679-681`).
- **Message** du refus « introuvable » : « … introuvable dans l'espace : rien n'est envoyé. » (ancien : « … dans
  l'espace. »). Changement non demandé, cohérent avec les autres refus (M2R7-M-3).

Contrôle du bilan de la mission 2 (fiche `bc48a07:807-878`), affirmation par affirmation (les affirmations inchangées
depuis `b7be10e` ont été vérifiées par la revue M2R6 ; leurs essais sont rejoués ici) :

| Affirmation du bilan | Preuve retrouvée par la revue | Statut |
|---|---|---|
| UC couverts : UC-30, UC-31 | Mission `:85-125` ; e2e `recordings.spec.ts:34` ; essais E1 à E48 | vérifié |
| En-tête « Fait et vérifié » : « `recordings.test.ts`, 36 tests » | 40 `it(` à `bc48a07` ; la ligne `:838` dit 40 | **inexact (M2R7-M-1)** |
| Module `recordings`, notice, accords, import, migration figée | Revue M2R6 ; migrations figées (23 empreintes identiques) ; essais rejoués | vérifié |
| Jeton (usage unique, empreinte, compte émetteur, 15 min), appel direct refusé | E1, E2, E39, E43b ; RL (revue M2R6) | vérifié |
| « Fichier remis vérifié (dossier, taille, SHA-256 : trois refus, rien envoyé — test E45a) » | Test de M `:826` ; PA, PB, PC détectées par ce test ; E45a, E48b | **vérifié** (M2R6-M-1 levé) |
| « Causes des refus et des arrêts en donnée, dans une liste fermée (traces `discarded` et `failed`) » | E42, E46, E47a à E47c, E48c ; tests de M `:859`, `:888`, `:902` | vérifié |
| R-31 et suites (accord en vigueur, résultat reçu après l'arrêt non conservé, traces et cause) | E3, E9 à E14, E17 à E21, E26 à E29, E34, E35, E40, E42, E44, E46c | vérifié |
| Extraction (propositions du noyau, répétition signalée, parties, accord relu, taille) | E14, E17, E18, E19 bis, E33, E37 (rejoués) | vérifié |
| Conservation (deux règles, aucune durée, justification, aperçu, application tracée) | E44a, E44b ; e2e | vérifié |
| Écran : réglages, réunion, accords, import, historique **vérifiés** par l'e2e ; envoi et extraction **non vérifiés à l'écran** | `recordings.spec.ts:34-110` (réglages `:55-68`, réunion `:71-76`, notice et accord `:79-92`, import `:94`, retrait et historique `:104-109`) ; réussi dans `npm run verify` | **exact** (M2R6-M-1 levé) |
| « Ce poste » : littéraux seulement | E31, E32 | vérifié |
| Dernière vérification (`3de5fe4`, base `b4aaa31`) : 111 fichiers (1 ignoré), 1 217 tests, 4 ignorés, 61 e2e ; licences code 0 ; 40 tests | Fusion `a689ae5` + `bc48a07` : 1 218 réussis, 4 ignorés. L'écart d'un test vient de K (test Y8 ajouté dans `sync-review-m2r2.test.ts`, `b4aaa31..a689ae5`) : 1 217 sur `b4aaa31` + M est cohérent. `npm run licenses` code 0 | vérifié (par recoupement) |
| Limites (e2e sans coffre ; signature seulement ; pièce jointe ou document hors accord et hors conservation ; transcription facultative R-19 ; octets non écrasés, sauvegardes non modifiées ; `providers.run` direct ; propositions antérieures au retrait ; mission 1) | Mission `:118-121` ; R-19 (`REGISTRE_DECISIONS.md:217-219`, « produit complet sans IA ») ; écran : « Les sauvegardes déjà faites ne sont pas modifiées » (`RecordingsPage.tsx:125`) ; E20 | **complètes et exactes** |
| Hors lot : capture du micro ; panneau de l'écran de réunion ; affichage des propositions d'IA dans l'écran de la réunion ; moteur local réel ; conservation automatique | Mission `:115-117` (mêmes cinq éléments) ; EC-04 (« capture du micro et moteur local restent à faire ») | **complet** |
| Points ouverts : ordre des décisions en mode équipe synchronisé (K) ; choix d'un moteur local | Ouverts (aucun changement ; R-23 : moteurs local et externe au choix) | exact |
| Points d'information à reprendre (9) | Relus contre les constats des revues M2R2 (`-5`), M2R4 (`-3`, `-4`, `-6`, `-7`), M2R5 (`-3`), M2R6 (`-3` à `-5`) | **exacts** |

## Constats

### M2R7-M-1 — Mineure (bilan) : nombre de tests contradictoire

- **Où** : fiche `bc48a07:812` (« `tests/integration/recordings.test.ts`, 36 tests ») et `:838` (« … : 40 tests »).
- **Preuve** : 40 tests à `bc48a07` (36 + E45a, M2R6-M-3, M2R6-M-4, M2R6-M-5), tous réussis.
- **Portée** : rédaction seulement.
- **Correction proposée** (M ou coordination à la clôture) : « 40 tests » à la ligne 812.

### M2R7-M-2 — Information (journal) : commit cité pour la correction du bilan

- **Où** : fiche `:884` : « **Fait** (commit `3de5fe4`) : M2R6-M-1 (… bilan …) ; M2R6-M-2 (bilan …) ».
- **Constat** : les corrections du bilan sont dans `bc48a07` (le commit qui contient ce texte) ; `3de5fe4` contient le
  code, le contrat et les tests. Sans conséquence.

### M2R7-M-3 — Information (comportement) : message du refus « introuvable » changé

- **Où** : `recordings/service.ts:678`. Ancien : « Le fichier audio de cet enregistrement est introuvable dans
  l'espace. » ; nouveau : « … introuvable dans l'espace : rien n'est envoyé. ».
- **Constat** : non demandé, cohérent avec les autres refus de la remise. Visible à l'écran (le client affiche le
  message). Trois essais de la revue M2R6 ont dû être adaptés (E40c, E42a, E43c : message et cause). Aucun test de M,
  aucun parcours e2e ni autre module ne dépend de l'ancien texte (`git grep`). Aucun test de M ne fixe le nouveau
  texte (mutation SS détectée par la revue seulement).
- **Action** : à citer dans le journal des contrats (texte prêt ci-dessous).

### M2R7-M-4 — Information (tests) : trois garanties vérifiées par la revue seulement

- **SE — ordre « fichier après l'accord »** : contrôler le fichier avant l'accord d'enregistrement ne fait échouer aucun
  test de M. Le contrat l'affirme (`recordings.ts:123-124`) ; E46c le prouve (fichier retiré ET retrait, refus, retrait
  ou refus puis accord, suppression : la cause de l'accord ou de la suppression l'emporte).
- **SM — « accord d'envoi non valable » dans la trace `failed`** : le retrait de cette valeur de la liste ne fait
  échouer aucun test de M (M vérifie `details.cause` du refus, pas la trace). E42c et E46d le détectent.
- **SR — filtre affaibli** (cause étrangère acceptée si elle contient une valeur de la liste) : le test de M `:888` n'a
  qu'une cause étrangère, sans valeur de la liste. E47b le détecte.
- **Contrat « après la remise : cause générique, jeton consommé »** (`recordings.ts:125-126`) : vrai (E48b : trois
  causes génériques, trois accords consommés, un nouvel envoi émet un nouvel accord) ; le test E45a de M ne vérifie
  que les trois refus et l'absence d'envoi.
- **Portée** : aucune sur le comportement (code relu, essais verts). **Proposition (facultative, mission suivante)** :
  reprendre E46c, E42c (trace) et E48b dans les tests de M.

### M2R7-M-5 — Information (liste fermée) : trois valeurs jamais écrites dans une trace ; provenance non contrôlée

- **Valeurs non atteignables** dans les traces `failed` et `discarded` : « accord d'enregistrement absent » (un jeton
  n'est émis qu'avec un accord en vigueur), « repère de l'envoi introuvable » (à la remise, le repère est l'accord
  d'envoi lui-même), « transcription supprimée (conservation) » (cause d'arrêt de l'extraction, rendue seulement dans
  le message, `sendAllowed`). Les retirer de la liste (SN, SO, SP) ne change aucun comportement observable ; seule la
  lecture E47a le voit. Pas d'action : la liste couvre toutes les causes écrites par le module (E47a).
- **Provenance** : une `PosError` étrangère qui porte exactement une valeur de la liste la garde dans la trace (E47b,
  dernier cas). Aucune donnée personnelle ne peut y entrer (valeurs fixes) ; seule l'exactitude de la cause dépend de
  l'appelant. Information.
- **Observé (E46e)** : un fichier retiré avant l'aperçu n'empêche ni l'aperçu ni l'émission d'un accord d'envoi ; le
  refus vient à la remise (« introuvable », tracé, jeton non consommé, rien envoyé). Comportement antérieur, sans risque.

## Essais

- **Fichier** : `scratchpad/gen/essais-2026-09-28-mission2r7-M.test.ts.txt` (code exact exécuté ; seul l'en-tête ajoute
  les résultats), copié dans `tests/integration/zz-revue-m2r7.test.ts` des copies.
- **Rejeu sans changement** des 81 essais M2R6 sur la tête (journal `revue-m2r7-M-essais-r6-rejeu.log`) : 78 réussis,
  **3 en échec, attendus** : E40c, E42a (cas « fichier retiré du disque »), E43c. Chacun attendait l'ancien
  comportement du refus « introuvable » (pas de `details`, cause générique, ancien message), que M2R6-M-3 demandait de
  changer. Aucun autre essai n'a échoué.
- **Adaptations** (même scénario ; comportement demandé) : E40c, E42a, E43c (message, `details` = `{ cause: 'fichier
  audio introuvable' }`, cause de la trace) ; `KNOWN_CAUSES` complété par « fichier audio introuvable » et
  « transcription supprimée (conservation) ». Une erreur de la revue corrigée avant le vert : E47a relevait aussi les
  littéraux de comparaison du ternaire (`'withdrawn'`, `'refused'`).
- **Journaux** : `revue-m2r7-M-essais.log` (tête `3de5fe4` : **92 réussis sur 92**, 81 s) ;
  `revue-m2r7-M-essais-fusion.log` (fusion `a689ae5` + `bc48a07`, avec les tests de M et les migrations figées :
  **167 réussis, 1 ignoré** — écriture des empreintes sans variable d'environnement).

| Essai | Objet | Résultat |
|---|---|---|
| E1 à E45a (81) | Rejeu de la revue M2R6 (jetons, retraits, refus, horloge, parties, conservation, frontière, « ce poste », repères, tailles, compte émetteur, suppression avant la remise, cause de la trace `failed`, contrat, R-31, fichier remis) | **81 réussis** (78 sans adaptation ; E40c, E42a, E43c adaptés à M2R6-M-3) |
| E46a | Remise directe après retrait du fichier | `NOT_FOUND`, message « … : rien n'est envoyé. », `details` = `{ cause: 'fichier audio introuvable' }` exactement ; jeton non consommé ; fichier remis en place : même jeton remis une fois (consommé), puis refus commun |
| E46b | Fichier retiré entre le jeton et la remise (par l'écran) | Erreur `NOT_FOUND` avec la cause ; une trace `failed` de clés `cause`, `recordingId`, `ref`, `summary`, cause « fichier audio introuvable », sans chemin ni identifiant ; jeton non consommé ; rien envoyé ; fichier remis : envoi normal (v1) |
| E46c | Fichier retiré ET retrait, refus, retrait puis accord, refus puis accord, suppression (conservation) | La cause de l'accord ou de la suppression l'emporte chaque fois (erreur et trace) ; 5 jetons non consommés ; 0 envoi, 0 requête |
| E46d | Fichier retiré ET jeton présenté par un autre compte ; jeton expiré | Refus commun (« accord d'envoi non valable ») ; jeton rendu valable (compte émetteur, non expiré) : « introuvable » avec sa cause ; jeton non consommé |
| E46e | Fichier retiré AVANT l'aperçu | Aperçu donné ; envoi : `NOT_FOUND` avec la cause, trace « fichier audio introuvable », rien envoyé (information, M2R7-M-5) |
| E47a | Lecture du module | Les 10 littéraux écrits après `cause:` = les 10 valeurs de `SEND_CAUSES` ; autres valeurs : `stop.cause`, `since.cause`, `late.cause` (type `SendStop`) ; aucun gabarit ; filtre présent ; chaque valeur propre (pas de nom, date, chemin, clé, ≤ 60 caractères) ; « liste fermée du module » dans le contrat |
| E47b | 12 erreurs imbriquées étrangères (nom, date et clé ; chemin ; nombre ; objet ; valeur + espace ; apostrophe droite ; majuscule ; cause générique ; `Issue[]` ; `Error` avec `details` ; chaîne jetée ; `PosError` avec une valeur de la liste) | Cause générique pour les 11 premières ; valeur gardée pour la dernière (information) ; rien envoyé |
| E47c | Traces `discarded` (retrait, refus, retrait ou refus puis accord, audio supprimé pendant la transcription) | Causes exactes, toutes dans la liste ; aucune trace `failed` |
| E48a | Contrat à `b4aaa31` et à la tête | Code identique sans commentaires (esbuild) ; 6 lignes changées, toutes de commentaire ; seul `recordings.ts` change sous `src/core/contracts` |
| E48b | « Contrôles après la remise : cause générique ; jeton consommé » | Trois refus (`CONFLICT`, `VALIDATION`, `VALIDATION`, sans `details`) ; trois traces à cause générique ; trois accords consommés ; nouvel essai : nouvel accord (4 au total) ; 0 envoi |
| E48c | « Chaque refus de la remise porte sa cause (liste fermée) ; jeton non consommé » | 11 refus par remise directe (autre enregistrement, autre moteur, jeton inconnu, expiré, accord retiré, refusé, retrait puis accord, refus puis accord, fichier introuvable, jeton déjà remis, audio supprimé) : `details` = `{ cause }` exactement, dans la liste ; aucun jeton consommé par un refus |

## Mutations

- **Outils** : scripts `revue-m2r7-M-mutations.py` (copie `rv-m-m2r7-mut`) et `revue-m2r7-M-mutations-2.py` (copie
  `rv-m-m2r7-mut2`, même script, lancé en parallèle pour SQ à PC) ; sorties `revue-m2r7-M-mutations.out` et
  `revue-m2r7-M-mutations-2.out`. Copies `bc48a07` détachées. Chaque fichier est restauré après sa mutation ; le
  premier script a été arrêté volontairement après SP et la mutation SQ en cours restaurée (`git checkout`) ; `git
  status` final des deux copies : seul le fichier d'essais ajouté.
- **Tests rejoués à chaque mutation** : les tests de M (6 fichiers, **111 tests** : `recordings.test.ts` 40,
  `tests/unit/recordings.test.ts` 11, `providers.test.ts`, `providers-simulated.test.ts`, `tests/unit/providers.test.ts`,
  `providers-loopback.test.ts`) et les 92 essais de la revue, comptés à part. **Témoin sans mutation : 203 réussis.**

| Mutation | Ce qui est changé | Tests de M en échec | Essais de la revue en échec | Détectée |
|---|---|---|---|---|
| **SA** | Refus « introuvable » sans `details` (`service.ts:678`) | 1 (M2R6-M-3 `:859`) | 9 (E40c, E42a, E43c, E46a, b, d, e, E47a, E48c) | **oui, par M** |
| **SB** | « fichier audio introuvable » retiré de la liste | 1 (`:859`) | 6 (E40c, E42a, E46b, e, E47a, b) | **oui, par M** |
| **SC** | Cause du fichier = message (hors liste) | 1 (`:859`) | 9 | **oui, par M** |
| **SD** | Jeton consommé avant le contrôle du fichier | 1 (`:859`) | 7 | **oui, par M** |
| SE | Fichier contrôlé avant l'accord d'enregistrement (ordre) | **0** | 1 (E46c) | oui, par la revue seulement (M2R7-M-4) |
| **SF** | Fichier contrôlé avant la suppression (ordre) | 3 (M2R4-M-1, M2R5-M-2 × 2) | 10 | **oui, par M** |
| **SG** | Fichier contrôlé avant le jeton (ordre) | 3 | 11 | **oui, par M** |
| **SH** | Filtre retiré (toute cause textuelle acceptée) | 1 (M2R6-M-4 `:888`) | 2 (E47a, b) | **oui, par M** |
| **SI** | Filtre toujours faux (cause toujours générique) | 4 (M2R4-M-1, M2R5-M-2, M2R6-M-3, M2R6-M-5) | 10 | **oui, par M** |
| **SJ** | « accord d'enregistrement retiré » retiré de la liste | 1 (M2R6-M-5 `:902`) | 3 (E42a, E46c, E47a) | **oui, par M** |
| **SK** | « … refusé pendant l'envoi » retiré de la liste | 1 (`:902`) | 3 | **oui, par M** |
| **SL** | « audio supprimé (conservation) » retiré de la liste | 2 (M2R4-M-1, M2R5-M-2) | 4 (E42a, e, E46c, E47a) | **oui, par M** |
| SM | « accord d'envoi non valable » retiré de la liste | **0** | 3 (E42c, E46d, E47a) | oui, par la revue seulement (M2R7-M-4) |
| SN | « accord d'enregistrement absent » retiré de la liste | 0 | 1 (E47a) | oui, par la lecture seulement (valeur non atteignable, M2R7-M-5) |
| SO | « repère de l'envoi introuvable » retiré de la liste | 0 | 1 (E47a) | idem (M2R7-M-5) |
| SP | « transcription supprimée (conservation) » retiré de la liste | 0 | 1 (E47a) | idem (M2R7-M-5) |
| **SQ** | Cause générique changée | 2 (panne du moteur, M2R6-M-4) | 5 (E42a, b, E47a, b, E48b) | **oui, par M** |
| SR | Cause étrangère gardée si elle contient une valeur de la liste | **0** | 2 (E47a, b) | oui, par la revue seulement (M2R7-M-4) |
| SS | Message « introuvable » revenu à l'ancien | 0 | 7 | oui, par la revue seulement (message, M2R7-M-3) |
| **RC** | Refus d'accord d'enregistrement sans `details` (ancienne, M2R6-M-5) | 1 (`:902`) | 4 | **oui, par M** (revue seulement en M2R6) |
| **RD** | Retrait depuis l'émission sans `details` (ancienne) | 1 (`:902`) | 3 | **oui, par M** (idem) |
| **RI** | Cause d'accord = message (nom et date) (ancienne) | 1 (`:902`) | 5 | **oui, par M** (idem) |
| **RN** | Cause « … pendant l'envoi » perdue (ancienne) | 1 (`:902`) | 3 | **oui, par M** (idem) |
| **PA** | `providers/service.ts:825` : contrôle du dossier retiré (hors diff) | 1 (E45a de M `:826`) | 2 (E45a, E48b) | **oui, par M** (M2R6-M-1) |
| **PB** | `:826` : contrôle de la taille retiré (hors diff) | 1 (`:826`) | 2 | **oui, par M** |
| **PC** | `:828` : contrôle SHA-256 retiré (hors diff) | 1 (`:826`) | 2 | **oui, par M** |

Bilan :
- **26 mutations sur 26 détectées ; 19 par un test de M.**
- Sur le diff de la relance 7 (19 mutations, SA à SS) : 12 par M ; 7 par la revue seulement, dont 3 sans effet
  observable (SN, SO, SP), 1 sur un message (SS) et 3 garanties réelles non testées par M (SE, SM, SR : M2R7-M-4).
- Affirmation de M (fiche `:888-890`) « RC, RD, RN, cause du fichier introuvable, liste fermée : chacune fait échouer
  un test de M » : **vérifiée** (RC, RD, RN ; SA, SB, SC ; SH, SI). RI aussi.
- Test E45a de M : détecte PA, PB, PC (**M2R6-M-1 levé**).

## Chevauchements

- **Contrôle automatique `--chantier M`** (fusion `a689ae5` + `bc48a07`) : code 0 ; bloquants nouveaux 0, connus 0, à
  examiner 0, informations 0 ; **« aucun chevauchement trouvé »** (journal `revue-m2r7-M-overlaps.log`). Notes : K
  `da04e70` (2 commits non intégrés, base `a689ae5`), L `6ff374c` (37, base `eb4d777`), M `bc48a07` (2, base
  `b4aaa31`), N `36d2ed1` (2, base `cdc59c5`) ; autres branches : 0. Même verdict sur la copie de la tête (journal
  `revue-m2r7-M-overlaps-tete.log`) et dans `npm run verify`.
- **`--statique`** : code 0 ; 0 bloquant, 0 à examiner ; 5 informations, toutes étrangères à M (`FICHIER_PARTAGE`
  CH-08 et CH-33 : A, E, F, COORD) (journal `revue-m2r7-M-overlaps-statique.log`).
- **Fichiers modifiés par M** (`git diff --name-status b4aaa31 bc48a07`, 4 fichiers) : `src/backend/modules/recordings/service.ts`,
  `src/core/contracts/api/recordings.ts`, `tests/integration/recordings.test.ts`, `docs/chantiers/M-fournisseurs.md`.
  Tous attribués à M (fiche `:126-140` ; registre `UC30.enregistrement`, `UC31.transcription`). **Aucun fichier d'un
  autre responsable** ; `src/main/main.ts`, `package.json`, `package-lock.json` non touchés.
- **Intersections** : aucun fichier commun avec `b4aaa31..a689ae5` (K, documentation), ni avec K `da04e70`, L `6ff374c`,
  N `36d2ed1`. `git merge-tree --write-tree` de `bc48a07` avec `a689ae5`, K, L (`ada12cb` au moment de l'essai), N :
  code 0 pour tous.
- **Contrat partagé** : seul `src/core/contracts/api/recordings.ts` (contrat du module de M), commentaire seulement ;
  **forme des méthodes inchangée** (E48a).
- **Migrations** : aucun fichier de migration dans le diff. `tests/unit/migrations-frozen.test.ts` : 25 tests réussis ;
  23 empreintes **identiques à celles de la revue M2R6** ; `recordings.0001_init` =
  `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5`, inchangée ; aucune nouvelle.
- **Seconde implémentation** : aucune (la liste réutilise les causes `SendStop` existantes ; aucun autre module ne
  définit de cause d'envoi).

## Vérifications exécutées

| Commande | Résultat |
|---|---|
| `git fetch origin` (20:30, 20:33, 20:42, 20:44, 21:07, 21:18, 21:21:30Z) ; têtes | M `3de5fe4`, puis **`bc48a07`** (fiche seule), inchangée au dernier ; assemblage `b4aaa31`, puis `eb4d777`, puis **`a689ae5`** ; K `f948956` puis `da04e70` ; L `ada12cb` puis `6ff374c` ; N `36d2ed1` |
| `git merge-base b4aaa31 bc48a07` ; `git diff 3de5fe4 bc48a07 --stat` ; `git diff --numstat b4aaa31 bc48a07` | `b4aaa31` ; 1 fichier (fiche, +49/−13) ; 4 fichiers (+181/−17) |
| Rejeu sans changement des 81 essais M2R6, tête `3de5fe4` (`revue-m2r7-M-essais-r6-rejeu.log`) | 78 réussis, 3 en échec attendus (E40c, E42a, E43c : changement demandé M2R6-M-3) |
| Essais M2R7 (`--reporter=verbose`), tête `3de5fe4` (`revue-m2r7-M-essais.log`) | **92 réussis sur 92** (81 s) ; un passage antérieur en échec sur E47a par erreur de la revue (voir « Essais ») |
| Tests de M, tête (`revue-m2r7-M-tests-M-tete.log`) | 6 fichiers, **111 réussis** |
| **Fusion à blanc de référence `a689ae5` + `bc48a07`** (`git merge --no-edit`, commit local `e47497e`, non poussé, copie `rv-m-m2r7-fusion`), **`npm run verify`** (journal **`revue-m2r7-M-verify-fusion.log`**) | **code 0** en 663 s ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; vitest : **111 fichiers réussis, 1 ignoré (112) ; 1 218 tests réussis, 4 ignorés (1 222)** (231 s) ; e2e : **61 réussis, 1 ignoré** (`extensions-host.spec.ts:252`, utilisateur non root), dont `recordings.spec.ts:34` et `providers.spec.ts:26` (6,7 min). Aucun échec ; rien à rejouer pour délai dépassé |
| Même fusion : essais M2R7 (`M_HEAD=bc48a07`), `recordings.test.ts`, `tests/unit/recordings.test.ts`, `migrations-frozen.test.ts` (`revue-m2r7-M-essais-fusion.log`) | **167 réussis, 1 ignoré** ; code 0 |
| `node scripts/controle/check-overlaps.mjs --chantier M` et `--statique` (fusion ; tête) | code 0 et 0 ; « aucun chevauchement trouvé » |
| `git merge-tree --write-tree` de `bc48a07` avec `a689ae5`, K, L, N | code 0 pour tous ; aucun fichier commun |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` (tête) | **25 réussis** ; 23 empreintes identiques à `revue-m2r6-M-fp.json` |
| `npm run licenses` (fusion) | code 0 ; `package.json`, `package-lock.json` identiques à `b4aaa31` |
| Mutations (26) et témoin | Témoin 203 réussis ; 26 détectées sur 26 (19 par un test de M) |
| Nettoyage e2e (`find /tmp -maxdepth 1 … -mmin +20 -exec rm -rf {} +`) | Fait après le passage e2e et en fin de revue |

Journaux (`scratchpad/gen/`) :
- vérification : `revue-m2r7-M-verify-fusion.log` (référence), `revue-m2r7-M-verify-fusion-eb4d777-interrompu.log`
  (arrêté, sans résultat), `revue-m2r7-M-licenses.log` ;
- essais : `essais-2026-09-28-mission2r7-M.test.ts.txt`, `revue-m2r7-M-essais-r6-rejeu.log`, `revue-m2r7-M-essais.log`,
  `revue-m2r7-M-essais-fusion.log`, `revue-m2r7-M-tests-M-tete.log` ; préparation : `m2r7/prep.py`,
  `m2r7/new-section.ts.part` ;
- chevauchements : `revue-m2r7-M-overlaps.log`, `revue-m2r7-M-overlaps-statique.log`, `revue-m2r7-M-overlaps-tete.log`,
  `revue-m2r7-M-overlaps-statique-tete.log` ;
- migrations : `revue-m2r7-M-frozen.log`, `revue-m2r7-M-fp.json` ;
- mutations : `revue-m2r7-M-mutations.py`, `revue-m2r7-M-mutations-2.py`, `revue-m2r7-M-mutations.out`,
  `revue-m2r7-M-mutations-2.out`.

## Non vérifié

- **Réel** : service de transcription réel, coffre réel (`safeStorage`), Windows. L'envoi et l'extraction depuis l'écran
  ne sont couverts par aucun parcours ni test d'interface (limite écrite au bilan, exacte).
- **Fenêtres forcées** : E46b à E46d, E47b placent le retrait du fichier, le changement de compte ou l'erreur étrangère
  par un crochet sur l'appel imbriqué `providers.transcribe` ; dans l'application, cette fenêtre ne s'ouvre que si un
  autre appel s'intercale.
- **Mutations antérieures** (PA à PQ, QA à QQ, RA à RP hors RC, RD, RI, RN ; NA à MJ) : non rejouées une à une ; le code
  qu'elles visaient n'a pas changé hors des lignes mutées ici, et les essais et tests de M qui les détectaient
  réussissent.
- **`npm run verify` sur `b4aaa31` + `3de5fe4`** (le chiffre 1 217 du bilan) : non relancé ; recoupé par la fusion
  (1 218 = 1 217 + le test Y8 ajouté par K).
- **Limites de la mission 1** (secrets WebDAV M2-M-9, listes de modèles m6) : lues, non rejouées.
- **Durées** : machine partagée avec d'autres revues (charge de 11 à 18 sur 4 processeurs) ; valeurs indicatives.

## Demandes au coordinateur

1. **Intégration** : possible (tête `bc48a07`, base `b4aaa31` ; fusion propre avec `a689ae5`). Textes prêts à publier :
   - **Registre** (`REGISTRE_RESPONSABILITES.md`, lignes `UC30.enregistrement` et `UC31.transcription`), à ajouter en
     fin de preuve : « ; complément de clôture (relance 7) intégré `<commit de fusion>` (revue
     `revues/2026-09-28-moment-C-mission2r7-M.md`) : M2R6-M-1 à M2R6-M-3 levés (bilan corrigé ; test E45a ; cause
     « fichier audio introuvable »), M2R6-M-4 et M2R6-M-5 faits ; aucune réserve de code ; mission 2 proposée à la
     clôture ».
   - **Contrats** (`docs/CONTRACTS.md`, journal) : « 2026-09-28 | Module `recordings` (M) | Intégration du complément de
     clôture de la mission 2 de M (tête `bc48a07`) : le refus « fichier audio introuvable » de
     `recordings.redeemSendConsent` porte `details.cause` (« fichier audio introuvable ») et son message devient « … :
     rien n'est envoyé. » ; la cause de la trace `failed` est prise dans une liste fermée du module (10 valeurs), sinon
     « échec de l'envoi ou du moteur » ; commentaire de `recordings.redeemSendConsent` complété (fichier contrôlé en
     dernier ; contrôles de `providers.transcribe` après la remise : cause générique, jeton consommé) | forme des
     méthodes inchangée (vérifiée : code identique sans commentaires) ; aucune migration ».
   - **Statut** (`STATUS.md`, UC-30 et UC-31), à ajouter : « ; complément de clôture de M intégré (`<commit>`) : cause du
     fichier introuvable, liste fermée des causes, test E45a, bilan corrigé (revue M2R7 : 92 essais, 26 mutations
     détectées dont 19 par M ; réserves M2R6-M-1 à M2R6-M-3 levées) ; **mission 2 proposée à la clôture sans réserve de
     code** ; statut inchangé (UC-30 : vérifié (Linux), audio importé sans capture ; UC-31 : intégré (Linux), moteur
     externe testé sur serveur simulé) ».
   - Aucune migration à figer en plus (`recordings.0001_init` inchangée).
2. **Rédaction** (à corriger par M si une session reste, sinon par la coordination dans la clôture) : M2R7-M-1, fiche
   `:812` « 36 tests » → « 40 tests ». Facultatif : M2R7-M-2 (« commits `3de5fe4` et `bc48a07` »).
3. **Cohérence P-10 (coordination)** : `ECARTS.md`, EC-04, colonne « Responsable » : « M (mission 2 : … **prévu** ;
   moment A du 2026-09-28) » contredit le registre (`intégré`). Texte proposé : « M (mission 2 intégrée :
   `UC30.enregistrement`, `UC31.transcription` ; restent hors lot : capture du micro, moteur local) ».
4. **Avis final de clôture de la mission 2 de M** : **oui, la mission 2 de M peut être close** (décision du
   propriétaire). Motifs vérifiés : toutes les réserves des revues M2R2 à M2R6 sont levées ; aucun constat au-dessus de
   « mineure » ; R-31 sans régression (accords séparés, conservations séparées, rien enregistré ni envoyé par défaut :
   E44a, E44b, E46c, RC, RD, RI, RN) ; `npm run verify` vert sur la fusion avec l'assemblage courant ; aucun
   chevauchement ; aucune migration nouvelle. **Reste hors lot** (liste exacte, identique au bilan et à la mission) :
   - capture du micro ;
   - panneau dans l'écran de réunion ;
   - affichage des propositions d'IA dans l'écran de la réunion ;
   - moteur de transcription local réel (aucun composant évalué : licence, taille, qualité en français ; mission 3) ;
   - application automatique de la conservation (R-31 : seulement si le responsable l'active).

   **Reste ouvert** :
   - ordre des décisions d'accord en mode équipe synchronisé (modèle de K) ;
   - choix d'un moteur local (évaluation de licence à faire) ;
   - passerelle pour un audio entré comme pièce jointe ou document (hors accord et hors conservation : décision de la
     coordination) ;
   - non vérifié : Windows, coffre réel (`safeStorage`), service de transcription réel, envoi et extraction depuis
     l'écran (aucun parcours e2e possible sans coffre) ;
   - points d'information à reprendre (non bloquants) : M2R2-M-5 (`providers.run` direct sans garde), M2R4-M-3,
     M2R4-M-4, M2R4-M-6 (à K), M2R4-M-7, M2R5-M-3, M2R7-M-3 à M2R7-M-5 (M2R6-M-3 à M2R6-M-5 : faits, vérifiés ici) ;
   - rédaction : M2R7-M-1 (et M2R7-M-2, facultatif).
5. **Hypothèse (non vérifiée)** : le « premier compte d'équipe = identifiant du profil » (M2R4-M-6) reste l'affaire de K ;
   rien dans ce complément ne le change.
