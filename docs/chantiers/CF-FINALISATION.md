# CF-FINALISATION — Connecteurs : sortie « Réinitialiser la comparaison », GitHub et GLPI en lecture, clôture des familles

- Chantier inscrit le 2026-12-05 par la coordination (D-282 : finaliser les anciens chantiers actifs) ; reprend les restes du chantier
  CF (familles de connecteurs, session de domaine du 2026-10-20), d'après son bilan de reprise
  `docs/chantiers/bilans-2026-12-05/CF.md` (lecture seule) ; passage CH-309. CF est clos à cette inscription : sa zone et ses restes
  passent ici. *(Orchestrateur, moment A, D-282.)*

## Lancement (moment A, ORCH)

- Trois tranches **en parallèle** (fichiers disjoints, sauf une ligne de `src/core/connectors/descriptors/index.ts` partagée par T3
  et T4 : **intégration l'une après l'autre**, T3 d'abord) : **T1** (niveau 3, Fable 5.2, effort moyen : coffre et secrets),
  **T3** (niveau 1, Opus 5.5, effort moyen), **T4** (niveau 1, Opus 5.5, effort moyen). Branches `claude/cf-fin-t1`,
  `claude/cf-fin-t3`, `claude/cf-fin-t4`, parties de `claude/orch-sauvegarde`. **UC** : UC-39 (UC-06 pour T6, D-284). Passage **CH-309**.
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
- **T6 — profil d'import du CSV de GLPI (D-284)** : `src/core/imports/profiles.ts` (profil `glpi`),
  `tests/unit/imports-profils.test.ts` (ajout de cas et liste des clés), `tests/e2e/imports-glpi.spec.ts` (nouveau),
  `tests/fixtures/imports/glpi/**` (nouveau), `docs/guide/10-import.md` (une ou deux phrases), ce journal (sous « ### T6 »).
- **T7 — lecture automatique de GLPI, étape 0 (D-284)** : `docs/conception/glpi-lecture-2026-12-05.md` (nouveau), ce journal (sous
  « ### T7 »).
- **E7-0 et E7-1 — GLPI lecture automatique (D-285, D-287)** : voir les sections « E7-0 » et « E7-1 » (fichiers attribués détaillés).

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

### T1 — CF-Tb « Réinitialiser la comparaison »

**Note de livraison (2026-12-05, branche `claude/cf-fin-t1`, session T1).** Rien n'est intégré : intégration par la coordination
(moment C), T1 d'abord sur `docs/guide/12-connecteurs-assistants.md` (puis T3, puis T4). Aucune clé, aucun identifiant de clé, aucune
empreinte ni aucun secret n'est écrit ici.

- **UC** : UC-39 ; fonction `UC39.reinitialiser-comparaison` (registre : « prévu », non touché par T1).
- **Contrôle des chevauchements** (`node scripts/controle/check-overlaps.mjs --statique --chantier CF-FINALISATION`) [V] : au début,
  code 0, « aucun chevauchement trouvé » (0 bloquant, 0 à examiner, 7 informations déjà connues : attributions conditionnelles de
  `recovery-fields.ts`, `catalog.ts`, `docs/CONTRACTS.md`, CH-113, CH-126) ; à la fin, même résultat (code 0, mêmes 7 informations).
- **Constat de départ** [V, tête `4adb278`] : `connectors.rekeyLinks` absent ; l'analyse d'une source sans clé lisible est refusée
  (`linkKeyMissing`, `linkKeyUnreadable`, `linkKeyMismatch`) et l'écran n'offre aucune sortie (e2e rouge exactement à ce point, ci-dessous).

**Fichiers modifiés** : `src/backend/modules/connectors/service.ts` (méthode `rekeyLinks`), `src/backend/modules/connectors/index.ts`
(gestionnaire), `src/core/connectors/spreadsheet.ts` (`REKEYED_BASE`, branche « comparaison réinitialisée »),
`src/renderer/features/connectors/SyncPanel.tsx` (sortie, confirmation, nouvelle analyse) ; passages bornés annoncés (P-6) :
`src/core/contracts/api/connectors.ts` (`connectors.rekeyLinks` `{ id, rev }`, résultat `ConnectorComparisonReset` `{ id, rev, reset }`),
`src/core/access/catalog.ts` (une ligne `a(...)`, cible `entity()` comme `setPolicy`), `src/backend/modules/sync/recovery-fields.ts`
(une ligne `station(STATION_CONNECTION)`), `src/backend/modules/connectors/access.ts` (`CONNECTION_BY_ID`, une ligne) ; essais nouveaux
`tests/integration/connectors-reinitialiser-comparaison.test.ts` (10 essais), `tests/unit-web/connectors-reinitialiser-comparaison.test.ts`
(4), `tests/e2e/connectors-reinitialiser-comparaison.spec.ts` (1) ; `docs/CONTRACTS.md` (une ligne § 8) ;
`docs/guide/12-connecteurs-assistants.md` (une phrase, section Redmine). Non touchés : `access/service.ts` (résultat sans dernière
synchronisation, branche `default` du filtre), `action-labels.ts` (action `updated` réutilisée), `.github/`, registre.

**Comportement livré** [V par les essais ci-dessous] : action d'administration, confirmée à l'écran ; source seulement (`VALIDATION`),
connexion retirée → `IMMUTABLE`, règle d'usage, révision contrôlée avant toute lecture du coffre (`CONFLICT`) ; aucun coffre →
`vaultUnavailable` ; coffre verrouillé → `vaultLocked` tel quel ; fichier du coffre illisible ou toute autre erreur de lecture → remonte,
la clé n'est jamais effacée ; clé indéchiffrable → entrée effacée ; clé lisible sans base d'un autre identifiant → `linkKeyPresent` ;
clé lisible mais bases d'un autre identifiant (C3) → réinitialisation, clé présente gardée ; transaction : chaque champ de chaque base
marqué `rekeyed`, liens gardés, aucun objet touché, `rev + 1`, historique `updated` « Comparaison de la connexion « … » réinitialisée :
N liens à comparer de nouveau ; les champs qui diffèrent seront à arbitrer. » (C4 : ni clé, ni identifiant de clé, ni empreinte, ni valeur) ;
aucune clé tirée. Planificateur : `rekeyed` lu seulement avec une fonction d'empreinte ; valeurs égales → base refaite sous la clé neuve ;
valeurs différentes → conflit à arbitrer (jamais « le maître l'emporte »). Écran : refus `linkKeyMissing` → explication et « Réinitialiser
la comparaison de cette connexion… » ; le premier geste relit la connexion et ouvre la confirmation (rien n'est changé) ; « Confirmer la
réinitialisation » appelle `connectors.rekeyLinks` avec la révision relue ; puis avis « Comparaison réinitialisée : … » et nouvelle analyse.

**Essais rouges d'abord** [V, à la tête avant tout code] : intégration 8 rouges sur 9 (méthode inconnue, `UNSUPPORTED` ; T-8 a « absente de
l'API ») et 1 témoin vert attendu (T-6 d, garde du défaut D-T7j) ; unit-web 4 rouges sur 4 (exports absents) ; e2e rouge au clic sur
« Réinitialiser la comparaison de cette connexion… » (refus affiché, aucune sortie : l'impasse décrite). Ajout après la première passe
des mutations : T-7 c3 (la mutation D-T7g restait verte, voir ci-dessous).

**Mutations** (chaque défaut injecté seul, essai rejoué, fichier remis par `git checkout`) [V] — toutes rouges :

| Défaut nommé | Essais rouges |
|---|---|
| D-T7a `rekeyed` lu comme jamais synchronisé (**écrasement d'un lien en conflit**) | T-7, T-7 d |
| D-T7b liens supprimés au lieu d'être marqués | T-7, T-7 b, T-7 d |
| D-T7c `rev` non contrôlée | T-7 |
| D-T8d résultat `ConnectorSummary` | T-7, T-7 b, T-7 d, T-8 b |
| D-T7e clé illisible refusée | T-7 b |
| D-T7f entrée illisible gardée | T-7 b |
| D-T7g erreur de lecture de la clé avalée | T-7 c3 (verte à la première passe : avec un coffre verrouillé ou un fichier illisible, l'effacement relance la même erreur ; le cas qui la montre — lecture en échec pour une autre cause, effacement possible : la clé valide serait détruite — est T-7 c3) |
| D-T7d réinitialisation permise avec une clé lisible | T-7 c |
| D-T7h coffre hors service non vérifié | T-7 c |
| D-T7i clé d'un autre identifiant refusée (C3) ; D-T7i b la même effacée | T-7 d ; T-7 d |
| D-T7j `rekeyed` lu sans empreinte (tableur local) | T-6 d |
| D-T9 identifiant de clé dans l'historique (C4) | T-7 d |
| D-T8a précision `w` au lieu de `a` (**action permise hors administrateur**) | T-8 a, T-8 b |
| D-T8c précision absente | T-8 a, `connectors-acces-realignement` |
| D-T8b méthode absente de `CONNECTION_BY_ID` | `connectors-acces-realignement` |
| D-T8e méthode non classée dans `recovery-fields.ts` | `recovery-fields-inventory` |
| D-W4 **réinitialisation sans confirmation** (pas à pas) | W-4 b (unit-web) |
| D-W4 b même défaut dans le câblage de l'écran (premier geste qui appelle directement) | e2e (dialogue de confirmation introuvable) |

**Vérifications finales sur l'état livré** [V, 2026-12-05, Linux] : `npm run typecheck` code 0 ; `npm run lint:boundaries` « conformes » ;
vitest, un passage à la fois : `recovery-fields-inventory` 14/14, `connectors-acces-realignement` 9/9, `access*` (intégration, unit,
unit-web) 29 fichiers 172/172, `acces-fuites-*` 8 fichiers 91/91, `connectors*` (intégration, unit, unit-web) 47 fichiers 696/696 (dont les
essais nouveaux) ; `node scripts/build.mjs` code 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
tests/e2e/connectors-reinitialiser-comparaison.spec.ts tests/e2e/connectors-sources.spec.ts` : 3 réussis sur 3.
`node docs/guide/verifier-guide.mjs` : même sortie avant et après la phrase ajoutée (échecs préexistants hors T1 : liens de
`04-projets-vues.md`, référence `a7e7ec32`).

**Choix de la session, à confirmer** (au plus prudent, réversibles) :
1. Clé absente **et** aucune base en empreinte (connexion jamais synchronisée, ou déjà réinitialisée) → refus `nothingToReset`, rien écrit
   (l'analyse suivante tire une clé d'elle-même) ; une clé illisible reste toujours réinitialisable (son entrée est effacée).
2. L'écran relit la connexion au premier geste ; la confirmation porte sur cette révision (un changement entre-temps → `CONFLICT`,
   montré, retour à l'offre) ; « Relancer l'analyse » annule une confirmation en attente.
3. Tous les champs de chaque base sont marqués `rekeyed`, pas seulement les valeurs `hmac1:` (aucune valeur ne reste dans la base).
4. L'entrée illisible est effacée avant la transaction : si celle-ci est refusée ensuite (`CONFLICT`), la clé reste absente et la même
   sortie reste offerte.
5. L'e2e simule « coffre remplacé » par les gestes du produit (`vault.forget` puis `vault.create` d'un coffre neuf), faute d'autre moyen
   d'effacer une seule entrée depuis l'interface ; le jeton de l'outil est ressaisi.

**Limites** : Linux et Redmine simulé seulement ; recette Windows non faite. Les cas « clé indéchiffrable » et « clé d'un autre
identifiant » ne sont joués qu'en intégration (classes du coffre du produit), pas de bout en bout. L'action est montrée à tout compte après
le refus ; un compte non administrateur reçoit le refus `FORBIDDEN` (inscrit au Journal) dans le bandeau « La comparaison n'a pas été
réinitialisée » — l'écran ne consulte pas les droits pour la masquer. Après la réinitialisation, la connexion choisie dans la page des
connecteurs (`ConnectorsPage.tsx`, hors T1) garde sa révision d'avant jusqu'à la relecture de la liste ; un autre geste sur elle peut
rendre `CONFLICT` d'ici là. `docs/STATUS.md` (ligne UC-39) n'est pas mis à jour : fichier de T5 ou de la coordination.

**Questions (à la coordination)** : Q-T1-1 confirmer le refus `nothingToReset` (choix 1) ; Q-T1-2 masquer l'action aux comptes sans
administration (lecture de `access.myPermissions` dans l'écran) ou garder le refus inscrit ; Q-T1-3 passer `UC39.reinitialiser-comparaison`
à « intégré » au moment C.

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

### Moment C (coordination, 2026-12-05)

Relecture indépendante : **T1 conforme avec réserves, T3 et T4 conformes**. Fusion dans `claude/orch-sauvegarde`
(`48594539e`, `c9d9b7183`, `6ba369270`) : seuls conflits, le journal et `docs/CONTRACTS.md` § 8 (deux lignes gardées).
Registre (CH-314) : `UC39.reinitialiser-comparaison` et `UC39.github` intégrées ; `UC39.glpi` reste prévue.

Réserves gardées de T1 : branche « rekeyed » non gardée par un essai (elle ne change que le texte de la note) ; refus
`nothingToReset` (Q-T1-1) et action visible à tout compte puis `FORBIDDEN` (Q-T1-2) à confirmer ; cas « clé illisible » et « autre
identifiant » joués en intégration seulement. T3 : serveur simulé seulement, statut « testé sur serveur simulé ».
**T4** : la note conclut que GLPI n'est pas exprimable par le moteur actuel ; la relecture recommande la voie **C** (import CSV
d'une recherche de tickets) — **choix du propriétaire**, avec la version de GLPI installée. Suites : T2 (après DT-2 et AP), T5.

## Suite D-284 : GLPI par fichier (T6) et lecture automatique (T7) — moment A *(Orchestrateur, moment A, 2026-12-05)*

Décision **D-284** du propriétaire : « les deux cas lecture automatique et import » ; pour la version : « bas la méthode pour la
dernière version de glpi et surtout que ce soit compatible avec les autres versions ». Les questions Q1 à Q5 du bilan sont répondues
(« pas maintenant », D-284) ; Q6 (recette Windows payante) reste ouverte : **aucune recette**. La note `CONN-GLPI.md` (T4, étape 0)
fait foi sur les écarts du moteur (E1 : relire une valeur d'une réponse puis la renvoyer ; `oauth2` refusé ; pagination `Content-Range`).

### T6 — profil d'import du CSV de GLPI (niveau 1 : Opus 5.5, effort moyen)

Voie C de `CONN-GLPI.md`. Responsable du module des imports pour ce profil : **CF-FINALISATION** (comme CONN-S1a, S1a2, S1a3,
profils d'outils dans `src/core/imports/profiles.ts`).
1. Un profil `glpi` pour l'export CSV d'une recherche de tickets de GLPI (bouton d'export de la liste des tickets), dans l'assistant
   d'import, sur le modèle des profils Redmine et OpenProject : correspondance de colonnes et de statuts pré-remplie, suggestion
   corrigible. Colonnes et séparateur **lus dans la documentation ou le code de GLPI**, source citée au journal ([V] vu, [H] sinon) ;
   en-têtes en français **et** en anglais ; GLPI 9.5, 10 et 11 si les en-têtes diffèrent. Lire le code de GLPI (GPL) pour connaître
   un format est permis ; **n'en copier aucune ligne**.
2. Le numéro du ticket (« ID ») devient la clé externe (`externalKey`, UC06.cle-externe) ; statuts GLPI (Nouveau, En cours
   (attribué), En cours (planifié), En attente, Résolu, Clos) vers les statuts du projet, corrigibles.
3. **Données personnelles, au plus prudent** : les colonnes de personnes (demandeur, observateur, technicien attribué, groupe) et la
   description ne sont **pas** reprises par défaut (laissées « ne pas importer », la personne peut les choisir) ; choix de la
   coordination, réversible, à rappeler au guide 10 en une phrase.
4. Essais rouges d'abord : fichiers fabriqués d'après la documentation (`tests/fixtures/imports/glpi/**`, français et anglais,
   séparateur `;`, BOM UTF-8) ; profil reconnu ; statut correspondant ; clé externe = ID ; réimport du même fichier sans doublon ;
   colonnes de personnes non importées par défaut ; e2e de l'assistant.

**Fichiers attribués T6** : `src/core/imports/profiles.ts` (ajout du profil `glpi`), `tests/unit/imports-profils.test.ts` (ajout de
cas et mise à jour de la liste des clés, l. 23-24), `tests/e2e/imports-glpi.spec.ts` (nouveau), `tests/fixtures/imports/glpi/**` (nouveau), `docs/guide/10-import.md` (une ou deux
phrases), ce journal (sous « ### T6 »).

### T7 — lecture automatique de GLPI (niveau 3 : secrets ; Opus 5.5, effort élevé tant que Fable 5.2 manque)

Voies B puis A de `CONN-GLPI.md`, dans **un seul connecteur** `glpi`. **Étape 0 : conception seule, aucun code produit.**
1. Note `docs/conception/glpi-lecture-2026-12-05.md` : (a) ce que demandent l'API de GLPI 11 (v2, OAuth2 : octrois disponibles,
   déclaration du client, jetons, portée, pagination) et l'API historique (`apirest.php` : `initSession`, `user_token`, `App-Token`,
   `Session-Token`, `killSession`, `range`/`Content-Range`), **vérifié dans la documentation officielle de GLPI** (sources citées,
   [V]/[H]) ; présence de l'API historique dans GLPI 11 ; (b) matrice de compatibilité 9.5 / 10 / 11 ; (c) **choix de la voie au
   branchement** : v2 d'abord quand le serveur l'offre, historique sinon, jamais de repli silencieux qui enverrait un secret à une
   autre adresse ; (d) contrat proposé du descripteur (`src/core/connectors/descriptor.ts`, noyau) : bloc d'ouverture et de fermeture
   de session, octroi OAuth2 à secret de client, pagination `range-header`, **même origine et même chemin de base** que la ressource,
   jeton de session jamais rangé, affiché ni journalisé ; (e) coffre : secrets nécessaires (clé d'accès distant, jeton d'application,
   identifiant et secret de client), sur le modèle de `key-token.ts` ; (f) serveurs simulés (GLPI 10 historique, GLPI 11 v2 et
   historique) et essais rouges ; (g) découpage en tranches (contrat d'abord, un seul responsable du contrat), tailles [H],
   licences (GLPI est GPL : aucune ligne copiée ; aucune bibliothèque GPL/AGPL) ; (h) questions au propriétaire, s'il y en a, avec
   exemples à prénoms et recommandation en premier.
2. La note est **relue** (moment A de l'étape 1) avant tout code ; le contrat du descripteur n'est changé que par la tranche qui le
   reçoit, après cette relecture.

**Fichiers attribués T7, étape 0** : `docs/conception/glpi-lecture-2026-12-05.md` (nouveau), ce journal (sous « ### T7 »). Lecture
seule partout ailleurs.

**Jamais** (T6, T7) : le registre, `.github/`, `src/core/access/**`, `src/backend/modules/sync/**`, `docs/CONTRACTS.md` (écrit par la
coordination), une recette Windows, un vrai serveur GLPI ou un vrai compte.

### Corrections de la relecture du moment A de T6 et T7 (prévalent sur le texte ci-dessus) *(Orchestrateur, moment A, D-284.)*

Relecture indépendante (niveau 1, Opus 5.5) : T6 « prête avec corrections », T7 « prête avec corrections » ; reprises ici.

**T6** — branche `claude/cf-fin-t6`, partie de `claude/orch-sauvegarde` ; **UC-06** (`UC06.profil-glpi`).
1. `src/core/imports/mapping.ts` **n'est pas attribué** : `applyToolProfile` n'utilise pas `SYNONYMS` (seulement `suggestMapping`) ;
   y ajouter des noms changerait la suggestion de tous les fichiers sans profil, et un synonyme de personne réintroduirait des données
   personnelles.
2. Sources du profil : le type n'accepte que `'[N]' | 'lu dans le code'` (`profiles.ts` l. 54-57) : vu → `'lu dans le code'` avec
   `read` à la **vraie date de lecture** ; sinon `'[N]'` sans `read`. Ne pas employer `readFrom`/`READ_DATE` (date du 2026-10-26) ; ne
   pas ajouter `glpi` à `onSite` (l. 126-135 de l'essai) : écrire un essai propre à `glpi`.
3. Statuts : libellés **exacts** des fichiers de traduction de GLPI (fr et en, variantes de casse selon la version ; la
   correspondance est au texte exact, `convert.ts` l. 56-59). Nouveau / New → todo ; En cours (attribué), En cours (planifié) et
   équivalents anglais → active ; En attente / Pending → blocked ; Clos / Closed → done ; Résolu / Solved → done **seulement** si le
   code lu le range parmi les statuts résolus ou clos, sinon laissé à la main (comme « Résolu » de Redmine).
4. Données personnelles : **toute** colonne qui désigne une personne, un compte ou un groupe (demandeur, observateur, technicien et
   groupe attribués, rédacteur, dernier modificateur…) et **tout texte libre** (description, suivis, solution, tâches) restent hors
   de `columns` : essai `mapping[i] === ''` et présence dans `unrecognized` ; le guide dit qu'elles apparaissent sous « Colonnes non
   reconnues ».
5. Séparateur et encodage : les fichiers fabriqués suivent ce qui est **lu** ; à défaut, un fichier `;` avec BOM et un fichier `,`
   sans BOM (le lecteur détecte le séparateur, `csv.ts` l. 282-295). Si l'export met un séparateur de milliers dans les nombres
   (à vérifier dans le code de GLPI), un fichier avec un ID ≥ 1 000 et son réimport.
6. Le réimport sans doublon se prouve en **e2e** (modèle `tests/e2e/imports-profils.spec.ts`).
7. Vérifications : `check-overlaps` (statique) au début et à la fin ; `npm run typecheck` ; `npm run lint:boundaries` ;
   `npx vitest run tests/unit/imports-profils.test.ts` puis `tests/unit-web/import-profil-neutre.test.ts` ; `node scripts/build.mjs` ;
   `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/imports-glpi.spec.ts tests/e2e/imports-profils.spec.ts` ;
   mutations : profil retiré ; colonne de personne envoyée vers `field:responsable` ; ID envoyé vers `ref`.
8. Guide 10 : liste des outils (l. 14 et l. 123-127), puce des sources (l. 139-142), une phrase sur les données personnelles ; dire
   « essayé sur fichier fabriqué ; recette sur un vrai export GLPI à faire par le propriétaire (version installée inconnue, D-284) ».
9. Journal : note de livraison sous un titre « #### Note de livraison T6 » **à la fin de cette section de corrections** ; T6 et T7
   écrivent le même fichier : la coordination les intègre l'une après l'autre.

**T7** — branche `claude/cf-fin-t7`, partie de `claude/orch-sauvegarde` ; **UC-39**.
1. Point (f) : serveurs simulés et essais rouges **décrits** pour l'étape 1 ; **aucun** fichier d'essai, de serveur simulé ni de
   fixture n'est créé.
2. « GLPI 11 » devient : « la dernière version publiée à la date de la note, numéro et date vérifiés à la source officielle (11.x
   attendu [H]) ». La note cite D-284 (5) **mot pour mot**, montre comment chaque choix répond à « dernière version » et à
   « compatible avec les autres versions », et borne ces autres versions (9.5 et 10 est une lecture de la coordination) avec leur
   état de support à la source.
3. Point (d) : « octroi OAuth2 à secret de client » devient « l'octroi ou les octrois que (a) établit » ; pour chacun : ce que le
   coffre garderait (mot de passe d'un compte ? jeton d'actualisation ?), navigateur et adresse de retour nécessaires ou non, portée ;
   réemploi évalué de `src/backend/modules/connectors/oauth.ts`, `oauth-browser.ts`, `oauth-store.ts`. Un octroi qui oblige à garder
   le mot de passe d'une personne devient une **question au propriétaire** (point h).
4. Point (c) : la voie est **choisie par la personne** au branchement ; une détection éventuelle se fait sans aucun secret et ne fait
   que proposer ; les secrets saisis fixent la voie ; aucun changement de voie après un échec d'authentification.
5. Documentation officielle injoignable : le point est [H] et devient une question ; **jamais** d'instance publique de démonstration.
6. Point (d) traite aussi `MAX_PAGES` = 50 (`paging.ts` l. 17), `fullPageIsNotEnd` et le refus d'une autre origine ou d'un autre
   chemin, fichiers cités.
7. Journal : note de livraison sous un titre « #### Note de livraison T7 » à la fin de cette section de corrections.

- *(Coordination, 2026-12-05, g92, CH-318)* : en-tête `User-Agent` du descripteur GitHub corrigé en « Project-OS-Desktop » (règle AUD-4 : nom du produit en deux mots, `tests/unit/aud-4-mots.test.ts`).

#### Note de livraison T7

**Étape 0, conception seule (2026-12-05, session T7, branche `claude/cf-fin-t7`, partie de `4bff5b1`).** UC-39 (`UC39.glpi` reste
« prévu » ; registre non touché).

- **Livrable** : `docs/conception/glpi-lecture-2026-12-05.md` (nouveau). Aucun code, aucun essai, aucun serveur simulé, aucune fixture
  (correction 1). Fichiers modifiés : cette note et ce journal (cette sous-section seulement ; la partie T6 n'est pas touchée).
- **Sources lues (2026-12-05)** : dépôt officiel `glpi-project/glpi` en texte brut, branches `12.0/bugfixes`, `11.0/bugfixes`,
  `10.0/bugfixes`, `9.5/bugfixes`, `main` (`CHANGELOG.md`, `SECURITY.md`, licences, `apirest.md`, `resources/api_doc.MD`, code de l'API
  historique, de l'API de haut niveau et d'OAuth, `composer.lock`) ; page des versions du dépôt ; bibliothèque `thephpleague/oauth2-server`
  (MIT) 9.2.0 et 9.4.1, lue seulement. **Injoignables** : `glpi-project.org`, `help.glpi-project.org`, `glpi-*.readthedocs.io` (refus du
  réseau) : points marqués [H], aucun bloquant (O-T7-6). Aucune instance de démonstration, aucun vrai serveur ni compte ; aucune ligne de
  GLPI copiée.
- **Faits vérifiés qui changent la consigne** : la dernière version publiée est **GLPI 12.0.3 (2026-12-02)**, pas la 11 (« 11.x attendu
  [H] » réfuté) ; l'éditeur ne soutient que 12.0.x et 11.0.x (9.5 et 10 : « < 11.0 ❌ ») ; l'API historique est encore servie par 11 et 12
  (aussi sous `api.php/v1`) ; l'API de haut niveau (11, 12) n'accepte, pour lire des tickets, que l'octroi par **code d'autorisation**
  ou par **mot de passe**, toujours avec le **secret du client** (client toujours confidentiel), renouvellement d'un mois par rotation ;
  adresse de retour en boucle locale reconnue pour `127.0.0.1` (port libre), pas pour `localhost` ; listes paginées par `Content-Range`
  et réponse **206** dans les deux API.
- **Choix proposés [P]** : un connecteur `glpi`, **deux voies** dans un même descripteur (`variants`, colonnes communes) : **v2**
  (méthode de la dernière version, GLPI 11 et 12, chemin `api.php/v2` servi par les deux ; v3 écartée pour l'instant) et **historique**
  (`apirest.php`, clé d'accès distant, compatible 9.5 → 12) ; voie **choisie par la personne**, détection facultative par un seul
  `GET api.php/` sans secret qui ne fait que présélectionner ; aucun changement de voie après un échec ; toutes les requêtes sous
  l'origine et le chemin de base saisis (`allowedUrl`) ; jeton de session en mémoire seulement, fermé dans tous les cas ; pagination
  `content-range` avec 206 accepté, `MAX_PAGES` = 50 inchangé (50 × 100 = 5 000 = `CONNECTOR_MAX_ROWS`), `fullPageIsNotEnd` inutile ;
  coffre : clé d'accès distant (+ jeton d'application s'il est exigé) pour l'historique, secret du client et jeton de renouvellement pour
  la v2, **aucun mot de passe** par défaut ; réemploi d'`oauth.ts` avec `client_secret` et `127.0.0.1` ajoutés. Nouveaux écarts du
  moteur nommés E7 à E10.
- **Découpage [P], tailles [H] en unités de la fiche CF** : **E7-0 contrat** (seul responsable : `descriptor.ts`, `paging.ts`,
  `contracts/api/connectors.ts`) 0,4-0,6 ; **E7-1 voie historique** 0,8-1,2 ; **E7-2 voie v2** 1,0-1,5 ; **E7-3 choix à l'écran et
  guide** 0,3-0,5 ; total 2,5-3,8 ; tout de niveau 3 ; E7-2 avant E7-1 si Q-T7-1 est répondue, sinon E7-1 d'abord. Serveurs simulés
  (GLPI 10 et 12 historiques, GLPI 11 et 12 v2) et seize essais rouges à défaut nommé **décrits** (§ 7), non créés.
- **Questions au propriétaire** : **Q-T7-1** (connexion à la v2 : navigateur (Recommandé), mot de passe tapé jamais gardé, mot de passe
  gardé (déconseillé), ou pas de v2) ; **Q-T7-2** (l'administrateur de GLPI peut-il déclarer un client OAuth « Project OS »). Points
  ouverts : O-G1, O-G2 (repris), O-T7-3 (v3), O-T7-4 (`variants` ou deux entrées de catalogue), O-T7-5 (champs exacts à lire en
  étape 1), O-T7-6 (sites injoignables).
- **Vérifications exécutées** : lecture du moteur sur `4bff5b1` ; recherche de travaux GLPI existants (branches distantes et commits :
  rien d'autre que T4 et D-284) ; `node scripts/controle/check-overlaps.mjs --statique --chantier CF-FINALISATION` au début et à la fin :
  « aucun chevauchement trouvé ». Typecheck, vitest, construction, e2e **non lancés** : aucun code.
- **Limites** : conception non relue ; la relecture du moment A de l'étape 1 précède tout code et toute modification du contrat du
  descripteur (consigne T7, point 2). Rien n'est « terminé ».

## Suite de T7 : lecture automatique de GLPI, tranches E7 (moment C de l'étape 0, moment A d'E7-0) *(Orchestrateur, 2026-12-05, D-284, D-285.)*

Note de conception `docs/conception/glpi-lecture-2026-12-05.md` intégrée (`cdd510129`). Relecture indépendante (niveau 1, Opus 5.5,
faits revérifiés dans le code officiel de GLPI 9.5 à 12.0 et de la bibliothèque OAuth) : **prête avec corrections**. **D-285** : pour
GLPI 11 et suivants, connexion par la page de GLPI dans le navigateur (octroi par code d'autorisation seul ; octroi par mot de passe
écarté). Q-T7-2 (l'administrateur de GLPI peut-il déclarer le client) : fait à vérifier auprès de lui, non bloquant.
**Ordre** : E7-0 (contrat), E7-1 (voie historique, 9.5 → 12), E7-2a (moteur de la voie v2), E7-2b (connexion et écran de la voie v2),
E7-3 (détection, choix de la voie, guide). Toutes de **niveau 3** (secrets) : Opus 5.5, effort élevé tant que Fable 5.2 manque. Une
tranche à la fois sur le moteur ; T2 (CF-R) passe après E7.

### Corrections de la relecture de la conception (prévalent sur la note ; à reprendre par chaque tranche E7)

Faits corrigés : un **206** de l'API historique arrive aussi sur la **dernière** page (jamais « page suivante ») ; en v2, la fin de
`Content-Range` se calcule sur `limit` (`0-99/99` est lisible) ; toujours envoyer `range` (sinon la préférence `glpilist_limit` de la
personne) ; tri v2 `sort=id:asc`, historique par `id` croissant ; `user_token` = « Jeton d'API » de la personne ; durée du jeton
d'accès : toujours lire `expires_in` ; à l'installation, `enable_api` et `enable_hlapi` valent 0, et le client de l'API historique ne
couvre que `127.0.0.1`/`::1` (`ERROR_NOT_ALLOWED_IP`) ; la dernière version publiée est 12.0.3 (2026-12-02), seules 11 et 12 sont
soutenues ; GLPI impose un client **confidentiel** (pas de client public + PKCE sans modifier GLPI). Numéros de ligne de la note à
relire avant usage.

Sécurité : (1) **chaque** requête (session, lecture, fermeture, autorisation, jetons, détection) est bâtie depuis la racine saisie et un
chemin relatif, puis contrôlée `allowedUrl(...) === null` avant l'envoi (les jetons d'`oauth.ts` passent aujourd'hui par `boundedFetch`
avec seulement `assertEndpoint`) ; un essai par voie ; (2) **v2 jamais en http** ; (3) rotation du jeton de renouvellement : discipline
de `microsoft/service.ts` (marque « à reconnecter » avant l'envoi, écriture au coffre avant usage, renouvellement partagé entre lectures
simultanées), jeton d'accès gardé **en mémoire** jusqu'à son échéance ; (4) client OAuth limité au code d'autorisation, portée `api`,
adresse de retour en boucle locale, filtre IP facultatif ; octroi par mot de passe **interdit** ; (5) `oauth-store.ts` : liaison sur
l'origine **et** le chemin de base, `parse` sans `accessToken` obligatoire, secret du client masqué ; (6) refus lisibles : seul le
**code** d'erreur de GLPI est lu, dans une liste fermée (`ERROR_NOT_ALLOWED_IP`, `ERROR_APP_TOKEN_PARAMETERS_MISSING`,
`ERROR_WRONG_APP_TOKEN_PARAMETER`, `ERROR_LOGIN_WITH_TOKEN_DISABLED`, API désactivée), jamais le message (il contient l'adresse IP) ;
(7) `killSession` avec son propre délai court ; (8) le guide dit que la clé comme le jeton donnent tous les droits du compte.

Contrat : (9) `variants` résolues par une **fonction pure** en un `RestSourceDescriptor` plat validé par le schéma actuel (consommateurs
inchangés : `rest.ts`, `usable.ts`, `service.ts`, `descriptor-source.ts`, `RestSourceForm.tsx`, `source-choice.ts`) ; Redmine, GitLab,
Jira, GitHub, Trello restent valides (ajouts facultatifs) ; (10) noms d'authentification **génériques** (aucun nom d'outil dans le
noyau), identiques dans l'énumération du descripteur et `WEBDAV_AUTHS` (`usable.ts` l. 134-136 les compare) ; (11) règle d'usage :
authentification offerte par la variante, cohérente, « aucune » refusée pour une variante à session ou OAuth ; (12) méthodes d'API
(lancer, annuler, suivre la connexion OAuth ; détection sans secret) et leurs lignes de `catalog.ts`/`recovery-fields.ts` : avec la
tranche qui les **implémente** (E7-2b, E7-3 ; jamais une méthode sans gestionnaire), passages P-6 annoncés ; (13) blocs `session` et
`oauth` réservés aux descripteurs fournis avec l'application (`origin: 'fourni'`) ; (14) au changement de voie, les correspondances ne
sont gardées que si les valeurs ont la même forme dans les deux voies : essai exigé ; (15) l'interface de l'« accès » (ouvrir, lire,
fermer) est fixée par E7-1 pour les deux modes.

### E7-0 — contrat du descripteur (niveau 3 ; Opus 5.5, effort élevé) — seul responsable du contrat

1. Schéma du descripteur : variantes (corrections 9, 13), blocs `session` (ouverture, en-tête du jeton rendu, fermeture) et `oauth`
   (code d'autorisation seul), genres de pagination `range-param` et `start-limit` avec `Content-Range` et 206 (faits corrigés ci-dessus),
   noms d'authentification génériques (10) et libellés (`auth-labels.ts`), règle d'usage (11) ; **aucune** méthode d'API nouvelle,
   aucun moteur, aucun descripteur `glpi` (E7-1).
2. Essais rouges d'abord : schéma (refus compris : `oauth` hors `fourni`, mot de passe, http pour `oauth`, autre origine) ; résolution
   pure des variantes ; descripteurs existants inchangés (essais des connecteurs verts) ; attentes figées recalées seulement là où le
   genre d'authentification s'ajoute.

**Fichiers attribués E7-0** : `src/core/connectors/descriptor.ts`, `src/core/connectors/paging.ts`, `src/core/connectors/auth-labels.ts`,
`src/core/connectors/descriptor-variants.ts` (nouveau, résolution pure), `src/core/contracts/api/connectors.ts` (`WEBDAV_AUTHS` et types
du descripteur seulement), `src/backend/modules/connectors/usable.ts` (règle d'usage), `tests/unit/connectors-descriptor-variants.test.ts`
(nouveau), `tests/unit/conn-jt2-cle-jeton.test.ts` et `tests/unit/conn-jt2-relance1.test.ts` (attentes figées, l. 95-96, 144 et 68),
ce journal sous « #### Note de livraison E7-0 ». `docs/CONTRACTS.md` : écrit par la coordination. **Jamais** : le registre,
`.github/`, `src/core/access/**`, `src/backend/modules/sync/**`, un vrai serveur GLPI.

#### Note de livraison T6 *(session T6, 2026-12-05, branche `claude/cf-fin-t6`)*

**UC couverts** : UC-06 (`UC06.profil-glpi`), voie C de `CONN-GLPI.md`. **Résultat vérifié** sous Linux, sur fichiers fabriqués ;
aucun vrai serveur ni vrai export GLPI.

**Fichiers modifiés** : `src/core/imports/profiles.ts` (profil `glpi`, en-tête des sources) ; `tests/unit/imports-profils.test.ts`
(liste des clés, 11 cas GLPI) ; `tests/e2e/imports-glpi.spec.ts` (nouveau) ; `tests/fixtures/imports/glpi/` (nouveau :
`export-fr.csv`, `export-fr-2.csv`, `export-en.csv`, `export-9.5.csv`, `LISEZ-MOI.txt`) ; `docs/guide/10-import.md` (tableau d'état,
liste des outils, puce des sources, puce des données personnelles) ; ce journal. `mapping.ts` non touché.

**Profil** : `ID` → clé externe (jamais la référence) ; `Titre`/`Title` → titre ; `Statut`/`Status` → état ; « Référence ProjectOS »
→ référence (comme les autres profils). Statuts (libellés exacts, identiques en 9.5, 10 et 11) : Nouveau/New → à faire ; En cours
(Attribué)/Processing (assigned) et En cours (Planifié)/Processing (planned) → en cours ; En attente/Pending → bloquée ; Résolu/Solved
et Clos/Closed → terminée (« Résolu » est le statut résolu de GLPI : `getSolvedStatusArray` = [SOLVED]). « Approval »/« Validation »
(GLPI 11 seulement) : laissé à la main. Aucune colonne de personne, de compte ou de groupe ni texte libre dans le profil : listées
sous « Colonnes non reconnues ».

**Sources lues [V]** (code de GLPI, GPL, sur `raw.githubusercontent.com`, **lu le 2026-12-05** ; aucune ligne copiée ; liste exacte
dans `read` du profil) : branches `11.0/bugfixes` (et `main`), `10.0/bugfixes`, `9.5/bugfixes` — sortie CSV (`Search.php` /
`search.class.php` pour 9.5 et 10 ; `Glpi/Search/Output/Csv.php` et `Spreadsheet.php` pour 11), options de recherche des tickets
(`CommonITILObject.php`, `Ticket.php`), mise en forme des nombres (`Dropdown::getValueWithUnit`, `Html::formatNumber`), réglages par
défaut (`install/empty_data.php` : `csv_delimiter` « ; », `number_format` 0), traductions (`locales/fr_FR.po`). Établi : BOM UTF-8
(trois versions) ; séparateur = préférence, « ; » par défaut ; 9.5 et 10 : valeurs entre guillemets suivies du séparateur (séparateur
final), fin de ligne LF ; 11 : PhpSpreadsheet, CRLF ; en-têtes hors du groupe « Caractéristiques » préfixés par leur groupe
(« Demandeur - Demandeur ») ; l'ID écrit avec le format de nombre de la personne (« 1 234 » par défaut). **[H]** : guillemets exacts
de PhpSpreadsheet (11) ; espace de tête devant le statut en 9.5 (`Html::clean`) — le lecteur accepte les deux (fixtures `export-en.csv`
et `export-9.5.csv`).

**Commandes et résultats** (2026-12-05) :
- `node scripts/controle/check-overlaps.mjs --statique --chantier CF-FINALISATION` au début et à la fin : « aucun chevauchement
  trouvé » (signes connus du registre seulement : `ATTRIBUTION_DOUBLE`, `FICHIER_ATTRIBUE_AILLEURS` hors T6).
- Essais rouges d'abord : `npx vitest run tests/unit/imports-profils.test.ts` → 10 échecs avant le profil, puis 39/39.
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : conformes ; `npx vitest run tests/unit-web/import-profil-neutre.test.ts`
  : 7/7 ; `node scripts/build.mjs` : terminé.
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/imports-glpi.spec.ts tests/e2e/imports-profils.spec.ts` : 4/4
  (premier import de 6 tickets dont « 1 234 », statuts rattachés, personnes et description vides ; second export : 2 mis à jour,
  4 inchangés, 1 créé, 7 éléments, aucun doublon).
- Mutations (chacune rouge à l'unitaire **et** à l'e2e, puis fichier rétabli à l'identique) : profil retiré (10 échecs ; e2e : profil
  introuvable) ; « Attribué à - Technicien » vers `field:responsable` (3 échecs ; e2e rouge) ; ID vers `ref` (3 échecs ; e2e rouge).
  Une première version de la troisième mutation touchait par erreur le profil Azure DevOps (lignes identiques) ; corrigée et rejouée.

**Choix de la session, à confirmer** (prudents, réversibles) : (1) dates (ouverture, dernière modification, « TTR »/« Time to
resolve ») non rattachées à `field:debut`/`field:echeance` (sens différent et date avec heure) ; (2) « Approval »/« Validation » non
rattaché ; (3) seuls les libellés lus (« En cours (Attribué) », majuscule) sont rattachés, pas de variante en minuscules inventée ;
(4) la clé externe garde l'ID tel qu'écrit (aucune normalisation, qui demanderait `convert.ts`, non attribué).

**Limites** : essayé sur fichier fabriqué ; recette sur un vrai export GLPI à faire par le propriétaire (version installée inconnue,
D-284) ; un ID ≥ 1 000 écrit avec un autre format de nombre d'un export à l'autre (« 1 234 » puis « 1234 ») n'est pas retrouvé par la
clé (rapprochement par titre ensuite) ; une interface dans une autre langue que le français ou l'anglais donne des colonnes non
reconnues ; un statut ajouté par l'administrateur reste à choisir à la main.

**Questions au propriétaire** : aucune bloquante ; à la recette, fournir un export réel (avec la version de GLPI) pour confirmer
en-têtes, guillemets et écriture de l'ID.

- *(Coordination, 2026-12-05, moment C de T6, CH-320)* : T6 **conforme** (statuts relus dans `Ticket::getAllStatusArray` et `fr_FR.po`
  de 9.5, 10, 11 ; aucune colonne de personne ni texte libre importé par défaut ; mutations rouges). Intégrée (`3bbdd2b94`).
  Choix de la session gardés au plus prudent (D-267) : dates non rattachées, « Validation » (GLPI 11) laissée à la main, pas de
  variantes de casse, ID non normalisé. Recette sur un vrai export GLPI : au propriétaire.

#### Note de livraison E7-0

**Contrat du descripteur (2026-12-05, session E7-0, branche `claude/cf-fin-e7-0`).** UC-39 (`UC39.glpi` reste « prévu » ; registre non
touché). Contrat seulement : **aucun moteur, aucune méthode d'API, aucun descripteur `glpi`**, aucun écran, aucune bibliothèque nouvelle.

- **Fichiers modifiés** (tous attribués à E7-0) : `src/core/connectors/descriptor.ts`, `src/core/connectors/paging.ts`,
  `src/core/connectors/auth-labels.ts`, `src/core/connectors/descriptor-variants.ts` (nouveau), `src/core/contracts/api/connectors.ts`
  (`WEBDAV_AUTHS`, `remote.source.variant`), `src/backend/modules/connectors/usable.ts`, `tests/unit/connectors-descriptor-variants.test.ts`
  (nouveau, 55 essais), `tests/unit/conn-jt2-cle-jeton.test.ts` (l. 95-96 seulement : la l. 144 reste vraie, le motif de « oauth2 » sans
  bloc garde ses mots), `tests/unit/conn-jt2-relance1.test.ts` (l. 68-69), ce journal.
- **Contrat écrit** :
  - **Noms d'authentification génériques** (correction 10) : `WEBDAV_AUTHS` = `none, basic, bearer, key-token` (inchangés) puis
    `session-key` (clé d'accès personnelle échangée contre un jeton de session) et `oauth2` (connexion par la page de l'outil) ;
    `DESCRIPTOR_AUTHS` (énumération du descripteur) = la même liste sans `none`, dérivée d'elle ; un libellé chacun dans `AUTH_LABELS`.
  - **Bloc `session`** : `open { path, scheme }` (schéma d'`Authorization` dans une liste fermée : `user_token` seul ; jamais `Basic`),
    `token { pointer, header }`, `appTokenHeader` facultatif, `close { path }` obligatoire ; seulement avec `auth = ['session-key']`.
    En-têtes : jamais interdits ni de contrôle (`forbiddenTokenHeader`), distincts, jamais un en-tête fixe du descripteur.
  - **Bloc `oauth`** (D-285) : `grant` = `authorization-code` seul (mot de passe et tout autre octroi refusés avec motif), `authorizePath`,
    `tokenPath`, `scopes` (1 à 10 mots), `redirectPath` (chemin de retour en boucle locale, sans hôte), `clientAuth` = `secret-in-body`
    seul ; seulement avec `auth = ['oauth2']` ; adresse suggérée en https seulement. Un bloc ou l'autre, jamais les deux.
  - **Réservés aux descripteurs fournis** (correction 13) : `parseDescriptor(json, { origin: 'fourni' })` / `providedSourceDescriptorSchema`
    les acceptent ; `parseDescriptor(json)` et `restSourceDescriptorSchema` (descripteur de l'espace, origine inconnue) les refusent.
  - **Sous l'origine et le chemin de base** : chemins d'accès relatifs (lettres, chiffres, `. _ ~ -`, `/` ; ni `/` en tête, ni `:`,
    `%`, `?`, `#`, ni segment `.`/`..`) ; `accessUrl(base, chemin)` résout sous la racine saisie et refuse toute autre origine, tout
    chemin hors de la base, une adresse saisie avec requête, fragment ou identifiants.
  - **Pagination** `range-param` (`range=<début>-<fin>`) et `start-limit` (`start`, `limit`) : fenêtre posée par le moteur dès la
    première page (`firstPageUrl`) et interdite dans la requête du descripteur ; total lu dans `Content-Range` (`parseContentRange`,
    `0--1/0` = vide) ; suivante si `début + pageSize < total` ; en-tête absent, illisible ou incohérent (début rendu ≠ demandé, début ≥
    total) avec des enregistrements → motif ; total > `CONNECTOR_MAX_ROWS` → motif dès la première page ; `acceptsPartialContent` (206)
    vrai pour ces deux genres seulement ; `MAX_PAGES` et l'anti-rebouclage inchangés.
  - **Voies** (`descriptor-variants.ts`, correction 9, écart E10) : `parseVariantDescriptor` (deux voies exactement, colonnes communes :
    même liste, même ordre, mêmes genres ; chaque voie validée comme descripteur plat pour son origine) ; `resolveVariant` (fonction
    pure : rend un `RestSourceDescriptor` plat validé, copie indépendante de l'entrée) ; `descriptorForSource(d, remote.source, origin)`
    (voie choisie par `remote.source.variant`, champ facultatif ajouté à `remoteConfigSchema` : absente, inconnue, ou demandée à un
    connecteur à une voie → motif). Consommateurs du descripteur plat inchangés.
  - **Règle d'usage** (correction 11) : descripteur de la voie choisie ; blocs d'accès seulement d'un descripteur fourni (seconde
    défense) ; voie `oauth` jamais en http, même avec l'accord explicite ; authentification offerte par la voie ; « aucune » refusée
    pour une voie à session ou OAuth ; `session-key` et `oauth2` réservés aux sources REST (`SOURCE_ONLY_AUTHS`) et **refusés tant
    que le moteur ne les traite pas** (`UNTREATED_SOURCE_AUTHS`) : aucune connexion de ces genres n'est utilisable après E7-0.
- **Commandes et résultats** (2026-12-05) : essais rouges d'abord (`8ca520973` : module absent, aucun essai chargé) ; `npm run typecheck` :
  sortie 0 ; `npm run lint:boundaries` : « conformes » ; vitest **un fichier à la fois** : les 66 fichiers `tests/{unit,integration,unit-web}/conn*`
  verts (960 essais, dont `connectors-descriptor-variants` 55), puis 38 fichiers d’essais de garde touchant les contrats (`aud-4-*`, `acces-fuites-*`,
  `tl3-sans-effet`, `secrets-bornes`, `providers*`, `recovery-fields-inventory`, `t12-sans-methode-cachee`, `mineurs-passe-v11`,
  `m1-mots-ecrans`…) verts ; avant recalage, seules les deux attentes figées prévues échouaient ; `node scripts/build.mjs` : sortie 0 ;
  contrôle des chevauchements statique au début et à la fin : « aucun chevauchement trouvé » (signaux préexistants seulement) ; recherche
  dans les 610 branches distantes : aucun `descriptor-variants`.
- **Mutations** (une par règle, 53, script hors dépôt) : 51 tuées. Survivantes, expliquées : (a) le contrôle d'origine et de chemin de
  base qui suit la forme dans `accessUrl` (seconde défense inatteignable : la forme refuse déjà tout chemin qui sortirait) ; (b) la copie
  de l'assemblage dans `resolveVariant` (redondante : la validation par le schéma rend déjà une copie ; gardée par prudence).
- **Choix de la session, à confirmer** : (1) noms `session-key` et `oauth2` (la note proposait `glpi-cle` et `oauth2-client`) ; (2) deux
  genres de pagination distincts, comme le dit la consigne E7-0, au lieu d'un genre `content-range` à sous-mode (note) ; (3) position de
  la page suivante calculée sur la fenêtre demandée, le total seul lu dans l'en-tête ; (4) deux voies **exactement**, clés de forme
  libre (`^[a-z][a-z0-9_-]{0,31}$`, la note proposait la liste fermée `v2`, `historique`), libellé de voie obligatoire ; en-têtes fixes
  et en-tête de jeton par voie, documentation commune ; (5) `remote.source.variant` lu comme « type du descripteur » de
  `contracts/api/connectors.ts` (écart E10 attribué à E7-0 par la note) ; (6) ouverture et fermeture de session en `GET` fixé par le
  moteur, pas par le descripteur ; fermeture obligatoire ; (7) « aucune » reste admise pour un descripteur sans bloc d'accès (point ouvert
  de CONN-JT2 inchangé) ; (8) refus de `session-key` et `oauth2` jusqu'à leur moteur.
- **À reprendre par E7-1 et suivantes** : `descriptor-source.ts`, `service.ts` et `sources/rest.ts` lisent le descripteur par
  `descriptorForSource` (le même que juge la règle) et élargissent `AvailableDescriptor.descriptor` et `PROVIDED_DESCRIPTORS` à
  `AnySourceDescriptor` ; la lecture pose la première fenêtre par `firstPageUrl`, accepte 206 par `acceptsPartialContent`, bâtit chaque
  adresse d'accès par `accessUrl` puis `allowedUrl` ; retirer `session-key` (E7-1) puis `oauth2` (E7-2) d'`UNTREATED_SOURCE_AUTHS`
  (`usable.ts` : attribution à demander) ; le formulaire (`authChoices`) filtre encore les nouveaux genres ; les champs de
  `connectors.setSecret` (clé d'accès distant, jeton d'application, identifiant et secret du client) ne sont **pas** ajoutés (hors
  attribution E7-0). `docs/CONTRACTS.md` : à écrire par la coordination (P-6 : contrat du descripteur, `WEBDAV_AUTHS`, `remote.source.variant`).
- **Limites** : aucune lecture GLPI possible, aucune session ni connexion OAuth ouverte ; suite vitest complète (2 217 fichiers) et e2e
  non lancés (aucun écran changé) ; aucune exécution GitHub Actions ; aucun vrai serveur. Rien n'est « terminé » au sens de l'UC :
  le contrat est prêt pour E7-1, intégration sur le produit assemblé à faire au moment C.

#### Moment C d'E7-0 (coordination, 2026-12-05)

Relecture indépendante : **conforme avec réserves**, aucune bloquante ; 18 mutations rouges ; descripteurs existants inchangés.
Intégrée (`0cadafd86`). `remote.source.variant` acté dans E7-0 ; ligne de `docs/CONTRACTS.md` § 8 écrite (CH-322). **À reprendre par
E7-1** : R4, défaut réel de `paging.ts` (`contentRangeNext` : une page courte saute des enregistrements ; motif si `records <
min(pageSize, total − début)`, essai rouge d'abord ; aujourd'hui impossible dans le produit, `rest.ts` refusant tout statut autre que
200) ; R5 (`descriptorForSource` dans `descriptor-source.ts`, `service.ts`, `rest.ts` ; `{ origin: 'fourni' }` ; `firstPageUrl`,
`acceptsPartialContent`, `accessUrl` puis `allowedUrl` ; `authChoices` ; champs de `setSecret`) ; R6 (convention de l'adresse de base :
racine de GLPI ou chemin `apirest.php`) ; `usable.ts` attribué à E7-1 (retirer `session-key` des genres non traités) puis à E7-2
(`oauth2`). *(Orchestrateur, D-284, D-285.)*

### E7-1 — voie historique de GLPI, 9.5 → 12 (niveau 3 ; Opus 5.5, effort élevé) *(Orchestrateur, moment A, D-284, D-285, D-287.)*

Base : l'assemblage qui contient E7-0. Contenu (note § 8, tranche E7-1, et corrections ci-dessus, qui prévalent) : accès « session »
autour de la lecture et du test (ouverture par la clé d'accès distant de la personne, « Jeton d'API », plus jeton d'application
facultatif ; fermeture même en cas d'échec, avec son propre délai court) ; jeton de session jamais rangé, affiché ni journalisé ;
pagination `range-param` (toujours envoyer `range` ; un 206 jamais lu comme « page suivante » ; **R4** : une page courte donne un
motif, jamais un saut silencieux) ; `rest.ts` accepte 206 pour ces genres seulement ; chaque requête bâtie par `accessUrl` puis contrôlée
par `allowedUrl` ; refus lisibles par le **code** d'erreur de GLPI seulement (liste fermée) ; descripteur `glpi` (variante
`historique`), entrée de catalogue en « testé sur serveur simulé » ; **R5** (`descriptorForSource` partout, `{ origin: 'fourni' }`,
`authChoices`, champs de `setSecret` pour la clé et le jeton d'application) ; **R6** (adresse de base : racine de GLPI, chemin
`apirest.php` ajouté par le descripteur ; essayé) ; `usable.ts` : `session-key` retiré des genres non traités ; correspondances de même
forme d'une voie à l'autre (14) ; interface de l'« accès » fixée pour les deux voies (15). Serveurs simulés GLPI 10 et 12 (API
historique), d'après la documentation des échanges, **aucune ligne de GLPI copiée**. Guide 12 : réglages à demander à l'administrateur
de GLPI (API activée, client d'API qui couvre les postes, connexion par jeton) et « la clé donne tous les droits du compte ».

**Fichiers attribués E7-1** : `src/backend/modules/connectors/{remote,usable,service,descriptor-source}.ts`,
`src/backend/modules/connectors/sources/{rest,index}.ts`, `src/backend/modules/connectors/session-key.ts` (nouveau, nom générique),
`src/core/connectors/paging.ts` (R4), `src/core/connectors/descriptors/{glpi,index}.ts` (`glpi.ts` nouveau),
`src/core/connectors/catalog/glpi.ts` (nouveau) et sa ligne d'import dans `src/core/connectors/catalog.ts`,
`src/renderer/features/connectors/{ConnectionForm,ConnectionAccess}.tsx`, `src/renderer/features/connectors/sources/{RestSourceForm.tsx,source-choice.ts}`,
`tests/helpers/simulated/rest-profiles/glpi.ts` (nouveau), `tests/integration/connectors-glpi.test.ts` (nouveau),
`tests/e2e/conn-glpi.spec.ts` (nouveau), `docs/guide/12-connecteurs-assistants.md`, ce journal sous « #### Note de livraison E7-1 ».
Passage P-6 seulement si une méthode d'API nouvelle est inévitable (à éviter : la clé passe par `connectors.setSecret`). **Jamais** :
le registre, `.github/`, `src/core/access/**`, `src/backend/modules/sync/**`, `docs/CONTRACTS.md`, un vrai serveur GLPI.
