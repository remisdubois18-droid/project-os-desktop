# Revue indépendante — chantier M, relance 2 de la mission 2

- **Moment** : C ciblé (avant intégration), procédure `docs/chantiers/controle/PROCEDURE.md`. Revue en lecture seule :
  rien de modifié, commité ni poussé dans le dépôt principal ni sur une branche distante. Copies de travail
  temporaires détachées (`scratchpad/revue-m-m2r2*`), supprimées à la fin. Aucun modèle d'IA ni service externe.
- **Branche relue** : `origin/claude/chantier-m-fournisseurs`, **tête revue `a8c0f8d`** (inchangée entre le premier
  et le dernier `git fetch`). Tête revue précédemment : `1072359`. Travail de la relance : fusion `9935330`
  (assemblage `a352103`), puis `fa5fa26` (code et tests) et `a8c0f8d` (fiche). Code propre à M :
  `git diff 9935330 a8c0f8d` = 9 fichiers, +249/−27.
- **Assemblage** : `a352103` au début de la revue ; passé à **`1d9d72a`** pendant la revue (intégration de K :
  `367ac74`, `1d9d72a`). Contrôle des chevauchements et fusion à blanc complète refaits sur `1d9d72a`.
- **Référentiel** : revue précédente `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r1-M.md` (M2R1-M-1 à
  M2R1-M-7, essais E1 à E16) ; demande LIV-20260928-1320-M (`docs/coordination/LIVRAISONS.md:654-662` de `1d9d72a`) ;
  suite de R-31 (`docs/coordination/REGISTRE_DECISIONS.md:401-404`) ; demande M-5 de la fiche
  (`docs/chantiers/M-fournisseurs.md:225-249` de `a8c0f8d`).

## Verdict

**Intégrable avec réserves écrites.**

Les cinq corrections demandées sont faites et prouvées, par lecture du code et par exécution :
- l'accord est relu avant chaque partie d'une extraction, et l'envoi s'arrête dès le retrait (M2R1-M-1) ;
- un résultat reçu après le retrait n'est pas conservé, et la trace le dit (M2R1-M-2), y compris pour un retrait
  pendant la dernière partie et entre la réception et la conservation ;
- les contrôles de la remise du jeton et de `transcribe` ont leurs tests (M2R1-M-3) ;
- la frontière multipart se calcule en un seul parcours (M2R1-M-4) ;
- les décisions se lisent dans l'ordre d'enregistrement (M2R1-M-5).

Les dix mutations font toutes échouer au moins un test de M. E1 à E16 sont conformes. `recordings.0001_init` est
inchangée. Aucun chevauchement. `npm run verify` passe sur M, sur la fusion avec `a352103` et sur la fusion avec
`1d9d72a` (K intégré). Le test de K sur les précisions de M réussit.

**Réserves (non bloquantes)** :
1. **M2R2-M-1 (à décider, coordination)** : M a ajouté `recordings.sendAllowed`, absente des décisions de la
   coordination. En mode équipe, sans précision pour cette méthode, l'extraction est refusée (rien n'est envoyé).
   Il faut la valider et la transmettre à K avec les autres.
2. **M2R2-M-2 (à décider)** : un retrait suivi d'un nouvel accord pendant un envoi laisse conserver le résultat.
3. **M2R2-M-3 (mineur)** : une transcription supprimée par la conservation pendant une extraction continue de partir,
   et les propositions sont créées.
4. **M2R2-M-4 (mineur, latent)** : si la dernière relecture échoue par une erreur, l'envoi déjà fait n'est pas tracé.

Informations : M2R2-M-5 à M2R2-M-9.

## Points demandés

| N° | Point | Résultat | Preuve |
|---|---|---|---|
| 1 | M2R1-M-1 : accord relu avant chaque partie, arrêt dès le retrait | **Conforme** | `providers/service.ts:678-689` (garde avant chaque partie, `break`) ; E14 de M (`recordings.test.ts:436`) ; E14, E17, E18 de la revue ; mutations MA, MG, MH |
| 2 | M2R1-M-2 : résultat reçu après le retrait non conservé, trace | **Conforme** (voir M2R2-M-2, M2R2-M-4) | `recordings/service.ts:559-564`, `providers/service.ts:736-738` ; E13 et E13 bis de M ; E13r, E17, E19, E19 bis de la revue ; mutations MB, MC |
| 3 | M2R1-M-3 : tests du contrôle à la remise et de `transcribe` seul | **Conforme** | E10 de M (`recordings.test.ts:350`), E3 complété (`:334-335`) ; mutations MD et ME détectées par les tests de M |
| 4 | M2R1-M-4 : frontière en un parcours, durée bornée, RFC 2046 | **Conforme** (voir M2R2-M-7) | `transcription.ts:40-60` ; test de M (`tests/unit/recordings.test.ts:130`) ; E16, E23 ; mutations MI, MJ |
| 5 | M2R1-M-5 : ordre d'enregistrement (`rowid`) | **Conforme** (voir M2R2-M-6) | `recordings/service.ts:293-294`, `:392` ; E15 de M (`:385`) ; E15 et E22 de la revue ; mutation MF |
| 6 | M-5 selon les décisions de la coordination | **Conforme, avec un ajout** (M2R2-M-1) | fiche `:234-246` ; 16 méthodes du contrat, toutes citées, aucune en trop ; phrase « 21 méthodes » retirée |
| 7 | `recordings.0001_init` non modifiée | **Conforme** | empreinte `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5` ; 21 empreintes identiques à la revue précédente ; aucune autre migration nouvelle ou modifiée |
| 8 | E1 à E16 rejoués | **Conformes** | 27 essais réussis ; E13 d'origine : course du déclencheur (M2R2-M-8) |
| 9 | Nouveaux défauts | 4 réserves, 5 informations | M2R2-M-1 à M2R2-M-9 |

