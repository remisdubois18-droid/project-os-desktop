# Livraison studio-suites — Studio : une règle qui compare un nombre, le type « Réunion » ajouté d'un clic, le pluriel proposé (mandat D-288, vague 7)

- Branche `claude/mandat-studio-suites`, base `1362d06fbae6774dc3b57edd9c64d217ba79558a` (branche `claude/mandat-autonomie-cp`), passage
  CH-352. Consigne : `docs/chantiers/mandat-autonomie/consignes/studio-suites.md` ; cadrage `cadrage/v7-studio.md` § 1 à § 3 (tranche A).
- Lignes : Demandes **D1, D2, D3** de s05 ; **S05** (suite). UC-07, UC-11, UC-12.
- Décisions respectées : D-288 (le chef de projet adapte sa méthode au Studio sans coder), D-03 (méthodes personnalisables ; aucune règle
  d'organisation, la méthodologie Exempleville n'est pas touchée), Q-S05 (choix prudent inchangé : le jalon budgétaire reste un document visé
  et une décision humaine ; aucune lecture des montants du module Budget), D-292 (une tranche, une conversation).
- Données fictives seulement (« Aménagement de quartier », 40 000, Claire, Marie Martin, Luc Petit).
- **Statut : livré sur la branche, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé par la
  coordination.

## Ce que le chef de projet peut faire

Dans une règle de la méthode, Claire choisit « Montant estimé », « est inférieur à » et tape « 40 000 » : la ligne « En clair » dit
« Si « Montant estimé » est inférieur à « 40 000 », alors … ». Depuis le panneau d'une étape, un clic ajoute le type « Réunion » qui
manquait, puis la réunion. Un type neuf « Contribution » arrive avec le pluriel « Contributions », qu'elle peut corriger.

## Lignes couvertes et preuves

| Ligne | Ce qui est prouvé | Preuve |
|---|---|---|
| D1 — comparer un nombre | Question nombre : « est », « est inférieur à », « est inférieur ou égal à », « est supérieur à », « est supérieur ou égal à » ; « 40 000 » lu 40000, « 12,5 » lu 12.5 ; `lt`, `lte`, `gt`, `gte` aller-retour `toFlat`/`fromFlat` ; une règle `lt` déjà enregistrée devient modifiable (plus « avancée ») ; « En clair » écrit « 40 000 » | unitaire D1 (5 essais), unit-web D1 (7 essais, dont une frappe touche par touche), e2e 3e (`methods.get` relit `{ op: 'lt', field: <Montant estimé>, value: 40000 }`) |
| D1 — essayer et appliquer | 20 000 applique la règle ; 60 000, 40 000 et sans réponse ne l'appliquent pas ; projets à 39 999, 40 000 et sans réponse, après brouillon et publication par l'API ; la 1.0.0 garde son empreinte | unitaire (moteur inchangé), intégration « Montant estimé est inférieur à 40 000 », e2e 4 (Essayer ma méthode : 20 000 contre 60 000) |
| D1 — date | Le moteur compare déjà les dates (`compare` de `conditions.ts` sur le texte AAAA-MM-JJ) : « est avant le », « est au plus tard le », « est après le », « est au plus tôt le », champ date, date dite JJ/MM/AAAA | unitaire (moteur : 28/02/2027 retire, 01/03/2027 et sans réponse gardent), unit-web (champ `type="date"`) |
| D1 — liste, texte, case | Comparaisons inchangées : liste « est » et « au moins » ; texte, case « est » | unitaire, unit-web ; `sm22-ecrans-regles` vert |
| D1 — valeur vide, type changé | Sous la règle : « Sans réponse à « Montant estimé », la comparaison « est inférieur à » est fausse. » ; question devenue texte : « « Montant estimé » n’est ni un nombre ni une date : « est inférieur à » ne s’applique pas. », non bloquant, comparaison gardée à l'écran | unitaire, unit-web, e2e 3e |
| D2 — type « Réunion » d'un clic | L'alerte reste mot pour mot ; à côté (hors du `role="alert"`), **Ajouter le type « Réunion »** ; un clic ajoute un seul type (pluriel « Réunions », usage « Réunion », statuts « À faire », « En cours », « Terminé », catégorie `done`) puis la réunion, et dit « Type « Réunion » ajouté au brouillon (usage « Réunion »). » ; second appel : aucun second type ; homonyme sans l'usage : aucun bouton, phrase « cochez son usage » ; lecture seule : aucun bouton ; réunion obligatoire : aucun problème à la validation (« 0 bloquant ») | unitaire D2 (3 essais), unit-web D2 (4 essais, dont un autre refus sans bouton), intégration (publiée), e2e 3b |
| D3 — pluriel proposé | Table : Contribution, Réunion, Avis, Prix, Bureau, Journal, Ligne budgétaire, Demande de changement, Procès-verbal, PV (et Fiche d’analyse, Lieu, Festival, Travail) ; `newObjectType` propose, aucun type existant touché ; champ affiché et modifiable | unitaire D3, unit-web D3, intégration, e2e 3a (`toHaveValue('Contributions')`, `toBeEditable`) |
| S05 (suite) | Parcours complet de s05 rejoué avec la règle sur le nombre, le bouton et le pluriel lu ; relance au milieu gardée (étape 7) | e2e `mandat-s05-methode-adaptable` 16 sur 16 |

