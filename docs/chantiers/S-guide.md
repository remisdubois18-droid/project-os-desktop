# Chantier S — Guide utilisateur en français

- **Branche** : `claude/chantier-s-guide` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : transversal (documentation d'utilisation des UC-01 à UC-42 réellement disponibles) ; décision R-39
- **État** : prévu (moment A de la vague 7 : `docs/chantiers/controle/revue-2026-09-30-moment-A-vague7.md`)
- **Dépend de** (lecture seule) : `docs/STATUS.md`, `docs/USE_CASES.md`, les e2e (`tests/e2e/**`) et leurs captures
  (`shot()`, `tests/e2e/app.ts`).

## Principes (décidés)

- **Aucune fonction présentée sans preuve** : chaque fonction porte son état tel que `STATUS.md` le dit (« vérifié sous
  Linux », « Windows non vérifié », « conçu, non disponible ») avec le commit de référence.
- Aucune règle propre à une organisation (la méthodologie Exempleville est un pack facultatif) ; aucun `Expression_Besoin`.
- Langage simple, pour une personne qui n'a jamais vu l'application ; captures tirées des parcours e2e.

## Mission (vague 7)

1. `docs/guide/README.md` (sommaire) et un chapitre par famille : installer et démarrer, espace et sauvegarde, méthodes
   et Studio, projets et vues, phases et jalons, risques et budget, portefeuille, documents et modèles, réunions et
   enregistrements, import, extensions, connecteurs et assistants, comptes et travail en équipe, historique.
2. Captures (`docs/guide/images/**`) produites en lançant les e2e existants, sans les modifier.
3. Relecture finale sur la dernière intégration avant la remise (l'interface change pendant l'échéance).

**Critères** : chaque affirmation renvoie à un état de `STATUS.md` ou à un parcours e2e ; liens valides.

**Hors mission** : aide dans l'application (fichiers d'interface) ; lien depuis `README.md` (coordination).

## Fichiers attribués (seuls modifiables)

- `docs/guide/**` — uniquement hors des fichiers cédés à SCR-G / SCR-A1c le 2026-10-25 (passage accordé par ORCH, P-6 ; chantier à l'arrêt sans commit non intégré sur ces fichiers ; à prévenir à la reprise)
- `docs/chantiers/S-guide.md`

## Demandes au coordinateur

### S-1 — Contradictions de `STATUS.md` relevées en rédigeant le guide
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier S — session session_01GrbmQ9AFKx78FWs2V9C3GX — branche claude/chantier-s-guide — base 7644a5a — 2026-09-30T15:22Z (heure du commit `2203fb9` ; écrite « 16:00Z » par erreur, MC11-S-1)
- Session destinataire : session_01GrbmQ9AFKx78FWs2V9C3GX
- Question exacte : « Pouvez-vous corriger dans `STATUS.md` les contradictions listées dans `docs/guide/etats.md` (§ « Contradictions relevées ») et dire quel état le guide doit retenir pour UC-30 (capture du micro), UC-31, UC-42, les parcours 3 et 5, UC-15, UC-19, T1, T2 et UC-06 (UTF-16) ? »
- Contexte : S prend les états dans `STATUS.md` sans les trancher (NOUVEAU-V7-13). Contradictions : UC-30 (« audio importé (sans capture) », « enregistrement audio absent », puis « capture du micro intégrée le 2026-09-29 ») ; UC-31 (« intégré (Linux), moteur externe testé sur serveur simulé » et « rien d'implémenté ») ; UC-42 (« lots C1 à C7, non commencés » et « réplication C3 intégrée ») ; parcours 3 (« transcription et assistance IA à venir ») et 5 (« Non commencé ») face à UC-31, UC-38 à UC-41 ; UC-15 (« Reste : tableaux de bord configurables » alors qu'EC-13 est fait) ; UC-19 (« pas de coût consolidé tant que le module finance … n'est pas intégré », E intégré) ; T2 (« hors jalons, faute de type jalon fourni », méthode par phases fournie) ; T1 (compte de tests ancien) ; UC-06 : UTF-16 « couvert » dans `STATUS.md`, « refusé » dans la matrice (`docs/formats/MATRICE.md`, moment A §7).
- Options : (a) la coordination corrige `STATUS.md` et S recopie ; (b) S garde la mention la plus prudente jusqu'à la correction (choix réversible appliqué en attendant).
- Bloqué : rien ; le guide affiche la mention la plus prudente et renvoie à `docs/guide/etats.md`.
- Peut continuer : tout le reste du guide.
- Réponse en vigueur : LIV-20260930-1845-S (option a ; STATUS.md corrigé à 09cba6d ; UTF-16 en cours chez R)
- Historique des réponses : aucune

### S-2 — Fonctions intégrées le 2026-09-30 au soir sans état dans `STATUS.md`
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier S — session session_01GrbmQ9AFKx78FWs2V9C3GX — branche claude/chantier-s-guide — base c893e7b — 2026-09-30T21:49Z
- Session destinataire : session_01GrbmQ9AFKx78FWs2V9C3GX
- Question exacte : « Quel état `STATUS.md` donne-t-il à la messagerie IMAP/SMTP et au CalDAV (M), au point hébergé sur ce poste (O), à l'assistant de mise en place de l'équipe et à la révocation des jetons (P), aux rôles de projet (R7, UC-09 encore « hors rôles »), et à l'assistant appliqué à une réunion source (M) ? »
- Contexte : LIV-20260930-2130-S demande de recopier les états de `STATUS.md` pour ces fonctions ; `STATUS.md` est inchangé depuis `09cba6d` et ne les cite pas.
- Options : (a) la coordination inscrit ces fonctions dans `STATUS.md` et S recopie ; (b) S garde la mention « intégré le 2026-09-30 (revue du moment C : levée sous réserves) ; non encore inscrit dans `STATUS.md` », avec l'e2e et les limites des fiches (choix réversible appliqué, à revoir).
- Bloqué : rien.
- Peut continuer : tout le guide.
- Réponse en vigueur : LIV-20260930-2345-S (option a : `STATUS.md` décrit ces fonctions depuis `2b62bbc` ; états recopiés à `7ecc59a`, voir le journal du 2026-09-30T23:29Z)
- Historique des réponses : aucune

### S-3 — Notifications empilées sur les captures de `sync-move-leave.spec.ts` (MC33-S-5)
- Statut : répondue
- Répondant attendu : coordination (fichier du chantier K)
- Pris en charge par : aucune
- Posée par : chantier S — session session_01GrbmQ9AFKx78FWs2V9C3GX — branche claude/chantier-s-guide — base 1f3c2ca — 2026-10-02T15:40Z
- Session destinataire : session_01GrbmQ9AFKx78FWs2V9C3GX
- Question exacte : « Le chantier K peut-il, dans `tests/e2e/sync-move-leave.spec.ts`, attendre la disparition (ou fermer) les notifications « Compte courant : … » avant les `shot` `sync-move-01-refus`, `sync-move-02-accepte`, `sync-leave-01-confirmation` et `sync-leave-02-resultat` ? »
- Contexte : MC33-S-5 ; trois notifications empilées masquent un coin du journal sur ces quatre captures. S ne modifie pas les tests (consigne du chantier : captures produites par les e2e existants, sans les modifier).
- Options : (a) K corrige le test, S refait les captures au passage suivant ; (b) S garde les captures actuelles, sans effet sur le sens (choix réversible appliqué, à revoir).
- Bloqué : rien.
- Peut continuer : tout le guide.
- Réponse en vigueur : LIV-20261003-1935-S (K a appliqué `hideNotifications` aux quatre captures de `sync-move-leave.spec.ts`, `4e7e8ca` ; S les refait)
- Travaux : coordination — option `shot(page, nom, { hideNotifications: true })` livrée (`tests/e2e/app.ts`, `69c3959`), employée pour `c05-compte-rendu-publie` (refaite par S le 2026-10-03) ; K — option appliquée aux quatre captures de `sync-move-leave.spec.ts` (`4e7e8ca`) ; S — refaire ces quatre captures (fait au passage MC38, voir le journal) ; `team-setup-04-rejoint-depuis-accueil` garde ses notifications (seule preuve du refus, MC36-S-5).
- Historique des réponses : LIV-20261002-1700-S (option b acceptée à titre provisoire) ; LIV-20261003-1739-S (option livrée, `c05` à refaire, quatre captures confiées à K) ; LIV-20261003-1935-S (en vigueur)

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
- 2026-09-30T15:14Z : **LIV-20260930-LANCE-S reçu** (session de S). Base : branche `claude/chantier-s-guide` créée depuis
  `origin/claude/cool-curie-c6snmd` au commit `7644a5a` (vérifié par la coordination : `npm run verify`). Lu : `CLAUDE.md`,
  `docs/chantiers/README.md`, cette fiche, `docs/coordination/README.md`, `docs/STATUS.md`, `docs/USE_CASES.md`, moment A
  de la vague 7 et sa revue indépendante (NOUVEAU-V7-13 : S signale les contradictions de `STATUS.md` sans les trancher).
  Reste à faire : `npm run verify` sur la base (en cours), captures, sommaire et chapitres.
- 2026-09-30T15:23Z (heure corrigée, MC10-S-4 ; écrite « 16:30Z » par erreur) : **fait** — première version du guide dans `docs/guide/` : sommaire `README.md` (légende des
  états), 14 chapitres (`01-installer-demarrer.md` à `14-historique.md`), annexe `etats.md` (état de chaque UC recopié
  de `STATUS.md`, mention du guide, 10 contradictions relevées), 93 captures dans `docs/guide/images/` (copiées de
  `test-results/screens/` sans modifier les e2e, nom d'origine conservé), contrôle `docs/guide/verifier-guide.mjs`
  (liens et images). Demande S-1 posée (contradictions de `STATUS.md`). **Vérifié** : `npm run verify` sur `7644a5a`
  (dépendances installées par `npm ci`) : 156 fichiers de tests passés (1 ignoré), 1886 tests (7 ignorés), 76 e2e
  passés (1 ignoré), code 0 ; 125 captures produites ; `node docs/guide/verifier-guide.mjs` : liens et images valides
  (93) ; `check-overlaps --chantier S` : 0 bloquant (vérification « incomplète » faute des branches des autres
  chantiers en local). Fusion de `origin/claude/cool-curie-c6snmd` (`ae80dbc`, documentation seulement).
  **Choix réversibles, à revoir** (R-42) : (1) sur une contradiction de `STATUS.md`, le guide retient la mention la
  plus prudente et renvoie à `etats.md` ; (2) images à plat sous leur nom e2e (traçabilité) ; (3) seules les
  captures citées sont copiées (93 sur 125, 14 Mo) ; captures qui montrent un échec voulu (exécution isolée refusée)
  présentées comme telles ; (4) apostrophes typographiques comme l'interface. **Reste à faire** : relecture sur la
  dernière intégration avant la remise (l'interface change), recopie des états après la réponse à S-1.
- 2026-09-30T15:30Z (heure corrigée, MC10-S-4 ; écrite « 16:45Z » par erreur) : **vérifié** sur l'assemblage (branche S après fusion de `ae80dbc`, tête `a7e7914`) :
  `npm run verify` code 0 (156 fichiers de tests passés, 1 ignoré ; 1886 tests, 7 ignorés ; 76 e2e passés, 1 ignoré) ;
  `node docs/guide/verifier-guide.mjs` : liens et images valides (93 images, toutes encore produites par les e2e).

2026-10-29 — **Annonce d'ORCH (P-6) : passage accordé à K-LIBRE-COLONNES** (D-63, D3 intégrée) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/K-LIBRE-COLONNES.md` : `docs/guide/03-methodes-studio.md` et `docs/guide/04-projets-vues.md` (sections de K-LIBRE seulement). Passage limité à ce que la fiche K-LIBRE écrit (« uniquement … ») ; aucune session ne tourne pour S-guide.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL1-TABLEAU-LIBRE-DATES** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL1-TABLEAU-LIBRE-DATES.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour S-guide.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à F3-RELAIS-PROJET** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/F3-RELAIS-PROJET.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour S-guide.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à A5B-RESTAURER-FICHE** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/A5B-RESTAURER-FICHE.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour S-guide.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL1B-RAPPELS-KANBAN** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL1B-RAPPELS-KANBAN.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour S-guide.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL2-MENUS-TABLEAU-COLONNE** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/TL2-MENUS-TABLEAU-COLONNE.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour S-guide.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à TL3-FILTRES-COMPLETS** (D-63) pour `docs/guide/04-projets-vues.md` (section « Filtrer » et phrases devenues fausses seulement), « uniquement » ce que `docs/chantiers/TL3-FILTRES-COMPLETS.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour S.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à T4-ARCHIVER** (D-63, lot T4a : cartes ; le lot T4b suivra séparément) pour `docs/guide/04-projets-vues.md` (section « Archiver » et phrases devenues fausses seulement), « uniquement » ce que `docs/chantiers/T4-ARCHIVER.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour S.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à TL3B-EXPORT-CHOIX** (D-63, suite de TL3 ; D-87 (6) du propriétaire : l'export de la Liste laisse la personne choisir entre tout exporter et seulement ce qui est affiché) pour `docs/guide/04-projets-vues.md` (phrases d'export seulement), « uniquement » ce que `docs/chantiers/TL3B-EXPORT-CHOIX.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour S.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F1B-SIGNATURE-FICHIER** (D-63, suite de F1A, F2 et F3 ; D-87 (4), D-88 et D-94 du propriétaire : les fichiers du projet sont signés) pour `docs/guide/16-partage-de-projet.md` (sections nouvelles et « Limites connues ») et `docs/formats/POSPROJET.md` (version 2), « uniquement » ce que `docs/chantiers/F1B-SIGNATURE-FICHIER.md` écrit dans « Fichiers attribués » (ajouts en fin de liste) ; aucune session ne tourne pour S.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à TL3C-EXPORT-VUES** (D-63, suite de TL3B ; D-94 (4) du propriétaire : le choix à l'export vaut dans les quatre vues) pour `docs/guide/04-projets-vues.md` (phrases d'export seulement) et deux images du guide, « uniquement » ce que `docs/chantiers/TL3C-EXPORT-VUES.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour S.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES** (D-63, D-100 ; lot T5a : copier une carte, choisir plusieurs cartes et agir ; le lot T5b suivra séparément) pour `docs/guide/04-projets-vues.md` (section « Copier une carte » et phrases devenues fausses seulement), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour S.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T5-COPIER-MODELES, lot T5b** (D-63, D-100 ; collage de plusieurs lignes, modèles de carte, migration `boards.0008_card_templates`) pour `docs/guide/04-projets-vues.md` (sections « Coller plusieurs lignes » et « Modèles de carte » seulement), « uniquement » ce que `docs/chantiers/T5-COPIER-MODELES.md` écrit dans « Fichiers attribués » pour T5b ; aucune session ne tourne pour S.

## Compte rendu (première version, 2026-09-30)

- **UC couverts** (documentation seulement, aucun code) : UC-01 à UC-42, chacun avec l'état de `STATUS.md` au commit
  `7644a5a` ; aucune fonction présentée sans preuve (e2e cité ou mention « simulé seulement », « conçu, non
  disponible », « Windows non vérifié »).
- **Fichiers** : `docs/guide/README.md`, `docs/guide/01-…` à `14-….md`, `docs/guide/etats.md`,
  `docs/guide/images/*.png` (93), `docs/guide/verifier-guide.mjs`, cette fiche.
- **Commandes et résultats** : voir le journal ci-dessus (`npm run verify` code 0 sur la base et sur l'assemblage ;
  contrôle du guide OK ; chevauchements : 0 bloquant).
- **Limites** : le guide décrit les parcours tels que les e2e les pilotent sous Linux ; rien n'est vérifié sous
  Windows ; plusieurs préconditions des e2e passent par l'API interne (méthodes d'exemple importées), le guide les
  décrit comme des imports que l'utilisateur fait lui-même ; les états contradictoires de `STATUS.md` sont affichés
  sous leur forme la plus prudente (S-1) ; la relecture sur la dernière intégration avant la remise reste à faire.
- **Questions ouvertes** : S-1. **Hors mission** (coordination) : lien vers le guide depuis `README.md`.
- 2026-09-30T18:40Z : **LIV-20260930-1845-S reçu** (réponse à S-1 : option (a), `STATUS.md` corrigé à `09cba6d`).
  **Fait** : fusion de `origin/claude/cool-curie-c6snmd` (`09cba6d`) ; états recopiés (UC-30, UC-42, parcours 3 et 5 ;
  référence du guide passée à `09cba6d`) ; contradictions 1 à 9 marquées corrigées dans `etats.md`, UTF-16 (UC-06)
  gardé prudent (en cours chez R) ; 93 captures refaites sur l'assemblage et recopiées (seul `src/backend` des
  enregistrements a changé : aucun écran modifié). **Vérifié** : `npm run verify` sur l'assemblage fusionné, code 0
  (1886 tests, 7 ignorés ; 76 e2e, 1 ignoré) ; `verifier-guide.mjs` : liens et images valides (93). S-1 : répondue
  (option a) ; UTF-16 suivi par R. **Reste** : relecture finale sur la dernière intégration avant la remise.
- 2026-09-30T19:10Z : **LIV-20260930-1940-S reçu** (revue du moment C de `a01fbac` : levée sous réserves, non intégrée
  à cause du poids). **Fait (19:19Z)** : MC10-S-3 — captures réduites en WebP, largeur 900 px, qualité 0,5, par
  `docs/guide/reduire-captures.mjs` (Chromium de Playwright, aucune dépendance nouvelle ; génération toujours par
  `shot()` des e2e). Commande exacte : `npm run verify` puis
  `CHROMIUM=/opt/pw-browsers/chromium node docs/guide/reduire-captures.mjs 900 0.5` (la variable `CHROMIUM` n'est
  utile que si le navigateur de Playwright n'est pas à l'emplacement attendu, cas de ce conteneur). **Poids final :
  2,56 Mo pour 93 images** (13,75 Mo en PNG avant) ; `verifier-guide.mjs` contrôle désormais aussi la limite de 3 Mo.
  MC10-S-1 — import d'un fichier audio : mention de `STATUS.md` recopiée (« vérifié (Linux) sans audio ;
  enregistrement … intégrés »), plus « vérifié ». MC10-S-2 — UTF-16 : ligne distincte « non vérifié » (aucun cas e2e ;
  BE ou sans BOM non lu, QA-01, QA-02). MC10-S-4 — heures du journal corrigées d'après les commits (15:22Z, 15:23Z,
  15:30Z au lieu de 16:00Z, 16:30Z, 16:45Z) ; les heures sont désormais prises par `date -u`. **Vérifié** :
  `npm run verify` code 0 (1886 tests, 7 ignorés ; 76 e2e, 1 ignoré) ; `node docs/guide/verifier-guide.mjs` : liens et
  images valides, 93 images, 2,56 Mo. **Reste** : relecture finale sur la dernière intégration avant la remise.