Détail des points 1 et 2 (lecture du code) :
- **Garde** : `providers.run` reçoit `recordingGuard: { transcriptId }` de `recordings.extractActions`
  (`recordings/service.ts:653`). Il appelle `recordings.sendAllowed` par le dispatcher avant chaque partie
  (`providers/service.ts:684-689`), puis une dernière fois après la dernière réponse (`:737`). Le module `providers` ne
  lit aucune table de `recordings`.
- **Arrêt** : dès qu'une relecture refuse, la boucle s'arrête (`break`) et l'échec est tracé :
  « Envoi arrêté avant la partie N sur M (… reçu après le retrait : non conservé) : aucune proposition créée ».
- **Rien ne reste** : aucune proposition, aucune extraction. L'envoi est tracé sans contenu (message, taille,
  empreinte, consommation). `providers.transcribe` ne conserve rien.
- **Aucune attente entre la dernière relecture et l'écriture** : ni entre `:737` et la transaction des propositions
  (`:744`), ni entre `recordings/service.ts:560` et l'insertion de la transcription (`:565-566`). Un retrait venu de
  l'interface (autre appel) ne peut donc pas s'intercaler.
- **Traces** :
  - transcription : `recording_transcript/discarded`, « Transcription de « comite.wav » reçue après le retrait de
    l'accord d'enregistrement : non conservée » ;
  - extraction : l'envoi est tracé en échec, « … Réponse reçue après le retrait : non conservée, aucune proposition
    créée », ou « … (1 partie(s) déjà envoyée(s) ; reçu après le retrait : non conservé) ». L'écran affiche
    « Aucune proposition créée : … » (`RecordingsPage.tsx:234`).

## Constats

### M2R2-M-1 — À décider (coordination) : `recordings.sendAllowed`, ajoutée par M, manque aux décisions ; K doit la préciser

- **Où** :
  - contrat : `src/core/contracts/api/recordings.ts:121` et `:279` ;
  - module : `src/backend/modules/recordings/index.ts:39` ; service : `service.ts:327-330` ;
  - appel imbriqué : `src/backend/modules/providers/service.ts:680` ;
  - fiche : M-5, `docs/chantiers/M-fournisseurs.md:239-242` (« lecture », portée projet, « ajoutée à la relance 2 »).
- **Constat** : la M-5 de la fiche reprend mot pour mot les décisions de la coordination et y ajoute `sendAllowed`.
  Comparée au contrat (16 méthodes `recordings.*`), la liste est complète : aucune méthode oubliée, aucune en trop.
  La phrase « K compte alors 21 méthodes » est retirée ; elle ne subsiste que dans le compte rendu (`:667`), qui
  signale son retrait.
- **Preuve (essai E25, fusion assemblage + M + K, mode équipe)** :
  - compte « Lou » avec les capacités `recordings.previewExtraction` et `recordings.extractActions` (par leur nom),
    et les natures lecture et écriture sur l'espace ;
  - sans `recordings.sendAllowed` : `{"outcome":"failed","error":"Opération refusée : le compte « Lou » n'a pas la
    permission « recordings.sendAllowed » … sur l'espace …","proposals":0,"sent":0}` ;
  - avec : `{"outcome":"proposed","proposals":2,"sent":1}`.
  
  Le contrôle d'accès de K s'applique aussi aux appels imbriqués (`guardApi`, `src/backend/modules/access/index.ts:55`
  dans `1d9d72a`).
