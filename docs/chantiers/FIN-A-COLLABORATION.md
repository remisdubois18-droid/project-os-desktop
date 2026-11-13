# FIN-A-COLLABORATION — UC-42 : fichiers par empreinte, partage des enregistrements, file de K remplie par M

- **Branche** : `claude/fin-a-collaboration` (depuis la tête `43fbdd8e`, D-214).
- **Identifiant de chantier** : `FIN-A-COLLABORATION`. **UC** : UC-42 (collaboration, même espace depuis plusieurs ordinateurs).
- **Décisions** : D-214 (lancement) ; recadrage du propriétaire du 2026-10-25 (`docs/revue/RECADRAGE_2026-10-25.md` : accès à ses projets depuis n’importe quel PC avec son compte, droits réduits ; équipe complète SD en pause) ; MC30 à MC38, MC37-KF-7 ; ADR-K3, ADR-K7, ADR-K8 ; fiches `K-collaboration.md`, `M-fournisseurs.md`.
- **Lots parallèles** : FIN-B1, FIN-B2, FIN-D (module Documents : FIN-D).

## État : A1, D-2, A2, F1, F2, C1 faits et vérifiés (Linux) le 2026-11-13 ; vitest et e2e complets passés (résultats ci-dessous). Reste à ORCH : ligne STATUS d'UC-42, D-3.

## Cartographie ([V] lu dans le code à `43fbdd8e` ; [H] hypothèse ; [P] proposition réversible ; [O] point ouvert)

La ligne UC-42 de `docs/STATUS.md` retarde sur le code : trois de ses constats sont, pour partie, **déjà dépassés**. Constaté :

1. **Fichiers par empreinte (C5)** — [V] la synchronisation des fichiers gérés **existe** : `src/backend/modules/sync/contents.ts` (dépôt `PUT`, lecture `GET`/`HEAD /v1/contents/<sha256>`, magasin, matérialisation au chemin déclaré, compteurs `filesDeposited`, `filesReceived`, `filesMaterialized`, `filesPending`, `filesMissing`, `filesDenied`, `filesAltered`), branchée au cycle de `sync/service.ts` (bilan en texte, lignes « N fichier(s) joint(s) … »). Essais existants : `sync-contenu-espace`, `sync-contenus-point`, `sync-depot-ecrivain-limite`, `meetings-attachments`, `tests/unit/sync-fichiers-geres.test.ts`. **Manque réel** : (a) aucun écran ne montre l’état des fichiers ; les compteurs n’existent que dans le texte du bilan du dernier cycle (`SyncStatus` de `src/core/contracts/api/sync.ts` ne porte rien sur les fichiers ; `SyncPage.tsx` n’en parle pas) ; (b) aucun essai e2e à deux postes qui joue « un fichier joint déposé sur le poste A arrive sur le poste B ».
2. **Partage des enregistrements (R-35)** — [V] l’écran **existe** : `src/renderer/features/recordings/RecordingShares.tsx` (544 lignes : autorisation, demandes, aperçu, publication, copies reçues, arrêt, purge, retrait), monté par `RecordingsPage.tsx` ; e2e `recordings-shares.spec.ts` (2 essais : parcours jusqu’au refus « aucune transcription » ; hors équipe sans commande) ; publication et réception prouvées par `tests/integration/recordings-shares.test.ts` seulement (un poste ou point simulé). **Manque réel** : aucun essai e2e ni d’intégration **à deux postes avec le vrai point** qui joue publication → réception → lecture → arrêt/retrait de bout en bout par l’écran.
3. **File de K remplie par M** — [V] `enqueueShareCall` a deux appelants dans `shares.ts` : `sweepRetentionDue` (retrait automatique échu, branché à l’ouverture et sur `onChange`, `index.ts:142-143`) et `retireNow` (`shares.ts:866`, geste explicite) ; la mention « jamais remplie » de MC37-KF-7 date d’avant. **Manque réel** : `recordingShares.flagConsentWithdrawn` est dans `outboxMethods` mais **personne ne l’enfile** : `recordings.recordConsent` (`recordings/service.ts:1006`, décision `withdrawn`) n’appelle pas `enqueueShareCall`. Un accord d’enregistrement retiré ne marque donc jamais les partages de cette réunion « accord retiré » chez l’auteur (le partage reste actif). `recordingShares.purge` est aussi listé dans `outboxMethods` mais n’est pas un appel de file (`purge` est un geste de l’auteur, sans `queueMethod`) : [O] à confirmer avec le contrat de K avant d’y toucher (ne rien enfiler pour `purge` tant que ce n’est pas tranché).
4. **Accès à ses projets depuis n’importe quel PC avec son compte** — [V] déjà portés par `sync.join` / `sync.movePoint` / réalignement et le partage de projet F1A à F3B ; non rejoué comme parcours unique « mon compte sur un second PC » : à prouver par un essai à deux postes (mêmes compte et projets, droits réduits : modification, lecture).