Non couvert, avec le motif (consigne § 1) :

- **D4** (motif dans la fenêtre de décision) : tranche ultérieure, après j4a (`PhasesTab.tsx`).
- **D3-b** (le pluriel suit un renommage du libellé) et **D3-c** (pluriel dans l'assistant guidé, `guided.ts:549`) : hors tranche.
- **Contrôle bloquant** d'une comparaison sur une question dont le type a changé (`method-validation.ts`, lecture seule) : seulement la
  phrase non bloquante sous la règle. Passage possible ensuite.
- **Accès limité** : la tranche n'ajoute ni lecture ni droit ; l'enregistrement passe par les gestes existants du brouillon. Non rejoué ici.
- **Mutations sur l'e2e** : faites sur les essais unitaires, unit-web et d'intégration seulement (voir « Mutations »).

## Pannes jouées

1. **Donnée manquante** : projet sans réponse à « Montant estimé » : la règle ne s'applique pas (intégration, unitaire), et l'écran le dit.
2. **Valeur illisible** (« quarante mille ») : gardée en texte, signalée sous la règle (« … est un nombre : la valeur « quarante mille »
   n’en est pas un. ») ; jamais transformée en nombre au hasard.
3. **Question dont le type a changé** (nombre → texte) : la comparaison reste affichée, phrase non bloquante.
4. **Réunion sans sorte « réunion »** : refus dit, puis geste à côté ; **homonyme** « Réunion » sans l'usage : aucun doublon.
5. **Second clic** : aucun second type.

## Changements visibles

- Éditeur de règles de la méthode (`RuleSentence`) : liste **Comparaison** selon le type de la question (nombre, date) ; champ nombre
  (`inputMode="decimal"`, saisie « 40 000 » ou « 12,5 ») ou champ date ; une note grise sous la règle pour une comparaison « inférieur »,
  « supérieur », « avant », « après ». Une règle `lt`, `lte`, `gt`, `gte` déjà enregistrée (pack, API) se modifie au lieu d'être
  « avancée ».
- Champ date vidé dans une comparaison d'ordre : la valeur est retirée (condition fausse) et l'écran dit « choisissez une date ».
- Condition neuve dont la première question est une date : valeur vide (avant : « à préciser »).
- Phrase « En clair » : un nombre s'écrit groupé à la française (« 40 000 » au lieu de « 40000 », aussi pour « est » sur une question
  nombre) ; une date d'une question date s'écrit JJ/MM/AAAA.
