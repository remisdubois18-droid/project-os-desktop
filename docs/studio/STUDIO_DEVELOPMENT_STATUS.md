> **Version 1 (2026-11-03), après la passe de mise en cohérence de la Phase 0.** Contrôle final : **cohérence partielle** — 3 points bloquants restaient (questions différentes d'un document à l'autre, règle du relais non posée, nombres de l'exemple E09) ; les deux premiers sont réglés par la liste FINALE des 8 questions de `docs/studio/phase0/COHERENCE_V1.md`, qui prime sur les questions citées ici ; le troisième et 21 points non bloquants sont à corriger par le lot SM-01 avant tout lot de code qui en dépend. Repères : I-xx, E-xx, AR-xx et ARB-I-xx, ARB-E-xx, ARB-R-xx désignent les mêmes repères de l'arbitrage (`docs/studio/phase0/ARBITRAGE.md`) ; « R-xx » seul : réponse du propriétaire du registre.

# Studio de méthodes — journal de développement

Base `ab4c4d64`, relu à `e70d7d68` (seul ajout : CORR-T12-REPRISE, aucun fichier du Studio). Au 2026-11-03 ; canonique, nouveau ; tenu par ORCH à chaque intégration (§51).
Légende : [D] décision du propriétaire · [V] vérifié · [H] hypothèse · [P] proposition ou choix d'ORCH, jamais une décision du propriétaire · [O] point ouvert. ARB-I-xx, ARB-E-xx, ARB-R-xx : repères de l'arbitrage (`docs/studio/phase0/ARBITRAGE.md`) ; « R-xx » seul : réponse du propriétaire.

En mots simples : rien n'a encore changé dans le logiciel. Des défauts sont prouvés : un projet en « Étude » qui passe à une version ajoutant « Cadrage » avant ne peut plus être clôturé normalement. Les questions vous seront posées une seule fois, après correction des documents.

## 1. Terminé
- Phase 0, étape A : inventaire, sondes P1 à P5, M1 à M4, R1, R2, mesures, 15 licences, audit des paquets [V], hors dépôt ; SM-01 les range.
- Étapes B à D : brouillons v0 et contrôle de cohérence (`docs/studio/brouillons-phase0/`) [V].
- Arbitrage et six documents [P]. Quatre relectures du 2026-11-03 : non conformes en l'état, 6 bloquants (§9 b).
- Aucun lot SM ; aucun fichier de `src/` du Studio modifié [V].

## 2. En cours
- Correction du canon et des six documents (§9 b) ; verdict de cohérence à écrire ici par SM-01 avant le moment A de SM-09 et de SM-13.
- SM-03 : maquette construite hors dépôt (`studio-maquette.html`, dossier de session), non validée par sa relecture : à corriger, ranger en `docs/studio/maquette/index.html` avec doctype et charset, faire relire par une personne. Étape E du §59 : **PARTIELLE**.
- Hors Studio : F3D actif (registre:248) ; SM-04, 06, 11, 13, 17, 19, 20 et 26 passent après lui. CAL-a actif, sans fichier commun. CORR-T12-REPRISE clos (D-138) : CAL-b ne l'attend plus.

## 3. À faire (rang dans les files)
- Prêts [P] : SM-01, SM-02, SM-03 (Phase 0) ; hors Studio, CORR-MIGRATIONS-FIGEES (« CORR ») et MAJ-DEPENDANCES-SECURITE (« MAJ »). SM-05, puis SM-04, SM-06, SM-07 (après F3D) et SM-08 : après le sort de l'engagement de D-133 (§5). Ensemble : 99 à 183 $ [H].
- Files : `core/**` (registre:942) F3D → SM-04 → 06 → 07 → 11 → 13 → 14 → 17 → 26, SM-28 et SM-33 au moment A ; `DraftEditor.tsx` (944) SM-09 → 10 → 11 → 23 → 27 → 29 ; `PublishDialog.tsx` SM-10 → 11 → 16 ; `documents/service.ts` (937) F3D → SM-19 ; `PhasesTab`, `ClosurePanel` (948) SM-14 → 17 → 20 → 22 ; `NewProjectWizard`, `MigrationPanel` (949) SM-12 → 22 → 26 ; `simulation.ts`, `method-validation.ts` (943) SM-04 → 13 → 24.
- `access/service.ts` (934) : SM-08 vient après neuf tranches inscrites (uc08-FIP-a à pil-PIL-V2), ou après leur reclassement par SM-01 (annonces P-6).

## 4. Décisions prises
Du propriétaire [D] :
- D-133 : « une méthode est une donnée » ; méthode DSI « de référence fournie » ; ne rien supprimer ; arbitrage avant toute décision difficilement réversible (§50).
- D-132 (2) : jours de travail partout. D-136 (3) : versions déjà publiées en jours du calendrier.
- D-64 (1) (Kanban) : « Archiver », restaurable. D-66, D-69 : le Kanban ne fait jamais avancer le projet.
- D-60 (14), confirmée par D-114 : un compte à lecture partielle n'apprend rien de ce qu'il ne lit pas.
- D-61 : relais par paquet, un seul écrivain à la fois. D-63 : ORCH lance tout chantier prêt sans chevauchement bloquant, dépendances respectées ; jamais une décision métier, une validation officielle ni une règle de sécurité.
- D-31 (RC-16) : tout compte actif crée un projet ; droit en lecture ou en modification par projet.
- REV-ST-1 : passage à une copie de sa méthode. REV-ST-2 : « Réglable, par défaut selon les recommandations ». REV-ST-3 (b) : boutons absents sans droit. Q-STU-6 : huit méthodes prêtes à l'emploi « Sur demande ».
- CLAUDE.md : DSI (Exempleville) en pack facultatif, hors du noyau ; pas d'« Expression_Besoin » ; rien d'obligatoire en réseau, cloud ou IA.

Choix d'ORCH réversibles [P], annoncés par SM-01 : brouillon archivé (ARB-I-06) ; « Archiver / Restaurer » ; méthode sans sorte ni étape bloquante (ARB-R-29) ; bouton de publication (ARB-I-11) ; garde provisoire (ARB-I-05) ; étape validée jamais rouverte (ARB-I-04) ; corbeille et objets non lus hors des comptes ; bornes ×3 (ARB-I-19) ; pas d'enregistrement automatique (ARB-R-17) ; projet créé en deux temps (ARB-R-05) ; décideur de clôture lu ; présences en option (ARB-R-30) ; mots changés en une fois ; « règle de la méthode », « documents » et « Bilan » au lieu des mots de la mission (§4, §16, §25).

Reportés [P] : « Rétablir l'étape » (ARB-I-12, non demandé) ; conditions d'entrée (ARB-R-15, prérequis de la sortie précédente) ; mode graphique (ARB-R-24, §20) ; méthode par défaut réglable (ARB-R-19, après Q-DSI) ; import « depuis un document » (§14 : aucun format, extraction approximative ou par IA). Écart gardé au §7 : 0 étape avec des sortes (ARB-R-29).

## 5. Hypothèses et points ouverts
- [H] Estimations ; un point ≈ 24 ms (extrapolé) ; version installée candidate 0.8.0 (ARB-E-05).
- [O] Blocages : Q-FORMAT, Q-VALIDATIONS → SM-13 et suite ; Q-FOURNI → SM-17, SM-20 ; Q-RETROACTIF → SM-22 ; Q-MIGRATION → SM-26 ; Q-DSI → SM-31, SM-32 ; Q-DUREES → SM-33 ; Q-MOT → SM-27.
- [O] À réécrire avant d'être posées : Q-FORMAT (fichier du projet déjà refusé entre versions, §9 a) ; Q-VALIDATIONS (l'option 3 retire « exception permise » ; trois règles imposées à toutes les options) ; Q-DUREES (mardi 1er décembre, comme `workdays.ts` ; options contraires à D-132 (2)) ; Q-DSI (« de référence fournie », livrable 21, niveaux de criticité, source non lue) ; Q-FOURNI, Q-RETROACTIF, Q-MOT (formulation).
- [O] Au propriétaire avant d'agir : `core.0014` et suivantes, à sens unique (un espace mis à jour ne s'ouvre plus avec la version précédente), avant le moment A de SM-11 ; ARB-R-21, règle de sécurité (D-63) ; d'ici là, le relais garde son comportement actuel.
- [O] D-133, partie « [Lancé par ORCH] » : « les lots ne partent qu'après ces documents et les réponses du propriétaire… », donc tous. Avant SM-04 à SM-08 : amendement écrit d'ORCH dans DECISIONS, ou changements de comportement retenus.
- [O] Droits du Studio : REV-ST-2 « Réglable » face à D-31 et RC-16 ; [Utiliser] reste pour tout compte (`catalog.ts:198`).
- [O] Sans lot : import local sans droit d'import (`PackDialogs.tsx:265-269`, à SM-18) ; « corruption de modèle » (§22) ; champ lu par une règle retiré (§40) ; « 1.0 » affiché « 1.0.0 » ; versions entre 1,75 et 10 Mio ; copie de sécurité avant un changement de version.