- 2026-09-30T21:39Z : **LIV-20260930-2130-S reçu** (guide intégré par un commit écrasé dans `c893e7b`). Branche
  remise sur l'assemblage `c893e7b` sans fusion (aucune ancienne capture PNG), à pousser avec `--force-with-lease`.
- 2026-09-30T21:58Z : **fait** (relance LIV-20260930-2130-S) : MC11-S-1 (heure de S-1 : 15:22Z, commit `2203fb9`) ;
  MC11-S-2 (sommaire, annexe, chapitre 1 : option B exécutée une fois par le propriétaire sur Windows 10, base
  `09cba6d` ; recette humaine non faite ; « Windows non vérifié » gardé comme dans `STATUS.md`) ; MC11-S-3 (UTF-16 avec
  BOM lu, test d'intégration de R6 ; BE ou sans BOM refusé à l'aperçu) ; MC11-S-4 (`reduire-captures.mjs` contrôle les
  sources puis écrit dans un dossier temporaire avant de remplacer `images/`). Nouvelles sections : messagerie, CalDAV
  et assistant sur une réunion source (chap. 12), point sur ce poste et mise en place de l'équipe (chap. 13), rôles de
  projet (chap. 5), tableau dans `etats.md` ; ces fonctions sont absentes de `STATUS.md` : demande S-2 (choix
  réversible, à revoir : « intégré le 2026-09-30, non encore inscrit dans `STATUS.md` », e2e et limites des fiches ;
  aucune mention « vérifié »). 7 captures ajoutées ; images réduites par
  `CHROMIUM=/opt/pw-browsers/chromium node docs/guide/reduire-captures.mjs 900 0.42` : **100 images, 2,63 Mio
  (2 761 530 octets)**. **Vérifié** : `npm run verify` sur `c893e7b` + guide, code 0 (2120 tests, 29 ignorés ; 89 e2e,
  1 ignoré) ; `node docs/guide/verifier-guide.mjs` : liens et images valides ; `check-overlaps --chantier S` : 0
  bloquant. **Reste** : réponse à S-2 ; relecture finale sur la dernière intégration.
