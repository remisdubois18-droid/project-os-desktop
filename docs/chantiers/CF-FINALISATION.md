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

### T3 — GitHub en lecture

#### Étape 0 — faisabilité (2026-12-05, session T3)

- **Résultat vérifié par lecture du code** (`src/core/connectors/descriptor.ts`, `paging.ts`, `rate-limit.ts`,
  `src/backend/modules/connectors/sources/rest.ts`, `remote.ts`, `src/core/providers/transport.ts`) : **aucun contrat ne change**.
  Le moteur actuel exprime tout ce que demande la lecture des tickets d'un dépôt GitHub :
  - jeton `Authorization: Bearer …` (`auth: ['bearer']`, sans `tokenHeader`), accepté par GitHub pour les jetons classiques et
    à portée fine ;
  - pagination `link-header` (RFC 8288) : l'adresse `rel="next"` est suivie **telle que rendue** (GitHub la donne sous la forme
    `…/repositories/<id>/issues?page=2`, chemin différent de la première page) ; l'échange la contrôle avant l'envoi (même
    origine, sous le chemin de base terminé par « / ») : vrai pour `https://api.github.com/` comme pour
    `https://<instance>/api/v3/` ;
  - demandes de fusion écartées par `records.skipIf: ['/pull_request']` (GitHub rend les demandes de fusion dans la liste des
    tickets, avec une clé `pull_request`) ; un enregistrement écarté compte pour la page (`records + skipped`), donc une page
    faite seulement de demandes de fusion n'arrête pas la lecture ;
  - redirections jamais suivies (`redirect: 'manual'`, refus lisible) ; quota GitHub (`403` ou `429` avec
    `X-RateLimit-Remaining: 0`, `X-RateLimit-Reset` en secondes depuis 1970) déjà lu par `rate-limit.ts` ;
  - en-têtes fixes permis par le schéma : `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`,
    `User-Agent` (exigé par GitHub ; valeur générique, sans donnée personnelle).
- **Proposition retenue (choix de la session, à confirmer)** : un seul descripteur `github-repo-issues` pour github.com et
  GitHub Enterprise Server ; l'adresse de base saisie est la racine de l'API (`https://api.github.com`, ou
  `https://<instance>/api/v3` pour Enterprise Server) et le chemin du descripteur est relatif (`repos/{owner}/{repo}/issues`) :
  aucun `/api/v3` codé, aucune adresse de github.com dans le chemin. Les tickets GitHub n'ont pas d'échéance : aucune colonne
  « Échéance » n'est proposée (l'échéance d'un jalon n'est pas celle du ticket).

#### Essais rouges d'abord (2026-12-05, session T3)

- Essais écrits avant le descripteur : `npx vitest run tests/integration/connectors-github.test.ts` → **rouge** (module
  `descriptors/github` absent). Puis, descripteur écrit, chaque défaut nommé rejoué par **mutation locale non gardée** (fichier
  rendu à l'identique après chaque essai, `git diff` vide) :
  - **D1 demandes de fusion non écartées** (`skipIf` retiré) → 3 essais rouges sur 13 ;
  - **D2 deuxième page ignorée** sous la forme `…/repositories/<id>/issues` (pagination `next-page-header` au lieu de
    `link-header`) → 5 rouges ;
  - **D3 jeton envoyé hors de l'origine** (contrôle d'origine de `allowedUrl` neutralisé dans `remote.ts`) → 1 rouge ; **jeton
    suivi en redirection** (`redirect: 'follow'` dans `transport.ts`) → 1 rouge ; ces deux fichiers, hors de T3, ont été remis
    par `git checkout` aussitôt, jamais validés ;
  - **D4 chemin d'Enterprise faux** (`api/v3` codé dans le chemin) → 8 rouges.

#### Note de livraison T3 (2026-12-05)

- **UC couverts** : UC-39 (fonction `UC39.github`, cible D-39) : tickets d'un dépôt GitHub en lecture seule, github.com et
  GitHub Enterprise Server — **testé sur serveur simulé** seulement, aucun GitHub réel essayé, jamais « vérifié ».
