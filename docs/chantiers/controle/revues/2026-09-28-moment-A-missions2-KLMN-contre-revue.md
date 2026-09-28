# Contre-revue indépendante — moment A des missions 2 de K, L, M, N, version 2 (2026-09-28)

Revue faite en lecture seule : aucun fichier du dépôt n'a été modifié, rien n'a été commité. Objet :
`scratchpad/gen/missions2-v2.md` (décisions D2-1 à D2-6), comparé à la première revue `scratchpad/gen/revue_A2_KLMN.md`.

**VERDICT GLOBAL : chevauchement à résoudre**

Sur les 35 constats A2 : 16 traités, 4 retirés (P-4), 15 traités en partie, aucun laissé sans suite. La v2 laisse
toutefois passer quatre risques de seconde implémentation :

- les contrôles d'adresse et le secret lié à son adresse (M) ne sont pas nommés : K et N réécriraient ces règles ;
- la lecture XLSX de l'import n'est pas imposée à L ;
- la copie d'un fichier audio volumineux n'a pas d'outil commun ;
- le moteur de transcription et les propositions de M peuvent passer à côté de ce qui existe déjà.

Les dépendances croisées d'ordre ne sont pas nommées non plus. Les corrections sont surtout des précisions de texte et
des pré-câblages de la coordination.

| Chantier | Verdict | Parties bloquées (P-4) | Parties libres |
|---|---|---|---|
| K | chevauchement à résoudre | client du poste : adresse et jeton (A2b-G-1) ; précisions pour M et N avant leur intégration (A2b-G-2) ; écran et client avant le pré-câblage (A2b-G-3) | ADR complétée ; horodatage logique hybride (identifiant du nœud passé en paramètre) ; squelette du serveur |
| L | chevauchement à résoudre | lecture des classeurs `.xlsx` modèles (A2b-L-1) | FMT-3 (`.pptx`, `.odp`) ; `.ods` ; contenu actif ; formules écrites comme texte ; déclarations et matrice |
| M | chevauchement à résoudre | import et stockage de l'audio (A2b-M-1) ; moteur externe (A2b-M-2) ; extraction d'actions (A2b-M-3) ; cible d'accès (A2b-M-4) | accords et notice ; réglages et aperçu de la conservation ; types de transcription dans `catalog.ts` ; moteurs simulés |
| N | chevauchement à résoudre | `network.hosts` (A2b-G-1, A2-N-6) ; application par politique de `data.write` (A2b-N-1) ; point 4 « plafond » en mode équipe (A2b-N-2) | `data.write` en propositions par le dispatcher ; `files.choose` par `shell.chooseFile` ; suffixes par `templateExtensions()` |

## Faits vérifiés

- **Têtes après `git fetch origin`** : coordination `336c731` ; K `3125df3` (8 commits non intégrés) ; L `d73dea4`
  (13 commits, dont la demande L-5 de 10:50Z) ; M `3ccf5bb` (15) ; N `2bbf24a` (15) ; A à J et CTRL : 0.
- **Pré-câblage non poussé de la coordination** (`scratchpad/wt-ec25`) :
  - `src/main/main.ts` : refus des demandes et des vérifications de permission ;
  - `tests/e2e/permissions.spec.ts` ;
  - `src/backend/modules/meetings/access.ts` (`resolveMeetingsAccessTarget`, qui lit `meeting_details`).

  L'hôte des extensions de N a déjà ses propres refus (`src/main/extension-host/host.ts:90-91`) et l'interface n'utilise
  pas le presse-papiers : D2-3 ne casse rien de ce qui est visible.
- **Contrôle automatique** :
  - `check-overlaps.mjs --statique` : 0 bloquant ;
  - `--chantier K`, `M`, `N` : « aucun chevauchement trouvé », avec rappel de CH-35 et CH-36 (corrigés sur branche) ;
  - `--chantier L` : « chevauchement à résoudre », seulement à cause de CH-37, resté « à résoudre » alors que la
    relance 1 de L l'a corrigé (`e1eee20`) : voir A2b-L-3.
