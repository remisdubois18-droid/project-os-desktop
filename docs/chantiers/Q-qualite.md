# Chantier Q — Qualité : chasse aux anomalies sur le produit assemblé

- **Branche** : `claude/chantier-q-qualite` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : transversal (UC-01 à UC-42, lecture seule du produit) ; décision R-39
- **État** : actif (lancé le 2026-09-30, LIV-20260930-LANCE-Q ; session `session_01AnCeahGEKvboAU4veQxuVu`)
- **Dépend de** (lecture seule) : tout le produit ; aides e2e `tests/e2e/app.ts`, `tests/helpers/**`.

## Principes (décidés)

- **Aucune correction** dans les fichiers des autres : chaque anomalie est une fiche (identifiant `QA-nn`, étapes,
  attendu, obtenu, preuve, commit testé, responsable selon le registre, gravité) transmise à la coordination, qui la
  livre au responsable.
- Un test qui prouve une anomalie est marqué `test.fail()` : la suite reste verte et se retourne à la correction.
- Tester la **tête de la coordination** (fusionnée régulièrement) ; aucun réseau réel ; ne jamais conclure « cas
  d'usage vérifié » ; aucune règle propre à une organisation.
- `npm run typecheck` avant chaque poussée (`tests/**` est dans le typage : une erreur casserait `npm run check` pour
  tous).

## Mission (vague 7)

1. Configuration Playwright propre (`tests/qualite/playwright.config.ts`), lancée par
   `node scripts/build.mjs && node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts` (hors `verify`).
2. Parcours exploratoires par famille de cas d'usage (projets, Studio, documents, réunions, risques et budget,
   portefeuille, import, extensions, connecteurs, comptes et droits en mode équipe, sauvegarde), en priorité : droits en
   mode équipe, import UTF-16, parcours 3 et 5 de `STATUS.md`.
3. Registre `docs/qualite/ANOMALIES.md` et un rapport par passage (`docs/qualite/passage-<date>.md`).

**Critères** : `npm run typecheck` et `npm run verify` verts ; chaque anomalie a sa preuve rejouable.

## Fichiers attribués (seuls modifiables)

- `tests/qualite/**`
- `docs/qualite/**`
- `docs/chantiers/Q-qualite.md`

## Demandes au coordinateur

