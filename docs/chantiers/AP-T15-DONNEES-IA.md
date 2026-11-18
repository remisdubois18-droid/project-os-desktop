# AP-T15 — Réglage des données envoyées à l’IA

- **Branche** : `claude/ap-t15-donnees-ia`
- **UC** : UC-41
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles), signalé au propriétaire
- **Mission** : Tranche T15 du plan des assistants (`docs/conception/AP_PLAN_TRANCHES_2026-10-27.md`, ligne T15 ; fiche `docs/conception/propositions-2026-10-17/assistants-projet-admin.md`, essais l. 1095-1103) : l'administrateur choisit les classes de données qui peuvent partir vers un fournisseur d'IA (« textes longs », « personnes », « montants ») ; réglage **de l'espace** (Q-AP-2) ; l'envoi des assistants respecte ce choix (données retirées ou remplacées avant l'envoi, aperçu exact) ; écran `DataSettingsPanel`. La **réplication entre postes** dépend de la zone en pause (équipe complète) : construis le réglage pour l'espace, et écris en demande ce qu'il faudrait pour le répliquer, sans toucher `src/backend/modules/sync/**` ni `src/core/sync/**`.

## Résultats attendus

Classes de données réglables, respectées à chaque envoi, prouvées sur serveur simulé ; aperçu qui montre ce qui est retiré ; guide ch. 12.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/providers/DataSettingsPanel.tsx`
- `src/renderer/features/providers/ProvidersPage.tsx`
- `src/backend/modules/providers/data-classes*.ts`
- `src/core/providers/data-classes*.ts`
- `src/core/contracts/api/assistantSettings.ts`
- `src/backend/modules/providers/migrations.ts`
- `src/backend/modules/providers/index.ts`
- `src/backend/modules/providers/ask-service.ts`
- `src/backend/modules/providers/contexts/**`
- `src/core/providers/ask.ts`
- `src/core/providers/consent.ts`
- `src/renderer/features/providers/ProjectAssistantPanel.tsx`
- `tests/unit/ap-t15-*.test.ts`
- `tests/integration/ap-t15-*.test.ts`
- `tests/e2e/ap-t15-*.spec.ts`
- `docs/chantiers/AP-T15-DONNEES-IA.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/access/catalog.ts (entrées des méthodes nouvelles seulement)
- src/core/contracts/api/index.ts (inscription du contrat nouveau)
- docs/guide/12-connecteurs-assistants.md (paragraphe du réglage)

## Règles de la session (communes aux chantiers de D-253)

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

## Précisions du moment A pour AP-T15

- Fichiers réalignés sur le plan T15 approuvé (`AP_PLAN_TRANCHES_2026-10-27.md`, l. 129 et 149-153 ; fiche des assistants
  l. 1103-1118) : contrat **nouveau** `src/core/contracts/api/assistantSettings.ts` (et non `providers.ts`), migrations et
  inscription du module des fournisseurs, chemin d'envoi (`ask-service.ts`, `contexts/*`, `src/core/providers/ask.ts`,
  `consent.ts`), panneau du projet.
- **En équipe, sans réplication** (zone en pause) : un réglage absent sur ce poste vaut **le plus strict** (aucune des trois
  classes n'est envoyée) ; dis-le à l'écran et dans le guide.
- Point ouvert O-26 (e) de la fiche des assistants (l. 1581-1588) : lis-le ; s'il touche le catalogue des droits au-delà
  d'un ajout, demande.
- La session de domaine AP est sans activité : l'orchestrateur annonce ce passage à sa fiche.

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

**D1 — Quatre essais hors de ma zone figent une liste et sont rouges du seul fait de l’ajout (à verser à l’intégration).**
Je n’y ai pas touché. Lignes exactes :

1. `tests/unit/migrations-frozen.test.ts`, liste `INTEGRATED` : ajouter
   `'providers.0005_data_settings': '69b0167db69b151f4886b1bce6ef4be65ec8360c979dd74a7c26c7f2c562cbf3',`
   (empreinte relevée par l’essai lui-même, variable `MIGRATIONS_FINGERPRINTS_OUT`).
2. `tests/integration/providers-migration-0003.test.ts:90` : liste attendue
   `['providers.0003_runs_scope', 'providers.0004_answers', 'providers.0005_data_settings']`.
3. `tests/integration/connectors-portees.test.ts:63` : déclaration attendue du module `providers`
   `{ stationTables: ['provider_configs', 'provider_tests', 'provider_runs', 'provider_answers', 'provider_data_settings', 'provider_data_consents'], uncapturedMethods: ['providers.*', 'assistantSettings.*'] }`
   (le commentaire de la ligne 61 dit « quatre tables » : six).
4. `tests/unit/providers-ask-contract.test.ts:114` : le module `providers` sert aussi les trois méthodes
   `assistantSettings.*` ; comparer aux clés de `providersParams` **et** de `assistantSettingsParams`.

**D2 — Ligne proposée pour le journal des contrats (`docs/CONTRACTS.md` § 8).**

> | 2026-11-18 | `src/core/contracts/api/assistantSettings.ts` (neuf : `assistantSettings.dataClasses`, `assistantSettings.setDataClasses { classes }`, `assistantSettings.acceptDataClasses { configId, classes, consent: true }` ; `DataClassesState`, `DataClassState`, `DataClassAccordState`) ; inscription dans `api/index.ts` ; gestionnaires : module `providers` (chantier AP-T15 ; UC-41 ; D-253) | **Réglage des données envoyées à l’IA.** L’administrateur coche les classes « textes longs », « personnes », « montants » (aucune par défaut) ; une classe cochée ne part vers une connexion qu’après un accord donné pour cette connexion ; réglage et accord propres au poste tant qu’ils ne sont pas répliqués. | Additif |

**D3 — Ce qu’il faudrait pour répliquer le réglage entre les postes (zone « équipe complète », en pause ; rien n’est fait).**

- `provider_data_settings` sortirait de `stationTables` pour `replicatedTables`, avec `tableScopes: { provider_data_settings: { kind: 'workspace' } }` (modèle : `recording_share_auto_retention`) ; `assistantSettings.setDataClasses` sortirait de `uncapturedMethods` (méthode captée, rejouée).
- Règles à écrire avec la réplication, absentes aujourd’hui : dernière ligne gagnante par l’heure (`CONFLICT` si l’heure ne dépasse pas celle en vigueur), R-TIT (le titulaire du jeton du poste), « Opération inconnue » sur un poste plus ancien, entrée `recovery-fields.ts` à reclasser (aujourd’hui « sans effet répliqué »), essais `connectors-portees` et `connectors-station`.
- **Les accords par classe (`provider_data_consents`) resteraient propres au poste**, comme l’accord général de la connexion (la connexion et sa clé sont par poste) : à confirmer avec T19 (connexions de l’espace).
- Tant que ce n’est pas fait, un poste reçoit le réglage de personne : il part du plus strict.

**D4 — Contrat `providers.ts` (non attribué) : deux manques constatés, contournés sans y toucher.**

- `AskInput` (projet) n’a pas de champ pour **réduire à l’envoi** les classes cochées (« la case d’envoi ne fait que réduire », fiche des assistants § 2.2.2). Non construit : aujourd’hui la personne ne peut ni élargir ni réduire, le réglage s’applique entier. Proposition : `perimeter.classes?: DataClassKey[]`, sous-ensemble du réglage, sinon `FORBIDDEN`.
- `AskPreview.dataKinds` est typé par `DataKind` (`consent.ts`), figé par `tests/unit/providers-consent.test.ts` (l. 36 et 149). Les classes ajoutées et retirées sont donc dites dans `notices` (phrases fixes, nombres compris) et dans `notSent` (classe entière au-delà des bornes), pas dans `dataKinds`.

**D5 — Écart voulu avec la fiche des assistants (§ 2.4, « l’accord enregistré reçoit `kinds` »), à ratifier ou à défaire.**
Les trois genres n’ont **pas** été ajoutés à `DATA_KINDS` ni à l’accord général de la connexion : `providers.enable` (`service.ts`), l’écran de l’accord (`AssistantConsentChoices.tsx`) et les essais qui figent `DATA_KINDS` ne me sont pas attribués, et y ajouter les genres aurait fait accepter d’avance, à chaque accord, des données pas encore cochées. À la place : un **accord par classe et par connexion**, donné dans le panneau du réglage, plus strict (D6 : « une donnée ajoutée demande un nouvel accord »). Si la coordination préfère l’accord unique de la fiche, il faut ouvrir `service.ts`, `AssistantConsentChoices.tsx`, `consent.ts` (`DATA_KINDS`) et leurs essais.

**D6 — `context-pack.ts` (non attribué).** Les valeurs de classe sont ajoutées **après** `buildContextPack`, par `contexts/classes.ts`, qui recopie sa neutralisation (six lignes, fonction privée) et applique sa propre coupe par classe entière. Plus simple à terme : exporter `neutralize` et accepter des valeurs de classe par élément dans le paquet.

**D7 — Guide, ch. 12 : une ligne existante modifiée, en plus du paragraphe ajouté.** La phrase « Ces classes sont fixées par l’assistant : cette version ne propose pas d’écran pour les changer. » était devenue fausse ; elle renvoie maintenant au paragraphe du réglage.

**D8 — `src/core/contracts/api/index.ts` : trois lignes existantes prolongées** (type `ApiSpec` et les deux lignes d’export), en plus des lignes neuves : l’inscription d’un contrat ne peut pas se faire autrement.

## Questions au propriétaire

1. **Que couvre « montants » ?** Construit : les seuls montants prévu, engagé et réalisé des lignes budgétaires que la méthode désigne (bloc budget). L’enveloppe du projet, la charge (jours) et tout autre nombre ne partent jamais. Faut-il y ajouter l’enveloppe budgétaire du projet ?
2. **Que couvre « personnes » ?** Construit : les champs de type « personne » des éléments (responsable, demandeur…). Les noms des auteurs et des derniers modificateurs, et les personnes de la fiche du projet (chef de projet, porteur), ne partent jamais. Est-ce la bonne limite ?
3. **Que couvre « textes longs » ?** Construit : les champs de texte long des éléments, coupés à 1 500 caractères par champ (borne posée par hypothèse). Les textes longs de la fiche du projet (objectifs, périmètre) ne partent pas. Borne et limite à confirmer.
4. **Classe cochée sans accord de la connexion : refuser, ou envoyer sans cette classe ?** Construit, selon la fiche : la demande est **refusée** et le message dit quoi faire. L’autre choix (envoyer le minimum et le dire à l’aperçu) est aussi strict pour les données et ne bloque pas les autres comptes en attendant l’administrateur.
5. **Qui lit le réglage ?** Construit : tout compte qui lit l’espace (lecture rangée dans « Espace et poste »), pour que chacun sache ce qui part. Seul un administrateur règle et donne l’accord.

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 : **session AP-T15 — tranche construite, à intégrer et à vérifier par l’orchestrateur.**

  **UC couvert** : UC-41 (part T15 : données choisies par l’administrateur). Statut le plus haut atteint : essais sur serveur simulé et application assemblée sous Linux ; aucun fournisseur réel, aucune recette Windows.

  **Résultat vérifié**
  - Par défaut aucune des trois classes n’est cochée ni envoyée ; un réglage absent, illisible ou inconnu vaut le plus strict.
  - Une classe cochée ne part vers une connexion qu’après l’accord donné pour cette connexion ; sinon aperçu et envoi refusés avant toute lecture de donnée et tout réseau.
  - L’aperçu dit ce qui est ajouté et ce qui est retiré (avec les nombres) et montre le corps exact ; le corps reçu par le serveur simulé est celui de l’aperçu.
  - Réglage ou accord changé depuis l’aperçu : `CONFLICT`, rien n’est envoyé ; changé pendant l’envoi : réponse ni rendue ni gardée.
  - Décocher une classe la retire des accords ; l’accord tombe aussi si la destination change ou si l’accord général est retiré ou renouvelé.
  - Seul un administrateur règle et donne l’accord ; chaque changement est au journal, sans donnée de projet.
  - En équipe : réglage propre au poste, dit à l’écran et dans le guide ; un poste sans réglage n’envoie aucune des trois classes.

  **Décisions prises dans mon périmètre (réversibles)** : accord par classe distinct de l’accord général (D5) ; tables propres au poste ; définitions des trois classes par liste blanche (questions 1 à 3) ; au-delà de la borne d’une demande, une classe entière est retirée, la plus volumineuse d’abord ; lecture du réglage dans le groupe « Espace et poste ». O-26 (e) lu : mes entrées de catalogue sont des ajouts dans des groupes existants, aucun groupe nouveau, donc pas de demande sur la grille.

  **Fichiers attribués** — neufs : `src/core/providers/data-classes.ts`, `src/core/contracts/api/assistantSettings.ts`, `src/backend/modules/providers/data-classes.ts`, `src/backend/modules/providers/contexts/classes.ts`, `src/renderer/features/providers/DataSettingsPanel.tsx`, `tests/unit/ap-t15-data-classes.test.ts`, `tests/integration/ap-t15-donnees-ia.test.ts`, `tests/e2e/ap-t15-donnees-ia.spec.ts` ; modifiés : `migrations.ts` (`providers.0005_data_settings`), `index.ts`, `ask-service.ts`, `contexts/project.ts`, `contexts/types.ts`, `ProvidersPage.tsx`, `ProjectAssistantPanel.tsx`, cette fiche. `src/core/providers/ask.ts` et `consent.ts` : **non modifiés** (D5).

  **Fichiers partagés, mes ajouts** : `src/core/access/catalog.ts` (bloc « Chantier AP-T15 », trois entrées) ; `src/core/contracts/api/index.ts` (D8) ; `docs/guide/12-connecteurs-assistants.md` (paragraphe « Choisir les données envoyées à l’IA », et D7) ; `src/backend/modules/sync/recovery-fields.ts` (deux entrées, passage borné : `assistantSettings.setDataClasses`, `assistantSettings.acceptDataClasses`).

  **Repris de l’existant** : `buildContextPack` (non modifié), `validateFinanceConfig` pour désigner les montants, `findType`, le registre des envois et ses relectures après la réponse, `callIfAllowed` et `isAllowed`, les classes de style `providers-*` (aucune feuille de style touchée, aucune couleur nouvelle).

  **Vérifications exécutées**
  - `node scripts/controle/check-overlaps.mjs --statique --chantier AP-T15`, avant le premier changement et à la fin : « aucun chevauchement trouvé » (0 bloquant ; 6 points « à examiner » et 8 informations, tous des attributions doubles AP / AP-T15 déjà connues).
  - Rouge d’abord : les deux fichiers d’essais du chantier, 16 échecs sur 16 avant le code.
  - Essais du chantier : 32 réussis sur 32 (`tests/unit/ap-t15-data-classes.test.ts`, `tests/integration/ap-t15-donnees-ia.test.ts`).
  - `npm run typecheck` : réussi. `npm run lint:boundaries` : « conformes ».
  - Essais voisins (fournisseurs, accès, préréglages, inventaires des écritures, portées, migrations figées, écrans des assistants) : 73 fichiers, 790 réussis, 1 ignoré, **4 échoués — les quatre de D1**, rien d’autre.
  - Suite complète `npx vitest run`, une fois, avant deux corrections : 17 206 réussis, 26 échoués, 184 ignorés, 1 échec attendu. Les 26 : les 4 de D1 ; 3 de `presets-sans-assistant` (ma lecture était dans le groupe « Utilisation de l’IA » ; corrigé, relancé vert) ; 19 identiques sur la base `990da05` relancée à part (`documents-one` 4, `formats-pieces` 2, `one-wasm-component` 10, `one-wasm-parity` 2, `formats-matrix` 1 : composant ONE absent de ce conteneur). `tl1b-notification` avait échoué au chargement (Electron en cours de téléchargement) et passe relancé. **La suite complète n’a pas été relancée après ces corrections.**
  - Mutations : 8 tuées (accord non contrôlé avant l’envoi ; classes non cochées ajoutées ; valeur illisible lue comme tout cocher ; pas de relecture après la réponse ; décocher sans retirer des accords ; tout nombre compté comme montant ; accord gardé après renouvellement de l’accord général ; réglage ouvert hors administration). Une neuvième, mal posée (équivalente sur la méthode d’essai), a survécu et a été reposée : c’est la sixième de la liste.
  - Écran : `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `ap-t15-donnees-ia` et quatre parcours voisins (`providers`, `providers-assistant-projet`, `providers-assistant-administration`, `providers-assistants-accord`) : 5 réussis sur 5.

  **Limites**
  - Réglage **non répliqué** en équipe (D3) : chaque poste a le sien ; l’essai « second poste » de la fiche des assistants n’existe pas.
  - Pas de réduction à l’envoi par la personne (D4).
  - Seul l’assistant « Projet » est concerné : « Administration » et « Réunion — résumé » envoient ce que leur accord décrit (une transcription contient des noms).
  - Un titre d’élément part toujours (minimum) : un nom ou un montant écrit dans un titre n’est pas retiré.
  - Bornes (1 500 caractères par texte long, 60 000 par demande) posées par hypothèse, non mesurées.
  - Essais du parcours d’écran en espace individuel seulement ; le cas « équipe » est prouvé côté serveur, la mention à l’écran par lecture du code.
  - `docs/formats/MATRICE.md`, `docs/STATUS.md`, `docs/DECISIONS.md`, le registre et le journal des contrats ne sont pas touchés.

  **Décisions ouvertes** : les cinq questions au propriétaire ; D5 (forme de l’accord) ; D3 (réplication).