- Le champ de valeur d'une question nombre écrit une décimale avec la virgule (« 12,5 »).
- Panneau d'une étape (`StepMeetings`) : bouton **Ajouter le type « Réunion »** et message d'état.
- **Types d’éléments** : le pluriel d'un type neuf est proposé (avant : le libellé recopié).
- `spaced` (`rule-editing.ts`, `meeting-editing.ts`) remplace maintenant l'espace fine insécable de `toLocaleString` par une espace
  ordinaire (sa classe de caractères ne contenait que deux espaces ordinaires). Effet pratique quasi nul : les bornes existantes de ces
  deux fichiers (500, 200, 20) n'ont pas de séparateur de milliers ; seul le message neuf « 1 000 types d’éléments au plus » est
  concerné, et le rendu à l'écran est le même à l'œil.
- Méthodes publiées, projets existants, méthodes fournies : inchangés. Référence du Studio « inchangée ».

## Contrat et migration

Aucun contrat, aucune migration, aucun droit. Format de méthode inchangé (le format accepte `lt`, `lte`, `gt`, `gte` depuis SM-13).
`docs/CONTRACTS.md` § 8 : aucune ligne.

## Fichiers modifiés

- `src/core/studio/rule-editing.ts` : `AnswerOp`, `FlatCondition.op` élargi, `comparisonChoices`, `comparisonLabel`, `numberFromText`,
  `flatOf`, `fromFlat`, `valueText` (nombre groupé, date JJ/MM/AAAA), phrases de date, `ruleProblems` (comparaison sur une question ni
  nombre ni date), `ruleNotes` (valeur vide), `spaced`.
- `src/renderer/features/studio/RuleSentence.tsx` : `answerRow` (comparaisons, champ nombre ou date), notes sous la règle.
- `src/core/studio/plural.ts` (neuf) : `suggestPlural`.
- `src/core/studio/editing.ts` : `newObjectType` seulement.
- `src/core/studio/meeting-editing.ts` : `addMeetingKind`, `homonymMeetingKind`, `MEETING_KIND_LABEL`, `MEETING_KIND_PLURAL`, `spaced` ;
  `addMeeting` inchangée.