- **Simulation des attributions de la v2** : j'ai copié l'assemblage et les fiches des branches (`git archive` vers
  `scratchpad/sim-a2b`) et ajouté les motifs de K, L et M. Résultat de `--statique --racine` : 0 `ATTRIBUTION_DOUBLE`.
  Aucun des chemins nouveaux n'existe sur une branche (`git ls-tree`).
- **Lu** :
  - `PROCEDURE.md` et le registre ;
  - fiches K, L, M, N dans leur version de branche ;
  - `REGISTRE_DECISIONS.md` : R-04, R-19, R-22, R-23, R-29, R-31, RC-01 à RC-04 ;
  - `ECARTS.md` : EC-44, EC-45 ; EC-46 est absent à `336c731` ;
  - `check-boundaries.mjs`, `build.mjs`, `tsconfig.node.json` ;
  - le code cité dans chaque constat.

## Tableau A2 → état

| A2 | État | Comment, ou ce qui manque |
|---|---|---|
| G-1 | traité (engagement) | La coordination écrit fiches, attributions et lignes `prévu`, puis rejoue le contrôle. Rien n'est encore écrit à `336c731`. Ma simulation : aucune attribution double. |
| G-2 | partiel | Seule la relance 2 du chantier lui-même est exigée ; les préalables croisés ne sont pas nommés (A2b-G-2). |
| G-3 | partiel | M : « au lancement ». K : « vide jusqu'au pré-câblage », sans ordre. Contrats `api/{sync,recordings}.ts` non attribués, interface non inscrite (A2b-G-3). |
| G-4 | partiel | D2-1 couvre `transport.ts` et `xlsx-sheet.ts`. Manquent `endpoint.ts`, `secret-binding.ts` et `status.ts` de M (A2b-G-1). |
| G-5 | retiré (P-4) | D2-5 et EC-46 (EC-46 encore à écrire dans `ECARTS.md`, P-10). Effets de bord chez K : A2b-K-2. |
| G-6 | partiel | N : dispatcher. M : D2-6 contredit le code de P5 (A2b-M-3). K : l'ADR ne cite pas EC-44 pour l'application d'une opération reçue (mineur). |
| K-1 | traité | ADR complétée et acceptée ; capture hors mission ; contrat de capture pré-câblé ensuite par la coordination. |
| K-2 | traité | ADR-K4 dans l'ADR ; créations concurrentes hors mission. |
| K-3 | traité | Promotion après C5, en réutilisant l'archive de sauvegarde. |
| K-4 | partiel | `boundedFetch` est imposé, mais ni le contrôle d'adresse ni le jeton lié à son adresse (A2b-G-1). |
| K-5 | traité | `src/backend/sync-server/**` est typé et contrôlé. Le processus séparé se teste sans pré-câblage (A2b-K-3). |
| K-6 | traité | HTTPS hors du poste, identifiants hors de l'espace, premier administrateur, limites, protocole seul ; tests. |
| K-7 | traité | C4 passe en mission 3. |
| K-8 | traité | Espace individuel inchangé, processus séparé, `npm run licenses`. |
| K-9 | partiel | Précisions M-2 et N prévues ; celles de `recordings.*` (R-31) absentes (A2b-K-1). |
| L-1 | partiel | Écriture par M (D2-1). La lecture par `src/core/imports/xlsx.ts` n'est pas imposée (A2b-L-1) ; `tests/fixtures/imports/xlsx-builder.ts` n'est pas cité. |
| L-2 | retiré (P-4) | Export des vues hors mission ; pré-câblage de la coordination à venir. |
| L-3 | traité | Macros, liens externes, DDE, connexions ; `=`, `+`, `-`, `@` écrits comme texte. |
| L-4 | traité | `templateExtensions()` (`src/core/formats/matrix.ts:199`, sur l'assemblage) cité dans les missions de L et de N. |
| L-5 | traité (faits) | EC-45 livré (`522491b`) et branché par la relance 2 de L (`7af3f22`) ; à confirmer au moment C. |
| L-6 | partiel | UC-16 à UC-18 retirés. Manquent `npm run licenses`, le rejeu de `xlsx-sheet.test.ts` et `connectors-formats.test.ts`, la normalisation F3 des classeurs. |
| M-1 | partiel | D2-2 fixe le dossier, mais `writeFileAtomic` travaille en mémoire (A2b-M-1). La règle de K pour les fichiers est générique (K `targets.ts:25-30` : premier segment identifiant → projet par l'historique) ; `files/recordings/<réunion>/` est donc couvert, à prouver par un test. |
| M-2 | retiré (P-4) | Composants « prêts à brancher » sans point de montage (A2b-G-3). |
| M-3 | partiel | Réutilisation de P5 imposée ; aucun parcours d'examen unique désigné (A2b-M-3). |
| M-4 | partiel | Précision non planifiée chez K (A2b-K-1) ; la cible réunion → projet doublerait `meetings/access.ts` (A2b-M-4). |
| M-5 | traité | Écrit comme information, avec question ouverte. Écrire aussi : « application automatique (R-31) hors mission ». |
| M-6 | traité | Refus par défaut (D2-3) ; moteur local seulement « conçu », donc aucun sous-processus. |
| M-7 | partiel | Manquent : aucun fragment de clé dans les messages, mode équipe, état « testé sur serveur simulé » prouvé, moteur local absent signalé, `npm run licenses`. |
| N-1 | traité | `shell.chooseFile` par le dispatcher (`main.ts:152`), lecture seule. Aligner le libellé « Lire ou écrire » (N `permissions.ts:34`). |
| N-2 | traité | `scopeContains` en lecture seule, mais il n'existe que sur la branche K (A2b-G-2). |
| N-3 | retiré (P-4) | Le point 4 « plafond » reste ambigu sans accord du poste (A2b-N-2). |
| N-4 | traité | Règle écrite (déclaration plus politique). Mineur : l'écran de politique doit dire que le courtier ne peut pas vérifier qu'une extension avec réseau n'utilise pas d'IA (D-08). |
| N-5 | partiel | Écriture par le dispatcher ; la source commune de la liste RC-04 n'est pas désignée (A2b-N-1). |
| N-6 | partiel | HTTPS et adresses privées couverts. Manquent : normalisation (IDN, port) ; contrôle de l'adresse **résolue** (DNS rebinding : passer par le `fetchFn` de `boundedFetch`) ; aucun identifiant ambiant ; `scrubSecrets` ; `endpoint.ts` (A2b-G-1). |
| N-7 | partiel | Plan §4 et parcours isolé couverts. Manquent `npm run licenses` et « aucune diffusion avant X4 ». |

## Nouveaux constats

| Id | Type | Preuve | Constat | Correction |
|---|---|---|---|---|
| A2b-G-1 | Seconde implémentation probable (K, N) | Branche M `3ccf5bb` : `src/core/providers/endpoint.ts:19-47` (`checkEndpoint` : http ou https, aucun identifiant, http refusé hors de la boucle locale sauf accord ; `isLoopbackHost`, `originOf`, `hostOf`, `destinationLabel`) ; `secret-binding.ts:1-40` (`bindSecret` et `readBoundSecret` : un secret ne part jamais vers une autre origine) ; `status.ts` | K, point 4 (« HTTPS exigé hors de la boucle locale », jeton du poste) revient à `checkEndpoint` avec `bindSecret`. N, point 3, est le même analyseur, avec la règle inverse pour la boucle locale et les plages privées en plus. D2-1 ne nomme que `transport.ts`. | Étendre D2-1 : `TECH.transport-http` = `transport.ts`, `endpoint.ts`, `secret-binding.ts` ; ligne pour `status.ts` (ou inclusion) ; responsable M, ajouts seulement. K range son jeton avec `bindSecret` (`ctx.secrets`, clé `sync/<espace>/…`). Détection des adresses privées et de lien local : demande additive à M, ou un seul fichier de N. |
| A2b-G-2 | Dépendance (P-8) | `transport.ts`, `endpoint.ts`, `secret-binding.ts`, `status.ts` sur la branche M seulement ; `scopeContains` sur la branche K seulement (`delegation.ts:37`) ; méthodes `extensions.grant`, `setPolicy`, `run` sur la branche N seulement | N dépend de K et de M ; K dépend de M (points 1, 4, 5). Le point 2 de K vise des méthodes absentes de l'assemblage, que le test d'exhaustivité ne peut pas relier à `API_PARAM_SCHEMAS`. | Écrire l'ordre d'intégration des relances 2 : **M, puis K et N** (L est indépendant). Le point 2 de K part après l'intégration de M et de N. |
| A2b-G-3 | Contrat non pré-câblé, point de montage absent | `check-boundaries.mjs:55-61` (fonctionnalités d'interface et modules backend isolés) ; `src/renderer/features/registry.ts` (coordination) ; précédent `CONTRACTS.md:217` | `features/recordings` et `features/sync` ne peuvent être montés par aucune autre fonctionnalité : testables à l'unité seulement. Sans pré-câblage **avant** le lancement, l'écran de K (point 5) et les réglages de M n'ont ni API ni section. | Avant le lancement, la coordination pré-câble le contrat vide, le module et l'inscription d'interface de `sync` et de `recordings` (section, ou écran dans `features/access` pour K). Elle attribue `api/sync.ts` à K et `api/recordings.ts` à M. Le panneau de réunion reste hors mission. |
| A2b-K-1 | Travail non planifié | R-31 (« relance : chantier K, capacité de conservation ») ; M, point 4 ; K, point 2 (M-2 et N seulement) | Sans précision, `recordings.applyRetention`, qui supprime de l'audio, suit la règle par défaut (espace, écriture) et serait accordé par toute permission « écriture » large. | Transmettre à K les noms pré-câblés (A2b-G-3). Ajouter la nature « administration » au point 2, ou à une relance nommée avant l'intégration de M. |
| A2b-K-2 | Décision EC-46 pas encore prise | Fiche K l.378-383 (horodatage avec identifiant de poste, tables propres au poste) | L'horodatage (point 3) et le stockage de l'adresse (point 5) pourraient créer un identifiant de poste ou une donnée propre au poste avant EC-46. | Écrire : identifiant du nœud passé en paramètre, aucun identifiant de poste créé ni stocké ; adresse dans les tables du module `sync` de l'espace ; jeton dans le coffre. |
| A2b-K-3 | Mineur | `tests/integration/backup-interruptions.test.ts:12-14,142` (`buildSync` d'esbuild puis `spawn`) | Le critère « processus séparé lancé dans un test » est tenable sans toucher `build.mjs` ni `package.json`. | Le dire dans la mission, pour éviter une modification hors attribution. |
| A2b-L-1 | Seconde implémentation probable | `src/core/imports/xlsx.ts` (`workbookSheets`, `sharedStrings`, `dateStyles`, `readSheet`, `serialToIso` ; `UC06.xlsx`, H, maintenu par la coordination), déjà réutilisé par M (`connectors/files.ts:16,163-172`) ; D2-1 ne parle que d'écriture | L'import, l'aperçu et le repérage des emplacements dans les classeurs modèles relisent le même format dans `src/core/spreadsheets/**`. | Imposer `imports/xlsx.ts` en lecture seule ; extension (plusieurs feuilles, texte enrichi) par demande à la coordination. Corpus par `xlsx-builder.ts`. Lecteur ODS : même forme `CsvParseResult`. Contenu actif : étendre `src/core/documents/active-content.ts` (L, l.95-96 : `word/` seulement) à `xl/` et `ppt/`, sans second détecteur. |
| A2b-L-2 | Demande croisée (P-9) | Fiche L, L-5 (`98be0db`, « en attente ») : `documents.inspectFile` gagne `unreadable` et `unreadable_part` | Change ce que lit `plan.ts` des extensions (N). | Répondre à L-5 et le recopier dans la mission de N. |
| A2b-L-3 | Statut (P-10) | Registre l.253 : CH-37 « à résoudre » ; `e1eee20` (messages communs) | `--chantier L` reste bloquant à tort. | Passer CH-37 à « corrigé sur branche ». |
| A2b-M-1 | Seconde écriture atomique probable | `src/backend/util/files.ts:19-50` (`writeFileAtomic` en mémoire) ; `hash.ts:4` (`sha256` en mémoire) ; deux copies existantes en mémoire : `meetings/service.ts:658-716` (100 Mo), `documents/service.ts:1283-1293` | Un audio de réunion peut dépasser plusieurs centaines de Mo : M écrirait sa propre copie atomique en flux. | À décider avant le lancement : soit la coordination pré-câble `copyFileAtomic` et une empreinte en flux dans `src/backend/util/`, soit la mission fixe une taille maximale avec `writeFileAtomic`. Dans les deux cas, réutiliser `portableFileName` et `sha256`. |
| A2b-M-2 | Seconde implémentation interne à M, entre deux modules | `src/core/providers/catalog.ts:213-270` (`TranscriptionRequest`, `Segment`, `Result` ; `transcription-local`, `transcription-external`) ; réglages, clé liée, adresse, aperçu et journal dans `modules/providers`, que `recordings` ne peut pas importer | Un moteur externe codé dans `recordings` recopierait configuration, clé et aperçu ; le contrat serait écrit une seconde fois dans `src/core/recordings/**`. | Étendre les types de `catalog.ts`. L'envoi passe par une méthode `providers.*` de M (par exemple `providers.transcribe`), appelée par `ctx.app.call` ; l'accord à chaque envoi est tracé par `recordings`. |
| A2b-M-3 | Deux circuits de propositions ; D2-6 contredit le code | P5 : `providers/service.ts:694` (`this.s.proposals.create`, `sourceKind: 'ai'`) ; réunions : `meetings.createProposal`, `UC33.examen`, `UC34` (C, maintenu par la coordination) | L'extraction par P5 tel quel crée des propositions d'IA hors de l'examen de la réunion et sans contrôle des doublons. « M idem par le dispatcher » n'est pas vrai du code réutilisé. | La coordination choisit : (a) propositions d'IA rattachées à la réunion et affichées dans son examen ; ou (b) origine IA acceptée par `meetings.createProposal`. Elle écrit si P5 passe à `ctx.app.call('proposals.create')` ou si le contrôle d'entrée suffit. |
| A2b-M-4 | Copie d'une règle de la coordination | `wt-ec25` `meetings/access.ts` (lit `meeting_details`, non poussé) ; modules backend isolés | `resolveAccessTarget` réunion → projet relirait la table d'un autre module. | `recordings` enregistre le `project_id` à la création (par `meetings.get`, via le dispatcher) et se résout sur sa propre table ; ou précision `entity` sur `meetingId` demandée à K. |
| A2b-M-5 | Limite (R-23, R-31) | R-23 : « locale et externe au choix » ; M, point 2 | Après la mission, seul un moteur externe (testé sur serveur simulé) est activable. Ce n'est pas une contradiction : la transcription est facultative (R-19). | L'écrire en limite ; prévoir le moteur local (avec revue de licence) en mission 3 ; écrire « application automatique hors mission ». |
| A2b-M-6 | Point ouvert | `meetings.addAttachment`, `documents.importFile` | Un audio peut déjà entrer comme pièce jointe ou comme document, hors accord et hors conservation. | L'écrire en limite. Toute passerelle vers le module d'enregistrement demande une décision de la coordination. |
| A2b-N-1 | Seconde implémentation probable | M `src/core/connectors/policy.ts` (`policyVerdict` propre aux connecteurs, `SENSITIVE_DECISIONS` interne) | « Liste minimale commune avec M » ne désigne aucun fichier : N écrirait une deuxième liste. | La coordination désigne le responsable et le fichier d'une constante commune (noyau, ou export de M avec une ligne au registre) ; M et N la lisent. |
| A2b-N-2 | Sécurité, choix R-29 à écrire | N `extensions/migrations.ts:75-88` (accord à un seul niveau, dans l'espace) ; K, point 2 (`grant` en « administration ») ; R-29 (« chaque utilisateur autorise … sur son poste ») | X3 ajoute des permissions à risque. En mode équipe, l'accord de l'administrateur vaudrait pour tous les postes. Le point 4 n'a pas de sens sans accord du poste. | R-29 est déléguée à la coordination : écrire un choix réversible, soit X3 refusé en mode équipe jusqu'à EC-46, soit permis avec une limite affichée. Reformuler le point 4 : « accord actuel contenu dans le plafond de `setPolicy`, vérifié par `scopeContains` ». |

## Serveur, cloud, abonnement, IA, décisions du propriétaire

- **Dépendances imposées** : aucune fonction essentielle ne dépend d'un serveur, d'un cloud, d'un abonnement ou d'une
  IA. Le point de synchronisation est facultatif et rien n'est activé en mode individuel ; la transcription et les
  assistants sont facultatifs ; `network.hosts` n'est accordé qu'explicitement.
- **Décisions du propriétaire** : aucune n'est tranchée à sa place. D2-2 est une information avec question ouverte ;
  D2-5 n'est pas tranchée. Les choix sur R-29 (A2b-N-2) et RC-01 (A2-N-4) relèvent de la coordination : les écrire
  comme choix réversibles.

## Pré-câblages et préalables de la coordination avant lancement

- **Communs** :
  - section « Mission 2 », attributions et lignes `prévu`, puis `check-overlaps` rejoué ;
  - lignes `TECH.xlsx-ecriture` et `TECH.transport-http` (avec `endpoint.ts`, `secret-binding.ts`, `status.ts`) ;
  - lignes `UC30.enregistrement` et `UC31.transcription` pour M ;
  - EC-46 écrit dans `ECARTS.md` ; CH-37 passé à « corrigé sur branche » ;
  - D2-3 (`main.ts`, `permissions.spec.ts`) et `meetings/access.ts` poussés.
- **K** : relances 2 de K et de M intégrées avant les points 1, 4 et 5, et celle de N avant le point 2 ; contrat,
  module et écran `sync` pré-câblés (`api/sync.ts` attribué) ; noms `recordings.*` transmis. Aucune entrée de
  construction à préparer (A2b-K-3).
- **L** : relance 2 de L intégrée ; L-5 répondue et transmise à N ; lecture par `imports/xlsx.ts` imposée. Aucun
  pré-câblage de code : `xlsx-sheet.ts` est identique sur l'assemblage et sur la branche M.
- **M** : relance 2 de M intégrée ; contrat, module et inscription d'interface `recordings` pré-câblés
  (`api/recordings.ts` attribué) ; décisions sur la copie en flux (A2b-M-1) et sur le circuit des propositions
  (A2b-M-3). Micro et panneau de réunion : plus tard (D2-3, A2-M-2).
- **N** : relances 2 de N, de K (`scopeContains`) et de M (`boundedFetch`, `endpoint.ts`) intégrées ; source de la
  liste RC-04 désignée ; choix sur le mode équipe écrit ; L-5 transmise. EC-44 n'est pas nécessaire si N n'écrit que
  par le dispatcher.

## Non vérifié

- La fusion à blanc et `npm run verify` n'ont pas été exécutés : c'est un moment A, et aucun code des missions 2
  n'existe encore.
- La simulation du contrôle a été faite en mode `--statique`, sur les fiches seules.
- Le test `permissions.spec.ts` n'a pas été exécuté.
- La présence de `createSession` dans le Node d'Electron 44 n'a pas été vérifiée.
- La taille réelle des fichiers audio visés (A2b-M-1) est une hypothèse.
- Le comportement de `readSheet` sur des emplacements placés dans des cellules à texte enrichi n'a pas été testé.