## 6. Risques
- Contrat v2 révisable jusqu'à SM-34 (ARB-R-11).
- « Étape » : 158 fichiers de `src`, 411 d'essais (ARB-R-07).
- uc08-LST (`abc36fbd` : +113 / −10 sur `access/service.ts`, +519 / −73 en tout ; branche à `d705ade1` avec un patch G0) non relue : SM-01 tranche [V exécuté].
- `sortKeys` corrigé (SM-04) changerait l'empreinte d'une version publiée portant une clé `__proto__`, alors illisible (`canonical.ts:6-16`, `methods.ts:124-129`) : ne pas toucher `canonicalJson`.
- Moment A : CAL-g contre SM-07, SM-08 ; CAL-i contre SM-11, SM-13 ; SM-33 après CAL-b, CAL-c.
- Sans DSI : ni preuve du §38 ni livrable 21 du §58. Rien sous Windows.

## 7. Dette technique
- `deleteDraft` efface (`core/methods.ts:332-339`) ; `record()` lit sans schéma (`:114-133`).
- Schéma v1 hors d'un lecteur unique : 12 fichiers, 19 appels (ARB-I-14).
- `valueOf` lit les clés héritées (`conditions.ts:124-129`).
- « Étapes » = états d'une carte (`mots-methodes.ts:54`). « dérogation » affiché une fois (`remote-history.tsx:139`).
- Seule borne d'une définition : 10 Mio (`api/common.ts:48`).
- STU (:92) et UC08 (:89) « actifs » à l'arrêt, G (:64) : SM-01.

