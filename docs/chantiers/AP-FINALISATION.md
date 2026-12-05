# AP-FINALISATION — Assistants : derniers écrans, nettoyage du serveur, traces sans texte du modèle, classes nommées

- Chantier inscrit le 2026-12-05 par la coordination (D-282 : finaliser les anciens chantiers actifs) ; reprend les restes du chantier
  AP (assistants de projet et d'administration, session de domaine du 2026-10-20), d'après son bilan de reprise
  `docs/chantiers/bilans-2026-12-05/AP.md` (lecture seule) ; passage CH-310. AP est clos à cette inscription : sa zone
  (`src/core/providers/**`, `src/backend/modules/providers/**`, `src/renderer/features/providers/**`) et ses restes passent ici.
  *(Orchestrateur, moment A, D-282.)*

## Lancement (moment A, ORCH)

- **Tranches lancées maintenant, en parallèle** (fichiers disjoints, vérifiés ci-dessous) : **AP-FIN-A** (écrans, niveau 2, Sonnet
  5.5, effort moyen), **AP-FIN-B1** (nettoyage du serveur et mention de l'Administration, niveau 2, Sonnet 5.5, effort moyen),
  **AP-FIN-C** (trace de l'extraction sans texte du modèle, niveau 3, Fable 5.2, effort moyen : données personnelles). Branches
  `claude/ap-fin-a`, `claude/ap-fin-b1`, `claude/ap-fin-c`, parties de `claude/orch-sauvegarde`. **UC** : UC-40, UC-41 (UC-31 pour
  l'aperçu de l'extraction). Passage **CH-310**. *(Orchestrateur, moment A, D-282.)*
- **Ensuite** (consignes écrites ci-dessous, lancées plus tard) : **AP-FIN-B2** *après l'intégration de B1* (même `ask-service.ts`,
  même contrat) ; **AP-FIN-E** *après l'intégration de A* (même `ProvidersPage.tsx`). **Pas construite** : AP-FIN-D (retrait de classes
  au moment de l'envoi : Q2, la coordination garde le comportement actuel, réglage de l'administrateur appliqué en entier).
  **AP-FIN-F** (documents, registre, clôture) : coordination, à la fin.
- **Au début et à la fin** de chaque tranche : `node scripts/controle/check-overlaps.mjs --statique --chantier AP-FINALISATION`.

## Décisions de la coordination (D-267, au plus prudent, réversibles)

- **Q1 (trace de « Réunion — actions »)** : (a) la trace ne garde que des **nombres et des codes**, jamais le texte écrit par le
  modèle (titres, échéances, responsables) : rien de ce que l'IA écrit sur des personnes ne reste hors des propositions (D-255,
  « on anonymise au maximum »). Le texte reste dans la réponse rendue au seul appelant.
- **Q2** : pas de retrait de classes au moment de l'envoi (AP-FIN-D non construite) ; à proposer au propriétaire.
- **Q3** : un bouton **« Modifier l'accord »** rouvre les mêmes cases (AP-FIN-E) ; la règle D6 reste (tout ajout redemande l'accord).
- Une réponse de l'Administration sans source garde son comportement, seule sa mention change (AP-FIN-B1).
- **Transferts écrits ici, inscrits au registre à AP-FIN-F** : T8 (droits par défaut des neuf modèles, essai
  `providers-ask-droits`) → EQUIPE-DROITS ; T19 (connexion et clé d'IA de l'espace), T14 (publication en équipe,
  `UC41.publication-equipe`), réplication du réglage T15 → SD ; `UC41.modules-en-option` → COORD, « prévu, après la v1 ». D'ici
  là, ces deux lignes de fonctions restent « prévu » sous AP-FINALISATION.

## Fichiers attribués

- **AP-FIN-A** : `src/renderer/features/providers/ProvidersPage.tsx` (fonction `EnableDialog` seulement, l. ~72-90 : branche
  « assistant » inutile et appel inutile à `providers.catalog`, l. ~76) ; `src/renderer/features/recordings/RecordingsPage.tsx`
  (bloc de l'aperçu de l'extraction seulement, l. ~318-345 : afficher `consentGaps`, demande O-22 ; zone AUDIO close, **passage
  COORD annoncé**) ; nouveau `tests/unit-web/ap-fin-ecrans.test.ts` ; ce journal.