- 2026-09-30T22:07Z : **LIV-20260930-2150-S reçu** (rectificatif UTF-16). Vérifié dans `src/core/imports/encoding.ts`
  (BOM LE ou BE lu ; sans BOM lu si le motif est net ; motif ambigu refusé) et `src/backend/modules/connectors/files.ts`
  (tableur d'échange : UTF-16 refusé). **Fait** : chapitre 10, annexe et chapitre 12 corrigés ; preuves citées hors e2e
  (`imports-utf16-detection.test.ts`, `imports-utf16.test.ts`) ; limite de l'écran « Formats pris en charge » dite en
  cours de correction (QA-03), à recopier de `docs/formats/MATRICE.md` après sa fusion. **Vérifié** : `npm run verify`
  code 0 (2120 tests, 29 ignorés ; 89 e2e, 1 ignoré) ; `verifier-guide.mjs` OK (100 images, 2,63 Mio) ;
  `check-overlaps --chantier S` : 0 bloquant. **Reste** : S-2 ; recopie de la matrice après QA-03 ; relecture finale.
- 2026-09-30T23:29Z : **LIV-20260930-2345-S reçu** (commits jusqu'à `46ab52b` intégrés dans `7ecc59a` ; revue MC12 levée
  sous réserves, lue en entier). Assemblage `7ecc59a` fusionné normalement. **Fait** : S-2 close (option a) ; MC12-S-1 :
  les 11 passages « non encore inscrit dans `STATUS.md` » remplacés par les états de `STATUS.md` (UC-09 rôles de projet,
  UC-40 messagerie et CalDAV, UC-41 réunion source, UC-42 C6 et C7 (a) à (c)) ; `etats.md` recopié (UC-06, UC-09, UC-19,
  UC-42 ; tableau des fonctions du soir) ; ajouts : coût dans les références (UC-19, chap. 5), formats `.vcf`, `.mpx`,
  MSPDI (UC-06, chap. 10) ; MC12-S-2 : QA-03 « corrigée (`f8de8b3`) » ; MC12-S-3 : écoute du point « par défaut sur ce
  poste », « les autres postes du réseau » en HTTPS non vérifié ; MC12-S-4 : « TLS exigé, jamais essayé avec un vrai
  serveur » ; référence des états du guide passée à `7ecc59a`.
- 2026-09-30T23:40Z : **vérifié** sur `7ecc59a` + guide : `npm run verify` code 0 (2157 tests, 29 ignorés ; 89 e2e,
  1 ignoré) ; `node docs/guide/verifier-guide.mjs` : liens et images valides (100 images WebP, 2,63 Mio) ;
  `check-overlaps --chantier S` : 0 bloquant. **Reste** : relecture finale sur la dernière intégration avant la remise.
- 2026-10-01T00:20Z : **LIV-20261001-0045-S reçu** (relance `a8ac290` intégrée dans `b44cce0`, revue MC13 levée, lue en
  entier ; S-2 close). Assemblage `b44cce0` fusionné ; `STATUS.md` identique à `7ecc59a` (aucun état à recopier).
  **Fait** : MC13-S-1 — messagerie et CalDAV rattachées à la ligne UC-39 de `STATUS.md` (« vérifié (Linux) » pour la
  ligne entière ; ces connecteurs : serveurs simulés) dans le chapitre 12 et `etats.md` ; MC13-S-2 — doubles espaces du
  tableau retirés ; alignement tenu par `verifier-guide.mjs`, qui compare maintenant les 42 états de `etats.md` à
  `STATUS.md` (essai par mutation : UC-37 modifié → code 1, écart nommé). **Vérifié (00:31Z)** : `npm run verify` code
  0 (2176 tests, 29 ignorés ; 89 e2e, 1 ignoré) ; `verifier-guide.mjs` : liens, 100 images (2,63 Mio), 42 états
  identiques ; `check-overlaps --chantier S` : 0 bloquant. **Reste** : relecture finale sur la dernière intégration.
- 2026-10-01T01:28Z : **LIV-20261001-0125-S reçu** (relance `bf7e283` intégrée dans `cde9ca3`, revue MC14 levée, lue en
  entier). Assemblage `cde9ca3` fusionné ; aucun état de `STATUS.md` changé (UC-09 et UC-42 : détail seulement).
  **Fait** : MC14-S-1 — `verifier-guide.mjs` ne lit que le tableau des UC (en-tête `| UC | Intitulé court |`), repère la
  colonne « État » par son titre, échoue si le nombre de lignes reconnues n'est pas 42 ou diffère entre `STATUS.md` et
  `etats.md`, compare les clés dans les deux sens et signale les lignes au nombre de colonnes anormal (mutations
  rejouées sur copies : UC en gras, UC-42 retiré, colonne ajoutée, état de UC-12 modifié → code 1 chaque fois, message
  exact ; `STATUS.md` rétabli) ; MC14-S-3 — R-36 présenté comme intégré (relance 3 de N, réserve LN5-1), capture
  `extensions-applied-01-activite` ajoutée (hôte d'essai simulé, dit dans le texte) ; MC14-S-4 — tableau et encadré du
  chapitre 11 : X4 non terminée, essai d'évasion X4-1 à faire, code non activé sous Windows ni macOS ; MC14-S-5 —
  planification de 15 minutes à 7 jours ; chapitre 5 — rôles de projet attribuables par le responsable de projet
  (`4a75ee7`) ; MC14-S-6 — une seule référence de version (`cde9ca3`) dans le sommaire et les chapitres.
  **Vérifié (01:39Z)** : `npm run verify` code 0 (2190 tests, 29 ignorés ; 90 e2e, 1 ignoré) ; images refaites sur
  `cde9ca3` (101, 2,68 Mio) ; `verifier-guide.mjs` : liens, images, 42 états identiques ; `check-overlaps --chantier S` :
  0 bloquant. **Reste** : relecture finale sur la dernière intégration.
- 2026-10-01T07:29Z : **LIV-20261001-0230-S reçu** (relance MC14 intégrée dans `45e3c65`, revue MC15 levée, lue en
  entier). Assemblage fusionné (tête `96e1642`) ; états UC inchangés ; `STATUS.md` : MC11-P-2 et LN5-1 levés.
  **Fait** : MC15-S-1 — chapitre 13 et `etats.md` : « Rejoindre une équipe » proposé aussi sur l'accueil ; jeton révoqué
  refusé puis espace d'équipe téléchargé, restauré et ouvert (e2e `team-setup.spec.ts`, capture
  `team-setup-04-rejoint-depuis-accueil` ajoutée) ; inscription du poste non exercée (coffre indisponible), donc
  toujours « pas prouvé de bout en bout » ; MC15-S-2 — chapitre 11 : LN5-1 levée, compte rendu complet dans chaque ligne,
  exécution planifiée comprise ; MC15-S-3 — `verifier-guide.mjs` lit le nombre de lignes UC de `STATUS.md` au lieu de
  la constante 42 (mutations sur copies : UC en gras → code 1 ; UC-43 ajouté → code 1, « UC-43 absent » ; `STATUS.md`
  rétabli) ; référence des états passée à `96e1642`. **Vérifié (07:40Z)** : `npm run verify` code 0 (2202 tests,
  29 ignorés ; 91 e2e, 1 ignoré) ; images refaites sur cet assemblage (102, 2,70 Mio) ; `verifier-guide.mjs` : liens,
  images, 42 états identiques ; `check-overlaps --chantier S` : 0 bloquant. **Reste** : relecture finale avant la remise.
- 2026-10-01T09:59Z : **LIV-20261001-0910-S reçu** (relance MC15 intégrée dans `79f6d36`, revue MC16 levée, lue en
  entier). Assemblage `79f6d36` fusionné ; aucun état UC changé. **Fait** : MC16-S-1 — `verifier-guide.mjs` compare des
  ensembles d'identifiants (UC cités en première colonne de `STATUS.md` contre clés du tableau des UC) et garde un
  plancher de 42 (mutations sur copies : second tableau citant UC-12 → code 0, plus de faux écart ; tableau coupé →
  code 1 ; UC-42 retiré des deux côtés → code 1 ; fichiers rétablis) ; MC16-S-4 — légende et texte de la capture
  `extensions-applied-01-activite` fidèles (le compte rendu est hors du cadre ; e2e non modifié, choix réversible, à
  revoir : une capture faisant défiler jusqu'à l'Activité serait à demander au chantier N) ; MC16-S-5, S-6 —
  `etats.md` UC-38 « non activé sous Windows ni macOS ; X4 non faite », R-43 citée au chapitre 11 ; MC16-S-7 — double
  espace retiré, renvoi « Rejoindre une équipe » au chapitre 1 ; textes de `STATUS.md` recopiés : limites de taille
  de l'import (UC-06 : EC-57, EC-58, MC16-EC58-1), coupures non annoncées (UC-23 : MC16-R-1), réserve MC16-M-1 de la
  messagerie (UC-39) ; référence des états : `79f6d36`. **Vérifié (10:09Z)** : `npm run verify` code 0 (2227 tests,
  29 ignorés ; 91 e2e, 1 ignoré) ; images refaites (102, 2,70 Mio) ; `verifier-guide.mjs` OK (42 états identiques) ;
  `check-overlaps --chantier S` : 0 bloquant. **Reste** : relecture finale avant la remise.
- 2026-10-01T11:50Z : **LIV-20261001-1200-S reçu** (relance MC16 intégrée dans `6221106`, revue MC17 levée, lue en
  entier). Assemblage `6221106` fusionné ; aucun état UC changé. **Fait** : MC17-S-3 — chapitre 13 : C6 « intégré »
  (`STATUS.md`), e2e `hosting.spec.ts` réussi sous Linux ; textes de `STATUS.md` recopiés : UC-06 (lecture bornée
  disponible, pas encore employée par l'import), UC-23 (MC16-R-1 levée ; export MSPDI d'un planning importé, réserve
  MC17-L-2), UC-39 (MC16-M-1 levé, mineur MC17-M-2, tableur d'échange de plus de 500 colonnes refusé) ; UC-38 et UC-42 :
  aucun texte du guide n'en dépend. MC17-S-1 : contrôle laissé tel quel (choix réversible, à revoir : un UC cité hors du
  catalogue fait échouer, sens prudent). MC17-S-2 : capture R-36 à refaire quand N aura fait défiler son e2e (demande
  de la coordination à N). Référence des états : `6221106`. **Vérifié (12:00Z)** : `npm run verify` code 0 (2268 tests,
  30 ignorés ; 93 e2e, 1 ignoré) ; images refaites (102, 2,70 Mio) ; `verifier-guide.mjs` OK (42 états identiques) ;
  `check-overlaps --chantier S` : 0 bloquant. **Reste** : capture R-36 après N ; relecture finale avant la remise.
- 2026-10-01T13:28Z : **LIV-20261001-1330-S reçu** (relance `88ddfde` intégrée dans `dc65187`, revue MC18 levée, lue en
  entier). Assemblage `dc65187` fusionné ; aucun état UC changé. **Fait** : MC18-S-1 — borne de 500 colonnes (chap. 10) ;
  UC-06 — CSV de plus de 5 000 lignes refusé avant le plan, classeur XLSX encore lu en entier (limite) ; UC-21, UC-23 —
  export du graphe en `.vsdx` (chap. 7, capture `l13-export-vsdx-projet` ajoutée ; `f01` refaite, bouton visible ;
  Visio et Draw non vérifiés), MC17-L-2 levé : exports de Documents selon R-41 (chap. 4 et 8) ; UC-39 — tableur CSV
  borné à 100 000 lignes, mot de passe de moins de 4 caractères refusé, XLSX encore lu en entier ; MC18-S-2 — texte exact
  de `STATUS.md` pour MC17-M-2 ; MC18-N-1 — capture R-36 refaite (compte rendu visible), légende et texte alternatif
  réécrits d'après l'image ; MC18-S-4 — (a) « aucune valeur coupée n'est importée » retiré, (b) EC-46 au chapitre 11 ;
  UC-42 (copie de jeton, bouton de P à venir) : rien d'annoncé. Parcours Electron lancés avec `HOME` et `XDG_*` dans un
  dossier temporaire. **Vérifié (13:39Z)** : `npm run verify` code 0 (2311 tests, 30 ignorés ; 94 e2e, 1 ignoré) ;
  images refaites (103, 2,72 Mio) ; `verifier-guide.mjs` OK (42 états identiques) ; `check-overlaps --chantier S` : 0
  bloquant. **Reste** : relecture finale avant la remise.
- 2026-10-01T15:04Z : **LIV-20261001-1500-S reçu** (relance `49bb062` intégrée dans `20825d9`, revue MC19 levée, lue en
  entier, suites comprises). Assemblage `20825d9` fusionné ; aucun état UC changé. **Fait** : MC19-S-1 — UC-06 : classeur
  XLSX lu de façon bornée, limite MC19-R-1 (classeur mis en forme) ; UC-21 : export déclaré au catalogue (limite du mode
  équipe retirée), limite MC19-K-8 (élément d'un projet non lu encore visible) ; UC-39 : tableur d'échange borné à
  5 000 lignes de données (10 002 lues), classeur coupé, limite MC19-M-5 ; UC-42 : bouton « Copier le jeton » et
  avertissement de l'écran sur le presse-papiers (chapitre 13 ; capture `team-setup-02-jeton` refaite, bouton visible) ;
  MC19-S-2 — limite provisoire du mode équipe remplacée par l'état actuel ; MC19-S-3 — relecture du `.vsdx` attribuée au
  test d'intégration. Parcours Electron avec `HOME`, `XDG_*` et `npm_config_cache` dans un dossier temporaire.
  **Vérifié (15:13Z)** : `npm run verify` code 0 (2331 tests, 30 ignorés ; 95 e2e, 1 ignoré) ; images refaites (103,
  2,72 Mio) ; `verifier-guide.mjs` OK (42 états identiques) ; `check-overlaps --chantier S` : 0 bloquant. **Reste** :
  relecture finale avant la remise.
- 2026-10-01T16:51Z : **LIV-20261001-1650-S reçu** (relance `b91631e` intégrée dans `d0d6e65`, revue MC20 levée, lue en
  entier, suites comprises). Assemblage `d0d6e65` fusionné ; aucun état UC changé. **Fait** : MC20-S-1 — UC-21 : élément
  d'un projet non lisible masqué dans l'onglet et le `.vsdx`, limite MC20-K-2 ; UC-39 : classeur à fin vide lu comme
  complet, écriture refusée (MC20-M-1, MC20-M-2) ; UC-06 : limite MC19-R-1 gardée (relance de R non intégrée) ; UC-42 :
  réserves MC19-K-1, K-2 levées, aucun texte du guide n'en dépendait ; UC-23 : rien d'annoncé (`.vsd` d'essai non
  intégrés) ; MC20-S-2 — jeton copié effacé après 60 s, à la fermeture du panneau ou de l'application, s'il est encore
  dans le presse-papiers. **Vérifié (17:00Z)** : `npm run verify` code 0 (2349 tests, 30 ignorés ; 95 e2e, 1 ignoré ;
  `HOME`, `XDG_*`, `npm_config_cache` redirigés) ; images refaites (103, 2,72 Mio) ; `verifier-guide.mjs` OK (42 états
  identiques) ; `check-overlaps --chantier S` : 0 bloquant. **Reste** : relecture finale avant la remise.
- 2026-10-01T18:36Z : **LIV-20261001-1835-S reçu** (relance `030aea5` intégrée dans `5a1d5a5`, revue MC21 levée, lue en
  entier, suites comprises). Assemblage `5a1d5a5` fusionné ; aucun état UC changé. **Fait** : MC21-S-1 — UC-06 : limite
  MC19-R-1 levée (classeur ou CSV à fin vide lu comme complet, valeur après la coupe : refus avec message) ; UC-39 :
  feuille petite lue en entier et réécrite, au-delà refus dans le plan inscrit à l'historique, limite MC21-M-1 ; UC-21 et
  UC-23 inchangés ; MC21-S-2 — jeton copié au clavier (Ctrl+C) non effacé par l'application (chapitre 13).
  **Vérifié (18:46Z)** : `npm run verify` code 0 (2358 tests, 30 ignorés ; 95 e2e, 1 ignoré ; `HOME`, `XDG_*`,
  `npm_config_cache` redirigés) ; images refaites (103, 2,72 Mio) ; `verifier-guide.mjs` OK (42 états identiques) ;
  `check-overlaps --chantier S` : 0 bloquant. **Reste** : relecture finale avant la remise.
- 2026-10-01T19:21Z : **LIV-20261001-1920-S reçu** (relance `ca4e8bb` intégrée dans `9f3af10`, revue MC22 levée, lue en
  entier, suites comprises). Assemblage `9f3af10` fusionné ; aucun état UC changé. **Fait** : MC22-S-1 — UC-39 : feuille
  aux cellules lointaines lue coupée (réécriture refusée au plan), limites MC22-M-2 (colonne au-delà de GS) et MC22-M-1
  (message) ; UC-23 : texte des `.vsd` lu par conversion, prouvé sur trois fichiers d'essai (LibreOffice Draw
  facultatif), `.pub`, `.one`, `.mpp` binaires non prouvés, limite `mpp` de l'export ; MC22-S-2 — refus inscrit à
  l'historique seulement quand une politique d'application l'applique, une fois par état du fichier.
  **Vérifié (19:31Z)** : `npm run verify` code 0 (2362 tests, 34 ignorés ; 95 e2e, 1 ignoré ; `HOME`, `XDG_*`,
  `npm_config_cache` redirigés) ; images refaites (103, 2,72 Mio) ; `verifier-guide.mjs` OK (42 états identiques) ;
  `check-overlaps --chantier S` : 0 bloquant. **Reste** : relecture finale avant la remise.
- 2026-10-01T20:17Z : **LIV-20261001-2015-S reçu** (relance `2ebddb1` intégrée dans `7d2622c`, revue MC22 levée, lue en
  entier, suites comprises). Assemblage `7d2622c` fusionné ; aucun état UC changé. **Fait** : MC23-S-1, S-2 — UC-39
  (chapitre 12) : cellule lointaine jusqu'à la colonne XFD lue coupée sans perte en silence, réécriture fidèle sous la
  borne de cellules, refus au-delà avec un message qui cite la borne et la cellule ; limite MC23-M-1 (numéros de lignes
  qui sautent avant la mise en forme) ; UC-21 inchangé (relance de K non intégrée) ; UC-23 : revue de licence des
  fichiers d'essai, aucun texte du guide à changer ; référence des états passée à `7d2622c`. **Parcours** : `HOME`,
  `XDG_*`, `TMPDIR` et `npm_config_cache` redirigés. Un premier essai avec `TMPDIR` dans le dossier de travail de la
  session a échoué : 92 e2e « electron.launch: Process failed to launch! », cause lue dans le journal d'Electron :
  « Socket path too long » (socket `SingletonSocket` de Chromium, chemin trop long). `TMPDIR` a été redirigé vers un
  dossier court dédié (`/tmp/claude-0/sT`) : choix réversible, à revoir. **Vérifié (20:31Z)** : `npm run verify` code 0
  (2370 tests, 34 ignorés ; 95 e2e) ; images refaites (103, 2,73 Mo) ; `verifier-guide.mjs` OK (42 états identiques) ;
  `check-overlaps --chantier S` (20:32Z) : 0 bloquant, verdict « vérification incomplète » (chantiers clos sans base
  commune dans ce clone). **Reste** : relecture finale avant la remise.
- 2026-10-01T21:31Z : **LIV-20261001-2130-S reçu** (relance `0e29d93` intégrée dans `c194e8b`, revue MC24 levée, lue en
  entier, suites comprises). Assemblage `c194e8b` fusionné ; aucun état UC changé. **Fait** : MC24-S-1 — UC-39
  (chapitre 12) : limite MC23-M-1 retirée (feuille aux numéros de lignes qui sautent lue comme la même sans saut,
  `STATUS.md` du moment C MC24) ; reste rare MC24-M-1 (refus sans perte dans un cas d'écriture interne après un saut) ;
  MC24-S-2 — unité « Mio » dans la fiche et dans les messages de `verifier-guide.mjs` et `reduire-captures.mjs` (le
  calcul était déjà en 1024 × 1024 ; aucune règle de contrôle changée) ; MC24-S-3 — `TMPDIR` des parcours redirigé vers
  un dossier court et neutre hors de `$SP` (`/tmp/pos-s`, comme admis par MC24-R-2), retiré à la fin avec l'ancien
  `/tmp/claude-0/sT` : la capture `j01` montre « /tmp/pos-s/pos-e2e-run-…/suivi-partage.csv », sans chemin de la
  session (choix réversible, à revoir) ; référence des états passée à `c194e8b`. **Vérifié (21:40Z)** : `npm run verify`
  code 0 (2373 tests, 34 ignorés ; 95 e2e ; `HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés) ; images refaites
  (103, 2,72 Mio) ; `verifier-guide.mjs` OK (42 états identiques) ; `check-overlaps --chantier S` (21:40Z) : 0 bloquant,
  verdict « vérification incomplète » (chantiers clos sans base commune dans ce clone). **Reste** : relecture finale
  avant la remise.
- 2026-10-01T22:24Z : **LIV-20261001-2225-S reçu** (relance `54f09de` intégrée dans `2ffbfbf`, revue MC25 levée, lue en
  entier, suites comprises). Assemblage `2ffbfbf` fusionné ; aucun état UC changé. **Fait** : MC25-S-1 — UC-39
  (chapitre 12) : limite MC24-M-1 retirée (numéros de lignes qui sautent lus quelle que soit leur écriture interne),
  limite MC25-M-1 décrite (commentaire interne contenant une balise de ligne, avant la ligne en cause : refus sans
  perte) ; UC-21 (chapitre 7) : règle de masquage définitive de la relance LK19 de K (élément en clair seulement si le
  compte lit l'élément ou son projet, ou a « Lire les dépendances » attribué sans condition sur ce projet ; mêmes
  éléments masqués dans le portefeuille et l'onglet ; ni statut ni « supprimé » transmis), reste « statut et bouton
  dans l'onglet » laissé à la coordination ; UC-42 (chapitre 13) : refus du point pour une condition non remplie, qui
  dit les faits sans rien renvoyer ; MC25-S-2 — commentaire de `verifier-guide.mjs` : « 3 Mio, soit 3 × 1024 × 1024
  octets », unité confirmée par la coordination (contrôle inchangé) ; référence des états passée à `2ffbfbf`.
  **Vérifié (22:34Z)** : `npm run verify` code 0 (2393 tests, 34 ignorés ; 95 e2e ; `HOME`, `XDG_*`, `TMPDIR` court
  `/tmp/pos-s` retiré ensuite, `npm_config_cache` redirigés) ; images refaites (103, 2,72 Mio) ; `verifier-guide.mjs`
  OK (42 états identiques) ; `check-overlaps --chantier S` (22:35Z) : 0 bloquant, verdict « vérification incomplète »
  (chantiers clos sans base commune dans ce clone). **Reste** : relecture finale avant la remise.
- 2026-10-01T23:58Z : **LIV-20261001-2355-S reçu** (relance `486b838` intégrée dans `149bafb`, revue MC26 levée, lue en
  entier, suites comprises). Assemblage `149bafb` fusionné ; aucun état UC changé. **Fait** : MC26-S-1 — UC-39
  (chapitre 12) : limite MC25-M-1 retirée (commentaire interne citant une balise de ligne : feuille lue, aucune valeur
  perdue en silence) ; MC26-S-2 — UC-21 (chapitre 7) : phrase corrigée reprise (« « Lire les dépendances » attribué sur
  tout l'espace ou sous condition ne lève jamais le masque » ; lire l'élément ou son projet le met en clair) ; UC-21 :
  limite MC20-K-2 de l'onglet levée (élément masqué par son seul libellé neutre, sans bouton ni projet, statut, type,
  état, dates ou « supprimé ») ; UC-36 (chapitre 13) : barre latérale relue au changement de compte ou de droits, vidée
  après « Quitter ce compte » ; UC-37 et UC-01 : le guide ne cite pas ces libellés d'historique et ne décrit pas la
  construction du paquet, aucun texte à changer ; référence des états passée à `149bafb`. **Vérifié (2026-10-02T00:07Z)** :
  `npm run verify` code 0 (2421 tests, 34 ignorés ; 96 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite,
  `npm_config_cache` redirigés) ; images refaites (103, 2,72 Mio) ; `verifier-guide.mjs` OK (42 états identiques) ;
  `check-overlaps --chantier S` (00:07Z) : 0 bloquant, verdict « vérification incomplète » (chantiers clos sans base
  commune dans ce clone). **Reste** : relecture finale avant la remise.
- 2026-10-02T01:22Z : **LIV-20261002-0119-S reçu** (relance `3472f8e` intégrée dans `b4ddbcc`, revue MC27 levée, lue en
  entier, suites comprises). Assemblage `b4ddbcc` fusionné ; `STATUS.md` : en-tête seul changé, aucun état UC changé,
  aucun texte du guide à réaligner. **Fait** : MC27-S-2 (facultatif) — `verifier-guide.mjs` contrôle maintenant le
  commit de référence : une citation par chapitre, dans `README.md` et dans `etats.md`, une seule valeur dans tout le
  guide, commit connu de git dont le tableau des états de `STATUS.md` est identique à l'actuel. Mutations essayées puis
  annulées (`git checkout`) : une référence remise à `2ffbfbf` (détectée : « références différentes »), commit
  inconnu `abcdef1` (détecté), toutes à l'ancien `09cba6d` (détecté : UC-06, UC-09, UC-19, UC-42 différents), référence
  retirée d'un chapitre (détectée). Choix réversible, à revoir : un clone sans le commit cité fait échouer le contrôle.
  Référence des états passée à `b4ddbcc`. MC27-S-1, S-3 : notés. **Vérifié (01:32Z)** : `npm run verify` code 0 (2421
  tests, 34 ignorés ; 96 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite, `npm_config_cache`
  redirigés) ; images refaites (103, 2,72 Mio) ; `verifier-guide.mjs` OK (42 états identiques ; référence `b4ddbcc`) ;
  `check-overlaps --chantier S` (01:33Z) : 0 bloquant, verdict « vérification incomplète » (chantiers clos sans base
  commune dans ce clone). **Reste** : relecture finale avant la remise.
- 2026-10-02T02:20Z : **LIV-20261002-0217-S reçu** (relance `b36b6bc` intégrée dans `6e3e7a9`, revue MC28 levée, lue en
  entier, suites comprises). Assemblage `6e3e7a9` fusionné ; `STATUS.md` : en-tête seul changé, aucun état UC changé.
  **Fait** : MC28-S-1 — date de la copie dans `README.md` : 2026-10-02 (date UTC du commit `6e3e7a9`) ; l'outil la
  contrôle désormais (date de `README.md` égale à la date UTC du commit cité) ; MC28-S-2 (facultatif) — les trois
  citations secondaires d'`etats.md` (« États recopiés au commit », « aujourd'hui à », « l'état vérifié au commit ») sont
  contrôlées : chacune présente une fois, même valeur que les autres. Mutations essayées puis annulées : SM10 (citation
  « États recopiés au commit » remise à `09cba6d` : détectée, « références différentes ») ; date remise au 2026-10-01
  (détectée). MC28-S-3 : noté, limite gardée (référence ancienne aux états identiques acceptée ; hors d'un dépôt git
  complet, l'outil échoue). Référence des états passée à `6e3e7a9`. **Vérifié (02:29Z)** : `npm run verify` code 0
  (2422 tests, 34 ignorés ; 96 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite, `npm_config_cache`
  redirigés) ; images refaites (103, 2,72 Mio) ; `verifier-guide.mjs` OK (42 états identiques ; référence `6e3e7a9`) ;
  `check-overlaps --chantier S` (02:30Z) : 0 bloquant, verdict « vérification incomplète » (chantiers clos sans base
  commune dans ce clone). **Reste** : relecture finale avant la remise.
- 2026-10-02T03:12Z : **LIV-20261002-0310-S reçu** (relance `96e0b99` intégrée dans `c29515d`, revue MC29 levée, lue en
  entier, suites comprises ; aucune relance). Assemblage `c29515d` fusionné ; `STATUS.md` : en-tête seul changé, aucun
  état UC changé, guide inchangé (référence `6e3e7a9` gardée : états identiques, date du commit contrôlée). MC29-S-1,
  S-2 : notés. **Vérifié (03:21Z)** : `npm run verify` code 0 (2422 tests, 34 ignorés ; 96 e2e ; redirections comme
  avant) ; `verifier-guide.mjs` OK ; `check-overlaps --chantier S` (03:21Z) : 0 bloquant, « vérification incomplète »
  (chantiers clos sans base commune dans ce clone). **Reste** : relecture finale avant la remise.
- 2026-10-02T13:52Z : **LIV-20261002-1400-S reçu** (recette Windows par un agent, version 0.8.0 ; audit
  `2026-10-02-audit-recette-windows.md` lu aux §1.6, §2 (dont 2.0 et 2.7) et §4.2). Assemblage `7bf287d` fusionné
  (version 0.8.0 dans `package.json`). **Fait** (§1.6 de l'audit) : chapitre 13 — sections « Point déménagé à une
  nouvelle adresse » et « Sortie de ce poste de l'équipe » (libellés relus dans `PointMoveLeave.tsx` et
  `sync-move-leave.spec.ts`), ligne d'état « écrans intégrés au moment C MC30, parcours e2e sur point réel ; Windows non
  vérifié », quatre captures `sync-move-01-refus`, `sync-move-02-accepte`, `sync-leave-01-confirmation`,
  `sync-leave-02-resultat` produites par l'e2e existant ; état UC-42 recopié de `STATUS.md` à `7bf287d` (C5 sans
  écran) dans `etats.md` et au chapitre 13 ; version **0.8.0** au chapitre 1 (seule mention de version de
  l'application) ; renvoi à `docs/RECETTE_WINDOWS_AGENT.md` au chapitre 1 et dans `README.md` (recette par un agent,
  rien n'est validé par lui, pas encore faite) ; citations d'enregistrement (M) non décrites (suites de M non
  intégrées) ; référence des états passée à `7bf287d`. Le contrôle `verifier-guide.mjs` avait signalé l'écart UC-42
  avant correction. **Vérifié (14:03Z)** : `npm run verify` code 0 (2525 tests, 34 ignorés ; 97 e2e ; `HOME`, `XDG_*`,
  `TMPDIR` court `/tmp/pos-s` retiré ensuite, `npm_config_cache` redirigés) ; images refaites (107, 2,84 Mio) ;
  `verifier-guide.mjs` OK (42 états identiques ; référence `7bf287d`) ; `check-overlaps --chantier S` (14:03Z) :
  0 bloquant, « vérification incomplète » (chantiers clos sans base commune dans ce clone). **Reste** : relecture
  finale avant la remise ; citations d'enregistrement après intégration des suites de M.
- 2026-10-02T15:32Z : **LIV-20261002-1530-S reçu** (commit `6c9a652` intégré dans `1f3c2ca`, revue MC33 levée, lue en
  entier, suites comprises). Assemblage `1f3c2ca` fusionné ; colonne « État » de `STATUS.md` inchangée (la correction
  MC33-S-6 porte sur la colonne de détail d'UC-42 ; état recopié identique). **Fait** : MC33-S-1 — image
  `sync-01-configuration` remise à la fin de la section « Point de synchronisation » ; MC33-S-3 — chapitre 1 :
  morceaux `.part1` à `.partN` (nombre selon la taille de l'installateur), le script vérifie qu'aucun ne manque ;
  MC33-S-2 — capture `hosting-01-jeton` refaite sur `1f3c2ca` (renvoi « Mise en place de l'équipe », étape 4 « Jetons
  des comptes ») ; MC33-S-4 — `verifier-guide.mjs` compare chaque citation « `STATUS.md` : « … » » d'un chapitre à la
  ligne de l'UC cité (tout `STATUS.md` sans UC ; « … » sépare des morceaux à retrouver dans l'ordre) : 6 citations
  retrouvées ; le contrôle a trouvé une citation tronquée au chapitre 9 (UC-30, parenthèse coupée), recopiée en entier ;
  mutation M3 (chap. 13, « sans écran ni » → « avec écran et ») détectée puis annulée ; MC33-S-7 — limite d'O ajoutée
  au chapitre 13 (« Héberger le point sur ce poste ») d'après `POINT_SYNCHRONISATION.md` §6 : pas d'épinglage, point à
  certificat autosigné non joint sans réglage, `NODE_EXTRA_CA_CERTS` non vérifié pour l'application ; MC33-S-5 —
  demande **S-3** (fichier de test de K, que S ne modifie pas ; captures gardées, choix réversible, à revoir) ;
  citations d'enregistrement (M) non décrites ; référence des états passée à `1f3c2ca`. **Vérifié (15:44Z)** :
  `npm run verify` code 0 (2538 tests, 34 ignorés ; 97 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré
  ensuite, `npm_config_cache` redirigés) ; images refaites (107, 2,84 Mio) ; `verifier-guide.mjs` OK (42 états
  identiques ; 6 citations ; référence `1f3c2ca`) ; `check-overlaps --chantier S` (15:44Z) : 0 bloquant, « vérification
  incomplète » (chantiers clos sans base commune dans ce clone). **Reste** : relecture finale avant la remise ;
  citations d'enregistrement après intégration des suites de M ; limite TLS à reprendre quand K livrera l'épinglage.
- 2026-10-02T16:26Z : **LIV-20261002-1700-S reçu** (commit `dd1cde2` intégré dans `c90a02b`, revue MC34 levée, lue en
  entier, suites comprises ; S-3 : option (b) acceptée à titre provisoire, consignée dans la demande). Assemblage
  `c90a02b` fusionné. **Fait** : état UC-42 recopié de `STATUS.md` (partage des enregistrements : tables et 16
  gestionnaires de M intégrés au MC34, sans écran ni exécuteur de file : rien n'est encore échangé entre postes) dans
  `etats.md` et au chapitre 13, sans parcours de partage décrit ; MC34-S-1 — `verifier-guide.mjs` contrôle désormais
  toute citation « … » d'un bloc (ligne de tableau ou paragraphe, citations sur plusieurs lignes comprises) qui nomme
  `STATUS.md`, contre la ligne du dernier UC cité avant elle (sinon tout `STATUS.md`), morceaux bornés (pas de lettre
  collée) ; une citation ouverte et non fermée est signalée : 28 citations retrouvées (6 avant). Trois libellés d'écran
  placés dans ces blocs ont été mis en gras (**Exporter…**, **Mise en place de l'équipe**) ou séparés en un paragraphe
  (chap. 13, MC25). Mutations essayées puis annulées, toutes détectées : M-S3 (chap. 5, « hors rôles » retiré), M-S4
  (chap. 13, « en développement » → « vérifié (Linux) »), M-S6 (guillemet fermant retiré, chap. 12), « X4 non fait » →
  « X4 fait » (chap. 11 ; détectée seulement après l'ajout des bornes de mot, « X4 faite » figurant dans `STATUS.md`).
  Référence des états passée à `c90a02b`. **Vérifié (16:37Z)** : `npm run verify` code 0 (2569 tests, 34 ignorés ; 97
  e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite, `npm_config_cache` redirigés) ; images refaites
  (107, 2,85 Mio) ; `verifier-guide.mjs` OK (42 états ; 28 citations ; référence `c90a02b`) ; `check-overlaps
  --chantier S` (16:37Z) : 0 bloquant, « vérification incomplète » (chantiers clos sans base commune dans ce clone).
  **Reste** : relecture finale avant la remise ; captures à refaire quand `shot()` écartera les notifications ;
  citations d'enregistrement après intégration des suites de M ; limite TLS quand K livrera l'épinglage.
- 2026-10-02T17:23Z : **LIV-20261002-1800-S reçu** (commit `ba1a880` intégré dans `64b33c0`, revue MC35 levée, lue en
  entier, suites comprises). Assemblage `64b33c0` fusionné ; aucun état UC changé. **Fait** : MC35-S-1 — une citation
  de deux mots au plus est cherchée dans la seule colonne « État » de l'UC ; les citations courtes qui n'en venaient
  pas ont été reprises : libellés d'écran en gras (**Dépendances**, **Rejoindre**), citations du détail allongées avec
  leur contexte exact (UC-13 « relance 3 intégrée le 2026-09-29 (levée sous réserves) » ; UC-21 « sans statut de
  projet ni « supprimé » » et « ni projet, statut, type, état, dates ou « supprimé » » ; UC-38 « X4 reste « non fait » » ;
  UC-42 « C1 à C4, C6 et C7 (a) à (c) intégrés » pour les lots C6 et C7 (a) à (c)) ; une ligne `>` vide sépare
  désormais les paragraphes d'une citation de bloc. Mutations essayées puis annulées, toutes détectées : S-M7 (chap. 13,
  lots C6, C7 « intégrés » → « vérifiés »), UC-41 « intégré (Linux) » → « vérifié (Linux) » (chap. 12), UC-42 « en
  développement » → « vérifié » (chap. 13). MC35-S-2 — S-3 au statut « répondue », avec un champ « Travaux ». Guide :
  épinglage du certificat décrit comme présent dans le programme mais sans écran de saisie, non utilisable depuis
  l'application (`STATUS.md`, UC-42 ; limite du §6 d'O gardée). MC35-S-3 — partie recopiée du chap. 13 l. 12 mise entre
  guillemets ; MC35-S-4 : noté. 28 citations retrouvées. Référence des états passée à `64b33c0`. **Vérifié (17:35Z)** :
  `npm run verify` code 0 (2585 tests, 34 ignorés ; 97 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré
  ensuite, `npm_config_cache` redirigés) ; images refaites (107, 2,85 Mio) ; `verifier-guide.mjs` OK (42 états ;
  28 citations ; référence `64b33c0`) ; `check-overlaps --chantier S` (17:35Z) : 0 bloquant, « vérification
  incomplète » (chantiers clos sans base commune dans ce clone). **Reste** : relecture finale avant la remise ;
  captures après le traitement de `shot()` ; citations d'enregistrement après intégration des suites de M.
- 2026-10-03T17:40Z : **LIV-20261003-1739-S reçu** (commit `36ff404` intégré dans `0cc98c4`, revue MC36 levée, lue en
  entier, suites comprises). Assemblage `0cc98c4` fusionné ; aucun état UC changé (le contrôle échouait à juste titre
  sur la citation UC-42 « API seulement : … »). **Fait** : MC36-S-3 — chapitre 13 : champ « Empreinte du certificat du
  point (facultatif) » décrit dans la configuration (empreinte épinglée affichée, **Retirer l'empreinte**) et dans le
  déménagement (case « Aucune empreinte à la nouvelle adresse »), avec son effet (ni autorité, ni nom, ni dates
  contrôlés) ; limite réécrite d'après `STATUS.md` (« écrans de saisie intégrés au moment C MC36 (configuration et
  déménagement ; « Rejoindre une équipe » sans champ ; Windows non vérifié) ») : l'assistant **Rejoindre une équipe**
  n'a pas ce champ, un nouveau poste ne joint toujours pas un point autosigné sans réglage ; rappel de l'écran du
  déménagement mis à jour (« sans empreinte épinglée … Avec une empreinte … ») ; capture `sync-01-configuration`
  refaite (champ vide visible), les quatre captures de `sync-move-leave.spec.ts` attendent K (S-3 ; « deux » corrigé en « quatre », MC38-S-5). MC36-S-1 — **Rejoindre l'équipe**
  (bouton) au chap. 13 et dans `etats.md`. MC36-S-2 — UC-13 : citation « relance 5 intégrée le 2026-09-30 (levée) » et
  limite « aucune e2e n'installe une vraie extension qui apporte un pack (MC11-G-3) ». S-3 — `c05-compte-rendu-publie`
  refaite sans notifications (option `hideNotifications`) ; champ « Travaux » aligné (quatre captures de
  `sync-move-leave.spec.ts` à K, puis S) ; `team-setup-04` garde ses notifications. MC36-S-4 — une citation courte dans
  un bloc sans UC est désormais refusée (« nommez l'UC ») ; mutation S2-M4 (chap. 10 « vérifié (Linux) ») détectée
  puis annulée ; limite (b) gardée : une citation de trois mots ou plus peut venir d'une mention ancienne de la ligne.
  Référence des états passée à `0cc98c4`, copie datée du 2026-10-03. **Vérifié (17:54Z)** : `npm run verify` code 0
  (2621 tests, 34 ignorés ; 97 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite, `npm_config_cache`
  redirigés) ; images refaites (107, 2,85 Mio) ; `verifier-guide.mjs` OK (42 états ; 29 citations ; référence
  `0cc98c4`), relancé à 17:55Z après une précision de légende au chapitre 13 ; `check-overlaps --chantier S` (17:55Z) :
  0 bloquant, « vérification incomplète » (chantiers clos sans base commune dans ce clone). **Reste** : relecture
  finale avant la remise ; quatre captures après le passage de K ; citations d'enregistrement après les suites de M.
- 2026-10-03T19:35Z : **LIV-20261003-1935-S reçu** (commit `6058186` intégré dans `aacc224`, revue MC38 levée, lue en
  entier, suites comprises). Assemblage `aacc224` fusionné ; état UC-42 recopié de `STATUS.md` (partage : dépôt,
  réception et exécuteur de file de K intégrés au MC38, file jamais remplie par M) dans `etats.md` et au chapitre 13.
  **Fait** : MC38-S-1 — empreinte du certificat dans « Rejoindre une équipe » (P `9302753`) : encadré du chapitre 13
  réécrit (trois écrans, citation UC-42 à jour ; « deux écrans seulement » et « ne joint pas … sans réglage » retirés ;
  le paragraphe non contrôlé repris : sans empreinte, un point autosigné reste injoignable) ; description de l'assistant
  complétée (champ, bouton **Rejoindre l'équipe**) ; capture `team-setup-03` refaite (champ visible) ; capture
  `team-setup-05-rejoint-https-epingle` ajoutée et décrite telle qu'elle est (espace ouvert ; poste non inscrit faute
  de coffre ; notification « Point injoignable » : synchronisation après la jonction non prouvée). MC38-S-2 —
  conséquence de la sortie (copies de transcriptions reçues retirées, aucune **autre** donnée effacée) ; les quatre
  captures de `sync-move-leave.spec.ts` refaites sans notifications (K `4e7e8ca`). MC38-S-3 — `etats.md` :
  **Rejoindre l'équipe**. MC38-S-4 — UC-13 : « dernière relance levée » et seconde limite MC11-G-2 citée. MC38-S-5 —
  S-3 : historique des réponses complet, « Travaux » à jour ; « deux » corrigé en « quatre » dans l'entrée de 17:40Z.
  MC38-S-6 — renouvellement du certificat (nouvelle empreinte sur chaque poste ; certificat expiré à la bonne empreinte
  accepté). Référence des états passée à `aacc224`. **Vérifié (19:48Z)** : `npm run verify` code 0 (2661 tests, 34
  ignorés ; 97 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite, `npm_config_cache` redirigés) ;
  images refaites (108, 2,87 Mio) ; `verifier-guide.mjs` OK (42 états ; 30 citations ; référence `aacc224`), relancé à
  19:49Z après la reprise du texte de `team-setup-05` ; `check-overlaps --chantier S` (19:48Z) : 0 bloquant,
  « vérification incomplète » (chantiers clos sans base commune dans ce clone). **Reste** : relecture finale avant la
  remise ; citations d'enregistrement après les suites de M.
- 2026-10-03T21:22Z : **LIV-20261003-2120-S reçu** (commit `3337377` intégré dans `0789d89`, revue MC40 « levée sous
  réserves », lue en entier, suites comprises). Assemblage `0789d89` fusionné ; aucun état UC changé. **Fait** :
  MC40-S-1 (réserve) — chapitre 13, texte de `team-setup-05` repris d'après la capture refaite sur `0789d89` : les
  notifications visibles sont celles des essais refusés juste avant (sans empreinte : « Point injoignable » ; mauvaise
  empreinte : « Le certificat présenté par le point n'a pas l'empreinte épinglée… ») et celle du coffre ; poste non
  inscrit, synchronisation après la jonction non prouvée ; ordre des essais de l'e2e décrit (illisible, sans, mauvaise,
  bonne empreinte). MC40-S-4 — `verifier-guide.mjs` contrôle les ancres des liens internes (identifiants des titres
  selon la règle de GitHub) ; mutation S4-M2 (titre « Mettre en place l'équipe » renommé) détectée puis annulée.
  MC40-S-2 et nouvelle capture `team-setup-05` : en attente de l'intégration de K `6835ace` (annoncée par la
  coordination). Référence des états passée à `0789d89`. **Vérifié (21:34Z)** : `npm run verify` code 0 (2664 tests,
  34 ignorés ; 97 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite, `npm_config_cache` redirigés) ;
  images refaites (108, 2,89 Mio : marge de 0,11 Mio sous la limite de 3 Mio) ; `verifier-guide.mjs` OK (42 états ;
  30 citations ; référence `0789d89`), relancé à 21:35Z après la reprise du texte ; `check-overlaps --chantier S`
  (21:35Z) : 0 bloquant, « vérification incomplète » (chantiers clos sans base commune dans ce clone). **Reste** :
  MC40-S-2 après K ; relecture finale avant la remise ; citations d'enregistrement après les suites de M.
- 2026-10-03T22:15Z : **LIV-20261003-2220-S reçu** (commit `8c22544` intégré, K `6835ace` intégré dans `73be456`, revue
  MC41 levée, lue en entier, suites comprises). Assemblage `73be456` fusionné ; aucun état UC changé. **Fait** :
  MC40-S-2 — chapitre 13, encadré « Point à certificat autosigné » : message de K cité (« Certificat du point non
  reconnu (DEPTH_ZERO_SELF_SIGNED_CERT) : … Rien n'a été envoyé. … ») ; « l'adresse s'enregistre » réservé à **Point de
  synchronisation**, rien n'est fait dans **Rejoindre une équipe** ; texte de `team-setup-05` aligné sur la capture
  refaite (message de K pour l'essai sans empreinte). MC41-S-1 — texte et légende de `team-setup-04` alignés sur la
  capture refaite (Bob a choisi son compte dans **Membres et rôles** ; notifications : jeton révoqué refusé juste avant,
  HTTP 403, puis coffre, puis « Compte courant : Bob »). Captures `team-setup-04` et `-05` refaites sur l'assemblage et
  relues. MC41-S-3 (facultatif) — ancres : liens, emphase et `#` fermants retirés du titre avant le calcul, tabulation
  retirée, ancre mal encodée signalée sans arrêter le contrôle (essai `%E0` détecté puis annulé) ; doublons qui heurtent
  un titre déjà suffixé et entités HTML non traités (limite gardée, aucun cas dans le guide). Référence des états
  passée à `73be456`. **Vérifié (22:28Z)** : `npm run verify` code 0 (2674 tests, 34 ignorés ; 97 e2e ; `HOME`,
  `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite, `npm_config_cache` redirigés) ; images refaites (108,
  2,90 Mio, sous 3 Mio) ; `verifier-guide.mjs` OK (42 états ; 30 citations ; référence `73be456`), relancé à 22:28Z
  après l'alignement des textes ; `check-overlaps --chantier S` (22:28Z) : 0 bloquant, « vérification incomplète »
  (chantiers clos sans base commune dans ce clone). **Reste** : relecture finale avant la remise ; citations
  d'enregistrement après les suites de M.
- 2026-10-03T23:16Z : **LIV-20261003-2320-S reçu** (commit `0fefc1a` intégré dans `8cab0fa`, K `b154b8f` intégré dans
  la même vague, revue MC42 levée, lue en entier). Assemblage `8cab0fa` fusionné ; aucun état UC changé. **Fait** :
  MC42-S-1 — capture `team-setup-05` refaite sur `8cab0fa` et relue (nouvelle fin du message de mauvaise empreinte :
  « … saisissez-la dans « Empreinte du certificat du point » du formulaire « Rejoindre une équipe » ») ; citation par
  le début commun gardée. MC42-S-2 — encadré du chapitre 13 : l'étape 3 de **Mise en place de l'équipe** n'a pas de
  champ d'empreinte (vérifié : aucun `certificateSha256` dans `PromoteWizard.tsx`), saisir l'empreinte dans **Point de
  synchronisation** ; l'adresse s'y enregistre, les échanges (jetons de l'étape 4) sont refusés ; au déménagement,
  adresse non changée, message non cité (K le change, choix MC42-S-3). MC42-S-4 (facultatif) — `verifier-guide.mjs`
  retrouve six messages du produit cités au chapitre 13 dans le chapitre et dans leur fichier source ; mutation S42-M1
  (message de K altéré) détectée puis annulée. Référence des états passée à `8cab0fa`. **Vérification** : un premier
  `npm run verify` (23:17Z-23:22Z) a échoué sur un seul test de M, `tests/unit/xlsx-lignes-bornees.test.ts`
  (« expected 1901.59 to be less than 1500 », borne de temps du test MC19-M-1) ; ce test seul a réussi 3 fois sur 3 ;
  information pour la coordination (borne de temps sensible à la charge), aucun fichier de S en cause. **Vérifié
  (23:34Z)** : second `npm run verify` code 0 (2676 tests, 34 ignorés ; 97 e2e ; `HOME`, `XDG_*`, `TMPDIR` court
  `/tmp/pos-s` retiré ensuite, `npm_config_cache` redirigés) ; images refaites (108, 2,89 Mio) ; `verifier-guide.mjs`
  OK (42 états ; 30 citations ; 6 messages du produit ; référence `8cab0fa`) ; `check-overlaps --chantier S` (23:34Z) :
  0 bloquant, « vérification incomplète » (chantiers clos sans base commune dans ce clone). **Reste** : message du
  déménagement après la relance de K ; relecture finale avant la remise ; citations d'enregistrement après les suites
  de M.
- 2026-10-03T23:43Z : reprise sans nouvelle livraison (assemblage `54f961c`, documentation seulement, fusionné) :
  **relecture finale du guide** sur la dernière intégration. Contrôles mécaniques : libellés en gras confrontés au code
  (écarts restants : mises en relief ou libellés composés dans le code) ; tous les fichiers cités existent. Relecture de
  fond par trois relecteurs en lecture seule (chap. 1-5, 6-10, 11-14 avec `README.md` et `etats.md`), chaque écart
  vérifié dans le code avant correction. **Corrigé** : chap. 4 (bouton **▾**, « Créer un autre type d'élément » n'est
  que son nom accessible) ; chap. 5 (bandeau des phases, colonne **Date prévue**, **Utiliser cette date**, Validé avec
  réserves et dérogation selon les prérequis `PhasesTab.tsx:350`, Approuver exige un impact et un commentaire,
  **Archiver** / **Sortir des archives**, limite MC11-R-1 de UC-19 citée) ; chap. 6 (**Clore** de la méthode
  d'exemple, champ **Sélection** « Tous les états (y compris terminés et annulés) », charge par semaine ou mois) ;
  chap. 8 (panneau **Modèles fournis (exemples modifiables)**, bouton **Consulter**, recette Windows sections 2 et 10) ;
  chap. 9 (hors transcription externe, **Ajouter à l'ordre du jour**, **↑**/**↓**, conservation et champ exact) ;
  chap. 10 (formats `.vcf`, `.mpx`, XML de projet ; **Importer des documents…** seulement avec un type de document) ;
  chap. 11 (**Détails**, portée selon la permission, permission **Panneaux**, avertissement réseau conditionnel) ;
  chap. 12 (colonne **Système maître**, notes générales de la réunion source) ; chap. 13 (essai sur point réel hors
  `verify`, ne vaut pas vérification) ; `etats.md` (contradiction 3 annotée ; point 9 rétabli à `09cba6d`, remplacé à
  tort à chaque relance depuis MC28 : le contrôle MC28-S-2 ne garde plus cette mention historique). **Informations
  pour la coordination** (hors fichiers de S) : `STATUS.md` UC-16 dit encore « jamais remplacé » pour l'export de vue,
  alors que UC-23 et le code (`ExportViewAction.tsx:36`) suivent R-41 ; `STATUS.md` UC-06 dit « à faire » pour l'import
  `.vcf` et `.mpx`, alors que `docs/formats/MATRICE.md` les dit couverts. **Vérifié** : `npm run verify` de 23:44Z à
  23:56Z, code 0 (2676 tests, 34 ignorés ; 97 e2e ; redirections comme avant) ; `verifier-guide.mjs` OK après les
  corrections (42 états ; 31 citations ; référence `8cab0fa`), relancé à 23:57Z ; `check-overlaps --chantier S`
  (23:57Z) : 0 bloquant, « vérification incomplète » (chantiers clos sans base commune dans ce clone). **Reste** :
  message du déménagement après la relance de K ; citations d'enregistrement après les suites de M.
- 2026-10-04T00:30Z (heure du commit) : **LIV-20261004-0020-S**, reçu à 00:16Z (commit `eaa8723` intégré dans `217ed52`, revue MC43
  levée, lue en entier ; `14fb993`, relecture finale, non encore revu : il l'est avec cette poussée). Assemblage
  `217ed52` fusionné ; aucun état UC changé. **Fait** : MC43-S-1 — chapitre 13, **Point déménagé** : même message
  (« Certificat du point non reconnu (…) : … », K `442966c`, `service.ts:1750`), adresse non changée ; « va changer »
  retiré. MC43-S-2 (facultatif) — `verifier-guide.mjs` cherche les extraits dans la déclaration visée
  (`function untrustedCertificateMessage`, `PIN_MISMATCH_JOIN_MESSAGE =`), contrôle aussi le début « Certificat du point
  non reconnu ( » et le libellé du champ dans `JoinWizard.tsx` : 8 extraits ; mutations S43-M3 (début changé dans la
  seule constante de jonction) et S43-M4 (début du message de K changé) détectées, `src` restauré par `git checkout`
  (`git status` vide sous `src`). MC43-S-3 (facultatif) — `studio-04-simulation` saisie de nouveau pendant
  « Validation en cours… » : la version de `0fefc1a` (résultat de la validation visible) est gardée, seul l'instant
  de capture différant ; information pour le responsable de l'e2e (attendre la fin de la validation avant `shot`).
  MC43-S-4 — titre de cette entrée à l'heure du commit, heure de réception dite dans le corps ; le nombre d'extraits
  est désormais affiché par le contrôle (« 8 extraits du produit retrouvés ») ; dans l'entrée de 23:16Z, « 6 messages
  du produit » était le nombre d'extraits de la liste (dont trois libellés), non une sortie du contrôle. Référence des
  états passée à `217ed52`, copie datée du 2026-10-04. **Vérifié (00:29Z)** : `npm run verify` de 00:17Z à 00:29Z,
  code 0 (2677 tests, 34 ignorés ; 97 e2e ; `HOME`, `XDG_*`, `TMPDIR` court `/tmp/pos-s` retiré ensuite,
  `npm_config_cache` redirigés) ; images refaites (108, 2,89 Mio) ; `verifier-guide.mjs` (sortie : « 42 états
  identiques à STATUS.md ; 31 citations retrouvées ; 8 extraits du produit retrouvés ; référence 217ed52 ») relancé à
  00:30Z après le retour de `studio-04` ; `check-overlaps --chantier S` (00:29Z) : 0 bloquant, « vérification
  incomplète » (chantiers clos sans base commune dans ce clone). **Reste** : citations d'enregistrement après les
  suites de M.
- 2026-10-04T01:32Z (heure du commit) : **LIV-20261004-0120-S**, reçu à 01:19Z (`14fb993` et `dec1bf5` intégrés dans `9db59ce`, revue
  MC44 « levée sous réserves », lue en entier). Assemblage `9db59ce` fusionné ; aucun état UC changé. **Fait** :
  MC44-S-1 (réserve) — chapitre 8 : **Ajouter à mes modèles** met la copie dans vos modèles (portée privée, badge
  d'origine « Bibliothèque générique », sans association), qu'on peut ensuite associer, dissocier, archiver ;
  **Copier…** vers « Bibliothèque générique de l'espace » retire les métadonnées identifiantes (sans rendre le modèle
  anonyme) et ne s'associe pas à une méthode (`TemplateView.tsx:545-552`, `documents/service.ts` selon la revue, essai
  E7) ; trois extraits du chapitre 8 ajoutés au contrôle (11 extraits). Ma correction de la relecture finale
  (« vos copies rejoignent la bibliothèque générique ») était fausse : je l'avais tirée du rapport d'un relecteur sans
  vérifier la portée de la copie dans le code. MC44-S-2 — chapitre 5 : limite MC11-R-1 retirée (levée, `STATUS.md`
  corrigé). MC44-S-3 — `README.md` : `studio-04-simulation` dite gardée de `0fefc1a` (la capture de ce passage montre
  encore « Validation en cours… »). Référence des états passée à `9db59ce`. **Vérifié (01:31Z)** : `npm run verify`
  de 01:20Z à 01:31Z, code 0 (2679 tests, 34 ignorés ; 97 e2e ; redirections comme avant) ; images refaites (108,
  2,90 Mio ; `studio-04` remise à l'identique) ; `verifier-guide.mjs` (sortie : « 42 états identiques à STATUS.md ;
  30 citations retrouvées ; 11 extraits du produit retrouvés ; référence 9db59ce ») ; `check-overlaps --chantier S`
  (01:32Z) : 0 bloquant, « vérification incomplète ». **Reste** : citations d'enregistrement après les suites de M.
- 2026-10-04T02:34Z (heure du commit) : **LIV-20261004-0225-S**, reçu à 02:21Z (`a53516b` intégré dans `58c52f0`, revue MC45 levée,
  lue en entier ; aucune relance). Assemblage `58c52f0` fusionné ; aucun état UC changé. **Fait** (facultatif) :
  MC45-S-1, S-2 — chapitre 8 : la liste des modèles est nommée par son champ **Afficher** et ses choix exacts (« Tous
  les modèles », « Sans rattachement », « Bibliothèque générique de l'espace ») ; « **vos modèles** » n'est plus en gras.
  MC45-S-3 — `verifier-guide.mjs` : un extrait peut viser la balise exacte dans le code (`<option value="none">Sans
  rattachement`, `<FormField label="Afficher"…`) tout en cherchant le libellé seul dans le guide : 14 extraits ;
  mutation (option « Sans rattachement » renommée, alors que le libellé reste ailleurs dans le même fichier) détectée,
  `src` restauré (`git status` vide sous `src`). Référence des états passée à `58c52f0`. **Vérifié (02:34Z)** :
  `npm run verify` de 02:22Z à 02:34Z, code 0 (2681 tests, 34 ignorés ; 97 e2e ; redirections comme avant) ; images
  refaites (108, 2,89 Mio ; `studio-04-simulation` encore saisie pendant « Validation en cours… » : version de
  `0fefc1a` remise à l'identique, comme le dit `README.md`) ; `verifier-guide.mjs` (sortie : « 42 états identiques
  à STATUS.md ; 30 citations retrouvées ; 14 extraits du produit retrouvés ; référence 58c52f0 ») ; `check-overlaps
  --chantier S` (02:34Z) : 0 bloquant, « vérification incomplète ». **Reste** : citations d'enregistrement après les
  suites de M.
- 2026-10-04T03:27Z (heure du commit) : **LIV-20261004-0320-S**, reçu à 03:14Z (`25db282` intégré dans `d52c9fd`, revue MC46 levée,
  lue en entier). Assemblage `d52c9fd` fusionné ; aucun état UC changé. **Fait** : MC46-S-1 — `25db282` avait remplacé
  l'extrait de `TemplateView.tsx` au lieu de lui ajouter un repère ; l'extrait de la destination « Bibliothèque
  générique de l'espace » du dialogue **Copier…** est remis, visé par sa balise (`setTarget('library')} /> …`, coupé par
  un retour à la ligne dans le code, retrouvé grâce à la normalisation des blancs) ; extrait facultatif du bouton
  **Ajouter à mes modèles** du pied de l'aperçu ajouté. Mutations essayées puis annulées (`git status` vide sous `src`) :
  SM1 (destination renommée dans le dialogue) et bouton du pied de l'aperçu renommé (l'autre bouton du même libellé
  restant) : détectées. **Ce qui est contrôlé** par les 16 extraits du produit : chap. 13 — message de K pour un
  certificat non reconnu (début et texte, dans `untrustedCertificateMessage`), message de mauvaise empreinte à la
  jonction (`PIN_MISMATCH_JOIN_MESSAGE`), libellé du champ d'empreinte (`CertificateField.tsx`, `JoinWizard.tsx`),
  rappel et case du déménagement (`PointMoveLeave.tsx`), bouton **Rejoindre l'équipe** ; chap. 8 — panneau **Modèles
  fournis (exemples modifiables)**, **Ajouter à mes modèles** (fichier, puis bouton du pied de l'aperçu), champ
  **Afficher** et ses options « Tous les modèles », « Sans rattachement », « Bibliothèque générique de l'espace », et la
  destination du même nom dans **Copier…**. Le reste du guide n'est gardé que par les états, les citations de
  `STATUS.md`, les liens, ancres et images. Référence des états passée à `d52c9fd`. **Vérifié (03:26Z)** :
  `npm run verify` de 03:15Z à 03:26Z, code 0 (2682 tests, 34 ignorés ; 97 e2e ; redirections comme avant) ; images
  refaites (108, 2,89 Mio ; `studio-04-simulation` encore transitoire, version de `0fefc1a` remise) ;
  `verifier-guide.mjs` (sortie : « 42 états identiques à STATUS.md ; 30 citations retrouvées ; 16 extraits du produit
  retrouvés ; référence d52c9fd ») ; `check-overlaps --chantier S` (03:26Z) : 0 bloquant, « vérification incomplète ».
  **Reste** : citations d'enregistrement après les suites de M.
- 2026-10-04T04:35Z (heure du commit) : **LIV-20261004-0425-S**, reçu à 04:22Z (`968bed9` intégré dans `79cee3d`, revue MC47 levée,
  lue en entier ; aucune relance). Assemblage `79cee3d` fusionné (`STATUS.md` : en-tête seul changé, aucun état UC
  changé). **Fait** (facultatif) : MC47-S-1 — les deux phrases du chapitre 8 qui citent « Bibliothèque générique de
  l'espace » sont désormais contrôlées chacune avec son contexte (« **Copier…** propose aussi la destination … » contre
  le dialogue de copie ; « **Afficher** de la liste, à … » contre l'option du filtre) ; mutation (destination de la
  phrase **Copier…** renommée dans le guide) détectée puis annulée. Référence des états passée à `79cee3d`.
  **Vérifié (04:34Z)** : `npm run verify` de 04:23Z à 04:34Z, code 0 (2686 tests, 34 ignorés ; 97 e2e ; redirections
  comme avant) ; images refaites (108, 2,89 Mio ; `studio-04-simulation` encore transitoire, version de `0fefc1a`
  remise) ; `verifier-guide.mjs` (sortie : « 42 états identiques à STATUS.md ; 30 citations retrouvées ; 16 extraits
  du produit retrouvés ; référence 79cee3d ») ; `check-overlaps --chantier S` (04:35Z) : 0 bloquant, « vérification
  incomplète ». **Reste** : citations d'enregistrement après les suites de M.
- 2026-10-04T05:28Z (heure du commit) : **LIV-20261004-0520-S**, reçu à 05:16Z (`3b60ace` intégré dans `e4eb614`, revue MC48 levée ;
  aucune relance). Assemblage `e4eb614` fusionné (`STATUS.md` : en-tête seul ; code ajouté sans écran,
  `content-store/store.ts`) ; aucun état UC changé ; référence des états passée à `e4eb614` ; images non refaites (aucun
  écran changé), `README.md` le dit (captures de `79cee3d`). **Vérifié (05:28Z)** : `npm run verify` de 05:16Z à 05:28Z,
  code 0 (2692 tests, 34 ignorés ; 97 e2e ; redirections comme avant) ; `verifier-guide.mjs` (sortie : « 42 états
  identiques à STATUS.md ; 30 citations retrouvées ; 16 extraits du produit retrouvés ; référence e4eb614 ») ;
  `check-overlaps --chantier S` (05:28Z) : 0 bloquant, « vérification incomplète ». **Reste** : citations
  d'enregistrement après les suites de M.
- 2026-10-05T10:55Z (heure du commit) : **LIV-20261005-1015-S**, reçu à 10:41Z — accusé : nouveau chantier U (ergonomie, transfert
  CH-48, R-50, R-51) noté ; fichiers de S inchangés ; U transmettra, par la coordination, la liste des écrans changés
  après chaque lot visible, et S refera ces captures ; `docs/guide/etats.md` alimentera l'écran Aide › État de
  vérification (R-50 Q4) : S garde ce fichier à jour comme jusqu'ici ; menu personnalisable, modèles « Essentiel » et
  « Complet », écran « Mon travail » : à décrire seulement après leur intégration. Assemblage `4b34514` fusionné (232
  commits ; aucun état UC changé ; `verifier-guide.mjs` déjà à 0 avant toute modification). Mises à jour d'après
  `STATUS.md` : `README.md` et chapitre 1 — recette Windows complète par un agent faite le 2026-10-04 sur `54f961c`
  (citation de UC-01 ; Word, Excel, micro réel restent au propriétaire) ; chapitre 14 — export CSV du journal avec les
  libellés de l'écran (EC-59, citation de UC-37) ; `README.md` : captures de `79cee3d`, à refaire d'après la liste de U.
  Référence des états passée à `4b34514`, copie datée du 2026-10-05. **Vérifié (10:54Z)** : `npm run verify` de 10:43Z
  à 10:54Z, code 0 (2762 tests, 36 ignorés ; 97 e2e ; redirections comme avant) ; `verifier-guide.mjs` (sortie : « 42
  états identiques à STATUS.md ; 31 citations retrouvées ; 16 extraits du produit retrouvés ; référence 4b34514 ») ;
  `check-overlaps --chantier S` (10:54Z) : 0 bloquant, « vérification incomplète ». **Reste** : captures après les lots
  de U ; citations d'enregistrement après les suites de M.
- 2026-10-05T12:40Z (heure du commit) : **LIV-20261005-1230-S**, reçu à 12:27Z — accusé : `f7ffa9f` levé et intégré dans `a5b43a0`
  (revue MC69). Assemblage `a5b43a0` fusionné ; aucun état UC changé. MC69-S-1 fait : `README.md` et chapitre 1 citent la
  seconde recette Windows par un agent (2026-10-05, `755e5bf3` : « parcours Electron 97 réussis, 1 ignoré (sources,
  paquet et application installée), installation silencieuse réussie » ; Word, Excel, micro réel et dialogues natifs
  restent au propriétaire). MC69-S-2 noté : rien de changé pour « Objectif » (lot U1 non intégré) avant la liste de la
  coordination. Référence des états passée à `a5b43a0`. **Vérifié (12:39Z)** : `npm run verify` de 12:28Z à 12:39Z,
  code 0 (2762 tests, 36 ignorés ; 97 e2e ; redirections comme avant) ; `verifier-guide.mjs` (sortie : « 42 états
  identiques à STATUS.md ; 31 citations retrouvées ; 16 extraits du produit retrouvés ; référence a5b43a0 ») ;
  `check-overlaps --chantier S` (12:39Z) : 0 bloquant, « vérification incomplète ». **Reste** : captures et textes après
  les lots de U ; citations d'enregistrement après les suites de M.
- 2026-10-05T14:32Z (heure du commit) : **LIV-20261005-1430-S**, reçu à 14:18Z — accusé : lot U1 du chantier U intégré dans `d29d65f`
  (revue MC71), fusionné ; aucun état UC changé. **Fait** (d'après `docs/ergonomie/2026-10-05-u1/README.md` et le code) :
  chap. 1 — « Méthode simple » présélectionnée, **Description** et champs de la fiche visibles, **Paramètres avancés**
  réduits au **Code du projet** et à la **Version de la méthode** (MC69-S-2), **Commencez par** sur un projet vide,
  notifications (erreurs gardées, trois au plus, **Tout fermer**) ; chap. 4 — bouton **Autre… ▾**, pastille **En retard**
  (liste, Kanban, planning) et mot « En retard » (calendrier), boutons de statut pendant une saisie non enregistrée
  (« Selon la version enregistrée : ») ; chap. 7 — tableau des projets avant les synthèses, règles sous « Comment est-ce
  calculé ? », nombre d'éléments en retard sur la carte d'un projet ; chap. 9 — **Marquer la réunion comme tenue**.
  « Windows non vérifié » inchangé partout. Captures refaites sur `d29d65f` (107 images changées ; relues :
  `02-choix-methode`, `03-liste` avec **Autre… ▾**, `f02-portefeuille` ; `studio-04-simulation` encore transitoire,
  version de `0fefc1a` remise) ; `README.md` dit les captures de `d29d65f`. Contrôle : 8 extraits du lot U1 ajoutés
  (24 extraits) ; mutation (« Autre… ▾ » renommé) détectée, `src` restauré. MC70 (facultatif) : S-1 « la mesure de la
  transcription » remise dans la phrase du sommaire ; S-2 contrôle des citations étendu à `README.md` (36 citations ;
  phrase des recettes séparée de celle sur « Windows non vérifié ») ; S-3 première recette datée du 2026-10-04.
  Référence des états passée à `d29d65f`. **Vérifié (14:31Z)** : `npm run verify` de 14:20Z à 14:31Z, code 0 (2773
  tests, 36 ignorés ; 99 e2e ; redirections comme avant) ; images (108, 2,86 Mio) ; `verifier-guide.mjs` (sortie : « 42
  états identiques à STATUS.md ; 36 citations retrouvées ; 24 extraits du produit retrouvés ; référence d29d65f ») ;
  `check-overlaps --chantier S` (14:32Z) : 0 bloquant, « vérification incomplète ». **Reste** : lots suivants de U ;
  citations d'enregistrement après les suites de M.
- 2026-10-05T15:29Z (heure du commit `8fd3641`) : **LIV-20261005-1530-S**, reçu à 15:15Z — accusé : `dc60eec` levé sous réserves,
  assemblage `0a52027` fusionné. **Fait** : MC72-S-1 notifications du chap. 1 réécrites d'après `toast.tsx` (erreurs
  ouvertes jusqu'à fermeture, trois plus récentes affichées, plus anciennes comptées ; autres messages trois au plus ;
  **Tout fermer** dès deux) ; S-2 extraits « Tout fermer » et « En retard » liés à leur balise et cherchés en gras ;
  S-3 chap. 9 : refus avec raisons affichées et bouton **Changer le statut dans « Fiche et statut »** (extrait ajouté) ;
  S-4 chap. 4 « Pendant cette saisie, les raisons… » ; S-5 ligne « Gains rapides du lot U1 » citée de `STATUS.md` avec
  **Windows non vérifié** (chap. 1, 4, 7, 9). S-6 noté : la plupart des images changées le sont par les dates
  d'exécution et le style global de U1. S-7 (facultatif) non repris. Référence passée à `0a52027` ; captures refaites
  sur `0a52027` (79 fichiers changés, `studio-04-simulation` gardée de `0fefc1a`). Mutation (deux extraits du produit
  modifiés) détectée, `src` restauré. **Vérifié (15:29Z)** : `npm run verify` de 15:17Z à 15:28Z, code 0 (2781 tests,
  36 ignorés ; 101 e2e, 1 ignoré ; redirections comme avant) ; images (108, 2,86 Mio) ; `verifier-guide.mjs` (« 42 états
  identiques à STATUS.md ; 40 citations retrouvées ; 25 extraits du produit retrouvés ; référence 0a52027 ») ;
  `check-overlaps --chantier S` (15:28Z) : 0 bloquant, « vérification incomplète ». **Reste** : lots suivants de U ;
  citations d'enregistrement après les suites de M.
- 2026-10-05T16:37Z (heure du commit) : **LIV-20261005-1630-S**, reçu à 16:26Z — accusé : MC72-S-1 à S-5 levés ;
  assemblage `0ab185e` fusionné (avance rapide). MC73-S-1 et S-2 notés (79 images confirmé). Lot U3 noté pour le
  prochain lot : le modèle par défaut reste « Complet », et aucune phrase actuelle du guide ne devient fausse sur le menu
  latéral (relu dans `docs/ergonomie/2026-10-05-u3/README.md`). Pas de texte ni de capture changés. `etats.md`, affiché
  par l'Aide (U-14), reste à S. **Vérifié** : `npm run verify` de 16:26Z à 16:37Z, code 0 (2827 tests, 36 ignorés ;
  102 e2e, 1 ignoré ; redirections comme avant) ; `verifier-guide.mjs` inchangé (référence 0a52027) ;
  `check-overlaps --chantier S` (16:37Z) : 0 bloquant, « vérification incomplète ». **Reste** : décrire U3 (« Mon
  travail », « Toutes les rubriques », « Personnaliser le menu », « Réunions », tableau de bord personnalisable, Aide ;
  arrivée provisoire sur « Projets » ; préférences non synchronisées ; Windows non vérifié) ; citations d'enregistrement.
- 2026-10-05T17:36Z (heure du commit) : **LIV-20261005-1740-S**, reçu à 17:25Z — accusé : `314a183` conforme ;
  assemblage `f82e8ab` fusionné (avance rapide). Noté : l'Aide affiche `etats.md` tel quel (essai
  `ux-aide-etats.test.ts`) ; toute correction de ce fichier reste à S. R-52 noté : estimations en heures ou en cycles ;
  « reprise d'abord » : S n'écrit que le texte du guide et ses deux scripts de contrôle (`verifier-guide.mjs`,
  `reduire-captures.mjs`), sans nouvelle fonction prévue ; une bibliothèque sera cherchée avant toute fonction nouvelle,
  sans adoption avant la réponse à Q-23. Pas de texte ni de capture changés. **Vérifié** : `npm run verify` de 17:26Z à
  17:36Z, code 0 (2844 tests, 36 ignorés ; 102 e2e, 1 ignoré ; redirections comme avant) ; `verifier-guide.mjs` inchangé
  (référence 0a52027) ; `check-overlaps --chantier S` : 0 bloquant, « vérification incomplète ». **Reste** : décrire U3
  (estimé à un cycle) ; citations d'enregistrement.
- 2026-10-05T18:21Z (heure du commit) : **LIV-20261005-1810-S**, reçu à 18:10Z — accusé : `43558e3` conforme ;
  assemblage `aa52a57` fusionné (avance rapide). Noté : l'application arrive maintenant sur « Mon travail » (U
  `c09d144`) ; ma mention d'une arrivée provisoire sur « Projets » sera remplacée dans le lot du guide qui décrira U3.
  Aucune phrase du guide devenue fausse (« Nouveau projet » présent sur « Mon travail »). Pas de texte ni de capture
  changés. **Vérifié** : `npm run verify` de 18:10Z à 18:21Z, code 0 (2844 tests, 36 ignorés ; 102 e2e, 1 ignoré ;
  redirections comme avant) ; `verifier-guide.mjs` inchangé (référence 0a52027). `check-overlaps --chantier S` est
  lancé après la poussée ; heure et résultat ajoutés à la ligne suivante. **Reste** : décrire U3 (un cycle) ; citations
  d'enregistrement.
  Après la poussée de `60e7b3f` : `check-overlaps --chantier S` à 18:21Z (18:21:18), 0 bloquant nouveau, 0 bloquant
  connu, « vérification incomplète ».
- 2026-10-07T21:0xZ : **mission locale MC75 (rôle S)** — worktree `project-os-wt/s-afef7f9ea98c`, branche
  `devin/chantier-s-guide-local-afef7f9ea98c`, assemblage de référence `afef7f9` (2026-10-07). Tâche : comparer le
  guide à l’état réel de l’application (arrivée sur « Mon travail », charte appliquée, icônes, captures) et corriger
  **uniquement** `docs/guide/**` et cette fiche.
  **Divergences relevées (preuves fichier:ligne)** :
  (1) le guide ne décrivait ni l’écran d’arrivée ni le menu ; l’application arrive sur « Mon travail » sans
  disposition enregistrée (`src/renderer/shell/menu/usePreferences.ts:27`, `DEFAULT_LANDING = 'shell:my-work'` ;
  e2e `ux-personnalisation.spec.ts` ; `STATUS.md` : « bascule intégrée au moment C MC75 ») ;
  (2) le menu est désormais rangé en groupes — modèle « Complet » : Travail, Réunions, Documents, Équipe, Réglages
  (`src/core/ui/templates.ts:31-35`) — personnalisable par « Personnaliser le menu »
  (`src/renderer/shell/menu/MenuCustomizer.tsx` : modèles Essentiel/Complet/d’équipe, « Retirer du menu », groupes
  renommés et réordonnés, « Écran d’arrivée », « Publier le modèle d’équipe »), avec « Toutes les rubriques »
  (`AllSectionsPage.tsx` : raison « Retirée de votre menu. » ou droit refusé expliqué, « Ouvrir » toujours possible)
  et « Aide » (`HelpPage.tsx` : « Pour commencer » + « État de vérification » qui affiche `etats.md` tel quel) ;
  entrée « Réunions » de tous les projets lisibles (`AllMeetingsPage.tsx` : Cette semaine / À venir / Passées /
  Toutes, recherche) ; badge « Nouveau » (`WorkspaceLayout.tsx:127`) ; pied de menu (compte ou nom, « Changer
  d’espace ») ; projets listés sous « Projets » (`slice(0, 12)`) ;
  (3) les onglets d’un projet sont regroupés : Pilotage / Vues / Suivi / Projet (`ProjectPage.tsx:108-130`) ;
  (4) personnalisations : « Mon travail » (`MyWorkPage.tsx:52-83,219`) et « Personnaliser le tableau de bord » du
  projet (`CockpitView.tsx:195-251`) ;
  (5) garde de sortie consultée par « Changer d’espace » (`WorkspaceLayout.tsx:104-108`) et branchée au Studio
  (`STATUS.md`, 2026-10-06 : « Studio branché sur la garde de sortie ») ;
  (6) charte MC86 : barre latérale sombre (`--sidebar-bg: #1b2433`), bleu `#2b5797`, une icône `lucide-react` par
  entrée principale (`src/renderer/styles.css`, `src/renderer/components/icons.tsx`) — non vérifiée sous Windows ;
  (7) « accueil de l’espace » des panneaux d’extension = écrans « Mon travail » et « Projets »
  (`MyWorkPage.tsx:281`, `ProjectsPage.tsx:108`) : formulation du chap. 11 corrigée ;
  (8) référence des états du guide : `0a52027` → `afef7f9` (sommaire, 14 chapitres, `etats.md` ; date UTC du commit :
  2026-10-07) ;
  (9) préexistant : `verifier-guide.mjs` échouait sous ce poste Windows (`core.autocrlf=true` → fichiers extraits en
  CRLF ; les titres ne sont alors plus reconnus, 3 ancres du chap. 13 signalées) ; les blobs du dépôt sont en LF —
  fichiers modifiés normalisés LF dans la copie de travail (identique au blob produit au commit).
  **Fait** : `README.md` (version du guide : référence `afef7f9`, lots U1+U3 et charte MC86, captures de `0a52027`
  dites périmées — menu à plat, barre claire, sans icônes) ; chap. 1 (arrivée « Mon travail », encarts, « Projets »,
  « Réunions », « Toutes les rubriques », « Aide », « Personnaliser le menu », limite de non-synchronisation entre
  postes) ; chap. 2 (« Changer d’espace » + garde de sortie) ; chap. 3 (garde du Studio) ; chap. 4 (groupes
  d’onglets, personnalisation du tableau de bord) ; chap. 9 (renvoi vers l’entrée « Réunions ») ; chap. 11
  (emplacements des panneaux) ; `etats.md` (référence). Aucun autre fichier.
  **Capture/code à faire** : les 108 images du guide montrent encore l’ancienne interface (captures produites sur
  `0a52027` ; `shot()` capture la fenêtre entière — `tests/e2e/app.ts:55-61`, barre latérale comprise) ; les écrans
  nouveaux (Mon travail, Toutes les rubriques, Personnaliser le menu, Aide, Réunions globales) n’ont pas de capture
  dans le guide ; les captures `u3-*` (`ux-personnalisation.spec.ts`) et `u2-charte-*` (`ux-charte-captures.spec.ts`,
  sous `docs/ergonomie/2026-10-06-charte-appliquee/`) ne sont pas copiées dans `docs/guide/images/` — à refaire par un
  passage e2e sur l’assemblage courant (hors mission : S ne modifie pas les tests).
  **Vérifié** : `node docs/guide/verifier-guide.mjs` → « Guide : liens et images valides (108 images citées,
  2.86 Mio ; 42 états identiques à STATUS.md ; 45 citations retrouvées ; 25 extraits du produit retrouvés ; référence
  afef7f9) » ; `git diff --check` : rien ; périmètre : seuls `docs/guide/**` et cette fiche.
  **Reste** : captures à refaire sur l’assemblage courant (e2e, hors mission S) ; recette humaine Windows inchangée
  (Word, micro réel, dialogues natifs).
- 2026-10-08T06:2xZ : **mission locale (rôle S) — captures du guide refaites sur l’assemblage** — worktree
  `project-os-wt/k-retrait`, branche `devin/s-captures`, assemblage `0dfc8e8` (HEAD du worktree ; la mission ne
  touche pas `src/`, la construction est donc celle de ce commit). Tâche : régénérer les 108 images (ancienne
  interface : menu à plat, barre claire, sans icônes) et donner une capture aux écrans nouveaux.
  **Fait** : `node scripts/build.mjs` (le `dist/` présent datait d’avant `0dfc8e8`) ; suite e2e complète relancée
  (`node scripts/run-e2e.mjs`, `ELECTRON_RUN_AS_NODE` retiré de l’environnement de la commande, `D:\Git\usr\bin`
  ajouté au `PATH` pour OpenSSL — recette des tests HTTPS) : **106 réussis, 1 ignoré** (bac à sable réel de
  `extensions-host`, attendu), **0 échec**, 9,8 min ; les PNG de `test-results/screens/` recompressés par
  `reduire-captures.mjs` (900 px, qualité 0,5, Chrome du poste via `CHROMIUM=` — le Chromium de Playwright n’est pas
  téléchargé sur ce poste) : **114 images, 2,62 Mio**.
  Six écrans nouveaux cités — chap. 1 : `u3-02-mon-travail` (« Mon travail »), `u2-charte-0-menu` (menu rangé,
  icônes), `u3-04-toutes-les-rubriques`, `s-02-aide-pour-commencer` (« Aide › Pour commencer »),
  `u3-05-personnaliser-le-menu` ; chap. 9 : `s-01-reunions-globales` (entrée « Réunions » de tous les projets).
  Les deux `s-*` viennent du nouveau parcours borné `tests/e2e/guide-captures.spec.ts` (autorisé par la mission) :
  ces deux écrans n’étaient photographiés par aucun parcours existant (« Réunions » était cliquée mais pas capturée
  dans `ux-personnalisation.spec.ts` ; « Pour commencer » est le panneau d’ouverture d’« Aide », `u3-07` n’en
  montre que « État de vérification »). `README.md` : note « captures de `0a52027`, ancienne interface » remplacée
  (captures de `0dfc8e8`, charte visible) ; `studio-04-simulation` est à nouveau produite par le passage courant —
  l’état transitoire constaté sur `0a52027` ne s’est pas reproduit (l’`expect` « autorisée » précède `shot`,
  `studio.spec.ts:91-92`). Aucun nom d’image n’a changé : aucune autre référence à retoucher.
  **Vérifié** : `node docs/guide/verifier-guide.mjs` → « Guide : liens et images valides (114 images citées, 2,62
  Mio ; 42 états identiques à STATUS.md ; 45 citations retrouvées ; 25 extraits du produit retrouvés ; référence
  afef7f9) » ; sondage de pixels sur 10 PNG (Chrome + canvas, script temporaire hors dépôt) : barre latérale
  `#1b2433` (charte MC86) sur toutes les captures d’espace — `01-accueil` reste l’écran hors espace, sans barre —
  et aucune zone de contenu blanche/vide (1,8 % à 26 % de pixels non blancs ; 26 % = dialogue modal ouvert).
  **Captures non automatisables** : aucune — tous les écrans cités ont une capture produite par un e2e.
  **Reste** : revue visuelle humaine des 114 images (le contrôle automatique garantit existence, citation, poids et
  la barre latérale, pas le contenu détaillé de chaque écran) ; recette humaine Windows inchangée (Word, micro
  réel, dialogues natifs) ; captures `u1-*`, `u3-01`, `u3-03`, `u3-06`, `u3-07` produites mais non citées —
  disponibles dans `test-results/screens/` si un chapitre veut s’en servir plus tard.

- 2026-10-09T08:2xZ : **mission locale (rôle S) — captures comptes/équipe/sync/réunions/import auditées, dérives
  régénérées** — worktree `project-os-wt/ctrl-afef7f9ea98c`, branche `devin/s-captures-r48`, assemblage `e50759cd`.
  Demande `REP-20261009-1000-S-CAPTURES` : `team-setup-04` montrait encore l'ancien refus (« …fournir son état
  (HTTP 403) ») au lieu de « Le point refuse ce jeton : vérifiez son adresse et sa valeur. » ; audit borné des captures
  comptes, équipe, hébergement, synchronisation, réunions, connecteurs et import ; écart EC-61 à documenter.
  **Fait** : `node scripts/build.mjs` puis deux passages e2e des specs productrices des captures auditées, puis la
  suite complète `node scripts/run-e2e.mjs` (`ELECTRON_RUN_AS_NODE` retiré de l'environnement de chaque commande,
  `D:\Git\usr\bin` au `PATH` pour OpenSSL) : **106 réussis, 1 ignoré (attendu), 0 échec**, 6,6 min. Détection de
  dérive par pixels >64 entre le PNG courant (réduit à 900 px) et le WebP du guide, croisée avec la variance mesurée
  entre deux passages e2e : une dérive diffuse ≤0,3 % vient de l'anticrénelage et des données variables (jetons,
  chemins temporaires, adresses, dates) ; une dérive concentrée en lignes denses signe un libellé changé.
  **10 captures remplacées** (900 px, qualité 0,5, même conversion canvas que `reduire-captures.mjs`, Chrome du poste
  — le Chromium de Playwright n'est pas téléchargé ici) : `team-setup-04-rejoint-depuis-accueil` (sous Windows le
  coffre DPAPI est disponible : la jonction inscrit le poste et la capture montre « Point de synchronisation » ;
  légende et paragraphe dits en conséquence), `access-03-apercu`, `access-05-consequences`, `hosting-01-jeton`,
  `hosting-02-en-marche`, `h01-correspondances`, `h02-apercu`, `h03-compte-rendu`, `h07-documents`,
  `h09-decisions`.
  **Auditées sans remplacement** : `access-01`, `access-02`, `team-setup-01/02/03/05`, `sync-01`,
  `sync-move-01/02`, `sync-leave-01/02`, `c01` à `c08`, `s-01`, `m05-capture`, `m08`, `h04`, `h06`,
  `j01` à `j04` (`j02b` compris), `m05-webdav-politique` — la dérive mesurée s'explique par les données du
  passage ou l'anticrénelage, pas par un changement d'écran. Les autres captures citées (hors périmètre de la demande)
  sont produites par la suite complète et laissées telles quelles.
  **EC-61** (`docs/coordination/ECARTS.md:71`) : la limite est déjà écrite au chapitre 2
  (`02-espace-sauvegarde.md`, encadré « Contenu complet » : export JSON et sauvegarde contiennent toutes les données
  de l'espace, y compris celles des autres comptes) et rappelée dans `etats.md` (UC-03) — auditée, conservée sans
  modification ; l'aide d'export dans le produit relève d'un autre chantier (`src/**` hors mission).
  **Vérifié** : `node docs/guide/verifier-guide.mjs` → « Guide : liens et images valides (114 images citées, 2,61
  Mio ; 42 états identiques à STATUS.md ; 45 citations retrouvées ; 25 extraits du produit retrouvés ; référence
  afef7f9) » ; `npm run typecheck` → code 0 ; `git diff --check` : rien ; seuls `docs/guide/**` modifiés (+ cette
  fiche) ; rapport : `.git/devin-parallel/rapport-s-captures.txt`.
  **Reste** : revue visuelle humaine des 10 images remplacées ; les captures non remplacées gardent les données
  d'essai du passage du 2026-10-08 (dates, jetons, chemins) ; recette humaine Windows inchangée (Word, micro réel,
  dialogues natifs).

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T6-COLONNES, lot T6a** (D-63, D-100 ; replier, insérer, déplacer et glisser les colonnes, aucune migration) pour `docs/guide/04-projets-vues.md` (section neuve et phrases devenues fausses), « uniquement » ce que `docs/chantiers/T6-COLONNES.md` écrit dans « Fichiers attribués » pour le lot T6a ; aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER (lot T7c), T8-VUES (lots T8a à T8c) et T9-PROJETS-FAVORIS-COPIE (lot T9a)** (D-63, D-109) pour `docs/guide/04-projets-vues.md` et `docs/ergonomie/GLOSSAIRE.md`, « uniquement » ce que les fiches `docs/chantiers/T7-LISTES-A-COCHER.md`, `T8-VUES.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent dans « Fichiers attribués » pour ces lots. Ordre pour les fichiers communs : T6 (lots T6b et T6c) d'abord, puis T7c, T8 et T9a dans l'ordre de leur intégration ; le guide 04 est écrit en dernier par chaque lot, après l'intégration de T6. Les lots T7a, T7b, T9b, T9c, T10, T11 et T12 ne sont PAS accordés par cette annonce. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T10-RECHERCHE-GLOBALE, lots T10a et T10b** (D-63, D-111 ; recherche globale dans les projets, cartes, réunions, commentaires, notes) pour `docs/guide/04-projets-vues.md` et `docs/ergonomie/GLOSSAIRE.md`, « uniquement » ce que `docs/chantiers/T10-RECHERCHE-GLOBALE.md` écrit dans « Fichiers attribués » pour ces lots. T6 est close (D-110). Le lot T10c (cases) n'est PAS accordé : il attend T7a. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T7-LISTES-A-COCHER, lots T7a puis T7b** (D-115 ; plusieurs listes à cocher, progression, responsable et échéance par case, conversion en carte ; migrations `checklists.0002_lists` et `checklists.0003_case_details`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que `docs/chantiers/T7-LISTES-A-COCHER.md` écrit pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lot T11a** (D-119 ; socle d'événements, boutons de carte et de tableau) et à **T10-RECHERCHE-GLOBALE, lot T10c** (cases à cocher dans la recherche, aucune méthode neuve) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T11-AUTOMATISATION-1.md` et `T10-RECHERCHE-GLOBALE.md` écrivent pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-02 — **Annonce d'ORCH (P-6) : passage accordé à AIDE-T6-T10** (D-120) pour `docs/ergonomie/GLOSSAIRE.md` (lignes neuves seulement).

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T11-AUTOMATISATION-1, lots T11b puis T11c** et à **T9-PROJETS-FAVORIS-COPIE, lot T9b** (D-123) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que les fiches `docs/chantiers/T11-AUTOMATISATION-1.md` et `T9-PROJETS-FAVORIS-COPIE.md` écrivent pour ces lots. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2 (lots T12a, T12b), T9-PROJETS-FAVORIS-COPIE (lot T9c) et T7-LISTES-A-COCHER (étape des rappels des cases)** (D-127) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md`, « uniquement » ce que leurs fiches écrivent pour ces lots ; ajouts seulement. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passage accordé à F3C-MESSAGE-INCONNU** (D-129) pour `docs/guide/16-partage-de-projet.md` (la phrase de D-99 et une phrase neuve), « uniquement » ce que la fiche écrit.

2026-11-03 — **Annonce d'ORCH (P-6) : passages accordés à T12-AUTOMATISATION-2, lot T12c** (D-131 ; commandes sur échéance, migration `rules.0003_due_markers`) pour `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`, `tests/unit/access.test.ts`, `tests/unit/migrations-frozen.test.ts`, `src/core/journal/action-labels.ts` et `docs/guide/04-projets-vues.md` et les fichiers d'écran que la fiche liste pour ce lot, « uniquement » ce que `docs/chantiers/T12-AUTOMATISATION-2.md` écrit ; ajouts seulement. Aucune session ne tourne pour ce titulaire.

2026-11-03 — **Annonce d'ORCH (P-6) : passage accordé à CORR-T12-REPRISE** (D-135) pour `docs/guide/04-projets-vues.md` (section « Règles automatiques » : la phrase « elle reprend quand le projet est rendu » et une phrase neuve sur la levée de la pause), « uniquement » ce que la fiche écrit.

2026-11-03 — **Annonce d'ORCH (P-6) : passage accordé à F3D-RETOUR-LECTURE-SEULE** (D-137 ; copie rendue en lecture seule, D-132 (4), D-136) pour `docs/guide/16-partage-de-projet.md` (lignes citées à l'étape 3 de la fiche), « uniquement » ce que la fiche écrit.

2026-11-04 — **Information d'ORCH** : CAL-b n'écrit pas le guide (aucun écran) ; la liste des jours fériés codée par CAL-b est marquée [H] jusqu'à confirmation du propriétaire.

2026-11-04 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-c** (D-150 ; jours de chaque personne) pour un fichier du guide relevé à l'étape 0 (section « Jours de travail »).

2026-11-04 — **Annonce d'ORCH (P-6) : passage accordé à SM-09-STUDIO-FRISE-ETAPES** (D-154 ; frise des étapes) pour `docs/guide/03-methodes-studio.md` (uniquement une section « Frise des étapes »).

2026-11-05 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-d** (D-158) pour `docs/guide/04-projets-vues.md` (section « Règles d'échéance ») et `docs/guide/13-comptes-equipe.md` (section des jours de travail).

2026-11-05 — **Annonce d'ORCH (P-6) : passage accordé à SM-10-STUDIO-PROBLEMES-PUBLICATION** (D-161) pour `docs/guide/03-methodes-studio.md` (uniquement une section « Vérifier et publier »).

2026-11-05 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-e** (D-162) pour le fichier du guide des rappels relevé à l'étape 0 (uniquement une phrase « jours de travail »).

2026-11-05 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-f** (D-164) pour `docs/guide/04-projets-vues.md` (uniquement les phrases du bouton « échéance dans N jours » et de l'échéance d'une carte qui se répète) et `docs/guide/13-comptes-equipe.md` (uniquement la phrase de transition, `:257` et `:277`).

2026-11-08 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-g** (D-170) pour `docs/guide/06-risques-budget.md` (section « Charge et capacité ») et `docs/guide/07-portefeuille.md` (section « Charge partagée ») (« uniquement » ce que le bloc « CAL-g » de la fiche CAL écrit).

2026-11-08 — **Annonce d'ORCH (P-6) : passage accordé à CAL-JOURS-DE-TRAVAIL, lot CAL-k** (D-172) pour `docs/guide/13-comptes-equipe.md` (uniquement le paragraphe du rythme de l'équipe, jamais `:257` ni `:277`).

2026-11-08 — **Annonce d'ORCH (P-6) : passage accordé à SM-11-STUDIO-VERSIONS** (D-173) pour `docs/guide/03-methodes-studio.md` (uniquement ce que la fiche SM-11 écrit : versions, archiver, restaurer, note, auteur).

2026-11-10 — **Annonce d'ORCH (P-6) : passage accordé à SM-12-STUDIO-GALERIE** (D-188) pour `docs/guide/03-methodes-studio.md` (uniquement ce que la fiche SM-12 écrit : la page « Méthodes » en cartes, les quatre chemins de création, la liste « Versions », les boutons renommés).
