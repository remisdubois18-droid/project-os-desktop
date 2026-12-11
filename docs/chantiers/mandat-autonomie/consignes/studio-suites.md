# Consigne de la tranche studio-suites (mandat D-288, suites du Studio après s05, vague 7)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-studio-suites`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/studio-suites.md`.
- Taille : M (trois étapes, un commit chacune au moins : D1, puis D2, puis D3 et la reprise de l'e2e de s05).
- Passage au registre : CH-352.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v7-studio.md` (coordination, lecture seule, sur `0ff51043f`), § 1 à § 3
  (tranche A « studio-suites »). Lis aussi `docs/chantiers/mandat-autonomie/livraisons/s05.md` (Demandes D1 à D3). Cette
  consigne prévaut sur le cadrage ; les numéros de ligne sont à revérifier.

**Décisions à respecter** (texte dans `docs/DECISIONS.md`) :
- **D-288** : le chef de projet adapte sa méthode au Studio **sans coder**.
- **D-03** : méthodes fournies mais personnalisables sur le plan métier. La méthodologie Exempleville reste un pack facultatif :
  aucune règle d'organisation n'est introduite ; les exemples (« Aménagement de quartier », 40 000) sont fictifs.
- **Q-S05** (choix prudent de s05, inchangé) : le jalon budgétaire reste un document visé et une décision humaine ; aucune
  lecture des montants du module Budget.

**Lecture de la coordination, retenue comme choix réversible (réponse à Q-S05-b).** Le format de méthode et le moteur savent
déjà comparer un nombre (`lt`, `lte`, `gt`, `gte`, depuis SM-13 ; cadrage § 1) ; seul l'éditeur du Studio ne le propose pas.
L'ouvrir à l'écran ne change ni le format, ni une version publiée, ni un projet : c'est un geste manquant du chef de projet
(D-288), pas une règle métier nouvelle. Écris-le dans ta note comme « à confirmer ».

**Tranches parallèles.** s36a1 (CH-350), j4a (CH-351), r2-seance (CH-353) et r3-micro (CH-354) avancent en même temps, sur des
fichiers disjoints. Ne touche pas à leurs fichiers, en particulier : `src/backend/modules/backup/**`,
`src/renderer/features/backup/**`, `src/core/domain/obligations.ts`, `src/backend/modules/core/phases.ts`,
`src/renderer/features/projects/**` (dont `PhasesTab.tsx` : D4, « motif dans la fenêtre de décision », est une tranche
**ultérieure**, après j4a), `src/core/meetings/**`, `src/backend/modules/meetings/**`, `src/backend/modules/recordings/**`,
`src/renderer/features/meetings/**`, `src/renderer/features/recordings/**`, et tous les contrats. Tu es le seul responsable du
guide 03 pendant cette vague ; le guide 05 est à j4a (ta phrase pour le guide 05 passe par la coordination).

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Studio : une règle qui compare un nombre, le type « Réunion » ajouté d'un clic, le pluriel proposé ».

**Gestes** (cadrage § 2, D1 à D3) :
- **D1.** Méthodes → brouillon → **Règles de la méthode** → **Ajouter une règle de la méthode** ; question « Montant estimé » ;
  comparaison « est inférieur à » ; valeur « 40 000 ». La ligne « En clair » dit « Si « Montant estimé » est inférieur à
  « 40 000 », alors … ». Essayer la méthode : 20 000 applique la règle ; 60 000, 40 000 et « sans réponse » ne l'appliquent pas.
- **D2.** Panneau d'une étape → **Ajouter une réunion** sans type « Réunion » : à côté de l'alerte, **Ajouter le type
  « Réunion »** ; un clic ajoute le type (pluriel « Réunions », usage « Réunion », statuts « À faire », « En cours », « Terminé »)
  **puis** la réunion demandée, et dit « Type « Réunion » ajouté au brouillon (usage « Réunion ») ».
- **D3.** **Types d'éléments** → **Nouveau type d'élément** « Contribution » → **Ajouter le type** : le pluriel affiche
  « Contributions », modifiable.

**Lignes couvertes.** Demandes D1, D2, D3 de s05 ; S05 (suite). UC-07, UC-11, UC-12.

**Non couvert ici** (écris-le dans ta note) : D4 (motif dans la fenêtre de décision : tranche ultérieure, après j4a) ; pluriel qui
suit un renommage (D3-b) ; pluriel dans l'assistant guidé (D3-c) ; contrôle bloquant d'une comparaison sur une question dont le
type a changé (`method-validation.ts`, hors tranche : passage possible ensuite).

## 2. Fichiers attribués

**Code.**
- `src/core/studio/rule-editing.ts` : `FlatCondition.op` élargi à `lt`, `lte`, `gt`, `gte` ; `flatOf` et `fromFlat` ;
  comparaisons offertes selon le type de la question (fonction pure exportée) ; nombre saisi « 40 000 » ou « 12,5 » normalisé
  **ici** (sans toucher `coerceAnswer`) ; `valueText` ; phrase de `ruleProblems` pour une comparaison sur une question ni
  nombre ni date.
- `src/renderer/features/studio/RuleSentence.tsx` : `answerRow`, champ nombre (ou date, voir § 4).
- `src/core/studio/plural.ts` (nouveau) : `suggestPlural(label)`.
- `src/core/studio/editing.ts` : `newObjectType` seulement (pluriel proposé).
- `src/core/studio/meeting-editing.ts` : fonction pure nouvelle `addMeetingKind(def)` ; `addMeeting` inchangée.
- `src/renderer/features/studio/StepMeetings.tsx` : le bouton à côté de l'alerte (hors du `role="alert"`).
- `src/renderer/features/studio/TypesEditor.tsx` : seulement si l'affichage du pluriel proposé l'exige ; dis-le dans ta note.
- Une feuille nouvelle `src/renderer/features/studio/studio-suites.css`, seulement si une règle est nécessaire (UI-SOMBRE).

**Guide.** `docs/guide/03-methodes-studio.md` : § « Types d'éléments et champs » (pluriel proposé) ; § « Exemple : un jalon
budgétaire et une consultation » (la règle lit « Montant estimé » ; bouton « type Réunion » ; limite retirée ; mention « pas
encore intégrée » mise à jour) ; § des règles (comparaisons, valeur vide fausse). La phrase pour le guide 05 (§ « Règles de la
méthode ») va dans ta note.

**Essais.**
- Neufs : `tests/unit/mandat-studio-suites.test.ts`, `tests/unit-web/mandat-studio-suites-ecrans.test.ts`,
  `tests/integration/mandat-studio-suites.test.ts`.
- Repris (attribué) : `tests/e2e/mandat-s05-methode-adaptable.spec.ts` : règle « Petit montant » sur « Montant estimé »
  « est inférieur à » 40 000 (relue par `methods.get`) ; question « Tranche du montant estimé » retirée de l'exemple ; pluriel lu
  (`toHaveValue('Contributions')`) ; bouton « type Réunion » à la place du détour ; tout le reste inchangé.
- `tests/integration/mandat-s05-methode-adaptable.test.ts` : seulement si la reprise de l'exemple l'exige ; dis-le.

**Note.** `docs/chantiers/mandat-autonomie/livraisons/studio-suites.md`.

## 3. Fichiers en lecture seule et passages à demander

**Lecture seule** : `src/core/domain/obligations.ts`, `conditions.ts`, `method-validation.ts`, `method-v2.ts`, `method.ts`,
`src/core/methods/**` (aucune méthode fournie touchée), `tests/fixtures/studio-reference/**` (la référence du Studio doit rester
« inchangée »).

**Passages à demander** : la phrase du guide 05 ; tout essai existant qui devient faux (fichier, ligne, attente, raison) : n'y
touche pas.

## 4. Instructions d'implémentation

- **D1.** Comparaisons proposées par type : question **nombre** → « est », « est inférieur à », « est inférieur ou égal à », « est
  supérieur à », « est supérieur ou égal à » ; question à **liste**, case à cocher, texte : inchangées (l'essai
  `tests/unit-web/sm22-ecrans-regles.test.ts` reste vert). Question **date** : vérifie d'abord que le moteur compare déjà les
  dates (`conditions.ts`) ; si oui, propose « est avant le », « est au plus tard le », « est après le », « est au plus tôt le »
  avec un champ date et une date écrite JJ/MM/AAAA ; sinon, hors tranche, et dis-le. Valeur vide : la condition est fausse ; dis-le
  sous la règle et au guide. Une règle `lt` déjà enregistrée (pack, API) devient modifiable, plus « avancée ». Si la question
  change de type après coup, une phrase non bloquante s'affiche sous la règle.
- **D2.** `addMeetingKind` crée un seul type de trait `meeting` avec son workflow (un état de catégorie `done`) ; un second clic
  n'en crée pas un second ; un type nommé « Réunion » sans l'usage : aucun bouton, la phrase dit de cocher l'usage dans
  **Types d'éléments**. Lecture seule : aucun bouton. La réunion rendue obligatoire laisse « 0 bloquant ».
- **D3.** `suggestPlural` : table de cas du cadrage § 2 (Contribution, Réunion, Avis, Prix, Bureau, Journal, Ligne budgétaire,
  Demande de changement, Procès-verbal, sigle en capitales). Proposition seulement, jamais appliquée à un type existant.
- Une seule règle par geste (CH-12) ; aucune copie de la normalisation des nombres hors de `rule-editing.ts`.

## 5. Recette

**Essais rouges d'abord**, sur la base, avec les seuls fichiers d'essai neufs (et l'e2e de s05 repris).

- **Unitaire** : aller-retour `toFlat`/`fromFlat` avec `lt`, `lte`, `gt`, `gte` ; « 40 000 » lu 40000, « 12,5 » lu 12.5 ; phrase
  « En clair » ; `ruleProblems` ; table des pluriels ; `addMeetingKind` (création, second appel, type homonyme).
- **Unit-web** : comparaisons par type (liste inchangée) ; champ nombre ; bouton de `StepMeetings` ; pluriel affiché.
- **Intégration** : règle écrite par `fromFlat`, brouillon puis publication par l'API ; projets à 39 999, 40 000 et sans réponse ;
  version précédente gardant son empreinte.
- **e2e** : `mandat-s05-methode-adaptable` repris (§ 2), relance au milieu gardée.
- **Mutations** (cadrage § 3) : `fromFlat` écrit `eq` au lieu de `lt` ; « est inférieur à » proposé pour une liste ;
  `suggestPlural` rend le libellé tel quel ; `addMeetingKind` sans trait `meeting` ; normalisation de « 40 000 » retirée. Une à
  une, rouges, puis restaurées.
- **Vérifications** : `node scripts/fixtures/regenerer-reference-studio.mjs` (attendu : « inchangée ») ;
  `node docs/guide/verifier-guide.mjs`.
- **Voisins à rejouer** : unitaires et unit-web `sm22-*`, `sm20-*`, `studio-pack-editing`, `sm25-*`, `sm09-*` ; intégration
  `sm22-*`, `sm30-chaine-studio-projet`, `mandat-s05-*` ; e2e `sm22-regles`, `sm20-reunions-attendues`, `sm30-recette-principale`,
  `studio`, `studio-2`, `sm11-versions`, `packs`, `bao26-jalons`, `sm23-essai-scenarios`, `mandat-l3-2-migration`.

## 6. Contrat, migration, droit, taille

- **Contrat** : aucun. Format de méthode inchangé.
- **Migration** : aucune.
- **Droit** : aucun ; enregistrement par les gestes existants du brouillon.
- **Taille : M.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, phrases du guide,
   limites.
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