## Critères vérifiables (un par un)

- **A1** (M, file) : retirer l’accord d’enregistrement d’une réunion dont l’auteur a des partages actifs enfile `recordingShares.flagConsentWithdrawn` (un élément par partage actif de l’auteur, dans la transaction de l’écriture locale, compte attendu = titulaire du jeton) ; l’exécuteur de K le joue au cycle suivant ; le partage passe « accord retiré » sur les deux postes ; un deuxième retrait ne double rien ; un partage déjà arrêté n’est pas enfilé.
- **A2** (bout en bout) : essai à deux postes avec le vrai point : A publie, B reçoit (copie lisible), A retire l’accord, B ne lit plus.
- **F1** (C5, écran) : la page Synchronisation montre « Fichiers » (déposés, reçus, posés, en attente, introuvables, refusés, d’un autre contenu) pour le dernier cycle, en phrases, sans « (s) ».
- **F2** (C5, e2e) : un fichier joint déposé sur le poste A est reçu et posé sur le poste B (deux instances Electron, point réel).
- **C1** (compte sur un autre PC) : le même compte sur un second poste retrouve ses projets ; compte en lecture : écriture refusée.
- **P1** : chaque vert à l’écriture a sa mutation rouge notée au journal ; `typecheck`, `lint:boundaries`, `lint:overlaps` propres.

## Fichiers attribués (liste fermée ; tout autre fichier = Demande)

`src/backend/modules/sync/**` ; `src/core/sync/**` ; `src/backend/modules/recordings/shares.ts`, `index.ts` et, **pour la seule ligne d’enfilage de A1**, `recordings/service.ts` (partage des enregistrements ; annoncé ici, P-6) ; `src/renderer/features/sync/**` ; `src/renderer/features/connectors/SyncPanel.tsx` ; `src/renderer/features/recordings/RecordingShares.tsx` ; contrats `src/core/contracts/api/sync.ts` en ajout seulement ; essais `tests/**/fin-a-*` ; la migration éventuelle du module concerné (ajoutée à `tests/unit/migrations-frozen.test.ts`) ; cette fiche.

## Jamais

Ne pas toucher `src/backend/modules/documents/**` (FIN-D ; une ligne annoncée sinon Demande) ; la grille des droits, l’équipe complète (SD), les connecteurs par familles (CF) ; les méthodes figées ; les fichiers des autres lots FIN. Ne pas modifier une migration figée. Ne jamais réintroduire `Expression_Besoin`. Aucune règle métier inventée.

## Demandes

- **D-1 (à ORCH)** : la ligne STATUS d’UC-42 est en retard sur le code (points 1 à 3) ; à corriger à la clôture avec ma proposition.
- **D-2 (à K/ORCH, [O])** : `recordingShares.purge` figure dans `outboxMethods` sans appel de file ; confirmer l’intention (je ne l’enfile pas).

- **D-3 (à ORCH, [O])** : `SyncStatus.statusLabel` (`sync/service.ts`) affirme « fichiers non synchronisés (C5) », ce que F2 contredit ; le corriger exige de changer l'assertion de `tests/e2e/sync.spec.ts` (fichier hors de la liste fermée de FIN-A). Non touché.

## Limites prévues

Linux, postes simulés ou deux instances Electron d’une machine ; pas de deuxième PC réel ; pas d’essai Windows ; transcription réelle indisponible (moteur) : les essais de partage partent d’une transcription insérée par le montage.

## Journal

