# Cartographie de l'existant — L2-jalons — Lot 2 point 4 « Preuve exigée au jalon », extension A « Décideur obligatoire », situations 04 (rôles, délégation et visa) et 24 (revues spécialisées et signature)

*(Lecture seule de `claude/mandat-autonomie-cp` à `c45633769`/`4c6e8bcd8`, 2026-12-07 ; numéros de ligne à revérifier avant usage : le lot 1 a décalé `meetings/service.ts`, `portfolio/service.ts`, `dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `meetings.ts`, guide 07 ; voir `CRITIQUE-CARTOGRAPHIE-2026-12-07.md`.)*

## Notes du lecteur

Lecture seule sur /home/user/wt-mandat (claude/mandat-autonomie-cp, tête c45633769). Rien n'a été exécuté : ni build, ni vitest, ni e2e. Les essais cités sont des essais existants, lus mais pas rejoués.

Constats principaux :

1. Preuve au jalon. Le contrôle du jalon lit uniquement l'état de l'élément porteur (obligations.ts:83-86). Le module documents sait déjà quelle version est validée et si une version attend examen (documents.ts:495-515, service.ts:3091). Le module docreviews rattache déjà chaque visa à sa version (bao21-visa-circuit.test.ts:361). Le contrôle du jalon (phases.ts) ne lit ni l'un ni l'autre. L'écart tient donc à un port de lecture et à un niveau de preuve dans le contrat de méthode. Il n'y a ni table nouvelle ni changement des circuits de visa.

2. Contradiction à lever par le propriétaire. ADR-R7 § 4 (docs/chantiers/R-noyau.md:88-93) dit que le décideur attendu est une information, jamais une condition, et réserve au propriétaire (R-03) le choix d'en faire une condition bloquante. Le mandat D-288 formule cette demande ; il faut la confirmer explicitement pour les jalons marqués « approbation réservée » (question en EXT-A-4).

3. Anomalie relevée (EXT-A-3). phases.ts:548 compare des noms, pas des comptes, pour tracer l'écart de décideur. C'est contraire à la règle appliquée aux visas (« la garde ne lit jamais le nom »). L'écart peut ne pas être tracé ou être tracé à tort. Correctif S, essai rouge d'abord.

4. Anomalie de Studio (EXT-A-10). Le moteur lit le décideur des points de validation et de la clôture, et des méthodes de la bibliothèque le renseignent, mais le Studio n'a pas de commande pour le régler.

5. Situation 04. Les absences validées (BAO-27) restent propres au poste et ne sont pas répliquées : elles ne peuvent pas fonder une délégation entre postes. La délégation doit être portée par l'attribution de rôle, qui est répliquée.

6. Situation 24. Aucune signature électronique (guide 08:213-214). Le seul contournement impose une sortie vers le portail du prestataire puis une ressaisie par « visa reçu inscrit ». C'est un écart ouvert tant qu'aucun prestataire n'est choisi et chiffré.

Chantiers. Aucun chantier actif du registre ne détient obligations.ts, phases.ts, VisaPanel.tsx, ClosurePanel.tsx, PhasesTab.tsx ni ExpectedDocuments.tsx : SM-17, SM-22, BAO-21, R et STU sont clos, et UC20/UC22 sont tenus par COORD, c'est-à-dire la coordination qui conduit MANDAT-AUTONOMIE. Deux zones sont touchées en lecture seulement :
- SD (en pause, D-282) pour documents/** et sync/** : lecture par un port, et même garde au rejeu (EXT-A-9) ;
- EQUIPE-DROITS (en pause) pour access/** : à éviter, avec des gardes métier placées dans phases.ts.

La fiche MANDAT-AUTONOMIE n'attribue encore aucun fichier au lot 2 ni à l'extension A. Il faut les inscrire après contrôle des chevauchements (CTRL-5). Aucune branche non intégrée ne porte ces fonctions (git branch -a : rien sur visa, preuve, décideur ou délégation).

Ordre proposé :
1. EXT-A-3 (S) et EXT-A-10 (S), anomalies indépendantes.
2. L2.4-a + c + d + g + h + i : membre `evidence`, port documents, niveaux fichier et version, puis lecture des visas L2.4-e (M + L).
3. EXT-A-4 + 6 + 7 + 8 + 9 : approbation réservée, garde unique, délégation prévue par la méthode, rejeu (M + M), après la réponse du propriétaire à la question EXT-A-4.
4. S04-b et S04-c (délégation datée).
5. S24-c (étude puis connecteur).

Dépendances de recette :
- la garde par compte se simule sous Linux (espaces d'équipe des essais d'intégration existants) ;
- le rejeu entre deux postes et la recette Windows restent à qualifier ;
- la signature électronique exige un compte réel chez un prestataire.

## L2.4-a — L'auteur de la méthode choisit, pour chaque document attendu, le niveau de preuve exigé au jalon : déclaration simple, pièce obligatoire, version identifiée ou visas nominatifs sur cette version

- **Source** : Lot 2, point 4
- **Point d'entrée** : Studio, panneau de l'étape, liste « Documents attendus » (StepDeliverables.tsx) : seuls nom, catégorie, obligation (Obligatoire/Facultatif) et point rattaché sont réglables
- **Existe** : non
- **Preuve** : src/core/contracts/method-v2.ts:110-122 (DeliverableSchema strict : id, label, description, phase, point, category, typeKey, obligation, appliesByDefault ; aucun champ de preuve) ; grep « evidence|proof|preuve » vide dans method*.ts, obligations.ts et features/studio ; guide 05-phases-jalons.md, « Documents attendus » (l. 116-132)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-139 (Q-FOURNI : fourni = état de catégorie « fait »), ARB-I-09, ARB-R-05 (obligations calculées, rien stocké), D-18/R-07 (aucun cycle documentaire imposé), ARB-R-11 (format 2 provisoire jusqu'à SM-34 : un membre additif facultatif est permis), D-288 (mandat)
- **Chantiers** : SM-17 et SM-22 (clos) ; aucun chantier actif sur method-v2.ts ni StepDeliverables.tsx ; MANDAT-AUTONOMIE (actif) sans fichier attribué pour le lot 2
- **Dépendance de recette** : aucune (Linux, postes simulés suffisent pour l'auteur)
- **Tranche minimale** : Membre additif facultatif `evidence` sur DeliverableSchema : { level: 'state' | 'file' | 'version' | 'visa', visaRoles?: clés de projectRoles, visaOf?: 'current' | 'validated' } ; absent = 'state' (comportement actuel). Contrôles de validation (rôle inconnu, visa sans rôle) et choix dans StepDeliverables (liste déroulante + rôles). Essai unitaire : une méthode publiée sans le membre se valide et se lit à l'identique.
- **Taille** : M
- **Fichiers** : `src/core/contracts/method-v2.ts`, `src/core/domain/method-reader.ts`, `src/core/studio/method-validation.ts`, `src/renderer/features/studio/StepDeliverables.tsx`, `tests/unit/sm17-obligations.test.ts`, `docs/guide/03-methodes-studio.md`

## L2.4-b — Déclaration simple : le document attendu est réputé fourni quand l'élément qui le porte est à un état de catégorie « fait »

- **Source** : Lot 2, point 4
- **Point d'entrée** : Onglet « Étapes et jalons », liste « Documents à fournir » (ExpectedDocuments.tsx) ; passage refusé par phases.decide / projects.close avec le prérequis « Documents obligatoires fournis »
- **Existe** : oui
- **Preuve** : src/core/domain/obligations.ts:78-86 (providesDeliverable : seul l'état « done » compte), :121-140 (deliverablesCheck) ; src/backend/modules/core/phases.ts:206-207 ; tests/unit/sm17-obligations.test.ts « SM-17 (2) (3) — « fourni » : seul un document réussi compte » (l. 90-120) et « un prérequis de plus, à la forme existante » (l. 122-151) ; guide 05, « Documents attendus »
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-139 Q-FOURNI, ARB-I-09
- **Chantiers** : SM-17 (clos) ; COORD tient phases.ts (UC20.jalons)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Rien à construire : ce comportement devient le niveau « déclaration simple », valeur par défaut quand `evidence` est absent (voir L2.4-a). C'est ce comportement que le mandat juge trop faible pour le contrôle standard.
- **Taille** : —
- **Fichiers** : `src/core/domain/obligations.ts`

## L2.4-c — Pièce obligatoire : le jalon exige qu'un fichier existe (au moins une version de document) sur l'élément qui porte le document attendu

- **Source** : Lot 2, point 4
- **Point d'entrée** : Fiche du document (DocumentView.tsx, versions) : le fichier existe côté documents mais le contrôle du jalon ne le lit pas
- **Existe** : non
- **Preuve** : obligations.ts:83-86 ne lit que item.state ; DocumentDetail.versions et currentVersion existent (src/core/contracts/api/documents.ts:492, 508) ; phases.ts ne lit aucune donnée de documents ni de docreviews (grep « docreviews|documents » dans phases.ts : seulement le prérequis calculé l. 206, 303)
- **Sortie externe** : Pour produire la pièce : copie de travail ouverte dans l'éditeur du poste (Word) selon UC-26 (DocumentDetail.workingPath, documents.ts:505) ; relève du lot 2 point 3, pas de ce point
- **Nature** : option nouvelle
- **Décisions** : ARB-R-05 (calculé, rien stocké), UC-27, D-288
- **Chantiers** : SD (actif, en pause D-282) détient src/backend/modules/documents/** et src/renderer/features/documents/** : lecture seule par un port, aucune modification de sa zone
- **Dépendance de recette** : aucune (Linux) ; mode dossier documentaire partagé à couvrir pour un fichier absent du poste (lien avec extension B)
- **Tranche minimale** : Port de lecture fourni au service des phases (comme history-module-rule.ts) : pour chaque porteur, nombre de versions, version courante, dernière version validée. deliverableStatuses reçoit ces faits et, au niveau 'file', exige providesDeliverable ET au moins une version. Phrase du manque : « aucun fichier déposé ». Essais unitaire et intégration.
- **Taille** : M
- **Fichiers** : `src/core/domain/obligations.ts`, `src/backend/modules/core/phases.ts`, `src/backend/modules/documents/service.ts (lecture par un port, sans changement de comportement)`, `tests/unit/sm17-obligations.test.ts`, `tests/integration/mandat-l2-preuve-jalon.test.ts (nouveau)`

## L2.4-d — Version identifiée : le jalon exige une version numérotée validée du document et dit laquelle a servi de preuve

- **Source** : Lot 2, point 4
- **Point d'entrée** : Fiche du document : « version validée » et signal « version à examiner » déjà calculés par le module documents, mais ni lus ni cités par le contrôle du jalon
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/documents.ts:495-499 (awaitingReview) et 509-515 (lastValidatedVersion, D-Q6) ; src/backend/modules/documents/service.ts:3028, 3069, 3091 ; tests/integration/documents.test.ts:304-309 ; la décision de jalon garde seulement les prérequis non remplis, pas la version (phases.ts:610-636, data.unmet)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-Q6 (version validée = version en place au passage à « fait »), UC-27 (une version validée reste consultable), ARB-R-05
- **Chantiers** : SD (en pause) pour documents/** (lecture seule) ; COORD pour phases.ts
- **Dépendance de recette** : aucune
- **Tranche minimale** : Même port que L2.4-c ; au niveau 'version', fourni = état « fait » ET lastValidatedVersion non nulle ET awaitingReview faux ; la décision de jalon enregistre dans ses données la version qui fait preuve, document par document (ajout dans data du milestone_decided, aucun changement de table).
- **Taille** : S
- **Fichiers** : `src/core/domain/obligations.ts`, `src/backend/modules/core/phases.ts`, `tests/integration/mandat-l2-preuve-jalon.test.ts (nouveau)`

## L2.4-e — Visas nominatifs sur une version : le jalon exige les visas favorables (ou avec réserves) des personnes ou rôles prévus par la méthode, sur la version identifiée

- **Source** : Lot 2, point 4
- **Point d'entrée** : Encart « Visas » de la fiche du document (VisaPanel.tsx) : circuit ouvert à la main sur une version, relecteurs choisis à l'ouverture ; aucun lien avec le jalon
- **Existe** : partiel
- **Preuve** : src/core/contracts/api/docReviews.ts:1-24 (« le circuit informe, il ne bloque rien ») et 55-68 (circuit sur version/versionId) ; src/renderer/features/docreviews/VisaPanel.tsx:25-32, 78-97 ; tests/integration/bao21-visa-circuit.test.ts « aucune validation à la place d'une personne » (l. 317-358) ; e2e tests/e2e/bao21-visa.spec.ts ; guide 08, « Visas d'un document » (l. 415-445) ; aucune référence à visa/docReview dans obligations.ts ni phases.ts
- **Sortie externe** : aucune pour un relecteur qui a un compte ; pour un relecteur sans compte : visa reçu par courriel ou papier puis inscrit avec sa source (ressaisie, voir S24-c)
- **Nature** : option nouvelle
- **Décisions** : Contrat BAO-21 (le circuit ne bloque rien, le logiciel ne pose jamais de visa), D-259 (visa reçu inscrit), D-274 (changer son visa avec cause), D-267 (règle des fuites), D-08 (décision humaine), D-288
- **Chantiers** : BAO-21 (clos) détenait docreviews/** ; aucun chantier actif ; lecture par un port, sans modifier le module
- **Dépendance de recette** : espace d'équipe avec au moins deux comptes (simulable sous Linux comme dans bao21-visa-circuit.test.ts) ; recette réelle sur deux postes souhaitable
- **Tranche minimale** : Lecture des circuits par port (docReview.list côté service) : au niveau 'visa', fourni = version identifiée + un visa favorable ou avec réserves, posé ou inscrit, par chaque rôle de evidence.visaRoles, rattaché au compte attribué au rôle (accountId, jamais le nom). Le circuit lui-même ne bloque toujours rien : c'est le contrôle du jalon, choisi par l'auteur, qui le lit. Couverture « Vérification incomplète… » pour un compte qui ne lit pas les visas (setCheckCoverage). Préciser au contrat BAO-21 que la lecture par le jalon ne change pas la règle « le circuit ne bloque rien ».
- **Taille** : L
- **Fichiers** : `src/core/domain/obligations.ts`, `src/backend/modules/core/phases.ts`, `src/backend/modules/docreviews/service.ts (port de lecture seulement)`, `src/backend/modules/access/service.ts (filtrage de la vue du jalon, si nécessaire)`, `tests/unit/sm17-obligations.test.ts`, `tests/integration/mandat-l2-preuve-jalon.test.ts (nouveau)`, `docs/guide/05-phases-jalons.md`, `docs/guide/08-documents-modeles.md`
- **Question** : Un visa « Favorable avec réserves » satisfait-il l'exigence de visa au jalon, ou faut-il laisser l'auteur de la méthode choisir ?

## L2.4-f — Un visa posé sur V1 reste attaché à V1 après la création de V2

- **Source** : Lot 2, point 4
- **Point d'entrée** : Encart « Visas » (VisaPanel.tsx) : « Ces visas portent sur la version N ; la version M n'est pas visée »
- **Existe** : oui
- **Preuve** : docReviews.ts:57-59 (version et versionId du circuit ; « Une version plus récente n'est pas visée ») ; tests/integration/bao21-visa-circuit.test.ts:360-376 « une nouvelle version du document ne reprend pas les visas : le circuit reste sur sa version ; un nouveau circuit part sans visa » ; guide 08, Limites connues, « Nouvelle version » (l. 441-444)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : UC-27 (la nouvelle version ne remplace pas silencieusement l'ancienne), contrat BAO-21
- **Chantiers** : BAO-21 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Rien à construire ; à reprendre tel quel comme témoin dans l'essai de bout en bout du lot 2 (épreuve 3 du mandat : viser V1, créer V2, contrôler la version présentée au décideur).
- **Taille** : —
- **Fichiers** : `tests/integration/bao21-visa-circuit.test.ts`

## L2.4-g — Dans une méthode qui exige le visa de la version courante, après la création de V2, le jalon attend le visa de V2 (le visa de V1 ne suffit plus)

- **Source** : Lot 2, point 4
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : Le contrôle du jalon ne lit ni versions ni visas (obligations.ts:83-140, phases.ts:206) ; le circuit V1 reste valable pour V1 (L2.4-f) ; aucune règle ne compare la version visée à la version courante
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-288 (exigence explicite), UC-27
- **Chantiers** : aucun actif (BAO-21 clos, SM-17 clos)
- **Dépendance de recette** : aucune (Linux)
- **Tranche minimale** : Inclus dans L2.4-e : evidence.visaOf = 'current' compare circuit.version à currentVersion ; 'validated' compare à lastValidatedVersion. Phrase du manque : « visé en V1, la version courante V2 n'est pas visée — ouvrir un circuit sur V2 depuis la fiche du document ». Essai rouge d'abord : V1 visée, V2 créée, passage refusé ; V2 visée, passage permis ; méthode 'validated' : V1 visée validée suffit.
- **Taille** : S
- **Fichiers** : `src/core/domain/obligations.ts`, `tests/unit/sm17-obligations.test.ts`, `tests/integration/mandat-l2-preuve-jalon.test.ts (nouveau)`, `tests/e2e/mandat-l2-preuve-jalon.spec.ts (nouveau)`

## L2.4-h — Le chef de projet voit ce qui manque au jalon et où le fournir

- **Source** : Lot 2, point 4
- **Point d'entrée** : Onglet « Étapes et jalons » : « Documents à fournir » avec « Créer ce document » ou le lien vers l'élément « pas encore réussi » ; refus de phases.decide avec la liste des prérequis manquants
- **Existe** : partiel
- **Preuve** : src/renderer/features/projects/ExpectedDocuments.tsx:33-46 (whereChecked), 79-125 (À fournir, lien vers l'élément, Créer ce document) ; obligations.ts:124-129 (détail « Manquant : « … » ») ; PhasesTab.tsx:438-439, 489 ; phases.ts:592-597
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-60 (14) (lecture partielle : phrase sans nombre ni nom), D-267
- **Chantiers** : aucun actif sur ExpectedDocuments.tsx / PhasesTab.tsx (COORD : UC20.jalons)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Étendre la ligne de ExpectedDocuments avec la raison du niveau manquant (« état non validé », « aucun fichier », « version à examiner », « visa de ‹rôle› manquant sur V2 ») et un lien vers l'encart concerné de la fiche (versions ou Visas) ; même raison dans le détail du prérequis. Pas d'écran nouveau.
- **Taille** : S
- **Fichiers** : `src/renderer/features/projects/ExpectedDocuments.tsx`, `src/core/domain/obligations.ts`, `tests/e2e/mandat-l2-preuve-jalon.spec.ts (nouveau)`

## L2.4-i — Préserver l'historique, les droits, les décisions humaines et le comportement des méthodes déjà publiées

- **Source** : Lot 2, point 4
- **Point d'entrée** : aucun (contrainte de la tranche)
- **Existe** : partiel
- **Preuve** : Méthodes du format 1 sans document attendu : sm17-obligations.test.ts:84 « une méthode du format 1 n'a aucun document attendu (versions publiées inchangées, critère (7)) » ; décisions en ajout seul (profiles.ts:417, milestone_decisions) ; couverture pour lecture partielle sm17-obligations.test.ts:153-187 ; obligations calculées à la lecture (ARB-R-05) : un niveau plus strict pourrait bloquer après coup un projet déjà en cours sous une version publiée
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : ARB-R-05, Q-RETROACTIF et D-145 (obligation née après coup, nouvelles versions et éléments restés derrière), D-08, D-267
- **Chantiers** : SM-22 et SM-26 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Le niveau de preuve n'existe que dans une nouvelle version de méthode, sans effet sur une version déjà publiée. À la migration d'un projet, le durcissement passe par le mécanisme existant des éléments « restés derrière » (late / becameRequiredOn), sans nouveau mécanisme. Essais de non-régression sur les dix méthodes de la bibliothèque (pas de changement d'obligation).
- **Taille** : S
- **Fichiers** : `src/core/domain/obligations.ts`, `tests/unit/sm17-obligations.test.ts`, `tests/fixtures/studio-reference/*.json (lecture)`
- **Question** : Quand un projet passe à une version de méthode qui durcit la preuve d'un document déjà validé, son point de contrôle est-il rouvert (nouvelle preuve exigée) ou l'ancienne validation reste-t-elle acquise, comme pour Q-RETROACTIF ?

## EXT-A-1 — Les écrans du jalon et de la clôture affichent le décideur attendu et disent qu'une autre personne peut décider, avec un écart tracé

- **Source** : Extension A
- **Point d'entrée** : ClosurePanel.tsx (panneau de clôture) ; PhasesTab.tsx (étape en cours, « Décideur attendu du jalon »)
- **Existe** : oui
- **Preuve** : ClosurePanel.tsx:121-124 ; PhasesTab.tsx:441-458 ; phases.ts:609-611, 631-635, 686, 746-761 (expectedDecider dans data et summary) ; tests/integration/phase-roles.test.ts:58 « décision de jalon par une autre personne que le décideur attendu : acceptée et tracée » ; tests/integration/sm14-points.test.ts:198 et 211 ; e2e tests/e2e/phase-roles.spec.ts, tests/e2e/fin-b1-roles.spec.ts ; guide 05, l. 62-70 et 110-111
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : ADR-R7 § 4 (docs/chantiers/R-noyau.md:88-93 : rôle informatif, écart affiché et tracé, aucun refus)
- **Chantiers** : R (clos) pour UC09.roles ; COORD pour UC20.jalons et UC22.cloture
- **Dépendance de recette** : aucune
- **Tranche minimale** : Rien pour le mode « rôle indicatif », qui reste le défaut. Les textes de ClosurePanel et PhasesTab deviennent conditionnels en mode réservé (voir EXT-A-4).
- **Taille** : —
- **Fichiers** : `src/renderer/features/projects/ClosurePanel.tsx`, `src/renderer/features/projects/PhasesTab.tsx`

## EXT-A-2 — Vérifier les droits qui encadrent la décision de jalon et la clôture

- **Source** : Extension A
- **Point d'entrée** : Capacités phases.decide et projects.close (boutons masqués avec une note pour un compte sans le droit)
- **Existe** : oui
- **Preuve** : phases.ts:584 et 737 (authorizeServiceWrite('decide', …)) ; src/core/access/presets.ts:33-70 : phases.decide et projects.close accordés à Administrateur, Responsable de projet (toutes les écritures) et Valideur ; domains.ts:170 ; PhasesTab.tsx:406, 493-494 ; ClosurePanel.tsx:129, 137 ; extensions refusées (src/core/extensions/permissions.ts:118-135) ; registre UC20.boutons-pilotage-droits (PIL)
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : R-03 / D-13 (comptes et rôles), ADR-R7 § 4 (droits distincts des rôles de méthode), D-275 (droits simples, en pause)
- **Chantiers** : EQUIPE-DROITS (actif, en pause D-282) : zone src/core/access/** et src/backend/modules/access/**, tenue par la coordination
- **Dépendance de recette** : aucune pour le constat
- **Tranche minimale** : Constat seul : un Responsable de projet, donc le chef de projet, peut aujourd'hui décider seul un Go MEP, quel que soit le décideur attendu. La garde réservée (EXT-A-6) s'ajoute aux droits et ne les remplace pas : il faut avoir le droit ET être la personne prévue.
- **Taille** : —
- **Fichiers** : `src/core/access/presets.ts`, `src/core/access/catalog.ts`

## EXT-A-3 — Tracer l'écart entre le décideur réel et le décideur attendu de façon fiable (compte, pas libellé)

- **Source** : Extension A
- **Point d'entrée** : Historique du projet (ligne « décision prise par X, décideur attendu : Y »)
- **Existe** : partiel
- **Preuve** : phases.ts:546-549 : expectedDecider compare expected.person au nom de l'acteur (this.s.actor.name), pas à accountId. À comparer avec le contrat docReviews.ts:40 et tests/integration/bao21-visa-circuit.test.ts:148 (« le nom n'est qu'un libellé »). Si la personne attribuée est une personne sans compte et qu'un compte porte le même nom, ou si un compte est renommé, l'écart n'est pas tracé ou est tracé à tort. Rôle sans personne attribuée : aucune trace (l. 547).
- **Sortie externe** : aucune
- **Nature** : anomalie
- **Décisions** : ADR-R7 § 3 (attribution à une personne nommée, accountId en option), règle BAO-21 (aucune garde ne lit un nom)
- **Chantiers** : COORD (phases.ts)
- **Dépendance de recette** : espace d'équipe à deux comptes (simulable sous Linux)
- **Tranche minimale** : Essai rouge : rôle attribué à un compte, décision prise par un autre compte portant le même nom, aucun écart tracé. Correctif : comparer actor.accountId à assignment.accountId quand l'attribution a un compte, sinon garder le nom avec la mention « personne sans compte ». Tracer aussi « aucun décideur attribué » quand la méthode cite un rôle non attribué.
- **Taille** : S
- **Fichiers** : `src/backend/modules/core/phases.ts`, `tests/integration/phase-roles.test.ts`

## EXT-A-4 — Au Studio, l'auteur distingue rôle indicatif et approbation réservée au rôle, sans changer les méthodes existantes

- **Source** : Extension A
- **Point d'entrée** : Studio, onglet Étapes (ViewsPhasesEditor.tsx) : « Rôle décideur du jalon de l'étape N », information seulement
- **Existe** : non
- **Preuve** : src/core/contracts/method.ts:398-406 (MilestoneSchema.deciderRole : « information, jamais une condition ») ; ViewsPhasesEditor.tsx:197-218, 253-261, 360-366 ; guide 05 l. 69-70 (« ne donnent ni ne retirent aucun droit »)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : ADR-R7 § 4 contredit : « Faire de ce rôle une condition bloquante relèverait des droits : décision réservée au propriétaire (R-03), non prise ici » ; D-288 porte maintenant la demande du propriétaire
- **Chantiers** : aucun actif (STU, R clos) ; contrat method.ts tenu par la coordination
- **Dépendance de recette** : aucune pour l'auteur
- **Tranche minimale** : Membre additif facultatif sur MilestoneSchema : approval?: 'indicative' | 'reserved' (absent = indicatif) et delegateRoles?: clés de projectRoles. Validation : 'reserved' exige deciderRole. Studio : un choix « Rôle indicatif / Approbation réservée au rôle » sous le décideur. Simulation (simulation.ts) : avertir quand un rôle réservé n'a pas de délégation. Contrôle que les méthodes de la bibliothèque restent identiques.
- **Taille** : M
- **Fichiers** : `src/core/contracts/method.ts`, `src/core/studio/method-validation.ts`, `src/core/studio/simulation.ts`, `src/core/studio/milestone-editing.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `docs/guide/03-methodes-studio.md`, `docs/guide/05-phases-jalons.md`
- **Question** : Confirmez-vous que la règle d'ADR-R7 § 4 (le décideur attendu est une information, jamais une condition) est levée pour les seuls jalons marqués « approbation réservée » par l'auteur de la méthode ?

## EXT-A-5 — Le chef de projet, autorisé à préparer le dossier, demande la décision au responsable désigné

- **Source** : Extension A (recette Go MEP strict)
- **Point d'entrée** : aucun geste « demander la décision » ; voie de contournement : Communications, modèle « Escalade » (« Décision demandée »), à copier ou envoyer par courriel
- **Existe** : partiel
- **Preuve** : grep « requestDecision|demander la décision » : aucun résultat dans src ; src/core/communications/library.ts:325-347 (modèle Escalade) ; guide 15-communications.md:14-19, 58-60 (Copier, ou Envoyer par courriel après aperçu) ; « Mon travail » : pendingDecisions = éléments de trait decision, pas les jalons (src/core/domain/cockpit.ts:144-147) ; notifications « Pour vous » existantes pour les visas (guide 08 l. 437)
- **Sortie externe** : messagerie (Outlook, Teams) si la demande est copiée ; aucune si « Envoyer par courriel » est relié
- **Nature** : option nouvelle
- **Décisions** : D-08 (décision humaine), D-288
- **Chantiers** : BAO-21 (clos) pour « Pour vous » ; aucun actif sur cockpit.ts
- **Dépendance de recette** : espace d'équipe à deux comptes ; messagerie reliée seulement pour la variante courriel
- **Tranche minimale** : Ajouter au jalon réservé un bouton « Demander la décision » (droit de préparer : phases.plan ou items.update, à fixer) qui écrit une ligne d'historique « décision demandée à Y » et une notification « Pour vous » au compte du décideur ou du délégataire. Réutiliser le mécanisme de notification de BAO-21. Pas de nouvel écran.
- **Taille** : M
- **Fichiers** : `src/backend/modules/core/phases.ts`, `src/core/contracts/api/core.ts (méthode phases.requestDecision, ajout)`, `src/renderer/features/projects/PhasesTab.tsx`, `src/renderer/features/my-work/data.ts`
- **Question** : Quel droit autorise « demander la décision » : celui de planifier le jalon (phases.plan) ou toute écriture sur le projet ?

## EXT-A-6 — Seul le responsable désigné (compte attribué au rôle décideur) prend la décision d'un jalon réservé

- **Source** : Extension A (recette Go MEP strict)
- **Point d'entrée** : Bouton de décision de l'onglet « Étapes et jalons » (phases.decide) ; panneau de clôture (projects.close)
- **Existe** : non
- **Preuve** : phases.ts:609-611 (« une décision prise par une autre personne est acceptée et tracée »), :686 (points), :746-747 (clôture) ; aucun refus lié au rôle
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : ADR-R7 § 4 (à lever, voir EXT-A-4), D-08, D-288
- **Chantiers** : COORD (phases.ts) ; EQUIPE-DROITS en pause si la garde touche access/**, ce qui n'est pas nécessaire : garde métier dans phases.ts
- **Dépendance de recette** : espace d'équipe avec deux comptes (simulable sous Linux) ; recette réelle sur deux postes Windows pour la version diffusée
- **Tranche minimale** : Dans decide, decidePoint et close : si approval = 'reserved', refuser (FORBIDDEN, phrase claire) quand actor.accountId diffère du compte attribué au deciderRole et d'un délégataire en vigueur (EXT-A-7). Refus avant toute écriture. Le refus de passage reste ouvert à toute personne qui a le droit (« rejected ») : à confirmer. canDecide de l'écran lu depuis la vue (phases.overview) pour ne pas proposer un bouton refusé.
- **Taille** : M
- **Fichiers** : `src/backend/modules/core/phases.ts`, `src/core/contracts/entities.ts (PhaseOverview/ClosureOverview : canDecideAsRole, ajout)`, `src/renderer/features/projects/PhasesTab.tsx`, `src/renderer/features/projects/ClosurePanel.tsx`, `tests/integration/mandat-ext-a-decideur.test.ts (nouveau)`, `tests/e2e/mandat-ext-a-decideur.spec.ts (nouveau)`
- **Question** : Pour un jalon réservé, une personne autre que le décideur garde-t-elle le droit d'enregistrer un refus ou une exception justifiée, ou tout geste de décision lui est-il fermé ?

## EXT-A-7 — En l'absence du responsable, seule une délégation prévue par la méthode peut être utilisée, et elle est tracée

- **Source** : Extension A
- **Point d'entrée** : aucun
- **Existe** : non
- **Preuve** : grep « délégat|suppléan|delegat » dans src : seulement src/core/access/delegation.ts (pas d'élévation de privilèges entre comptes, sans rapport avec un rôle de méthode) ; RoleAssignment = { person, accountId, label } (phases.ts:362-365) ; ProjectRoleSchema sans suppléant (method.ts:391-396)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : ADR-R7 § 3-4, D-145 (précédent : validation réservée au Responsable de projet, l'Administrateur à défaut), D-288
- **Chantiers** : aucun actif
- **Dépendance de recette** : espace d'équipe à trois comptes (titulaire, délégataire, chef de projet) ; simulable sous Linux
- **Tranche minimale** : delegateRoles sur le jalon (EXT-A-4) : un compte attribué à un rôle délégataire listé peut décider ; la ligne milestone_decided porte « décidé par délégation : rôle, personne, titulaire absent ». Ne pas créer de suppléance libre hors méthode.
- **Taille** : S
- **Fichiers** : `src/backend/modules/core/phases.ts`, `tests/integration/mandat-ext-a-decideur.test.ts (nouveau)`
- **Question** : La délégation prévue par la méthode doit-elle être bornée par des dates (absence du titulaire), ou suffit-il qu'un rôle délégataire soit attribué ?

## EXT-A-8 — Comportement défini si personne n'est nommé au rôle décideur avant d'activer la règle

- **Source** : Extension A
- **Point d'entrée** : Onglet « Étapes et jalons » (« non attribué » affiché) ; Studio
- **Existe** : non
- **Preuve** : PhasesTab.tsx:441-458 et ClosurePanel.tsx:121-124 affichent « non attribué » ; phases.ts:547 : rôle non attribué, aucune trace et décision acceptée
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-145 (repli Administrateur, puis la personne elle-même sur un poste seul) comme précédent
- **Chantiers** : COORD
- **Dépendance de recette** : aucune ; à essayer en mode poste seul (aucun compte) et en équipe
- **Tranche minimale** : Proposition alignée sur D-145 : jalon réservé et rôle non attribué, décision refusée avec « Nommez le décideur (rôle ‹X›) dans Étapes et jalons ». Seul un Administrateur peut décider par repli, tracé « décideur non nommé ». Sur un poste seul (pas de comptes), la personne du poste décide et l'écart est tracé. Inclus dans EXT-A-6.
- **Taille** : S
- **Fichiers** : `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/PhasesTab.tsx`, `src/renderer/features/projects/ClosurePanel.tsx`
- **Question** : Si personne n'est nommé au rôle d'un jalon réservé : refus jusqu'à la nomination, repli sur l'Administrateur (comme D-145) ou passage permis avec écart tracé ?

## EXT-A-9 — Contrôler les décisions par tous les points d'entrée de l'application

- **Source** : Extension A
- **Point d'entrée** : phases.decide (sortie et points de validation), projects.close (panneau de clôture, menu du Kanban), réplication et rejeu en équipe, extensions et propositions
- **Existe** : partiel
- **Preuve** : Écritures : handlers.ts:250, 278 ; points : phases.ts:571-574, 671-686 ; Kanban : KanbanView.tsx:602 (canClose vers la clôture) ; rejeu : src/backend/modules/sync/recovery-fields.ts:95, 106 ; table répliquée milestone_decisions (src/backend/modules/core/index.ts:28, 53) ; extensions refusées (permissions.ts:118-135) ; propositions : seulement création, modification et transition d'éléments (aucune décision de jalon) ; décisions-éléments du registre RAID par items.transition, sans rôle (TransitionSchema, method.ts:243-260)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : D-08, D-267, contrat sync (garde à l'origine, au point et au rejeu, comme docReview.giveVisa)
- **Chantiers** : SD (en pause) pour src/backend/modules/sync/** : le rejeu doit appliquer la même garde ; EQUIPE-DROITS (en pause) pour access/**
- **Dépendance de recette** : deux postes en équipe (serveur d'équipe ou dossier partagé) pour le rejeu ; recette Windows
- **Tranche minimale** : Une seule fonction de garde (assertReservedDecider) appelée par decide, decidePoint et close, donc par tous les appelants. Essai de balayage (comme bao21-visa-circuit.test.ts:340) : aucun autre chemin n'écrit milestone_decisions. Essai de rejeu : une décision réservée rejouée par un compte non désigné est refusée. Les décisions-éléments (trait decision) restent hors périmètre, à confirmer.
- **Taille** : M
- **Fichiers** : `src/backend/modules/core/phases.ts`, `tests/integration/mandat-ext-a-decideur.test.ts (nouveau)`, `tests/integration/mandat-ext-a-rejeu.test.ts (nouveau)`
- **Question** : Les décisions du registre (éléments de sorte « décision » passés à « décidée » par items.transition) doivent-elles aussi être réservées au décideur prévu, ou seulement les jalons et la clôture ?

## EXT-A-10 — L'auteur désigne le décideur d'un point de validation et de la clôture

- **Source** : Extension A
- **Point d'entrée** : Studio : seul le décideur du jalon de sortie est réglable ; deciderRole d'un point (StepPointSchema hérite de MilestoneSchema) et de la clôture n'ont pas de commande
- **Existe** : partiel
- **Preuve** : method-v2.ts:83-89 (StepPointSchema = MilestoneSchema.extend) ; moteur : phases.ts:659 (closure.deciderRole), 686 (point.deciderRole) ; method-reader.ts:251, 287 ; Studio : grep deciderRole dans features/studio, seulement ViewsPhasesEditor.tsx (exit) et StepPanel.tsx:81 (lecture) ; méthodes de la bibliothèque : agilepm-1.1.0.ts:516, 558 (points avec deciderRole), etapes-2.2.0.ts:549 (clôture)
- **Sortie externe** : aucune (sauf édition du fichier JSON de méthode)
- **Nature** : anomalie
- **Décisions** : ADR-R7 § 6 (Studio : choix du pilote et du décideur), SM-14
- **Chantiers** : STU et SM-14 (clos)
- **Dépendance de recette** : aucune
- **Tranche minimale** : Dans StepPanel (points) et le panneau de fin de projet, une liste « Rôle décideur » et le choix indicatif ou réservé (EXT-A-4), sur le modèle de ViewsPhasesEditor.tsx:360-366.
- **Taille** : S
- **Fichiers** : `src/renderer/features/studio/StepPanel.tsx`, `src/core/studio/milestone-editing.ts`, `tests/e2e/phase-roles.spec.ts`

## S04-a — Distinguer sponsor, responsable, suppléant et délégataire dans le projet

- **Source** : Situation 04 · Rôles, délégation et visa
- **Point d'entrée** : Studio : rôles de projet libres ; projet : attribution dans « Étapes et jalons »
- **Existe** : partiel
- **Preuve** : method.ts:386-396 (ProjectRoleSchema libre) ; bibliothèque : agilepm-1.1.0.ts (sponsor), iterations-courtes-2.0.0.ts (commanditaire, responsable_produit), etapes-2.2.0.ts (comite) ; phases.ts:367-389 (roleViews) ; aucune notion de suppléant ni de délégataire (grep vide)
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : ADR-R7 (information seulement), D-288
- **Chantiers** : aucun actif
- **Dépendance de recette** : aucune
- **Tranche minimale** : Couvert par EXT-A-4 et EXT-A-7 : la méthode déclare le rôle délégataire du jalon (delegateRoles). Sponsor et responsable restent des rôles libres. Pas de nouvel objet « suppléant » hors méthode.
- **Taille** : S
- **Fichiers** : `src/core/contracts/method.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`

## S04-b — Le valideur part en congé lors d'un jalon urgent : le délégataire agit dans les dates de délégation

- **Source** : Situation 04 · Rôles, délégation et visa
- **Point d'entrée** : aucun pour la délégation ; absences : calendrier individuel (workcal.setPerson) et demandes d'absence (workcal.leave*)
- **Existe** : non
- **Preuve** : src/core/contracts/api/workcal.ts:21, 222-250 : demandes d'absence BAO-27 « propres au poste, jamais captées, table jamais répliquée ; seule l'absence inscrite par workcal.setPerson compte et voyage » ; aucun lien entre absence et rôle de projet
- **Sortie externe** : aucune ; aujourd'hui le contournement est une décision prise par une autre personne, acceptée avec un écart tracé (EXT-A-1)
- **Nature** : besoin à confirmer
- **Décisions** : D-259 (absences sans motif, sur un poste), ADR-R7
- **Chantiers** : aucun actif sur workcal ; EQUIPE-DROITS et SD en pause si la délégation doit voyager entre postes
- **Dépendance de recette** : deux postes en équipe (la délégation doit être connue du poste du délégataire) ; recette Windows
- **Tranche minimale** : Ajouter à l'attribution d'un rôle une délégation datée facultative { person, accountId, from, to }, tracée (colonne JSON role_assignments existante, sans migration). La garde EXT-A-6 l'accepte entre from et to si le rôle délégataire est prévu par la méthode. Ne pas dériver la délégation des absences BAO-27, non répliquées.
- **Taille** : M
- **Fichiers** : `src/backend/modules/core/phases.ts`, `src/core/contracts/api/core.ts (phases.assignRole : délégation, ajout)`, `src/renderer/features/projects/PhasesTab.tsx`, `tests/integration/mandat-ext-a-decideur.test.ts (nouveau)`
- **Question** : La délégation est-elle saisie par le titulaire seul, par le chef de projet, ou par l'un ou l'autre ?

## S04-c — Faire viser la bonne version, dans les dates de délégation, par la personne habilitée

- **Source** : Situation 04 · Rôles, délégation et visa
- **Point d'entrée** : Encart « Visas » : relecteurs nommés à l'ouverture, sans lien avec les rôles ni avec la délégation
- **Existe** : partiel
- **Preuve** : docReviews.ts:14-17 (relecteurs nommés à l'ouverture ; pour en changer, retirer le circuit) ; garde par compte nommé (docReviews.ts:18-19, bao21-visa-circuit.test.ts:132) ; aucune notion de rôle ni de dates sur un relecteur
- **Sortie externe** : aucune
- **Nature** : option nouvelle
- **Décisions** : contrat BAO-21, D-274 (changer son visa avec cause)
- **Chantiers** : BAO-21 (clos)
- **Dépendance de recette** : espace d'équipe à trois comptes
- **Tranche minimale** : Pas de changement du circuit. La lecture par le jalon (L2.4-e) accepte comme visa du rôle celui du titulaire ou du délégataire en vigueur à la date du visa (givenAt), et l'écran le dit (« visé par délégation »). Dépend de L2.4-e et S04-b.
- **Taille** : S
- **Fichiers** : `src/core/domain/obligations.ts`, `src/backend/modules/core/phases.ts`

## S04-d — Retracer qui a décidé et qui a visé

- **Source** : Situation 04 · Rôles, délégation et visa
- **Point d'entrée** : Historique du projet ; liste des décisions de l'onglet « Étapes et jalons » (décidé par, le) ; encart « Visas » (posé par, inscrit par, changé le, cause)
- **Existe** : oui
- **Preuve** : phases.ts:620-636 (milestone_decided : auteur, expectedDecider) ; PhasesTab.tsx:466-470 (decidedBy, decidedAt) ; docReviews.ts:38-46 (givenByName, givenAt, changeCause, inscribed, source) ; tests/integration/bao21-visa-circuit.test.ts:71-130, 215-253
- **Sortie externe** : aucune
- **Nature** : déjà couvert
- **Décisions** : D-145 (nom et date à l'historique), D-274
- **Chantiers** : BAO-21 (clos), COORD
- **Dépendance de recette** : aucune
- **Tranche minimale** : Rien, sauf le correctif EXT-A-3 (écart tracé par compte et non par nom) et la mention de délégation ajoutée par EXT-A-7.
- **Taille** : —
- **Fichiers** : `src/backend/modules/core/phases.ts`

## S24-a — Demander un avis SSI puis un visa métier sur une version et suivre demandes et versions

- **Source** : Situation 24 · Revues spécialisées et signature
- **Point d'entrée** : Encart « Visas » de la fiche du document ; « Pour vous » pour les demandes et réponses
- **Existe** : partiel
- **Preuve** : docReviews.ts:14-17 : un seul circuit ouvert par document, relecteurs fixés à l'ouverture, aucune nature d'avis (SSI, métier) ni ordre ; verdicts Favorable / avec réserves / Défavorable (VISA_VERDICTS) ; guide 08 l. 419-437 ; deux avis successifs supposent de clore le premier circuit puis d'en ouvrir un second (même version permise)
- **Sortie externe** : aucune si les relecteurs ont un compte
- **Nature** : option nouvelle
- **Décisions** : contrat BAO-21, D-18/R-07 (aucun cycle imposé)
- **Chantiers** : BAO-21 (clos)
- **Dépendance de recette** : espace d'équipe à trois comptes
- **Tranche minimale** : Libellé facultatif « nature de l'avis » par relecteur (texte libre court, ou rôle de projet) affiché dans l'encart et lu par le jalon (visaRoles) ; aucun ordre imposé. Variante plus petite : se contenter de deux circuits successifs sur la même version, ce que l'existant permet déjà, et l'écrire dans le guide.
- **Taille** : S
- **Fichiers** : `src/core/contracts/api/docReviews.ts`, `src/backend/modules/docreviews/service.ts`, `src/backend/modules/docreviews/migrations.ts`, `src/renderer/features/docreviews/VisaPanelView.tsx`
- **Question** : Les avis spécialisés (SSI, métier) doivent-ils suivre un ordre imposé par la méthode, ou rester des demandes parallèles sans ordre ?

## S24-b — Restreindre par rôle qui voit et qui pose un avis spécialisé

- **Source** : Situation 24 · Revues spécialisées et signature
- **Point d'entrée** : Droits du groupe « documents » (lecture des visas) ; garde par compte nommé pour poser
- **Existe** : partiel
- **Preuve** : VisaPanel.tsx:25-32 (callIfAllowed, « Visas non lus par votre compte ») ; bao21-visa-circuit.test.ts:378-495 (« règle des fuites (D-267) », élément lu sans le groupe documents) ; aucune restriction par rôle de projet ; avis SSI visible de tout lecteur des visas du document
- **Sortie externe** : aucune
- **Nature** : besoin à confirmer
- **Décisions** : D-267 (fuites), D-275 (droits simples, en pause), R-03
- **Chantiers** : EQUIPE-DROITS (en pause D-282) pour toute restriction de lecture nouvelle
- **Dépendance de recette** : espace d'équipe ; comptes réels pour la recette
- **Tranche minimale** : Aucune avant réponse : la restriction de lecture d'un avis relève de la grille des droits (EQUIPE-DROITS, en pause). La pose est déjà réservée au compte nommé.
- **Taille** : —
- **Question** : Un avis SSI doit-il être caché aux autres lecteurs du document (confidentialité par avis), ou la restriction se limite-t-elle à qui peut le poser ?

## S24-c — Faire signer via un prestataire de signature électronique et récupérer statut, refus et preuve dans le projet

- **Source** : Situation 24 · Revues spécialisées et signature
- **Point d'entrée** : aucun ; contournement : « Inscrire un visa reçu » avec une source (papier signé, courriel)
- **Existe** : non
- **Preuve** : guide 08-documents-modeles.md:213-214 « Aucune signature électronique » (procès-verbal) ; grep « yousign|docusign|parapheur|signature électronique » dans src : aucun connecteur ; les « signature » de src portent sur les fichiers de projet (F1B) et les extensions ; visa reçu inscrit : docReviews.ts:20-21, guide 08 l. 426-429
- **Sortie externe** : portail du prestataire de signature (navigateur) pour envoyer, suivre et récupérer la preuve, puis ressaisie du résultat comme visa reçu ; preuve signée (PDF) à déposer à la main comme nouvelle version
- **Nature** : besoin à confirmer
- **Décisions** : D-288 (comparer natif, composant intégré, intégration autorisée ; chiffrer avant de retenir un fournisseur), D-29 et règle des licences (CLAUDE.md), contrat BAO-21 (le logiciel ne pose jamais de visa)
- **Chantiers** : CF-FINALISATION (actif) pour les familles de connecteurs ; aucun chantier de signature
- **Dépendance de recette** : compte réel chez un prestataire de signature, réseau, certificat ; à qualifier
- **Tranche minimale** : Étude d'abord (S) : prestataires possibles, API de statut et de preuve, coût, licence. Puis connecteur (XL) : envoi de la version identifiée, suivi du statut, refus et preuve rapatriés comme visa reçu inscrit par le connecteur (source = prestataire) et preuve PDF en nouvelle version. Jusque-là, garder un écart ouvert au registre.
- **Taille** : XL
- **Fichiers** : `src/backend/modules/connectors/**`, `src/backend/modules/docreviews/service.ts`, `src/core/contracts/api/docReviews.ts`
- **Question** : Quel prestataire de signature (ou parapheur de l'organisation) est prévu, et la signature fait-elle partie des opérations indispensables de la recette finale ?

