# Consigne de la tranche j4a (mandat D-288, absence datée du titulaire d'un rôle, vague 7)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-j4a`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/j4a.md`.
- Taille : M (deux étapes, un commit chacune au moins : 4.1 et 4.2, puis 4.3 et 4.4).
- Passage au registre : CH-351.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v7-j4.md` (coordination, lecture seule, sur `0ff51043f`). Lis-le en
  entier, surtout § 1, § 2, § 3 (variante A+), § 4.1, § 4.3 (J4-a), § 4.5 et § 6. Cette consigne prévaut sur lui ; les
  numéros de ligne sont à revérifier.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md`) :
- **D-297** : un visa exigé d'un rôle peut être donné, pendant l'**absence datée** du titulaire, par un délégataire **que la
  méthode prévoit** ; la trace nomme le délégataire, le titulaire et la période. Aucun délégataire choisi hors méthode.
- **D-298** : sur un visa passé, le rôle affiché est celui tenu **au moment du visa**. Il sera gardé avec le visa par la tranche
  J4-b (migration du circuit de visa) : **pas ici**. Ta tranche prépare seulement l'absence datée sur laquelle J4-b s'appuiera.
- **D-301** : la date déclarée d'un visa reçu compte (J4-b, pas ici).
- **D-289 Q4** : la V1 est un poste seul ; l'équipe à plusieurs postes est hors V1. La réplication se prouve en intégration
  (deux postes simulés), sans écran à deux postes.
- **D-64** : rien n'est effacé ; un retrait est marqué.

**Ce que fait j4a, ce que fera j4b.** j4a pose l'**absence datée du titulaire d'un rôle du projet** : saisie, garde, trace,
réplication, écran, et la phrase « délégataire prévu : … ». Elle ne change **aucune** règle de preuve au jalon et aucun écran de
visa (`obligations.ts`, `docreviews/**`, `ExpectedDocuments.tsx`, `DecisionRequestDialog.tsx`, `visa-model.ts`,
`VisaPanelView.tsx` sont à j4b, plus tard).

**Tranches parallèles.** s36a1 (CH-350), studio-suites (CH-352), r2-seance (CH-353) et r3-micro (CH-354) avancent en même temps,
sur des fichiers disjoints. Ne touche pas à leurs fichiers, en particulier : `src/backend/modules/backup/**`,
`src/renderer/features/backup/**`, `src/core/studio/**`, `src/renderer/features/studio/**`, `src/core/meetings/**`,
`src/backend/modules/meetings/**`, `src/backend/modules/recordings/**`, `src/renderer/features/meetings/**`,
`src/renderer/features/recordings/**`, les contrats `backup.ts`, `meetings.ts`, `recordings.ts`. Tu es la seule tranche qui
modifie `src/core/contracts/api/core.ts`, `src/core/contracts/entities.ts` et le guide 05.

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Délégataires prévus (M1).** Aucun format de méthode nouveau. Les délégataires prévus pour le rôle K sont les rôles
  `delegateRoles` des points ou jalons à approbation réservée dont `deciderRole` est K (lecture de D-297 : « même règle que pour
  les décisions de jalon »). Méthode sans tel point : l'absence s'enregistre, et l'écran dit « la méthode ne prévoit aucun
  délégataire pour ce rôle ». Aucune méthode fournie touchée, aucun écran du Studio.
- **Variante A+.** À l'enregistrement de l'absence, le noyau copie dans l'absence les personnes qui tiennent **alors** les rôles
  délégataires prévus (le chef de projet ne les choisit jamais, D-297). Réenregistrer l'absence les relit. Une absence ne vaut
  que si son titulaire relevé est le titulaire d'aujourd'hui.
- **Stockage** dans la colonne JSON existante `projects.role_assignments` (aucune migration), forme du cadrage § 4.1 ;
  absences gardées quand la personne du rôle change ; retrait marqué (`withdrawnAt`), jamais effacé.
- **Saisie** par `phases.assignRole` étendu d'un membre facultatif `absence` (ajout seul) : aucune méthode nouvelle, aucun droit
  nouveau, totaux figés inchangés.
- **Trace** : même action `role_assigned`, clé de changement **hors du préfixe `roles.`** (par exemple `absences.<rôle>`), pour ne
  pas être mal lue par la reprise (`sync/recovery.ts`, lecture seule).
- **Décision de jalon** : la garde EXT-A-7 reste inchangée ; la trace de décision cite l'absence quand le jour de la décision y
  tombe (cadrage § 2.3). Sans effet sur le poste seul (`phases.ts`, la personne du poste décide).
- **Jamais de motif d'absence** : seulement la période (vie privée).

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Absence datée du titulaire d'un rôle du projet, avec ses délégataires prévus par la méthode ».

