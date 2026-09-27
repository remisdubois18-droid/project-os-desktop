# Livraisons aux sessions Cloud

Ajout seul, ordre chronologique. Une livraison n'est « livrée » qu'avec une preuve : voir le mécanisme dans `README.md`.
Livré ne veut pas dire appliqué : l'application se prouve par un commit et une vérification.

## Sessions et branches

| Chantier | Session | Branche | État au 2026-09-27T00:20Z |
|---|---|---|---|
| Coordination | `session_01DicSTsgHcvBZyier39WbgU` | `claude/cool-curie-c6snmd` | active |
| A — résilience | `session_01TRU6Auo2sqLsqeBwzjPvMs` | `claude/chantier-a-resilience` | clos, intégré |
| B — Studio | `session_01Vy4z2Z4rU1sTStPciyf4ob` | `claude/chantier-b-studio` | clos, intégré (reprise comprise) |
| C — réunions | `session_01RvMVEwFUVduyiTEzc4UHSM` | `claude/chantier-c-reunions` | clos, intégré |
| D — documents | `session_01VDbuTkErgLeV7o2RYRo7GQ` | `claude/chantier-d-documents` | relancé, actif ; relance `a08bbba` non intégrée |
| E — risques et budget | `session_01SPjCdKvM9NuAHk4y9qwkM8` | `claude/chantier-e-risques-budget` | clos, intégré |
| F — portefeuille | `session_0174ajFbPeCozgKbKr8p3Zgm` | `claude/chantier-f-portefeuille` | clos, intégré |
| G — Studio 2 | `session_01EH1Lst7xDfpzM5mu6YJLm1` | `claude/chantier-g-studio-2` | compte rendu final (`c28c9ca`), intégration en cours |
| H — import | `session_01X5Y37pc8Cgf8nDRpad6wmc` | `claude/chantier-h-import` | actif (`562fb94`) |

## Registre