## 8. Tests
- `npm run verify` s'arrête sur ce poste à `formats-matrix` (D-134) : e2e lancé à part. Dernier e2e complet : 456 réussis, 0 échec (D-138) [V lu].
- Studio : 15 specs e2e ; 9 autres ouvrent l'éditeur. Bouton « Publier définitivement… » : 15 specs e2e et 1 essai unit-web. Trois unit-web lisent les écrans (`?raw`) : `e-methode-publication` (SM-10, SM-11), `e-methode-assistant` (SM-11, SM-25), `e-methode-essai-ecran` (SM-23).
- Sondes de la Phase 0 : compilées par `npm run typecheck` ; SM-01 les rend compilables ou les exclut. Mesures : STUDIO_CURRENT_STATE §9.
- SM-02 remplit : référence des 19 méthodes, un seul point, 2 seuils du §33, « essai → lot », clavier, contraste, zoom, 1024×640, 1366×768.

## 9. Problèmes connus
**a) Produit [V]**
- P1, R1, R2 (`canClose` faux, `blocking` vide ; `core/phases.ts:358-361`) ; étape validée rouverte ; M1 : SM-06, puis SM-26.
- P3 publiable ; plantage à 2 000 niveaux ; `filled('constructor')` ; blocs invalides importés : SM-04.
- Lectures qui écrivent : `phases.overview`, `closureOverview` et le portefeuille (`portfolio/service.ts:493`) ; corbeille comptée : SM-07.
- Textes `all_items`, `min_items` comptant des éléments non lus (`domain/phases.ts:48`, `:60`) : écart à D-60 (14). « Utilisée par N projets » : limite écrite (`access/service.ts:155`). SM-08 lève les deux : nombres recomptés sur les éléments lus, plus la phrase « Vérification incomplète… », sans nombre ni nom.
- `verify.ts:315` : SM-11. STU-5 b : SM-19.
- Fichier du projet refusé entre versions de structure (`verify.ts:88-100`, avant la méthode).
- `npm audit` : 27 failles (arbitrage), 29 au rejeu (basses 3 → 5) ; 0 critique, 4 hautes (electron, zod, vite, undici) ; tout en devDependencies sauf `pdfjs-dist`. 3 migrations non figées : CORR.