- `src/renderer/features/studio/StepMeetings.tsx` : bouton hors de l'alerte, message d'état.
- `TypesEditor.tsx` : **non modifié** (le champ affiche déjà `pluralLabel`). Aucune feuille de style neuve.
- `docs/guide/03-methodes-studio.md` : § « Types d’éléments et champs » (pluriel proposé) ; § neuf « Règles de la méthode : comparer un
  nombre ou une date » (le guide 03 n'avait pas de § des règles ; il renvoie au chapitre 5) ; § « Exemple : un jalon budgétaire et une
  consultation » (règle sur « Montant estimé », bouton « type Réunion », question « Tranche » retirée, limite retirée, mention
  « pas encore intégrée » mise à jour).
- Essais neufs : `tests/unit/mandat-studio-suites.test.ts` (16), `tests/unit-web/mandat-studio-suites-ecrans.test.ts` (12),
  `tests/integration/mandat-studio-suites.test.ts` (2). Repris : `tests/e2e/mandat-s05-methode-adaptable.spec.ts`.
  `tests/integration/mandat-s05-methode-adaptable.test.ts` : **non modifié** (sa règle était déjà `lt` sur le nombre).
- Cette note.

## Commandes exécutées et résultats

Historique complet : `git fetch --unshallow origin`, puis `git cat-file -e 990da057^{commit}` réussi. Linux, Electron réel sous xvfb.

- **Rouges d'abord**, sur la base (arbre jetable `git worktree add` dans le scratchpad, seuls les essais neufs copiés) :
  unitaire : fichier rouge (module `plural` absent) ; unit-web : **8 rouges sur 10** (les 2 verts : liste inchangée, lecture seule sans
  bouton) ; intégration : **2 rouges sur 2** (`eq` écrit au lieu de `lt` ; `addMeetingKind` absente).
- Chaque étape vérifiée seule dans l'arbre jetable avant son commit : D1 (base + D1 : 10, 6, 1 essais verts, `typecheck` conforme), D2
  (base + D1 + D2 : 13 et 9 verts, `typecheck` conforme).
- Essais de la tranche (état final) : unitaire **16 sur 16**, unit-web **12 sur 12**, intégration **2 sur 2**.
- Voisins (vitest, une exécution par groupe) :
  - unitaires `mandat-studio-suites`, `sm09-etapes`, `sm20-edition-reunions`, `sm20-obligations-reunions`, `sm22-edition-regles`,
    `sm22-regles-evaluation`, `sm22-regles-retroactif`, `sm25-assistant-noyau`, `sm25-etapes-rattachements`, `sm25-revue-g38`,
    `studio-pack-editing` : **11 fichiers, 192 essais verts** (état final) ;
  - unit-web `mandat-studio-suites-ecrans`, `sm09-frise`, `sm20-ecrans-reunions`, `sm22-ecrans-regles`, `sm25-assistant-ecrans`,
    `sm25-assistant-flux` : **6 fichiers, 82 essais verts** ;
  - intégration `mandat-studio-suites`, `mandat-s05-methode-adaptable`, `sm22-journal-regles`, `sm22-regles-moteur`, `sm22-revue-g37`,
    `sm30-chaine-studio-projet` : **6 fichiers, 36 essais verts**.
- `npx vitest run tests/unit/` (avant les suites de la relecture) : **777 fichiers verts, 2 sautés ; 11 490 essais verts, 53 sautés ; aucun rouge**.
- `npx vitest run tests/unit-web/` : avant les suites de la relecture **511 fichiers, 5 138 essais verts** ; après : **511 fichiers, 5 140 essais verts**.
- `npm run typecheck` : conforme ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ; `npm run lint:overlaps`
  (statique) : « aucun chevauchement trouvé ».
- `node scripts/fixtures/regenerer-reference-studio.mjs` : « Référence inchangée : rien à écrire. »
- `node docs/guide/verifier-guide.mjs` : 3 messages, tous sur `04-projets-vues.md` (liens), **identiques à ceux de la base** (joué aussi sur
  l'arbre de la base) ; aucun message sur `03-methodes-studio.md`. Joué sans le dossier `test-results/` : après un e2e partiel, ce dossier
  existe et le vérificateur réclame alors des captures que seuls d'autres e2e produisent (messages sur les guides 13 et 14, sans rapport).
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers> --trace off`) :
  - `mandat-s05-methode-adaptable` : **16 sur 16** ;
  - voisins `sm22-regles`, `sm20-reunions-attendues`, `sm30-recette-principale`, `studio`, `studio-2`, `sm11-versions`, `packs`,
    `bao26-jalons`, `sm23-essai-scenarios`, `mandat-l3-2-migration` : **45 sur 45** (avant les suites de la relecture) ;
  - après les suites de la relecture, application reconstruite : `mandat-s05-methode-adaptable`, `sm22-regles`, `sm20-reunions-attendues`,
    `studio`, `bao26-jalons` : **22 sur 22** (16, 1, 1, 3, 1).
  - Environnement : `build/access` absent du dossier `build/` de ce conteneur (`one`, `sheetjs` présents) ; les essais joués ne l'ont pas
    exigé (aucun échec). Dit ici comme le demande COMMUN § 1.

## Mutations

Une à une dans l'arbre jetable (base + tranche), restaurées après chaque essai (`git diff` de l'arbre jetable revenu à l'état de la
tranche) :

| Mutation | Changement | Unitaire | Unit-web | Intégration |
|---|---|---|---|---|
| M1 | `fromFlat` écrit `eq` au lieu de la comparaison choisie | 4 rouges | 1 rouge | 1 rouge |
| M2 | `comparisonChoices` propose « est inférieur à » pour une liste | 1 rouge | 1 rouge | vert (non visé) |
| M3 | `suggestPlural` rend le libellé tel quel | 2 rouges | 1 rouge | 1 rouge |
| M4 | `addMeetingKind` sans trait `meeting` | 2 rouges | 1 rouge | 1 rouge |
| M5 | normalisation de « 40 000 » retirée (`coerceAnswer` à la place de `numberFromText`) | 1 rouge | 1 rouge | 1 rouge |
| M6 | champ nombre sans le texte gardé pendant la saisie (`value={c.value}`) | — | 1 rouge (frappe « 0,05 ») | — |
| M7 | bouton du type « Réunion » après n'importe quel refus | — | 2 rouges | — |

M1 à M5 joués sur l'état avant les suites de la relecture ; M6 et M7 dans l'arbre de travail, fichier restauré par copie.

## Commits

- `f2c8b4b04ea142b4206f4642f8c76a41c1629093` — D1 : une règle compare un nombre ou une date.
- `ebbfc9638321f39d8f12d9de5a9a0c66ef386302` — D2 : le type « Réunion » d'un clic.
- `4fb0ccb8b4d34bf448f0109c182b853a8b2c5a38` — D3 : pluriel proposé ; reprise de l'e2e s05 et du guide 03.
- `7c135d7dfddbd01c00dd5768c7f69f34405994e5` — brouillon de cette note.
- `1aea1d90c16e8b29c6717f8458baf6b4b24a9767` — suites de la relecture indépendante.
- `44b9c0d340b94d98f5cbd557ed1d97e077090720` — note : résultats, mutations, relecture.
- `0e183e08708474d13e07a68d363423e84677d60e` — note : résultats de la passe finale.
- `a74e21ec2f0527f0cc9898b342702ee2b6f8fb9a` — relance 1, C1 : nombres et dates lus par les aides du noyau.
- `3a181549f1100b11400110f10dc94033a798a58f` — relance 1, C2 : « En clair » sans arrondi.
- `d55a73bf01b0c7746bbce8c184014ac2c1cc45b7` — relance 1, C3 : pluriel, seuls les mots prennent la marque.
- `4aa32bb116f3ea5c9bd4a9e7b15a80d172185af0` — relance 1, C4 : homonyme sans casse ni accents.
- `d72e656422f44690d17555acd4a2b88945fe0ce4` — relance 1, C5 : guide 03.
- Commit de la note complétée pour la relance 1 : le dernier de la branche.

## Relecture indépendante

Agent en lecture seule, avec le diff, la consigne et le cadrage, sans mes conclusions. Retenu et corrigé :

- **Saisie décimale au clavier** : « 0,05 » tapé touche par touche s'enregistrait 5 (le champ se relisait « 0 » après « 0,0 »). Le texte
  tapé est gardé pendant la saisie ; essai touche par touche ajouté (M6).
- **Bouton « type Réunion » après un autre refus** (limite des réunions, type de réunion inconnu) : il n'apparaît plus qu'après le refus
  « sorte réunion manquante » ; le message d'état s'efface au refus suivant ; essai ajouté (M7).
- **Phrases écrites deux fois** (type homonyme, message d'ajout) : une seule source dans `meeting-editing.ts` (CH-12).
- **Préfixes invariables** du pluriel (« Avant-projet » donnait « Avants-projets ») et « et », « ou » ; cas ajoutés à la table.
- **Date vidée** : une comparaison d'ordre au texte vide aurait été vraie pour toute date ; elle s'enregistre maintenant sans valeur
  (fausse) et l'écran dit « choisissez une date » ; condition neuve sur une date : champ vide.
- **Note « sans réponse » sous « ce n’est pas vrai que »** : retirée (elle aurait été trompeuse).
- **Essai unit-web `gte`** : il revérifiait `lt` ; il relit maintenant la règle `gte` avant la saisie.
- **Guide 03** : le pluriel ne sert pas au tableau de bord ; phrase corrigée.

Non retenu, avec la raison :

- Changement de phrase des règles `eq` existantes (« 5 000 », JJ/MM/AAAA) : voulu, une seule écriture des valeurs ; écrit dans
  « Changements visibles ».
- Un nombre décimal enregistré sur une question **texte** s'affiche « 12,5 » et se réécrit en texte « 12,5 » si la règle est modifiée :
  avant, il se réécrivait déjà en texte (« 12.5 ») ; cas hors usage (valeur non textuelle sur une question texte), laissé.
- Empreinte de la 1.0.0 vérifiée alors qu'une version publiée est immuable : attente demandée par la consigne, gardée.

## Relance 1 (moment C, consigne `consignes/studio-suites-relance1.md` sur `116589396`)

Verdict de la coordination : prête avec corrections, aucun point bloquant. Aucune extension d'attribution : `values.ts`, `fields.ts` et
`text.ts` sont importés, non modifiés.

- **C1 — une seule lecture des nombres et des dates (CH-12).** `numberFromText` appelle `parseNumber` (`src/core/domain/values.ts`) et
  rend `null` sur un refus ; `numberRefusal` rend la phrase de refus du noyau, dite à côté du champ nombre (`data-number-refusal`). La date
  de « En clair » passe par `displayValue` (`src/core/domain/fields.ts`) ; `dateText` est retiré. Effets : « 40 000 € » et « 1.234,5 »
  sont lus ; « 4 0000 » est refusé (« « 4 0000 » n’est pas un nombre reconnu. »). Essais : unitaire (« 40 000 », « 40 000 € », « 12,5 »,
  « -3 », « 4 0000 », « 1.234,5 »), unit-web (phrase de refus à côté du champ).
- **C2 — « En clair » sans arrondi.** `exactNumber` (`maximumFractionDigits: 20`) : « 0,0005 » se lit « 0,0005 », « 1 234 567,125 » en
  entier. Aucune aide du noyau ne formate un nombre sans arrondi (`formatAmount` arrondit aux centimes, `formatCount` n'a pas de
  décimale) : l'écriture reste dans `rule-editing.ts`. Essai unitaire.
- **C3 — pluriel après une ponctuation.** Seul un mot (lettres seules) prend la marque ; un signe, une parenthèse, un nombre, un sigle
  restent tels quels ; une parenthèse ouvre un complément. « Document (PDF) » → « Documents (PDF) », « Question & réponse » →
  « Questions & réponses », « Document (version finale) » → « Documents (version finale) », « Lot 2 » → « Lots 2 ». Table d'essais
  complétée.
- **C4 — homonyme sans casse ni accents.** `sameLabel` compare par `normalizeLabel` (`src/core/domain/text.ts`) : « Reunion »,
  « REUNION », « réunion » bloquent un second type « Réunion ». Essai unitaire.
- **C5 — guide et note.** Guide 03 : le § « Règles de la méthode : comparer un nombre ou une date » dit son état (livré sur branche,
  vérifié sous Linux, non qualifié sous Windows) ; « ne s’applique plus » → « ne s’applique pas ». Note : effet de `spaced` redit sans
  le surestimer ; liste des commits complétée (dont `44b9c0d34`).

Commandes et résultats (relance 1) :

- Essais de la tranche : unitaire **18 sur 18** ; unit-web **13 sur 13** ; intégration **2 sur 2**.
- `npx vitest run tests/unit/` (tout) : **777 fichiers verts, 2 sautés ; 11 493 essais verts, 53 sautés ; aucun rouge**.
- Voisins du § 5 : unit-web `sm09-frise`, `sm20-ecrans-reunions`, `sm22-ecrans-regles`, `sm25-assistant-ecrans`, `sm25-assistant-flux` : **5 fichiers, 72 essais verts** ; intégration `mandat-s05-methode-adaptable`, `sm22-journal-regles`, `sm22-regles-moteur`, `sm22-revue-g37`, `sm30-chaine-studio-projet` : **5 fichiers, 34 essais verts** (les unitaires voisins sont dans `tests/unit/` entier). `npx vitest run tests/unit-web/` (tout, après C1 à C4) : **511 fichiers, 5 141 essais verts**.
- `npm run typecheck` : conforme ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ; `npm run lint:overlaps`
  (statique) : « aucun chevauchement trouvé » ; `node scripts/fixtures/regenerer-reference-studio.mjs` : « Référence inchangée : rien à
  écrire. » ; `node docs/guide/verifier-guide.mjs` (sans `test-results/`) : les 3 mêmes messages que la base, sur `04-projets-vues.md`.
- e2e, application reconstruite (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) :
  `mandat-s05-methode-adaptable` et les dix voisins du § 5 (`sm22-regles`, `sm20-reunions-attendues`, `sm30-recette-principale`,
  `studio`, `studio-2`, `sm11-versions`, `packs`, `bao26-jalons`, `sm23-essai-scenarios`, `mandat-l3-2-migration`) : **61 sur 61** (s05 16, `sm30-recette-principale` 24, `mandat-l3-2-migration` 10, `studio` 3, `studio-2` 2, les six autres 1 chacun).

## Choix de la session, à confirmer

- **Q-S05-b, lecture de la coordination retenue** (réversible) : l'éditeur propose les comparaisons que le format et le moteur savent déjà
  faire ; ni le format, ni une version publiée, ni un projet ne changent. À confirmer.
- **Dates incluses** : le moteur compare déjà les dates (`compare`, texte AAAA-MM-JJ) ; mots « est avant le », « est au plus tard le »,
  « est après le », « est au plus tôt le ».
- **« est » garde son mot** pour une date (pas « est le »), comme pour les autres questions.
- **Nombre illisible gardé en texte** (signalé sous la règle) plutôt que refusé à la frappe ; le texte tapé reste affiché tel quel tant
  que le champ a le focus.
- **Hors saisie, le champ nombre ne groupe pas les milliers** (« 40000 ») ; la phrase « En clair » les groupe (« 40 000 »).
- **D2 : la réunion est ajoutée après le type** dans le même clic (recommandation du cadrage) ; le message dit le type ajouté.
- **D2 : type nommé « Réunion » sans l'usage** : aucun bouton ; la phrase dit de cocher l'usage « Réunion » dans « Types d’éléments ».
- **D3 : règles du pluriel sans dictionnaire** : mots avant la première préposition ou élision (« de », « d’ »…) au pluriel ; parties
  d'un mot à trait d'union au pluriel ; sigle en capitales et nombres inchangés ; quelques exceptions courantes (-al/-als, -ail/-aux,
  -au/-eu, -ou/-oux). Une proposition fausse se corrige à la main.
- **§ des règles du guide 03** : le guide 03 n'avait pas de § des règles ; un § court neuf renvoie au chapitre 5.

## Passages demandés à la coordination

- Aucun passage indispensable.
- Facultatif (consigne § 1, « hors tranche ») : contrôle bloquant d'une comparaison `lt`, `lte`, `gt`, `gte` sur une question ni nombre ni
  date dans `src/core/domain/method-validation.ts` (fonction de contrôle des règles de la méthode, à côté du contrôle « au moins » hors
  liste, l. 756 de la base) ; raison : aujourd'hui seule la phrase non bloquante le dit.
- Aucun essai existant n'est devenu faux.

## Phrases du guide pour la coordination

- **Guide 05**, § « Règles de la méthode « Si… alors… » », liste « Quelques précisions de lecture », ajouter après la puce « Une valeur de
  nombre ou de case à cocher… » :
  « - Une question **nombre** se compare aussi par « est inférieur à », « est inférieur ou égal à », « est supérieur à », « est supérieur
  ou égal à » (valeur saisie « 40 000 » ou « 12,5 ») ; une question **date** par « est avant le », « est au plus tard le », « est après
  le », « est au plus tôt le ». **Sans réponse**, une telle comparaison est **fausse** : la règle ne s’applique pas tant que la réponse
  manque, et l’écran le dit sous la règle. »

## Questions pour le propriétaire

Aucune nouvelle. Q-S05 (jalon budgétaire = document visé et décision humaine) et Q-S05-b (comparer un nombre : lecture de la coordination
appliquée, à confirmer) restent à confirmer.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué ; Linux seulement (Electron réel, xvfb).
- Jamais essayé par une personne.
- Le pluriel proposé est une heuristique : il peut se tromper sur un mot rare (à corriger à la main).
- La comparaison d'une question dont le type a changé n'est pas bloquante (passage possible, voir plus haut).
