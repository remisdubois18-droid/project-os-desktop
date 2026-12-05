# CF-FINALISATION — Connecteurs : sortie « Réinitialiser la comparaison », GitHub et GLPI en lecture, clôture des familles

- Chantier inscrit le 2026-12-05 par la coordination (D-282 : finaliser les anciens chantiers actifs) ; reprend les restes du chantier
  CF (familles de connecteurs, session de domaine du 2026-10-20), d'après son bilan de reprise
  `docs/chantiers/bilans-2026-12-05/CF.md` (lecture seule) ; passage CH-309. CF est clos à cette inscription : sa zone et ses restes
  passent ici. *(Orchestrateur, moment A, D-282.)*

## Lancement (moment A, ORCH)

- Trois tranches **en parallèle** (fichiers disjoints, sauf une ligne de `src/core/connectors/descriptors/index.ts` partagée par T3
  et T4 : **intégration l'une après l'autre**, T3 d'abord) : **T1** (niveau 3, Fable 5.2, effort moyen : coffre et secrets),
  **T3** (niveau 1, Opus 5.5, effort moyen), **T4** (niveau 1, Opus 5.5, effort moyen). Branches `claude/cf-fin-t1`,
  `claude/cf-fin-t3`, `claude/cf-fin-t4`, parties de `claude/orch-sauvegarde`. **UC** : UC-39. Passage **CH-309**.
  *(Orchestrateur, moment A, D-282.)*
- **Au début et à la fin** de chaque tranche : `node scripts/controle/check-overlaps.mjs --statique --chantier CF-FINALISATION`.
- **Pas maintenant** : T2 (CF-R, proxy et certificats du système : après le choix DT-2 et l'ordre avec AP sur `types.ts`) ; T5
  (clôture documentaire : après les réponses du propriétaire Q1 à Q6 du bilan) ; tout ce qui touche les droits (CF-G : en pause,
  D-275, D-282) ou la synchronisation (CF8, CF-WK, CF-RC, CF-W, CF-W2 : en pause). *(Orchestrateur, moment A, D-282.)*

## Décisions de la coordination (D-267, au plus prudent, réversibles)

- **Abandonnés pour cette version** : CF7 (lecture des références Git, facultatif), CF-E1c, CF-XC (connecteurs à code : les
  extensions à code sont fermées sous Windows et macOS, REV-IA-5 a). **O-1 fermée** : les outils sont choisis par le propriétaire
  (D-39, D-43, D-44, D-253). GitHub et GLPI sont des cibles déjà décidées (D-39) : lancées ici.
- **T1** : la réinitialisation est une action **réservée à l'administrateur** (ligne de `catalog.ts`, genre `a(...)`), précédée d'une
  **confirmation** ; un lien en conflit après la réinitialisation est **arbitré** par la personne (jamais un écrasement silencieux) ;
  la réinitialisation ne tire pas de clé : elle efface une entrée illisible et repart d'une clé neuve (fiche CF, vague 3, point 5).
- **Questions au propriétaire** (bilan § 4, Q1 à Q6 : annuaire, wiki, Google, écriture dans l'outil, ajout d'un outil, recette
  Windows payante) : posées par la coordination ; rien ici n'en dépend.

## Fichiers attribués

- **T1 — CF-Tb « Réinitialiser la comparaison »** : `src/backend/modules/connectors/service.ts` (analyse refusée quand la clé de
  comparaison manque ou est illisible, l. ~438-476, et la méthode nouvelle), `src/backend/modules/connectors/index.ts` (gestionnaire
  `connectors.rekeyLinks`), `src/backend/modules/connectors/access.ts` (si la décision de la méthode y vit),
  `src/core/connectors/spreadsheet.ts` (base `rekeyed`, lue seulement avec une empreinte, près de la l. 334),
  `src/renderer/features/connectors/SyncPanel.tsx` (sortie à l'écran) ; **passages bornés annoncés (P-6)** :
  `src/core/contracts/api/connectors.ts` (`connectors.rekeyLinks` : entrée près de la l. ~336, résultat près de la l. ~716, sans
  dernière synchronisation), `src/core/access/catalog.ts` (une ligne `a(...)` près des lignes `connectors.*`, l. ~658-666),
  `src/backend/modules/sync/recovery-fields.ts` (une ligne de classement près des lignes `connectors.*`, l. ~252-260 ; zone SD en
  pause : classement seulement) ; essais nouveaux `tests/integration/connectors-reinitialiser-comparaison.test.ts`,
  `tests/unit-web/connectors-reinitialiser-comparaison.test.ts`, `tests/e2e/connectors-reinitialiser-comparaison.spec.ts` ;
  `docs/CONTRACTS.md` (une ligne § 8) ; `docs/guide/12-connecteurs-assistants.md` (une phrase) ; ce journal.
- **T3 — GitHub en lecture (github.com et GitHub Enterprise Server)** : `src/core/connectors/descriptors/github.ts` (nouveau), une
  ligne d'import et d'enregistrement dans `src/core/connectors/descriptors/index.ts`, `src/core/connectors/catalog/github.ts` (séparer
  GitHub de GitLab, corriger le commentaire périmé l. 2-4), `tests/helpers/simulated/rest-profiles/github.ts` (nouveau),
  `tests/integration/connectors-github.test.ts` (nouveau), `tests/e2e/conn-github.spec.ts` (nouveau), ce journal.
- **T4 — GLPI** : `docs/chantiers/CONN-GLPI.md` (nouveau, note de faisabilité, étape 0) ; si faisable :
  `src/core/connectors/descriptors/glpi.ts` et `src/core/connectors/catalog/glpi.ts` (nouveaux), une ligne d'import dans
  `src/core/connectors/catalog.ts`, une ligne dans `src/core/connectors/descriptors/index.ts`,
  `tests/helpers/simulated/rest-profiles/glpi.ts`, `tests/integration/connectors-glpi.test.ts`, `tests/e2e/conn-glpi.spec.ts`
  (nouveaux), ce journal.

## Travail

### T1 (niveau 3)

1. Constat de départ [vérifié par lecture, `origin/main` `c08da9a7e`] : quand la clé de comparaison d'une connexion manque ou est
   illisible dans le coffre, le service refuse toute analyse (`service.ts` l. ~438-476, messages « autre session ou autre poste »,
   « coffre créé, migré ou retiré ») ; l'écran ne propose aucune sortie (`linkKey` absent de `src/renderer`). Une connexion Redmine
   peut ainsi rester bloquée sans issue. Construction : la fiche CF, § 3.5 (CF-Tb) et la vague 3 (§ 2.20), en tenant compte des
   décisions ci-dessus.
2. Essais **rouges d'abord**, chacun avec son défaut nommé (les treize défauts de la fiche, § 3.5) : intégration (clé effacée →
   refus ; réinitialisation par un administrateur → analyse de nouveau possible, liens repris en empreinte neuve, conflit rendu à
   arbitrer ; refusée à un compte non administrateur, refus inscrit) ; unit-web (sortie et confirmation à l'écran) ; e2e sur le
   Redmine simulé (clé effacée, refus, réinitialisation, conflit arbitré). **Mutations** : réinitialisation sans confirmation ;
   écrasement d'un lien en conflit ; action permise hors administrateur.
3. Vérifications : `npm run typecheck`, `npm run lint:boundaries`, vitest un à la fois (`connectors*`, `recovery-fields-inventory`,
   `connectors-acces-realignement`, `access*`, `acces-fuites-*`), `node scripts/build.mjs`, puis
   `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/connectors-reinitialiser-comparaison.spec.ts tests/e2e/connectors-sources.spec.ts`.

### T3 (niveau 1)

1. **Étape 0, faisabilité** avec le moteur des sources REST actuel (`src/core/connectors/descriptor.ts`, `paging.ts`,
   `sources/rest.ts` : pagination `link-header`, jeton Bearer) ; **arrêt** et note au journal si un contrat doit changer.
2. Descripteur en lecture seule des tickets d'un dépôt (sur le modèle de `descriptors/gitlab.ts`) ; serveur simulé dans
   `rest-profiles/github.ts` (modèle `rest-profiles/gitlab.ts`) ; entrée de catalogue séparée de GitLab.
3. Essais **rouges d'abord**, défauts nommés : demandes de fusion non écartées ; deuxième page ignorée ; jeton envoyé hors de
   l'origine ou suivi en redirection ; chemin d'API d'Enterprise faux. Vérifications : typecheck, `lint:boundaries`, vitest
   (`connectors-github`, `connectors-gitlab`, `connectors-usage-guard-*`, `connectors-verification`), build, e2e
   `conn-github.spec.ts` et `connectors-sources.spec.ts`.

### T4 (niveau 1)

1. **Étape 0, note de faisabilité** `docs/chantiers/CONN-GLPI.md` : l'API REST de GLPI ouvre d'abord une session ; le moteur
   actuel sait-il l'exprimer sans changer de contrat ? Licence de toute bibliothèque citée (pas de GPL ni d'AGPL dans le produit ;
   GLPI lui-même n'est qu'un serveur appelé). **Arrêt** si l'ouverture de session n'est pas exprimable : un chantier sur le moteur
   serait une décision du propriétaire.
2. Si faisable : descripteur et entrée de catalogue, serveur simulé, essais rouges d'abord comme T3 ; vérifications comme T3 avec
   `conn-glpi.spec.ts`.

**Jamais** (toutes tranches) : le registre, `.github/`, un fichier des droits hors de la ligne de `catalog.ts` permise à T1,
`src/backend/modules/sync/**` hors de la ligne de classement de T1, une dépendance GPL ou AGPL.

## Journal
