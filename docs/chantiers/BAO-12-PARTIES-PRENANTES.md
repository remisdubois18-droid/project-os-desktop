# BAO-12 — Parties prenantes : registre réutilisable, carte influence-intérêt, matrice RACI, plan de communication relié aux rappels

- **Préalables** : aucun bloquant. RES-PERS2 (liste des personnes) est intégré et clos (D-257). Le contrat des liens appartient à
  GANTT-LIENS pendant la vague (CH-128) : BAO-12 l'emploie **tel quel** (`links.create`, `links.list`, `links.delete`) ; si
  GANTT-LIENS change la forme de `Link` avant l'intégration, BAO-12 se rebase sans rien changer au contrat.
- **Branche** : `claude/bao-12-parties-prenantes`
- **UC** : aucun UC ne nomme les parties prenantes (`docs/USE_CASES.md`). Rattachement proposé : UC-07 et UC-08 (registre et
  carte calculés sur un type d'objet déclaré par la méthode, sans code propre à une méthode) ; UC-09 (rôles R, A, C, I sur les
  activités et les livrables) ; UC-16 (les lignes du plan de communication sont des éléments suivis, présents dans les rappels).
  Rattachement confirmé par la coordination (2026-11-19) ; les trois UC des modèles et documents (23 à 25) sont retirés : le chantier ne livre ni modèle ni
  document (la coordination corrige le registre).