**Geste** (cadrage § 2.1, étapes 1 à 3).
- La méthode du projet réserve le point « Arbitrage budgétaire » au rôle « Responsable du budget », délégataire prévu
  « Suppléant » (comme s05).
- Dans **Étapes et jalons → Rôles du projet**, Marie Martin tient « Responsable du budget », Luc Petit « Suppléant ».
- Sur la ligne de Marie, Claire ouvre « Absence du titulaire », saisit du 10/12 au 20/12 et clique **Enregistrer**. L'écran dit
  « Marie Martin absente du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant ») ». L'historique dit « Rôle « Responsable
  du budget » : absence de Marie Martin du 10/12 au 20/12 ».
- Elle retire l'absence : la ligne la dit « retirée », l'historique aussi ; rien n'est effacé.
- Refus dits à l'écran et au noyau : dates invalides ou hors 2000-2999, début après fin, rôle non attribué, rôle absent de la
  méthode.
- Note d'approbation du point (`ApprovalNote`) : pendant l'absence, elle dit « Marie Martin est absente du … au … : Luc Petit peut
  décider à sa place ».

**Lignes couvertes.** S04-b (absence datée, tracée, gardée, connue des autres postes). UC-20 (valider un jalon : délégation du décideur), UC-09 (rôles prévus par la méthode, en lecture).

**Non couvert ici** (écris-le dans ta note) : visa par délégation accepté par le jalon, rôle figé au moment du visa (D-298), date
déclarée d'un visa reçu (D-301) → **j4b** ; délégataires de visa déclarés au niveau du rôle (variante M2) ; absences de
l'agenda personnel (`workcal`) : non reliées (cadrage § 4.4, proposition écartée).

## 2. Fichiers attribués

