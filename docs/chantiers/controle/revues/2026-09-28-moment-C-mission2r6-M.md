# Revue indépendante — chantier M, relance 6 (dernière) de la mission 2

- **Moment** : C ciblé (avant intégration), procédure `docs/chantiers/controle/PROCEDURE.md` (règles P-1 à P-10).
  Revue en lecture seule : rien de modifié, commité ni poussé dans le dépôt principal ni sur une branche distante.
  Copies de travail temporaires détachées (`scratchpad/rv-m-m2r6-tete`, `rv-m-m2r6-mut`, `rv-m-m2r6-fusion`,
  `rv-m-m2r6-fusion2`, `rv-m-m2r6-fusion3`), supprimées à la fin. Aucun modèle d'IA ni service externe ; aucun message à
  une session. Pendant la revue, la coordination a avancé la copie principale de `2547e48` à `108b637` ; la revue n'y a
  rien fait.
- **Branche relue** : `origin/claude/chantier-m-fournisseurs`.
  - Tête `cc6252a` au premier `git fetch` (19:21:41Z : code, contrat, tests).
  - Tête **`b7be10e`** ensuite (19:26:58Z : « fiche (compte rendu, bilan de la mission 2 pour la clôture) »).
    `git diff cc6252a b7be10e --stat` : seule `docs/chantiers/M-fournisseurs.md` change (+72 lignes).
  - Tête `b7be10e` inchangée aux `git fetch` suivants, dont le dernier (voir « Vérifications exécutées »).
  - Base : `git merge-base 2547e48 b7be10e` = `2547e48`. Aucune fusion propre à M (M part directement de `2547e48`).
  - Code propre à M : `git diff 2547e48 b7be10e` = 4 fichiers, +163/−13 :
    `src/backend/modules/recordings/service.ts` (+12/−6), `src/core/contracts/api/recordings.ts` (+15/−5, commentaires),
    `tests/integration/recordings.test.ts` (+64/−2), la fiche (+72).