- **Portée** : le refus est sûr (rien n'est envoyé). Mais si K reçoit la liste de la coordination sans `sendAllowed`,
  l'extraction reste impossible pour tout compte qui n'a pas les méthodes « sans précision ». Par ailleurs, la
  livraison LIV-20260928-1320-M parle de « 13 méthodes `recordings.*` » ; la liste des décisions en compte 14
  (3 + 2 + 1 + 4 + 4).
- **Action proposée** :
  - la coordination valide le classement proposé par M (« lecture », portée projet, cible par `transcriptId`), ou
    choisit « toujours permise » (appel imbriqué qui ne rend qu'un booléen et un motif) ;
  - elle transmet ensuite la liste à K avec `sendAllowed`, et corrige le compte (14 méthodes, plus 2 « toujours
    permises »).

### M2R2-M-2 — À décider : retrait puis nouvel accord pendant un envoi, le résultat est conservé (démontré)

- **Où** : `recordings/service.ts:560` (transcription) et `:327-330` (`sendAllowed`). Ces contrôles demandent
  seulement si un accord est « en vigueur maintenant ». L'import, lui, exige le **même** accord du début à la fin
  (`:456`, M2-M-2).
- **Preuve (essai E26)** :
  - transcription : pendant l'envoi, retrait à 09:01, puis nouvel accord à 09:02. Résultat : `{"ok":true,"stored":1}` ;
  - extraction en 3 parties : pendant la partie 1, retrait à 09:05, puis nouvel accord à 09:06. Résultat :
    `{"sent":3,"outcome":"proposed","proposals":2}`.
- **Portée** : la décision dit « une transcription ou des propositions reçues après le retrait ne sont pas
  conservées ». Ici, le résultat est reçu après un retrait, mais sous un nouvel accord en vigueur. La décision ne
  tranche pas ce cas. Les parties 2 et 3 partent sous le nouvel accord, ce que M2-M-5 permet. Même famille que
  M2R1-M-6 : un jeton émis avant un retrait reste valable après un nouvel accord (E11, toujours `true`).
- **Action proposée** (décision de la coordination) :
  - soit accepter (le nouvel accord couvre le résultat) et écrire la limite ;
  - soit exiger le même accord du début à la fin, comme pour l'import : la garde porte l'identifiant de l'accord de
    départ (`recordingGuard: { transcriptId, consentId }`), et la remise du jeton le compare aussi, ce qui fermerait
    M2R1-M-6.

### M2R2-M-3 — Mineur : transcription supprimée par la conservation pendant une extraction, les parties restantes partent (démontré)

- **Où** : `sendAllowed` (`recordings/service.ts:327-330`) ne contrôle que l'accord, pas `deleted_at`. Avant l'envoi,
  `extractionInput` refuse pourtant une transcription supprimée (`:623`).
- **Preuve (essai E21)** : extraction en 3 parties ; la conservation est appliquée pendant la partie 1. Résultat :
  `{"sentWhenDeleted":1,"sentTotal":3,"outcome":"proposed","proposals":2,"excerpts":["… « Compte rendu :\n\nPhrase
  numéro 0 du comit »"],"transcriptDeletedAt":"2026-10-05T09:00:00.000Z","textLength":0,"extractions":1,
  "sendAllowedAfterDeletion":{"allowed":true,"reason":null}}`.
- **Portée** : cas rare. Il faut que le responsable applique la conservation pendant une extraction.
  Conséquences :
  - deux parties d'un texte supprimé partent après sa suppression ;
  - de nouvelles propositions gardent des extraits du texte supprimé ;
  - une extraction est enregistrée sur une transcription supprimée.
  
  La décision de la coordination vise le retrait, pas la conservation, mais l'esprit est le même.
- **Action proposée** : `sendAllowed` refuse aussi une transcription supprimée, avec un message du type
  « Transcription supprimée (conservation) pendant l'envoi : … ». Ajouter un test.

### M2R2-M-4 — Mineur (latent) : la dernière relecture est hors du `try`, son échec laisse un envoi sans trace (démontré par simulation)

- **Où** : `providers/service.ts:737` (`const late = await guard();`), après le bloc `try` des parties (`:684-697`).
  Dans la boucle, une erreur de la garde est rattrapée et tracée ; après la dernière partie, elle ne l'est pas.
- **Preuve (essai E24)** : la revue fait échouer l'appel imbriqué `recordings.sendAllowed` (`FORBIDDEN` simulé).
  - avant une partie : `{"sent":0,"outcome":"failed","runsRecorded":1}` ;
  - après la dernière partie : `{"sent":1,"result":{"ok":false,"code":"FORBIDDEN"},"runsRecorded":0}`. Le texte est
    parti, mais aucun envoi n'est inscrit dans `providers.runs`, ni dans le journal.
- **Portée** : aujourd'hui, aucun chemin connu ne fait échouer cet appel à ce moment. Avec K intégré, le contrôle
  d'accès s'applique aux appels imbriqués (E25) : un droit retiré pendant l'envoi, par exemple par synchronisation,
  suffirait.
- **Action proposée** : traiter cette relecture comme celles de la boucle (`try`/`catch`, puis `fail(…)`). Ajouter un
  test.

### M2R2-M-5 — Information : la garde est fournie par l'appelant ; un appel direct de `providers.run` n'est pas contrôlé (démontré)

- **Où** : `src/core/contracts/api/providers.ts:121` (`recordingGuard` facultatif) ; `providers/service.ts:679`.
- **Preuve (essai E20)** : l'accord est retiré ; le texte est lu par `recordings.transcript`, puis `providers.preview`
  et `providers.run` sont appelés sans garde. Résultat :
  `{"sentWithoutGuard":1,"outcomeWithoutGuard":"proposed","proposals":2}`. Avec la garde : refus, rien envoyé.
- **Portée** : pas une régression, c'était déjà le cas avant la relance. C'est l'équivalent d'un copier-coller du
  texte dans l'assistant général. Les chemins de M (`transcribe`, `extractActions`) sont protégés.
- **Proposition** : écrire la limite (`RECORDING_NOTES` ou fiche), ou l'accepter explicitement.

### M2R2-M-6 — Information : ordre par `rowid`, stable après sauvegarde, restauration et `VACUUM` ; deux risques futurs

- **Où** : `recordings/service.ts:293-294`. La table `recording_consents` a `id TEXT PRIMARY KEY`, sans
  `INTEGER PRIMARY KEY` : son `rowid` est implicite, et la clé crée un index automatique.
- **Preuve** :
  - **E22** : décisions datées dans le désordre (accordé 09:00, retiré 08:58, refusé 08:59, accordé 08:57,
    retiré 08:56), puis `backup.create` (`VACUUM INTO`), `backup.restore` et réouverture. Même ordre ;
    `recordingConsent: null` ; import refusé. Puis `VACUUM` sur la base restaurée : `rowid` identiques.
  - **`revue-m2r2-M-vacuum.cjs`** (Node 22.22.2 / SQLite 3.51.2, et Electron 44.4.5 / SQLite 3.53.4) :
    - table à clé texte (avec index) : `rowid` gardés par `VACUUM` et par `VACUUM INTO` ;
    - table témoin sans aucun index : `VACUUM` renumérote (1, 3, 4, 6, 7, 8 → 1 à 6) mais garde l'ordre ;
      `VACUUM INTO` garde les `rowid`.
- **Risques** :
  - la documentation de SQLite ne garantit pas la stabilité du `rowid` sans `INTEGER PRIMARY KEY`. Elle tient en
    pratique grâce à l'index de la clé ;
  - une future migration qui reconstruit la table (`INSERT INTO nouvelle SELECT … FROM ancienne`, procédure usuelle
    de SQLite pour changer une colonne) donne de nouveaux `rowid`, dans l'ordre du `SELECT` ;
  - en mode équipe, les lignes reçues par synchronisation prendraient l'ordre d'arrivée. M l'écrit
    (`service.ts:290-291`, fiche `:664-666`).
- **Proposition** : écrire dans l'en-tête de `migrations.ts` que toute reconstruction de `recording_consents` doit
  recopier le `rowid`. Plus tard, une colonne de séquence explicite pourra venir par une **nouvelle** migration
  (0001 reste figée).

### M2R2-M-7 — Information : frontière multipart linéaire et conforme ; un test de M ne voit le retrait du « z » que par le format

- **Preuves** :
  - **E16 rejoué** : 0, 1 000, 2 000, 4 000 et 8 000 frontières candidates → 2, 6, 7, 4 et 4 ms (avant la
    correction : 2, 118, 304, 1 273 et 4 988 ms).
  - **E23** :
    - (a) audios pseudo-aléatoires de 0 octet à 1 Mo : frontière conforme à la grammaire du RFC 2046 et absente de
      l'audio ;
    - (b) 1 Mio de « - » avec `<base>x1z` à `<base>x5000z` et des leurres (`x05001z`, `x5002` sans « z »,
      10 chiffres, base imbriquée) : choisie `…x5002z`, absente, 65 ms, 33 caractères ;
    - (c) la frontière n'apparaît dans le corps qu'aux 5 délimiteurs (4 parties et la fin) ;
    - (d) 100 Mio portant 2 861 418 variantes : 3,8 s, `…x2861419z`, 37 caractères, absente ;
    - (e) 100 Mio de « - » (pire cas de la recherche) : 4,5 s.
- **Raisonnement** :
  - la base ne peut pas chevaucher une autre occurrence d'elle-même : elle finit par un chiffre hexadécimal et
    commence par « - » ;
  - le parcours repart de `i + 1` et trouve donc toutes les occurrences de la base ;
  - toute occurrence de `<base>x<n>z` contient la base, avec au plus 9 chiffres, et marque donc `n` ;
  - le `n` choisi n'est pas marqué : la variante choisie est absente de l'audio ;
  - longueur maximale : 13 + 8 + 7 + 1 + 9 + 1 = 39 ≤ 70 ; caractères : lettres, chiffres, « - ».
- **Mutation MJ** (variante sans « z ») : le test de M n'échoue que sur la chaîne attendue. Le vrai défaut (une
  variante qui est le début d'une autre, `<base>x1` dans `<base>x1z…`) n'est détecté que par l'essai E16 de la revue.
- **Propositions** :
  - ajouter au test de M un audio qui ne contient que `<base>x10z` : la frontière choisie doit être `<base>x1z`, et
    absente ;
  - noter que 100 Mio fabriqués coûtent environ 4,5 s dans le processus principal. Le coût est linéaire, du même
    ordre que la lecture et l'empreinte du fichier.

### M2R2-M-8 — Information : l'essai E13 de la revue précédente a un déclencheur en course

- **Constat** : E13 attend `server.uploads`, que le serveur simulé remplit juste avant de répondre (délai à
  `tests/helpers/simulated/assistant-server.ts:137`, ajout à `:172`). Sur une machine chargée, la réponse est traitée
  avant le retrait.
  - ordre observé : `recording_transcript/created`, puis `recording_consent/recording_withdrawn`. La transcription est
    donc reçue **avant** le retrait, et elle est légitimement conservée ;
  - seul (8 passages, `revue-m2r2-M-diag-e13.log`), le retrait arrive d'abord, et la transcription n'est pas
    conservée ;
  - la variante E13r (déclencheur à la réception de la requête, comme E13 de M) donne toujours « non conservée ».
- **Conclusion** : aucun défaut. E13 a été adapté pour vérifier l'invariant (« rien de conservé **après** le
  retrait ») quel que soit l'ordre.

### M2R2-M-9 — Information : fiche, livraison et journal

- **M2R1-M-7** (« vérification incomplète » dans la session de M) :
  - le contrôle écrit « aucune base commune » quand git ne trouve aucune base de fusion
    (`scripts/controle/check-overlaps.mjs:161-162`) ;
  - distances mesurées depuis `a8c0f8d` (chemin le plus court) : têtes de A à H, 92 à 105 commits ; CTRL, 90 ; I, 48 ;
    J, 57 ;
  - hypothèse compatible avec ces mesures, non prouvée (la session de M n'est pas accessible) : une copie
    à historique partiel, de 60 à 85 commits environ ;
  - depuis une copie complète (`a352103`, puis `1d9d72a`), le même contrôle rend « aucun chevauchement trouvé ».
- **Demande** : le texte de LIV-20260928-1320-M n'est pas recopié dans la fiche ; seule sa réception est notée
  (`:642-644`). Il figure dans `docs/coordination/LIVRAISONS.md:654-662` de `1d9d72a`.
- **Journal** : nouvelle action `discarded` (genre `recording_transcript`), à ajouter avec les libellés de M-5,
  point 3.
- **« •••• » dans les messages des essais** : c'est le masquage des fragments de clé (`transport.ts:113-131`). La clé
  de test contient « transcription ». C'est un artefact des tests, pas un défaut.
- **M2R1-M-6** (jeton émis avant un retrait, valable après un nouvel accord) : non corrigé, limite écrite dans la
  fiche (`:675-676`). Voir M2R2-M-2.

## Essais

Fichier : `revue-m2r2-M-essais.test.ts.txt` (27 essais, copié dans `tests/integration/zz-revue-m2r2.test.ts` d'une
copie de `a8c0f8d`) ; E25 : `revue-m2r2-M-essai-E25-equipe.test.ts.txt` (fusion avec K). Journaux :
`revue-m2r2-M-essais.log`, `revue-m2r2-M-essai-E25.log`, `revue-m2r2-M-diag-e13.log`, `revue-m2r2-M-vacuum.log`.

Adaptations de E1 à E16 : les signatures n'ont pas changé. E13, E14 et E15 étaient des constats (diagnostic
seulement) ; ils vérifient désormais le comportement décidé, avec le même scénario et les mêmes mesures. E13 vérifie
l'invariant quel que soit l'ordre (M2R2-M-8). E16 est intégré au fichier, avec des assertions : moins de 2 s, et
frontière absente.

| Essai | Objet | Résultat |
|---|---|---|
| E1, E2, E8 | Jeton rejoué, détourné, expiré ; `consent: false` | Refusés ; jeton valable accepté une fois |
| E3, E9, E12 | Retrait (ou refus) avant l'envoi, entre l'aperçu et l'envoi | Refusés, rien envoyé |
| E4 | Retrait pendant la copie d'un import | `CONFLICT`, rien enregistré, dossier vide |
| E5 | Transcription effacée | Phrase absente des fichiers de l'espace |
| E6, E7 | Nom long ; texte nommé `.mp3` | Extension gardée ; refusé |
| E10 | Jeton émis, puis retrait avant la remise | Refusé, rien envoyé, accord d'envoi « non utilisé » |
| E11 | Ancien jeton après un nouvel accord | `oldTokenAcceptedAfterRegrant: true` (M2R1-M-6, limite écrite) |
| E13 | Retrait pendant la transcription (déclencheur d'origine) | Invariant tenu : conservée car reçue avant le retrait (course, M2R2-M-8) |
| E13r | Idem, déclencheur robuste | Non conservée ; `discarded` tracé |
| E14 | Retrait pendant la 1re partie sur 3 | 1 partie envoyée, arrêt, 0 proposition ; relecture appelée 2 fois |
| E15 | Horloge reculée | Retrait effectif, import refusé |
| E16 | Coût de la frontière (anciennes variantes) | 2 à 7 ms (contre 4 988 ms) |
| E17 | Retrait pendant la **dernière** partie | 3 parties envoyées, 0 proposition, 0 extraction ; 3 relectures avant les parties, puis 1 ; journal : « … reçue après le retrait : non conservée » |
| E18 | Retrait pendant la 2e partie | Partie 3 non envoyée ; « (2 partie(s) déjà envoyée(s) ; reçu après le retrait : non conservé) » |
| E19 | Retrait **entre la réception et la conservation** (transcription) | Non conservée ; `discarded` tracé |
| E19 bis | Retrait **entre la dernière réponse et la création des propositions** (1 et 3 parties) | Échec, 0 proposition |
| E20 | `providers.run` appelé directement, sans garde | Envoyé, 2 propositions (M2R2-M-5) ; avec la garde : refusé |
| E21 | Conservation appliquée pendant l'extraction | Parties restantes envoyées, 2 propositions (M2R2-M-3) |
| E22 | Horloge reculée, sauvegarde, restauration, `VACUUM` | Ordre et état gardés (M2R2-M-6) |
| E23 | Frontière : RFC 2046, audio fabriqué, 100 Mio | Conforme, absente, linéaire (M2R2-M-7) |
| E24 | Relecture en erreur (simulée) avant une partie, puis après la dernière | Avant : tracé ; après : envoyé, **non tracé** (M2R2-M-4) |
| E25 | Mode équipe (fusion avec K) : extraction sans la capacité `sendAllowed` | Refusée, rien envoyé ; avec : 2 propositions (M2R2-M-1) |
| E26 | Retrait puis nouvel accord pendant un envoi | Transcription et propositions conservées (M2R2-M-2) |

## Mutations

Script : `revue-m2r2-M-mutations.py` ; sortie : `revue-m2r2-M-mutations.out`. Copie `a8c0f8d` détachée. Tests de M
rejoués à chaque mutation (5 fichiers, 92 tests) : `tests/integration/recordings.test.ts` (23),
`tests/unit/recordings.test.ts` (11), `tests/integration/providers.test.ts` (25),
`tests/integration/providers-simulated.test.ts` (11) et `tests/unit/providers.test.ts` (22). Les essais de la revue
(25 au moment de la campagne) sont comptés à part. Témoin sans mutation : 117 tests réussis. Le fichier est restauré
après chaque mutation (`git status` : seul le fichier d'essais ajouté).

| Mutation | Ce qui est retiré | Tests de M en échec | Essais de la revue en échec |
|---|---|---|---|
| MA | Relecture avant chaque partie (boucle) | **1** : E14 | 5 |
| MB | Relecture après la dernière partie (extraction) | **1** : E13 bis | 2 |
| MC | Relecture à la réception (transcription) | **1** : E13 | 2 |
| MD | Contrôle à la remise du jeton | **1** : E10 | 1 |
| ME | Contrôle de `recordings.transcribe` seul | **1** : E3 (aucun accord d'envoi tracé) | 0 |
| MF | Tri par heure (`ORDER BY at DESC, rowid DESC`) | **1** : E15 | 2 |
| MG | Garde non transmise par `extractActions` | **2** : E14, E13 bis | 4 |
| MH | `sendAllowed` toujours « permis » | **2** : E14, E13 bis | 5 |
| MI | Frontière : variantes présentes ignorées | **1** : test M2R1-M-4 | 1 |
| MJ | Frontière : sans le délimiteur « z » | **1** : test M2R1-M-4 (sur le format seulement, M2R2-M-7) | 2 (dont E16) |

Les cinq mutations demandées (boucle, réception, remise, `transcribe`, tri par heure) font chacune échouer au moins
un test de M, hors essais de la revue. Comparaison : à la revue précédente, M3 (`transcribe`) et M4 (remise)
n'étaient détectées par aucun test de M.

## Chevauchements

- **Contrôle automatique** (`node scripts/controle/check-overlaps.mjs --chantier M`, depuis une copie complète) :
  - assemblage `a352103` : code 0 ; bloquants nouveaux 0, connus 0, à examiner 0, informations 0 ;
    **« aucun chevauchement trouvé »** ;
  - assemblage **`1d9d72a`** : code 0 ; 0 / 0 / 0 / 0 ; **« aucun chevauchement trouvé »** (K : 0 commit non
    intégré ; L : 11 ; M : 15 ; N : 7) ;
  - `--statique` (`a352103` et `1d9d72a`) : code 0 ; 0 bloquant, 0 à examiner ; 5 informations, toutes étrangères à
    M (`FICHIER_PARTAGE` CH-08 et CH-33 : A, E, F, COORD).
- **Fichiers modifiés par M depuis `9935330`** (9) :
  - `docs/chantiers/M-fournisseurs.md` ;
  - `src/backend/modules/providers/service.ts` ;
  - `src/backend/modules/recordings/index.ts`, `src/backend/modules/recordings/service.ts` ;
  - `src/core/contracts/api/providers.ts`, `src/core/contracts/api/recordings.ts` ;
  - `src/core/providers/transcription.ts` ;
  - `tests/integration/recordings.test.ts`, `tests/unit/recordings.test.ts`.

  Tous sont attribués à M, dans la fiche (« Fichiers attribués », `:126-140`) et au registre
  (`REGISTRE_RESPONSABILITES.md`, lignes UC30, UC31, UC40, UC41 et « voir fiche »).
- **Fichiers modifiés par M depuis l'assemblage** (`git diff a352103 a8c0f8d`) : 30, la même liste qu'à la revue
  précédente. Intersection vide avec :
  - K (23 fichiers, `a3da923..2d1838c`, désormais intégrés) ;
  - L (40 fichiers non intégrés) ;
  - N (23 fichiers non intégrés) ;
  - le delta de l'assemblage `a352103..1d9d72a` (38 fichiers).
- **Fusion `9935330`** : son arbre (`0300a5b…`) est identique à la fusion automatique `1072359` + `a352103`. Aucune
  adaptation cachée.
- **Aucun fichier** de la coordination (`src/backend/db/**`, `src/backend/util/**`, registres, `meetings`,
  `docs/coordination/**`) ni de K (`src/core/access/**`, `src/backend/modules/access/**`, `sync`).
- **Dépendances** : `package.json` et `package-lock.json` inchangés (par rapport à `a352103` et à `1d9d72a`).

## Vérifications exécutées

| Commande | Résultat |
|---|---|
| `git fetch origin` (début et fin) ; têtes | M `a8c0f8d` (inchangée) ; assemblage `a352103`, puis **`1d9d72a`** ; K `2d1838c` (intégré dans `1d9d72a`), puis `0107a07` au dernier `fetch` (2 commits non intégrés, aucun fichier commun avec M, `git merge-tree 0107a07 a8c0f8d` sans conflit) ; L `b0fc457` ; N `2007d18` |
| `npm run verify` (copie `a8c0f8d`) | **code 0** ; typage vert ; `lint:boundaries` « conformes » ; `lint:overlaps` « aucun chevauchement trouvé » ; vitest : **98 fichiers réussis, 1 ignoré (99) ; 1 098 tests réussis, 4 ignorés (1 102)** ; e2e : **58 parcours réussis, 1 ignoré** (`extensions-host.spec.ts:190`, utilisateur non root), dont `recordings.spec.ts:34` ; 6 min 24 s |
| Fusion à blanc `a352103` + `a8c0f8d` (`git merge-tree --write-tree`, code 0, arbre `0d52d7b…` = arbre de `a8c0f8d` ; copie détachée, `read-tree`, aucun commit), `npm run verify` | **code 0** ; mêmes nombres : **98 fichiers réussis, 1 ignoré ; 1 098 tests réussis, 4 ignorés ; 58 parcours réussis, 1 ignoré** ; 8 min 11 s |
| Fusion à blanc **`1d9d72a`** + `a8c0f8d` (code 0, **aucun conflit**, arbre `242acc6…`), `npm run verify` | **code 0** ; typage, frontières, chevauchements (« aucun chevauchement trouvé ») ; vitest : **104 fichiers réussis, 1 ignoré (105) ; 1 125 tests réussis, 4 ignorés (1 129)** ; e2e : **59 parcours réussis, 1 ignoré** (même parcours non root), dont `recordings.spec.ts:34` ; 7 min 58 s. Sur cette fusion : `access-precisions-m.test.ts` (K) **2 réussis**, E25 **réussi** (même diagnostic) |
| Fusion à blanc `a352103` + M + K `2d1838c` (fusion à trois voies d'arbres, arbre `2f616b5…` = `git merge-tree a8c0f8d 2d1838c` ; aucun fichier non fusionné ; 53 fichiers : 30 de M, 23 de K), `npm run check` | **code 0** ; typage, frontières, chevauchements (« aucun chevauchement trouvé ») ; vitest : **104 fichiers réussis, 1 ignoré (105) ; 1 124 tests réussis, 4 ignorés (1 128)** ; 1 min 23 s |
| `npx vitest run tests/integration/access-precisions-m.test.ts` (fusion `a352103` + M + K, puis fusion `1d9d72a` + M) | **2 tests réussis** dans les deux cas |
| `npm run licenses` (copie `a8c0f8d`) | **code 0** ; composants distribués inchangés (electron 44.4.5, react 19.3.0, react-dom 19.3.0, scheduler 0.28.0, zod 4.6.5 : MIT) ; 288 outils de développement ; aucune dépendance ajoutée |
| `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts` (copie `a8c0f8d`) | **1 fichier, 22 tests réussis** ; `recordings.0001_init` = `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5` ; 21 empreintes identiques à `revue-m2r1-M-fp.json` |
| `node scripts/controle/check-overlaps.mjs --chantier M` et `--statique` (copies `a352103` et `1d9d72a`) | code 0 ; « aucun chevauchement trouvé » (détail ci-dessus) |
| Essais de la revue (`revue-m2r2-M-essais.test.ts.txt`, `--reporter=verbose`) | **27 réussis** (diagnostics dans le journal) |
| Essai E25 (fusion `a352103` + M + K, puis fusion `1d9d72a` + M) | **1 réussi** dans les deux cas (diagnostic M2R2-M-1) |
| Diagnostic E13 (8 passages, deux déclencheurs) | 8 sur 8 : retrait puis `discarded` (M2R2-M-8) |
| Mutations (10) | Chacune détectée par au moins un test de M (tableau ci-dessus) |
| `revue-m2r2-M-vacuum.cjs` sous Node et sous Electron | `rowid` d'une table à clé texte gardés par `VACUUM` et `VACUUM INTO` (M2R2-M-6) |

Journaux (`scratchpad/gen/`) :
- `revue-m2r2-M-verify.log`, `revue-m2r2-M-fusion-verify.log`, `revue-m2r2-M-fusion2-verify.log`,
  `revue-m2r2-M-triple-check.log`, `revue-m2r2-M-triple-precisions.log` ;
- `revue-m2r2-M-overlaps.log`, `revue-m2r2-M-overlaps-statique.log`, `revue-m2r2-M-overlaps-1d9d72a.log`,
  `revue-m2r2-M-overlaps-statique-1d9d72a.log`, `revue-m2r2-M-licenses.log`, `revue-m2r2-M-frozen.log`,
  `revue-m2r2-M-fp.json` ;
- `revue-m2r2-M-essais.log`, `revue-m2r2-M-essai-E25.log`, `revue-m2r2-M-fusion2-E25.log`, `revue-m2r2-M-diag-e13.log`, `revue-m2r2-M-vacuum.log` ;
- `revue-m2r2-M-mutations.py`, `revue-m2r2-M-mutations.out`, `revue-m2r2-M-mutations-temoin.log` ;
- `revue-m2r2-M-fichiers.txt`, `revue-m2r2-M-k-files.txt`, `revue-m2r2-M-assemblage-delta.txt`,
  `revue-m2r2-M-mt-MK.txt`.

## Limites de la revue

- **Non vérifiés** :
  - service de transcription réel, coffre réel (`safeStorage`), Windows ;
  - envoi depuis l'écran : le parcours e2e de M ne couvre pas l'envoi, faute de coffre en e2e.
- **Mode équipe** :
  - essayé seulement par E25, sur la fusion avec K ;
  - aucune précision `recordings.*` n'existe encore chez K : la règle par défaut s'applique.
- **Session de M non accessible** : l'explication de M2R1-M-7 reste une hypothèse compatible avec les mesures.
- **Simulations** :
  - E24 simule l'échec de l'appel imbriqué par un crochet de test ;
  - E19 et E19 bis placent le retrait par un crochet sur l'appel imbriqué : c'est le moment le plus tardif possible ;
    en production, aucune attente ne sépare la dernière relecture de l'écriture (lecture du code).
- **Durées** : mesurées sur une machine partagée avec d'autres revues (charge de 3 à 6). Les valeurs absolues sont
  indicatives ; les rapports entre elles sont significatifs.
- **Fusions** :
  - e2e non exécutés sur la fusion `a352103` + M + K (`npm run check` seulement), mais exécutés sur la fusion
    `1d9d72a` + M, qui contient K ;
  - branches L et N : non fusionnées à blanc avec M ; leurs fichiers ne recoupent pas ceux de M, et le contrôle
    automatique ne signale rien.
- **Demande de la coordination** : son texte exact n'est pas dans la fiche. La revue s'appuie sur LIVRAISONS.md et sur
  la liste des points transmise au relecteur.

## Demandes au coordinateur

1. **Avant l'intégration, ou dans la même relance** :
   - décider M2R2-M-1 (`recordings.sendAllowed` : « lecture, portée projet » ou « toujours permise ») et M2R2-M-2
     (même accord du début à la fin, ou limite écrite) ;
   - corrections courtes souhaitables, dans les fichiers de M : M2R2-M-3 (`sendAllowed` refuse une transcription
     supprimée) et M2R2-M-4 (dernière relecture rattrapée et tracée), chacune avec un test.
2. **À l'intégration de M** (M-5, points 1, 3 et 4) :
   - ajouter `recordings.0001_init` à `INTEGRATED`, empreinte
     `8604fe8c17964b7f9a0e47da4532a520375a229a1124ec8ccd00be8f1c4d97b5` ;
   - libellés du journal, y compris l'action `discarded` ;
   - `STATUS.md` (UC-30, UC-31) et `FOURNISSEURS.md`.
3. **Transmission à K** (P-9, après l'intégration) : la liste de M-5 **avec** `recordings.sendAllowed` ; corriger le
   compte de LIV-20260928-1320-M (14 méthodes `recordings.*` réglées, plus 2 « toujours permises »).
4. **Limites à écrire** (facultatif) : M2R2-M-5 (garde fournie par l'appelant) et M2R2-M-6 (le `rowid` doit être
   recopié lors de toute reconstruction de `recording_consents`).
