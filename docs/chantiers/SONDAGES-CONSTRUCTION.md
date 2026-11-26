# SONDAGES — Sondages maison — questionnaires, réponses, résultats, anonymat total

- **Branche** : `claude/sondages`
- **UC** : UC-22, en partie
- **État** : actif — session lancée le 2026-11-19 ; tranches 1-2, 3, 6 et 4, puis relances 1 à 5 (corrections des relectures
  indépendantes, voir le journal). **Relances 1 à 4 intégrées dans l'assemblage D-260 ; relance 5 sur la branche, à intégrer**
  et à vérifier sur le produit assemblé par l'orchestrateur. (L'intégration de D-260 est dite par l'orchestrateur ; la branche
  d'assemblage distante lue le 2026-11-20, `claude/scr-integration` à `974199a`, ne la porte pas encore : non vérifiée d'ici.)
- **Niveau du modèle** : niveau 3, Fable 5.2 (anonymat et données personnelles, droits d'accès, cas d), signalé au propriétaire
- **Mission** : construire les sondages dans le produit, en code maison, sur la base de l'étude
  `docs/conception/SONDAGES_2026-11-18.md` (BAO-25, intégrée à D-257).

  Réponses du propriétaire, mot pour mot :
  - « Construire nous-mêmes » (2026-11-18, D-255) : pas de SurveyJS, aucune dépendance nouvelle ;
  - « Non, anonymat total » (2026-11-19, à la question « Sondage anonyme : l'organisateur peut-il savoir qui a envoyé un
    fichier ? »).

  Conséquences de « Non, anonymat total » : **aucune réponse par fichier dans un sondage anonyme**, et l'organisateur ne
  peut pas savoir qui a répondu.

  Le chantier construit, **dans cet ordre**, chaque tranche vérifiée seule avant la suivante :
  1. **Tranches 1 et 2 de l'étude, fusionnées** : noyau pur du questionnaire, puis module « surveys » (tables, méthodes,
     droits) et saisie des réponses par le chef de projet (façon C de l'étude).
  2. **Tranche 3** : écrans. Créer un sondage avec quatre modèles neutres ; répondre dans une urne plein écran (façon B) ;
     synthèse ; export CSV et ODS.
  3. **Tranche 6** : anonymat dans le fichier du projet, les journaux, la réplication et la récupération. Des essais
     prouvent qu'aucun nom ni contenu de réponse anonyme ne sort.
  4. **Tranche 4** : réponse par fichier (façon D), **sondages nominatifs seulement**.

  **UC (corrigés au moment A d'après `docs/USE_CASES.md`, l. 40, 57, 58, 60)** : UC-22 en partie seulement (modèle
  « retour d'expérience » pour le bilan ; aucun lien avec les contrôles de clôture). UC-29, UC-30 et UC-32 sont retirés :
  ils ne seraient couverts que par la tranche 5 (réunion, compte rendu), hors mission. Aucun UC n'est clos par ce chantier.

  **Hors mission** : tranche 5 (réunions et compte rendu), tranche 7 (réponse d'un compte depuis un autre poste), « plus
  tard » de l'étude (écran public, graphiques ECharts, courriel, types de questions de plus).

  **Corrections de la relecture de l'étude, à appliquer** :
  - l'historique par réponse casse l'anonymat : écrire **par lot ou sur le sondage**, jamais un événement par réponse
    anonyme ;
  - vérifier, par un essai, ce que gardent `sync_ops` ;
  - colonne de nom selon la convention `*_by` déjà connue, sinon inscrite à `anonymize.ts` et aux inventaires par
    SAV-ANON-COURRIELS (demande SONDAGES-D1 ; aucun passage de ce chantier sur `anonymize.ts`, décision CH-130) ;
  - urne (façon B) : sortie protégée ; on ne quitte pas l'urne sans le geste de l'organisateur ;
  - droits dans un groupe existant nommé (`projects`, « Projets ») ; aucun groupe nouveau ;
  - empreinte de la migration (règle ci-dessous) ;
  - seuil d'anonymat avant d'afficher une synthèse : **5 réponses**, par sondage et par question, valeur prudente
    proposée (question 1 au propriétaire).

## Résultats attendus

Chaque résultat est prouvé par l'essai nommé (rouge d'abord, puis vert ; sortie gardée au journal).

> *Corrigé à la relance 1* : « rouge d'abord » n'a été tenu, à la première session, que pour le **noyau** (résultats 1 à 4).
> Les essais d'intégration, d'écran et e2e des résultats 5 à 18 ont été écrits avec ou après le code ; leur valeur repose sur
> les mutations. Les corrections de la relance 1 ont, elles, chacune leur essai rouge gardé.

**Tranches 1 et 2 — noyau et module**

1. Un questionnaire est validé par un schéma strict du noyau : types permis `text`, `longtext`, `number`, `boolean`,
   `date`, `enum`, `multienum` ; refus de `person`, `reference`, `url`, `formula`, `refType`, `defaultValue` ; échelle de
   note = `number` à bornes entières avec l'affichage `scale` ; clés d'option générées (`c1`, `c2`…) pour les dates. —
   `tests/unit/sondages-modele.test.ts`.
2. Une réponse est contrôlée par les aides existantes (`initialFieldValues`, `missingRequired`, `normalizeFieldValue`),
   jamais par une seconde règle. — `tests/unit/sondages-modele.test.ts`.
3. La synthèse est un calcul pur du noyau : effectifs et parts (`enum`, `multienum`, `boolean`), moyenne, médiane,
   minimum, maximum et répartition (`number`), liste triée (`date`), textes (`text`, `longtext`). Le créneau le plus
   choisi est mis en avant, jamais retenu. — `tests/unit/sondages-synthese.test.ts`.
4. Seuil d'anonymat : une synthèse **anonyme** n'est rendue que si le sondage est **clos** et compte au moins
   `max(5, seuil du sondage)` bulletins ; sinon le noyau rend seulement « pas assez de réponses pour garantir
   l'anonymat », sans aucun chiffre. **Le seuil vaut aussi par question** : sous le seuil de réponses à une question, ni
   chiffre ni commentaire pour elle. Le seuil ne descend jamais sous 5 ; seuil et mode sont figés à l'ouverture. —
   `tests/unit/sondages-synthese.test.ts`.
5. Module `surveys` inscrit : migration `surveys.0001_init` (une seule, pour toute la mission), méthodes `survey.*`,
   droits du groupe `projects`. Un sondage passe brouillon → ouvert → clos ; ouvert, il n'est plus modifiable ; mode
   (nominatif ou anonyme) figé à l'ouverture ; un sondage anonyme clos ne se rouvre pas. —
   `tests/integration/sondages-module.test.ts`.
6. Saisie par le chef de projet (façon C) : réponse nominative posée en entier (remplacée, jamais fusionnée) ; en
   anonyme, « recopier un bulletin » sans aucun champ de nom. Projet prêté ou clos : écriture refusée
   (`assertWritable`). — `tests/integration/sondages-module.test.ts`.
7. Droits : un compte sans droit d'écriture sur le projet ne crée, n'ouvre, ne clôt ni n'écrit de réponse ; les réponses
   nominatives brutes ne sont lues que par qui peut modifier le projet (question 5) ; la synthèse suit la lecture du
   projet. — `tests/integration/sondages-droits.test.ts`.

**Tranche 3 — écrans**

8. Onglet « Sondages » du projet : liste, « Nouveau sondage » avec quatre modèles neutres (satisfaction après une
   réunion, retour d'expérience, choix d'une date, vote), éditeur de questions léger, ouverture, clôture. Aucun modèle ne
   vient de la méthodologie Exempleville. — `tests/unit-web/sondages-*.test.tsx`, `tests/e2e/sondages-creer.spec.ts`.
9. Urne plein écran : la page se vide après chaque réponse et ne montre jamais la réponse précédente ; aucune
   « Annuler » ; on ne quitte pas l'urne sans le geste de l'organisateur (code de l'urne, voir précisions) ; touches du
   produit neutralisées pendant l'urne ; aucune suggestion ni saisie automatique (`autocomplete="off"`). Avant de
   s'ouvrir, l'urne lit le droit d'écrire et `assertWritable` par une lecture. — `tests/e2e/sondages-urne.spec.ts` (le DOM
   ne contient plus le texte saisi après l'envoi ; Échap, navigation et raccourcis ne sortent pas de l'urne ; le code la
   ferme ; aucun événement `access.denied` pendant une urne).
10. Synthèse à l'écran (tableau et barres en CSS simple) ; texte d'avertissement à la création et en tête de l'urne :
    ce que l'anonymat garantit, et ce qu'il **ne garantit pas** (liste dans les précisions, « Limites à dire »). —
    `tests/e2e/sondages-synthese.spec.ts`.
11. Export CSV par `toCsv` et ODS par `odsTablePackage`, écrit par `export-target.ts`. Nominatif : réponses (une ligne
    par réponse) ou synthèse. Anonyme : synthèse et liste des commentaires seule, dans un ordre aléatoire ; **jamais une
    ligne par personne** ; refusé sous le seuil ou avant la clôture. — `tests/integration/sondages-export.test.ts`.

**Tranche 6 — anonymat prouvé**

12. **Essai du repère, en deux temps.** Un texte repère unique est saisi dans un bulletin anonyme. Lieux cherchés :
    `events`, `sync_ops` (`params`, `changes`), dossier de récupération (`sync_recovery_items`), fichier du projet
    (`projectfile.build`, don, relais), ce que reçoit le point (montage deux postes), journal technique, et
    `backup.exportData` **avec et sans** `anonymizeOthers` (`src/backend/modules/backup/export.ts` l. 69-71 lit toutes
    les tables par `sqlite_master`, tables du poste comprises).
    - **Avant la clôture** : repère introuvable partout hors de la table des bulletins du poste, **export de l'espace
      compris** (D-260 : les bulletins ne sortent que dans la sauvegarde complète, jamais dans un export ; l'exclusion est
      dans `backup/**`, tenue par l'orchestrateur — sur cette branche seule, cet essai reste rouge sur ce point).
    - **Après la clôture au-dessus du seuil** : repère présent **seulement** dans `survey_defs.results` et dans
      l'opération `survey.recordClosing`, au sein d'une liste mélangée avant d'être figée, sans heure ni rang ;
      introuvable dans la table des bulletins (supprimés) et partout ailleurs.
    - **Après la clôture sous le seuil** (sondage ou question) : introuvable partout.
    — `tests/integration/sondages-anonymat.test.ts`.
13. Aucun bulletin n'est relié à une heure, à un ordre d'arrivée, à un compte ni aux autres réponses du même bulletin :
    identifiants aléatoires (pas d'UUID v7), une ligne par réponse à une question ; l'essai lit le schéma et **refuse
    toute colonne hors de (identifiant, sondage, question, valeur)** (pas d'identifiant de bulletin, pas de lot, pas de
    date). — `tests/integration/sondages-anonymat.test.ts`.
14. Le résultat d'un sondage anonyme part **sur le sondage** à la clôture (une seule écriture répliquée, au-dessus du
    seuil), jamais une écriture par bulletin. `events`, `sync_ops` et la ligne de `survey_defs` sont **identiques avant
    et après dix bulletins** ; aucun événement d'ouverture ou de fermeture de l'urne. —
    `tests/integration/sondages-anonymat.test.ts`.
15. À la clôture d'un sondage anonyme, les bulletins bruts et le compteur sont **supprimés dans la même transaction**
    (`secure_delete` actif, `src/backend/db/sqlite.ts` l. 69-71) ; `survey.remove` et le rejeu de `survey.recordClosing`
    suppriment aussi les bulletins locaux. — `tests/integration/sondages-anonymat.test.ts`.
16. **Équipe, plusieurs postes** : à l'ouverture d'un sondage anonyme, `survey_defs` garde le **poste de l'urne**
    (identifiant du poste, jamais d'une personne). `survey.castBallot` et `survey.close` sont refusés sur tout autre poste
    (« Les bulletins sont tenus sur le poste qui a ouvert le sondage. ») ; sur les autres postes, `survey.get` ne rend
    aucun nombre de bulletins. Essais deux postes : clore depuis B refusé ; rejeu de `recordClosing` sur B (synthèse
    reçue, rien recalculé) ; deux clôtures concurrentes (une seule gagne, aucune synthèse vide). —
    `tests/integration/sondages-deux-postes.test.ts`.

**Tranche 4 — réponse par fichier, nominatif seulement**

17. Fichier de questionnaire (format propre, schéma strict, version, bornes, aucun identifiant interne du projet) ; page
    de réponse ouverte depuis ce fichier ; fichier de réponse ; import avec refus du second import du même fichier
    (valeur aléatoire à usage unique) ; texte d'invitation prêt à copier (formats existants de `communications/model.ts`).
    — `tests/unit/sondages-fichier.test.ts`, `tests/integration/sondages-fichier.test.ts`, `tests/e2e/sondages-fichier.spec.ts`.
18. Sondage anonyme : exporter un questionnaire en fichier et importer une réponse sont **refusés** (noyau, service et
    écran : le bouton n'existe pas). — `tests/integration/sondages-fichier.test.ts`.

**Pour toutes les tranches** : `npm run typecheck`, `npm run lint:boundaries` et les essais touchés passent ; au moins
trois mutations tuées par tranche ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après
`node scripts/build.mjs` ; une section du guide.

## Fichiers attribués (seuls modifiables)

- `src/core/surveys/**`
- `src/core/contracts/api/surveys.ts`
- `src/backend/modules/surveys/**`
- `src/renderer/features/surveys/**`
- `tests/unit/sondages-*.test.ts`
- `tests/integration/sondages-*.test.ts`
- `tests/unit-web/sondages-*.test.ts`
- `tests/unit-web/sondages-*.test.tsx`
- `tests/e2e/sondages-*.spec.ts`
- `tests/fixtures/sondages/**`
- `docs/chantiers/SONDAGES-CONSTRUCTION.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/backend/modules/registry.ts` : une ligne d'import après `import { peopleModule } from './people';` (l. 37) et
  `surveysModule,` après `peopleModule,` (l. 74), avant `techLogModule`. Rien d'autre.
- `src/renderer/features/registry.ts` : une ligne d'import juste après celle de `peopleFeature` (l. 26) et
  `surveysFeature,` juste après `peopleFeature,` (l. 55) (emplacement fixé par la coordination ; SCHEMAS se place après
  `documentsFeature`). Rien d'autre.
- `src/core/contracts/api/index.ts` : import de `surveys.ts` après la l. 45 ; `& SurveysApi` au bout de la ligne
  `ApiSpec` (l. 47) ; `survey: surveyParams,` avec une ligne de commentaire après `assistantFill` (l. 112) ; ajout de
  `surveyParams` au bout de la ligne d'export (l. 118). Prolonger ces deux lignes est permis ; dis-le au journal.
- `src/core/access/catalog.ts` : un bloc `// --- Chantier SONDAGES (D-258) …` / `// --- Fin du bloc SONDAGES. ---`
  **juste après `'checklist.counts'` (l. 829)**, avant le bloc des colonnes du Kanban. Groupe `projects` seulement ;
  **aucun groupe nouveau** dans `ACCESS_GROUPS` (l. 68-99).
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) : un bloc commenté de tes seules méthodes, **juste après
  `'checklist.markConverted': none(),` (l. 377)**, avant le bloc des colonnes du Kanban. Jamais en fin de table.
- `tests/integration/f3b-garde-inventaire.test.ts` : **juste après** le bloc d'ajout de CONN-M365 (l. 87-89), un bloc
  commenté « SONDAGES (ajout seul) » (GANTT-LIENS puis SCHEMAS viennent après le tien) : `MODULE_DIR.survey = 'src/backend/modules/surveys';` et `BY_SERVICE.survey = [...]`
  (tes méthodes d'écriture captées qui passent par `assertWritable`). Rien d'autre.
- `docs/guide/09-reunions-enregistrements.md` : une section nouvelle « Sondages et questionnaires », **à la fin du
  chapitre** (après la l. 410). Aucune phrase existante modifiée.

## Passages bornés

- `src/core/contracts/capture.ts` (zone COORD, contrat) : une ligne `'survey.recordClosing',` (avec une ligne de
  commentaire) **à la fin** de `REPLAY_ONLY_METHODS` (l. 63-73). Rien d'autre.
- `src/backend/modules/projectfile/select.ts` (F1A, clos ; la coordination accorde le passage) : **seulement si** les
  réponses anonymes sont dans une table de portée projet (ce que cette fiche déconseille) : une entrée dans
  `PRINCIPLE_EXCLUSIONS` (l. 24-33), avec sa raison en une phrase. Avec une table propre au poste (voie prescrite
  ci-dessous), le classement l'exclut déjà (`classifyTables`, l. 75-95) : ne touche pas ce fichier.
- `src/renderer/components/icons.tsx` (zone COORD), seulement si une icône manque : des lignes d'export nommées nouvelles.

## Règles de la session (communes aux chantiers de D-258)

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

## Précisions du moment A pour SONDAGES

Lignes lues sur `claude/scr-integration` à `4963815d`. Relis-les au lancement : elles peuvent bouger.

**À lire d'abord.** L'étude `docs/conception/SONDAGES_2026-11-18.md` **en entier** et sa fiche
`docs/chantiers/BAO-25-SONDAGES.md`. Puis `docs/chantiers/RES-PERS-PERSONNES.md` (module propre au poste, sans événement :
le modèle de la table des réponses anonymes). Les §§ 4 et 6 de l'étude sont **corrigés** par cette fiche (anonymat total,
réponses anonymes propres au poste) : en cas d'écart, la fiche l'emporte.

**CTRL-5 (fait au moment A).** Aucun sondage dans `src/` ni `tests/` (« survey » n'y désigne qu'une fonction d'essai de
`tests/integration/d3-terminee-sans-effet.test.ts:50`). Branches : `claude/bao-25-sondages` (étude seule, intégrée) et
`claude/doc-0-sondes` (« sondes » de documents). Rien à reprendre.

**Livraison.** Une tranche à la fois, dans l'ordre de la mission ; chaque tranche est poussée avec ses essais et notée au
journal. Si le temps manque, les tranches 1-2, 3 et 6 livrées valent mieux que quatre à moitié. La tranche 6 se prouve
sur le module de la tranche 2 : ses règles (ci-dessous) s'appliquent **dès la tranche 2**, l'essai complet vient en
tranche 6.

**Noyau (`src/core/surveys/`) : réutilise, ne réécris pas (règle CH-12).**
- Une question **est** un `FieldDef` (`src/core/contracts/method.ts`, `FIELD_TYPES` l. 48, `FieldDefSchema` l. 69), plus
  un affichage facultatif `display: 'scale'`. Le contrat de méthode n'est pas modifié.
- Contrôle et affichage : `src/core/domain/fields.ts` (`normalizeFieldValue` l. 23, `initialFieldValues` l. 102,
  `missingRequired` l. 111, `isEmpty` l. 117, `displayValue` l. 122 ; `TEXT_MAX` l. 11, `LONGTEXT_MAX` l. 12). Une borne
  plus basse pour un commentaire (2 000 signes proposés par l'étude) se pose par `max` du `FieldDef`, pas par une règle
  nouvelle.
- Parties d'un questionnaire : `layoutSections` (`src/core/domain/method-model.ts` l. 91).
- Création de questions : `newField` (l. 92), `uniqueFieldKey` (l. 42), `changeFieldType` (l. 75), `move` (l. 65) de
  `src/core/studio/editing.ts`.
- Comparaison de noms (doublon d'un répondant nominatif) : `sameName` (`src/core/domain/workcal-resolve.ts` l. 49), et
  rien d'autre.
- Lecture d'un fichier venu d'ailleurs (tranche 4) : `findForbiddenKey` (l. 32), `isCleanText` (l. 51), `displayText`
  (l. 213) de `src/core/domain/project-file.ts` ; aucun message ne recopie une valeur lue.
- Export : `toCsv` (`src/core/domain/csv.ts` l. 58) et `odsTablePackage` (`src/core/spreadsheets/ods-write.ts` l. 36).
  Aucun second écrivain de CSV ou de tableur.
- Le noyau est pur : aucun `Date.now()` ni aléa caché dans le calcul de la synthèse ; l'ordre aléatoire des
  commentaires vient d'une source injectée (essais déterministes).

**Contrat `src/core/contracts/api/surveys.ts` (nouveau, à toi).** Préfixe `survey.`, clé d'agrégation `survey`. Liste
proposée (tu peux l'ajuster ; écris la liste finale au journal) :
- lectures : `survey.list` (projet), `survey.get` (définition, état, **nombre** de réponses), `survey.results`
  (synthèse, refus sous le seuil), `survey.responses` (réponses nominatives brutes ; jamais pour un sondage anonyme),
  `survey.exportResults` (`targetPath` : jamais captée, chemin local) ;
- écritures : `survey.create`, `survey.update` (brouillon seulement), `survey.copy`, `survey.open`, `survey.close`,
  `survey.remove`, `survey.answer` (nominatif), `survey.removeResponse` (nominatif), `survey.castBallot` (anonyme) ;
- rejeu seul : `survey.recordClosing` (voir « clôture ») ;
- tranche 4 : `survey.exportForm`, `survey.readForm`, `survey.writeResponseFile` (n'écrivent que des fichiers),
  `survey.importResponse`.
Paramètres en `z.strictObject` bornés, comme `src/core/contracts/api/checklists.ts`. Écris dans ta fiche le texte de ta
ligne du journal des contrats (`docs/CONTRACTS.md` § 8) ; l'orchestrateur l'inscrit.

**Tables (une seule migration `surveys.0001_init`, pour toute la mission).** Prévois dès elle les colonnes des
tranches 3 et 4 (valeur à usage unique du fichier de réponse comprise) : **aucune seconde migration**. Rien pour la
tranche 5 (réunion) : elle aura sa propre migration plus tard.
- `survey_defs` : répliquée, portée projet (`project_id`). Questions, mise en page, mode, seuil, texte d'information,
  état, révision, **poste de l'urne** (sondage anonyme, posé à l'ouverture : identifiant du poste, jamais d'une personne)
  et `results` (synthèse anonyme figée à la clôture). Auteurs : `created_by`, `updated_by` seulement
  (noms déjà dans `PERSON_NAME_COLUMNS`, `anonymize.ts` l. 52-77). Pas de `closed_by` ni d'autre nom hors de cette liste.
- `survey_responses` (nominatif) : répliquée, portée projet. Nom du répondant (compte ou nom libre), compte facultatif,
  réponses, valeur à usage unique (tranche 4, unique quand présente). Le nom (`respondent_name`) n'est pas dans
  `PERSON_NAME_COLUMNS` : **aucun passage sur `anonymize.ts`** (décision CH-130) ; l'inscription est la demande
  SONDAGES-D1, versée à SAV-ANON-COURRIELS. N'emploie pas `added_by` pour un répondant.
- Réponses **anonymes** : tables **propres au poste** (`replication.stationTables`), méthodes `survey.castBallot` dans
  `uncapturedMethods`, comme le module `people` (`src/backend/modules/people/index.ts`, dernière ligne). Règles :
  - **une ligne par réponse à une question**, jamais une ligne par personne : la base elle-même ne peut pas relier un
    commentaire aux autres réponses de la même personne ; le nombre de bulletins est un compteur à part, propre au poste ;
  - identifiant **aléatoire** (`crypto.randomUUID()`), table `WITHOUT ROWID` : jamais `newId()` ni `newEntityId()`, qui
    sont des UUID v7 horodatés à la milliseconde (`src/core/domain/ids.ts` l. 1-17) et révéleraient l'heure et l'ordre
    d'arrivée ; pas de `rowid` implicite (il garde l'ordre d'insertion) ;
  - colonnes **seulement** (identifiant, sondage, question, valeur) : aucune colonne commune aux lignes d'un même
    bulletin (pas d'identifiant de bulletin, pas de lot), aucune date, aucun auteur, aucun compte, aucun rang ;
  - `survey.castBallot` n'écrit **jamais** `survey_defs` ; le compteur de bulletins est la seule trace du nombre avant
    la clôture, propre au poste ;
  - à la clôture : bulletins et compteur supprimés dans la même transaction que l'écriture du résultat (`secure_delete`
    actif, `src/backend/db/sqlite.ts` l. 69-71) ; aussi à `survey.remove` et au rejeu de `survey.recordClosing`.
- Déclare dans `index.ts` : `replication` (tables répliquées, tables propres au poste, méthodes non captées),
  `tableScopes` des tables répliquées (`{ kind: 'project', project: { column: 'project_id' } }`, comme
  `src/backend/modules/checklists/index.ts` l. 41-45), `resolveAccessTarget` (modèle `checklists/access.ts`). Le
  commentaire du module dit pourquoi les réponses anonymes ne quittent pas le poste.

**Historique, journal et clôture : jamais un événement par réponse anonyme.**
- `s.record` (`src/backend/workspace/session.ts` l. 441-462) écrit `actor_id`, `actor_name` et l'heure de chaque
  événement : `survey.castBallot` n'appelle **jamais** `record`. Seuls la création, l'ouverture et la clôture du sondage
  ont un événement (« sondage clos : N réponses »), sans contenu de réponse. **Aucun événement** d'ouverture ou de
  fermeture de l'urne (geste de l'écran seulement).
- `sync_ops` (constat du moment A) : la ligne est écrite pour toute méthode captée, avec `params` (contenu de l'appel),
  `account_id`, `account_name` et l'heure (`src/backend/modules/sync/service.ts` l. 1234-1246), dès que le poste est
  inscrit ou que l'espace d'équipe a un point (l. 1225) ; elle est retirée pour les méthodes du poste (l. 1333-1336).
  Une méthode déclarée dans `uncapturedMethods` n'y entre pas. L'essai le prouve dans un espace d'équipe inscrit (montage
  de `tests/integration/checklists-deux-postes.test.ts`), pas seulement en espace individuel (où rien n'est journalisé).
- **Clôture d'un sondage anonyme (écrire « sur le sondage »).** Le rejeu exécute la méthode avec ses paramètres : un
  autre poste n'a pas les bulletins et recalculerait une synthèse vide. Donc `survey.close`, **hors de toute
  transaction**, lit les bulletins et calcule la synthèse (seuil du sondage et de chaque question ; commentaires
  mélangés avant d'être figés, sans heure ni rang), **puis** appelle `this.s.journalUnder('survey.recordClosing', …)`
  avec la synthèse figée en paramètre, **puis** écrit (résultat sur `survey_defs`, suppression des bulletins et du
  compteur, une transaction). `journalUnder` est refusé après la première transaction de l'opération
  (`src/backend/api/dispatcher.ts` l. 117-123). Points d'appui : `session.ts` l. 269 ; `packs/service.ts` l. 122,
  `core/baselines.ts` l. 157-165 ; méthodes de rejeu : `src/core/contracts/capture.ts` l. 57-73. Sous le seuil, la
  clôture écrit « pas assez de réponses » et aucun chiffre.
- **Poste de l'urne (équipe, plusieurs postes).** `survey_defs` est répliquée, les bulletins sont propres au poste : un
  autre poste pourrait ouvrir une urne ou clore sur zéro bulletin. Règles : `survey.open` d'un sondage anonyme pose le
  poste de l'urne ; `survey.castBallot` et `survey.close` sont refusés ailleurs (« Les bulletins sont tenus sur le poste
  qui a ouvert le sondage. ») ; `survey.get` ne rend un nombre de bulletins que sur ce poste. Cherche d'abord comment un
  module lit l'identifiant du poste sans importer `sync` (déclarations de `ModuleContext`, `src/backend/modules/types.ts`,
  en lecture). **S'il n'y en a pas** : Demande au coordinateur, et en attendant, dans un espace d'équipe, refus de la
  clôture quand le compteur local est à 0. Limite au guide : poste de l'urne perdu avant la clôture = bulletins perdus ;
  restauré depuis une sauvegarde, il perd les bulletins déposés après elle. Un poste **réaligné** garde ses bulletins
  (phrase corrigée à la relance 2 : l'ancienne disait « perdu, restauré ou réaligné » ; l'essai de la relance 1,
  `tests/integration/sondages-deux-postes.test.ts:292`, prouve le contraire pour le réalignement).
- **Synthèse anonyme visible seulement après la clôture**, et pas de réouverture : sinon l'organisateur, présent à
  l'urne, lirait la réponse de la dernière personne par différence entre deux synthèses. Pendant l'ouverture, l'écran
  montre seulement le nombre de bulletins reçus.
- Refus d'accès : `access.denied` écrit un événement avec le compte et l'heure (`src/backend/modules/access/service.ts`
  l. 1150-1163). L'urne lit le droit **avant** de s'ouvrir (`permissionFor`) et vérifie par une lecture que le projet
  est modifiable (`assertWritable` : ni prêté ni clos), pour qu'aucun refus ne soit inscrit pendant l'urne. Essai :
  aucun événement `access.denied` pendant une urne.
- Journal technique : seulement le nom de la méthode et un code (`src/backend/api/dispatcher.ts` l. 51) ; vérifie-le par
  l'essai du repère.
- Récupération : `survey.castBallot` est classée `station(...)` (sorte `no-replicated-effect`) dans
  `recovery-fields.ts`, comme `people.*` (l. 494-501) : rien n'est versé au dossier de récupération.

**Inventaires à tenir.**
- `src/backend/modules/sync/recovery-fields.ts` (partagé, emplacement ci-dessus) : chaque méthode d'écriture classée.
  Proposé : `survey.create` `create('title')`, `survey.update` `none()` ou `update(...)` si l'événement porte ses
  changements par clé, `survey.answer` `none()` (rien du contenu d'une réponse n'est versé), `survey.castBallot`
  `station('…')`, `survey.recordClosing` `none()`, les autres `none()`. **N'emploie jamais `whole`** : `tests/unit/recovery-fields-ecrans.test.ts`
  (l. 129) fige la liste des méthodes `whole`. `survey.responses` (si elle est déclarée en écriture, voir droits) :
  `station('n’écrit rien : …')`, comme `assistantFill.formulaPreview` (l. 304).
- `tests/integration/recovery-fields-inventory.test.ts` : structurel, aucune ligne à ajouter ; il doit passer.
- `tests/integration/f3b-garde-inventaire.test.ts` (partagé, emplacement ci-dessus) : il saute les méthodes du poste et
  `no-replicated-effect` (l. 131-133) ; toute autre écriture va dans `BY_SERVICE.survey` et ton service appelle
  `this.s.projects.assertWritable(project)` (modèle `checklists/service.ts` l. 146), **`castBallot` compris**
  (projet prêté : refusé, essai propre).
- `tests/unit/migrations-frozen.test.ts` : **ne le modifie pas.** Règle de l'empreinte : migration en `CREATE TABLE` et
  `CREATE INDEX` seulement (aucune lecture, aucune boucle) ; elle va alors dans `INTEGRATED` seule (pas dans
  `INTEGRATED_READS` ni `INTEGRATED_SOURCES`). Relève l'empreinte avec
  `MIGRATIONS_FINGERPRINTS_OUT=<fichier du bloc-notes> npx vitest run tests/unit/migrations-frozen.test.ts` et écris en
  **Demande** la ligne exacte (`// SONDAGES (2026-11-…, D-258) : …` puis `'surveys.0001_init': '<sha256>',`) à placer après
  `'people.0002_distinct'` (l. 266). L'essai de complétude (l. 451-465) est **rouge sur ta branche** tant que la
  coordination ne l'a pas inscrite : dis-le au journal. Toute retouche de la migration après l'envoi de l'empreinte :
  nouvelle empreinte, nouvelle Demande.
- `tests/integration/connectors-portees.test.ts` : ne regarde que `connectors` et `providers` (l. 50-79) ; non concerné.
  Lance-le une fois pour le confirmer.
- `tests/unit/presets-sans-assistant.test.ts` : la seconde règle (l. 25-30) compte les lectures accordées aux
  préréglages ; tes lectures du groupe `projects` doivent y rester accordées. Lance-le.
- Catalogue des droits `src/core/access/catalog.ts` (partagé) : groupe **`projects`** (« Projets ») pour toutes les
  méthodes, comme `projects.update` (l. 224) pour les écritures : responsable de projet et administrateur (question Q8
  de l'étude, proposition appliquée). Cibles : `project()` pour `list` et `create`, `moduleEntity()` pour les autres
  (l. 107-109). `survey.recordClosing` reçoit une règle comme `packs.record` et `baselines.apply`.
- Export anonymisé `src/backend/modules/backup/anonymize.ts` (zone SAV) : **aucun passage** (décision CH-130). Le nom
  du répondant nominatif, le classement de chaque colonne de tes tables pour `tests/integration/sav-anon-inventaire.test.ts`
  et le vidage des tables de bulletins dans l'export anonymisé sont les demandes SONDAGES-D1 et SONDAGES-D2, versées par
  la coordination à SAV-ANON-COURRIELS. Tant qu'elles ne sont pas versées, l'export anonymisé laisse les noms des
  répondants nominatifs : écris-le au journal.
- **Essais d'autres chantiers qui figent une liste** et deviendront rouges : lance une fois toute la suite après la
  tranche 2 (un seul vitest), relève les rouges et mets chacun en **Demande** avec la ligne exacte ; l'orchestrateur les
  adapte. À surveiller : `tests/unit/access*.test.ts`, les essais qui énumèrent les tables du fichier du projet
  (`tests/integration/f1a-*.test.ts`, `corr-projetfile-*.test.ts`), les listes d'onglets du projet
  (`tests/unit-web/ux-*`, `tests/e2e/ux-*`).

**Écrans (`src/renderer/features/surveys/`).**
- Module d'interface sur le modèle de `src/renderer/features/risks/index.tsx` : un `projectTabs` « Sondages », clé
  `surveys`, groupe `pilotage` (famille « Pilotage », `src/renderer/features/projects/projectNavAdapter.ts`), toujours
  disponible (aucune dépendance à la méthode du projet).
- `FieldsEditor.tsx` du Studio **n'est pas importable** : un module d'interface n'importe pas un autre
  (`scripts/check-boundaries.mjs` l. 121-126). Écris un éditeur de questions léger qui appelle les fonctions pures de
  `src/core/studio/editing.ts`. `FieldInput.tsx` (`src/renderer/components/`) est réutilisé **sans modification** ; il
  lit `usePeople` (l. 40) même hors du type `person` : vérifie par essai qu'aucun nom n'apparaît dans l'urne.
- Toute lecture facultative passe par `callIfAllowed` ou `permissionFor` (`src/renderer/components/permissions.ts`
  l. 80-94) ; jamais un appel « pour voir », qui inscrirait un refus au Journal en équipe (défaut trouvé à D-257).
- **Urne (façon B), sortie protégée.**
  - Recouvre toute la fenêtre (couche fixe) ; essaie l'API plein écran du navigateur si elle répond, sans en dépendre.
  - À l'ouverture, l'organisateur choisit un **code de l'urne** (gardé en mémoire de l'écran seulement : ni base, ni
    `localStorage`, ni journal). « Fermer l'urne » demande ce code. Échap, retour, raccourcis du produit et navigation
    ne ferment pas l'urne.
  - Après chaque envoi, l'état du formulaire est détruit (nouvelle clé React), le focus revient en haut, un message
    « Réponse enregistrée » s'affiche sans rien recopier. Aucune « Annuler », aucun brouillon gardé. Aucune suggestion
    ni saisie automatique : `autocomplete="off"` sur chaque champ, aucune liste de valeurs déjà saisies.
  - Fermeture de la fenêtre : `src/main/main.ts` (l. 309-317) demande à l'écran, qui consulte les gardes de
    `src/renderer/components/leave-guard.ts` (`registerDirtyGuard`, `confirmLeaveGuards`) ; la confirmation commune ne
    demande pas le code. Enregistre une garde, puis, si la confirmation commune ne suffit pas, écris une **Demande**
    (fichiers COORD) et écris la limite au guide. Ne touche pas `src/main/**`.
- Thème : styles propres dans `src/renderer/features/surveys/surveys.css` (attribué), avec les seuls jetons de
  `src/renderer/styles.css` ; **aucun ajout** à `styles.css` ; libellés en français ; clavier et lecteur d'écran (barres de
  synthèse doublées d'un texte).

**Tranche 4 (nominatif seulement).** Format propre, petit et strict (`src/core/surveys/file.ts`), sans identifiant
interne du projet (même règle que la copie invitée, `src/core/meetings/guest.ts` l. 1-13). La personne répond dans
l'application, dans son propre espace ; rien n'est gardé chez elle hors du fichier qu'elle écrit. L'import lit un chemin
local (jamais capté) et se journalise sous `survey.answer` par `journalUnder` (réponse posée en entier, comme
`imports.apply`). Doublon de nom (`sameName`) : l'écran demande à l'organisateur (remplacer ou garder les deux), jamais en
silence. L'ouverture d'un fichier par double clic demande `src/main` : hors mission (Demande seulement si tu le juges
utile). Dialogues de fichiers : ceux du shell, en lecture seule.

**Pièges.**
- Le partage en équipe est en pause (UC-36, UC-42, `docs/STATUS.md`) : n'offre pas la réponse depuis un autre poste ;
  l'écran dit « depuis un autre poste : par fichier de réponse (sondage nominatif) ».
- En mode anonyme, la réponse écrite par le compte qui répond (façon A) est refusée : seuls l'urne et la recopie de
  bulletins existent, sous le compte de l'organisateur.
- Un vote n'est jamais une décision (UC-33) : aucun bouton qui écrit une décision dans cette mission.
- Sauvegarde et export de l'espace (**mis à jour à la relance 5, D-260 « Garder et prévenir »**) : tant que le sondage est
  ouvert, la **sauvegarde complète** contient les bulletins (sans nom ni date) et les garde après la clôture ; **aucun
  export ne les contient** (`backup.exportData`, avec ou sans `anonymizeOthers`, export de sondage, fichier du projet).
  Limite écrite au guide et à l'écran. L'exclusion de l'export est faite par l'orchestrateur dans `backup/**`.

**Limites à dire (avertissement à l'écran et guide).** L'anonymat ne garantit pas :
- que l'organisateur présent à l'urne ne voie pas qui passe, ni le compteur monter ;
- que l'organisateur n'ajoute pas des bulletins par la recopie ;
- que l'organisateur n'ait pas lu les bulletins papier qu'il recopie ;
- l'anonymat d'une réponse unanime (tout le monde a répondu pareil) ;
- l'anonymat d'un commentaire reconnaissable (nom, style, fait connu) ;
- contre la lecture directe du fichier de la base, ou de deux sauvegardes faites entre deux bulletins, tant que le
  sondage est ouvert ;
- en équipe : poste de l'urne perdu avant la clôture = bulletins perdus ; restauré depuis une sauvegarde, il perd les
  bulletins déposés après elle ; un poste réaligné garde ses bulletins (corrigé à la relance 2, même essai) ;
- en équipe : deux postes ouvrent le même sondage en même temps = un seul poste de l'urne, les bulletins de l'autre ne
  sont pas comptés et il le dit (ajouté à la relance 2 ; à l'écran depuis la relance 1).
- Rien ne vient de la méthodologie Exempleville ; les quatre modèles restent neutres.

**Voisins de cette vague.** SAV-ANON-COURRIELS : tient seule `anonymize.ts` et l'export (CH-130) ; tes besoins y
passent par les demandes SONDAGES-D1 et D2. SCHEMAS : module ou type nouveau probable, mêmes fins de liste dans les deux `registry.ts`,
`contracts/api/index.ts`, le catalogue, `recovery-fields.ts`, `migrations-frozen.test.ts`. EDITEUR : s'il change le
rendu du texte long dans `FieldInput.tsx`, un commentaire de sondage deviendrait du texte riche ; garde du texte simple
et signale-le. GANTT-LIENS et IA-REF : aucun fichier commun attendu hors du catalogue et de `recovery-fields.ts`
(emplacements différents).

## Demandes au coordinateur

1. **SONDAGES-D1** (à SAV-ANON-COURRIELS, versée par la coordination après son intégration) :
   `survey_responses: new Set(['respondent_name'])` dans `PERSON_NAME_TABLE_COLUMNS`, liaison
   `['survey_responses','respondent_account_id','respondent_name']` ; classement de chaque colonne de `survey_defs`,
   `survey_responses` et des tables de bulletins pour `tests/integration/sav-anon-inventaire.test.ts`. Tant qu'elle
   n'est pas versée, l'export anonymisé laisse les noms des répondants nominatifs : écrit au journal.
2. **SONDAGES-D2** (à SAV-ANON-COURRIELS, versée par la coordination) : tables de bulletins vidées dans l'export
   anonymisé (`backup/export.ts` l. 69-71 lit toutes les tables, tables du poste comprises).
   *État à la relance 5* : D-260 va plus loin — les bulletins ne sortent d'**aucun** export, seulement de la sauvegarde
   complète ; fait par l'orchestrateur dans `backup/**` (selon la consigne de la relance 5 ; non vérifiable depuis cette branche).

3. **SONDAGES-D3 — empreinte de la migration** (`tests/unit/migrations-frozen.test.ts`, hors de mes fichiers ; relevée par
   `MIGRATIONS_FINGERPRINTS_OUT`). À placer dans `INTEGRATED`, après `'people.0002_distinct'` :
   `// SONDAGES (2026-11-19, D-258) : sondages d'un projet ; la migration ne lit rien (CREATE TABLE et CREATE INDEX seulement).`
   puis `'surveys.0001_init': 'eef21cac13f95e93d8b9fdb94e00a3d60c8755e6cc9bda70d7fb5a01d2d12e05',`.
   (Empreinte **changée** depuis le premier envoi, `93adc969…` : voir D4.) Tant que ce n'est pas fait, l'essai de complétude de
   ce fichier est **rouge sur cette branche** (1 essai).
4. **SONDAGES-D4 — écart à la fiche, à valider : pas de table `WITHOUT ROWID`.** La fiche prescrivait `WITHOUT ROWID` et
   `crypto.randomUUID()` pour la table des bulletins. **Constat vérifié** (premier passage de la suite complète, puis lecture) :
   `backup.exportData` lit **toutes** les tables par `SELECT * … ORDER BY rowid` (`src/backend/modules/backup/export.ts` l. 96 et
   l. 116, zone SAV, hors de mes fichiers) ; avec une table sans `rowid`, l'export de l'espace échoue en entier (« INTERNAL : no
   such column: rowid », essai E24 de `sync-relance-lk3.test.ts`), ainsi que l'aide d'essai `spaceFingerprint`
   (`tests/integration/f1a-montage.ts` l. 76, 37 fichiers d'essais). **Appliqué** : `survey_ballot_answers.id` est un
   `INTEGER PRIMARY KEY` dont la valeur est un **entier aléatoire** (aléa du système, 48 bits) toujours fourni par le service.
   Dans SQLite cette colonne **est** le numéro de ligne : il n'existe donc aucun numéro caché qui garde l'ordre d'arrivée, et
   toute lecture « par numéro de ligne » rend un ordre sans rapport avec l'arrivée. La propriété demandée (aucun identifiant
   ordonné, aucun rang) est tenue et prouvée par l'essai du schéma. Si la coordination préfère `WITHOUT ROWID`, il faut d'abord
   changer `backup/export.ts` (deux requêtes) et `spaceFingerprint` : hors de ma portée.
5. **SONDAGES-D5 — constat pour la coordination et le module `people`** (aucun fichier touché). La fiche disait : « Une méthode
   déclarée dans `uncapturedMethods` n'entre pas » dans `sync_ops`. **L'essai montre le contraire** : dans un espace d'équipe
   inscrit, une méthode déclarée non captée qui écrit dans une transaction d'opération laisse une ligne `sync_ops` (état
   `local`, motif `declared`) avec ses **paramètres entiers**, le compte, l'heure et un rang (`local_seq`) ;
   `finalState` (`src/core/sync/journal.ts` l. 33-40) ne retire que les motifs `station` et `outside-call`. Pour les bulletins,
   c'est réglé dans mes fichiers (écriture hors de l'opération, voir le journal). Les méthodes `people.*` (RES-PERS) sont dans
   le même cas : les noms saisis entrent dans `sync_ops.params` du poste. À regarder par leur responsable.
6. **SONDAGES-D6 — journal des contrats** (`docs/CONTRACTS.md` § 8), ligne à verser : voir « Ligne du journal des contrats » au
   journal ci-dessous.
7. **SONDAGES-D7 — listes fermées des méthodes de rejeu** (essais d'autres chantiers, rouges sur cette branche : 3 essais).
   - `tests/unit/access.test.ts`, liste des l. 44-52 : ajouter `'survey.recordClosing',` après `'packs.record',`.
   - `tests/unit/collab-doc-contrats.test.ts` : l. 107, `expect(REPLAY_ONLY_METHODS).toHaveLength(2 + RECORD_METHODS.length);`
     devient `…toHaveLength(3 + RECORD_METHODS.length);` précédé de `expect(REPLAY_ONLY_METHODS).toContain('survey.recordClosing'); // SONDAGES : clôture d'un sondage anonyme` ;
     l. 174, la liste attendue devient `['baselines.apply', 'imports.apply', 'survey.recordClosing', ...RECORD_METHODS].sort()`.
8. **SONDAGES-D8 — nombre de tables du fichier du projet** (`tests/integration/cal-pret-fichier.test.ts`, l. 78 et l. 84, 1 essai
   rouge) : deux tables de portée projet s'ajoutent (`survey_defs`, `survey_responses`) ; `53` devient `55` (titre et
   `toHaveLength(55)`), toujours sous le plafond de 64. Les deux tables de bulletins, propres au poste, n'y entrent pas.
9. **SONDAGES-D9 — genre « survey » au Journal** (2 essais rouges : `tests/integration/tl2-historique-api.test.ts` l. 181 et
   `tests/integration/w4-1-journal-genres.test.ts` l. 39). Les événements d'un sondage portent le genre `survey` :
   - `src/core/contracts/api/core.ts`, `HISTORY_KINDS` (l. 66 et suivantes) : ajouter `'survey',` à sa place alphabétique ;
   - `src/backend/modules/backup/audit.ts`, `ENTITY_KIND_LABELS` (l. 94 et suivantes) : ajouter `survey: 'Sondage',`.
   Tant que ce n'est pas fait, le Journal montre ces lignes sous la clé « survey » et le filtre par genre ne les propose pas.
   *État à la relance 5* : le libellé « Sondage » est posé au Journal par l'orchestrateur à l'intégration D-260 (selon la consigne de la relance 5 ; non vérifiable depuis cette branche,
   où les deux essais restent rouges).
10. **SONDAGES-D10 — entrée de menu pour répondre à un questionnaire reçu** (proposition, rien de touché). Aujourd'hui
    « Répondre à un questionnaire reçu » est un bouton de l'onglet « Sondages » d'un projet : la personne qui répond doit avoir
    au moins un projet. Une rubrique de l'espace l'en dispenserait, mais une rubrique nouvelle tombe dans « Autres rubriques »
    du modèle « Personne seule » et casse `tests/unit-web/a1-menu-defaut.test.ts` et `tests/e2e/a1-menu-simple.spec.ts`
    (constat de RES-PERS, demande 5 de sa fiche) : à ranger dans `src/core/ui/templates.ts` par la coordination. L'ouverture
    d'un fichier `.possondage` par double clic demande `src/main` : non faite, limite écrite au guide.
11. **SONDAGES-D11 — précision pour D1 et D2** (SAV-ANON-COURRIELS). Colonnes à classer : `survey_defs` — `created_by`,
    `updated_by` (noms de comptes, déjà dans `PERSON_NAME_COLUMNS`), `title`, `intro`, `info`, `questions`, `layout`, `results`
    (texte libre : les commentaires anonymes figés y sont), `urn_station` (identifiant de poste) ; `survey_responses` —
    `respondent_name` (nom de personne, **non couvert aujourd'hui**), `respondent_account_id` (identifiant de compte),
    `answers` (texte libre), `created_by`, `updated_by` ; `survey_ballot_answers` — `value` (texte libre, bulletins d'un sondage
    ouvert) : table à **vider** dans l'export anonymisé, avec `survey_ballot_counts`. Constat de l'essai du repère : tant que le
    sondage est ouvert, `backup.exportData` contient les bulletins, **avec et sans** `anonymizeOthers` (sans nom ni date).

## Questions au propriétaire

Chaque question a une proposition prudente, **appliquée en attendant** la réponse.

1. **Seuil des petits groupes.** Combien de réponses au minimum avant de montrer la synthèse d'un sondage anonyme ?
   *Appliqué* : 5, par sondage et par question, réglable vers le haut seulement.
2. **Synthèse anonyme après la clôture seulement.** Pour que l'organisateur ne puisse pas déduire une réponse en
   comparant deux synthèses, la synthèse anonyme n'apparaît qu'une fois le sondage clos, et il ne se rouvre pas.
   Cela vous convient-il ? *Appliqué* : oui (une copie du sondage reste possible).
3. **Réponses nominatives dans le fichier du projet.** Quand un projet est donné ou relayé, les réponses nominatives
   partent-elles avec lui ? *Appliqué* : oui, elles font partie du projet ; les réponses anonymes ne partent jamais ;
   la synthèse part toujours.
4. **Conservation.** Les réponses brutes sont-elles gardées tant que le projet existe ? *Appliqué* : réponses
   nominatives gardées, suppression manuelle possible ; bulletins anonymes bruts supprimés à la clôture (seule la
   synthèse reste).
5. **Lecture des réponses nominatives.** Qui lit les réponses nominatives une à une ? *Appliqué* : seulement qui peut
   modifier le projet (responsable de projet, administrateur) ; les autres lecteurs du projet voient la synthèse.
6. **Commentaires libres en anonyme.** Un commentaire peut révéler son auteur. *Appliqué* : permis, avec un
   avertissement à la création et dans l'urne ; montrés seuls, dans un ordre aléatoire ; jamais envoyés à une IA.
7. **Limites de l'anonymat total.** L'anonymat total ne peut pas être garanti contre l'organisateur qui tient l'urne ou
   recopie les bulletins (« Limites à dire ») : ces limites, écrites à l'écran, vous conviennent-elles ? *Appliqué* :
   oui, texte affiché. (Posée par la coordination.)
8. **Poste de l'urne en équipe.** En équipe, les bulletins restent sur le seul poste de l'urne et seul ce poste clôt ?
   *Appliqué* : oui, limite écrite. (Posée par la coordination.)
9. **Commentaires d'un sondage nominatif.** Qui lit le projet lit la synthèse d'un sondage nominatif, donc les textes des
   commentaires, **sans les noms** ; seul qui peut modifier le projet lit les réponses une à une, avec les noms. Cela vous
   convient-il, ou les textes d'un sondage nominatif doivent-ils être réservés à qui peut modifier le projet ? *Appliqué* :
   textes visibles sans nom par qui lit le projet. (Posée par la session SONDAGES.)
10. **Clôture sous le seuil.** Une clôture sous le seuil ne garde aucun résultat (bulletins supprimés, aucune synthèse) et le
    sondage ne se rouvre pas : l'écran le dit avant de clore. Faut-il en plus **refuser** de clore sous le seuil tant que
    l'organisateur ne le confirme pas une seconde fois ? *Appliqué* : une confirmation, avec la phrase « Sous N réponses,
    aucune synthèse ne sera montrée ». (Posée par la session SONDAGES.)

## Journal

- 2026-11-19 — fiche écrite au moment A (D-258).
- 2026-11-19 — fiche corrigée après la relecture indépendante du moment A (B1-B4, I1-I7, M1-M3, M5) et la décision
  CH-130 (aucun passage sur `anonymize.ts`).
- 2026-11-19 (session SONDAGES) — **tranches 1 et 2 poussées** (noyau, module, droits, saisie par le chef de projet). Rien
  n'est intégré : tout est sur `claude/sondages`. Restitution complète en fin de mission, plus bas.
- 2026-11-19 (session SONDAGES) — **tranche 3 poussée** (écrans : onglet « Sondages », quatre modèles, éditeur léger, urne plein
  écran à sortie protégée, synthèse, export CSV et ODS ; section du guide). Trois parcours e2e passent sur le produit construit.
- 2026-11-19 (session SONDAGES) — **tranches 6 puis 4 poussées** ; restitution complète ci-dessous. **Rien n'est intégré** :
  tout est sur `claude/sondages` (commits `6065fde`, `c20e2a4`, `0ead9d7`, `3bbb385`, `19b8363`, puis le commit de cette
  restitution), à intégrer et à vérifier sur le produit assemblé par l'orchestrateur.

  **UC couverts.** UC-22 **en partie** : le modèle « retour d'expérience » existe pour un bilan ; aucun lien avec les contrôles
  de clôture. **Aucun UC n'est clos** par ce chantier.

  **Tranches livrées, dans l'ordre de la fiche**
  1. *Tranches 1 et 2* — noyau pur (`src/core/surveys`) : questionnaire validé par un schéma strict (sept types, échelle de
     note, clés d'option générées), réponse contrôlée par les aides existantes, synthèse et seuil d'anonymat, quatre modèles
     neutres ; module `surveys` (migration unique `surveys.0001_init`, méthodes `survey.*`, droits du groupe « Projets ») ;
     saisie par le chef de projet (réponse nominative posée en entier, bulletin anonyme recopié sans aucun champ de nom).
  2. *Tranche 3* — onglet « Sondages » du projet (famille Pilotage) : liste, « Nouveau sondage » (quatre modèles), éditeur de
     questions léger, ouverture, clôture, urne plein écran à sortie protégée, synthèse (tableau et barres doublées d'un
     texte), export CSV et ODS, section du guide.
  3. *Tranche 6* — anonymat prouvé par l'essai du repère, le schéma des bulletins, « rien par bulletin, tout à la clôture », et
     les essais deux postes.
  4. *Tranche 4* — réponse par fichier, sondages nominatifs seulement ; refusée pour un sondage anonyme (noyau, service, écran).

  **Décisions confirmées appliquées** : « Construire nous-mêmes » (aucune dépendance nouvelle) ; « Non, anonymat total »
  (aucune réponse par fichier en anonyme ; l'organisateur ne peut pas savoir qui a répondu) ; réponses du 2026-11-19 (aucun
  nom, aucune heure, aucun ordre, aucun identifiant ordonné ; rien dans le journal, la réplication, la récupération, le
  fichier du projet ni l'export de sondage ; bulletins sur le seul poste de l'urne, supprimés à la clôture ; limites dites à
  l'écran).

  **Résultats vérifiés (par essai, sur cette branche)**
  - *Bulletin anonyme* : une ligne par réponse à une question ; colonnes (identifiant, sondage, question, valeur) et rien
    d'autre ; identifiant **entier aléatoire** qui est le numéro de ligne lui-même ; lus « par numéro de ligne », douze
    commentaires ne sortent pas dans l'ordre d'arrivée ; les lignes d'un même bulletin ne sont pas voisines.
  - *Journal de la synchronisation* — **constat qui contredit la fiche** : dans un espace d'équipe inscrit, une méthode
    seulement déclarée « non captée » laisse une ligne `sync_ops` avec ses paramètres entiers, le compte, l'heure et un rang
    (prouvé en retirant ma protection : les dix bulletins y apparaissent, texte compris). `survey.castBallot` écrit donc
    **hors de l'opération** (`session.outsideOperation`) : dix bulletins ne changent **aucune** table de l'espace hors des deux
    tables de bulletins (comparaison de toutes les tables, avant et après). Demande D5 pour le module `people`.
  - *Essai du repère* (deux postes et un point réels). Avant la clôture : le repère n'est que dans `survey_ballot_answers` du
    poste de l'urne ; introuvable dans `events`, `sync_ops`, `sync_recovery_items`, au point, sur l'autre poste, et dans tous
    les fichiers du montage hors du fichier de la base de ce poste (réglages, journal technique, archives). Après la clôture
    au-dessus du seuil : seulement dans `survey_defs.results` et dans l'opération `survey.recordClosing` (une seule écriture
    répliquée, un seul événement « Sondage clos : 12 réponses », sans contenu) ; liste mélangée, sans heure ni rang ; lignes du
    sondage identiques sur les trois postes. Après la clôture sous le seuil (sondage, ou question) : introuvable partout,
    **fichier de la base compris** (effacement sécurisé actif) et export de l'espace compris.
  - *Fichier du projet* (espace individuel ; il est refusé en espace d'équipe) : le sondage voyage, jamais les bulletins ;
    après la clôture au-dessus du seuil, le résultat figé voyage avec lui. Projet donné avec un sondage anonyme ouvert : les
    bulletins restent chez celui qui a donné.
  - *Poste de l'urne* : `survey_defs.urn_station` porte l'identifiant du poste (jamais d'une personne) ; sur un autre poste,
    bulletin, vérification et clôture sont refusés (« Les bulletins sont tenus sur le poste qui a ouvert le sondage. ») et
    `survey.get` ne rend aucun nombre de bulletins ; le rejeu de l'ouverture ne crée aucun compteur ailleurs ; la clôture reçue
    est appliquée telle quelle (rien n'est recalculé) ; une clôture reçue en second ne remplace ni ne vide la synthèse.
    *Corrigé à la relance 1* : deux postes qui ouvrent le même brouillon n'étaient pas couverts (voir « Relance 1 », point 4).
    *Comment le module lit le poste* : `sync.node`, appelée **hors de l'opération** (un appel imbriqué à une méthode du poste
    rendrait l'opération entière non répliquée) ; aucun import de `sync`, aucune Demande nécessaire. Le compteur local fait foi
    si l'identifiant du poste a changé depuis l'ouverture. *Remplacé à la relance 1* : le sondage désigne le poste de l'urne ;
    le compteur local ne fait plus foi que si aucun poste n'est désigné ou si ce poste ne lit pas son identifiant.
  - *Urne* (e2e sur le produit construit) : couche plein écran, application inerte derrière ; après l'envoi le texte saisi
    n'est plus nulle part dans le DOM ; Échap, raccourcis, navigation et fermeture de la fenêtre ne la ferment pas (aucune
    touche ne parvient au produit ; la fermeture de la fenêtre est refusée par la garde commune de `leave-guard.ts`, **sans
    toucher `src/main`** : aucune Demande) ; seul le code la ferme ; `autocomplete="off"` sur chaque champ ; aucun nom de la
    liste des personnes ; aucun événement, aucun `access.denied` pendant l'urne.
  - *Droits* (espace d'équipe) : lecteur et contributeur lisent liste, sondage et synthèse, et sont refusés sur les douze
    écritures et sur les réponses nominatives une à une ; un compte sans accès au projet est refusé partout ; le partage
    « Modification » fait tout.
  - *Export* : écrivains communs (`toCsv`, `odsTablePackage`) et `export-target.ts` ; nominatif : réponses (une ligne par
    réponse ; *corrigé à la relance 1* : les pseudonymes « Personne N » ne sont offerts que par l'API — paramètre `pseudonyms`
    de `survey.exportResponses` —, **l'écran n'offre pas ce choix**) ou synthèse ; anonyme : synthèse et commentaires seuls, mélangés à chaque
    export, refusé avant la clôture et sous le seuil ; jamais dans le dossier de l'espace.
  - *Réponse par fichier* : le fichier de questionnaire ne porte ni identifiant du sondage ni du projet ; la personne répond
    dans un autre espace, où rien n'est écrit (toutes les tables identiques avant et après) ; second import du même fichier
    refusé ; doublon de nom demandé à l'organisateur ; l'import se journalise sous `survey.answer` (aucun chemin du poste dans
    l'opération) et les autres postes reçoivent la réponse sans relire de fichier.

  **Repris de l'existant (CH-12)** : `FieldDef` (une question est un champ, plus l'affichage `scale`) ; `initialFieldValues`,
  `missingRequired`, `isEmpty`, `displayValue` ; `layoutSections` ; `newField` et `move` du Studio ; `sameName` (doublon d'un
  répondant) ; `findForbiddenKey`, `isCleanText`, `displayText` ; `toCsv`, `odsTablePackage`, `export-target.ts`, `ZipWriter`,
  `readBoundedFile` ; `renderCommunication` (formats de l'invitation) et `communications.copy` ; `FieldInput` sans
  modification ; `registerClosePresenter` et `setLeaveGuard`. **Ajouts propres au sondage**, parce que les aides ne les
  portent pas : la longueur d'un texte (`max` de la question) et la note entière d'une échelle ; un « oui ou non » à trois
  états (une case à cocher ne sait pas dire « pas de réponse »).

  **Écarts à la fiche, à valider**
  - *Pas de table `WITHOUT ROWID`* (demande D4) : `backup.exportData` (zone SAV) lit toutes les tables par `ORDER BY rowid` ;
    une table sans `rowid` cassait l'export de l'espace. Identifiant entier aléatoire à la place : même propriété, prouvée.
  - *Commits* : le commit de la tranche 6 porte aussi le côté serveur de la tranche 4 (le service en dépend pour compiler) ;
    les essais et les écrans de la tranche 4 sont dans son propre commit. Un commit intermédiaire (`c20e2a4`) corrige la table
    des bulletins et ajoute l'export côté serveur, entre les tranches 1-2 et 3.
  - *Essais rouges d'abord* : fait pour le noyau (sortie gardée : « 2 failed — Cannot find module '../../src/core/surveys' »,
    puis 2 échoués sur 32, puis verts). Les essais d'intégration, d'écran et e2e ont été écrits avec ou après le code : leur
    valeur est prouvée par les mutations.

  **Liste finale des méthodes** (contrat `src/core/contracts/api/surveys.ts`). Lectures : `survey.list`, `survey.get`,
  `survey.results`, `survey.exportResults`, `survey.readForm`, `survey.writeResponseFile` (ces deux dernières n'accèdent à
  aucune donnée de l'espace). Écritures : `survey.create`, `survey.update`, `survey.copy`, `survey.open`, `survey.close`,
  `survey.remove`, `survey.answer`, `survey.removeResponse`, `survey.castBallot`, `survey.importResponse`. Classées
  « écriture » pour suivre le droit de modifier le projet, sans rien écrire dans l'espace : `survey.responses`,
  `survey.exportResponses`, `survey.exportForm`, `survey.checkUrn`. Rejeu seul : `survey.recordClosing`.

  **Ligne du journal des contrats** (demande D6, à verser au § 8 de `docs/CONTRACTS.md`) :
  `| 2026-11-19 | src/core/contracts/api/surveys.ts (neuf : survey.list, survey.get, survey.results, survey.responses, survey.create { projectId, mode, threshold?, questionnaire }, survey.update, survey.copy, survey.open { id, rev, station? }, survey.close, survey.remove, survey.answer { surveyId, respondentName, respondentAccountId?, answers, onDuplicate?, nonce? }, survey.removeResponse, survey.castBallot { id, answers }, survey.checkUrn, survey.exportResults, survey.exportResponses, survey.exportForm, survey.readForm, survey.writeResponseFile, survey.importResponse, survey.recordClosing ; Survey, SurveyListEntry, SurveyResponse) ; src/core/contracts/api/index.ts (assemblage) ; src/core/contracts/capture.ts (REPLAY_ONLY_METHODS : survey.recordClosing) (chantier SONDAGES ; UC-22 en partie ; D-258) | **Sondages d'un projet.** Brouillon → ouvert → clos ; ouvert, le questionnaire, le mode et le seuil sont figés ; un sondage anonyme clos ne se rouvre pas. Réponse nominative posée en entier (même nom : onDuplicate exigé, jamais en silence). **Sondage anonyme** : survey.castBallot n'écrit que deux tables propres au poste de l'urne (une ligne par réponse à une question, identifiant entier aléatoire, ni nom, ni heure, ni identifiant de bulletin), hors de l'opération : ni capture, ni journal, ni événement ; la synthèse est calculée une fois à la clôture sur le poste de l'urne, journalisée sous survey.recordClosing (rejeu seul) et les bulletins sont supprimés dans la même transaction ; sous max(5, seuil), par sondage et par question, aucune synthèse ni chiffre ; bulletin et clôture refusés hors du poste de l'urne. survey.responses, survey.exportResponses, survey.exportForm et survey.checkUrn sont « écriture » au catalogue sans rien écrire. Réponse par fichier (exportForm, readForm, writeResponseFile, importResponse) : sondages nominatifs seulement ; importResponse se journalise sous survey.answer. Un vote n'est jamais une décision. |`

  **Fichiers attribués, créés** : `src/core/surveys/{index,model,results,templates,export,file}.ts` ;
  `src/core/contracts/api/surveys.ts` ; `src/backend/modules/surveys/{index,migrations,access,service,export,files}.ts` ;
  `src/renderer/features/surveys/{index.tsx,SurveysTab.tsx,QuestionsEditor.tsx,AnswerForm.tsx,SummaryView.tsx,Urn.tsx,FileResponses.tsx,AnonymityNotice.tsx,messages.ts,surveys.css}` ;
  `tests/unit/sondages-{modele,synthese,fichier,style}.test.ts` ; `tests/unit-web/sondages-ecrans.test.ts` ;
  `tests/integration/sondages-{module,droits,export,anonymat,deux-postes,fichier}.test.ts` ;
  `tests/e2e/sondages-{creer,urne,synthese,fichier}.spec.ts` ; `tests/fixtures/sondages/{monde,fichiers,e2e}.ts` ; cette fiche.

  **Fichiers partagés — mes ajouts, annoncés** (lignes nouvelles seulement, sauf mention)
  - `src/backend/modules/registry.ts` : une ligne d'import après `peopleModule`, `surveysModule,` après `peopleModule,`.
  - `src/renderer/features/registry.ts` : une ligne d'import après `peopleFeature`, `surveysFeature,` après `peopleFeature,`.
  - `src/core/contracts/api/index.ts` : un import ; `survey: surveyParams,` avec son commentaire après `assistantFill` ;
    **trois lignes existantes prolongées**, comme la fiche le permet : `& SurveysApi` au bout de `ApiSpec`, `surveyParams` au
    bout de la ligne d'export des paramètres, `SurveysApi` au bout de la ligne d'export des types.
  - `src/core/access/catalog.ts` : un bloc « Chantier SONDAGES (D-258) » de vingt et une entrées, juste après
    `'checklist.counts'` ; groupe « Projets » seulement ; aucun groupe nouveau ; aucune méthode « toujours permise » (la liste
    fermée de `tests/unit/access.test.ts` n'est pas touchée).
  - `src/backend/modules/sync/recovery-fields.ts` : un bloc de quinze entrées juste après `'checklist.markConverted'` ;
    `survey.answer` et `survey.importResponse` en `none` (rien du contenu d'une réponse n'est versé) ; `survey.castBallot` en
    `station` ; aucune entrée `whole`.
  - `tests/integration/f3b-garde-inventaire.test.ts` : un bloc « SONDAGES (ajout seul) » après celui de CONN-M365
    (`MODULE_DIR.survey`, `BY_SERVICE.survey` de dix méthodes).
  - `docs/guide/09-reunions-enregistrements.md` : section « Sondages et questionnaires » à la fin du chapitre ; aucune phrase
    existante modifiée. Les textes cités entre « » y sont des textes exacts de l'écran (essai `c2-procedure`).
  - Passage borné `src/core/contracts/capture.ts` : `'survey.recordClosing',` et sa ligne de commentaire à la fin de
    `REPLAY_ONLY_METHODS`. **Non employés** : `projectfile/select.ts` (les tables de bulletins sont propres au poste, le
    classement les exclut déjà) ; `components/icons.tsx` ; `anonymize.ts` (décision CH-130).

  **Vérifications exécutées (2026-11-19, conteneur Linux, `npm ci` d'abord) et résultats recopiés des sorties**
  - `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES`, avant le premier changement et à la fin :
    0 bloquant nouveau, 0 connu, 0 « à examiner », verdict « aucun chevauchement trouvé ».
  - `npm run typecheck` : passe (0 erreur). `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - Essais du chantier, `npx vitest run tests/unit/sondages-*.test.ts tests/unit-web/sondages-*.test.ts tests/integration/sondages-*.test.ts` :
    **11 fichiers réussis ; 115 essais réussis, 0 échoué, 0 ignoré** — modèle 20, synthèse 12, fichier 21, style 2, écrans 13,
    module 14, droits 5, export 7, anonymat 11, deux postes 5, fichier (intégration) 5.
  - e2e, après `node scripts/build.mjs` (« Build terminé »), par
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-creer.spec.ts tests/e2e/sondages-urne.spec.ts tests/e2e/sondages-synthese.spec.ts tests/e2e/sondages-fichier.spec.ts --trace off` :
    **4 réussis, 0 échoué** (14,1 s). Le parcours du fichier lance deux applications (deux postes).
  - Mutations, une à la fois, fichier restauré après chacune : **42 tuées, 1 survivante**. Tranches 1-2 : 11 sur 11 (seuil
    plancher, seuil par question, réouverture d'un sondage anonyme, synthèse avant la clôture, bulletin sans garde du projet,
    remplacement qui fusionne, bulletins gardés à la clôture, sondage ouvert modifiable, réponses nominatives en lecture,
    doublon en silence, bulletin écrit dans l'opération). Tranche 3 : 11 sur 11, dont 5 de bout en bout (formulaire de l'urne
    non détruit, urne fermée sans le bon code, touches non arrêtées, fermeture de la fenêtre non retenue, synthèse anonyme
    montrée avant la clôture). Tranche 6 : 12 sur 12 (dont identifiant laissé à SQLite, clôture ou bulletin hors du poste de
    l'urne, compteur créé au rejeu, clôture reçue qui remplace, écriture sans instant unique, mélange retiré). Tranche 4 :
    8 sur 9. **Survivante** : la page de réponse par fichier sans le contrôle du nom à l'écran — le serveur refuse le même cas
    (nom vide), le contrôle de l'écran est un confort redondant.
  - Suite complète `npx vitest run`, **trois passages**. Premier (après les tranches 1-2, table sans `rowid`) : arrêté avant
    la fin après le constat sur `backup.exportData` (demande D4). Deuxième (après la tranche 3, pendant l'écriture de la
    tranche 4) : 1 661 fichiers — 1 641 réussis, 15 en échec, 5 ignorés ; 18 572 essais réussis, 31 échoués, 202 ignorés.
    **Troisième, sur l'état poussé `19b8363`** (30 min) : **1 664 fichiers — 1 647 réussis, 12 en échec, 5 ignorés ;
    18 609 essais réussis, 26 échoués, 202 ignorés, 2 échecs attendus.** Les 26 :
    - 19 dans six fichiers du conteneur (moteur ONE et lecteur ODB absents) : `one-wasm-component` (10), `one-wasm-parity` (2),
      `documents-one` (4), `formats-pieces` (unitaire 1, intégration 1), `formats-matrix` (1). **Vérifié dans cette session**
      sur une copie intacte du commit de départ `fe77771` : les mêmes 19 échecs, aux mêmes lignes ;
    - 7 dus au chantier, chacun en Demande avec sa ligne exacte : `migrations-frozen` (1, D3) ; `access.test.ts` (1) et
      `collab-doc-contrats` (2) pour les listes fermées des méthodes de rejeu (D7) ; `cal-pret-fichier` (1, 53 tables devenues
      55, D8) ; `tl2-historique-api` (1) et `w4-1-journal-genres` (1) pour le genre « survey » (D9).
    Aucun autre échec. `tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts`,
    `tests/integration/recovery-fields-inventory.test.ts`, `tests/unit/recovery-fields-ecrans.test.ts` et
    `tests/integration/f3b-garde-inventaire.test.ts` passent.
  - Après ce troisième passage, **une retouche** de `src/backend/modules/surveys/service.ts` (règle « les bulletins sont-ils
    tenus ici », pour qu'un poste dont l'identifiant a changé puisse encore clore) et un essai de plus. Relancés ensuite : les
    115 essais du chantier, le typage, les frontières, la construction, les 4 e2e, deux mutations de cette règle (tuées), le
    contrôle des chevauchements. **La suite complète n'a pas été relancée une quatrième fois** après cette retouche d'un seul
    fichier du module.

  **Limites**
  - Vérifié sous Linux seulement ; rien sous Windows. Aucun parcours e2e **en équipe** : le poste de l'urne, le refus ailleurs
    et la phrase « tenus sur le poste qui l'a ouvert » sont prouvés en intégration (deux postes et un point réels), pas en
    les cliquant sur le produit construit.
  - L'API plein écran du navigateur est essayée sans en dépendre ; l'essai ne prouve que la couche qui recouvre la fenêtre.
    Arrêter l'application depuis le système (gestionnaire des tâches) reste possible : les bulletins déposés sont gardés.
    Le code de l'urne perdu : l'urne ne se ferme qu'ainsi.
  - Projet prêté : l'accord donné pour écrire vaut deux minutes ; il peut expirer pendant une urne, le bulletin suivant est
    alors refusé avec la phrase du prêt. Non traité à l'écran.
  - Tant qu'un sondage anonyme est ouvert, une sauvegarde complète et `backup.exportData` (avec ou sans `anonymizeOthers`)
    contiennent les bulletins, sans nom ni date : **vérifié par l'essai**, dit au guide et à l'écran, demandes D2 et D11.
    *(Relance 5 : dépassé par D-260 — les bulletins ne sortent que dans la sauvegarde complète, jamais dans un export ;
    voir « Pièges » et D2.)*
    L'export anonymisé laisse les noms des répondants **nominatifs** tant que D1 n'est pas versée : lu dans le code
    (`respondent_name` n'est pas dans `PERSON_NAME_COLUMNS`), **non vérifié par un essai** de ce chantier.
  - Sondage nominatif : le journal de la synchronisation garde les paramètres de `survey.answer` (nom et réponses), comme
    pour toute écriture nominative ; les événements, eux, ne portent ni nom ni contenu (vérifié).
  - Un bulletin sans aucune réponse (questionnaire sans question obligatoire) est compté. Les réponses d'un sondage sont
    bornées à 2 000 (réponses ou bulletins).
  - Fichier de réponse : refusé au second import tant que sa réponse est dans le sondage ; une réponse retirée ou remplacée
    rend le fichier importable de nouveau (une seule colonne dans la migration unique). Pas d'ouverture par double clic ;
    « Répondre à un questionnaire reçu » demande au moins un projet (demande D10).
  - Le Journal montre les lignes d'un sondage sous la clé « survey » tant que D9 n'est pas versée. *(Relance 5 : libellé
    « Sondage » posé par l'orchestrateur à D-260 ; voir D9.)*
  - Poste de l'urne perdu avant la clôture : bulletins perdus ; le sondage reste ouvert sur les autres postes et ne peut
    qu'être retiré ou copié. *Corrigé à la relance 1* : j'avais écrit « perdu, restauré ou réaligné » ; **un poste réaligné
    garde ses bulletins** (vérifié par essai) ; un poste restauré depuis une sauvegarde ne perd que les bulletins déposés après
    elle (déduction, non essayée). Retirer un sondage anonyme ouvert depuis un autre poste supprime, au rejeu, les
    bulletins du poste de l'urne.
  - Hors mission, non faits : tranche 5 (réunions, compte rendu), tranche 7 (réponse d'un compte depuis un autre poste),
    écran public, graphiques, courriel.

  **Demandes** : D1 à D11 ci-dessus (D1, D2, D11 à SAV-ANON-COURRIELS ; D3, D7, D8, D9 : lignes exactes d'essais et de listes
  d'autres responsables ; D4 : écart à valider ; D5 : constat pour `people` ; D6 : journal des contrats ; D10 : proposition).

  **Décisions ouvertes** : les questions 1 à 10 au propriétaire (les choix prudents sont appliqués en attendant).

- 2026-11-19 (session SONDAGES, **relance 1**) — corrections après la relecture adverse indépendante (« à corriger »). Poussé sur
  `claude/sondages` (commit `d0cccd5`, puis le commit de ce journal). **Rien n'est intégré** ; à vérifier sur le produit
  assemblé par l'orchestrateur. UC : inchangé (UC-22 en partie ; aucun UC clos).

  **Point 1 — doublon de nom créé en silence : corrigé.**
  - *Constat reproduit* sur les anciens écrans (e2e, sortie gardée) : Échap sur la fenêtre « Une réponse existe déjà sous ce
    nom » enregistrait une seconde réponse (« Expected length: 1 — Received length: 2 »).
  - *Fait* : choix explicite à trois gestes — « Remplacer la réponse », « Garder les deux », « Annuler l’envoi » (bouton sûr,
    qui reçoit le focus) ; Échap, la croix et le fond annulent l'envoi : aucun second appel, la saisie reste à l'écran, l'écran
    dit « Envoi annulé : rien n’a été enregistré. ». `src/renderer/features/surveys/duplicate.tsx:14` (fenêtre), `:56`
    (`sendWithDuplicateChoice`) ; appelé par `SurveysTab.tsx:209` (saisie) et `FileResponses.tsx:64` (import d'un fichier). La
    confirmation commune à deux boutons (`askConfirm`, zone d'un autre) n'est pas modifiée : elle ne sert plus pour un doublon.
  - *Essais* : `tests/e2e/sondages-relance1.spec.ts` (Échap, la croix, « Annuler l’envoi » : une seule réponse reste ; puis
    « Garder les deux » : deux ; puis « Remplacer la réponse » : une, la nouvelle) ; `tests/unit-web/sondages-ecrans.test.ts`
    (aucun second envoi quand la fenêtre se ferme sans choix ; gardes de source sur les deux écrans).

  **Point 2 — urne dépendante des rechargements : corrigé, plus strict que demandé.**
  - *Constat reproduit* sur les anciens écrans (e2e, sortie gardée) : sondage retiré pendant l'urne → l'urne disparaissait
    (« expect(locator).toBeVisible() failed — element(s) not found »).
  - *Fait* : l'urne n'est plus rendue dans l'arbre de l'onglet. `openUrn` (`Urn.tsx:89`) la monte dans **sa propre racine
    React**, hors de l'application, sur une **copie figée** du sondage (`structuredClone`, `Urn.tsx:92`) ; elle ne lit aucun
    `useQuery` et n'en dépend d'aucun, ni dans l'onglet ni au-dessus de lui (un retour anticipé de l'onglet, de la page du projet
    ou une erreur de lecture ne peut pas la démonter). *Écart assumé à la consigne* (« à la racine de l'onglet ») : une racine à
    part est plus sûre, l'onglet lui-même a un retour anticipé pendant son chargement. Appel : `SurveysTab.tsx:423`. La sortie par
    le code reste la seule sortie ; un envoi fait après le retrait est refusé par une phrase **dans** l'urne.
  - *Essai* : `tests/e2e/sondages-relance1.spec.ts` — le sondage est retiré par l'API pendant l'urne (ce que ferait le rejeu d'un
    retrait venu d'un autre poste) : la liste derrière se vide, l'urne reste, l'application reste inerte, Échap ne sort pas,
    l'envoi dit « Sondage introuvable… », seul le code ferme. *Non essayé* : un droit retiré depuis un autre poste (même
    mécanisme : l'urne ne lit plus rien ; pas de parcours e2e en équipe).

  **Point 3 — code de l'urne : fait.**
  - Délai croissant après chaque code faux : 1 s, 2 s, 4 s, 8 s, 16 s, puis 30 s au plus ; pendant ce délai le champ et le bouton
    sont inactifs et aucun code n'est accepté, même le bon ; le nombre d'échecs ne retombe jamais tant que l'urne est ouverte.
    `src/renderer/features/surveys/urn-lock.ts` (fonction pure) ; `Urn.tsx:211` et `:216`.
  - Copier, couper, coller, glisser-déposer et menu contextuel refusés dans l'urne (`Urn.tsx:35`, écouteurs en capture sur la
    fenêtre) ; Ctrl + C, X, V ne passent plus (seuls Ctrl + A, Z, Y restent).
  - Guide : « Réponse abandonnée » — une réponse commencée puis laissée reste affichée jusqu'au répondant suivant
    (`docs/guide/09-reunions-enregistrements.md:461`) ; le délai et le presse-papiers y sont dits aussi (`:455`).
  - *Essais* : unitaire (suite des délais, plafond) ; e2e (le presse-papiers du système reste intact après Ctrl + C et Ctrl + X,
    Ctrl + V ne colle rien, les six événements sont refusés ; premier délai ≥ 0,9 s, second ≥ 1,9 s, champ inactif pendant).

  **Point 4 — deux ouvertures concurrentes du même brouillon anonyme : rendu sûr.**
  - *Constat reproduit* (essai à deux postes et un point réels, sortie rouge gardée : 4 échoués sur 8). Les deux postes se
    croyaient chacun poste de l'urne et **ne convergeaient jamais** : l'ouverture du second était refusée par le point, celle
    du premier échouait au rejeu sur le second (« Ce sondage est déjà ouvert. »), chaque poste gardait sa propre ligne. La
    clôture faite par l'un était ensuite acceptée par le point et supprimait au rejeu, sans rien dire, les bulletins de l'autre.
  - *Règle retenue, la plus simple que j'ai su justifier* : **le sondage désigne le poste de l'urne** (`urn_station`), et le
    point arbitre — la première ouverture qui lui arrive gagne. Un compteur local ne suffit plus à se dire poste de l'urne
    quand le sondage désigne un poste et que ce poste connaît son identifiant (`service.ts:148`). Justification : la ligne du
    sondage est la seule chose que tous les postes partagent ; toute règle fondée sur le compteur local laisse deux postes se
    croire chacun l'urne. Les bulletins du poste non retenu ne peuvent pas être comptés (ils ne quittent jamais le poste, et
    la synthèse est calculée une fois, ailleurs) : la règle garantit donc qu'ils ne sont **jamais supprimés sans que ce soit
    dit**, et que les bulletins du poste de l'urne ne sont jamais supprimés par un autre poste.
  - *Fait*, dans `src/backend/modules/surveys/service.ts` :
    - `:361` — l'ouverture reçue d'un autre poste s'applique sur le poste qui avait ouvert le même brouillon (il en tient le
      compteur) : les postes convergent dès la synchronisation ; au point et partout ailleurs, une seconde ouverture reste
      refusée (mutation « dernier arrivé gagne » tuée) ;
    - `:148` et `:591` — le poste non retenu ne reçoit plus de bulletin, ne vérifie plus l'urne, ne clôt plus (`:400`) ;
    - `:158` — `Survey.uncounted` (contrat, `surveys.ts:72`) dit le nombre de bulletins que ce poste tient sans pouvoir les
      compter ; l'écran l'affiche en avertissement dans les trois états (`SurveysTab.tsx:436`) ;
    - `:408` et `:448` — la clôture porte le poste qui a clos ; une clôture venue d'un poste que le sondage ne désigne pas est
      refusée au rejeu, donc au point, donc pour toute l'équipe : rien n'est supprimé sur le poste de l'urne ;
    - `:456` et `:470` — à la clôture reçue du poste de l'urne, les bulletins bruts du poste non retenu partent (rien de brut
      ne survit à un sondage clos), leur **nombre reste** dans le compteur de ce poste et reste affiché sur le sondage clos ;
    - `:372` — rouvrir un brouillon dont ce poste tient encore des bulletins (ouverture non retenue) est refusé tant que
      l'appel ne dit pas `discardBallots` ; l'écran le dit avant, dans la confirmation d'ouverture.
    - Retrait d'un sondage anonyme ouvert : la confirmation dit désormais que les bulletins déjà déposés seront supprimés sans
      être comptés (`SurveysTab.tsx:410`).
  - *Contrat touché* (`src/core/contracts/api/surveys.ts`, à moi) : `Survey.uncounted` (`:72`) ; `survey.open { …,
    discardBallots? }` (`:111`) ; `survey.recordClosing { …, station? }` (`:141`). **La ligne du journal des contrats (D6) est à
    compléter par l'orchestrateur** avec ces trois ajouts. **Migration non touchée** : l'empreinte de D3 ne change pas ; le
    compteur existant sert de témoin, sans colonne nouvelle.
  - *Essais* (`tests/integration/sondages-deux-postes.test.ts`, deux postes et un point réels) : `:237` le point arbitre, le
    poste non retenu le sait à sa synchronisation, 14 lignes de bulletins intactes, puis clôture du poste de l'urne — synthèse
    sur ses six bulletins seulement, sur l'autre poste 0 bulletin brut et compteur à 7, `uncounted: 7` ; `:270` clôture faite
    hors ligne par le poste non retenu : refusée par le point (2 opérations refusées), poste de l'urne et point intacts ; `:86`
    poste non désigné ; `:114` nouvelle ouverture.
  - **Ce que la règle défait, à valider** : la retouche du commit `e0f01c3` (« le compteur local fait foi si l'identifiant du
    poste a changé ») ne vaut plus que si le sondage ne désigne aucun poste (ouvert hors équipe) ou si ce poste ne peut pas lire
    son identifiant. Un poste **réinscrit au point sous un autre identifiant** pendant qu'un sondage anonyme est ouvert ne peut
    donc plus clore ; son écran dit combien de bulletins il tient ; issue : copier le sondage et recommencer. Sans mémoire
    locale de l'identifiant annoncé à l'ouverture (il faudrait une colonne, donc toucher la migration), ce cas ne se distingue
    pas d'une ouverture non retenue : j'ai pris le plus strict.
  - **Limites du point 4** (*(a) et (d) corrigées à la relance 2, voir plus bas*) : (a) un poste non retenu qui **clôt chez lui avant de s'être synchronisé** garde sa propre
    synthèse (calculée sur ses seuls bulletins, qu'il a supprimés par son propre geste) ; le point refuse sa clôture et la
    synchronisation le signale, mais ce poste reste différent de l'équipe — je n'ai pas vérifié ce que le produit propose
    ensuite (réalignement) ; (b) l'avertissement « bulletins non comptés » est prouvé côté serveur (`uncounted`) et par des
    gardes de source, **pas cliqué** sur le produit construit (aucun parcours e2e en équipe) ; (c) le retrait d'un sondage
    anonyme ouvert depuis un autre poste supprime toujours, au rejeu, les bulletins du poste de l'urne : c'est dit à celui qui
    retire, pas au poste de l'urne ; (d) **constat non traité** : deux ouvertures concurrentes d'un sondage **nominatif**
    échouent de la même façon au rejeu (« déjà ouvert ») ; je n'ai pas essayé ce cas (clé du formulaire des fichiers de
    réponse peut-être différente d'un poste à l'autre).

  **Point 5 — trois affirmations du journal plus fortes que le code : corrigées en place (marquées « corrigé à la relance 1 »).**
  - « pseudonymes au choix » : seule l'API l'offre (`pseudonyms` de `survey.exportResponses`) ; l'écran n'envoie jamais ce
    paramètre et n'offre aucun choix.
  - « poste réaligné = bulletins perdus » : **faux, vérifié par essai** (`tests/integration/sondages-deux-postes.test.ts:292`,
    réalignement réel du poste de l'urne) : `sync/realign.ts` (l. 1092-1114) reporte les tables propres au poste sans colonne
    `project_id` ; bulletins et compteur sont gardés à l'identique et le poste clôt sur tous ses bulletins. Corrigé au journal,
    à l'écran (`messages.ts`, limites de l'anonymat : huit lignes au lieu de sept) et au guide (`:489`). Les « Précisions du
    moment A » (l. 311 et 415 de cette fiche) disent encore « réaligné » : texte de la coordination, laissé tel quel.
    *Corrigé à la relance 2*, à la demande de la coordination (aujourd'hui l. 316-319 et 422-425).
    « Restauré depuis une sauvegarde : les bulletins déposés après elle sont perdus » est une déduction (la sauvegarde contient
    les bulletins, essai du repère), **non vérifiée par un essai de restauration**.
  - « rouges d'abord » : vrai pour le noyau seulement lors de la première session (note ajoutée sous « Résultats attendus »).
    **À la relance 1**, chaque correction a eu son essai rouge avant le code : sorties gardées ci-dessous.

  **Point 6 — limites ajoutées au guide (`docs/guide/09-reunions-enregistrements.md`), chacune vérifiée.**
  - `:499` projet clos ou prêté avec un sondage anonyme ouvert : bulletins bruts gardés, ni clôture ni retrait possibles tant
    que le projet n'est pas de nouveau modifiable. Essai : `tests/integration/sondages-module.test.ts` (projet clôturé : clôture
    et retrait du sondage anonyme refusés, bulletins intacts). Projet prêté : refus déjà prouvé (« sans accord ») ; je n'ai
    pas essayé la clôture **avec** l'accord d'écrire sur un projet prêté.
  - `:495` commentaires figés dans l'historique de rejeu. Essai (`sondages-anonymat.test.ts`) : après le **retrait** du sondage
    clos, le repère reste dans `sync_ops` du poste de l'urne et dans `sync_authority_log` du point (lignes de
    `survey.recordClosing`), et nulle part sur l'autre poste. Le guide dit exactement cela.
  - `:562` le nom porté par un fichier de réponse est libre (rien ne le vérifie), le nom du fichier aussi.

  **Point 7 — `CHECK (threshold >= 5)` gardé** : `src/backend/modules/surveys/migrations.ts:23`, non touché ; le seuil 5 reste
  (question 1 toujours ouverte).

  **Non fait, comme demandé** : D1, D2, D11, D3, D6, D7 à D9, registre, STATUS, DECISIONS, `backup/export.ts`
  (`STATION_ONLY_TABLES`), sauvegarde complète, lecteur OneNote, `.github/`. Aucune exécution GitHub Actions.

  **Fichiers modifiés (tous attribués, ou section du guide qui est la mienne)** : `src/backend/modules/surveys/service.ts` ;
  `src/core/contracts/api/surveys.ts` ; `src/renderer/features/surveys/{SurveysTab.tsx,Urn.tsx,FileResponses.tsx,messages.ts}` ;
  neufs : `src/renderer/features/surveys/{duplicate.tsx,urn-lock.ts}`, `tests/e2e/sondages-relance1.spec.ts` ;
  `tests/e2e/sondages-creer.spec.ts` (huit limites) ; `tests/integration/sondages-{deux-postes,anonymat,module}.test.ts` ;
  `tests/unit-web/sondages-ecrans.test.ts` ; `docs/guide/09-reunions-enregistrements.md` (ma section seulement) ; cette fiche.
  Aucun fichier partagé ni passage borné touché à cette relance.

  **Commandes exécutées (2026-11-19, conteneur Linux, `npm ci` d'abord) et décomptes recopiés des sorties**
  - Début : `npm run typecheck` — passe (0 erreur) ; `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` —
    « Verdict : aucun chevauchement trouvé ».
  - Rouges gardés, avant le code :
    - `npx vitest run tests/integration/sondages-deux-postes.test.ts` — « Tests 4 failed | 4 passed (8) » ;
    - `npx vitest run tests/unit-web/sondages-ecrans.test.ts` — « Tests 5 failed | 15 passed (20) » ;
    - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-relance1.spec.ts --trace off` (après
      `node scripts/build.mjs`, anciens écrans) — « 2 failed » ;
    - les deux défauts eux-mêmes, sur les anciens écrans remis le temps d'un parcours (fichier d'essai provisoire, supprimé
      ensuite) : « 2 failed » — doublon : « Expected length: 1, Received length: 2 » ; urne : « element(s) not found ».
  - Verts :
    - `npx vitest run tests/unit/sondages-*.test.ts tests/unit-web/sondages-*.test.ts tests/unit-web/c2-procedure.test.ts tests/integration/sondages-*.test.ts`
      — « Test Files 12 passed (12) ; Tests 132 passed (132) » (dont les 4 essais de `c2-procedure`, qui contrôle les textes
      du guide ; les essais du chantier seuls : 128, contre 115 avant la relance) ;
    - `node scripts/build.mjs` — « Build terminé » ; puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-creer.spec.ts tests/e2e/sondages-urne.spec.ts tests/e2e/sondages-synthese.spec.ts tests/e2e/sondages-fichier.spec.ts tests/e2e/sondages-relance1.spec.ts --trace off`
      — « 6 passed (23.7s) ».
  - Mutations, une à la fois, fichier restauré après chacune : **12 tuées sur 12.** Serveur (7) : compteur local seul fait foi ;
    clôture d'un poste non désigné acceptée ; compteur témoin supprimé à la clôture reçue ; nouvelle ouverture qui supprime
    sans le dire ; ouverture reçue non appliquée sur le poste non retenu ; « dernier arrivé gagne » au point ; `uncounted`
    jamais dit. Écran, par essai d'écran (3) : fenêtre fermée = « garder les deux » ; délai constant ; délai sans plafond.
    De bout en bout, avec reconstruction (2) : presse-papiers non bloqué ; aucun délai après un code faux. *Non mutée de bout
    en bout* : l'urne remise dans l'arbre de l'onglet (le parcours rouge sur les anciens écrans en tient lieu).
  - Fin : `npm run typecheck` — passe (0 erreur) ; `npm run lint:boundaries` — « Frontières d’architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` — « Bloquants déjà connus (0) », « À examiner
    par la revue (0) », « Verdict : aucun chevauchement trouvé ».
  - Suite complète `npx vitest run`, **sur l'état poussé `d0cccd5`** (1 734,66 s) : « Test Files 12 failed | 1647 passed |
    5 skipped (1664) ; Tests 26 failed | 18623 passed | 2 expected fail | 202 skipped (18853) ». Les 26 échecs sont **les mêmes
    qu'avant la relance**, dans les mêmes douze fichiers :
    - 19 du conteneur (moteur ONE et lecteur ODB absents, connus, non touchés) : `one-wasm-component` (10), `one-wasm-parity` (2),
      `documents-one` (4), `formats-pieces` (unitaire 1, intégration 1), `formats-matrix` (1) ;
    - 7 dus au chantier, déjà en Demande et laissés à l'orchestrateur : `migrations-frozen` (1, D3) ; `access.test.ts` (1) et
      `collab-doc-contrats` (2) (D7) ; `cal-pret-fichier` (1, D8) ; `tl2-historique-api` (1) et `w4-1-journal-genres` (1) (D9).
    Aucun échec nouveau. Après ce passage : une phrase du guide remaniée (deux limites séparées de la liste « l'écran le dit »)
    et ce journal ; `tests/unit-web/c2-procedure.test.ts` relancé seul ensuite (résultat ci-dessous), **pas la suite complète**.
  - `npx vitest run tests/unit-web/c2-procedure.test.ts tests/unit-web/sondages-ecrans.test.ts`, après la retouche du guide :
    « Test Files 2 passed (2) ; Tests 26 passed (26) ».

  **Décisions ouvertes** : les questions 1 à 10 au propriétaire, inchangées. **Deux points nouveaux à trancher par la
  coordination ou le propriétaire** : (1) la règle du point 4 retire au poste réinscrit sous un autre identifiant la
  possibilité de clore (voir « Ce que la règle défait ») ; (2) faut-il, pour ce cas et pour le poste qui clôt chez lui hors
  ligne, une colonne locale « identifiant annoncé à l'ouverture » (migration retouchée, nouvelle empreinte) ? Non fait.

- 2026-11-19 (session SONDAGES, **relance 2**) — corrections après la relecture de suivi indépendante (« à corriger ») et la
  réponse du propriétaire D-260. Poussé sur `claude/sondages`. **Rien n'est intégré** ; à vérifier sur le produit assemblé par
  l'orchestrateur. UC : inchangé (UC-22 en partie ; aucun UC clos).

  **Décision confirmée appliquée — D-260, « Garder et prévenir »** (propriétaire, 2026-11-19) : les bulletins bruts restent dans
  la sauvegarde complète prise pendant un sondage anonyme ouvert ; c'est dit.
  - Écran du sondage anonyme ouvert, sur le poste de l'urne : `src/renderer/features/surveys/SurveysTab.tsx:475`, texte
    `BACKUP_OPEN_NOTE` (`messages.ts:75`) — « Tant que ce sondage est ouvert, une sauvegarde complète de l’espace faite sur ce
    poste contient ses bulletins, sans nom ni date ; elle les garde même après la clôture. L’export des données de l’espace ne
    les contient pas. » La limite dite à la création du sondage est alignée (`messages.ts:22`).
  - Guide 09 : phrase corrigée (`docs/guide/09-reunions-enregistrements.md:510`, anciennes l. 504-506) et limite de la liste
    (`:491`) : la sauvegarde complète contient les bulletins et les garde ; l'export des données ne les contient pas.
  - **Ce qui dépend de l'orchestrateur** (non touché : `backup/**`) : sur cette branche, `backup.exportData` contient **encore**
    les bulletins ; la phrase « l'export ne les contient pas » (écran et guide) ne devient vraie qu'avec l'exclusion
    `STATION_ONLY_TABLES`. À cette intégration, **un essai de ce chantier devra être retourné par l'orchestrateur** :
    `tests/integration/sondages-anonymat.test.ts:134`, `expect(text.includes(REPERE), …).toBe(true)` devient `.toBe(false)`
    (et son commentaire l. 129). Je ne l'ai pas retourné : il serait rouge sur cette branche. L'avertissement de l'écran de
    sauvegarde n'est pas à moi : le guide ne le cite pas.

  **Point 1 (important) — deux synthèses pour un même vote (limite (a) de la relance 1) : corrigé.**
  - *Rouge gardé* : `npx vitest run tests/integration/sondages-deux-postes.test.ts` — « Tests 5 failed | 9 passed (14) » (les deux
    essais du point 1 : « expected { ok: true, … } to match object { ok: true, refused: 2, … } », l'ouverture reçue échouait).
  - *Règle* : **l'ordre du point fait foi.** Une ouverture *reçue du point* (`replaySource === 'received'`,
    `service.ts:394`) est celle que le point a retenue ; elle s'applique sur un poste quel que soit l'état qu'il s'était donné
    seul. Sondage anonyme **clos ici** sous un autre poste de l'urne (`:399`) : `open`, `results = NULL`, `closed_at = NULL`,
    poste de l'urne reçu, révision du point (`:422`, révision lue à l'origine plus un) ; la clôture du poste de l'urne s'applique
    ensuite par le chemin ordinaire. **Le point, lui, ne rouvre jamais** : il juge l'opération poussée sur son propre état
    (`replaySource === 'point'`), une seconde ouverture y reste refusée (mutation M2 tuée, 6 essais rouges).
  - *Pourquoi pas la condition littérale de la consigne* (« ouverture reçue désignant un autre poste sur un sondage clos
    localement ») appliquée à tout rejeu : au point, l'ouverture tardive du poste non retenu remplit la même condition (sondage
    clos par l'urne, autre poste désigné) et aurait rouvert le sondage de toute l'équipe. La source du rejeu les distingue.
  - *Dit à l'écran du poste concerné* : `Survey.closingUndone` (contrat, `src/core/contracts/api/surveys.ts:79`) ; avertissement
    `data-survey="cloture-defaite"` (`SurveysTab.tsx:438`, texte `closingUndoneNote`, `messages.ts:68`), sondage rouvert puis
    clos, avec le nombre de bulletins que la synthèse locale comptait. **Témoin** : le compteur de ce poste, en négatif
    (`service.ts:146` `rawCount`, `:437` `undoneWitness`) — `-(n + 1)`, ou `-1` quand la synthèse locale ne disait aucun nombre
    (clôture sous le seuil : aucun chiffre n'a jamais été gardé, l'écran dit alors « moins que le seuil »). Aucune colonne
    nouvelle : **migration non touchée, l'empreinte de D3 ne change pas**. Un témoin n'est jamais pris pour le compteur d'une
    urne (`:173`).
  - *Essais* (`tests/integration/sondages-deux-postes.test.ts`, deux postes et un point réels) : `:331`, deux cas (au-dessus du
    seuil, sous le seuil) — clôture locale, synchronisation (2 opérations refusées, **0 reçue en échec**), **égalité des
    `survey_defs` sur les trois postes** après la synchronisation puis après la clôture de l'urne, même synthèse lue des deux
    côtés, sans aucun commentaire du poste non retenu ; `:374` — le poste en retard qui n'a pas clos reçoit ouverture et clôture,
    et le point ne bouge pas.

  **Point 2 (important) — ouvertures concurrentes d'un sondage nominatif (limite (d)) : corrigé.**
  - *Rouge gardé* (même sortie) : « expected { ok: true, … } to match object { ok: true, refused: 1, … } » — l'ouverture reçue
    échouait au rejeu, et chaque poste gardait sa propre clé.
  - *Fait* : même arbitrage, premier arrivé au point (`service.ts:397`). **Clé imposée** : la clé du formulaire est désormais
    tirée **à la création** du sondage (`:317`), donc imposée à tous les postes par l'opération de création, avant toute
    ouverture ; l'ouverture ne crée plus d'identifiant (`:418` ; un sondage créé avant cette relance, sans clé, la reçoit encore
    à sa première ouverture — il n'en existe que sur des espaces d'essai, rien n'étant intégré). Un sondage ouvert en anonyme
    perd sa clé à l'ouverture, comme avant (*changé à la relance 3* : la clé est gardée quel que soit le mode). *Pourquoi à la création* : au rejeu, le poste ne peut pas savoir si l'origine a créé
    une clé (première ouverture) ou gardé l'ancienne (réouverture) ; tirée à l'ouverture, la clé ferait diverger le rejeu.
  - *Essai* `:413` : deux postes ouvrent le même brouillon nominatif, chacun saisit une réponse ; 1 opération refusée,
    0 reçue en échec ; `survey_defs` et `survey_responses` égales sur les trois postes ; une seule clé, qui n'est pas
    l'identifiant du sondage ; les deux réponses sont là.

  **Point 3 — mineurs.**
  - *Sondage retiré pendant l'urne* : sur un refus `NOT_FOUND` ou `FORBIDDEN` (`urn-lock.ts:15`, `Urn.tsx:68`), le formulaire
    est démonté (nouvelle clé), l'accusé précédent retiré, et l'urne dit une phrase neutre (`Urn.tsx:268`, `messages.ts:38`) :
    « Votre réponse n’a pas pu être enregistrée, et rien n’en a été gardé. Prévenez la personne qui tient l’urne. » Un refus qui
    tient à la saisie garde la saisie et sa phrase. *Conséquence à connaître* : le refus d'un projet prêté dont l'accord a
    expiré est aussi un `FORBIDDEN` ; il reçoit la même phrase neutre (plus strict). e2e `sondages-relance1.spec.ts:109-120`.
  - *Délai du code* : champ `readOnly` et `aria-disabled`, bouton `aria-disabled`, jamais `disabled` (`Urn.tsx:301`) ; annonce
    **unique** — le délai entier est dit une fois avec l'erreur (`role="alert"`, texte réservé au lecteur d'écran, `:320`), le
    décompte affiché est `aria-hidden` et n'a plus de `role="status"` (`:324`) ; focus rendu au champ à la fin (`:206`). Aucun
    code n'est accepté pendant le délai, même par Entrée. e2e `:130-161`.
  - *Clôture rejouée sur le poste de l'urne lui-même* (restauré puis rattrapé) : `service.ts:512` — quand le poste qui rejoue
    est celui qui a clos, bulletins **et compteur** partent, aucun « non compté ». Le poste est lu au rejeu, hors de
    l'opération (`index.ts:41`) ; illisible : compteur gardé (choix prudent). Rouge gardé : « expected [ +0, '[{"count":6}]' ]
    to deeply equal [ +0, '[]' ] » ; essai `:389`. *Limite* : l'essai rejoue la clôture sur un poste de l'urne resté ouvert avec
    ses bulletins (l'état d'un poste restauré) ; **aucune restauration réelle depuis une sauvegarde** n'est faite (`backup/`).
  - *`survey.recordClosing.station` facultatif* : raison écrite dans le texte proposé pour le § 8, ci-dessous.
  - *« Précisions du moment A »* : les deux phrases qui disaient « réaligné » sont corrigées (l. 316-319 et 422-425 de cette
    fiche), avec la limite des deux ouvertures.

  **Texte proposé pour le journal des contrats (D6, `docs/CONTRACTS.md` § 8) — à verser par l'orchestrateur ; il complète la
  ligne de la première session (plus haut) par les ajouts des relances 1 et 2 :**
  `| 2026-11-19 | src/core/contracts/api/surveys.ts (relances 1 et 2 du chantier SONDAGES : Survey.uncounted, Survey.closingUndone ; survey.open { …, discardBallots? } ; survey.recordClosing { …, station? }) | **Sondage anonyme en équipe : un seul poste de l'urne, une seule synthèse.** Le sondage désigne le poste de l'urne (urn_station) ; quand deux postes ouvrent le même brouillon, la première ouverture arrivée au point vaut pour tous : une ouverture reçue du point s'applique sur un poste même s'il avait ouvert, voire clos, de son côté (sa clôture locale est alors défaite et sa synthèse effacée) ; le point ne rouvre jamais. Survey.uncounted : bulletins déposés sur ce poste qui ne sont pas comptés ; Survey.closingUndone : ce poste avait clos de son côté sans être le poste de l'urne. survey.open.discardBallots : exigé pour rouvrir un brouillon dont ce poste tient encore des bulletins (jamais supprimés en silence). **survey.recordClosing.station — poste qui a clos — est facultatif et peut être null**, pour deux raisons : (1) hors d'une équipe inscrite au point, un poste n'a pas d'identifiant : la clôture d'un sondage ouvert là n'a aucun poste à dire, et le sondage n'en désigne aucun (urn_station null) ; (2) un poste inscrit peut ne pas pouvoir lire son identifiant au moment de clore ; il n'a alors que son compteur local pour se dire poste de l'urne. Quand le sondage désigne un poste ET que la clôture dit le sien, une clôture venue d'un autre poste est refusée au rejeu (au point, donc pour toute l'équipe). **Limite** : une clôture sans station sur un sondage qui désigne un poste est acceptée au rejeu comme avant la relance 1 (cas (2) seulement). Sondage nominatif : la clé du formulaire des fichiers de réponse est tirée à la création du sondage (survey.create crée deux identifiants), plus à l'ouverture ; deux ouvertures concurrentes s'arbitrent de même. |`
  Le contrat lui-même le dit aussi (`src/core/contracts/api/surveys.ts:147`, commentaire).

  **Non fait, comme demandé** : `backup/**` (export, anonymisation, sauvegarde, écran de sauvegarde), D1, D2, D3 (empreinte,
  inchangée), D6 (texte proposé seulement), D7 à D9, registre, STATUS, DECISIONS, lecteur OneNote, `.github/`. Aucune
  exécution GitHub Actions. Aucun fichier partagé ni passage borné touché, hors ma section du guide.

  **Fichiers modifiés (tous attribués, ou section du guide qui est la mienne)** : `src/backend/modules/surveys/{service,index}.ts` ;
  `src/core/contracts/api/surveys.ts` ; `src/renderer/features/surveys/{SurveysTab.tsx,Urn.tsx,messages.ts,urn-lock.ts}` ;
  `tests/integration/sondages-deux-postes.test.ts` ; `tests/unit-web/sondages-ecrans.test.ts` ;
  `tests/e2e/sondages-relance1.spec.ts` ; `docs/guide/09-reunions-enregistrements.md` ; cette fiche.

  **Commandes exécutées (2026-11-19, conteneur Linux, `npm ci --ignore-scripts` d'abord) et décomptes recopiés des sorties**
  - Début : `npm run typecheck` — passe (0 erreur) ; `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` —
    « Verdict : aucun chevauchement trouvé ».
  - Rouges gardés, avant le code :
    - `npx vitest run tests/integration/sondages-deux-postes.test.ts` — « Tests 5 failed | 9 passed (14) » (le cinquième, « au
      point… », n'échouait que sur le champ `closingUndone` encore absent : c'est un garde, pas un défaut reproduit) ;
    - `npx vitest run tests/unit-web/sondages-ecrans.test.ts` — « Tests 4 failed | 22 passed (26) » ;
    - `node scripts/build.mjs` (anciens écrans) puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-relance1.spec.ts --trace off` — « 1 failed,
      1 passed (17.1s) » : « element(s) not found — waiting for locator('[data-survey="urne-refus"]') ».
  - Verts, sur l'état final :
    - `npx vitest run tests/unit/sondages-*.test.ts tests/unit-web/sondages-*.test.ts tests/unit-web/c2-procedure.test.ts tests/integration/sondages-*.test.ts`
      — « Test Files 12 passed (12) ; Tests 141 passed (141) » (132 avant la relance ; dont les 4 essais de `c2-procedure`) ;
    - `node scripts/build.mjs` — « Build terminé » ; puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-creer.spec.ts tests/e2e/sondages-urne.spec.ts tests/e2e/sondages-synthese.spec.ts tests/e2e/sondages-fichier.spec.ts tests/e2e/sondages-relance1.spec.ts --trace off`
      — « 6 passed (24.2s) ». Un premier passage vert avait donné « 1 failed, 5 passed » pour une erreur **de l'essai** :
      Playwright compte `aria-disabled` comme inactif, `toBeEnabled()` attendait donc la fin du délai ; l'essai lit maintenant
      la propriété `disabled` elle-même.
  - Mutations de `service.ts`, une à la fois, fichier restauré après chacune
    (`npx vitest run tests/integration/sondages-deux-postes.test.ts tests/integration/sondages-module.test.ts tests/integration/sondages-fichier.test.ts`,
    33 essais) : **9 tuées sur 9.** Clôture locale jamais défaite (2 échoués) ; le point arbitre comme un poste (6) ; compteur
    gardé à la clôture rejouée sur le poste de l'urne (1) ; nominatif non arbitré (1) ; synthèse locale gardée (2) ; révision
    locale plus un (5) ; aucun témoin (2) ; clé tirée à l'ouverture (1) ; témoin pris pour le compteur d'une urne — **d'abord
    survivante** (« Tests 33 passed »), un contrôle a été ajouté à l'essai (`:348-355`), puis tuée (2). *Non mutés* : les
    écrans (les parcours rouges sur les anciens écrans en tiennent lieu).
  - Suite complète `npx vitest run` (1 864,19 s), lancée après les corrections du service et des écrans : « Test Files 12 failed |
    1647 passed | 5 skipped (1664) ; Tests 26 failed | 18632 passed | 2 expected fail | 202 skipped (18862) ». Les 26 échecs
    sont **les mêmes qu'avant**, dans les mêmes douze fichiers :
    - 19 du conteneur (lecteur OneNote et moteur absents, connus, non touchés) : `one-wasm-component` (10), `one-wasm-parity` (2),
      `documents-one` (4), `formats-pieces` (unitaire 1, intégration 1), `formats-matrix` (1) ;
    - 7 dus au chantier, déjà en Demande et laissés à l'orchestrateur : `migrations-frozen` (1, D3) ; `access.test.ts` (1) et
      `collab-doc-contrats` (2) (D7) ; `cal-pret-fichier` (1, D8) ; `tl2-historique-api` (1) et `w4-1-journal-genres` (1) (D9).
    Aucun échec nouveau. **Après ce passage**, trois retouches sans effet sur le comportement du serveur : le typage d'une
    ligne de `tests/e2e/sondages-relance1.spec.ts`, un commentaire du contrat (`surveys.ts:148`), et une clé React sur la
    phrase de refus de l'urne (deux refus de suite sont annoncés deux fois). Relancés ensuite : les 141 essais du chantier, la
    construction et les 6 e2e ci-dessus ; **pas la suite complète**.
  - Fin : `npm run typecheck` — passe (0 erreur) ; `npm run lint:boundaries` — « Frontières d’architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` — « Bloquants nouveaux (0) », « Bloquants déjà
    connus (registre) (0) », « À examiner par la revue (0) », « Verdict : aucun chevauchement trouvé ».

  **Limites de la relance 2**
  - Vérifié sous Linux seulement. Aucun parcours e2e **en équipe** : l'avertissement « clôture défaite » est prouvé côté serveur
    (`closingUndone`, deux postes et un point réels) et par un essai d'écran sur le texte et le branchement, **pas cliqué** sur
    le produit construit. L'annonce unique et le focus sont prouvés par le DOM (attributs, élément actif), **pas avec un
    lecteur d'écran réel**.
  - Le poste dont la clôture a été défaite garde dans son historique local l'événement « Sondage clos » de son propre geste ;
    seules les lignes `survey_defs` sont prouvées égales entre les postes (ce que la consigne demandait).
  - Clôture locale sous le seuil : le nombre de bulletins perdus n'est pas connu (aucun chiffre n'a jamais été gardé) ; l'écran
    dit « moins que le seuil ».
  - Une clôture **sans** `station` sur un sondage qui désigne un poste reste acceptée au rejeu (poste qui n'a pas pu lire son
    identifiant) : dit dans le texte proposé pour le § 8.
  - Sondage nominatif : si un poste a ouvert **puis clos** de son côté avant de se synchroniser pendant qu'un autre ouvrait, le
    point accepte sa clôture et ce poste reçoit ensuite l'ouverture de l'autre ; je n'ai pas essayé ce cas (*essayé et dit au guide à la relance 3*) (il n'y a aucune
    synthèse figée ni bulletin en jeu, un sondage nominatif se rouvre et se reclôt).
  - Limites (b) et (c) de la relance 1 : inchangées.

  **Décisions ouvertes** : les questions 1 à 10 au propriétaire et les deux points de la relance 1, inchangés. **À valider par
  la coordination** : (1) l'arbitrage par la source du rejeu plutôt que par la condition littérale de la consigne (voir point 1) ;
  (2) la clé du formulaire tirée à la création (un brouillon anonyme en porte une, inutilisée, jusqu'à son ouverture) ;
  (3) le témoin gardé en négatif dans le compteur du poste, faute de colonne (sinon : migration retouchée, nouvelle empreinte).

- 2026-11-20 (session SONDAGES, **relance 3**) — point important de la relecture de suivi (« conforme », un point à établir par
  un essai avant l'usage en équipe) et quatre points mineurs. Poussé sur `claude/sondages`. **La relance 3 n'est pas intégrée** ;
  à vérifier sur le produit assemblé par l'orchestrateur. UC : inchangé (UC-22 en partie ; aucun UC clos).

  **État de départ.** La copie locale de la branche était en retard de sept commits (relances 1 et 2) : avancée sans fusion
  sur `origin/claude/sondages` (`1d96d51`) avant tout travail. La branche `claude/scr-integration` distante lue ce jour ne
  porte aucun fichier des sondages : je n'ai donc **pas pu lire** l'essai retourné par l'orchestrateur à D-260.

  **Point 1 (important) — même état, questionnaire différent : corrigé, par essai rouge puis vert.**
  - *Rouge gardé* (essais écrits avant le code, écran d'avant la relance — l'ouverture n'envoie rien) :
    `npx vitest run tests/integration/sondages-deux-postes.test.ts` — « Tests 6 failed | 14 passed (20) ». Constats lus dans la
    sortie : la modification reçue échoue (« receivedFailed: 1 » au lieu de 0) dans quatre cas ; les lignes `survey_defs`
    diffèrent dans le cas miroir ; **et le point acceptait l'ouverture d'une version qu'il n'avait pas** (« refused: 0 » au
    lieu de 1 quand l'autre poste n'avait fait que modifier le brouillon ; « refused: 1 » au lieu de 2 quand les deux postes
    avaient modifié le brouillon chacun de son côté) : le contrôle de révision de l'ouverture était sauté à tout rejeu.
  - *Fait*, dans `src/backend/modules/surveys/service.ts` :
    - `:363` (`update`) — une modification **reçue du point** (`:253`, `replaySource === 'received'`) s'applique quel que soit
      l'état local : ni contrôle de révision (`:367`), ni refus « ouvert ou clos » (`:369`) ; la ligne redevient le brouillon de
      l'équipe (questions, mode, seuil ; `state`, `opened_at`, `closed_at`, `results`, `urn_station` d'un brouillon ; révision
      du point, `:385`). À l'origine et **au point**, les contrôles restent entiers. **Aucun bulletin n'est touché** ; une
      clôture faite ici seulement laisse son témoin (`:372`), comme à la relance 2 ;
    - `:439` (`open`) — **l'ouverture porte ce qu'elle fige** : `survey.open.definition` (questionnaire, mode, seuil). Reçue
      du point, elle s'applique sur le poste (`:458`), révision du point (`:483`). À l'origine et au point, l'ouverture ne vaut
      que pour le sondage tel que l'appelant le voyait : même révision (`:446`, contrôle désormais fait **aussi au point**) et
      même définition (`:448`, comparaison des formes contrôlées, `:264`) ; sinon elle est refusée ;
    - `:479` — la clé du formulaire est **gardée quel que soit le mode** (elle était effacée à l'ouverture d'un sondage
      anonyme) : un poste remis au brouillon de l'équipe doit retrouver la même ligne. Elle ne sert à rien pour un sondage
      anonyme (fichier de questionnaire et import y restent refusés, essais `sondages-fichier` inchangés et verts) ;
    - `:468` — un témoin de clôture défaite n'est pas un nombre de bulletins tenus : rouvrir ne demande alors aucune suppression.
  - *Pourquoi plus que la consigne littérale* (« fais appliquer une modification reçue ») : appliquer la seule modification
    reçue ne suffit pas, et ouvre un trou si le point n'est pas resserré. (a) **Cas miroir** : un poste modifie le brouillon de
    son côté pendant que l'autre l'ouvre ; aucune modification n'est reçue, seule l'ouverture l'est — elle doit donc porter le
    questionnaire. (b) **Point trop large** : si le point acceptait l'ouverture faite sur une ancienne révision, le poste
    recevrait ensuite la modification, reviendrait seul au brouillon, et le point resterait ouvert sous son nom. Les deux essais
    « au point » (`:604`, `:627`) le prouvent. **L'arbitrage des relances 1 et 2 n'est pas cassé** : ses essais passent
    inchangés (14 sur 14).
  - *Contrat touché* (`src/core/contracts/api/surveys.ts`, à moi) : `survey.open { …, definition? }` (`:135-138`),
    `surveyDefinition()` et `SurveyDefinition` (`:117-123`), principe écrit en tête (`:10`). Facultatif : un appel direct sans
    définition garde le comportement d'avant (une ouverture reçue ne corrige alors pas un brouillon modifié ici seulement).
    **L'écran l'envoie toujours** : `src/renderer/features/surveys/SurveysTab.tsx:396` (ouvrir) et `:405` (rouvrir).
    `journalUnder` sous la même méthode n'était pas possible sans toucher `src/backend/api/dispatcher.ts` (liste fermée
    `JOURNAL_ADDABLE_KEYS`, hors de mes fichiers) : c'est donc l'appelant qui joint la définition, le service la vérifie.
    **Migration non touchée : l'empreinte de D3 ne change pas.** Aucun fichier partagé ni passage borné touché.
  - *Essais* (`tests/integration/sondages-deux-postes.test.ts`, deux postes et un point réels, bloc `:443`) — chacun affirme
    **l'égalité des `survey_defs` (questions comprises) sur les trois postes**, « receivedFailed: 0 », et les refus du point :
    `:474` nominatif, le cas de la relecture ; `:502` anonyme avec 7 bulletins sur le poste non retenu (lignes de bulletins
    identiques avant et après, `uncounted: 7`, puis clôture de l'urne) ; `:529` l'équipe n'a que modifié le brouillon (retour
    au brouillon, 3 bulletins gardés et dits, nouvelle ouverture seulement avec `discardBallots`) ; `:551` et `:566` ancienne
    version ouverte puis close ici (clôture défaite, témoin) ; `:586` cas miroir (mode changé ici aussi) ; `:604` et `:627` le
    point refuse.
  - *Dit à l'écran et au guide.* Écran : avertissement des bulletins non comptés précisé (`messages.ts:62`), clôture défaite
    dite aussi quand le sondage est revenu en brouillon (`messages.ts:69`, `SurveysTab.tsx:441`). Guide 09 : « Même
    questionnaire pour toute l'équipe » (`docs/guide/09-reunions-enregistrements.md:450`) et « Ce poste avait ouvert une
    ancienne version du sondage » (`:552`).
  - **Limites du point 1.**
    - Une réponse **nominative** saisie avant la synchronisation l'a été sur l'ancien questionnaire : le point la juge sur
      celui de l'équipe. **Vérifié** (`:474`) : celle qui ne répond qu'à des questions gardées est acceptée ; celle qui répond
      à une question retirée est refusée et **reste sur le poste qui l'a saisie, sur lui seul** (comportement commun de la
      synchronisation pour une écriture refusée). Dit au guide (`:456`), **pas à l'écran des sondages** : seul le compte rendu
      de la synchronisation le signale.
    - Une modification reçue qui ne porte pas le questionnaire entier (appel direct ; l'écran envoie toujours questionnaire,
      mode et seuil) ne corrige que ce qu'elle porte. Non essayé.
    - Un sondage **retiré** ici seulement, puis une modification ou une ouverture reçue : elle échoue (« introuvable »),
      comme avant. Non traité, non essayé.
    - Un projet clos ou prêté **ici seulement** : la modification reçue passe encore par le contrôle du projet modifiable
      (inchangé). Non essayé.

  **Point 2 — mineurs.**
  - *Nominatif ouvert puis clos ici avant la synchronisation, puis ouverture reçue de l'autre poste* : **dit au guide, avec un
    essai** ; non corrigé. Essai `sondages-deux-postes.test.ts:642` : le point refuse l'ouverture de ce poste et **accepte sa
    clôture** ; l'ouverture reçue ensuite rouvre le sondage ici — équipe « clos, révision 3 », ce poste « ouvert, révision 2 »,
    sans aucune opération en échec. Clore de nouveau ici : refusé par le point, état et révision concordent alors, mais la
    ligne de ce poste garde sa propre heure de clôture (`survey_defs` différente : affirmé par l'essai). Guide : `:459`.
    *Pourquoi non corrigé* : la clôture de ce poste porte la même révision que celle du point après l'autre ouverture (les deux
    postes sont partis de la révision 1) ; rien dans l'opération ne permet au point de la distinguer d'une clôture légitime, et
    le poste ne sait pas, en recevant l'ouverture, si sa propre clôture a été retenue.
  - *Urne — tout refus sans réponse à corriger vide le formulaire* : `src/renderer/features/surveys/urn-lock.ts:16`
    (`urnRefusalClearsForm(code, details)`), `Urn.tsx:69`. La saisie ne reste que si le refus porte une **liste non vide** de
    réponses à corriger ; `NOT_FOUND` et `FORBIDDEN` vident toujours. Guide `:478`. Rouges gardés : essai d'écran (ci-dessous)
    et e2e sur l'ancienne urne — « 1 failed », « element(s) not found — locator('[data-survey="urne-refus"]') ». Essais :
    `tests/unit-web/sondages-ecrans.test.ts:308` ; `tests/e2e/sondages-relance3.spec.ts:23` (sondage ouvert **par l'écran**,
    refus de saisie qui garde la saisie, puis sondage clos pendant l'urne : page vidée, phrase neutre, le mot « clos » n'y est pas).
  - *Deux postes à l'identifiant illisible* : **limite écrite**, non corrigée — commentaire `service.ts:431` et guide `:558`.
    Rien ne distingue les deux ouvertures (toutes deux « aucun poste ») : l'ouverture reçue échoue sur le second, chacun garde
    son urne, la clôture de l'un supprime au rejeu les bulletins de l'autre en gardant leur nombre. **Lu dans le code, non
    essayé** (je n'ai pas su rendre un identifiant de poste illisible dans le montage sans toucher au module `sync`).
  - *Témoin négatif de `survey_ballot_counts`* : dit au contrat, `src/core/contracts/api/surveys.ts:82` (sous
    `Survey.closingUndone`) : négatif = témoin, jamais un nombre de bulletins, à ne pas additionner, ne quitte pas le poste.

  **Essai d'anonymat aligné sur D-260.** `tests/integration/sondages-anonymat.test.ts:135` attend maintenant `false`
  (l'export ne contient pas les bulletins), commentaire `:129-131`. **Rouge sur cette branche seule, attendu** (`backup/**`
  n'y est pas modifié) : « AssertionError: export, masquage false: expected true to be false ». *À savoir pour la fusion* :
  si l'orchestrateur a retourné la même ligne avec un autre commentaire, un conflit de trois lignes de commentaire est possible.

  **Texte proposé pour le journal des contrats (D6, `docs/CONTRACTS.md` § 8) — à verser par l'orchestrateur ; il complète les
  deux textes précédents :**
  `| 2026-11-20 | src/core/contracts/api/surveys.ts (relance 3 du chantier SONDAGES : survey.open { …, definition? } ; surveyDefinition(), SurveyDefinition) | **Sondage en équipe : même état, même questionnaire.** Une ouverture dit ce qu'elle fige (definition : questionnaire, mode, seuil ; l'écran l'envoie toujours). À l'origine et au point, elle n'est acceptée que pour le sondage tel que l'appelant le voyait — même révision (contrôlée désormais aussi au point) et même définition — sinon refus CONFLICT. Reçue du point, elle s'applique sur le poste, questions comprises. Une modification (survey.update) reçue du point s'applique de même quel que soit l'état local : le sondage y redevient le brouillon de l'équipe. Ni l'une ni l'autre ne touche aux bulletins d'un poste : leur nombre reste dit (Survey.uncounted), une clôture faite ici seulement laisse son témoin (Survey.closingUndone ; compteur négatif dans survey_ballot_counts, table du poste, à ne jamais additionner). survey.create crée deux identifiants (le sondage, puis la clé du formulaire des fichiers de réponse) ; cette clé est gardée quel que soit le mode, y compris après l'ouverture d'un sondage anonyme, où elle ne sert à rien. Sans definition (appel direct), l'ouverture garde le comportement d'avant. **Limites** : sondage nominatif ouvert puis clos sur un poste avant sa synchronisation pendant qu'un autre l'ouvrait — ce poste le montre ouvert, l'équipe l'a clos ; deux postes à l'identifiant illisible qui ouvrent le même brouillon anonyme ne sont pas arbitrés. |`

  **Non fait, comme demandé** : `backup/**`, D1, D2, D3 (empreinte inchangée), D6 (texte proposé seulement), D7 à D9, registre,
  STATUS, DECISIONS, lecteur OneNote, `.github/`. Aucune exécution GitHub Actions. Aucune pull request.

  **Fichiers modifiés (tous attribués, ou section du guide qui est la mienne)** : `src/backend/modules/surveys/service.ts` ;
  `src/core/contracts/api/surveys.ts` ; `src/renderer/features/surveys/{SurveysTab.tsx,Urn.tsx,messages.ts,urn-lock.ts}` ;
  `tests/integration/sondages-{deux-postes,anonymat}.test.ts` ; `tests/unit-web/sondages-ecrans.test.ts` ; neuf :
  `tests/e2e/sondages-relance3.spec.ts` ; `docs/guide/09-reunions-enregistrements.md` (ma section) ; cette fiche.

  **Commandes exécutées (2026-11-20, conteneur Linux, `npm ci --ignore-scripts` d'abord) et décomptes recopiés des sorties**
  - Début : `npm run typecheck` — passe (0 erreur) ; `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` —
    « Verdict : aucun chevauchement trouvé ».
  - Rouges gardés, avant le code :
    - `npx vitest run tests/integration/sondages-deux-postes.test.ts` — « Tests 6 failed | 14 passed (20) » ;
    - `npx vitest run tests/unit-web/sondages-ecrans.test.ts` (anciens écrans) — « Tests 4 failed | 24 passed (28) » ;
    - `node scripts/build.mjs` (ancienne urne) puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-relance3.spec.ts --trace off` — « 1 failed ».
  - Verts, sur l'état final :
    - `npx vitest run tests/unit/sondages-*.test.ts tests/unit-web/sondages-*.test.ts tests/unit-web/c2-procedure.test.ts tests/integration/sondages-*.test.ts`
      — « Test Files 1 failed | 11 passed (12) ; Tests 1 failed | 151 passed (152) ». Le seul échec est l'essai d'anonymat
      aligné sur D-260 (rouge attendu, ci-dessus). 141 essais avant la relance ; `sondages-deux-postes` : 23 (14 avant).
    - `node scripts/build.mjs` — « Build terminé » ; puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-creer.spec.ts tests/e2e/sondages-urne.spec.ts tests/e2e/sondages-synthese.spec.ts tests/e2e/sondages-fichier.spec.ts tests/e2e/sondages-relance1.spec.ts tests/e2e/sondages-relance3.spec.ts --trace off`
      — « 7 passed (22.9s) ». Les essais ajoutés ensuite ne touchent ni le service ni les écrans : parcours non relancés.
  - Mutations de `service.ts`, une à la fois, fichier restauré après chacune
    (`npx vitest run tests/integration/sondages-deux-postes.test.ts tests/integration/sondages-module.test.ts tests/integration/sondages-fichier.test.ts`,
    41 puis 42 essais) : **12 tuées sur 12, dont une d'abord survivante.** Modification reçue : contrôle de révision gardé
    (6 échoués) ; refusée hors brouillon (6) ; état local gardé (3) ; révision locale plus un (3) ; aucun témoin (2) ; bulletins
    supprimés (5). Ouverture : le point ne contrôle pas la révision — **d'abord survivante** (« 41 passed »), l'essai `:627` a
    été ajouté, puis tuée (1) ; le point ne contrôle pas la définition (1) ; définition reçue non appliquée (1) ; clé perdue en
    anonyme (3) ; révision locale plus un (7) ; témoin pris pour des bulletins tenus (1). *Non mutés* : les écrans (les passages
    rouges sur les anciens écrans en tiennent lieu).
  - Suite complète `npx vitest run` (1 485,68 s), sur l'état du commit `d91f893` : « Test Files 13 failed | 1646 passed |
    5 skipped (1664) ; Tests 27 failed | 18642 passed | 2 expected fail | 202 skipped (18873) ». Les 27 échecs :
    - 19 du conteneur (lecteur OneNote et moteur absents, connus, non touchés) : `one-wasm-component` (10), `one-wasm-parity` (2),
      `documents-one` (4), `formats-pieces` (unitaire 1, intégration 1), `formats-matrix` (1) ;
    - 7 dus au chantier, déjà en Demande, **rouges sur cette branche seule** (versés à l'intégration selon la coordination) :
      `migrations-frozen` (1, D3) ; `access.test.ts` (1) et `collab-doc-contrats` (2) (D7) ; `cal-pret-fichier` (1, D8) ;
      `tl2-historique-api` (1) et `w4-1-journal-genres` (1) (D9) ;
    - 1 nouveau, **attendu** : `sondages-anonymat` (l'export, D-260, voir plus haut).
    Aucun autre échec. **Après ce passage**, une retouche d'une ligne de `service.ts` (l'événement « Sondage ouvert » dit le
    titre figé par l'ouverture reçue). Relancés ensuite : les essais du chantier — « Test Files 1 failed | 11 passed (12) ;
    Tests 1 failed | 151 passed (152) » (le même rouge attendu) —, `node scripts/build.mjs` et les 7 parcours e2e —
    « 7 passed (23.4s) » ; **pas la suite complète**.
  - Fin : `npm run typecheck` — passe (0 erreur) ; `npm run lint:boundaries` — « Frontières d’architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` — « Bloquants nouveaux (0) », « Bloquants déjà
    connus (registre) (0) », « À examiner par la revue (0) », « Verdict : aucun chevauchement trouvé ».

  **Limites de la relance 3**
  - Vérifié sous Linux seulement. Toujours aucun parcours e2e **en équipe** : le point 1 est prouvé en intégration (deux postes
    et un point réels), pas en le cliquant sur deux applications construites ; l'e2e prouve seulement que l'ouverture par
    l'écran, qui porte la définition, est acceptée.
  - Les limites écrites au point 1 et au point 2 ci-dessus (réponse nominative refusée gardée sur un seul poste ; nominatif
    ouvert puis clos ici ; identifiants illisibles, non essayé ; modification partielle ; sondage retiré ici seulement).
  - L'événement « Sondage ouvert » ou « Sondage clos » du geste local non retenu reste dans l'historique du poste concerné ;
    seules les lignes `survey_defs` sont prouvées égales entre les postes.

  **Décisions ouvertes** : les questions 1 à 10 au propriétaire et les points des relances 1 et 2, inchangés. **À valider par
  la coordination** : (1) l'extension du contrat `survey.open.definition` et le contrôle de la révision et de la définition
  **au point**, que la consigne ne demandait pas mot pour mot (raisons au point 1) ; (2) la clé du formulaire gardée après
  l'ouverture d'un sondage anonyme ; (3) faut-il rendre `definition` **obligatoire** (plus strict ; tous les appels directs
  et essais existants devraient alors la joindre) ? Non fait.

- 2026-11-20 (session SONDAGES, **relance 4**) — corrections après la relecture indépendante de la relance 3 (« à corriger »).
  Poussé sur `claude/sondages`. **La relance 4 n'est pas intégrée** ; à vérifier sur le produit assemblé par l'orchestrateur.
  UC : inchangé (UC-22 en partie ; aucun UC clos).

  **État de départ.** La copie locale de la branche était en retard de huit commits (relances 1 à 3) : avancée sans fusion
  sur `origin/claude/sondages` (`d91f893`) avant tout travail. `npm ci --ignore-scripts` d'abord (`node_modules` absent).
  **Pendant cette relance, un commit de la relance 3 est arrivé sur la branche** (`eb97581` : décomptes de la suite complète
  au journal, titre figé de l'événement d'ouverture) : mon premier envoi a été refusé, je l'ai **fusionné** (pas de rebase, pas
  d'envoi forcé). Un conflit d'une ligne dans `service.ts` (l'événement « Sondage ouvert ») : ma version gardée, même effet.

  **Point 1 (important) — clôture nominative et retrait périmés acceptés au point : corrigé, rouge puis vert.**
  - *Rouge gardé* (essais écrits avant le code) : `npx vitest run tests/integration/sondages-deux-postes.test.ts -t "relance 4"`
    — « Tests 6 failed | 1 passed | 23 skipped (30) ». Clôture : « expected { ok: true, … } to match object { ok, sent,
    refused: 2, … } » (le point acceptait la clôture de N). Retrait : « to match object { ok: true, sent: 0, refused: 1 } »
    (le point acceptait le retrait). Le seul essai vert d'emblée est un **garde** (retrait à la bonne révision accepté), pas un
    défaut reproduit.
  - *Fait*, `src/backend/modules/surveys/service.ts` : `:566` (`closeNamed`) et `:637` (`remove`) —
    `if (!this.received) requireRev(…)` : la révision est contrôlée à l'origine **et au point**, comme pour `open` ; seule une
    opération reçue du point s'applique sans ce contrôle. Le contrôle du projet modifiable reste réservé à l'origine
    (`:567`, `:638`), comme avant.
  - *Essais* (`tests/integration/sondages-deux-postes.test.ts`, deux postes et un point réels, nominatif) :
    - `:697` clôture périmée — N ouvre puis clôt l'ancienne version, A modifie, ouvre, reçoit une réponse : « refused: 2,
      receivedFailed: 0 » ; le sondage est **ouvert à la révision 3 sur les trois postes**, `survey_defs` égales, N le montre
      ouvert avec le titre de l'équipe, et une réponse saisie ensuite sur N arrive partout ;
    - `:720` retrait périmé — « refused: 1 » ; le point et A gardent le sondage (ouvert, révision 3) et sa réponse ;
    - `:744` retrait à la bonne révision : accepté et rejoué partout (0 sondage, 0 réponse sur les trois postes) ;
    - `:757` retrait **reçu** sur un poste dont la révision locale diffère (brouillon modifié chez lui) : il s'applique
      (« refused: 1, receivedFailed: 0 », 0 sondage partout). Écrit après le code ; prouvé par la mutation M9.
  - **Limites du point 1.**
    - Retrait refusé : sur le poste qui avait retiré, le sondage **reste absent** et les trois écritures de l'équipe reçues
      ensuite pour ce sondage sont « reçues non appliquées » (**affirmé par l’essai** `:741`, « receivedFailed: 3 »), jusqu'au
      réalignement du poste. Non corrigé (une modification reçue ne porte pas de quoi recréer la ligne) ; dit au guide `:467`.
    - Le cas de la relance 3 (nominatif ouvert puis clos ici pendant qu'un autre poste **ouvrait la même version**) reste : la
      clôture porte la **même** révision que celle du point, le contrôle ne peut pas la distinguer (essai `:642`, inchangé et
      vert ; guide `:463`).
    - La clôture d'un sondage **anonyme** (`survey.recordClosing`) ne porte toujours aucun contrôle de révision au rejeu : elle
      est jugée par le poste de l'urne, l'état et le mode (lu dans le code : une clôture anonyme faite sur une ancienne version
      est refusée au point parce que le sondage y est en brouillon, nominatif, ou tenu par un autre poste). Non essayé à part.
    - D-260 (`JUDGED_AT_REAPPLY`, fichier de l'orchestrateur, non touché) : sur cette branche seule, le cas d'une écriture locale
      jamais retenue après un réalignement reste ouvert, comme annoncé.

  **Point 2 (important) — bulletins tus quand l'équipe change de mode : corrigé, rouge puis vert.**
  - *Rouge gardé* (même sortie) : « expected { …(22) } to match object { mode: 'named', state: 'open', …(4) } » — `uncounted`
    rendait `null` ; trois essais rouges sur ce point.
  - *Fait*, `service.ts` : `:197` `uncounted` **sans condition de mode** (seul le poste de l'urne d'un sondage anonyme ouvert
    n'a rien à dire) ; `:171` `closingUndone` sans condition de mode (le témoin d'une clôture défaite reste dit) ; `:572`
    `closeNamed` supprime les bulletins bruts que ce poste tiendrait, **à l'origine, au point et au rejeu** (`dropUncounted` :
    le compteur est gardé, leur nombre reste dit). *Plus strict que la consigne* (« à la clôture nominative reçue ») : la
    clôture faite sur le poste qui tient les bulletins les supprime aussi, et l'écran le dit avant.
  - *Écran* : `src/renderer/features/surveys/messages.ts:93` `uncountedNamedNote` (trois états), `:100`
    `closingUndoneNamedNote`, `:109` `heldBallotsRemovedNote` ; `SurveysTab.tsx:448` et `:453` (phrase choisie selon le mode),
    `:408` (dit avant de clore), `:421` (dit avant de retirer ; vaut aussi pour un brouillon anonyme qui tient des bulletins,
    cas jusque-là muet à la confirmation du retrait), `:399` (ouvrir un sondage nominatif ne supprime aucun bulletin : la
    suppression n'est annoncée et demandée qu'en anonyme).
  - *Contrat* (`src/core/contracts/api/surveys.ts:75` et `:84`) : **commentaires seulement**, aucune forme changée.
    **Migration non touchée : l'empreinte de D3 ne change pas.**
  - *Essais* (`sondages-deux-postes.test.ts`) : `:772` N tient 4 bulletins (8 lignes), A passe en nominatif et ouvre —
    « refused: 1, receivedFailed: 0 », lignes de bulletins identiques avant et après, `uncounted: 4` sur N et `null` sur A ;
    clôture de A reçue sur N : 0 ligne de bulletin, compteur `[{"count":4}]`, `uncounted: 4` sur le sondage clos, aucun
    commentaire de N dans la synthèse ; rouvrir garde ce nombre ; `:803` clôture faite sur N lui-même : mêmes effets ; `:820`
    N avait clos chez lui puis l'équipe passe en nominatif : `closingUndone: true`, `uncounted: 6`, en brouillon puis ouvert.
    Écran : `tests/unit-web/sondages-ecrans.test.ts:334` (textes exacts et branchement). Rouge gardé : « Tests 2 failed |
    28 passed (30) », « messages.uncountedNamedNote is not a function ».
  - **Limites du point 2.** Les bulletins restent sur le poste tant que le sondage nominatif n'est ni clos ni retiré (ouvrir
    de son côté le brouillon nominatif ne les supprime pas) : choix, dit à l'écran. Les phrases de l'écran sont prouvées par
    leur texte et leur branchement dans la source, **pas cliquées** sur le produit construit (aucun parcours e2e en équipe).

  **Point 3 — traçabilité : déjà fait par le commit `eb97581` de la relance 3, vérifié.** Les deux marqueurs
  (« SUITE_COMPLETE », « FIN_CONTROLES ») n'existent plus dans la fiche après la fusion : la relance 3 y a recopié ses décomptes
  (suite complète sur `d91f893` : 27 échoués, 18 642 réussis ; contrôles de fin). Je n'ai rien rejoué de la relance 3 et n'ai
  rien changé à ces lignes. Cette section ne porte aucun marqueur ; ses décomptes sont ceux de mes propres passages.

  **Point 4 — mineurs.**
  - *Réponse refusée par le point, gardée sur le poste qui l'a saisie* : **limite écrite**, non corrigée (le module ne sait pas
    qu'une de ses écritures a été refusée sans lire `sync`). Guide `:458` (liste et synthèse différentes selon le poste) ;
    écran : `SurveysTab.tsx:542`, texte `TEAM_REFUSED_ANSWER_NOTE` (`messages.ts:111`), montré sur tout sondage nominatif
    ouvert ou clos d'un poste inscrit à un point — donc **en permanence en équipe**, pas seulement après un refus. Essai
    d'écran `sondages-ecrans.test.ts:363`. Le fait lui-même reste affirmé par l'essai de la relance 3 (`:474`).
  - *Réponse saisie sur l'ancienne version, acceptée si les clés existent encore* : **limite écrite** (guide `:460`). Vérifié
    par l'essai existant `:474` (la réponse « Ana » est acceptée). Non corrigé : il faudrait que `survey.answer` porte la
    version du questionnaire (contrat), non demandé.
  - *Identifiants illisibles et deux clôtures locales* : **limite écrite** — guide `:580`, commentaire `service.ts:452`
    (limite 3). Deux synthèses, sans signal. **Lu dans le code, non essayé.**
  - *Un seul poste illisible devenu urne* : **limite écrite** — guide `:582`, commentaire `service.ts:452` (limite 4). Le
    sondage ne désigne aucun poste ; seul le compteur local dit alors qui est l'urne. **Lu dans le code, non essayé.**
  - *Événement « Sondage ouvert » avec l'ancien titre local* : **corrigé deux fois, en parallèle** — par le commit `eb97581`
    de la relance 3 et par moi sur `d91f893`, sans le savoir (`service.ts:512` après la fusion, ma ligne gardée). Ce que la
    relance 4 ajoute : l'**essai** `:837`, rouge sur `d91f893` (même sortie : « expected [ { …(2) } ] to deeply equal
    [ { …(2) } ] »), vert ensuite, et la mutation qui le prouve.

  **Texte proposé pour le journal des contrats (D6, `docs/CONTRACTS.md` § 8) — à verser par l'orchestrateur ; il complète les
  trois textes précédents :**
  `| 2026-11-20 | src/core/contracts/api/surveys.ts (relance 4 du chantier SONDAGES : commentaires de Survey.uncounted et Survey.closingUndone ; aucune forme changée) | **Sondage en équipe : aucun geste périmé ne vaut pour l'équipe.** survey.close (sondage nominatif) et survey.remove ne sont acceptés, à l'origine et au point, que pour la révision que l'appelant voyait (refus CONFLICT sinon) ; reçus du point, ils s'appliquent sans ce contrôle. Survey.uncounted et Survey.closingUndone valent quel que soit le mode : un poste qui avait ouvert l'ancienne version anonyme garde ses bulletins dits si l'équipe passe le sondage en nominatif ; la clôture nominative (faite ici ou reçue) supprime les bulletins bruts de ce poste et garde leur nombre. L'événement « Sondage ouvert » d'une ouverture reçue porte le titre que cette ouverture fige. **Limites** : retrait refusé — le sondage reste absent du poste qui l'avait retiré jusqu'à son réalignement ; clôture nominative faite sur la même révision que celle du point pendant qu'un autre poste ouvrait la même version : acceptée (relance 3) ; une réponse refusée par le point reste sur le poste qui l'a saisie ; une réponse saisie sur une ancienne version est acceptée si ses questions existent encore ; identifiants de poste illisibles : deux clôtures locales donnent deux synthèses, et un seul poste illisible n'est l'urne que par son compteur local. |`

  **Non fait, comme demandé** : `backup/**`, `sync/**` (dont `JUDGED_AT_REAPPLY`), D1, D2, D3 (empreinte inchangée), D6 (texte
  proposé seulement), D7 à D9, registre, STATUS, DECISIONS, lecteur OneNote, `.github/`. Aucune exécution GitHub Actions.
  Aucune pull request. Aucun fichier partagé ni passage borné touché, hors ma section du guide.

  **Fichiers modifiés (tous attribués, ou section du guide qui est la mienne)** : `src/backend/modules/surveys/service.ts` ;
  `src/core/contracts/api/surveys.ts` (commentaires) ; `src/renderer/features/surveys/{SurveysTab.tsx,messages.ts}` ;
  `tests/integration/sondages-deux-postes.test.ts` ; `tests/unit-web/sondages-ecrans.test.ts` ;
  `docs/guide/09-reunions-enregistrements.md` (ma section) ; cette fiche.

  **Commandes exécutées (2026-11-20, conteneur Linux, `npm ci --ignore-scripts` d'abord) et décomptes recopiés des sorties**
  - Début : `npm run typecheck` — passe (0 erreur) ; `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` —
    « Verdict : aucun chevauchement trouvé ».
  - Rouges gardés, avant le code :
    - `npx vitest run tests/integration/sondages-deux-postes.test.ts -t "relance 4"` — « Tests 6 failed | 1 passed |
      23 skipped (30) » ;
    - `npx vitest run tests/unit-web/sondages-ecrans.test.ts` — « Tests 2 failed | 28 passed (30) ».
  - Verts, sur l'état final :
    - `npx vitest run tests/integration/sondages-deux-postes.test.ts -t "relance 4"` — « Tests 8 passed | 23 skipped (31) » ;
    - `npx vitest run tests/unit/sondages-*.test.ts tests/unit-web/sondages-*.test.ts tests/unit-web/c2-procedure.test.ts tests/integration/sondages-*.test.ts`
      — « Test Files 1 failed | 11 passed (12) ; Tests 1 failed | 160 passed (161) », joué avant l'ajout de l'essai `:757`
      (un essai de plus ensuite, compté dans la suite complète ci-dessous). Le seul échec est l'essai d'anonymat aligné sur
      D-260 (« export, masquage false: expected true to be false »), **rouge attendu sur cette branche seule** depuis la
      relance 3 (`backup/**` n'y est pas modifié). 152 essais avant la relance ;
    - `node scripts/build.mjs` — « Build terminé » ; puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-creer.spec.ts tests/e2e/sondages-urne.spec.ts tests/e2e/sondages-synthese.spec.ts tests/e2e/sondages-fichier.spec.ts tests/e2e/sondages-relance1.spec.ts tests/e2e/sondages-relance3.spec.ts --trace off`
      — « 7 passed (27.9s) ». Aucun parcours e2e nouveau (les cas de la relance 4 demandent deux postes).
  - Mutations de `service.ts`, une à la fois, fichier restauré après chacune
    (`npx vitest run tests/integration/sondages-deux-postes.test.ts tests/integration/sondages-module.test.ts tests/integration/sondages-fichier.test.ts`,
    49 puis 50 essais) : **8 tuées sur 9, dont une d'abord survivante ; 1 survivante.** Clôture nominative non contrôlée au
    point (1 échoué) ; retrait non contrôlé au point (1) ; `uncounted` tu hors du mode anonyme (3) ; bulletins gardés à la
    clôture nominative (2) ; clôture défaite tue hors du mode anonyme (1) ; ancien titre local dans l'événement (1) ; compteur
    supprimé avec les bulletins à la clôture nominative (2) ; retrait **reçu** contrôlé aussi sur la révision — **d'abord
    survivante** (« Tests 49 passed (49) »), l'essai `:757` a été ajouté, puis tuée (1). **Survivante** : clôture nominative
    **reçue** contrôlée aussi sur la révision (« Tests 49 passed (49) ») — je n'ai trouvé aucun parcours où une clôture reçue
    arrive sur une autre révision locale sans qu'une écriture reçue avant elle ait échoué (les écritures reçues remettent la
    révision du point) ; l'exemption est gardée par cohérence avec `open` et `remove`, **sans essai qui la prouve**. *Non
    mutés* : les écrans (le passage rouge sur les anciens écrans en tient lieu).
  - Suite complète `npx vitest run`, sur l'état final du code : (1 654,22 s ; lancée avant la fusion de `eb97581`, qui n'a changé aucun fichier de code de l'arbre de travail) — « Test Files 13 failed | 1646 passed | 5 skipped (1664) ; Tests 27 failed | 18652 passed | 2 expected fail | 202 skipped (18883) ». Les 27 échecs sont **les mêmes que ceux consignés par la relance 3**, dans les mêmes treize fichiers : 19 du conteneur (lecteur OneNote et moteur absents, connus, non touchés) — `one-wasm-component` (10), `one-wasm-parity` (2), `documents-one` (4), `formats-pieces` (unitaire 1, intégration 1), `formats-matrix` (1) ; 7 dus au chantier, déjà en Demande et laissés à l'orchestrateur — `migrations-frozen` (1, D3), `access.test.ts` (1) et `collab-doc-contrats` (2) (D7), `cal-pret-fichier` (1, D8), `tl2-historique-api` (1) et `w4-1-journal-genres` (1) (D9) ; 1 attendu — `sondages-anonymat` (export, D-260). Aucun échec nouveau. Après ce passage : la fusion et ce journal seulement ; rien n'a été relancé ensuite hors des contrôles de fin.
  - Fin : `npm run typecheck` — passe (0 erreur) ; `npm run lint:boundaries` — « Frontières d’architecture : conformes. » ; `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` — « Verdict : aucun chevauchement trouvé ».

  **Limites de la relance 4**
  - Vérifié sous Linux seulement. Toujours aucun parcours e2e **en équipe** : les points 1 et 2 sont prouvés en intégration
    (deux postes et un point réels), les phrases de l'écran par leur texte et leur branchement.
  - Les limites écrites aux points 1, 2 et 4 ci-dessus, dont deux **lues dans le code et non essayées** (identifiants de poste
    illisibles).
  - Une mutation survivante (ci-dessus).
  - L'événement « Sondage ouvert », « Sondage clos » ou « Sondage retiré » d'un geste local que le point a refusé reste dans
    l'historique du poste concerné (inchangé depuis la relance 3).

  **Décisions ouvertes** : les questions 1 à 10 au propriétaire et les points des relances 1 à 3, inchangés. **À valider par
  la coordination** : (1) la suppression des bulletins bruts à toute clôture nominative, pas seulement à la clôture reçue ;
  (2) la phrase « En équipe : une réponse saisie sur ce poste et refusée… », affichée en permanence sur un sondage nominatif
  d'un poste inscrit (faute de savoir, depuis le module, qu'un refus a eu lieu) ; (3) le poste dont le retrait est refusé
  garde le sondage absent jusqu'à son réalignement : faut-il autre chose ?

- 2026-11-20 (session SONDAGES, **relance 5**) — corrections après la relecture indépendante de la relance 4 (« à corriger »)
  et choix de la coordination (D-260). Poussé sur `claude/sondages`. **La relance 5 est sur la branche, à intégrer** ; à
  vérifier sur le produit assemblé par l'orchestrateur. UC : inchangé (UC-22 en partie ; aucun UC clos).

  **État de départ.** La copie locale de la branche était en retard de douze commits : avancée sans fusion sur
  `origin/claude/sondages` (`116744b`) avant tout travail. `npm ci --ignore-scripts` d'abord (`node_modules` absent).

  **Point 1 (important) — la révision est un compteur, pas une version : corrigé, rouge puis vert.**
  - *Rouge gardé* (essais écrits avant le code du service ; seul le champ `definition` était déjà au contrat, sans contrôle) :
    `npx vitest run tests/integration/sondages-deux-postes.test.ts -t "relance 5"` — « Tests 3 failed | 2 passed |
    31 skipped (36) ». Clôture : attendu « refused: 3, sent: 0 », reçu « refused: 2, sent: 1 » (le point acceptait la clôture
    de N). Retrait : le même écart (le point acceptait le retrait ; la suite de l'essai n'a donc pas été atteinte). Origine :
    « expected 'NOT_FOUND' to be 'CONFLICT' » (aucun refus du sondage vu). Les deux verts d'emblée sont les **gardes** « N n'a
    rien modifié : accepté ».
  - *Contrat* (changement accordé par l'orchestrateur, titulaire unique : ce chantier) —
    `src/core/contracts/api/surveys.ts:157` et `:158` : `survey.close { id, rev, definition? }`,
    `survey.remove { id, rev, definition? }`, **même forme que pour `survey.open`** (`SurveyDefinition` : questionnaire, mode,
    seuil ; `surveyDefinition()` la construit). Principe en tête du fichier (`:12-14`). *La définition entière plutôt qu'une
    empreinte* : la comparaison existante (`sameDefinition`, formes contrôlées par le noyau) est reprise telle quelle, sans
    second calcul à tenir identique entre l'écran et le serveur. **Migration non touchée : l'empreinte de D3 ne change pas.**
  - *Service* (`src/backend/modules/surveys/service.ts`) : `:294` `requireSeen` — refus `CONFLICT`,
    `reason: 'definition_changed'`, phrase `:106` « Ce sondage n’est plus celui que vous aviez à l’écran : son questionnaire,
    son mode ou son seuil a changé entre-temps. Rechargez-le puis recommencez. » ; appelé quand l'appel **n'est pas reçu du
    point** (origine, point, et rejeu local après réalignement) : `:595` clôture nominative, `:670` retrait, `:482` ouverture
    (même contrôle qu'avant, phrase désormais celle-ci), `:559` clôture anonyme **à l'origine**.
  - *Écran* : `src/renderer/features/surveys/SurveysTab.tsx:413` (clore) et `:427` (retirer) envoient
    `definition: surveyDefinition(survey)` — ce que l'écran montre.
  - *Essais* (`tests/integration/sondages-deux-postes.test.ts`, deux postes et un point réels, bloc `:853`) :
    - `:892` **clôture, scénario exact** — N modifie (rév. 1→2), ouvre (→3), clôt avec rév. 3 et son questionnaire ; A modifie
      autrement (→2), ouvre (→3), reçoit une réponse et arrive le premier (l'essai affirme d'abord que N et le point sont tous
      deux à la révision 3). « refused: 3, sent: 0, receivedFailed: 0 » ; sondage **ouvert à la révision 3 sur les trois
      postes**, `survey_defs` égales, N montre le titre de l'équipe et sa réponse ;
    - `:908` **retrait, scénario exact** — « refused: 3, sent: 0 » ; le point et A gardent le sondage ouvert (rév. 3) et sa
      réponse ; N garde le sondage absent, « receivedFailed: 3 » (limite (c) ci-dessous) ;
    - `:924` et `:943` **N n'a rien modifié** : sa clôture, puis son retrait, portent le sondage de l'équipe — « sent: 1,
      refused: 0 », clos à la révision 4 (ou retiré) sur les trois postes ;
    - `:958` à l'origine : clôture et retrait, nominatif et anonyme, avec une autre définition (questionnaire, seuil, mode) —
      refus `CONFLICT`, phrase exacte, rien d'écrit (lignes et bulletins identiques) ; avec la bonne définition : acceptés.
    Écran : `tests/unit-web/sondages-ecrans.test.ts:389` (les deux appels envoient la définition).
  - **Limites du point 1.**
    - `definition` est **facultative**, comme pour `survey.open` : un appel direct sans elle n'est jugé que sur la révision
      (l'écran l'envoie toujours). La rendre obligatoire pour les trois méthodes est plus strict ; **non fait** (question
      restée ouverte depuis la relance 3, tous les appels directs des essais devraient la joindre). À trancher.
    - Clôture d'un sondage **anonyme** : contrôlée à l'origine seulement. Au point, `survey.recordClosing` ne porte pas la
      définition ; elle y est jugée par le poste de l'urne, que le point ne désigne que s'il a accepté l'ouverture de ce
      poste, donc sa définition (commentaire `service.ts:556-558`). **Lu dans le code, non essayé à part.** Reste le cas déjà
      écrit des postes à l'identifiant illisible.
    - Le cas de la relance 3 (deux postes ouvrent **la même version**, l'un clôt avant de se synchroniser) reste accepté :
      même révision **et** même questionnaire, le poste a bien vu ce sondage (essai `:642`, inchangé et vert).
    - Rejeu après réalignement (`JUDGED_AT_REAPPLY`, zone SD, non touché) : lu sur la branche d'assemblage distante — il rejoue
      « sans source » ; `requireSeen` s'applique alors (l'appel n'est pas « reçu du point »). **Non essayé ici** : la liste ne
      contient pas les méthodes des sondages sur cette branche.

  **Point 2 (mineur M1) — phrase fausse après clôture puis réouverture d'un sondage nominatif : corrigé, par la présence de
  lignes brutes ; rouge puis vert.**
  - *Rouges gardés* : `npx vitest run tests/unit-web/sondages-ecrans.test.ts` — « Tests 2 failed | 31 passed (33) »
    (« expected 'Ce poste tient 3 bulletins déposés qu…' to be '3 bulletins anonymes déposés sur ce p…' », et le branchement) ;
    `npx vitest run tests/integration/sondages-deux-postes.test.ts -t "M1"` — « Tests 1 failed | 36 skipped (37) »,
    « expected [ 'open', 3, undefined, 3 ] to deeply equal [ 'open', 3, true, 3 ] ».
  - *Fait* : `Survey.uncountedRaw` (contrat `surveys.ts:88`, **champ de lecture nouveau**, un booléen : reste-t-il des
    bulletins bruts non comptés sur ce poste ; ni contenu ni nombre de lignes) ; service `:206` et `:239` ; phrase
    `src/renderer/features/surveys/messages.ts:97` (`uncountedNamedNote(n, état, raw)` : sans bulletin brut, « Ces bulletins
    ont été supprimés de ce poste à une clôture précédente du sondage : il n’en reste que le nombre. La synthèse ne les
    contient pas. ») ; écran `SurveysTab.tsx:387` (`heldRaw` : « seront supprimés » n'est dit, à la clôture et au retrait, que
    s'il reste des bulletins bruts) et `:457`.
  - *Essais* : écran `tests/unit-web/sondages-ecrans.test.ts:373` (textes exacts, branchement dans la source) ; deux postes
    `sondages-deux-postes.test.ts:985` (avant la clôture : nombre 3, `uncountedRaw` vrai, 3 lignes ; clos : 3, faux, 0 ligne ;
    rouvert : 3, faux, 0 ligne ; poste retenu : rien à dire).
  - *Limite* : essai d'écran par texte et branchement, **pas cliqué** sur le produit construit (le cas demande deux postes).

  **Point 3 — choix de la coordination (D-260) : appliqués, écrits au guide 09 (ma section) et ici.**
  - (a) **Bulletins bruts supprimés à toute clôture nominative, locale ou reçue, leur nombre gardé ; la confirmation le dit
    avant.** Déjà le comportement depuis la relance 4 (`service.ts:602`, `dropUncounted`) ; confirmé par le nouvel essai
    `:985`. Guide `docs/guide/09-reunions-enregistrements.md:586`.
  - (b) **La phrase « En équipe : une réponse saisie sur ce poste et refusée… » reste affichée en permanence** sur un sondage
    nominatif (ouvert ou clos) d'un poste inscrit : `SurveysTab.tsx:546`, garde `sondages-ecrans.test.ts:395`. **Limite
    écrite** (guide `:482`) : elle ne dit pas qu'un refus a eu lieu ; en attendant que la synchronisation dise les refus par
    objet.
  - (c) **Le poste dont le retrait est refusé garde le sondage absent jusqu'à son réalignement** : limite écrite (guide
    `:474`), affirmée par les essais `:908` (relance 5) et `:720` (relance 4).

  **Point 4 — traçabilité : fait.** En-tête de la fiche (État) : « relances 1 à 4 intégrées dans l'assemblage D-260 ;
  relance 5 sur la branche, à intégrer ». Export : résultat attendu 12, « Pièges », demande D2 et la limite de la restitution
  initiale disent maintenant que les bulletins ne sortent que dans la sauvegarde complète, jamais dans un export. Libellé
  « Sondage » au Journal : demande D9 et la limite initiale disent qu'il est posé par l'orchestrateur. **Ce que je n'ai pas pu
  vérifier** : ces trois faits (intégration D-260, exclusion de l'export, libellé) sont dits par la consigne ; la branche
  d'assemblage distante lue ce jour (`claude/scr-integration`, `974199a`) ne porte pas encore D-260. Les sections datées des
  relances 1 à 4 ne sont pas réécrites.

  **Point 5 — texte proposé pour le journal des contrats (D6, `docs/CONTRACTS.md` § 8) — à verser par l'orchestrateur, non
  versé ; il complète les quatre textes précédents :**
  `| 2026-11-20 | src/core/contracts/api/surveys.ts (relance 5 du chantier SONDAGES : survey.close { id, rev, definition? } ; survey.remove { id, rev, definition? } ; Survey.uncountedRaw) | **La révision d'un sondage est un compteur, pas une version.** Deux postes qui modifient chacun le brouillon puis l'ouvrent arrivent au même numéro avec deux questionnaires. survey.close et survey.remove portent donc, comme survey.open, le sondage que l'appelant voyait (definition : questionnaire, mode, seuil ; surveyDefinition() ; l'écran l'envoie toujours). Quand l'appel n'est pas reçu du point (origine, point, rejeu local), il n'est accepté que si la révision ET cette définition sont celles du sondage ; sinon refus CONFLICT, details.reason « definition_changed », phrase « Ce sondage n’est plus celui que vous aviez à l’écran… ». Reçus du point, clôture et retrait s'appliquent sans ce contrôle. Sans definition (appel direct), seule la révision est contrôlée. Survey.uncountedRaw (lecture, booléen) : des bulletins bruts non comptés sont-ils encore sur ce poste — Survey.uncounted, lui, est un nombre gardé après leur suppression. Toute clôture nominative, locale ou reçue, supprime ces bulletins bruts et garde leur nombre (D-260). **Limites** : definition facultative ; clôture anonyme contrôlée à l'origine seulement (au point, survey.recordClosing est jugée par le poste de l'urne) ; retrait refusé — le sondage reste absent du poste qui l'avait retiré jusqu'à son réalignement ; la phrase « En équipe : une réponse saisie sur ce poste et refusée… » est affichée en permanence, faute de refus dits par objet. |`

  **Non fait, comme demandé** : `backup/**`, `sync/**` (dont `JUDGED_AT_REAPPLY`), D1, D2, D3 (empreinte inchangée), D6 (texte
  proposé seulement), D7 à D9, registre, STATUS, DECISIONS, lecteur OneNote, `.github/`. Aucune exécution GitHub Actions.
  Aucune pull request. Aucun fichier partagé ni passage borné touché, hors ma section du guide. **La suite complète n'a pas
  été jouée** (consigne : l'orchestrateur la joue sur le produit assemblé).

  **Fichiers modifiés (tous attribués, ou section du guide qui est la mienne)** : `src/core/contracts/api/surveys.ts` ;
  `src/backend/modules/surveys/service.ts` ; `src/renderer/features/surveys/{SurveysTab.tsx,messages.ts}` ;
  `tests/integration/sondages-deux-postes.test.ts` ; `tests/unit-web/sondages-ecrans.test.ts` ;
  `docs/guide/09-reunions-enregistrements.md` (ma section) ; cette fiche.

  **Commandes exécutées (2026-11-20, conteneur Linux, `npm ci --ignore-scripts` d'abord) et décomptes recopiés des sorties**
  - Début : `npm run typecheck` — passe (0 erreur) ; `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` —
    « Verdict : aucun chevauchement trouvé ».
  - Rouges gardés, avant le code :
    - `npx vitest run tests/integration/sondages-deux-postes.test.ts -t "relance 5"` — « Tests 3 failed | 2 passed |
      31 skipped (36) » ;
    - `npx vitest run tests/unit-web/sondages-ecrans.test.ts` — « Tests 2 failed | 31 passed (33) » ;
    - `npx vitest run tests/integration/sondages-deux-postes.test.ts -t "M1"` — « Tests 1 failed | 36 skipped (37) ».
  - Verts, sur l'état final du code :
    - `npx vitest run tests/unit-web/sondages-ecrans.test.ts tests/integration/sondages-deux-postes.test.ts` — « Test Files
      2 passed (2) ; Tests 70 passed (70) » (écrans 33, deux postes 37) ;
    - essais du chantier et gardes de contrat qui citent `surveys` (`grep -rl "surveys" tests/unit` rend les quatre fichiers
      `tests/unit/sondages-{modele,fichier,style,synthese}.test.ts`, aucun autre) :
      `npx vitest run tests/integration/sondages-*.test.ts tests/unit-web/sondages-*.test.ts tests/unit/sondages-{modele,fichier,style,synthese}.test.ts`
      — « Test Files 1 failed | 10 passed (11) ; Tests 1 failed | 166 passed (167) ». Le seul échec est l'essai d'anonymat
      aligné sur D-260 (« export, masquage false: expected true to be false »), **rouge attendu sur cette branche seule**
      depuis la relance 3 (`backup/**` n'y est pas modifié) ;
    - `npx vitest run tests/unit-web/c2-procedure.test.ts` (citations du guide) — d'abord « Tests 1 failed | 3 passed (4) » :
      j'avais cité entre « » la phrase du refus, qui est un texte du serveur et non de l'écran ; citation retirée du guide,
      puis « Tests 4 passed (4) » ;
    - `node scripts/build.mjs` — « Build terminé » ; puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sondages-creer.spec.ts tests/e2e/sondages-urne.spec.ts tests/e2e/sondages-synthese.spec.ts tests/e2e/sondages-fichier.spec.ts tests/e2e/sondages-relance1.spec.ts tests/e2e/sondages-relance3.spec.ts --trace off`
      — « 7 passed (26.0s) ». Aucun parcours e2e nouveau (les cas de la relance 5 demandent deux postes).
  - Mutations de `service.ts`, une à la fois, fichier restauré après chacune
    (`npx vitest run tests/integration/sondages-deux-postes.test.ts tests/integration/sondages-module.test.ts`, 51 essais) :
    **5 tuées sur 5.** Clôture nominative sans contrôle du sondage vu (2 échoués) ; retrait sans ce contrôle (2) ; clôture
    anonyme à l'origine sans ce contrôle (1) ; `uncountedRaw` toujours vrai (1) ; `requireSeen` qui ne compare rien (4).
    *Non mutés* : les écrans (les passages rouges sur les anciens écrans en tiennent lieu).
  - Fin : `npm run typecheck` — passe (0 erreur) ; `npm run lint:boundaries` — « Frontières d’architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier SONDAGES` — « Bloquants nouveaux (0) », « Bloquants déjà
    connus (registre) (0) », « À examiner par la revue (0) », « Verdict : aucun chevauchement trouvé ».

  **Limites de la relance 5**
  - Vérifié sous Linux seulement. Toujours aucun parcours e2e **en équipe** : le point 1 est prouvé en intégration (deux postes
    et un point réels), les phrases de l'écran par leur texte et leur branchement.
  - Les limites écrites aux points 1 à 3 ci-dessus (définition facultative ; clôture anonyme jugée au point par le poste de
    l'urne, non essayé à part ; retrait refusé ; phrase permanente ; rejeu après réalignement non essayé ici).
  - La mutation survivante de la relance 4 (clôture nominative **reçue** contrôlée aussi) n'a pas été reprise.
  - Suite complète non jouée dans cette relance ; les sept essais d'autres chantiers en Demande (D3, D7 à D9) restent rouges
    sur cette branche seule.

  **Décisions ouvertes** : les questions 1 à 10 au propriétaire, inchangées. **À valider par la coordination** : (1) faut-il
  rendre `definition` obligatoire pour `survey.open`, `survey.close` et `survey.remove` ; (2) le champ de lecture nouveau
  `Survey.uncountedRaw` (non demandé mot pour mot : c'est la façon retenue de « distinguer par la présence de lignes
  brutes »).

### 2026-11-26 — annonce P-6 de la coordination (D-272, SONDAGES-REUNIONS, demande SR-D8)

Passage borné accordé à SONDAGES-REUNIONS (zone `surveys` prêtée pour la tranche, SR-D2) sur
`src/renderer/features/surveys/SurveysTab.tsx` : mot `export` devant `NewSurveyDialog` et `EntryForm`, propriétés facultatives
(réunion, titre, note ; nom et compte relié de départ) et leur emploi, pour que le panneau de la réunion n'en garde qu'une
forme (règle CH-12) ; sans ces propriétés, l'onglet « Sondages » se comporte exactement comme aujourd'hui, ses essais verts sans
modification. Relance 1 de SONDAGES-REUNIONS, point 2 ; la zone revient à SONDAGES à l'intégration. *(Orchestrateur, moment A, D-272.)*