- **Assemblage** :
  - `2547e48` au début. Fusion à blanc complète (`npm run verify`) faite d'abord sur `2547e48` + `cc6252a` (avance
    rapide, arbre identique à `cc6252a`).
  - Puis **`a5ba245`** (documentation seulement depuis `2547e48` : registre, revue de L, ECARTS, LIVRAISONS ; aucun
    fichier de M). **Fusion à blanc de référence** : `a5ba245` + `b7be10e` (vraie fusion, commit local `92817b8`, non
    poussé), `npm run verify` complet, journal `revue-m2r6-M-verify-fusion.log`.
  - Puis **`108b637`** (relance 5 de K intégrée : contrôle d'accès, point de synchronisation ; aucun fichier de M), tête
    au dernier `git fetch`. Sur consigne de la coordination : `git merge-tree` et contrôle des chevauchements avec
    `108b637` ; la revue y a ajouté les tests liés aux enregistrements (fusion locale `bde892d`, non poussée).
- **Référentiel** :
  - demande LIV-20260928-1920-M (texte : `scratchpad/gen/msg_M_m2r6.final.txt`) : M2R5-M-1, M2R5-M-2, M2R5-M-4,
    M2R5-M-5, bilan de la mission 2 ;
  - revue précédente `revues/2026-09-28-moment-C-mission2r5-M.md` (M2R5-M-1 à M2R5-M-5) et ses 70 essais
    (`revues/essais-2026-09-28-mission2r5-M.test.ts.txt`) ;
  - R-31 et ses suites (`docs/coordination/REGISTRE_DECISIONS.md:373-412`) ; `docs/CONTRACTS.md` (journal, lignes
    `recordings`) ; `docs/STATUS.md` (UC-30, UC-31) ; catalogue d'accès `src/core/access/catalog.ts:329-357` (K) ;
  - fiche de M, version `b7be10e` : mission 2 (`:85-125`), compte rendu de la relance 6 (`:786-805`), bilan
    (`:807-856`).

## Verdict

**Intégrable avec réserves écrites.**

Les quatre demandes sur le code sont faites. Chacune est prouvée par la lecture et par l'exécution :
- **M2R5-M-1** : le test de M place la remise à 09:07 et la suppression à 09:00 ; la mutation QD fait échouer ce test.
- **M2R5-M-2** : deux tests nouveaux de M (« retrait et suppression », « autre compte et suppression ») ; les mutations
  QF et QG font échouer un test de M chacune.
- **M2R5-M-4** : la trace `failed` porte un champ `cause`. Valeurs vérifiées pour chaque refus et pour les pannes ;
  aucune donnée personnelle ni contenu dans ce champ.
- **M2R5-M-5** : commentaires du contrat complétés. Le contrat est identique à `2547e48` une fois les commentaires
  retirés.

Le bilan de la mission 2 existe (fiche `:807-856`) ; il est exact pour l'essentiel, chiffres compris. Trois points
sont à corriger par écrit, sans nouvelle relance du code :
- **M2R6-M-1** (mineure) : l'écran d'envoi et d'extraction est classé « fait et vérifié » sans test ni parcours ; les
  contrôles du fichier remis (dossier, taille, SHA-256) aussi, sans test de M (prouvés ici par E45a) ;
- **M2R6-M-2** (mineure) : un point ouvert est déjà fait (précisions d'accès de K, intégrées) ; un élément « hors lot »
  de la mission manque ;
- **M2R6-M-3** (mineure) : le commentaire du contrat dit « chaque refus porte sa cause en donnée », faux pour le refus
  « fichier audio introuvable » (tracé avec la cause générique).

Deux constats d'information : M2R6-M-4 (cause prise dans toute `PosError` imbriquée) et M2R6-M-5 (quatre mutations des
causes d'accord détectées par la revue seulement).

Résultats chiffrés :
- **Essais** : les 70 essais de la revue M2R5 sont rejoués sans adaptation ; 11 essais nouveaux (E42a à E45a). Les
  81 réussissent sur la tête `b7be10e` (les 80 premiers aussi sur la fusion avec `108b637`).
- **Mutations** : 18 mutations sur `git diff 2547e48 b7be10e` (hors documentation), **toutes détectées** ; **14 par
  un test de M**, dont QD, QF et QG (demandées) ; 4 par la revue seulement (RC, RD, RI, RN : causes d'accord de la
  trace `failed`, M2R6-M-5).
- **Chevauchements** : aucun. **Migrations** : aucune modifiée ni ajoutée.
- **Vérification** : `npm run verify` passe sur la fusion à blanc `a5ba245` + `b7be10e` (code 0, 674 s, e2e compris) :
  vitest 111 fichiers réussis et 1 ignoré, **1 204 tests réussis**, 4 ignorés ; **61 parcours e2e réussis**, 1 ignoré.
  Même résultat sur `2547e48` + `cc6252a`. Assemblage arrivé ensuite, `108b637` (relance 5 de K) : `git merge-tree`
  code 0, chevauchements « aucun », 177 tests liés (essais, M, accès de K, migrations) réussis sur la fusion.

**Verdict du contrôle des chevauchements (P-3)** : « aucun chevauchement trouvé ».

## Points demandés

| N° | Point | Résultat | Preuve |
|---|---|---|---|
| 1 | M2R5-M-1 : dans le test de M2R4-M-1, remise à une autre heure que la suppression ; mutation QD détectée | **Fait, prouvé** | `tests/integration/recordings.test.ts:699` (horloge à 09:07 après la suppression de 09:00) et `:702` (message « le 2026-10-05 09:00 ») ; QD → 1 test de M en échec (`:687`) |
| 2 | M2R5-M-2 : tests « retrait et suppression », « jeton d'un autre compte et suppression » ; QF, QG détectées | **Fait, prouvé** | tests de M `:710` et `:733` ; QF → test de M `:710` en échec (et E40d, E42a) ; QG → test de M `:733` en échec (et E40e, E40g) |
| 3 | M2R5-M-4 : champ `cause` dans les données de la trace `failed` ; test | **Fait, prouvé** | `recordings/service.ts:593-600` ; causes portées par les refus `:326`, `:641-644`, `:654`, `:658` ; tests de M `:269` (panne du moteur), `:706` (suppression), `:730` (retrait et suppression), `:760` et `:765` (`details.cause` du refus commun et de la suppression) ; essais E42a à E42e ; mutations RA, RB, RF, RG, RH, RJ, RK détectées par M ; RC, RD, RI, RN par la revue seulement (M2R6-M-5) |
| 4 | M2R5-M-5 : commentaires du contrat `recordings.transcribe`, `recordings.redeemSendConsent`, `recordings.sendAllowed` ; forme inchangée | **Fait, prouvé** (une phrase inexacte : M2R6-M-3) | `src/core/contracts/api/recordings.ts:112-117`, `:119-125`, `:128-133` ; E43a (code exécutable identique à `2547e48` sans les commentaires ; 20 lignes changées, toutes de commentaire ; aucun autre contrat modifié) ; E43b, E43c, E36a, catalogue d'accès |
| 5 | Bilan de la mission 2 dans la fiche (UC-30, UC-31 : fait, vérifié, limites, hors lot, points ouverts) | **Fait**, avec trois imprécisions (M2R6-M-1, M2R6-M-2, M2R6-M-3 pour le contrat) | fiche `b7be10e:807-856` ; contrôle ligne à ligne ci-dessous |
| 6 | Accusé de réception, pas de régression R-31, aucune migration, aucun fichier d'un autre | **Fait** | fiche `:786-789` (« LIV-20260928-1920-M reçu ») ; 70 essais rejoués ; E44a, E44b ; migrations figées ; contrôle des chevauchements |

Lecture du code (`recordings/service.ts`, tête `b7be10e`) :
- **Trace `failed`** (`:591-600`) : le résumé est inchangé (texte de l'erreur). La cause est
  `details.cause` si l'erreur est une `PosError` qui en porte une (chaîne), sinon « échec de l'envoi ou du moteur ».
  Données : `{ ref, summary, recordingId, cause }`.
- **Causes portées par les refus** (`PosError.details = { cause }`) :
  - refus commun du jeton (`:641-644`) : « accord d'envoi non valable » ;
  - audio supprimé (`:654`) : « audio supprimé (conservation) » ;
  - accord d'enregistrement non en vigueur (`requireRecordingConsent`, `:326`) : « accord d'enregistrement retiré »,
    « … refusé », « … absent » ;
  - retrait ou refus depuis l'émission (`:658`) : « accord d'enregistrement retiré pendant l'envoi », « … refusé
    pendant l'envoi » (« repère de l'envoi introuvable » n'est pas atteignable à la remise : le repère est l'accord
    d'envoi lui-même).
  - **Sans cause** : fichier introuvable (`:660`, `NOT_FOUND`), et toute erreur du moteur (`providers.transcribe`
    renvoie `details: { kind }`).
- **Portée du changement** : `requireRecordingConsent` sert aussi avant l'émission du jeton (`transcribe`, `:565`) et
  dans `extractActions` (`:700`). Ces refus portent désormais `details: { cause }` ; aucune trace `failed` n'y est
  écrite (E42d). L'interface n'affiche pas `details` sauf listes `Issue[]` ou `reasons`
  (`src/renderer/api/client.ts:18-28`) : affichage inchangé.
- **Ordre des contrôles à la remise** (inchangé) : jeton (compte, usage, expiration) → audio supprimé → accord
  d'enregistrement → retrait depuis l'émission → fichier présent ; le jeton n'est consommé qu'après (`:661-663`).

Contrôle du bilan de la mission 2 (fiche `b7be10e:807-856`), affirmation par affirmation :

| Affirmation du bilan | Preuve retrouvée par la revue | Statut |
|---|---|---|
| UC couverts : UC-30 (notice, accord, import d'un audio existant, conservation), UC-31 (moteur externe testé sur serveur simulé, extraction en propositions) | Mission `:85-125` ; e2e `recordings.spec.ts:34` ; essais E1 à E45 | vérifié |
| `tests/integration/recordings.test.ts` : 36 tests ; unitaires, e2e, `providers-loopback` | 36 `it(` à `b7be10e`, tous réussis (témoin des mutations) ; `tests/unit/recordings.test.ts` 11 ; e2e réussi dans `npm run verify` | vérifié |
| Migration `recordings.0001_init` figée | `migrations-frozen.test.ts` : empreinte `8604fe8c…` inchangée | vérifié |
| Notice rédigée par l'organisation, sans texte juridique | E44a (notice `null` par défaut, accord refusé sans notice) ; e2e étape 4 | vérifié |
| Accord par réunion (accordé, refusé, retiré), décisions ordonnées par enregistrement | E12, E15, E22, E27f | vérifié |
| Import sous `files/recordings/<réunion>/` par `copyFileAtomic`, 500 Mo au plus, signature contrôlée, accord relu à l'insertion | Chemin : e2e ; signature : E7 ; accord relu : E4 ; limite : affichée (`recordings.test.ts:128`) et appliquée par `copyFileAtomic` (`tests/unit/files.test.ts:143`, test de la coordination) ; refus d'un audio de plus de 500 Mo par ce module : non essayé | vérifié, sauf la limite (lue, non essayée par le module) |
| Moteur externe « testé sur serveur simulé » ; moteur local « conçu », non activable | e2e étape 7 ; `catalog.ts:219-231` (`status: 'designed'`) | vérifié |
| Jeton aléatoire à usage unique, empreinte seule, lié au compte émetteur, 15 minutes, remis par `recordings.redeemSendConsent` ; appel direct refusé | E1, E2, E39a à E39e, E43b ; RL détectée par M | vérifié |
| Fichier vérifié (dossier, taille, SHA-256) | `providers/service.ts:822-828` ; **aucun test de M ni essai antérieur** ; E45a (ajouté par cette revue) : les trois refus fonctionnent, rien n'est envoyé | vrai, mais non prouvé par un test de M (prouvé par E45a seulement) |
| Frontière multipart absente de l'audio, choisie en un parcours | E16, E23 | vérifié |
| R-31 et suites : aucun envoi sans accord d'enregistrement ; résultat reçu après l'arrêt non conservé (retrait, refus, même redonné ; audio ou transcription supprimés) ; traces `discarded` et `failed` avec cause en donnée | E3, E9 à E14, E17 à E21, E26 à E29, E34, E35, E40, E42, E44 ; mutations RO, RP | vérifié |
| Extraction : propositions du noyau (`sourceKind: 'ai'`, source la réunion) ; répétition signalée ; 200 000 caractères en parties de 20 000 ; accord relu avant chaque partie et avant de conserver ; taille envoyée tracée | `recordings.test.ts:409-419` ; `:415-416` ; `assistants.ts:41-43` ; E14, E17, E18, E19 bis, E33, E37 | vérifié |
| Conservation : deux règles, aucune durée par défaut, justification obligatoire, aperçu à empreinte, application explicite tracée ; effacement sécurisé de la base | E44a, E44b ; `recordings.test.ts:123` ; e2e étape 2 ; E5 ; `tests/unit/sqlite-secure-delete.test.ts` | vérifié |
| Écran « Enregistrements » (réglages, réunion, accords, import, envoi avec aperçu et accord, extraction, historique) | e2e : réglages, réunion, accords, import, historique des accords ; **envoi et extraction à l'écran : aucun test** | **non prouvé en partie (M2R6-M-1)** |
| « Ce poste » : littéraux seulement | E31, E32 | vérifié |
| Dernière vérification complète (`cc6252a`, base `2547e48`) : 111 fichiers (1 ignoré), 1 204 tests, 4 ignorés, 61 e2e ; licences code 0 | Retrouvé à l'identique (fusion `2547e48` + `cc6252a`, puis `a5ba245` + `b7be10e`) ; `npm run licenses` code 0 | vérifié (le bilan ne cite pas le parcours e2e ignoré, sans conséquence) |
| Limites (e2e sans coffre ; signature seulement ; audio hors module sans accord ; octets non écrasés ; `providers.run` direct ; propositions antérieures au retrait conservées ; mission 1) | Spec e2e `:1-8` ; `recordings/service.ts:263` (`rmSync`) et R-31 (suite) ; E20 ; le reste lu, non rejoué | exactes ; incomplètes (M2R6-M-2) |
| Hors lot : capture, panneau de réunion, moteur local réel, conservation automatique | Mission `:115-117` | incomplet : manque l'affichage des propositions d'IA dans l'écran de la réunion (M2R6-M-2) |
| Points ouverts : accès de K (M-5) ; ordre des décisions en mode équipe synchronisé ; moteur local | Accès : **déjà fait** (`catalog.ts:329-357`, `CONTRACTS.md:297`, K `8c384fe`) ; les deux autres : ouverts | un point obsolète (M2R6-M-2) |

## Constats

### M2R6-M-1 — Mineure (bilan) : deux affirmations « fait et vérifié » sans test de M (écran d'envoi et d'extraction ; contrôles du fichier remis)

- **Où** : fiche `b7be10e:831`, sous « **Fait et vérifié** » : « Écran « Enregistrements » (réglages, réunion, accords,
  import, envoi avec aperçu et accord, extraction, historique) ».
- **Preuve** :
  - Le seul parcours de l'écran est `tests/e2e/recordings.spec.ts:34`. Il couvre réglages, conservation, notice,
    accord, import, historique des accords, et le moteur non activable. Il ne couvre ni l'envoi avec aperçu et accord,
    ni l'extraction (pas de coffre en e2e ; son en-tête le dit, `:1-8`).
  - Aucun test d'interface de `RecordingsPage.tsx` (`git grep RecordingsPage -- tests` : aucun résultat).
  - La limite « envoi, transcription et extraction prouvés par les tests d'intégration seulement » (`:838-839`) vise
    le module, pas l'écran.
- **Scénario** : un lecteur du bilan croit l'écran d'envoi et d'extraction vérifié ; il ne l'est ni par un test ni par
  un parcours.
- **Seconde affirmation** (fiche `:820-821`) : « fichier vérifié (dossier, taille, SHA-256) ». Le code le fait
  (`src/backend/modules/providers/service.ts:822-828`), mais aucun test de M ni essai des revues précédentes ne le
  vérifie (`git grep` des trois messages dans `tests/` et dans les essais des revues : aucun résultat). L'essai E45a de
  cette revue le prouve (trois refus, rien envoyé).
- **Correction proposée** (fiche, M ou coordination à la clôture) : « Écran « Enregistrements » : réglages, réunion,
  accords, import et historique vérifiés par `tests/e2e/recordings.spec.ts` ; envoi avec aperçu et accord, et
  extraction : faits, non vérifiés à l'écran (aucun coffre en e2e ; module vérifié par les tests d'intégration). » ;
  « fichier vérifié (dossier, taille, SHA-256) : vérifié par la revue M2R6 (E45a), sans test de M ». Facultatif (M,
  mission suivante) : reprendre E45a dans `tests/integration/recordings.test.ts`.

### M2R6-M-2 — Mineure (bilan) : un point ouvert déjà fait ; un élément « hors lot » oublié ; points d'information absents

- **Point ouvert déjà fait** (fiche `:853`) : « précisions d'accès de `recordings.*` et `providers.transcribe` chez K
  (liste M-5, transmise) ».
  - Le catalogue assemblé contient ces 17 règles, conformes à la liste M-5 (fiche `:240-250`) :
    `src/core/access/catalog.ts:329-334` (`providers.transcribe`, toujours) et `:336-357` (16 `recordings.*` :
    administration, lecture, écriture, toujours).
  - `docs/CONTRACTS.md:297` (a5ba245) : intégration de la relance 2 de la mission 2 de K (`8c384fe`), « précisions
    d'accès des 17 méthodes de M ».
- **Hors lot incomplet** (fiche `:850-851`) : la mission (`:115-117`) exclut aussi « l'affichage des propositions d'IA
  dans l'écran de la réunion (pré-câblage ultérieur) ». Il manque au bilan.
- **Limites de la mission** (`:118-121`) non reprises mot pour mot : « la transcription reste facultative (R-19) » et,
  pour l'audio entré comme pièce jointe ou document, « hors conservation » (le bilan dit seulement « sans accord »,
  `:841-842`).
- **Points d'information des revues** non repris dans « Points ouverts » : M2R4-M-3, M2R4-M-4, M2R4-M-6, M2R4-M-7,
  M2R5-M-3 (repris sans changement dans la revue M2R5), et M2R6-M-3 ci-dessous.
- **Correction proposée** (fiche, M ou coordination à la clôture) : retirer le point ouvert d'accès (fait par K,
  `8c384fe`) ; ajouter l'élément hors lot et les deux limites ; lister les points d'information à reprendre plus tard.

### M2R6-M-3 — Mineure (contrat et trace) : « chaque refus porte sa cause en donnée » est faux pour le fichier introuvable

- **Où** : `src/core/contracts/api/recordings.ts:123-124` (« Chaque refus porte sa cause en donnée (`details.cause`) ») ;
  code `src/backend/modules/recordings/service.ts:660` (`NOT_FOUND` sans détails) et `:597` (cause générique).
- **Preuve** :
  - E43c : remise d'un jeton valable après retrait du fichier du disque → `NOT_FOUND`, `details` absent ; jeton non
    consommé.
  - E42a (cas « fichier retiré du disque ») : trace `failed` avec `cause` = « échec de l'envoi ou du moteur ». Rien
    n'est parti vers le moteur : la cause générique est inexacte.
  - Le commentaire ne cite pas ce contrôle dans son ordre des contrôles (`:121-124`).
- **Portée** : faible. Le fichier ne disparaît que hors de l'application. Rien n'est envoyé ; le message est exact.
- **Même cause générique après la remise** (E45a) : les refus de `providers.transcribe` après la remise (audio modifié,
  hors du dossier, trop grand) sont tracés « échec de l'envoi ou du moteur », et l'accord d'envoi y est déjà consommé
  (contrôles faits après la remise). Rien n'est envoyé ; un nouvel envoi demande un nouvel accord. Information.
- **Correction proposée** (M, facultative, à grouper avec une mission suivante) : `{ cause: 'fichier audio introuvable' }`
  sur le refus `:660`, et ce contrôle cité en dernier dans le commentaire ; ou, a minima, commentaire corrigé
  (« chaque refus de l'accord ou du jeton »).

### M2R6-M-4 — Information (trace) : toute `PosError` imbriquée qui porte `details.cause` alimente la trace

- **Où** : `recordings/service.ts:596-597`.
- **Constat** : la cause est prise dans toute `PosError` venue de `providers.transcribe`, sans liste fermée. Aujourd'hui
  seules les causes du module `recordings` y arrivent : `git grep` des `PosError` à détails dans `src/backend` ;
  `providers.transcribe` ne rend que `{ kind }` (E42b) ; le contrôle d'accès rend `{ capability, reason, account }`,
  sans `cause`. Le module `meetings` a une `PosError` avec `{ path, cause }` (`meetings/service.ts:683`), non atteignable
  par ce chemin.
- **Portée** : aucune aujourd'hui (E42a à E42e : toutes les causes observées sont dans la liste fermée des 9 valeurs du
  module, sans nom, date, fichier, clé, jeton ni texte).
- **Proposition (facultative)** : n'accepter qu'une cause de la liste du module, sinon la cause générique.

### M2R6-M-5 — Information (tests) : causes d'accord dans la trace `failed` vérifiées par la revue seulement

- **Preuve** : quatre mutations ne font échouer aucun test de M ; E42a (et E42d pour RC, RI) les détectent.
  - RC : refus d'accord d'enregistrement sans `details` (`:326`) → la trace `failed` d'un retrait ou d'un refus à la
    remise prend la cause générique ;
  - RD : retrait depuis l'émission sans `details` (`:658`) → idem pour « … pendant l'envoi » ;
  - RI : cause d'accord remplacée par le message (nom « Relecteur » et date dans `cause`) ;
  - RN : cause « … pendant l'envoi » remplacée par « accord d'enregistrement retiré ».
- **Couvert par M** : la cause de la suppression (`:706`, `:730`), du refus commun (`:760`), de la panne du moteur
  (`:269`), la présence du champ, la cause générique et l'absence du texte de l'erreur dans la cause (RA, RB, RF, RG, RH,
  RJ, RK détectées).
- **Portée** : aucune sur le comportement (code relu, E42a vert). La demande (« champ `cause` … ; test ») est satisfaite ;
  le test de M ne couvre que deux des cinq causes d'accord.
- **Proposition (facultative, M)** : reprendre E42a (retrait, refus, retrait puis accord, refus puis accord entre le
  jeton et la remise, `cause` attendue) dans `tests/integration/recordings.test.ts`, avec une vérification « sans nom
  ni date » de la cause.

## Essais

- **Fichier** : `scratchpad/gen/essais-2026-09-28-mission2r6-M.test.ts.txt` (code exact exécuté), copié dans
  `tests/integration/zz-revue-m2r6.test.ts` des copies. Il reprend le fichier M2R5 sans changement de scénario ni
  d'attente ; seuls le préfixe du dossier temporaire et l'en-tête changent. Les essais E42 à E44 sont ajoutés.
- **Journal** : `revue-m2r6-M-essais.log` (tête `b7be10e`) : **81 réussis sur 81** (120 s). E45a a été ajouté après la
  campagne de mutations et le passage sur `108b637` (80 essais dans ces deux passages).
- **Mise au point des essais nouveaux** (erreurs de la revue, pas de M ; 4 passages avant le vert) :
  - E42a (dernier cas) et E42e : l'horloge était remise après l'expiration du jeton (15 minutes) → refus commun
    observé, conforme au code (jeton contrôlé d'abord, M2R5-M-3). Heure de remise corrigée (jeton non expiré, remise à
    une autre heure que la suppression).
  - E43a : TypeScript 7 (natif) n'a pas d'API JavaScript. Comparaison refaite avec esbuild (commentaires et types retirés)
    et par le diff (chaque ligne changée est une ligne de commentaire).

| Essai | Objet | Résultat |
|---|---|---|
| E1 à E41 (70) | Rejeu de la revue M2R5 (jetons, retraits, refus, horloge, parties, conservation, frontière, « ce poste », repères, tailles, jeton lié au compte, audio supprimé avant la remise) | **70 réussis, sans adaptation** |
| E42a | Sept refus entre le jeton et la remise : retrait, refus, retrait puis accord, refus puis accord, panne avant la remise, fichier retiré du disque, retrait et suppression (remise à 09:51 le 1er octobre, suppression le 5 à 09:00) | Pour chacun : message et code inchangés ; `details` de l'erreur = `{ cause }` exactement (ou absent pour la panne et le fichier) ; une trace `failed` de clés `cause`, `recordingId`, `ref`, `summary` ; `cause` = « accord d'enregistrement retiré », « … refusé », « … retiré pendant l'envoi », « … refusé pendant l'envoi », « échec de l'envoi ou du moteur » (panne, fichier : M2R6-M-3), « audio supprimé (conservation) » ; résumé inchangé. 0 envoi, 7 accords non consommés, aucune transcription |
| E42b | Pannes du moteur : 500, JSON invalide, clé refusée renvoyée tronquée par le serveur | `cause` = « échec de l'envoi ou du moteur » ; clé absente de toute la trace ; erreur rendue `details: { kind }` (`server`, `invalid_response`, `auth`). Envoi normal ensuite : transcription v1, aucune trace `failed` de plus |
| E42c | Mode équipe : jeton présenté par un autre compte | `cause` = « accord d'envoi non valable » ; ni identifiant ni nom de compte ; `details` identique ; 0 envoi |
| E42d | Refus AVANT le jeton (accord retiré) : transcription et extraction | `details` = `{ cause: 'accord d'enregistrement retiré' }` exactement ; aucune trace `failed` ; aucun accord d'envoi émis ; aucune requête d'assistant |
| E42e | Même vocabulaire : suppression pendant la transcription (`discarded`) et avant la remise (`failed`) | Les deux traces : `cause` = « audio supprimé (conservation) » |
| (toutes) | Propreté de `cause` (fonction `checkCauseClean`) | Chaque cause observée appartient à la liste fermée des 9 valeurs ; ≤ 60 caractères ; sans nom (Relecteur, Lou, Rémi), réunion, projet, fichier, date, heure, clé, jeton, empreinte du jeton, texte transcrit, adresse |
| E43a | Contrat `recordings.ts` à `2547e48` et à la tête | Code exécutable identique (esbuild, commentaires retirés) ; 20 lignes changées, toutes de commentaire ; seul `recordings.ts` change sous `src/core/contracts` |
| E43b | « valable 15 minutes » (commentaire de `recordings.transcribe`) | Remise à +15 min 00 s : acceptée (envoi) ; à +15 min 01 s : refus, `details: { cause: 'accord d'envoi non valable' }` |
| E43c | « Chaque refus porte sa cause en donnée » (commentaire de `recordings.redeemSendConsent`) | Faux pour le fichier introuvable : `NOT_FOUND`, sans `details` (M2R6-M-3) ; jeton non consommé |
| E44a | R-31, espace neuf : rien par défaut | Aucune notice ; conservation audio et transcription `days: null` ; application refusée pour les deux (« Aucune règle… ») ; import refusé sans accord (rien copié) ; accord refusé sans notice, puis sans « participants informés » ; après accord et import : un seul accord (`recording`), 0 envoi, 0 requête `/audio/transcriptions` |
| E44b | R-31 : accords séparés, conservations séparées | Un accord d'envoi distinct par envoi (2 envois : 2 accords `external_send`, chacun consommé ; l'accord `recording` jamais consommé) ; conservation de l'audio appliquée : transcription intacte ; règle de transcription absente : application refusée ; réglée à 30 jours : rien supprimé à 9 jours, supprimée à 45 jours |
| E45a | Bilan, « fichier vérifié (dossier, taille, SHA-256) » (fiche `:820-821`) ; ajouté après la campagne de mutations | Audio modifié après l'import : `CONFLICT` « L'audio a changé depuis son import : rien n'a été envoyé. » ; lien vers un fichier hors du dossier : `VALIDATION` « Audio hors du dossier des enregistrements de l'espace : refusé. » ; fichier agrandi à 100 Mo + 1 octet : `VALIDATION` « … taille maximale d'envoi (100 Mo) … ». 0 envoi, 0 requête. Observé : l'accord d'envoi est consommé dans les trois cas (contrôles faits après la remise) et la trace `failed` porte la cause générique (M2R6-M-3) |