**Code.**
- `src/core/contracts/api/core.ts` : `phases.assignRole`, membre `absence?: { from, to } | { withdraw: id }` (ajout seul).
- `src/core/contracts/entities.ts` : `ProjectRoleView.absences?`, `MilestoneApprovalView.holderAbsence?` (ajouts facultatifs :
  les réponses d'avant restent égales).
- `src/core/domain/role-absence.ts` (nouveau, pur) : bornes, absence en vigueur un jour donné, délégataires prévus d'un rôle (M1),
  textes « absente du … au … ».
- `src/backend/modules/core/phases.ts` : `RoleAssignment`, `assignments`, forme canonique, `roleViews`, `assignRole`,
  `reservedApproval`, `assertReservedDecider` (trace de décision). Corrige le cas « une absence seule est une écriture ».
- `src/renderer/features/projects/PhasesTab.tsx` : `ProjectRoles` et `ApprovalNote` **seulement**. `DecisionDialog` n'est pas à toi.
- Une feuille nouvelle `src/renderer/features/projects/role-absence.css`, seulement si une règle est nécessaire (UI-SOMBRE).

**Guide.** `docs/guide/05-phases-jalons.md` : un paragraphe « Absence du titulaire » (saisie, délégataires prévus, retrait,
trace, ce qui viendra avec le visa par délégation). Les phrases pour d'autres guides vont dans ta note.

**Essais neufs.** `tests/unit/mandat-j4a-absence.test.ts`, `tests/unit-web/mandat-j4a-roles.test.ts`,
`tests/integration/mandat-j4a-absence.test.ts`, `tests/integration/mandat-j4a-deux-postes.test.ts` (forme de
`sync-roles-conflits.test.ts`), `tests/e2e/mandat-j4a-absence.spec.ts`.

**Note.** `docs/chantiers/mandat-autonomie/livraisons/j4a.md`.

## 3. Fichiers en lecture seule et passages à demander

**Lecture seule** : `src/core/domain/obligations.ts`, `src/backend/modules/docreviews/**`, `src/core/domain/method*.ts`,
`src/backend/modules/sync/**` (dont `recovery.ts`, `recovery-fields.ts`), `src/backend/modules/workcal/**`,
`src/core/access/**`, `DecisionRequestDialog.tsx`, `ExpectedDocuments.tsx`.

**Passages à demander**, avec la valeur exacte dans ta note :
- la raison de `phases.assignRole` dans `src/core/access/profiles.ts` (« et l'absence datée du titulaire ») ;
- `docs/CONTRACTS.md` § 8 : la ligne proposée ;
- si la présentation d'un conflit à deux postes sur l'absence d'un même rôle exige un changement dans `sync/**` : le passage
  exact (zone SD) ; sinon, écris ton constat ;
- tout autre essai existant qui devient faux : n'y touche pas ; écris fichier, ligne, attente et raison.

## 4. Instructions d'implémentation

### 4.1 Règle pure (`role-absence.ts`)
- Dates `AAAA-MM-JJ`, bornes comprises ; jour local (`dayOfInstant` ou l'aide existante, une seule règle).
- `absenceOn(roleAssignment, day)` : l'absence non retirée dont le titulaire relevé est le titulaire d'aujourd'hui et qui
  couvre le jour ; sinon rien.
- `plannedDelegateRoles(method, roleKey)` : union des `delegateRoles` des points ou jalons réservés dont `deciderRole` est le rôle
  (M1), dans l'ordre de la méthode.
- Textes : « Marie Martin absente du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant ») » ; « … — aucun délégataire
  prévu par la méthode pour ce rôle » ; « absence retirée ».

### 4.2 Données, contrat et service
- Forme : `role_assignments[<rôle>].absences?: [{ id, from, to, holder: { person, accountId }, delegates: [{ roleKey, label,
  person, accountId }], withdrawnAt? }]`, triées par `from` puis `id` dans la forme canonique.
- `phases.assignRole` avec `absence` : refus listés au § 1 ; une absence seule est une écriture (l'appel n'est pas un no-op) ;
  projet clôturé ou archivé : refus habituel.
- Délégataires relevés au moment de l'enregistrement (A+). Absence gardée quand la personne du rôle change ; elle ne vaut plus
  si son titulaire relevé n'est plus le titulaire.
- Vue : `ProjectRoleView.absences` ; `MilestoneApprovalView.holderAbsence` pour un point réservé dont le décideur est absent
  aujourd'hui.

### 4.3 Écran
- « Rôles du projet » : sur la ligne d'un rôle attribué, bouton « Absence du titulaire… » ; deux dates ; **Enregistrer** ;
  absences listées (en vigueur, à venir, passées, retirées) avec « Retirer » ; refus dit sans fermer.
- Sans droit d'écriture : lecture seule, sans bouton.
- Clavier complet, focus visible, Échap referme et rend le focus.

### 4.4 Réplication
- L'absence voyage avec `projects` (opération `phases.assignRole`). Prouve en intégration à deux postes et un point simulés :
  absence connue du second poste, même vue partout, concordance des tables répliquées ; deux postes qui écrivent l'absence du
  même rôle : conflit présenté et résolu (ou ton constat, § 3).

## 5. Recette

**Essais rouges d'abord**, sur la base, avec les seuls fichiers d'essai neufs.

- **Unitaire** : bornes (10 et 20 acceptés, 9 et 21 refusés) ; sans absence ; absence retirée ; titulaire remplacé ;
  délégataires prévus (M1) ; méthode sans délégataire ; relevé A+ ; textes exacts.
- **Unit-web** : « Rôles du projet » (saisie, refus début après fin, retrait, sans droit) ; `ApprovalNote` pendant l'absence ;
  rendu identique sans absence (au caractère près).
- **Intégration, poste seul** (horloge fixée) : enregistrer, relire après réouverture, retirer (marqué), changer la personne du
  rôle (absence gardée, sans effet), refus ; trace de l'historique ; décision d'un point pendant l'absence (trace).
- **Intégration, deux postes** : § 4.4.
- **e2e** `mandat-j4a-absence.spec.ts`, poste seul, dates relatives au jour de l'essai : méthode publiée par l'API (comme s05 et
  s24a), rôles attribués à l'écran, absence enregistrée puis retirée, panne (début après fin), relance au milieu.
- **Mutations** (cadrage § 4.6, celles qui touchent j4a) : borne de fin exclusive ; titulaire de l'absence non comparé ;
  forme canonique qui perd `absences` à un changement de personne ; délégataires lus aujourd'hui au lieu de l'absence ;
  `clockNow()` au lieu de `now()` dans la trace. Une à une, rouges, puis restaurées.
- **Voisins à rejouer** : e2e `phase-roles`, `fin-b1-roles`, `pil-champ-personne`, `phases`, `mandat-s05-methode-adaptable`,
  `mandat-s24a-avis-specialises`, `mandat-l2-preuve-jalon`, `mandat-j3-go-mep`, `mandat-j3b-demande-decision` ; intégration
  `sync-roles-*`, `phases*`, `mandat-j3*`, `recovery-*` ; unitaires `mandat-j2b-*`, `sm17-obligations` ;
  `node docs/guide/verifier-guide.mjs`.

## 6. Contrat, migration, droit, taille

- **Contrat**, ajout seul : `phases.assignRole.absence?` ; `ProjectRoleView.absences?` ; `MilestoneApprovalView.holderAbsence?`.
- **Migration** : aucune (colonne JSON existante).
- **Droit** : aucune méthode nouvelle ; catalogue et totaux inchangés.
- **Taille : M.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, phrases du guide,
   limites, et ce que j4b devra lire de ta forme de données.
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
