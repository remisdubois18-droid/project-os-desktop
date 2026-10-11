# File d'attente des lots

Convention des lignes de lot (une ligne par lot, dans `## Lots`) :

- `- [ ] texte` : lot en attente, sera proposé par la relance automatique.
- `- [x] texte` : lot fait (préciser date/commit de clôture si possible).
- `- [!] texte` : lot bloqué, décision humaine requise — mettre la question en fin de ligne.
  Dès qu'une telle ligne existe, la relance s'interrompt.

Ce fichier est lu par le hook Stop `.devin/hooks/relance.mjs` (déclaré dans `.devin/hooks.v1.json`) :
quand Devin s'arrête, le hook relance automatiquement sur le premier lot `- [ ]`.
Plafond : 5 relances par session (surchargeable par `DEVIN_RELANCE_MAX`), compteur dans
`.git/devin-local/relance/<session_id>.count`.
Coupe-circuit manuel : créer le fichier `.git/devin-local/relance/STOP` (le supprimer pour réarmer).

## Lots

- [x] Exemple : vague MC118–MC122 (clôturée le 2026-10-10 02:10, commit 78f5e11a)
- [x] Écran d’invitation à une réunion (CH-53) — fusion `feed562b`, vérifié 6/6 e2e + 22/22 unit (clôturé le 2026-10-10, commit 6a2508c4)
- [x] Retrait du reliquat `devin/k-limites` (CH-54 résolu, décision du propriétaire) + mécanisme de relance consigné (clôturé le 2026-10-10, commits 58344b65/ff95f2a3)
- [x] Écrans du partage de transcriptions (R-35, CH-55) — fusion `1d1f9df4`, vérifié e2e 2/2 + unit 8/8 + intégration 123/123 (clôturé le 2026-10-10, commit 08cd28af)
- [x] CH-L3 : vérifier MC11-N-3 (trace des accords propres au poste — rejouer `tests/integration/extensions-station.test.ts`, clore la ligne STATUS) — plan : `docs/coordination/CHANTIERS_RESTANTS.md` (clôturé le 2026-10-10 : test rejoué vert 12/12 sur cette branche et sur l'assemblage `14d224ce`, ligne UC-38 close)
- [x] CH-L1 : pagination de `remoteHistory` au-delà de 500 autorisés (curseur `before`, `nextBefore`, boucle/écran) — sync-server + service + contrat (clôturé le 2026-10-10, commit `b025e4a5` sur `devin/coord-limites-partage2`)
- [x] CH-L2 : quota du dossier `files/.copies` (borne documentée, éviction LRU, tests) (clôturé le 2026-10-10, commit `b025e4a5` sur `devin/coord-limites-partage2`)
- [x] CH-P1 : `recordingShares.publishProposals` (EC-54) — contrat + gestionnaire + écran ; mode équipe : propositions présentées puis publiées (capté) (clôturé le 2026-10-10, commit `a9032d82` sur `devin/coord-limites-partage2`)
- [x] CH-P2 : partage audio `kind: 'audio'` (prérequis C5 livré) — contrat + gestionnaire + écran, borne de taille dédiée (clôturé le 2026-10-10, commit `3015511f` sur `devin/coord-limites-partage2` — enveloppe v2, borne 96 Mio, `copyFile`, e2e parcours complet)
- [x] CH-P3 : `retention.automatic` des partages — lever le refus, producteur de file pour `recordingShares.retire` à l'échéance (`enqueueShareCall` sans producteur aujourd'hui) (clôturé le 2026-10-10, commit `cdcd4608` sur `devin/coord-limites-partage2`)
- [x] CH-T : moteur de transcription local sherpa-onnx + modèle dans l'installateur hors ligne (UC-31, R-34) — `local-sherpa`, processus dédié, extraResources/asarUnpack, `dist:win` + transcription hors ligne réelle (clôturé le 2026-10-10, commit `14d224ce` sur `devin/coord-limites-partage2` — worker fork isolé, Whisper small int8 + Silero VAD embarqués, inférence réelle vérifiée depuis les ressources empaquetées ; reste la mesure française R-34 et la recette hors ligne, humaines)
- [x] CH-V : protocole de validation humaine multi-postes (prérequis, scénarios dont audio/propositions/conservation/transcription locale, grille, fiche anomalies) + vérifications d'ensemble (clôturé le 2026-10-10, commit `14d224ce` sur `devin/coord-limites-partage2` — protocole 18 étapes prêt ; vitest 3207/72/0, e2e 115/1, dist:win inspecté ; l'exécution humaine deux-PC reste ouverte par nature)
- [x] Intégration de `devin/coord-limites-partage2` (7 commits livrés : CH-L, CH-P, CH-T, CH-V + clôtures documentaires) dans `devin/preparation-locale` — **autorisée par le propriétaire le 2026-10-10** (« s'il y a aucune perte tu peux fusionner ») : fusion réalisée, 3 conflits documentaires équivalents résolus sans perte.

- [x] CH-60 (EC-58) : bornes restantes de la lecture de tableaux (IMP-6, IMPV-1, CSV lignes larges, IMP-9, MC17-EC58-7) — clôturé le 2026-10-10 : livré `f8af5208` sur `devin/ec-58-bornes`, fusionné `40acf1bb` (borne cumulée de cellules CSV `CSV_MAX_TOTAL_CELLS = 5 M`, lecture MPX bornée en enregistrements et cellules avant analyse, budget d'éléments XML de `readSheet` avant `parseXml`, `countSheetRows`/`sheetRowsBefore` dans `files.ts` alignés sur les enfants directs de `sheetData` de nom local `row`, colonne normalisée signalée bloquante ; revue coordination : zone respectée ; tsc 0, unitaires 121 + intégration 178 verts, attaque CSV > 5 M refusée en ~1,8 s, MPX 50 Mio en ~0,4 s).
- [x] CH-61 (EC-59) : essai du libellé d'action selon le genre dans le CSV du journal (MC66-CO-2) — clôturé le 2026-10-10, commit `31e39847` (3/3).
- [x] CH-62 (EC-60) : restes des chemins longs Windows (MC66-CO-4/5, MC80-CO-5, mineurs MC79/MC80) — clôturé le 2026-10-10, livré commit `c1f2a388` sur `devin/ec-60-chemins` (nettoyage borné de la création refusée, `UNKNOWN` expliqué, longueur citée en tête des refus de restauration et de la sauvegarde préalable, mineurs MC79/MC80 couverts ; tsc 0, 65/68 essais de la zone, 3 sauts Windows attendus, frontières conformes) — **intégré `3ea18725`** (revue coordination : zone respectée) ; reste : revérification W2 Windows humaine + ajuster l'attendu de `docs/RECETTE_WINDOWS_AGENT.md:128` (ancien libellé de la sauvegarde préalable).
- [x] CH-63 (EC-61) : limites écrites de l'export/sauvegarde (données de tous les comptes) — clôturé le 2026-10-10, commit `31e39847` (carte Sauvegarder + guide 14 ; question de l'export filtré posée au propriétaire).
- [x] CH-64 (EC-49) : vérification de clôture — la limite « parties binaires comptées » est écrite dans `docs/formats/MATRICE.md` ; restes M2R6-L-5/L-7 déjà levés (clôturé le 2026-10-10, commit `31e39847`).
- [x] CH-65 (EC-19) : optimisation du premier calcul du portefeuille — clôturé le 2026-10-10, commit `36e0d0f5` sur `devin/ec-19-perf`, fusion `d4632645` (`overview` 219,7→161,2 ms à froid à 12 000 objets — sous le seuil UC-21 de 200 ms ; `dependencies` et `targets` sous le seuil à 30 000 ; équivalence épinglée par oracles champ à champ + test d'invalidation de la synthèse ; reste documenté : `overview` ~312 ms et `workload` ~307-397 ms à 30 000 — au-delà du seuil, hors cible prioritaire)
- [x] CH-66 (EC-12) : `docs/ergonomie/ECHELLES.md` + exemples junior (risques, budget, documents) — clôturé le 2026-10-10, commit `63ee636a` sur `devin/ec-12-exemples` (ECHELLES.md + descriptions d'exemples neutres dans les trois configurations recommandées ; tsc 0, 234/234 essais de zone ; limite notée : ECHELLES.md non relié depuis un écran) — **intégré `ebb47453`**.
- [x] CH-67 (EC-61 bis, RGPD) : option d'export JSON « données des autres comptes anonymisées » — clôturé le 2026-10-11, commit `9097ad9e` sur `devin/ec-61-rgpd`, fusion `152c2ae3`. Pseudonymes déterministes « Personne N » (annuaire actors/access_accounts/alias events + orphelins), exportateur garde son identité, `anonymized: true` déclaré dans le document, `.posbackup` et CSV du journal toujours complets, aucune écriture dans l'espace ; 2/2 essais nouveaux, 22/24 zone (2 sauts préexistants), tsc 0/0 sur l'assemblage ; limites documentées : noms en texte libre non repérables, homonymes partagent un pseudonyme.
- [x] CH-68 (Lot UI tranche A) : saisie fiable — UI-01 aides/erreurs aux champs, UI-03 dialogues/focus, UI-04 onglets clavier, UI-02 garde de sortie, base UI-11 — branche devin/ui-tranche-a. — confié à l'agent UI-A (worktree project-os-wt/ui-a) : ne pas réattribuer.
- [x] CH-70 (Lot UI tranche B.1) — `26ca2989` intégré : six familles (adaptateur, clés conservées, repli, copies) + étapes wizard + requis réels + repères de session ; 192/192 unit-web, tsc 0/0 ; `tranche1.spec.ts` réaligné (ordre prescrit). : UI-06 six familles + UI-07 premier projet guidé + UI-10 repères vues/fiche - branche devin/ui-tranche-b1. - confié à l'agent UI-B1 (worktree project-os-wt/ui-b1) : ne pas réattribuer.
- [x] CH-71 (Lot UI tranche B.2) — `db357198` intégré : « Voir les N éléments » = dialogue complet (recherche, filtre projet, total, réinit. ; périmètre affiché ; partiel/échec visibles) ; 176/176 unit-web sur l'assemblage. : UI-09 liste complète Mon travail - branche devin/ui-tranche-b2. - confié à l'agent UI-B2 (worktree project-os-wt/ui-b2) : ne pas réattribuer.
- [x] CH-72 — `3a714f5a` intégré : UI-12 nav repliable, tableaux repères figés, cibles 24-36px, aucun texte rapetissé.
- [x] CH-73 — `98194846` intégré : UI-05 « Comprendre les champs » (méthode réelle + exemple ECHELLES balisé), lien dans ItemEditor risque/budget.
- [x] CH-74 — `deb3e9dd` intégré : UI-13 réunion en trois zones avant/pendant/après, copie invitée zonée, contrats K/M intacts.
- [x] CH-75 — `dfe173c8` intégré : UI-14 portefeuille priorités (synthèse 5 col., recherche, 6 filtres, N/M), aucun score recalculé.
- [x] CH-69 (Lot UI, UI-08) : choix du modèle de menu au premier lancement — clôturé le 2026-10-11, commit `c5105d24` sur `devin/ui-08-choix`, fusion `17d7ff73` (panneau non bloquant : « Essentiel » conseillé sobre, aperçu des rubriques réelles via `resolveMenu`, modèles d'équipe proposés, enregistrement `ui.*` jamais `localStorage`, « Décider plus tard » sans rien graver, refus expliqué ; 149/149 unit-web dont 14 nouveaux, e2e 2/2, tsc 0 ; limites écrites : réapparition tant qu'aucune disposition enregistrée, synchro inter-postes hors mission)
- [x] CH-76 (Lot UI tranche D) — `39ade659` intégré : panneau premier lancement compacté (aperçus repliés, 189 px mesurés e2e vs ~500), e2e `ux-mon-travail-liste` 3/3 (UI-09), cahier UI-15 pour L, guide + 5 captures à jour, protocole de recette humaine R01–R16 préparé (non exécuté).
- [x] SEC-01 / CH-77 : audit transversal sécurité (menaces + constats SEC-A à SEC-H) puis corrections par propriétaire — phase audit confiée à la coordination (7 auditeurs parallèles en lecture seule) : ne pas réattribuer.
- [x] CH-78 (SEC-01) : aiguillages et confiance du processus principal (`src/main/**`) — intégré `f1608de5`.
- [x] CH-79 (SEC-01) : aiguillages env/processus backend + modes POSIX bootstrap (R) — intégré `a2732692`.
- [x] CH-80 (SEC-01) : restauration hostile, confinement fichiers, tx, journal par compte (R) — intégré `98bfbede` (conflit `authority.ts` résolu : `quoteIdent` canonique dans `db/sqlite.ts`, `sql-ident.ts` retiré, garde `IDENT` conservée).
- [x] CH-81 (SEC-01) : budgets XML/XLSX + bornes contrats (L) — intégré `a9124977`.
- [x] CH-82 (SEC-01) : robustesse point de synchronisation (K) — intégré `f5e58862`.
- [x] CH-83 (SEC-01) : bornes secrets contrats + jetons React — intégré `4ff8aae0` + minuteur partagé `3f9fda0c`.
- [x] CH-84 (SEC-01) : garde extraResources + Electron 44.7.x — intégré `7a3e8c34`/`e05d093e`.
- [x] CH-85 (SEC-01) : chiffrement par mot de passe des sauvegardes/exports (décision propriétaire) — intégré `50c0ba23`/`9ce869e1` (enveloppe POSENC v1, `.posbackup` et exports JSON/CSV chiffrés obligatoires ; instantanés internes du point en `.zip`).
- [x] CH-86 (SEC-01) : `data.apply` sous `network.hosts` → validation humaine tracée obligatoire (décision propriétaire) — intégré `81fa33e4`, fusion `dbeaf5b7`.
- [x] SEC-01 décisions actées : C-1/C-2/C-4 = tout garder + avertir (doc + UI) ; D-4/E-6 = option de chiffrement (CH-85) ; H-4 = Electron 44.7.x (CH-84) ; G-1 = validation humaine tracée obligatoire (CH-86).

- [x] CH-87 (SEC-01, décision propriétaire) : coffre chiffré applicatif sur tout poste — coffre à mot de passe quand le trousseau OS est absent ou par choix, déclaration d'un coffre existant, et acceptation de risque explicite tracée dans le journal `events` quand aucune solution n'est retenue — intégré `9316bb07`/`6073ab7f` (revue moment C : fusion en avance directe, typecheck 0, tests coffre fusionnés 66/66).

- [ ] CH-88 (audit SEC-01) : v�rifier l'application **distribu�e** � e2e contre `release/win-unpacked/Project OS.exe` (`PROJECT_OS_E2E_EXECUTABLE`), install NSIS isol�e, aiguillages dev inop�rants en empaquet� � agent SEC-PKG (worktree sec-pkg).
- [ ] CH-89 (audit SEC-01) : ex�cuter `tests/qualite/` (18 specs, dont parcours deux-instances) � classer r�ussi/�chou�/saut�/env � agent SEC-QUAL (worktree sec-qualite).
- [ ] CH-90 (audit SEC-01) : revue cryptographique POSENC/POSVAULT + fuzz (en-t�tes hostiles, troncatures, r�ordonnancement de blocs, oracle, force brute d�verrouillage) � agent SEC-CRYPT (worktree sec-crypto).
- [ ] CH-91 (audit SEC-01) : v�rifier dans le code chaque limite document�e + inertie des extensions sous Windows � tous les points d'entr�e (SEC-G-2) + delta `npm audit` post-Electron 44.7 � agent SEC-LIMIT (worktree sec-limites).
- [x] CH-92 (audit SEC-01) : analyse d�cisionnelle B-15 (auth locale) et B-16 (expiration jetons) � documents d'aide � la d�cision, pas de code produit � cl�tur� le 2026-11-11, agent SEC-DECIDE (worktree sec-decisions) : `docs/securite/SEC92_B15_ANALYSE.md` + `docs/securite/SEC92_B16_ANALYSE.md` (faits v�rifi�s chemins:lignes, options chiffr�es, arbres de d�cision, recommandations) ; reste : arbitrages du propri�taire (recommand� B-15 = code local opt-in par compte ; B-16 = `expiresAt` additif + rotation, sous-d�cision jeton par n�ud si multi-poste par compte).