- **État** : actif — session lancée le 2026-11-19 (moment A du 2026-11-19, D-259) ; étapes 1 à 4 (registre et carte, matrice RACI, plan de communication, reprise depuis un autre projet) intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; aucune étape suivante n'est inscrite à la fiche ; D2 versée par l'orchestrateur, D7 corrigée par GANTT-LIENS
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles), confirmé par la coordination (2026-11-19) : le
  chantier range des noms de personnes et des **appréciations sur ces personnes** (influence, intérêt, attentes), répliquées
  en équipe, présentes dans l'export anonymisé et dans les envois à l'IA.
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Parties prenantes, livrables » parmi
  les outils utiles à lancer maintenant. Mission tirée de la ligne BAO-12 du relevé
  (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` l. 41) : « Parties prenantes : registre réutilisable, carte influence et
  intérêt, matrice RACI, plan de communication relié aux rappels » ; manque relevé : « type seulement dans « Cinq temps »
  (`cinq-temps-2.0.0.ts:67-101`) ; aucune RACI » ; taille estimée « moyen ».

  Principe (proposition du moment A, sur le modèle du module Risques) : **une partie prenante EST un élément** (`Item`) d'un
  type que la méthode déclare dans un bloc `modules.stakeholders`. Le module ne crée **aucune table**, **aucune méthode
  d'API**, **aucun second annuaire** : la personne se choisit dans la liste des personnes existante (RES-PERS2, champ
  `person`). La matrice RACI est faite de **liens** d'un genre propre au module. Une ligne du plan de communication est un
  **élément** avec une échéance : elle entre donc d'elle-même dans les rappels. Quatre étapes, **chacune livrable seule**,
  dans cet ordre :
  1. **Registre et carte influence-intérêt.** Bloc `modules.stakeholders` validé à la publication ; exemple recommandé
     proposé dans le Studio ; onglet de projet « Parties prenantes » : registre (liste) et carte (grille influence × intérêt).
  2. **Matrice RACI.** Lignes : les éléments des types d'activité choisis par la méthode (actions, livrables…). Colonnes : les
     parties prenantes. Une cellule R, A, C ou I = un lien `stakeholders.raci_r|raci_a|raci_c|raci_i`.
  3. **Plan de communication relié aux communications et aux rappels.** Une ligne du plan = un élément d'un type déclaré par
     le bloc, avec une échéance (rôle `due`), un destinataire (champ `reference` vers une partie prenante) et le titre d'une
     communication du projet (COM-1a). Les rappels existants la montrent sans aucun changement de leur code.
  4. **Registre réutilisable.** « Reprendre des parties prenantes d'un autre projet » : copie d'éléments choisis, par
     `items.create`, depuis un projet que le compte lit.

## Résultats attendus

- **Étape 1.**
  - Bloc `modules.stakeholders` contrôlé par le module backend (`validateMethodBlock`) : type absent, champ absent ou de mauvaise
    sorte → problème nommé à `methods.validate` et refus à la publication. Essai : `tests/integration/bao12-config.test.ts`
    (rouge d'abord).
  - Studio, onglet « Types d'objets » : un emplacement `studioInserts` « Parties prenantes » propose « Partir de l'exemple
    recommandé ». Il ajoute ce qui manque (type, champs, statuts, bloc) **sans jamais remplacer** un élément de même clé (une
    méthode « Cinq temps » garde son type `partie_prenante`). Essai unitaire de la fonction pure
    (`tests/unit/bao12-recommande.test.ts`) et e2e du Studio.
  - Onglet de projet « Parties prenantes », présent seulement si la méthode du projet porte un bloc valide (ou si le module a
    des données, `hasProjectData`). Registre : nom, personne, influence, intérêt, attentes, statut ; ouvrir, créer. Carte :
    grille des options d'influence × options d'intérêt, chaque partie prenante placée dans sa case, **lisible sans couleur**,
    au clavier et au lecteur d'écran (liste équivalente par case) ; une partie prenante sans influence ou sans intérêt est
    listée à part, jamais placée au hasard. Calcul pur dans `src/core/stakeholders/` (`tests/unit/bao12-carte.test.ts`,
    valeurs écrites à la main). E2e : `tests/e2e/bao12-registre-carte.spec.ts`.
  - La personne se choisit dans la liste des personnes (champ `person` : `FieldInput` → `PersonInput`, contexte
    `people-context.tsx`, liste des personnes jointe par `withPeopleList`, l. 90). Aucune autre liste de noms n'est créée.
    Prouvé par l'e2e (nom proposé venu de la liste).
  - **Envois à l'IA.** Le nom saisi seulement dans le titre n'est masqué ni à l'IA ni à l'export. Donc : l'exemple
    recommandé porte un champ `person` ; l'écran de création du registre fait choisir la personne d'abord et propose ce nom
    comme titre ; une fiche sans `person` porte la mention « nom non reconnu : il ne sera pas masqué ». Essai
    `tests/integration/bao12-ia-masquage.test.ts` : avec `person` rempli, le titre et la liste « référence » sortent masqués
    par `knownData`/`maskForSend` (lecture seule de `providers`) ; sans `person`, la limite est prouvée et écrite au guide.
    Aucun fichier de `providers/**` touché (IA-REF, CH-127) : un trou → demande.
  - Export anonymisé : un espace avec des parties prenantes nommées, exporté avec `privacy.anonymizeOthers`, ne garde aucun de
    ces noms en clair (balayage du fichier entier). Essai : `tests/integration/bao12-anonymise.test.ts`. S'il est rouge pour
    une cause dans `anonymize.ts` : `it.fails` documenté et **demande** à SAV-ANON-COURRIELS (seul titulaire du fichier).
    La demande est rédigée **dès le lancement** (D2 ci-dessous). L'étape 1 n'est **pas dite close** tant que l'essai est en
    `it.fails` ; la limite est au guide.
  - Jeux d'essai : noms fictifs seulement. `validateMethodBlock` borne la longueur des libellés du bloc (un pack importé ne
    reçoit que des avertissements : l'écran n'emploie qu'un bloc valide).
- **Étape 2.**
  - RACI : poser ou retirer une lettre crée ou retire **un** lien ; recharger l'écran rend la même matrice. Aucune unicité
    n'existe entre les quatre genres de lien (deux postes, ou un échec en cours de changement) : la fonction pure **accepte
    plusieurs lettres dans une cellule**, les montre toutes avec un avertissement « à corriger » et un geste qui n'en garde
    qu'une. Changer une lettre = **créer la nouvelle puis retirer l'ancienne** (un échec laisse deux lettres visibles, jamais
    une perte muette). Essais unitaire et à deux postes (`tests/integration/bao12-raci-deux-postes.test.ts`). Lignes et colonnes lues dans `ctx.items` (éléments lus par le compte seulement) ; un lien vers
    un élément supprimé n'est pas montré. Avertissement (jamais un refus) pour une ligne sans « A » ou avec plusieurs « A »
    (voir Q2). Essais : `tests/unit/bao12-raci.test.ts` (pur), `tests/integration/bao12-raci.test.ts` (liens réels, droits :
    un compte sans droit d'écriture sur le type ne pose rien ; un compte qui a l'action `link` sans l'action `delete` pose une
    lettre mais ne peut ni la changer ni la retirer, et l'écran le dit), e2e `tests/e2e/bao12-raci.spec.ts` (clavier compris).
    Droit « partial » : matrice en lecture avec une phrase ; l'écriture n'est tentée que sur un geste explicite.
- **Étape 3.**
  - Une ligne du plan dont l'échéance tombe dans l'horizon des rappels apparaît dans « Échéances proches », puis « En retard »
    une fois dépassée, **sans changement** de `src/core/reminders/**`. Essai : `tests/unit/bao12-plan-rappels.test.ts` qui
    appelle `computeReminders` (`src/core/reminders/compute.ts` l. 141) sur un projet avec une ligne du plan.
  - L'écran du plan propose les communications du projet (`communications.list`, lecture par `callIfAllowed`) pour remplir le
    champ « Communication » ; « Ouvrir les communications » affiche l'onglet par `ctx.showTab('communications')`. Une
    communication renommée ou archivée est signalée (« communication introuvable »), jamais devinée. E2e :
    `tests/e2e/bao12-plan.spec.ts`.
- **Étape 4.**
  - Reprise depuis un autre projet : la liste des projets et de leurs parties prenantes ne montre que ce que le compte lit ; les
    éléments choisis sont créés par `items.create` dans le projet courant ; seuls les champs de même clé et de même sorte sont
    repris ; ce qui ne l'est pas est dit avant de valider. **Par défaut seuls le titre et la personne sont repris** ;
    influence, intérêt et attentes sont décochés et repris seulement sur choix explicite, dit avant de valider (Q4). Aucun
    lien RACI ni ligne du plan n'est copié. Essais :
    `tests/unit/bao12-reprise.test.ts` (plan de copie pur), `tests/integration/bao12-reprise.test.ts`.
- **Chaque étape** : essais rouges d'abord, au moins trois mutations tuées, `npm run typecheck` et `npm run lint:boundaries`
  verts ; une section du guide (ci-dessous) tenue à jour.

## Fichiers attribués (seuls modifiables)

- `src/core/stakeholders/**`
- `src/backend/modules/stakeholders/**`
- `src/renderer/features/stakeholders/**`
- `tests/unit/bao12-*.test.ts`
- `tests/integration/bao12-*.test.ts`
- `tests/unit-web/bao12-*.test.ts`
- `tests/unit-web/bao12-*.test.tsx`
- `tests/e2e/bao12-*.spec.ts`
- `tests/fixtures/bao12/**`
- `docs/chantiers/BAO-12-PARTIES-PRENANTES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/guide/15-communications.md` : une section nouvelle « ## Parties prenantes et plan de communication », placée **avant**
  « ## Limites connues » (l. 62) ; une sous-section par étape livrée (registre et carte, RACI, plan, reprise) et ses limites.
  Aucune phrase existante n'est modifiée. Une phrase sur la configuration dans le Studio y suffit : `docs/guide/03-methodes-studio.md`
  n'est pas à toi.

## Passages bornés

- `src/renderer/features/registry.ts` (zone COORD) : une ligne d'import `stakeholdersFeature` (après l. 26) et une entrée dans
  `FEATURES` (après `peopleFeature`, l. 54). Rien d'autre.
- `src/backend/modules/registry.ts` (zone COORD) : une ligne d'import `stakeholdersModule` (après l. 37) et une entrée dans
  `BACKEND_MODULES` juste après `peopleModule` (l. 74). Le module n'a **aucune migration** : sa place ne change aucun ordre
  d'application. Rien d'autre.
- D'autres chantiers ajoutent au même endroit des deux `registry.ts` (BAO-5, BAO-11, BAO-15, BAO-21, BAO-22, BAO-26, SONDAGES,
  SCHEMAS) : lignes ajoutées seules, l'orchestrateur range l'ordre à l'intégration.

Aucun autre fichier d'une autre zone. En particulier : ni `src/core/contracts/**` (aucun contrat nouveau ; ni trait
`stakeholder` dans `TRAITS`, ni genre de lien dans `entities.ts`), ni `src/core/studio/module-blocks.ts` (le Studio est
atteint par `studioInserts`), ni `src/core/methods/**` (méthodes fournies et bibliothèque inchangées), ni
`src/core/reminders/**`, ni `src/renderer/features/communications/**`, ni `src/core/access/catalog.ts`, ni
`src/backend/modules/sync/recovery-fields.ts`, ni `src/backend/modules/backup/anonymize.ts`.

## Règles de la session (communes aux chantiers de D-259)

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

## Précisions du moment A pour BAO-12

**Ce qui existe déjà (vérifié dans le code de `4963815d` ; ne le réécris pas)**

- Type « Partie prenante » seulement dans les méthodes de la bibliothèque « Cinq temps » : `src/core/methods/library/cinq-temps-2.0.0.ts`
  l. 67-101 (champs `influence` forte/moyenne/faible, `interet` fort/moyen/faible, `attentes`, `communication` ; titre
  « Personne ou groupe » ; aucun champ `person`), vue liste l. 588, jalon l. 494 et l. 503 ; même chose en 1.0.0. Ces fichiers
  et leurs empreintes (`tests/fixtures/studio-reference/pret.cinq_temps@*.json`) sont figés : **ne les touche pas**. L'exemple
  recommandé reprend **les mêmes clés** (`partie_prenante`, `influence`, `interet`, `attentes`, `communication`) pour qu'une
  méthode « Cinq temps » reçoive seulement le bloc et les champs qui manquent.
- Aucune méthode installée d'office n'a ce type ; ne les change pas (leur évolution attend la validation humaine, relevé § 1 et
  BAO-1). L'onglet n'apparaît donc que pour une méthode configurée dans le Studio : c'est voulu, écris-le au guide.
- Aucune occurrence de « RACI » dans `src/` ; aucune branche non intégrée ne porte ce travail (recherche du moment A :
  `git log --all --grep`, `git grep` sur `chantier-e-risques-budget` et `doc-2-modeles` ; les seules touches sont « racine »).

**Modèle à suivre : le module Risques (règle CH-12, une seule façon de faire)**

- Contrat des risques, en-tête `src/core/contracts/api/risks.ts` l. 1-12 : « un risque EST un objet », bloc `modules.risks`,
  « sans bloc, le module se déclare non configuré ». Module backend sans table : `src/backend/modules/risks/index.ts` l. 27-35
  (`validateMethodBlock`, `migrations: []`). BAO-12 fait pareil **sans `createHandlers`** (champ facultatif,
  `src/backend/modules/types.ts` l. 744) : aucune méthode d'API, donc rien dans `catalog.ts` ni dans `recovery-fields.ts`.
- Contrôle des blocs : `src/backend/modules/core/methods.ts` l. 297-316 (`moduleBlockIssues`). Sans module installé, un bloc
  n'est **pas** contrôlé : d'où le module backend, même minimal.
- Exemple recommandé : même forme que `src/core/risks/recommended.ts` (en-tête : « Configuration d'EXEMPLE …, s'applique
  seulement sur demande explicite ») ; aide du Studio en lecture seule : `setModuleBlock` (`src/core/studio/module-blocks.ts`
  l. 38-47). **N'appelle pas `recommendedAdditions`** (l. 50) : sa signature est `id: EditableModule` et
  `startFromRecommended` (l. 67-72) retombe sur l'exemple Réunions pour tout autre identifiant. Écris la différence (types,
  statuts, champs ajoutés) dans `src/core/stakeholders/recommended.ts`, et inscris une demande à la coordination pour
  extraire plus tard une aide commune (CH-12 ; D1 ci-dessous). N'ajoute pas `stakeholders` à
  `EDITABLE_MODULES` (l. 23) : passe par l'emplacement `studioInserts` (`src/renderer/features/types.ts` l. 66-86 ; exemples
  `features/packs/index.tsx` l. 15 et `features/providers/index.tsx` l. 32). Le brouillon rendu est validé par
  `validateMethodDefinition` avant `apply`.
- Onglet de projet : même forme que `src/renderer/features/risks/index.tsx` (`projectTabs`, `group: 'pilotage'`,
  `isAvailable`). Contexte : `ProjectContext` (`features/types.ts` l. 19-37 : `items`, `createItem`, `openItem`, `showTab`).
- Forme proposée du bloc (la session la fixe et l'écrit dans `src/core/stakeholders/config.ts`) : `types: [{ typeKey,
  personField?, influenceField, interestField }]` (champs `enum`, options de la plus faible à la plus forte, comme
  `RiskTypeConfig`) ; `raci?: { activityTypes: string[] }` ; `plan?: { typeKey, audienceField, communicationField? }` (type
  du plan avec rôle `due` obligatoire ; `audienceField` de sorte `reference` vers un type de partie prenante ;
  `communicationField` de sorte `text`). Libellés des cases de la carte : facultatifs dans le bloc ; l'exemple en propose,
  modifiables ; aucun libellé imposé par le code.

**Liste des personnes (RES-PERS2) : pas de second annuaire (règle CH-12)**

- Contrat `src/core/contracts/api/people.ts` l. 6 (« un nom, un compte lié facultatif, ses autres écritures ; aucune autre donnée
  personnelle (minimisation) ») et l. 16-17 (liste **propre au poste**, ni répliquée ni au Journal). Ne l'étends pas : aucune
  fonction, aucun courriel, aucun téléphone dans `people`.
- Le champ `person` d'un élément propose déjà la liste : `src/renderer/components/FieldInput.tsx` → `PersonInput.tsx`, contexte
  `src/renderer/components/people-context.tsx` (l. 1-9 : comptes ; la liste des personnes y entre par `withPeopleList`, l. 90). Regrouper par personne (alias confirmés) : `personResolver`
  (`src/core/people/index.ts` l. 89). Comparer deux noms : `sameName` / `normalizeLabel`, jamais une règle nouvelle.
- **Piège** : la valeur d'un champ `person` est un nom en texte. Les parties prenantes sont des éléments, donc **répliquées en
  équipe**, alors que la liste des personnes reste propre au poste. Ne copie jamais la liste des personnes dans le projet.

**RACI par des liens (étape 2)**

- Genres de lien propres à un module : `src/core/contracts/entities.ts` l. 650-658 (« Les modules peuvent définir leurs propres
  genres, préfixés par leur identifiant ») ; motif accepté `LINK_KIND_PATTERN` (`src/backend/modules/core/links.ts` l. 59) :
  `stakeholders.raci_r`, `stakeholders.raci_a`, `stakeholders.raci_c`, `stakeholders.raci_i`.
- Sens proposé : `fromId` = la partie prenante, `toId` = l'activité. Le droit exigé est celui d'écrire le type **source**
  (`links.ts` l. 140 : `authorizeServiceWrite('link', …, { typeKey: from.typeKey })`). Les deux éléments doivent être du même
  projet (l. 130-133). `links.create` rend le lien existant s'il est déjà là (l. 138-139), pour le **même** genre seulement :
  changer une lettre = créer le nouveau lien puis retirer l'ancien ; s'il échoue entre les deux, l'écran relit, montre les
  deux lettres et le dit. `links.delete` exige l'action **`delete`** sur le type source (`links.ts` l. 169 ;
  `src/backend/modules/types.ts` l. 687), pas `link`.
- Lecture : `links.list({ projectId, kind })` par `callIfAllowed` (`src/renderer/components/permissions.ts` l. 80) ; écritures
  seulement si `decisionFor('links.create', projectId)` le permet (l. 59) ; sinon matrice en lecture, avec une phrase.
  `callIfAllowed` rend `null` pour un droit « partial » (droits par type) : ne laisse pas la matrice vide et muette ; montre-la
  en lecture avec une phrase, et ne tente l'écriture que sur un geste explicite de la personne.
- **Limite connue** : l'historique lit un genre de module comme un lien simple (« est lié à »,
  `src/renderer/features/projects/history-text.ts` l. 148 ; Journal : « lien », `src/backend/modules/backup/audit.ts`
  l. 79-88). La lettre n'y paraît pas. Ne touche pas ces fichiers : écris la limite au guide ; si elle gêne, demande.
- `hasProjectData` (`types.ts` l. 765-770) : vrai si le projet a un lien `stakeholders.*` (une requête), pour garder l'onglet
  visible quand la méthode perd le bloc. Lecture par `session.links.list` (un appel par genre, quatre appels) ; une requête
  directe sur la table `links` du noyau seulement si la coordination l'accorde (demande). Côté écran : `ctx.moduleData.stakeholders`.

**Plan de communication et rappels (étape 3)**

- Les rappels prennent tout élément ouvert qui a une échéance (rôle `due`), quel que soit son type :
  `src/core/reminders/compute.ts` l. 172-176 (retards, par `computeCockpit`) et l. 211-216 (échéances proches). Rien à
  changer : l'essai le prouve. « Mon travail » le montre aussi si le type a un rôle `assignee`.
- Communications (COM-1a, clos) : contrat `src/core/contracts/api/communications.ts` l. 6-7 (« aucun envoi, aucune
  planification, aucune adresse, aucun annuaire ») : **n'y ajoute rien**. Le plan garde le **titre** de la communication dans
  un champ texte (lisible, sans identifiant caché) ; l'écran retrouve la communication par `normalizeLabel`. L'onglet existe
  pour tout projet (`features/communications/index.tsx` l. 15-19). Le module `stakeholders` n'importe pas
  `features/communications` (`scripts/check-boundaries.mjs`, isolement des modules d'interface) : seulement `ctx.showTab`.
- Aucune répétition automatique d'une ligne (« mensuelle ») : c'est le domaine de BAO-18 (répétition des actions à statuts).
  Le champ « fréquence » de l'exemple est une information. Aucun envoi : c'est BAO-9.

**Reprise depuis un autre projet (étape 4)**

- Lectures par `callIfAllowed` (`projects.list`, `items.list`) : jamais un appel « pour voir » qui inscrirait un refus au Journal
  en équipe (défaut trouvé à D-257). Écritures par `items.create` du projet courant, une par élément, chacune visible à
  l'historique. Pas de fonction commune de copie d'éléments aujourd'hui ; si BAO-18 en livre une avant ton intégration,
  emploie-la (règle CH-12) et dis-le au journal.

**Inventaires et essais d'autres chantiers**

- Aucune méthode d'API nouvelle : `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts`, `tests/integration/connectors-portees.test.ts`,
  `tests/unit/presets-sans-assistant.test.ts` et `src/core/access/catalog.ts` ne changent pas. Si la session croit devoir ajouter
  une méthode, elle s'arrête et écrit une demande (il faudrait un contrat, une entrée au catalogue dans un bloc commenté
  « Chantier BAO-12 » d'un groupe existant, et les inventaires).
- Aucune migration : `tests/unit/migrations-frozen.test.ts` ne change pas.
- Export anonymisé : aucune table nouvelle. Les champs `person` des objets sont déjà relevés (`anonymize.ts` l. 15-17), puis
  remplacés partout (l. 18-20). Le titre d'une partie prenante écrit autrement que son champ `person` resterait en clair : c'est
  ce que l'essai d'étape 1 vérifie ; un trou → demande à SAV-ANON-COURRIELS, jamais une retouche de `anonymize.ts`. La
  demande (D2) est écrite dès le lancement ; tant que l'essai est en `it.fails`, l'étape 1 n'est pas dite close.
- Envois à l'IA : `src/backend/modules/providers/anonymize.ts` (l. 10-17 et 92-104) ne masque que la liste des personnes, les
  comptes et les valeurs des champs `person`. Un titre qui est un nom part en clair dans le contexte du projet et dans la
  liste d'un champ `reference` (IA-REF ; réponse du propriétaire D-258 n° 13 : « seuls les noms… connus de ce poste sont
  masqués »), donc aussi par `audienceField`. Voir le résultat attendu « Envois à l'IA » de l'étape 1.
- Essais qui figent une liste et pourraient rougir : cherche `BACKEND_MODULES.map` et les listes d'onglets de projet
  (`projectTabs()`) dans `tests/`. Aucun onglet n'apparaît sans bloc, donc aucun rouge n'est attendu ; s'il y en a un, mets-le
  en demande : l'orchestrateur l'adapte.
- Lecture facultative d'un écran : toujours `callIfAllowed` / `permissionFor` (`permissions.ts` l. 70-80).

**Risques de chevauchement (vague D-258 et D-259)**

- GANTT-LIENS (contrat des liens, CH-128) : BAO-12 ne touche ni `entities.ts` ni `links.ts` ; seul risque, un rebase si la forme
  de `Link` change.
- BAO-11 RAID : peut créer un registre « parties » ou « hypothèses » ; s'il propose aussi une RACI ou des parties prenantes,
  l'orchestrateur tranche (un seul responsable).
- BAO-9 envoi par courriel : le plan de communication n'envoie rien ; un envoi depuis le plan passera par BAO-9, plus tard.
  Même `docs/guide/15-communications.md` : BAO-9 ajoute avant « ## Droits » et réécrit la phrase l. 18 ; BAO-7 ajoute en fin
  de chapitre ; ta section va avant « ## Limites connues ». Endroits distincts, l'orchestrateur fusionne.
- BAO-18 répétition et duplication : répétition des lignes du plan et copie d'éléments entre projets (voir ci-dessus).
- BAO-21 notifications et mentions : rien à partager tant que les rappels restent ceux de `compute.ts`.
- BAO-5 ressources : une fiche ressource (taux, capacité) n'est pas une partie prenante ; ne crée aucun champ de ressource.
- SAV-ANON-COURRIELS : seul titulaire de `anonymize.ts` ; BAO-12 n'y écrit pas.

## Demandes au coordinateur

- **D1 — Aide commune « ce que l'exemple ajouterait ».** `recommendedAdditions` (`src/core/studio/module-blocks.ts` l. 50) ne
  sert que les modules de `EDITABLE_MODULES`. BAO-12 écrit sa propre différence dans `src/core/stakeholders/recommended.ts` ;
  à extraire plus tard en une aide commune par la coordination (CH-12).
- **D2 — Export anonymisé, à SAV-ANON-COURRIELS** (seul titulaire de `anonymize.ts`, CH-130) : relever aussi le **titre** des
  éléments des types nommés par `modules.stakeholders` (lecture du bloc de la méthode, sans dépendre du module), pour qu'une
  partie prenante nommée seulement par son titre soit pseudonymisée. Preuve : `tests/integration/bao12-anonymise.test.ts`.
  **Constat de la session (2026-11-19)** : avec une personne choisie (champ `person`), l'export anonymisé ne garde aucun nom
  (balayage du fichier entier, vert). Sans personne choisie, le nom écrit dans le titre reste en clair : essai en `it.fails`
  (« titre seul, sans personne choisie »). **L'étape 1 n'est donc pas dite close** tant que D2 n'est pas servie.
- **D3 — Liste « référence » dans les envois à l'IA (IA-REF, CH-127).** Sur cette branche, l'assistant de remplissage refuse
  un champ `reference` (`assistantFill.preview` → « autre élément ») : aucune liste « référence » ne part. La preuve demandée
  par la fiche (« la liste « référence » sort masquée ») ne peut pas être faite ici ; elle est à faire à l'intégration d'IA-REF,
  sur le champ `destinataire` du plan (étape 3). Ce qui est prouvé ici : le contexte de l'assistant « Projet ».
- **D4 — Commentaire de `validateMethodBlock` (`src/backend/modules/types.ts` l. 756-760) à corriger par son titulaire.** Il
  dit « `methods.importDefinition` (avertissements seulement) » ; depuis la barre unique (SM-04, `methods.ts` l. 774-781),
  l'import **refuse** un bloc invalide (essai `bao12-config`). Seuls le relais d'un fichier de projet et le rejeu le tolèrent.
- **D5 — Réglage fin du bloc dans le Studio.** L'emplacement `studioInserts` pose l'exemple ; modifier ensuite un libellé de
  case, le sens des échelles ou les types de la RACI demande un éditeur de bloc, que `EDITABLE_MODULES`
  (`src/core/studio/module-blocks.ts`, hors de mes fichiers) réserve à trois modules. À décider par la coordination : ouvrir
  `EDITABLE_MODULES`, ou un second emplacement d'édition tenu par BAO-12.
- **D7 — Défaut du noyau : le même lien créé sur deux postes avant synchronisation** (au titulaire des liens, GANTT-LIENS, et de
  la synchronisation). Même extrémités, même genre, deux postes hors ligne : le second est « refusé par le point » et
  l'opération reçue échoue sur l'autre poste (« Rejeu divergent : l'opération n'a pas créé les mêmes entités que
  l'original », `links.create` rendant le lien déjà là sous un autre identifiant). Les deux postes ne tiennent plus le même
  lien. Vaut pour tout genre, `depends_on` compris. Reproduit par `tests/integration/bao12-raci-deux-postes.test.ts`
  (`it.fails`, « la même lettre posée sur deux postes »). BAO-12 ne touche ni `links.ts` ni la synchronisation.
  **Second cas joint (relance 1, 2026-11-19) — le même retrait sur deux postes.** Deux postes synchronisés voient « AC » dans
  une case et choisissent chacun « Garder C seulement » avant de se synchroniser : deux `links.delete` du **même** lien. Le
  second est « refusé par le point » et le retrait reçu de l'autre poste échoue : `sync.syncNow` rend « 0 opération envoyée,
  1 refusée par le point, 0 reçue et appliquée, 1 reçue non appliquée ici » (`refused: 1`, `receivedFailed: 1`) et
  `sync_received` porte `links.delete` → `{"code":"NOT_FOUND","message":"Lien introuvable."}`. L'état final est juste (même
  lien et lettre « C » sur les deux postes et au point : essai vert « la matrice et les liens finissent identiques partout ») ;
  ce qui manque est un **retrait idempotent au rejeu**. Reproduit par le même fichier d'essai (`it.fails`, « le même retrait
  fait sur deux postes avant synchronisation »). Correctif confié au titulaire du contrat des liens (GANTT-LIENS).
- **D8 — Droit par type et liens.** `links.create` est de portée « projet » au catalogue : un rôle qui n'écrit que le type
  « Partie prenante » (aperçu « partial ») est refusé avant le contrôle par type du service des liens (`links.ts` l. 140).
  La fiche supposait que le droit du type source suffisait. Constat prouvé (`bao12-raci`, « droit partial ») ; la matrice
  reste alors en lecture, avec une phrase. À trancher par le titulaire du catalogue si ce cas doit être ouvert.
- **D9 — Historique des lettres.** Rappel de la limite connue : l'historique et le Journal lisent une lettre comme un lien
  simple. Si le propriétaire veut y lire la lettre, c'est une demande aux titulaires de `history-text.ts` et `audit.ts`.
- **D6 — Registre des responsabilités.** `check-overlaps --statique --chantier BAO-12` (lancement) : aucun chevauchement ;
  deux points « à examiner » : UC-08 et UC-16 figurent dans plusieurs fiches sans découpage au registre (une ligne par
  responsable). La coordination tient le registre.

## Questions au propriétaire

- **Q1 — Coordonnées dans le registre.** Faut-il pouvoir garder, pour une partie prenante, un courriel, un téléphone ou un
  organisme ? Proposition prudente **appliquée en attendant** : non dans l'exemple recommandé (minimisation, comme la liste des
  personnes) ; le registre garde la personne (liste des personnes), le titre « personne ou groupe », l'influence, l'intérêt,
  les attentes et la façon de l'associer. Une méthode peut toujours ajouter des champs dans le Studio.
- **Q2 — Règle « un seul A » de la RACI.** Faut-il refuser une ligne sans « A » ou avec plusieurs « A » ? Proposition prudente
  **appliquée en attendant** : un avertissement visible, jamais un refus (aucune règle imposée, comme R-06 pour les risques).
- **Q3 — Qui voit les appréciations.** Influence et intérêt sont des jugements sur des personnes. Faut-il les cacher par défaut
  à certains rôles ? Proposition prudente **appliquée en attendant** : les droits ordinaires du type d'élément (lecture du
  type), aucune règle nouvelle ; le guide conseille de restreindre ce type dans la grille des droits si besoin.
- **Q4 — Reprise des appréciations entre projets.** Quand on reprend des parties prenantes d'un autre projet, faut-il reprendre
  aussi l'influence, l'intérêt et les attentes, qui sont des jugements propres au projet d'origine et que d'autres personnes
  liront ? Proposition prudente **appliquée en attendant** : seuls le titre et la personne sont repris par défaut ; les
  appréciations sont décochées et reprises seulement sur choix explicite.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).

2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.

2026-11-19 — session lancée. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-12` avant le premier
changement : « aucun chevauchement trouvé » (0 bloquant ; 2 points à examiner, voir D6).

2026-11-19 — **étape 1 livrée sur la branche (registre et carte)** ; non close à l'époque : D2 ouverte (`it.fails`) ; depuis, D2 est versée par l'orchestrateur à l'intégration D-260 (export anonymisé, titres des parties prenantes relevés).

- **UC** : UC-07 et UC-08 (type déclaré par la méthode, aucun code propre à une méthode).
- **Forme du bloc fixée** (`src/core/stakeholders/config.ts`) : `types[]` (`typeKey`, `influenceField`, `interestField`,
  `personField?`, `expectationsField?`, `scale?` = `ascending` par défaut ou `descending`, `cells?` = libellés de cases, 80
  caractères au plus) ; `raci?` (`activityTypes[]`) ; `plan?` (`typeKey`, `audienceField`, `communicationField?`). Deux
  ajouts à la forme proposée par la fiche, décidés par la session : `expectationsField` (colonne « attentes » du registre) et
  `scale` (les méthodes « Cinq temps » écrivent leurs options de la plus forte à la plus faible : sans `scale`, leur carte
  serait à l'envers ; l'exemple le détecte sur les clés `faible`/`forte`).
- **Fichiers créés** : `src/core/stakeholders/{config,map,recommended,index}.ts` ; `src/backend/modules/stakeholders/index.ts`
  (aucune migration, aucun `createHandlers`) ; `src/renderer/features/stakeholders/{index.tsx,StakeholdersTab.tsx,
  NewStakeholderDialog.tsx,StudioInsert.tsx,stakeholders.css}` ; `tests/fixtures/bao12/methode.ts` ;
  `tests/unit/bao12-carte.test.ts`, `tests/unit/bao12-recommande.test.ts` ; `tests/integration/bao12-config.test.ts`,
  `bao12-ia-masquage.test.ts`, `bao12-anonymise.test.ts` ; `tests/e2e/bao12-registre-carte.spec.ts`.
- **Passages bornés faits** (deux lignes chacun, rien d'autre) : `src/backend/modules/registry.ts` (import
  `stakeholdersModule`, entrée après `peopleModule`) ; `src/renderer/features/registry.ts` (import `stakeholdersFeature`,
  entrée après `peopleFeature`).
- **Fichier partagé** : `docs/guide/15-communications.md`, section nouvelle « ## Parties prenantes et plan de communication »
  avant « ## Limites connues » (38 lignes ajoutées, aucune ligne existante modifiée).
- **Rouge d'abord** : unitaires lancés sans le code (`Cannot find module '../../src/core/stakeholders'`, 2 fichiers en échec) ;
  `bao12-config` lancé avant l'inscription du module au registre : 6 échecs sur 6 (`expected { issues: [] }` : sans module, le
  bloc n'est pas contrôlé).
- **Vérifications exécutées** :
  - `npx vitest run tests/unit/bao12-carte.test.ts tests/unit/bao12-recommande.test.ts` : 19 réussis, 0 échoué, 0 ignoré ;
  - `npx vitest run tests/integration/bao12-config.test.ts` : 6 réussis ;
  - `npx vitest run tests/integration/bao12-ia-masquage.test.ts tests/integration/bao12-anonymise.test.ts` : 6 réussis,
    1 échec attendu (`it.fails`, D2), 0 ignoré ;
  - `npx vitest run tests/unit tests/unit-web` : 10 527 réussis, 72 ignorés, **14 échoués dans 4 fichiers sans rapport**
    (`formats-matrix`, `formats-pieces`, `one-wasm-component`, `one-wasm-parity` : composant OneNote facultatif et
    `build/one/win32-x64/project-os-one.wasm` absents de ce conteneur) ; aucun essai `bao12` ni aucun essai de registre en échec ;
  - `npm run typecheck` : vert ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao12-registre-carte.spec.ts` :
    1 réussi (Studio → exemple → publication → projet → personne proposée par la liste des personnes → registre, carte,
    mention, clavier).
- **Mutations tuées (8 sur 8)** : sens des lignes de la carte ; élément supprimé compté ; partie prenante sans intérêt placée ;
  champ « personne » d'une autre sorte accepté ; sens d'échelle inversé ; champ existant remplacé ; `personField` posé sur un
  champ qui n'est pas `person` ; `validateMethodBlock` rendu muet.
- **Constats** : (1) l'assistant « Projet » n'envoie que le titre et l'état des éléments : influence, intérêt et attentes ne
  partent pas dans ce contexte (observé, non garanti par ce chantier) ; (2) une personne choisie dans le champ mais absente de
  la liste des personnes est masquée aussi (valeur d'un champ `person`) ; (3) voir D3 et D4.
- **Limites** : D2 (titre seul en clair dans l'export anonymisé) ; nom écrit seulement dans le titre en clair vers une IA en
  ligne (prouvé, dit à l'écran et au guide) ; pas d'éditeur du bloc dans le Studio (D5) ; aucun essai sur poste Windows réel.

2026-11-19 — **étape 2 livrée sur la branche (matrice RACI)**.

- **UC** : UC-09 (rôles R, A, C, I sur les activités et les livrables).
- **Fichiers** : créés `src/core/stakeholders/raci.ts`, `src/renderer/features/stakeholders/RaciMatrix.tsx`,
  `tests/fixtures/bao12/raci.ts`, `tests/unit/bao12-raci.test.ts`, `tests/integration/bao12-raci.test.ts`,
  `tests/integration/bao12-raci-deux-postes.test.ts`, `tests/e2e/bao12-raci.spec.ts` ; modifiés (mes fichiers)
  `src/core/stakeholders/{index,recommended}.ts` (l'exemple ajoute `raci.activityTypes` = types d'action et de livrable de la
  méthode, seulement si le bloc n'a pas de matrice), `src/backend/modules/stakeholders/index.ts` (`hasProjectData` : quatre
  appels `session.links.list`, aucune requête directe), `StakeholdersTab.tsx` (sous-onglets), `stakeholders.css` ;
  fichier partagé `docs/guide/15-communications.md` (sous-section « Matrice RACI », ajout seul).
- **Choix de la session** : (1) sens du lien = partie prenante → activité (proposition de la fiche) ; (2) la liste d'une case
  n'est jamais désactivée pendant l'écriture (elle perdait le focus du clavier : défaut trouvé par l'e2e) ; les changements
  passent un par un et chacun **relit les liens avant de calculer son plan** ; (3) le même lien en double dans une case
  (deux postes) n'est pas un conflit de lettres, et se retire en entier ; (4) une ligne sans aucune lettre est dite « Aucune
  lettre », l'avertissement « Aucun « A » » est réservé aux lignes déjà renseignées (Q2).
- **Rouge d'abord** : `bao12-raci` unitaire lancé avant `raci.ts` (toutes les assertions en échec) ; `bao12-raci`
  d'intégration avant `hasProjectData` (`expected undefined to be false`).
- **Vérifications exécutées** :
  - `npx vitest run tests/unit/bao12-raci.test.ts tests/unit/bao12-carte.test.ts tests/unit/bao12-recommande.test.ts` :
    35 réussis, 0 échoué, 0 ignoré ;
  - `npx vitest run tests/integration/bao12-raci.test.ts` : 8 réussis ;
  - `npx vitest run tests/integration/bao12-raci-deux-postes.test.ts` : 1 réussi (deux lettres en concurrence : gardées et
    montrées partout, puis une seule gardée partout, liens identiques sur les trois postes), **1 échec attendu** (`it.fails`, D7) ;
  - `npm run typecheck`, `npm run lint:boundaries` : verts ;
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao12-raci.spec.ts
    tests/e2e/bao12-registre-carte.spec.ts` : 3 réussis (poser, clavier, changer, recharger, retirer, case à corriger,
    activité terminée ; en équipe : lecture seule, droit « partial » avec geste explicite et refus dit, lier sans retirer).
- **Mutations** : 7 tuées sur 8 (seuil du conflit ; avertissement « Aucun A » ; doublon non retiré ; élément supprimé compté ;
  retrait avant création ; `hasProjectData` muet ; matrice de l'exemple qui remplace celle du bloc). 1 survivante,
  **équivalente** : retirer le contrôle « l'origine est une partie prenante » ne change aucun résultat, une case n'étant
  construite que pour une partie prenante (essai « lien vers un élément non lu » vert dans les deux cas).
- **Limites** : D7 (même lettre sur deux postes), D8 (droit par type), D9 (historique) ; aucun essai sur deux postes réels.

2026-11-19 — **étape 3 livrée sur la branche (plan de communication relié aux communications et aux rappels)**.

- **UC** : UC-16 (les lignes du plan sont des éléments suivis, présents dans les rappels).
- **Fichiers** : créés `src/core/stakeholders/plan.ts`, `src/renderer/features/stakeholders/CommunicationPlan.tsx`,
  `tests/unit/bao12-plan-rappels.test.ts`, `tests/e2e/bao12-plan.spec.ts` ; modifiés (mes fichiers)
  `src/core/stakeholders/{index,recommended}.ts` (type d'exemple « Communication prévue », ses statuts, partie `plan` du
  bloc, ajoutés seulement s'ils manquent ; un type de même clé qui ne convient pas n'est ni remplacé ni désigné),
  `StakeholdersTab.tsx` (sous-onglet), `tests/unit/bao12-{carte,recommande}.test.ts` et
  `tests/integration/bao12-{config,ia-masquage}.test.ts` (attendus de l'exemple complétés ; une ligne du plan dans l'essai
  de masquage) ; fichier partagé `docs/guide/15-communications.md` (sous-section « Plan de communication », ajout seul).
- **Aucun changement** de `src/core/reminders/**`, de `src/renderer/features/communications/**` ni du contrat des
  communications : `git diff --stat 9f965d0 -- src/core/reminders src/renderer/features/communications src/core/contracts
  src/core/studio src/core/methods src/core/access src/backend/modules/sync src/backend/modules/backup
  src/backend/modules/providers .github` est vide (9f965d0 : départ de la branche). Le module n'importe pas `features/communications` (`ctx.showTab('communications')`).
- **Rouge d'abord** : `bao12-plan-rappels` lancé avant `plan.ts` (`computeCommunicationPlan is not a function`).
- **Vérifications exécutées** :
  - `npx vitest run tests/unit/bao12-plan-rappels.test.ts` : 10 réussis (dont `computeReminders` appelé tel quel : échéance
    dans l'horizon → « Échéances proches » ; dépassée → « En retard » ; faite, annulée ou lointaine → rien) ;
  - `npx vitest run tests/integration/bao12-ia-masquage.test.ts` : 5 réussis (ligne du plan : titre sous étiquette) ;
  - `npm run typecheck`, `npm run lint:boundaries` : verts ;
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao12-plan.spec.ts` : 1 réussi (ligne créée depuis
    l'écran avec destinataire et communication proposés ; centre « Rappels » : « Échéances proches » et « En retard » ;
    « Ouvrir les communications » ; communication renommée → « introuvable », archivée → « archivée » ; ligne faite → sortie
    des rappels).
- **Mutations** : 8 tuées sur 8 (retard d'une ligne faite ; titre en double tenu pour trouvé ; archivée dite introuvable ;
  comparaison exacte au lieu de `normalizeLabel` ; non lu dit introuvable ; type du plan sans échéance accepté ; destinataire
  hors partie prenante accepté ; plan existant remplacé — cette dernière avait d'abord survécu : essai ajouté).
- **Limites** : aucune répétition (BAO-18) ni envoi (BAO-9) ; communication renommée non suivie (le plan garde un titre, par
  choix de la fiche) ; D3 (liste « référence » vers l'IA non prouvable ici).

2026-11-19 — **étape 4 livrée sur la branche (reprise depuis un autre projet)**.

- **UC** : UC-07 et UC-08 (éléments d'un type déclaré par la méthode, créés par l'API ordinaire).
- **Fichiers** : créés `src/core/stakeholders/reuse.ts`, `src/renderer/features/stakeholders/ReuseDialog.tsx`,
  `tests/unit/bao12-reprise.test.ts`, `tests/integration/bao12-reprise.test.ts`, `tests/e2e/bao12-reprise.spec.ts` ;
  modifiés (mes fichiers) `src/core/stakeholders/index.ts`, `StakeholdersTab.tsx`, `stakeholders.css` ; fichier partagé
  `docs/guide/15-communications.md` (sous-section « Reprendre des parties prenantes d'un autre projet », ajout seul).
- **Copie commune d'éléments** : la branche `claude/bao-18-duplication` a été lue (`d775e03`) : elle livre la répétition
  d'une échéance, **aucune fonction de copie d'éléments entre projets**. Le plan de copie est donc propre au module
  (`reuse.ts`) ; à remplacer par la fonction de BAO-18 si elle arrive (règle CH-12).
- **Règles appliquées** (Q4, réponse prudente) : titre toujours repris ; personne cochée par défaut ; influence, intérêt,
  attentes et tout autre champ décochés ; un champ n'est reprenable que s'il existe de même clé et de même sorte dans le
  projet courant ; référence et champ calculé jamais repris ; une valeur de liste absente des options du projet courant
  n'est pas copiée et est dite ; statut, lettres RACI et lignes du plan jamais repris. La fenêtre ne montre aucune
  appréciation du projet d'origine. Lectures par `callIfAllowed` (`projects.list`, `projects.get`, `items.list`).
- **Rouge d'abord** : `bao12-reprise` unitaire lancé avant `reuse.ts` (`planStakeholderReuse is not a function`). L'essai
  d'intégration, écrit après le cœur, était vert dès son premier passage (il n'emploie que le cœur et l'API existante).
- **Vérifications exécutées** :
  - `npx vitest run tests/unit/bao12-reprise.test.ts` : 12 réussis ;
  - `npx vitest run tests/integration/bao12-reprise.test.ts` : 8 réussis (défaut, choix explicite, historique, seconde
    reprise, autre méthode, compte qui ne lit pas le projet d'origine, lecture seule sur le projet courant) ;
  - `npm run typecheck`, `npm run lint:boundaries` : verts ;
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao12-reprise.spec.ts` : 1 réussi.
- **Mutations** : 9 tuées sur 9 (tout coché par défaut ; sorte différente acceptée ; champ non reprenable copié ; « déjà
  présente » muette ; valeur de liste inconnue copiée ; élément supprimé proposé ; référence reprise ; champ calculé repris ;
  appréciations non distinguées). La mutation « référence reprise » avait d'abord survécu : essai ajouté.
- **Limites** : aucun lien gardé avec la fiche d'origine ; reprise non atomique (créations une par une, comme la fiche le
  demande) ; « déjà présente » compare titres et personnes par `normalizeLabel` (indication, jamais un refus).

2026-11-19 — **relecture indépendante du code livré (lecture seule, autre agent) et corrections**.

Constats retenus et corrigés (fichiers attribués seulement) :
- **Matrice RACI au clavier** (important) : chaque flèche écrivait la lettre survolée ; un compte « lier sans retirer »
  pouvait ainsi créer deux lettres qu'il ne savait plus corriger, et provoquer un refus au Journal. Corrigé dans
  `RaciMatrix.tsx` : le choix d'une case est écrit après 600 ms ou à la perte du focus (seule la dernière valeur compte) ;
  un plan qui demande un retrait n'est pas lancé sans le droit de retirer ; une case remplie garde sa liste (une seule
  lettre proposée) pour ne pas perdre le focus. E2e : trois flèches pour « C » → un seul lien, aucun conflit, focus gardé ;
  deux flèches pour « A » → deux mentions de lien RACI à l'historique, pas trois.
- **Fenêtre de reprise** (important) : en changeant de projet d'origine, la liste du projet précédent restait affichée et
  copiable pendant le chargement ou après une erreur. Corrigé (`ReuseDialog.tsx` : seul le résultat du projet choisi
  compte) ; e2e complété.
- **« Lire la matrice » avec un droit « partial »** (important) : l'appel direct était refait à chaque changement du
  projet. Corrigé : un seul appel au clic ; un refus est dit et n'est pas répété.
- **Valeur d'une appréciation dans le résultat de la reprise** (mineur) : le message d'une valeur de liste non reprise ne
  cite plus la valeur. **Plan** (mineur) : rien n'est affirmé sur une communication tant que la liste se charge.
  **Accessibilité** (mineur) : texte lu à la place d'`aria-label` sur des `span` ; explication de « nom non reconnu »
  écrite sous le titre du registre (elle n'était que dans une infobulle).
- **Essais** : la tautologie « recharger » de `bao12-raci` remplacée par une vraie réouverture de l'espace ; assertion de
  droit de `bao12-reprise` resserrée.

Constats laissés, dits ici : les deux `it.fails` (D2, D7) restent verts quelle que soit la cause de l'échec ; aucun essai
`tests/unit-web/bao12-*` (les écrans sont prouvés par les cinq parcours e2e) ; un droit de retrait « partial » est traité
comme permettant d'essayer ; aucun lecteur d'écran réel ni poste Windows ou macOS essayé.

2026-11-19 — **bilan de la session** (l'orchestrateur intègre et vérifie sur le produit assemblé).

- **UC couverts** : UC-07, UC-08 (registre, carte, reprise), UC-09 (RACI), UC-16 (plan dans les rappels).
- **Étapes livrées sur la branche** : 1 (registre et carte — **non close**, D2 ouverte), 2 (RACI), 3 (plan), 4 (reprise) ; depuis, à l'intégration D-260 : D2 versée par l'orchestrateur (export anonymisé, titres des parties prenantes relevés) et D7 corrigée par GANTT-LIENS dans le contrat des liens, les deux essais `it.fails` de `bao12-raci-deux-postes.test.ts` étant devenus `it` (commit `739a4f6f`) ;
  six commits poussés sur `claude/bao-12-parties-prenantes` (un par étape, les corrections de relecture, puis ce journal et
  le guide ; corrigé à la relance 1 : la ligne disait « cinq »).
- **Fichiers** : `src/core/stakeholders/**` (7), `src/backend/modules/stakeholders/index.ts`,
  `src/renderer/features/stakeholders/**` (8 à ce bilan, recomptés à la relance 1 par `git ls-tree a727682` : `index.tsx`,
  `StakeholdersTab.tsx`, `NewStakeholderDialog.tsx`, `StudioInsert.tsx`, `RaciMatrix.tsx`, `CommunicationPlan.tsx`,
  `ReuseDialog.tsx`, `stakeholders.css` ; 10 après la relance 1), `tests/{unit,integration,e2e}/bao12-*` (5 + 6 + 4), `tests/fixtures/bao12/**`
  (2), cette fiche ; partagé : `docs/guide/15-communications.md` (ajouts seuls, avant « ## Limites connues ») ; passages
  bornés : deux lignes dans chacun des deux `registry.ts`. Rien d'autre (`git diff --stat 9f965d0`).
- **Vérifications finales exécutées** :
  - `npx vitest run tests/unit/bao12-*.test.ts tests/integration/bao12-*.test.ts` : 11 fichiers, **87 réussis, 0 échoué,
    2 échecs attendus** (`it.fails` : D2, D7), 0 ignoré ;
  - `npx vitest run tests/integration tests/qualite tests/security` (suite complète, 22 min) : 8 024 réussis, 130 ignorés,
    4 échecs attendus, **5 échoués dans 2 fichiers sans rapport** (`documents-one`, `formats-pieces` : « Le lecteur OneNote
    facultatif est absent » dans ce conteneur) ; `npx vitest run tests/unit tests/unit-web` (après l'étape 1) : 10 527
    réussis, 14 échoués dans 4 fichiers du même composant absent ;
  - `npm run typecheck` et `npm run lint:boundaries` : verts ;
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao12-*.spec.ts` :
    **5 réussis sur 5** ;
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-12` (fin) : « aucun chevauchement trouvé », 0 bloquant,
    les deux mêmes points à examiner (D6) ;
  - mutations : 8/8 (étape 1), 7/8 dont 1 équivalente (étape 2), 8/8 (étape 3), 9/9 (étape 4). Les corrections de relecture
    de l'écran RACI et de la fenêtre de reprise sont prouvées par e2e, sans mutation.
- **Limites** : D2 (titre seul en clair dans l'export anonymisé) ; nom écrit seulement dans le titre en clair vers une IA en
  ligne ; D7 (même lien sur deux postes) ; D8 (droit par type insuffisant pour une lettre) ; D9 (lettre absente de
  l'historique) ; D5 (pas d'éditeur du bloc dans le Studio) ; D3 (liste « référence » vers l'IA non prouvable ici) ; aucun
  essai sur deux postes réels, sous Windows, ni avec un lecteur d'écran.
- **Décisions ouvertes** : Q1 à Q4 (propriétaire), réponses prudentes appliquées en attendant ; D1 à D9 (coordination et
  autres chantiers).

2026-11-19 — **Relance 1** (corrections après la relecture adverse indépendante ; verdict reçu : « conforme »).

Résultats **vérifiés** sur la branche ; rien n'est annoncé clos : l'orchestrateur intègre et vérifie sur le produit assemblé.
Fichiers attribués seulement ; fichier partagé `docs/guide/15-communications.md` : une sous-section ajoutée (« Précisions
ajoutées après la seconde relecture (relance 1) », 26 lignes, avant « ## Limites connues », aucune ligne existante modifiée).
Aucun passage borné nouveau. Nouveaux fichiers : `src/renderer/features/stakeholders/raci-write.ts`,
`src/renderer/features/stakeholders/creation-right.tsx`, `tests/unit/bao12-droits.test.ts`,
`tests/unit-web/bao12-raci-ecriture.test.ts`.

**Point par point**

1. **Retrait concurrent — fait (essai) ; défaut du noyau, non corrigé ici.** Deux essais ajoutés à
   `tests/integration/bao12-raci-deux-postes.test.ts` : l. 168, vert — après deux « Garder C seulement » concurrents, la
   matrice et les liens finissent identiques sur les deux postes et au point ; l. 187, `it.fails` — la synchronisation
   devrait passer sans opération refusée ni reçue en échec. Rouge observé (sortie gardée) : `sync.syncNow` du second poste
   rend « 0 opération envoyée, 1 refusée par le point, 0 reçue et appliquée, 1 reçue non appliquée ici » et `sync_received`
   porte `links.delete` → « Lien introuvable. ». Le défaut est au noyau des liens et de la synchronisation : joint à **D7**
   (ci-dessus), correctif confié au titulaire du contrat des liens (GANTT-LIENS). Aucun fichier du noyau touché.
2. **Export anonymisé en équipe — fait (essai), vert dès le premier passage valide.** `tests/integration/bao12-anonymise.test.ts`
   l. 82 : `access.enableTeam`, puis création, modification, lettre RACI et suppression faites en équipe. Témoins : le Journal
   (`backup.auditQuery`) porte bien les deux noms, et l'export complet aussi ; l'export anonymisé n'en garde aucun (balayage
   du fichier entier). Pas de rouge à montrer : l'essai couvre un comportement existant de `anonymize.ts` (premier passage
   en échec pour une faute de l'essai lui-même, `items.delete` sans `rev`, corrigée). **Hypothèse non vérifiée** : le cas
   « titre seul » (D2) en équipe laisse sans doute aussi le nom dans le Journal exporté ; il reste couvert par le `it.fails`
   existant (l. 75), sans équipe.
3. **Écran.**
   - *Retrait sur droit « partiel » traité comme la création « partielle »* — fait. Règle pure `raciWriteRights`
     (`src/core/stakeholders/raci.ts` l. 186), employée par `RaciMatrix.tsx` l. 237 ; phrase et bouton « Essayer de changer ou
     de retirer quand même » l. 271. Sans geste explicite, une case remplie ne propose que sa lettre : aucun retrait tenté.
   - *Message quand l'activité ou la partie prenante a disparu* — fait. `raci-write.ts` l. 49 et l. 52 : rien n'est écrit,
     aucun appel, et l'écran dit laquelle manque. L'écran passe les éléments **du moment de l'écriture** (`RaciMatrix.tsx`
     l. 132 et l. 177). **Limite** : ce sont les éléments que l'écran tient (rechargés à chaque avis de changement), pas une
     relecture par l'API ; une suppression non encore reçue reste jugée par le noyau (`links.create` refusé, dit à l'écran).
   - *Écritures par `callFor` avec le compte de la décision* — fait. `raci-write.ts` l. 55, 65, 66 (relecture, création,
     retrait) ; droits lus par `decisionFor` (`RaciMatrix.tsx` l. 136) ; la lecture des liens et « Lire la matrice » sont
     épinglées aussi. Par cohérence, les créations de la reprise le sont également (`ReuseDialog.tsx` l. 87).
   - *Boutons de création selon `items.create`* — fait. Règle pure `creationOffer` (`raci.ts` l. 208), lecture sans trace
     `useCreationRight` (`creation-right.tsx`) ; `StakeholdersTab.tsx` l. 203, 231, 236 (création et reprise) ;
     `CommunicationPlan.tsx` l. 171, 180. Droit refusé : aucun bouton, phrase « Vous n’avez pas le droit de créer un élément
     dans ce projet ». **Choix de la session, à confirmer** : avec un droit « selon l'élément », le bouton reste offert avec un
     avertissement (un rôle limité au type « Partie prenante » doit pouvoir créer ; l'enregistrement est le geste explicite).
   - *`ReuseDialog.tsx` ≈ l. 48* — fait, les deux : **tous** les types du projet d'origine sont proposés (`reuseSourceTypes`,
     `src/core/stakeholders/reuse.ts` l. 161 ; liste de choix `ReuseDialog.tsx` l. 166, montrée s'il y en a plusieurs, avec
     le type de destination écrit) ; le `useMemo` sert désormais (l. 56 : la configuration d'origine garde son identité d'un
     rendu à l'autre ; avant, elle était recalculée à chaque rendu et le plan avec elle).
   - *Doublon d'un lien dans une case* — fait. `RaciCell.duplicates` et `RaciMatrix.duplicates` (`raci.ts` l. 66 et l. 85) ;
     à l'écran : mention « en double » dans la case, bandeau (`RaciMatrix.tsx` l. 296) et choix « Retirer le doublon »
     (l. 98). **Limite** : non prouvé en e2e — sur un seul poste, `links.create` rend le lien déjà là, un doublon ne peut
     donc pas être fabriqué par l'API ; prouvé par les essais unitaires et par l'essai d'écriture simulée.
4. **Échelles mixtes (`recommended.ts`)** — corrigé. Le bloc reçoit deux champs facultatifs, `influenceScale` et
   `interestScale` (`config.ts` l. 55 et l. 103), qui l'emportent sur `scale` (`map.ts` l. 70) ; l'exemple les pose quand une
   seule des deux échelles est écrite de la plus forte à la plus faible (`recommended.ts` l. 181-185). Une méthode « Cinq
   temps » reçoit toujours `scale: 'descending'` (essai existant inchangé). **Limite écrite** (code et guide) : le sens n'est
   reconnu que sur les clés d'options de l'exemple (`faible`, `forte`, `fort`). **Ajout à la forme du bloc** : à porter au
   § 8 de `docs/CONTRACTS.md` par l'orchestrateur s'il y tient la forme des blocs (je n'y touche pas).
5. **Journal de la fiche** — corrigé : « six commits » (`git log --oneline 9f965d0..a727682` : 6) ; fichiers de
   `src/renderer/features/stakeholders/**` recomptés par `git ls-tree a727682` : 8 à ce commit (liste écrite au bilan),
   10 après cette relance.

**Non fait, comme demandé** : D2, D3, D4, D6, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md` ; lecteur OneNote ;
`.github/` ; aucune exécution GitHub Actions ; aucune pull request.

**Rouge d'abord (sorties gardées pendant la session)**

- Points 1 et 2, `npx vitest run tests/integration/bao12-raci-deux-postes.test.ts tests/integration/bao12-anonymise.test.ts`,
  essais écrits sans `it.fails` : « Tests 2 failed | 3 passed | 2 expected fail (7) » — le retrait concurrent
  (`receivedFailed: 1` au lieu de 0) et la faute de mon essai d'équipe (paramètres invalides).
- Points 3 et 4, essais écrits avant le code, `npx vitest run tests/unit/bao12-{raci,droits,carte,recommande,reprise}.test.ts
  tests/unit-web/bao12-raci-ecriture.test.ts` : « Test Files 6 failed (6) ; Tests 22 failed | 47 passed (69) ». Après le code :
  « Test Files 6 passed (6) ; Tests 69 passed (69) ».
- **Écart à la règle, dit ici** : les ajouts au parcours e2e (`tests/e2e/bao12-raci.spec.ts` l. 171-190 et l. 214) ont été
  écrits après le code ; leur sensibilité est prouvée par mutation (ci-dessous), pas par un rouge préalable.

**Mutations** : 10 tuées sur 10 par les essais unitaires (retrait partiel tenu pour acquis ; création refusée offerte ;
doublon non compté ; activité disparue muette ; partie prenante disparue muette ; retrait non épinglé au compte ; retrait
lancé sans le droit ; sens propre à l'axe ignoré ; échelles mixtes à l'ancienne règle ; premier type d'origine seulement).
Une mutation de l'écran (droit de créer tenu pour acquis et geste explicite ignoré), produit reconstruit :
`bao12-raci.spec.ts` → « 1 failed, 1 passed » (phrase « creation-refusee » absente), puis code remis et produit reconstruit.

**Commandes exécutées et décomptes recopiés de la sortie**

- Début : `npm ci` (conteneur neuf, aucune dépendance installée) ; `npm run typecheck` : vert ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-12` : « Verdict : aucun chevauchement trouvé ».
- `npx vitest run tests/unit/bao12-*.test.ts tests/integration/bao12-*.test.ts tests/unit-web/bao12-*.test.ts` :
  « Test Files 13 passed (13) ; Tests 111 passed | 3 expected fail (114) » (les trois `it.fails` : D2, D7 même lettre, D7 même
  retrait).
- `npx vitest run tests/unit tests/unit-web` : « Test Files 4 failed | 857 passed | 2 skipped (863) ; Tests 14 failed |
  10587 passed | 72 skipped (10673) ». Les 14 échecs sont ceux, connus, du lecteur OneNote absent du conteneur
  (`formats-matrix` 1, `formats-pieces` 1, `one-wasm-component` 10, `one-wasm-parity` 2) ; non touchés.
- `npx vitest run tests/integration tests/qualite tests/security` : « Test Files 2 failed | 798 passed |
  3 skipped (803) ; Tests 5 failed | 8026 passed | 5 expected fail | 130 skipped (8166) », 1 511 s. Les 5 échecs sont ceux,
  connus, du lecteur OneNote absent (`documents-one` 4, `formats-pieces` 1) ; les 5 échecs attendus : les 4 d'avant et le
  nouveau `it.fails` du retrait concurrent.
- `node scripts/build.mjs` : « Build terminé », puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/bao12-raci.spec.ts tests/e2e/bao12-registre-carte.spec.ts tests/e2e/bao12-plan.spec.ts
  tests/e2e/bao12-reprise.spec.ts` : « 5 passed » (5 parcours dans 4 fichiers).
- Fin : `npm run typecheck` : vert ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-12` : « Bloquants nouveaux (0) », « À examiner par la
  revue (2) » (UC-08 et UC-16, les mêmes : D6), « Verdict : aucun chevauchement trouvé ».
- `git diff --stat 9f965d0 -- src/core/reminders src/renderer/features/communications src/core/contracts src/core/studio
  src/core/methods src/core/access src/backend/modules/sync src/backend/modules/backup src/backend/modules/providers .github` :
  vide.

**Limites et points ouverts de la relance** : D7 élargie (même retrait sur deux postes), à GANTT-LIENS ; D2 inchangée ;
doublon et retrait « partiel » non essayés sur deux postes réels ; le choix « bouton offert avec un droit selon l'élément »
est une proposition ; aucun essai sous Windows, macOS, ni avec un lecteur d'écran.