- 2026-11-12 — Étape 0 : cartographie ; fiche ; aucun code.
- 2026-11-12 — Étape 1 (A1, enfilage de `flagConsentWithdrawn`) : essai rouge `tests/integration/fin-a-accord-retire.test.ts` (2 essais, file vide après le retrait : bonne raison) commité avant le code ; `enqueueConsentWithdrawn` (`recordings/shares.ts`) appelé dans la transaction de `recordConsent` (`recordings/service.ts`, une ligne + import, annoncé) ; essais verts (+ `recordings-shares`, `recordings` : 108 réussis) ; **mutation** (filtre `state = 'active'` retiré) constatée rouge puis annulée ; `typecheck`, `lint:boundaries`, `lint:overlaps` propres. **Restent** : exécution par l’exécuteur de K à deux postes (A2), écran des fichiers (F1), e2e à deux postes (F2), compte sur un autre PC (C1) — voir « Étapes suivantes ».

- 2026-11-13 — Étape 2 (D-2 puis A2) : décision D-2 d'ORCH appliquée. Essai rouge `fin-a-accord-retire.test.ts` (« une purge n'enfile rien ») commité avant le code ; `purge` de l'auteur enfile `recordingShares.purge` dans la transaction (`recordings/shares.ts`, `changeState` option `enqueue`, un élément par partage) ; l'exécuteur de K rejoue l'élément : partage déjà purgé → élément retiré, aucune écriture, aucun refus gardé. **A2** : essais à deux postes avec le vrai point (A publie, B lit la copie ; retrait d'accord → exécuteur → « accord retiré » sur A, point, B ; B ne lit plus (CONFLICT) ; D-2 : copie de B supprimée, texte absent de ses tables, file de A vide et `sync_outbox_attempts` vide). **Mutations** constatées rouges puis annulées : enfilage du retrait supprimé (3 essais rouges), branche d'idempotence de `purge` désactivée (essai D-2 rouge). `typecheck`, `lint:boundaries`, `lint:overlaps` propres ; 122 essais recordings/fin-a verts. Écart signalé : un second retrait d'accord est refusé par le service (aucun accord en vigueur), il n'enfile donc rien.