### LIV-20260926-2140-A, -B, -C — Messages initiaux des chantiers A, B et C
- Mécanisme : `create_session` avec message initial (texte dans l'historique de la session de coordination).
- Preuve : sessions créées à 21:40:00Z (A), 21:40:15Z (B) et 21:40:32Z (C). Chaque chantier a remis son compte rendu
  dans sa fiche, et ce travail a été intégré : A et C avant `6d2b0ad` (22:07Z), B avant `6bb9d34` (22:10Z).
- Résultat : livrées.

### LIV-20260926-2213-D, -E — Messages initiaux des chantiers D et E
- Mécanisme : `create_session` avec message initial.
- Preuve : sessions créées à 22:13:56Z (D) et 22:13:58Z (E). Comptes rendus intégrés : E avant `16e2524` (22:39Z),
  D avant `9f2ee02` (23:10Z).
- Résultat : livrées.

### LIV-20260926-2301-F — Message initial du chantier F
- Mécanisme : `create_session` avec message initial.
- Preuve : session créée à 23:01:32Z ; compte rendu intégré avant `f2a9c51` (23:27Z).
- Résultat : livrée.

### LIV-20260926-2328-G et LIV-20260926-2332-H — Messages initiaux des chantiers G et H
- Mécanisme : `create_session` avec message initial.
- Preuve : sessions créées à 23:28:19Z (G) et 23:32:10Z (H). Commits ultérieurs sur leurs branches : G `5039a09`,
  H `1a56150`.
- Résultat : livrées.

### LIV-20260926-2347-G — Changement de périmètre du chantier G (formules et formulaires)
- Expéditeur : coordination. Destinataire : `session_01EH1Lst7xDfpzM5mu6YJLm1`, branche `claude/chantier-g-studio-2`.
- Contexte : chevauchement B/G signalé par le propriétaire (2026-09-26T23:39Z). La session G a été interrompue au
  préalable (`interrupt_session`, 23:42:56Z) pour éviter deux implémentations concurrentes.
- Message exact : « Message de la coordination (branche claude/cool-curie-c6snmd) — changement de périmètre du
  chantier G, à appliquer avant de continuer. … » (quatre points : formules de B retenues, `form-layout.ts` de la
  coordination fait foi, travaux restants (a) à (d), procédure de fusion). Texte intégral dans le compte rendu de G
  (`docs/chantiers/G-studio-2.md` sur sa branche, « Changement de périmètre ») et dans l'historique de la session de
  coordination.
- Déclencheur : `trig_013DJFwZ3SKkk3r7WSdL2XK6` (supprimé après usage).
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-26T23:47:04.811Z`,
  `session_id = cse_01EH1Lst7xDfpzM5mu6YJLm1`.
- Résultat : **livrée**. Application constatée : commit G `21dc934` (23:49Z), fusion de la coordination, formules
  confiées à l'éditeur de B.

### LIV-20260926-2355-H — Méthodes fournies ramenées (information)
- Expéditeur : coordination. Destinataire : `session_01X5Y37pc8Cgf8nDRpad6wmc`, branche `claude/chantier-h-import`.
- Message exact : « Information de la coordination (branche claude/cool-curie-c6snmd, commit 63c344c), à prendre en
  compte sans interrompre ton périmètre (UC-06 Import, fiche H-import.md inchangée) : … » Il indique :
  - versions courantes `builtin.simple` 1.3.0 et `builtin.phases` 1.0.0 ;
  - méthodes d'exemple dans `tests/fixtures/example-methods.ts` ;
  - fusion de la coordination en fin de chantier ;
  - pas de seuils par défaut.
  Texte intégral dans l'historique de la session de coordination.
- Déclencheur : `trig_01QKfJd1FGiKfhamWCZu15J8` (supprimé après usage).
- Preuve : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`, `fired_at = 2026-09-26T23:55:13.187Z`,
  `session_id = cse_01X5Y37pc8Cgf8nDRpad6wmc`.
- Résultat : **livrée**. Accusé de réception : non demandé à l'époque.

### LIV-20260927-D-R16 — Décision R-16 transmise au chantier D (test de livraison réelle)
- Expéditeur : coordination. Destinataire : `session_01VDbuTkErgLeV7o2RYRo7GQ`, branche `claude/chantier-d-documents`,
  session **active** (relancée par le propriétaire).
- Objet : décision R-16 (REP-20260927-0014-R-16). Le message indique qu'elle remplace la formulation précédente. Il
  demande d'adapter contrat, persistance, interface et tests, rappelle les règles, et demande un accusé de réception.
- Message exact : texte intégral ci-dessous.
- Déclencheur : `trig_01NRiFFMggso4JHiNqx5rTAY`, créé à 00:17:32Z, tiré, puis supprimé après lecture de la preuve.
- Preuve (`get_trigger`) : `last_run.status = ROUTINE_RUN_STATUS_SUCCEEDED`,
  `fired_at = 2026-09-27T00:17:35.364767457Z`, `finished_at = 2026-09-27T00:17:35.376300Z`,
  `session_id = cse_01VDbuTkErgLeV7o2RYRo7GQ`, qui correspond bien à la session D.
- Résultat : **livrée**. Accusé de réception « LIV-20260927-D-R16 reçu » : attendu au journal de la fiche D.
- Texte intégral envoyé :

> Message de la coordination (session session_01DicSTsgHcvBZyier39WbgU, branche claude/cool-curie-c6snmd) au chantier D — référence LIV-20260927-D-R16. Décision produit R-16, confirmée par le propriétaire le 2026-09-27 à 00:14 UTC. À intégrer à ton travail en cours.
>
> 1. Cette décision REMPLACE la formulation précédente du propriétaire (00:12 UTC), qu'il retire comme erreur de cadrage. Ignore toute référence à une méthode, un pack, une organisation ou un territoire précis. La décision concerne uniquement Project OS en général. N'écris aucun contexte métier particulier dans le code, les tests, la fiche ou ton compte rendu.
>
> 2. Décision R-16 (texte de référence) : « La bibliothèque doit permettre des modèles documentaires anonymisés et sans appartenance : un modèle générique existe sans être rattaché à une méthode, un pack, une organisation ni un projet ; il contient des champs neutres et aucune identité ou métadonnée identifiante par défaut. L'utilisateur peut le créer, importer, prévisualiser, copier, conserver, archiver, restaurer et réutiliser, puis l'associer ou le personnaliser volontairement plus tard. Aucun modèle utilisateur n'est retiré automatiquement quand un catalogue évolue. »
>
> 3. Demande du propriétaire : adapter contrat, persistance, interface et tests du module Documents. Constat de la coordination sur la base actuelle, à confirmer par ton audit : `TemplateSummary.methodKey` et `typeKey` sont obligatoires ; `documents.importTemplate` exige un rattachement ; il n'existe pas de copie de modèle ; la restauration d'un modèle archivé n'existe que par `documents.updateTemplate({ archived: false })` (à rendre visible dans l'interface si elle ne l'est pas) ; aucune propriété identifiante du fichier importé n'est retirée.
> (a) Contrat `documents.*` (`src/core/contracts/api/documents.ts`, qui t'est attribué) : modèle de bibliothèque sans rattachement ; association à une méthode et à un type, puis dissociation, par action volontaire ; copie ; archivage et restauration ; prévisualisation sans projet sur des valeurs neutres. Les ajouts restent compatibles avec les appels existants.
> (b) Persistance : migration additive `documents.0002_*`. Modèles, versions et documents existants conservés sans suppression ni conversion silencieuse ; les rattachements actuels restent valides.
> (c) Anonymat par défaut : à l'import d'un modèle, aucune identité ni métadonnée identifiante conservée par défaut (propriétés du fichier : auteur, dernier modificateur, société, gestionnaire, modèle d'origine…). L'écran dit ce qui a été retiré. La conservation doit être un choix explicite. Les emplacements et les champs proposés restent neutres.
> (d) Évolution d'un catalogue (nouvelle version de méthode, méthode dépréciée, pack remplacé) : aucun retrait automatique. Signaler le modèle comme obsolète ou remplacé au niveau du catalogue, avec restauration et personnalisation possibles.
> (e) Interface : bibliothèque de modèles (créer, importer, prévisualiser, copier, archiver, restaurer, réutiliser, associer, dissocier), avec filtre « sans rattachement ».
> (f) Tests : unitaires (anonymisation, copie, association), intégration (migration sur un espace existant, aucun modèle perdu, rattachements conservés), e2e sur Electron réel avec relance.
>
> 4. Règles : ne modifie pas les contrats du noyau (`src/core/contracts/method.ts`, `entities.ts`, `api/core.ts`). Si tu en as besoin, écris une question dans ta fiche, section « Demandes au coordinateur », au format de `docs/coordination/README.md` (publié sur la branche de coordination, à fusionner avant usage) : ID stable D-7, D-8…, statut « en attente d'une réponse », ta session et ta branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer. Pousse ta branche, puis poursuis ce qui ne dépend pas de la réponse. Branche claude/chantier-d-documents uniquement, pas de pull request. Fusionne origin/claude/cool-curie-c6snmd avant ton compte rendu final. Compte rendu final dans ta fiche avec preuves : npm run verify et npm run licenses.
>
> 5. Accusé de réception demandé : une ligne au journal de ta fiche, « LIV-20260927-D-R16 reçu », avec date et heure UTC.

## Relances hors coordination (consignées, sans preuve de livraison détenue par la coordination)

- Reprise du chantier B, demandée par le propriétaire le 2026-09-26. Travail constaté sur la branche B, puis intégré
  (`0f3b248`, 23:46Z).
- Relance du chantier D constatée par le commit `a08bbba` (2026-09-26T23:47Z), initiateur non consigné. Nouvelle
  relance par le propriétaire, annoncée le 2026-09-27 vers 00:12Z, pour un audit ; elle est suivie de
  LIV-20260927-D-R16.