## Mutations

- **Outils** : script `revue-m2r6-M-mutations.py`, sortie `revue-m2r6-M-mutations.out`. Copie `b7be10e` détachée
  (`rv-m-m2r6-mut`). Chaque fichier est restauré après sa mutation ; `git status` final : seul le fichier d'essais ajouté.
- **Tests rejoués à chaque mutation** : les tests de M (6 fichiers, **107 tests**) — `tests/integration/recordings.test.ts`
  (36), `tests/unit/recordings.test.ts` (11), `tests/integration/providers.test.ts`,
  `tests/integration/providers-simulated.test.ts`, `tests/unit/providers.test.ts`,
  `tests/integration/providers-loopback.test.ts` — et les 80 essais de la revue, comptés à part.
- **Témoin sans mutation** : **187 réussis** (107 + 80).

| Mutation | Ce qui est changé (`recordings/service.ts`) | Tests de M en échec | Essais de la revue en échec | Détectée |
|---|---|---|---|---|
| **QD** | Heure de la remise au lieu de la date inscrite de la suppression (`:654`) | **1** : M2R4-M-1 (`:687`) | 8 (E40a, b, d, e, f, g ; E42a, E42e) | **oui, par M** (M2R5-M-1 levé) |
| **QF** | Audio contrôlé après l'accord d'enregistrement (ordre) | **1** : M2R5-M-2 « retrait et suppression » (`:710`) | 2 (E40d, E42a) | **oui, par M** (M2R5-M-2 levé) |
| **QG** | Audio contrôlé avant le jeton | **1** : M2R5-M-2 « autre compte et suppression » (`:733`) | 2 (E40e, E40g) | **oui, par M** (M2R5-M-2 levé) |
| RA | Cause de la trace `failed` toujours générique (détails ignorés, `:597`) | 2 (M2R4-M-1, M2R5-M-2 retrait) | 3 (E42a, c, e) | oui, par M |
| RB | Trace `failed` sans champ `cause` (`:598`) | 3 (panne du moteur `:260`, M2R4-M-1, M2R5-M-2 retrait) | 4 (E42a, b, c, e) | oui, par M |
| RC | Refus d'accord d'enregistrement sans `details` (`:326`) | **0** | 2 (E42a, E42d) | oui, par la revue seulement (M2R6-M-5) |
| RD | Retrait ou refus depuis l'émission sans `details` (`:658`) | **0** | 1 (E42a) | oui, par la revue seulement (M2R6-M-5) |
| RE | Refus commun du jeton sans `details` (`:641-644`) | 1 (M2R5-M-2 autre compte) | 2 (E42c, E43b) | oui, par M |
| RF | Audio supprimé à la remise sans `details` (`:654`) | 3 (M2R4-M-1, M2R5-M-2 × 2) | 2 (E42a, E42e) | oui, par M |
| RG | Libellé de la cause générique changé | 1 (panne du moteur) | 2 (E42a, E42b) | oui, par M |
| RH | Cause = texte de l'erreur (noms, dates, message du fournisseur dans `cause`) | 3 (panne du moteur, M2R4-M-1, M2R5-M-2 retrait) | 4 (E42a, b, c, e) | oui, par M |
| RI | Cause d'accord = message (nom et date dans `cause`) | **0** | 2 (E42a, E42d) | oui, par la revue seulement (M2R6-M-5) |
| RJ | Audio supprimé à la remise tracé « accord d'envoi non valable » | 3 | 2 (E42a, E42e) | oui, par M |
| RK | Résumé de la trace `failed` sans le texte de l'erreur | 1 (M2R4-M-1) | 6 (E40a, b, c, d, f ; E42a) | oui, par M |
| RL | Durée du jeton 16 minutes (commentaire : 15) | 1 (E2 de M) | 2 (E2, E43b) | oui, par M |
| RN | Cause « … pendant l'envoi » remplacée par « … retiré » à la remise | **0** | 1 (E42a) | oui, par la revue seulement (M2R6-M-5) |
| RO | Jeton consommé avant les contrôles de la remise (non-régression R-31) | 2 (E10, M2R4-M-1) | 11 (E10, E27i, E34b, E40a, c, d, e, f, g, E42a, E43c) | oui, par M |
| RP | Retrait depuis l'émission non contrôlé à la remise (non-régression R-31) | 1 (M2R1-M-6 fermé) | 4 (E11, E27i, E40d, E42a) | oui, par M |

