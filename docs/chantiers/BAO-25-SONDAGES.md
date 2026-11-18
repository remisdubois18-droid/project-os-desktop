# BAO-25 — Sondages et questionnaires — étude

- **Branche** : `claude/bao-25-sondages`
- **UC** : UC-32, UC-37 (à préciser)
- **État** : actif — étude écrite le 2026-11-18, à relire par l'orchestrateur avant toute construction
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : **Chantier d'étude seulement : aucun code produit.** Le propriétaire a répondu le 2026-11-18 (D-255) :
  sondages « Construire nous-mêmes » (pas SurveyJS). Étudier comment construire des sondages et questionnaires dans le
  produit, sans dépendance nouvelle :
  - usages du chef de projet : satisfaction après une réunion, retour d'expérience, choix d'une date, vote ;
  - types de questions ;
  - qui répond : comptes de l'équipe, personnes sans compte, **sans serveur obligatoire** ;
  - anonymat des réponses ;
  - résultats : synthèse et export ;
  - réplication entre postes ;
  - découpage en tranches de construction ;
  - questions au propriétaire.

  Repérer les « formulaires » qui existent déjà dans le produit (champs des méthodes, assistants de saisie, formulaires
  de réunion, listes à cocher…) et dire sur quoi un questionnaire pourrait s'appuyer. Livrable : le document d'étude,
  relu par l'orchestrateur **avant toute construction**.

## Résultats attendus

Le document `docs/conception/SONDAGES_2026-11-18.md`, en français simple, qui sépare pour chaque point : décision
confirmée, constat vérifié dans le code (fichier et lignes), hypothèse, proposition, point ouvert. Il contient au moins :

1. l'inventaire des formulaires et aides existants, avec ce qu'un questionnaire peut reprendre tel quel ;
2. les usages et les types de questions retenus en proposition ;
3. les façons de répondre (compte de l'équipe, personne sans compte, même poste, autre poste, fichier), chacune avec
   ce qui marche sans serveur et ce qui ne marche pas ;
4. l'anonymat : ce qu'il garantit vraiment, et ce qu'il ne peut pas garantir (petits groupes, auteur des écritures
   répliquées, historique) ;
5. les résultats : synthèse à l'écran, export, lien éventuel au compte rendu ;
6. la réplication entre postes, compte tenu de la pause du partage en équipe ;
7. un découpage en tranches exécutables et testables, chacune avec ses fichiers probables, ses inventaires touchés et
   ses risques de chevauchement ;
8. la liste des questions au propriétaire.

Aucun code, aucun essai, aucun paquet ajouté. La fiche et le document suffisent.

## Fichiers attribués (seuls modifiables)