- 2026-11-13 — Étape 3 (F1) : contrat additif `SyncStatus.files` (`SyncFilesSummary`, `src/core/contracts/api/sync.ts`) ; essais rouges commités avant le code (`tests/unit/fin-a-fichiers-phrases.test.ts`, `tests/integration/fin-a-fichiers-etat.test.ts`) ; compteurs du dernier cycle gardés dans `sync_state` (`last_files`, propre au poste) par `sync/service.ts`, phrases accordées sans « (s) » (`src/core/sync/files-summary.ts`), section « Fichiers » de `SyncPage`. Constaté : `materialized` (« posé ») ne compte que les fichiers posés par la passe de réception ; quand l'opération reçue a déjà posé la pièce, il reste à 0 (l'écran dit « reçu »). **Mutations** : `deposited` forcé à 0 (essai d'intégration rouge), « (s) » réintroduit (2 essais unitaires rouges).
- 2026-11-13 — Étape 4 (F2, C1) : `tests/e2e/fin-a-collaboration.spec.ts`, **deux applications Electron réelles** + vrai point (processus séparé). Essai 1 : A joint un fichier à une carte, le dépose ; B (même compte, second poste) retrouve Alpha, reçoit la pièce (`available`, `contentHere`, octets identiques sur le disque de B) ; la page Synchronisation de A dit « 1 fichier joint déposé au point. », celle de B « 1 fichier joint reçu du point. » (F1 à l'écran). Essai 2 (C1) : un compte en lecture retrouve Alpha sur un second poste, `items.create` et `cardfile.add` refusés `FORBIDDEN`. **Mutations** constatées rouges puis annulées : réception des fichiers désactivée (`contents.ts`), section « Fichiers » retirée (`SyncPage.tsx`), rôle de Lou élargi en écriture (essai 2). Écart signalé : `SyncStatus.statusLabel` dit encore « fichiers non synchronisés (C5) » (texte de `service.ts`, asserté par `tests/e2e/sync.spec.ts`, hors de mes fichiers) : voir D-3.

- 2026-11-13 — **Clôture : suites complètes** (commit `083c110`).
  - **vitest complet** : 6 fichiers en échec sur 1 417 ; **19 tests échoués**, 15 416 réussis, 1 échec attendu, 147 ignorés. Les 19 échecs sont les échecs connus du conteneur : `documents-one` (4), `formats-pieces` (1 d'intégration, 1 unitaire), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun fichier de FIN-A ni de `recordings`/`sync` en échec. (Une première exécution, coupée à 30 min par la limite du lanceur, n'a produit aucun résultat ; la seconde, avec la limite maximale, a abouti.)
  - **e2e complet** (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs --trace off`) : **559 réussis, 3 échoués, 7 ignorés, 1 non exécuté** (36,6 min). Échoués : `documents-one.spec.ts` (connu du conteneur) ; `f1b-signature-fichier.spec.ts:88` et `t6-inserer-colonne.spec.ts:60` (hors liste connue). Ces deux derniers, rejoués seuls, **réussissent** (5 essais verts) : échecs observés sous charge d'un passage complet, non reproduits, aucun lien avec les fichiers de FIN-A ; je ne les déclare pas « connus », je les signale. `fin-a-collaboration.spec.ts` : verts dans le passage complet.

## Restitution critère par critère

- **A1** (file) : vérifié (vitest, `fin-a-accord-retire.test.ts`) ; mutation constatée.
- **A2** (bout en bout, deux postes, vrai point en processus) : vérifié par essai d'intégration (pas e2e Electron) ; mutations constatées. Limite : le point est en processus, pas séparé.
- **D-2** (purge enfilée, décision d'ORCH) : vérifié (rouge puis vert, mutation, deux postes : copie de B supprimée).
- **F1** (écran « Fichiers ») : vérifié (Linux) par l'e2e à deux applications Electron (phrases lues à l'écran de A et de B) ; unitaires et intégration ; mutations constatées.
- **F2** (fichier joint déposé sur A, reçu et posé sur B) : vérifié (Linux), e2e deux Electron + point réel (processus séparé) ; mutation constatée.
- **C1** (même compte sur un second poste ; lecture seule refusée) : vérifié (Linux), même e2e ; mutations constatées. Le « compte en lecture » est un rôle de lecture d'espace ; la grille des droits n'a pas été touchée.
- **P1** : mutation notée pour chaque vert ; `typecheck`, `lint:boundaries`, `lint:overlaps` propres au dernier commit de code.

## Limites

Linux seulement (pas d'essai Windows) ; deux postes simulés sur une machine, point en boucle locale (pas de vrai réseau, pas de deuxième PC) ; coffre d'essai (`ensureTestVault`) à la place du trousseau ; transcription réelle indisponible (moteur) : les essais de partage partent d'une transcription simulée ; « posé » (`materialized`) peut rester à 0 quand l'opération reçue a déjà posé la pièce ; un second retrait d'accord est refusé par le service, donc n'enfile rien ; le partage `purge` enfilé n'est joué qu'au cycle suivant du poste de l'auteur.

## Décisions encore ouvertes

D-3 (texte `statusLabel` « fichiers non synchronisés (C5) », hors de mes fichiers ; **levée**, voir Clôture) ; les deux échecs e2e non reproduits ci-dessus (à surveiller par ORCH).

## Proposition de ligne STATUS d'UC-42 (D-1, à poser par ORCH)

« UC-42 — vérifié (Linux), postes simulés : fichiers joints par empreinte déposés/reçus/posés et affichés sur la page Synchronisation (e2e deux Electron + point réel) ; partage des enregistrements de bout en bout à deux postes (publication, réception, retrait d'accord et purge enfilés par la file de K) ; même compte sur un second poste, lecture seule refusée. Reste : Windows, vrai réseau et deuxième PC réel, équipe complète SD (en pause), D-3. »

## Clôture (ORCH, 2026-11-13)

FIN-A intégré avec AUD-7 et V2-7 et clos par l’intégration g46 (D-219) ; constats de la revue adverse (D-217) corrigés par AUD-7 ; D-3 levée (phrase de `statusLabel` vraie) ; ligne STATUS d’UC-42 posée.