**b) Documents (relectures)**
- Canon corrigé ici : ARB-I-04 (la première étape non passée située après l'étape décidée ; une étape placée avant relève d'ARB-I-05, puis de Q-MIGRATION) ; repères R-xx renommés ARB- ; ARB-R-21 et `core.0014` hors des choix réversibles.
- E09 (« 3 problèmes ») impossible avec les données et les contrôles de SM-24 ; E16 promet une copie de sécurité qui n'existe pas : SM-01.
- Maquette : Test A compté à 10, point « pour information » bloquant, méthode vide publiable, champs grisés, motif d'archivage facultatif, fonctions gardées absentes, pas de doctype, « aménagement de locaux » (absent de la mission).

## 10. Prochain chantier
SM-01 (ORCH) : corriger puis ranger canon, documents, preuves (étude du marché, fiches §9) et maquette ; registre, uc08-LST ; accords du §5 ; questions corrigées, posées une fois. En parallèle : SM-02, SM-03, CORR, MAJ.

## 11. Matrice de traçabilité (§53)
Une ligne par paragraphe ou groupe ; SM-01 détaille en `B-§NN.n` [P].

| § | Lots | Preuve | État |
|---|---|---|---|
| 1-3, 60 | SM-03, SM-12, SM-29, SM-30 | maquette, sm30 | maquette non validée |
| 4 | SM-27, SM-29 | e-methode-mots | Q-MOT |
| 5, 6, 59 | Phase 0, SM-01 | contrôle de cohérence | à refaire |
| 7 | SM-13 à SM-17, SM-20 | parité SM-02 | entrée d'étape reportée |
| 8 | SM-01 | étude du marché | synthèse v0 seule [O] |
| 9 | SM-01 | 15 licences, fiches | hors dépôt |
| 10-12 | SM-11, SM-13 | sm11, sm13 | Q-FORMAT |
| 13, 15-17 | SM-09, SM-12, SM-25 | e2e SM-02 | à faire |
| 14 | SM-12, SM-18 | stu-partage-import | document reporté ; import local [O] |
| 18, 19, 21 | SM-22, SM-23 | sm22, e-methode-essai | Q-RETROACTIF |
| 20 | SM-13 | — | reporté |
| 22 | SM-04, SM-10, SM-24 | sm04, sm24 | corruption de modèle [O] |
| 23-26 | SM-06, SM-11, SM-16, SM-26 | sm02-impasses | Q-MIGRATION |
| 27-30 | SM-04, SM-08, SM-18, SM-19, SM-21 | sm08, sm18, sm21 | à faire |
| 31-33 | SM-02, SM-29 | studio-performance | 2 seuils à fixer |
| 34-37, 39, 48 | SM-02, SM-30 | référence, sm30, Test A | à faire |
| 38, 41 | SM-31, SM-32 | sm32 | Q-DSI |
| 40 | SM-04, SM-24 | sm04, sm24 | champ lu [O] |
| 42-46, 57 | SM-21, SM-34, CORR, MAJ | guide, notes, migration forcée à échouer, checklist, audit | à faire |
| 47 | SM-05 et lots qui journalisent | injection rejouée | à faire |
| 58 | SM-34 | PLAN §7.1 | livrable 21 : Q-DSI |
| 49-56, 61-63 | chaque lot | revue §56 | en vigueur |

## 12. Journal des mises à jour
- 2026-11-03 : création par la passe d'arbitrage.
- 2026-11-03 : corrigé d'après les quatre relectures.