- **Fichiers** : `src/core/connectors/descriptors/github.ts` (nouveau, `github-repo-issues` v1) ;
  `src/core/connectors/descriptors/index.ts` (une ligne d'import, un élément de liste) ; `src/core/connectors/catalog/github.ts`
  (entrée `github` ajoutée, « testé sur serveur simulé » ; entrée `github-gitlab` gardée, « conçu » ; commentaire corrigé) ;
  `tests/helpers/simulated/rest-profiles/github.ts`, `tests/integration/connectors-github.test.ts`,
  `tests/e2e/conn-github.spec.ts` (nouveaux) ; fichiers communs C1 : `tests/unit-web/connectors-source-form.test.ts` (liste et
  nombre de descripteurs : dix), `tests/unit/connectors-verification.test.ts` (ligne `github`),
  `docs/guide/12-connecteurs-assistants.md` (une ligne du tableau) ; ce journal. **Aucun contrat changé.**
- **Vérifications exécutées** : `npm run typecheck` (0) ; `npm run lint:boundaries` (« conformes ») ; vitest un fichier à la
  fois, tous verts : `connectors-github` 13/13, `connectors-gitlab` 9/9, `connectors-usage-guard-{carddav,catalogue,feed,git,ldap}`,
  `connectors-verification` 47/47, `connectors-contract` 8/8, `connectors-source-form` 18/18, et les essais qui énumèrent le
  catalogue ou les descripteurs (`connectors-{openproject,azure-devops-server,redmine,policy,descriptor-source}`,
  `conn-jt-jira`, `conn-jt2-trello`, `conn-jt2-relance1`, `conn-jt2-cle-jeton`, `providers-familles`, `providers-textes`,
  `conn-m365-core`, `mineurs-passe-v11`) ; `node scripts/build.mjs` (terminé) ;
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/conn-github.spec.ts` (1 réussi : parcours Enterprise Server
  sous `/api/v3`, 2 pages, demandes de fusion écartées, application, relance sans doublon) et
  `tests/e2e/connectors-sources.spec.ts` (2 réussis). `node docs/guide/verifier-guide.mjs` : sortie identique avant et après
  la ligne ajoutée (écarts antérieurs, hors de T3 : `04-projets-vues.md`, référence `a7e7ec32`). Contrôle statique des
  chevauchements au début et à la fin : « aucun chevauchement trouvé ».
- **Choix de la session, à confirmer** (prudents et réversibles) : un seul descripteur pour github.com et Enterprise Server,
  racine de l'API saisie (`https://api.github.com` proposée ; `…/api/v3` pour Enterprise Server), chemin relatif ; famille
  « Développement » avec « Gestion de projet » en famille couverte (`alsoFamilies`) ; pas de colonne « Échéance » ni
  « Description » ; colonne « Statut » non reliée d'office (valeurs `open` / `closed` à faire correspondre par la personne) ;
  `state=all` par défaut ; en-tête `User-Agent: ProjectOS-Desktop` (générique, exigé par GitHub).
- **Limites** : serveur simulé écrit d'après la documentation publique, aucun compte réel (essai réel : au propriétaire,
  bilan § 3.K) ; un dépôt renommé (301) est refusé, jamais suivi : la personne corrige le nom ; un ticket transféré vers un
  autre dépôt se lirait comme nouveau ; quota GitHub lu par le moteur existant (une attente de 10 s au plus) ; réseau
  d'entreprise (proxy, certificats) : tranche T2, non faite ; Windows non essayé.
- **Intégration** : T3 avant T4 sur `descriptors/index.ts`, `connectors-source-form.test.ts`, `connectors-verification.test.ts`
  et le guide 12 (après T1 pour ce dernier). Rien n'est « terminé » avant l'intégration vérifiée sur le produit assemblé.
- **Ouvert** : passage de la ligne `UC39.github` de « prévu » à son état suivant au registre (coordination ; registre non
  touché ici).