Bilan :
- **18 mutations sur 18 détectées** ; **14 par un test de M**.
- QD, QF et QG, détectées par la revue seulement en M2R5, le sont maintenant par M : **M2R5-M-1 et M2R5-M-2 levés**.
- Champ `cause` (RA à RN, 13 mutations) : 9 détectées par M ; les 4 autres (causes d'accord) par la revue (M2R6-M-5).
- Non-régression R-31 à la remise (RO, RP) : détectées par M.

## Chevauchements

- **Contrôle automatique `--chantier M`** (copie de la fusion `a5ba245` + `b7be10e`) : code 0 ; bloquants nouveaux 0,
  connus 0, à examiner 0, informations 0 ; **« aucun chevauchement trouvé »**. Notes : K `d79a0fc` (2 commits non
  intégrés, base `1d555e6`), L `1379374` (29, base `a5ba245`), M `b7be10e` (2, base `2547e48`), N `662378d` (2, base
  `a821afa`) ; autres branches : 0.
- **`--statique`** (même copie) : code 0 ; 0 bloquant, 0 à examiner ; 5 informations, toutes étrangères à M
  (`FICHIER_PARTAGE` CH-08 et CH-33 : A, E, F, COORD). Même verdict dans `npm run verify` des deux fusions.
- **Fichiers modifiés par M** (`git diff 2547e48 b7be10e`, 4 fichiers) : `src/backend/modules/recordings/service.ts`,
  `src/core/contracts/api/recordings.ts`, `tests/integration/recordings.test.ts`, `docs/chantiers/M-fournisseurs.md`.
  Tous attribués à M (fiche, « Fichiers attribués », `:126-140` ; registre `UC30.enregistrement`,
  `UC31.transcription`). **Aucun fichier d'un autre responsable modifié** ; `src/main/main.ts` non touché.
- **Intersections** : aucun fichier commun avec `2547e48..a5ba245` (documentation de la coordination et de L), ni avec
  K `d79a0fc`, L `1379374`, N `662378d`. `git merge-tree --write-tree` de `b7be10e` avec `a5ba245`, K, L, N : code 0
  pour tous.
- **Contrat partagé** : seul `src/core/contracts/api/recordings.ts` (contrat du module de M, responsable M) ; commentaires
  seulement (E43a). `package.json` et `package-lock.json` inchangés.
- **Migrations** : aucun fichier de migration dans `git diff 2547e48 b7be10e`. `tests/unit/migrations-frozen.test.ts` :
  25 tests réussis ; 23 empreintes, **identiques aux 23 de la revue M2R5** ; aucune nouvelle ;
  `recordings.0001_init` = `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5`, inchangée.
- **Seconde implémentation** : aucune (la cause réutilise les `SendStop` existants du module).

## Vérifications exécutées

| Commande | Résultat |
|---|---|
| `git fetch origin` (début, pendant, fin) ; têtes | M `cc6252a`, puis **`b7be10e`** (fiche seule), inchangée au dernier `git fetch` (20:10:56Z) ; assemblage `2547e48`, puis `a5ba245`, puis **`108b637`** (relance 5 de K) ; K `d79a0fc` (intégrée dans `108b637`) ; L `1379374`, puis `ee73e78` ; N `662378d` |
| `git merge-base 2547e48 b7be10e` ; `git diff cc6252a b7be10e --stat` | `2547e48` ; 1 fichier : `docs/chantiers/M-fournisseurs.md` (+72) |
| Fusion à blanc `2547e48` + `cc6252a` (avance rapide, copie `rv-m-m2r6-fusion`), **`npm run verify`** (journal `revue-m2r6-M-verify-fusion-2547e48-cc6252a.log`) | **code 0** en 542 s ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; vitest : 111 fichiers réussis, 1 ignoré (112) ; **1 204 tests réussis, 4 ignorés (1 208)** ; e2e : **61 réussis, 1 ignoré** (6,1 min). Mêmes nombres que le bilan de M (fiche `:833-835`) |
| **Fusion à blanc de référence `a5ba245` + `b7be10e`** (`git merge --no-edit`, commit local `92817b8`, non poussé, copie `rv-m-m2r6-fusion2`), **`npm run verify`** (journal **`revue-m2r6-M-verify-fusion.log`**) | **code 0** en 674 s ; typage vert ; frontières « conformes » ; chevauchements « aucun chevauchement trouvé » ; vitest : **111 fichiers réussis, 1 ignoré (112) ; 1 204 tests réussis, 4 ignorés (1 208)** (241 s) ; e2e : **61 réussis, 1 ignoré** (`extensions-host.spec.ts:241`, utilisateur non root), dont `recordings.spec.ts:34` et `providers.spec.ts:26` (6,6 min). Aucun échec ; rien à rejouer pour délai dépassé |
| Assemblage `108b637` (arrivé après la fusion de référence ; delta `a5ba245..108b637` : K, `src/core/access/*`, `src/backend/sync-server/*`, tests de K, documentation ; aucun fichier de M) : `git merge-tree --write-tree 108b637 b7be10e` | code 0, arbre `1e08e87…` ; aucun fichier commun |
| Fusion `108b637` + `b7be10e` (commit local `bde892d`, non poussé, copie `rv-m-m2r6-fusion3`) : `check-overlaps --chantier M` et `--statique` | code 0 et 0 ; « aucun chevauchement trouvé » ; `--statique` : 5 informations étrangères à M |
| Même fusion : essais de la revue, `recordings.test.ts`, `tests/unit/recordings.test.ts` (M), `access-recordings.test.ts`, `access-precisions-m.test.ts`, `tests/unit/access.test.ts` (K), `migrations-frozen.test.ts` (journal `revue-m2r6-M-essais-fusion-108b637.log`) | **177 réussis, 1 ignoré** (écriture des empreintes, sans variable d'environnement) ; code 0. `npm run verify` non relancé sur `108b637` (demande de la coordination : `merge-tree` et chevauchements suffisent) |
| `node scripts/controle/check-overlaps.mjs --chantier M` et `--statique` (fusion `a5ba245` + M) | code 0 et 0 ; « aucun chevauchement trouvé » |
| `git merge-tree --write-tree` de `b7be10e` avec `a5ba245`, K `d79a0fc`, L `1379374` puis `ee73e78`, N `662378d` | code 0 pour tous ; aucun fichier commun |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` (tête) | 1 fichier, **25 tests réussis** ; 23 empreintes identiques à la revue M2R5 ; `recordings.0001_init` inchangée |
| `npm run licenses` (tête) | code 0 ; `package.json` et `package-lock.json` identiques à `2547e48` |
| Essais de la revue (`--reporter=verbose`), tête `b7be10e` (journal `revue-m2r6-M-essais.log`) | **81 réussis** (70 rejoués + 11 nouveaux), 120 s. Deux passages antérieurs en échec sur 3 puis 1 essais nouveaux, par erreur de la revue (voir « Essais ») ; aucun essai rejoué n'a échoué |
| Mutations (18) et témoin | Témoin 187 réussis ; 18 détectées sur 18 (14 par un test de M) |
| Nettoyage e2e (`find /tmp -maxdepth 1 … -mmin +20 -exec rm -rf {} +`) | Fait après chaque passage e2e et en fin de revue |

Journaux (`scratchpad/gen/`) :
- vérifications : `revue-m2r6-M-verify-fusion.log` (référence), `revue-m2r6-M-verify-fusion-2547e48-cc6252a.log`,
  `revue-m2r6-M-essais-fusion-108b637.log`, `revue-m2r6-M-licenses.log` ;
- chevauchements : `revue-m2r6-M-overlaps.log`, `revue-m2r6-M-overlaps-statique.log`, `revue-m2r6-M-overlaps-108b637.log`,
  `revue-m2r6-M-overlaps-statique-108b637.log` ;
- migrations : `revue-m2r6-M-frozen.log`, `revue-m2r6-M-fp.json` ;
- essais : `essais-2026-09-28-mission2r6-M.test.ts.txt`, `revue-m2r6-M-essais-nouveaux.ts.part`, `revue-m2r6-M-essais.log` ;
- mutations : `revue-m2r6-M-mutations.py`, `revue-m2r6-M-mutations.out`.

## Non vérifié

- **Réel** : service de transcription réel, coffre réel (`safeStorage`), Windows. L'envoi et l'extraction depuis l'écran
  ne sont couverts par aucun parcours ni test d'interface (M2R6-M-1).
- **Fenêtres forcées** : les essais E40 et E42 placent le retrait, la suppression ou le changement de compte par un
  crochet sur l'appel imbriqué `providers.transcribe`. Dans l'application, cette fenêtre ne s'ouvre que si un autre
  appel s'intercale ; ce n'a pas été observé.
- **Mutations antérieures** (PA à PQ, QA à QQ hors QD, QF, QG ; NA à MJ) : non rejouées une à une. Le code qu'elles
  visaient n'a pas changé hors des lignes mutées ici ; les 70 essais et les 107 tests de M qui les détectaient
  réussissent.
- **Affirmations du bilan non rejouées ici** : « un audio peut entrer hors de ce module (pièce jointe, document) sans
  accord » (limite écrite, non essayée) ; limites de la mission 1 (secrets WebDAV M2-M-9, listes de modèles m6).
- **Durées** : machine partagée avec d'autres revues (charge de 13 à 15 sur 4 processeurs). Valeurs indicatives.

## Demandes au coordinateur

1. **Intégration** : possible (tête `b7be10e`, base `2547e48` ; fusion propre avec `a5ba245` et `108b637`). Textes prêts
   à publier :
   - **Registre** (`REGISTRE_RESPONSABILITES.md`, lignes `UC30.enregistrement` et `UC31.transcription`), à ajouter en
     fin de preuve : « relance 6 intégrée `<commit de fusion>` (revue `revues/2026-09-28-moment-C-mission2r6-M.md`) :
     M2R5-M-1, M2R5-M-2, M2R5-M-4, M2R5-M-5 faits ; réserves écrites M2R6-M-1 à M2R6-M-3 (bilan et commentaire, sans
     effet sur le code) ; mission 2 proposée à la clôture ».
   - **Contrats** (`docs/CONTRACTS.md`, journal) : « 2026-09-28 | Module `recordings` (M) | Intégration de la relance 6
     de la mission 2 de M (tête `b7be10e`) : trace `failed` de la transcription avec un champ `cause` (cause du refus à
     la remise, sinon « échec de l'envoi ou du moteur ») ; les refus de `recordings.redeemSendConsent` et les refus
     d'accord d'enregistrement portent `details.cause` (sauf « fichier audio introuvable », M2R6-M-3) ; commentaires de
     `recordings.transcribe`, `recordings.redeemSendConsent`, `recordings.sendAllowed` complétés | forme des méthodes
     inchangée (vérifiée : code identique sans commentaires) ; aucune migration ».
   - **Statut** (`STATUS.md`, UC-30 et UC-31) : « relance 6 de M intégrée : cause en donnée dans la trace `failed`,
     ordre des contrôles et date de la suppression testés par M (revue M2R6 : 80 essais, 18 mutations détectées dont 14
     par M) ; mission 2 proposée à la clôture ; statut inchangé (UC-30 : vérifié (Linux), audio importé sans capture ;
     UC-31 : intégré (Linux), moteur externe testé sur serveur simulé) ».
   - Aucune migration à figer en plus (`recordings.0001_init` inchangée).
2. **Réserves écrites** (documentation ; à corriger dans la fiche par M si une session reste, sinon à consigner par la
   coordination dans la clôture) :
   - M2R6-M-1 : écran d'envoi et d'extraction « fait, non vérifié à l'écran » ; contrôles du fichier remis « vérifiés
     par la revue (E45a), sans test de M » ;
   - M2R6-M-2 : retirer le point ouvert « précisions d'accès chez K » (fait, `8c384fe`) ; ajouter au hors lot
     « affichage des propositions d'IA dans l'écran de la réunion » ; ajouter les limites « transcription facultative
     (R-19) » et « audio entré comme pièce jointe ou document : hors accord et hors conservation » ;
   - M2R6-M-3 : commentaire de `recordings.redeemSendConsent` (« chaque refus porte sa cause ») à corriger, ou cause
     « fichier audio introuvable » ajoutée (mission suivante).
3. **Avis de clôture** : **oui, la mission 2 de M peut être proposée à la clôture**, avec les réserves écrites
   ci-dessus. Motifs vérifiés : toutes les réserves des revues M2R2 à M2R5 sont levées ; R-31 sans régression (accords
   séparés, conservations séparées, rien enregistré ni envoyé par défaut : E44a, E44b, RO, RP) ; `npm run verify` vert
   sur la fusion ; aucun chevauchement ; aucune migration nouvelle. **Reste hors lot** (à reprendre par une mission
   ultérieure ou un pré-câblage de la coordination) :
   - capture du micro ; panneau de l'écran de réunion ; affichage des propositions d'IA dans l'écran de la réunion ;
   - moteur de transcription local réel (revue de licence, taille, qualité en français ; mission 3) ;
   - application automatique de la conservation (R-31 : seulement si le responsable l'active) ;
   - passerelle pour un audio entré comme pièce jointe ou document (hors accord et hors conservation : décision de la
     coordination) ;
   - non vérifié : Windows, coffre réel (`safeStorage`), service de transcription réel, envoi et extraction depuis
     l'écran (aucun parcours e2e possible sans coffre) ;
   - points d'information à reprendre : M2R2-M-5 (`providers.run` direct sans garde), M2R4-M-3, M2R4-M-4, M2R4-M-6
     (à K), M2R4-M-7, M2R5-M-3, M2R6-M-3 à M2R6-M-5 ; ordre des décisions d'accord en mode équipe synchronisé (modèle
     de K).
4. **Hypothèse (non vérifiée)** : le « premier compte d'équipe = identifiant du profil » (M2R4-M-6) reste l'affaire de K ;
   rien dans cette relance ne le change.