(les fiches d'anomalies ; aucune autre)

### Q-1 — Anomalie QA-01 : import d'un fichier UTF-16 BE lu comme Windows-1252
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 7644a5a — 2026-09-30T15:26Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Retenez-vous l'anomalie QA-01 (docs/qualite/ANOMALIES.md) et à qui la livrez-vous ? »
- Contexte : fichier UTF-16 BE avec BOM lu comme Windows-1252, colonnes illisibles sans explication ; preuve `tests/qualite/import-utf16.spec.ts` (QA-01) ; gravité mineure.
- Options : (a) livrer au responsable (`UC06.lecture-conversion` : H clos ; vérification UTF-16 : R, lot R6) pour correction ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien (le test reste marqué `test.fail()` jusqu'à la correction).
- Peut continuer : tout le reste de la chasse aux anomalies.
- Réponse en vigueur : LIV-20260930-1845-Q (coordination, choix réversible, rapport REP-20260930-1845-VAGUE7 à publier) : retenue, livrée à R (lot R6, vérification UTF-16 de bout en bout) ; `test.fail()` retourné à l'intégration de la correction
- Historique des réponses : aucune

### Q-2 — Anomalie QA-02 : import d'un fichier UTF-16 LE sans BOM lu comme Windows-1252
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 7644a5a — 2026-09-30T15:26Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Retenez-vous l'anomalie QA-02 (docs/qualite/ANOMALIES.md) et à qui la livrez-vous ? »
- Contexte : fichier UTF-16 LE sans BOM lu comme Windows-1252, une colonne illisible sans explication ; preuve `tests/qualite/import-utf16.spec.ts` (QA-02) ; gravité mineure.
- Options : (a) livrer au responsable (comme Q-1) pour correction ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien (le test reste marqué `test.fail()` jusqu'à la correction).
- Peut continuer : tout le reste de la chasse aux anomalies.
- Réponse en vigueur : LIV-20260930-1845-Q (coordination, choix réversible, rapport REP-20260930-1845-VAGUE7 à publier) : retenue, livrée à R (lot R6) ; `test.fail()` retourné à l'intégration de la correction
- Historique des réponses : aucune

### Q-3 — Anomalie QA-03 : « UTF-16 refusé » affiché pour l'import CSV, qui l'accepte
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 7644a5a — 2026-09-30T15:26Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Retenez-vous l'anomalie QA-03 (docs/qualite/ANOMALIES.md), déjà connue comme NOUVEAU-V7-09, et la rattachez-vous à cette correction ? »
- Contexte : limite de `src/core/imports/formats.ts` affichée par l'écran « Formats pris en charge » ; l'import lit l'UTF-16 LE avec BOM (prouvé par le premier test de `import-utf16.spec.ts`) ; preuve QA-03 ; gravité mineure.
- Options : (a) livrer au responsable (coordination, NOUVEAU-V7-09) pour correction ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien (le test reste marqué `test.fail()` jusqu'à la correction).
- Peut continuer : tout le reste de la chasse aux anomalies.
- Réponse en vigueur : LIV-20260930-1845-Q (coordination, choix réversible, rapport REP-20260930-1845-VAGUE7 à publier) : retenue, corrigée par la coordination (NOUVEAU-V7-09) après la correction de R ; `test.fail()` retourné à l'intégration de la correction
- Travaux : corrigée par la coordination (`f8de8b3`) ; rejouée sur `80c3b04` le 2026-09-30 : test QA-03 réussi, marque retirée.
- Historique des réponses : aucune

### Q-4 — Anomalie QA-04 : action issue de l'assistant non reliée à la réunion (parcours 3)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 7aa9666 — 2026-09-30T15:37Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Retenez-vous l'anomalie QA-04 (docs/qualite/ANOMALIES.md) et la livrez-vous à M ? »
- Contexte : l'écran « Assistants » n'envoie jamais `sourceItemId` ; l'action validée à partir des notes d'une réunion n'apparaît pas dans « Éléments produits par cette réunion » ; le service le permet (témoin par l'API) ; preuve `tests/qualite/parcours3-reunion-assistee.spec.ts` (QA-04 et témoin) ; gravité mineure.
- Options : (a) livrer à M (`UC41.assistants-ia`) : choix de la réunion source dans l'écran « Assistants » ou lancement depuis la réunion ; (b) consigner comme limite écrite du parcours 3 ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20260930-1845-Q (coordination, choix réversible, rapport REP-20260930-1845-VAGUE7 à publier) : retenue, livrée à M ; `test.fail()` retourné à l'intégration de la correction
- Historique des réponses : aucune

### Q-5 — Anomalie QA-05 : « Détecté : Windows-1252 » affiché à côté du refus UTF-16
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé ab8496e — 2026-09-30T19:50Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Retenez-vous l'anomalie QA-05 (docs/qualite/ANOMALIES.md), reste de QA-01 et QA-02 après la correction de R, et la livrez-vous à R (lot R6) ? »
- Contexte : après `746a050`, un fichier UTF-16 BE avec BOM ou LE sans BOM est refusé avec une explication juste, mais l'écran affiche encore « Détecté : Windows-1252 » et un nombre de lignes lu dans cet encodage ; preuve `tests/qualite/import-utf16.spec.ts` (QA-05, deux cas) ; gravité mineure. QA-01 et QA-02 : critère principal satisfait, marques retirées.
- Options : (a) livrer à R (lot R6) ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20260930-2130-Q (coordination, `REP-20260930-2130-MC11`, choix réversible) : option (a), QA-05 retenue et livrée à R ; test réécrit sur le cas résiduel (UTF-16 LE sans BOM à majorité cyrillique, MC11-R-8)
- Travaux : corrigée par R (`0b3ec32`) ; rejouée sur `b44cce0` le 2026-10-01 : QA-05 réussie avec et sans `QA_PREUVE=1`, marque retirée, clôturée au registre.
- Historique des réponses : aucune

### Q-6 — Anomalie QA-06 : « phases.assignRole » absente du catalogue des droits
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 7ecc59a — 2026-09-30T23:37Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Retenez-vous l'anomalie QA-06 (docs/qualite/ANOMALIES.md) et la livrez-vous à K (précision de `phases.assignRole` au catalogue : écriture, portée projet, comme prévu par l'ADR-R7) ? »
- Contexte : un responsable du projet est refusé « sur l'espace » ; seule méthode sous la règle par défaut (`tests/unit/access.test.ts`, information) ; preuve `tests/qualite/roles-projet-equipe.spec.ts` (QA-06, témoin réussi) ; gravité mineure (révisée le 2026-10-01, MC13-Q-1 ; « majeure » au passage 7).
- Options : (a) livrer à K ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20261001-0045-Q et LIV-20261001-0125-Q (coordination) : QA-06 réelle, gravité « mineure », livrée à K
- Travaux : corrigée par K (LK9) ; rejouée sur `cde9ca3` le 2026-10-01 : test QA-06 réussi, marque retirée, clôturée au registre.
- Historique des réponses : aucune

### Q-7 — Anomalie QA-07 : état d'une proposition contradictoire entre deux postes
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé b44cce0 — 2026-10-01T00:24Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Retenez-vous l'anomalie QA-07 (docs/qualite/ANOMALIES.md) et la livrez-vous à K (`UC42.conflits-c4`) ? »
- Contexte : acceptation faite sur A reçue « non appliquée ici » sur B (proposition périmée par une modification locale) ; proposition « en attente » puis rejetable sur B, acceptée sur A, sans conflit ni divergence ; preuve `tests/qualite/propositions-deux-postes.spec.ts` (QA-07) ; gravité majeure (proposée).
- Options : (a) livrer à K ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20261001-0125-Q (coordination) : QA-07 retenue, gravité « majeure » gardée, livrée à K (priorité 2 de LK10)
- Travaux : corrigée par K (LK10) ; rejouée sur `96e1642` le 2026-10-01 : test réussi avec et sans `QA_PREUVE=1`, marque retirée, clôturée au registre (garde conservée).
- Historique des réponses : aucune

### Q-8 — Anomalie QA-08 : deux conflits pour une même divergence (régression MC14-K-1)
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé cde9ca3 — 2026-10-01T01:30Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Rattachez-vous QA-08 (docs/qualite/ANOMALIES.md, preuve rejouable dans l'application) à MC14-K-1 de la revue de K, livrée à K ? »
- Contexte : deux conflits `same-field` sur `title` pour une seule divergence ; choix mixtes : A et B divergents, 0 conflit, 0 divergence ; preuve `tests/qualite/propositions-deux-postes.spec.ts` (QA-08) ; gravité majeure (proposée).
- Options : (a) rattacher à MC14-K-1, livrer à K ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20261001-0230-Q (coordination) : QA-08 = MC14-K-1, livrée à K, corrigée par LK10
- Travaux : corrigée par K (LK10) ; rejouée sur `96e1642` le 2026-10-01 : test réussi avec et sans `QA_PREUVE=1`, marque retirée, clôturée au registre (garde conservée).
- Historique des réponses : aucune

### Q-9 — Anomalie QA-09 : réserve MC15-K-1 de K, prouvée dans l'application
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 96e1642 — 2026-10-01T07:33Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Rattachez-vous QA-09 (docs/qualite/ANOMALIES.md) à la réserve MC15-K-1 de la revue MC15-K, livrée à K ? »
- Contexte : T3b à deux postes : A « Version de Camille », B « Version de Lou », 0 conflit ; preuve `tests/qualite/propositions-deux-postes.spec.ts` (QA-09) ; gravité majeure (proposée).
- Options : (a) rattacher à MC15-K-1, livrer à K ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20261001-0910-Q (coordination) : QA-09 = MC15-K-1, livrée à K ; corrigée par LK11
- Travaux : rejouée sur `79f6d36` le 2026-10-01 : garde stricte réussie, marque retirée, clôturée au registre.
- Historique des réponses : aucune

### Q-10 — Anomalie QA-10 : réserve MC15-K-2 de K, prouvée dans l'application
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 96e1642 — 2026-10-01T07:33Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Rattachez-vous QA-10 (docs/qualite/ANOMALIES.md) à la réserve MC15-K-2 de la revue MC15-K, livrée à K ? »
- Contexte : RJ2t, RJ2c, T3e à deux postes : décision convergente, effet divergent (état, objet présent sur un seul poste) ; preuve `tests/qualite/propositions-deux-postes.spec.ts` (QA-10) ; gravité majeure (proposée).
- Options : (a) rattacher à MC15-K-2, livrer à K ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20261001-0910-Q (coordination) : QA-10 = MC15-K-2, livrée à K ; RJ2t et RJ2c corrigés par LK11 (clos le 2026-10-01) ; T3e reste ouvert (forme mise à jour au registre)
- Travaux : T3e corrigé par K-15 ; QA-10 close ; rejouée sur `20825d9` le 2026-10-01 : gardes réussies, marques retirées.
- Historique des réponses : aucune

### Q-11 — Anomalie QA-11 : refus pour droit retiré présenté comme décision déjà prise (régression MC16-K-1)
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 79f6d36 — 2026-10-01T10:04Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Rattachez-vous QA-11 (docs/qualite/ANOMALIES.md, preuve rejouable dans l'application) à MC16-K-1 de la revue de K, livrée à K ? »
- Contexte : essai FB1 rejoué à deux postes : code `CONFLICT` et message « Proposition déjà décidée au point… » pour un refus `right-removed`, proposition en attente au point ; preuve `tests/qualite/propositions-deux-postes.spec.ts` (QA-11) ; gravité mineure (proposée).
- Options : (a) rattacher à MC16-K-1, livrer à K ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20261001-1200-Q (coordination) : QA-11 = MC16-K-1, corrigée par LK12
- Travaux : rejouée sur `6221106` le 2026-10-01 : garde réussie, marque retirée, clôturée au registre.
- Historique des réponses : aucune

### Q-12 — Anomalie QA-12 : transition devenue impossible au point (réserve MC17-K-1), prouvée par une migration de méthode
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier Q — session session_01AnCeahGEKvboAU4veQxuVu — branche claude/chantier-q-qualite — commit testé 6221106 — 2026-10-01T11:54Z
- Session destinataire : session_01AnCeahGEKvboAU4veQxuVu
- Question exacte : « Rattachez-vous QA-12 (docs/qualite/ANOMALIES.md, scénario réaliste : migration de méthode reçue au point avant une acceptation hors ligne) à la réserve MC17-K-1 de K ? »
- Contexte : conflit `transition-invalid` porté par l'identifiant de la proposition, valeurs nulles ; après « Garder celle du point », X et la proposition restent différents entre A et B ; preuve `tests/qualite/propositions-deux-postes.spec.ts` (QA-12) ; gravité majeure (proposée).
- Options : (a) rattacher à MC17-K-1, livrer à K ; (b) consigner comme limite écrite ; (c) écarter avec motif.
- Bloqué : rien.
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20261001-1330-Q (coordination, décision MC18-Q-1, choix réversible) : statut de la proposition = anomalie livrée à K ; écart d'état de l'objet non réalignable = limite acceptée à condition de rester signalé (demandé à K)
- Travaux : corrigée par LK14 (QA-12a et QA-12b) ; QA-12 close ; rejouée sur `20825d9` le 2026-10-01 : gardes réussies, marques retirées.
- Historique des réponses : aucune

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
- 2026-09-30T15:14Z : **LIV-20260930-LANCE-Q reçu**. Branche `claude/chantier-q-qualite` créée depuis
  `origin/claude/cool-curie-c6snmd` (`7644a5a`) ; base vérifiée : `npm ci`, `node scripts/build.mjs`, e2e
  `tranche1.spec.ts` (3 réussis) sous Linux.
- 2026-09-30T15:26Z : **passage 1** (`docs/qualite/passage-2026-09-30.md`). Fait : configuration
  `tests/qualite/playwright.config.ts`, aides `tests/qualite/aides.ts` (réutilise `tests/e2e/app.ts` ; `QA_PREUVE=1`
  rejoue l'échec réel d'une anomalie), générateur de paramètres valides depuis le contrat (`tests/qualite/params.ts`),
  parcours `import-utf16.spec.ts` et `droits-balayage.spec.ts` ; registre `docs/qualite/ANOMALIES.md` (QA-01 à QA-03) ;
  demandes Q-1 à Q-3. Vérifié : `npm run typecheck` ; passage Q : 6 tests réussis dont 3 échecs attendus ; balayage des
  droits sans anomalie (231 refus pour un compte sans attribution ; aucune fuite vers un projet non permis). Choix
  réversibles (à revoir) : `testDir` = `tests/qualite`, sorties dans `test-results/qualite` ; gravité en trois niveaux
  (bloquante, majeure, mineure). Reste à faire : parcours 3 et 5 de `STATUS.md`, droits vus depuis l'interface, autres
  familles.
- 2026-09-30T15:28Z : **LIV-20260930-1540-Q reçu** (vérification Linux à deux instances et un point réel,
  `UC42.verif-deux-instances`, fichiers `tests/qualite/**`). Base `7aa9666` fusionnée (`d6390a8`).
- 2026-09-30T15:37Z : **passage 2**. Fait : parcours 3 (`parcours3-reunion-assistee.spec.ts`) et 5
  (`parcours5-extension.spec.ts`) ; QA-04 et son témoin ; demande Q-4. Vérifié : passage Q sur `7aa9666` (parcours 3 et
  5 réussis ; QA-04 relu avec `QA_PREUVE=1`). Constat d'environnement : le coffre du poste est indisponible sous Linux
  sans trousseau ; un vrai trousseau (gnome-keyring dans une session D-Bus) fonctionne dans ce conteneur (essai
  `secret-tool`) : piste retenue pour les deux instances (choix réversible, à revoir). Reste à faire : deux instances.
  Correction : les heures du passage 1 et des demandes Q-1 à Q-3 poussées en `037ba00` (« 16:00Z ») étaient fausses ;
  heures relevées sur l’horloge du conteneur.
- 2026-09-30T15:48Z : **passage 3** (`UC42.verif-deux-instances`). Fait : `equipe-deux-instances.spec.ts`,
  `avec-trousseau.sh` (trousseau jetable, dossier neuf à chaque passage), `launchAvecCoffre` (lancement sans le chargeur
  de Playwright, qui impose `--password-store=basic`). Vérifié : 3 passages sur 3 réussis sous Linux avec trousseau ;
  ignoré avec motif sans trousseau. Résultat : inscription, envoi, réception, droits (lecteur refusé), révocation
  conformes ; concurrence sur un même champ : aucune perte, postes divergents, sans arbitrage = limite C4 (pas une
  anomalie). Aucune nouvelle anomalie. Choix réversibles (à revoir) : point construit par esbuild dans le dossier du
  test ; seconde voie de lancement propre à Q (une option de `tests/e2e/app.ts` l'éviterait).
- 2026-09-30T18:40Z : **LIV-20260930-1845-Q reçu** (Q-1 à Q-4 retenues : QA-01, QA-02 → R ; QA-03 → coordination ;
  QA-04 → M). Base `09cba6d` fusionnée. Statuts de Q-1 à Q-4 passés à « répondue ».
- 2026-09-30T18:43Z : **passage 4** (base `09cba6d`). Fait : `sauvegarde-equipe.spec.ts` (espace d'équipe riche,
  restauration à l'identique et comme copie sur une installation neuve), `droits-interface.spec.ts` (observateur).
  Vérifié : suite Q complète rejouée (7 réussis, 4 échecs attendus), deux nouveaux parcours réussis. Aucune nouvelle
  anomalie ; une observation (« + Action » proposé à un observateur, refus expliqué). Reste : familles Studio,
  documents, risques et budget, portefeuille ; retour des `test.fail()` après les corrections.
- 2026-09-30T19:12Z : **LIV-20260930-1940-Q reçu** (revue du moment C de `f766319` : levée). Aperçu sur `84952df` (R,
  arbre temporaire, rien fusionné) : QA-02 réussit (marque à retourner), QA-01 : fichier refusé avec explication, mais
  « Détecté : Windows-1252 » reste affiché ; ajustement fait après la fusion de l'assemblage poussé.
- 2026-09-30T19:50Z : **passage 5** : assemblage `47b597b` fusionné (`ab8496e`, R intégré en `746a050`). Suite Q
  rejouée : QA-02 réussit (marque retirée) ; QA-01 réussit sur son critère principal (refus expliqué ; marque retirée) ;
  reste « Détecté : Windows-1252 » affiché → **QA-05** (deux cas, `test.fail()`), demande Q-5 ; QA-03 et QA-04 toujours
  présentes (corrections non encore intégrées). Autres parcours réussis.
- 2026-09-30T21:41Z : **LIV-20260930-2130-Q reçu** (revue MC11-Q : levée ; relance MC10-Q-3, MC11-Q-1 ; Q-5 répondue). Assemblage
  `c893e7b` fusionné. Fait : `avec-trousseau.sh` retire son dossier de trousseau à la sortie (`trap`, MC10-Q-3 ; 12
  dossiers laissés par mes passages précédents retirés de `/tmp`) ; heures de trois entrées corrigées à l'heure de leur
  commit (passage 4 : 18:43Z ; passage 5 et Q-5 : 19:50Z ; MC11-Q-1) ; QA-05 réécrite sur le cas résiduel
  (UTF-16 LE sans BOM à majorité cyrillique : « octets nuls » à côté de « Détecté : UTF-8 » et de « 4 ligne(s) de
  données »), rejouée à l'écran avec `QA_PREUVE=1`. QA-01 et QA-02 : fichiers désormais lus.
- 2026-09-30T21:43Z : **passage 6** (`c893e7b`) : concurrence sur deux instances rejouée après l'intégration de C4 : conflit
  présenté sur B avec les deux valeurs, arbitrage « mine » par le pont, convergence des deux postes (3 sur 3) ; test mis
  à jour en conséquence (la limite « divergence sans arbitrage » est levée ; reste : pas d'écran d'arbitrage).
- 2026-09-30T21:54Z : assemblage `80c3b04` fusionné (QA-03 corrigée par la coordination, `f8de8b3`). Suite Q rejouée avec
  trousseau : 12 réussis, 2 échecs attendus (QA-04, QA-05) ; QA-03 réussit : marque retirée, Q-3 « traitée ». Un
  passage précédent s'est arrêté sur une demande de confirmation du trousseau (`SystemPrompter`), non reproduite
  aux deux passages suivants : incident isolé, à surveiller.
- 2026-09-30T22:01Z : avant poussée : `npm run verify` vert sur `80c3b04` + travaux de Q (2 120 tests unitaires et d'intégration
  réussis, 29 ignorés ; 89 e2e réussis) ; `node scripts/controle/check-overlaps.mjs --chantier Q` : 0 bloquant nouveau,
  0 bloquant connu, 42 « à examiner » (signes « UC partagé » attendus pour Q, CH-41) ; verdict « vérification
  incomplète » dû seulement aux chantiers clos A à J et CTRL (aucune base commune, branches absentes).
- 2026-09-30T23:33Z : **LIV-20260930-2345-Q reçu** (revue MC12-Q : levée). Assemblage `7ecc59a` fusionné. Fait : MC12-Q-2 (le
  parcours à deux instances arbitre par l'écran `ConflictsSection` ; texte « aucun écran d'arbitrage » rectifié) ;
  MC12-Q-1 (attendu de QA-05 précisé, quatre vérifications, rejouée avec `QA_PREUVE=1` : trois écarts restent).
- 2026-09-30T23:37Z : **passage 7** (`7ecc59a`) : rôles de projet à deux postes : réplication A → B réussie ; **QA-06** (majeure :
  `phases.assignRole` hors catalogue des droits, un responsable de projet refusé) ; demande Q-6. Aides : lancement du
  point factorisé dans `tests/qualite/aides.ts` (`startPoint`, `BOOT`).
- 2026-09-30T23:46Z : avant poussée : `npm run verify` vert sur `7ecc59a` + travaux de Q (2 157 tests unitaires et d'intégration
  réussis, 29 ignorés ; 89 e2e) ; `check-overlaps --chantier Q` : 0 bloquant nouveau ou connu, 42 « à examiner »
  (CH-41, accepté), « vérification incomplète » due aux seuls chantiers clos sans branche. Suite Q avec trousseau :
  parcours réussis ; échecs attendus QA-04, QA-05, QA-06.
- 2026-10-01T00:21Z : **LIV-20261001-0045-Q reçu** (revue MC13-Q : levée). Assemblage `b44cce0` fusionné. Fait : QA-05 close
  (réussit, marque retirée, Q-5 « traitée », MC13-Q-3) ; QA-06 : gravité « mineure » (MC13-Q-1), limite déjà écrite
  citée (`STATUS.md`, guide chap. 5), cause « groupe `default` » et effet sur l'aperçu des permissions (MC13-Q-2)
  ajoutés. Passage au matin du 2026-10-01 : la fiche du 2026-09-30 23:46Z disait « échecs attendus QA-04, QA-05,
  QA-06 », exact sur `7ecc59a` seulement.
- 2026-10-01T00:24Z : **passage 8** (`b44cce0`) : propositions à deux postes (`propositions-deux-postes.spec.ts`) : parcours réussi ;
  **QA-07** (état de proposition contradictoire entre postes) ; demande Q-7. Aide commune `equipeDeuxPostes`
  (`tests/qualite/aides.ts`). Non fait : hébergement du point sur ce poste, aperçu MPX.
- 2026-10-01T00:33Z : avant poussée : `npm run verify` vert sur `b44cce0` + travaux de Q (2 176 tests unitaires et d'intégration
  réussis, 29 ignorés ; 89 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de
  `166ba52` (coordination, `docs/` seulement, aucun code). Suite Q avec trousseau : échecs attendus QA-04, QA-06,
  QA-07 ; tout le reste réussi.
- 2026-10-01T01:30Z : **LIV-20261001-0125-Q reçu** (revue MC14-Q : levée). Assemblage `cde9ca3` fusionné. Fait : MC14-Q-2 (QA-06
  close, marque retirée, Q-6 « traitée ») ; MC14-Q-1 (`propositions-deux-postes.spec.ts` : chaque carte arbitrée par
  l'écran ; double conflit montré par **QA-08**, demande Q-8) ; MC14-Q-3 (propositions de modification et de changement
  d'état après le refus : réussies). QA-07 rejouée : toujours présente. Q-7 « répondue ».
- 2026-10-01T01:39Z : avant poussée : `npm run verify` vert sur `cde9ca3` + travaux de Q (2 190 tests unitaires et d'intégration
  réussis, 29 ignorés ; 90 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de
  `550dcc4` (coordination, `docs/` seulement). Suite Q avec trousseau : échecs attendus QA-04, QA-07, QA-08 (échecs
  réels relus avec `QA_PREUVE=1`) ; le reste réussit.
- 2026-10-01T07:33Z : **LIV-20261001-0230-Q reçu** (revue MC15-Q : levée). Assemblage `96e1642` (contient `45e3c65`) fusionné. Fait :
  MC15-Q-1 (QA-07 et QA-08 réussissent avec et sans `QA_PREUVE=1` : marques retirées, closes, Q-7 et Q-8 « traitées ») ;
  MC15-Q-2 (parcours : exactement une carte ; QA-08 devient deux gardes, « mine » et « theirs ») ; MC15-Q-3 (T3b, RJ2t,
  RJ2c, T3e joués à deux postes : **QA-09** et **QA-10**, anomalies connues, demandes Q-9 et Q-10). Non fait :
  hébergement du point sur ce poste ; aperçu MPX (après la prochaine intégration de R).
- 2026-10-01T07:45Z : avant poussée : `npm run verify` vert sur `96e1642` + travaux de Q (2 202 tests unitaires et d'intégration
  réussis, 29 ignorés ; 91 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de
  `b5340b1` (coordination, `docs/` seulement). Suite Q (propositions) avec trousseau : 4 réussis (parcours, QA-07,
  deux gardes QA-08), échecs attendus QA-09 et QA-10 (×3).
- 2026-10-01T10:04Z : **LIV-20261001-0910-Q reçu** (revue MC16-Q : levée). Assemblage `79f6d36` fusionné. Fait : QA-09, QA-10 RJ2t et
  RJ2c closes (gardes ; QA-09 en garde stricte, MC16-Q-2 ; branche « divergences » retirée de QA-07) ; QA-10 T3e mise à
  jour (objet de A signalé sur B, seul choix « prendre acte ») ; **QA-11** (MC16-K-1, FB1) inscrite, demande Q-11 ;
  QA-08 : gardes « manual » et « acknowledge » ajoutées (MC16-Q-3) ; **MC16-Q-4 fait** : point hébergé par
  l'application de A (`point-sur-ce-poste.spec.ts`), réussi.
- 2026-10-01T10:13Z : avant poussée : `npm run verify` vert sur `79f6d36` + travaux de Q (2 227 tests unitaires et d'intégration
  réussis, 29 ignorés ; 91 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Suite Q avec
  trousseau : échecs attendus QA-04, QA-10 T3e, QA-11 (échecs réels relus avec `QA_PREUVE=1`) ; le reste réussit.
- 2026-10-01T11:54Z : **LIV-20261001-1200-Q reçu** (revue MC17-Q : levée). Assemblage `6221106` fusionné. Fait : QA-11 close (garde) ;
  QA-10 T3e complétée (message LK12 « objet(s) du point absent(s) de ce poste ») ; intitulé de QA-07 corrigé
  (MC17-Q-2) ; **MPX (MC17-Q-5)** : ce que j'attendais était l'**import** de R (lot R6), joué sur un fichier exigeant
  (`import-mpx.spec.ts` : « ; », mois/jour/année, séparateur « . », date ambiguë, jalon) : réussi, dates exactes ;
  **QA-12** (MC17-K-1) reproduite par une migration de méthode, demande Q-12.
- 2026-10-01T12:03Z : avant poussée : `npm run verify` vert sur `6221106` + travaux de Q (2 268 tests unitaires et d'intégration
  réussis, 30 ignorés ; 93 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Suite Q
  (propositions, MPX) : échecs attendus QA-10 T3e et QA-12 (relus avec `QA_PREUVE=1`) ; le reste réussit.
- 2026-10-01T13:27Z : **LIV-20261001-1330-Q reçu** (revue MC18-Q : levée). Assemblage `dc65187` fusionné.
- 2026-10-01T13:30Z : **passage 13** (`dc65187`). Fait : `HOME` et `XDG_*` redirigés pour tout parcours Electron de Q (consigne 6 ;
  vérifié) ; QA-12 en deux attendus (QA-12a écart d'état de X signalé, QA-12b statut de la proposition), arbitrage sans
  erreur levée (MC18-Q-2), rejouée : LK13 lève une partie, les deux attendus restent en échec, marqués ; MPX : colonne
  « Durée » lue (MC18-Q-5) ; passage § 14 corrigé (MC18-Q-4) ; Q-12 « répondue ». Choix réversible, à revoir : la
  condition « l'écart reste signalé » est jugée sur l'état de X, un conflit ouvert, ou un compte rendu de B qui dit plus
  que les nombres d'opérations.
- 2026-10-01T13:39Z : avant poussée : `npm run verify` vert sur `dc65187` + travaux de Q (2 311 tests unitaires et d'intégration
  réussis, 30 ignorés ; 94 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Suite Q
  (propositions QA-12, MPX, point hébergé) : échecs attendus QA-12a et QA-12b ; le reste réussit.
- 2026-10-01T15:03Z : **LIV-20261001-1500-Q reçu** (revue MC19-QNG : levée sous réserves). Assemblage `20825d9` fusionné.
- 2026-10-01T15:07Z : passage 14 (compte rendu écrit à cette heure) : QA-12 et QA-10 closes (marques retirées, gardes ; QA-12a exige
  le texte exact de l'écart, MC19-Q-2) ; « 0d » du jalon MPX vérifié (MC19-Q-3) ; `XDG_RUNTIME_DIR` redirigé sans
  trousseau (MC19-Q-4) ; `npm_config_cache` redirigé (consigne 6) ; coquille du passage corrigée (MC19-Q-6) ; Q-10 et
  Q-12 « traitées ». Vérifié : suite Q avec trousseau, 31 réussis, 1 échec attendu (QA-04).
- 2026-10-01T15:16Z : avant poussée : `npm run verify` vert sur `20825d9` + travaux de Q (2 331 tests unitaires et d'intégration
  réussis, 30 ignorés ; 95 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de
  `1fbe638` (coordination, `docs/` seulement).
- 2026-10-01T16:50Z : **LIV-20261001-1650-Q reçu** (revue MC20-QSNG : levée). Assemblage `d0d6e65` fusionné.
- 2026-10-01T16:54Z : passage 15 (compte rendu écrit à cette heure) : MC20-Q-1 (QA-12a : expression régulière sur la phrase entière ;
  registre précisé), MC20-Q-2 (décomptes rectifiés : 31 tests conformes dont 1 échec attendu, et non « 31 réussis, 1
  échec attendu »), MC20-Q-4 (import inutilisé retiré). Vérifié sur `d0d6e65` : suite Q complète avec trousseau, 31
  tests conformes dont 1 échec attendu (QA-04), durée 135 s (MC20-Q-3), aucun dossier temporaire laissé.
- 2026-10-01T17:02Z : avant poussée : `npm run verify` vert sur `d0d6e65` + travaux de Q (2 349 tests unitaires et d'intégration
  réussis, 30 ignorés ; 95 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de
  `6ee17da` (coordination, `docs/` seulement).
- 2026-10-01T18:36Z : **LIV-20261001-1835-Q reçu** (revue MC21-QSNG : levée). Assemblage `5a1d5a5` fusionné.
- 2026-10-01T18:40Z : passage 16 (compte rendu écrit à cette heure) : MC21-Q-1 (QA-12a : nombre borné, `\b1 objet`), MC21-Q-2 (fin
  de partie « . » ou « , »), MC21-Q-3 (`avec-trousseau.sh` : jusqu'à 10 essais de `secret-tool store`, 1 s
  d'intervalle) ; registre précisé. Vérifié sur `5a1d5a5` : suite Q complète avec trousseau, 31 tests conformes dont
  1 échec attendu (QA-04), durée 198 s, aucun dossier temporaire laissé.
- 2026-10-01T18:53Z : avant poussée : `npm run verify` vert sur `5a1d5a5` + travaux de Q (2 358 tests unitaires et d'intégration
  réussis, 30 ignorés ; 95 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de
  `a9cf7c8` (coordination, `docs/` seulement).
- 2026-10-01T20:16Z : **LIV-20261001-2015-Q reçu** (revue MC23-Q : levée). Assemblage `7d2622cb` fusionné.
- 2026-10-01T20:20Z : passage 17 (compte rendu écrit à cette heure) : MC23-Q-1 (`avec-trousseau.sh` garde la sortie d'erreur du
  dernier essai de `secret-tool` et l'affiche à l'abandon ; essai avec un `secret-tool` simulé en échec : message et
  erreur affichés, code de sortie 1, dossier temporaire retiré). Vérifié sur `7d2622c` : suite Q complète avec
  trousseau, 31 tests conformes dont 1 échec attendu (QA-04), durée 187 s.
- 2026-10-01T20:32Z : avant poussée : `npm run verify` vert sur `7d2622c` + travaux de Q, lancé avec HOME, XDG_*, TMPDIR et
  `npm_config_cache` redirigés vers un dossier temporaire retiré ensuite (2 370 tests unitaires et d'intégration
  réussis, 34 ignorés ; 95 e2e) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de
  `657dceb` (coordination, `docs/` seulement).
- 2026-10-01T21:30Z : **LIV-20261001-2130-Q reçu** (revue MC24-Q : levée). Assemblage `c194e8b1` fusionné.
- 2026-10-01T21:34Z : passage 18 (compte rendu écrit à cette heure) : MC24-Q-1 (dossier du lanceur à chemin court
  `/tmp/pos-q-XXXXXX` ; refus avec message si le chemin du socket du trousseau risque d'être coupé) ; MC24-Q-2 (partie
  interne refusée sans le dossier du lanceur ; `secret-tool.err` dans ce dossier ; essai avec `POS_QA_TROUSSEAU=1`
  posé : refus, rien écrit à la racine). Vérifié sur `c194e8b` : suite Q complète avec trousseau, 31 tests conformes
  dont 1 échec attendu (QA-04), 168 s ; aucun dossier ni socket laissé dans `/tmp`.
- 2026-10-01T21:45Z : avant poussée : `npm run verify` vert sur `c194e8b` + travaux de Q, HOME, XDG_*, TMPDIR et
  `npm_config_cache` redirigés (2 373 tests unitaires et d'intégration réussis, 34 ignorés ; 95 e2e) ;
  `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de `4de4d807` (coordination).
- 2026-10-01T22:24Z : **LIV-20261001-2225-Q reçu** (revue MC25-Q : levée). Assemblage `2ffbfbfc` fusionné.
- 2026-10-01T22:29Z : passage 19 (compte rendu écrit à cette heure) : MC25-Q-1 (`TMPDIR` redirigé dans le dossier du lanceur) ;
  MC25-Q-2 (passage interrompu : le lanceur arrête le passage qu'il a lancé, par son numéro, attend sa fin, retire le
  dossier ; essai : arrêt TERM du groupe du lanceur après 10 s, code 130, aucun `/tmp/pos-q-*` ni processus restant ;
  un premier essai, sans attente de la fin du passage, laissait le dossier : corrigé). Vérifié sur `2ffbfbfc` : suite Q
  complète avec trousseau, 31 tests conformes dont 1 échec attendu (QA-04), 176 s.
- 2026-10-01T22:41Z : avant poussée : `npm run verify` vert sur `2ffbfbf` + travaux de Q, HOME, XDG_*, TMPDIR et
  `npm_config_cache` redirigés (2 393 tests unitaires et d'intégration réussis, 34 ignorés ; 95 e2e) ;
  `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41) ; fusion de `6584967` (coordination).
- 2026-10-01T23:58Z : **LIV-20261001-2355-Q reçu** (revue MC26-Q : levée sous réserves). Assemblage `87765063` fusionné.
- 2026-10-02T00:06Z : passage 20 (compte rendu écrit à cette heure) : MC26-Q-1 (la partie interne est lancée par `setsid`
  dans son propre groupe ; le `trap` du lanceur arrête ce groupe par son numéro, attend qu'aucun de ses processus ne vive,
  `KILL` après 15 s, puis retire le dossier). Un premier essai restait sans effet : le `kill` de dash refuse « -- »
  (« Illegal number »), le passage continuait jusqu'au bout : corrigé (numéro de groupe négatif sans « -- »). Essais
  d'interruption (lanceur dans sa propre session, processus relevés par la valeur de `POS_QA_HOME` dans leur
  environnement, 3 s après l'arrêt) : `SIGINT` au groupe du lanceur (Ctrl+C) pendant le parcours à deux postes, 25 s
  après le départ (Electron en cours) : code 130 en 2,4 s ; `SIGTERM` au lanceur seul, même parcours : code 130 en 1,8 s ;
  sans Electron (`--list`, 1,5 s) : `SIGINT` au groupe, code 130 en 1,6 s ; `SIGHUP` au lanceur seul, code 130 en 1,4 s.
  Dans les quatre cas : aucun `dbus-daemon`, `gnome-keyring-daemon`, `Xvfb` ni autre processus restant, aucun
  `/tmp/pos-q-*`. Suite Q complète avec trousseau sur `87765063` : « 31 passed (2.4m) », dont 1 échec attendu (QA-04),
  aucun « Expected to fail, but passed », sortie 0. MC26-Q-2 : noté.
- 2026-10-02T00:21Z : avant poussée : `npm run verify` vert sur `87765063` + travaux de Q, HOME, XDG_*, TMPDIR et
  `npm_config_cache` redirigés (2 421 tests unitaires et d'intégration réussis, 34 ignorés ; 96 e2e réussis, 1 ignoré) ;
  `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Un premier `verify` (00:05Z), avec le dossier
  redirigé sous le dossier de travail de la session (chemin long), s'arrêtait au lancement d'Electron (93 e2e en échec) :
  rejoué avec un dossier court sous `/tmp`, retiré ensuite.
- 2026-10-02T01:21Z : **LIV-20261002-0119-Q reçu** (revue MC27-Q : levée). Assemblage `b4ddbcc8` fusionné.
- 2026-10-02T01:32Z : passage 21 (compte rendu écrit à cette heure, heures désormais tronquées à la minute, MC27-Q-1) :
  MC27-Q-2 (limite écrite dans l'en-tête du lanceur : un arrêt forcé `kill -9` du lanceur laisse le passage continuer,
  dossier compris ; commentaire seul, aucun changement de comportement). Avant poussée : `npm run verify` vert sur
  `b4ddbcc8` + travaux de Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 421 tests unitaires et d'intégration
  réussis, 34 ignorés ; 96 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41).
- 2026-10-02T02:19Z : **LIV-20261002-0217-Q reçu** (revue MC28-Q : levée). Assemblage `6e3e7a9b` fusionné.
- 2026-10-02T02:46Z : passage 22 (compte rendu écrit à cette heure) : MC28-Q-1 (`arbitrerTout` reçoit le nombre de conflits ouverts
  lu par l'API et attend que l'écran affiche ce nombre de cartes avant de compter ; `QA-07 garde` vérifie d'abord le
  refus sur B et un seul conflit ouvert, puis que l'écran en arbitre exactement 1). Essai répété sur `6e3e7a9b` : parcours
  à deux postes avec trousseau 5 fois de suite (02:20Z à 02:24Z), « 13 passed » à chaque fois, sortie 0 ; puis
  `-g "QA-07 garde" --repeat-each=10` : « 10 passed (46.3s) ». MC28-Q-2 (facultatif, fait) : le lanceur écrit au départ,
  sur la sortie d'erreur, « Passage : groupe <numéro>, dossier <chemin> » et le remède d'un arrêt forcé. Suite Q
  complète avec trousseau : « 31 passed (2.4m) » dont 1 échec attendu (QA-04), sortie 0 ; aucun `/tmp/pos-q-*` restant.
  Avant poussée (02:28Z à 02:38Z) : `npm run verify` vert sur `6e3e7a9b` + travaux de Q, HOME, XDG_*, TMPDIR et
  `npm_config_cache` redirigés (2 422 tests unitaires et d'intégration réussis, 34 ignorés ; 96 e2e réussis, 1 ignoré) ;
  `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41).
- 2026-10-02T03:11Z : **LIV-20261002-0310-Q reçu** (revue MC29-Q : levée, aucune relance ; MC29-Q-1 et MC29-Q-2 notés). Assemblage `c29515d3` fusionné.
- 2026-10-02T03:21Z : avant poussée (03:12Z à 03:21Z) : `npm run verify` vert sur `c29515d3` + travaux de Q, HOME, XDG_*,
  TMPDIR et `npm_config_cache` redirigés (2 422 tests unitaires et d'intégration réussis, 34 ignorés ; 96 e2e réussis,
  1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Q reste disponible.
- 2026-10-02T11:33Z : **LIV-20261002-1135-Q reçu** (lot de contrat K-14, `recordingShares`). Assemblage `270fedef` fusionné.
- 2026-10-02T11:49Z : passage 23 (compte rendu écrit à cette heure) : balayage des droits (`droits-balayage.spec.ts`) : classe
  « non livrée (UNSUPPORTED) » limitée à la liste fermée importée du contrat (`RECORDING_SHARE_CAPTURED_METHODS` +
  `RECORDING_SHARE_READ_METHODS`, aucune liste recopiée) ; toute autre méthode `UNSUPPORTED` reste « autre » et fait
  échouer le balayage. Rejoué sur `270fedef` (11:34Z, hors `verify`) : « 2 passed (38.4s) » ; compte sans attribution :
  258 refusées, 16 non livrées (les 16 `recordingShares.*`), 11 non sondées, aucun suspect ; droits mêlés : 187 refusées,
  42 exécutées (Alpha seulement), 29 autres, 11 non sondées, 16 non livrées, aucune fuite. Mutation (liste privée de son
  premier élément, remise ensuite) : « 1 failed », `autre (UNSUPPORTED) — recordingShares.setAuthorization`.
  Avant poussée (11:36Z à 11:48Z) : `npm run verify` vert sur `270fedef` + travaux de Q, HOME, XDG_*, TMPDIR et
  `npm_config_cache` redirigés (2 486 tests unitaires et d'intégration réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré) ;
  `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41).
- 2026-10-02T12:03Z : correction de la chronologie du passage 23 : la fusion faite après le `verify` de 11:48Z (assemblage
  `107c7ce1`, 10 fichiers dont du code d'import) a été poussée sans nouveau `verify` (commit `35f4140e`, fusion
  poussée à 11:49Z). `verify` rejoué ensuite sur la tête poussée (11:49Z à 12:02Z), mêmes redirections : vert
  (2 508 tests unitaires et d'intégration réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` :
  0 bloquant, 42 « à examiner ». Balayage des droits rejoué sur cette tête : « 2 passed », mêmes classes.
- 2026-10-02T13:27Z : **LIV-20261002-1330-Q reçu** (revue MC31-Q : levée ; relances MC31-Q-1, MC31-Q-3). Assemblage `2d5ef560` fusionné.
- 2026-10-02T13:29Z : passage 24 (compte rendu écrit à cette heure) :
  - **Suite datée (MC31-Q-1, choix réversible de la coordination, R-42), inscrite le 2026-10-02** : à la livraison des
    gestionnaires `recordingShares.*` par M, Q retire l'exemption « non livrées » de `tests/qualite/droits-balayage.spec.ts`
    (`NON_LIVREES` supprimée ; toute méthode `UNSUPPORTED` refait échouer le balayage). Rappel écrit aussi au-dessus de
    `NON_LIVREES` dans le test. État sur `2d5ef560` : gestionnaires non livrés (balayage rejoué : « 2 passed » ; compte
    sans attribution 260 refusées, 16 non livrées, 11 non sondées ; droits mêlés 187 refusées, 43 exécutées, 30 autres,
    11 non sondées, 16 non livrées, aucune fuite).
  - **Correction (MC31-Q-3)** de l'entrée de 12:03Z : la fusion poussée à 11:49Z sans nouveau `verify` est le commit de
    fusion **`bbe2a5c`** (fusion de `107c7ce1` dans Q) ; `35f4140e`, cité à tort, est son parent (commit propre du passage 23).
- 2026-10-02T13:38Z : avant poussée (13:29Z à 13:38Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur
  `2d5ef560` + travaux de Q (tête poussée, aucune fusion ensuite), HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés
  (2 525 tests unitaires et d'intégration réussis, 34 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` :
  0 bloquant, 42 « à examiner » (CH-41).
- 2026-10-02T16:26Z : **LIV-20261002-1700-Q reçu** (gestionnaires `recordingShares.*` de M intégrés ; appliquer MC31-Q-1). Assemblage `c90a02bf` fusionné.
- 2026-10-02T17:23Z : **LIV-20261002-1800-Q reçu** (revue MC35-Q : levée sous réserves ; relance MC35-Q-1). Assemblage `64b33c0a` fusionné.
- 2026-10-02T17:24Z : **entrée du passage 25, écrite à cette heure (MC35-Q-1)**. Elle manquait : dans la commande du
  passage 25, le contrôle « tête de coordination déjà fusionnée » (`git merge-base --is-ancestor`) a échoué (la tête
  avait avancé à `13bfa7fa`) et, chaîné par `&&`, a empêché l'écriture de cette entrée ; le commit `b112a60` est parti sans
  elle, et mon compte rendu l'a dite consignée à tort. Résultats du passage 25, relevés à leur heure dans la sortie des
  commandes (non consignés alors) :
  - Changement : exemption « non livrées » retirée de `tests/qualite/droits-balayage.spec.ts` (`NON_LIVREES` et son
    import supprimés) ; toute méthode `UNSUPPORTED` est « autre » et fait échouer le balayage du compte sans attribution.
  - Balayage rejoué sur `c90a02bf`, 16:27Z (`sh tests/qualite/avec-trousseau.sh droits-balayage`) : « 2 passed (29.0s) ».
    Compte sans attribution : 276 refusées, 11 non sondées, aucun suspect ; **les 16 `recordingShares.*` : 16 refusées**.
    Responsable d'Alpha seulement (objets de Beta) : 198 refusées, 47 exécutées, 31 autres, 11 non sondées, aucune fuite,
    aucune écriture hors Alpha ; **les 16 `recordingShares.*` : 11 refusées, 4 exécutées** (lectures `authorization`,
    `grants`, `list`, `received`, sur Alpha permis), **1 « autre (VALIDATION) »** (`requestGrant`) ; aucune
    `UNSUPPORTED` dans les deux balayages.
  - Avant la poussée de 16:37Z : `npm run typecheck` sans erreur, `npm run verify` vert de 16:27Z à 16:36Z sur `c90a02bf` +
    travaux de Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 569 tests unitaires et d'intégration réussis,
    34 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` à 16:36Z : 0 bloquant, 42 « à examiner ».
    La fusion de `13bfa7fa` (seul `docs/coordination/LIVRAISONS.md`) a ensuite été poussée sans nouveau `verify`.
  - Correction de méthode : le contrôle de la tête est désormais fait seul, avant l'écriture, et son échec arrête tout.
- 2026-10-02T17:33Z : avant poussée : balayage rejoué sur `64b33c0a` (17:24Z) : « 2 passed (14.2s) », mêmes classes
  (compte sans attribution : 276 refusées, 11 non sondées, les 16 `recordingShares.*` refusées ; responsable d'Alpha :
  198 refusées, 47 exécutées, 31 autres, 11 non sondées ; les 16 : 11 refusées, 4 exécutées, 1 « autre (VALIDATION) »).
  `npm run typecheck` sans erreur ; `npm run verify` vert de 17:24Z à 17:33Z sur `64b33c0a` + travaux de Q, HOME, XDG_*,
  TMPDIR et `npm_config_cache` redirigés (2 585 tests unitaires et d'intégration réussis, 34 ignorés ; 97 e2e réussis,
  1 ignoré) ; `check-overlaps --chantier Q` à 17:33Z : 0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée seule
  ensuite : `af86ecda` (seul `docs/coordination/LIVRAISONS.md` en plus), fusionnée après ce commit, sans nouveau `verify`.
- 2026-10-02T17:34Z : correction : l'entrée précédente, datée « 17:34Z », a été écrite à 17:33Z (commit `5a9e5896` à 17:33:58Z) ; heure à lire 17:33Z.
- 2026-10-03T17:41Z : **LIV-20261003-1739-Q reçu** (revue MC36-Q : levée ; relance MC36-P-5, MC36-Q-1 ; balayage à rejouer). Assemblage `255e0d99` fusionné.
- 2026-10-03T17:56Z : passage 26 (compte rendu écrit à cette heure) :
  - **MC36-P-5** : `launchAvecCoffre` (`tests/qualite/aides.ts`) arrête et attend Electron quand son propre démarrage
    échoue (délai de 30 s, arrêt de l'application, échec de `connectOverCDP` ou de la page) avant de propager l'erreur ;
    `close` réutilise le même arrêt (sans attente si le processus est déjà sorti). Les quatre appelants à deux postes
    (`equipeDeuxPostes`, `equipe-deux-instances`, `point-sur-ce-poste`, `roles-projet-equipe`) ferment le premier poste
    si le second ne démarre pas. Essai temporaire (spec retirée ensuite) : `connectOverCDP` remplacé par un échec simulé :
    rejet propagé, aucun processus du bac à sable vivant 2 s après (« 1 passed »). **Limite** : la même mutation sans
    l'arrêt ajouté donne aussi 0 processus après 2 s (Electron, encore vivant aussitôt après le rejet, sort de lui-même sur
    ce chemin, cause non établie) : l'essai ne discrimine pas ; le chemin du délai de 30 s n'est pas reproduit.
  - **MC36-Q-1** : l'heure de l'entrée « avant poussée » du 2026-10-02 est corrigée dans son titre même (17:33Z) ; la
    ligne de correction est gardée en trace.
  - Balayage des droits rejoué sur `255e0d99` (dans la suite Q complète, 17:43Z à 17:46Z) : compte sans attribution 276
    refusées, 11 non sondées, aucun suspect, les 16 `recordingShares.*` refusées ; responsable d'Alpha 198 refusées,
    47 exécutées, 31 autres, 11 non sondées, aucune fuite ; les 16 : 11 refusées, 4 exécutées, 1 « autre (VALIDATION) » ;
    aucune `UNSUPPORTED`. Classes inchangées malgré le code ajouté par K et M.
  - Suite Q complète avec trousseau : « 31 passed (2.3m) », dont 1 échec attendu (QA-04), sortie 0, aucun `/tmp/pos-q-*`.
  - Avant poussée (17:46Z à 17:56Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur `255e0d99` + travaux de
    Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 621 tests unitaires et d'intégration réussis, 34 ignorés ;
    97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée
    seule à 17:56Z : `255e0d99`, déjà fusionnée.
- 2026-10-03T19:35Z : **LIV-20261003-1935-Q reçu** (revue MC38-Q : levée ; MC38-Q-1 à Q-4 informations ; balayage à rejouer). Assemblage `aacc2244` fusionné.
- 2026-10-03T19:49Z : passage 27 (compte rendu écrit à cette heure) :
  - **MC38-Q-1, limite reprise et retirée** : la limite écrite au passage 26 (« la mutation donne aussi 0 processus »)
    était fausse et venait de ma méthode de relevé (processus repérés par `PROJECT_OS_USER_DATA` dans leur environnement :
    le relevé a même donné 0 processus au moment de l'échec dans un essai, donc rien à suivre). Relevés désormais par
    numéro, comme descendants du processus de test : l'essai discrimine.
  - **MC38-Q-2** : garde versionnée `tests/qualite/demarrage-manque.spec.ts` (hors `verify`, sans trousseau) :
    `connectOverCDP` remplacé à l'exécution par un échec (sans modifier `aides.ts`), descendants relevés par numéro au
    moment de l'échec, puis : erreur propagée, processus principal arrêté avant le retour, tous sortis en 5 s au plus.
    Sur `aacc2244` : 3 passages, « 1 passed » chacun (4, 5, 4 processus relevés). Mutation (`await arreter()` retiré du
    chemin d'échec, remis ensuite) : 2 passages, « 1 failed » chacun, 3 processus survivants ; aucun Electron, démon ni
    `/tmp/pos-q-*` restant après les essais.
  - **MC38-Q-4** : `arreter()` envoie SIGKILL de secours si le processus n'est pas sorti 10 s après SIGTERM.
  - **MC38-Q-3 et balayage** : rejoué sur `aacc2244` (suite Q complète, 19:37Z à 19:39Z) : compte sans attribution 276
    refusées, 11 non sondées, aucun suspect, les 16 `recordingShares.*` refusées ; responsable d'Alpha 198 refusées,
    47 exécutées, 31 autres, 11 non sondées, aucune fuite ; les 16 : 11 refusées, 4 exécutées, 1 « autre (VALIDATION) » ;
    aucune `UNSUPPORTED`. `sync.operationState` est « toujours permise » : écartée du balayage par conception, examinée à
    la lecture de son texte de catalogue (aucun contenu ni paramètre).
  - Suite Q complète avec trousseau : « 32 passed (2.2m) » (nouvelle garde comprise), dont 1 échec attendu (QA-04),
    sortie 0.
  - Avant poussée (19:39Z à 19:49Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur `aacc2244` + travaux de
    Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 661 tests unitaires et d'intégration réussis, 34 ignorés ;
    97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée
    seule à 19:49Z : `5db53ba0` (seul `docs/coordination/LIVRAISONS.md` en plus), fusionnée après ce commit, sans nouveau
    `verify`.
- 2026-10-03T21:22Z : **LIV-20261003-2120-Q reçu** (revue MC40-Q : levée ; MC40-Q-3 à consigner, MC40-Q-2 différée). Assemblage `0789d891` fusionné.
- 2026-10-03T21:33Z : passage 28 (compte rendu écrit à cette heure) :
  - **MC40-Q-3** : la réception de K dans le cycle de synchronisation (K-20 (a)) n'est pas une méthode du pont : elle est
    hors du balayage des capacités par construction (non sondée par Q). Les dates obligatoires de M sont exercées par le
    balayage : `recordingShares.setAuthorization` y est sondée avec les deux dates générées depuis le contrat
    (`params.ts`), et refusée (balayage du passage 27 sur `aacc2244`).
  - **MC40-Q-2** : relecture à la main de `sync.operationState` sous sa forme `{ createdId }` différée au passage qui suivra
    l'intégration de K `6835ace`, annoncée par la coordination. MC40-Q-1 : noté.
  - Avant poussée (21:22Z à 21:32Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur `0789d891` + travaux de
    Q (fiche seule), HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 664 tests unitaires et d'intégration réussis,
    34 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête
    contrôlée seule ensuite : `c61860ac` (seul `docs/coordination/LIVRAISONS.md` en plus), fusionnée après ce commit, sans
    nouveau `verify`.
- 2026-10-03T22:15Z : **LIV-20261003-2220-Q reçu** (K `6835ace` intégré ; MC40-Q-2 due). Assemblage `73be4568` fusionné.
- 2026-10-03T22:26Z : passage 29 (compte rendu écrit à cette heure) : **MC40-Q-2** : `sync.operationState` relue à la main sous sa
  forme `{ createdId }` sur `73be4568` : contrat (`contracts/api/sync.ts`, union stricte `{ id } | { createdId }`),
  catalogue (`catalog.ts:506-510`, « toujours permise », lecture : « aucun contenu ni paramètre, aucune donnée d'un
  projet »). Ce qu'un autre compte du même poste peut lire (MC40-K-4) : l'identifiant de l'opération locale qui a créé
  l'entité, son état et son dernier refus, pour un identifiant d'entité qu'il connaît déjà ; aucun contenu. Sonde réelle
  (spec temporaire, retirée ; poste sans point configuré) : Bob, sans droit, reçoit pour l'objet de Camille
  `{ id, state: "unknown", refusal: null }`, la même forme que pour un identifiant inexistant, et `items.get` du même
  objet lui est refusé (`FORBIDDEN`). Limite : sans point configuré, aucune opération n'est captée (état `unknown`) ; le cas
  « en attente » ou « refusée » sur un poste d'équipe n'est pas sondé par Q (relevé par le relecteur de K, Y8). Aucune
  anomalie retenue : choix antérieur « toujours permise » de K, le journal du poste montrant déjà ces opérations.
  Avant poussée (22:16Z à 22:25Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur `73be4568` + travaux de Q
  (fiche seule), HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 674 tests unitaires et d'intégration réussis,
  34 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête
  contrôlée seule ensuite : `19a0a170` (seul `docs/coordination/LIVRAISONS.md` en plus), fusionnée après ce commit, sans
  nouveau `verify`.
- 2026-10-04T13:31Z : **LIV-20261004-1335-Q reçu** (recette Windows : RW-Q-1, RW-Q-2). Assemblage `1ad93e86` fusionné.
- 2026-10-04T13:46Z : passage 30 (compte rendu écrit à cette heure ; recette Windows du propriétaire, corrections d'après le constat,
  **non rejouées sous Windows**) :
  - **RW-Q-1** : `sA.root.split('/').pop()` remplacé par `basename(sA.root)` (`node:path`) dans `tests/qualite/aides.ts`
    (`equipeDeuxPostes`), `equipe-deux-instances.spec.ts` et `roles-projet-equipe.spec.ts`. Preuve de la cause sous Linux
    avec `path.win32` : pour `C:\Users\x\AppData\Local\Temp\pos-e2e-abc`, l'ancienne expression rend tout le chemin,
    `win32.basename` rend `pos-e2e-abc`, et `win32.join(racine, '..', nom + '-point')` rend
    `C:\Users\x\AppData\Local\Temp\pos-e2e-abc-point`. Recherche des autres suppositions POSIX dans `tests/qualite` :
    plus aucun `split('/')` ; restent `demarrage-manque.spec.ts` (`/proc`, ignoré hors Linux par `test.skip`, choix
    explicite et non un affaiblissement : le relevé des processus n'existe que là) et `avec-trousseau.sh` (lanceur
    Linux du trousseau, `sh`, hors Windows par nature) ; `playwright.config.ts` redirige HOME et XDG_* sous `tmpdir()`,
    sans effet nuisible sous Windows.
  - **RW-Q-2** : après un redémarrage sur l'espace déjà ouvert, `import-utf16` (QA « LE avec BOM ») et
    `parcours5-extension` attendent l'aide `espaceRouvert(page)` avant le premier appel à l'API : navigation de l'espace
    visible (30 s au plus). Signal fiable : `App.tsx` ne rend `WorkspaceLayout`, qui porte cette navigation, que lorsque
    `workspace.current` (ou l'événement `workspace.changed`) donne un espace ouvert, et garde l'écran de chargement tant
    que la réouverture du démarrage n'est pas finie (`startup.reopening`). Aucun délai fixe. Les autres relances de la
    suite partent d'un bac à sable neuf (`sauvegarde-equipe` : `s2`) et ne rouvrent pas d'espace.
  - Vérifié sous Linux sur `1ad93e86` : suite Q complète avec trousseau (13:33Z à 13:35Z) : « 32 passed (2.4m) », dont 1
    échec attendu (QA-04), sortie 0. Balayage des droits dans la même suite : compte sans attribution 276 refusées,
    11 non sondées, les 16 `recordingShares.*` refusées ; responsable d'Alpha 198 refusées, 47 exécutées, 31 autres,
    11 non sondées ; aucune `UNSUPPORTED`.
  - **Reste à vérifier sous Windows** (propriétaire) : relance de `equipe-deux-instances`, `propositions-deux-postes` et
    `roles-projet-equipe` (16 essais : plus de chemin `C:\…\C:\…`), puis de `import-utf16` et `parcours5-extension`
    (plus de `WORKSPACE_NOT_OPEN` après redémarrage) ; QA-04 reste attendu en échec ; `demarrage-manque` y sera ignoré.
  - Avant poussée (13:35Z à 13:45Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur `1ad93e86` + travaux de
    Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 733 tests unitaires et d'intégration réussis, 35 ignorés ;
    97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée
    seule à 13:45Z : `1ad93e86`, déjà fusionnée.
- 2026-10-04T14:23Z : **LIV-20261004-1425-Q reçu** (revue MC55-Q : levée sous réserves ; MC55-Q-1, Q-2, Q-5). Assemblage `8008ee9b` fusionné.
- 2026-10-04T14:37Z : passage 31 (compte rendu écrit à cette heure) :
  - **MC55-Q-2** : la suite Q du passage 30 (13:33Z à 13:35Z, « 32 passed ») portait bien sur **`1ad93e86` + travaux de
    Q** (modifications RW-Q-1 et RW-Q-2 présentes dans l'arbre, application reconstruite par `node scripts/build.mjs`
    avant le passage), non commitées à ce moment, puis commitées sans changement en `6cedd2d`.
  - **MC55-Q-5** (choix R-42, réversible) : nouvelle aide `arreterProcessus(proc)` dans `tests/qualite/aides.ts`
    (SIGTERM par numéro, SIGKILL de secours après 10 s, attente de `exit`), partagée par `launchAvecCoffre` et par le point
    (`startPoint` rend `stop()`) ; les `finally` de `equipeDeuxPostes`, `equipe-deux-instances` et `roles-projet-equipe`
    attendent `await point?.stop()` au lieu de `point?.proc.kill()`.
  - **MC55-Q-1, les 16 essais à deux postes, exécution vérifiable** : tête `8008ee9b` + travaux de Q (correction RW-Q-1
    comprise, plus MC55-Q-5), application reconstruite ; environnement : Linux, trousseau réel (`gnome-keyring-daemon`,
    `secret-tool`, `dbus-run-session` présents, `/usr/bin`), lanceur de Q ; commande exacte (14:24Z à 14:25Z) :
    `sh tests/qualite/avec-trousseau.sh equipe-deux-instances roles-projet-equipe propositions-deux-postes` ; sortie 0,
    « 16 passed (56.1s) », 16 « ✓ », aucun ignoré, aucun « ✘ » : `equipe-deux-instances` (1), `propositions-deux-postes`
    (13 : parcours principal, QA-07, QA-08 ×4, QA-09, QA-10 ×3, QA-11, QA-12a, QA-12b), `roles-projet-equipe` (2 : dont
    QA-06). Le chemin du dossier du point passe par `basename` dans ces trois fichiers. Vérification sous Windows : à la
    prochaine recette du propriétaire.
  - Suite Q complète avec trousseau (14:25Z à 14:27Z) : « 32 passed (2.1m) », dont 1 échec attendu (QA-04), sortie 0 ;
    aucun `/tmp/pos-q-*` restant. MC55-Q-3, MC55-Q-4 : notés.
  - Avant poussée (14:27Z à 14:36Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur `8008ee9b` + travaux de
    Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 738 tests unitaires et d'intégration réussis, 36 ignorés ;
    97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée
    seule ensuite : `c69f5338` (seul `docs/coordination/LIVRAISONS.md` en plus), fusionnée après ce commit, sans nouveau
    `verify`.
- 2026-10-04T15:29Z : **LIV-20261004-1530-Q reçu** (revue MC56-Q : levée ; MC56-Q-1, MC56-Q-4). Assemblage `c1390ca5` fusionné.
- 2026-10-04T15:47Z : passage 32 (compte rendu écrit à cette heure) :
  - **MC56-Q-1** : `startPoint` (`tests/qualite/aides.ts`) arrête et attend le processus du point (`arreterProcessus`)
    quand il ne démarre pas (délai de 30 s, arrêt), avant de propager l'erreur ; le délai est aussi annulé à l'arrêt du
    processus. Limite : ce chemin n'est gardé par aucun essai (le point est construit depuis `src/`, non modifiable par Q).
  - **MC56-Q-4, critère observable sous Windows pour MC55-Q-5** : à la fin d'un passage de la suite qualité qui comprend
    les essais à deux postes, le message « Dossier temporaire du passage non retiré » (de `scripts/run-e2e.mjs`) **ne doit
    pas apparaître**. S'il apparaît, identifier le processus qui tient le fichier avant de l'attribuer au point (MC56-Q-3 :
    auxiliaires de Chromium possibles). Sous Linux, ce passage : 0 occurrence.
  - **MC56-Q-2** (facultatif, fait) : garde versionnée `tests/qualite/arret-processus.spec.ts` (enfants Node contrôlés, sans
    application ni trousseau) : A enfant vivant arrêté et attendu ; B enfant déjà sorti, retour en moins de 1 s ; C enfant qui
    ignore SIGTERM, arrêté par le SIGKILL de secours (sous Linux : signal `SIGKILL`, au moins 9,5 s ; sous Windows, seule la
    fin est vérifiée, `kill()` n'y étant pas interceptable). « 3 passed (10.8s) ». Mutations de `arreterProcessus`, remises
    ensuite : garde « déjà sorti » retirée → B en échec ; SIGKILL de secours retiré → C en échec ; attente de la fin retirée →
    A et C en échec. Un échec laissait l'enfant de C vivant : deux enfants laissés par mes mutations (numéros 948 et 1074)
    arrêtés par leur numéro (`kill -KILL`), et la spec arrête désormais de force, après chaque essai, les enfants qu'elle a
    lancés (mutation « secours » rejouée : « 1 failed », aucun enfant restant). MC56-Q-3, MC56-Q-5 : notés.
  - Suite Q complète avec trousseau sur `c1390ca5` + travaux de Q (15:35Z à 15:37Z) : « 35 passed (2.3m) », dont 1 échec
    attendu (QA-04), sortie 0.
  - Avant poussée (15:37Z à 15:46Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur `c1390ca5` + travaux de
    Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 742 tests unitaires et d'intégration réussis, 36 ignorés ;
    97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée
    seule ensuite : `e028b0b9` (documentation seule : `docs/coordination/LIVRAISONS.md`,
    `docs/qualite/recette-windows-2026-10-04-suites.md`), fusionnée après ce commit, sans nouveau `verify`.
- 2026-10-04T16:14Z : **LIV-20261004-1615-Q reçu** (revue MC57-Q : levée ; MC57-Q-1 à Q-3 facultatives). Assemblage `a020ce17` fusionné.
- 2026-10-04T16:48Z : passage 33 (compte rendu écrit à cette heure ; relances facultatives MC57) :
  - **MC57-Q-1** : l'essai A de `tests/qualite/arret-processus.spec.ts` vérifie aussi que l'arrêt ordinaire suffit (moins
    de 5 s, bien avant le secours de 10 s). Mutation M4 (SIGTERM retiré de `arreterProcessus`) : A en échec.
  - **MC57-Q-2** : essai D : enfant déjà terminé par un signal (`signalCode` « SIGKILL », `exitCode` nul), retour en moins
    de 1 s. Mutation M5 (garde réduite à `exitCode`) : D en échec.
  - **MC57-Q-3** : essai E, chemin de MC56-Q-1 gardé sans toucher `src/` ni `aides.ts` (méthode de la sonde du relecteur) :
    module chargé par `NODE_OPTIONS=--require` dans le seul processus `point.cjs`, qui écrit son numéro puis bloque avant
    `main` ; `startPoint` rejette « point non démarré » (30 s), puis le numéro est sondé par le signal 0 (processus absent
    attendu ; arrêt de force par son numéro si la garde échoue). Mutation M6 (arrêt retiré du `catch` de `startPoint`) :
    E en échec. Coût : environ 30 s par passage de la suite. Fichier seul : « 5 passed (41.1s) » ; aucune mutation n'a
    laissé de processus.
  - **Échec trouvé puis corrigé dans ma garde `demarrage-manque.spec.ts`** : dans la suite complète (16:20Z à 16:23Z,
    « 1 failed, 36 passed »), elle passait après l'essai E dans le même processus de test et relevait le service esbuild
    qu'y laisse `startPoint` (fils direct du processus de test, encore vivant), d'où un échec sans rapport avec Electron.
    Correction : les descendants déjà présents avant le lancement sont écartés du relevé. Vérifié : `arret-processus` et
    `demarrage-manque` ensemble, un seul processus de test : « 6 passed » ; mutation MC36-P-5 (arrêt retiré du chemin
    d'échec de `launchAvecCoffre`) : toujours détectée (« 1 failed »).
  - Suite Q complète avec trousseau sur `a020ce17` + travaux de Q (16:35Z à 16:38Z) : « 37 passed (2.8m) », dont 1 échec
    attendu (QA-04), sortie 0 ; message « Dossier temporaire du passage non retiré » : 0 occurrence.
  - **Reste à vérifier sous Windows** : `arret-processus.spec.ts` (A à E) et l'absence du message ci-dessus.
  - Avant poussée (16:38Z à 16:47Z) : `npm run typecheck` sans erreur ; `npm run verify` vert sur `a020ce17` + travaux de
    Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 743 tests unitaires et d'intégration réussis, 36 ignorés ;
    97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée
    seule ensuite : `9b16d770` (seul `docs/coordination/LIVRAISONS.md` en plus), fusionnée après ce commit, sans nouveau
    `verify`.
- 2026-10-04T18:16Z : **LIV-20261004-1815-Q reçu** (revue MC59-Q : levée ; MC59-Q-1 facultative). Assemblage `5a8826d7` fusionné.
- 2026-10-04T18:31Z : passage 34 (compte rendu écrit à cette heure) : **MC59-Q-1** (facultatif, fait) : les essais B et D de
  `tests/qualite/arret-processus.spec.ts` ont un délai de 15 s (`test.setTimeout`) au lieu de 120 s : une garde
  défaillante, qui attendrait une fin déjà passée, échoue vite et le dit. Mutation M5 (garde réduite à `exitCode`, remise
  ensuite) : D en échec au bout de 15,0 s (« Test timeout of 15000ms exceeded »), 4 autres réussis. Fichier seul sans
  mutation : « 5 passed (41.4s) ». Suite Q complète avec trousseau sur `5a8826d7` + travaux de Q (18:18Z à 18:21Z) :
  « 37 passed (2.9m) », dont 1 échec attendu (QA-04), sortie 0, 0 message « Dossier temporaire du passage non retiré ».
  Restent à vérifier sous Windows : `arret-processus.spec.ts` (A à E ; chemin passé par `NODE_OPTIONS` ; `signalCode` de D)
  et l'absence de ce message. Avant poussée (18:21Z à 18:31Z) : `npm run typecheck` sans erreur ; `npm run verify` vert
  sur `5a8826d7` + travaux de Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 744 tests unitaires et
  d'intégration réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à
  examiner » (CH-41). Tête contrôlée seule à 18:31Z : `5a8826d7`, déjà fusionnée.
- 2026-10-04T19:10Z : **LIV-20261004-1910-Q reçu** (revue MC60-Q : levée, aucune relance ; MC60-Q-1 laissée en l'état, choix R-42 : le délai de 15 s suffit à rendre l'échec rapide). Assemblage `f8bdd1e3` fusionné.
- 2026-10-04T19:21Z : avant poussée (19:11Z à 19:20Z, fiche seule) : `npm run typecheck` sans erreur ; `npm run verify` vert sur
  `f8bdd1e3` + travaux de Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 750 tests unitaires et d'intégration
  réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner »
  (CH-41). Tête contrôlée seule ensuite : `74d4de5d` (seul `docs/coordination/LIVRAISONS.md` en plus), fusionnée après
  ce commit, sans nouveau `verify`. Restent à vérifier sous Windows : `arret-processus.spec.ts` (A à E) et l'absence de
  « Dossier temporaire du passage non retiré ».
- 2026-10-05T06:55Z : **LIV-20261005-0700-Q reçu** (recette Windows : 17 cas à deux postes réussis ; QA-04 à reprendre par l'écran « Réunion source »). Assemblage `f76fbd98` fusionné.
- 2026-10-05T07:13Z : passage 35 (compte rendu écrit à cette heure) : **QA-04 clôturée**. Constat de la coordination exact : M avait
  corrigé l'écran le 2026-09-30 (`cae13ed`, « Réunion source (facultatif) » dans l'onglet « Assistants », qui transmet
  `sourceItemId`), et le test de Q ne choisissait jamais la réunion ; Q ne l'avait pas repris à ses intégrations
  suivantes et a continué d'annoncer « 1 échec attendu (QA-04) » à tort. Correction dans
  `tests/qualite/parcours3-reunion-assistee.spec.ts` : `preparer()` peut choisir la réunion source à l'écran
  (« R-1 — Comité du lundi », les notes remplissent le texte envoyé) ; le test devient « QA-04 garde parcours 3 … », sans
  marque d'échec attendu ; le parcours 3 et le témoin par l'API sont inchangés. Fichier seul, 3 passages : « 3 passed »
  chacun ; la même garde sans choix de la réunion échoue (« toContainText »). `docs/qualite/ANOMALIES.md` : clôture de
  QA-04 (commit de M, essai de Q). Suite Q complète avec trousseau sur `f76fbd98` + travaux de Q (06:58Z à 07:01Z) :
  « 37 passed (3.2m) », **0 échec, 0 échec attendu**, sortie 0, 0 message « Dossier temporaire du passage non retiré ».
  Il ne reste aucune anomalie ouverte au registre de Q. Avant poussée (07:01Z à 07:13Z) : `npm run typecheck` sans
  erreur ; `npm run verify` vert sur `f76fbd98` + travaux de Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés
  (2 750 tests unitaires et d'intégration réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` :
  0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée seule à 07:13Z : `f76fbd98`, déjà fusionnée.
- 2026-10-05T08:22Z : **LIV-20261005-0830-Q reçu** (revue MC66-Q : levée sans réserve ; MC66-Q-1 facultative). Assemblage `6730ecd7` fusionné.
- 2026-10-05T08:35Z : passage 36 (compte rendu écrit à cette heure) : **MC66-Q-1** (facultatif, fait) : `docs/qualite/passage-2026-09-30.md`
  § 16 annoté : retour des `test.fail()` après la correction de QA-04 fait (`73095d4`) ; recherche d'`anomalie(` et de
  `test.fail(` dans `tests/qualite/*.spec.ts` : aucune occurrence. Avant poussée (08:23Z à 08:35Z, documentation seule) :
  `npm run typecheck` sans erreur ; `npm run verify` vert sur `6730ecd7` + travaux de Q, HOME, XDG_*, TMPDIR et
  `npm_config_cache` redirigés (2 760 tests unitaires et d'intégration réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ;
  `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41). Tête contrôlée seule ensuite : `ec39a26f` (seul
  `docs/coordination/LIVRAISONS.md` en plus), fusionnée après ce commit, sans nouveau `verify`.
- 2026-10-05T10:41Z : **LIV-20261005-1015-Q reçu** (information : nouveau chantier U, ergonomie, transfert CH-48 ; fichiers attribués à Q inchangés ; parcours e2e de Q modifiés seulement par autorisation bornée (moment B) ; essais exploratoires de la personnalisation à prévoir après intégration du lot U3). Assemblage `4b345144` fusionné.
- 2026-10-05T10:57Z : avant poussée (10:42Z à 10:57Z, fiche seule) : `npm run typecheck` sans erreur ; `npm run verify` vert sur
  `4b345144` + travaux de Q, HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés (2 762 tests unitaires et d'intégration
  réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré) ; `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner »
  (CH-41). Tête contrôlée seule ensuite : `13ab78e6` (documentation seule en plus), fusionnée après ce commit, sans
  nouveau `verify`.
- 2026-10-05T17:49Z : **LIV-20261005-1740-Q reçu** (lu à 17:25Z ; MC74 information ; MC74-N-2 noté : `avec-trousseau.sh` passe ses
  arguments à la configuration de Q seulement, aucune demande ; décision R-52 notée : estimations en heures ou en cycles,
  recherche d'une bibliothèque éprouvée avant d'écrire une fonction, raison écrite dans la fiche, aucune adoption avant la
  réponse à Q-23). Assemblage `eef4ffcf` fusionné. Avant poussée : premier `npm run verify` (17:27Z à 17:34Z) **rouge** :
  1 essai en échec dans `tests/integration/sync-magasin-espace.test.ts` (fichier de K ; nom de l'essai non relevé, journal
  retiré avec le dossier temporaire avant lecture : limite de ma commande) ; ce fichier seul, 3 passages : « 41 passed,
  1 skipped » chacun ; `verify` rejoué une fois (17:35Z à 17:49Z) : vert (2 844 tests unitaires et d'intégration réussis,
  36 ignorés ; 102 e2e réussis, 1 ignoré). Échec intermittent sous charge, non reproduit : non retenu comme anomalie faute
  de preuve, signalé à la coordination pour K. `check-overlaps --chantier Q` : 0 bloquant, 42 « à examiner » (CH-41).
  HOME, XDG_*, TMPDIR et `npm_config_cache` redirigés. Tête contrôlée seule à 17:49Z : `eef4ffcf`, déjà fusionnée.
- 2026-10-08T10:08Z : passage 37 (compte rendu écrit à cette heure, branche `devin/q-l7-variantes`, base `311cb08`) :
  **variantes L7 N1 à N4 de `.git/devin-parallel/q-l7-materiel.txt`** (N5 horloge non implémenté, réservé au manuel).
  Fait : `coupure-point.spec.ts` (N1 : arrêt du **processus** du point — `point.stop()`, pas l'écran — pendant un
  scénario à deux postes ; « Point injoignable » côté B, 1 opération gardée « pending », nœud conservé ; **nouveau**
  point sur le MÊME `POS_SYNC_DATA` et le MÊME `POS_SYNC_PORT` : même adresse, reprise sans perte dans les deux sens) ;
  `coffre-restart.spec.ts` (N2 : `sync.setToken` + inscription, `secrets.json` du `userData` inspecté — clés
  `sync/point-*`/`sync/node-*`, **aucune valeur en clair** —, fermeture applicative complète puis relance avec le MÊME
  `userData` : `sync.test` et `sync.syncNow` réussis sans ressaisie) ; `droits-propagations.spec.ts` (N3 : retrait de
  toutes les attributions de Lou sur A, propagé : `items.create`, `items.list` et `access.assignments` refusés
  `FORBIDDEN` sur B, 0 capacité accordée ; réattribution propagée : écriture retrouvée de bout en bout) ;
  `reinscription-poste.spec.ts` (N4 : nœud de B retiré de `jetons-des-comptes.json` au point — relu à chaque requête :
  envoi refusé `FORBIDDEN` « Nœud non attribué… inscrivez ce poste. » ; `register` sans `confirm:true` refusé
  `VALIDATION` « Confirmez la réinscription. » ; `register` sous le compte Obs refusé `FORBIDDEN` « appartient au
  compte « Lou »… » ; `register` confirmé sous Lou : NOUVEAU nœud, opération en attente passée « ancien nœud »
  (`local`/`old-node`, `resendable`), jamais renvoyée en silence (`syncNow` : 0 envoyé), renvoyée sur demande
  (`resend`) jusqu'à A). Aides étendues : `startPoint` (port imposé `opts.port`, archive facultative au redémarrage),
  `equipeDeuxPostes` (`point` : `url`, `dir`, `stop()`, `restart()`), `launchAvecCoffre` (`proc` exposé) +
  `attendreFin` (sortie applicative après `page.close()`).
  **Constat N2** : une fermeture qui tue le processus avant le flush du profil laisse le coffre illisible
  (`os_crypt.encrypted_key` dans `Local State` non écrit → nouvelle clé au démarrage suivant, `decryptString` en échec,
  jeton « unreadable ») — reproduction hors test : écriture `safeStorage`, kill dur, relance → échec de
  déchiffrement ; quit propre → déchiffrement réussi. Le test ferme donc par `page.close()` (sortie applicative
  attendue, `attendreFin` → vrai), ce qui correspond à la fermeture réelle par l'utilisateur ; la fragilité d'un kill
  dur est un fait de la plateforme (clé `Local State`), pas un défaut du produit : le coffre refuse alors la lecture
  plutôt que de rendre un faux secret — comportement sain. Non une anomalie Q.
  Vérifié sous Windows (DPAPI natif, pas de trousseau) : `node scripts/build.mjs` ; `npm run typecheck` sans erreur ;
  les 4 variantes « 4 passed (19.1s) » ; non-régression des parcours à deux postes existants
  (`equipe-deux-instances`, `point-sur-ce-poste`, `roles-projet-equipe`, `propositions-deux-postes`,
  `arret-processus`, `demarrage-manque`) : « 22 passed, 1 skipped » — l'ignoré est `demarrage-manque` (relevé
  `/proc`, Linux seulement) ; `arret-processus` (A à E) réussit sous Windows, dont l'assertion `signalCode` restée à
  vérifier. Pas de `verify` (hors consigne). Limites : N4 simule la perte du nœud en éditant le fichier du point
  (équivalent à `leave` côté point, sans appel d'API) ; N2 couvre le coffre DPAPI du même `userData` — la lecture
  croisée depuis une autre session ou un autre poste (refus « autre session ou autre poste » du produit) n'est pas
  rejouée ; N1 vérifie l'état repris par les échanges, pas le contenu binaire du dossier du point.


13 octobre 2026 — Adaptation COORD bornée après ajout des formats de bases :
le libellé de l’assistant est désormais « Fichier à importer ». Les sélecteurs
de tests sont actualisés, assertions conservées : trois occurrences dans
tests/e2e/imports.spec.ts (ancien H clos), une dans tests/qualite/import-utf16.spec.ts
(Q). Revue A/B favorable avant édition, aucun ancien périmètre relancé.
Source et tests backend inchangés ; reprises de la suite Electron et des cinq
cas UTF-16 distinctes du verify9 rouge conservé.

13 octobre 2026 — COORD : QA-03 UTF-16 vise désormais le bloc de limites CSV par son résumé ; la phrase commune seule correspond à deux blocs de formats. Assertions de cardinalité, visibilité et absence de « UTF-16 refusé » conservées. Aucun code produit modifié.

13 octobre 2026 — COORD : le doublon CSV/Imports de l’inventaire est supprimé par FORMATS ; l’écran conserve 31 formats distincts, 40 lignes couvertes et 15 lignes Tableur. Les deux attentes de formats.spec sont réalignées, aucun parcours ni contrôle de fidélité supprimé. QA-03 conserve son assertion d’un seul détail CSV.

2026-11-04 — **Annonce d'ORCH (P-6) : passage accordé à SM-02-STUDIO-REFERENCES** (D-142) pour le fichier neuf `tests/qualite/studio-performance.spec.ts` (banc de mesure du Studio, mission §33), « uniquement » ce fichier.