- `docs/chantiers/BAO-25-SONDAGES.md`
- `docs/conception/SONDAGES_2026-11-18.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

(aucun)

## Passages bornés

(aucun : chantier d'étude ; le code se lit, il ne se modifie pas)

## Règles de la session (communes aux chantiers de D-256)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour BAO-25

- **Étude seulement.** La règle des essais rouges puis verts et des mutations ne s'applique pas : il n'y a pas de code.
  Aucun `npm run`, aucun vitest, aucun e2e. La preuve, ce sont les références exactes au code (chemin et lignes) lues
  dans `claude/scr-integration`. Cherche aussi dans les branches non intégrées avant d'écrire qu'une aide manque (CTRL-5).
- **UC à préciser.** UC-32 (compte rendu) et UC-37 (historique) sont provisoires. Le document propose les UC les plus
  justes (par exemple réunions UC-29 à UC-30, bilan UC-22, comptes UC-36, collaboration UC-42), comme **proposition**,
  sans changer `docs/USE_CASES.md`.
- **Points d'appui à inventorier** (vérifiés au moment A ; relis-les, les lignes peuvent bouger) :
  - **Types de champ des méthodes** : `src/core/contracts/method.ts`, `FIELD_TYPES` (vers les l. 48-60 : texte, texte
    long, nombre, oui/non, date, une option, plusieurs options, personne, référence, lien) et `FieldDefSchema`
    (vers les l. 69-88 : obligatoire, description, options, min, max). Une question ressemble beaucoup à un `FieldDef`.
  - **Saisie et contrôle des valeurs** : `src/renderer/components/FieldInput.tsx` (un cas par type, vers les l. 52-126) ;
    `src/core/domain/fields.ts` (`normalizeFieldValue` l. 23, `initialFieldValues` l. 102, `missingRequired` l. 111,
    `displayValue` l. 122). À réutiliser, pas à réécrire (règle CH-12).
  - **Mise en page d'un formulaire** : `formSections` (`src/core/domain/method-model.ts`, l. 81) et l'éditeur du Studio
    `src/renderer/features/studio/FormLayoutEditor.tsx`, `FieldsEditor.tsx` (création de champs, `src/core/studio/editing.ts`
    `newField` l. 92). Piste pour l'éditeur de questionnaire.
  - **Assistants de saisie** : `src/renderer/features/projects/NewProjectWizard.tsx`, `src/core/studio/guided.ts`.
  - **Réunions** : participants et présence (`src/core/contracts/api/meetings.ts`, `ATTENDANCES` l. 82,
    `Participant` vers les l. 99-108) ; copie de réunion pour un invité (`src/core/meetings/guest.ts`,
    `src/backend/modules/meetings/guests.ts`, `GuestCopyPanel.tsx`) : un modèle existant de document remis à un compte,
    en lecture seule. Compte rendu publié (`src/core/meetings/minutes.ts`) : lieu possible de la synthèse.
  - **Listes à cocher** : `src/core/domain/checklist-lists.ts`, contrat `src/core/contracts/api/checklists.ts`
    (table propre répliquée de portée projet, `toggle` qui pose l'état au lieu de l'inverser, pour que deux postes
    convergent). Bon modèle pour une table de réponses.
  - **Personnes sans compte** : `src/core/contracts/api/people.ts` (RES-PERS : liste propre au poste tant que le partage
    est en pause, aucune autre donnée personnelle) ; personnes sans compte du calendrier de travail
    (`src/core/contracts/api/workcal.ts`). Comparaison des noms : `sameName` (`src/core/domain/workcal-resolve.ts`) ;
    pas de nouvelle façon de comparer les noms.
  - **Sans serveur** : fichier du projet et relais par fichier (`src/core/domain/project-file.ts`,
    `src/core/domain/project-relay.ts`) ; textes prêts à copier (`src/core/communications/model.ts` : modèle, variables,
    formats texte, mail, Teams, Word, aucun envoi). Piste pour un questionnaire envoyé et une réponse rapportée par fichier.
  - **Anonymat** : pseudonymes stables « Personne N » de l'export (`src/core/contracts/api/backup.ts`, `anonymizeOthers`
    vers les l. 77-89). À reprendre comme vocabulaire, pas à recopier.
  - **Export** : CSV commun `src/core/domain/csv.ts` (`toCsv` l. 58, protection contre les formules) ; tableur ODS
    `src/core/spreadsheets/ods-write.ts` (`odsTablePackage` l. 36) ; XLSX `src/core/spreadsheets/xlsx-template.ts`.
    Aucun second écrivain de CSV ou de tableur.
- **Inventaires à prévoir pour les tranches** (à décrire dans l'étude, sans les toucher) : toute méthode d'écriture
  nouvelle devra être classée dans `src/backend/modules/sync/recovery-fields.ts`,
  `tests/integration/recovery-fields-inventory.test.ts` et `tests/integration/f3b-garde-inventaire.test.ts` ; une table
  nouvelle passera par une migration, et `tests/unit/migrations-frozen.test.ts` fige les migrations existantes ; les
  droits iront dans `src/core/access/catalog.ts`, dans un bloc commenté au nom du chantier, **sans groupe nouveau**
  (la grille des droits est en pause) ; `tests/integration/connectors-portees.test.ts` ne devrait pas être concerné
  (aucun connecteur), à confirmer. Les essais d'autres chantiers qui figent une liste (modules, méthodes) deviendront
  rouges : l'étude les nomme, la tranche les mettra en Demande.
- **Pièges** : le partage en équipe est **en pause** (UC-36 et UC-42, `docs/STATUS.md`) ; une réponse d'un autre poste ne
  peut donc pas compter sur la réplication aujourd'hui. Une écriture répliquée porte son auteur : l'anonymat ne tient
  pas si la réponse est écrite par le compte qui répond. Dans un petit groupe, une synthèse peut révéler qui a répondu.
  Ne rien coder dans le noyau qui vienne de la méthodologie Exempleville.
- **Voisins de cette vague** : BAO-6 (graphiques : affichage possible de la synthèse), RES-PERS2 (personnes sans compte),
  CONN-M365-2 (envoi d'une invitation par courriel), IA-ANON (anonymisation), BAO-20 (éditeur riche : texte long).
  L'étude cite ces liens comme dépendances possibles, sans décider à leur place.

## Demandes au coordinateur

1. **UC du chantier** (proposition, `docs/USE_CASES.md` non modifié) : remplacer « UC-32, UC-37 » par **UC-29, UC-30,
   UC-32, UC-22**, avec UC-36 et UC-42 pour qui crée et qui répond. UC-37 n'est concerné que par la limite de l'anonymat
   (§ 4.2 de l'étude) ; le retirer lèverait le cas « à examiner » `UC_PARTAGE` (UC-37 partagé avec SEC) du contrôle des
   chevauchements.
2. **À prévoir avant les tranches** (aucune action demandée maintenant) : emplacements d'ajout dans `registry.ts`,
   `catalog.ts` et `recovery-fields.ts` (tranche 2) ; accord du responsable des réunions (tranche 5) ; ligne dans
   `PRINCIPLE_EXCLUSIONS` de `projectfile/select.ts` par son responsable (tranche 6) ; association de fichier et écran
   public dans `src/main` (tranche 4 et « plus tard »). Détail : § 7 de l'étude.

## Questions au propriétaire

Douze questions (Q1 à Q12), chacune avec sa proposition prudente : § 9 de `docs/conception/SONDAGES_2026-11-18.md`
(priorité des usages, promesse de l'anonymat, seuil des petits groupes, valeur d'un vote, personnes sans l'application,
réponses dans le fichier du projet, conservation, qui crée un sondage, compte rendu, commentaires libres en anonyme,
modèles fournis, répondants extérieurs).

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 — **Étude écrite** (session BAO-25). Livrable : `docs/conception/SONDAGES_2026-11-18.md`.
  - **UC visés (proposition)** : UC-29, UC-30, UC-32, UC-22 ; UC-36 et UC-42 pour les comptes et les autres postes ;
    UC-37 seulement comme limite (demande 1).
  - **Fichiers modifiés** : cette fiche ; `docs/conception/SONDAGES_2026-11-18.md` (nouveau). Aucun fichier partagé,
    aucun code, aucune dépendance.
  - **Vérifications exécutées** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-25` avant le premier
    changement (0 bloquant ; 1 « à examiner » : UC-37 partagé avec SEC sans découpage au registre) et à la fin, après
    écriture de l'étude et de la fiche : mêmes résultats (0 bloquant, le même « à examiner »), verdict « aucun chevauchement
    trouvé ». Aucun `npm run`, aucun vitest, aucun e2e (étude seule, précisions du moment A).
  - **Sources lues** : `CLAUDE.md`, `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` § 7, `docs/USE_CASES.md`
    (UC-20 à UC-42), `docs/DECISIONS.md` D-255 et D-256, `docs/STATUS.md` (UC-30, UC-36, UC-42),
    `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (question 5), `docs/conception/BRIQUES_LIBRES_2026-11-18.md` § 2.5 ; code
    de `claude/scr-integration` à `558fa07` : `method.ts`, `fields.ts`, `FieldInput.tsx`, `method-model.ts`,
    `editing.ts`, `guided.ts`, `FieldsEditor.tsx`, `FormLayoutEditor.tsx`, `meetings.ts`, `guest.ts`, `guests.ts`,
    `GuestCopyPanel.tsx`, `minutes.ts`, `checklists.ts` et module `checklists`, `registry.ts`, `catalog.ts`,
    `people.ts`, `workcal.ts`, `workcal-resolve.ts`, `project-file.ts`, `project-relay.ts`, `projectfile/select.ts`,
    `communications/model.ts`, `backup.ts`, `anonymize.ts`, `csv.ts`, `ods-write.ts`, `xlsx-template.ts`,
    `entities.ts` (historique), `sync/index.ts` (`sync_ops`), `recovery-fields.ts`.
  - **CTRL-5** : aucun sondage dans `src/` ni dans les branches distantes (noms parcourus ; `claude/doc-0-sondes` lue :
    « sondage » y désigne l'interrogation d'un serveur).
  - **Constats marquants** : une réponse écrite par le compte du répondant garde son auteur dans l'historique et dans
    `sync_ops` (l'anonymat ne tient donc pas dans ce cas) ; toute table de portée projet voyage dans le fichier du projet
    sauf exclusion de principe ; la remise d'un document à un compte (copie invitée) passe par le partage, en pause.
  - **Limites** : aucun essai ; les points [H] sont à vérifier à la tranche correspondante ; le nombre d'essais d'autres
    chantiers rendus rouges par un module nouveau n'est pas mesuré.
  - **Décisions ouvertes** : Q1 à Q12 (§ 9 de l'étude) ; demandes 1 et 2 ci-dessus. Étude à relire par l'orchestrateur
    avant toute construction.
