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

## Corrections de la relecture du moment A (prévalent sur le texte ci-dessus) *(Orchestrateur, moment A, D-282.)*

Relecture indépendante (niveau 3, Fable 5.2) : « prête avec corrections » ; contrôle automatique : aucun chevauchement.

- **C1 (T3, T4) — fichiers communs en plus de `descriptors/index.ts`**, attribués aux deux tranches, intégration **T3 puis T4** :
  `tests/unit-web/connectors-source-form.test.ts` (nombre de descripteurs l. ~251 et son titre l. ~244, listes l. ~69 et ~77-78) ;
  `tests/unit/connectors-verification.test.ts` (liste exacte du catalogue l. ~136-157, une ligne par entrée nouvelle) ;
  `docs/guide/12-connecteurs-assistants.md` (tableau l. ~10-11, une ligne par outil ; déjà attribué à T1 pour une phrase :
  intégration **T1, puis T3, puis T4** pour ce fichier).
- **C2 (T3, T4)** : ne pas « séparer GitHub de GitLab » : **ajouter une entrée `github`** dans `src/core/connectors/catalog/github.ts` ;
  l'entrée combinée `github-gitlab` garde son identifiant et son état « conçu » (`tests/unit/connectors-contract.test.ts` l. ~96-100,
  précédent CONN-S3a) ; corriger le commentaire l. ~2-4. Pour T4, `src/core/connectors/catalog.ts` demande deux lignes (import
  l. ~24-36 et liste l. ~130-136).
- **C3 (T1)** : `linkKeyMismatch` (clé présente mais d'un autre identifiant) : réinitialisation permise, clé présente gardée ; essai et
  défaut nommé à écrire (fiche CF l. ~4906-4908, « non sondé »). Refus nommés et essayés : clé lisible → `linkKeyPresent` ; coffre
  verrouillé → refus ; aucun coffre → rien de changé ; `rev` ancienne → `CONFLICT`. La méthode entre aussi dans `CONNECTION_BY_ID`
  de `src/backend/modules/connectors/access.ts` (l. ~30-41), sinon la cible d'accès n'est pas résolue.
- **C4 (T1)** : l'historique et la trace ne portent ni clé, ni identifiant de clé, ni empreinte, ni valeur reçue (essai) ; l'action
  réutilise `updated` ; `action-labels.ts` n'est pas touché.
- **C5 (registre, coordination)** : `cf-fin-t1` (ex `cf-CF-Tb`) passe avant `sd-FUITE-PC` dans la file de `recovery-fields.ts`, par
  passage étroit annoncé (une ligne de classement ; précédents D-152, D-233) ; son rang dans la file de `catalog.ts` est venu.
  Lignes de fonctions « prévu » ajoutées : `UC39.reinitialiser-comparaison`, `UC39.github`, `UC39.glpi` (responsable CF-FINALISATION).

## Annonces P-6 (2026-12-05) *(Orchestrateur, moment A, D-282.)*

- À EQUIPE-DROITS : une ligne `a(...)` de niveau administrateur (`nature 'admin'`, comme `connectors.setSecret`, `clearSecret`,
  `setPolicy`) ajoutée à `src/core/access/catalog.ts` pour `connectors.rekeyLinks` (CF-FINALISATION T1) ; aucun droit élargi.
- À SD : une ligne de classement `station(STATION_CONNECTION)` ajoutée à `src/backend/modules/sync/recovery-fields.ts` pour
  `connectors.rekeyLinks` (comme `setPolicy`), par passage étroit avant `sd-FUITE-PC`.

## Journal

### T4 — GLPI

**Note de livraison (2026-12-05, session T4, branche `claude/cf-fin-t4`).**

- **Résultat vérifié — étape 0** : `docs/chantiers/CONN-GLPI.md`. L'API historique de GLPI (`apirest.php`) exige une ouverture de
  session (`initSession`, `Authorization: user_token …`, `App-Token` facultatif) puis l'en-tête `Session-Token` sur toute autre
  adresse ; l'API v2 (GLPI 11 et suivants) exige un jeton OAuth2 à secret de client. Le moteur des sources REST
  (`descriptor.ts`, `remote.ts`, `sources/rest.ts`, `paging.ts`) n'envoie qu'un secret du coffre tel quel et refuse `oauth2` :
  **non exprimable sans changer le contrat du descripteur ni le moteur** (écarts E1 à E6 de la note ; pagination `range` aussi
  absente).
- **Arrêt conforme à la consigne** : aucun descripteur, aucune entrée de catalogue, aucun serveur simulé, aucun essai ; aucune ligne
  de `descriptors/index.ts`, `catalog.ts`, `connectors-source-form.test.ts`, `connectors-verification.test.ts` ni du guide 12 n'est
  touchée par T4 (C1 sans objet pour T4 ; l'ordre d'intégration T1, T3 n'attend plus rien de T4 hormis cette note et ce journal).
- **UC** : UC-39 (GLPI : non couvert ; étude seulement). **Fichiers modifiés** : `docs/chantiers/CONN-GLPI.md` (nouveau), cette
  sous-section du journal.
- **Vérifications exécutées** : lecture du moteur sur `8af52b1` ; documentation et code de GLPI consultés (dépôt
  `glpi-project/glpi`) ; recherche de travaux existants (aucune occurrence dans `src/`, aucune branche distante ni commit citant
  GLPI) ; `node scripts/controle/check-overlaps.mjs --statique --chantier CF-FINALISATION` au début et à la fin : « aucun
  chevauchement trouvé ». Typecheck, frontières, vitest, construction et e2e **non lancés** : aucun code n'a été écrit.
- **Licences** : rien d'ajouté ; GLPI (licence GPL) ne serait qu'un serveur appelé par HTTP, jamais du code incorporé.
- **Décisions ouvertes (propriétaire)** : voie A (étape d'ouverture de session et pagination `range` dans le moteur, niveau 3), B
  (OAuth2 de l'API v2), C (profil d'import par fichier, hors zone CF), D (pas de GLPI dans cette version) ; version de GLPI
  installée (O-G1), API et `App-Token` activés (O-G2). **Choix de la session, à confirmer** : recommander C d'abord, puis A selon la
  version ; l'entrée GLPI reste absente du catalogue (état le plus prudent et réversible). La fonction `UC39.glpi` reste « prévu »
  au registre (non touché).