- **AP-FIN-B1** : `src/backend/modules/providers/answer.ts` (mention d'une réponse sans source, l. ~21 et ~117-118) ;
  `src/backend/modules/providers/ask-service.ts` (l. ~48 `ASK_UNAVAILABLE`, l. ~175-176 `askPreview(_p)`, et l'appel à `readAnswer`
  pour l'Administration, l. ~295, seulement) ; en-têtes de commentaire de `src/backend/modules/providers/index.ts` (l. ~9-13),
  `src/backend/modules/providers/contexts/types.ts` (l. ~8-9), `src/core/providers/ask.ts` (l. ~11-12) ;
  `src/core/contracts/api/providers.ts` (commentaire l. ~19-23 seulement) ; `tests/unit/providers-secret-confinement.test.ts` (ancre
  du témoin FP-1, l. ~396-421) ; `tests/unit/providers-answer.test.ts` ; `tests/integration/providers-admin-ask.test.ts` ; ce journal.
- **AP-FIN-C** : `src/backend/modules/providers/service.ts` (l. ~1087-1151 : `warnings` et `keptWarnings` de « Réunion —
  actions ») ; `src/core/providers/assistants.ts` (formes codées des avertissements) ; nouveau
  `tests/integration/ap-fin-trace-reunion.test.ts` ; ce journal.
- **AP-FIN-B2** (après B1) : `src/backend/modules/providers/migrations.ts` (migration `providers.0008_runs_classes` : une colonne
  qui peut être vide, après `providers.0007_formula_runs`) ; `src/backend/modules/providers/ask-service.ts` ;
  `src/core/contracts/api/providers.ts` (`AskRun.classes`, ajout seulement) ; nouveau
  `tests/integration/ap-fin-trace-classes.test.ts`. **À la charge de la coordination** : l'empreinte dans
  `tests/unit/migrations-frozen.test.ts`, la liste de `tests/integration/providers-migration-0003.test.ts` (l. ~90), la ligne de
  `docs/CONTRACTS.md`.
- **AP-FIN-E** (après A) : `src/renderer/features/providers/AssistantConsentChoices.tsx`, `src/renderer/features/providers/ProvidersPage.tsx`
  (point de montage seulement), `tests/e2e/providers-assistants-accord.spec.ts`, nouveau `tests/unit-web/assistant-accord.test.ts`.
  **Au moment A de E** : vérifier si `providers.enable` sur une connexion déjà activée est refusé ; si oui, la tranche touche aussi
  `src/backend/modules/providers/service.ts` (après l'intégration de C).

## Travail

### AP-FIN-A (niveau 2)

1. Essais **rouges d'abord** (`ap-fin-ecrans`) : pour une connexion de transcription, aucun appel `providers.catalog` ; un aperçu
   d'extraction avec `consentGaps` affiche le message exact d'O-22 (fiche AP, l. ~485 et ~777) ; aucun message sans écart.
   **Mutations** : rendre l'appel au catalogue ; masquer le message.
2. Vérifications : `npm run typecheck`, `npm run lint:boundaries`, vitest (`ap-fin-ecrans`, `providers*` d'unit-web), build, e2e
   `providers.spec.ts`, `providers-meeting-source.spec.ts`, `recordings.spec.ts`.

### AP-FIN-B1 (niveau 2)

1. Retirer le code mort et les commentaires périmés (« `UNSUPPORTED` jusqu'à T1 et T2 », « v8 », `ASK_UNAVAILABLE` cité nulle part)
   sans changer de comportement ; garder le témoin FP-1 de l'essai de confinement (recaler son ancre : la mutation « membre remis en
   `private` » doit toujours le faire échouer).
2. Une réponse de l'Administration sans source dit une **mention propre aux méthodes** (pas « aucun élément du projet ») ; la
   mention de l'assistant Projet ne change pas. Essais **rouges d'abord** dans `providers-answer` et `providers-admin-ask`.
3. Vérifications : typecheck, `lint:boundaries`, vitest (`providers-*`), build, e2e `providers-assistant-projet.spec.ts` et
   `providers-assistant-administration.spec.ts`.

### AP-FIN-C (niveau 3)

1. `keptWarnings` (gardée dans `provider_runs.warnings`, rendue par `providers.runs` à d'autres comptes) ne garde plus le texte de
   `parsed.warnings` : seulement des **formes codées** (rang, code), définies dans `src/core/providers/assistants.ts` ; `warnings`
   (réponse de l'appel, au seul appelant) est inchangée.
2. Essai **rouge d'abord** (`ap-fin-trace-reunion`) : un titre et un nom témoins (« Relancer Sophie avant le 12 ») sont absents de
   `provider_runs` (recherche brute dans la base) et présents dans la réponse de l'appel. **Mutation** : remettre
   `keptWarnings = [...parsed.warnings]`.
3. Vérifications : typecheck, `lint:boundaries`, vitest (`ap-fin-*`, `providers-*`, `fuites-*` des fournisseurs), build, e2e
   `providers-meeting-source.spec.ts`.

### AP-FIN-B2 (niveau 1, après B1)

1. La trace d'un envoi réussi nomme les **classes** de données parties (D10 d'AP-T15, D-255) : `AskRun.classes` ; colonne nouvelle par
   `providers.0008_runs_classes` (une base d'avant reste lisible).
2. Essais **rouges d'abord** : « Montants » cochée → `['amounts']` ; sans classe → `[]` ; Administration → `null` ; un montant témoin
   n'apparaît dans aucune table (recherche brute) ; base d'avant la migration lisible.

### AP-FIN-E (niveau 1, après A)

1. Bouton « Modifier l'accord » qui rouvre les mêmes cases ; tout ajout redemande l'accord (D6) ; retrait immédiat.
2. Essais rouges d'abord : e2e (Marc ajoute « Projet » à la connexion « Mistral » accordée à « Réunion — actions ») ; unit-web.

**Jamais** (toutes tranches) : le registre, `.github/`, `src/core/access/**`, `src/backend/modules/sync/**`, une dépendance
obligatoire à un modèle d'IA (l'essentiel marche sans fournisseur : e2e `fin-b2-fournisseurs`).

## Corrections de la relecture du moment A (prévalent sur le texte ci-dessus) *(Orchestrateur, moment A, D-282.)*

Relecture indépendante (niveau 3, Fable 5.2) : « prête avec corrections » ; A et B1 lançables avec M2 à M5 ; C après C1 à C4 et M1.

- **M2 (toutes)** : le journal a une sous-section par tranche (« ### AP-FIN-A », « ### AP-FIN-B1 », « ### AP-FIN-C ») ; chaque session
  écrit seulement sous la sienne, en ajout.
- **M3 (A)** : le message exact d'O-22 est dans la fiche AP, `docs/conception/propositions-2026-10-17/assistants-projet-admin.md`
  l. ~1550-1552 (lecture seule).
- **M4 (B1)** : le témoin FP-1 de `tests/unit/providers-secret-confinement.test.ts` est ancré sur la ligne
  `  askPreview(_p: AskInput): Promise<AskPreview> {` (essai l. ~399 et ~417), et le garde-fou l. ~420 exige
  `private prepare(p: AskInput)`. Si B1 retire l'enveloppe, B1 déplace l'ancre sur une ligne réelle qui reste, et prouve la
  **mutation exacte** : ancre absente → le `toContain` échoue (pas de faux vert). Les membres `#` de `providers/service.ts` sont
  hors de B1.
- **M5 (B1)** : la constante du Projet `NOTICE_NO_VERIFIED_SOURCE` reste **au mot près** (vérifiée par
  `tests/unit-web/assistant-projet.test.ts` et `tests/e2e/providers-assistant-projet.spec.ts`) ; une constante **distincte** sert à
  l'Administration.
- **C1 (C)** : la branche « mode équipe » (`providers/service.ts` l. ~1074, issue `drafted`, `warnings: JSON.stringify([...parsed.warnings,
  'Mode équipe…'])`) écrit aussi du texte du modèle : la plage attribuée à C devient **l. ~1040-1156** ; cas rouge ajouté avec
  `recordingGuard.defer`.
- **C2 (C)** : règle générale, sans toucher `anonymize.ts` : **tout avertissement sans forme codée devient un code générique dans la
  trace, jamais son texte** (couvre `withoutUnknownLabels` d'`anonymize.ts` l. ~224-235, qui cite des étiquettes venues de la réponse,
  et « Texte envoyé en N parties », l. ~1040, gardé comme code avec son nombre).
- **C3 (C)** : essais existants attribués à C (assertions nommées seulement ; passage COORD, SEC et fuites étant clos) :
  `tests/integration/audit-provider-citations.test.ts` l. ~44 (SEC-005 : la trace garde un avertissement persistant, désormais codé) ;
  `tests/integration/providers-message-garde.test.ts` l. ~402-405 et ~441 si la forme des lignes gardées change. À vérifier sans y
  toucher : `tests/unit/providers.test.ts`, `recordings.test.ts` l. ~486, `ia-anon-etape4.test.ts` l. ~132-135 (lisent la réponse de
  l'appel, inchangée) ; `acces-fuites-executions-assistant.test.ts` (traces fabriquées à la main).
- **C4 (C)** : forme codée : `AssistantRun.warnings` reste `string[]` (ni contrat, ni migration) ; les signatures de
  `parseMeetingActions` et `mergeActions` ne reçoivent que des ajouts ; liste minimale des codes (rien d'utile perdu, intention de
  SEC-005 gardée) : citation retirée, citation absente, échéance non reprise, responsable non repris, élément sans titre, plafond de
  propositions, doublons (nombre), parties (nombre), étiquette inconnue, valeurs non reprises (code d'erreur), refus (code d'erreur).
- **M1 (C)** : seulement les nouvelles traces ; les lignes déjà écrites de `provider_runs.warnings` gardent leur texte : **aucune
  purge** (irréversible, décision du propriétaire) ; point ouvert au journal. Le nom du compte déjà présent dans les lignes gardées
  (« pour le compte « Noé » », l. ~1146 ; aussi dans `by_name`) n'est pas étendu.
- **M6** : Q1 (appliquée (a) en attendant) et Q3 (tranchée (1) comme ergonomie) restent **à confirmer par le propriétaire**, comme Q2.

## Journal

### AP-FIN-A

*(Session AP-FIN-A, 2026-12-05, branche `claude/ap-fin-a`.)*

- **UC** : UC-40, UC-41 (activation d'une connexion), UC-31 (aperçu de l'extraction d'actions d'une réunion, demande O-22).
- **Fait [vérifié]** :
  1. `EnableDialog` (`ProvidersPage.tsx`) ne sert que la transcription (`usesAssistantChoices` faux) : la branche « assistant » et l'appel
     `providers.catalog` sont retirés ; la fonction est exportée pour l'essai. Texte des données envoyées inchangé.
  2. `RecordingsPage.tsx` : nouveau composant exporté `ExtractionGapsNotice`, monté dans l'aperçu de l'extraction, qui affiche
     `consentGaps` : « Votre accord ne couvre pas : la transcription d’une réunion. L’envoi sera refusé tant que l’accord n’est pas
     renouvelé dans « Fournisseurs ». » (message exact de la fiche AP, l. ~1550-1552) ; rien sans écart ; plusieurs écarts nommés,
     séparés par une virgule ; la rubrique est lue par `rubriqueLabel('providers', 'Fournisseurs')`.
- **Fichiers** : `src/renderer/features/providers/ProvidersPage.tsx` (`EnableDialog` seulement) ;
  `src/renderer/features/recordings/RecordingsPage.tsx` (bloc de l'aperçu, plus le composant `ExtractionGapsNotice` et deux imports
  placés juste avant `TranscriptPanel`, hors des lignes ~318-345 : nécessaire pour un essai sans effet) ; nouveau
  `tests/unit-web/ap-fin-ecrans.test.ts` (6 essais) ; ce journal.
- **Essais rouges d'abord** : avant le code, 5 essais sur 5 rouges (appel réel à `providers.catalog` ; composant absent).
  **Mutations tuées** : (M1) appel au catalogue remis dans `EnableDialog` → 2 essais rouges ; (M2) composant qui renvoie `null` → 2
  rouges ; (M3) montage retiré du panneau → 1 rouge (garde de source).
- **Commandes et résultats** : `npm run typecheck` OK ; `npm run lint:boundaries` conformes ; vitest `ap-fin-ecrans` 6/6, puis
  `assistant-*`, `recordings-*` d'unit-web (80/80) et `c2-panneau-etats`, `c2-vocabulaire`, `m1-mots-ecrans`,
  `session-console-meeting-id` (116/116) ; `node scripts/build.mjs` OK ; e2e `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  providers.spec.ts providers-meeting-source.spec.ts recordings.spec.ts` : 4/4 verts. Contrôle statique des chevauchements au début et
  à la fin : « aucun chevauchement trouvé » (le détail d'attribution conditionnelle de `docs/CONTRACTS.md` est connu, hors de cette tranche).
- **Limites** : essais en rendu statique (`useQuery` simulé pour exécuter son chargeur) ; aucun e2e ne fabrique un écart d'accord sur
  l'aperçu de la réunion : le message est prouvé par l'essai de composant et la garde de source, pas par un parcours Electron.
  La zone AUDIO est close : **passage COORD annoncé** pour `RecordingsPage.tsx`.
- **Choix de la session, à confirmer** : libellé court « la transcription d’une réunion » (message exact d'O-22) ; pour les autres
  genres d'écart (non prévus avec « Réunion — actions »), le libellé complet de l'accord (`DATA_KIND_LABELS`) est repris.
- **Questions ouvertes** : aucune.

### AP-FIN-B1

**Note de livraison (2026-12-05).** UC-41 (assistants Projet et Administration). Niveau 2.

- **Fait (résultat vérifié)** :
  - Mention propre à l'Administration pour une réponse sans source : `NOTICE_NO_VERIFIED_SOURCE_ADMIN` (« Aucune source vérifiée : cette réponse ne s'appuie sur aucune méthode publiée envoyée. »), choisie par l'option `assistant` de `readAnswer`, que `ask-service.ts` transmet. `NOTICE_NO_VERIFIED_SOURCE` du Projet est inchangée au mot près (M5) ; sans `assistant`, c'est la mention du Projet.
  - Code mort retiré sans changer de comportement : `ASK_UNAVAILABLE` (cité nulle part) ; l'enveloppe `askPreview(_p)` : `askPreview` est désormais la méthode réelle (`#askPreview` retiré). Commentaires périmés mis à jour (`providers/index.ts`, `contexts/types.ts`, `core/providers/ask.ts`, commentaire de `contracts/api/providers.ts` : aucun changement de code dans le contrat).
  - Témoin FP-1 (M4) : ancre déplacée sur la ligne réelle `  async askPreview(p: AskInput): Promise<AskPreview> {`, avec un `expect(head).toContain(anchor)` explicite avant le remplacement.
- **Fichiers** : `answer.ts`, `ask-service.ts`, `providers/index.ts`, `contexts/types.ts`, `core/providers/ask.ts`, `contracts/api/providers.ts` (commentaire), `tests/unit/providers-secret-confinement.test.ts`, `tests/unit/providers-answer.test.ts`, `tests/integration/providers-admin-ask.test.ts`, ce journal.
- **Essais rouges d'abord** (3 rouges constatés avant le code) : `providers-answer` (mention Administration, Projet inchangé), `providers-admin-ask` (réponse sans source), `providers-secret-confinement` (nouvelle ancre).
- **Mutations tuées** : ancre absente (M4 : le `toContain` échoue, pas de faux vert) ; mention Administration ignorée ; `assistant` non transmis à `readAnswer` ; mot du Projet modifié ; fuite `.stored` ajoutée dans `ask-service.ts` (4 essais du confinement échouent).
- **Commandes** : `npm run typecheck` OK ; `npm run lint:boundaries` OK ; vitest un fichier à la fois sur 34 fichiers (`providers*` unit et intégration, `assistant-*` unit-web, `c1-resume-ia`) tous verts ; `node scripts/build.mjs` OK ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `providers-assistant-projet` et `providers-assistant-administration` : 2 passés. `check-overlaps --statique --chantier AP-FINALISATION` au début et à la fin : « aucun chevauchement trouvé » (trois attributions conditionnelles de `docs/CONTRACTS.md`, déjà connues).
- **Limites** : serveur simulé seulement, aucune recette Windows ni vrai fournisseur ; l'écran de l'Administration montre déjà le badge « Aucune source vérifiée » (inchangé) ; la mention propre aux méthodes n'est vérifiée qu'en unitaire et en intégration (l'e2e Administration cite une source vérifiée).
- **Choix de la session, à confirmer** : formulation « aucune méthode publiée envoyée » (mot « méthode publiée » repris du genre de données `methods.published`) ; sans option `assistant`, la mention du Projet reste (le plus prudent, comportement existant).
- **Questions** : aucune bloquante.

### AP-FIN-C
